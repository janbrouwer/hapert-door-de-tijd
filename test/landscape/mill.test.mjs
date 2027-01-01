// Checks the model of the mill of Hapert with the sizes from data/.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mill } from '../../src/landscape/mill.js';
import { normal } from '../../src/landscape/normal.js';
import { readPlace } from './model-helpers.mjs';

const { shape } = readPlace('molen-van-hapert');
const [mx, my] = [100, 200];
const { faces, evidence, years } = mill(mx, my, shape);
const { wall, sails, doors, parts } = shape;

const center = (ring) => ring[0].map((_, i) => ring.reduce((s, p) => s + p[i], 0) / ring.length);
const looks = (ring) => normal(ring, mx, my);
const compass = ([x, y]) => ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360;
/** The faces of a part with years: they can be recognised by their years. */
const facesOf = (part) => faces.filter((_, i) => years[i] === parts[part].years);
const ahead = [Math.sin((shape.facing * Math.PI) / 180), Math.cos((shape.facing * Math.PI) / 180)];
const forward = ([x, y]) => (x - mx) * ahead[0] + (y - my) * ahead[1];

test('every face has a certainty and its years', () => {
  assert.equal(evidence.length, faces.length);
  assert.equal(years.length, faces.length);
  assert.ok(evidence.every((b) => b >= 1 && b <= 3));
});

test('the wall looks outward and stands with its foot on the ground', () => {
  const body = facesOf('lightWall');
  assert.equal(body.length, 24);
  for (const [, ring] of body) {
    const n = looks(ring);
    const [x, y] = center(ring);
    assert.ok(n[0] * (x - mx) + n[1] * (y - my) > 0);
    const foot = ring.filter((p) => Math.abs(p[2]) < 1e-9);
    assert.equal(foot.length, 2);
    for (const p of foot) assert.ok(Math.abs(Math.hypot(p[0] - mx, p[1] - my) - wall.foot) < 1e-9);
  }
});

test('every door looks at its compass bearing', () => {
  const bearings = facesOf('greenDoors')
    .filter(([kind]) => kind === 'green')
    .map(([, ring]) => Math.round(compass(looks(ring))));
  assert.deepEqual(
    bearings,
    doors.map(([g]) => g),
  );
});

test('the hub is at the front, and the sails are the span from tip to tip, above the ground', () => {
  const current = facesOf('currentSails');
  const hub = Math.max(...current.filter(([kind]) => kind === 'red').flatMap(([, ring]) => ring.map(forward)));
  assert.ok(hub > sails.hub[0] && hub < sails.hub[0] + 1);
  const heart = [mx + sails.hub[0] * ahead[0], my + sails.hub[0] * ahead[1], sails.hub[1]];
  const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
  // The end faces of the four stocks are squares of 18 cm
  const ends = current
    .filter(
      ([kind, ring]) =>
        kind === 'sail-stock' && ring.every((p, i) => Math.abs(distance(p, ring[(i + 1) % ring.length]) - 0.18) < 1e-6),
    )
    .map(([, ring]) => center(ring));
  assert.equal(ends.length, 4);
  assert.ok(ends.every((e) => Math.abs(distance(e, heart) - sails.span / 2) < 0.02));
  const farthest = Math.max(...ends.flatMap((a) => ends.map((b) => distance(a, b))));
  assert.ok(Math.abs(farthest - sails.span) < 1e-6, `${farthest}`);
  assert.ok(faces.every(([, ring]) => ring.every((p) => p[2] > -1e-9)));
});

test('the cap is closed: every edge of the roof, the boards and the beard belongs to two faces', () => {
  const edges = new Map();
  for (const [kind, ring] of facesOf('currentCap')) {
    if (kind === 'red') continue;
    ring.forEach((p, i) => {
      const key = [p, ring[(i + 1) % ring.length]]
        .map((q) => q.map((v) => v.toFixed(4)).join())
        .sort()
        .join(' ');
      edges.set(key, (edges.get(key) ?? 0) + 1);
    });
  }
  assert.deepEqual([...new Set(edges.values())], [2]);
});

test('from 1898 up to and including 2026 there is every year exactly one wall, cap, tail, set of doors and set of sails', () => {
  const groups = {
    wall: ['darkWall', 'lightWall'],
    cap: ['oldCap', 'currentCap'],
    tail: ['woodenTail', 'greenTail'],
    doors: ['woodenDoors', 'greenDoors'],
    sails: ['firstSails', 'vanBusselSails', 'oldDutchSails', 'currentSails'],
  };
  for (let year = 1898; year <= 2026; year++) {
    for (const [group, names] of Object.entries(groups)) {
      const present = names.filter(
        (d) => year >= (parts[d].years.from ?? -Infinity) && year <= (parts[d].years.to ?? Infinity),
      );
      assert.equal(present.length, 1, `${group} in ${year}: ${present}`);
      assert.ok(facesOf(present[0]).length > 0, present[0]);
    }
  }
});

test('the model is built from the dimensions in the data', () => {
  const changes = {
    corner: ({ cap }) => {
      cap.corner[0][2] += 0.1;
    },
    bend: ({ cap }) => {
      cap.bend[2][1] += 0.1;
    },
    hole: ({ parts: p }) => {
      p.openings.size[0] += 0.1;
    },
    diamond: ({ parts: p }) => {
      p.greenDoors.diamondWindow[1] += 0.1;
    },
    board: ({ parts: p }) => {
      p.vanBusselSails.board += 0.1;
    },
  };
  for (const [name, change] of Object.entries(changes)) {
    const copy = structuredClone(shape);
    change(copy);
    const changed = mill(mx, my, copy).faces;
    assert.equal(changed.length, faces.length, name);
    assert.notDeepEqual(changed, faces, name);
  }
});
