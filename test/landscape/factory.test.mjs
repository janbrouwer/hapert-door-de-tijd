// Checks the model of the Claassen cigar factory with the sizes from data/ themselves: place, direction, layers and years.
import test from 'node:test';
import assert from 'node:assert/strict';
import { factory } from '../../src/landscape/factory.js';
import { normal } from '../../src/landscape/normal.js';
import { readPlace, checkOverlaps } from './model-helpers.mjs';

const { shape, location } = readPlace('sigarenfabriek-claassen');
const [mx, my] = location.rd;
// Every part its own block of years: this way the test knows which part a face belongs to
for (const [part, d] of Object.entries(shape.parts)) d.years = { ...d.years, part };
const { faces, evidence, years } = factory(mx, my, shape);

const bearings = [shape.facing - 90, shape.facing + 180].map((g) => [
  Math.sin((g * Math.PI) / 180),
  Math.cos((g * Math.PI) / 180),
]);
/** From the world back to meters along the front (u), to the back (v) and up. */
const toModel = ([x, y, z]) => [...bearings.map(([a, b], i) => (x - mx) * a + (y - my) * b + shape.center[i]), z];
const all = faces.map(([kind, ring], i) => {
  const points = ring.map(toModel);
  const n = normal(points);
  const l = Math.hypot(...n);
  return { kind, points, n: n.map((w) => w / l), years: years[i], part: years[i].part };
});
const extent = (points, axis) => [Math.min(...points.map((p) => p[axis])), Math.max(...points.map((p) => p[axis]))];
const facesOf = (part) => all.filter((v) => v.part === part);
const shownIn = (year) => all.filter(({ years: j }) => year >= (j.from ?? -Infinity) && year <= (j.to ?? Infinity));
const partsIn = (year) => new Set(shownIn(year).map((v) => v.part));

test('every part has faces and every face a certainty', () => {
  assert.ok(evidence.every((b) => b >= 1 && b <= 3));
  for (const part of Object.keys(shape.parts)) assert.ok(facesOf(part).length > 0, part);
});

test('the walls stand on the ground', () => {
  for (const part of [
    'wing',
    'frontAnnex',
    'porch',
    'halls',
    'flatHall',
    'connectingRoof',
    'smokestack',
    'annex',
    'wideChimney',
  ]) {
    assert.ok(
      Math.abs(
        extent(
          facesOf(part).flatMap((v) => v.points),
          2,
        )[0],
      ) < 1e-6,
      part,
    );
  }
  assert.ok(all.every((v) => v.points.every((p) => p[2] > -1e-6)));
});

test('every standing face looks away from the middle of its part', () => {
  for (const [i, { part, kind, points, n }] of all.entries()) {
    if (Math.abs(n[2]) > 0.01) continue;
    const points0 = facesOf(part).flatMap((v) => v.points);
    const outward = [0, 1].reduce((s, axis) => {
      const [a, b] = extent(points0, axis);
      const [c, d] = extent(points, axis);
      return s + n[axis] * ((c + d) / 2 - (a + b) / 2);
    }, 0);
    assert.ok(outward > -1e-6, `${part}: ${kind} ${i} looks inward`);
  }
});

test('the front looks at facing', () => {
  const wall = facesOf('frontAnnex').find((v) => v.points.every((p) => Math.abs(p[1]) < 1e-6));
  const world = normal(faces[all.indexOf(wall)][1], mx, my);
  assert.ok(Math.abs((Math.atan2(world[0], world[1]) * 180) / Math.PI - shape.facing) < 1e-3);
});

test('at the front two faces never lie over each other on the same layer', () => {
  const flat = all
    .filter((v) => v.n[1] < -0.999)
    .map((v) => ({ ...v, layer: v.points[0][1].toFixed(3), u: extent(v.points, 0), z: extent(v.points, 2) }));
  assert.ok(flat.length > 100);
  const together = (a, b) =>
    (a.years.from ?? -Infinity) <= (b.years.to ?? Infinity) && (b.years.from ?? -Infinity) <= (a.years.to ?? Infinity);
  for (const [i, a] of flat.entries())
    for (const b of flat.slice(i + 1)) {
      const overlaps =
        a.layer === b.layer &&
        together(a, b) &&
        [a.u, a.z].every((s, k) => Math.min(s[1], [b.u, b.z][k][1]) - Math.max(s[0], [b.u, b.z][k][0]) > 1e-6);
      assert.ok(!overlaps, `${a.part} ${a.kind} and ${b.part} ${b.kind} lie over each other at u ${a.u}, z ${a.z}`);
    }
});

test('in 1950 the long wing has a sloped roof, in 1975 a third storey', () => {
  const [earlier, later] = [partsIn(1950), partsIn(1975)];
  assert.ok(earlier.has('wingRoof') && !earlier.has('addedStorey'));
  assert.ok(later.has('addedStorey') && !later.has('wingRoof'));
  assert.ok(!earlier.has('sideWall') && later.has('sideWall'));
  assert.ok(partsIn(1920).has('secondChimney') && !earlier.has('secondChimney'));
  for (let year = 1913; year <= 1988; year++)
    assert.ok(partsIn(year).has('wingRoof') !== partsIn(year).has('addedStorey'), `${year}`);
});

test('the front annex has light walls with even lighter pilasters, and the flat roof of the hall is light', () => {
  const kinds = (part) => [...new Set(facesOf(part).map((v) => v.kind))].sort();
  assert.deepEqual(kinds('frontAnnex'), ['light-brick', 'light-pointed-brick', 'roof', 'wall']);
  assert.deepEqual(kinds('flatHall'), ['brick', 'cement']);
  assert.ok(
    facesOf('flatHall')
      .filter((v) => v.kind === 'cement')
      .every((v) => v.n[2] > 0.999),
  );
});

/** Which way a wall looks, seen from the road. */
const side = ({ n }) => (n[1] < -0.99 ? 'front' : n[0] > 0.99 ? 'west' : n[1] > 0.99 ? 'back' : 'east');

test('up to 1968 nothing is white, from 1969 the front and the west side of the buildings on the road', () => {
  assert.equal(shownIn(1968).filter((v) => v.kind === 'wall').length, 0);
  const expected = ['addedStorey', 'porch', 'wing', 'frontAnnex', 'sideWall']
    .flatMap((part) => [`${part} front`, `${part} west`])
    .sort();
  for (const year of [1969, 1981]) {
    assert.deepEqual(
      [
        ...new Set(
          shownIn(year)
            .filter((v) => v.kind === 'wall')
            .map((v) => `${v.part} ${side(v)}`),
        ),
      ].sort(),
      expected,
    );
    // On those sides no brick remains, not on the pilasters either
    assert.deepEqual(
      shownIn(year).filter((v) => expected.includes(`${v.part} ${side(v)}`) && v.kind.match(/brick/)),
      [],
    );
  }
});

test('in no year do two faces coincide', () => {
  for (const year of [1950, 1968, 1969, 1981]) checkOverlaps(shownIn(year), year, { sameSide: true });
});
