// Checks the cutting off of a later annex, also on the real building next to the Protestant church.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { splitExtension } from '../../src/landscape/extension.js';
import { church } from '../../src/landscape/church.js';
import { normal } from '../../src/landscape/normal.js';
import { readPlace } from './model-helpers.mjs';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const area = (ring) => Math.hypot(...normal(ring)) / 2;

test('a box in two: nothing lost, left without years, right only from the year', () => {
  const [x0, x1, y0, y1, z] = [0, 10, 0, 4, 3];
  const roof = [
    'roof',
    [
      [x0, y0, z],
      [x1, y0, z],
      [x1, y1, z],
      [x0, y1, z],
    ],
    [
      [2, 1, z],
      [2, 3, z],
      [8, 3, z],
      [8, 1, z],
    ],
  ];
  const west = [
    'wall',
    [
      [x0, y1, 0],
      [x0, y0, 0],
      [x0, y0, z],
      [x0, y1, z],
    ],
  ];
  const south = [
    'wall',
    [
      [x0, y0, 0],
      [x1, y0, 0],
      [x1, y0, z],
      [x0, y0, z],
    ],
  ];
  // The line runs north: right is east
  const { faces, years } = splitExtension(
    [roof, west, south],
    [
      [4, -5],
      [4, 9],
    ],
    2011,
  );
  assert.equal(years.length, faces.length);
  for (const [i, [, ...rings]] of faces.entries()) {
    const xs = rings.flat().map((p) => p[0]);
    if (years[i]) {
      assert.deepEqual(years[i], { from: 2011 });
      assert.ok(Math.min(...xs) >= 4 - 1e-9);
    } else assert.ok(Math.max(...xs) <= 4 + 1e-9);
  }
  assert.ok(faces.includes(west), 'a face that lies entirely on one side stays whole');
  // The roof and the south wall keep their area together, with the hole in it; the new wall along the cut is added
  const sum = (kind, part) =>
    faces
      .filter((v, i) => v[0] === kind && Boolean(years[i]) === part)
      .reduce((s, [, ring, ...holes]) => s + area(ring) - holes.reduce((t, g) => t + area(g), 0), 0);
  assert.ok(Math.abs(sum('roof', false) + sum('roof', true) - (40 - 12)) < 1e-9);
  assert.ok(Math.abs(sum('wall', true) - 6 * z) < 1e-9); // the south wall on the right
  // left: the west wall, the south wall and a wall under the cut roof
  assert.ok(Math.abs(sum('wall', false) - (4 * z + 4 * z + 4 * z)) < 1e-9);
  const wall = faces.filter(([s, ring]) => s === 'wall' && ring.every((p) => Math.abs(p[0] - 4) < 1e-9));
  assert.equal(wall.length, 1);
  for (const [, ring] of wall) assert.ok(normal(ring)[0] > 0, 'the wall looks outward');
});

test('Oude Provincialeweg 82: the wing is cut off, and the whole building stands clear of the church', () => {
  const churchRecord = readPlace('protestantse-kerk');
  const placeRecord = parse(read('data/places/poort-van-brabant.yaml'));
  const { origin } = JSON.parse(read('public/landscape/meta.json'));
  const building = JSON.parse(read('public/landscape/buildings.json')).find((p) => p.id === placeRecord.bag);
  const toLocal = (p) => [p[0] - origin[0], p[1] - origin[1]];
  const { from, line } = placeRecord.extension;
  const { faces, years } = splitExtension(building.faces, line.map(toLocal), from);

  const [mx, my] = toLocal(churchRecord.location.rd);
  const ground = church(mx, my, churchRecord.shape)
    .faces.filter(([s]) => s === 'brick')
    .map(([, ring]) => ring.filter((p) => p[2] < 0.01))
    .filter((r) => r.length === 2);
  const within = ([x, y], lines) =>
    lines.reduce(
      (isIn_, [a, b]) =>
        a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]) ? !isIn_ : isIn_,
      false,
    );
  const outline = (ring) => ring.map((a, i) => [a, ring[(i + 1) % ring.length]]);
  const inChurch = [];
  for (let x = mx - 8; x < mx + 8; x += 0.25)
    for (let y = my - 8; y < my + 8; y += 0.25) if (within([x, y], ground)) inChurch.push([x, y]);
  assert.ok(inChurch.length > 500, 'the outline of the church');
  const touches = (i) => {
    const [, ring] = faces[i];
    return ring.some((p) => within(p, ground)) || inChurch.some((p) => within(p, outline(ring)));
  };
  assert.deepEqual(faces.map((_, i) => i).filter(touches), []);
  const wing = faces.filter((_, i) => years[i]).flatMap(([, ring]) => ring.map((p) => p[0]));
  assert.ok(wing.length && Math.min(...wing) > toLocal(line[0])[0] - 0.1, 'the wing lies on the east side');
});
