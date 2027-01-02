# Makes public/landscape/smooth.bin: today's terrain smoothed, for reconstructions of before the cadastre.
# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "scipy", "rasterio", "shapely"]
# ///
"""A median over 150 m removes roads, ditches, dikes and heaps and keeps stream valleys, fields and dune ridges.

Runs from landscape.py, or on its own on an existing landscape: uv run pipeline/smooth.py
"""

import json
import sys
import warnings
from pathlib import Path

import numpy as np
from rasterio.features import rasterize
from rasterio.transform import from_origin
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates, median_filter
from shapely.geometry import shape

FINE = 10  # meters per point on which the filtering happens
RADIUS = 150  # of the median. At 80 m the motorway stays visible, at 250 m the stream valleys fade
SOFT = 40  # sigma in meters of the blur afterwards
CELL = 25  # meters per point of the grid that the viewer reads

target = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / "public" / "landscape"
meta = json.loads((target / "meta.json").read_text())
boundary = shape({"type": "MultiPolygon", "coordinates": meta["boundary"]})
west, south = (int(v - 100) // 100 * 100 for v in boundary.bounds[:2])
east, north = (int(v + 100) // 100 * 100 + 100 for v in boundary.bounds[2:])

# The finest level, as one raster with the southernmost row first
n = meta.get("minLevel", 0)
size = 100 * 2**n
step = size // 200
assert step and FINE % step == 0, (
    f"minLevel {n} does not fit: the points lie every {size / 200:g} m and {FINE} m must be a multiple of that"
)
raw = np.full(((north - south) // step, (east - west) // step), np.nan, "float32")
for key in meta["cells"][str(n)]:
    i, j = map(int, key.split("/"))
    cell = np.frombuffer((target / str(n) / f"{key}.height").read_bytes(), "<i2").reshape(203, 203)[1:201, 1:201] / 100
    k, r = (i * size - west) // step, (j * size - south) // step
    part = raw[max(r, 0) : max(r + 200, 0), max(k, 0) : max(k + 200, 0)]
    part[...] = cell[max(-r, 0) :, max(-k, 0) :][: part.shape[0], : part.shape[1]]
# Outside the boundary the height is not measured: it does not count
raw[rasterize([boundary], raw.shape, transform=from_origin(west, south, step, -step)) == 0] = np.nan

per = FINE // step
squares = raw[: raw.shape[0] // per * per, : raw.shape[1] // per * per]
squares = (
    squares.reshape(squares.shape[0] // per, per, -1, per)
    .swapaxes(1, 2)
    .reshape(squares.shape[0] // per, -1, per * per)
)
warnings.filterwarnings("ignore", "All-NaN")  # squares outside the boundary stay empty
coarse = np.nanmedian(squares, 2)
empty = np.isnan(coarse)
coarse = coarse[
    tuple(distance_transform_edt(empty, return_distances=False, return_indices=True))
]  # nearest measured point

r = RADIUS // FINE
yy, xx = np.mgrid[-r : r + 1, -r : r + 1]
smooth = gaussian_filter(median_filter(coarse, footprint=xx**2 + yy**2 <= r**2, mode="nearest"), SOFT / FINE)

columns, rows = (east - west) // CELL, (north - south) // CELL
centers = lambda count: (np.arange(count) + 0.5) * CELL / FINE - 0.5
points = map_coordinates(smooth, np.meshgrid(centers(rows), centers(columns), indexing="ij"), order=1, mode="nearest")
assert np.isfinite(points).all() and coarse.min() - 1 <= points.min() and points.max() <= coarse.max() + 1, (
    "impossible heights"
)

(target / "smooth.bin").write_bytes(np.round(points * 100).astype("<i2").tobytes())
meta["smooth"] = {"west": west, "south": south, "cellSize": CELL, "columns": columns, "rows": rows}
(target / "meta.json").write_text(json.dumps(meta))
difference = np.abs(coarse - smooth)[~empty]
print(
    f"Smooth terrain: {columns} x {rows} points of {CELL} m, {(target / 'smooth.bin').stat().st_size / 1e3:.0f} kB; "
    f"difference with now: median {np.median(difference):.2f} m, 99% below {np.percentile(difference, 99):.2f} m"
)
