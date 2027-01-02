// A viewer in small for the tree tests: two tree cells beside each other, and a worker that only remembers what it gets.
import { Trees } from '../../src/view/trees.js';
import { sharedUniforms } from '../../src/view/material.js';

export const TREE = [100, 100, 120, 80, 30, 0, 0, 0, 12, 50, 0, 100, 100]; // an ordinary tree: half, gone, and twice full

export function setup(t, year = 2026) {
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
    meta: { trees: { years: [2011, 2017, 2021, 2024] }, origin: [0, 0] },
    heightAt: (x, y, n) => {
      levels.push(n);
      return 0;
    },
  });
  const row = [...TREE];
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
  const deliver = (first = [0, 3]) =>
    workers.at(-1).onmessage({
      data: {
        index: new Uint32Array(3),
        position: new Float32Array(9),
        normal: new Int8Array(12),
        color: new Uint8Array(12),
        first: new Uint32Array(first),
      },
    });
  return { trees, tileView, view, sight, workers, levels, frame, deliver, cell: (name) => trees.cells.get(name) };
}
