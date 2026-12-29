# Data schema v2

Every record type, key and allowed value of the YAML files under `data/` and `private/data/`.

## Files

| Path | Holds |
|---|---|
| `data/sources/<id>.yaml` | one source |
| `data/places/<id>.yaml` | one place with its claims |
| `data/stories.yaml` | list of stories from before the cadastre |
| `data/subsurface.yaml` | list of soil layers |
| `data/wanted.yaml` | list of open questions not tied to one place |
| `data/contributors.yaml` | list of people who want to be credited |
| `data/area.json` | `name` of the area, `cadastreYear`: required, whole year, start of the timeline |
| `data/LICENSE.md` | the license of our own texts and data |
| `private/data/` | the private overlay, see below |
| `public/images/thumbnails/` | a small version of every image in `public/images/`, with the same file name |
| `public/landscape/`, `public/subsurface/` | the map, see Map files |

- The file name is the record id: lowercase letters, digits and hyphens. A place id is never 16 digits.
- Keys and enum values are English. Ids, file names of images and texts are Dutch.
- An unknown key is an error.
- The sources `topotijdreis`, `bag` and `luchtfoto-pdok` must exist: the viewer names them.
- Everything under `data/` is public: no phone number, no mail address, no reference to `private/`, no living private person except a credited maker or contributor. The data check refuses a mail address or phone number in any text under `data/`.
- A new source adds a claim and removes none. Claims that contradict each other both stay.

## Common forms

| Form | Written as |
|---|---|
| text | string, never a number, list or block |
| source ids | one id, or a list: `[example-source, example-map]` |
| when | `1900`, `1900-05-31`, or a period `{ earliest, latest }` in years; one of the two may be left out |
| years | `{ from, to }`, whole years, both included; one of the two may be left out |
| rd | `[x, y]` in metres, Dutch grid (EPSG:28992) |
| NAP | metres above the Dutch height datum |
| bearing | degrees clockwise from north |
| margin | metres the position can be off, above 0 |
| spot | `{ description, rd, margin }`: `description` required, `rd` optional, `margin` required with `rd` |
| permission | `{ from, date }`: who gave it, and when (`YYYY-MM-DD`) |

## Certainty

| Value | Use when |
|---|---|
| `certain` | a dated map, photo or deed shows it directly |
| `probable` | a reliable source says so |
| `possible` | a single memory or an estimate |
| `reconstruction` | our own idea, fitting what is known; `source` is what it is modelled on, `text` also says what was made up |

- Conflicting start or end dates: the highest certainty counts. Equally strong ones that overlap leave the overlap. Otherwise the widest period, shown as a contradiction.
- On the map a building appears in the latest year its `start` allows, and stays through the earliest year its `end` allows: it is gone a year later. When only one end of a period is known, that year counts.
- A `start` or `end` with a margin of more than 2 years is still shown in that year, but the count of changes marks its year as uncertain.

## Source

| Key | Type | Required | Meaning |
|---|---|---|---|
| `title` | text | yes | |
| `kind` | enum | yes, not for a lead | `book`, `photo`, `map`, `dataset`, `website`, `archive`, `newspaper`, `excavation`, `oral` |
| `license` | enum | yes, not for a lead | see Publishing |
| `attribution` | text | yes, not for a lead | credit line |
| `status` | `lead` | | only for a source that is known but not consulted |
| `mentionedIn` | text | for a lead | where the source was mentioned; not shown on a page (data, graph and context pack only) |
| `creator` | text | | who made it |
| `publisher` | text | | |
| `year` | when, or year and month: `1900-05` | | of a photo: when it was taken |
| `yearEstimate` | block | | photo without `year` only, see below |
| `url` | text | | starts with `http://` or `https://`; a withheld photo whose `url` another source has too is linked as a general page (`sharedUrl` in the built data) |
| `permission` | permission | with license `permission` | |
| `image` | file name or list | | in `public/images/` or `private/images/`, see Publishing |
| `contributor` | text | | who brought it in; not shown on a page (data, graph and context pack only) |
| `accessed` | `YYYY-MM-DD` | | last time the source was consulted; not shown on a page (data, graph and context pack only) |
| `note` | text | | provenance facts only; anything else goes in the private note; not shown on a page (data, graph and context pack only) |
| `shows` | list | | photo or map only, see below |
| `viewpoint` | block | | photo only, see below |

### `status: lead`

- Nothing may cite a lead: no claim, part, dimension, `shows`, story or layer.
- A lead is also no `photo` of a place or claim and no source of the landscape.
- A lead has no `image`, `viewpoint` or `shows`.
- In `public/data.json` and `public/graph.json` with `status: lead`, not in `SOURCES.md` or the wiki.
- Once consulted: remove `status` and `mentionedIn`, add the required keys.

```yaml
title: "Voorbeeld van een nog niet gelezen bron"
status: lead
mentionedIn: "Literatuurlijst van de voorbeeldbron"
```

### `yearEstimate`

| Key | Type | Meaning |
|---|---|---|
| `year`, `earliest`, `latest` | whole years | all required, with `year` from `earliest` to `latest` |
| `text` | text | required, the reason |

- Orders the photo. Never the date of a claim.

### `shows`

| Key | Type | Meaning |
|---|---|---|
| `what` | place id, or building number of 16 digits in quotes | exactly one of `what` and `location` |
| `location` | spot | for something without a record |
| `text` | text | required: how we know; no final full stop, no names of people |
| `certainty` | enum | required; `reconstruction` is not allowed |
| `source` | source ids | only when another source says so |
| `where` | list of `[x, y]` from 0 to 1, from the top left | 1 point, 2 corners or an outline; only with one image |
| `detail` | `true` | photo with `what` only: shows the inside or a small piece |

- The same `what` twice: only with `where` on both.
- `shows: []`: deliberately not linked to a place.

### `viewpoint`

- Needs `image` and a `shows` entry with `what`. `year` may not be a period.
- Every key is required, except `evidence`.

| Key | Type | Meaning |
|---|---|---|
| `rd`, `margin` | rd, margin | where the photographer stood |
| `eyeHeight` | number | height of the lens, NAP |
| `bearing` | bearing | viewing direction |
| `pitch` | number | degrees, up is positive |
| `roll` | number | degrees, positive when the right side of the photo is lower |
| `size` | `[width, height]` | pixels of the measured scan; with more images that scan comes first |
| `focalLength` | number | pixels of the measured scan |
| `center` | `[x, y]` | principal point, pixels of the measured scan |
| `certainty` | enum | |
| `text` | text | what a viewer must know about the viewpoint or the model |
| `provenance` | text | what the viewpoint was computed from |
| `evidence` | block | the measurement, see below |

### `viewpoint.evidence`

| Key | Type | Required | Meaning |
|---|---|---|---|
| `points` | list | this or `lines` | control points |
| `lines` | list | this or `points` | straight edges |
| `subject` | rd | yes | the search for the camera starts around this point |
| `distances` | list of metres | yes | distances from `subject` where the search starts, above 0 |
| `subjectMargin` | metres | | margin of the subject itself, shifts all points together |
| `eyeAboveGround` | `[metres, margin]` | | assumed before solving |
| `focalLength` | `[pixels, margin]` | | assumed before solving, for example from lens data |
| `center` | `[x, y, margin]` | | assumed before solving, pixels |

- The year of the photo is `year` or `yearEstimate` of the source; evidence has no year of its own.

| Key of a point | Type | Required | Meaning |
|---|---|---|---|
| `name` | text | yes | |
| `rd` | rd | yes | |
| `nap` | number | yes | NAP |
| `pixel` | `[x, y]` | yes | in the measured scan; `null` for one coordinate that cannot be read |
| `error` | pixels | yes | reading error, above 0 |
| `margin` | metres | | margin of the point in the world |
| `check` | `true` | | not used to solve, only to check the result |

| Key of a line | Type | Required | Meaning |
|---|---|---|---|
| `name`, `error`, `margin`, `check` | | | as for a point |
| `from`, `to` | `[x, y, nap]` | yes | ends in the world |
| `pixels` | list of `[x, y]` | yes | points read anywhere on the line |

```yaml
viewpoint:
  # the required keys above
  evidence:
    subject: [100000, 400000]
    distances: [20, 40]
    focalLength: [1000, 50]
    points:
      - { name: "voorbeeldhoek", rd: [100001.5, 400002.5], nap: 30.5, pixel: [120, 240], error: 3, margin: 0.2 }
    lines:
      - { name: "voorbeeldnok", from: [100001, 400002, 35], to: [100005, 400002, 35], pixels: [[130, 90], [310, 95]], error: 2, check: true }
```

## Place

| Key | Type | Required | Meaning |
|---|---|---|---|
| `name` | text | yes | without years |
| `kind` | enum | yes | `building`, `line`, `road`, `area`, `grounds`, `findspot`, `event` |
| `claims` | list | yes, at least one | see Claim |
| `locality` | text | | village or hamlet |
| `location` | `{ description, rd, margin }` | | all three optional; `rd` puts it on the map; `margin` required only with `shape.model` and no `bag` |
| `bag` | 16 digits in quotes | | number in the national building register; claims go before the register |
| `shape` | block | | how it is drawn, see Shape |
| `extension` | `{ from, line }` | | with `bag`, without `shape`: what lies right of `line` (two rd points) appears from the year `from` |
| `short` | text, 20 characters | when `name` is longer and no claim has a `heading` | title of the small card |
| `names` | list of `{ name, from, to }` | | other names in some years, `from` and `to` as under years; the years of two names may not overlap. Shown on the label and the card of the place in those years, `name` in the other years; a claim with a source says where the name comes from |
| `photo` | source id with an image | | large photo when the place opens; when withheld: not shown when the place opens |
| `partOf` | place id | | this is a part of that place; both have `bag` or `location.rd`, and that place has no `partOf` |
| `related` | list of place ids | | see also; fill in on one of the two |
| `mapOnly` | `true` | | label on the map, no cards in the general timeline |
| `wanted` | text | | open question, never shown to a visitor |

- A place without any `heading` may date from before `cadastreYear` only in the year of a story.

## Claim

| Key | Type | Required | Meaning |
|---|---|---|---|
| `about` | enum | yes | `start`, `end`, `change`, `use`, `shape`, `feature`, `status`, `construction` |
| `text` | text | yes | what the source says, in our own words |
| `source` | source ids | yes | |
| `certainty` | enum | yes | |
| `when` | when | | |
| `circa` | `true` | | the source says "around"; only with one exact year |
| `value` | block | | a measured fact, see below |
| `heading` | text, 40 characters | | gives the claim its own card; before `cadastreYear` only in the year of a story |
| `short` | text, 20 characters | with a `heading` over 20, and with `construction` | small title; with `construction` and no `heading`: the text after "Gebouwd", 40 characters |
| `photo` | source id with an image | | photo on the card; when withheld: the card says so and links to the source |
| `location` | spot | | only when the claim is about another spot than the place |
| `quote`, `translation` | text | always together | original words and their translation |
| `underHeading` | text | | exact `heading` of another claim of this place, whose card shows this one; then no `heading`, `short`, `photo`, `circa`, `location`, `quote`, `translation` |
| `wanted` | text | | open question about this claim, never shown to a visitor |

| `about` | Use it for |
|---|---|
| `start` | built, or began to exist or to be used; gives the first year of the place |
| `end` | demolished, or no longer there; gives the last year of the place |
| `change` | something that happened once: an extension, a fire, a move |
| `use` | who or what used it; without `start` and `end` its years are the years of the place on the map |
| `shape` | what it looked like: size, parts, material, colour |
| `feature` | any other fact: a name, a first mention, a special detail |
| `status` | the state it was in, or a decision about it: monument, empty, closed, plan, permit |
| `construction` | built, only when that was in another year than it came into use; `start` is then the year of use |

- A period in `when`: `start`, `end` and `change` happened once, somewhere in it; the others lasted all of it.

### `value` on a claim

| Key | Type | Required | Meaning |
|---|---|---|---|
| `property` | text | yes | what was measured: the name it has or would have in `dimensions` when the model has that key (`height`, `roof.ridge`), otherwise a camelCase English word (`groundLevel`, `area`) |
| `number` | number | yes | |
| `unit` | enum | yes | see Units |
| `range` | `[low, high]` | | same unit, `number` lies inside |

- `property` is camelCase words joined with dots.
- `range` says how far the number itself can be off, not the spread of a thing that varies.
- One value per claim: two properties, or two surveys, are two claims.

```yaml
- about: feature
  when: 1900
  text: "Het voorbeeldgebouw was ongeveer 5 meter hoog."
  value: { property: height, number: 5.2, unit: m, range: [4.9, 5.4] }
  source: example-source
  certainty: probable
```

### Units

| Unit | Meaning |
|---|---|
| `m` | metres |
| `m2` | square metres |
| `m-nap` | metres NAP |
| `deg` | degrees |
| `ratio` | part of `shape.width` |
| `count` | number of things |

## Shape

What each 3D model rests on, beyond the record: [models.md](models.md).

| Key | Type | Meaning |
|---|---|---|
| `model` | enum | `mansion`, `church`, `church-tower`, `mill`, `flat-roof`, `gate-posts`, `tram`, `factory`, `severinus-church`, `wings`; without it a simple building with a gable roof |
| `ownColor` | `true`, `false`, `gray` | own colours or not; `gray` when the colour is not known |
| `explanation` | text | shown on the card of the place |
| `parts` | block | per part of the model a block, see below |
| `dimensions` | block | per dimension a block with its own evidence, see below |
| `anchor` | rd | only with `bag` and `model`: where the zero point of the model lies; without it the middle of the building |
| `register` | `{ from, without }` | only with `bag` and `model`: from the year `from` the faces of the building from `buildings.json` stand next to the model, except those with their middle inside an outline of `without`, a list of lists of rd points |
| other keys | numbers | see Keys per model |

- A number that came from a source is in the data. A pure drawing constant is in the code.
- A number has one home:

| Number | Goes in |
|---|---|
| of a part, resting on the evidence of that part | the part, as a plain number |
| with other evidence than its part, or of no part | `dimensions` |
| directly in `shape`, without its own evidence | plain number, explained by a part or a claim of the place |

### `parts`

| Key | Type | Required | Meaning |
|---|---|---|---|
| `text` | text | yes | what it rests on |
| `source` | source ids | yes | |
| `certainty` | enum | yes | |
| `years` | years | | when the part is visible; only with `mill`, `factory`, `severinus-church`, `wings`; with `tram` each entry of `trams` has its own `years` |
| other keys | numbers, or a value the model lists | | the dimensions of the part, see Keys per model |

### `dimensions`

| Key | Type | Required | Meaning |
|---|---|---|---|
| `number` | number, list of numbers, or list of lists, in the order the model reads them | yes | all in the one `unit` |
| `unit` | enum | yes | see Units |
| `source` | source ids | yes | |
| `certainty` | enum | yes | |
| `text` | text | yes | how the number follows from the source |

- The name is the path of the model key it supplies, joined with dots, without `parts`: `opening`, `cap.ridge`, `roof.bend`, `sizes.carriage.length`.
- A first word that is a part puts the number in that part. A missing part is not made, a missing block is.
- `anchor`, `register` and `parts.*` are no names.
- A key the model does not read is refused, such as a size of a vehicle that is in no tram.
- A size that is also written as a plain number is refused. The build puts `number` at that key, so a model reads one shape.
- `number` holds only numbers, at most a list of lists.
- `unit` is `m`, `deg`, `ratio` or `count`: a height in `m-nap` is first made a height above the ground.
- A list with mixed units stays a plain number block, explained by its part or by a claim of the place.

```yaml
shape:
  model: gate-posts
  height: 2
  parts:
    posts:
      text: "Twee palen, geschat aan de hand van een foto."
      source: example-source
      certainty: probable
  dimensions:
    opening:
      number: 3
      unit: m
      text: "Gemeten op de voorbeeldkaart."
      source: example-map
      certainty: possible
```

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

## Story

| Key | Type | Required | Meaning |
|---|---|---|---|
| `year` | number, negative is BC | yes | one story per year |
| `title` | text, 20 characters | yes | |
| `landscape` | enum | yes | `river`, `sand`, `open`, `fields` |
| `source` | source ids | yes | |
| `text` | text | exactly one of `text` and `place` | text on the card |
| `place` | place id | exactly one of `text` and `place` | a claim of that place with a `heading` in this year is the card; not a `mapOnly` place |

```yaml
- year: 1000
  title: "Voorbeeldverhaal"
  text: "Een verhaal over de voorbeeldplek."
  landscape: fields
  source: example-source
```

## Subsurface layer

| Key | Type | Required | Meaning |
|---|---|---|---|
| `code` | text | yes | code in the soil model |
| `name` | text | yes | in plain words |
| `officialName` | text | yes | |
| `age` | text | yes | geological period |
| `text` | text | yes | text on the card |
| `source` | source ids | yes | |
| `years` | text | | age in years, in words |
| `from` | year | | the layer is shown from this year |
| `rationale` | text | | why that year |
| `page` | url or list | | page about the layer |

## Wanted

| Key | Type | Required | Meaning |
|---|---|---|---|
| `text` | text | yes | the question |

- A question about one place goes in `wanted` of that place or claim.

```yaml
- text: "Een open vraag over twee voorbeeldplekken?"
```

## Contributor

| Key | Type | Required | Meaning |
|---|---|---|---|
| `name` | text | yes | |
| `contribution` | text | | |

## Map files

- Made by the scripts in `pipeline/`: change the script or its input, not the file.
- `public/landscape/` and `public/subsurface/`: every file and key in [landscape-format.md](landscape-format.md).

## Publishing

`mayPublishImage` in `scripts/publish-rule.mjs` decides about every image.

- Only `scripts/data.mjs` asks it, on the source as written. Everything that reads built data goes by `imageWithheld`.
- `public/data.json`: a source with a withheld image has `imageWithheld: true` and no `image`.
- `private/data.json`: it keeps `image` next to `imageWithheld: true` when every file it names is in `private/images/`; otherwise the record equals the public one.
- `private/data.json` is written only when `private/data/` holds records; an overlay with images alone gives none.
- A file in `public/images/` or `public/images/thumbnails/` is refused when it has no source, or when any public source that names it may not publish it.
- A file in those two folders with a GPS position in the EXIF data of a JPEG or in XMP is refused. Other forms are not checked, so always remove the metadata first.
- A public source with an `image` that may not be published is refused without a `url`.

| License | Image published |
|---|---|
| `CC0-1.0`, `public-domain` | yes |
| `CC-BY-3.0`, `CC-BY-4.0`, `CC-BY-SA-2.5`, `CC-BY-SA-3.0`, `CC-BY-SA-3.0-NL`, `CC-BY-SA-4.0` | yes |
| `attribution` | yes: the publisher allows reuse with credit |
| `permission` | only with `permission.from` and `permission.date` |
| `copyright`, `unknown` | no |

| Kind | Public repository and site | Private overlay |
|---|---|---|
| fact from any source, in our own words | yes, with a link to the source | |
| image that may be published | yes, `public/images/` | |
| image that may not be published | source card with a link, viewpoint and facts | image file |
| people, former residents | no | yes |
| restricted material, and a permission itself, such as a mail | no | yes |
| viewpoint and its evidence | when the source record is public | when the photo is a private test photo |

## Private overlay

| Path | Holds |
|---|---|
| `private/data/sources/<id>.yaml` | sources, same keys; never the id of a public source |
| `private/data/places/<id>.yaml` | new places, or the id of a public place with only `claims` and `residents` |
| `private/data/people/<id>.yaml` | one person |
| `private/data/notes.yaml` | private notes |

- What goes in the other folders: [private/README.md](../private/README.md).
- Private may refer to public, public never to private.

### `notes.yaml`

- Map of record id to a list of texts: internal remarks and to-dos.

```yaml
example-source:
  - "Een voorbeeld van een interne opmerking."
```

### `residents` on a place

| Key | Type | Required | Meaning |
|---|---|---|---|
| `person` or `name` | person id or text | exactly one | |
| `source`, `certainty` | source ids, enum | yes | |
| `when` | when | | leave out when unknown |
| `status` | `deceased`, `living`, `unknown` | with `name` | with `person` it comes from the person |
| `permission` | permission | | only with `name` |

- Never where somebody lives now.
- A new private place may have only `residents`, without `claims`.

### Person

| Key | Type | Required | Meaning |
|---|---|---|---|
| `name` | text | yes | name at birth |
| `source`, `certainty` | source ids, enum | yes | about the person, not the family ties |
| `alsoKnownAs` | list of texts | | |
| `born`, `died` | when | | |
| `parents`, `partners` | list of person ids or ties | | a partner is listed in one of the two records |
| `status` | `deceased`, `living`, `unknown` | | `deceased` follows from `died` |
| `permission` | permission | | |
| `note` | text | | also doubt about a family tie |

- Making a person public is a separate, deliberate step: only with permission, or when the person is deceased and the family does not object.
- Never guess the years of a resident from a birth or a death: leave an unknown year out.
- First name unknown: `name: "Onbekend Jansen"`.
- A second source with another year goes in `note`; it never replaces the first.
- Two people with the same name of whom little is known stay two files; they are never merged by themselves.

| Key of a tie | Type | Required | Meaning |
|---|---|---|---|
| `person` | person id | yes | |
| `kind` | `adoption`, `foster`, `step` | | parents only; without it a birth parent |
| `when` | when | | partners only: years of the marriage |
| `source`, `certainty` | source ids, enum | | about this tie |
