// Checks the model of separate wings, first on made-up wings and then on the rectory with the sizes from data/.
// Limit 550 lines: one model; the tests on made-up wings share the wing builder and shapes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { wings } from '../../src/landscape/wings.js';
import {
  checkOpenings,
  checkOverlaps,
  unitVector,
  readShape,
  modelFaces,
  isInYears,
  visibleIn,
} from './model-helpers.mjs';

// facing 270: the front looks west, so that u and v equal x and y
const build = (parts) => wings(0, 0, { facing: 270, parts });
const wingOf = (more) => ({
  outline: [
    [0, 0],
    [10, 0],
    [10, 6],
    [0, 6],
  ],
  eaves: 4,
  certainty: 'certain',
  ...more,
});
const SHAPES = {
  flat: wingOf({
    outline: [
      [0, 0],
      [10, 0],
      [10, 6],
      [5, 8],
      [0, 6],
    ],
  }),
  gable: wingOf({
    ridge: 7,
    ridgeLine: [
      [0, 3],
      [10, 3],
    ],
  }),
  hip: wingOf({
    ridge: 7,
    ridgeLine: [
      [3, 3],
      [7, 3],
    ],
  }),
  'off center, two eaves': wingOf({
    eaves: [3, 5],
    ridge: 8,
    ridgeLine: [
      [0, 2],
      [7, 2],
    ],
  }),
};

test('flat, gable and hip close: no open edge above the walls', () => {
  for (const [name, d] of Object.entries(SHAPES)) {
    const edges = new Map();
    for (const [, ring] of build({ [name]: d }).faces)
      ring.forEach((p, i) => {
        const q = ring[(i + 1) % ring.length];
        if (p[2] === 0 && q[2] === 0) return;
        const key = [p, q]
          .map((w) => w.map((g) => g.toFixed(3)).join(' '))
          .sort()
          .join(' | ');
        edges.set(key, (edges.get(key) ?? 0) + 1);
      });
    assert.ok(edges.size > 8);
    assert.deepEqual(
      [...edges].filter(([, n]) => n !== 2),
      [],
      name,
    );
  }
});

test('every wall looks outward and stands on the ground', () => {
  for (const [name, d] of Object.entries(SHAPES)) {
    const { faces } = build({ [name]: d });
    const walls = faces.filter(([kind]) => kind === 'dark-brick');
    assert.equal(walls.length, d.outline.length, name);
    for (const [, ring] of walls) {
      const n = unitVector(ring);
      const mid = [0, 1].map((k) => ring.reduce((s, p) => s + p[k], 0) / ring.length);
      assert.ok((mid[0] - 5) * n[0] + (mid[1] - 3) * n[1] > 0, `${name}: wall looks inward`);
      assert.equal(Math.min(...ring.map((p) => p[2])), 0, name);
    }
    for (const [kind, ring] of faces)
      if (kind !== 'dark-brick') assert.ok(unitVector(ring)[2] > 0, `${name}: roof looks down`);
  }
});

test('a part with only windows gets the years of its wing', () => {
  const { years } = build({
    a: wingOf({ years: { to: 2020 } }),
    windows: { attachedTo: 'a', certainty: 'possible', years: { from: 1950 }, openings: [[0, 5, 1, 1, 2]] },
  });
  assert.equal(years.length, 7);
  assert.ok(years.every((j) => j?.to === 2020));
  assert.equal(years.at(-1).from, 1950);
});

test('a mistake in the sizes is refused, with the name of the part', () => {
  assert.throws(
    () =>
      build({
        skewed: {
          ...SHAPES.flat,
          ridge: 7,
          ridgeLine: [
            [0, 3],
            [10, 3],
          ],
        },
      }),
    /skewed/,
  );
  const error = {
    winding: { outline: [...SHAPES.gable.outline].reverse() },
    'ridge outside the wall': {
      ridgeLine: [
        [-1, 3],
        [10, 3],
      ],
    },
    'ridge across': {
      ridgeLine: [
        [5, 1],
        [5, 5],
      ],
    },
    'ridge the other way round': {
      ridgeLine: [
        [10, 3],
        [0, 3],
      ],
    },
    'ridge below the eaves': { ridge: 3 },
  };
  for (const [name, more] of Object.entries(error))
    assert.throws(() => build({ skewed: { ...SHAPES.gable, ...more } }), /skewed/, name);
  assert.throws(
    () => build({ a: SHAPES.gable, windows: { attachedTo: 'b', certainty: 'possible', openings: [[0, 1, 1, 1, 2]] } }),
    /windows/,
  );
  assert.throws(() => build({ a: { ...SHAPES.gable, openings: [[4, 1, 1, 1, 2]] } }), /part a/);
  assert.throws(
    () =>
      build({
        a: { ...SHAPES.gable, certainty: 'possible' },
        windows: { attachedTo: 'a', certainty: 'certain', openings: [[0, 1, 1, 1, 2]] },
      }),
    /windows/,
  );
  for (const years of [{ from: 1950 }, { to: 2022 }])
    assert.throws(
      () =>
        build({
          a: { ...SHAPES.gable, years: { from: 1960, to: 2020 } },
          windows: { attachedTo: 'a', certainty: 'possible', years, openings: [[0, 1, 1, 1, 2]] },
        }),
      /windows/,
    );
  // Side 0 is 10 meters long: both openings stick out 10 cm past it
  for (const along of [0.4, 9.6])
    assert.throws(() => build({ a: { ...SHAPES.gable, openings: [[0, along, 1, 1, 2]] } }), /part a/);
  // Bottom above top, or no width
  for (const size of [
    [1, 2, 1],
    [1, 1, 1],
    [0, 1, 2],
    [-1, 1, 2],
  ])
    assert.throws(() => build({ a: { ...SHAPES.gable, openings: [[0, 5, ...size]] } }), /part a/, `${size}`);
  assert.throws(() => build({ a: { ...SHAPES.gable, openings: [[0, 5, 1, 1, 2, 'wall']] } }), /part a/);
  assert.throws(
    () =>
      build({
        forgotten: wingOf({
          ridgeLine: [
            [0, 3],
            [10, 3],
          ],
        }),
      }),
    /forgotten/,
  );
});

test('whiteSides colors the named walls and roof the sloped roof faces', () => {
  const { faces } = build({ a: { ...SHAPES.gable, whiteSides: [2], roof: 'slate' } });
  const white = faces.filter(([kind]) => kind === 'wall');
  assert.equal(white.length, 1);
  assert.ok(white[0][1].every((p) => Math.abs(p[1] - 6) < 1e-9)); // side 2 runs at y 6
  assert.equal(faces.filter(([kind]) => kind === 'dark-brick').length, 3);
  assert.equal(faces.filter(([kind]) => kind === 'slate').length, 2);
  assert.ok(faces.every(([kind]) => kind !== 'roof'));
  for (const more of [{ whiteSides: [4] }, { whiteSides: 2 }, { roof: 'tiles' }])
    assert.throws(() => build({ skewed: { ...SHAPES.gable, ...more } }), /skewed/, JSON.stringify(more));
});

test('the wall has a kind of its own, and is white from the named year', () => {
  const house = {
    ...SHAPES.gable,
    wall: 'red-brick',
    whiteSides: [2],
    whiteFrom: 2000,
    years: { from: 1950, to: 2020 },
  };
  const { faces, years } = build({ a: house });
  for (const year of [1950, 1999, 2000, 2020]) {
    const walls = faces.filter(([kind], i) => ['red-brick', 'wall'].includes(kind) && isInYears(years[i], year));
    assert.equal(walls.length, 4, `${year}: one face per side`);
    const side2 = walls.filter(([, ring]) => ring.every((p) => Math.abs(p[1] - 6) < 1e-9)).map(([kind]) => kind);
    assert.deepEqual(side2, [year < 2000 ? 'red-brick' : 'wall'], `${year}`);
  }
  assert.ok(years.every((j) => (j?.from ?? 1950) >= 1950 && (j?.to ?? 2020) <= 2020));
  for (const more of [
    { whiteFrom: 1950 },
    { whiteFrom: 2021 },
    { whiteFrom: 'abc' },
    { whiteFrom: 2000.5 },
    { whiteSides: undefined },
    { wall: 'masonry' },
  ])
    assert.throws(() => build({ skewed: { ...house, ...more } }), /skewed/, JSON.stringify(more));
});

test('an opening lies on its wall and looks outward', () => {
  // Side 2 runs from [10, 6] to [0, 6]: 2 meters from the first corner is x = 8
  const { faces, evidence } = build({
    a: SHAPES.gable,
    windows: {
      attachedTo: 'a',
      certainty: 'possible',
      openings: [
        [2, 2, 1, 1, 2],
        [2, 6, 1, 0, 2],
      ],
    },
  });
  const [frame, pane, door] = faces.slice(-3);
  assert.deepEqual([frame[0], pane[0], door[0]], ['window-frame', 'glass', 'door']);
  assert.deepEqual(evidence.slice(-3), [1, 1, 1]);
  for (const [, ring] of [frame, pane, door]) assert.ok(Math.abs(unitVector(ring)[1] - 1) < 1e-9);
  assert.ok(frame[1].every((p) => Math.abs(p[1] - 6.03) < 1e-9 && p[0] >= 7.5 - 1e-9 && p[0] <= 8.5 + 1e-9));
});

test('glazing bars: narrow pane left, mirrored right, on a narrow window only the horizontal ones, and only from the named year', () => {
  // Side 0 runs from [0, 0] to [10, 0]: s is x. The window is 2 by 2 meters, from x 4 to 6
  const windowOf = (narrow) =>
    build({ a: { ...SHAPES.gable, glazingBarsFrom: 1980, openings: [[0, 5, 2, 1, 3, narrow]] } });
  /** The centers [x, z] of the glazing bars: what comes after the frame and the glass. */
  const centers = ({ faces }) =>
    faces.slice(faces.findIndex(([kind]) => kind === 'glass') + 1).map(([kind, ring]) => {
      assert.equal(kind, 'window-frame');
      assert.ok(
        unitVector(ring)[1] < -0.999 &&
          ring.every(
            (p) =>
              Math.abs(p[1] + 0.06) < 1e-9 &&
              p[0] >= 4.07 - 1e-9 &&
              p[0] <= 5.93 + 1e-9 &&
              p[2] >= 1.07 - 1e-9 &&
              p[2] <= 2.93 + 1e-9,
          ),
      );
      return [0, 2].map((k) => ring.reduce((s, p) => s + p[k], 0) / 4);
    });
  const horizontal = [
    [5, 1.43],
    [5, 2.61],
  ];
  const upright = (outer, mid) => [
    [outer, 1.23],
    [mid, 2.02],
    [outer, 2.79],
  ];
  const nearAll = (a, b) => {
    assert.equal(a.length, b.length);
    a.forEach((p, i) => p.forEach((w, k) => assert.ok(Math.abs(w - b[i][k]) < 0.011, `${a} is not ${b}`)));
  };
  nearAll(centers(windowOf('left')), [...horizontal, ...upright(5.22, 4.74)]);
  nearAll(centers(windowOf('right')), [...horizontal, ...upright(4.78, 5.26)]);
  nearAll(centers(windowOf('center')), horizontal);
  const { years } = windowOf('left');
  assert.deepEqual(years.slice(-5), Array(5).fill({ from: 1980 }));
  assert.ok(years.slice(0, -5).every((j) => j?.from === undefined));
  const house = { ...SHAPES.gable, years: { from: 1950, to: 2000 }, openings: [[0, 5, 2, 1, 3, 'left']] };
  for (const glazingBarsFrom of [undefined, 'abc', 1980.5, 1949, 2001])
    assert.throws(
      () => build({ skewed: { ...house, glazingBarsFrom } }),
      /skewed.*glazingBarsFrom/,
      `${glazingBarsFrom}`,
    );
  assert.throws(
    () => build({ skewed: { ...house, glazingBarsFrom: 1980, openings: [[0, 5, 2, 1, 3]] } }),
    /skewed.*glazingBarsFrom/,
  );
});

test('flat shapes lie flat on their wall, each one layer further forward, and look outward', () => {
  const points = [
    [1, 1],
    [2, 1],
    [1.5, 2],
  ];
  const { faces } = build({
    a: {
      ...SHAPES.gable,
      flatShapes: [
        [0, 'stone', points],
        [0, 'reveal', points],
        [0, 'cornice', points],
      ],
    },
  });
  const flat = faces.slice(-3);
  assert.deepEqual(
    flat.map(([kind]) => kind),
    ['stone', 'reveal', 'cornice'],
  );
  flat.forEach(([, ring], i) =>
    assert.ok(
      unitVector(ring)[1] < -0.999 &&
        ring.every((p) => Math.abs(p[1] + 0.03 + 0.015 * i) < 1e-9 && p[0] >= 1 - 1e-9 && p[0] <= 2 + 1e-9),
      `shape ${i}`,
    ),
  );
  for (const shape of [
    [4, 'stone', points],
    [0, 'wall', points],
    [0, 'stone', points.slice(1)],
    [
      0,
      'stone',
      [
        [-0.1, 1],
        [2, 1],
        [1, 2],
      ],
    ],
    [
      0,
      'stone',
      [
        [1, 1],
        [10.1, 1],
        [1, 2],
      ],
    ],
    [0, 'stone', [[1], [2, 1], [1, 2]]],
  ])
    assert.throws(
      () => build({ skewed: { ...SHAPES.gable, flatShapes: [shape] } }),
      /skewed.*flat shape/,
      JSON.stringify(shape),
    );
});

/** The sloped roof faces of a wing, in the order in which they are drawn. */
const roofFaces = (d) =>
  build({ a: d })
    .faces.filter(([kind]) => kind === 'roof')
    .map(([, ring]) => ring);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

test('with overhang the roof faces run on past the walls, along their own slope', () => {
  // Ridge at 7, 2 meters from side 0 and 4 meters from side 2: the eaves 3 and 5 give slopes of 2 and 0.5
  const house = {
    ...SHAPES['off center, two eaves'],
    ridge: 7,
    ridgeLine: [
      [0, 2],
      [10, 2],
    ],
    overhang: [0.5, 0.3, 0.4, 0.2],
  };
  const roofs = roofFaces(house);
  assert.equal(roofs.length, 2);
  const expected = [
    // [u, v, z]
    [
      [-0.2, -0.5, 2],
      [10.3, -0.5, 2],
      [10.3, 2, 7],
      [-0.2, 2, 7],
    ],
    [
      [10.3, 6.4, 4.8],
      [-0.2, 6.4, 4.8],
      [-0.2, 2, 7],
      [10.3, 2, 7],
    ],
  ];
  roofs.forEach((ring, i) => {
    assert.equal(ring.length, 4);
    ring.forEach((p, j) => p.forEach((w, k) => near(w, expected[i][j][k])));
  });
  // The walls and the eaves on the wall stay as measured
  assert.deepEqual(
    build({ a: house }).faces.filter(([kind]) => kind !== 'roof'),
    build({ a: { ...house, overhang: undefined } }).faces.filter(([kind]) => kind !== 'roof'),
  );
});

test('a roof face with overhang stays flat, also with a gable that stands at an angle', () => {
  const house = {
    ...SHAPES.gable,
    outline: [
      [0, 0],
      [10, 0],
      [11, 6],
      [0, 6],
    ],
    ridgeLine: [
      [0, 3],
      [10.5, 3],
    ],
    overhang: [0.4, 0.4, 0.4, 0.4],
  };
  for (const ring of roofFaces(house)) {
    const n = unitVector(ring);
    for (const p of ring)
      near(
        n.reduce((s, w, k) => s + w * (p[k] - ring[0][k]), 0),
        0,
      );
  }
});

test('overhang is refused if a sloped end does not fit, on a flat roof and if it is not four numbers of 0 or more', () => {
  assert.throws(() => build({ skewed: { ...SHAPES.hip, overhang: [0, 0.4, 0, 0] } }), /skewed.*overhang/);
  assert.throws(() => build({ skewed: { ...SHAPES.hip, overhang: [0, 0, 0, 0.4] } }), /skewed.*overhang/);
  assert.throws(() => build({ skewed: { ...SHAPES.flat, overhang: [0.4, 0.4, 0.4, 0.4] } }), /skewed.*overhang/);
  assert.throws(() => build({ skewed: { ...SHAPES.hip, overhang: [0.4, 0, 0.2, 0] } }), /skewed.*overhang/); // otherwise there is a hole in the corners
  for (const overhang of [0.4, [0.4, 0.4, 0.4], [0.4, 0.4, -0.1, 0.4], [0.4, 0.4, '0.4', 0.4]])
    assert.throws(() => build({ skewed: { ...SHAPES.gable, overhang } }), /skewed.*overhang/, JSON.stringify(overhang));
});

test('at a sloped end the roof edge runs on at the same height all around', () => {
  // Slope 1 on all sides: 0.5 meters outward is 0.5 meters lower
  const roofs = roofFaces({ ...SHAPES.hip, overhang: [0.5, 0, 0.5, 0] });
  assert.equal(roofs.length, 4);
  const low = roofs.flat().filter((p) => p[2] < 7);
  for (const p of low) {
    near(p[2], 3.5);
    assert.ok(
      [-0.5, 10.5].some((x) => Math.abs(p[0] - x) < 1e-9) && [-0.5, 6.5].some((y) => Math.abs(p[1] - y) < 1e-9),
      `${p}`,
    );
  }
  assert.equal(new Set(low.map((p) => p.map((w) => w.toFixed(3)).join())).size, 4);
});

test('a raisedGable follows its edge, is closed and replaces the gable end', () => {
  const edge = [
    [0, 5],
    [2, 5.2],
    [3, 8],
    [4, 5.2],
    [6, 5],
  ];
  const house = { ...SHAPES.gable, raisedGable: { sideNumber: 3, edge, thickness: 0.3 } };
  const { faces } = build({ a: house });
  const frontFaces = faces.filter(([, ring]) => ring.every((p) => Math.abs(p[0]) < 1e-9)).map(([, ring]) => ring);
  assert.equal(frontFaces.length, 1);
  assert.ok(unitVector(frontFaces[0])[0] < -0.999);
  for (const [kind, ring] of faces) if (kind === 'roof') near(Math.min(...ring.map((p) => p[0])), 0.3); // the roof starts behind the raisedGable
  for (const [s, z] of edge)
    assert.ok(
      frontFaces[0].some((p) => Math.abs(p[1] - (6 - s)) < 1e-9 && Math.abs(p[2] - z) < 1e-9),
      `${s} ${z}`,
    );
  // Six pieces of edge; what does not stand, looks up
  const onTop = faces.filter(
    ([kind, ring]) => kind === 'dark-brick' && Math.min(...ring.map((p) => p[2])) >= 4 && ring.length === 4,
  );
  assert.equal(onTop.length, 6);
  assert.ok(onTop.every(([, ring]) => unitVector(ring)[2] > -1e-9));
  for (const raisedGable of [
    { sideNumber: 3, edge, thickness: 0 },
    { sideNumber: 3, edge: edge.slice(1), thickness: 0.3 },
    { sideNumber: 3, edge: [...edge].reverse(), thickness: 0.3 },
    { sideNumber: 0, edge, thickness: 0.3 },
    { edge, thickness: 0.3 },
    { sideNumber: 3, edge: edge.map(([s]) => [s]), thickness: 0.3 },
    { sideNumber: 3, edge: edge.map(([s, z]) => [s, z - 2]), thickness: 0.3 },
  ])
    assert.throws(() => build({ skewed: { ...SHAPES.gable, raisedGable } }), /skewed.*raisedGable/);
  assert.throws(() => build({ skewed: { ...house, overhang: [0, 0, 0, 0.3] } }), /skewed.*raisedGable/);
  for (const shape of ['hip', 'flat'])
    assert.throws(
      () => build({ skewed: { ...SHAPES[shape], raisedGable: { ...house.raisedGable } } }),
      /skewed.*raisedGable/,
      shape,
    );
});

// The rectory
const shape = readShape('pastorie-kerkstraat-1');
const O = shape.parts;
const faces = modelFaces(wings, shape);
const visible = visibleIn(faces);

test('no window or door of the rectory sticks out of its wall, is more certain than the wall or sits behind another part', () => {
  for (const year of [1930, 2021])
    for (const level of [0, 1, 2]) checkOpenings(visible(year, level), O, year, `${year}, level ${level}`);
});

test('in the rectory no two faces coincide', () => {
  for (const year of [2019, 2021]) checkOverlaps(visible(year), year);
});
