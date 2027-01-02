<!-- Why: the keys of a source record; read before adding or changing a source or a viewpoint. -->

# Source records

- Files, common forms, certainty and publishing: [data.md](data.md). Places, claims and shapes: [data-places.md](data-places.md). Keys per 3D model: [data-models.md](data-models.md).

## Source

| Key | Type | Required | Meaning |
|---|---|---|---|
| `title` | text | yes | |
| `kind` | enum | yes | `book`, `photo`, `map`, `dataset`, `website`, `archive`, `newspaper`, `excavation`, `oral` |
| `license` | enum | yes | see [Publishing](data.md#publishing). The one stated on the page in `url`; a record that follows a stricter statement says which in `note`. A page that offers the same work under another licence goes under `versions`. Committing or changing a `license` line means you read it on the source page that day; the history of the file is the record of when |
| `attribution` | text | yes | credit line |
| `creator` | text | | who made it |
| `publisher` | text | | |
| `year` | when, or year and month: `1900-05` | | of a photo: when it was taken |
| `yearEstimate` | block | | photo without `year` only, see below |
| `url` | text | | starts with `http://` or `https://`; required with `remoteImage`, and for a `photo` without `image` and `remoteImage` that has `shows` or `viewpoint`, or that a place or claim names in `photo`; when another source has that `url` too, it is linked as a general page (`sharedUrl` in the built data) |
| `versions` | list of `{ name, url }` | | the same photo on another website or in another edition, shown as "ook: ..." behind the link to the source (not on the wiki). `name` is the link text, at most 40 characters; `url` starts with `http://` or `https://`. Also a second page that states the licence or offers the photo under another one. The viewer makes the link text of the source itself from `attribution`, see `src/places/source-label.js` |
| `permission` | permission | with license `permission` | |
| `image` | file name or list | | a file in `public/images/`, only with an open license or recorded permission, see [Publishing](data.md#publishing); otherwise leave it out and give `url` |
| `remoteImage` | `{ url, small }` | | picture that the visitor's browser loads from the publisher, photo only, see [Publishing](data.md#publishing). `url` required, `small` for the row of cards |
| `contributor` | text | | who brought it in; not shown on a page (data, graph and context pack only) |
| `note` | text | | only what a reader would otherwise get wrong about this one source, never what a key or a rule already says; not shown on a page (data, graph and context pack only) |
| `shows` | list | | photo or map only, see below |
| `viewpoint` | block | | photo only, see below |

### `remoteImage`

- With `license: unknown`, say in `attribution` what the publisher states about the rights: under such a picture the viewer leaves "Rechten onbekend" out, while `SOURCES.md`, the wiki and the sources window show it.

```yaml
remoteImage:
  url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1c/Sigarenfabriek_Claassen.jpg/1280px-Sigarenfabriek_Claassen.jpg"
  small: "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1c/Sigarenfabriek_Claassen.jpg/330px-Sigarenfabriek_Claassen.jpg"
```

### Same fact on Wikimedia Commons

| Our key | Their property |
|---|---|
| `year`, `yearEstimate` | inception (P571) with earliest date (P1319), latest date (P1326) |
| `url`, `publisher` | source of file (P7482) with described at URL (P973), operator (P137) |
| `license` | copyright status (P6216), copyright license (P275) |
| `creator` | creator (P170) |
| `shows` | depicts (P180) |
| `viewpoint` (`rd`, `bearing`) | coordinates of the point of view (P1259) with heading (P7787) |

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

- Needs a `shows` entry with `what`; `image` and `remoteImage` may be left out. `year` may not be a period.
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
