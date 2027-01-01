// Merges in a worker the blobs of every tree into a crown, so that the page does not stutter meanwhile.
import { MeshBasicMaterial } from 'three';
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js';

const STIFFNESS = 0.4; // the more supple, the softer the blobs run into each other
const grids = new Map(); // one calculation grid per size, reused all the time

/** The measured crown as one blob, for a tree without blobs or a skin that comes out empty. */
const wholeCrown = ({ x, y, base, height, width }) => [
  x,
  y,
  (base + height) / 2,
  width / 2,
  width / 2,
  (height - base) / 2,
];

/**
 * blobs: [x, y, z, rx, ry, rz] in meters. Adds up at every grid point the influence of all blobs and lays the surface where that is 1.
 * tree: { x, y, base, height, width }. Merging supplely inflates the crown: it goes back to the measured width and height.
 */
export function merge(blobs, tree, cell) {
  const room = Math.sqrt(1 + 1.8 / STIFFNESS); // the skin reaches at most this far outside a blob
  const [low, high] = [
    [-1, Math.min],
    [1, Math.max],
  ].map(([sign, pick]) => [0, 1, 2].map((a) => pick(...blobs.map((b) => b[a] + sign * room * b[a + 3]))));
  const size = Math.min(34, Math.max(9, Math.ceil(Math.max(...high.map((v, a) => v - low[a])) / cell) + 5));
  if (!grids.has(size)) {
    const next = new MarchingCubes(size, new MeshBasicMaterial(), false, false, 6000);
    next.isolation = 1;
    grids.set(size, next);
  }
  const m = grids.get(size);
  m.reset();
  const step = high.map((v, a) => (v - low[a]) / (size - 5));
  const start = low.map((v, a) => v - 2 * step[a]);
  for (const [mx, my, mz, rx, ry, rz] of blobs) {
    for (let k = 0, q = 0; k < size; k++) {
      const c = ((start[2] + k * step[2] - mz) / rz) ** 2;
      for (let j = 0; j < size; j++) {
        const b = c + ((start[1] + j * step[1] - my) / ry) ** 2;
        for (let i = 0; i < size; i++, q++)
          m.field[q] += Math.exp(STIFFNESS * (1 - b - ((start[0] + i * step[0] - mx) / rx) ** 2));
      }
    }
  }
  m.update();
  if (!m.count) return merge([wholeCrown(tree)], tree, cell); // thin blobs fall between the points of a coarse grid
  // Taking shared vertices together: six times less memory
  const numbers = new Map();
  const points = [];
  const normals = [];
  const index = [];
  for (let v = 0; v < m.count; v++) {
    const [x, y, z] = [m.positionArray[v * 3], m.positionArray[v * 3 + 1], m.positionArray[v * 3 + 2]];
    const key = (Math.round((x + 1) * 5000) * 10001 + Math.round((y + 1) * 5000)) * 10001 + Math.round((z + 1) * 5000);
    let number = numbers.get(key);
    // MarchingCubes gives every axis from -1 to 1, and every axis has its own step: that comes back in here
    if (number === undefined) {
      number = numbers.size;
      numbers.set(key, number);
      points.push(x * step[0], y * step[1], z * step[2]);
      normals.push(
        m.normalArray[v * 3] / step[0],
        m.normalArray[v * 3 + 1] / step[1],
        m.normalArray[v * 3 + 2] / step[2],
      );
    }
    index.push(number);
  }
  const span = [0, 1, 2].map(() => [Infinity, -Infinity]);
  points.forEach((w, i) => {
    const g = span[i % 3];
    g[0] = Math.min(g[0], w);
    g[1] = Math.max(g[1], w);
  });
  const broad = (2 * tree.width) / (span[0][1] - span[0][0] + span[1][1] - span[1][0]); // width and depth together, that keeps the shape of the crown
  const scale = [broad, broad, (tree.height - tree.base) / (span[2][1] - span[2][0])];
  const from = [(span[0][0] + span[0][1]) / 2, (span[1][0] + span[1][1]) / 2, span[2][0]];
  const to = [tree.x, tree.y, tree.base];
  const position = Float32Array.from(points, (w, i) => to[i % 3] + (w - from[i % 3]) * scale[i % 3]);
  const normal = new Int8Array(points.length);
  for (let i = 0; i < normals.length; i += 3) {
    const n = [0, 1, 2].map((a) => normals[i + a] / scale[a]);
    const length = Math.hypot(...n) || 1;
    n.forEach((w, a) => {
      normal[i + a] = Math.round((w / length) * 127);
    });
  }
  return { position, normal, index };
}

/** Crowns of a cell in one mesh. row: per tree of the cell the blobs in decimeters from the corner. numbers: which trees of those. first: where every tree begins. */
export function makeCell(row, { corner, fine, trees, colors, numbers, count }) {
  if (row.length !== count) throw new Error('the blobs do not match the trees');
  const skins = trees.map((tree, i) => {
    const blobs = [];
    for (let j = 0, r = row[numbers[i]]; j < r.length; j += 6)
      blobs.push(r.slice(j, j + 6).map((v, a) => v / 10 + (a < 2 ? corner[a] : 0)));
    if (!blobs.length) blobs.push(wholeCrown(tree));
    return merge(blobs, tree, fine);
  });
  const points = skins.reduce((n, h) => n + h.position.length / 3, 0);
  const corners = skins.reduce((n, h) => n + h.index.length, 0);
  const [position, normal, color, index, first] = [
    new Float32Array(points * 3),
    new Int8Array(points * 4),
    new Uint8Array(points * 4),
    new Uint32Array(corners),
    new Uint32Array(trees.length + 1),
  ];
  let v = 0;
  let q = 0;
  skins.forEach((h, i) => {
    const { base, height } = trees[i];
    first[i] = v;
    for (const n of h.index) index[q++] = n + first[i];
    for (let j = 0; j < h.position.length; j += 3, v++) {
      position.set(h.position.subarray(j, j + 3), v * 3);
      normal.set(h.normal.subarray(j, j + 3), v * 4);
      color.set(colors[i], v * 4);
      color[v * 4 + 3] = Math.round((255 * (h.position[j + 2] - base)) / (height - base)); // how high in the crown
    }
  });
  first[trees.length] = v;
  return { position, normal, color, index, first };
}

if (typeof WorkerGlobalScope !== 'undefined') {
  self.onmessage = async ({ data }) => {
    try {
      let { row } = data; // a tree that is in no file
      if (!row) {
        const response = await fetch(data.url);
        if (!response.ok) throw new Error(`${data.url}: ${response.status}`);
        row = await response.json();
      }
      const result = makeCell(row, data);
      self.postMessage(
        result,
        Object.values(result).map((a) => a.buffer),
      );
    } catch {
      self.postMessage({ failed: true }); // the cell keeps its simple shape, and at the next extent we try again
    }
  };
}
