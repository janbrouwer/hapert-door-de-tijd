// Makes the faces of a mansion from the sizes in data/, with how certain each face is.
//
// Works in widths of the house. X runs along the long side from the visible corner, Y along the short
// end wall, Z up from the top of the plinth. The short end wall looks at -X, the door side at -Y.
import { makeFaces } from './faces.js';

const FRAME = 0.035;
const PANE = 0.05; // meters in front of the wall, otherwise it flickers

/** x, y: middle of the house. The z of the faces is in meters above the ground. */
export function mansion(x, y, { width: W, facing, parts }) {
  const {
    body,
    gableEnd,
    gableEndDoor,
    doorSide,
    backSide,
    gardenWall,
    connectingWall,
    outbuilding,
    outbuildingOpenings,
    outbuildingLaneSide,
  } = parts;
  const {
    length: L,
    plinth: P,
    eaves: houseEaves,
    ridge: R,
    overhang: E,
    cornice: [M, C],
    shoulder: S,
    hip: {
      front: [frontHipZ, frontHipRun],
      back: [backHipZ, backHipRun],
    },
    chimney,
  } = body;
  const [ex, ey] = [facing + 180, facing + 90].map((angle) => [
    Math.sin((angle * Math.PI) / 180),
    Math.cos((angle * Math.PI) / 180),
  ]);
  const world = ([X, Y, Z]) => [
    ...[x, y].map((v, i) => v + ((X - L / 2) * ex[i] + (Y - 0.5) * ey[i]) * W),
    (Z + P) * W,
  ];
  const { faces, evidence, face, box } = makeFaces(world, parts);

  // Roof: two long slopes from eaves to ridge, with a half hip at both ends
  const roofAt = (Y) => houseEaves + ((R - houseEaves) * (Y + E)) / (0.5 + E);
  const roofWhere = (Z) => ((Z - houseEaves) * (0.5 + E)) / (R - houseEaves) - E;
  const [yv, ya, z0] = [roofWhere(frontHipZ), roofWhere(backHipZ), roofAt(0)];
  for (const [mirror, side] of [
    [(Y) => Y, -1],
    [(Y) => 1 - Y, 1],
  ])
    face(
      'body',
      'roof',
      [
        [0, mirror(-E), houseEaves],
        [L, mirror(-E), houseEaves],
        [L, mirror(ya), backHipZ],
        [L - backHipRun, 0.5, R],
        [frontHipRun, 0.5, R],
        [0, mirror(yv), frontHipZ],
      ],
      [0, side, 1],
    );
  face(
    'body',
    'roof',
    [
      [0, yv, frontHipZ],
      [0, 1 - yv, frontHipZ],
      [frontHipRun, 0.5, R],
    ],
    [-1, 0, 1],
  );
  face(
    'body',
    'roof',
    [
      [L, ya, backHipZ],
      [L, 1 - ya, backHipZ],
      [L - backHipRun, 0.5, R],
    ],
    [1, 0, 1],
  );
  face(
    'body',
    'roof',
    [
      [0.005, -E, houseEaves],
      [0.005, 1 + E, houseEaves],
      [0.005, 1 - yv, frontHipZ],
      [0.005, yv, frontHipZ],
    ],
    [-1, 0, 0],
  ); // the roof you see next to the shoulders
  box(
    'body',
    'wall',
    [chimney.position - chimney.size / 2, chimney.position + chimney.size / 2],
    [0.5 - chimney.size / 2, 0.5 + chimney.size / 2],
    [R - 0.05, chimney.top],
  );
  box('body', 'cornice', [-0.035, -0.002], [S - 0.02, 1 - S + 0.02], [M, C]);

  // The four walls. at(u, z, o): u along the wall, z up, o meters in front of it
  const walls = {
    gableEnd: { at: (u, z, o) => [-o / W, u, z], outward: [-1, 0, 0], length: 1 },
    doorSide: { at: (u, z, o) => [u, -o / W, z], outward: [0, -1, 0], length: L },
    backSide: { at: (u, z, o) => [u, 1 + o / W, z], outward: [0, 1, 0], length: L },
    far: { at: (u, z, o) => [L + o / W, u, z], outward: [1, 0, 0], length: 1 },
  };
  const shoulder = Array.from({ length: 9 }, (_, i) => {
    const a = (i / 8) * (Math.PI / 2);
    return [S * Math.sin(a), M - (M - z0) * Math.cos(a)];
  });
  const outline = {
    gableEnd: [...shoulder.map(([u, z]) => [1 - u, z]), [1 - S, C], [S, C], ...[...shoulder].reverse()],
    doorSide: [
      [L, z0 - 0.01],
      [0, z0 - 0.01],
    ], // just under the roof face, otherwise the wall shimmers through it in dots
    backSide: [
      [L, z0 - 0.01],
      [0, z0 - 0.01],
    ],
    far: [
      [1, z0],
      [1 - ya, backHipZ],
      [ya, backHipZ],
      [0, z0],
    ],
  };
  for (const [name, wall] of Object.entries(walls)) {
    const part = parts[name] ? name : 'blindWalls';
    face(
      part,
      'wall',
      [[0, 0], [wall.length, 0], ...outline[name]].map(([u, z]) => wall.at(u, z, 0)),
      wall.outward,
    );
    face(
      part,
      'plinth',
      [
        [0, -P],
        [wall.length, -P],
        [wall.length, 0],
        [0, 0],
      ].map(([u, z]) => wall.at(u, z, 0)),
      wall.outward,
    );
  }

  const rectangle = (part, kind, wall, u0, u1, zLow, zHigh, o) =>
    face(
      part,
      kind,
      [
        [u0, zLow],
        [u1, zLow],
        [u1, zHigh],
        [u0, zHigh],
      ].map(([u, z]) => wall.at(u, z, o)),
      wall.outward,
    );
  const {
    along: [x0, x1],
    depth: [y0, y1],
    eaves,
    ridge,
  } = outbuilding;
  const xm = (x0 + x1) / 2;
  const sides = {
    back: { at: (u, z, o) => [u, y1 + o / W, z], outward: [0, 1, 0] },
    side: { at: (u, z, o) => [x1 + o / W, u, z], outward: [1, 0, 0] },
    yard: { at: (u, z, o) => [x0 - o / W, u, z], outward: [-1, 0, 0] },
    lane: { at: (u, z, o) => [u, y0 - o / W, z], outward: [0, -1, 0] },
  };
  const withOpenings = [
    ...Object.entries({ gableEnd, gableEndDoor, doorSide, backSide }).map(([part, { openings }]) => [
      part,
      walls[part === 'gableEndDoor' ? 'gableEnd' : part],
      openings,
    ]),
    ...Object.entries({ outbuildingOpenings, outbuildingLaneSide }).flatMap(([part, { openings }]) =>
      Object.entries(openings).map(([side, list]) => [part, sides[side], list]),
    ),
  ];
  const F = 0.012; // width of the window frame
  for (const [part, wall, openings] of withOpenings) {
    for (const [kind, u0, u1, zLow, zHigh] of openings) {
      const pane = (s, a, b, c, d) => rectangle(part, s, wall, a, b, c, d, PANE);
      rectangle(part, 'window-frame', wall, u0, u1, zLow, zHigh, FRAME);
      const um = (u0 + u1) / 2;
      const halves = [
        [u0 + F, um - 0.004],
        [um + 0.004, u1 - F],
      ]; // on either side of the middle mullion
      if (kind === 'plank-door') {
        rectangle(part, 'door', wall, u0 + F, u1 - F, zLow, zHigh - F, PANE);
        continue;
      } // closed, without a fanlight
      if (kind === 'door') {
        pane('door', u0 + F, u1 - F, zLow, zHigh - 0.1);
        for (const [a, b] of halves) pane('glass', a, b, zHigh - 0.088, zHigh - F);
        continue;
      }
      const zt = zLow + (zHigh - zLow) * 0.62; // a transom
      for (const [c, d] of [
        [zLow + F, zt - 0.005],
        [zt + 0.005, zHigh - F],
      ])
        for (const [a, b] of halves) pane('glass', a, b, c, d);
    }
  }

  // Free-standing wall along X with a passage down to the ground. gateway: the outline of the opening, from bottom left to bottom right
  function wallWithOpening(part, from, to, [front, back], height, gateway) {
    for (const [Y, side] of [
      [front, -1],
      [back, 1],
    ])
      face(
        part,
        'wall',
        [[from, -P], ...gateway, [to, -P], [to, height], [from, height]].map(([X, Z]) => [X, Y, Z]),
        [0, side, 0],
      );
    const mx = (gateway[0][0] + gateway.at(-1)[0]) / 2;
    const mz = (Math.max(...gateway.map(([, Z]) => Z)) - P) / 2; // the insides look at that point
    gateway.slice(1).forEach(([X, Z], i) => {
      const [a, c] = gateway[i];
      face(
        part,
        'wall',
        [
          [a, front, c],
          [X, front, Z],
          [X, back, Z],
          [a, back, c],
        ],
        [mx - (a + X) / 2, 0, mz - (c + Z) / 2],
      );
    });
    face(
      part,
      'wall',
      [
        [from, front, height],
        [to, front, height],
        [to, back, height],
        [from, back, height],
      ],
      [0, 0, 1],
    );
    face(
      part,
      'wall',
      [
        [to, front, -P],
        [to, back, -P],
        [to, back, height],
        [to, front, height],
      ],
      [1, 0, 0],
    );
  }

  // The low wall with the arch, in line with the door side
  const {
    from,
    to,
    height,
    arch: [bl, br, bh],
    thickness,
  } = gardenWall;
  const radius = (br - bl) / 2;
  const springing = bh - radius;
  const arch = Array.from({ length: 9 }, (_, i) => {
    const t = (i / 8) * Math.PI;
    return [bl + radius * (1 - Math.cos(t)), springing + radius * Math.sin(t)];
  });
  wallWithOpening('gardenWall', from, to, [0, thickness], height, [[bl, -P], ...arch, [br, -P]]);

  // The wall with a passage between house and outbuilding, at the back
  const {
    passage: [dl, dr, threshold, dh],
  } = connectingWall;
  wallWithOpening(
    'connectingWall',
    connectingWall.from,
    connectingWall.to,
    connectingWall.depth,
    connectingWall.height,
    [
      [dl, -P],
      [dl, dh],
      [dr, dh],
      [dr, -P],
    ],
  );
  box('connectingWall', 'wall', [dl, dr], connectingWall.depth, [-P, threshold]);

  // Outbuilding: gable roof without overhang, with the gables to the lane and to the back
  for (const [Y, side] of [
    [y0, -1],
    [y1, 1],
  ])
    face(
      'outbuilding',
      'wall',
      [
        [x0, Y, -P],
        [x1, Y, -P],
        [x1, Y, eaves],
        [xm, Y, ridge],
        [x0, Y, eaves],
      ],
      [0, side, 0],
    );
  for (const [X, side] of [
    [x0, -1],
    [x1, 1],
  ]) {
    face(
      'outbuilding',
      'wall',
      [
        [X, y0, -P],
        [X, y1, -P],
        [X, y1, eaves],
        [X, y0, eaves],
      ],
      [side, 0, 0],
    );
    face(
      'outbuilding',
      'roof',
      [
        [X, y0, eaves],
        [X, y1, eaves],
        [xm, y1, ridge],
        [xm, y0, ridge],
      ],
      [side, 0, 1],
    );
  }
  return { faces, evidence };
}
