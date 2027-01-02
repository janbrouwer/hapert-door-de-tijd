// The trees with a planting year from special-trees.json: when they are there, and what their shader needs to know of them.
import SPECIAL from '../landscape/special-trees.json' with { type: 'json' };

const FULL = [255, 255, 255, 255];

/** What we know of a tree in special-trees.json. A tree with its own measured year was seen on no flight: it stands at full height. */
export function oldTree(kind, flights) {
  const entry = SPECIAL[kind - 10];
  const planted = entry?.drawnFrom ?? (entry?.planted && Math.floor((entry.planted[0] + entry.planted[1]) / 2));
  if (!planted) return;
  // When the first flight missed it, the next measurement counts: otherwise a tree that stood there for years disappears
  const seen = [flights.find((v) => v) || 0, ...flights.slice(1)];
  return {
    planted,
    until: entry.until ?? 9999,
    flights: seen,
    ...(entry.measured && { measuredIn: entry.measured, flights: FULL }),
  };
}

/** The attributes of old trees, per instance or per vertex. measured: the year of the size of a tree without its own. times: how many per tree. */
export function setOld(geometry, Attribute, trees, measured, times = () => 1) {
  const old = [];
  const until = [];
  trees.forEach((t, i) => {
    for (let v = 0; v < times(i); v++) {
      old.push(...t.trunk, t.planted, t.measuredIn ?? measured);
      until.push(t.until);
    }
  });
  geometry.setAttribute('old', new Attribute(new Float32Array(old), 4));
  geometry.setAttribute('until', new Attribute(new Float32Array(until), 1));
}
