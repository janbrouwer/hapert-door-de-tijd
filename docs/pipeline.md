<!-- Why: how to make the landscape files again; read before running or changing a script in `pipeline/`. -->

# Map pipeline

- The results are in Git. Only run this for newer data, another area or a changed script.
- Downloads go to `raw/`, which Git ignores. What is there is not fetched again; an interrupted download continues.
- `pipeline/downloads.json` holds the size and date of downloads; `yarn area` and `yarn old-maps` write nothing there. One full run fetches hundreds of megabytes.

Order, from an empty `raw/`:

| Step | Command | Downloads | Writes |
|---|---|---|---|
| 1 | `yarn area` | boundaries (BAG, Kadaster) and parcels | `pipeline/area.geojson`, parcels in `raw/` |
| 2 | `yarn landscape` | AHN5 heights, 3DBAG buildings, and all of the table below | all of `public/landscape/`, `pipeline/downloads.json` |
| 3 | `yarn geotop` | GeoTOP soil model | `public/subsurface/`, `pipeline/downloads.json` |
| 4 | `yarn old-maps` | Topotijdreis tiles of every year | `src/landscape/old-maps.json` |
| 5 | `yarn data` | nothing | checks that every source and soil layer of the map is in `data/` |

- Step 2 needs the parcels of step 1 from the same day as `pipeline/area.geojson`. So with an empty `raw/`, always run step 1 first.
- Step 2 builds in `raw/` and replaces `public/landscape/` only when everything succeeded.
- The tree files in `public/landscape/trees/` are made outside this repository, from the AHN2 to AHN5 height measurements, the BGT, the BAG and the aerial photos of PDOK; the repository holds the result.
- `yarn landscape` keeps the existing tree files as long as origin and boundary stay the same.
- Step 3 compares its result with the heights of step 2, so it comes after it.

`yarn landscape` runs these itself, in this order. Each also runs alone on the existing landscape:

| Command | Downloads | Writes in `public/landscape/` |
|---|---|---|
| `yarn relief` | nothing; reads the AHN5 files in `raw/` | `.webp` per cell, `relief` in `meta.json` |
| `yarn land-use` | BGT | `.json` per cell, `mapFrom` and `mapYear` in `meta.json` |
| `uv run pipeline/smooth.py` | nothing | `smooth.bin`, `smooth` in `meta.json` |
| `yarn addresses` | BAG | `addresses.json`, `demolished.json` |
| `yarn demolished` | windows from AHN2 to AHN5 | the demolished buildings in `buildings.json` |

| You want | Do first |
|---|---|
| newer BAG or BGT data | remove `raw/bag/` or `raw/bgt/` |
| newer 3DBAG or GeoTOP | change the version in `pipeline/landscape.py` or `pipeline/geotop.py`; GeoTOP also needs new code lists in `pipeline/geotop-codes.json` |
| another area | change `pipeline/area.py`, remove `raw/bag/` and `raw/bgt/`, run all steps: the origin of the grid can move, and landscape and soil must have the same one. `GONE` in `src/view/trees.js` is fixed to Hapert |
| to check all old map years again | remove `raw/topotijdreis/` |
| Every year: the new aerial photo | add the year to `PHOTO_YEARS` in `src/landscape/aerial-photo.js`, and change the newest year that `test/landscape/aerial-photo.test.mjs` expects |
| an example of the format | `yarn demo <folder>`: made-up landscape; without a folder it writes to `public/landscape/`, but never over real data |
