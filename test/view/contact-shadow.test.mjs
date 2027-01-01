// Checks around which buildings a cell draws a contact shadow, and from which segments.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lines, footprints } from '../../src/view/contact-shadow.js';

const building = (x, y, extra = {}) => ({
  x,
  y,
  from: 1900,
  to: Infinity,
  faces: [
    [
      'wall',
      [
        [x, y, 0],
        [x + 10, y, 0],
        [x + 10, y, 3],
      ],
    ],
    [
      'roof',
      [
        [x - 5, y - 5, 3],
        [x + 5, y - 5, 3],
        [x + 5, y + 5, 3],
        [x - 5, y + 5, 3],
      ],
    ],
  ],
  ...extra,
});

test('footprints: also a building of the neighbour cell whose shadow falls over the edge', () => {
  const within = building(50, 50);
  const overEdge = building(106, 50);
  const far = building(120, 50);
  assert.deepEqual(footprints([within, overEdge, far], 0, 0, 100), [within, overEdge]);
});

test('footprints: in coarse cells the shadow cannot be seen, so no buildings', () => {
  assert.deepEqual(footprints([building(50, 50)], 0, 0, 3200), []);
});

test('lines: the roof edges in meters from the cell, each with the years of the building', () => {
  const { line, period } = lines(footprints([building(120, 220)], 100, 200, 100), 100, 200);
  assert.deepEqual(line, [15, 15, 25, 15, 25, 15, 25, 25, 25, 25, 15, 25, 15, 25, 15, 15]);
  assert.deepEqual(period.slice(0, 2), [1900, 1e7]);
  assert.equal(period.length, 8);
});

test('footprints: a roof face that is less than probable casts no shadow', () => {
  const roof = (x) => [
    'roof',
    [
      [x, 0, 3],
      [x + 5, 0, 3],
      [x + 5, 5, 3],
    ],
  ];
  const [model] = footprints(
    [building(0, 0, { faces: [roof(10), roof(20), roof(30)], evidence: [3, 2, 1] })],
    0,
    0,
    100,
  );
  assert.deepEqual(
    model.footprint.rings.map((ring) => ring[0][0]),
    [10, 20],
  );
});

test('footprints: a slate roof casts a shadow too', () => {
  const [model] = footprints(
    [
      building(0, 0, {
        faces: [
          [
            'slate',
            [
              [10, 0, 3],
              [15, 0, 3],
              [15, 5, 3],
            ],
          ],
        ],
        evidence: [3],
      }),
    ],
    0,
    0,
    100,
  );
  assert.deepEqual(
    model.footprint.rings.map((ring) => ring[0][0]),
    [10],
  );
});

test('footprints: a flat cement roof casts a shadow, an upright cement face does not', () => {
  const flat = [
    'cement',
    [
      [10, 0, 3],
      [15, 0, 3],
      [15, 5, 3],
    ],
  ];
  const upright = [
    'cement',
    [
      [20, 0, 0],
      [25, 0, 0],
      [25, 0, 3],
    ],
  ];
  const [model] = footprints([building(0, 0, { faces: [flat, upright], evidence: [2, 2] })], 0, 0, 100);
  assert.deepEqual(
    model.footprint.rings.map((ring) => ring[0][0]),
    [10],
  );
});
