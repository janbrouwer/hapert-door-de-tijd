// Reads public/subsurface/ (GeoTOP) and works out what comes off in a year. Without drawing.
// The format is in docs/landscape-format.md.
import { texts } from '../texts.js';

const EMPTY = 255;

/** blocks: unit per block, at position k * columns * rows + j * columns + i (k from below). top: number of blocks per column. */
export function readSubsurface(meta, columns, layers) {
  const counts = new Uint16Array(columns);
  const d = new DataView(layers);
  const area = meta.columns * meta.rows;
  if (counts.length !== area || counts.reduce((a, b) => a + b, 0) * 4 !== layers.byteLength)
    throw new Error(texts.subsurfaceIncomplete);
  const top = new Uint16Array(area);
  let position = 0;
  for (let c = 0; c < area; c++)
    for (let n = 0; n < counts[c]; n++, position += 4) top[c] += d.getUint16(position, true);
  const blocksHigh = top.reduce((a, b) => Math.max(a, b), 1);
  const blocks = new Uint8Array(area * blocksHigh).fill(EMPTY);
  position = 0;
  for (let c = 0; c < area; c++)
    for (let n = 0, k = 0; n < counts[c]; n++, position += 4) {
      const unit = d.getUint8(position + 2);
      for (const to = k + d.getUint16(position, true); k < to; k++) blocks[k * area + c] = unit;
    }
  return { meta, blocksHigh, blocks, top };
}

/** Positions in `units` that did not exist yet in this year. `table` comes from data/subsurface.yaml. */
export const hiddenUnits = (year, units, table) =>
  new Set(units.flatMap((e, i) => (year < (table.find((r) => r.code === e.code)?.from ?? -Infinity) ? [i] : [])));

/** Per column: how many blocks remain (top) and how many meters are off the top (removed). */
export function withoutLayers({ meta, blocks, top }, hidden) {
  const { columns, rows, step } = meta;
  const area = columns * rows;
  const rest = Uint16Array.from(top, (t, c) => {
    while (t && (blocks[(t - 1) * area + c] === EMPTY || hidden.has(blocks[(t - 1) * area + c]))) t--;
    return t;
  });
  const removed = Float32Array.from(rest, (r, c) => (top[c] - r) * step);
  // Columns outside the area take the average of their neighbours, otherwise the edge of the land sags
  for (let c = 0; c < area; c++) {
    if (top[c]) continue;
    const i = c % columns;
    const j = (c - i) / columns;
    let sum = 0;
    let n = 0;
    for (let y = Math.max(0, j - 1); y <= Math.min(rows - 1, j + 1); y++)
      for (let x = Math.max(0, i - 1); x <= Math.min(columns - 1, i + 1); x++)
        if (top[y * columns + x]) {
          sum += removed[y * columns + x];
          n++;
        }
    if (n) removed[c] = sum / n;
  }
  return { top: rest, removed };
}

/** A layer on the wall picks as blue 255 with red = position + 1: returns that position in `units`, or null. Buildings never get that high. */
export const layerFromNumber = (number) => (number >= 65536 * 255 ? number - 65536 * 255 : null);

const GROUND_TINT = [196, 180, 148];
const MIX = 0.2; // the same for every unit: calm on a large area, and still recognisable

/** The color of a unit as the ground gets it. */
export const groundTint = (color) => color.map((v, i) => Math.round(v + (GROUND_TINT[i] - v) * MIX));

/** Per column the unit that the ground shows, of the top block that is left (`top` from `withoutLayers`). 255 outside the area. */
export function topLayers({ meta: { columns, rows, units }, blocks, top: whole }, top) {
  const area = columns * rows;
  const number = (c, height) => blocks[(height - 1) * area + c];
  const raised = (c) => top[c] < whole[c] && units[number(c, whole[c])].code === 'NUAAOP';
  // Under raised ground there was sometimes digging first. If the neighbours have a younger layer there (earlier in the list), that one counts
  const restore = (c) => {
    const own = number(c, top[c]);
    const i = c % columns;
    const j = (c - i) / columns;
    for (let r = 1; r < Math.max(columns, rows); r++) {
      const count = new Map();
      for (let y = Math.max(0, j - r); y <= Math.min(rows - 1, j + r); y++)
        for (let x = Math.max(0, i - r); x <= Math.min(columns - 1, i + r); x++) {
          const d = y * columns + x;
          if (top[d] && !raised(d)) count.set(number(d, top[d]), (count.get(number(d, top[d])) ?? 0) + 1);
        }
      if (count.size) return Math.min(own, [...count].sort((a, b) => b[1] - a[1])[0][0]);
    }
    return own;
  };
  return Uint8Array.from(top, (t, c) => (!t ? EMPTY : raised(c) ? restore(c) : number(c, t)));
}

/** The unit from `topLayers` at a point, or null outside the area. */
export function layerAt({ west, south, cellSize, columns, rows }, layers, x, y) {
  const i = Math.floor((x - west) / cellSize);
  const j = Math.floor((y - south) / cellSize);
  const unit = i >= 0 && i < columns && j >= 0 && j < rows ? layers[j * columns + i] : EMPTY;
  return unit === EMPTY ? null : unit;
}

// The wall mixes in linear light, the texture is sRGB: computing there and back gives the same gray
const linear = (v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
const srgb = (v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
const faded = (color) => color.map((v) => srgb(linear(v) * 0.2 + 0.45 * 0.8)); // like layerWalls

/** The colors for `topLayers`: red, green, blue, opaque; transparent outside the area. With a selected unit the others fade. */
export function topColors({ meta: { units } }, layers, selected = -1) {
  const colors = units.map((e, n) => [
    ...(selected < 0 || n === selected ? groundTint(e.color) : faded(groundTint(e.color))),
    255,
  ]);
  const result = new Uint8Array(layers.length * 4);
  layers.forEach((n, c) => {
    if (n !== EMPTY) result.set(colors[n], c * 4);
  });
  return result;
}

/** The thickness at a point, bilinear between the middles of the columns. The terrain shader computes the same. */
export function thicknessAt({ meta }, removed, x, y) {
  const { west, south, cellSize, columns, rows } = meta;
  const u = Math.min(columns - 1, Math.max(0, (x - west) / cellSize - 0.5));
  const v = Math.min(rows - 1, Math.max(0, (y - south) / cellSize - 0.5));
  const i = Math.floor(u);
  const j = Math.floor(v);
  const du = u - i;
  const dv = v - j;
  const i1 = Math.min(i + 1, columns - 1);
  const j1 = Math.min(j + 1, rows - 1);
  const w = (a, b) => removed[b * columns + a];
  return (w(i, j) * (1 - du) + w(i1, j) * du) * (1 - dv) + (w(i, j1) * (1 - du) + w(i1, j1) * du) * dv;
}

/** Returns null if there is no subsurface for this landscape. */
export async function loadSubsurface(origin) {
  const fetchFile = async (name, kind) => {
    const a = await fetch(`./subsurface/${name}`);
    if (!a.ok) throw new Error(`${name}: ${a.status}`);
    return a[kind]();
  };
  try {
    const [meta, columns, layers] = await Promise.all([
      fetchFile('meta.json', 'json'),
      fetchFile('columns.bin', 'arrayBuffer'),
      fetchFile('layers.bin', 'arrayBuffer'),
    ]);
    if (String(meta.origin) !== String(origin)) throw new Error(texts.subsurfaceOtherOrigin);
    return readSubsurface(meta, columns, layers);
  } catch (e) {
    console.warn(texts.noSubsurface(e.message));
    return null;
  }
}
