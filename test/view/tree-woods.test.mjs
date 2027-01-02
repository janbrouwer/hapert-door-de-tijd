// The trees in woodland in the viewer: their own cells, their own grid and their own number of merged crowns.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setup, TREE } from './tree-setup.mjs';

/** A tree in woodland: kind 3. */
const woodsTree = () => TREE.map((v, i) => (i === 5 ? 3 : v));

/** Puts new data in the viewer of `setup`. */
const fill = (p, data) => {
  p.trees.data = data;
  p.trees.set(false);
  p.trees.set(true);
};

test('a tree in woodland gets a merged crown too, on a grid of 3 m and apart from the village', (t) => {
  const p = setup(t);
  fill(p, { '0_0': [...TREE, ...woodsTree()] });
  p.frame();
  p.deliver();
  p.deliver();
  assert.deepEqual(
    p.workers[0].requests.map((r) => [r.fine, r.numbers]),
    [
      [2, [0]],
      [3, [1]],
    ],
  ); // an ordinary tree is not in it twice
  assert.ok(p.cell('0_0').skin && p.cell('0_0/woods').skin && !p.cell('0_0/woods').far.visible);
});

test('when the village gets coarser or finer, the crowns in the woods stay', (t) => {
  const p = setup(t);
  fill(p, { '0_0': woodsTree() });
  p.frame();
  p.tileView.camera = { top: 400, bottom: -400 }; // from 2 to 2.5 m while the worker is still busy
  p.view.x += 1;
  p.frame();
  p.deliver();
  const { skin } = p.cell('0_0/woods');
  assert.ok(skin && !p.trees.busy);
  p.tileView.camera = { top: 100, bottom: -100 };
  p.view.x += 1;
  p.frame();
  assert.equal(p.cell('0_0/woods').skin, skin);
  assert.deepEqual(
    p.workers.flatMap((w) => w.requests.map((r) => r.fine)),
    [3],
  );
});

test('a cell with only trees in woodland is loaded once', (t) => {
  const p = setup(t);
  fill(p, { '0_0': woodsTree() });
  const count = p.trees.group.children.length;
  p.trees.select({ n: 2, squares: [[0, 0, 800]] });
  p.trees.select({ n: 2, squares: [[0, 0, 800]] });
  assert.deepEqual([...p.trees.cells.keys()], ['0_0/woods']);
  assert.equal(p.trees.group.children.length, count);
});

test('a lot of woodland close by takes no crowns from the village', (t) => {
  const p = setup(t);
  fill(p, { '0_0': Array.from({ length: 9000 }, woodsTree).flat(), '1_0': TREE });
  p.frame();
  assert.deepEqual(
    p.trees.chosen.map((c) => c.name),
    ['0_0/woods', '1_0'],
  ); // the nearest first, woodland or village
});
