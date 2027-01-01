// The labels, the dots of the photos, the view area and the buildings that light up: what is marked on the map.
import { members } from './links.js';
import { sharedUniforms } from '../view/material.js';
import { places } from '../app/load.js';
import { s } from '../app/state.js';
import { spots } from './spots.js';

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
}
