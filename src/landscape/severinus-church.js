// Makes the faces of the St. Severinus church from the sizes in data/, with how certain each face is and in which years you see it.
//
// All in meters. u runs along the axis of the church to the east, v to the north, z up from the ground.
// The origin is x, y. Walls, roofs, turret and dormers are shapes; windows and doors lie flat on the wall.
// shortcut: roofs without overhang, because the sizes from the height survey already give the roof edge; add it when a cross section turns up.
// Limit 500 lines: one church, its parts share one frame, helpers and roof heights.
import { arch, makeFaces, rectangle } from './faces.js';

const [A, B, C, D] = [0.03, 0.045, 0.06, 0.072]; // layers in meters in front of the wall, otherwise it flickers

/** facing: compass bearing the west front looks at. */
export function severinusChurch(x, y, { facing, parts }) {
  const {
    nave: S,
    aisles: Z,
    crossGables: W,
    choir: K,
    apse: P,
    confessional,
    northConfessional,
    ridgeTurret: T,
    dormers: E,
    oldFront,
    frontAnnex,
    chapel: Ka,
    chapelRoof,
    choirAnnexes: N,
    adjoiningRoof: Aa,
  } = parts;
  const radians = (facing * Math.PI) / 180;
  const [eu, ev] = [
    [-Math.sin(radians), -Math.cos(radians)],
    [Math.cos(radians), -Math.sin(radians)],
  ];
  const world = ([u, v, z]) => [x + u * eu[0] + v * ev[0], y + u * eu[1] + v * ev[1], z];
  const { faces, evidence, years, face, sideFace } = makeFaces(world, parts);
  const WALL = 'dark-brick';

  /** Draw on the wall at u, with points [v, z], that looks west (k = -1) or east (1). */
  const onU =
    (part, u, k) =>
    (kind, points, o = 0) =>
      face(
        part,
        kind,
        points.map(([v, z]) => [u + k * o, v, z]),
        [k, 0, 0],
      );
  /** The same at v, with points [u, z], that looks south (-1) or north (1). */
  const onV =
    (part, v, k) =>
    (kind, points, o = 0) =>
      face(
        part,
        kind,
        points.map(([u, z]) => [u, v + k * o, z]),
        [0, k, 0],
      );
  const wallU = (part, u, k, v0, v1, top) => onU(part, u, k)(WALL, rectangle(v0, v1, 0, top));
  const wallV = (part, v, k, u0, u1, top) => onV(part, v, k)(WALL, rectangle(u0, u1, 0, top));
  const gablePoints = (v0, v1, eaves, ridge) => [
    [v0, 0],
    [v1, 0],
    [v1, eaves],
    [(v0 + v1) / 2, ridge],
    [v0, eaves],
  ];
  /** Gable roof with the ridge from west to east. */
  function saddle(part, kind, [u0, u1], [v0, v1], eaves, ridge) {
    const m = (v0 + v1) / 2;
    for (const [v, k] of [
      [v0, -1],
      [v1, 1],
    ])
      face(
        part,
        kind,
        [
          [u0, v, eaves],
          [u1, v, eaves],
          [u1, m, ridge],
          [u0, m, ridge],
        ],
        [0, k, 1],
      );
  }

  // Nave and aisles
  for (const [u, k] of [
    [S.u[0], -1],
    [S.u[1], 1],
  ])
    onU('nave', u, k)(WALL, gablePoints(-S.v, S.v, S.eaves, S.ridge));
  for (const k of [-1, 1]) wallV('nave', k * S.v, k, ...S.u, S.eaves);
  saddle('nave', 'roof', S.u, [-S.v, S.v], S.eaves, S.ridge);
  for (const s of [-1, 1]) {
    const [outer, inner] = [s * Z.v, s * S.v];
    wallV('aisles', outer, s, ...Z.u, Z.eaves);
    for (const [u, k] of [
      [Z.u[0], -1],
      [Z.u[1], 1],
    ])
      onU(
        'aisles',
        u,
        k,
      )(WALL, [
        [inner, 0],
        [outer, 0],
        [outer, Z.eaves],
        [inner, Z.ridge],
      ]);
    face(
      'aisles',
      'roof',
      [
        [Z.u[0], outer, Z.eaves],
        [Z.u[1], outer, Z.eaves],
        [Z.u[1], inner, Z.ridge],
        [Z.u[0], inner, Z.ridge],
      ],
      [0, s, 1],
    );
  }
  /** Height of the aisle roof at distance v from the axis, and the distance where it is at height z. */
  const aisleRoof = (v) => Z.ridge - ((v - S.v) * (Z.ridge - Z.eaves)) / (Z.v - S.v);
  const aisleRoofAt = (z) => S.v + ((Z.ridge - z) * (Z.v - S.v)) / (Z.ridge - Z.eaves);

  // Small gable roofs on the west side of the aisles, across the church
  const um = (W.u[0] + W.u[1]) / 2;
  for (const s of [-1, 1]) {
    onV('crossGables', s * W.v, s)(WALL, gablePoints(...W.u, W.eaves, W.ridge));
    for (const [u, k] of [
      [W.u[0], -1],
      [W.u[1], 1],
    ]) {
      onU(
        'crossGables',
        u,
        k,
      )(
        WALL,
        [
          [aisleRoofAt(W.eaves), W.eaves],
          [Z.v, Z.eaves],
          [Z.v, 0],
          [W.v, 0],
          [W.v, W.eaves],
        ].map(([v, z]) => [s * v, z]),
      );
      face(
        'crossGables',
        'roof',
        [
          [u, s * W.v, W.eaves],
          [um, s * W.v, W.ridge],
          [um, s * S.v, W.ridge],
          [u, s * S.v, W.eaves],
        ],
        [k, 0, 1],
      );
    }
  }

  // Choir and apse. Where the apse is lower than the choir, the east gable of the choir sticks out above it
  for (const k of [-1, 1]) wallV('choir', k * K.v, k, ...K.u, K.eaves);
  saddle('choir', 'roof', K.u, [-K.v, K.v], K.eaves, K.ridge);
  onU(
    'choir',
    K.u[1],
    1,
  )(WALL, [
    [-K.v, P.eaves],
    [-K.v, K.eaves],
    [0, K.ridge],
    [K.v, K.eaves],
    [K.v, P.eaves],
    [0, P.top],
  ]);
  const apseSides = P.points.slice(1).map((b, i) => {
    const a = P.points[i];
    const [du, dv] = [b[0] - a[0], b[1] - a[1]];
    const l = Math.hypot(du, dv);
    return { a, b, n: [dv / l, -du / l], center: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
  });
  for (const { a, b, n } of apseSides) {
    face(
      'apse',
      WALL,
      [
        [...a, 0],
        [...b, 0],
        [...b, P.eaves],
        [...a, P.eaves],
      ],
      [...n, 0],
    );
    face(
      'apse',
      'roof',
      [
        [...a, P.eaves],
        [...b, P.eaves],
        [K.u[1], 0, P.top],
      ],
      [...n, 1],
    );
  }

  // Confessionals: low blocks against the aisles
  for (const [part, d, s] of [
    ['confessional', confessional, -1],
    ['northConfessional', northConfessional, 1],
  ]) {
    wallV(part, s * d.v, s, ...d.u, d.height);
    for (const [u, k] of [
      [d.u[0], -1],
      [d.u[1], 1],
    ])
      wallU(part, u, k, s * Z.v, s * d.v, d.height);
    face(
      part,
      'roofing-felt',
      [
        [d.u[0], s * Z.v, d.height],
        [d.u[1], s * Z.v, d.height],
        [d.u[1], s * d.v, d.height],
        [d.u[0], s * d.v, d.height],
      ],
      [0, 0, 1],
    );
  }

  // Turret with a clock on every side
  const base = S.ridge - (T.v * (S.ridge - S.eaves)) / S.v - 0.1;
  const tm = (T.u[0] + T.u[1]) / 2;
  const h = T.width / 2;
  const [dial, heart] = T.clockFace;
  const turretSides = [
    [onU('ridgeTurret', T.u[0], -1), 0],
    [onU('ridgeTurret', T.u[1], 1), 0],
    [onV('ridgeTurret', -T.v, -1), tm],
    [onV('ridgeTurret', T.v, 1), tm],
  ];
  turretSides.forEach(([draw, a], i) => {
    const b = i < 2 ? T.v : (T.u[1] - T.u[0]) / 2;
    draw('lead', rectangle(a - b, a + b, base, T.eaves));
    draw(
      'window-frame',
      Array.from({ length: 12 }, (_, k) => [
        a + (dial / 2) * Math.cos((k * Math.PI) / 6),
        heart + (dial / 2) * Math.sin((k * Math.PI) / 6),
      ]),
      B,
    );
    draw('sail-stock', rectangle(a - 0.03, a + 0.03, heart, heart + dial * 0.38), C);
    draw('sail-stock', rectangle(a - dial * 0.28, a - 0.03, heart - 0.03, heart + 0.03), C);
  });
  const eaveRing = [
    [tm - h, -h],
    [tm + h, -h],
    [tm + h, h],
    [tm - h, h],
  ].map((p) => [...p, T.eaves]);
  eaveRing.forEach((p, i) =>
    face(
      'ridgeTurret',
      'slate',
      [p, eaveRing[(i + 1) % 4], [tm, 0, T.top]],
      [
        ...[
          [0, -1],
          [1, 0],
          [0, 1],
          [-1, 0],
        ][i],
        1,
      ],
    ),
  );
  face('ridgeTurret', 'slate', eaveRing, [0, 0, -1]);

  // Dormers with a small wooden door, with a flat roof that runs into the nave roof
  const naveRoof = (v) => S.ridge - (v * (S.ridge - S.eaves)) / S.v;
  const half = E.size / 2;
  const frontV = E.v + half;
  const z0 = naveRoof(frontV);
  const backV = (S.v * (S.ridge - E.top)) / (S.ridge - S.eaves);
  for (const u of E.u)
    for (const s of [-1, 1]) {
      const front = onV('dormers', s * frontV, s);
      front('wood', rectangle(u - half, u + half, z0, E.top));
      front('door', rectangle(u - half * 0.65, u + half * 0.65, z0 + 0.12, E.top - 0.12), B);
      for (const k of [-1, 1])
        onU(
          'dormers',
          u + k * half,
          k,
        )('wood', [
          [s * frontV, z0],
          [s * frontV, E.top],
          [s * backV, E.top],
        ]);
      face(
        'dormers',
        'roofing-felt',
        [
          [u - half, s * frontV, E.top],
          [u + half, s * frontV, E.top],
          [u + half, s * backV, E.top],
          [u - half, s * backV, E.top],
        ],
        [0, 0, 1],
      );
    }

  // A bare layer at the bottom of the west front, for the years before the entrance. The wall itself belongs to nave and aisles
  onU('oldFront', S.u[0], -1)(WALL, rectangle(-Z.v, Z.v, 0, oldFront.height), A);

  // Entrance with a lean-to roof, with the gabled bay on the north side
  const { porch, gabledBay: bay } = frontAnnex;
  wallU('frontAnnex', porch.u[0], -1, ...porch.v, porch.eaves);
  face(
    'frontAnnex',
    'roof',
    [
      [porch.u[0], porch.v[0], porch.eaves],
      [porch.u[0], porch.v[1], porch.eaves],
      [porch.u[1], porch.v[1], porch.ridge],
      [porch.u[1], porch.v[0], porch.ridge],
    ],
    [-1, 0, 1],
  );
  const upper = porch.u[0] + ((bay.eaves - porch.eaves) * (porch.u[1] - porch.u[0])) / (porch.ridge - porch.eaves); // lower down is the wall of the gabled bay
  onV(
    'frontAnnex',
    porch.v[1],
    1,
  )(WALL, [
    [upper, bay.eaves],
    [porch.u[1], bay.eaves],
    [porch.u[1], porch.ridge],
  ]);
  onU('frontAnnex', bay.u[0], -1)(WALL, gablePoints(...bay.v, bay.eaves, bay.ridge));
  for (const [v, k] of [
    [bay.v[0], -1],
    [bay.v[1], 1],
  ])
    wallV('frontAnnex', v, k, ...bay.u, bay.eaves);
  saddle('frontAnnex', 'roof', bay.u, bay.v, bay.eaves, bay.ridge);

  // Chapel, with a roof that slopes down on the west side
  const chapelMiddle = (Ka.v[0] + Ka.v[1]) / 2;
  wallU('chapel', Ka.u[0], -1, ...Ka.v, Ka.eaves);
  for (const [v, k] of [
    [Ka.v[0], -1],
    [Ka.v[1], 1],
  ]) {
    wallV('chapel', v, k, ...Ka.u, Ka.eaves);
    face(
      'chapelRoof',
      'roof',
      [
        [Ka.u[0], v, Ka.eaves],
        [Ka.u[1], v, Ka.eaves],
        [Ka.u[1], chapelMiddle, chapelRoof.ridge],
        [chapelRoof.hip, chapelMiddle, chapelRoof.ridge],
      ],
      [0, k, 1],
    );
  }
  face(
    'chapelRoof',
    'roof',
    [
      [Ka.u[0], Ka.v[0], Ka.eaves],
      [Ka.u[0], Ka.v[1], Ka.eaves],
      [chapelRoof.hip, chapelMiddle, chapelRoof.ridge],
    ],
    [-1, 0, 1],
  );

  // Annexes next to the choir. On the west side only what sticks out next to and above the aisle
  for (const s of [-1, 1]) {
    const [v0, v1] = N.v;
    const m = (v0 + v1) / 2;
    const slope = (N.ridge - N.eaves) / (m - v0);
    const aisleSlope = (Z.ridge - Z.eaves) / (Z.v - S.v);
    const crossing = (Z.ridge + S.v * aisleSlope - N.eaves + v0 * slope) / (aisleSlope + slope);
    wallV('choirAnnexes', s * v1, s, ...N.u, N.eaves);
    onU(
      'choirAnnexes',
      N.u[1],
      1,
    )(
      WALL,
      gablePoints(v0, v1, N.eaves, N.ridge).map(([v, z]) => [s * v, z]),
    );
    onU(
      'choirAnnexes',
      N.u[0],
      -1,
    )(
      WALL,
      [
        [crossing, aisleRoof(crossing)],
        [m, N.ridge],
        [v1, N.eaves],
        [v1, 0],
        [Z.v, 0],
        [Z.v, Z.eaves],
      ].map(([v, z]) => [s * v, z]),
    );
    saddle(
      'choirAnnexes',
      'roof',
      N.u,
      [s * v0, s * v1].sort((a, b) => a - b),
      N.eaves,
      N.ridge,
    );
  }

  // The flat roof of the new building, running under choir and apse
  const [[a0, a1], [b0, b1]] = [Aa.u, Aa.v];
  face(
    'adjoiningRoof',
    'roofing-felt',
    [
      [a0, b0],
      [a1, b0],
      [a1, b1],
      [a0, b1],
    ].map((p) => [...p, Aa.height]),
    [0, 0, 1],
  );

  /** Window with a round arch: frame, glass and a stone sill. */
  function archedWindow(draw, m, width, bottom, top) {
    const r = width / 2;
    const springing = top - r;
    draw('window-frame', arch(m, width, bottom, springing), B);
    draw('glass', arch(m, width - 0.14, bottom + 0.07, springing, top - 0.07), C);
    draw('stone', rectangle(m - r - 0.08, m + r + 0.08, bottom - 0.12, bottom), B);
  }
  const {
    windows,
    aisleWindows,
    frontAnnexWindows,
    chapelWindows,
    choirAnnexWindows,
    northChoirAnnexWindows,
    guessedWindows,
    guessedFrontAnnexWindows,
  } = parts;

  for (const [v, ...size] of windows.openings) archedWindow(onU('windows', S.u[0], -1), v, ...size);
  for (const s of [-1, 1])
    for (const u of aisleWindows.openings) archedWindow(onV('aisleWindows', s * Z.v, s), u, ...aisleWindows.size);

  const gateway = onU('frontAnnexWindows', porch.u[0], -1);
  for (const [v, width, bottom, springing, top] of frontAnnexWindows.arches) {
    gateway('stone', arch(v, width + 0.3, bottom, springing, top + 0.15), A);
    gateway('interior', arch(v, width, bottom, springing, top), B);
  }
  const [doorMiddle, doorWidth, doorBottom, doorTop] = frontAnnexWindows.door;
  const door = onU('frontAnnexWindows', bay.u[0], -1);
  door('stone', arch(doorMiddle, doorWidth + 0.2, doorBottom, doorTop - doorWidth / 2, doorTop + 0.1), A);
  door('oak', arch(doorMiddle, doorWidth, doorBottom, doorTop - doorWidth / 2), B);

  for (const [v, ...size] of chapelWindows.openings) archedWindow(onU('chapelWindows', Ka.u[0], -1), v, ...size);

  for (const [part, d, s] of [
    ['choirAnnexWindows', choirAnnexWindows, -1],
    ['northChoirAnnexWindows', northChoirAnnexWindows, 1],
  ]) {
    const draw = onV(part, s * N.v[1], s);
    for (const [u, width, bottom, top] of d.openings) {
      const [u0, u1, zm] = [u - width / 2, u + width / 2, (bottom + top) / 2];
      draw('window-frame', rectangle(u0, u1, bottom, top), B);
      draw('glass', rectangle(u0 + 0.05, u1 - 0.05, bottom + 0.05, top - 0.05), C);
      draw('window-frame', rectangle(u0 + 0.05, u1 - 0.05, zm - 0.03, zm + 0.03), D);
    }
  }

  const guessed = guessedWindows;
  for (const s of [-1, 1])
    for (const u of guessed.nave.openings) archedWindow(onV('guessedWindows', s * S.v, s), u, ...guessed.nave.size);
  for (const [u, ...size] of guessed.choir.openings) archedWindow(onV('guessedWindows', -K.v, -1), u, ...size);
  for (const { n, center } of apseSides) {
    archedWindow(sideFace('guessedWindows', center, n), 0, ...guessed.apse.size);
  }
  for (const [u, ...size] of guessed.crossGables.openings) archedWindow(onV('guessedWindows', -W.v, -1), u, ...size);
  for (const [u, ...size] of guessedFrontAnnexWindows.openings)
    archedWindow(onV('guessedFrontAnnexWindows', bay.v[1], 1), u, ...size);

  return { faces, evidence, years };
}
