<!-- Why: the keys each 3D model reads from `shape`; read the model you change. -->

# Model keys

- Shape, parts and dimensions: [data-places.md](data-places.md). Files, common forms, certainty and publishing: [data.md](data.md). Sources: [data-sources.md](data-sources.md).

### Keys per model

- Metres, and heights above the ground, unless the table says otherwise.
- `[ ]` gives the order of the numbers.

Simple building, no `model`:

| Key | Meaning |
|---|---|
| `length`, `width`, `eaves`, `ridge` | size, and height of eaves and ridge |
| `rotation` | degrees |
| `style` | `thatch`, `tiles`, `barn`, `new` |

`mansion`: every number except `width` and `facing` is a part of `width`, heights from the top of the plinth.

| Key | Meaning |
|---|---|
| `width`, `facing` | width in metres; bearing the gable end faces |
| `parts.body` | `length`, `plinth`, `eaves`, `ridge`, `overhang`, `cornice` [bottom, top], `shoulder` (radius of the round corners), `hip` { `front`, `back` } each [height where it starts, distance from ridge end to wall], `chimney` { `position`, `size`, `top` } |
| `parts.gableEnd`, `gableEndDoor`, `doorSide`, `backSide` | `openings`: list of [kind, from, to, bottom, top] |
| `parts.blindWalls` | walls without openings, no numbers |
| `parts.gardenWall` | `from`, `to`, `height`, `thickness`, `arch` [from, to, top] |
| `parts.connectingWall` | `from`, `to`, `height`, `depth` [from, to], `passage` [from, to, threshold, top] |
| `parts.outbuilding` | `along` [from, to], `depth` [from, to], `eaves`, `ridge` |
| `parts.outbuildingOpenings`, `outbuildingLaneSide` | `openings` { `back`, `side`, `yard`, `lane` }, each a list as above |

- Kind of opening: `window`, `door`, `plank-door`.

`church`:

| Key | Meaning |
|---|---|
| `width`, `facing` | wall without pilasters; bearing of the front |
| `parts.walls` | `length`, `shoulder` (where the slanted sides start), `back` (width of the back wall), `height`, `pilasterPosition` (middle pilaster, from the front), `pilasterSize` [pilaster width, corner pilaster side, projection] |
| `parts.roof` | `foot` and `shoulder` [half width, front, shoulder, half width at the back, back], `eaves`, `bend` (height where the slope changes), `ridge`, `along` [start, end of the ridge] |
| `parts.sideWindows` | `openings` list of [middle from the front, width, bottom, top], `panel` (window in a slanted side) [width, bottom, top], `arch` [width of the brick arch, width of the reveal, height of the sill] |
| `parts.front` | `openings` list of [middle, width, bottom, top], `cement` [field width, field top, band top, band width], `pilasters` (inner edge from the middle), `mainCornice` [width, bottom], `pediment` [width, bottom, peak], `pedimentInsets` [dark triangle, cement field], `surround` [width, start, top of the arch], `tympanum` [width, bottom, top], `beam` [width, bottom, top], `door` [width, bottom, top, shadow height], `threshold` [width, height], `shield` [width, bottom, top], `vase` list of [width, height] |
| `parts.spire` | `position` from the front, `sides` (how many), `foot` and `edge` [half width, bottom, top], `uprights` [half width, thickness, bottom, top], `beam` [half length, thickness, bottom, top], `bell`, `cornice`, `helm` lists of [half width, height] |
| `parts.dormer` | `size` [width, hatch bottom, hatch top, height where its roof meets the main roof, distance from the front] |

`church-tower`: every number except `width`, `facing` and the number of arches is a part of `width`.

| Key | Meaning |
|---|---|
| `width`, `facing` | width at the foot in metres; bearing of the front |
| `parts.shaft` | `stringCourses` list of heights, `top`, `upperWidth` (at the bell openings), `buttresses` [thickness, then projection per storey] |
| `parts.front` | `portal` [width, top, door top], `niche` [width, bottom, top], `arches` [width, middle to middle, bottom, top, number], `panel` [width, bottom, top], `clockFace` [middle height, radius], `bellOpening` [width, distance from the middle, bottom, top] |
| `parts.spire` | `height`, `overhang`, `foot` [half width, height] |
| `parts.blindWalls`, `guessedBellOpenings` | no numbers |

`mill`: a position is a distance to the axis, forward is positive.

| Key | Meaning |
|---|---|
| `facing` | bearing the sails face |
| `wall` | `foot` (radius at the ground), `taper` (radius lost per metre of height), `top` |
| `cap` | `edge` [radius, height], `ridge` from back to front [[position, height], [position, height]], `corner` (of the roof below the ridge, back and front) list of [position, distance sideways, height], `bend` (where the slope of the roof changes) list of 5 such points from back to front |
| `tail` | `long` and `short` (cross beams) [position, half length, height], `foot` [position, height] |
| `sails` | `hub` [position, height], `tilt` in degrees, `angle` in degrees clockwise from upright, `span`, `lattice` [start from the hub, width], `board` (width) |
| `doors`, `windows` | list of [bearing, width, bottom, top] |
| `holes` | [bearing of the first, number around, height] |
| `parts`, most with `years` | `darkWall`, `lightWall`, `collar` (`height`), `openings` (`size` of a hole [width, height]), `woodenDoors`, `greenDoors` (`diamondWindow` in the first door [middle height, middle to a point of the frame, middle to a point of the glass]), `oldCap`, `currentCap`, `woodenTail`, `greenTail`, `firstSails`, `vanBusselSails` (`board`: width, instead of `sails.board`), `oldDutchSails`, `currentSails` |

`flat-roof`: from left to right along the front, and to the back.

| Key | Meaning |
|---|---|
| `facing` | bearing of the front |
| `parts.building` | `length`, `depth`, `height`, `cornice` (height of the roof edge) |
| `parts.openings` | `windows` list of [from, to, bottom, top, panes], `shutters` list of [from, to, bottom, top], `portal` { `glazedFront` [from, to, glass bottom, glass top], `canopy` (top), `door` [from, to] } |
| `parts.chimneys` | `sizes` list of [from, to, front, back, top] |
| `parts.annex` | `length`, `depth`, `ridge`, `eaves`, `door` [from, to, bottom, top] |
| `parts.rearAnnex` | `length` |

`gate-posts`:

| Key | Meaning |
|---|---|
| `bearing` | direction of the path |
| `opening`, `post`, `height` | clear width, width of a post, height without the capping |
| `plate` | [width, thickness] |
| `dome` or `pyramid` | [dome width, knob width, height], or the height of the point |
| `gate` | optional: [height at the post, height at the free end] |
| `parts.posts` | `kind`: `brick` (default) or `light-brick` |
| `parts.capping`, `parts.gates` | no numbers; `gates` required with `gate` |

`tram`:

| Key | Meaning |
|---|---|
| `sizes` | per vehicle `length` (over the buffers), `width`, `height`, `wheelbase`, `wheelDiameter` |
| `trams` | list of `name`, `years` (both ends required), `center` (rd near the track), `vehicles` from west to east |
| `track` | `gauge`, `sections` from west to east: `name`, `margin`, `points` (list of rd) |
| `parts.locomotive` | required with a `locomotive`: `openings` { `side`, `front` (both ends) }, each a list of [from, to, bottom, top, radius of the top corners]; `from` and `to` are distances from one end of that wall (on `side` the back), with a minus sign from the other end |
| `parts.boiler`, `carriage`, `wagon` | no numbers; made up: `inventedLocomotiveDetails`, `inventedCarriageDetails`, `inventedWagonDetails` |

- Vehicle: `locomotive`, `carriage`, `closed` (closed wagon), `open` (open wagon).

`factory`: `along` runs from left to right seen from the front, `depth` to the back. Both start at the front left corner of `frontAnnex`.

| Key | Meaning |
|---|---|
| `facing`, `center` | bearing of the front; the point [along, depth] that lies on `location.rd` |
| `parts.wing` | `along` [from, to], `depth` [from, to], `height`, `whiteFrom` |
| `parts.wingWindows` | `width` of every window, `upperSeries` [middle of the first, step, number], `upperHeight` [bottom, top], `windows` list of extra ones [middle, bottom, top], `lowerPositions` list of middles, `lowerHeight` [bottom, top], `doors` list of [from, to, bottom, top], `sign` (dark band with the name) [from, to, bottom, top], `gableEnd` (middles of the windows in the right gable end, to the back) |
| `parts.wingRoof` | `ridge` [depth, height], `eaves`, `overhang` |
| `parts.chimney`, `secondChimney`, `wideChimney`, `smokestack`, `rooftopStructure` | `along` [from, to], `depth` [from, to], `height` [bottom, top] |
| `parts.skylight` | strip of glass in the roof: `along` [from, to], `height` [bottom, top] |
| `parts.frontAnnex` | `along`, `depth`, `eaves`, `ridge` [along, height], `parapet` (top of the front wall left and right), `pediment` list of 3 points [along, height], `pilasters` list of [from, to] on the front, `sidePilasterPositions` (middles on the left wall, to the back), `sidePilasterWidth`, `whiteFrom` |
| `parts.frontAnnexOpenings` | `windows` list of [middle, width, bottom, top], `door` [from, to, bottom, top], `side` list of [width, bottom, top] between every two side pilasters, `rightWindow` [depth from, depth to, bottom, top] |
| `parts.sideWall` | heightened piece of wall: `along`, `depth`, `height` [bottom, top], `rightWindow` as above |
| `parts.porch` | `along`, `depth`, `height`, `whiteFrom`, `door` [from, to, bottom, top], `sideDoor` [depth from, depth to, bottom, top] |
| `parts.halls` | `size` of one tooth of the roof [depth, distance to the ridge, eaves, ridge], `sections` list of [along from, along to, list of depths where a tooth starts], `walls` list of [along from, along to, depth, -1 facing front or 1 facing back] |
| `parts.hallCorner` | `corner` cut off at an angle: [along to, depth from] |
| `parts.flatHall` | `points` list of [along, depth], `height` |
| `parts.connectingRoof` | `along`, `depth`, `height` |
| `parts.addedStorey` | `height` [bottom, top], `cornice` (top of the roof edge), `windowHeight` [bottom, top] |
| `parts.annex` | `along`, `depth`, `height`, `windows` list of [depth from, depth to, bottom, top] |

- `whiteFrom`: the year from which the front and right wall are white.

`severinus-church`: `u` runs along the axis of the church, away from the front, `v` across it, to the left seen from the front. Both start at `anchor`.

| Key | Meaning |
|---|---|
| `facing` | bearing of the front |
| `parts.nave`, `aisles`, `crossGables`, `choir` | `u` [from, to], `v` (distance from the axis to the wall), `eaves`, `ridge` |
| `parts.apse` | `points` list of [u, v], `eaves`, `top` |
| `parts.confessional`, `northConfessional` | `u` [from, to], `v`, `height` |
| `parts.ridgeTurret` | `u` [from, to], `v`, `eaves`, `top`, `width` (of its roof), `clockFace` [diameter, middle height] |
| `parts.dormers` | `u` list of middles, `v` of the middle, `size`, `top` |
| `parts.oldFront` | bare wall before `frontAnnex` was built: `height` |
| `parts.frontAnnex` | `porch` and `gabledBay`, each { `u` [from, to], `v` [from, to], `eaves`, `ridge` } |
| `parts.chapel` | `u`, `v` [from, to], `eaves` |
| `parts.chapelRoof` | `ridge`, `hip` (`u` where the ridge ends) |
| `parts.choirAnnexes` | `u` [from, to], `v` [from, to] on both sides, `eaves`, `ridge` |
| `parts.adjoiningRoof` | flat roof of a newer building against the church: `u`, `v` [from, to], `height` |
| `parts.windows`, `chapelWindows` | `openings` list of [v of the middle, width, bottom, top] |
| `parts.aisleWindows` | `openings` list of `u` of the middles, `size` [width, bottom, top] |
| `parts.frontAnnexWindows` | `arches` list of [v of the middle, width, bottom, start of the arch, top], `door` [v of the middle, width, bottom, top] |
| `parts.choirAnnexWindows`, `northChoirAnnexWindows`, `guessedFrontAnnexWindows` | `openings` list of [u of the middle, width, bottom, top] |
| `parts.guessedWindows` | `nave` { `openings`, `size` } as `aisleWindows`, `choir` and `crossGables` { `openings` } as `choirAnnexWindows`, `apse` { `size` } |

`wings`: `u` runs straight into the building from the side of `facing`, `v` across it, to the left seen from that side. Both start at `anchor`.

- A part is a wing with an `outline`, or only `openings` and `flatShapes` on another wing.

| Key | Meaning |
|---|---|
| `facing` | bearing of the side where `u` starts, not always the street side |
| `outline` | corners [u, v], counterclockwise; side 0 runs from the first corner to the second |
| `eaves` | height, or [at side 0, at side 2] with a `ridge` |
| `ridge`, `ridgeLine` | height, and both ends [[u, v], [u, v]] from side 3 to side 1; only with 4 corners and side 0 along the ridge; without them the roof is flat |
| `overhang` | list of 4, per side; only with `ridge`; 0 at an end where the roof slopes and at the side of a `raisedGable` |
| `raisedGable` | `sideNumber` (1 or 3), `thickness`, `edge` list of [distance from the first corner of that side, height] |
| `wall` | `dark-brick` (default), `red-brick`, `light-brick`, `brown-brick` |
| `whiteSides`, `whiteFrom` | list of the numbers of the white sides; year from which they are white, without it always |
| `roof` | `slate`, `orange-tiles`; without it ordinary tiles |
| `openings` | list of [side, distance from its first corner to the middle, width, bottom, top]; a door when bottom is 0, otherwise a window; an optional sixth value gives a window glazing bars: in three rows of panes: `left` or `right`, the side of the narrow pane in the middle row (in the rows above and below it is on the other side), or `center`, a narrow window with only horizontal bars |
| `glazingBarsFrom` | year from which the windows have their glazing bars, before it only glass; required when an opening has a sixth value, otherwise not allowed; within the `years` of the part |
| `flatShapes` | list of [side, kind, [[distance from the first corner of that side, height], ...]], at least 3 points within that side: flat shapes on a wall, such as a statue in a niche; the kind gives the color: `reveal` dark brown, `stone` gray, `cornice` off-white, also used for the statue; each is drawn over the one before it |
| `attachedTo` | name of the wing that carries the `openings` and `flatShapes`; has the `years` of that wing, own `years` may only make them shorter; never more certain than that wing |

| Used for | Names of parts |
|---|---|
| whole buildings and sections | `firstSchool`, `mainBuilding`, `centerSection`, `house`, `entranceSection`, `entranceRear`, `gym`, `oldOutbuilding` |
| wings and extensions | `mainWing`, `rearWing`, `northWing`, `northWingRear`, `southWing`, `southWingRear`, `northwestWing`, `kindergartenWing`, `southExtension`, `southeastExtension`, `bayWindow` |
| links, and the flat roof against another building | `connectingCorridor`, `kindergartenCorridor`, `adjoiningRoof` |
| chimneys | `chimney`, `northChimney`, `southChimney`, `gableChimney` |
| openings and flat shapes on a wing | `frontWindows`, `centerSectionWindows`, `gableEndWindows`, `sideWallWindows`, `streetWindows`, `northWingWindows`, `southWingWindows`, `outbuildingWindows`, `cellarWindow`, `entranceDoor`, `statueOfMary`; made up: `guessedWindows`, `guessedRearWingWindows` |
