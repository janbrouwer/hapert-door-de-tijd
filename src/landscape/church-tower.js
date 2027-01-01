// Makes the faces of the old church tower from the sizes in data/, with how certain each face is.
// The shape is LoD 2.3: walls, buttresses and a spire with overhang. What is on the walls lies flat on them, like a texture.
//
// Works in widths of the foot. X runs to the right for someone standing in front of the tower, Y from the front
// to the back, Z up from the ground. The middle of the tower is X = 0, Y = 0.
import { makeFaces } from './faces.js';

const [A, B, C, D] = [0.03, 0.045, 0.06, 0.072]; // layers in meters in front of the wall, otherwise it flickers

const rectangle = (u0, u1, z0, z1) => [
  [u0, z0],
  [u1, z0],
  [u1, z1],
  [u0, z1],
];
/** Pointed arch: two circle arcs with the width as radius. */
function arch(um, width, bottom, top) {
  const springing = top - width * 0.866;
  const points = (cu, corners) =>
    corners.map((angle) => [
      cu + width * Math.cos((angle * Math.PI) / 180),
      springing + width * Math.sin((angle * Math.PI) / 180),
    ]);
  return [
    [um - width / 2, bottom],
    [um + width / 2, bottom],
    ...points(um - width / 2, [0, 15, 30, 45, 60]),
    ...points(um + width / 2, [135, 150, 165, 180]),
  ];
}
const polygon = (um, zm, radius, corners) =>
  Array.from({ length: corners }, (_, i) => {
    const t = (i / corners) * 2 * Math.PI;
    return [um + radius * Math.sin(t), zm + radius * Math.cos(t)];
  });

/** x, y: middle of the tower. The z of the faces is in meters above the ground. */
export function churchTower(x, y, { width: W, facing, parts }) {
  const { shaft, front, spire } = parts;
  const [right, inward] = [facing - 90, facing + 180].map((angle) => [
    Math.sin((angle * Math.PI) / 180),
    Math.cos((angle * Math.PI) / 180),
  ]);
  const world = ([X, Y, Z]) => [...[x, y].map((v, i) => v + (X * right[i] + Y * inward[i]) * W), Z * W];
  const { faces, evidence, face } = makeFaces(world, parts);

  const z = [0, ...shaft.stringCourses, shaft.top];
  const h = z.slice(1).map((_, i) => (i < z.length - 2 ? 1 : shaft.upperWidth) / 2); // half width per storey: straight, only the top one is narrower

  // The four sides. at(u, z, h, o): u along the wall, z up, h the half width, o meters in front of the wall
  const sides = [
    { at: (u, Z, h, o) => [u, -h - o / W, Z], outward: [0, -1, 0], wall: 'shaft' },
    { at: (u, Z, h, o) => [h + o / W, u, Z], outward: [1, 0, 0], wall: 'shaft' },
    { at: (u, Z, h, o) => [-u, h + o / W, Z], outward: [0, 1, 0], wall: 'blindWalls' },
    { at: (u, Z, h, o) => [-h - o / W, -u, Z], outward: [-1, 0, 0], wall: 'blindWalls' },
  ];
  const draw = (part, kind, side, storey, points, o) =>
    face(
      part,
      kind,
      points.map(([u, Z]) => side.at(u, Z, h[storey], o)),
      side.outward,
    );

  /** A buttress at 45 degrees on a front corner (s: -1 left, 1 right). It starts inside the wall, so it has no back. */
  const [thickness, ...reach] = shaft.buttresses;
  function buttress(s, hw, far, half, z0, z1) {
    const apex = (r, d, Z) => [s * hw + (s * r + d) * Math.SQRT1_2, -hw + (s * d - r) * Math.SQRT1_2, Z];
    const outline = [
      [-half, -half],
      [far, -half],
      [far, half],
      [-half, half],
    ]; // [out from the corner, across]
    const toward = [
      [0, -1],
      [1, 0],
      [0, 1],
    ];
    toward.forEach(([r, d], i) =>
      face(
        'shaft',
        'brick',
        [apex(...outline[i], z0), apex(...outline[i + 1], z0), apex(...outline[i + 1], z1), apex(...outline[i], z1)],
        [s * r + d, s * d - r, 0],
      ),
    );
    face(
      'shaft',
      'stone',
      outline.map((o) => apex(...o, z1)),
      [0, 0, 1],
    ); // light capping
  }

  h.forEach((hw, i) => {
    const storeyTop = z[i + 1];
    for (const side of sides) {
      draw(side.wall, 'brick', side, i, rectangle(-hw, hw, z[i], storeyTop), 0);
      draw(side.wall, 'stone', side, i, rectangle(-hw, hw, storeyTop - 0.03, storeyTop), A); // the string course
    }
    if (i < reach.length) for (const s of [-1, 1]) buttress(s, hw, reach[i], thickness / 2, z[i], storeyTop);
  });
  const [width, jump] = [h.at(-2), z.at(-2)];
  face(
    'blindWalls',
    'stone',
    [
      [-width, -width, jump],
      [width, -width, jump],
      [width, width, jump],
      [-width, width, jump],
    ],
    [0, 0, 1],
  ); // where the wall steps in at the bell openings

  // Front, from bottom to top
  const onFront = (kind, storey, points, o) => draw('front', kind, sides[0], storey, points, o);
  const [portalWidth, portalTop, lintel] = front.portal;
  onFront('stone', 0, arch(0, portalWidth + 0.04, 0, portalTop + 0.02), A);
  onFront('glass', 0, arch(0, portalWidth, 0, portalTop), B);
  onFront('door', 0, rectangle(-portalWidth * 0.4, portalWidth * 0.4, 0, lintel), C);
  onFront('window-frame', 0, rectangle(-portalWidth * 0.42, portalWidth * 0.42, lintel, lintel + 0.035), C);
  onFront('stone', 0, rectangle(-0.012, 0.012, lintel + 0.035, lintel + 0.102), C); // tracery: a mullion with a star
  onFront(
    'stone',
    0,
    polygon(0, lintel + 0.13, 0.075, 12).map(([u, Z], i) =>
      i % 2 ? [u * 0.4, lintel + 0.13 + (Z - lintel - 0.13) * 0.4] : [u, Z],
    ),
    C,
  );

  const [nicheWidth, nicheBottom, nicheTop] = front.niche;
  onFront('stone', 1, arch(0, nicheWidth + 0.04, nicheBottom, nicheTop + 0.02), A);
  onFront('glass', 1, arch(0, nicheWidth, nicheBottom, nicheTop), B);
  onFront(
    'stone',
    1,
    [
      [-0.06, 0],
      [0.06, 0],
      [0.04, 0.16],
      [0.062, 0.24],
      [0.022, 0.27],
      [0.032, 0.31],
      [0, 0.35],
      [-0.032, 0.31],
      [-0.022, 0.27],
      [-0.062, 0.24],
      [-0.04, 0.16],
    ].map(([u, Z]) => [u * 1.2, nicheBottom + 0.02 + Z * 1.2]),
    C,
  ); // the statue, flat
  onFront(
    'stone',
    1,
    [
      [-nicheWidth * 0.6, nicheBottom + 0.02],
      [0, nicheBottom - 0.1],
      [nicheWidth * 0.6, nicheBottom + 0.02],
    ],
    D,
  ); // console

  const [blindArchWidth, step, blindArchBottom, blindArchTop, blindArchCount] = front.arches;
  for (let i = 0; i < blindArchCount; i++)
    onFront('plinth', 2, arch((i - (blindArchCount - 1) / 2) * step, blindArchWidth, blindArchBottom, blindArchTop), A);
  const [panelWidth, panelBottom, panelTop] = front.panel;
  const [clockZ, radius] = front.clockFace;
  onFront('plinth', 2, rectangle(-panelWidth / 2, panelWidth / 2, panelBottom, panelTop), A); // a rim of shadow: the panel is recessed
  onFront('brick', 2, rectangle(-panelWidth / 2 + 0.02, panelWidth / 2, panelBottom, panelTop - 0.02), B);
  onFront('stone', 2, polygon(0, clockZ, radius, 20), C);
  onFront('plinth', 2, polygon(0, clockZ, 0.022, 8), D);

  // Bell openings: the front from the photo, the other three sides after that example
  const [openingWidth, openingMiddle, openingBottom, openingTop] = front.bellOpening;
  sides.forEach((side, k) => {
    const part = k ? 'guessedBellOpenings' : 'front';
    for (const um of [-openingMiddle, openingMiddle]) {
      draw(part, 'stone', side, 3, arch(um, openingWidth + 0.03, openingBottom, openingTop + 0.015), A);
      draw(part, 'door', side, 3, arch(um, openingWidth, openingBottom, openingTop), B);
      if (!k)
        for (let Z = openingBottom + 0.06; Z < openingTop - 0.1; Z += 0.09)
          draw(part, 'stone', side, 3, rectangle(um - openingWidth / 2, um + openingWidth / 2, Z, Z + 0.022), C); // louvres
    }
  });

  // Spire: four steep faces with a flared foot that overhangs a little
  const bottom = h.at(-1) + spire.overhang;
  const [kink, rise] = spire.foot;
  const apex = shaft.top + spire.height;
  for (const side of sides) {
    const at = (u, Z, r) => side.at(u, Z, r, 0);
    const tilted = [side.outward[0], side.outward[1], 0.5];
    face(
      'spire',
      'slate',
      [
        at(-bottom, shaft.top, bottom),
        at(bottom, shaft.top, bottom),
        at(kink, shaft.top + rise, kink),
        at(-kink, shaft.top + rise, kink),
      ],
      tilted,
    );
    face('spire', 'slate', [at(-kink, shaft.top + rise, kink), at(kink, shaft.top + rise, kink), [0, 0, apex]], tilted);
  }
  face(
    'spire',
    'slate',
    [
      [-bottom, -bottom, shaft.top],
      [bottom, -bottom, shaft.top],
      [bottom, bottom, shaft.top],
      [-bottom, bottom, shaft.top],
    ],
    [0, 0, -1],
  );

  return { faces, evidence };
}
