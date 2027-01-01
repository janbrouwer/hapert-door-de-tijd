// Makes the faces of the Protestant church from the sizes in data/ (survey of 1941), with how certain each face is.
//
// All in meters. u runs to the right for someone standing in front of the church, y from the front to the back, z up
// from the ground. u = 0 is the middle of the front. Walls, roof, turret and dormer are shapes; the rest lies flat on the wall.
import { arch, makeFaces, rectangle } from './faces.js';

const [A, B, C, D, E] = [0.025, 0.037, 0.049, 0.061, 0.073]; // layers in meters in front of the wall, otherwise it flickers

/** x, y: middle of the floor plan. The z of the faces is in meters above the ground. */
export function church(x, y, { width, facing, parts }) {
  const { walls, roof, sideWindows, front, spire, dormer } = parts;
  const {
    length: L,
    shoulder: S,
    back,
    height: H,
    pilasterPosition,
    pilasterSize: [pilasterWidth, corner, outset],
  } = walls;
  const [right, inward] = [facing - 90, facing + 180].map((angle) => [
    Math.sin((angle * Math.PI) / 180),
    Math.cos((angle * Math.PI) / 180),
  ]);
  const world = ([u, v, z]) => [...[x, y].map((w, i) => w + u * right[i] + (v - L / 2) * inward[i]), z];
  const { faces, evidence, face, box, sideFace } = makeFaces(world, parts);

  // Walls: an outline with the pilasters as projections. First the right half from front to back, the left is its mirror image
  const w = width / 2;
  const backHalf = back / 2;
  const len = Math.hypot(w - backHalf, L - S);
  const slant = [(backHalf - w) / len, (L - S) / len]; // direction of the slanted side
  /** Pilaster around a rear corner. a: direction of the wall before it, b: after it. The wall looks to the right of that direction. */
  function aroundCorner([cu, cy], a, b) {
    const [na, nb] = [a, b].map(([du, dy]) => [dy, -du]);
    const point = (du, dy) => [cu + du, cy + dy];
    const farthest = outset / (1 + na[0] * nb[0] + na[1] * nb[1]);
    return [
      point(-corner * a[0], -corner * a[1]),
      point(-corner * a[0] + outset * na[0], -corner * a[1] + outset * na[1]),
      point((na[0] + nb[0]) * farthest, (na[1] + nb[1]) * farthest),
      point(corner * b[0] + outset * nb[0], corner * b[1] + outset * nb[1]),
      point(corner * b[0], corner * b[1]),
    ];
  }
  const half = [
    [w + outset, 0],
    [w + outset, pilasterWidth],
    [w, pilasterWidth],
    [w, pilasterPosition - pilasterWidth / 2],
    [w + outset, pilasterPosition - pilasterWidth / 2],
    [w + outset, pilasterPosition + pilasterWidth / 2],
    [w, pilasterPosition + pilasterWidth / 2],
    ...aroundCorner([w, S], [0, 1], slant),
    ...aroundCorner([backHalf, L], slant, [-1, 0]),
  ];
  const outline = [...half, ...half.map(([u, v]) => [-u, v]).reverse()];
  outline.forEach(([u0, y0], i) => {
    const [u1, y1] = outline[(i + 1) % outline.length];
    face(
      'walls',
      'brick',
      [
        [u0, y0, 0],
        [u1, y1, 0],
        [u1, y1, H],
        [u0, y0, H],
      ],
      [y1 - y0, u0 - u1, 0],
    );
  });

  // Roof: two rings (eaves and bend) and the ridge
  const ring = ([h, frontY, kneeV, halfBack, end], z) => [
    [h, frontY, z],
    [h, kneeV, z],
    [halfBack, end, z],
    [-halfBack, end, z],
    [-h, kneeV, z],
    [-h, frontY, z],
  ];
  const [eaves, bend] = [ring(roof.foot, roof.eaves), ring(roof.shoulder, roof.bend)];
  const [n0, n1] = roof.along.map((v) => [0, v, roof.ridge]);
  const outward = (i, rings) => {
    const [a, b] = [rings[i], rings[(i + 1) % 6]];
    return [b[1] - a[1], a[0] - b[0], 1];
  };
  for (let i = 0; i < 6; i++)
    face('roof', 'slate', [eaves[i], eaves[(i + 1) % 6], bend[(i + 1) % 6], bend[i]], outward(i, eaves));
  [[n1, n0], [n1], [n1], [n1], [n0, n1], [n0]].forEach((top, i) =>
    face('roof', 'slate', [bend[i], bend[(i + 1) % 6], ...top], outward(i, bend)),
  );
  face('roof', 'slate', eaves, [0, 0, -1]); // the underside of the overhang

  /** Window with a round arch: brick arch, dark reveal, narrow wooden frame, glass, thin glazing bars and a sill. */
  const [soldierCourse, reveal, sill] = sideWindows.arch;
  function archedWindow(draw, um, width, bottom, top, columns, rows) {
    const r = width / 2;
    const springing = top - r;
    draw('soldier-course', arch(um, width + 2 * soldierCourse, springing, springing), A);
    draw('reveal', arch(um, width + 2 * reveal, bottom - sill, springing), B);
    draw('stone', rectangle(um - r - reveal, um + r + reveal, bottom - sill, bottom), C);
    draw('window-wood', arch(um, width, bottom, springing), C);
    const border = 0.035;
    const g = r - border;
    draw('church-glass', arch(um, 2 * g, bottom + border, springing), D);
    const barHalfWidth = 0.01;
    for (let i = 1; i < columns; i++) {
      const a = -g + (i * 2 * g) / columns;
      draw(
        'window-wood',
        rectangle(um + a - barHalfWidth, um + a + barHalfWidth, bottom + border, springing + Math.sqrt(g * g - a * a)),
        E,
      );
    }
    for (let i = 1; i < rows; i++) {
      const z = bottom + (i * (top - bottom)) / rows;
      const a = z > springing ? Math.sqrt(g * g - (z - springing) ** 2) : g;
      draw('window-wood', rectangle(um - a, um + a, z - barHalfWidth, z + barHalfWidth), E);
    }
  }

  // Side walls and slanted sides, left and right the same
  const [sidePanelWidth, sidePanelBottom, sidePanelTop] = sideWindows.panel;
  for (const s of [-1, 1]) {
    for (const [mid, width, bottom, top] of sideWindows.openings)
      archedWindow(sideFace('sideWindows', [s * w, mid], [s, 0]), 0, width, bottom, top, 5, 7);
    archedWindow(
      sideFace('sideWindows', [(s * (w + backHalf)) / 2, (S + L) / 2], [s * slant[1], -slant[0]]),
      0,
      sidePanelWidth,
      sidePanelBottom,
      sidePanelTop,
      3,
      7,
    );
  }

  // Front
  const onFront = sideFace('front', [0, 0], [0, -1]);
  for (const [um, width, bottom, top] of front.openings) archedWindow(onFront, um, width, bottom, top, 4, 4);
  // Cement centerpiece: a flat panel with a band above it. Of the pilasters you only see the inner edge
  const [panelWidth, panelTop, bandTop, bandWidth] = front.cement;
  onFront('cement', rectangle(-panelWidth / 2, panelWidth / 2, 0, panelTop), A);
  onFront('cement', rectangle(-bandWidth / 2, bandWidth / 2, panelTop, bandTop), A);
  onFront('plinth', rectangle(-bandWidth / 2, bandWidth / 2, panelTop - 0.02, panelTop + 0.02), B);
  for (const s of [-1, 1])
    onFront('plinth', rectangle(s * front.pilasters - 0.01, s * front.pilasters + 0.01, 0, panelTop - 0.02), B);

  // Door of planks under a beam, with a plastered arch above it
  const [surroundWidth, surroundSpringing, surroundTop] = front.surround;
  onFront('plinth', arch(0, surroundWidth, 0, surroundSpringing, surroundTop), B);
  onFront('cement', arch(0, surroundWidth - 0.06, 0, surroundSpringing, surroundTop - 0.03), C);
  const [tympanumWidth, tympanumBottom, tympanumTop] = front.tympanum;
  onFront('plaster', arch(0, tympanumWidth, tympanumBottom, tympanumBottom, tympanumTop), D);
  const [beamWidth, beamBottom, beamTop] = front.beam;
  onFront('old-wood', rectangle(-beamWidth / 2, beamWidth / 2, beamBottom, beamTop), D);
  const [doorWidth, doorBottom, doorTop, shadow] = front.door;
  onFront('church-door', rectangle(-doorWidth / 2, doorWidth / 2, doorBottom, doorTop), D);
  onFront('interior', rectangle(-doorWidth / 2, doorWidth / 2, doorTop - shadow, doorTop), E);
  for (let i = 1; i < 6; i++) {
    // 6 planks, the middle seam is the one between the two doors
    const um = -doorWidth / 2 + (i * doorWidth) / 6;
    const half = i === 3 ? 0.0175 : 0.01;
    onFront('plinth', rectangle(um - half, um + half, doorBottom, doorTop - shadow), E);
  }
  const [stepWidth, stepHeight] = front.threshold;
  onFront('stone', rectangle(-stepWidth / 2, stepWidth / 2, 0, stepHeight), D);

  // Above the door a shield on the arch, with a vase with a flame above it
  const [shieldWidth, shieldBottom, shieldTop] = front.shield;
  onFront(
    'plinth',
    arch(0, shieldWidth, -shieldTop, -(shieldBottom + shieldWidth / 2), -shieldBottom).map(([a, z]) => [a, -z]),
    E,
  );
  const vaseRight = front.vase.map(([across, z]) => [across / 2, z]);
  onFront(
    'plinth',
    [
      ...vaseRight,
      ...vaseRight
        .filter(([a]) => a > 0)
        .map(([a, z]) => [-a, z])
        .reverse(),
    ],
    E,
  );

  // Cornice and triangular pediment. The pediment runs into the roof with two faces: to the bend, and then to the ridge of the pediment
  const [corniceWidth, corniceBottom] = front.mainCornice;
  const [gableWidth, gableBottom, gableTop] = front.pediment;
  const frontPlane = -roof.foot[1]; // this far the cornice and the pediment stand in front of the wall, flush with the eaves
  box('front', 'cement', [-corniceWidth / 2, corniceWidth / 2], [-frontPlane, 0], [corniceBottom, roof.eaves - 0.005]); // just below the underside of the roof
  onFront(
    'cement',
    [
      [-gableWidth / 2, gableBottom],
      [gableWidth / 2, gableBottom],
      [0, gableTop],
    ],
    frontPlane,
  );
  const [halfGable, gableRise] = [gableWidth / 2, gableTop - gableBottom];
  const len2 = Math.hypot(halfGable, gableRise);
  /** The triangle inside the pediment, the same distance (d) from the sides everywhere. */
  const insideTop = (d) => [
    [-(halfGable - (d * (halfGable + len2)) / gableRise), gableBottom + d],
    [halfGable - (d * (halfGable + len2)) / gableRise, gableBottom + d],
    [0, gableTop - (d * len2) / halfGable],
  ];
  front.pedimentInsets.forEach((d, i) => onFront(i ? 'cement' : 'plinth', insideTop(d), frontPlane + [A, B][i]));
  const [, bendY, bendZ] = bend[0];
  const atRidge = bendY + ((gableTop - bendZ) / (roof.ridge - bendZ)) * (n0[1] - bendY);
  const atBendU = ((gableTop - roof.bend) / (gableTop - gableBottom)) * (gableWidth / 2);
  for (const s of [-1, 1]) {
    face(
      'front',
      'slate',
      [
        [0, -frontPlane, gableTop],
        [(s * gableWidth) / 2, -frontPlane, gableBottom],
        [s * atBendU, bendY, roof.bend],
        [0, atRidge, gableTop],
      ],
      [s * (gableTop - gableBottom), 0, gableWidth / 2],
    );
  }

  // Turret, the front side straight ahead
  const { sides } = spire;
  const ANGLE = (2 * Math.PI) / sides;
  const polygon = (h, z) =>
    Array.from({ length: sides }, (_, k) => {
      const t = (k + 0.5) * ANGLE;
      const r = h / Math.cos(ANGLE / 2);
      return [r * Math.sin(t), spire.position - r * Math.cos(t), z];
    });
  function disc(kind, [h0, z0], [h1, z1]) {
    const [a, b] = [polygon(h0, z0), polygon(h1, z1)];
    for (let k = 0; k < sides; k++)
      face(
        'spire',
        kind,
        [a[(k + sides - 1) % sides], a[k], b[k], b[(k + sides - 1) % sides]],
        [Math.sin(k * ANGLE), -Math.cos(k * ANGLE), 0],
      );
  }
  const block = (kind, [h, z0, z1]) => {
    disc(kind, [h, z0], [h, z1]);
    face('spire', kind, polygon(h, z1), [0, 0, 1]);
  };
  block('old-wood', spire.foot);
  block('wood', spire.edge);
  // The open storey: a square post on every corner, with its outside at half the width
  const [uprightHalf, thickness, uprightBottom, uprightTop] = spire.uprights;
  const radius = (uprightHalf - (thickness / 2) * Math.sin(ANGLE / 2)) / Math.cos(ANGLE / 2) - thickness / 2;
  for (let k = 0; k < sides; k++) {
    const n = [Math.sin((k + 0.5) * ANGLE), -Math.cos((k + 0.5) * ANGLE)];
    for (const [nx, ny] of [n, [-n[1], n[0]], [-n[0], -n[1]], [n[1], -n[0]]]) {
      sideFace(
        'spire',
        [n[0] * radius + (nx * thickness) / 2, spire.position + n[1] * radius + (ny * thickness) / 2],
        [nx, ny],
      )('old-wood', rectangle(-thickness / 2, thickness / 2, uprightBottom, uprightTop), 0);
    }
  }
  // The bell on a beam across the church
  const [bellBeamHalf, bellBeamDepth, bellBeamBottom, bellBeamTop] = spire.beam;
  box(
    'spire',
    'wood',
    [-bellBeamHalf, bellBeamHalf],
    [spire.position - bellBeamDepth / 2, spire.position + bellBeamDepth / 2],
    [bellBeamBottom, bellBeamTop],
  );
  spire.bell.slice(1).forEach((bottom, i) => disc('iron', bottom, spire.bell[i]));
  face('spire', 'iron', polygon(...spire.bell.at(-1)), [0, 0, -1]);
  spire.cornice.slice(1).forEach((upper, i) => disc('wood', spire.cornice[i], upper));
  face('spire', 'wood', polygon(...spire.cornice[0]), [0, 0, -1]);
  face('spire', 'wood', polygon(...spire.cornice.at(-1)), [0, 0, 1]);
  spire.helm.slice(1).forEach((upper, i) => disc('lead', spire.helm[i], upper));
  face('spire', 'lead', polygon(...spire.helm.at(-1)), [0, 0, 1]);

  // Rear dormer: a hatch, with a small roof that runs at a slant into the rear roof
  const [hatchWidth, hatchBottom, hatchTop, crest, from] = dormer.size;
  const [, ay] = bend[2]; // the dormer sits in the upper, steep part of the rear roof
  const zFoot = roof.bend + ((from - ay) / (n1[1] - ay)) * (roof.ridge - roof.bend);
  const [u, yn] = [hatchWidth / 2, ay + ((crest - roof.bend) / (roof.ridge - roof.bend)) * (n1[1] - ay)];
  const hatch = sideFace('dormer', [0, from], [0, 1]);
  hatch('window-frame', rectangle(-u, u, zFoot, hatchTop), 0);
  hatch('wood', rectangle(-u + 0.05, u - 0.05, hatchBottom, hatchTop - 0.05), A);
  face(
    'dormer',
    'slate',
    [
      [-u, from, hatchTop],
      [u, from, hatchTop],
      [u, yn, crest],
      [-u, yn, crest],
    ],
    [0, 0, 1],
  );
  for (const s of [-1, 1])
    face(
      'dormer',
      'slate',
      [
        [s * u, from, zFoot],
        [s * u, from, hatchTop],
        [s * u, yn, crest],
      ],
      [s, 0, 0],
    );

  return { faces, evidence };
}
