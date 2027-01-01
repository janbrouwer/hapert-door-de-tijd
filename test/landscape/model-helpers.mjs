// Shared by the tests of the models from data/: the model with the name of the part on every face, and geometry on those faces.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { normal } from '../../src/landscape/normal.js';
import { inside } from '../../src/landscape/boundary.js';
import { placeDimensions } from '../../scripts/place-dimensions.mjs';

/** A place record with its shape as a model reads it. */
export function readPlace(id) {
  const place = parse(readFileSync(new URL(`../../data/places/${id}.yaml`, import.meta.url), 'utf8'));
  return { ...place, shape: placeDimensions(place.shape) };
}
export const readShape = (id) => readPlace(id).shape;
export const unitVector = (ring) => {
  const n = normal(ring);
  const l = Math.hypot(...n);
  return n.map((w) => w / l);
};

/** The faces of the model, back in u and v. Every part gets its name in `years`, so that the test knows which part a face belongs to. */
export function modelFaces(model, shape) {
  const marked = {
    ...shape,
    parts: Object.fromEntries(
      Object.entries(shape.parts).map(([part, d]) => [part, { ...d, years: { ...d.years, part } }]),
    ),
  };
  const { faces, evidence, years } = model(0, 0, marked);
  const g = (shape.facing * Math.PI) / 180;
  const toModel = ([x, y, z]) => [-x * Math.sin(g) - y * Math.cos(g), x * Math.cos(g) - y * Math.sin(g), z];
  return faces.map(([kind, ring], i) => {
    const points = ring.map(toModel);
    return { kind, points, n: unitVector(points), evidence: evidence[i], years: years[i], part: years[i].part };
  });
}

export const isInYears = (years, year) => (years?.from ?? -Infinity) <= year && year <= (years?.to ?? Infinity);
export const visibleIn =
  (faces) =>
  (year, level = 0) =>
    faces.filter((f) => isInYears(f.years, year) && f.evidence >= level);

export const inFace = (corners, [a, z]) => inside([[[...corners, corners[0]]]], a, z);
export const point = (a, b) => a.reduce((s, w, k) => s + w * b[k], 0);
/** The point p as [a, b] in the face f, seen along the axis f looks at most. */
const flat = (f, p) => {
  const axis = [0, 1, 2].reduce((m, i) => (Math.abs(f.n[i]) > Math.abs(f.n[m]) ? i : m), 0);
  return p.filter((_, k) => k !== axis);
};
const insidePoints = (f) => {
  const center = [0, 1, 2].map((k) => f.points.reduce((s, p) => s + p[k], 0) / f.points.length);
  return [center, ...f.points.map((p) => p.map((w, k) => center[k] + (w - center[k]) * 0.99))];
};
const inFrontBy = (m, p) => point(m.n, p) - point(m.n, m.points[0]);

/** Every window and every door lies on a wall that is at least as certain, and not behind another part. */
export function checkOpenings(list, parts, year, context = `${year}`) {
  const walls = list.filter((f) => ['dark-brick', 'red-brick', 'light-brick', 'brown-brick', 'wall'].includes(f.kind));
  for (const f of list.filter((o) => ['window-frame', 'glass', 'door'].includes(o.kind))) {
    const where = `${context}: ${f.part} ${f.kind} at ${f.points[0]}`;
    assert.ok(
      walls.some(
        (m) =>
          m.evidence >= f.evidence &&
          point(m.n, f.n) > 0.999 &&
          insidePoints(f).every(
            (p) =>
              inFrontBy(m, p) > 0.02 &&
              inFrontBy(m, p) < 0.061 &&
              inFace(
                m.points.map((q) => flat(m, q)),
                flat(m, p),
              ),
          ),
      ),
      where,
    );
    // No other part may stand half a meter straight ahead, also if that part cannot be seen now because of its certainty
    const others = Object.entries(parts).filter(
      ([part, d]) => d.outline && part !== (parts[f.part].attachedTo ?? f.part) && isInYears(d.years, year),
    );
    for (const p of insidePoints(f))
      for (const o of [0, 0.1, 0.3, 0.5]) {
        const q = p.map((w, k) => w + o * f.n[k]);
        for (const [part, d] of others)
          assert.ok(!(q[2] < [d.eaves].flat()[0] && inFace(d.outline, q)), `${where}: behind ${part}`);
      }
  }
}

/** No two faces that overlap each other in the same flat plane. sameSide: two walls back to back are never seen, those are allowed. */
export function checkOverlaps(list, year, { sameSide = false } = {}) {
  for (const [i, a] of list.entries())
    for (const b of list.slice(i + 1)) {
      if (
        (sameSide ? point(a.n, b.n) : Math.abs(point(a.n, b.n))) < 0.999 ||
        a.points.some((p) => Math.abs(inFrontBy(b, p)) > 0.01)
      )
        continue;
      // A grid over one face: no point may lie in the other one too
      const ring = a.points.map((p) => flat(a, p));
      const others = b.points.map((p) => flat(a, p));
      const [x, y] = [0, 1].map((k) => [Math.min(...ring.map((p) => p[k])), Math.max(...ring.map((p) => p[k]))]);
      for (let s = x[0] + 0.0137; s < x[1]; s += 0.05)
        for (let t = y[0] + 0.0171; t < y[1]; t += 0.05)
          assert.ok(
            !(inFace(ring, [s, t]) && inFace(others, [s, t])),
            `${year}: ${a.part} ${a.kind} and ${b.part} ${b.kind} coincide at ${s} ${t}`,
          );
    }
}
