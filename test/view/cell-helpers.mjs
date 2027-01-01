// A cell without renderer and a service that only answers when the test says so, for the tests of images on cells.
import { Cell } from '../../src/view/cell.js';

globalThis.HTMLCanvasElement ??= class {}; // photoTexture looks at it, node does not know it

export const tick = () => new Promise((r) => setImmediate(r));
const image = (name) => ({
  name,
  width: 1,
  height: 1,
  closed: false,
  close() {
    this.closed = true;
  },
});
/** A service that only answers when the test says so. */
export function service() {
  const requests = [];
  const ask = (size, year, pixels) =>
    new Promise((ready, failed) =>
      requests.push({
        size,
        year,
        pixels: pixels ?? 1024,
        ready: () => {
          const b = Object.assign(image(`${year}-${pixels ?? 1024}`), {
            width: pixels ?? 1024,
            height: pixels ?? 1024,
          });
          ready(b);
          return b;
        },
        failed,
      }),
    );
  return {
    requests,
    landscape: {
      meta: {},
      photo: (x, y, size, year, pixels) => ask(size, year, pixels),
      oldMap: (x, y, size, year, signal, pixels) => ask(size, year, pixels),
    },
  };
}
export const makeCell = (size = 400) =>
  Object.assign(Object.create(Cell.prototype), {
    x0: 0,
    y0: 0,
    size,
    photoUniforms: { uPhotoTexture: {}, uHasPhoto: {} },
    oldMapUniforms: { uOldMapTexture: {}, uHasOldMap: {} },
  });
export const onScreen = (c) => c.photoUniforms.uPhotoTexture.value?.image.name;
export const oldMapOnScreen = (c) => c.oldMapUniforms.uOldMapTexture.value?.image.name;
export const pixels = (requests) => requests.map((v) => `${v.year}-${v.pixels}`);

/** A canvas that remembers what was drawn on it. */
globalThis.OffscreenCanvas = class {
  constructor(width, height) {
    Object.assign(this, { width, height, drawn: [] });
  }
  getContext() {
    return { drawImage: (b, ...place) => this.drawn.push([b.name ?? 'canvas', ...place]) };
  }
};
const large = (name) => ({ ...image(name), width: 1024, height: 1024 });
export const drawn = (t) => t.image.drawn.map(([name]) => name);
/** A cell with a sharp photo or old map on screen. */
export async function withImage(x0, size, kind, name, year = 2020) {
  const c = Object.assign(makeCell(size), { x0 });
  const source = large(name);
  const landscape = {
    photo: async (x, y, m, j, pixels) => (pixels < 1024 ? null : source),
    oldMap: async (x, y, m, j, signal, pixels) => (pixels < 1024 ? image('coarse') : source),
  };
  await (kind === 'photo' ? c.photo(landscape, year) : c.loadOldMap(landscape, year));
  return c;
}
