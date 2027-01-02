<!-- Why: how the parts of the viewer fit together and why they work as they do; read the row of a part before changing it. -->

# Architecture

- Commands: [AGENTS.md](../AGENTS.md#commands). Map pipeline: [pipeline.md](pipeline.md). Records: [data.md](data.md). Map files: [landscape-format.md](landscape-format.md). What each 3D model rests on: [models.md](models.md).

- Choices on what is drawn (map, models, demolished buildings, tram, soil, trees): [architecture-landscape.md](architecture-landscape.md).

## From data to screen

1. `data/` > `scripts/data.mjs` > `public/data.json` > `scripts/graph.mjs` > `public/graph.json` > `scripts/wiki.mjs` > `public/wiki/`. Commands: [AGENTS.md](../AGENTS.md#commands).
2. `src/app/load.js` reads `public/data.json`, `public/landscape/` and `public/subsurface/`; aerial photos and old maps come live from PDOK and Topotijdreis, remote pictures (`remoteImage`) from their publishers.

## Folders under `src/`

| Folder | Lives there | May import | Never |
|---|---|---|---|
| `src/main.js` | start order, and the first screen from the link | everything | a new function: that goes in a folder below |
| `src/app/`, the base: `page.js`, `load.js`, `state.js`, `time.js`, `share-link.js`, `debounce.js` | elements of the page, all loaded data, the shared state `s`, time scale, link format | `src/landscape/`, `src/places/links.js`, `src/view/subsurface.js`, each other; `page.js` nothing | import a control; `await` at the top of a file other than `load.js`; add to `buildings` anywhere but in `load.js` |
| `src/app/`, the controls: the other files | year, slider, layout, panel, sources window, writing the link | everything except `src/main.js` | |
| `src/places/` | links between records, spots, names, and the labels and marks on the map | `src/app/`, `src/landscape/`, `src/photos/`, `src/stories/`, `src/view/` | |
| `src/stories/` | claims, cards, the row of stories, following a place | `src/app/`, `src/places/`, `src/photos/`, `src/view/` | in `story-row.js`: know the map or the years; `open-card.js` hands it what to do |
| `src/photos/` | where a photographer stood, photos on a card, photo mode | `src/app/`, `src/places/`, `src/stories/`, `src/view/`, `src/landscape/boundary.js`, `three` | in `photo-pose.js`: anything but calculation |
| `src/landscape/` | reading map files and old maps, making the faces of the models | `src/stories/claims.js` | touch the page or read `s` |
| `src/view/`, the drawing: `tiles.js`, `material.js`, `map.js`, `parcels.js`, `track.js`, `boundaries.js`, `view-area.js`, `contact-shadow.js`, `subsurface.js`, `photo-camera.js`, `trees.js`, `tree-worker.js`, `buildings.js`, `cell.js`, `cell-images.js`, `walls.js`, `tile-images.js`, `tile-camera.js`, `tile-pick.js`, `tree-shapes.js`, `old-trees.js` | everything on the canvas | `src/landscape/`, `three`, `3d-tiles-renderer`, each other; `photo-camera.js` also `src/photos/photo-pose.js` | import `src/app/` or `src/stories/` |
| `src/view/landscape-view.js` | the one `tileView`, wired to the page and the data | the drawing, `src/app/page.js`, `src/app/load.js`, `src/landscape/tram.js` | |
| `src/view/`, the controls: the other files | view modes, base map, extent, flying, gestures, the frame loop | everything except `src/main.js` | |
| `src/texts.js` | every visitor text the code shows; `index.html` holds its own | nothing | |

Every folder may also import its own files and `src/texts.js`.

Three rules on imports:

- `src/places/links.js`, `src/stories/card.js`, `src/stories/check-cards.js`, `src/stories/general-row.js`, `src/stories/name-claim.js`, `src/stories/place-cards.js`, `src/stories/place-photos.js`, `src/stories/place-years.js`, `src/stories/claims.js`, `src/app/time.js`, `src/photos/photo-pose.js` and `src/landscape/models.js` also run in Node, in scripts and tests. They never import `src/app/page.js`, `src/app/load.js` or `src/app/state.js`, not even through another file.
- Control files import each other in circles: use an imported name only inside a function that runs later, otherwise the page stays blank. `test/app/load-order.test.mjs` guards this.
- `src/view/landscape-view.js` sets `uBaseHeight` while loading and `src/photos/stand-here.js` reads it while loading. The import of `tileView` puts them in the right order: keep it.

## Shared state

- `s` in `src/app/state.js` is one object that every control reads. Change a field through the function that also updates the screen: assigning it yourself leaves the screen behind.

| Field of `s` | Change it through |
|---|---|
| `year` | `setYear` in `src/app/year.js` |
| `group` | `setGroup` in `src/app/year.js` |
| `viewMode` | `setViewMode` in `src/view/view-modes.js` |
| `selection`, `follow` | `openCard` in `src/stories/open-card.js`, `follow` in `src/stories/follow.js`; `selectYear` in `src/app/slider.js` clears the photo of `follow` |
| `now` | `setNow` in `src/view/now-tab.js`; `src/view/base-map.js` clears it |
| `mix`, `manual`, `oldMapGone` | `src/view/base-map.js`; `setYear` resets the last two |
| `extent` | `src/view/extent.js` |
| `view`, `flight` | `fly`, `flyTo` and `stopFlight` in `src/view/flight.js`; `zoom`, `pan` and `turn` in `src/view/extent.js`; `src/view/gestures.js` (compass and tilt buttons), `src/app/layout.js` (fitting) and `src/view/draw.js` (each frame) set them directly |
| `fittedTo`, `extentFixed`, `viewArea` | do not set elsewhere. `fittedTo`: `flyToCard` and `stopFlight` in `src/view/flight.js`, `clearSelection` in `src/stories/open-card.js`; `extentFixed`: `src/photos/stand-here.js`; `viewArea`: `markSelection` in `src/places/markers.js` |

- Photo mode (`src/photos/stand-here.js`) is the exception: it keeps the old fields in `s.beforePhoto`, sets its own and puts them back.
- State outside `s`: `sharedUniforms` in `src/view/material.js`, `groundUniforms` in `src/view/subsurface.js`, `tileView`, the parcel checkbox and whether the panel is hidden (both in the page itself), `restTimer` in `src/app/slider.js`, `nowRect` in `src/view/now-tab.js`, `covered` in `src/app/layout.js`, `shownView` in `src/app/state.js`.

## Choices

"Not" in the middle column names what was rejected.

### Area and time

| Chosen | Why | Where |
|---|---|---|
| The area is Hapert plus a strip of 50 m, with inlets up to 2 km wide closed and a simplified edge | what lies on the boundary, such as the Groote Beerze, stays in sight. Not 20 m: the edge cut through the brook in its bends. Not a convex edge: it brings in 7 km2 and over 600 buildings of the neighbours | `pipeline/area.py`: `STRIP`, `INLET`, `ANGLE` |
| Parcels are cut off at the edge; a building that crosses it is left out | otherwise a building of the neighbours hangs over the edge | `pipeline/landscape.py`: `read_parcels`, `read_buildings` |
| Boundaries are those of now, in every year and view mode. Where village and municipality share a boundary, only that of the municipality is drawn | | `pipeline/area.py`: `municipal_boundary`, `TOLERANCE`; `src/view/boundaries.js`: `LINE_STYLES` |
| Half of the slider is the time since the cadastre | that is the time we really know something about | `src/app/time.js`: `positionOfYear` |
| Before the cadastre the slider stops only at the stories | only then is there a source | `src/app/time.js`: `yearAtPosition` |
| Time is not in the tiles: every face carries its years and the graphics card hides it | sliding has to load no buildings | `src/view/buildings.js`: `makeBuildings`, `period`; `src/view/material.js`: `uYear` |
| The link describes the view, with short English names, and leaves out what is at its default; not in it: panel open or closed, open windows, a map that could not be reached | | `src/app/share-link.js`: `KEYS`, `makeLink`, `readLink`; `src/app/current-link.js`: `currentLink` |
| The position in the link is in RD | the origin of the landscape moves when the area changes | `src/app/current-link.js`: `currentLink` |

- A new setting that belongs in the link goes in both `src/app/share-link.js` and `src/app/current-link.js`.

### Which land is loaded

| Chosen | Why | Where |
|---|---|---|
| Whole cells of one level: every cell that touches the window, also beside and under the time bar | no gaps, and land everywhere in view. Outside the boundary the ground is transparent | `src/landscape/boundary.js`: `selectSquares` |
| The finest level that needs at most 32 cells; back to a finer one only at 24 or fewer. A cell goes only when it is more than half a cell out of view | otherwise the land flickers while dragging and turning | `src/landscape/boundary.js`: `selectExtent`, `MOST`, `BACK`, `selectSquares` |
| The 4 x 4 cells around the middle always count in photo mode, and on the finest level after the first picture | in photo mode the camera looks further over the ground; close by there are so few cells that zooming out would show empty land | `src/landscape/boundary.js`: `selectSquares` |
| After a change the cells are chosen again, and that only adds cells | the height of land that was not loaded was unknown; adding only means it always ends | `src/view/extent.js`: `mergeSquares`; `src/view/tiles.js`: `onSwap` |
| The camera also draws what lies behind it | it looks without perspective: seen from low down, the foreground would drop out | `src/view/tile-camera.js`: `aim` |
| Walls with soil layers stand only where the area ends, not where the loaded land ends | zoomed in, the layers show only as colour on the ground | `src/landscape/boundary.js`: `wallLines` |
| The old picture stays until all new cells are there; it waits at most 800 ms for their images; during a flight it also stays until arrival where land would disappear | otherwise coarser cells stick out and the drawn map flashes by. It does not wait for a failed photo or for a cell that is already covered | `src/view/tile-images.js`: `PHOTO_WAIT`, `imagesLoaded`; `src/view/tiles.js`: `complete`, `loses`, `swap` |
| A new cell starts with the pieces of photo or old map already on the screen, where those are sharper | the picture never gets blurrier first | `src/view/tile-images.js`: `carryOver`; `src/landscape/carry-over.js`: `selectPieces`, `covered`; `src/view/cell-images.js`: `compose`, `putImage` |
| When more than half of the cells are missing, a coarser level comes first; not in photo mode, and not when the land on the screen covers the new cells | something to see soon | `src/landscape/boundary.js`: `selectCoarse` |
| Views that follow quickly: the first loads at once, the next after 150 ms of rest or at most 500 ms | land you only pass while pinching is not loaded | `src/view/extent.js`: `loadSoon` |

### Tapping and moving

| Chosen | Why | Where |
|---|---|---|
| A tap draws a small square around the pointer with the number of the building in every pixel | you pick exactly what you see: hidden buildings and those of another year do not count | `src/view/tile-pick.js`: `pick`; `src/view/material.js`: `uPick`; `src/landscape/subsurface.js`: `layerFromNumber` |
| Order: building, soil layer in a wall, parcel, coloured ground | tap and colour read the same layer per column | `src/view/gestures.js`: `groundPointAt`, `layerAt`; `src/view/parcels.js`: `findParcel` |

### Screen and stories

| Chosen | Why | Where |
|---|---|---|
| Controls are gray, without a UI library; only photo mode is dark | the landscape has the colour | `src/styles/main.css` |
| The stories are in one bar with the slider, not in a separate list | story, place and year are visible together | `src/stories/story-row.js`: `makeStoryRow` |
| Swiping through the row changes nothing else | every other year loads maps, and that can take seconds | `src/stories/story-row.js`: `makeStoryRow` |
| On a phone held sideways only the nearest card shows, beside the slider | there is no room for more | `src/stories/open-card.js`: `onlyOpen` |
| The slider keeps its whole range and gets lighter before the construction and after the demolition | the same spot is always the same year, and no range has to be made up for an unknown year. Not a shorter slider: it won only a few pixels on a phone | `src/stories/follow.js`: `lifespan` |
| Choosing another place moves the slider to the nearest year with a story about it; opening a link does not | the link already holds a year | `src/stories/follow.js`: `nearestCard`, `moveSlider` |
| The label of a place that is not there in the chosen year stays, in lighter letters, with the years it was there | otherwise you cannot find the story again | `src/places/markers.js`: `whenPresent` |
| Provenance stays one click away: the card of a place links to its wiki page, the window Bronnen to the list of all sources | most visitors do not look for it | `src/stories/card-content.js`: `cardContent`; `src/app/sources-dialog.js` |
| A place without a building or model that has one story shows only that story's card | the place's own card says nothing extra | `src/stories/place-cards.js`: `placeCards`; `src/stories/card-content.js`: `cardContent` |

### Photos and photo mode

| Chosen | Why | Where |
|---|---|---|
| Names move up at most 45 pixels to stay clear of dots and cones, the name of the chosen place as far as needed; when that is not enough the dot lies on top | a dot can always be tapped | `src/photos/photo-pose.js`: `liftClear`; `src/places/labels.js`: `fit` |
| The view area has the real angle and reaches 1.35 times the distance to the nearest place in `shows`, fading from 60% | drawn on the triangles of the ground itself, so it never sinks in, whatever the height factor | `src/photos/photo-pose.js`: `viewArea`; `src/view/view-area.js`: `FADE`, `drawFace` |
| A second camera with perspective, which at the start gives the same picture as the map | the map camera cannot stand at eye height | `src/view/photo-camera.js`: `PhotoCamera` |
| The height factor is 1 and the drawn map lies on the ground | otherwise the land does not fit the photo, and a later aerial photo shows what was not there | `src/photos/photo-mode.js`: `factor`; `src/view/base-map.js`: `beforePhoto` |
