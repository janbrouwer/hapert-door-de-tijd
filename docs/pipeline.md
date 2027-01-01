<!-- Why: how to make the landscape files again; read before running or changing a script in `pipeline/`. -->

# Map pipeline

- The results are in Git. Only run this for newer data, another area or a changed script.
- Downloads go to `raw/`, which Git ignores. What is there is not fetched again; an interrupted download continues.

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
| Every year: the new aerial photo | add the year to `PHOTO_YEARS` in `src/landscape/aerial-photo.js`, and change the newest year that `test/landscape/aerial-photo.test.mjs` expects |
| an example of the format | `yarn demo <folder>`: made-up landscape; without a folder it writes to `public/landscape/`, but never over real data |
