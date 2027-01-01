// Checks the model of the entrance gate with the sizes from data/ themselves: two posts, opening, height, direction and certainty.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gatePosts } from '../../src/landscape/gate-posts.js';
import { normal } from '../../src/landscape/normal.js';
import { readPlace } from './model-helpers.mjs';

const { shape, location } = readPlace('toegangspoort-nieuw');
const [mx, my] = location.rd;
const { faces, evidence } = gatePosts(mx, my, shape);
const {
  bearing,
  opening,
  post: size,
  height,
  plate: [, thickness],
  dome: [, , rise],
} = shape;
const path = [Math.sin((bearing * Math.PI) / 180), Math.cos((bearing * Math.PI) / 180)];
const across = [path[1], -path[0]];
/** A point as [along the path, across the path, up] from the middle of the opening. */
const local = ([x, y, z]) => [(x - mx) * path[0] + (y - my) * path[1], (x - mx) * across[0] + (y - my) * across[1], z];
const points = faces.flatMap(([, ring]) => ring.map(local));
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.001, `${a} is not ${b}`);

test('two posts on either side of the path, with the opening from the data', () => {
  assert.equal(evidence.length, faces.length);
  const brickwork = faces.filter(([kind]) => kind === 'light-brick').flatMap(([, ring]) => ring.map(local));
  assert.equal(faces.filter(([kind]) => kind === 'light-brick').length, 8);
  for (const side of [-1, 1]) {
    const post = brickwork.filter(([, d]) => d * side > 0);
    near(Math.min(...post.map(([, d]) => d * side)), opening / 2);
    near(Math.max(...post.map(([, d]) => d * side)), opening / 2 + size);
    // square and at right angles to the path: every corner lies half a post from the heart
    for (const [l] of post) near(Math.abs(l), size / 2);
  }
});

test('brickwork, capping plate and dome stack from the ground', () => {
  const top = (kind) => Math.max(...faces.filter(([s]) => s === kind).flatMap(([, ring]) => ring.map((p) => p[2])));
  near(top('light-brick'), height);
  near(top('stone'), height + thickness + rise);
  near(Math.min(...points.map((p) => p[2])), 0);
  assert.ok(points.some((p) => Math.abs(p[2] - (height + thickness)) < 0.001));
});

test('every face looks outward', () => {
  for (const [, ring] of faces) {
    const l = ring.map(local);
    const m = l[0].map((_, i) => l.reduce((s, p) => s + p[i], 0) / l.length);
    const n = normal(ring, mx, my);
    const nl = [n[0] * path[0] + n[1] * path[1], n[0] * across[0] + n[1] * across[1], n[2]];
    const outward = [m[0], m[1] - (Math.sign(m[1]) * (opening + size)) / 2];
    const sideways = nl[0] * outward[0] + nl[1] * outward[1];
    assert.ok(Math.hypot(...outward) < 0.01 ? nl[2] > 0 : sideways > 0 && nl[2] >= -1e-9, `${l}`);
  }
});

test('the gates stand open along the path, from the front of the post inward, and together close the opening', () => {
  assert.ok(!faces.some(([kind]) => kind === 'window-frame')); // without a gate size no gates
  const gates = { certainty: 'probable' };
  const gateway = gatePosts(mx, my, { ...shape, gate: [1.4, 1.7], parts: { ...shape.parts, gates } });
  const gate = gateway.faces.filter(([kind]) => kind === 'window-frame').map(([, ring]) => ring);
  assert.equal(gateway.evidence.length, gateway.faces.length);
  for (const side of [-1, 1]) {
    const p = gate
      .flat()
      .map(local)
      .filter(([, d]) => d * side > 0);
    near(Math.min(...p.map(([l]) => l)), -size / 2);
    near(Math.max(...p.map(([, , z]) => z)), 1.7);
    near(Math.max(...p.filter(([l]) => l < -size / 2 + 0.05).map(([, , z]) => z)), 1.4); // low at the post
    const end = Math.max(...p.map(([l]) => l)) + size / 2;
    assert.ok(end <= opening / 2 && end > opening / 2 - 0.1);
    assert.ok(p.every(([, d]) => d * side < opening / 2 && d * side > opening / 2 - 0.1));
  }
  // A beam is five faces; every face looks away from the middle of its beam
  const center = (q) => [0, 1, 2].map((i) => q.reduce((s, p) => s + p[i], 0) / q.length);
  for (let i = 0; i < gate.length; i += 5) {
    const m = center(gate.slice(i, i + 5).flat());
    for (const ring of gate.slice(i, i + 5)) {
      const n = normal(ring, mx, my);
      assert.ok(center(ring).reduce((s, v, j) => s + (v - m[j]) * n[j], 0) > 0);
    }
  }
  assert.throws(() => gatePosts(0, 0, { ...shape, gate: [1.4, 1.7] }), /part "gates"/);
});

test('a missing size or a missing part gives a clear error', () => {
  assert.throws(() => gatePosts(0, 0, { ...shape, post: undefined }), /size "post"/);
  assert.throws(() => gatePosts(0, 0, { ...shape, dome: [0.5, 0.22] }), /size "dome"/);
  assert.throws(() => gatePosts(0, 0, { ...shape, parts: { posts: shape.parts.posts } }), /part "capping"/);
});

test('with a pyramid every post ends in a point above its heart', () => {
  const point = gatePosts(0, 0, { ...shape, bearing: 0, dome: undefined, pyramid: 0.3 });
  const top = Math.max(...point.faces.flatMap(([, ring]) => ring.map((p) => p[2])));
  near(top, height + thickness + 0.3);
  const tips = point.faces.flatMap(([, ring]) => ring.filter((p) => p[2] === top));
  assert.equal(tips.length, 8);
  for (const [px, py] of tips) {
    near(Math.abs(px), (opening + size) / 2);
    near(py, 0);
  }
  assert.equal(point.evidence.length, point.faces.length);
  assert.ok(point.faces.every(([, ring]) => normal(ring, 0, 0)[2] >= -1e-9));
});

test('the model is built from the dimensions in the data', () => {
  for (const id of ['toegangspoort-nieuw', 'toegangspoort-oud']) {
    const placed = readPlace(id).shape;
    const before = gatePosts(0, 0, placed).faces;
    for (const [key, { number }] of Object.entries(placed.dimensions))
      assert.notDeepEqual(gatePosts(0, 0, { ...placed, [key]: number + 0.1 }).faces, before, `${id}: ${key}`);
  }
});
