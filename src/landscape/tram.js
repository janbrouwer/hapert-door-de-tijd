// Makes the faces of a standing steam tram on the track, from the sizes in data/, with how certain each face is and in which years you see it.
//
// Works per vehicle in meters: l forward, w to the left, z up from the ground.
// Limit 500 lines: one tram, the four vehicle shapes share one pen and one track.
import { makeFaces } from './faces.js';

const RAIL = 0.1; // top of the rail above the ground
const [A, B, C] = [0.012, 0.024, 0.036]; // layers on a wall, each with its own distance, otherwise it flickers

/** The sections of the track one after another, from west to east, as [x, y] in RD. */
export const trackLine = ({ sections }) =>
  sections
    .flatMap((d) => d.points)
    .filter((p, i, a) => !i || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > 0.01);

/** pointAt(s): the point s meters from the start. distanceOf(p): how far along the line the nearest point lies. */
function alongLine(p) {
  const s = [0];
  for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const pointAt = (d) => {
    let i = 1;
    while (i < s.length - 1 && s[i] < d) i++;
    const t = (d - s[i - 1]) / (s[i] - s[i - 1]);
    return [0, 1].map((k) => p[i - 1][k] + t * (p[i][k] - p[i - 1][k]));
  };
  const distanceOf = ([x, y]) => {
    let best = [Infinity, 0];
    for (let i = 1; i < p.length; i++) {
      const [ax, ay] = p[i - 1];
      const [dx, dy] = [p[i][0] - ax, p[i][1] - ay];
      const l = dx * dx + dy * dy;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l));
      const d = Math.hypot(x - ax - t * dx, y - ay - t * dy);
      if (d < best[0]) best = [d, s[i - 1] + t * Math.sqrt(l)];
    }
    return best[1];
  };
  return { pointAt, distanceOf };
}

/** Rectangle in a wall (a along the wall, z up) with top corners of radius r. If r is half the width, an arch. */
function arch(a0, a1, z0, z1, r) {
  const corner = (cx, from) =>
    Array.from({ length: 5 }, (_, i) => {
      const t = from + (i * Math.PI) / 8;
      return [cx + r * Math.cos(t), z1 - r + r * Math.sin(t)];
    });
  const left = corner(a0 + r, Math.PI / 2);
  const right = corner(a1 - r, 0);
  return [[a0, z0], [a1, z0], ...right, ...(a1 - a0 - 2 * r < 1e-9 ? left.slice(1) : left)];
}
const oval = (a, z, ra, rz) =>
  Array.from({ length: 16 }, (_, i) => [a + ra * Math.cos((i * Math.PI) / 8), z + rz * Math.sin((i * Math.PI) / 8)]);

/**
 * x, y: where the point `rd` (RD) lies in the world of the viewer. Also gives `axles` per face: the vehicle, with the
 * two points on the track where it stands on its wheels.
 */
export function tram(x, y, { track, sizes, trams, parts }, rd = trams[0].center) {
  const toWorld = (p) => [p[0] - rd[0] + x, p[1] - rd[1] + y];
  const line = alongLine(trackLine(track));
  let frame; // from (l, w, z) of the vehicle being built now to the world
  const model = makeFaces((p) => frame(p), parts);
  const axles = [];
  for (const { center, vehicles, years } of trams) {
    if (!Number.isInteger(years?.from) || !Number.isInteger(years?.to))
      throw new Error('every tram needs years: { from, to }');
    const lengths = vehicles.map((kind) => {
      if (!sizes[kind] || !SHAPES[kind]) throw new Error(`vehicle "${kind}" is missing sizes or a shape`);
      return sizes[kind].length;
    });
    let s = line.distanceOf(center) - lengths.reduce((a, b) => a + b, 0) / 2; // the first one stands on the west side
    vehicles.forEach((kind, i) => {
      const half = sizes[kind].wheelbase / 2;
      const m = s + lengths[i] / 2;
      s += lengths[i];
      const [a, b] = [m - half, m + half].map((d) => toWorld(line.pointAt(d))); // a is the front: the tram faces west
      const l = Math.hypot(a[0] - b[0], a[1] - b[1]);
      const ahead = [(a[0] - b[0]) / l, (a[1] - b[1]) / l];
      frame = ([u, w, z]) => [
        (a[0] + b[0]) / 2 + ahead[0] * u - ahead[1] * w,
        (a[1] + b[1]) / 2 + ahead[1] * u + ahead[0] * w,
        z,
      ];
      SHAPES[kind](pen(model), sizes[kind], track.gauge, parts);
      model.years.fill(years, axles.length); // the years belong to the tram, not to the part
      const vehicle = { a, b };
      while (axles.length < model.faces.length) axles.push(vehicle);
    });
  }
  const { faces, evidence, years } = model;
  return { faces, evidence, years, axles };
}

/** Drawing tools. `part` is the name of a part. */
function pen({ face, box }) {
  /** A flat face on a side wall ('side', at w = side * d) or end wall ('end', at l = side * d), with holes. */
  const wall = (part, kind, axis, side, d, ring, holes = []) => {
    const pointAt = axis === 'side' ? ([a, z]) => [a, side * d, z] : ([a, z]) => [side * d, a, z];
    face(
      part,
      kind,
      ring.map(pointAt),
      axis === 'side' ? [0, side, 0] : [side, 0, 0],
      holes.map((hole) => hole.map(pointAt)),
    );
  };
  const block = box;
  /** Cylinder along axis 0 (l), 1 (w) or 2 (z). c: the middle in the other two directions, in that order. */
  const cylinder = (part, kind, axis, c, r, [t0, t1], n = 16) => {
    const point = (t, i) => {
      const h = ((i + (axis === 2 ? 0.5 : 0)) * 2 * Math.PI) / n; // this way a wheel has a vertex exactly at the bottom
      const q = [
        c[0] + r * (axis === 2 ? Math.cos(h) : Math.sin(h)),
        c[1] + r * (axis === 2 ? Math.sin(h) : -Math.cos(h)),
      ];
      q.splice(axis, 0, t);
      return q;
    };
    const along = (sign) => [0, 1, 2].map((k) => (k === axis ? sign : 0));
    const ring = (t) => Array.from({ length: n }, (_, i) => point(t, i));
    face(part, kind, ring(t0), along(-1));
    face(part, kind, ring(t1), along(1));
    for (let i = 0; i < n; i++) {
      const quad = [point(t0, i), point(t0, i + 1), point(t1, i + 1), point(t1, i)];
      const outward = quad[0].map((v, k) => (k === axis ? 0 : (v + quad[1][k]) / 2 - c[k > axis ? k - 1 : k]));
      face(part, kind, quad, outward);
    }
  };
  /** A slightly curved roof with an edge that overhangs a little. */
  const roof = (part, l, width, eaves, top) => {
    const n = 10;
    const row = Array.from({ length: n + 1 }, (_, i) => {
      const t = -1 + (2 * i) / n;
      return [(t * width) / 2, eaves + (top - eaves) * (1 - t * t)];
    });
    for (let i = 0; i < n; i++) {
      const [[w0, z0], [w1, z1]] = [row[i], row[i + 1]];
      face(
        part,
        'tram-roof',
        [
          [-l, w0, z0],
          [-l, w1, z1],
          [l, w1, z1],
          [l, w0, z0],
        ],
        [0, (w0 + w1) / width / 4, 1],
      );
      for (const k of [-1, 1])
        wall(part, 'tram-trim', 'end', k, l + A, [
          [w0, z0 - 0.09],
          [w1, z1 - 0.09],
          [w1, z1],
          [w0, z0],
        ]);
    }
    for (const k of [-1, 1]) {
      wall(part, 'tram-roof', 'end', k, l, row);
      wall(part, 'tram-trim', 'side', k, width / 2, [
        [-l, eaves - 0.09],
        [l, eaves - 0.09],
        [l, eaves],
        [-l, eaves],
      ]);
    }
  };
  /** Wheels on the rails, with a flange on the inside that cannot be seen and so is not drawn. */
  const wheels = (part, positions, radius, gauge) => {
    for (const l of positions) {
      for (const k of [-1, 1]) {
        const w = (k * gauge) / 2;
        cylinder(part, 'iron', 1, [l, RAIL + radius], radius, [w - 0.05, w + 0.05]);
        cylinder(
          part,
          'tram-trim',
          1,
          [l, RAIL + radius],
          radius * 0.28,
          k > 0 ? [w + 0.05, w + 0.08] : [w - 0.08, w - 0.05],
          8,
        );
      }
      cylinder(part, 'iron', 1, [l, RAIL + radius], 0.05, [-gauge / 2, gauge / 2], 6);
    }
  };
  /** Buffer with coupling at both ends, from the body (l) to the end of the vehicle. */
  const buffers = (part, l, end, z) => {
    for (const k of [-1, 1]) {
      const from = (a, b) => (k > 0 ? [a, b] : [-b, -a]);
      block(part, 'iron', from(l, end - 0.06), [-0.07, 0.07], [z - 0.06, z + 0.06]);
      cylinder(part, 'iron', 0, [0, z], 0.17, from(end - 0.06, end), 12);
    }
  };
  return { wall, block, cylinder, roof, wheels, buffers };
}

const rectangle = (a0, a1, z0, z1) => [
  [a0, z0],
  [a1, z0],
  [a1, z1],
  [a0, z1],
];

const SHAPES = {
  // Closed tram locomotive: a box with real openings and skirts down to just above the rails
  locomotive(
    { wall, block, cylinder, roof, wheels, buffers },
    { length, width, height, wheelbase, wheelDiameter },
    gauge,
    { locomotive },
  ) {
    const L = length / 2 - 0.3;
    const W = width / 2;
    const eaves = height - 0.28;
    const foot = 0.24;
    const thickness = 0.07;
    const floorZ = 0.86;
    const rail = 1.68;
    wheels('locomotive', [-wheelbase / 2, wheelbase / 2], wheelDiameter / 2, gauge);
    // The openings as [from, to, bottom, top, radius of the top corners], for the hole and the frame around it.
    // In the data a minus sign means: from the other end of the wall
    const along =
      (half) =>
      ([from, to, ...rest]) => [...[from, to].map((d) => (d < 0 ? half + d : d - half)), ...rest];
    const openings = { sides: locomotive.openings.side.map(along(L)), ends: locomotive.openings.front.map(along(W)) };
    const [sides, ends] = [openings.sides, openings.ends].map((row) => row.map((o) => arch(...o)));
    for (const [axis, halfSpan, d, holes] of [
      ['side', L, W, sides],
      ['end', W, L, ends],
    ]) {
      for (const k of [-1, 1]) {
        wall('locomotive', 'locomotive-green', axis, k, d, rectangle(-halfSpan, halfSpan, foot, eaves), holes);
      }
    }
    // The inside: the same walls with the same holes, one wall thickness inward and turned to the middle
    for (const [axis, halfSpan, d, holes] of [
      ['side', L - thickness, W - thickness, sides],
      ['end', W - thickness, L - thickness, ends],
    ]) {
      for (const k of [-1, 1])
        wall('locomotive', 'interior', axis, -k, -d, rectangle(-halfSpan, halfSpan, floorZ, eaves), holes);
    }
    block(
      'locomotive',
      'iron',
      [-L + thickness, L - thickness],
      [-W + thickness, W - thickness],
      [floorZ - 0.08, floorZ],
    );
    // Frames around the openings, seams in the skirt and a rail under the windows
    const frame = (axis, k, d, [a0, a1, z0, z1, r], hole) =>
      wall(
        'locomotive',
        'locomotive-trim',
        axis,
        k,
        d + B,
        arch(a0 - 0.07, a1 + 0.07, z0 - 0.07, z1 + 0.07, r + 0.07),
        [hole],
      );
    for (const k of [-1, 1]) {
      openings.sides.forEach((o, i) => frame('side', k, W, o, sides[i]));
      openings.ends.forEach((o, i) => frame('end', k, L, o, ends[i]));
      for (const [axis, halfSpan, d] of [
        ['side', L, W],
        ['end', W, L],
      ]) {
        for (const z of [foot, rail, eaves - 0.12])
          wall('locomotive', 'locomotive-trim', axis, k, d + A, rectangle(-halfSpan, halfSpan, z, z + 0.07));
        for (const a of [-halfSpan, halfSpan - 0.08])
          wall('locomotive', 'locomotive-trim', axis, k, d + C, rectangle(a, a + 0.08, foot, eaves));
      }
      for (const a of [-L + 0.89, L - 0.94])
        wall('locomotive', 'locomotive-trim', 'side', k, W + A, rectangle(a, a + 0.06, foot, rail));
      // The oval plate, without text
      wall('locomotive', 'locomotive-trim', 'side', k, W + B, oval(0, 1.15, 0.36, 0.23));
      wall('locomotive', 'tram-panel', 'side', k, W + C, oval(0, 1.15, 0.29, 0.17));
      block('locomotive', 'iron', k > 0 ? [L, L + 0.08] : [-L - 0.08, -L], [-W + 0.08, W - 0.08], [0.5, 0.74]); // buffer beam
    }
    buffers('locomotive', L, length / 2, 0.62);
    roof('locomotive', L + 0.2, width + 0.24, eaves, height);
    cylinder('locomotive', 'iron', 2, [L - 0.75, 0], 0.15, [height - 0.06, height + 0.38], 12); // chimney
    cylinder('locomotive', 'iron', 2, [L - 0.75, 0], 0.2, [height + 0.38, height + 0.48], 12);

    // What you see through the openings: the horizontal boiler
    cylinder('boiler', 'boiler', 0, [0, 1.45], 0.46, [-0.45, L - 0.3]);
    cylinder('boiler', 'boiler', 2, [L - 0.75, 0], 0.13, [1.9, eaves], 8); // underside of the chimney

    // Invented: what else was on the boiler
    for (const l of [-0.2, 0.55, L - 0.45])
      cylinder('inventedLocomotiveDetails', 'iron', 0, [0, 1.45], 0.475, [l, l + 0.06]);
    block('inventedLocomotiveDetails', 'boiler', [-0.95, -0.45], [-0.55, 0.55], [floorZ, 2.1]); // firebox
    cylinder('inventedLocomotiveDetails', 'boiler', 2, [0.35, 0], 0.22, [1.9, 2.35], 12); // steam dome

    // Invented: lamps and handrails
    for (const k of [-1, 1]) {
      cylinder(
        'inventedLocomotiveDetails',
        'tram-panel',
        0,
        [0, 1.12],
        0.13,
        k > 0 ? [L + B, L + 0.14] : [-L - 0.14, -L - B],
        10,
      );
      for (const s of [-1, 1])
        for (const l of [-L + 1.12, L - 0.2])
          wall('inventedLocomotiveDetails', 'iron', 'side', s, W + C + A, rectangle(l - 0.03, l + 0.03, 1.75, 2.55));
    }
  },

  // Four-axle carriage with an open platform at each end
  carriage({ wall, block, roof, wheels, buffers }, { length, width, height, wheelbase, wheelDiameter }, gauge) {
    const L = length / 2 - 0.3;
    const W = width / 2;
    const eaves = height - 0.3;
    const cab = L - 0.95;
    const floorZ = 0.98;
    const [bottom, upper] = [1.72, 2.46];
    for (const m of [-wheelbase / 2, wheelbase / 2]) {
      wheels('carriage', [m - 0.65, m + 0.65], wheelDiameter / 2, gauge);
      for (const k of [-1, 1]) {
        const w = k > 0 ? [0.66, 0.74] : [-0.74, -0.66];
        block('carriage', 'iron', [m - 1.05, m + 1.05], w, [0.52, 0.68]); // side frame of the bogie
        for (const a of [-0.65, 0.65])
          block(
            'carriage',
            'tram-trim',
            [m + a - 0.12, m + a + 0.12],
            k > 0 ? [0.74, 0.8] : [-0.8, -0.74],
            [0.32, 0.58],
          ); // axle box
      }
      block('carriage', 'iron', [m - 0.22, m + 0.22], [-0.66, 0.66], [0.56, 0.78]);
    }
    block('carriage', 'iron', [-L, L], [-W + 0.1, W - 0.1], [0.78, floorZ]); // underframe and platform floor
    block('carriage', 'iron', [-wheelbase / 2 + 1.3, wheelbase / 2 - 1.3], [-0.3, 0.3], [0.45, 0.78]);
    // The body: a closed lower part, then the window plane in glass between the corner posts, then the upper edge
    for (const k of [-1, 1]) {
      wall('carriage', 'carriage', 'side', k, W, rectangle(-cab, cab, floorZ - 0.1, bottom));
      wall('carriage', 'tram-window', 'side', k, W - B, rectangle(-cab, cab, bottom, upper));
      wall('carriage', 'carriage', 'side', k, W, rectangle(-cab, cab, upper, eaves));
      wall('carriage', 'carriage', 'end', k, cab, rectangle(-W, W, floorZ - 0.1, bottom));
      wall('carriage', 'tram-window', 'end', k, cab - B, rectangle(-W, W, bottom, upper));
      wall('carriage', 'carriage', 'end', k, cab, rectangle(-W, W, upper, eaves));
      for (const s of [-1, 1]) {
        wall(
          'carriage',
          'carriage',
          'side',
          s,
          W,
          k > 0 ? rectangle(cab - 0.14, cab, bottom, upper) : rectangle(-cab, -cab + 0.14, bottom, upper),
        );
        wall(
          'carriage',
          'carriage',
          'end',
          k,
          cab,
          s > 0 ? rectangle(W - 0.14, W, bottom, upper) : rectangle(-W, -W + 0.14, bottom, upper),
        );
      }
      for (const z of [bottom - 0.08, upper])
        wall('carriage', 'carriage-trim', 'side', k, W + A, rectangle(-cab, cab, z, z + 0.08));
      wall('carriage', 'carriage-trim', 'side', k, W + A, rectangle(-cab, cab, floorZ - 0.1, floorZ + 0.02));
      // Open platform: a breastwork, a handrail and posts up to the roof
      const end = (a, b) => (k > 0 ? [a, b] : [-b, -a]);
      block('carriage', 'carriage', end(L - 0.07, L - 0.02), [-W + 0.06, W - 0.06], [floorZ, 1.68]);
      block('carriage', 'iron', end(L - 0.09, L), [-W + 0.02, W - 0.02], [1.98, 2.04]);
      for (const w of [-W + 0.02, -0.35, 0.29, W - 0.08])
        block('carriage', 'iron', end(L - 0.08, L - 0.02), [w, w + 0.06], [1.68, Math.abs(w) > 0.5 ? eaves : 1.98]);
      // Invented: the door in the end wall and the steps
      wall('inventedCarriageDetails', 'wagon-door', 'end', k, cab + B, rectangle(-0.36, 0.36, floorZ, upper));
      wall('inventedCarriageDetails', 'tram-window', 'end', k, cab + C, rectangle(-0.25, 0.25, bottom, upper - 0.1));
      for (const s of [-1, 1])
        for (const [z, w] of [
          [0.42, 0.12],
          [0.68, 0.04],
        ])
          block(
            'inventedCarriageDetails',
            'iron',
            end(cab + 0.1, L - 0.1),
            s > 0 ? [W - 0.22, W + w] : [-W - w, -W + 0.22],
            [z, z + 0.05],
          );
    }
    buffers('carriage', L, length / 2, 0.72);
    roof('carriage', L + 0.02, width + 0.18, eaves, height);
    // Invented: how many windows there were and the panels below them
    const windows = 10;
    const step = (2 * cab - 0.14) / windows;
    for (const k of [-1, 1]) {
      for (let i = 1; i < windows; i++)
        wall(
          'inventedCarriageDetails',
          'carriage',
          'side',
          k,
          W + B,
          rectangle(-cab + 0.07 + i * step - 0.06, -cab + 0.07 + i * step + 0.06, bottom, upper),
        );
      for (let i = 0; i <= windows; i++)
        wall(
          'inventedCarriageDetails',
          'carriage-trim',
          'side',
          k,
          W + A,
          rectangle(-cab + 0.07 + i * step - 0.03, -cab + 0.07 + i * step + 0.03, floorZ, bottom - 0.08),
        );
      wall(
        'inventedCarriageDetails',
        'carriage-trim',
        'side',
        k,
        W + C,
        rectangle(-cab, cab, upper - 0.22, upper - 0.16),
      ); // top lights
    }
  },

  closed({ wall, block, roof, wheels, buffers }, { length, width, height, wheelbase, wheelDiameter }, gauge) {
    const L = length / 2 - 0.3;
    const W = width / 2;
    const eaves = height - 0.26;
    underframe({ block, wheels, buffers }, { L, W, length, wheelbase, wheelDiameter }, gauge);
    block('wagon', 'wagon', [-L, L], [-W, W], [0.92, eaves]);
    roof('wagon', L + 0.08, width + 0.14, eaves, height);
    // Invented: planks, a sliding door and iron bands
    for (const k of [-1, 1]) {
      for (let z = 1.14; z < eaves - 0.1; z += 0.22) {
        wall('inventedWagonDetails', 'wagon-door', 'side', k, W + A, rectangle(-L, L, z, z + 0.05));
        wall('inventedWagonDetails', 'wagon-door', 'end', k, L + A, rectangle(-W, W, z, z + 0.05));
      }
      wall('inventedWagonDetails', 'wagon-door', 'side', k, W + B, rectangle(-0.75, 0.75, 0.96, eaves - 0.12));
      wall('inventedWagonDetails', 'iron', 'side', k, W + C, rectangle(-0.9, 0.9, eaves - 0.12, eaves - 0.05));
      for (const a of [-L + 0.06, -0.78, 0.7, L - 0.14])
        wall('inventedWagonDetails', 'iron', 'side', k, W + C, rectangle(a, a + 0.08, 0.92, eaves - 0.12));
    }
  },

  // Open wagon. height: top of the sides
  open({ wall, block, wheels, buffers }, { length, width, height, wheelbase, wheelDiameter }, gauge) {
    const L = length / 2 - 0.3;
    const W = width / 2;
    const thickness = 0.07;
    underframe({ block, wheels, buffers }, { L, W, length, wheelbase, wheelDiameter }, gauge);
    block('wagon', 'wagon-door', [-L + thickness, L - thickness], [-W + thickness, W - thickness], [0.92, 0.98]); // floor
    for (const k of [-1, 1]) {
      block('wagon', 'wagon', [-L, L], k > 0 ? [W - thickness, W] : [-W, -W + thickness], [0.92, height]);
      block(
        'wagon',
        'wagon',
        k > 0 ? [L - thickness, L] : [-L, -L + thickness],
        [-W + thickness, W - thickness],
        [0.92, height],
      );
      // Invented: planks and iron bands
      for (const z of [1.18, 1.44])
        wall('inventedWagonDetails', 'wagon-door', 'side', k, W + A, rectangle(-L, L, z, z + 0.05));
      for (const a of [-L + 0.06, -0.8, 0.72, L - 0.14])
        wall('inventedWagonDetails', 'iron', 'side', k, W + B, rectangle(a, a + 0.08, 0.92, height));
    }
  },
};

/** Wheels, axle boxes, beams and buffers of a two-axle goods wagon. */
function underframe({ block, wheels, buffers }, { L, W, length, wheelbase, wheelDiameter }, gauge) {
  wheels('wagon', [-wheelbase / 2, wheelbase / 2], wheelDiameter / 2, gauge);
  block('wagon', 'iron', [-L, L], [-W + 0.1, W - 0.1], [0.76, 0.92]);
  for (const l of [-wheelbase / 2, wheelbase / 2]) {
    for (const k of [-1, 1]) {
      block('wagon', 'tram-trim', [l - 0.13, l + 0.13], k > 0 ? [0.62, 0.7] : [-0.7, -0.62], [0.34, 0.62]);
      block('wagon', 'iron', [l - 0.45, l + 0.45], k > 0 ? [0.62, 0.68] : [-0.68, -0.62], [0.62, 0.76]); // spring
    }
  }
  buffers('wagon', L, length / 2, 0.72);
}
