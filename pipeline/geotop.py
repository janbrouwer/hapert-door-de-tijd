# Fetches TNO GeoTOP (the subsurface in blocks) within pipeline/area.geojson and writes public/subsurface/.
# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.2.0", "numpy"]
# ///
"""What is already in raw/ is not fetched again. An error, an incomplete answer or an unknown code stops the script.
Usage: yarn geotop [folder-with-landscape], for the check of the top against the heights from AHN5.
"""

import hashlib
import http.client
import json
import re
import shutil
import sys
import time
import urllib.request
from datetime import date
from functools import cache
from pathlib import Path

import numpy as np
from shapely import area, box, contains, intersection, prepare
from shapely.geometry import shape

ROOT = Path(__file__).resolve().parent.parent
URL = "https://www.dinodata.nl/opendap/GeoTOP/geotop.nc"
VERSION = "v01r6s1"  # GeoTOP 1.6.1. A new version also needs new code lists in pipeline/geotop-codes.json
RAW = ROOT / "raw" / "geotop" / VERSION
TARGET = ROOT / "public" / "subsurface"
VARIABLES = ("strat", "lithok")
EMPTY = {"strat": 0, "lithok": -127}  # _FillValue from the description of the source
BLOCK = 16  # columns from west to east per request
CELL, STEP = 100, 0.5


def fetch(url):
    request = urllib.request.Request(url, headers={"User-Agent": "hapert-door-de-tijd"})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(request, timeout=120) as response:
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
    temporary = path.with_name(path.name + ".part")
    temporary.write_bytes(content)
    temporary.rename(path)


@cache
def fetch_description():
    """Fetches the description and stops when the source is another version: otherwise two versions get mixed."""
    content = fetch(f"{URL}.das")
    if f"geotop {VERSION} " not in content.decode():
        raise SystemExit(f"The source is no longer version {VERSION}. Look at what changed and adapt this script")
    return content


def description():
    """The starting point of the grid."""
    path = RAW / "geotop.das"
    if not path.exists():
        save(path, fetch_description())
    text = path.read_text()
    return [float(re.search(rf"\n    {a} {{.*?actual_range \"(\S+) ", text, re.DOTALL)[1]) for a in "xyz"]


def read_block(content, name, axes):
    """An answer in DAP2: first the shape as text, then the values (XDR, Int16 in 4 bytes too) and the three axes."""
    heading, separator, data = content.partition(b"\nData:\n")
    shaped = tuple(len(a) for a in axes)
    expected = f"Int16 {name}[x = {shaped[0]}][y = {shaped[1]}][z = {shaped[2]}];"
    if not separator or expected not in heading.decode():
        raise SystemExit(f"Unexpected answer for {name}: {content[:300]!r}")
    position, parts = 0, []
    for count, kind in [(int(np.prod(shaped)), ">i4"), (shaped[0], ">i4"), (shaped[1], ">i4"), (shaped[2], ">f4")]:
        lengths = np.frombuffer(data, ">u4", 2, position) if len(data) >= position + 8 + 4 * count else [0, 0]
        if list(lengths) != [count, count]:
            raise SystemExit(f"Incomplete answer for {name}")
        parts.append(np.frombuffer(data, kind, count, position + 8))
        position += 8 + 4 * count
    if position != len(data) or any(not np.array_equal(d, a) for d, a in zip(parts[1:], axes)):
        raise SystemExit(f"The answer for {name} is not at the requested position")
    return parts[0].astype("i2").reshape(shaped)


def fetch_variable(name, zero, start, shaped):
    """All blocks of one variable, as [x, y, z]."""
    paths, blocks = [], []
    for i in range(start[0], start[0] + shaped[0], BLOCK):
        limits = [
            (i, min(i + BLOCK, start[0] + shaped[0]) - 1),
            (start[1], start[1] + shaped[1] - 1),
            (0, shaped[2] - 1),
        ]
        path = RAW / f"{name}_{'_'.join(f'{a}-{b}' for a, b in limits)}.dods"
        axes = [zero[k] + np.arange(a, b + 1) * (STEP if k == 2 else CELL) for k, (a, b) in enumerate(limits)]
        new = not path.exists()
        if new:
            fetch_description()
        content = (
            fetch(f"{URL}.dods?{name}" + "".join(f"%5B{a}:1:{b}%5D" for a, b in limits)) if new else path.read_bytes()
        )
        blocks.append(read_block(content, name, axes))  # check first, only then save
        if new:
            save(path, content)
            time.sleep(0.5)
        paths.append(path)
    return paths, np.concatenate(blocks)


def encode(strat, lithok, inside, numbers):
    """Per column from bottom to top: (count of blocks, unit, litho class). Empty air at the top drops out."""
    counts, layers = np.zeros(inside.shape, "<u2"), []
    for j, i in zip(*np.nonzero(inside)):
        filled = np.nonzero(strat[i, j])[0]
        height = filled[-1] + 1
        s, l = strat[i, j, :height], lithok[i, j, :height]
        start = np.flatnonzero(np.r_[True, (s[1:] != s[:-1]) | (l[1:] != l[:-1])])
        for a, n in zip(start, np.diff(np.r_[start, height])):
            empty = s[a] == EMPTY["strat"]
            layers.append((n, 255 if empty else numbers[s[a]], 255 if empty else l[a]))
        counts[j, i] = len(start)
    return counts, np.array(layers, [("n", "<u2"), ("unit", "u1"), ("litho_class", "u1")])


def check_back(folder, strat, lithok, inside, voxel_numbers):
    """Reads the output back and compares every block with the raw data."""
    counts = np.frombuffer((folder / "columns.bin").read_bytes(), "<u2").reshape(inside.shape)
    layers = np.frombuffer((folder / "layers.bin").read_bytes(), [("n", "<u2"), ("unit", "u1"), ("litho_class", "u1")])
    if not np.array_equal(counts > 0, inside) or counts.sum() != len(layers):
        raise SystemExit("The output does not have the columns of the area")
    position = 0
    for j, i in zip(*np.nonzero(inside)):
        n = int(counts[j, i])
        part = layers[position : position + n]
        position += n
        s, l = np.full(strat.shape[2], EMPTY["strat"], "i2"), np.full(strat.shape[2], EMPTY["lithok"], "i2")
        e, k = np.repeat(part["unit"], part["n"]), np.repeat(part["litho_class"], part["n"])
        s[: len(e)] = np.where(e == 255, EMPTY["strat"], np.take(voxel_numbers + [0] * (256 - len(voxel_numbers)), e))
        l[: len(k)] = np.where(k == 255, EMPTY["lithok"], k.astype("i2"))
        if not (np.array_equal(s, strat[i, j]) and np.array_equal(l, lithok[i, j])):
            raise SystemExit(f"The output differs from the source in column {i}, row {j}")


def check_terrain(landscape, boundary, origin, west, south, top):
    """Compares the top of GeoTOP with the mean AHN5 terrain level of every column that lies completely within the boundary."""
    if not (landscape / "meta.json").exists():
        print(f"Check with AHN5 skipped: no landscape in {landscape}. First run: yarn landscape")
        return
    meta = json.loads((landscape / "meta.json").read_text())
    if meta["origin"] != origin:
        raise SystemExit(f"The landscape in {landscape} has another origin: {meta['origin']}")
    cells, differences = {}, []
    for j, i in np.ndindex(top.shape):
        x, y = west + i * CELL, south + j * CELL
        if not contains(boundary, box(x, y, x + CELL, y + CELL)):
            continue
        # Level 2: cells of 400 m, points every 2 m, an edge of one point around it
        (ci, dx), (cj, dy) = divmod(int(x) - origin[0], 400), divmod(int(y) - origin[1], 400)
        if (ci, cj) not in cells:
            cells[ci, cj] = np.fromfile(landscape / "2" / str(ci) / f"{cj}.height", "<i2").reshape(203, 203)
        terrain_level = cells[ci, cj][dy // 2 + 1 : dy // 2 + 51, dx // 2 + 1 : dx // 2 + 51].mean() / 100
        differences.append(top[j, i] - terrain_level)
    v = np.array(differences)
    print(
        f"Top of GeoTOP minus AHN5, {len(v)} columns: median {np.median(v):+.2f} m, "
        f"90% within {np.percentile(np.abs(v), 90):.2f} m, largest {np.abs(v).max():.2f} m"
    )
    if abs(np.median(v)) > 0.5 or np.percentile(np.abs(v), 90) > 1.5:
        raise SystemExit("GeoTOP does not fit the terrain: the grid is in the wrong place or the source is wrong")


collected = json.loads((ROOT / "pipeline" / "area.geojson").read_text())
boundary = shape(next(f for f in collected["features"] if f["id"] == "outer-boundary")["geometry"])
prepare(boundary)
# The same origin as the landscape (pipeline/landscape.py, grid of 25.6 km)
origin = [round((boundary.bounds[k] + boundary.bounds[k + 2]) / 200) * 100 - 12800 for k in (0, 1)]

# The axes of the source give the left, bottom and south side of every block
zero = description()
start = [int((boundary.bounds[k] - zero[k]) // CELL) for k in (0, 1)]
shaped = [int(np.ceil((boundary.bounds[k + 2] - zero[k]) / CELL)) - start[k] for k in (0, 1)] + [313]
paths, data = [RAW / "geotop.das"], {}
for name in VARIABLES:
    new_paths, data[name] = fetch_variable(name, zero, start, shaped)
    paths += new_paths
strat, lithok = data["strat"], data["lithok"]
west, south = (zero[k] + start[k] * CELL for k in (0, 1))

x, y = np.meshgrid(west + np.arange(shaped[0]) * CELL, south + np.arange(shaped[1]) * CELL)
# A column counts when it really covers a piece of the area; only touching the edge is not enough
inside = area(intersection(box(x, y, x + CELL, y + CELL), boundary)) > 0
filled = (strat != EMPTY["strat"]).transpose(1, 0, 2)  # [row, column, height]
if not filled.any(2)[inside].all():
    raise SystemExit(f"{(~filled.any(2) & inside).sum()} columns within the area have no data")
if ((lithok == EMPTY["lithok"]) != (strat == EMPTY["strat"]))[inside.T].any():
    raise SystemExit("A block has a unit but no litho class, or the other way round")

codes = json.loads((ROOT / "pipeline" / "geotop-codes.json").read_text())
used = {name: [int(w) for w in np.unique(data[name][inside.T]) if w != EMPTY[name]] for name in VARIABLES}
for name, list_name in (("strat", "units"), ("lithok", "lithoClasses")):
    if unknown := [w for w in used[name] if str(w) not in codes[list_name]]:
        raise SystemExit(f"Codes without a name in pipeline/geotop-codes.json ({list_name}): {unknown}")
# From top to bottom in the stratigraphic order of TNO
voxel_numbers = sorted(used["strat"], key=lambda w: codes["units"][str(w)]["order"])
counts, layers = encode(strat, lithok, inside, {w: n for n, w in enumerate(voxel_numbers)})

visible = filled & inside[..., None]
total = visible.sum()
top = zero[2] + (shaped[2] - np.argmax(filled[..., ::-1], axis=2)) * STEP


def legend(list_name, name, values):
    count = {w: int(((data[name].transpose(1, 0, 2) == w) & visible).sum()) for w in values}
    for w in values:
        c = codes[list_name][str(w)]
        print(f"  {c['code']:12} {count[w] / total:6.1%}  {c['name']}")
    return [{"number": w, **{k: codes[list_name][str(w)][k] for k in ("code", "name", "color")}} for w in values]


meta = {
    "source": "geotop",
    "version": VERSION,
    "origin": origin,
    "west": int(west) - origin[0],
    "south": int(south) - origin[1],
    "cellSize": CELL,
    "columns": shaped[0],
    "rows": shaped[1],
    "bottom": zero[2],
    "step": STEP,
    "units": legend("units", "strat", voxel_numbers),
    "lithoClasses": legend("lithoClasses", "lithok", used["lithok"]),
}
new = RAW.parent / "subsurface.new"  # not in public/, because Vite takes everything there
shutil.rmtree(new, ignore_errors=True)
new.mkdir(parents=True)
(new / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, separators=(",", ":")))
(new / "columns.bin").write_bytes(counts.tobytes())
(new / "layers.bin").write_bytes(layers.tobytes())
check_back(new, strat, lithok, inside, voxel_numbers)
check_terrain(
    Path(sys.argv[1]) if sys.argv[1:] else ROOT / "public" / "landscape",
    boundary,
    origin,
    west,
    south,
    np.where(inside, top, np.nan),
)
shutil.rmtree(TARGET, ignore_errors=True)
TARGET.parent.mkdir(exist_ok=True)
new.rename(TARGET)

path = ROOT / "pipeline" / "downloads.json"
overview = json.loads(path.read_text())
own = {
    "source": "geotop",
    "version": VERSION,
    "url": URL,
    "dataDate": "2025-05-01",
    "license": "CC0-1.0",
    "columnsWithinBoundary": int(inside.sum()),
    "blocksWithinBoundary": int(total),
    "retrieved": date.fromtimestamp(max(p.stat().st_mtime for p in paths)).isoformat(),
    "bbox": [int(west), int(south), int(west) + shaped[0] * CELL, int(south) + shaped[1] * CELL],
    "files": [
        {"name": p.name, "bytes": p.stat().st_size, "sha256": hashlib.sha256(p.read_bytes()).hexdigest()} for p in paths
    ],
}
overview["downloads"] = [d for d in overview["downloads"] if d["source"] != "geotop"] + [own]
path.write_text(json.dumps(overview, indent=1) + "\n")
size = sum(p.stat().st_size for p in TARGET.iterdir())
print(f"{inside.sum()} columns, {total} blocks, {len(layers)} layers, {size / 1e3:.0f} kB in public/subsurface/")
