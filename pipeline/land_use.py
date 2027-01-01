# Puts the land use from the BGT into the face files of the landscape.
# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.2.0"]
# ///
"""Runs from landscape.py, or on its own on public/landscape/.

Only what holds now, within the outer boundary. What is already in raw/ is not fetched again.
"""

import hashlib
import http.client
import json
import sys
import time
import urllib.request
import zlib
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import shapely
from shapely import STRtree, box, get_parts, unary_union
from shapely.geometry import mapping, shape

ROOT = Path(__file__).resolve().parent.parent
BGT = "https://api.pdok.nl/lv/bgt/ogc/v1"
RD = "http://www.opengis.net/def/crs/EPSG/0/28992"

# Per kind of face in the BGT: the field with the class, and which class becomes which "kind".
# A class that is not here fits nowhere honestly and stays neutral ground.
TABLE = {
    "begroeidterreindeel": (
        "fysiek_voorkomen",
        {
            "bouwland": "field",
            "grasland agrarisch": "pasture",
            "grasland overig": "grassland",
            "groenvoorziening": "greenery",
            "loofbos": "woodland",
            "naaldbos": "woodland",
            "gemengd bos": "woodland",
            "houtwal": "woodland",
            "struiken": "greenery",
            "heide": "heath",
        },
    ),
    "onbegroeidterreindeel": (
        "fysiek_voorkomen",
        {
            "erf": "yard",
            "zand": "sand",
            "open verharding": "paved",
            "gesloten verharding": "paved",
            "half verhard": "paved",
            "onverhard": "other",
        },
    ),
    "waterdeel": ("type", {"waterloop": "water", "watervlakte": "water", "greppel, droge sloot": None, "zee": "water"}),
    "ondersteunendwaterdeel": ("type", {}),
    "wegdeel": (
        "functie",
        {
            "rijbaan autosnelweg": "road",
            "rijbaan autoweg": "road",
            "rijbaan regionale weg": "road",
            "rijbaan lokale weg": "road",
            "OV-baan": "road",
            "overweg": "road",
            "baan voor vliegverkeer": "paved",
            "fietspad": "cycle-path",
            "voetpad": "sidewalk",
            "voetpad op trap": "sidewalk",
            "voetgangersgebied": "sidewalk",
            "woonerf": "road",
            "inrit": "paved",
            "parkeervlak": "paved",
            "ruiterpad": "sand-path",
        },
    ),
    "ondersteunendwegdeel": ("functie", {"berm": "verge", "verkeerseiland": "other"}),
}
# An unpaved road or path we draw as a sand path
PATHS = ("rijbaan lokale weg", "rijbaan regionale weg", "fietspad", "voetpad", "ruiterpad")
# Since this year the BGT is complete here: the first delivery of Bladel and Eersel is in the national service in 2017
MAP_FROM = 2017
MOST_HOLES = 0.1  # buildings and classes without a kind are here together well over 6%


def fetch(url):
    for attempt in range(4):
        try:
            request = urllib.request.Request(url, headers={"User-Agent": "hapert-door-de-tijd"})
            with urllib.request.urlopen(request, timeout=120) as response:
                return response.read()
        except (OSError, http.client.HTTPException) as error:
            if attempt == 3 or getattr(error, "code", 500) in (400, 403, 404, 410):
                raise SystemExit(f"Fetch failed: {url}\n{error}")
            time.sleep(2**attempt)


def following(page):
    return next((l["href"] for l in page["links"] if l["rel"] == "next"), None)


def fetch_kind(folder, kind, bbox, service=BGT):
    """All pages of one kind of face. Continues after the last saved page."""
    target = folder / kind
    target.mkdir(parents=True, exist_ok=True)
    paths = sorted(target.glob("*.json"))
    url = f"{service}/collections/{kind}/items?f=json&limit=1000&crs={RD}&bbox-crs={RD}&bbox={','.join(map(str, bbox))}"
    if paths:
        first = next(l["href"] for l in json.loads(paths[0].read_text())["links"] if l["rel"] == "self")
        if parse_qs(urlsplit(first).query)["bbox"] != [",".join(map(str, bbox))]:
            raise SystemExit(f"{target} belongs to another area. Delete {folder} and fetch the data again.")
        url = following(json.loads(paths[-1].read_text()))
    while url:
        content = fetch(url)
        page = json.loads(content)
        if page["numberReturned"] != len(page["features"]):
            raise SystemExit(f"Incomplete answer: {url}")
        path = target / f"{len(paths):04}.json"
        path.with_suffix(".part").write_bytes(content)
        path.with_suffix(".part").rename(path)
        paths.append(path)
        url = following(page)
    return paths


def read(paths):
    """The faces that hold now. The BGT also keeps old versions."""
    seen = set()
    for path in paths:
        for f in json.loads(path.read_text())["features"]:
            if f["id"] in seen:
                raise SystemExit(f"{path}: face {f['id']} is in it twice. Fetch this folder again.")
            seen.add(f["id"])
            e = f["properties"]
            if not (e["eind_registratie"] or e["termination_date"]) and e["status"] == "bestaand":
                yield f


def face_parts(shaped):
    """Only the faces: clipping can also give loose lines and points."""
    return [d for part in get_parts(shaped) for d in get_parts(part) if d.geom_type == "Polygon" and d.area > 0.01]


def make_faces(paths, boundary):
    """Gives [(kind, tint, face)] without overlap, and per class without a kind the area."""
    layers = defaultdict(list)  # per height level
    without = defaultdict(float)
    for name, (field, classes) in TABLE.items():
        valid = list(read(paths[name]))
        if not valid:
            raise SystemExit(f"{name} has not one face that holds now: the fetch failed or the BGT changed")
        for f in valid:
            e = f["properties"]
            if field not in e:
                raise SystemExit(f"{name} has no field {field}: the BGT changed")
            shaped = shapely.make_valid(shape(f["geometry"])).intersection(boundary)
            kind = classes.get(e[field])
            if name == "wegdeel" and e[field] in PATHS and e["fysiek_voorkomen"] == "onverhard":
                kind = "sand-path"
            elif name == "wegdeel" and e["fysiek_voorkomen"] == "onverhard":
                kind = "other"  # an unpaved driveway or parking spot
            if not kind:
                without[f"{name}: {e[field]}"] += shaped.area
            tint = zlib.crc32(f["id"].encode()) % 5
            layers[e["relatieve_hoogteligging"]] += [(kind, tint, d) for d in face_parts(shaped)]
    # From top to bottom: what lies higher (a bridge) covers what lies below, and nothing overlaps
    done, occupied = [], []
    tree = None
    for height in sorted(layers, reverse=True):
        for kind, tint, shaped in layers[height]:
            if tree is not None:
                hit = tree.query(shaped, predicate="intersects")
                if len(hit):
                    shaped = shaped.difference(unary_union([occupied[i] for i in hit]))
            done += [(kind, tint, d) for d in face_parts(shaped)]
        occupied += [v for _, _, v in layers[height]]
        tree = STRtree(occupied)
    return [v for v in done if v[0]], dict(without)


def check(faces, boundary):
    """Nothing overlaps, and all faces together with the holes are exactly the area. Gives the area of the holes."""
    shapes = [v for _, _, v in faces]
    tree = STRtree(shapes)
    a, b = tree.query(shapes, predicate="intersects")
    overlap = sum(
        shapely.area(
            shapely.intersection([shapes[i] for i, j in zip(a, b) if i < j], [shapes[j] for i, j in zip(a, b) if i < j])
        )
    )
    holes = boundary.difference(unary_union(shapes)).area
    difference = sum(v.area for v in shapes) + holes - boundary.area
    if holes > MOST_HOLES * boundary.area:
        raise SystemExit(f"{holes / boundary.area:.0%} of the area has no face: data is missing")
    if overlap > 0.0001 * boundary.area or abs(difference) > 0.0001 * boundary.area:
        raise SystemExit(f"Faces do not add up: {overlap:.0f} m2 overlap, {difference:.0f} m2 difference with the area")
    return holes


def simplify(faces, pixel):
    """For a coarser cell: merge neighbours of the same kind, and then simplify shared edges together, without gaps."""
    groups = defaultdict(list)
    for kind, tint, shaped in faces:
        groups[kind, tint if pixel < 1 else 0].append(shaped)
    names, shapes = [], []
    for name, group in groups.items():
        parts = face_parts(unary_union(group))
        names += [name] * len(parts)
        shapes += parts
    simple = shapely.coverage_simplify(shapes, pixel)
    return [(*name, d) for name, shaped in zip(names, simple) for d in face_parts(shaped) if d.area > pixel**2]


def write_cells(target, meta, faces, year):
    ox, oy = meta["origin"]
    largest = 0
    for n, cells in meta["cells"].items():
        size = 100 * 2 ** int(n)
        pixel = size / 1024  # this large is a point of the drawn map
        simplified = simplify(faces, pixel)
        tree = STRtree([v for _, _, v in simplified])
        digits = 1 if pixel < 1 else None
        point = lambda x, y, digits=digits: [round(x - ox, digits), round(y - oy, digits)]
        for key in cells:
            i, j = map(int, key.split("/"))
            x, y = ox + i * size, oy + j * size
            result = []
            for k in sorted(tree.query(box(x, y, x + size, y + size))):
                kind, tint, shaped = simplified[k]
                for part in face_parts(shapely.clip_by_rect(shaped, x, y, x + size, y + size)):
                    rings = [[point(*p[:2]) for p in ring] for ring in mapping(part)["coordinates"]]
                    result.append({"kind": kind, "rings": rings, "from": year, "to": None, "tint": tint})
            path = target / n / str(i) / f"{j}.json"
            path.write_text(json.dumps(result, separators=(",", ":")))
            largest = max(largest, path.stat().st_size)
    return largest


def main(target):
    area = json.loads((ROOT / "pipeline" / "area.geojson").read_text())
    boundary = shape(next(f for f in area["features"] if f["id"] == "outer-boundary")["geometry"])
    bbox = [int(boundary.bounds[0]), int(boundary.bounds[1]), int(boundary.bounds[2]) + 1, int(boundary.bounds[3]) + 1]
    meta = json.loads((target / "meta.json").read_text())

    # The folder is named after the day the fetch began. For new data: delete raw/bgt/
    folders = sorted((ROOT / "raw" / "bgt").glob("*"))
    folder = folders[-1] if folders else ROOT / "raw" / "bgt" / date.today().isoformat()
    print("Fetching BGT", flush=True)
    with ThreadPoolExecutor(3) as concurrent:
        paths = dict(zip(TABLE, concurrent.map(lambda s: fetch_kind(folder, s, bbox), TABLE)))

    faces, without = make_faces(paths, boundary)
    holes = check(faces, boundary)
    largest = write_cells(target, meta, faces, MAP_FROM)

    meta["mapFrom"] = MAP_FROM
    meta["mapYear"] = int(folder.name[:4])  # the data itself is of this year
    meta["sources"] = [b for b in meta["sources"] if b != "bgt"] + ["bgt"]
    (target / "meta.json").write_text(json.dumps(meta))

    every = [p for kind in TABLE for p in paths[kind]]
    download = {
        "source": "bgt",
        "version": folder.name,
        "url": f"{BGT}/collections/{{soort}}/items",
        "dataDate": folder.name,
        "license": "CC0-1.0",
        "count": sum(len(json.loads(p.read_text())["features"]) for p in every),
        "countWithinBoundary": len(faces),
        "retrieved": date.fromtimestamp(max(p.stat().st_mtime for p in every)).isoformat(),
        "bbox": bbox,
        "files": [
            {
                "name": f"{p.parent.name}/{p.name}",
                "bytes": p.stat().st_size,
                "sha256": hashlib.sha256(p.read_bytes()).hexdigest(),
            }
            for p in every
        ],
    }
    overview = ROOT / "pipeline" / "downloads.json"
    content = json.loads(overview.read_text())
    content["downloads"] = [d for d in content["downloads"] if d["source"] != "bgt"] + [download]
    overview.write_text(json.dumps(content, indent=1) + "\n")

    total = sum(p.stat().st_size for p in target.glob("*/*/*.json"))
    print(f"{len(faces)} faces, face files together {total / 1e6:.1f} MB, largest {largest / 1e6:.2f} MB")
    print(
        f"Area {boundary.area / 1e6:.2f} km2, stayed neutral {holes / 1e6:.2f} km2 (buildings and holes in the BGT, plus:)"
    )
    for klass, m2 in sorted(without.items(), key=lambda k: -k[1]):
        print(f"  without kind: {klass}: {m2 / 1e4:.1f} ha")


if __name__ == "__main__":
    main(Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "public" / "landscape")
