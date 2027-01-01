// From separate claims to one picture per place. Used by the viewer, the check and the tests.
// A new source adds a claim and never overwrites one.

export const CERTAINTY = { reconstruction: 0, possible: 1, probable: 2, certain: 3 };

/** Turns 1892, { year } or { earliest, latest } always into a range [earliest, latest]. */
export function yearRange(when) {
  if (when === undefined || when === null) return null;
  if (typeof when === 'number') return [when, when];
  if (when.year !== undefined) return [when.year, when.year];
  return [when.earliest ?? -Infinity, when.latest ?? Infinity];
}

/**
 * Picks the best supported claim for start or end.
 * When equally strong claims overlap, only the overlap remains.
 * When they contradict each other, the widest range counts and contradiction is true.
 */
export function interpret(claims, about) {
  const all = claims.filter((b) => b.about === about && b.when !== undefined);
  if (!all.length) return null;
  const top = Math.max(...all.map((b) => CERTAINTY[b.certainty]));
  const strong = all.filter((b) => CERTAINTY[b.certainty] === top).map((b) => yearRange(b.when));
  const earliest = Math.max(...strong.map((m) => m[0]));
  const latest = Math.min(...strong.map((m) => m[1]));
  const fits = earliest <= latest;
  const result = fits
    ? [earliest, latest]
    : [Math.min(...strong.map((m) => m[0])), Math.max(...strong.map((m) => m[1]))];
  const dates = new Set(all.map((b) => b.date).filter(Boolean));
  const contradiction =
    !fits ||
    dates.size > 1 ||
    all.some((b) => {
      const m = yearRange(b.when);
      return m[0] > result[1] || m[1] < result[0];
    });
  return { earliest: result[0], latest: result[1], certainty: top, contradiction };
}

/** Adds the interpretation to a place from data/places. */
export function interpretPlace(place) {
  const start = interpret(place.claims, 'start');
  const end = interpret(place.claims, 'end');
  return { ...place, start, end, contradiction: !!(start?.contradiction || end?.contradiction) };
}
