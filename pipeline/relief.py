# Makes per cell a gray relief image from AHN5 at 0.5 m: visible sky plus shadow from four directions.
# /// script
# requires-python = "==3.11.*"
# dependencies = ["rvt-py==2.2.3", "numpy", "scipy", "rasterio", "shapely", "pillow"]
# [tool.uv]
# # Only rvt.vis is needed: we do not install the heavy packages that rvt-py names besides
# override-dependencies = ["gdal; sys_platform == 'nooit'", "geopandas; sys_platform == 'nooit'", "jupyter; sys_platform == 'nooit'", "matplotlib; sys_platform == 'nooit'", "pandas; sys_platform == 'nooit'"]
# ///
"""Runs from landscape.py, on the tiles in raw/ and the cells in meta.json."""

import json
import math
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import rasterio
import rvt.vis
from PIL import Image
from rasterio.features import rasterize
from rasterio.fill import fillnodata
from rasterio.transform import from_origin
from rasterio.windows import Window
from scipy.ndimage import binary_opening, gaussian_filter
from shapely import buffer, prepare
from shapely.geometry import box, shape

ROOT = Path(__file__).resolve().parent.parent
RAW_AHN = ROOT / "raw" / "ahn" / "AHN5" / "dtm"

SOURCE = 0.5  # meters per point of AHN
INSIDE = 800  # pixels from edge to edge of every cell: at the finest level one per point of AHN
MARGIN = 16  # pixels of the neighbouring cell around it, against seams
NEUTRAL = 204  # gray of flat terrain: the map color times gray / NEUTRAL
QUALITY = 80  # of WebP

SEARCH = 400  # this far (in points of 0.5 m) the filling of holes looks for measured points
SMOOTH = 10  # times smoothing what was filled in
NOISE = 1  # sigma in points against measurement noise
RADIUS = 20  # search radius of the visible sky, in points (10 m)
COMPUTE_MARGIN = RADIUS + 16  # points around over which shadow and blur count
PADDING = SEARCH + SMOOTH + COMPUTE_MARGIN  # this much neighbouring terrain a block needs for the same outcome
SUN = 35  # height of the sun in degrees
DIRECTIONS = (225, 270, 315, 360)  # from the southwest up to and including the north
EXAGGERATION = 4  # the land is so flat that we enlarge height differences for the shadow
SHADOW_STRENGTH = 220  # gray values per unit of difference with flat terrain
SKY_STRENGTH = 320  # gray values per unit of invisible sky


def read_block(x, y, size):
    """AHN from x - padding to x + size + padding, north up. What is missing is NaN."""
    n = round(size / SOURCE) + 2 * PADDING
    left, top = x - PADDING * SOURCE, y + size + PADDING * SOURCE
    block = np.full((n, n), np.nan, "float32")
    for tx in range(math.floor(left / 1000) * 1000, math.ceil(left + n * SOURCE), 1000):
        for ty in range(math.floor((top - n * SOURCE) / 1000) * 1000, math.ceil(top), 1000):
            path = RAW_AHN / f"{tx}_{ty}.tif"
            if not path.exists():
                continue
            column, row = round((tx - left) / SOURCE), round((top - ty - 1000) / SOURCE)
            k0, k1, r0, r1 = max(column, 0), min(column + 2000, n), max(row, 0), min(row + 2000, n)
            if k0 < k1 and r0 < r1:
                with rasterio.open(path) as source:
                    part = source.read(1, window=Window(k0 - column, r0 - row, k1 - k0, r1 - r0), masked=True)
                block[r0:r1, k0:k1] = part.filled(np.nan)
    return block


def fill(block):
    """Fill holes under buildings and water smoothly from the edges. Also gives what lies too far from a measured point."""
    measured = np.isfinite(block)
    if not measured.any():
        return np.zeros_like(block), ~measured
    filled = fillnodata(
        np.where(measured, block, -9999).astype("float32"),
        mask=measured.astype("uint8"),
        max_search_distance=SEARCH,
        smoothing_iterations=SMOOTH,
    )
    empty = filled == -9999
    filled[empty] = np.median(block[measured])
    return filled, empty


def sky(height):
    return rvt.vis.sky_view_factor(height, SOURCE, svf_n_dir=16, svf_r_max=RADIUS)["svf"]


def shadow(height):
    """Mean of four sun positions, relative to flat terrain."""
    four = sum(
        rvt.vis.hillshade(height, SOURCE, SOURCE, sun_azimuth=a % 360, sun_elevation=SUN, ve_factor=EXAGGERATION)
        for a in DIRECTIONS
    )
    return four / len(DIRECTIONS) - math.sin(math.radians(SUN))


def gray(height):
    value = NEUTRAL + SHADOW_STRENGTH * shadow(height) - SKY_STRENGTH * (1 - sky(height))
    return np.clip(np.round(value), 0, 255).astype("uint8")


def shrink(image):
    """Mean of every four pixels, in strips to keep the memory small."""
    result = np.empty((image.shape[0] // 2, image.shape[1] // 2), "uint8")
    for r in range(0, result.shape[0], 1000):
        s = image[2 * r : 2 * r + 2000].astype("uint16")
        result[r : r + 1000] = (s[::2, ::2] + s[1::2, ::2] + s[::2, 1::2] + s[1::2, 1::2] + 2) // 4
    return result


def flat_where_nothing_measured(image, hole):
    """Under buildings and water we know nothing: there the image runs softly to the neutral gray."""
    large = binary_opening(hole, np.ones((9, 9)))  # narrow ditches keep their shadow, otherwise they get speckled
    part = np.maximum(gaussian_filter(large.astype("float32"), 3) * 2, large).clip(0, 1)
    return np.round(image + part * (NEUTRAL - image.astype("float32"))).astype("uint8")


def make_block(x, y, size, boundary):
    """Gray at 0.5 m of the square with bottom left (x, y), and which part within the boundary is filled in."""
    block = read_block(x, y, size)
    height, empty = fill(block)
    innermost = slice(PADDING, -PADDING)
    roomy = slice(PADDING - COMPUTE_MARGIN, -(PADDING - COMPUTE_MARGIN))
    core = slice(COMPUTE_MARGIN, -COMPUTE_MARGIN)
    image = gray(gaussian_filter(height[roomy, roomy], NOISE))
    image = flat_where_nothing_measured(image, np.isnan(block[roomy, roomy]))[core, core]
    n = image.shape[0]
    position = from_origin(x, y + size, SOURCE, SOURCE)
    # Well outside the boundary no terrain is drawn: flat gray costs almost nothing
    image[rasterize([buffer(boundary, 100)], (n, n), transform=position) == 0] = NEUTRAL
    inside = rasterize([boundary], (n, n), transform=position) == 1
    holes = inside & np.isnan(block[innermost, innermost])
    return image, int(holes.sum()), int(inside.sum()), int((inside & empty[innermost, innermost]).sum())


def make_tile(request):
    x, y, boundary = request
    image, *counts = make_block(x, y, 1000, boundary)
    return x, y, image, counts


def empty_grid(side):
    """A gray face for the whole grid of one level, north up, with a margin around it."""
    return np.full((side + 2 * MARGIN,) * 2, NEUTRAL, "uint8")


def cut(grid, i, j):
    """The image of cell (i, j) with margin. Rows count from the north, cells from the south."""
    row, column = len(grid) - 2 * MARGIN - (j + 1) * INSIDE, i * INSIDE
    return grid[row : row + INSIDE + 2 * MARGIN, column : column + INSIDE + 2 * MARGIN]


def check_blocks(x, y, boundary):
    """Proves that the outcome does not depend on how the raster is divided into blocks: a shifted block gives the same."""
    a = make_block(x, y, 1000, boundary)[0]
    b = make_block(x + 500, y + 300, 1000, boundary)[0]
    # y runs up, rows run down
    assert np.array_equal(a[:1400, 1000:], b[600:, :1000]), "the relief differs at a block edge"


def check_flat():
    flat = np.full((64, 64), 30, "float32")
    assert (gray(flat) == NEUTRAL).all(), "flat terrain does not give the neutral gray"


def check_cells(target, cells):
    """Every cell has an image, and neighbouring cells are equal (after compression) on the shared strip."""
    for n, entries in cells.items():
        images = {}
        for key in entries:
            path = target / n / f"{key}.webp"
            assert path.exists(), f"no relief image for {path}"
            images[tuple(map(int, key.split("/")))] = np.asarray(Image.open(path).convert("L"), "int16")
        for (i, j), a in images.items():
            assert a.shape == (INSIDE + 2 * MARGIN,) * 2
            for neighbor, mine, theirs in (
                ((i + 1, j), a[:, -2 * MARGIN :], lambda b: b[:, : 2 * MARGIN]),
                ((i, j + 1), a[: 2 * MARGIN], lambda b: b[-2 * MARGIN :]),
            ):
                if neighbor in images:
                    other = theirs(images[neighbor])
                    difference = np.abs(mine - other).mean()
                    # Only the compression may make a difference, and shifted by one pixel it always fits worse
                    shifted = np.abs(mine[1:, 1:] - other[:-1, :-1]).mean()
                    assert difference < 5 and difference <= shifted + 0.1, (
                        f"seam at level {n}, cell {i}/{j} and {neighbor}: {difference:.1f}"
                    )


if __name__ == "__main__":
    target = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "public" / "landscape"
    meta = json.loads((target / "meta.json").read_text())
    ox, oy, size = *meta["origin"], meta["size"]
    boundary = shape(
        {
            "type": "MultiPolygon",
            "coordinates": [[[(a + ox, b + oy) for a, b in ring] for ring in face] for face in meta["boundary"]],
        }
    )
    prepare(boundary)
    tiles = [tuple(map(int, p.stem.split("_"))) for p in sorted(RAW_AHN.glob("*.tif"))]
    tiles = [
        (x, y)
        for x, y in tiles
        if box(x, y, x + 1000, y + 1000).distance(boundary) < 100 and ox <= x < ox + size and oy <= y < oy + size
    ]

    check_flat()
    check_blocks(*min(tiles, key=lambda t: box(*t, t[0] + 1000, t[1] + 1000).distance(boundary.centroid)), boundary)

    side = round(size / SOURCE)
    grid = empty_grid(side)
    holes = inside = too_far = 0
    with ProcessPoolExecutor(3) as concurrent:
        for x, y, image, (g, b, v) in concurrent.map(make_tile, [(x, y, boundary) for x, y in tiles]):
            row, column = round((oy + size - y - 1000) / SOURCE) + MARGIN, round((x - ox) / SOURCE) + MARGIN
            grid[row : row + len(image), column : column + len(image)] = image
            holes, inside, too_far = holes + g, inside + b, too_far + v

    for n in sorted(meta["cells"], key=int):  # each level is half as fine as the previous one
        for key in meta["cells"][n]:
            i, j = map(int, key.split("/"))
            Image.fromarray(cut(grid, i, j)).save(target / n / f"{key}.webp", quality=QUALITY, method=6)
        side //= 2
        coarser = empty_grid(side)
        coarser[MARGIN:-MARGIN, MARGIN:-MARGIN] = shrink(grid[MARGIN:-MARGIN, MARGIN:-MARGIN])
        grid = coarser

    check_cells(target, meta["cells"])
    meta["relief"] = {"neutral": NEUTRAL, "pixels": INSIDE, "border": MARGIN}
    (target / "meta.json").write_text(json.dumps(meta))
    mb = sum(p.stat().st_size for p in target.rglob("*.webp")) / 1e6
    print(
        f"Relief: {sum(map(len, meta['cells'].values()))} images, {mb:.1f} MB; "
        f"{holes / inside:.1%} within the boundary filled in, of which {too_far * SOURCE**2:.0f} m2 too far from a measured point (flat gray)"
    )
