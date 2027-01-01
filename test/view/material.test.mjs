// Checks color and certainty per face: a model with `evidence` next to the ordinary buildings.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { KIND_COLORS, STYLE_COLORS, CERTAINTY_COLORS } from '../../src/view/material.js';
import { makeBuildings } from '../../src/view/buildings.js';

const quad = (kind, x) => [
  kind,
  [
    [x, 0, 1],
    [x + 1, 0, 1],
    [x + 1, 0, 2],
  ],
];
const building = (faces, extra) => ({
  groundLevel: 30,
  from: 1900,
  to: Infinity,
  certainty: 1,
  style: 'thatch',
  faces,
  ...extra,
});
/** The value of the first point of face i. */
const firstValue = (mesh, name, i) => {
  const a = mesh.geometry.attributes[name];
  return [...a.array.slice(3 * i * a.itemSize, (3 * i + 1) * a.itemSize)];
};
const linear = (hex) => [...new Float32Array(new THREE.Color(hex).toArray())];

const looksLike = (color, hex) =>
  color.forEach((w, i) => assert.ok(Math.abs(w - linear(hex)[i]) < 0.004, `${color} is not ${hex}`));
const brightness = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const spread = (color) => (Math.max(...color) - Math.min(...color)) / brightness(color);

test('no color of a model or ordinary house is brighter than its limit, and light and dark stay', () => {
  const kinds = Object.keys(KIND_COLORS);
  const styles = Object.keys(STYLE_COLORS);
  const models = makeBuildings(
    [
      building(
        kinds.map((s, i) => quad(s, 2 * i)),
        { evidence: kinds.map(() => 2) },
      ),
    ],
    0,
    0,
    {},
  );
  const houses = makeBuildings(
    styles.map((style, i) => building([quad('roof', 4 * i), quad('wall', 4 * i + 2)], { style })),
    0,
    0,
    {},
  );
  const pairs = [
    ...kinds.map((s, i) => [s, firstValue(models, 'color', i), KIND_COLORS[s]]),
    ...styles.flatMap((s, i) => STYLE_COLORS[s].map((hex, j) => [s, firstValue(houses, 'color', 2 * i + j), hex])),
  ];
  for (const [name, color, hex] of pairs) {
    const limit = name === 'orange-tiles' ? 1.2 : 0.6;
    assert.ok(spread(color) <= limit + 0.001, `${name}: ${spread(color)}`);
    assert.ok(Math.abs(brightness(color) - brightness(linear(hex))) < 1e-4, `${name}: brightness`);
    if (spread(linear(hex)) <= limit) assert.deepEqual(color, linear(hex), `${name} was calm already`);
  }
  looksLike(firstValue(models, 'color', kinds.indexOf('red-brick')), '#6f5a56');
  looksLike(firstValue(models, 'color', kinds.indexOf('roof')), '#8d736c');
  looksLike(firstValue(models, 'color', kinds.indexOf('orange-tiles')), '#c78f75');
});

test('ordinary building: colors of the style and no certainty of its own', () => {
  const mesh = makeBuildings([building([quad('wall', 0), quad('roof', 2)])], 0, 0, {});
  assert.deepEqual([firstValue(mesh, 'evidence', 0), firstValue(mesh, 'evidence', 1)], [[9], [9]]);
  looksLike(firstValue(mesh, 'color', 0), '#af9386'); // the wall of thatch is brighter than the aerial photo and gets grayer
  assert.deepEqual(firstValue(mesh, 'color', 1), linear('#79716a'));
  assert.deepEqual(firstValue(mesh, 'certaintyColor', 0), linear(CERTAINTY_COLORS[1]));
});

test('model with evidence: color per kind, certainty per face, possible is grayer', () => {
  const mesh = makeBuildings(
    [building([quad('wall', 0), quad('wall', 2), quad('glass', 4)], { evidence: [2, 1, 0] })],
    0,
    0,
    {},
  );
  assert.deepEqual(
    [0, 1, 2].map((i) => firstValue(mesh, 'evidence', i)[0]),
    [2, 1, 0],
  );
  assert.deepEqual(firstValue(mesh, 'color', 0), linear('#e3dccd'));
  const [light, grayer, glass] = [0, 1, 2].map((i) => firstValue(mesh, 'color', i));
  assert.ok(grayer[0] < light[0] && glass[0] < grayer[0]);
  assert.deepEqual(
    [0, 1, 2].map((i) => firstValue(mesh, 'certaintyColor', i)),
    [2, 1, 0].map((z) => linear(CERTAINTY_COLORS[z])),
  );
});

test('model with evidence: glass darker than roof, roof darker than wall, as in the photos', () => {
  const kinds = ['glass', 'roof', 'wall'];
  const mesh = makeBuildings(
    [
      building(
        [2, 1].flatMap(() => kinds).map((s, i) => quad(s, 2 * i)),
        { evidence: [2, 2, 2, 1, 1, 1] },
      ),
    ],
    0,
    0,
    {},
  );
  const bright = (i) => {
    const [r, g, b] = firstValue(mesh, 'color', i);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  for (const i of [0, 3]) assert.ok(bright(i) < bright(i + 1) && bright(i + 1) < bright(i + 2));
});

test('what is no building does not light up with a group of buildings', () => {
  const mesh = makeBuildings(
    [building([quad('wall', 0)]), building([quad('stone', 2)], { evidence: [2], isBuilding: false })],
    0,
    0,
    {},
  );
  assert.deepEqual(
    [firstValue(mesh, 'counted', 0), firstValue(mesh, 'counted', 1)],
    [
      [1, 1],
      [0, 0],
    ],
  );
});

test('a part with years stands only in those years, and an alteration does not count as construction or demolition', () => {
  const mesh = makeBuildings(
    [
      building([quad('stone', 0), quad('stone', 2), quad('stone', 4)], {
        to: 2000,
        evidence: [2, 2, 2],
        years: [undefined, { from: 1973 }, { from: 1800, to: 1972 }],
      }),
    ],
    0,
    0,
    {},
  );
  assert.deepEqual(
    [0, 1, 2].map((i) => firstValue(mesh, 'period', i)),
    [
      [1900, 2000],
      [1973, 2000],
      [1900, 1972],
    ],
  );
  assert.deepEqual(
    [0, 1, 2].map((i) => firstValue(mesh, 'counted', i)),
    [
      [1, 1],
      [0, 1],
      [1, 0],
    ],
  ); // counts as year built, counts as year demolished
});

test('a model in its own color gets no warm tint', () => {
  const mesh = makeBuildings(
    [building([quad('stone', 0)], { evidence: [2], ownColor: true }), building([quad('stone', 2)], { evidence: [2] })],
    0,
    0,
    {},
  );
  assert.deepEqual([firstValue(mesh, 'warm', 0), firstValue(mesh, 'warm', 1)], [[0], [1]]);
});

test('a gray model has no color and no warm tint either', () => {
  const mesh = makeBuildings([building([quad('brick', 0)], { evidence: [2], ownColor: 'gray' })], 0, 0, {});
  const [r, g, b] = firstValue(mesh, 'color', 0);
  assert.ok(r === g && g === b && r > 0);
  assert.deepEqual(firstValue(mesh, 'warm', 0), [0]);
});
