// Makes the faces of the mill of Hapert from the sizes in data/, per era, with how certain each face is and in which years you see it.
//
// Works in meters. X runs to the right for someone standing in front of the sails, Y from the front to the back, Z up.
// The axis of the mill is X = 0, Y = 0. In the data "distance to the axis" (u) is forward, so Y = -u.
import { makeFaces } from './faces.js';

const SIDES = 24;
const BEAM = 0.3; // thickness of the tail beam and the cross beams
const BRACE = 0.2; // thickness of the slanted beams
const degrees = (angle) => (angle * Math.PI) / 180;
const point = (u, w, z) => [w, -u, z]; // forward, sideways, up
const plus = (...points) => points[0].map((_, i) => points.reduce((s, p) => s + p[i], 0));
const times = (p, f) => p.map((v) => v * f);
const cross = ([a, b, c], [d, e, f]) => [b * f - c * e, c * d - a * f, a * e - b * d];
const unit = (p) => times(p, 1 / Math.hypot(...p));

/** x, y: the axis of the mill. The z of the faces is in meters above the ground. */
export function mill(x, y, shape) {
  const { facing, wall, cap, tail, sails, doors, windows, holes, parts } = shape;
  const [right, inward] = [facing - 90, facing + 180].map((angle) => [
    Math.sin(degrees(angle)),
    Math.cos(degrees(angle)),
  ]);
  const world = ([X, Y, Z]) => [...[x, y].map((v, i) => v + X * right[i] + Y * inward[i]), Z];
  const { faces, evidence, years, face, box } = makeFaces(world, parts);

  // Direction of an angle in degrees, clockwise from the front
  const direction = (angle) => point(Math.cos(degrees(angle)), -Math.sin(degrees(angle)), 0);
  const radiusAt = (Z) => wall.foot - wall.taper * Z;
  const ringFaces = (part, kind, z0, z1, proud) => {
    for (let i = 0; i < SIDES; i++) {
      const [a, b] = [i, i + 1].map((k) => direction((k * 360) / SIDES));
      const up = (r, Z) => plus(times(r, radiusAt(Z) + proud), [0, 0, Z]);
      face(part, kind, [up(a, z0), up(b, z0), up(b, z1), up(a, z1)], plus(a, b, [0, 0, 2 * wall.taper]));
    }
  };

  // Body
  ringFaces('darkWall', 'dark-brick', 0, wall.top, 0);
  ringFaces('lightWall', 'light-pointed-brick', 0, wall.top, 0);
  ringFaces('collar', 'brick', wall.top - parts.collar.height, wall.top, 0.03);

  /** A flat face against the wall in compass bearing `toward`. points: [sideways, height], o: meters in front of the wall. */
  const onWall = (part, kind, toward, points, o) => {
    const n = direction(toward - facing);
    const across = direction(toward - facing - 90);
    face(
      part,
      kind,
      points.map(([s, Z]) => plus(times(n, radiusAt(Z) + o), times(across, s), [0, 0, Z])),
      n,
    );
  };
  const rectangle = (s0, s1, z0, z1) => [
    [s0, z0],
    [s1, z0],
    [s1, z1],
    [s0, z1],
  ];
  /** An opening with a segmental top: `rise` higher in the middle than at the sides. */
  const segmental = (width, bottom, upper, rise) => [
    [-width / 2, bottom],
    [width / 2, bottom],
    ...[1, 0.5, 0, -0.5, -1].map((f) => [(f * width) / 2, upper - rise * f * f]),
  ];
  for (const [toward, width, bottom, upper] of windows) {
    // The hole in the wall, with the white window frame and six small panes in it
    onWall('openings', 'dark-brick', toward, segmental(width, bottom, upper, 0.1), 0.02);
    onWall('openings', 'window-frame', toward, segmental(width - 0.08, bottom + 0.02, upper - 0.04, 0.09), 0.04);
    const [halfWidth, paneHeight] = [width / 2 - 0.13, (upper - bottom - 0.31) / 3];
    for (const row of [0, 1, 2]) {
      const z = bottom + 0.11 + row * paneHeight;
      for (const [s0, s1] of [
        [-halfWidth, -0.02],
        [0.02, halfWidth],
      ])
        onWall('openings', 'glass', toward, rectangle(s0, s1, z, z + paneHeight - 0.035), 0.06);
    }
  }
  const [first, count, height] = holes;
  const [holeWidth, holeHeight] = parts.openings.size;
  for (let i = 0; i < count; i++)
    onWall(
      'openings',
      'sail-stock',
      first + (i * 360) / count,
      rectangle(-holeWidth / 2, holeWidth / 2, height - holeHeight / 2, height + holeHeight / 2),
      0.05,
    );
  for (const [part, kind] of [
    ['woodenDoors', 'wood'],
    ['greenDoors', 'green'],
  ]) {
    for (const [toward, width, bottom, upper] of doors) {
      // The dark edge is the shadow in the doorway. Without it you can hardly see the wooden door, because the wall has nearly the same color
      onWall(part, 'sail-stock', toward, segmental(width, bottom, upper, 0.16), 0.02);
      onWall(part, kind, toward, segmental(width - 0.16, bottom, upper - 0.08, 0.15), 0.04);
    }
  }
  const [center, frame, glass] = parts.greenDoors.diamondWindow; // in the first door
  for (const [kind, r, o] of [
    ['window-frame', frame, 0.06],
    ['glass', glass, 0.08],
  ])
    onWall(
      'greenDoors',
      kind,
      doors[0][0],
      [
        [0, center - r],
        [r, center],
        [0, center + r],
        [-r, center],
      ],
      o,
    );

  // Cap. Points as [u, w, z], on the side s = 1 or -1
  const [A, B] = cap.ridge.map(([u, z]) => [u, 0, z]);
  const [E, F] = cap.corner;
  const { bend } = cap;
  const [R, edgeZ] = cap.edge;
  const edge = bend.map(([u, w]) => [(R * u) / Math.hypot(u, w), (R * w) / Math.hypot(u, w), edgeZ]);
  const mirror = ([u, w, z], s) => point(u, s * w, z);
  for (const [part, paint] of [
    ['oldCap', 'wood'],
    ['currentCap', 'window-frame'],
  ]) {
    const draw = (kind, points) => {
      const m = times(plus(...points), 1 / points.length);
      face(part, kind, points, plus(m, [0, 0, -11])); // outward: away from the heart of the cap
    };
    for (const s of [-1, 1]) {
      const P = (p) => mirror(p, s);
      const [K0, K1, K2, K3, K4] = bend;
      for (const triangle of [
        [K0, K1, E],
        [E, K1, A],
        [A, K1, K2],
        [A, K2, B],
        [B, K2, K3],
        [B, K3, K4],
        [B, K4, F],
      ])
        draw('roofing-felt', triangle.map(P));
      for (let i = 0; i < bend.length - 1; i++) {
        draw('roofing-felt', [bend[i], bend[i + 1], edge[i + 1]].map(P));
        draw('roofing-felt', [bend[i], edge[i + 1], edge[i]].map(P));
      }
    }
    for (const [ridge, corner] of [
      [A, E],
      [B, F],
    ])
      draw('roofing-felt', [mirror(ridge, 1), mirror(corner, 1), mirror(corner, -1)]);
    // Front and back: a board under the ridge, with the beard below it
    for (const [side, corner, k, r] of [
      [-1, E, bend[0], edge[0]],
      [1, F, bend.at(-1), edge.at(-1)],
    ]) {
      face(part, paint, [mirror(corner, -1), mirror(corner, 1), mirror(k, 1), mirror(k, -1)], point(side, 0, 0));
      face(part, paint, [mirror(k, -1), mirror(k, 1), mirror(r, 1), mirror(r, -1)], point(side, 0, 0));
      /** A point 3 cm in front of the board, which leans a little. */
      const onBoard = (w, Z) =>
        point(k[0] + ((corner[0] - k[0]) * (Z - k[2])) / (corner[2] - k[2]) + side * 0.03, w, Z);
      const [z0, z1] = [k[2] + 0.08, corner[2] - 0.08];
      const zm = (z0 + z1) / 2;
      if (paint === 'window-frame') {
        for (const w of [-0.55, 0.55])
          for (const z of [z0, z1])
            face(part, 'red', [onBoard(w - 0.22, z), onBoard(w + 0.22, z), onBoard(w, zm)], point(side, 0, 0));
      } else if (side < 0) {
        for (const w of [-0.45, 0.45])
          face(
            part,
            'glass',
            [onBoard(w - 0.17, z0), onBoard(w + 0.17, z0), onBoard(w + 0.17, z1), onBoard(w - 0.17, z1)],
            point(side, 0, 0),
          );
      }
    }
    face(
      part,
      'roofing-felt',
      [...edge.map((p) => mirror(p, 1)), ...[...edge].reverse().map((p) => mirror(p, -1))],
      [0, 0, -1],
    );
  }

  /** A square beam from a to b, of thickness da at a to db at b. */
  function beam(part, kind, a, b, da, db = da) {
    const axis = unit(plus(b, times(a, -1)));
    const e1 = unit(cross(axis, Math.abs(axis[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]));
    const e2 = cross(axis, e1);
    const corners = [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
    ];
    const [bottom, upper] = [
      [a, da],
      [b, db],
    ].map(([p, d]) => corners.map(([i, j]) => plus(p, times(e1, (i * d) / 2), times(e2, (j * d) / 2))));
    [e2, times(e1, -1), times(e2, -1), e1].forEach((toward, i) =>
      face(part, kind, [bottom[i], bottom[(i + 1) % 4], upper[(i + 1) % 4], upper[i]], toward),
    );
    face(part, kind, bottom, times(axis, -1));
    face(part, kind, upper, axis);
  }

  // Tail: two beams across the cap, the tail beam, four braces and a trestle at the foot
  const foot = point(tail.foot[0], 0, tail.foot[1]);
  for (const [part, kind] of [
    ['woodenTail', 'wood'],
    ['greenTail', 'green'],
  ]) {
    for (const [u, half, z] of [tail.long, tail.short]) {
      beam(part, kind, point(u, -half, z), point(u, half, z), BEAM);
      for (const s of [-1, 1]) beam(part, kind, point(u, s * half, z), foot, BRACE);
    }
    beam(part, kind, point(tail.short[0], 0, tail.short[2]), foot, BEAM);
    box(part, kind, [-0.6, 0.6], [foot[1] - 0.25, foot[1] + 0.25], [0, 1.2]);
  }

  // Sails: the plane leans back, because the shaft points slightly up
  const [sin, cos] = [Math.sin(degrees(sails.tilt)), Math.cos(degrees(sails.tilt))];
  const axis = point(cos, 0, sin);
  const up = point(-sin, 0, cos);
  const side = point(0, 1, 0);
  const hub = point(sails.hub[0], 0, sails.hub[1]);
  const length = sails.span / 2;
  const [start, width] = sails.lattice;
  /** Per era: color of the sail stock and the latticework, of the hub, and the strips of the board as [color, from, to, width] in parts of the board. */
  const ERAS = {
    firstSails: ['wood', 'wood', [['wood', 0, 1, 1]]],
    vanBusselSails: ['wood', 'wood', [['wood', 0, 1, parts.vanBusselSails.board / sails.board]]],
    oldDutchSails: [
      'sail-stock',
      'red',
      [
        ['red', 0, 0.75, 0.15 / sails.board],
        ['window-frame', 0.75, 1, 1],
      ],
    ],
    currentSails: ['sail-stock', 'red', [['aluminum', 0, 1, 1]]],
  };
  for (const [part, [latticework, hubKind, boards]] of Object.entries(ERAS)) {
    for (let k = 0; k < 4; k++) {
      const angle = degrees(sails.angle + k * 90);
      const r = plus(times(up, Math.cos(angle)), times(side, Math.sin(angle)));
      const t = plus(times(up, -Math.sin(angle)), times(side, Math.cos(angle))); // clockwise
      const offset = k % 2 ? 0 : 0.35; // one stock sits in front of the other
      /** A flat face in the sail: along the stock from s0 to s1, sideways from q0 to q1 (clockwise is positive). */
      const flat = (kind, [s0, s1], [q0, q1]) =>
        face(
          part,
          kind,
          [
            [s0, q0],
            [s1, q0],
            [s1, q1],
            [s0, q1],
          ].map(([s, q]) => plus(hub, times(r, s), times(t, q), times(axis, offset))),
          axis,
        );
      beam(
        part,
        latticework,
        plus(hub, times(axis, offset)),
        plus(hub, times(r, length), times(axis, offset)),
        0.32,
        0.18,
      );
      for (let i = 0; i < 24; i++) {
        const s = start + ((length - 0.07 - start) * i) / 23;
        flat(latticework, [s, s + 0.07], [0, width]);
      }
      for (let i = 1; i <= 3; i++) flat(latticework, [start, length], [(width * i) / 3 - 0.07, (width * i) / 3]);
      const from = start + 0.5;
      const along = (f) => from + (length - from) * f;
      for (const [kind, f0, f1, boardWidth] of boards) {
        const outer = -sails.board * Math.max(1, boardWidth);
        flat(kind, [along(f0), along(f1)], [outer, outer + sails.board * boardWidth]);
      }
    }
    beam(part, hubKind, plus(hub, times(axis, -0.35)), plus(hub, times(axis, 0.35)), 0.7);
    beam(part, hubKind, plus(hub, times(axis, -2.2)), plus(hub, times(axis, -0.35)), 0.45);
  }

  return { faces, evidence, years };
}
