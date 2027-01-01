// Makes the faces of the Claassen cigar factory from the sizes in data/, with how certain each face is and in which years you see it.
//
// Works in meters. X runs from east to west (from left to right seen from the road), Y to the back and Z up
// from the ground.
// Limit 450 lines: one factory, its parts share sizes, materials and drawing helpers.
import { makeFaces } from './faces.js';

const [FRAME, PANE, REBATE] = [0.03, 0.06, 0.07]; // the first two: meters in front of the wall, otherwise it flickers
const [LIGHT, DARK, HALL] = ['light-brick', 'dark-brick', 'brick'];
const FRONT = 'light-pointed-brick'; // the front annex, nearly as light as the long wing; the wing remains the lightest brick
const rectangle = ([a, b], [c, d]) => [
  [a, c],
  [b, c],
  [b, d],
  [a, d],
];
const outline = (along, depth) => [...rectangle(along, depth), [along[0], depth[0]]];

/** x, y: the point `center` of the model. facing: compass bearing the front looks at. */
export function factory(x, y, { facing, center, parts }) {
  const {
    wing,
    wingWindows,
    wingRoof,
    chimney,
    secondChimney,
    skylight,
    frontAnnex,
    frontAnnexOpenings,
    sideWall,
    porch,
    halls,
    hallCorner,
    flatHall,
    connectingRoof,
    smokestack,
    addedStorey,
    rooftopStructure,
    annex,
    wideChimney,
  } = parts;
  const [ex, ey] = [facing - 90, facing + 180].map((angle) => [
    Math.sin((angle * Math.PI) / 180),
    Math.cos((angle * Math.PI) / 180),
  ]);
  const { faces, evidence, years, face } = makeFaces(
    ([X, Y, Z]) => [...[x, y].map((w, i) => w + (X - center[0]) * ex[i] + (Y - center[1]) * ey[i]), Z],
    parts,
  );

  /** A face that is white from `whiteFrom` of its part: two faces that follow each other in time. */
  const painted = (part, kind, ring, outward) => {
    const year = parts[part].whiteFrom;
    face(part, kind, ring, outward, [], { to: year - 1 });
    face(part, 'wall', ring, outward, [], { from: year });
  };
  /** Standing walls along the points [X, Y], which run counterclockwise around the part. */
  const walls = (part, kind, points, [z0, z1], draw = face) =>
    points.slice(1).forEach(([c, d], i) => {
      const [a, b] = points[i];
      draw(
        part,
        kind,
        [
          [a, b, z0],
          [c, d, z0],
          [c, d, z1],
          [a, b, z1],
        ],
        [d - b, a - c, 0],
      );
    });
  const flat = (part, kind, points, z) =>
    face(
      part,
      kind,
      points.map(([X, Y]) => [X, Y, z]),
      [0, 0, 1],
    );
  const block = (part, kind, along, depth, height) => {
    walls(part, kind, outline(along, depth), height);
    flat(part, 'roofing-felt', rectangle(along, depth), height[1]);
  };
  /** A flat face in front of a front facade at depth v, and in front of an end wall at u (side: -1 east, 1 west). */
  const front = (part, kind, v, [u0, u1, z0, z1], o = FRAME, draw = face) =>
    draw(
      part,
      kind,
      rectangle([u0, u1], [z0, z1]).map(([X, Z]) => [X, v - o, Z]),
      [0, -1, 0],
    );
  const onSide = (part, kind, u, side, [v0, v1, z0, z1], o = FRAME) =>
    face(
      part,
      kind,
      rectangle([v0, v1], [z0, z1]).map(([Y, Z]) => [u + side * o, Y, Z]),
      [side, 0, 0],
    );
  /** Window frame with pane. drawAt: front or onSide with the wall already filled in. */
  const framedWindow = (drawAt, [a, b, z0, z1]) => {
    drawAt('window-frame', [a, b, z0, z1], FRAME);
    drawAt('glass', [a + REBATE, b - REBATE, z0 + REBATE, z1 - REBATE], PANE);
  };

  // The long wing
  const around = outline(wing.along, wing.depth); // front, west, back, east
  walls('wing', LIGHT, around.slice(0, 3), [0, wing.height], painted);
  walls('wing', LIGHT, around.slice(2), [0, wing.height]);
  const {
    width: windowWidth,
    upperSeries: [first, step, count],
    windows: extra,
    gableEnd,
  } = wingWindows;
  const west = wing.along[1];
  const highWindows = [
    ...Array.from({ length: count }, (_, i) => [first + i * step, ...wingWindows.upperHeight]),
    ...extra,
  ];
  const wingWindow = (part, u, height) =>
    framedWindow(
      (s, size, o) => front(part, s, wing.depth[0], size, o),
      [u - windowWidth / 2, u + windowWidth / 2, ...height],
    );
  const westWindow = (part, v, height) =>
    framedWindow(
      (s, size, o) => onSide(part, s, west, 1, size, o),
      [v - windowWidth / 2, v + windowWidth / 2, ...height],
    );
  for (const [u, ...height] of highWindows) wingWindow('wingWindows', u, height);
  for (const u of wingWindows.lowerPositions) wingWindow('wingWindows', u, wingWindows.lowerHeight);
  for (const v of gableEnd) westWindow('wingWindows', v, wingWindows.upperHeight);
  for (const door of wingWindows.doors) front('wingWindows', 'door', wing.depth[0], door);
  front('wingWindows', 'sail-stock', wing.depth[0], wingWindows.sign);

  // The sloped roof, with the triangular gable ends
  const [v0, v1] = wing.depth;
  const [ridgeV, ridgeZ] = wingRoof.ridge;
  const { eaves, overhang } = wingRoof;
  const slope = (ridgeZ - eaves) / (ridgeV - v0);
  const [a, b] = [wing.along[0] - overhang, west + overhang];
  for (const [edge, side] of [
    [v0 - overhang, -1],
    [v1 + overhang, 1],
  ]) {
    const z = eaves - overhang * slope;
    face(
      'wingRoof',
      'roof',
      [
        [a, edge, z],
        [b, edge, z],
        [b, ridgeV, ridgeZ],
        [a, ridgeV, ridgeZ],
      ],
      [0, side, 1],
    );
  }
  for (const [u, side] of [
    [wing.along[0], -1],
    [west, 1],
  ])
    face(
      'wingRoof',
      LIGHT,
      [
        [u, v0, eaves],
        [u, v1, eaves],
        [u, ridgeV, ridgeZ],
      ],
      [side, 0, 0],
    );
  block('chimney', DARK, chimney.along, chimney.depth, chimney.height);
  block('secondChimney', DARK, secondChimney.along, secondChimney.depth, secondChimney.height);
  const onRoof = skylight.height.map((z) => [v0 + (z - eaves) / slope, z + 0.06]);
  face(
    'skylight',
    'glass',
    rectangle(skylight.along, [0, 1]).map(([X, i]) => [X, ...onRoof[i]]),
    [0, -1, 1],
  );

  // The front annex: front with pediment, side walls, back wall and gable roof from front to back
  const [p0, p1] = frontAnnex.along;
  const [q0, q1] = frontAnnex.depth;
  const [mid, ridge] = frontAnnex.ridge;
  const frontEaves = frontAnnex.eaves;
  const edge = frontAnnex.parapet;
  const [left, tip, right] = frontAnnex.pediment;
  painted(
    'frontAnnex',
    FRONT,
    [[p0, 0], [p1, 0], [p1, edge], [right[0], edge], right, tip, left, [left[0], edge], [p0, edge]].map(([X, Z]) => [
      X,
      q0,
      Z,
    ]),
    [0, -1, 0],
  );
  walls(
    'frontAnnex',
    FRONT,
    [
      [p1, q0],
      [p1, q1],
    ],
    [0, frontEaves],
    painted,
  );
  walls(
    'frontAnnex',
    FRONT,
    [
      [p0, q1],
      [p0, q0],
    ],
    [0, frontEaves],
  );
  face(
    'frontAnnex',
    FRONT,
    [
      [p0, q1, 0],
      [p1, q1, 0],
      [p1, q1, frontEaves],
      [mid, q1, ridge],
      [p0, q1, frontEaves],
    ],
    [0, 1, 0],
  );
  for (const [u, side] of [
    [p0, -1],
    [p1, 1],
  ])
    face(
      'frontAnnex',
      'roof',
      [
        [u, q0, frontEaves],
        [u, q1, frontEaves],
        [mid, q1, ridge],
        [mid, q0, ridge],
      ],
      [side, 0, 1],
    );
  for (const [c, d] of frontAnnex.pilasters) front('frontAnnex', LIGHT, q0, [c, d, 0, edge], FRAME, painted);
  const half = frontAnnex.sidePilasterWidth / 2;
  for (const v of frontAnnex.sidePilasterPositions)
    onSide('frontAnnex', LIGHT, p0, -1, [v - half, v + half, 0, frontEaves]);
  for (const [u, width, bottom, upper] of frontAnnexOpenings.windows)
    framedWindow(
      (s, size, o) => front('frontAnnexOpenings', s, q0, size, o),
      [u - width / 2, u + width / 2, bottom, upper],
    );
  front('frontAnnexOpenings', 'door', q0, frontAnnexOpenings.door);
  [...frontAnnex.sidePilasterPositions, q1].forEach((v, i) => {
    const m = (v + (frontAnnex.sidePilasterPositions[i - 1] ?? q0)) / 2;
    for (const [width, bottom, upper] of frontAnnexOpenings.side)
      framedWindow(
        (s, size, o) => onSide('frontAnnexOpenings', s, p0, -1, size, o),
        [m - width / 2, m + width / 2, bottom, upper],
      );
  });

  framedWindow((s, size, o) => onSide('frontAnnexOpenings', s, p1, 1, size, o), frontAnnexOpenings.rightWindow);
  const raised = outline(sideWall.along, sideWall.depth);
  walls('sideWall', 'wall', raised.slice(0, 3), sideWall.height); // front and west: raised only after the painting
  walls('sideWall', FRONT, raised.slice(2), sideWall.height);
  flat('sideWall', 'roofing-felt', rectangle(sideWall.along, sideWall.depth), sideWall.height[1]);
  framedWindow((s, size, o) => onSide('sideWall', s, p1, 1, size, o), sideWall.rightWindow);

  // The porch: the east side falls against the front annex
  const [r0, r1] = porch.along;
  const [s0, s1] = porch.depth;
  walls(
    'porch',
    LIGHT,
    [
      [r0, s0],
      [r1, s0],
      [r1, s1],
    ],
    [0, porch.height],
    painted,
  );
  flat('porch', 'roofing-felt', rectangle(porch.along, porch.depth), porch.height);
  front('porch', 'door', s0, porch.door);
  onSide('porch', 'door', r1, 1, porch.sideDoor);

  // The workshops: per tooth glass on the north side, a closed sloped roof and the end faces
  const [depth, toRidge, low, top] = halls.size;
  for (const [u0, u1, starts] of halls.sections) {
    for (const s of starts) {
      face(
        'halls',
        'glass',
        [
          [u0, s, low],
          [u1, s, low],
          [u1, s + toRidge, top],
          [u0, s + toRidge, top],
        ],
        [0, -1, 1],
      );
      const end = s + depth;
      const [hu, hv] = end > hallCorner.corner[1] ? hallCorner.corner : [u1, end];
      const hz = low + ((end - hv) / (depth - toRidge)) * (top - low); // height of the roof where the slanted corner starts
      face(
        'halls',
        'roofing-felt',
        [
          [u0, s + toRidge, top],
          [u1, s + toRidge, top],
          [u1, hv, hz],
          [hu, end, low],
          [u0, end, low],
        ],
        [0, 1, 1],
      );
      for (const [u, side, v, z] of [
        [u0, -1, end, low],
        [u1, 1, hv, hz],
      ])
        face(
          'halls',
          HALL,
          [
            [u, s, 0],
            [u, v, 0],
            [u, v, z],
            [u, s + toRidge, top],
            [u, s, low],
          ],
          [side, 0, 0],
        );
      if (hu < u1)
        face(
          'hallCorner',
          HALL,
          [
            [u1, hv, 0],
            [hu, end, 0],
            [hu, end, low],
            [u1, hv, hz],
          ],
          [end - hv, u1 - hu, 0],
        );
    }
  }
  for (const [u0, u1, v, side] of halls.walls)
    walls(
      'halls',
      HALL,
      side < 0
        ? [
            [u0, v],
            [u1, v],
          ]
        : [
            [u1, v],
            [u0, v],
          ],
      [0, low],
    );
  walls('flatHall', HALL, [...flatHall.points, flatHall.points[0]], [0, flatHall.height]);
  flat('flatHall', 'cement', flatHall.points, flatHall.height);
  walls(
    'connectingRoof',
    HALL,
    [
      [connectingRoof.along[1], connectingRoof.depth[0]],
      [connectingRoof.along[1], connectingRoof.depth[1]],
    ],
    [0, connectingRoof.height],
  );
  flat('connectingRoof', 'roofing-felt', rectangle(connectingRoof.along, connectingRoof.depth), connectingRoof.height);
  block('smokestack', HALL, smokestack.along, smokestack.depth, smokestack.height);

  // From 1969: third storey (and the side wall of the front annex), structure on the roof, annex and wide chimney
  walls('addedStorey', 'wall', around.slice(0, 3), addedStorey.height); // built only after the painting
  walls('addedStorey', LIGHT, around.slice(2), addedStorey.height);
  walls('addedStorey', 'sail-stock', around, [addedStorey.height[1], addedStorey.cornice]);
  flat('addedStorey', 'roofing-felt', rectangle(wing.along, wing.depth), addedStorey.cornice);
  for (const [u] of highWindows) wingWindow('addedStorey', u, addedStorey.windowHeight);
  for (const v of gableEnd) westWindow('addedStorey', v, addedStorey.windowHeight);
  block('rooftopStructure', DARK, rooftopStructure.along, rooftopStructure.depth, rooftopStructure.height);
  const [c0, c1] = annex.along;
  const [d0, d1] = annex.depth;
  walls(
    'annex',
    LIGHT,
    [
      [c1, d0],
      [c1, d1],
      [c0, d1],
      [c0, d0],
    ],
    [0, annex.height],
  ); // the front falls against the wing
  flat('annex', 'roofing-felt', rectangle(annex.along, annex.depth), annex.height);
  for (const size of annex.windows) framedWindow((s, rect, o) => onSide('annex', s, c1, 1, rect, o), size);
  block('wideChimney', DARK, wideChimney.along, wideChimney.depth, wideChimney.height);

  return { faces, evidence, years };
}
