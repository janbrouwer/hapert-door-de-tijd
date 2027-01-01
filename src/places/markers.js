// The labels, the dots of the photos, the view area and the buildings that light up: what is marked on the map.
import { resolveId, members } from './links.js';
import { existsIn } from '../app/time.js';
import { cardForPhoto } from '../stories/general-row.js';
import { findCard, photoOf } from '../stories/card.js';
import { markerPhoto } from '../stories/place-photos.js';
import { periods, whenPresent } from '../stories/place-years.js';
import { makeLabels, labelHeight } from './labels.js';
import { makeViewpoints } from '../photos/viewpoints.js';
import { DOT_DISTANCE, viewArea } from '../photos/photo-pose.js';
import { texts } from '../texts.js';
import { sharedUniforms } from '../view/material.js';
import { $ } from '../app/page.js';
import { landscape, sources, data, places } from '../app/load.js';
import { s, shownView } from '../app/state.js';
import { tileView } from '../view/landscape-view.js';
import { timeline, general, onSlider } from '../stories/timeline.js';
import { spots, buildingName, mainSpot, mainOf, pointAtRd } from './spots.js';
import { thumbnailOf } from './images.js';
import { showAll, openCard } from '../stories/open-card.js';
import { follow } from '../stories/follow.js';
import { flyToCard, fly, viewWith } from '../view/flight.js';

export const labels = makeLabels($('labels'), { select: (spot) => follow(spot.building) });
export const viewpoints = makeViewpoints($('labels'), { select: (dot) => selectPhoto(dot), group: selectDots });
/** A dot per photo with a viewpoint and a card. Without an origin (the demo landscape) there is no location for it. */
const photoDots = !landscape.meta.origin
  ? []
  : Object.entries(sources).flatMap(([id, source]) => {
      const card = source.viewpoint && cardForPhoto(id, timeline, data);
      if (!card || (card.item && !spots.has(card.item))) return [];
      const [x, y] = source.viewpoint.rd.map((v, i) => v - landscape.meta.origin[i]);
      return [
        {
          id,
          title: source.title,
          bearing: source.viewpoint.bearing,
          card,
          point: {
            x,
            y,
            get groundLevel() {
              return landscape.heightAt(x, y);
            },
          },
        },
      ];
    });
/** Tapping a dot opens the story with the photo, never the photo itself right away. */
function selectPhoto({ card: { item, card } }) {
  if (item) {
    follow(spots.get(item), { card, moveSlider: false });
    return flyToCard();
  }
  if (s.follow) showAll();
  openCard(findCard(general, card));
}
const DOT_SCALE = 90; // meters: tapping a dot with a number comes at most this close
/** Look closer until the dots are apart. If that is impossible, a list of the photos. */
function selectDots(dot, dots) {
  if (s.view.scale <= DOT_SCALE + 1)
    return labels.openList(
      dot,
      texts.photosHere,
      dots.map((f) => ({ name: f.title, label: f.title, select: () => selectPhoto(f) })),
    );
  const smallest = Math.min(
    ...dots.flatMap((a, i) => dots.slice(i + 1).map((b) => Math.hypot(a.ownX - b.ownX, a.ownY - b.ownY))),
  );
  const center = (field) => dots.reduce((sum, f) => sum + f.point[field], 0) / dots.length;
  const point = { x: center('x'), y: center('y'), groundLevel: center('groundLevel') };
  const k = {
    ...s.view,
    x: point.x,
    y: point.y,
    scale: Math.max(DOT_SCALE, (shownView.scale * smallest) / (DOT_DISTANCE + 4)),
  };
  fly(
    viewWith(k, tileView.screenPosition(k)(point), [
      tileView.viewWidth / 2,
      (tileView.viewHeight - tileView.bottomInset) / 2,
    ]),
  );
}

/** What the photographer of the photo on the open card saw, with the building on it. Null: no photo with a viewpoint. */
function viewAreaOfCard() {
  const dot = photoDots.find((f) => f.id === photoOf(s.selection?.card));
  if (!dot || !s.selection.building) return null;
  // The subject is the nearest place that is in the photo: at the card of the gate the gate, not the house further on
  const distance = (p) => Math.hypot(p.x - dot.point.x, p.y - dot.point.y);
  const [building = s.selection.building] = sources[dot.id].shows
    .flatMap((t) => spots.get(resolveId(t.what, places)) ?? [])
    .sort((a, b) => distance(a) - distance(b));
  return { building, ...viewArea(sources[dot.id].viewpoint, [dot.point.x, dot.point.y], [building.x, building.y]) };
}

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
  const photo = photoOf(s.selection?.card); // with an open card only the dot of that photo
  s.viewArea = viewAreaOfCard();
  tileView.viewArea.set(s.viewArea);
  viewpoints.set(
    s.selection?.card ? photoDots.filter((f) => f.id === photo).map((f) => ({ ...f, active: true })) : photoDots,
  );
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
