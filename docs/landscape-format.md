# Landscape format

What a program that writes, or code that reads, `public/landscape/` and `public/subsurface/` must keep to.

- Made by `pipeline/`: change the script, not the file. How to run it: [pipeline.md](pipeline.md).
- Without `public/landscape/meta.json` the viewer shows a made-up landscape (`src/landscape/demo.js`). Without `public/subsurface/` it draws a schematic soil.

## Grid

- Positions are metres from `origin`: x to the east, y to the north.
- `origin` is a point in the Dutch grid (EPSG:28992), in whole hundreds of metres. Position + `origin` = Dutch grid.
- Heights are metres NAP, unless a table says otherwise.
- A cell of level `n` is 100 m x 2^n wide. One level higher: cell twice as wide, half the detail.
- `size` is 100 m times a power of two; the widest cell is at most a quarter of it.
- Column and row of a cell count from 0 at `origin`, to the east and to the north.
- Aerial photos and old maps are fetched live with `origin`: a wrong `origin` puts them in the wrong place.

## Files

| Path | Required |
|---|---|
| `public/landscape/meta.json` | yes |
| `public/landscape/buildings.json` | yes |
| `public/landscape/<level>/<column>/<row>.height` | yes, for every cell |
| `public/landscape/<level>/<column>/<row>.json` | yes, for every cell |
| `public/landscape/<level>/<column>/<row>.webp` | with `relief` |
| `public/landscape/trees/all.json`, `public/landscape/trees/<cell>.json` | with `trees` |
| `public/landscape/smooth.bin` | with `smooth` |
| `public/landscape/parcels.json` | with `hasParcels` |
| `public/landscape/addresses.json` | no |
| `public/landscape/demolished.json` | no; input for `yarn demolished`, the viewer does not read it |
| `public/subsurface/meta.json`, `public/subsurface/columns.bin`, `public/subsurface/layers.bin` | all three or none |

- Every level from `minLevel` to `maxLevel` has every cell that touches `boundary`.

## `public/landscape/meta.json`

| Key | Value | Without it |
|---|---|---|
| `origin` | `[x, y]` in the Dutch grid | required |
| `size` | side of the whole square, metres | required |
| `maxLevel` | coarsest level | required |
| `baseHeight` | height drawn as zero, about the average ground level | required |
| `sources` | source ids in `data/sources/`; the credits come from it | required |
| `minLevel` | finest level | 0 |
| `cells` | per level a list of `"column/row"` | all cells must exist |
| `boundary` | list of areas, each a list of closed rings: outer edge, then holes | terrain in the whole square |
| `lines` | list of `kind` (`village`, `municipality`), `text` for the legend, `paths` (lists of positions) | no boundary lines |
| `mapFrom` | first year for which the drawn map holds; before it the viewer shows the old map | the old map in every year |
| `mapYear` | year of the data behind the drawn map | no year of the map in view |
| `heightYear` | year in which the heights were measured | no height year in view, no relief on photo and old map |
| `trees` | `{ "years": [2011, 2017, 2021, 2024] }`: per height flight (AHN2 up to AHN5) the last year of that flight; set only when `trees/` exists. The viewer shows the trees of a flight until the year of the next one, and those of the last flight stay. In a year before the first it shows only the old trees, see `trees/` | the viewer does not offer trees |
| `hasParcels` | `true` | the viewer does not offer parcels |
| `countWithoutModel` | number of buildings left out because no 3D model exists | |
| `relief` | `neutral`, `pixels`, `border`, see Relief | no relief |
| `smooth` | `west`, `south`, `cellSize`, `columns`, `rows`, see Smooth ground | reconstructions get the ground of now |
| `demo` | `true` for the made-up landscape | real data |

- Where the village boundary is also the municipal boundary, only the `municipality` line has it.

## Height: `.height`

- 203 x 203 signed 16-bit numbers, little-endian, centimetres NAP.
- First row is the southernmost; every row runs from west to east.
- The inner 201 x 201 points run from edge to edge of the cell; step = cell width / 200.
- Around them lies one row of points of the neighbour, for light without seams.
- Neighbours must have equal points on their shared edge, otherwise gaps show.
- AHN has holes under buildings and water: fill them first.

## Relief: `.webp`

- One grey image per cell, `pixels` + 2 x `border` wide and high; the border belongs to the neighbours.
- First row is the northernmost, unlike `.height`.
- Map colour x grey / `neutral`, in sRGB. In linear colour raise the factor to the power 2.2. Load the image without colour conversion.
- With the rows flipped, point `(u, v)` of the cell, 0 to 1 from the south-west corner, lies at `(border + u x pixels) / (pixels + 2 x border)`, and the same for `v`.
- Flat ground is exactly `neutral`. Under buildings and water nothing was measured: flat there too.

## Map areas: `.json` per cell

A list in drawing order: later lies on top.

| Key | Value |
|---|---|
| `kind` | `field`, `grassland`, `pasture`, `heath`, `woodland`, `greenery`, `yard`, `sand`, `water`, `sand-path`, `verge`, `road`, `cycle-path`, `sidewalk`, `paved`, `other` |
| `rings` | outer edge, then holes |
| `from` | first year, or `null` for no start |
| `to` | first year in which the area is gone, or `null` for no end |
| `tint` | fixed whole number per area, for small colour differences |

- `to` differs from `to` of a building, which is the last year it stands.
- The table from BGT class to `kind` is `TABLE` in `pipeline/land_use.py`. A class without a fitting `kind` is left out and shows as neutral ground.
- `from` is `mapFrom`, not the year in which something was laid out. A new version of an object in the BGT is often a correction: take it as a change only when an aerial photo or AHN confirms it.

## Smooth ground: `smooth.bin`

- Ground for reconstructions of before the cadastre: the shape of now without roads, ditches and dikes. Not a measured old height.
- `columns` x `rows` signed 16-bit numbers, little-endian, centimetres NAP. First row is the southernmost, from west to east.
- `west`, `south`: south-west corner of the first square, metres from `origin`.
- Every number belongs to the middle of a square of `cellSize` metres.

## `buildings.json`

| Key | Value |
|---|---|
| `id` | BAG number, 16 digits as text; `bag` of a place in `data/places/` refers to it |
| `x`, `y` | middle, metres from `origin` |
| `groundLevel` | metres NAP |
| `from` | year of construction |
| `fromRange` | `[earliest, latest]`, `null` for unknown; without it exactly `from` |
| `to` | last year in which it stands, or `null` |
| `toRange` | `[earliest, latest]`, `null` for unknown; only with `to` |
| `certainty` | 0 reconstruction, 1 possible, 2 probable, 3 certain |
| `style` | `thatch`, `tiles`, `barn`, `new`; a choice of colour, not a fact |
| `source` | source id or list |
| `blockSources` | sources of outline, height and demolition; only for a demolished building drawn as a block |
| `faces` | list of `[kind, ring, hole, ...]`, `kind` is `roof` or `wall` |

- Points in `faces` are `[x, y, z]`: x and y from `origin`, z in metres above `groundLevel`. Leave out the floor.
- A building without a 3D model is left out and counted in `countWithoutModel`.
- For a block, `certainty` is about the height: 1 when it was estimated.

## `addresses.json`

BAG number to a list of addresses. A building without an address is missing.

| Key | Value |
|---|---|
| `address` | street and number |
| `locality` | village |
| `postcode` | left out when unknown |
| `withdrawn` | `true`: no longer in use |

## `demolished.json`

| Key | Value |
|---|---|
| `id` | BAG number |
| `yearBuilt` | year, or `null` when the BAG does not know it |
| `documentDate` | date of the document in the register; never show it as the date of demolition |
| `rings` | outline, then holes |

- The BAG exists since about 2010: buildings demolished earlier are missing.

## `trees/`

The single trees of the four height flights, the felled ones too. `yarn landscape` keeps them as long as origin and boundary stay the same.
Not every entry is a tree.
A cell `"i_j"` is 400 x 400 m from `origin`. All sizes are whole decimeters; x and y from the south west corner of the cell, z above the ground.

`all.json`: all trees together, per cell a flat list with thirteen numbers per tree. Enough for the simple shape and the trunk.

```json
{ "26_25": [670, 2330, 120, 80, 30, 0, -18, 5, 5267536, 0, 60, 85, 100] }
```

| Place | Meaning |
|---|---|
| 0, 1 | middle of the crown |
| 2 | height |
| 3 | width of the crown |
| 4 | bottom of the crown |
| 5 | kind: 0 unknown, 3 a tree in woodland, 10 or higher: the entry at position (number minus 10) of `src/landscape/special-trees.json`. Add new entries at the end: the files hold the position |
| 6, 7 | trunk, from the middle of the crown |
| 8 | colour of the leaves on the aerial photo of the summer of 2025 (source `luchtfoto-pdok`), one number `0xRRGGBB` (sRGB). For a felled tree the colour comes from an earlier photo |
| 9 to 12 | height at every flight in `trees.years` of `meta.json`, a whole number from 0 to 100: the percentage of number 2. 0: the tree is not there then, but an old tree that the first flight missed gets the height of the next one. Only the height changes, not the width |

- An old tree (`planted` or `drawnFrom`) is drawn from that year. Before the first flight the viewer grows it to its size; the sizes in between are estimated.
- A tree with `measured` has 0 four times: numbers 2 to 4 are its size in that year, and the viewer draws it at full height.

`<cell>.json`: per tree, in the same order as in `all.json`, the blobs of its crown, six numbers per blob (x, y, z and three radii).
An empty list: no blobs, the viewer then takes one blob the size of the crown.

```json
[[670, 2330, 70, 30, 30, 20], []]
```

`src/landscape/special-trees.json`: the trees we know more about.

| Key | Meaning |
|---|---|
| `name` | which tree or row of trees |
| `planted` | `[earliest, latest]` or `null`; without `drawnFrom` the viewer takes the middle, rounded down |
| `drawnFrom` | the year the tree starts to grow on the map, when not the middle of `planted` |
| `until` | the last year it stood, or `null` |
| `measured` | year of the size, only for a tree that no flight shows |
| `source`, `certainty` | how we know, and how sure |

Not in here: other trees that were gone before the first height flight, kinds and seasons, and woodland as a closed canopy.

## `parcels.json`

| Key | Value |
|---|---|
| `name` | cadastral municipality, section and number |
| `rings` | outer edge, then holes, cut off at `boundary` |

- Only shape and name. Never owner, area or value.

## `public/subsurface/meta.json`

| Key | Value |
|---|---|
| `source`, `version` | source id and version of the soil model |
| `origin` | must equal `origin` of the landscape, otherwise the viewer ignores the soil |
| `west`, `south` | south-west corner of the first column, metres from `origin` |
| `cellSize` | side of a column, metres |
| `columns`, `rows` | size of the grid |
| `bottom` | bottom of the lowest block, metres NAP |
| `step` | height of a block, metres |
| `units` | geological units, from top to bottom in the order of TNO |
| `lithoClasses` | kinds of soil |

- Entries of `units` and `lithoClasses`: `number`, `code`, `name`, `color` as `[red, green, blue]`, 0 to 255. Only what occurs in the area.
- Every `code` in `units` must be in `data/subsurface.yaml`, otherwise `yarn check` stops.
- `bottom` can be 0.25 m too high: we read the height in the source as the bottom of a block, because the top then fits AHN5.

## `columns.bin` and `layers.bin`

- `columns.bin`: per column one unsigned 16-bit number, little-endian: how many layers it has; 0 is outside the area. First row is the southernmost, from west to east.
- `layers.bin`: the layers of all columns in that same order, per column from bottom to top, 4 bytes each:

| Bytes | Value |
|---|---|
| 0 and 1 | number of blocks, unsigned, little-endian |
| 2 | place in `units`, counted from 0 |
| 3 | `number` in `lithoClasses` |

- 255 in both byte 2 and byte 3 is an empty block. Above the last layer is air.
