<!-- Why: the rules that hold for every record under `data/`; read before adding or changing one. -->

# Data schema v2

- Sources and viewpoints: [data-sources.md](data-sources.md). Places, claims and shapes: [data-places.md](data-places.md). Keys per 3D model: [data-models.md](data-models.md).

The files under `data/`, the forms and rules all records share, stories, subsurface and publishing.

## Files

| Path | Holds |
|---|---|
| `data/sources/<id>.yaml` | one source |
| `data/places/<id>.yaml` | one place with its claims |
| `data/stories.yaml` | list of stories from before the cadastre |
| `data/subsurface.yaml` | list of soil layers |
| `data/area.json` | `name` of the area, `cadastreYear`: required, whole year, start of the timeline |
| `data/LICENSE.md` | the license of our own texts and data |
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

## Map files

- Made by the scripts in `pipeline/`: change the script or its input, not the file.
- `public/landscape/` and `public/subsurface/`: every file and key in [landscape-format.md](landscape-format.md).

## Publishing

An image in the repository needs an open license or a recorded permission: `mayPublishImage` in `scripts/publish-rule.mjs`.

- Only `scripts/data/sources.mjs` asks it: a source with an `image` that may not be published is refused.
- No open license and no permission: leave `image` out and give `url`, the page where the photo can be seen, when there is one.
- A named `image` must be a file in `public/images/`.
- A file in `public/images/` or `public/images/thumbnails/` that no source names in `image` is refused.
- A file in those two folders with a GPS position in the EXIF data of a JPEG or in XMP is refused. Other forms are not checked, so always remove the metadata first.
- A `photo` source without `image` and without `remoteImage` is refused without a `url` when it has `shows` or `viewpoint`, or when a place or claim names it in `photo`.

Remote pictures (`remoteImage`): the browser of the visitor loads them, nothing is copied.

- Copy (`image`) only with an open license or a permission; when a copy is allowed, never `remoteImage`.
- Only from an address that starts with an entry of `REMOTE_IMAGE_STARTS` in `scripts/publish-rule.mjs`. A new entry is a change of that list, with what was checked and when.
- The address is read from the record page of the publisher (`og:image` or the picture the page shows), never guessed. No `?` or `#`.
- Take down: delete the `remoteImage` lines. No history to rewrite.
- `node scripts/check-remote-images.mjs` names the records whose picture no longer answers. Run by hand, not in CI.

| License | Image published |
|---|---|
| `CC0-1.0`, `public-domain` | yes |
| `CC-BY-3.0`, `CC-BY-4.0`, `CC-BY-SA-2.5`, `CC-BY-SA-3.0`, `CC-BY-SA-3.0-NL`, `CC-BY-SA-4.0` | yes |
| `CC-BY-ND-4.0` | yes: only unchanged apart from size, no cropped file |
| `attribution` | yes: the publisher allows reuse with credit |
| `permission` | only with `permission.from` and `permission.date` |
| `copyright`, `unknown` | no |

| Kind | Public repository and site |
|---|---|
| fact from any source, in our own words | yes, with a link to the source |
| image that may be published | yes, `public/images/` |
| image that may not be published | no file and no `image`: `remoteImage` if the publisher is on the list, otherwise a source card with a link, viewpoint and facts; without a link only the facts |
| people, former residents | no |
| restricted material, and a permission itself, such as a mail | no |
| viewpoint and its evidence | when the source record is public |
