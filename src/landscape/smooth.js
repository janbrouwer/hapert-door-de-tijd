// Reads the smooth ground level of the reconstructions (public/landscape/smooth.bin) and interpolates in it. Without drawing.
// The format is in docs/landscape-format.md.

import { texts } from '../texts.js';

export function readSmooth(meta, buffer) {
  const cm = new Int16Array(buffer);
  if (cm.length !== meta.columns * meta.rows) throw new Error(texts.smoothGroundIncomplete);
  return { ...meta, values: Float32Array.from(cm, (v) => v / 100) };
}

const weights = (t) => [
  (1 - t) ** 3 / 6,
  (3 * t ** 3 - 6 * t ** 2 + 4) / 6,
  (-3 * t ** 3 + 3 * t ** 2 + 3 * t + 1) / 6,
  t ** 3 / 6,
];

/** Cubic B-spline over a grid with the values in the middle of the squares: the slope is smooth too. The shader computes the same. */
export function cubicAt({ west, south, cellSize, columns, rows }, values, x, y) {
  const u = (x - west) / cellSize - 0.5;
  const v = (y - south) / cellSize - 0.5;
  const i = Math.floor(u);
  const j = Math.floor(v);
  const wx = weights(u - i);
  const wy = weights(v - j);
  const inside = (k, n) => Math.min(n - 1, Math.max(0, k));
  let sum = 0;
  for (let b = 0; b < 4; b++)
    for (let a = 0; a < 4; a++)
      sum += wx[a] * wy[b] * values[inside(j + b - 1, rows) * columns + inside(i + a - 1, columns)];
  return sum;
}

/** Returns null if the landscape has no smooth ground level or it cannot be loaded. */
export async function loadSmooth(meta) {
  if (!meta) return null;
  try {
    const a = await fetch('./landscape/smooth.bin');
    if (!a.ok) throw new Error(`smooth.bin: ${a.status}`);
    return readSmooth(meta, await a.arrayBuffer());
  } catch (e) {
    console.warn(texts.noSmoothGround(e.message));
    return null;
  }
}
