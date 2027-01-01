// Checks the dash pattern of the boundary lines.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dash } from '../../src/landscape/boundary.js';

const length = (line) => line.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - line[i][0], p[1] - line[i][1]), 0);
const corner = [
  [0, 0],
  [10, 0],
  [10, 10],
]; // 20 m with a right angle

test('dash: the pattern continues round a corner', () => {
  assert.deepEqual(dash(corner, [6, 2]), [
    [
      [0, 0],
      [6, 0],
    ],
    [
      [8, 0],
      [10, 0],
      [10, 4],
    ],
    [
      [10, 6],
      [10, 10],
    ],
  ]);
});

test('dash: the total length is right, also with many short segments', () => {
  const grainy = Array.from({ length: 201 }, (_, i) => [i * 0.1, 0]); // 20 m in steps of 10 cm
  for (const line of [
    grainy,
    [
      [0, 0],
      [0, 0],
      [20, 0],
    ],
  ]) {
    assert.ok(Math.abs(dash(line, [3, 2]).reduce((sum, s) => sum + length(s), 0) - 12) < 1e-9);
  }
});

test('dash: dash-dot alternates long and short', () => {
  assert.deepEqual(
    dash(
      [
        [0, 0],
        [14, 0],
      ],
      [4, 1, 1, 1],
    ).map((s) => Math.round(length(s))),
    [4, 1, 4, 1],
  );
});
