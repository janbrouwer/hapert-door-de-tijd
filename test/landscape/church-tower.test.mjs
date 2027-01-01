// Checks the model of the old church tower with the sizes from data/: direction, height, closedness and certainty.
import test from 'node:test';
import assert from 'node:assert/strict';
import { churchTower } from '../../src/landscape/church-tower.js';
import { normal } from '../../src/landscape/normal.js';
import { readPlace } from './model-helpers.mjs';

const { shape, location } = readPlace('oude-kerktoren');
const [mx, my] = location.rd;
const { faces, evidence } = churchTower(mx, my, shape);
const { shaft, spire } = shape.parts;

const center = (ring) => ring[0].map((_, i) => ring.reduce((s, p) => s + p[i], 0) / ring.length);
const looks = (ring) => {
  const n = normal(ring, mx, my);
  const l = Math.hypot(...n);
  return n.map((v) => v / l);
};
const compass = ([x, y]) => (Math.round((Math.atan2(x, y) * 180) / Math.PI) + 360) % 360;
const SIDES = [0, 90, 180, 270].map((g) => (shape.facing + g) % 360).sort((a, b) => a - b);
const heights = (ring) => ring.map((p) => p[2]);
/** How far a point lies from the axis of the tower, measured in the viewing direction n. */
const outward = (p, n) => (p[0] - mx) * n[0] + (p[1] - my) * n[1];
/** The walls of the storeys: upright faces of brickwork, wider than half the foot. */
const walls = faces
  .map(([kind, ring], i) => ({ kind, ring, evidence: evidence[i] }))
  .filter(
    (v) =>
      v.kind === 'brick' &&
      Math.abs(looks(v.ring)[2]) < 0.01 &&
      Math.hypot(v.ring[1][0] - v.ring[0][0], v.ring[1][1] - v.ring[0][1]) > 0.5 * shape.width &&
      Math.max(...heights(v.ring)) - Math.min(...heights(v.ring)) > 0.5 * shape.width,
  );

test('per storey four walls facing outward, the front looks at the facing', () => {
  assert.equal(walls.length, 16);
  for (const { ring } of walls) assert.ok(outward(center(ring), looks(ring)) > 0);
  assert.deepEqual(
    [...new Set(walls.map(({ ring }) => compass(looks(ring))))].sort((a, b) => a - b),
    SIDES,
  );
  const door = faces.filter(([kind, ring]) => kind === 'door' && Math.min(...heights(ring)) < 0.01);
  assert.deepEqual(
    door.map(([, ring]) => compass(looks(ring))),
    [shape.facing],
  );
});

test('stands on the ground, is the width at the foot and as high as the sizes together', () => {
  const z = faces.flatMap(([, ring]) => heights(ring));
  assert.ok(Math.abs(Math.min(...z)) < 1e-9);
  assert.ok(Math.abs(Math.max(...z) - (shaft.top + spire.height) * shape.width) < 1e-6);
  const foot = walls.filter(({ ring }) => Math.min(...heights(ring)) < 0.01);
  assert.equal(foot.length, 4);
  for (const { ring } of foot) assert.ok(Math.abs(outward(center(ring), looks(ring)) - shape.width / 2) < 1e-6);
});

test('slanted buttresses on the front corners, which stop below the bell openings', () => {
  const slanted = faces.filter(
    ([kind, ring]) =>
      kind === 'brick' &&
      SIDES.every((k) => Math.abs(compass(looks(ring)) - k) % 90 === 45) &&
      Math.abs(looks(ring)[2]) < 0.01,
  );
  assert.equal(slanted.length, 18); // two corners, three storeys, three sides
  assert.ok(slanted.every(([, ring]) => Math.max(...heights(ring)) <= shaft.stringCourses[2] * shape.width + 1e-6));
});

test('every opening lies a few centimeters in front of a wall', () => {
  const openings = faces.filter(([kind]) => ['door', 'plinth'].includes(kind));
  assert.ok(openings.length > 10);
  for (const [kind, ring] of openings) {
    const n = looks(ring);
    const m = center(ring);
    assert.ok(
      walls.some((wall) => {
        const z = heights(wall.ring);
        const inFrontBy = outward(m, n) - outward(wall.ring[0], n);
        return (
          compass(looks(wall.ring)) === compass(n) &&
          inFrontBy > 0.02 &&
          inFrontBy < 0.09 &&
          m[2] > Math.min(...z) &&
          m[2] < Math.max(...z)
        );
      }),
      `${kind} at ${m}`,
    );
  }
});

test('bell openings on all four sides, those at the sides and back are our idea', () => {
  const high = faces.flatMap(([kind, ring], i) =>
    kind === 'door' && Math.min(...heights(ring)) > shaft.stringCourses[2] * shape.width
      ? [[compass(looks(ring)), evidence[i]]]
      : [],
  );
  for (const side of SIDES)
    assert.deepEqual(
      high.filter(([g]) => g === side).map(([, b]) => b),
      side === shape.facing ? [2, 2] : [0, 0],
    );
});

test('every face has a certainty, and without our idea there is a closed tower with a spire', () => {
  assert.equal(evidence.length, faces.length);
  assert.deepEqual([...new Set(evidence)].sort(), [0, 1, 2]);
  assert.ok(walls.every((m) => m.evidence >= 1));
  const slate = faces.flatMap(([kind, ring], i) => (kind === 'slate' ? [{ ring, b: evidence[i] }] : []));
  assert.ok(slate.every(({ b }) => b === 1));
  const slanted = slate.filter(({ ring }) => looks(ring)[2] > 0);
  assert.deepEqual(
    [...new Set(slanted.map(({ ring }) => compass(looks(ring))))].sort((a, b) => a - b),
    SIDES,
  );
  for (const { ring } of slanted) assert.ok(outward(center(ring), looks(ring)) > 0);
  assert.ok(faces.every(([kind]) => kind !== 'roof'));
});

test('at "probable" nothing floats: back and left, the string courses and the step in the wall are no more certain than the wall', () => {
  const courses = faces.flatMap(([kind, ring], i) => {
    const n = looks(ring);
    const wide = ring.some(
      (p, k) => Math.hypot(p[0] - ring.at(k - 1)[0], p[1] - ring.at(k - 1)[1]) > 0.5 * shape.width,
    );
    const backOrLeft = [90, 180].some((g) => compass(n) === (shape.facing + g) % 360);
    return kind === 'stone' && wide && (Math.abs(n[2]) > 0.9 || backOrLeft) ? [evidence[i]] : [];
  });
  assert.equal(courses.length, 9); // four string courses at the back and left, and the step
  assert.ok(courses.every((b) => b === 1));
});

test('what is on the walls lies flat: apart from the buttresses and the overhang nothing sticks out more than 8 cm', () => {
  const stoneOrFront = faces.filter(([kind]) => !['brick', 'slate'].includes(kind));
  for (const [kind, ring] of stoneOrFront) {
    const n = looks(ring);
    if (Math.abs(n[2]) > 0.9) continue; // the capping of a buttress
    assert.ok(
      ring.every((p) => outward(p, n) <= shape.width / 2 + 0.08),
      kind,
    );
  }
});

test('the model is built from the dimensions in the data', () => {
  const changed = structuredClone(shape);
  changed.parts.front.arches[4] = 3;
  const plinths = (model) => model.faces.filter(([kind]) => kind === 'plinth').length;
  assert.equal(plinths({ faces }) - plinths(churchTower(mx, my, changed)), 2); // two of the five small arches gone
});
