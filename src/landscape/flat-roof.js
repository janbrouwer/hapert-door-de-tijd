// Makes the faces of the flat-roofed building next to the mill from the sizes in data/, with how certain each face is.
//
// Works in meters. X runs from left to right along the front, from the road to the mill, Y to the back and Z
// up from the ground. The annex lies to the right of the high part.
import { makeFaces } from './faces.js';

const [FRAME, PANE, MULLION] = [0.03, 0.06, 0.08]; // the first two: meters in front of the wall, otherwise it flickers

/** x, y: middle of the high part. facing: compass bearing the front looks at. */
export function flatRoof(x, y, { facing, parts }) {
  const { building, openings, chimneys, annex, rearAnnex } = parts;
  const { length: L, depth: D, height: H, cornice: R } = building;
  const { length: annexLength, depth: annexDepth, ridge: annexRidge, eaves: annexEaves } = annex;
  const [ex, ey] = [facing - 90, facing + 180].map((angle) => [
    Math.sin((angle * Math.PI) / 180),
    Math.cos((angle * Math.PI) / 180),
  ]);
  const { faces, evidence, face, box } = makeFaces(
    ([X, Y, Z]) => [...[x, y].map((v, i) => v + (X - L / 2) * ex[i] + (Y - D / 2) * ey[i]), Z],
    parts,
  );
  const masonry = 'dark-brick';
  const front = (part, kind, [u0, u1, z0, z1], o) =>
    face(
      part,
      kind,
      [
        [u0, -o, z0],
        [u1, -o, z0],
        [u1, -o, z1],
        [u0, -o, z1],
      ],
      [0, -1, 0],
    );

  // The high part, with a light roof edge all around
  for (const [Y, side] of [
    [0, -1],
    [D, 1],
  ])
    face(
      'building',
      masonry,
      [
        [0, Y, 0],
        [L, Y, 0],
        [L, Y, H - R],
        [0, Y, H - R],
      ],
      [0, side, 0],
    );
  for (const [X, side] of [
    [0, -1],
    [L, 1],
  ])
    face(
      'building',
      masonry,
      [
        [X, 0, 0],
        [X, D, 0],
        [X, D, H - R],
        [X, 0, H - R],
      ],
      [side, 0, 0],
    );
  const edge = 0.13;
  box('building', 'cornice', [-edge, L + edge], [-edge, D + edge], [H - R, H - 0.01]);
  face(
    'building',
    'roofing-felt',
    [
      [-edge, -edge, H],
      [L + edge, -edge, H],
      [L + edge, D + edge, H],
      [-edge, D + edge, H],
    ],
    [0, 0, 1],
  );

  for (const size of openings.windows) {
    const [u0, u1, z0, z1, panes] = size;
    const b = (u1 - u0 - MULLION) / panes;
    front('openings', 'window-frame', size, FRAME);
    for (let i = 0; i < panes; i++)
      front('openings', 'glass', [u0 + MULLION + i * b, u0 + (i + 1) * b, z0 + MULLION, z1 - MULLION], PANE);
  }
  for (const size of openings.shutters) front('openings', 'green', size, FRAME);
  const {
    glazedFront: [p0, p1, bottom, upper],
    canopy,
    door: [d0, d1],
  } = openings.portal;
  front('openings', 'green', [p0, p1, 0, upper], FRAME);
  for (const [a, b] of [
    [p0 + MULLION, d0 - MULLION],
    [d1 + MULLION, p1 - MULLION],
  ])
    front('openings', 'glass', [a, b, bottom, upper], PANE);
  front('openings', 'door', [d0, d1, 0, upper], PANE);
  front('openings', 'cornice', [p0, p1, upper, canopy], FRAME);

  for (const [u0, u1, v0, v1, top] of chimneys.sizes) box('chimneys', masonry, [u0, u1], [v0, v1], [H, top]);

  // The annex slopes down to the mill, and behind the high part as a rear annex down to the back
  const end = L + annexLength;
  face(
    'annex',
    'slate',
    [
      [L, 0, annexRidge],
      [L, D, annexRidge],
      [end, annexDepth, annexEaves],
      [end, 0, annexEaves],
    ],
    [1, 0, 4],
  );
  face(
    'annex',
    masonry,
    [
      [L, 0, 0],
      [L, 0, annexRidge],
      [end, 0, annexEaves],
      [end, 0, 0],
    ],
    [0, -1, 0],
  );
  face(
    'annex',
    masonry,
    [
      [end, 0, 0],
      [end, annexDepth, 0],
      [end, annexDepth, annexEaves],
      [end, 0, annexEaves],
    ],
    [1, 0, 0],
  );
  front('annex', 'green', annex.door, FRAME);
  const start = L - rearAnnex.length;
  face(
    'rearAnnex',
    'slate',
    [
      [L, D, annexRidge],
      [start, D, annexRidge],
      [start, annexDepth, annexEaves],
      [end, annexDepth, annexEaves],
    ],
    [0, 1, 4],
  );
  face(
    'rearAnnex',
    masonry,
    [
      [start, annexDepth, 0],
      [end, annexDepth, 0],
      [end, annexDepth, annexEaves],
      [start, annexDepth, annexEaves],
    ],
    [0, 1, 0],
  );
  face(
    'rearAnnex',
    masonry,
    [
      [start, D, 0],
      [start, annexDepth, 0],
      [start, annexDepth, annexEaves],
      [start, D, annexRidge],
    ],
    [-1, 0, 0],
  );
  return { faces, evidence };
}
