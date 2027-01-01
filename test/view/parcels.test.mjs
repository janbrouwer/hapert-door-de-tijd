// Checks picking parcels: the point on sloping terrain and the parcel at that point.
import test from 'node:test';
import assert from 'node:assert/strict';
import { groundPoint, parcelDropsOut, findParcel } from '../../src/view/parcels.js';

const ring = (x0, y0, x1, y1) => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
  [x0, y0],
];

test('groundPoint: where the view ray hits the sloping terrain', () => {
  const slope = (x) => 0.5 * x;
  const [x, y] = groundPoint([0, 20, 100], [Math.SQRT1_2, 0, -Math.SQRT1_2], slope, 8, 200);
  assert.ok(Math.abs(x - 200 / 3) < 0.01, `x = ${x}`); // 100 - x = x / 2; with z = 0 it would be 100
  assert.equal(y, 20);
});

test('groundPoint: from above, and nothing outside the terrain', () => {
  const area = (x, y) => (x >= 0 && x <= 100 && y >= 0 && y <= 100 ? 30 : null);
  assert.deepEqual(groundPoint([40, 60, 500], [0, 0, -1], area, 8, 200), [40, 60]);
  assert.equal(groundPoint([140, 60, 500], [0, 0, -1], area, 8, 200), null);
  // In through the side, below ground level: that is the wall, not a parcel
  assert.equal(groundPoint([-100, 50, 100], [Math.SQRT1_2, 0, -Math.SQRT1_2], area, 8, 200), null);
});

test('findParcel: also with a hole, and the parcel in that hole', () => {
  const around = { name: 'around', rings: [ring(0, 0, 100, 100), ring(40, 40, 60, 60)] };
  const inHole = { name: 'within', rings: [ring(40, 40, 60, 60)] };
  assert.equal(findParcel([around, inHole], 10, 10), around);
  assert.equal(findParcel([around, inHole], 50, 50), inHole);
  assert.equal(findParcel([around], 50, 50), null);
  assert.equal(findParcel([around, inHole], 200, 50), null);
});

test('parcelDropsOut: only when you move the view yourself, or when parcels are no longer drawn', () => {
  const p = { rings: [ring(0, 0, 10, 10)] };
  const within = { n: 0, squares: [[0, 0, 100]] };
  const beside = { n: 0, squares: [[100, 0, 100]] };
  assert.equal(parcelDropsOut(p, within, true), false);
  assert.equal(parcelDropsOut(p, beside, true), true);
  assert.equal(parcelDropsOut(p, beside, false), false); // cells dropped out because of another window or another height
  assert.equal(parcelDropsOut(p, { ...within, n: 5 }, false), true);
});
