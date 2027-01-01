// The time scale of the slider and the year texts: right is now, the middle is the cadastre year, left is infinitely far back.
//
//   position = c / (c + years ago),   with c = now - cadastre year
//
// Every c years further back you reach 1/2, 1/3, 1/4, 1/5 ... of the slider.

import { texts } from '../texts.js';

/** Position on the slider, from 0 (prehistory) to 1 (now). */
export function positionOfYear(year, currentYear, cadastreYear) {
  const c = currentYear - cadastreYear;
  return c / (c + Math.max(0, currentYear - year));
}

/**
 * The year that belongs to a position. From the cadastre year on you can choose every year.
 * Before that there are only separate moments, because only then is there a source.
 */
export function yearAtPosition(position, currentYear, cadastreYear, stories) {
  const c = currentYear - cadastreYear;
  if (position >= 0.5) return Math.round(currentYear - c * (1 / position - 1));
  const distance = (m) => Math.abs(positionOfYear(m.year, currentYear, cadastreYear) - position);
  return [...stories, { year: cadastreYear }].reduce((a, b) => (distance(b) < distance(a) ? b : a)).year;
}

/** Readable text for a year: 1927, or "circa 1500 v.Chr." */
export function yearText(year) {
  if (year >= 1000) return String(year);
  if (year >= 0) return texts.yearAfterChrist(year);
  const back = Math.abs(year).toLocaleString('nl-NL', { useGrouping: 'min2' }); // a dot from 10.000 on
  return year < -20000 ? texts.yearLongAgo(back) : texts.yearBeforeChrist(back);
}

/** Empty if nothing is known. */
export function demolitionText([earliest, latest]) {
  const [v, l] = [earliest, latest].map(Number.isFinite);
  if (!v && !l) return '';
  if (!v) return texts.demolishedInOrBefore(latest);
  if (!l) return texts.demolishedInOrAfter(earliest);
  if (earliest === latest) return texts.demolishedIn(earliest);
  return texts.demolishedBetween(earliest, latest);
}

/** Empty if nothing is known. */
export function constructionText([earliest, latest]) {
  const [v, l] = [earliest, latest].map(Number.isFinite);
  if (!v && !l) return '';
  if (!v) return texts.builtInOrBefore(latest);
  if (!l) return texts.builtInOrAfter(earliest);
  if (earliest === latest) return texts.builtIn(earliest);
  return texts.builtBetween(earliest, latest);
}

/** Without a range the year is precise; null is unknown. */
export const preciseEnough = (range) => !range || (!range.includes(null) && range[1] - range[0] <= 2);

/** How many buildings are added (from) and disappear (to) in a year, and for how many of those the year is uncertain. */
export function countChanges(buildings, year) {
  const count = (kind) => {
    const matching = buildings.filter((p) => p[kind] === year);
    return { count: matching.length, uncertain: matching.filter((p) => !preciseEnough(p[`${kind}Range`])).length };
  };
  return { from: count('from'), to: count('to') };
}

/** Also still in the year of demolition (to), because we do not know the day. The shaders compute the same. */
export const existsIn = (building, year) => year >= building.from && year <= building.to;
