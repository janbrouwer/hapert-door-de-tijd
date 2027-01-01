// The cards of the general row, and which card belongs to a photo. Pure, without DOM.
import { aboutItem, resolveId } from '../places/links.js';
import { card, photoOf, claimCard, byYear, findCard } from './card.js';
import { nameClaim } from './name-claim.js';
import { placeCards } from './place-cards.js';

/** The cards of the general row, by year. Without a year last. mapOnly: counts for the label of the place, but is not in the row. */
export function cards({ places, sources, stories }) {
  // A story with a place has no card of its own: the claim with a heading of that place tells it
  const result = stories
    .filter((m) => !m.place)
    .map((m) => {
      const story = card({
        id: `story:${m.year}`,
        item: null,
        about: 'story',
        m: [m.year, m.year],
        short: m.title,
        heading: m.title,
        text: m.text,
        source: m.source,
      });
      return { ...story, headline: m.title };
    });
  for (const place of places) {
    const photos = aboutItem(place.id, { places, sources }).events;
    const make = (b, short, heading) => ({
      ...claimCard(place, b, photos, sources, { short, heading }),
      mapOnly: !!place.mapOnly,
    });
    const withHeading = (place.claims ?? []).filter((b) => b.heading);
    result.push(...withHeading.map((b) => make(b, b.short ?? b.heading, b.heading)));
    if (withHeading.length) continue;
    const first = nameClaim(place.claims ?? []);
    if (first) result.push(make(first, place.short ?? place.name, place.name));
  }
  return result.sort(byYear);
}

/** The card that belongs to the photo: its own card at the place, otherwise the one that borrows it, first in the general row (item null). Null: no card. */
export function cardForPhoto(id, general, data) {
  const what = data.sources[id]?.shows?.find((t) => t.what)?.what;
  const item = what && resolveId(what, data.places);
  const row = item ? placeCards(item, data, { name: '' }) : [];
  // The id of the photo itself, also when its card was merged into another: that photo then comes on top
  if (findCard(row, `photo:${id}`)) return { item, card: `photo:${id}` };
  const loose = general.find((k) => photoOf(k) === id);
  if (loose) return { item: null, card: loose.id };
  const borrowed = row.find((k) => photoOf(k) === id);
  return borrowed ? { item, card: borrowed.id } : null;
}
