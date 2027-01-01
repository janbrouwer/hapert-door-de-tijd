// Checks the model of the standing steam tram with the sizes from data/, and how the viewer puts it on the terrain.
import test from 'node:test';
import assert from 'node:assert/strict';
import { trackLine, tram } from '../../src/landscape/tram.js';
import { makeBuildings } from '../../src/view/buildings.js';
import { lines } from '../../src/view/contact-shadow.js';
import { normal } from '../../src/landscape/normal.js';
import { readPlace } from './model-helpers.mjs';

const { shape, location } = readPlace('tramlijn-eindhoven-reusel');
const [x0, y0] = location.rd; // the model here in RD itself, that saves converting
const { faces, evidence, years, axles } = tram(x0, y0, shape, location.rd);
const line = trackLine(shape.track);

/** [distance to the track, distance along the track from the west end] */
function onTrack([x, y]) {
  let along = 0;
  let best = [Infinity, 0];
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1];
    const dx = line[i][0] - ax;
    const dy = line[i][1] - ay;
    const l = Math.hypot(dx, dy);
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (l * l)));
    const d = Math.hypot(x - ax - t * dx, y - ay - t * dy);
    if (d < best[0]) best = [d, along + t * l];
    along += l;
  }
  return best;
}
const center = (points) => points[0].map((_, i) => points.reduce((s, p) => s + p[i], 0) / points.length);
const visibleIn = (year) => years.map((j) => year >= (j?.from ?? -Infinity) && year <= (j?.to ?? Infinity));
const vehicles = [...new Set(axles)];
const facesOf = (v) => faces.map((face, i) => [face, i]).filter(([, i]) => axles[i] === v);

test('every face has a certainty, its years and its vehicle', () => {
  assert.deepEqual([evidence.length, years.length, axles.length], [faces.length, faces.length, faces.length]);
  assert.ok(evidence.every((b) => b >= 0 && b <= 2) && years.every((j) => j.from && j.to));
  assert.ok(
    faces.every(([, ...rings]) => rings.flat().every((p) => p.every(Number.isFinite) && p[2] >= 0.01)),
    'the shader pulls lower points into the ground',
  );
});

test('the years: passenger tram up to and including 1935, goods tram in 1936, nothing else', () => {
  const count = (year) => new Set(axles.filter((_, i) => visibleIn(year)[i])).size;
  const [passengers, goods] = shape.trams.map((t) => t.vehicles.length);
  assert.deepEqual([1896, 1897, 1935, 1936, 1937].map(count), [0, passengers, passengers, goods, 0]);
  assert.ok(
    faces.some(([s], i) => s === 'tram-window' && visibleIn(1920)[i] && evidence[i] >= 1),
    'a carriage has windows even without inventions',
  );
  assert.ok(!faces.some(([s], i) => s === 'tram-window' && visibleIn(1936)[i]));
});

test('every vehicle stands with its wheels on the track, with the locomotive on the west side', () => {
  assert.equal(
    vehicles.length,
    shape.trams.reduce((n, t) => n + t.vehicles.length, 0),
  );
  for (const { a, b } of vehicles) assert.ok(onTrack(a)[0] < 0.05 && onTrack(b)[0] < 0.05 && a[0] < b[0]);
  for (const v of vehicles) {
    // The lowest point of a wheel: half the gauge beside the middle of the track, on the rail
    const lowest = facesOf(v)
      .flatMap(([[kind, ring]]) => (kind === 'iron' ? ring : []))
      .filter((p) => p[2] < 0.101);
    assert.ok(lowest.length >= 8);
    for (const p of lowest) assert.ok(Math.abs(onTrack(p)[0] - shape.track.gauge / 2) < 0.08, `${onTrack(p)[0]}`);
  }
});

test('both trams stand with their middle in front of the café', () => {
  const cafe = [
    [145100.0, 375847.3],
    [145117.6, 375853.0],
  ].map((p) => onTrack(p)[1]);
  for (const year of [1920, 1936]) {
    const along = faces.flatMap(([, ring], i) => (visibleIn(year)[i] ? ring.map((p) => onTrack(p)[1]) : []));
    assert.ok(
      Math.abs((Math.min(...along) + Math.max(...along)) / 2 - (cafe[0] + cafe[1]) / 2) < 0.6,
      `${year}: ${Math.min(...along)} to ${Math.max(...along)}`,
    );
  }
});

test('the outer walls face out, the roofs up and the inside in', () => {
  for (const v of vehicles) {
    const heart = [(v.a[0] + v.b[0]) / 2, (v.a[1] + v.b[1]) / 2];
    const l = Math.hypot(v.a[0] - v.b[0], v.a[1] - v.b[1]);
    const left = [-(v.a[1] - v.b[1]) / l, (v.a[0] - v.b[0]) / l];
    const side = ([x, y]) => (x - heart[0]) * left[0] + (y - heart[1]) * left[1];
    const own = facesOf(v).map(([[kind, ring]]) => ({ kind, n: normal(ring, x0, y0), w: side(center(ring)), ring }));
    const widest = Math.max(
      ...own.filter((f) => ['locomotive-green', 'carriage', 'wagon'].includes(f.kind)).map((f) => Math.abs(f.w)),
    );
    const walls = own.filter(
      (f) =>
        ['locomotive-green', 'carriage', 'wagon'].includes(f.kind) &&
        Math.abs(f.w) > widest - 0.001 &&
        f.ring.every((p) => Math.abs(side(p) - f.w) < 1e-6),
    );
    assert.ok(walls.length >= 2);
    for (const f of walls) assert.ok((f.n[0] * left[0] + f.n[1] * left[1]) * f.w > 0, `${f.kind} faces in`);
    for (const f of own.filter((f) => f.kind === 'tram-roof')) assert.ok(f.n[2] >= -1e-6);
    for (const f of own.filter((f) => f.kind === 'interior' && Math.abs(f.w) > 0.5 && Math.abs(f.n[2]) < 1e-6))
      assert.ok((f.n[0] * left[0] + f.n[1] * left[1]) * f.w <= 1e-9, 'inner wall faces out');
  }
});

test('a vehicle tilts with the slope between its two wheel points', () => {
  const vehicle = { a: [0, 0], b: [10, 0], heightA: 30, heightB: 31 };
  const building = {
    groundLevel: 99,
    from: 1900,
    to: Infinity,
    certainty: 1,
    faces: [
      [
        'wagon',
        [
          [0, 0, 1],
          [10, 0, 1],
          [10, 0, 2],
        ],
      ],
    ],
    evidence: [1],
    axles: [vehicle],
  };
  const g = makeBuildings([building], 0, 0, {}).geometry.attributes;
  const pairs = Array.from({ length: 3 }, (_, i) => [g.position.getX(i), g.terrainLevel.getX(i)]);
  for (const [x, h] of pairs) assert.ok(Math.abs(h - (30 + x / 10)) < 1e-5);
});

test('the shadow on the ground follows the years of the parts', () => {
  const ring = [
    [0, 0, 1],
    [1, 0, 1],
    [1, 1, 1],
  ];
  const building = {
    from: 1897,
    to: 1937,
    years: [{ from: 1936, to: 1936 }],
    footprint: { rings: [ring], years: [{ from: 1936, to: 1936 }] },
  };
  assert.deepEqual(lines([building], 0, 0).period.slice(0, 2), [1936, 1936]);
});

test('a tram without a start or end year gives a clear error', () => {
  const without = { ...shape, trams: shape.trams.map((t) => ({ ...t, years: { from: t.years.from } })) };
  assert.throws(() => tram(0, 0, without), /every tram needs years/);
});

test('the model is built from the dimensions in the data', () => {
  const changed = structuredClone(shape);
  changed.parts.locomotive.openings.side[0][3] = 2.5; // the top of the first opening
  const holeTops = (list) =>
    list.filter(([kind]) => kind === 'locomotive-green').map(([, , hole]) => Math.max(...hole.map((p) => p[2])));
  assert.ok(!holeTops(faces).includes(2.5));
  assert.ok(holeTops(tram(x0, y0, changed, location.rd).faces).includes(2.5));
});

test('a longer or wider locomotive keeps the width of its windows', () => {
  const changed = structuredClone(shape);
  changed.sizes.locomotive.length += 1;
  changed.sizes.locomotive.width += 0.5;
  const { side, front } = shape.parts.locomotive.openings;
  // An opening between two distances from different ends does grow along with the wall
  const windows = [...side, ...front].filter(([from, to]) => from * to > 0).map(([from, to]) => (to - from).toFixed(6));
  assert.equal(windows.length, 3);
  const widths = tram(x0, y0, changed, location.rd)
    .faces.filter(([kind]) => kind === 'locomotive-green')
    .flatMap(([, , ...holes]) => holes.map(([a, b]) => Math.hypot(a[0] - b[0], a[1] - b[1]).toFixed(6)));
  for (const width of windows) assert.ok(widths.includes(width), width);
});

test('each opening of the locomotive lies inside its wall', () => {
  const walls = faces.filter(([kind, , ...holes]) => kind === 'locomotive-green' && holes.length);
  assert.equal(walls.length, 4 * shape.trams.length);
  const { side, front } = shape.parts.locomotive.openings;
  assert.equal(walls.flatMap(([, , ...holes]) => holes).length, 2 * (side.length + front.length) * shape.trams.length);
  for (const [, ring, ...holes] of walls) {
    const [[ax, ay], [bx, by]] = ring; // the first edge runs the length of the wall, either way up
    const [foot, eaves] = [Math.min(...ring.map((p) => p[2])), Math.max(...ring.map((p) => p[2]))];
    const length = Math.hypot(bx - ax, by - ay);
    for (const hole of holes) {
      const [from, to] = hole.map(([x, y]) => ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / length);
      const [bottom, top] = [hole[0][2], Math.max(...hole.map((p) => p[2]))];
      assert.ok(
        0 < from && from < to && to < length && foot < bottom && bottom < top && top < eaves,
        `opening ${from} to ${to}, ${bottom} to ${top}`,
      );
    }
  }
});
