// Which years belong to a place and which card to a year. Pure, without DOM.
import { yearRange } from './claims.js';
import { yearText } from '../app/time.js';
import { texts } from '../texts.js';

/** Outside these years the slider gets lighter. Only when the sources agree. */
export function lifespan(place, mapData) {
  if (!place)
    return {
      from: Number.isFinite(mapData?.from) ? mapData.from : -Infinity,
      to: mapData?.toRange?.[1] ?? mapData?.to ?? Infinity,
    };
  const { start, end } = place;
  if (!start || start.contradiction || !Number.isFinite(start.earliest)) return { from: -Infinity, to: Infinity };
  return { from: start.earliest, to: end && !end.contradiction ? (end.latest ?? Infinity) : Infinity }; // open is null in data.json
}

/** The card with a year that is closest to `year` on the slider, or null. positionOf: year -> position on the slider. */
export function nearestCard(row, year, positionOf) {
  const distance = (k) => Math.abs(positionOf(k.year) - positionOf(year));
  return row.filter((k) => k.year !== null).reduce((a, b) => (a && distance(a) <= distance(b) ? a : b), null);
}

/**
 * In which years a place existed: [{ from, to, fromRange?, toRange?, instant? }]. Empty when we do not know.
 * The argument is the building or point on the map. For a building in 3D the years in which it is drawn count.
 */
export function periods({ faces, from, to, fromRange, toRange, place }) {
  // Without a known start year the viewer draws the building from 1832. That is no fact, so it does not go on the label
  if (faces) return [{ from: fromRange?.some(Number.isFinite) === false ? -Infinity : from, to, fromRange, toRange }];
  const { kind, start, end, claims = [] } = place ?? {};
  const first = yearRange(start);
  const last = yearRange(end);
  if (kind === 'event' && first) return [{ from: first[0], to: first[1], instant: true }];
  if (start || end)
    return [{ from: first?.[0] ?? -Infinity, to: last?.[1] ?? Infinity, fromRange: first, toRange: last }];
  return claims
    .filter((b) => b.about === 'use')
    .map((b) => yearRange(b.when))
    .filter(Boolean)
    .map(([v, l]) => ({ from: v, to: l }));
}

/** The text on the label when a place does not exist in `year`: the years in which it did. Empty when it does exist then, or when we do not know. positionOf: year -> position on the slider. */
export function whenPresent(times, year, positionOf) {
  if (!times.length || times.some((p) => year >= p.from && year <= p.to)) return '';
  const distance = ([j]) => Math.abs(positionOf(j) - positionOf(year));
  const ends = times
    .flatMap((p) => [
      [p.from, p],
      [p.to, p],
    ])
    .filter(([j]) => Number.isFinite(j));
  const [j, p] = ends.reduce((a, b) => (distance(b) < distance(a) ? b : a));
  if (p.instant) return yearText(j);
  // One estimated year on the label: the middle between the earliest and the latest possible year. The story card shows both years
  const years = ([v, l]) => {
    if (!Number.isFinite(v) || !Number.isFinite(l)) return '';
    if (v === l) return yearText(v);
    const middle = yearText(Math.floor((v + l) / 2));
    return middle.startsWith(texts.circa) ? middle : texts.approximately(middle);
  };
  const start = p.fromRange ?? [p.from, p.from];
  const end = p.toRange ?? [p.to, p.to];
  const from = years(start);
  let to = years(end);
  if (!to && Number.isFinite(end[0])) to = texts.orLater(yearText(end[0]));
  if (!to && Number.isFinite(end[1])) to = texts.noLaterThan(yearText(end[1]));
  if (to) return !from ? texts.untilYear(to) : from === to ? from : texts.fromTo(from, to);
  if (from) return texts.from(from);
  if (Number.isFinite(start[1])) return texts.alreadyThereIn(yearText(start[1]));
  return Number.isFinite(start[0]) ? texts.cameInOrLater(yearText(start[0])) : '';
}
