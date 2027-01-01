<!-- Why: the starting points of every 3D model that the place records cannot hold; read the section of a place before changing its model. -->
<!-- Limit 30000 characters: one section per model, each read on its own -->

Certainty as in [data.md](data.md); `choice` = our own decision, not a claim about the past.

## oude-kerktoren

- Sizes with their sources: `shape.dimensions` in `data/places/oude-kerktoren.yaml`.
- Proportions can be determined well: the camera follows from the lines of the wall. The scale is less certain: it comes from the two men on the photo (`commons-oude-kerktoren-hapert`).

| Starting point | Value or basis | Certainty |
|---|---|---|
| Scale: the two men on the photo | 1.65 to 1.80 m tall | `possible` |
| Proportion | wall 4.65 times as high as wide and almost straight: at the bell openings it steps in about 8 cm per side | `probable` |
| Wall | about 17.5 m high (16 to 20) | `possible` |
| Spire, estimated while it falls | about 9 m of slate; whole tower about 27 m, without the rod of about 3 m | `possible` |
| Shape | square, all four sides equally wide | `possible` |
| Buttresses | diagonal on the front corners, a step shorter at each string course, up to below the bell openings. The back cannot be seen, so none drawn there | `probable` |
| Place | the house from 1928 that would hide the churchyard gate is BAG 1728100000005863. The maps of 1901 and 1920 are aligned with the Belhuis as fixed point and differ at most 4 m from each other | `possible` |
| Direction | the axis of the church on the map of 1901; turned further, a house from 1928 stands in front of the camera | `possible` |
| Colours | red-brown brick, dark gray slates | `reconstruction` |
| Detail | LoD 2.3, like the kasteeltje. Door, statue, clock, arches and string courses lie flat on the wall, like a texture | `choice` |

## kasteeltje-hapert

- Sizes with their sources: `shape.dimensions` in `data/places/kasteeltje-hapert.yaml`.
- Door in the short side: the window above the door has a mullion in the middle: a thin upright line there on the large scan of `foto-kasteeltje-rhce-147183`; not visible on the small version in the viewer (`probable`).

Back:

| Starting point | Value or basis | Certainty |
|---|---|---|
| Camera of `foto-kasteeltje-rhce-147182` | computed from the windows in the short side with the door; the back not used. Gives place and height of the two back windows nearest that side | `probable` |
| The four other windows | measured on RHCe 147177, almost the same photo as `foto-kasteeltje-rhce-147187`, from those two windows, the length of the house and about equally wide windows. Place and size can be off by 30 cm | `probable` |
| Assumed | windows above each other equally wide, windows on the same storey equally high; needed because bushes and leaves cover part of the windows | `probable` |
| Unclear, so not drawn | a dark spot about 40 cm wide between the two ground floor windows nearest the outbuilding: a small window, or something in the garden | `possible` |

- Not drawn: drainpipe, ivy

Outbuilding and walls:

| Starting point | Value or basis | Certainty |
|---|---|---|
| Place and sizes of the outbuilding | measured on `foto-kasteeltje-rhce-147187`, `foto-kasteeltje-rhce-147188`, RHCe 147178 (another scan of the same shot as 147188) and the old corner photo (`foto-kasteeltje-hapert-hoek`) together, with house and cameras fixed. Without one of the photos the result shifts at most half a metre. Margin about 1 m relative to the house | `possible` |
| Map of 1963 against the photos | the photos win: buildings on that map are drawn roughly. The map puts the middle of the outbuilding about 5 m further to the north-northwest | `possible` |
| Roof without overhang | on the photos the roof does not stick out past the gables; the narrow gutter on the long sides is not drawn | `probable` |
| Doors, windows and passage | measured on RHCe 147178 and `foto-kasteeltje-rhce-147188` (two scans of the same shot), with `foto-kasteeltje-rhce-147185` as check. Margin 30 cm, windows on the long sides 40 to 50 cm | `possible` |
| `foto-kasteeltje-rhce-147185` is the courtyard between house and outbuilding | with both in place, the photo fits if the photographer stood next to the arch in the low wall, camera at 1.57 m | `probable` |
| Ground behind the outbuilding, by the measurement about 0.7 m above the ground of the model | so the plank door starts not at the ground of the model but at the top of the plinth, like the doors of the house; the threshold of the passage in the wall is at the same height | `possible` |
| Assumed: plank door 0.8 m wide | part is behind a tree, about half a metre is visible | `possible` |

- Not drawn: the raised edge on the gables (0.24 m on `foto-kasteeltje-rhce-147187`, 0.32 m on the corner photo, margin 0.1 m: not clearly above the limit of 30 cm), ivy, drainpipe

## gebouw-bij-de-molen

- Sizes are plain numbers in `shape.parts`, without `shape.dimensions`.

| Starting point | Value or basis | Certainty |
|---|---|---|
| Place and sizes | measured on five photos together: `rce-81-453` (1963), `rce-101-629` and `rce-101-631` (1965), `rce-molen-1970`, `hm-366860`. The mill and the viewpoints of 1963, `rce-101-631` and 1970 were fixed. Leaving one photo out shifts the corner on the mill side at most 0.65 m. Margin 1 m | `probable` |
| 3D model laid over those five photos | largest deviation of the outline: 6 cm (1963), 11 cm (`hm-366860`), 15 cm (`rce-101-629`), 14 cm (`rce-101-631`), 22 cm (1970, where the roof edge of the model is too low) | `probable` |
| Two photos of August 1980 (`hm-693612`, `hm-367654`), not used for measuring | corners of the high part differ at most 3 pixels on a photo 400 pixels wide | `probable` |
| Old maps (Topotijdreis) | a building on this spot, in this direction, on the maps of 1953 up to 1993, not on 1999. A map can lag years, so for the demolition the photos win | `probable` |
| `hm-367329`, `hm-367177` | gone: the spot of the building is in frame, but you see the trees and houses behind it | `probable` |
| Year of `hm-366860`: estimated 1980, between 1977 and 1982 | the building is on it, so before June 1982. The wooden fence is also on `hm-367524` (June 1980); photos of January 1974 and May 1977 show white posts on the field side. On the photos of 1977 and April 1980 the place of the fence, on the other side of the mill, cannot be seen well, so the fence can be older than 1980 | `possible` |
| `rce-101-629` and `hm-693612` get no viewpoint | distance from photographer to mill can differ 17 to 18 m | `choice` |
| `hm-366860` gets no viewpoint | a corner kept apart as check lands 10 pixels from the right place, on a photo 282 pixels wide | `choice` |
| Chimneys: place from the photos of 1970 and 1980 | how far back they stand can differ about 1 m | `possible` |
| Rear annex: drawn as on `hm-693612` | the length of 5.3 m can also be 4.2 to 6.6 m. In 1965 a wooden wall stood here | `possible` |
| Colours, measured on `hm-366860` and `hm-693612` | dark brick, dark green shutters and doors, gray low roof. The colour of the flat roof is assumed: it is on no photo | `probable` |
| Assumed: the short side on the Molenstraat is a blank wall | on no photo | `possible` |

- Not drawn: the window in the back wall (place uncertain), the wooden wall of 1965, the low shed on the right of the 1970 photo, the later extension up to the mill, the projection of the portal (about 0.25 m)

## molen-van-hapert

- Sizes with their sources: `shape.dimensions` in `data/places/molen-van-hapert.yaml`.

| Starting point | Value or basis | Certainty |
|---|---|---|
| Wall: laser points of AHN5 (514 points) | median deviation 2 cm; AHN3 agrees to within 2 cm | `certain` |
| Place and length of the cross beams | computed the same two ways as the place of the windows; the two results differ 10 cm | `probable` |
| Direction, position of the sails, hub height and tilt | computed from the sail tips and their shadow on the aerial photo of 2026 (`luchtfoto-pdok`). Direction margin 1 degree (AHN5 gives 238.7); hub height 12.4 m (margin 0.2) | `certain` |
| Windows and doors: direction, and for windows also height | two separate calculations, each with nine photos; houses in the background give the compass direction. Difference at most 3 degrees and 10 cm. The windows on the north side (323 degrees) come from one calculation, as does the north door (24 degrees): other photos show only an edge of it | `probable` |
| Size of windows and doors, height of the doors | measured on six photos, rectified so that you look straight at the wall. Margin 10 cm. The bottom of the doors is not visible on most photos: margin 20 cm | `probable` |
| Holes under the cap | height and size from the same rectified photos, margin 10 cm. On five other photos the direction differs at most 2 degrees | `probable` |
| Cap and sails | stand in every year as in 2026 | `choice` |

- Not drawn: sail cloths, twist of the sails, chains, inscription, the broken cap of 1970

## tramlijn-eindhoven-reusel

- Sizes with their sources: `shape.dimensions` in `data/places/tramlijn-eindhoven-reusel.yaml`.
- With a better photo or drawing, only the numbers in that record and the shape in `src/landscape/tram.js` change.

| Starting point | Value or basis | Certainty |
|---|---|---|
| Route: maps of 1901 up to 1936 | along the provincial road | `certain` |
| Margins of the track (`track.sections`) | own estimate | `possible` to `probable` |
| Place of the tram | middle in front of the facade of the café, locomotive on the west side | `choice` |
| Shape of the locomotive | `breda-bba07037`; openings measured from a computed camera position: edges off by on average 0.7 percent of the body height, at most 3 percent | `probable` |
| Length of the locomotive: `breda-bba07037` | body length against height can be 1.6 to 1.8 | `possible` |
| Width of the locomotive | 2.1 m, estimated | `possible` |
| Carriage (`stoomtram-rijtuig-ab334`) | four axles; neutral colour | `possible` |
| Invented details (`parts.invented*Details`) | hidden by default | `reconstruction` |

- Not drawn: sleepers, connecting rods, smoke, crew, lettering, switches

Check at De Zwaan:

- Viewpoint of `foto-de-zwaan-tram`: computed with the eaves, the ridge and a corner of the café from 3DBAG and with the gauge. The eaves fall within about 1 pixel on the photo.
- The photographer's place can be off 8 m along the road and 2 m across it.
- At the café the track follows the rails on the photo, so the line lies about 1.3 m further south there than on the map.

## toegangspoort-nieuw

- Sizes with their sources: `shape.dimensions` in `data/places/toegangspoort-nieuw.yaml`.

| Starting point | Value or basis | Certainty |
|---|---|---|
| Camera (`foto-nieuwe-toegangspoort`) | computed corners on average 3 pixels from those on the photo, which is 2048 pixels wide | `probable` |
| Place of the posts | how far up the path follows mainly from the roofs and the side path; without the side path the place differs 0.4 m | `probable` |
| Height of the ground at the posts: AHN5 | 28.5 m NAP | `certain` |

## protestantse-kerk

- Sizes with their sources: `shape.dimensions` in `data/places/protestantse-kerk.yaml`; the other sizes are plain numbers in `shape.parts`.
- Measured on the survey of 1941 (`rce-bt-007945`): facades, sections and plan.

| Starting point | Value or basis | Certainty |
|---|---|---|
| Scale: not "1:100" but the 10 m scale bar on `rce-bt-007721` | there the church with pilasters is 8.1 m wide; on the survey of 1941 that width is 651 pixels (scan 4471 pixels wide): 80.4 pixels per metre | `certain` |
| Sizes | 8.1 m wide with pilasters (margin 0.3); 11.0 m long, 11.25 m with the pilasters at the back (margin 0.3); gutter and ridge as in the record (margin 0.25); top of the turret 11.3 m (margin 0.25). Windows and door margin 0.15, turret and dormer 0.2 | `certain` |
| Sources differ | length 11.3 m on the survey of 1941 (with the pilasters at the back), 11.0 m on `rce-bt-007721`, about 10.9 m on the map of 1832. The photo of 1916 (`commons-hervormde-kerk-hapert`) gives a gutter of about 4.6 m, a rough estimate because perspective distorts the height. The survey wins | |
| Pilasters with real depth, 25 cm | part of the outline of the plan, straight up from ground to gutter, without base, capital or moulding. In LoD 2.3 footprint and roof edge are at their real place ([Biljecki, Ledoux and Stoter 2016](https://doi.org/10.1016/j.compenvurbsys.2016.04.005), section 4.4.2 and table 1). LoD 2.3 does not ask for such small jumps in the wall: drawn because they are in the measured plan. Without that depth the church would be 0.5 m narrower than surveyed | `certain` |
| Flat on the wall | the reveals, the brick arches and sills of the windows, the cement middle piece with the door and the decoration above: loose relief in a facade belongs to LoD 3.3. The triangular top, the cornice under the gutter and the dormer do stick out | `certain` |
| Dark rectangle around the front windows on the photo of 1916 | about 1.36 m wide, up to 4.2 m high. The stones of the arch show in it, so it is no deeper opening and is not drawn. What it is, is unknown: mesh before the windows, a trace of shutters or an edit of the photo. No source names it | `choice` |
| Survey against photo of 1916 | point of the triangle 5.85 m on the survey, 5.70 m on the photo; moulding above the door: a wide one of 4.51 to 4.64 m on the survey, one thin line on the photo; sill under the windows 13 cm high on the survey, about 6 cm on the photo; the roof of the turret is a bit rounder on the photo. Front follows the photo; the turret roof takes the middle of photo and survey | `probable` |
| Reveal and sill of the side windows | equal to those of the front windows, because the survey draws them the same way | `probable` |
| Colour | the material is on the survey. Paint colour of door and windows unknown: light and dark follow the black and white photo of 1916, the colour itself is chosen | `choice` |
| Place and direction | parcel C 629 on the cadastral map of around 1832, now Hoogeloon F 1338, facade parallel to the road. Fit that map on parcels in the wide surroundings: with only the nearby parcels the church came 16 m too far northwest. Within the parcel the place was chosen with `commons-kerkeneind-hapert`, which also shows Oude Provincialeweg 82 and 71, and with the distance to the road on the sketch of 1941. Margin 6 m, front facing 197 degrees | `probable` |

- Not drawn: cock and cross with their rods, wall anchors, scrolls on the gutter, the sign left of the door, the sculpture in the triangle, the base of the pilasters next to the door

## severinuskerk

- Sizes are plain numbers in `shape.parts`, without `shape.dimensions`.
- In the BAG the church and the new building of 2022 are one building. So the model stands at its own place (`anchor`), and from 2022 the faces of the new building come next to it.

| Starting point | Value or basis | Certainty |
|---|---|---|
| Axis and origin | 8.03 degrees anticlockwise from east (margin 0.2), origin at the west facade at RD (145595.5 / 375712.0). Ground at 28.4 m NAP | `certain` |
| Plan | edges of walls and roofs on a 0.5 m grid, with the BAG outline (margin 0.3 to 0.6 m) | `certain` |
| Heights (in `shape.parts`) | margin 0.2 to 0.5 m | `certain` or `probable`, see per part |
| Roof of the apse (the east end of the choir) | point at 12.5 m. With 15.1 m, the ridge of the choir, the roof as a whole came out about 1.3 to 1.6 m higher than AHN2, AHN3 and AHN4 measure; with 12.5 m the difference is under 0.1 m | `probable` |
| Camera of the photo of 2017 (`commons-sint-severinuskerk-hapert`) | computed back from ten points on roofs and facades; the points differ at most 8 pixels (about 0.4 m). Too coarse for "Ga hier staan" | `probable` |

- Not drawn: roof overhang, gutters, speklagen (light bands in the wall), boogfriezen (rows of small arches under the roof edge), blind fields (shallow niches without a window), the stairs next to the choir, ball and cross on the turret, the plank door on the south side of the annex under the entrance roof, the second window that on the photo seems to belong to the chapel but by the measures falls outside it

## pastorie-kerkstraat-1

- Sizes are plain numbers in `shape.parts`, without `shape.dimensions`.
- Same axis and origin as the model of `severinuskerk`. From 2022 the new building stands against it, drawn with faces from the 3D model of the BAG.

| Starting point | Value or basis | Certainty |
|---|---|---|
| Plan and heights | ground at 28.6 m NAP; other heights counted from the ground. House gutter 7.5 m and ridge 12.1 m (margin 0.2 to 0.3 m), rear wing ridge 11.8 m (margin 0.3 to 0.5 m), corridor 4.1 m (margin 0.2 to 0.4 m) | `certain` |
| Outbuilding | gutter 4.2 m and ridge 6.7 m (margin 0.3 to 0.4 m) | `probable` |
| Rear wing | north wall 29.1 m from the origin of the model. Measured 29.4 m, but then the west side of the rear wing sticks through the roof of the house (margin 0.5 m) | `certain` |
| East end of the outbuilding | only from AHN2 and AHN3 (margin 0.6 to 0.8 m). The south wall is 0.25 m closer to the house than measured, so that there is no gap | `probable` |
| Bay window | flat roof at 4.3 m; the real zinc roof slopes from 4.0 to 4.6 m (margin 0.4 m) | `certain` |
| Chimney | 0.6 by 0.6 m, top at 10.7 m, on the rear wing. Measured on the photo of 2021 (`commons-kerkstraat-1-hapert`, margin 0.7 m); on AHN2 to AHN5 something sticks out of the roof there too | `possible` |
| Front windows and door | measured on the photo of 2021 (margin 0.3 m); the bottom of the windows in the bay is estimated | `certain` |
| Left side | three windows downstairs and two upstairs, place and size measured on the photo of 2021 (margin 0.2 to 0.4 m); a construction fence hides the bottom downstairs somewhat | `probable` |
| Right side and back (`guessedWindows`) | only on wall parts the corridor does not stand against | `reconstruction` |
| Joint with the new building from 2022 | flat roof at 4.2 m: there the BAG 3D model still had the old roof of the pastorie, which is not shown. The aerial photos of 2022 and 2025 (`luchtfoto-pdok`) show a flat roof there | `probable` |

- Not drawn: depth of the front door (1.1 m inwards), roof overhang, gutters, dentil moulding, arch fields and hanenkam (brickwork above the windows), pirons (ornamental points on the roof), small roof window, glazing bars, and at the back an extension with a flat roof and a later annex (not the rear wing, that one is drawn)

## marnixschool

- Sizes are plain numbers in `shape.parts`, without `shape.dimensions`.
- Corners from the BAG (margin 0.3 m), edges between the parts from AHN2 and AHN3 (margin 0.5 m).

| Starting point | Value or basis | Certainty |
|---|---|---|
| Ground | heights measured from the ground around the school: 28.5 m NAP by AHN2 and AHN3. In the viewer the ground there is now at 28.97 m, and the model stands on that | `choice` |
| Main wing | ridge 7.9 m (margin 0.2 m), gutter 3.8 m at the street and 4.4 m behind (margin 0.3 m) | `certain` |
| Entrance section | gutter 3.1 m, ridge 5.1 m, gable on the east side (margin 0.2 m); flat part behind it 2.8 m (margin 0.15 m) | `certain` |
| Roof overhang | 0.4 m on all sides of the main wing, and on the entrance section on the sides not against the main wing (margin 0.3 m). By AHN2 and AHN3 the roof edge is 0.2 to 0.6 m outside the wall. Seen at the street on the press photo `ed-marnix-sluit`, and at the gables on Street View of 2010 (`straatbeeld-marnixschool-2010-10`). The annex at the street has no overhang | `probable` |
| Annex at the street | ridge 7.3 m, gutter 3.5 m (east) and 3.7 m (west), margin 0.3 m. At the street the roof slopes down; the gutter there was measured at 3.2 m, but in the model it is at 3.5 to 3.7 m because a wing can have only two gutter heights. The annex starts under the roof of the main wing, in the plan 7.2 m from the origin of the model | `certain` |
| Wing behind the school | flat, 4.1 m and 3.4 m (margin 0.15 m). West wall moved 0.1 m, level with the main wing | `certain` |
| Maps of 1984 up to 1995 | behind the school on the west only the kindergarten wing and the piece connecting it to the school | `probable` |
| Gym, place | from the maps of 1963 and 1995 (margin 3 m) | `possible` |
| Old red brick of main wing, entrance and gym | told in Hapert (`mondeling-marnixschool`) | |
| White paint: images of October 2010 (`straatbeeld-marnixschool-2010-10`) | the wall at the street, the entrance section (also the east gable) and the annex at the street (all free sides) | `probable` |
| Parts behind the school not of red brick | told in Hapert; their colour is unknown, the light brick is our choice | |
| Roof | black tiles, seen on a press photo; earlier tiles unknown | `probable` |
| Windows and door at the street (`ed-marnix-sluit`) | measured from proportions to the gutter height (margin 10 to 15%) | `probable` |

- Not drawn: windows on sides without a photo; the high window in the annex, known only from Street View; a possible fifth window at the street, outside the photo; glazing bars, the dark plinth, roof windows, vent pipe, drainpipes, name sign

## mariaschool

- Sizes are plain numbers in `shape.parts`, without `shape.dimensions`.
- No construction drawing. Place from the topographic maps of 1963 up to 1995.
- Sizes of the school and the places of the three photographers were computed together in one go, with the colour photo `foto-mariaschool-kleur`, the photo of 1990 (`bhic-mariaschool-1990`) and `rhc-eindhoven-147072`, which the archive dates 1954. Possible because the photos are taken from different sides.

| Starting point | Value or basis | Certainty |
|---|---|---|
| Place and direction | middle at RD 145624, 375634, front to the west-southwest (255 degrees). Margin 4 m and 4 degrees: the maps are vague and differ | `probable` |
| Scale | width of the main building fixed at 19.8 m (margin 5%), from an assumed storey height of 4.2 m. The bricks (10 courses per 62.5 cm, also assumed) give 2 to 5% smaller sizes, the roof tiles 5 to 10%. All other sizes scale along | `probable` |
| Check of the scale | the wall of the school building at Bernhardstraat 4, right on the photo of 1990, did not count in the calculation. With the height from AHN2 (31.2 m NAP) its top lands 0.6 pixel from the photo, its bottom 0.5 | |
| Main building | 19.8 m wide, 8.35 m deep (margin 0.4 m), gutter 9.25 m, ridge 13.8 m. Ridge in the middle, roof 47 degrees on both sides. On the maps the school is about 10 m deep, but buildings are often drawn too big there | `probable` |
| Middle section | 7 m wide, sticks 0.55 m forward (margin 0.1 m). The curved edge of the gable was measured on the colour photo | `probable` |
| Wings | left 7.5 m wide, right 7.35 m (margin 0.2 m), gutter 4.4 m at the wall, ridge 8.1 m, roof pitch 43 to 45 degrees, overhang 0.4 m, front 0.95 m behind that of the main building. The depth of 7.9 m follows from a ridge in the middle | `probable` |
| Length of the whole | 34.65 m, measured on the photos. On the maps of 1963 up to 1995 it is 35 to 42 m: buildings are often drawn too big on old maps | `probable` |
| Parts to the back | right up to 22 m, left up to 14 m from the origin of the model, from the maps (margin 3 m). On the photo of 1990 the right side wall changes look about 20 m from the origin, which fits the map. Roof pitch that of the wings | `possible` |
| Colour | average of large areas on the colour photo. The viewer makes the colours less bright than on that photo. The roof stays somewhat more orange than the roofs on the aerial photo | `probable` |
| Front windows | place and size measured on the colour photo and the photo of 1990. The wings have a wide window in three parts; the right part of the right wing falls partly outside the colour photo | `probable` |
| Glazing bars | two horizontal and three upright per window, at the narrow middle part in the wings only the horizontal ones. Measured on the colour photo and the photo of 1990, margin about 0.05 m relative to the front | `probable` |
| Statue of Mary (`statueOfMary`) | margin about 0.05 m relative to the front | `probable` |
| Wings from 1959 | the map of 1953 shows one block of about 30 m without wings; 1959 is kept | `probable` |

- Not drawn: windows in the side of the right wing, their place cannot be measured; the small panes from before 1980; speklagen and mouldings; drainpipes; the garden wall; the convent; the school building that later came on the east side

## toegangspoort-oud

- The direction of lane and gate and what it rests on are in `shape.dimensions` in `data/places/toegangspoort-oud.yaml`; the other sizes are plain numbers in `shape`.

## sigarenfabriek-claassen

- Sizes are plain numbers in `shape.parts`, without `shape.dimensions`.

| Starting point | Value or basis | Certainty |
|---|---|---|
| Scale and camera: the aerial photo `commons-sigarenfabriek-claassen`, with a computed position of the plane | uses points of known place: the roofs of Lindenstraat 6, 8 and 10 and the boundary between the road behind the factory and the parcel, on today's cadastral map. Assumed: the light flat roof runs up to that boundary. The position for "Ga hier staan" was computed again afterwards, with the factory itself too: about 220 m from the factory and 115 m above the ground. Direction computed, but the distance to the plane can be about 70 m off | `probable` |
| Place | `location.rd` is the point 19.5 m from the northeast corner, along the facade and to the back. The facade faces north, a bit east (14.2 degrees on the compass). Can be 3 m off | `probable` |
| Windows, doors, front and the dark band with the name | drawn after the aerial photo and the photos from the Facebook group | `probable` |
| Years | front building and halls from 1935, sloped roof up to 1968, third storey and raised side wall from 1969. None of these years is known: they are limits that fit the photos and the tender of 1934 | `choice` |
| The two doors of the porch | seen on `foto-claassen-brand-1`, place and size estimated | `probable` |
| Assumed: the rearmost work hall is cut off at an angle at the road | the corner is on no photo. Drawn square it would stick about 2 m over the edge of the road | `possible` |
| Depth and windows of the annex | measured together on `foto-claassen-1981` and `foto-claassen-garage-zwartwit`: back 25 m behind the facade, margin about 1 m. Assumed: the west wall in line with that of the wing | `possible` |
| West side of the front building | measured on `foto-claassen-brand-1`. The lowest window is already on `foto-claassen-groeten-uit-hapert`, the raised wall with the upper window only on photos with the third storey | `probable` |
| Colour | gray: almost all photos measured on are black and white | `choice` |
| Light and dark, from `commons-sigarenfabriek-claassen` (brightness 0 to 255, median) | facade 104-109, long wing 119-138, work hall 136, flat roof of the hall 196 (the lightest roof), wall of a white hall 174; facade, wing and white hall: walls facing north | `choice` |
| White from 1969 | facade with pilasters, west side of the front building with raised side wall, porch, front and west side of wing and third storey; so on the photos of the fire of 1981 and on `foto-claassen-1981`. Year of painting unknown; 1969 is the estimated year of the third storey, and on all photos with that storey front and west side are light | `choice` |
| Stays gray | east side of the front building (looks unpainted on `foto-claassen-brand-3`), backs, halls and annex (no photo shows them white) | `choice` |

- Not drawn: arches above the windows (drawn straight), the letters on the band, mouldings and decorative brickwork, windows at the back
