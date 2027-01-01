// Checks which faces of the register stay next to a model of our own, also on the real church and rectory.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { selectRegister, withRegister } from '../../src/landscape/register.js';
import { inside } from '../../src/landscape/boundary.js';
import { severinusChurch } from '../../src/landscape/severinus-church.js';
import { wings } from '../../src/landscape/wings.js';
import { readShape, modelFaces, isInYears, visibleIn } from './model-helpers.mjs';

const read = (path) => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8'));
const outline = [
  [0, 0],
  [10, 0],
  [10, 10],
  [0, 10],
];
const smallFace = (kind, x, y) => [
  kind,
  [
    [x - 1, y, 0],
    [x + 1, y, 0],
    [x + 1, y, 3],
    [x - 1, y, 3],
  ],
];

test('a face within the outline is dropped, outside it stays', () => {
  const [within, outer, second] = [smallFace('wall', 5, 5), smallFace('roof', 15, 5), smallFace('wall', 25, 5)];
  assert.deepEqual(selectRegister([within, outer, second], { from: 2022, without: [outline] }).faces, [outer, second]);
  assert.deepEqual(
    selectRegister([within, outer, second], { from: 2022, without: [outline, outline.map(([x, y]) => [x + 20, y])] })
      .faces,
    [outer],
  );
});

test('a wall on the boundary belongs to the side of its middle', () => {
  // Many points on one side do not count: the middle is that of the bounding rectangle of the ring
  const wall = (x0, x1) => [
    'wall',
    [
      [x0, 5, 0],
      [x1, 5, 0],
      [x1, 5, 3],
      [x1, 5, 2],
      [x1, 5, 1],
    ],
  ];
  const [mostlyInside, mostlyOutside] = [wall(7, 12), wall(8, 13)];
  assert.deepEqual(selectRegister([mostlyInside, mostlyOutside], { from: 2022, without: [outline] }).faces, [
    mostlyOutside,
  ]);
});

test('after the faces of the model comes the register, as an ordinary building and with years, given in RD', () => {
  const [own, gone, stays] = [smallFace('wall', 0, 0), smallFace('wall', 5, 5), smallFace('roof', 15, 5)];
  const register = { from: 2022, without: [outline.map(([x, y]) => [x + 1000, y + 2000])] };
  const result = withRegister({ faces: [own, own], evidence: [1] }, [gone, stays], register, [1000, 2000]);
  assert.deepEqual(result.faces, [own, own, stays]);
  assert.deepEqual(result.evidence, [1, undefined, null]); // null: an ordinary building, which colors as certain in the certainty view
  assert.deepEqual(result.years, [undefined, undefined, { from: 2022 }]);
});

const outlinesOf = (key) =>
  parse(readFileSync(new URL(`../../data/places/${key}.yaml`, import.meta.url), 'utf8')).shape.register.without;
const OUTLINES = {
  1728100000000453: outlinesOf('severinuskerk'),
  1728100000001394: outlinesOf('pastorie-kerkstraat-1'),
};
const core = (faces, rings, origin) =>
  selectRegister(faces, { from: 2022, without: rings.map((ring) => ring.map((p) => p.map((w, i) => w - origin[i]))) })
    .faces;

test('church and rectory of today: what stays is lower than the nave and rectory roof, and the new build next to the church is still there', () => {
  const { origin } = read('public/landscape/meta.json');
  const buildings = read('public/landscape/buildings.json');
  const roofs = Object.fromEntries(
    Object.entries(OUTLINES).map(([id, rings]) => {
      const { faces } = buildings.find((p) => p.id === id);
      const kept = core(faces, rings, origin);
      for (const i of rings.keys())
        assert.ok(
          core(faces, rings.toSpliced(i, 1), origin).length > kept.length,
          `${id}: outline ${i} removes nothing`,
        );
      const points = kept.filter(([s]) => s === 'roof').flatMap(([, edge]) => edge);
      assert.ok(Math.max(...points.map((p) => p[2])) <= 11.6, `${id}: a roof of nave or rectory was left standing`);
      return [id, points.map((p) => p[0] + origin[0])];
    }),
  );
  const church = roofs['1728100000000453'];
  assert.ok(Math.min(...church) <= 145627 && Math.max(...church) >= 145707);
});

test('at the east end of both aisles the walls of the new build are still there, otherwise you look inside', () => {
  // u and v in meters from shape.anchor, axis 8.03 degrees: the middle of every wall
  const a = (8.03 * Math.PI) / 180;
  const { origin } = read('public/landscape/meta.json');
  const { faces } = read('public/landscape/buildings.json').find((p) => p.id === '1728100000000453');
  const kept = core(faces, OUTLINES['1728100000000453'], origin);
  for (const [u, v] of [
    [33.27, 8.25],
    [33.01, -9.14],
    [33.27, -9.79],
    [32.69, -8.06],
  ]) {
    const position = [
      145595.5 + u * Math.cos(a) - v * Math.sin(a) - origin[0],
      375712 + u * Math.sin(a) + v * Math.cos(a) - origin[1],
    ];
    assert.ok(
      kept.some(
        ([kind, edge]) =>
          kind === 'wall' &&
          [0, 1].every(
            (axis) =>
              Math.abs(
                (Math.min(...edge.map((p) => p[axis])) + Math.max(...edge.map((p) => p[axis]))) / 2 - position[axis],
              ) < 0.1,
          ),
      ),
      `${u} ${v}`,
    );
  }
});

/** The model from data/ at its place in the viewer, followed by what stays of the register. */
function inViewer(model, id) {
  const shape = readShape(id);
  const { origin } = read('public/landscape/meta.json');
  const { bag } = parse(readFileSync(new URL(`../../data/places/${id}.yaml`, import.meta.url), 'utf8'));
  const own = model(...shape.anchor.map((w, i) => w - origin[i]), shape);
  return withRegister(
    own,
    read('public/landscape/buildings.json').find((p) => p.id === bag).faces,
    shape.register,
    origin,
  );
}

test('in 2022 there is no hole in the roof of church, choir, apse and rectory, nor right around it', () => {
  const shape = readShape('severinuskerk');
  const { origin } = read('public/landscape/meta.json');
  const g = (shape.facing * Math.PI) / 180;
  const toModel = ([x, y]) => {
    const [dx, dy] = [x + origin[0] - shape.anchor[0], y + origin[1] - shape.anchor[1]];
    return [-dx * Math.sin(g) - dy * Math.cos(g), dx * Math.cos(g) - dy * Math.sin(g)];
  };
  const roofs = [inViewer(severinusChurch, 'severinuskerk'), inViewer(wings, 'pastorie-kerkstraat-1')].flatMap(
    ({ faces, years }) =>
      faces
        .filter(([kind], i) => ['roof', 'roofing-felt', 'slate'].includes(kind) && isInYears(years[i], 2022))
        .map(([, ...rings]) => {
          const face = rings.map((ring) => ring.map(toModel));
          const [u, v] = [0, 1].map((k) => face[0].map((p) => p[k]));
          return {
            face: [face.map((r) => [...r, r[0]])],
            u: [Math.min(...u), Math.max(...u)],
            v: [Math.min(...v), Math.max(...v)],
          };
        }),
  );
  const underRoof = (a, b) =>
    roofs.some(({ face, u, v }) => a >= u[0] && a <= u[1] && b >= v[0] && b <= v[1] && inside(face, a, b));
  // A grid amply around church and rectory. What you reach from the edge is outside, the rest without a roof is a hole
  const STEP = 0.2;
  const [now, nv] = [300, 290]; // u -5 to 55, v -16 to 42
  const position = (i, j) => [-4.987 + i * STEP, -15.983 + j * STEP];
  const open = new Set();
  for (let i = 0; i < now; i++) for (let j = 0; j < nv; j++) if (!underRoof(...position(i, j))) open.add(i * nv + j);
  const queue = [...open].filter((n) => n < nv || n >= (now - 1) * nv || n % nv === 0 || n % nv === nv - 1);
  for (const n of queue) open.delete(n);
  for (const n of queue) for (const m of [n - nv, n + nv, n - 1, n + 1]) if (open.delete(m)) queue.push(m);
  const holes = [...open]
    .map((n) => position(Math.floor(n / nv), n % nv))
    .filter(([u, v]) => !(u > 14 && u < 33.4 && v > 8.5 && v < 9)) // we leave the gap along the north aisle as it is
    .map((p) => p.map((w) => w.toFixed(1)).join(' '));
  assert.deepEqual(holes, []);
});

test('of the new build nothing stands before 2022: in 2021 and 2022 these parts of church, rectory and school are there', () => {
  const missing = (model, id, year) => {
    const faces = modelFaces(model, readShape(id));
    const present = new Set(visibleIn(faces)(year).map((f) => f.part));
    return [...new Set(faces.map((f) => f.part))].filter((part) => !present.has(part)).sort();
  };
  assert.deepEqual(
    [2021, 2022].map((year) => missing(severinusChurch, 'severinuskerk', year)),
    [
      ['adjoiningRoof', 'choirAnnexWindows', 'choirAnnexes', 'northChoirAnnexWindows', 'oldFront'],
      ['choirAnnexWindows', 'choirAnnexes', 'northChoirAnnexWindows', 'oldFront'],
    ],
  );
  assert.deepEqual(
    [2021, 2022].map((year) => missing(wings, 'pastorie-kerkstraat-1', year)),
    [
      ['adjoiningRoof', 'connectingCorridor', 'oldOutbuilding', 'outbuildingWindows'],
      ['connectingCorridor', 'oldOutbuilding', 'outbuildingWindows'],
    ],
  );
  assert.deepEqual(
    [2021, 2022].map((year) => missing(wings, 'marnixschool', year)),
    [['gym'], ['gym']],
  );
  for (const [model, id] of [
    [severinusChurch, 'severinuskerk'],
    [wings, 'pastorie-kerkstraat-1'],
  ]) {
    const { evidence, years } = inViewer(model, id);
    const newBuild = (year) => years.some((j, i) => evidence[i] === null && isInYears(j, year));
    assert.deepEqual([newBuild(2021), newBuild(2022)], [false, true], id);
  }
});
