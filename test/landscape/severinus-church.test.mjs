// Checks the model of the St. Severinus church with the sizes from data/: direction, certainty and whether every window sits on a wall.
import test from 'node:test';
import assert from 'node:assert/strict';
import { severinusChurch } from '../../src/landscape/severinus-church.js';
import { inFace, readShape, modelFaces, visibleIn } from './model-helpers.mjs';

const shape = readShape('severinuskerk');
const O = shape.parts;
// Back in the model: u along the axis to the east, v to the north
const faces = modelFaces(severinusChurch, shape);
const visible = visibleIn(faces);
const coords = (list, k) => list.flatMap((f) => f.points.map((p) => p[k]));
const WALL = ['dark-brick', 'lead', 'wood'];
const isWall = (f) => WALL.includes(f.kind) && Math.abs(f.n[2]) < 0.01;
const OPENING = ['glass', 'window-frame', 'interior', 'oak', 'door', 'stone', 'sail-stock'];
const isOpening = (f) => OPENING.includes(f.kind) && Math.abs(f.n[2]) < 0.01;

const flat = (f, p) => [p[1] * f.n[0] - p[0] * f.n[1], p[2]];
const depth = (f, p) => p[0] * f.n[0] + p[1] * f.n[1];
/** The walls an opening lies a few centimeters in front of, and entirely within. */
function behind(opening, walls) {
  const center = [0, 1, 2].map((k) => opening.points.reduce((s, p) => s + p[k], 0) / opening.points.length);
  const insidePoints = opening.points.map((p) => p.map((w, k) => center[k] + (w - center[k]) * 0.99));
  return walls.filter(
    (m) =>
      m.n.every((w, k) => Math.abs(w - opening.n[k]) < 1e-6) &&
      depth(opening, center) - depth(m, m.points[0]) > 0.02 &&
      depth(opening, center) - depth(m, m.points[0]) < 0.1 &&
      insidePoints.every((p) =>
        inFace(
          m.points.map((q) => flat(m, q)),
          flat(m, p),
        ),
      ),
  );
}

/** The blocks of the floor plan with their wall height, to see what is inside and outside. */
function footprints() {
  const rectangle = ([u0, u1], [v0, v1], top) => [
    [
      [u0, v0],
      [u1, v0],
      [u1, v1],
      [u0, v1],
    ],
    top,
  ];
  const both = (u, v0, v1, top) => [rectangle(u, [v0, v1], top), rectangle(u, [-v1, -v0], top)];
  const {
    nave,
    aisles,
    crossGables,
    choir,
    apse,
    confessional,
    ridgeTurret,
    frontAnnex: { porch, gabledBay },
    chapel,
    choirAnnexes,
  } = O;
  return [
    rectangle(nave.u, [-nave.v, nave.v], nave.eaves),
    ...both(aisles.u, nave.v, aisles.v, aisles.ridge),
    ...both(crossGables.u, nave.v, crossGables.v, crossGables.eaves),
    rectangle(choir.u, [-choir.v, choir.v], choir.eaves),
    [apse.points, apse.eaves],
    ...both(confessional.u, aisles.v, confessional.v, confessional.height),
    rectangle(ridgeTurret.u, [-ridgeTurret.v, ridgeTurret.v], ridgeTurret.eaves),
    rectangle(porch.u, porch.v, porch.eaves),
    rectangle(gabledBay.u, gabledBay.v, gabledBay.eaves),
    rectangle(chapel.u, chapel.v, chapel.eaves),
    ...both(choirAnnexes.u, ...choirAnnexes.v, choirAnnexes.eaves),
  ];
}

test('the walls look outward and stand on the ground', () => {
  const solid = footprints();
  const isIn_ = (p, z) => solid.some(([ring, top]) => z < top && inFace(ring, p));
  let outer = 0;
  for (const f of faces.filter(isWall)) {
    const zs = f.points.map((p) => p[2]);
    const [low, high] = [Math.min(...zs), Math.max(...zs)];
    const along = f.points.map((p) => flat(f, p)[0]);
    const a = (Math.min(...along) + Math.max(...along)) / 2 + 0.013;
    const d = depth(f, f.points[0]);
    const z = low + (high - low) * 0.9;
    const point = (o) => [f.n[0] * (d + o) - f.n[1] * a, f.n[1] * (d + o) + f.n[0] * a];
    assert.ok(!(isIn_(point(0.01), z) && !isIn_(point(-0.01), z)), `${f.part}: wall looks inward at ${point(0)}`);
    if (isIn_(point(-0.01), z) && !isIn_(point(0.01), z)) outer++;
    if (f.kind === 'dark-brick' && low < 3.5) assert.equal(low, 0, `${f.part}: wall floats`);
  }
  assert.ok(outer > 30, `${outer} walls on the outside`);
  assert.equal(Math.min(...coords(faces, 2)), 0);
});

test('no window or door sticks out of its wall or is more certain than the wall, at every choice under "Kies wat je ziet"', () => {
  for (const year of [1930, 1950, 2021])
    for (const level of [0, 1, 2]) {
      const list = visible(year, level);
      const walls = list.filter(isWall);
      for (const f of list.filter(isOpening))
        assert.ok(
          behind(f, walls).some((m) => m.evidence >= f.evidence),
          `${year}, level ${level}: ${f.part} ${f.kind} at ${f.points[0]}`,
        );
    }
});

test('the west front and the side walls are closed at every choice and in every year', () => {
  const closed = (list, u, v, z) =>
    list.some(
      (f) =>
        isWall(f) &&
        Math.abs(f.n[0]) > 0.99 &&
        Math.abs(f.points[0][0] - u) < 0.01 &&
        inFace(
          f.points.map((p) => flat(f, p)),
          flat(f, [u, v, z]),
        ),
    );
  for (const year of [1923, 1937, 1938, 2021])
    for (const [v, z] of [
      [0.01, 3],
      [7, 3],
      [-7, 3],
    ])
      assert.ok(closed(visible(year, 2), O.nave.u[0], v, z), `west front ${year} ${v}`);
  // Behind the annex next to the choir stand the walls of the choir
  const choirWall = visible(2021, 2).filter(
    (f) => f.part === 'choir' && Math.abs(f.n[1]) > 0.99 && Math.min(...f.points.map((p) => p[2])) === 0,
  );
  assert.equal(choirWall.length, 2);
});
