<!-- Why: the keys of a place record; read before adding or changing a place, claim or shape. -->

# Place records

- Files, common forms, certainty and publishing: [data.md](data.md). Sources and viewpoints: [data-sources.md](data-sources.md). Keys per 3D model: [data-models.md](data-models.md).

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
| `photo` | id of a photo source, or of a source with an image | | large photo when the place opens; without an image: not shown when the place opens |
| `icon` | enum | | drawing in the round marker on the map when there is no photo: `mill`, `church`, `school`, `house`, `tram`, `bell`, `gate`; without it a general symbol. Not needed with `partOf` |
| `partOf` | place id | | this is a part of that place; both have `bag` or `location.rd`, and that place has no `partOf` |
| `related` | list of place ids | | see also; fill in on one of the two |
| `mapOnly` | `true` | | label on the map, no cards in the general timeline |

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
| `photo` | id of a photo source, or of a source with an image | | photo on the card; without an image the card says so and links to the source |
| `location` | spot | | only when the claim is about another spot than the place |
| `quote`, `translation` | text | always together | original words and their translation |
| `underHeading` | text | | exact `heading` of another claim of this place, whose card shows this one; then no `heading`, `short`, `photo`, `circa`, `location`, `quote`, `translation` |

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
| other keys | numbers | see [Keys per model](data-models.md#keys-per-model) |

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
| other keys | numbers, or a value the model lists | | the dimensions of the part, see [Keys per model](data-models.md#keys-per-model) |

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
