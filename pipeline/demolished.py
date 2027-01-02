# Puts the demolished buildings of demolished.json as blocks with a flat roof into buildings.json, with height and years from AHN2 up to AHN5.
# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.2.0", "rasterio", "numpy"]
# ///
"""yarn demolished, or uv run pipeline/demolished.py <folder of the landscape>. yarn landscape does it too.

Windows that are already in raw/ahn/demolished/ are not fetched again. A failed or incomplete download stops the script,
and then buildings.json stays as it was.
"""

import http.client
import json
import math
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

import numpy as np
import rasterio
from rasterio.features import geometry_mask
from rasterio.io import MemoryFile
from shapely import STRtree, affinity, make_valid, remove_repeated_points, unary_union
from shapely.geometry import Polygon, mapping
from shapely.geometry.polygon import orient

ROOT = Path(__file__).resolve().parent.parent
WINDOWS = ROOT / "raw" / "ahn" / "demolished"
WCS = "https://api.ellipsis-drive.com/v3/ogc/wcs/{}?service=WCS&version=1.0.0&request=GetCoverage&coverage={}&CRS=EPSG:28992&requestedEpsg=28992&BBOX={}&WIDTH={}&HEIGHT={}&FORMAT=GeoTIFF"
# The DSMs from the data room of AHN, on Ellipsis Drive: service and layer
AHN = {
    "ahn2": ("28fb0f5f-e367-4265-b84b-1b8f1a8a6409", "ae53fd8e-6310-42b5-9a43-12c588ff61c1"),
    "ahn3": ("94037eea-4196-48db-9f83-0ef330a7655e", "7daaa215-4cd0-48cd-9484-2eb5cec674e1"),
    "ahn4": ("78080fff-8bcb-4258-bb43-be9de956b3e0", "fa6672ac-7a4f-47cd-bcea-806584f0bfe3"),
    "ahn5": ("a4a8a27b-e36e-4dd5-a75b-f7b6c18d33ec", "fc9d369f-94ca-4373-8281-a6854edb67c9"),
}
PIXEL = 0.5
# The school and house number 21 on the Oude Provincialeweg, with the last year in which they stood. In the BAG the MFA has the
# year of construction of the church, so without this exception they seem to lie inside a building of today. The aerial photo of 2020 still shows them.
KEPT_APART = {"1728100000000414": 2020, "1728100000004535": 2020}


# First and last year of flying. Checked up to y 378500, and further north lies no demolished building
FLIGHTS = {"ahn2": (2011, 2011), "ahn3": (2016, 2017), "ahn4": (2020, 2021), "ahn5": (2024, 2024)}


def lifespan(year_built, document_year, younger, stood):
    """The years of a demolished building. stood: per flight whether something stood there, None when nothing is measured.
    Gives None when it can be shown in no year: built and gone in the same year, or without year of construction seen on no flight."""
    end = document_year if younger is None else min(document_year, younger)
    start = earliest = height_from = None
    used = []
    for version, (a, b) in FLIGHTS.items():
        if a < (year_built or 0) or b > end or stood[version] is None:
            continue
        if b == younger:
            break  # then the new building may already stand there
        if not stood[version] and a == year_built:
            continue  # then it may still be built
        used.append(version)
        if not stood[version]:
            end = min(end, b)
            break
        earliest, height_from, start = earliest or a, height_from or version, a
    first = year_built or earliest
    # The start of the range, unless the building did not exist for a year yet then
    last = start if start and first and start > first else end
    if first is None or last <= first:
        return None
    return {
        "from": first,
        "fromRange": [year_built, year_built] if year_built else [None, first],
        "to": last,
        "toRange": [start, end],
        "height_from": height_from,
        "used": used,
    }


def height(surface, p90):
    """(height in m, certainty). Far above normal on a small building is usually a tree: then the measurement does not count."""
    normal = 3 if surface < 50 else 5.3
    if p90 is None or (surface < 50 and p90 > 2 * normal):
        return normal, 1
    return round(p90, 2), 2


def block(footprint, h):
    """Roof at height h with holes, one wall per side of every ring, no floor."""
    footprint = orient(footprint)  # outer ring counterclockwise, holes clockwise: the walls face outwards
    rings = [[[round(x, 2), round(y, 2)] for x, y in r.coords[:-1]] for r in (footprint.exterior, *footprint.interiors)]
    walls = [["wall", [[*a, 0], [*b, 0], [*b, h], [*a, h]]] for r in rings for a, b in zip(r, r[1:] + r[:1])]
    return [["roof", *([[*p, h] for p in r] for r in rings)], *walls]


def still_stands(document_year, has_other, p50, difference):
    """The register says demolished, but AHN5 holds the same roof as AHN2."""
    return (
        document_year < 2024
        and not has_other
        and p50 is not None
        and p50 > 1.5
        and difference is not None
        and difference < 0.3
    )


def inside_house(footprint, year_built, current):
    """Buildings of today that have stood there at least as long together cover more than half."""
    if year_built is None:
        return False
    older = [v for v, first in current if first is not None and first <= year_built]
    return unary_union(older).intersection(footprint).area > 0.5 * footprint.area


def duplicates(candidates):
    """Of (id, footprint, from, to): which drop out because a larger building stands there in the same years. Gives {dropped: kept}."""
    kept, dropped = [], {}
    for number, footprint, first, last in sorted(candidates, key=lambda k: (-k[1].area, k[0])):
        larger = next(
            (
                n
                for n, v, a, b in kept
                if first < b and a < last and v.intersection(footprint).area > 0.5 * footprint.area
            ),
            None,
        )
        if larger:
            dropped[number] = larger
        else:
            kept.append((number, footprint, first, last))
    return dropped


def save(path, content):
    """A temporary file first, so that an interrupted download never counts as complete."""
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".part")
    temporary.write_bytes(content)
    temporary.rename(path)


def window(footprint):
    """The window around a building: whole meters, 4 m margin."""
    a, b, c, d = footprint.bounds
    return math.floor(a) - 4, math.floor(b) - 4, math.ceil(c) + 4, math.ceil(d) + 4


def window_path(number, version, extent):
    return WINDOWS / f"{number}_{version}_{'_'.join(map(str, extent))}.tif"


def fetch(task):
    number, version, extent = task
    path = window_path(number, version, extent)
    if path.exists():
        return path
    wide, high = (round((extent[i + 2] - extent[i]) / PIXEL) for i in (0, 1))
    url = WCS.format(*AHN[version], ",".join(map(str, extent)), wide, high)
    for attempt in range(4):
        try:
            with urllib.request.urlopen(url, timeout=30) as response:
                content = response.read()
            with MemoryFile(content) as memory, memory.open() as source:
                if source.shape != (high, wide) or not np.allclose(tuple(source.bounds), extent):
                    raise OSError(f"other window: {source.shape} {tuple(source.bounds)}")
                source.read(1)
            save(path, content)
            return path
        except (OSError, http.client.HTTPException, rasterio.errors.RasterioError) as error:
            if attempt == 3 or getattr(error, "code", 500) in (400, 403, 404, 410):
                raise SystemExit(f"Fetch failed: {url}\n{error}")
            time.sleep(2**attempt)


def measure(path, footprint):
    """The heights in m NAP within the outline, 0.5 m inwards: at the edge you measure the ground or the neighbours too."""
    with rasterio.open(path) as source:
        a = source.read(1).astype("float64")
        shrunk = footprint.buffer(-0.5)
        inside = geometry_mask(
            [mapping(footprint if shrunk.is_empty else shrunk)], a.shape, source.transform, invert=True
        )
    a[(a < -50) | (a > 400)] = np.nan
    return a[inside]


def ground_height(landscape, meta, extent):
    """Median of the finest height cells within the window, in m NAP."""
    (ox, oy), level = meta["origin"], meta["minLevel"]
    size, step = 100 * 2**level, 2**level // 2
    x0, y0, x1, y1 = extent
    points, cells = [], {}
    for x in range(math.ceil((x0 - ox) / step) * step, x1 - ox + 1, step):
        for y in range(math.ceil((y0 - oy) / step) * step, y1 - oy + 1, step):
            i, j = x // size, y // size
            if (i, j) not in cells:
                path = landscape / str(level) / str(i) / f"{j}.height"
                cells[i, j] = np.frombuffer(path.read_bytes(), "<i2").reshape(203, 203) if path.exists() else None
            if cells[i, j] is not None:  # a window can stick out just beyond the area
                points.append(cells[i, j][(y - j * size) // step + 1, (x - i * size) // step + 1])
    if not points:
        raise SystemExit(f"No terrain height at {extent}")
    return float(np.median(points)) / 100


def main(target):
    landscape = Path(target).resolve() if target else ROOT / "public" / "landscape"
    meta = json.loads((landscape / "meta.json").read_text())
    ox, oy = meta["origin"]
    demolished = json.loads((landscape / "demolished.json").read_text())
    numbers = {g["id"] for g in demolished}
    # Added a previous time does not count as a building of today, and goes in again
    buildings = [p for p in json.loads((landscape / "buildings.json").read_text()) if p["id"] not in numbers]

    current = []  # (outline in RD, year of construction)
    for p in buildings:
        roofs = [
            make_valid(Polygon([(x + ox, y + oy) for x, y, _ in v[1]]))
            for v in p["faces"]
            if v[0] == "roof" and len(v[1]) > 2
        ]
        current.append((unary_union(roofs), p["from"]))
    tree = STRtree([v for v, _ in current])

    footprints = {}
    for g in demolished:
        outside, *holes = [[(x + ox, y + oy) for x, y in ring] for ring in g["rings"]]
        footprint = remove_repeated_points(Polygon(outside, holes))
        if not footprint.is_valid:
            raise SystemExit(f"Invalid outline: {g['id']}")
        footprints[g["id"]] = footprint

    tasks = [(n, v, window(footprint)) for n, footprint in footprints.items() for v in AHN]
    print(f"Fetching {len(tasks)} windows from AHN", flush=True)
    with ThreadPoolExecutor(6) as concurrent:
        paths = dict(zip(((n, v) for n, v, _ in tasks), concurrent.map(fetch, tasks)))

    standing, house, never, result = [], [], [], {}
    for g in demolished:
        number, year_built, document_year = g["id"], g["yearBuilt"], int(g["documentDate"][:4])
        footprint = footprints[number]
        ground = ground_height(landscape, meta, window(footprint))
        raw = {v: measure(paths[number, v], footprint) for v in AHN}
        above = {}  # (p50, p90) above the ground, None when nothing is measured
        for v, a in raw.items():
            a = a[np.isfinite(a)] - ground
            above[v] = np.percentile(a, [50, 90]) if a.size else None
        below = [current[i] for i in tree.query(footprint)]
        covering = [(v, first) for v, first in below if v.intersection(footprint).area > 0.3 * footprint.area]
        difference = np.abs(raw["ahn2"] - raw["ahn5"])
        difference = float(np.median(difference[np.isfinite(difference)])) if np.isfinite(difference).any() else None
        if still_stands(document_year, bool(covering), None if above["ahn5"] is None else above["ahn5"][0], difference):
            standing.append(number)
            continue
        if number not in KEPT_APART and inside_house(footprint, year_built, below):
            house.append(number)
            continue
        younger = min((first for _, first in covering if first is not None and first > (year_built or 0)), default=None)
        stood = {v: None if q is None else bool(q[0] > 1.5) for v, q in above.items()}
        j = lifespan(year_built, document_year, younger, stood)
        if j is None:
            never.append(number)
            continue
        version, used = j.pop("height_from"), j.pop("used")
        if number in KEPT_APART:
            j.update(to=KEPT_APART[number], toRange=[KEPT_APART[number]] * 2)
        h, certainty = height(footprint.area, None if version is None else float(above[version][1]))
        x0, y0, x1, y1 = footprint.bounds
        result[number] = {
            "id": number,
            "x": round((x0 + x1) / 2 - ox, 1),
            "y": round((y0 + y1) / 2 - oy, 1),
            "groundLevel": round(ground, 2),
            **j,
            "certainty": certainty,
            "style": "barn",  # only a choice of color
            "source": "bag",
            "blockSources": ["bag", *used],  # the sources of outline, height and demolition
            "faces": block(affinity.translate(footprint, -ox, -oy), h),
        }
    dropped = duplicates([(n, footprints[n], p["from"], p["to"]) for n, p in result.items()])
    for n in dropped:
        del result[n]

    measured = sum(p["certainty"] == 2 for p in result.values())
    print(
        f"{len(demolished)} demolished: {len(result)} shown, {measured} with measured height, {len(result) - measured} with the normal height"
    )
    for reason, items in [
        ("probably still standing", standing),
        ("inside a building of today", house),
        ("to be shown in no year", never),
        ("duplicate (gone into larger)", [f"{a} in {b}" for a, b in dropped.items()]),
    ]:
        print(f"Left out, {reason}: {len(items)}", *items, sep="\n  ")

    meta["sources"] += [v for v in AHN if v not in meta["sources"]]
    save(landscape / "buildings.json", (json.dumps(buildings + list(result.values()), separators=(",", ":"))).encode())
    save(landscape / "meta.json", json.dumps(meta).encode())
    record(tasks, paths)


def record(tasks, paths):
    """One line per AHN version in pipeline/downloads.json, with counts instead of all file names."""
    overview = ROOT / "pipeline" / "downloads.json"
    content = json.loads(overview.read_text()) if overview.exists() else {"downloads": []}
    extents = [r for _, _, r in tasks]
    bbox = [
        min(r[0] for r in extents),
        min(r[1] for r in extents),
        max(r[2] for r in extents),
        max(r[3] for r in extents),
    ]
    new = []
    for version, layer in AHN.items():
        own = [paths[n, v] for n, v, _ in tasks if v == version]
        flight = FLIGHTS[version]
        new.append(
            {
                # ahn5 in downloads.json is already the terrain (DTM)
                "source": "ahn5-dsm" if version == "ahn5" else version,
                "version": f"{version.upper()} DSM",
                "url": WCS.split("&BBOX")[0].format(*layer),
                "dataDate": str(flight[0]) if flight[0] == flight[-1] else f"{flight[0]} tot en met {flight[-1]}",
                "license": "CC-BY-4.0",  # TEXT
                "count": len(own),
                "bytes": sum(p.stat().st_size for p in own),
                "retrieved": date.fromtimestamp(max(p.stat().st_mtime for p in own)).isoformat(),
                "bbox": bbox,
            }
        )
    content["downloads"] = [d for d in content["downloads"] if d["source"] not in {n["source"] for n in new}] + new
    save(overview, (json.dumps(content, indent=1) + "\n").encode())


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else None)
