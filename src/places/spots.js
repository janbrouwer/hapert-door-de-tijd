// Where a place stands on the map, and which building, name, addresses and main place belong to it.
import { mainId, members, nameIn } from './links.js';
import { selectAddresses } from '../stories/place-cards.js';
import { texts } from '../texts.js';
import { landscape, places, buildings } from '../app/load.js';
import { s } from '../app/state.js';

/** A point on the ground at an RD location. Null without a location or without an origin (the demo landscape). */
export function pointAtRd(rd) {
  if (!rd || !landscape.meta.origin) return null;
  const [x, y] = rd.map((v, i) => v - landscape.meta.origin[i]);
  return {
    x,
    y,
    get groundLevel() {
      return landscape.heightAt(x, y);
    },
  };
}

/** Where a story about a place stands: its building, or without a shape only a point. Without a location it is not in this list. */
export const spots = new Map(
  places.flatMap((o) => {
    const building = buildings.find((p) => p.place === o);
    if (building) return [[o.id, building]];
    const point = !o.shape && pointAtRd(o.location?.rd);
    if (!point) return [];
    // Do not spread: that would fix groundLevel at the height of now
    return [[o.id, Object.assign(point, { id: o.id, name: o.name, place: o, number: -1 })]];
  }),
);
/** The main place a story belongs to. A story of the general timeline belongs nowhere. */
export const mainOf = (item) => item && mainId(item, places);
const addressesOf = (p) => selectAddresses(landscape.addresses?.[p.id]);
/** On the card of the place: also the addresses of the parts. */
export const spotAddresses = (p) =>
  selectAddresses(
    (p.place ? members(p.place.id, places).map((o) => o.bag ?? o.id) : [p.id]).flatMap(
      (id) => landscape.addresses?.[id] ?? [],
    ),
  );
/** The main spot of a building: the name, the years and the addresses come from there. */
export const mainSpot = (p) => spots.get(mainOf(p.place?.id ?? p.id)) ?? p;
// A former address is no name
export const buildingName = (p, year = s.year) => {
  const { addresses, former } = addressesOf(p);
  return (p.place ? nameIn(p.place, year) : p.name) ?? (former ? undefined : addresses[0]?.address) ?? texts.building;
};
/** The building of a card, and otherwise the one you follow. A story of the general timeline has none. */
export const spotOf = (k) => (k.item ? (spots.get(k.item) ?? s.follow?.building ?? null) : null);

export const onGround = ([x, y]) => ({ x, y, groundLevel: landscape.heightAt(x, y) });

/** From when the slider in photo mode runs: the earliest start of the place and all its parts. */
export function earliestRange(p) {
  const years = [p, ...members(p.place?.id ?? p.id, places).map((o) => spots.get(o.id))].flatMap(
    (q) => q?.fromRange?.[0] ?? [],
  );
  return years.length ? [Math.min(...years)] : undefined;
}
