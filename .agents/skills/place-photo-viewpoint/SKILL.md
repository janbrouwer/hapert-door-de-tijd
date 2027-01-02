---
name: place-photo-viewpoint
description: Use when a photo in this timeline has to go on the map where the photographer stood, or be laid over the 3D model. Also when an existing viewpoint does not fit well, when photo and 3D model do not line up, or when you want to measure on a photo for a 3D model. For one photo or a whole series.
---

# Find where the photographer stood

A viewpoint is a calculation with a margin, not a guess by eye. A photo without a viewpoint is better than a photo with a wrong one: "cannot be determined" is a good outcome.

## Start

1. Run `yarn data`, then `yarn graph <id>` for the photo and for the place on it. Read what is known.
2. Keys and allowed values: `docs/data-sources.md`, under `viewpoint` and `viewpoint.evidence`. An example with a full measurement: `data/sources/commons-kerkstraat-31-hapert.yaml`.

## The script

The script is `pipeline/photo_pose.py`.

| Command, after `yarn photo-pose` | What you get |
|---|---|
| `corners "<street> <number>" 60` or `corners X Y 60` | terrain height and all corners of buildings within 60 m, in RD (map coordinates in metres) and metres above NAP. Each height says what it is, such as ridge, eaves or ground, and on which roof face the point lies |
| `crop PHOTO X Y WIDTH HEIGHT raw/photo-pose/<id>/crop.png` | an enlarged piece of the photo with a grid in pixels |
| `compute MEASUREMENT.yaml --draw raw/photo-pose/<id>/check.png` | the viewpoint, the margin, the errors and a check image |

What a command writes (`--draw`, the output of `crop`) goes under `raw/photo-pose/<id>/` of the main checkout (`git worktree list` names it first). Make the folder first. A photo we may not publish: keep the photo file, its measurement files and all the script writes about it outside the checkout (the script accepts an absolute path to a photo).

## 1. First see whether it can be done

Look on the photo for fixed points whose real place you know: corners of roofs that still stand, a building of known size, the edge of a road.

| On the photo | What you then know |
|---|---|
| A building of known size, and houses far behind or beside it | Place and direction. This is the best case |
| One building with corners, nothing else | The direction, but not surely the distance: a close photo with a wide-angle lens looks like a far one with a telephoto lens |
| Only something that looks the same from all sides: a round mill, two equal posts | The distance, not the side. Find a window, door, house or another photo of the same time that proves the side |
| A track or road of which you know the width and position | A good extra check for height and direction |
| A vanished building whose size is still unknown, without houses that still stand | No place. For a 3D model you can still measure proportions on the photo, along straight lines in the wall |
| A building, and an old tree that still stands | The trunk is an extra point close by, and that helps most with the distance. See "Trunks" in step 2 |
| Only trees, field, sky or an interior | Nothing. Stop and report what is missing |

1. Give a photo a viewpoint only when you have the file and `shows` has a `what`. `year` may not be a period. For an ordinary house `what` is the BAG number, the national number of the building.
2. `shows` missing? Add it first. `yarn data` lists public photos without a place in `raw/photos-without-place.md`, if `raw/` exists.

For a series:

1. Photos without a viewpoint: `grep -L "^viewpoint" $(grep -lE "^kind: \"?photo" data/sources/*.yaml)`.
2. Judge at most 40 at a time on one overview with small images. Start with large scans of buildings that still stand, with a neighbouring house in view.
3. Several scans of the same shot: give only the largest a viewpoint.

## 2. Measure

1. Take the first `image`. Without one: a copy of the photo at `url`, kept outside the checkout (see "The script"). All pixels and `size` are about that whole file, white border included. Measured on a larger scan? Convert the points and check that the framing is the same.
2. Find the real place of the points with `corners`, using only buildings that stood there in the year of the photo.
   - Points of a building with the same roof number lie on the same roof face.
   - Eaves: two points with the same roof number and about the same height, both marked `eaves`. Ridge: the same with two points marked `ridge`.
   - A point marked `unclear` can still be a corner of the roof, but never use it as ridge or eaves.
   - A strip of flat roof along the eaves: the edge you see on the photo often belongs to `edge of flat roof`.
   - `bottom of the model`: for the foot of a wall take the terrain level (the real ground) on the same line.
   - In old buildings the construction year (`from`) is often wrong: the years in `data/places/` go first.
   - A building with its own 3D model, such as the mill or a building that is gone: take size and place from `data/places/`, and put in `subjectMargin` how many metres that place can be off.
3. Read the points off a `crop`, enlarged at least 3 times.
   - Spread them over the photo: near and far, left and right.
   - The script wants at least 6 readings: a point counts for 2, a line for at most 2, a check for none. More is better: with 6 you do not notice a wrong point.
   - `error`: how well you can point at it, in pixels. `margin`: how many metres the point can be off in reality.
   - Take corners and straight lines in the wall, not the outline of the building.
4. Keep at least one point apart with `check: true`, on another building. It takes no part and shows whether the outcome is right. No other building? Take another part of the same one and report that the check is weak.

Roofs:

- In 3DBAG, the national 3D map of buildings, the roof does not stick out beyond the wall. On the photo it often does, 0.2 to 0.3 m at the eaves and at the tip of the gable. Give such a point or line a larger `margin`.
- 3DBAG often leaves out the bend in a roof and draws the face straight. A bend visible on the photo and no `bend` from `corners`: the eaves in 3DBAG sit at the height of the bend, so too high. Leave those eaves out. Do use the ridge, and use the upright corners of the wall as a line.
- Check whether the roof was altered later.

Houses in the background:

1. Compute first with the building itself only.
2. The check image shows the last four digits of the BAG number on the houses behind it. Recognise a house by its shape, look up its corners with `corners` and add them.

Trunks: a trunk often stands close by while the building stands further away, so it helps to find the distance, which the corners of the building alone often do not.

1. Surely the same tree? It must have stood there in the year of the photo and still stand now. Compute first without the trunk and check with that outcome whether the thickness fits the tree of today: thickness in metres = width in pixels / `focalLength` * distance to the tree. Back then it was thinner rather than thicker. A trunk much thicker than today's is probably another tree, which stood closer. A thick trunk in front can also hide a tree behind it.
2. Find the place of the trunk in the laser points of AHN (the national height measurement, per square kilometre on basisdata.nl as COPC). Take a winter measurement, when the trees are bare, such as AHN4, and look at the points from the side. The trunk stands where the branches come together at the bottom, mostly under the middle of the crown.
3. Do not just take the trunk from `public/landscape/trees/`. The trunk in those files is sometimes in fact shrubs under the crown: at one of the two beeches at the Belhuis it was 7 m off.
4. Do not point out the trunk on the aerial photo. Tall trees lean there: at the other beech the middle of the crown was 3.5 m from the trunk.
5. Put the trunk in the measurement as an upright line, from 1 to 4 m above the ground, and read the middle of the trunk on the photo at two heights. It counts only for left and right. Take for `margin` at least half the thickness of the trunk plus the uncertainty of its place, mostly 0.5 to 1 m.

```yaml
lines:
  - { name: "stam rechterbeuk", from: [145660.2, 375437.7, 29.5], to: [145660.2, 375437.7, 32.5], pixels: [[417.5, 236], [416.5, 190]], error: 3, margin: 0.7 }
```

Compute first with `check: true`. Is the trunk right, then let it take part and keep another point apart as a check. On `rce-166-595` the margin became 8.0 m instead of 9.7 m this way, while all other points still fitted. Never use the crown: it grows, is pruned and looks different in winter.

Too few points on the facade? First compute the viewpoint of a recent photo of the same building and take the places of windows and doors from it. Name that in `provenance`.

The measurement file is `viewpoint.evidence` plus `photo` and `year`. Example, invented numbers:

```yaml
photo: <file from step 1>
year: 1900                    # which buildings come on the check image, may be left out
subject: [100000, 400000]     # RD of the building on the photo
distances: [20, 40]           # estimated distance in metres, where the search starts
subjectMargin: 0              # how many metres the place of that building can be off
points:
  - { name: "nok links", rd: [100001.0, 400002.0], nap: 35.00, pixel: [400, 170], error: 2, margin: 0.2 }
  - { name: "nok rechts", rd: [100011.0, 400004.0], nap: 35.20, pixel: [650, 160], error: 2, margin: 0.2 }
  - { name: "dakhoek buurhuis", rd: [100030.0, 399990.0], nap: 33.00, pixel: [120, 200], error: 2, check: true }
lines:                        # when you see an edge, but not its end point
  - { name: "goot", from: [100000.0, 400003.0, 31.0], to: [100012.0, 400006.0, 31.1], pixels: [[430, 240], [560, 220]], error: 2, margin: 0.3 }
```

The script already has a wide starting value for these three. Fill one in only when the photo gives a reason, and write that reason down. Never choose a tight value to make the photo fit.

| Key | Meaning | Without it |
|---|---|---|
| `eyeAboveGround: [1.6, 0.25]` | height of the camera above the ground in metres, and how uncertain | 1.6 m. An old square photo was often taken with the camera held at the belly: then use `[1.1, 0.3]` |
| `focalLength: [900, 300]` | how far the lens zooms in, in pixels, and how uncertain | 1.2 times the longest side |
| `center: [640, 410, 20]` | middle of the original image in pixels (x, y), and how uncertain. Needed for a cropped print | the middle of the file |

Lens data in the photo (EXIF):

- A digital photo often keeps the camera and the focal length in millimetres, which often makes the margin much smaller.
- The files in `public/images/` have no lens data: look at the original file, on Wikimedia Commons under "Metadata", or ask the maintainer for the original of an upload. A scan of a print has none.
- Photo of a Nikon D3400, not cropped: `focalLength` = millimetres from the lens data / 23.5 * longest side of `image` in pixels, with 3% of that as uncertainty. At 27 mm and 1280 pixels that is `[1471, 44]`.
- Is it cropped? The original should be 6000 x 4000 pixels (upright 4000 x 6000), and `image` should have the same ratio. One of the two is off: leave `focalLength` out.
- Other camera: compute the same way, with the sensor width and full image size of that camera. Look them up and name the source in the measurement. Not found: leave `focalLength` out. Never estimate them.
- GPS in a photo only hints where to search: on earlier photos it was 3 to 268 m off. Even when it is right, the certainty does not go up and it does not count as a check.

## 3. Compute and judge

1. Run `yarn photo-pose compute MEASUREMENT.yaml --draw raw/photo-pose/<id>/check.png`.
2. Look at the check image at full size.
3. Behind each error stands `expected`: that many pixels the point can be off because of the `error` and `margin` you filled in, and for a check also because the computed place is not exact. `WARNING` comes only when the error is more than 3 times `expected`. With a large `expected`, no `WARNING` does not mean the point is right.

| What you see | What you do |
|---|---|
| `WARNING` at a point that takes part | Look again: wrong corner, altered roof or wrong house. Remove it only with a reason |
| Another place or direction fits almost as well: its `cost` (all errors together, lower is better) is less than 10 higher | The photo alone does not decide. Find proof for the side the photographer stood on (window, door, house, shadow). Only a hint: `possible`, with a margin that holds the other place too. Nothing: the photo cannot be determined |
| `WARNING` at a check | The outcome is wrong, however small the other errors. Find the cause. If you then let the point take part, choose a new check and report that the first one failed. The second fails too: stop |
| `weak check` | This point can hardly show an error. Choose another. No better point: it counts as no check |
| `expected error too large` | `expected` is more than 5% of the longest side of the photo, so even a large error goes unnoticed. Choose a point whose place you know better, or one further away. Do not lower `margin` to lose the message. A check with this message does not count as a check |
| `comes mostly from the prior knowledge` at focal length | The photo says little about the lens, so the distance is uncertain. Find a point at a very different distance. For eye height, center and a `focalLength` from lens data this message is normal |
| The margin is larger than the distance to the subject | Cannot be determined |
| The lines on the check image do not lie on the photo | The outcome is wrong, also without `WARNING` |

- Take over the margin of the script. Usually the distance is uncertain, not the direction: say so. Make the margin larger when you know something the script does not, never smaller.
- Were the sizes of the 3D model measured on the same photo? Then a small error proves nothing. Only something outside the building is then a check.
- Take all other numbers from one outcome together, without rounding or changing them.

## 4. Record it

1. Put the `viewpoint` block in the source file in `data/sources/`, with `certainty`, `text` and `provenance`.

| Certainty | When |
|---|---|
| `probable` | margin at most 5 m, the place of the points used was measured, it is certain from which side the photo was taken, and a check from outside the building is right |
| `possible` | one or more of those four are missing. A check that fails does not fall here: see step 3 |

2. Put the measurement in `viewpoint.evidence`.
3. `text`: what on the photo differs from the 3D model. `provenance`: what you computed with and what you assumed. Write Dutch for residents: "de hoeken van het dak", not "de projectie" or "het brandpunt". Examples to adapt:
   - `text`: "Op de foto heeft de schuur een steiler dak dan in het 3D-model."
   - `provenance`: "We hebben deze plek berekend aan de hand van de hoeken van het dak van de kerk en van twee huizen. De hoogte van de camera hebben we geschat."
4. Photo used for a 3D model, but the viewpoint cannot be determined: put it with the reason in `WITHOUT_VIEWPOINT` in `test/photos/photo-pose.test.mjs`.
5. Keep the measurement file and check image in `raw/photo-pose/<id>/` for a next measurement.
6. A photo we may not publish: keep its files outside the checkout (see "The script"); the viewpoint may be published (`docs/data.md`, Publishing).
7. Never upload a photo to an online service and do not name people on it.
8. Run `yarn data`, then `yarn check && yarn test`.
9. In the viewer choose "Ga hier staan" and slide between photo and model, also on a screen 390 pixels wide.

## 5. Report to the maintainer

1. Per photo: succeeded or not, the margin, the certainty and whether an independent check was right.
2. The check image.
3. What you assumed, and which photo or map would make it better.
4. What is wrong in the 3D model or the map. Do not change that silently.
