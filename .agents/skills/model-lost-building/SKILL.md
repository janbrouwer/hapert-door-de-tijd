---
name: model-lost-building
description: Use when making, measuring or improving a 3D model of a vanished or altered building in this timeline (church, tower, house, gate), from construction drawings, old maps, photos, drawings or descriptions. Also when the sizes, scale, certainty, colour or detail of a model in src/landscape/ are in question.
---

# Model a lost building

A model shows what the sources prove. A convincing guess is worse than a visible gap. The viewer can show or hide uncertain parts, but only when you record them as a part of their own.

Use these steps once you have sources.

## Start

1. Run `yarn data`, then `yarn graph <id>` for the place.
2. Keys and allowed values: `docs/data-places.md`, under `shape`, `parts` and `dimensions`; `docs/data-models.md`, per model; `docs/data.md`, under Certainty. What each existing model rests on: `docs/models.md`. Examples: `yarn graph protestantse-kerk`, `yarn graph oude-kerktoren`.

## 1. Order the sources

1. Read the place, all sources of its claims, and every source in `data/sources/` whose `shows` points to the place.
2. Sources contradict each other: the higher row of the table wins. Exception: a photo shows it was built differently from the design drawing, then follow the photo. Write the difference down.

| Source | Take from it | Watch out |
|---|---|---|
| 1. Survey: facades, section, plan | all sizes | Take the scale from a scale bar or a known size, not from "1:100": a scan is rarely as large as the original. A design may have been built differently |
| 2. Map: cadastre 1832, BAG, topographic map | outline, direction, place | Lay the map over parcels or buildings that still exist and note how many metres it is off |
| 3. Photo | shape and proportions | First settle which side you see, and whether it is the outside or the inside. Estimate the scale with people or bricks and give a margin |
| 4. Description | material, numbers, years | |
| 5. Drawing by an artist | what stood there and where | no sizes |

3. Measure outline and direction on the map first and only then estimate heights, also when you have a photo.

## 2. Fill in this table

1. One row per part. Fill in every column; "cannot be seen" is also an answer. Fill in the sizes after step 3.

| Part | Source | Measured, seen, described, inferred or invented | Size with margin | Certainty | Younger than the building? |
|---|---|---|---|---|---|

2. The third column sets the certainty:

| What you know | `certainty` |
|---|---|
| shape and size measured on a survey | `certain` |
| shape seen, size estimated | `probable` |
| badly visible, or only described | `possible` |
| inferred: a bare wall or roof face that must be there, but is on no source | `possible` |
| invented: windows, doors or decoration on a side that is on no source | `reconstruction` |

3. The margins of the sizes go in `docs/models.md`. A visitor sees what is `reconstruction` only on request. For claims the table in `docs/data.md` holds.
4. One piece is more or less certain than the rest: make it a part of its own.
5. A part that is younger than the building or was replaced later, such as new sails on an old mill: give it `years: { from, to }` and say so in its `text`. See `src/landscape/mill.js`. `docs/data-places.md` lists which models take `years`.
6. Only the colour unknown: say so in the `text` of the part. A separate part "colour" cannot exist: every part needs faces in the model.

## 3. Measure

1. Survey: find per facade how many pixels make a metre and check the width on a second drawing. Measure on the full-size scan, and measure every length and width on the facade and on the plan. Facades contradict each other: follow the plan for length and width.
2. Windows and doors: measure the opening, not the glass. A drawn side of the opening makes the glass narrower than the hole in the wall. Count the panes on the drawing too.
3. Photo: for every photo you use, first find where the photographer stood, with [place-photo-viewpoint](../place-photo-viewpoint/SKILL.md). Measure on the photo only after that. No viewpoint: you can only measure proportions, along straight lines in the wall (joints, mouldings, corners).
   - Trees on the photo: an old tree that still stands helps to find where the photographer stood. See "Trunks" in [place-photo-viewpoint](../place-photo-viewpoint/SKILL.md). With two photos of which you know the viewpoint you can also find the place of a vanished tree: the trunk stands where the two sight lines cross. With one photo you only know the direction. Then estimate the distance from the thickness of the trunk, with a wide margin.
4. Buttresses: measure wall and buttresses apart. Otherwise the building gets too wide.
5. One uncertain base size: give all other sizes as a part of it (as unit `ratio` only when the base size is `shape.width` and the model reads parts of it, as `mansion` and `church-tower` do). One better measurement then makes all sizes right again. With a survey, simply use metres.
6. A size with other evidence than its part, or of no part, goes in `shape.dimensions`; otherwise it is a plain number in the part (`docs/data-places.md`, under Shape).
7. Check image: draw the upright, level and sloping edges of your model over the source, for every side you can see. On a photo draw them in perspective, with the camera you found. Height lines alone do not count. Call a size checked only when the lines fit the source.
8. Make that check image twice: first with the sizes, and after building once more with the faces the model itself gives. Write down per facade the largest deviation in centimetres, of door, mouldings and panes too. A model can look about right while one cornice is half a metre too narrow.
9. Compare: lay the sizes beside a building already in the viewer and beside what a description says, such as "higher than the new tower". It does not fit: find out which size is wrong.

## 4. Choose what you draw

The style is LoD 2.3, a fixed measure for how much detail a 3D model has ([Biljecki, Ledoux and Stoter 2016](https://doi.org/10.1016/j.compenvurbsys.2016.04.005), section 4.4.2 and table 1): the main shape with the real roof, and the rest flat on the wall as a texture. Even fully zoomed in the view is more than 100 metres wide, so small details are hardly visible.

| As its own 3D shape | Flat on the wall | Only in the text |
|---|---|---|
| walls with the pilasters of the plan, roof with overhang, buttresses, turret, chimney, dormer, annex, and a cornice or triangular top that sticks out as far as the roof edge | windows, doors, arches, niches, other mouldings, pilasters around a door, clock face, statue of a saint | weathercock, cross, rod, ball, wall anchor, gutter, sign, bell (unless you see it through an open turret), and other loose or protruding pieces thinner than 30 cm |

1. Pilasters in the measured plan: take them into the outline of the walls and draw that straight up to the eaves, without base or moulding, also when they stick out less than 30 cm. In LoD 2.3 outline and roof edge are at their real place; drawn flat, the building gets too narrow. Other relief on the facade belongs to LoD 3.3 and stays flat, except what the table lists as its own 3D shape. See `aroundCorner` in `src/landscape/church.js`.
2. Give every layer on a wall its own distance to that wall, otherwise the image flickers. See `A` to `D` in `src/landscape/church-tower.js`.
3. We draw the texture ourselves. Photos on the walls were tried: trees that stood in front of the house then lie flat on the wall.
4. Colour:

| Colour | Do |
|---|---|
| named in the source or measured on a colour photo | `ownColor: true` |
| unknown | leave `ownColor` out: the whole model gets one warm tint |
| only black and white photos | `ownColor: gray`: light and dark, no colour |

5. A new colour goes in `KIND_COLORS` in `src/view/material.js`. Put the colour of the source there: when it is brighter than the aerial photo, the viewer grays it itself.
6. In doubt about a colour: choose gray.

## 5. Build

1. Use an existing model when it fits (`shape.model` in `docs/data-places.md`). Otherwise make a new file in `src/landscape/` with `makeFaces` from `src/landscape/faces.js`.
2. Register a new model:

| Where | What |
|---|---|
| `MODELS` in `src/landscape/models.js`, read by the viewer and the data check | the model |
| `MODEL_KEYS` in `scripts/data/model-keys.mjs` | its new keys |
| `docs/data-places.md`, under Shape, and `docs/data-models.md` | the model and its keys |

3. Test that the faces look outward, the wall stands on the ground, every face has a certainty and the front faces the direction of `facing`.
4. Test that on a wall with many layers, usually the front, two colours never overlap on the same layer. Turn one face around and see the test fail. See `test/landscape/church.test.mjs`.
5. A new kind of roof only casts a shadow on the ground when it is in `atLeast` in `src/view/contact-shadow.js`.
6. A photo named as `source` of a part needs a `viewpoint`, or a reason in `WITHOUT_VIEWPOINT` in `test/photos/photo-pose.test.mjs`.
7. Put the starting points (scale, camera, assumptions, what you leave out) as a table in a section of `docs/models.md`, not on the map in the viewer.
8. Leave out what you do not know, never invent it, and fill in `location.margin`.
9. Write the Dutch texts a resident reads. Examples to adapt:

| Key | Example |
|---|---|
| `shape.explanation` | "Zo zag het gebouw er ongeveer uit. We weten niet alles zeker." |
| `parts` `text` | "De muren zijn gemeten op de bouwtekening. De kleur weten we niet." |
| `dimensions` `text` | "We hebben deze maat bepaald door het gebouw op de foto te vergelijken met de mannen die ervoor staan." |

10. A size changed? Search the old number with `git grep -n -F "<number>" -- docs/models.md data/places`, change the claims and texts that repeat it, and compute again every viewpoint that rests on this model, with [place-photo-viewpoint](../place-photo-viewpoint/SKILL.md).
11. Run `yarn check && yarn test && yarn build`.

## 6. Look

1. Put the model beside the source, seen from the same side.
2. View the first and the last year the building stood, and the year after, with every choice under "Kies wat je ziet".
3. Do that on a screen 390 pixels wide too.
4. Trees near the building: choose "Ga hier staan" at every photo with a viewpoint and check that trunk lies on trunk and crown on crown, in the year of the photo. The trunk is off: check first the place of the tree (if it still stands, in the laser points) and only then the viewpoint. Only the crown is off: the estimated growth can be wrong, or the tree is pruned or bare. Do not change the building to make a tree fit.
5. Check that no building of today sticks through the model. The BAG gives the construction year of the oldest part, so a later annex appears too early. Then lay the maps from before and after the demolition side by side and ask the maintainer what to do. To see the model without later buildings, set the slider to the first year the building stood.
6. Every part equally certain, at least `probable`, and `ownColor` is `true` or `gray`: "Kies wat je ziet" is absent. That is as it should be.

## 7. Report to the maintainer

1. The table of step 2.
2. The check image of step 3. Made from a source we may not publish: it does not belong in this repo, leave it out and tell the maintainer.
3. Where sources contradict each other, and what you chose.
4. What you left out.
5. Only questions you cannot answer yourself by measuring.
