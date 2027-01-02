# Fetches AHN5 and 3DBAG within pipeline/area.geojson and writes public/landscape/ with them.
# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.2.0", "rasterio", "numpy"]
# ///
"""Uses relief.py for the relief image, land_use.py for the BGT faces, addresses.mjs for the BAG addresses and demolished
buildings, and demolished.py for the blocks of those demolished buildings.

Basic version: terrain from cells of 400 m, without point cloud.
What is already in raw/ is not fetched again. An error or an incomplete answer stops the script.
"""

import hashlib
import http.client
import json
import math
import shutil
import subprocess
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

import numpy as np
import rasterio
from rasterio.enums import Resampling
from rasterio.fill import fillnodata
from shapely import get_parts, intersects_xy, line_merge, prepare, unary_union
from shapely.geometry import MultiPoint, box, mapping, shape

ROOT = Path(__file__).resolve().parent.parent
TARGET = ROOT / "public" / "landscape"
AHN = "https://basisdata.nl/hwh-ahn/AHN5_KM/02a_DTM_50cm/AHN5_M_{}_{}.TIF"
AHN_FLOWN = "2024-03-14 tot en met 2024-04-14"  # AHN5 in this area  # TEXT
BAG3D_VERSION = "v20261215"
BAG3D = f"https://api.3dbag.nl/{BAG3D_VERSION}/features/collections/pand/items"
PARCELS = "https://api.pdok.nl/kadaster/brk-kadastrale-kaart/ogc/v1/collections/perceel/items"
LEVELS = range(2, 7)  # cells of 400 up to 6400 m
SIZE = 25600
STEP = 2  # meters between the points of the finest level
RAW_AHN = ROOT / "raw" / "ahn" / "AHN5" / "dtm"
RAW_3DBAG = ROOT / "raw" / "3dbag" / BAG3D_VERSION


def fetch(url):
    for attempt in range(4):
        try:
            with urllib.request.urlopen(url, timeout=60) as response:
                content = response.read()
                length = response.headers.get("Content-Length")
            if length and int(length) != len(content):
                raise OSError(f"got {len(content)} of {length} bytes")
            return content
        except (OSError, http.client.HTTPException) as error:
            if attempt == 3 or getattr(error, "code", 500) in (400, 403, 404, 410):
                raise SystemExit(f"Fetch failed: {url}\n{error}")
            time.sleep(2**attempt)


def save(path, content):
    """A temporary file first, so that an interrupted download never counts as complete."""
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".part")
    temporary.write_bytes(content)
    temporary.rename(path)


def fetch_ahn(sheet):
    path = RAW_AHN / f"{sheet[0]}_{sheet[1]}.tif"
    if not path.exists():
        save(path, fetch(AHN.format(*sheet)))
    return path


def fetch_3dbag(sheet):
    """Saves all pages of a kilometer square together, and only when the count is right."""
    path = RAW_3DBAG / f"{sheet[0]}_{sheet[1]}.json"
    if path.exists():
        return path
    following = f"{BAG3D}?bbox={sheet[0]},{sheet[1]},{sheet[0] + 1000},{sheet[1] + 1000}&limit=100"
    pages = []
    while following:
        page = json.loads(fetch(following))
        pages.append(page)
        following = next((l["href"] for l in page["links"] if l["rel"] == "next"), None)
    unique = {f["id"] for p in pages for f in p["features"]}
    if len(unique) != pages[0]["numberMatched"]:
        raise SystemExit(
            f"3DBAG square {sheet}: {len(unique)} buildings, but the service counts {pages[0]['numberMatched']}"
        )
    save(path, json.dumps(pages).encode())
    return path


def make_height(sheets, paths):
    """A raster in cm NAP on whole grid points. Row 0 is the southernmost."""
    x0, y0 = min(b[0] for b in sheets), min(b[1] for b in sheets)
    x1, y1 = max(b[0] for b in sheets) + 1000, max(b[1] for b in sheets) + 1000
    boxes = np.full(((y1 - y0) // STEP, (x1 - x0) // STEP), np.nan, "float32")
    per_sheet = 1000 // STEP
    for (x, y), path in zip(sheets, paths):
        with rasterio.open(path) as source:
            if tuple(source.bounds) != (x, y, x + 1000, y + 1000):
                raise SystemExit(f"{path.name} is not at the expected place: {source.bounds}")
            part = source.read(1, out_shape=(per_sheet, per_sheet), masked=True, resampling=Resampling.average)
        j, i = (y - y0) // STEP, (x - x0) // STEP
        boxes[j : j + per_sheet, i : i + per_sheet] = np.flipud(part.filled(np.nan))
    # A grid point lies on the corner of four boxes: take the mean of what is measured
    edge = np.pad(boxes, 1, constant_values=np.nan)
    four = np.stack([edge[:-1, :-1], edge[1:, :-1], edge[:-1, 1:], edge[1:, 1:]])
    measured = np.isfinite(four).sum(0)
    points = np.where(measured > 0, np.nansum(four, 0) / np.maximum(measured, 1), 0).astype("float32")
    filled = fillnodata(points, mask=(measured > 0).astype("uint8"), max_search_distance=150)
    return x0, y0, filled, measured > 0


def read_buildings(paths, boundary, origin):
    buildings, without_model = {}, []
    ox, oy = origin
    for path in paths:
        for page in json.loads(path.read_text()):
            if not page["features"]:
                continue  # a square without buildings has no metadata either
            # The shift differs per page
            scale, position = (np.array(page["metadata"]["transform"][k]) for k in ("scale", "translate"))
            for f in page["features"]:
                number = f["id"].rsplit(".", 1)[-1]
                if number in buildings or number in without_model:
                    continue
                points = np.array(f["vertices"]) * scale + position
                places = f["CityObjects"].values()
                own = next(o["attributes"] for o in places if o["type"] == "Building")
                envelope = MultiPoint(points[:, :2]).envelope
                center = envelope.centroid
                if not boundary.covers(envelope):  # otherwise a building of the neighbours hangs over the edge
                    continue
                faces, base = [], []
                for g in (g for o in places for g in o.get("geometry", []) if str(g["lod"]) == "2.2"):
                    kinds = g["semantics"]["surfaces"]
                    for shell, values in zip(g["boundaries"], g["semantics"]["values"]):
                        for rings, w in zip(shell, values):
                            kind = kinds[w]["type"]
                            if kind == "GroundSurface":
                                base += [points[i][2] for i in rings[0]]
                            else:
                                faces.append(("roof" if kind == "RoofSurface" else "wall", rings))
                if not faces or not base:
                    without_model.append(number)
                    continue
                h, year = min(base), own["oorspronkelijkbouwjaar"]
                ring = lambda r, points=points, h=h: [
                    [round(float(v), 2) for v in (points[i] - (ox, oy, h))] for i in r
                ]
                buildings[number] = {
                    "id": number,
                    "x": round(center.x - ox, 1),
                    "y": round(center.y - oy, 1),
                    "groundLevel": round(float(h), 2),
                    "from": year,
                    "fromRange": [year, year],
                    "to": None,
                    "certainty": 2,
                    # Only a choice of color: 3DBAG does not know the roofing. Large buildings are mostly halls and barns
                    "style": "tiles" if own.get("b3_dak_type") == "slanted" and envelope.area < 600 else "barn",
                    "source": ["bag", "3dbag"],
                    "faces": [[s, *map(ring, r)] for s, r in faces],
                }
    return list(buildings.values()), without_model


def write_cells(target, boundary, origin, raster, base_height):
    x0, y0, height, _ = raster
    ox, oy = origin
    cells = {}
    for n in LEVELS:
        size, step = 100 * 2**n, 2**n // 2
        cells[n] = []
        for i in range(SIZE // size):
            for j in range(SIZE // size):
                x, y = ox + i * size, oy + j * size
                if not boundary.intersects(box(x, y, x + size, y + size)):
                    continue
                column = (x - x0 + (np.arange(203) - 1) * step) // STEP
                row = (y - y0 + (np.arange(203) - 1) * step) // STEP
                in_k, in_r = (column >= 0) & (column < height.shape[1]), (row >= 0) & (row < height.shape[0])
                cell = np.full((203, 203), base_height, "float32")
                cell[np.ix_(in_r, in_k)] = height[np.ix_(row[in_r], column[in_k])]
                folder = target / str(n) / str(i)
                folder.mkdir(parents=True, exist_ok=True)
                (folder / f"{j}.height").write_bytes(np.round(cell * 100).astype("<i2").tobytes())
                (folder / f"{j}.json").write_text("[]")
                cells[n].append(f"{i}/{j}")
    return cells


def read_parcels(boundary, retrieved, local):
    """The parcels, clipped to the outer boundary: only the shape and the designation."""
    path = ROOT / "raw" / "brk-percelen" / retrieved / "percelen.geojson"
    if not path.exists():
        raise SystemExit("The parcels for pipeline/area.geojson are missing in raw/. First run: yarn area")
    every = json.loads(path.read_text())["features"]
    parcels, shapes = [], []
    for f in every:
        e, shaped = f["properties"], shape(f["geometry"])
        parts = [d for d in get_parts(shaped.intersection(boundary)) if d.geom_type == "Polygon" and d.area > 0.01]
        shapes += parts
        name = f"{e['kadastrale_gemeente_waarde']} {e['sectie']} {e['perceelnummer']}"
        parcels += [{"name": name, "rings": [local(r) for r in mapping(d)["coordinates"]]} for d in parts]
    if (bare := boundary.difference(unary_union(shapes)).area) > 0.0001 * boundary.area:
        raise SystemExit(f"{bare:.0f} m2 of the area has no parcel. Run: yarn area")
    return path, len(every), parcels


def boundary_lines(village, municipality, tolerance, local):
    """The lines for the viewer. Where the boundary is also the municipal boundary, that one replaces the village boundary."""
    own = line_merge(village.boundary.difference(municipality.buffer(tolerance)))
    kinds = [
        ("village", "Grens van Hapert, zoals die nu is", own),
        ("municipality", "Ook grens van de gemeente Bladel", municipality),
    ]  # TEXT
    return [
        {"kind": kind, "text": text, "paths": [local(s.coords) for s in get_parts(line) if s.length > 1]}
        for kind, text, line in kinds
    ]


def describe(source, version, url, paths, bbox, counts, data_date, license):
    files = [
        {"name": p.name, "bytes": p.stat().st_size, "sha256": hashlib.sha256(p.read_bytes()).hexdigest()} for p in paths
    ]
    return {
        "source": source,
        "version": version,
        "url": url,
        "dataDate": data_date,
        "license": license,
        **counts,
        "retrieved": date.fromtimestamp(max(p.stat().st_mtime for p in paths)).isoformat(),
        "bbox": bbox,
        "files": files,
    }


area = json.loads((ROOT / "pipeline" / "area.geojson").read_text())
faces = {f["id"]: f for f in area["features"]}
boundary, village, municipal_boundary = (
    shape(faces[k]["geometry"]) for k in ("outer-boundary", "locality-hapert", "municipal-boundary")
)
prepare(boundary)
west, south, east, north = boundary.bounds
# The area in the middle of the grid, so that the coarsest level can show everything at once
origin = tuple(round((a + b) / 200) * 100 - SIZE // 2 for a, b in ((west, east), (south, north)))

# Whole cells of 100 m that touch the area, plus 100 m margin
pens = [
    box(x, y, x + 100, y + 100)
    for x in range(int(west) // 100 * 100, int(east) + 100, 100)
    for y in range(int(south) // 100 * 100, int(north) + 100, 100)
]
roomy = unary_union([h for h in pens if boundary.intersects(h)]).buffer(100, join_style="mitre")
kilometers = [
    (x, y)
    for x in range(int(roomy.bounds[0]) // 1000 * 1000, math.ceil(roomy.bounds[2]), 1000)
    for y in range(int(roomy.bounds[1]) // 1000 * 1000, math.ceil(roomy.bounds[3]), 1000)
]
sheets = [k for k in kilometers if box(*k, k[0] + 1000, k[1] + 1000).intersection(roomy).area > 0]

print(f"Fetching {len(sheets)} kilometer squares", flush=True)
with ThreadPoolExecutor(4) as concurrent:
    ahn_paths = list(concurrent.map(fetch_ahn, sheets))
    bag_paths = list(concurrent.map(fetch_3dbag, sheets))

raster = make_height(sheets, ahn_paths)
x0, y0, height, measured = raster
rows, columns = np.indices(height.shape)
inside = intersects_xy(boundary, x0 + columns * STEP, y0 + rows * STEP)
if not (height[inside] > 5).all() or not (height[inside] < 60).all():
    raise SystemExit("There are impossible heights within the area: a hole in AHN is not filled")
base_height = round(float(height[inside].mean()))
buildings, without_model = read_buildings(bag_paths, boundary, origin)
retrieved_count = len({f["id"] for p in bag_paths for page in json.loads(p.read_text()) for f in page["features"]})
# Buildings and terrain come from two sources. If they do not fit each other, one of them is in the wrong place
footprints = [
    p["groundLevel"] - height[round((p["y"] + origin[1] - y0) / STEP), round((p["x"] + origin[0] - x0) / STEP)]
    for p in buildings
]
if np.median(np.abs(footprints)) > 0.5:
    raise SystemExit(
        "The buildings do not stand on the terrain: the height raster or the buildings are in the wrong place"
    )

new = ROOT / "raw" / "landscape.new"  # not in public/, because Vite takes everything there
shutil.rmtree(new, ignore_errors=True)
cells = write_cells(new, boundary, origin, raster, base_height)
local = lambda ring: [[round(x - origin[0], 2), round(y - origin[1], 2)] for x, y in ring]
meta = {
    "origin": origin,
    "size": SIZE,
    "minLevel": min(LEVELS),
    "maxLevel": max(LEVELS),
    "baseHeight": base_height,
    "sources": ["ahn5", "3dbag", "bag", "brk-percelen", "brk-bestuurlijke-gebieden"],
    "cells": cells,
    "countWithoutModel": len(without_model),
    "hasParcels": True,
    "heightYear": int(AHN_FLOWN[:4]),
    "boundary": [[local(r) for r in mapping(p)["coordinates"]] for p in get_parts(boundary)],
    "lines": boundary_lines(village, municipal_boundary, faces["municipal-boundary"]["properties"]["tolerance"], local),
}
(new / "meta.json").write_text(json.dumps(meta))
parcel_path, parcel_count, parcels = read_parcels(boundary, faces["outer-boundary"]["properties"]["retrieved"], local)
(new / "parcels.json").write_text(json.dumps(parcels, separators=(",", ":")))
(new / "buildings.json").write_text(json.dumps(buildings, separators=(",", ":")))
# Separate script: rvt-py only works with an older Python
subprocess.run(["uv", "run", str(Path(__file__).with_name("relief.py")), str(new)], check=True)
subprocess.run(["uv", "run", str(Path(__file__).with_name("land_use.py")), str(new)], check=True)
subprocess.run(
    ["uv", "run", str(Path(__file__).with_name("smooth.py")), str(new)], check=True
)  # terrain level of the reconstructions
subprocess.run(
    ["node", str(Path(__file__).with_name("addresses.mjs")), str(new)], check=True
)  # addresses and demolished buildings
subprocess.run(
    ["uv", "run", str(Path(__file__).with_name("demolished.py")), str(new)], check=True
)  # those as blocks in buildings.json
# The tree files are not made by this script and are kept: take them along as long as origin and boundary are the same
if (TARGET / "trees").is_dir():
    old = json.loads((TARGET / "meta.json").read_text())
    current = json.loads((new / "meta.json").read_text())  # with what the other scripts add to it
    if old.get("trees") and all(old.get(k) == current.get(k) for k in ("origin", "boundary")):
        shutil.copytree(TARGET / "trees", new / "trees")
        current["trees"] = old["trees"]
        current["sources"] += [
            v
            for v in ("ahn2", "ahn3", "ahn4", "bgt", "luchtfoto-pdok")
            if v in old["sources"] and v not in current["sources"]
        ]
        (new / "meta.json").write_text(json.dumps(current))
    else:
        print("The tree files lapse: they do not belong to this origin and boundary.")
shutil.rmtree(TARGET, ignore_errors=True)
TARGET.parent.mkdir(exist_ok=True)
new.rename(TARGET)

squares = [
    min(b[0] for b in sheets),
    min(b[1] for b in sheets),
    max(b[0] for b in sheets) + 1000,
    max(b[1] for b in sheets) + 1000,
]
downloads = [
    describe("ahn5", "AHN5", AHN, ahn_paths, squares, {"count": len(sheets)}, AHN_FLOWN, "CC-BY-4.0"),
    describe(
        "3dbag",
        BAG3D_VERSION,
        BAG3D,
        bag_paths,
        squares,
        {"count": retrieved_count, "countWithinBoundary": len(buildings) + len(without_model)},
        "2026-12-15",
        "CC-BY-4.0",
    ),
    describe(
        "brk-percelen",
        parcel_path.parent.name,
        PARCELS,
        [parcel_path],
        list(boundary.bounds),
        {"count": parcel_count, "countWithinBoundary": len({p["name"] for p in parcels})},
        parcel_path.parent.name,
        "CC-BY-4.0",
    ),
]
overview = ROOT / "pipeline" / "downloads.json"
# What other scripts put in it (geotop) stays
previous = json.loads(overview.read_text())["downloads"] if overview.exists() else []
downloads += [d for d in previous if d["source"] not in {n["source"] for n in downloads}]
overview.write_text(
    json.dumps({"downloads": downloads, "buildingsWithoutModel": sorted(without_model)}, indent=1) + "\n"
)
size = sum(p.stat().st_size for p in TARGET.rglob("*") if p.is_file())
print(
    f"{len(buildings)} buildings, {len(without_model)} without 3D model, {sum(map(len, cells.values()))} cells, {len({p['name'] for p in parcels})} parcels, base height {base_height} m, {size / 1e6:.0f} MB"
)
print(
    f"Terrain: {height[inside].min():.1f} to {height[inside].max():.1f} m NAP, {1 - measured[inside].mean():.1%} filled in"
)
