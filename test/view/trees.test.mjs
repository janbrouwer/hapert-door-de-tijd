// The arithmetic side of the trees in the viewer: which cells, how fine, what size and from which year.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Trees, cellNames, fineness, selectFine, readTrees } from '../../src/view/trees.js';
import { colorOf } from '../../src/view/tree-shapes.js';
import { sharedUniforms } from '../../src/view/material.js';
import { makeCell, merge } from '../../src/view/tree-worker.js';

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
    selectFine([cell('far', 900), cell('here', 0), cell('beside', 400)], 2).map((c) => c.name),
    ['here'],
  );
  assert.deepEqual(
    selectFine([cell('far', 900), cell('here', 0), cell('beside', 400)], 2.5).map((c) => c.name),
    ['here', 'beside', 'far'],
  );
  assert.deepEqual(selectFine([cell('here', 0)], 0), []);
});

test('a tree from all.json, in meters from the origin', () => {
  const [tree, second] = readTrees([670, 2330, 120, 80, 30, 1, -18, 5, 7, 100, 100, 120, 80, 30, 0, 0, 0, 24], '1_2');
  assert.deepEqual([tree.x, tree.y, tree.trunk], [467, 1033, [465.2, 1033.5]]);
  assert.deepEqual([tree.base, tree.height, tree.width, tree.beech, tree.tint, second.tint], [3, 12, 8, true, 7, 24]);
});

test('no tint stands out: not brighter or lighter than the map, not almost black', () => {
  const srgb = (v) => 255 * (1.055 * (v / 255) ** (1 / 2.4) - 0.055);
  for (let tint = 0; tint < 25; tint++) {
    const color = colorOf({ tint }).map(srgb);
    const high = Math.max(...color);
    assert.ok(high <= 168 && high >= 100, `tint ${tint}: ${high}`); // 168: the woodland on the map
    assert.ok((high - Math.min(...color)) / high < 0.21, `tint ${tint} is too bright: ${color}`);
  }
  const yellow = (tint) => {
    const [r, , b] = colorOf({ tint });
    return r - b;
  };
  assert.ok(
    yellow(14) > yellow(10) && colorOf({ tint: 22 })[1] > colorOf({ tint: 2 })[1],
    'warm is more yellow, light is lighter',
  );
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

test('an elongated crown stays elongated', () => {
  const { position } = merge([[100, 200, 8, 8, 2, 3]], { x: 100, y: 200, base: 5, height: 11, width: 10 }, 2);
  const [bx, by] = [0, 1].map((a) => {
    const w = position.filter((_, i) => i % 3 === a);
    return Math.max(...w) - Math.min(...w);
  });
  assert.ok(Math.abs(bx / by - 4) < 0.4, `x:y ${bx / by}`);
});

// A viewer in small: two tree cells beside each other, and a worker that only remembers what it gets
/** The growth in a year, with the formula of the shader itself. */
const growthIn = (shader, year) =>
  new Function('uYear', 'exp', 'clamp', `return ${shader.match(/float grown = (.*);/)[1]}`)(year, Math.exp, (v, l, h) =>
    Math.min(Math.max(v, l), h),
  );

function setup(t, year = 2026) {
  const workers = [];
  let now = 1000;
  t.mock.method(performance, 'now', () => now);
  globalThis.location = { href: 'http://test/' };
  globalThis.Worker = class {
    constructor() {
      this.requests = [];
      workers.push(this);
    }
    postMessage(v) {
      this.requests.push(v);
    }
    terminate() {
      this.gone = true;
    }
  };
  t.after(() => {
    delete globalThis.Worker;
    delete globalThis.location;
  });
  sharedUniforms.uYear.value = year;
  const levels = [];
  const trees = new Trees({
    meta: { trees: { year: 2024 }, origin: [0, 0] },
    heightAt: (x, y, n) => {
      levels.push(n);
      return 0;
    },
  });
  const row = [100, 100, 120, 80, 30, 0, 0, 0, 12];
  trees.data = { '0_0': row, '1_0': row };
  const sight = new Set(['0', '400']);
  const tileView = {
    ready: true,
    comparison: null,
    viewHeight: 800,
    viewWidth: 1000,
    camera: { top: 100, bottom: -100 },
    screenPixel: () => 0.1,
    cellOnScreen:
      () =>
      ([x]) =>
        sight.has(String(x)),
  };
  const view = { x: 100, y: 100, scale: 200, turn: 0, tilt: 1 };
  trees.select({ n: 2, squares: [[0, 0, 800]] });
  const frame = (eye) => {
    trees.follow(tileView, view, eye);
    now += 300;
    trees.follow(tileView, view, eye);
  };
  /** The worker is done with the cell: an empty mesh is enough. */
  const deliver = () =>
    workers.at(-1).onmessage({
      data: {
        index: new Uint32Array(3),
        position: new Float32Array(9),
        normal: new Int8Array(12),
        color: new Uint8Array(12),
        first: new Uint32Array([0, 3]),
      },
    });
  return { trees, tileView, view, sight, workers, levels, frame, deliver, cell: (name) => trees.cells.get(name) };
}

test('nothing fetched or merged without a tree year in view, with "Nu" open it is', (t) => {
  const p = setup(t, 2023);
  p.frame();
  assert.equal(p.workers.length, 0);
  p.tileView.comparison = { uniformValues: { uYear: 2026 } };
  p.frame();
  assert.equal(p.workers.length, 1);
  p.tileView.comparison = null;
  p.frame();
  assert.ok(p.workers[0].gone && !p.trees.busy);
  sharedUniforms.uYear.value = 2024;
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

test('the brown beeches stand from 1890 already, apart from their neighbours of 2024', (t) => {
  const p = setup(t, 1889);
  p.trees.data = { '0_0': [100, 100, 120, 80, 30, 0, 0, 0, 12, 500, 500, 200, 150, 30, 1, 0, 0, 12] };
  p.trees.set(false);
  p.trees.set(true);
  p.frame();
  assert.equal(p.workers.length, 0);
  sharedUniforms.uYear.value = 1950;
  p.frame();
  const [request] = p.workers[0].requests;
  assert.deepEqual(
    [request.numbers, request.count, request.trees.length, request.url],
    [[1], 2, 1, 'http://test/landscape/trees/0_0.json'],
  );
  p.deliver();
  assert.equal(p.trees.busy, null, 'the ordinary tree beside it is not merged');
  const beech = [...p.trees.cells.values()].find((c) => c.skin);
  assert.ok(beech.skin.material.defines.GROWS && !p.cell('0_0').far.material.defines.GROWS);
  assert.deepEqual(beech.skin.material.uniforms.uFoot.value.toArray(), [50, 50]); // it grows around the foot of its trunk
  // The size of a beech in a year, from the shader itself: fast first, then ever slower
  const size = (year) => Math.round(100 * growthIn(beech.skin.material.vertexShader, year));
  assert.deepEqual([1880, 1885, 1900, 1950, 1975, 2011, 2024, 2030].map(size), [0, 0, 30, 80, 91, 98, 100, 100]);
});

test('the vanished tree at the Belhuis stands from 1890 up to and including 2010, as a whole crown', (t) => {
  const p = setup(t, 1975);
  p.trees.landscape.meta.origin = [145638, 375420]; // so it falls in tree cell 0_0, at (20, 30)
  p.trees.data = { '0_0': [100, 100, 120, 80, 30, 0, 0, 0, 12] };
  p.trees.set(false);
  p.trees.set(true);
  p.frame();
  const [request] = p.workers[0].requests;
  const gone = p.cell('0_0/gone');
  assert.deepEqual(
    [gone.from, gone.trees[0].trunk, gone.trees[0].beech, gone.trees[0].tint],
    [1890, [20, 30], false, 12],
  );
  const { index } = makeCell(request.row, request); // without blobs from a file
  assert.ok(index.length > 100);
  const source = gone.far.material.vertexShader;
  const grown = growthIn(source, 1975);
  assert.deepEqual(
    [gone.trees[0].height, gone.trees[0].width].map((m) => Math.round(10 * m * grown) / 10),
    [17, 16],
  );
  const hidden = new Function('uYear', 'uEvidence', `return ${source.match(/if \((uYear >= .*)\) gl_Position/)[1]}`);
  assert.deepEqual([hidden(2010, 1), hidden(2011, 1), hidden(1975, 2)], [false, true, true]);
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
