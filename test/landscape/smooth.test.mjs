// Checks the smooth ground level of the reconstructions: on and between the points of the grid, and that nothing changes from 1832 on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cubicAt, readSmooth } from '../../src/landscape/smooth.js';
import { applySmooth } from '../../src/view/subsurface.js';

// 5 x 5 points 25 m apart, the first middle at (1012.5, 2012.5)
const meta = { west: 1000, south: 2000, cellSize: 25, columns: 5, rows: 5 };
const cm = new Int16Array(25);
cm[2 * 5 + 2] = 3600; // a peak of 36 m in the middle
const peak = readSmooth(meta, cm.buffer);
const even = readSmooth(meta, Int16Array.from({ length: 25 }, (_, c) => 2000 + 100 * (c % 5)).buffer); // rises 1 m per 25 m to the east
const at = (g, x, y) => cubicAt(g, g.values, x, y);

test('smooth: on a point the weighted average with the neighbours, flowing in between', () => {
  assert.equal(at(peak, 1062.5, 2062.5), 36 * (4 / 6) ** 2);
  assert.ok(Math.abs(at(peak, 1075, 2062.5) - 36 * (23 / 48) * (4 / 6)) < 1e-9);
  assert.ok(Math.abs(at(even, 1062.5, 2050) - 22) < 1e-9); // an even slope stays itself
  assert.ok(Math.abs(at(even, 1070, 2050) - 22.3) < 1e-9);
  assert.ok(Math.abs(at(even, 0, 0) - 20) < 1e-9); // far outside the grid: the edge
});

test('smooth: only before the cadastre year, from that year exactly as without', () => {
  const now = (x, y) => x / 7 + y / 13;
  const landscape = { heightAt: now };
  const smooth = applySmooth(peak, landscape, null);
  assert.equal(smooth.setYear(2026, 1832), false);
  assert.equal(smooth.setYear(710, 1832), true);
  assert.equal(landscape.heightAt(1062.5, 2062.5), 16);
  assert.equal(smooth.setYear(-800000, 1832), false);
  assert.equal(smooth.setYear(1832, 1832), true);
  assert.equal(landscape.heightAt(1062.5, 2062.5), now(1062.5, 2062.5));
});
