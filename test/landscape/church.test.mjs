// Checks the model of the Protestant church with the sizes from data/: direction, sizes, openings and certainty.
import test from 'node:test';
import assert from 'node:assert/strict';
import { church } from '../../src/landscape/church.js';
import { normal } from '../../src/landscape/normal.js';
import { readPlace } from './model-helpers.mjs';

const { shape, location } = readPlace('protestantse-kerk');
const [mx, my] = location.rd;
const { faces, evidence } = church(mx, my, shape);
const { walls, roof, spire } = shape.parts;

const center = (ring) => ring[0].map((_, i) => ring.reduce((s, p) => s + p[i], 0) / ring.length);
const looks = (ring) => {
  const n = normal(ring, mx, my);
  const l = Math.hypot(...n);
  return n.map((v) => v / l);
};
const compass = ([x, y]) => (Math.round((Math.atan2(x, y) * 180) / Math.PI) + 360) % 360;
const point = (p, n) => (p[0] - mx) * n[0] + (p[1] - my) * n[1] + p[2] * n[2];
const heights = (ring) => ring.map((p) => p[2]);
const rings = (kind) => faces.filter(([s]) => s === kind).map(([, ring]) => ring);
const outerWalls = rings('brick').filter(
  (ring) =>
    Math.abs(looks(ring)[2]) < 0.01 && Math.max(...heights(ring)) - Math.min(...heights(ring)) > walls.height - 0.01,
);

/** Does a point on the ground lie within the outline formed by the bottoms of the walls? */
function within([x, y]) {
  return outerWalls.reduce((isIn_, ring) => {
    const [a, b] = ring.filter((p) => p[2] < 0.01);
    return a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]) ? !isIn_ : isIn_;
  }, false);
}

test('walls and roof look outward, the door to the facing', () => {
  assert.ok(outerWalls.length > 20); // six sides with the pilasters
  for (const ring of outerWalls) {
    const n = looks(ring);
    const m = center(ring);
    assert.ok(
      !within([m[0] + n[0] * 0.01, m[1] + n[1] * 0.01]) && within([m[0] - n[0] * 0.01, m[1] - n[1] * 0.01]),
      `wall at ${m}`,
    );
  }
  // Of the slates only the underside of the overhang looks down; the 15 sloped roof faces look up, the 2 cheeks of the dormer sideways
  const nz = rings('slate').map((ring) => looks(ring)[2]);
  assert.deepEqual([nz.filter((z) => z < -0.01).length, nz.filter((z) => z > 0.01).length, nz.length], [1, 15, 18]);
  const cheeks = rings('slate').filter((ring) => Math.abs(looks(ring)[2]) <= 0.01);
  const axis = center(cheeks.map(center));
  for (const ring of cheeks)
    assert.ok(point(center(ring), looks(ring)) > point(axis, looks(ring)), 'a cheek of the dormer looks inward');
  assert.deepEqual(
    rings('church-door').map((ring) => compass(looks(ring))),
    [shape.facing],
  );
});

test('stands on the ground, is 8.1 meters wide, with the ridge and the top of the turret at their height', () => {
  const z = faces.flatMap(([, ring]) => heights(ring));
  assert.ok(Math.abs(Math.min(...z)) < 1e-9);
  assert.ok(Math.abs(Math.max(...z) - spire.helm.at(-1)[1]) < 1e-9);
  assert.ok(Math.abs(Math.max(...rings('slate').flatMap(heights)) - roof.ridge) < 1e-9);
  const g = ((shape.facing - 90) * Math.PI) / 180;
  const right = [Math.sin(g), Math.cos(g), 0];
  const u = outerWalls.flatMap((ring) => ring.map((p) => point(p, right)));
  assert.ok(Math.abs(Math.max(...u) - Math.min(...u) - (shape.width + 2 * walls.pilasterSize[2])) < 1e-6);
  assert.ok(Math.abs(Math.max(...u) + Math.min(...u)) < 1e-6);
});

test('every window and the door lie a few centimeters in front of a wall, and within it', () => {
  const openings = faces.filter(([kind]) => ['church-glass', 'church-door'].includes(kind));
  assert.equal(openings.length, 9); // four side windows, two in the slanted sides, two at the front and the door
  for (const [kind, ring] of openings) {
    const n = looks(ring);
    const along = [-n[1], n[0], 0];
    assert.ok(
      outerWalls.some((wall) => {
        const inFrontBy = point(center(ring), n) - point(wall[0], n);
        const u = wall.map((p) => point(p, along));
        return (
          looks(wall).every((v, i) => Math.abs(v - n[i]) < 1e-6) &&
          inFrontBy > 0.02 &&
          inFrontBy < 0.09 &&
          ring.every(
            (p) =>
              point(p, along) > Math.min(...u) && point(p, along) < Math.max(...u) && p[2] >= 0 && p[2] < walls.height,
          )
        );
      }),
      `${kind} at ${center(ring)}`,
    );
  }
});

test('every face is certain: everything was measured on the survey', () => {
  assert.deepEqual([...new Set(evidence)], [3]);
});

/** Does [a, z] lie within the polygon? */
const inFace = (corners, [a, z]) =>
  corners.reduce((isIn_, [a0, z0], i) => {
    const [a1, z1] = corners[(i + 1) % corners.length];
    return z0 > z !== z1 > z && a < a0 + ((z - z0) * (a1 - a0)) / (z1 - z0) ? !isIn_ : isIn_;
  }, false);

test('at the front two colors never lie over each other on the same layer, because that flickers', () => {
  const g = (shape.facing * Math.PI) / 180;
  const n = [Math.sin(g), Math.cos(g), 0];
  const right = [-n[1], n[0], 0];
  const atFront = faces
    .filter(([, ring]) => looks(ring).every((v, i) => Math.abs(v - n[i]) < 1e-6))
    .map(([kind, ring]) => ({
      kind,
      layer: point(ring[0], n).toFixed(3),
      corners: ring.map((p) => [point(p, right), p[2]]),
    }));
  for (const [i, p] of atFront.entries())
    for (const q of atFront.slice(i + 1)) {
      if (p.kind === q.kind || p.layer !== q.layer) continue;
      const [[a0, a1], [z0, z1]] = [0, 1].map((k) => [
        Math.max(...[p, q].map((v) => Math.min(...v.corners.map((h) => h[k])))),
        Math.min(...[p, q].map((v) => Math.max(...v.corners.map((h) => h[k])))),
      ]);
      for (let a = a0 + 0.0037; a < a1; a += 0.01)
        for (let z = z0 + 0.0037; z < z1; z += 0.01) {
          assert.ok(
            !(inFace(p.corners, [a, z]) && inFace(q.corners, [a, z])),
            `${p.kind} lies over ${q.kind} at ${a.toFixed(2)}, ${z.toFixed(2)}`,
          );
        }
    }
});

/** From the world back to the model: u right of the middle, y from the front to the back. */
const [right, inward] = [shape.facing - 90, shape.facing + 180].map((g) => [
  Math.sin((g * Math.PI) / 180),
  Math.cos((g * Math.PI) / 180),
  0,
]);
const model = (p) => [point(p, right), point(p, inward) + walls.length / 2, p[2]];

test('you can look through the turret, below and beside the bell', () => {
  for (const u of [0.05, 0.38]) {
    const hit = faces
      .filter(([, ring]) =>
        inFace(
          ring.map(model).map(([a, , z]) => [a, z]),
          [u, 8.8],
        ),
      )
      .map(([kind]) => kind);
    assert.deepEqual(hit, [], `at u ${u}`);
  }
});

test('the posts, the bell, the beam and the cornice of the turret look outward', () => {
  const turret = faces
    .map(([kind, ring]) => [kind, ring.map(model)])
    .filter(([kind, ring]) => ['old-wood', 'wood', 'iron'].includes(kind) && ring.some((p) => p[2] > 8.7 + 1e-9));
  const [radius] = spire.uprights;
  const posts = Array.from({ length: 8 }, (_, k) => ((k + 0.5) * Math.PI) / 4).map((t) => [
    Math.sin(t),
    spire.position - Math.cos(t),
  ]);
  const axis = [0, spire.position];
  let count = 0;
  for (const [kind, ring] of turret) {
    const m = center(ring);
    const n = normal(ring);
    const l = Math.hypot(...n);
    const [nx, ny, nz] = n.map((v) => v / l);
    const outward = (c, z) => nx * (m[0] - c[0]) + ny * (m[1] - c[1]) + nz * (m[2] - z);
    let c = axis;
    let z = m[2];
    if (kind === 'old-wood') {
      const nearest = posts.map(([u, y]) => [u * radius, spire.position + (y - spire.position) * radius]);
      c = nearest.reduce((a, b) =>
        Math.hypot(m[0] - a[0], m[1] - a[1]) < Math.hypot(m[0] - b[0], m[1] - b[1]) ? a : b,
      );
    } else if (kind === 'iron') z = 9.0;
    else if (m[2] < spire.cornice[0][1]) z = (spire.beam[2] + spire.beam[3]) / 2;
    else z = (spire.cornice[0][1] + spire.cornice.at(-1)[1]) / 2;
    assert.ok(outward(c, z) > 0, `${kind} at ${m} looks inward`);
    count++;
  }
  assert.equal(count, 32 + 17 + 6 + 18); // posts, bell with underside, beam, cornice with underside and top
});

test('the model is built from the dimensions in the data', () => {
  const changed = structuredClone(shape);
  changed.parts.spire.sides = 6;
  const lead = church(mx, my, changed).faces.filter(([kind]) => kind === 'lead');
  assert.equal(lead.length, (spire.helm.length - 1) * 6 + 1); // six sides per layer of the roof of the turret, and its top
});
