// Checks the geometry of the outer boundary and that the tileset names only cells that exist.
// Limit 550 lines: the loading and wall tests share the real boundary and cell list.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mergeSquares,
  inside,
  cellExists,
  inSquares,
  selectCoarse,
  selectExtent,
  selectSquares,
  bounds,
  wallLines,
  sameSquares,
} from '../../src/landscape/boundary.js';
import { makeTileset, TileView } from '../../src/view/tiles.js';
import { sharedUniforms } from '../../src/view/material.js';
import { makeWalls } from '../../src/view/walls.js';
import { demoLandscape } from '../../src/landscape/demo.js';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';

const ring = (x0, y0, x1, y1) => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
  [x0, y0],
];
// A square with a hole, and apart from it a second square
const boundary = [[ring(100, 100, 500, 500), ring(200, 200, 300, 300)], [ring(700, 100, 900, 300)]];

test('inside, outside, hole and several faces', () => {
  assert.equal(inside(boundary, 150, 150), true);
  assert.equal(inside(boundary, 800, 200), true);
  assert.equal(inside(boundary, 600, 200), false);
  assert.equal(inside(boundary, 250, 250), false);
  assert.deepEqual(bounds(boundary), [100, 100, 900, 500]);
});

const totalLength = (pieces) => pieces.reduce((sum, [a, b]) => sum + Math.hypot(b[0] - a[0], b[1] - a[1]), 0);
const perimeter = (g) =>
  g
    .flat()
    .reduce(
      (sum, ring) => sum + ring.slice(1).reduce((l, p, i) => l + Math.hypot(p[0] - ring[i][0], p[1] - ring[i][1]), 0),
      0,
    );
const allSquares = (total, size) =>
  Array.from({ length: (total / size) ** 2 }, (_, k) => [
    (k % (total / size)) * size,
    Math.floor(k / (total / size)) * size,
    size,
  ]);

test('wallLines: without a boundary only the outer edge of the whole square', () => {
  assert.equal(totalLength(wallLines(undefined, allSquares(1600, 400), 1600)), 4 * 1600);
  assert.deepEqual(wallLines(undefined, [[400, 400, 400]], 1600), []); // where loading stops there is nothing
  assert.deepEqual(wallLines(undefined, [[0, 0, 400]], 1600), [
    [[0, 0], [400, 0], 0, -1],
    [[0, 400], [0, 0], -1, 0],
  ]);
});

test('wallLines: with a boundary only on the boundary, facing outwards', () => {
  // Not on the cell edges, otherwise pieces drop out
  const g = [[ring(110, 110, 510, 510), ring(210, 210, 310, 310)], [ring(710, 110, 910, 310)]];
  for (const squares of [allSquares(1600, 400), [[0, 0, 400]], [[400, 0, 400]]])
    for (const [a, b, nx, ny] of wallLines(g, squares, 1600)) {
      const x = (a[0] + b[0]) / 2;
      const y = (a[1] + b[1]) / 2;
      assert.equal(inside(g, x + nx * 0.01, y + ny * 0.01), false);
      assert.equal(inside(g, x - nx * 0.01, y - ny * 0.01), true);
    }
});

// Straight from above: a meter is a pixel, north up. Screen of 800 x 600 with the south west corner at (left, south)
const flatScreen = (left, south) => (x, y) => [x - left, 600 - (y - south)];
const base = { n: 0, size: 1600, exists: () => true, viewWidth: 800, viewHeight: 600 };
const columnsOf = (squares) => [...new Set(squares.map((v) => v[0] / 100))].sort((a, b) => a - b);

test('selectSquares: every cell that touches the screen, and no other', () => {
  const squares = selectSquares({ ...base, toScreen: flatScreen(250, 250) });
  assert.equal(squares.length, 9 * 7); // 250..1050 and 250..850
  assert.deepEqual(columnsOf(squares), [2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

test('selectSquares: the shape of the cell counts, not the rectangle around it', () => {
  // turned 45 degrees: the cells are diamonds
  const toScreen = (x, y) => [(x - y) * Math.SQRT1_2 + 310, (x + y) * Math.SQRT1_2 - 480];
  const squares = selectSquares({ ...base, toScreen, viewWidth: 600, viewHeight: 600 });
  // Cell (0, 5): the rectangle around it touches the top left corner of the screen, the diamond itself does not
  assert.ok(!squares.some(([x, y]) => x === 0 && y === 500));
  assert.ok(squares.some(([x, y]) => x === 100 && y === 500));
});

test('selectSquares: a hill at the edge of the screen counts', () => {
  const even = flatScreen(250, 250); // row 1 (100..200) lies 50 pixels below the screen
  const hill = (x, y) => {
    const [sx, sy] = even(x, y);
    return [sx, sy - (y === 200 ? 60 : 0)];
  };
  assert.ok(!selectSquares({ ...base, toScreen: even }).some((v) => v[1] === 100));
  assert.ok(selectSquares({ ...base, toScreen: hill }).some((v) => v[1] === 100));
});

test('selectSquares: a cell already taking part stays until it is more than half a cell out of view', () => {
  const ask = (left, previous) => columnsOf(selectSquares({ ...base, previous, toScreen: flatScreen(left, 250) }));
  const previous = selectSquares({ ...base, toScreen: flatScreen(250, 250) }); // column 2 takes part
  assert.equal(ask(349, previous)[0], 2); // 49 pixels out of view
  assert.equal(ask(349)[0], 3); // without history it does not
  assert.equal(ask(351, previous)[0], 3);
});

test('selectSquares: the core of 4 x 4 takes part in photo mode, which looks further, and on the finest level, where zooming out would otherwise show empty land', () => {
  const ask = (extra) =>
    selectSquares({
      ...base,
      core: { x: 200, y: 200 },
      minLevel: -1,
      toScreen: (x, y) => [x - 450, 100 - (y - 450)],
      viewWidth: 100,
      viewHeight: 100,
      ...extra,
    });
  assert.equal(ask().length, 4);
  for (const extra of [{ photoMode: true }, { minLevel: 0 }]) {
    const squares = ask(extra);
    assert.equal(squares.length, 16);
    assert.ok(inSquares(squares, 250, 250) && inSquares(squares, 599, 599) && !inSquares(squares, 650, 450));
  }
});

test('selectSquares: cells that do not exist drop out', () => {
  const squares = selectSquares({ ...base, exists: (n, i) => i < 6, toScreen: flatScreen(250, 250) });
  assert.ok(squares.length && squares.every((v) => v[0] < 600));
});

// Real boundary and cell list, with the camera of the viewer
const meta = JSON.parse(readFileSync(new URL('../../public/landscape/meta.json', import.meta.url)));
const exists = cellExists(meta);
const viewAt = (viewWidth, viewHeight, bottomInset, heightAt, view) => {
  const t = {
    viewWidth,
    viewHeight,
    bottomInset,
    camera: new THREE.OrthographicCamera(),
    aim: TileView.prototype.aim,
    ray: TileView.prototype.ray,
    landscape: { heightAt },
  };
  const screenOf = TileView.prototype.screenPosition.call(t, view);
  return {
    screenOf,
    ground: (sx, sy) => TileView.prototype.ground.call(t, sx, sy, view),
    depth: (x, y, h) =>
      new THREE.Vector3(x, y, (h - sharedUniforms.uBaseHeight.value) * sharedUniforms.uFactor.value).project(t.camera)
        .z,
  };
};
const even = () => sharedUniforms.uBaseHeight.value;
const extent = (n, toScreen, viewWidth, viewHeight, previous) =>
  selectSquares({
    n,
    previous,
    exists,
    size: meta.size,
    viewWidth,
    viewHeight,
    toScreen: (x, y) => toScreen.screenOf({ x, y, groundLevel: even() }),
  });
const at = (toScreen, viewWidth, viewHeight) => (n) => ({ n, squares: extent(n, toScreen, viewWidth, viewHeight) });
const [w0, s0, o0, n0] = bounds(meta.boundary);
const spots = [
  [(w0 + o0) / 2, (s0 + n0) / 2],
  [w0 + 500, (s0 + n0) / 2],
  [o0 - 1500, n0 - 1500],
];
const SCREENS = [
  [1440, 900, 130],
  [820, 1180, 170],
  [390, 844, 190],
]; // width, height, timeline

test('wherever you look there is land, also beside and below the timeline, fine and coarse', () => {
  let views = 0;
  for (const [viewWidth, viewHeight, bottomInset] of SCREENS)
    for (const [x, y] of spots)
      for (const scale of [50, 250, 800, 1700, 3500, 9000]) {
        for (let turn = 0; turn < 6.2; turn += Math.PI / 4)
          for (const tilt of [0.25, 0.62, 1.5]) {
            const toScreen = viewAt(viewWidth, viewHeight, bottomInset, even, { x, y, scale, turn, tilt });
            const points = [];
            for (let i = 0; i <= 6; i++)
              for (let j = 0; j <= 8; j++) {
                const p = toScreen.ground(1 + (i / 6) * (viewWidth - 2), 1 + (j / 8) * (viewHeight - 2));
                if (inside(meta.boundary, ...p)) points.push(p);
              }
            // Outside -1 to 1 the camera cuts the land away, even if the cells are loaded
            for (const p of points)
              if (Math.abs(toScreen.depth(...p, even())) > 1)
                assert.fail(`cut off: ${viewWidth}x${viewHeight} ${JSON.stringify({ x, y, scale, turn, tilt, p })}`);
            const wanted = selectExtent(at(toScreen, viewWidth, viewHeight), 2, meta.minLevel, meta.maxLevel);
            views++;
            assert.ok(
              wanted.squares.length <= 32 || wanted.n === meta.maxLevel,
              `${wanted.squares.length} cells on level ${wanted.n}`,
            );
            for (let n = wanted.n; n <= meta.maxLevel; n++) {
              const squares = n === wanted.n ? wanted.squares : extent(n, toScreen, viewWidth, viewHeight);
              for (const p of points)
                if (!inSquares(squares, ...p))
                  assert.fail(`empty: ${viewWidth}x${viewHeight} ${JSON.stringify({ x, y, scale, turn, tilt, n, p })}`);
            }
          }
      }
  assert.ok(views > 1000);
});

test('at height 10 there is no empty strip anywhere after selecting more, and selecting more stops', () => {
  const loaded = new Map(); // per cell its height points, as real.js keeps them
  const load = (squares, n) => {
    for (const [x, y, size] of squares) {
      const key = `${n}/${x / size}/${y / size}`;
      if (!loaded.has(key))
        loaded.set(
          key,
          new Int16Array(readFileSync(new URL(`../../public/landscape/${key}.height`, import.meta.url)).buffer),
        );
    }
  };
  const height = (x, y) => {
    for (let n = meta.minLevel; n <= meta.maxLevel; n++) {
      const size = 100 * 2 ** n;
      const i = Math.floor(x / size);
      const j = Math.floor(y / size);
      const h = loaded.get(`${n}/${i}/${j}`);
      if (h)
        return (
          h[(Math.round((y - j * size) / (size / 200)) + 1) * 203 + Math.round((x - i * size) / (size / 200)) + 1] / 100
        );
    }
    return even();
  };
  sharedUniforms.uFactor.value = 10;
  try {
    const [viewWidth, viewHeight, bottomInset] = SCREENS[0];
    for (const [x, y] of spots)
      for (const scale of [800, 3500])
        for (const tilt of [0.25, 0.62]) {
          loaded.clear();
          const toScreen = viewAt(viewWidth, viewHeight, bottomInset, height, { x, y, scale, turn: 1.05, tilt });
          const select = (n) =>
            selectSquares({
              n,
              exists,
              size: meta.size,
              viewWidth,
              viewHeight,
              toScreen: (a, b) => toScreen.screenOf({ x: a, y: b, groundLevel: height(a, b) }),
            });
          let { n, squares } = selectExtent((m) => ({ n: m, squares: select(m) }), 2, meta.minLevel, meta.maxLevel);
          let rounds = 0;
          for (let extra = squares; extra; extra = mergeSquares(squares, select(n))) {
            squares = extra;
            load(squares, n);
            assert.ok(++rounds < 8, 'selecting more does not stop');
          }
          // Every point of a loaded and existing piece of land that falls on the screen belongs in a selected cell
          const size = 100 * 2 ** n;
          for (const [i, j] of meta.cells[n].map((c) => c.split('/').map(Number)))
            for (let u = 0.05; u < 1; u += 0.1)
              for (let v = 0.05; v < 1; v += 0.1) {
                const [a, b] = [(i + u) * size, (j + v) * size];
                if (inSquares(squares, a, b) || !inside(meta.boundary, a, b)) continue;
                load([[i * size, j * size, size]], n);
                const h = height(a, b);
                const [sx, sy] = toScreen.screenOf({ x: a, y: b, groundLevel: h });
                loaded.delete(`${n}/${i}/${j}`);
                assert.ok(
                  sx < 0 || sx > viewWidth || sy < 0 || sy > viewHeight,
                  `empty: ${JSON.stringify({ x, y, scale, tilt, n, a, b, sx, sy })}`,
                );
              }
        }
  } finally {
    sharedUniforms.uFactor.value = 1;
  }
});

test('mergeSquares: only adds, in the order of selectSquares, and null if nothing is added', () => {
  const now = [
    [100, 0, 100],
    [0, 100, 100],
  ];
  assert.deepEqual(
    mergeSquares(now, [
      [0, 0, 100],
      [100, 0, 100],
    ]),
    [
      [0, 0, 100],
      [100, 0, 100],
      [0, 100, 100],
    ],
  );
  assert.equal(mergeSquares(now, [[0, 100, 100]]), null);
});

test('looking flat from one end to the other: the camera cuts no land away', () => {
  const land = meta.boundary.flat(2);
  let points = 0;
  for (const [viewWidth, viewHeight, bottomInset] of SCREENS)
    for (const scale of [1700, 3500, 9000]) {
      const margin = scale * 0.35; // this close the centre can come to the edge of the area, see the limiting in view/extent.js
      for (const x of [w0 + margin, o0 - margin])
        for (const y of [s0 + margin, n0 - margin])
          for (let turn = 0; turn < 6.2; turn += Math.PI / 8) {
            const toScreen = viewAt(viewWidth, viewHeight, bottomInset, even, { x, y, scale, turn, tilt: 0.25 });
            for (const [a, b] of land) {
              const [sx, sy] = toScreen.screenOf({ x: a, y: b, groundLevel: even() });
              if (sx < 0 || sx > viewWidth || sy < 0 || sy > viewHeight) continue;
              points++;
              const z = toScreen.depth(a, b, even());
              if (Math.abs(z) > 1)
                assert.fail(
                  `cut off: ${viewWidth}x${viewHeight} ${JSON.stringify({ x, y, scale, turn, a, b, sy, z })}`,
                );
            }
          }
    }
  assert.ok(points > 1000);
});

test('moving or turning a little and back again makes nothing flicker', () => {
  for (const [viewWidth, viewHeight, bottomInset] of SCREENS)
    for (const scale of [250, 1200, 3500]) {
      const [x, y] = spots[0];
      const view = { x, y, scale, turn: 1.2, tilt: 0.62 };
      let u = selectExtent(
        at(viewAt(viewWidth, viewHeight, bottomInset, even, view), viewWidth, viewHeight),
        2,
        meta.minLevel,
        meta.maxLevel,
      );
      let previous;
      for (let i = 0; i < 8; i++) {
        const d = i % 2;
        const toScreen = viewAt(viewWidth, viewHeight, bottomInset, even, {
          ...view,
          x: x + d * scale * 0.01,
          turn: view.turn + d * 0.01,
        });
        u = { n: u.n, squares: extent(u.n, toScreen, viewWidth, viewHeight, u.squares) };
        if (i > 2) assert.ok(sameSquares(u.squares, previous), `${viewWidth} ${scale}: step ${i}`);
        previous = u.squares;
      }
    }
});

test('walls: the demo has them all around, along the edge of its square', () => {
  const landscape = demoLandscape();
  const { size } = landscape.meta;
  const wall = makeWalls(landscape, { x: 0, y: 0, size, n: Math.log2(size / 400), squares: [[0, 0, size]] });
  const normals = wall.geometry.getAttribute('faceNormal').array;
  const sides = new Set();
  for (let i = 0; i < normals.length; i += 3) sides.add(`${normals[i]} ${normals[i + 1]}`);
  assert.equal(sides.size, 4);
});

// draw() without a graphics card: only the choice of when the new land replaces the old
const swapper = (squares) => {
  const t = Object.assign(Object.create(TileView.prototype), {
    target: { squares, x: 0, y: 0, size: 400 },
    ready: false,
    previous: {},
    previousCells: [{ x0: 0, y0: 0, size: 400 }],
    disposed: [],
    viewHeight: 600,
    camera: { top: 1, bottom: 0 },
    tiles: { setResolutionFromRenderer() {}, update() {} },
    renderer: {},
    viewArea: { follow() {} },
    swapped: 0,
    aim() {},
    complete: () => true,
    imagesLoaded: () => true,
    cellOnScreen: () => () => true,
    render() {},
    followDetail() {},
    oldMapInView() {},
    swap() {
      this.swapped++;
    },
  });
  return t;
};

test('on the way the old land stays until the new covers what is on screen, on arrival it always swaps', () => {
  const elsewhere = swapper([[800, 0, 400]]);
  elsewhere.draw({}, true);
  assert.equal(elsewhere.swapped, 0);
  elsewhere.draw({}, false);
  assert.equal(elsewhere.swapped, 1);
  const covering = swapper([[0, 0, 800]]);
  covering.draw({}, true);
  assert.equal(covering.swapped, 1);
  const passed = swapper([[800, 0, 400]]);
  passed.cellOnScreen = () => () => false; // the old one is already out of view
  passed.draw({}, true);
  assert.equal(passed.swapped, 1);
});

test('walls: with everything loaded the whole boundary, and nowhere inside the area', () => {
  const squares = meta.cells[meta.minLevel].map((c) =>
    c
      .split('/')
      .map((v) => v * 100 * 2 ** meta.minLevel)
      .concat(100 * 2 ** meta.minLevel),
  );
  assert.ok(Math.abs(totalLength(wallLines(meta.boundary, squares, meta.size)) / perimeter(meta.boundary) - 1) < 1e-6);
});

test('selectCoarse: coarser land first, when mostly new cells are needed', () => {
  const shown = {
    n: 1,
    squares: [
      [400, 400, 200],
      [600, 400, 200],
    ],
  };
  const wanted = {
    n: 1,
    squares: [
      [0, 0, 200],
      [200, 0, 200],
      [400, 400, 200],
    ],
  };
  const coarse = { n: 2, squares: [[0, 0, 800]] };
  const ask = (extra) => selectCoarse({ shown, wanted, at: () => coarse, maxLevel: 2, loaded: () => false, ...extra });
  assert.equal(ask(), coarse);
  assert.equal(ask({ shown: undefined }), null); // on opening there is nothing yet
  assert.equal(
    ask({
      wanted: {
        n: 0,
        squares: [
          [400, 400, 100],
          [700, 500, 100],
        ],
      },
    }),
    null,
  ); // zooming in: what is there covers everything
  assert.equal(ask({ loaded: (v) => v[0] < 400 }), null); // most is already there
  assert.equal(ask({ maxLevel: 1 }), null); // there is nothing coarser
});

test('selectCoarse: moving a window after a coarse in between step too, but not coarser than what is there', () => {
  // Zoomed out the coarse extent of level 2 is there. Asked is level 1, one window further
  const shown = { n: 2, squares: [[0, 0, 800]] };
  const wanted = {
    n: 1,
    squares: [
      [600, 0, 200],
      [800, 0, 200],
      [1000, 0, 200],
    ],
  };
  const at = (n) => ({
    n,
    squares: Array.from({ length: n > 2 ? 1 : 3 }, (_, k) => [k * 100 * 2 ** n, 0, 100 * 2 ** n]),
  }); // level 2 only helps if some of it is loaded, level 3 always
  const ask = (extra) => selectCoarse({ shown, wanted, at, maxLevel: 4, loaded: () => false, ...extra });
  assert.equal(ask({ loaded: (v) => v[0] === 0 && v[2] === 400 }).n, 2);
  assert.equal(ask(), null); // level 3 would blur everything first
  assert.equal(ask({ shown: { n: 1, squares: [[0, 0, 800]] } }).n, 3); // without a coarse in between step before it, as coarse as needed
});

test('selectExtent: the finest level with at most 32 cells, and only back at 24', () => {
  const select = (count, n) => selectExtent((m) => ({ n: m, squares: Array(count[m]) }), n, 0, 3).n;
  assert.equal(select([60, 30, 16, 16], 0), 1); // too many: coarser
  assert.equal(select([30, 16, 16, 16], 1), 1); // 30 fits, but not back above 24
  assert.equal(select([24, 16, 16, 16], 1), 0);
  assert.equal(select([30, 16, 16, 16], 0), 0); // who is already there stays up to 32
  assert.equal(select([20, 16, 16, 16], 3), 0); // a few levels at once
  assert.equal(select([99, 99, 99, 99], 0), 3); // there is nothing coarser
});

test('sameSquares: the same set of cells', () => {
  assert.ok(
    sameSquares(
      [
        [0, 0, 100],
        [100, 0, 100],
      ],
      [
        [0, 0, 100],
        [100, 0, 100],
      ],
    ),
  );
  assert.ok(!sameSquares([[0, 0, 100]], [[0, 0, 200]]));
  assert.ok(!sameSquares([[0, 0, 100]], undefined));
});

test('cellExists: without a list everything exists', () => {
  assert.equal(cellExists({})(2, 5, 5), true);
  const b = cellExists({ cells: { 2: ['1/0'] } });
  assert.equal(b(2, 1, 0), true);
  assert.equal(b(2, 0, 0), false);
});

test('makeTileset names only cells that exist', () => {
  const cells = { 2: ['0/0', '3/2'], 3: ['0/0', '1/1'] };
  const uris = [];
  const leaves = [];
  const walk = (t) => {
    if (t.content) uris.push(t.content.uri);
    if (!t.children?.length) leaves.push(t);
    t.children?.forEach(walk);
  };
  walk(makeTileset({ size: 1600, minLevel: 2, maxLevel: 3, cells }).root);
  assert.deepEqual(uris.sort(), ['2/0/0.cell', '2/3/2.cell', '3/0/0.cell', '3/1/1.cell']);
  assert.ok(leaves.every((t) => t.level === 2 && t.geometricError === 0 && !t.children));
});
