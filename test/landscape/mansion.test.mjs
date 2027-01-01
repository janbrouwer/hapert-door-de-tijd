// Checks the model of the mansion with the sizes from data/ themselves: place, direction, heights, windows and certainty.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mansion } from '../../src/landscape/mansion.js';
import { readPlace } from './model-helpers.mjs';

const { shape, location } = readPlace('kasteeltje-hapert');
const [mx, my] = location.rd;
const { faces, evidence } = mansion(mx, my, shape);
const { length, plinth, eaves, ridge } = shape.parts.body;
const [LONG, WIDE, PLINTH, EAVES, RIDGE] = [length, 1, plinth, eaves + plinth, ridge + plinth].map(
  (v) => v * shape.width,
);

const min = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const center = (ring) => ring[0].map((_, i) => ring.reduce((s, p) => s + p[i], 0) / ring.length);
/** Normal by Newell, as makeBuildings computes it. */
function normal(ring) {
  const n = [0, 0, 0];
  ring.forEach((p, i) => {
    const [a, b] = [min(p, [mx, my, 0]), min(ring[(i + 1) % ring.length], [mx, my, 0])];
    n[0] += (a[1] - b[1]) * (a[2] + b[2]);
    n[1] += (a[2] - b[2]) * (a[0] + b[0]);
    n[2] += (a[0] - b[0]) * (a[1] + b[1]);
  });
  const l = Math.hypot(...n);
  return n.map((v) => v / l);
}
const heading = (degrees) => [Math.sin((degrees * Math.PI) / 180), Math.cos((degrees * Math.PI) / 180), 0];
const compass = ([x, y]) => (Math.round((Math.atan2(x, y) * 180) / Math.PI) + 360) % 360;
/** The four walls of the house start on top of the plinth, outbuilding and garden wall on the ground. The threshold of the passage also lies at that height, but is flat. */
const walls = faces.filter(
  ([kind, ring]) =>
    kind === 'wall' && Math.abs(normal(ring)[2]) < 0.5 && Math.abs(Math.min(...ring.map((p) => p[2])) - PLINTH) < 0.01,
);
/** From the world back to the model: [X, Y] in widths of the house. */
const toModel = (p) =>
  [
    [336, length / 2],
    [246, 0.5],
  ].map(([degrees, half]) => dot(min(p, [mx, my, 0]), heading(degrees)) / shape.width + half);
/** Everything past the short side of the house belongs to the outbuilding. */
const ofHouse = ([, ring]) => toModel(center(ring))[0] < length + 0.1;
const isOpening = ([kind]) => ['window-frame', 'glass', 'door'].includes(kind);

test('floor plan of length by width from the sizes around the middle', () => {
  for (const [degrees, size] of [
    [336, LONG],
    [246, WIDE],
  ]) {
    const along = walls.flatMap(([, ring]) => ring.map((p) => dot(min(p, [mx, my, 0]), heading(degrees))));
    assert.ok(
      Math.abs(Math.max(...along) - size / 2) < 0.05 && Math.abs(Math.min(...along) + size / 2) < 0.05,
      `${degrees}: ${Math.min(...along)} to ${Math.max(...along)}`,
    );
  }
});

test('short end wall looks at 156, door side at 66, and all walls outward', () => {
  assert.deepEqual(
    walls.map(([, ring]) => compass(normal(ring))).sort((a, b) => a - b),
    [66, 156, 246, 336],
  );
  for (const [, ring] of walls) assert.ok(dot(normal(ring), min(center(ring), [mx, my, center(ring)[2]])) > 0);
  assert.deepEqual(
    faces
      .filter(ofHouse)
      .filter(([kind]) => kind === 'door')
      .map(([, ring]) => compass(normal(ring)))
      .sort((a, b) => a - b),
    [66, 156],
  );
});

test('ridge and eaves at the height from the sizes, nothing below the ground', () => {
  const roof = faces
    .filter(([kind, ring]) => kind === 'roof' && Math.min(...ring.map((p) => p[2])) > 5)
    .flatMap(([, ring]) => ring.map((p) => p[2]));
  assert.ok(Math.abs(Math.max(...roof) - RIDGE) < 0.1);
  assert.ok(Math.abs(Math.min(...roof) - EAVES) < 0.1);
  assert.ok(faces.every(([, ...rings]) => rings.flat().every((p) => p[2] >= -1e-9)));
});

/** Does point p lie within the ring, both seen flat along the wall? */
function within(p, ring, n) {
  const uv = (q) => [q[0] * -n[1] + q[1] * n[0], q[2]];
  const [u, v] = uv(p);
  let outward = false;
  ring.map(uv).forEach(([a, b], i, r) => {
    const [c, d] = r[(i + 1) % r.length];
    if (b > v !== d > v && u < a + ((v - b) * (c - a)) / (d - b)) outward = !outward;
  });
  return outward;
}

test('every opening lies 3 to 5 cm in front of a wall and falls entirely within it', () => {
  const openings = faces.filter(isOpening).filter(ofHouse);
  assert.ok(openings.length > 50);
  onAWall(openings, walls);
});

function onAWall(openings, walls) {
  for (const [kind, ring] of openings) {
    const n = normal(ring);
    const m = center(ring);
    const wall = walls.find(([, r]) => dot(normal(r), n) > 0.999 && Math.abs(dot(min(m, r[0]), n) - 0.04) < 0.0101);
    assert.ok(wall, `${kind} at ${m} has no wall`);
    for (const p of ring)
      assert.ok(
        within(
          p.map((v, i) => v + (m[i] - v) * 0.02),
          wall[1],
          n,
        ),
        `${kind} sticks out at ${p}`,
      );
  }
}

test('door and windows of the outbuilding lie 3 to 5 cm in front of a wall of it', () => {
  const {
    along: [x0, x1],
  } = shape.parts.outbuilding;
  const walls = faces.filter(
    ([kind, ring]) => kind === 'wall' && ring.every((p) => toModel(p)[0] > x0 - 0.001 && toModel(p)[0] < x1 + 0.001),
  );
  const openings = faces.filter(isOpening).filter((v) => !ofHouse(v));
  onAWall(openings, walls);
  const perSide = {};
  for (const [kind, ring] of openings)
    if (kind === 'window-frame') perSide[compass(normal(ring))] = (perSide[compass(normal(ring))] ?? 0) + 1;
  assert.deepEqual(perSide, { 246: 2, 336: 1, 156: 1, 66: 1 }); // back 2, side 1, yard 1, lane 1
});

test('the plank door of the outbuilding has no glass', () => {
  const doors = faces.filter((v) => !ofHouse(v) && v[0] === 'door');
  assert.equal(doors.length, 1);
  const u = (ring) => ring.map((p) => toModel(p)[0]);
  const [left, right] = [Math.min(...u(doors[0][1])), Math.max(...u(doors[0][1]))];
  const glazing = faces.filter(
    ([kind, ring]) => kind === 'glass' && compass(normal(ring)) === 246 && !ofHouse([kind, ring]),
  );
  assert.ok(
    glazing.length > 0 && glazing.every(([, ring]) => Math.max(...u(ring)) < left || Math.min(...u(ring)) > right),
  );
});

test('the connecting wall touches house and outbuilding, stands on the ground and has an open passage with a threshold', () => {
  const {
    from,
    to,
    depth: [y0, y1],
    passage: [a, b, threshold, upper],
  } = shape.parts.connectingWall;
  assert.deepEqual([from, to], [length, shape.parts.outbuilding.along[0]]);
  const parts = faces.filter(
    ([kind, ring]) =>
      kind === 'wall' &&
      ring.every((p) => {
        const [X, Y] = toModel(p);
        return X > from - 0.001 && X < to + 0.001 && Y > y0 - 0.001 && Y < y1 + 0.001;
      }),
  );
  const thresholds = parts.filter(
    ([, ring]) => normal(ring)[2] > 0.99 && Math.abs(ring[0][2] - (threshold + plinth) * shape.width) < 0.001,
  );
  assert.equal(thresholds.length, 1);
  assert.ok(threshold < upper);
  const points = parts.flatMap(([, ring]) => ring);
  for (const [value, expected] of [
    [Math.min(...points.map((p) => toModel(p)[0])), from],
    [Math.max(...points.map((p) => toModel(p)[0])), to],
    [Math.min(...points.map((p) => p[2])), 0],
  ])
    assert.ok(Math.abs(value - expected) < 0.001, `${value} is not ${expected}`);
  const sides = parts.filter(
    ([, ring]) =>
      [246, 66].includes(compass(normal(ring))) && Math.max(...ring.map((p) => p[2])) > (upper + plinth) * shape.width,
  );
  assert.equal(sides.length, 2);
  for (const [, ring] of sides) {
    const point = (X, Z) =>
      [mx, my, (Z + plinth) * shape.width].map((v, i) => v + heading(336)[i] * (X - length / 2) * shape.width);
    assert.ok(!within(point((a + b) / 2, upper - 0.01), ring, normal(ring)), 'the passage is closed');
    assert.ok(within(point((a + b) / 2, upper + 0.01), ring, normal(ring)), 'no wall above the passage');
    assert.ok(within(point((from + a) / 2, 0), ring, normal(ring)), 'no wall beside the passage');
  }
});

test('6 windows at the back, none on the far short side', () => {
  const frames = faces
    .filter(ofHouse)
    .filter(([kind]) => kind === 'window-frame')
    .map(([, ring]) => compass(normal(ring)));
  assert.deepEqual([frames.filter((g) => g === 246).length, frames.filter((g) => g === 336).length], [6, 0]);
});

test('every face has a certainty, possible or probable: nothing is invented', () => {
  assert.equal(evidence.length, faces.length);
  assert.deepEqual([...new Set(evidence)].sort(), [1, 2]);
});

test('the door in the short end wall is a part of its own, with its own certainty', () => {
  const gableEndDoor = { ...shape.parts.gableEndDoor, certainty: 'possible' };
  const house = mansion(...location.rd, { ...shape, parts: { ...shape.parts, gableEndDoor } });
  const ofKind = (kind) =>
    house.faces.flatMap(([s, ring], i) =>
      s === kind && ofHouse([s, ring]) && compass(normal(ring)) === 156 ? [house.evidence[i]] : [],
    );
  assert.deepEqual(ofKind('door'), [1]);
  assert.deepEqual([...new Set(ofKind('window-frame'))].sort(), [1, 2]);
  assert.equal(ofKind('window-frame').filter((b) => b === 1).length, 1);
});

test('the back of the cornice does not lie in the plane of the front', () => {
  const inFrontBy = walls.find(([, r]) => compass(normal(r)) === 156)[1][0];
  const list = faces.filter(([kind, r]) => kind === 'cornice' && compass(normal(r)) === 336);
  assert.equal(list.length, 1);
  assert.ok(dot(min(center(list[0][1]), inFrontBy), heading(156)) > 0.01);
});

test('the fanlight of both doors of the house has a middle mullion', () => {
  for (const degrees of [66, 156]) {
    const here = faces.filter(ofHouse).filter(([, ring]) => compass(normal(ring)) === degrees);
    const [, door] = here.find(([kind]) => kind === 'door');
    const [nx, ny] = normal(door);
    const along = (ring) => {
      const u = ring.map((p) => dot(p, [-ny, nx, 0]));
      return [Math.min(...u), Math.max(...u)];
    };
    const [left, right] = along(door);
    const top = Math.max(...door.map((p) => p[2]));
    const panes = here
      .filter(([kind, ring]) => {
        const [a, b] = along(ring);
        const foot = Math.min(...ring.map((p) => p[2]));
        return kind === 'glass' && a > left - 0.01 && b < right + 0.01 && foot > top && foot < top + 0.02 * shape.width;
      })
      .map(([, ring]) => along(ring))
      .sort((a, b) => a[0] - b[0]);
    assert.equal(panes.length, 2, `${degrees}`);
    const [[a, b], [c, d]] = panes;
    assert.ok(Math.abs(b - a - (d - c)) < 1e-6, 'equally wide');
    assert.ok(Math.abs(c - b - 0.008 * shape.width) < 1e-6, `gap ${c - b}`);
    assert.ok(Math.abs((b + c) / 2 - (left + right) / 2) < 1e-6, 'middle above the door');
  }
});

test('the model is built from the dimensions in the data', () => {
  for (const name of ['width', 'facing']) {
    assert.notDeepEqual(mansion(mx, my, { ...shape, [name]: shape[name] + 1 }).faces, faces, name);
  }
});
