// Checks the model of the building next to the mill with the sizes from data/ themselves: place, direction and layers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { flatRoof } from '../../src/landscape/flat-roof.js';
import { normal } from '../../src/landscape/normal.js';
import { readPlace } from './model-helpers.mjs';

const { shape, location } = readPlace('gebouw-bij-de-molen');
const { building, annex, rearAnnex } = shape.parts;
const L = building.length;
const [mx, my] = location.rd;
const { faces } = flatRoof(mx, my, shape);
/** From the world back to meters along the front and to the back. */
const toModel = ([x, y, z]) =>
  [shape.facing - 90, shape.facing + 180]
    .map(
      (g, i) =>
        (x - mx) * Math.sin((g * Math.PI) / 180) +
        (y - my) * Math.cos((g * Math.PI) / 180) +
        [building.length, building.depth][i] / 2,
    )
    .concat(z);
const local = faces.map(([kind, ring]) => [kind, ring.map(toModel)]);
const extent = (i, rings = local.map(([, r]) => r)) => {
  const w = rings.flat().map((p) => p[i]);
  return [Math.min(...w), Math.max(...w)];
};
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.2, `${a} is not ${b}`);

test('outline and height follow the sizes, and everything stands on the ground', () => {
  const walls = local.filter(([kind]) => kind === 'dark-brick').map(([, r]) => r);
  near(extent(0, walls)[0], 0);
  near(extent(0, walls)[1], building.length + annex.length);
  near(extent(1, walls)[0], 0);
  near(extent(1, walls)[1], annex.depth);
  assert.equal(extent(2)[0], 0);
  assert.equal(Math.max(...local.find(([kind]) => kind === 'roofing-felt')[1].map((p) => p[2])), building.height);
});

test('every face looks outward: away from the middle of its own volume', () => {
  const parts = [
    [
      [0, building.length],
      [0, building.depth],
    ],
    [
      [L, L + annex.length],
      [0, annex.depth],
    ],
    [
      [L - rearAnnex.length, L],
      [building.depth, annex.depth],
    ],
  ];
  for (const [i, [kind, ring]] of faces.entries()) {
    if (!['dark-brick', 'slate', 'roofing-felt'].includes(kind)) continue;
    const r = normal(ring, mx, my);
    const n = r.map((v) => v / Math.hypot(...r));
    const points = local[i][1];
    if (kind !== 'dark-brick') {
      assert.ok(n[2] > 0, `${kind} ${i} does not look up`);
      continue;
    }
    if (Math.min(...points.map((p) => p[2])) > 5) continue; // chimneys
    const m = [0, 1].map((axis) => points.reduce((s, p) => s + p[axis], 0) / points.length);
    const outer = [shape.facing - 90, shape.facing + 180].map(
      (g) => n[0] * Math.sin((g * Math.PI) / 180) + n[1] * Math.cos((g * Math.PI) / 180),
    );
    const within = m.map((v, axis) => v - outer[axis] * 0.1);
    const beyond = m.map((v, axis) => v + outer[axis] * 0.1);
    const isIn = (p) => parts.some((d) => d.every(([a, b], axis) => p[axis] > a && p[axis] < b));
    assert.ok(isIn(within), `wall ${i} is the wrong way round`);
    assert.ok(
      !isIn(beyond) || Math.abs(m[0] - L) < 1e-6 || Math.abs(m[1] - building.depth) < 1e-6,
      `wall ${i} looks inward`,
    );
  }
});

test('windows and doors fall in the front, and two colors never lie over each other on the same layer', () => {
  const flat = local
    .filter(([, r]) => r.every((p) => p[1] < -0.02 && p[1] > -0.1))
    .map(([kind, r]) => ({ kind, layer: r[0][1].toFixed(3), u: extent(0, [r]), z: extent(2, [r]) }));
  assert.ok(flat.length > 15);
  for (const { kind, u, z } of flat) {
    const top =
      u[0] >= L
        ? annex.ridge - ((annex.ridge - annex.eaves) * (u[1] - L)) / annex.length
        : building.height - building.cornice;
    assert.ok(u[0] > 0 && u[1] < L + annex.length && z[1] < top, `${kind} sticks out at ${u}`);
  }
  for (const [i, a] of flat.entries())
    for (const b of flat.slice(i + 1)) {
      const about =
        a.layer === b.layer &&
        [a.u, a.z].every((s, k) => Math.min(s[1], [b.u, b.z][k][1]) - Math.max(s[0], [b.u, b.z][k][0]) > 1e-6);
      assert.ok(!about, `${a.kind} and ${b.kind} lie over each other`);
    }
});
