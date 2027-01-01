// Faces and boxes for a model from data/, with the certainty of its part on every face.
import { CERTAINTY } from '../stories/claims.js';
import { normal } from './normal.js';

export const rectangle = (u0, u1, z0, z1) => [
  [u0, z0],
  [u1, z0],
  [u1, z1],
  [u0, z1],
];
/** Rectangle with an arch above it: from `springing` to `top`, a half circle by default. */
export function arch(um, width, bottom, springing, top = springing + width / 2) {
  const crown = Array.from({ length: 13 }, (_, i) => (i / 12) * Math.PI).map((t) => [
    um + (width / 2) * Math.cos(t),
    springing + (top - springing) * Math.sin(t),
  ]);
  return [[um - width / 2, bottom], [um + width / 2, bottom], ...crown];
}

/** world: from a point in the model to a point in the world. parts: from shape, for the certainty and the years. */
export function makeFaces(world, parts) {
  const faces = [];
  const evidence = [];
  const years = [];
  /** Turns the ring so that it runs counterclockwise seen from the side `outward`. holes: openings in the face. extra: years on top of those of the part. */
  function face(part, kind, ring, outward, holes = [], extra) {
    const n = normal(ring);
    const r = (n[0] * outward[0] + n[1] * outward[1] + n[2] * outward[2] < 0 ? [...ring].reverse() : ring).map(world);
    faces.push([kind, r, ...holes.map((hole) => hole.map(world))]);
    evidence.push(CERTAINTY[parts[part].certainty]);
    years.push(extra ? { ...parts[part].years, ...extra } : parts[part].years);
  }
  function box(part, kind, [x0, x1], [y0, y1], [z0, z1]) {
    for (const [X, side] of [
      [x0, -1],
      [x1, 1],
    ])
      face(
        part,
        kind,
        [
          [X, y0, z0],
          [X, y1, z0],
          [X, y1, z1],
          [X, y0, z1],
        ],
        [side, 0, 0],
      );
    for (const [Y, side] of [
      [y0, -1],
      [y1, 1],
    ])
      face(
        part,
        kind,
        [
          [x0, Y, z0],
          [x1, Y, z0],
          [x1, Y, z1],
          [x0, Y, z1],
        ],
        [0, side, 0],
      );
    for (const [Z, side] of [
      [z0, -1],
      [z1, 1],
    ])
      face(
        part,
        kind,
        [
          [x0, y0, Z],
          [x1, y0, Z],
          [x1, y1, Z],
          [x0, y1, Z],
        ],
        [0, 0, side],
      );
  }
  /** A flat side: middle [u, y] and the side n it looks at. draw(points [along, z], o meters in front, extra) */
  const sideFace =
    (part, [cu, cy], [nx, ny]) =>
    (kind, points, o, extra) =>
      face(
        part,
        kind,
        points.map(([a, z]) => [cu - a * ny + o * nx, cy + a * nx + o * ny, z]),
        [nx, ny, 0],
        [],
        extra,
      );
  return { faces, evidence, years, face, box, sideFace };
}
