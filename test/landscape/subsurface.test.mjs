// Checks reading GeoTOP, what comes off per year, the thickness between two columns and the color of the ground.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  groundTint,
  hiddenUnits,
  layerAt,
  layerFromNumber,
  readSubsurface,
  thicknessAt,
  topColors,
  topLayers,
  withoutLayers,
} from '../../src/landscape/subsurface.js';

// 3 columns side by side of 100 m, bottom -1 m NAP, blocks of 0.5 m. The third lies outside the area
const meta = {
  west: 1000,
  south: 2000,
  cellSize: 100,
  columns: 3,
  rows: 1,
  bottom: -1,
  step: 0.5,
  units: [{ code: 'YOUNG' }, { code: 'OLD' }],
};
const columns = new Uint16Array([2, 3, 0]).buffer;
const layers = new ArrayBuffer(5 * 4);
const d = new DataView(layers);
[
  [3, 1],
  [2, 0],
  [2, 1],
  [1, 255],
  [6, 0],
].forEach(([n, unit], i) => {
  d.setUint16(i * 4, n, true);
  d.setUint8(i * 4 + 2, unit);
});
const o = readSubsurface(meta, columns, layers);
const table = [{ code: 'YOUNG', from: -10000 }, { code: 'OLD' }];

test('reading: per column from bottom to top, empty stays 255', () => {
  const column = (i) => Array.from({ length: o.blocksHigh }, (_, k) => o.blocks[k * 3 + i]);
  assert.equal(o.blocksHigh, 9);
  assert.deepEqual(column(0), [1, 1, 1, 0, 0, 255, 255, 255, 255]);
  assert.deepEqual(column(1), [1, 1, 255, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual([...o.top], [5, 9, 0]);
});

test('per year: units from after that year are hidden, and their thickness comes off', () => {
  assert.deepEqual([...hiddenUnits(-800000, meta.units, table)], [0]);
  assert.deepEqual([...hiddenUnits(-10000, meta.units, table)], []);
  assert.deepEqual([...hiddenUnits(1932, meta.units, table)], []);
  const { top, removed } = withoutLayers(o, new Set([0]));
  assert.deepEqual([...top], [3, 2, 0]); // the empty block underneath goes too
  assert.deepEqual([...removed.slice(0, 2)], [1, 3.5]);
  assert.equal(removed[2], 3.5); // outside the area: from the neighbour column, otherwise the edge sags
  assert.deepEqual([...withoutLayers(o, new Set()).removed], [0, 0, 0]);
});

test('thickness: exact in the middle of a column, gradual in between', () => {
  const { removed } = withoutLayers(o, new Set([0]));
  assert.equal(thicknessAt(o, removed, 1050, 2050), 1);
  assert.equal(thicknessAt(o, removed, 1150, 2050), 3.5);
  assert.equal(thicknessAt(o, removed, 1100, 2050), 2.25);
  assert.equal(thicknessAt(o, removed, 900, 1900), 1); // outside the grid: the edge
});

test('ground color: the top layer that is left, mixed with one ground tint; transparent outside the area', () => {
  const units = [
    { code: 'YOUNG', color: [255, 255, 0] },
    { code: 'OLD', color: [205, 92, 92] },
  ];
  const withColors = { ...o, meta: { ...meta, units } };
  const colors = (hidden) => topColors(withColors, topLayers(withColors, withoutLayers(withColors, hidden).top));
  const now = colors(new Set());
  const then = colors(new Set([0]));
  assert.deepEqual([...now.slice(0, 4)], [243, 240, 30, 255]); // yellow with 20 percent ground tint
  assert.deepEqual([...then.slice(0, 4)], [203, 110, 103, 255]); // the layer underneath
  assert.deepEqual([...then.slice(8)], [0, 0, 0, 0]);
});

// Four columns from bottom to top: intact, dug off and raised, intact, and by nature without sand
const fourUnits = [
  { code: 'NUAAOP', color: [200, 200, 200] },
  { code: 'SAND', color: [255, 255, 80] },
  { code: 'OLD', color: [255, 235, 0] },
];
const fourBuffer = new ArrayBuffer(8 * 4);
const v = new DataView(fourBuffer);
[
  [2, 1],
  [2, 0],
  [2, 1],
  [2, 2],
]
  .flat()
  .forEach((unit, i) => {
    v.setUint16(i * 4, 1, true);
    v.setUint8(i * 4 + 2, unit);
  });
const four = readSubsurface(
  { ...meta, columns: 4, units: fourUnits },
  new Uint16Array([2, 2, 2, 2]).buffer,
  fourBuffer,
);
const showLayers = (hidden) => topLayers(four, withoutLayers(four, hidden).top);

test('top layers under raised ground: if the top layer is missing, the one of the neighbours counts', () => {
  assert.deepEqual([...showLayers(new Set([0]))], [1, 1, 1, 2]); // column 2 borrowed, column 4 not raised: stays the source
  assert.deepEqual([...showLayers(new Set())], [1, 0, 1, 2]); // the raised ground is still there
});

test('top layers and layerAt: outside the area there is nothing', () => {
  const top = topLayers(o, withoutLayers(o, new Set()).top);
  assert.deepEqual([...top], [0, 0, 255]);
  assert.equal(layerAt(meta, top, 1050, 2050), 0);
  assert.equal(layerAt(meta, top, 1250, 2050), null); // empty column
  for (const [x, y] of [
    [999, 2050],
    [1300, 2050],
    [1050, 1999],
    [1050, 2100],
  ])
    assert.equal(layerAt(meta, top, x, y), null); // outside the grid
});

test('ground color: with a selected layer the rest goes 80% to gray, in linear light as on the wall', () => {
  const colors = topColors(four, showLayers(new Set([0])), 2);
  assert.deepEqual([...colors.slice(12, 15)], groundTint(fourUnits[2].color)); // selected: keeps its color
  assert.deepEqual([...colors.slice(0, 3)], [194, 193, 166]);
});

test('picking: blue 255 is a layer (red is the position + 1), the rest is a building or nothing', () => {
  const number = (r, g, b) => r + 256 * g + 65536 * b - 1; // as pick in view/tiles.js reads it
  assert.equal(layerFromNumber(number(1, 0, 255)), 0);
  assert.equal(layerFromNumber(number(9, 0, 255)), 8);
  assert.equal(layerFromNumber(number(255, 255, 254)), null); // the highest building number below blue 255
  assert.equal(layerFromNumber(-1), null);
});
