// Geometry around the outer boundary of the area and the cells that exist. Pure functions, without drawing.
// A boundary is a list of faces, each a list of closed rings (outer ring, then holes). Without a boundary the whole square counts.
import { covered } from './carry-over.js';

/** Even-odd over all rings together, just like the clipping of the map. */
export function inside(boundary, x, y) {
  let within = false;
  for (const face of boundary)
    for (const ring of face)
      for (let i = 1; i < ring.length; i++) {
        const [ax, ay] = ring[i - 1];
        const [bx, by] = ring[i];
        if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) within = !within;
      }
  return within;
}

/** Bounding rectangle: [x0, y0, x1, y1]. */
export function bounds(boundary) {
  const o = [Infinity, Infinity, -Infinity, -Infinity];
  for (const face of boundary)
    for (const [x, y] of face[0]) {
      o[0] = Math.min(o[0], x);
      o[1] = Math.min(o[1], y);
      o[2] = Math.max(o[2], x);
      o[3] = Math.max(o[3], y);
    }
  return o;
}

/** Without a list `cells` all cells exist. */
export function cellExists({ cells }) {
  if (!cells) return () => true;
  const per = Object.fromEntries(Object.entries(cells).map(([n, list]) => [n, new Set(list)]));
  return (n, i, j) => per[n]?.has(`${i}/${j}`) ?? false;
}

/** The part of segment a-b that runs strictly inside the square, or null. Along the edge does not count. */
function clip(a, b, x0, y0, x1, y1) {
  const d = [b[0] - a[0], b[1] - a[1]];
  let from = 0;
  let to = 1;
  for (const [p, q] of [
    [-d[0], a[0] - x0],
    [d[0], x1 - a[0]],
    [-d[1], a[1] - y0],
    [d[1], y1 - a[1]],
  ]) {
    if (!p) {
      if (q <= 0) return null;
    } else if (p < 0) from = Math.max(from, q / p);
    else to = Math.min(to, q / p);
  }
  if (to - from <= 1e-9) return null;
  return [from, to].map((t) => [a[0] + t * d[0], a[1] + t * d[1]]);
}

/** The boundary pieces within the square. */
export function boundaryPieces(boundary, x0, y0, size) {
  const result = [];
  for (const face of boundary)
    for (const ring of face)
      for (let i = 1; i < ring.length; i++) {
        const piece = clip(ring[i - 1], ring[i], x0, y0, x0 + size, y0 + size);
        if (piece) result.push(piece);
      }
  return result;
}

/**
 * Chops a line into dashes by the pattern [on, off, on, off, ...] in meters. The pattern continues round corners,
 * and starts at the start of the line, so that dashes do not shift when you draw only a piece. Returns the points per dash.
 */
export function dash(points, pattern) {
  const result = [];
  let k = 0;
  let rest = pattern[0];
  let current = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1];
    const [bx, by] = points[i];
    const l = Math.hypot(bx - ax, by - ay);
    let t = 0;
    while (l - t > rest) {
      t += rest;
      const p = [ax + ((bx - ax) * t) / l, ay + ((by - ay) * t) / l];
      if (k % 2 === 0) result.push([...current, p]);
      k = (k + 1) % pattern.length;
      rest = pattern[k];
      current = [p];
    }
    rest -= l - t;
    if (l > t) current.push(points[i]);
  }
  if (k % 2 === 0 && current.length > 1) result.push(current);
  return result;
}

/** Do two squares [x, y, size] overlap? Only along the edge does not count. */
export const touches = ([x, y, size], [a, b, c]) => x < a + c && x + size > a && y < b + c && y + size > b;

/** Do the squares together cover the whole cell [x, y, size]? */
export const coveredBySquares = ([x, y, m], squares) =>
  covered(
    [x, y, x + m, y + m],
    squares.map(([a, b, k]) => ({ box: [a, b, a + k, b + k] })),
    m / 200,
  );
/** Does (x, y) lie in one of the cells [x, y, size]? */
export const inSquares = (squares, x, y) => squares.some(([a, b, m]) => x >= a && x < a + m && y >= b && y < b + m);
/** Two lists from selectSquares with the same cells. Those are always in the same order. */
export const sameSquares = (a, b) =>
  !!b && a.length === b.length && a.every((v, i) => v.every((w, j) => w === b[i][j]));
/** Bounding rectangle of the cells: [x0, y0, x1, y1]. */
export const squaresBox = (squares) =>
  [0, 1]
    .map((k) => Math.min(...squares.map((v) => v[k])))
    .concat([0, 1].map((k) => Math.max(...squares.map((v) => v[k] + v[2]))));
/** The boundary pieces within the cells. */
// shortcut: a piece that runs exactly on a cell edge drops out; real coordinates do not do that
export const piecesIn = (boundary, squares) => squares.flatMap(([x, y, size]) => boundaryPieces(boundary, x, y, size));

// The corners of a cell, and points along its edge to follow the terrain, as a fraction of its size
const CORNERS = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];
const OUTLINE = CORNERS.flatMap(([x, y], k, h) =>
  [0, 0.25, 0.5, 0.75].map((t) => [x + (h[(k + 1) % 4][0] - x) * t, y + (h[(k + 1) % 4][1] - y) * t]),
);

const lists = new WeakMap(); // per exists and level, because walking all places in the grid costs too much at every movement
function existing(exists, n, count) {
  const per = lists.get(exists) ?? lists.set(exists, []).get(exists);
  return (per[n] ??= Array.from({ length: count * count }, (_, k) => [k % count, Math.floor(k / count)]).filter(
    ([i, j]) => exists(n, i, j),
  ));
}

/**
 * The cells of level n that belong in view: every existing cell whose shape on screen touches the window (viewWidth x viewHeight).
 * toScreen(x, y) gives the screen position of a point on the terrain.
 * previous: the current cells, which only drop out when they are more than half a cell out of view.
 * core: { x, y } bottom left of 4 x 4 cells around the center. Those also take part in photo mode, because it looks over the ground, further than the map,
 * and on minLevel: close up there are so few cells that zooming out would otherwise show empty land first.
 */
// shortcut: for land not loaded yet, toScreen does not know the height. The terrain here is nearly flat; only with large height differences is a height per cell needed
export function selectSquares({
  n,
  core,
  photoMode,
  minLevel,
  previous = [],
  exists,
  size,
  toScreen,
  viewWidth,
  viewHeight,
}) {
  const fixed = (photoMode || n === minLevel) && core;
  const cell = 100 * 2 ** n;
  const count = Math.ceil(size / cell);
  const had = new Set(previous.filter((v) => v[2] === cell).map(([x, y]) => `${x}/${y}`));
  const result = [];
  const measured = new Map(); // neighbouring cells share their corners
  for (const [i, j] of existing(exists, n, count)) {
    const [x, y] = [i * cell, j * cell];
    if (fixed && x >= fixed.x && x < fixed.x + 4 * cell && y >= fixed.y && y < fixed.y + 4 * cell) {
      result.push([x, y, cell]);
      continue;
    }
    const at = ([u, v]) => toScreen(x + u * cell, y + v * cell);
    // Only the corners first: this runs at every movement of a finger. Usually a corner is in view, or the cell lies far outside
    const corners = CORNERS.map(([u, v]) => {
      const k = (j + v) * (count + 1) + i + u;
      if (!measured.has(k)) measured.set(k, at([u, v]));
      return measured.get(k);
    });
    if (corners.some(([a, b]) => a >= 0 && a <= viewWidth && b >= 0 && b <= viewHeight)) {
      result.push([x, y, cell]);
      continue;
    }
    const [[left, right], [top, bottom]] = [0, 1].map((k) => [
      Math.min(...corners.map((p) => p[k])),
      Math.max(...corners.map((p) => p[k])),
    ]);
    const [bx, by] = [right - left, bottom - top];
    const margin = had.has(`${x}/${y}`) ? 0.5 : 0;
    const wide = margin + 0.1; // 0.1: a hill can stick out beyond the corners
    if (right + bx * wide < 0 || left - bx * wide > viewWidth || bottom + by * wide < 0 || top - by * wide > viewHeight)
      continue;
    const ring = OUTLINE.map(at);
    ring.push(ring[0]);
    const frame = [-bx * margin, -by * margin, viewWidth + bx * margin, viewHeight + by * margin];
    // A side runs through the window, or the cell surrounds it completely
    if (ring.some((p, k) => k && clip(ring[k - 1], p, ...frame)) || inside([[ring]], viewWidth / 2, viewHeight / 2))
      result.push([x, y, cell]);
  }
  return result;
}

const MOST = 32;
const BACK = 24; // cells: more than MOST goes a level coarser, finer again only at BACK

/** The extent at the finest level that manages with at most MOST cells, counting from level n. at(n) gives the extent at that level. */
export function selectExtent(at, n, minLevel, maxLevel) {
  let u = at(n);
  while (u.n < maxLevel && u.squares.length > MOST) u = at(u.n + 1);
  while (u.n > minLevel) {
    const finer = at(u.n - 1);
    if (finer.squares.length > BACK) break;
    u = finer;
  }
  return u;
}

/**
 * The coarser extent to show first while `wanted` loads, or null. Only when most cells still have to come and
 * what is there does not cover them all (so not when zooming in). When zooming in after a coarse extent, no coarser than what is there.
 * Just like `wanted` it covers the whole window, so no land drops out. loaded gets a cell [x, y, size].
 */
export function selectCoarse({ shown, wanted, at, maxLevel, loaded }) {
  const missing = (u) => u.squares.filter((v) => !loaded(v)).length;
  const needed = missing(wanted);
  if (!shown || needed * 2 <= wanted.squares.length || wanted.squares.every((v) => coveredBySquares(v, shown.squares)))
    return null;
  const coarsest = wanted.n < shown.n ? shown.n : maxLevel;
  for (let n = wanted.n + 1; n <= coarsest; n++) {
    const u = at(n);
    if (missing(u) < needed) return u;
  }
  return null;
}

/** Where the walls stand: only where the area ends, as [from, to, nx, ny] with the normal pointing out. Without a boundary that is the edge of the whole square (size). */
export function wallLines(boundary, squares, size) {
  if (!boundary)
    return squares.flatMap(([x, y, m]) =>
      [
        [[x, y], [x + m, y], 0, -1],
        [[x + m, y], [x + m, y + m], 1, 0],
        [[x + m, y + m], [x, y + m], 0, 1],
        [[x, y + m], [x, y], -1, 0],
      ].filter(([a, , nx]) => [0, size].includes(a[nx ? 0 : 1])),
    );
  return piecesIn(boundary, squares).map(([a, b]) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let nx = (b[1] - a[1]) / l;
    let ny = (a[0] - b[0]) / l;
    if (inside(boundary, (a[0] + b[0]) / 2 + nx * 0.01, (a[1] + b[1]) / 2 + ny * 0.01)) {
      nx = -nx;
      ny = -ny;
    }
    return [a, b, nx, ny];
  });
}

/** current, plus what fresh has extra, in the order of selectSquares; null if nothing is added. Never removes: so selecting again after loading cannot go back and forth. */
export function mergeSquares(current, fresh) {
  const there = new Set(current.map(String));
  const extra = fresh.filter((v) => !there.has(String(v)));
  return extra.length ? [...current, ...extra].sort((a, b) => a[1] - b[1] || a[0] - b[0]) : null;
}
