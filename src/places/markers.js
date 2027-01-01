// The labels, the dots of the photos, the view area and the buildings that light up: what is marked on the map.
import { members } from './links.js';
import { existsIn } from '../app/time.js';
import { markerPhoto } from '../stories/place-photos.js';
import { periods, whenPresent } from '../stories/place-years.js';
import { makeLabels, labelHeight } from './labels.js';
import { texts } from '../texts.js';
import { sharedUniforms } from '../view/material.js';
import { $ } from '../app/page.js';
import { data, places } from '../app/load.js';
import { s } from '../app/state.js';
import { general, onSlider } from '../stories/timeline.js';
import { spots, buildingName, mainSpot, mainOf, pointAtRd } from './spots.js';
import { thumbnailOf } from './images.js';
import { follow } from '../stories/follow.js';

export const labels = makeLabels($('labels'), { select: (spot) => follow(spot.building) });

/** These buildings light up, the rest does not. */
export const highlight = (numbers) => {
  sharedUniforms.uSelection.value = sharedUniforms.uSelection.value.map((_, i) => numbers[i] ?? -1);
};

/** The numbers that light up when this building is selected. */
export function numbersOf(selected) {
  if (!selected || selected.place?.shape?.trams) return []; // the tram keeps its own colors, only the label gets a color
  // At a building the other buildings of that place light up too, whichever you select. A gate lights up on its own
  const extra =
    selected.place?.kind === 'building'
      ? members(selected.place.id, places)
          .filter((o) => o.kind === 'building' && o.id !== selected.place.id)
          .flatMap((o) => spots.get(o.id) ?? [])
      : [];
  return [selected, ...extra].map((p) => p.number);
}

/** What is selected on the map: the building lights up and the labels follow. */
export function markSelection() {
  const selected = s.selection?.building ?? s.follow?.building ?? null;
  highlight(numbersOf(selected));
  document.body.classList.toggle('story-open', !!s.selection?.card);
  const labelFor = (building, active) => {
    const object = mainSpot(building).place;
    const photo = markerPhoto(object, data);
    const heightIn = labelHeight(building);
    const trams = building.place?.shape?.trams;
    const currentTram = () => trams?.find(({ years: { from, to } }) => s.year >= from && s.year <= to);
    const height = () => (existsIn(building, s.year) && (!trams || currentTram()) ? heightIn(s.year) : 0); // if the building is not there that year, the label points to the ground
    const times = periods(building);
    const whenText = () => whenPresent(times, s.year, onSlider);
    return {
      id: building.id,
      building,
      point: building,
      height,
      whenText,
      active,
      photo: photo && thumbnailOf(photo),
      icon: object?.icon,
      get name() {
        return currentTram()?.name ?? buildingName(building);
      },
      count: general.filter((k) => mainOf(k.item) === building.place?.id).length,
    };
  };
  // A story with a location of its own stands there, not at the building. If that location is unknown, no label points to it
  const ownLocation = (card, building) => {
    const point = pointAtRd(card.location.rd);
    return point
      ? [
          {
            ...labelFor(building, true),
            point,
            name: card.short,
            height: () => 0,
            whenText: () => texts.placeEstimated,
          },
        ]
      : [];
  };
  const k = s.selection?.card;
  labels.set(
    k
      ? !s.selection.building
        ? []
        : k.location
          ? ownLocation(k, s.selection.building)
          : [labelFor(s.selection.building, true)]
      : s.follow
        ? [labelFor(s.follow.building, true)]
        : [...new Set(general.map((k) => mainOf(k.item)))].flatMap((item) =>
            spots.has(item) ? [labelFor(spots.get(item), false)] : [],
          ),
  );
}
