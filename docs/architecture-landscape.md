<!-- Why: why the landscape is drawn as it is; read the row of what you change before changing it. -->

# Architecture: what is drawn

- How the parts fit together, and the choices on area and time, loading, tapping, stories and photos: [architecture.md](architecture.md).

## Choices

"Not" in the middle column names what was rejected.

### Drawn map, aerial photos and old maps

| Chosen | Why | Where |
|---|---|---|
| The drawn map is painted in the browser per cell | it stays sharp, and 1832 gets the same style as now | `src/view/map.js`: `drawMap`; `src/view/cell.js`: `TEXTURE_SIZE` |
| The newest photo up to the chosen year. Before 2016 that of 2016, ever grayer, fully gray in 2002; none before the cadastre | there are no open photos from before 2016 | `src/landscape/aerial-photo.js`: `PHOTO_YEARS`, `photoYearFor`, `photoGrayness` |
| The mix of map and photo is the wish of the visitor from 2016 on. Before that it goes to the map by itself, all map in 1990. Set there, it holds in that year and fades over the same 25 years further back | the slider always shows what is on the screen | `src/landscape/aerial-photo.js`: `photoMix`, `terrainStrength`, `FADED`, `DURATION`; `src/view/base-map.js`: `selectMix` |
| Roofs show the same photo, read straight from above, only if the building stood in the photo year. They follow the wish, not the fading | not in the view modes for certainty and construction period | `src/view/buildings.js`: `vPhoto` |
| A photo of 256, 512 or 1024 pixels per cell, after the pixels the cell takes on the screen; in photo mode always 1024. Zooming out fetches no smaller one | sharp without more requests than needed | `src/landscape/aerial-photo.js`: `photoSize` |
| When 1024 is not sharp enough: one photo of the visible ground after 300 ms of rest, in parts when needed | PDOK gives at most 2500 pixels per request | `src/view/tile-images.js`: `followDetail`; `src/landscape/aerial-photo.js`: `detailRequest`, `MAX_PIXELS`, `SERVICE_PIXELS`, `SHARP_ENOUGH` |
| First a coarse photo of 128 pixels, unless 256 is enough; a cell out of view gets only that one | cells in view do not wait for cells out of view | `src/view/cell-images.js`: `COARSE`, `NO_COARSE` |
| The browser keeps the last 300 photos and 600 old map tiles | PDOK does not say how long a photo stays valid | `src/landscape/aerial-photo.js`: `KEPT`; `src/landscape/old-map.js`: `fetchTile` |
| "Kaart" is the old map of the chosen year, and from `mapFrom` on the drawn map | the drawn map only holds the land of now | `src/landscape/old-map.js`: `oldMapYearFor`, `mapFrom` |
| Only levels 9 to 11 of the old maps | together one map series; coarser levels show another map | `src/landscape/old-map.js`: `OLD_MAP_LEVELS` |
| At most 8 tiles at a time, the coarse ones of all cells first | the browser refuses hundreds at once | `src/landscape/old-map.js`: `PARALLEL`, `fetchTile` |
| When the old maps cannot be reached, the drawn map shows until another year or a move of the mix slider | a failed tile has been asked twice by then | `src/view/base-map.js`: `oldMapGone` |
| The old map lies on the ground only, without contact shadow | it has its own buildings | `src/view/cell.js`: `uOldMapTexture` |
| Up to 1881 the map from the service of 1864, named "Kaart van rond 1850" on the screen | 1850, 1853 and 1863 show the same drawing, shifted (north of y = 375000 about 45 m south in 1850, south of it about 20 m in 1850 and 1853); 1864 fits the roads of now best, still about 50 m off. Not 1815: a rough sketch, about 100 m off | `pipeline/old-maps.mjs`: `FIRST`; `src/landscape/old-map.js`: `oldMapDateText` |
| The maps of 1901 to 1953 are shifted, per sheet: the two sheets meet at y = 375000. Those of 1901 to 1949 and the north of 1952 are also made about 0.4% smaller | in the village they then lie 4 to 10 m off instead of 5 to 28 m (median, at places not used for the fit); south of the sheet edge this is less certain. Measured against roads and parcel edges on the maps from 1963 on, for 1953 also buildings that still stand. Not 1963 and later: about 6 m off or less. Not 1864 to 1900: too few places to compare. Not a scale per direction or a bent map: no better. At the sheet edge a strip of at most 13 m can show twice or be missing | `src/landscape/old-map.js`: `DEVIATION`, `oldMapPieces` |
| Relief lies on the drawn map in every year. On photo and old map it is full from the year of the height measurement and gone in 1990 | it is the relief of now: otherwise the motorway shows on a map of 1932. On photo and old map it is stronger, or it gets lost between colours, lines and letters | `src/view/cell.js`: `RELIEF_STRENGTH`, `RELIEF_PHOTO`, `RELIEF_OLD_MAP`, `SOFTER`; `src/landscape/aerial-photo.js`: `reliefStrength`, `FADED` |

- The year of an old map says when that version was available, not when the land was surveyed.

### Models and colours

| Chosen | Why | Where |
|---|---|---|
| Certainty belongs to a face, not to a building; faces below the chosen level are hidden, and made-up ones are hidden until the visitor asks for them | a facade can be measured while the back is a guess | `src/landscape/faces.js`: `makeFaces`; `src/view/material.js`: `uEvidence` |
| While made-up faces are hidden, the whole model has a warm tint, unless it has `ownColor` | otherwise it looks as if we know the colour of a part | `src/view/buildings.js`: `warm`, `ownColor` |
| Made-up faces are hatched, and below `probable` a colour is grayer | a guess must not look like a measurement. Not grayer: the windows and boiler of the tram, which would disappear or stand out | `src/view/buildings.js`: `vGuessed`; `src/view/material.js`: `kindColor`, `DARK` |
| No buttons for the certainty when the model has its own colours and every face is equally certain, at least `probable` | there is nothing to choose | `src/stories/card-content.js`: `modelParts` |
| A building is never brighter than the aerial photo: at most 0.6, orange roof tiles 1.2. A brighter colour is mixed with a gray that is equally light | see below | `src/view/material.js`: `MAX_SATURATION`, `MAX_ORANGE_TILES`, `muted` |
| Contact shadow follows the roof edges, 2.5 m wide, on cells up to 1600 m; for a model only from faces that are at least `probable` (tram: `possible`) | drawn per cell in its own texture on the graphics card. Not in the map itself: drawing and uploading that again was too slow while dragging | `src/view/contact-shadow.js`: `REACH`, `SHADOW_UP_TO`, `makeContactShadow`; `src/view/cell.js`: `CONTACT` |

- The measure for brightness of colour is (highest - lowest) / brightness, in linear rgb.
- 95% of the aerial photo of 2016, averaged over about 1.5 m, stays below 0.58. Brick on street photos of Hapert lies between 0.26 and 0.5.
- Of 4877 measured sloped roof faces the 9 brightest orange ones lie between 0.79 and 0.88. On the colour photo of the Mariaschool the tiles give 1.62.
- The colours for certainty, construction period, selection and soil have no limit. Those of the soil layers come from TNO: `color` in [landscape-format.md](landscape-format.md#publicsubsurfacemetajson). All others are our own.

### Demolished buildings

| Chosen | Why | Where |
|---|---|---|
| A block with a flat roof | only the outline is known | `pipeline/demolished.py`: `block` |
| Height: the 90th percentile of the measured points | not the highest point: that takes in chimneys and trees | `pipeline/demolished.py`: `height` |
| Without a usable measurement 3 m below 50 m2, otherwise 5.3 m, as `possible`. More than twice that on a building below 50 m2 is not usable | that is usually a tree | `pipeline/demolished.py`: `height` |
| The end lies between the last flight that shows it and the first that does not, a younger building on the spot, or the date in the register | each of these only gives a limit | `pipeline/demolished.py`: `FLIGHTS`, `lifespan` |
| Left out, and printed by number: a building that still stands, one inside a house of now, one that overlaps a larger one in the same years | they would be in the landscape twice | `pipeline/demolished.py`: `still_stands`, `inside_house`, `duplicates`, `KEPT_APART` |
| Heights from the data room of AHN on Ellipsis Drive | not the copy at Esri: that has its own terms | `pipeline/demolished.py`: `WCS` |

### Tram and track

| Chosen | Why | Where |
|---|---|---|
| A vehicle rests on two points of the track, with the ground between them as a straight line | it tilts along with the track | `src/landscape/tram.js`: `axles`; `src/app/load.js`: `axles`; `src/view/buildings.js`: `makeBuildings` |
| Two rails when they are at least 5 pixels apart on the screen, otherwise one line | closer together they run into each other | `src/view/track.js`: `SEPARATE` |
| The track lies closer to the ground than the other lines | otherwise the rails lie over the wheels | `src/view/track.js`: `followTerrain` |
| In photo mode the rails stay, 8 cm wide; parcels, boundaries and view area go | the rails are part of what the photographer saw | `src/view/track.js`: `followPhoto`; `src/photos/stand-here.js`: `showLines` |

- The track shows only in the years of the tram. Route and sizes: [models.md](models.md#tramlijn-eindhoven-reusel).

### Soil and ground

| Chosen | Why | Where |
|---|---|---|
| Soil down to 50 m below NAP; in other view modes than "Grondlagen" the wall stops earlier when close by | below that nothing is known | `src/view/subsurface.js`: `uBottom`, `blockBottom` |
| A layer younger than the chosen year is taken off; the thickness runs smoothly between the middles of the columns | the ground of now stays exact and shows no steps. What was worn away since is unknown | `src/landscape/subsurface.js`: `hiddenUnits`, `withoutLayers`, `thicknessAt`; `src/view/subsurface.js`: `applySubsurface` |
| Before the cadastre the ground is smoothed: a median within a radius of 150 m, then a blur of 40 m | roads, ditches and heaps of now do not belong there. Not 80 m: the motorway stays visible. Not 250 m: the stream valleys fade | `pipeline/smooth.py`: `RADIUS`, `SOFT`; `src/view/subsurface.js`: `applySmooth` |
| Before the cadastre the ground has the colour of the top layer, with 20% of one ground tint; colours run into each other, walls stay blocks | plants, fields and water of then are unknown; a wall shows the source itself. Not grain size as light and dark: that gave only noise | `src/landscape/subsurface.js`: `topLayers`, `topColors`, `groundTint`, `MIX`; `src/view/subsurface.js`: `GROUND_COLOR_GLSL` |
| Raised ground (`NUAAOP`) takes the colour of a younger layer that the columns beside it have below theirs | otherwise the motorway shows as a straight stripe | `src/landscape/subsurface.js`: `NUAAOP`, `restore` |

### Trees

| Chosen | Why | Where |
|---|---|---|
| Three steps: far away every tree is one simple shape; close by a worker merges the blobs of each tree into a crown (grid of 2.5 or 2 m, in woodland 3 m), one cell at a time, the nearest first | both shapes use the same measured width and height, so nothing jumps at the switch. Only what is in view stays merged, up to a fixed number of trees, woodland with a number of its own, for the memory of a phone | `src/view/trees.js`: `fineness`, `selectFine`; `src/view/tree-worker.js`: `merge` |
| In photo mode the cells nearest to the photographer get the finest grid and the trunks, chosen for the viewpoint and not during the flight | the photographer stands among them | `src/view/trees.js`: `follow` |
| Trees stand from the first height flight that shows them; old trees (the brown beeches at the Belhuis, the oaks along the Kasteellaan, three trees beside the kasteeltje) stand from their planting year or the year we draw them from, and grow, fast first and then ever slower, to their measured size | before 2011 we do not know whether the others stood there. The size of then and often the year are estimated, so before the first flight old trees are left out of what is more certain than possible | `src/landscape/special-trees.json`; `src/view/old-trees.js`: `oldTree`; `src/view/tree-shapes.js`: `SLOWING`, `treeMaterial` |
| A large tree left of the drive of the Belhuis, gone now, is drawn from 1885 up to and including 2010, as at most possible | known from photo `rce-166-595` of 1975: its spot is right to about 3 m. Estimated: the height of 17 m and the crown of 16 m in 1975, the growth and the year it vanished (gone on the height measurement of 2011) | `src/landscape/special-trees.json`: `measured`, `until` |
| Trunks count as at most possible | their spot is sometimes estimated | `src/view/tree-shapes.js`: `treeMaterial` |
