// The arithmetic side of the trees in the viewer: which cells, how fine, what size and from which year.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { cellNames, fineness, selectFine, readTrees } from '../../src/view/trees.js';
import { colorOf } from '../../src/view/tree-shapes.js';
import { sharedUniforms } from '../../src/view/material.js';
import SPECIAL from '../../src/landscape/special-trees.json' with { type: 'json' };
import { makeCell, merge } from '../../src/view/tree-worker.js';
import { setup, TREE } from './tree-setup.mjs';

test('only the tree cells that touch the area shown', () => {
  const names = ['0_0', '1_0', '2_0', '1_1', '5_5'];
  assert.deepEqual(cellNames(names, [[0, 0, 800]]), ['0_0', '1_0', '1_1']);
  assert.deepEqual(cellNames(names, [[800, 0, 400]]), ['2_0']);
  assert.deepEqual(cellNames(names, []), []);
});

test('finer from close by, not merged far away or on a coarse extent', () => {
  assert.equal(fineness(2, 0.25), 2); // a street
  assert.equal(fineness(2, 0.95), 2.5); // a neighbourhood
  assert.equal(fineness(2, 3.5), 0); // the whole village
  assert.equal(fineness(3, 0.25), 2.5);
  assert.equal(fineness(4, 0.25), 0);
});

test('the nearest cells first, until the number of trees is used up', () => {
  const cell = (name, distance) => ({ name, distance, trees: { length: 3000 } });
  assert.deepEqual(
    selectFine([cell('far', 900), cell('here', 0), cell('beside', 400)], 4000).map((c) => c.name),
    ['here'],
  );
  assert.deepEqual(
    selectFine([cell('far', 900), cell('here', 0), cell('beside', 400)], 9000).map((c) => c.name),
    ['here', 'beside', 'far'],
  );
});

test('a tree from all.json, in meters from the origin', () => {
  const [tree, second] = readTrees(
    [670, 2330, 120, 80, 30, 10, -18, 5, 7, 100, 100, 100, 100, 100, 100, 120, 80, 30, 0, 0, 0, 24, 0, 40, 100, 0],
    '1_2',
  );
  assert.deepEqual([tree.x, tree.y, tree.trunk], [467, 1033, [465.2, 1033.5]]);
  assert.deepEqual(
    [tree.base, tree.height, tree.width, tree.planted, tree.color, second.color],
    [3, 12, 8, 1885, 7, 24],
  );
  assert.deepEqual(
    [tree.flights, second.flights],
    [
      [255, 255, 255, 255],
      [0, 102, 255, 0],
    ],
  ); // the height per flight, as a byte
});

test('the color from all.json (0xRRGGBB, as on the photo) goes to the map as linear light', () => {
  assert.deepEqual(colorOf({ color: 0x708050 }), [41, 55, 20]); // red, green, blue: 112, 128 and 80 in sRGB
});

test('the merged crown keeps the measured width and height', () => {
  // Two blobs that together are wider and higher than measured, as can happen in the data
  const { position, normal, index } = merge(
    [
      [-2, 0, 7, 3, 3, 3],
      [2.5, 0.5, 8, 4, 3, 4],
    ],
    { x: 100, y: 200, base: 3, height: 12, width: 8 },
    2,
  );
  const out = [0, 1, 2].map((a) => {
    const w = position.filter((_, i) => i % 3 === a);
    return [Math.min(...w), Math.max(...w)];
  });
  const [bx, by, bz] = out.map(([l, h]) => h - l);
  assert.ok(Math.abs((bx + by) / 2 - 8) < 0.01, `width ${(bx + by) / 2}`);
  assert.ok(
    Math.abs((out[0][0] + out[0][1]) / 2 - 100) < 0.01 && Math.abs((out[1][0] + out[1][1]) / 2 - 200) < 0.01,
    'middle on the measured spot',
  );
  assert.ok(Math.abs(out[2][0] - 3) < 0.01 && Math.abs(bz - 9) < 0.01, `height ${out[2]}`);
  assert.equal(normal.length, position.length);
  assert.ok(index.length > 100 && Math.max(...index) === position.length / 3 - 1);
});

test('nothing fetched or merged without a tree year in view, with "Nu" open it is', (t) => {
  const p = setup(t, 2010);
  p.frame();
  assert.equal(p.workers.length, 0);
  p.tileView.comparison = { uniformValues: { uYear: 2026 } };
  p.frame();
  assert.equal(p.workers.length, 1);
  p.tileView.comparison = null;
  p.frame();
  assert.ok(p.workers[0].gone && !p.trees.busy);
  sharedUniforms.uYear.value = 2011;
  p.frame();
  assert.equal(p.workers.length, 2);
});

test('a merged cell out of view gets the simple shape again', (t) => {
  const p = setup(t);
  p.frame();
  p.deliver();
  p.deliver();
  assert.ok(p.cell('0_0').skin && p.cell('1_0').skin);
  p.sight.delete('400');
  p.view.x += 1;
  p.frame();
  assert.ok(p.cell('0_0').skin && !p.cell('1_0').skin && p.cell('1_0').far.visible);
});

test('while new land loads the crowns stay', (t) => {
  const p = setup(t);
  p.frame();
  p.deliver();
  p.deliver();
  p.tileView.ready = false;
  p.tileView.screenPixel = () => 10;
  p.tileView.camera = { top: 4000, bottom: -4000 };
  p.view.scale = 8000;
  p.frame();
  assert.ok(p.cell('0_0').skin && p.cell('1_0').skin);
  p.tileView.ready = true;
  p.frame();
  assert.ok(!p.cell('0_0').skin && !p.cell('1_0').skin);
});

test('a worker that does not load does not hold up the merging', (t) => {
  const p = setup(t);
  p.frame();
  p.workers[0].onerror();
  assert.ok(p.workers[0].gone && p.workers[1].requests.length === 1, 'the next cell goes to a new worker');
  p.workers[1].onerror();
  assert.equal(p.trees.busy, null);
  assert.doesNotThrow(() => p.workers[1].onerror()); // also when nothing runs
  p.trees.select({ n: 2, squares: [[0, 0, 800]] });
  p.frame();
  assert.equal(p.workers.at(-1).requests.length, 1);
});

test('the ground under the trees comes from the level on screen', (t) => {
  const p = setup(t);
  assert.deepEqual([...new Set(p.levels)], [2]);
});

test('a tree whose skin comes out empty on a coarse grid gets the shape of its measured crown', () => {
  // A real tree from cell 33_37: three small blobs far apart, which at 2.5 m fall between the grid points
  const blobs = [
    [13450.4, 15074.1, 3.9, 0.9, 0.8, 1.7],
    [13453.3, 15075.6, 2.9, 0.7, 0.7, 0.8],
    [13452.9, 15072.3, 2.9, 0.9, 1.5, 0.9],
  ];
  const { index } = merge(blobs, { x: 13451.8, y: 15073.5, base: 2.3, height: 5.9, width: 4.1 }, 2.5);
  assert.ok(index.length > 0);
});

test('the next tree on the same grid leaves a crown alone and adds nothing of the one before', () => {
  const tree = { x: 0, y: 0, base: 2, height: 8, width: 6 };
  // Both about as wide, so on the same grid, and the second has fewer corner points
  const first = merge(
    [
      [-5, 0, 5, 1, 1, 1],
      [5, 0, 5, 1, 1, 1],
    ],
    tree,
    2,
  );
  const kept = structuredClone(first);
  const second = merge([[0, 0, 5, 3, 3, 3]], tree, 2);
  assert.deepEqual(first, kept);
  assert.ok(second.position.length < first.position.length);
  assert.equal(Math.max(...second.index), second.position.length / 3 - 1);
});

test('in photo mode the finest crowns around the photographer, chosen once for where they stood', (t) => {
  const p = setup(t);
  p.sight.clear();
  p.tileView.screenPixel = () => 10; // what the map camera sees does not count here
  const photo = () => p.frame({ x: 600, y: 100 });
  photo();
  assert.deepEqual([p.workers[0].requests[0].corner, p.workers[0].requests[0].fine], [[400, 0], 2]); // the cell at the photographer first
  p.deliver();
  p.deliver();
  assert.ok(p.cell('0_0').skin && p.cell('1_0').skin && p.cell('0_0').trunk.visible);
  p.view.x += 500;
  p.trees.follow(p.tileView, p.view, { x: 600, y: 100 }); // during the flight the view shifts, but the viewpoint does not
  assert.equal(p.trees.since, 0);
  p.frame(); // photo mode closed: what the map has in view again
  assert.ok(!p.cell('0_0').skin && !p.cell('1_0').skin && !p.cell('0_0').trunk.visible);
});

test('an old tree grows from its planting, is as large as measured in 2011 and is gone after its last year', (t) => {
  const p = setup(t, 1884);
  const row = (kind, percent) => [500, 500, 200, 150, 30, kind, 0, 0, 12, percent, percent, percent, percent];
  // A beech, the vanished tree and a tree along the lane that the first flight missed
  p.trees.data = { '0_0': [...TREE, ...row(10, 80), ...row(12, 0), ...row(13, 100).with(-4, 0)] };
  p.trees.set(false);
  p.trees.set(true);
  p.frame();
  assert.equal(p.workers.length, 0);
  sharedUniforms.uYear.value = 1950;
  p.frame();
  assert.deepEqual(
    p.workers[0].requests.map((r) => r.numbers),
    [[1, 2, 3]],
  );
  p.deliver([0, 2, 3, 3]); // the beech gets two of the three vertices, the vanished tree one
  assert.equal(p.trees.busy, null, 'the ordinary tree beside them is not merged');
  const { far, skin } = p.cell('0_0/old');
  // The trunk, the planting year, the year of the measured size and the last year: per tree far away, per vertex of the skin
  const beech = [50, 50, 1885, 2011];
  const vanished = [50, 50, 1885, 1975];
  const lane = [50, 50, 1928, 2011];
  const attributes = (m) => [[...m.geometry.attributes.old.array], [...m.geometry.attributes.until.array]];
  assert.deepEqual(attributes(far), [
    [...beech, ...vanished, ...lane],
    [9999, 2010, 9999],
  ]);
  assert.deepEqual(attributes(skin), [
    [...beech, ...beech, ...vanished],
    [9999, 9999, 2010],
  ]);
  assert.deepEqual(
    [...far.geometry.attributes.flights.array.slice(4, 8)],
    [255, 255, 255, 255],
    'measured on no flight, still there',
  );
  assert.equal(far.geometry.attributes.flights.array[8], 255, 'a missed first flight does not hide it');
  assert.ok(!p.cell('0_0').far.material.defines.GROWS);
  // The growth and the hiding, from the shader itself
  const source = skin.material.vertexShader;
  const grown = (year, measured) =>
    new Function('uYear', 'old', 'exp', 'max', `return ${source.match(/float grown = (.*);/)[1]}`)(
      year,
      { z: 1885, w: measured },
      Math.exp,
      Math.max,
    );
  assert.deepEqual(
    [1880, 1885, 1975, 2011, 2024].map((y) => Math.round(100 * grown(y, 2011))),
    [0, 0, 92, 100, 100],
  );
  assert.equal(grown(1975, 1975), 1);
  const hidden = (uYear, uEvidence, until = 9999) =>
    new Function('uYear', 'uEvidence', 'old', 'until', `return ${source.match(/bool hidden = (.*);/)[1]}`)(
      uYear,
      uEvidence,
      { z: 1885 },
      until,
    );
  assert.deepEqual(
    [hidden(1884, 1), hidden(1885, 1), hidden(2010, 1, 2010), hidden(2011, 1, 2010), hidden(2010, 2), hidden(2011, 2)],
    [true, false, false, true, true, false],
  );
});

test('the worker takes for a part of a cell the blobs of exactly those trees', () => {
  const tree = { x: 100, y: 200, base: 5, height: 11, width: 10 };
  const { position } = makeCell([[], [1000, 2000, 80, 80, 20, 30]], {
    corner: [0, 0],
    fine: 2,
    trees: [tree],
    colors: [[1, 2, 3]],
    numbers: [1],
    count: 2,
  });
  const [bx, by] = [0, 1].map((a) => {
    const w = position.filter((_, i) => i % 3 === a);
    return Math.max(...w) - Math.min(...w);
  });
  assert.ok(Math.abs(bx / by - 4) < 0.4, `x:y ${bx / by}`);
});

test('an ordinary tree has its own height at every flight', (t) => {
  const p = setup(t);
  p.frame();
  p.deliver();
  const { far, trunk, skin } = p.cell('0_0');
  for (const m of [far, trunk]) assert.deepEqual([...m.geometry.attributes.flights.array], [128, 0, 255, 255]); // per tree
  assert.deepEqual([...skin.geometry.attributes.flights.array], [128, 0, 255, 255, 128, 0, 255, 255, 128, 0, 255, 255]); // per vertex of its crown
  for (const m of [far, trunk, skin]) {
    assert.ok(m.geometry.attributes.flights.normalized);
    // The choice from the shader itself
    const part = new Function('uYear', 'flights', `return ${m.material.vertexShader.match(/float part = (.*);/)[1]}`);
    assert.deepEqual(
      [2011, 2016, 2017, 2020.5, 2021, 2023, 2024, 2030].map((y) => part(y, { x: 1, y: 2, z: 3, w: 4 })),
      [1, 1, 2, 2, 3, 3, 4, 4],
    );
    const unseen = m.material.vertexShader.match(/if \((hidden .*)\) gl_Position/)[1];
    assert.ok(new Function('hidden', 'part', 'uPick', `return ${unseen}`)(false, 0, 0), 'height 0: not to be seen');
  }
});

test('the trees in public have the shape that the viewer reads', () => {
  const read = (name) => JSON.parse(readFileSync(new URL(`../../public/landscape/${name}`, import.meta.url)));
  assert.equal(read('meta.json').trees.years.length, 4);
  for (const [cell, row] of Object.entries(read('trees/all.json'))) {
    assert.equal(row.length % 13, 0, cell);
    assert.ok(
      row.every((v, i) => i % 13 < 9 || (Number.isInteger(v) && v >= 0 && v <= 100)),
      cell,
    );
    const blobs = read(`trees/${cell}.json`);
    const kinds = row.filter((_, i) => i % 13 === 5);
    assert.equal(blobs.length, kinds.length, cell);
    assert.ok(
      kinds.every((kind) => kind === 0 || kind === 3 || SPECIAL[kind - 10]) && blobs.every((b) => b.length % 6 === 0),
      cell,
    );
    // Kind 3 is a tree in woodland: it has blobs like the others
    const woods = blobs.filter((_, i) => kinds[i] === 3);
    assert.ok(!woods.length || woods.some((b) => b.length), `${cell}: not one tree in woodland with blobs`);
  }
});
