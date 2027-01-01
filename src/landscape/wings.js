// Makes the faces of a building of separate wings with the sizes from data/, with how certain each face is and in which years you see it.
//
// All in meters. u and v lie as in severinus-church.js: along the building and across it, from the origin x, y. z up.
// Every wing is a closed box down to the ground: when the neighbour comes or goes, no hole remains.
// shortcut: overhang only on a roof with a ridge, and without checking that the corners of a roof face lie in one plane; add it for a skewed wing.
import { CERTAINTY } from '../stories/claims.js';
import { makeFaces, rectangle } from './faces.js';

const [A, B, C] = [0.03, 0.045, 0.06]; // this far the layers lie in front of the wall, in meters; if they coincide, the image flickers
const WALL_KINDS = ['dark-brick', 'red-brick', 'light-brick', 'brown-brick']; // the first one is what you get if you fill in nothing
const ROOF_KINDS = ['roof', 'slate', 'orange-tiles'];
const NARROW = ['left', 'right', 'center'];
const FLAT_SHAPE_KINDS = ['reveal', 'stone', 'cornice'];
const [FRAME, BAR] = [0.07, 0.07]; // width of the window frame and of a glazing bar

/** The glazing bars in a window, without overlap. narrow: on which side the narrow pane is; with "center" only the horizontal ones. Sizes measured on the photos, see mariaschool in docs/models.md. */
function drawGlazingBars(draw, [s0, s1, bottom, upper], narrow, extra) {
  const [width, height] = [s1 - s0, upper - bottom];
  const [low, higher] = [bottom + 0.215 * height, upper - 0.195 * height];
  const bar = (...size) => draw('window-frame', rectangle(...size), C, extra);
  for (const z of [low, higher]) bar(s0 + FRAME, s1 - FRAME, z - BAR / 2, z + BAR / 2);
  if (narrow === 'center') return;
  for (const [part, z0, z1] of [
    [0.61, bottom + FRAME, low - BAR / 2],
    [0.37, low + BAR / 2, higher - BAR / 2],
    [0.61, higher + BAR / 2, upper - FRAME],
  ]) {
    const s = narrow === 'left' ? s0 + part * width : s1 - part * width;
    bar(s - BAR / 2, s + BAR / 2, z0, z1);
  }
}

/** facing: compass bearing of the side where u starts. u runs straight away from there, v is at a right angle to the left. */
export function wings(x, y, { facing, parts }) {
  const radians = (facing * Math.PI) / 180;
  const [eu, ev] = [
    [-Math.sin(radians), -Math.cos(radians)],
    [Math.cos(radians), -Math.sin(radians)],
  ];
  // A part with `attachedTo` is there in the years of its wing; its own years may only make that shorter
  const merged = Object.fromEntries(
    Object.entries(parts).map(([part, d]) => [
      part,
      d.attachedTo ? { ...d, years: { ...parts[d.attachedTo]?.years, ...d.years } } : d,
    ]),
  );
  const { faces, evidence, years, face, sideFace } = makeFaces(
    ([u, v, z]) => [x + u * eu[0] + v * ev[0], y + u * eu[1] + v * ev[1], z],
    merged,
  );

  /** The sides of a wing that runs counterclockwise. draw: on the wall, with points [meters from the first corner, z]. */
  const wallSides = (part, outline) =>
    outline.map((a, i) => {
      const b = outline[(i + 1) % outline.length];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const along = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      const n = [along[1], -along[0]];
      const draw = sideFace(part, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], n);
      return {
        a,
        l,
        along,
        n,
        draw: (kind, points, o = 0, extra) =>
          draw(
            kind,
            points.map(([s, z]) => [s - l / 2, z]),
            o,
            extra,
          ),
      };
    });

  /** The walls and the roof of a wing. */
  function buildWing(
    part,
    {
      outline,
      eaves,
      ridge,
      ridgeLine,
      wall = WALL_KINDS[0],
      whiteSides = [],
      whiteFrom,
      years: span = {},
      roof = 'roof',
      overhang = [0, 0, 0, 0],
      raisedGable,
    },
    walls,
    fail,
  ) {
    if (!(Array.isArray(whiteSides) && whiteSides.every((i) => walls[i])))
      fail('whiteSides is a list of numbers of sides that exist');
    if (!ROOF_KINDS.includes(roof)) fail(`roof "${roof}" does not exist, choose from: ${ROOF_KINDS.join(', ')}`);
    if (!WALL_KINDS.includes(wall)) fail(`wall "${wall}" does not exist, choose from: ${WALL_KINDS.join(', ')}`);
    if (
      whiteFrom !== undefined &&
      !(Number.isInteger(whiteFrom) && whiteSides.length && !(whiteFrom <= span.from) && !(whiteFrom > span.to))
    )
      fail('whiteFrom is a year after the start of the wing and not after its end, and goes with whiteSides');
    if (!(Array.isArray(overhang) && overhang.length === 4 && overhang.every((o) => typeof o === 'number' && o >= 0)))
      fail('overhang is a list of four numbers of 0 or more, one per side');
    /** Side i as a wall. If it turns white later, it is two faces that follow each other in time. */
    const drawWall = (i, points) => {
      const draw = (kind, extra) => walls[i].draw(kind, points, 0, extra);
      if (!whiteSides.includes(i)) draw(wall);
      else if (whiteFrom === undefined) draw('wall');
      else {
        draw(wall, { to: whiteFrom - 1 });
        draw('wall', { from: whiteFrom });
      }
    };
    if (raisedGable && (ridge === undefined || ![1, 3].includes(raisedGable.sideNumber)))
      fail('raisedGable is only possible on a gable end: side 1 or 3 of a roof with a ridge');
    if (overhang[raisedGable?.sideNumber] > 0) fail('there can be no overhang on the side of a raisedGable');
    if (ridge === undefined) {
      if (typeof eaves !== 'number' || ridgeLine)
        fail('without a ridge the roof is flat: eaves at one height and no ridgeLine');
      for (const [i, { l }] of walls.entries()) drawWall(i, rectangle(0, l, 0, eaves));
      if (overhang.some((o) => o > 0)) fail('overhang is only possible on a roof with a ridge');
      return face(
        part,
        'roofing-felt',
        outline.map((p) => [...p, eaves]),
        [0, 0, 1],
      );
    }
    if (outline.length !== 4) fail('a roof with a ridge is only possible on four corners');
    const [eaves0, eaves2] = [eaves].flat().length === 2 ? eaves : [eaves, eaves];
    if (!(ridgeLine?.length === 2 && ridge > eaves0 && ridge > eaves2))
      fail('a ridge needs a ridgeLine of two points and lower eaves');
    /** How many meters p lies inside side i. */
    const inside = (i, [u, v]) => (walls[i].a[0] - u) * walls[i].n[0] + (walls[i].a[1] - v) * walls[i].n[1];
    const [r0, r1] = ridgeLine;
    const skewed = Math.abs((r1[0] - r0[0]) * walls[0].along[1] - (r1[1] - r0[1]) * walls[0].along[0]) > 0.1;
    const outside =
      ridgeLine.some((r) => inside(0, r) <= 0 || inside(2, r) <= 0) || inside(3, r0) < -0.01 || inside(1, r1) < -0.01;
    if (skewed || outside || inside(3, r0) > inside(3, r1))
      fail('the ridge runs along side 0, inside the walls, with the first point on the side of the last corner');

    const height = [eaves0, eaves0, eaves2, eaves2];
    const [top0, top1] = ridgeLine.map((p) => [...p, ridge]);
    const sloped = { 1: inside(1, r1) >= 0.01, 3: inside(3, r0) >= 0.01 };
    /** How many meters the roof edge at side 0 or 2 drops because of the overhang. */
    const drop = (sideNumber) => (overhang[sideNumber] * (ridge - height[sideNumber])) / inside(sideNumber, r0);
    if (
      overhang.some((o) => o > 0) &&
      (sloped[1] || sloped[3]) &&
      !(eaves0 === eaves2 && Math.abs(drop(0) - drop(2)) < 0.01)
    )
      fail(
        'overhang with a sloped end is only possible if the roof starts at the same height on sides 0 and 2 and drops equally far',
      );
    for (const i of [1, 3])
      if (sloped[i] && overhang[i] > 0)
        fail('the overhang of a sloped end follows from sides 0 and 2: fill in 0 there');
    for (const i of [0, 2]) drawWall(i, rectangle(0, walls[i].l, 0, height[i]));
    // The short sides: a gable end if the ridge runs to the wall, otherwise a sloped roof face
    for (const [i, end, r] of [
      [1, 1, r1],
      [3, 3, r0],
    ]) {
      const { a, l, along, n } = walls[i];
      const next = (i + 1) % 4;
      const gableTop = !sloped[end];
      const points = [
        [0, 0],
        [l, 0],
        [l, height[next]],
        [0, height[i]],
      ];
      if (gableTop) points.splice(3, 0, [(r[0] - a[0]) * along[0] + (r[1] - a[1]) * along[1], ridge]);
      if (raisedGable?.sideNumber === i) {
        const { edge: line, thickness } = raisedGable;
        if (
          !gableTop ||
          !(thickness > 0) ||
          !(line?.length > 2) ||
          Math.abs(line[0][0]) > 0.01 ||
          Math.abs(line.at(-1)[0] - l) > 0.01 ||
          line.some(([s, z], j) => !(z >= Math.max(height[i], height[next])) || (j && s < line[j - 1][0]))
        )
          fail('raisedGable has a thickness and an edge above the eaves, from one corner of a gable end to the other');
        const at = ([s, z], o) => [a[0] + s * along[0] - o * n[0], a[1] + s * along[1] - o * n[1], z];
        const upper = [[0, height[i]], ...line, [l, height[next]]];
        points.splice(2, Infinity, ...[...upper].reverse());
        face(
          part,
          wall,
          upper.map((p) => at(p, thickness)),
          [-n[0], -n[1], 0],
        );
        for (const [j, p] of upper.slice(0, -1).entries()) {
          const q = upper[j + 1];
          const [ds, dz] = [q[0] - p[0], q[1] - p[1]];
          face(
            part,
            wall,
            [at(p, 0), at(q, 0), at(q, thickness), at(p, thickness)],
            [-dz * along[0], -dz * along[1], ds],
          );
        }
      }
      drawWall(i, points);
    }
    /** A point of the roof, m meters further along the ridge: this is how the roof runs past a gable end. */
    const alongRidge = ([u, v, z], m) => [u + m * walls[0].along[0], v + m * walls[0].along[1], z];
    // At a sloped end the roof runs on down to the same height as at sides 0 and 2
    // Behind a raisedGable the roof only starts at the back, otherwise it shows through the wall as a thin line
    const beyond = (i, r) =>
      sloped[i]
        ? (drop(0) * inside(i, r)) / (ridge - eaves0)
        : raisedGable?.sideNumber === i
          ? -raisedGable.thickness
          : overhang[i];
    const [beyond1, beyond3] = [beyond(1, r1), -beyond(3, r0)];
    /** Corner i of the roof: past side 0 or 2 the edge drops further along the slope. */
    const edge = (i) => {
      const sideNumber = i < 2 ? 0 : 2;
      const { n } = walls[sideNumber];
      const o = overhang[sideNumber];
      const [u, v] = outline[i];
      const z = height[i] - drop(sideNumber);
      return alongRidge([u + o * n[0], v + o * n[1], z], i === 1 || i === 2 ? beyond1 : beyond3);
    };
    const [end0, end1] = [sloped[3] ? top0 : alongRidge(top0, beyond3), sloped[1] ? top1 : alongRidge(top1, beyond1)];
    for (const [i, top] of [
      [1, top1],
      [3, top0],
    ])
      if (sloped[i]) face(part, roof, [edge(i), edge((i + 1) % 4), top], [...walls[i].n, 1]);
    face(part, roof, [edge(0), edge(1), end1, end0], [...walls[0].n, 1]);
    face(part, roof, [edge(2), edge(3), end0, end1], [...walls[2].n, 1]);
  }

  for (const [part, d] of Object.entries(merged)) {
    const fail = (message) => {
      throw new Error(`part ${part}: ${message}`);
    };
    const { outline } = (d.attachedTo ? merged[d.attachedTo] : d) ?? {};
    if (!outline) fail('has no outline, and no "attachedTo" with the name of a wing');
    if (
      !(
        outline.reduce((s, [u, v], i) => {
          const [p, q] = outline[(i + 1) % outline.length];
          return s + u * q - p * v;
        }, 0) > 0
      )
    )
      fail('the outline does not run counterclockwise');
    if (d.attachedTo && CERTAINTY[d.certainty] > CERTAINTY[merged[d.attachedTo].certainty])
      fail('is more certain than the wing it is on');
    if (
      d.attachedTo &&
      (d.years.from < merged[d.attachedTo].years?.from || d.years.to > merged[d.attachedTo].years?.to)
    )
      fail('is there in years in which the wing it is on is not');
    const walls = wallSides(part, outline);
    if (!d.attachedTo) buildWing(part, d, walls, fail);
    const { glazingBarsFrom, years: span = {} } = d;
    if (
      (d.openings ?? []).some((o) => o[5] !== undefined)
        ? !(Number.isInteger(glazingBarsFrom) && !(glazingBarsFrom < span.from) && !(glazingBarsFrom > span.to))
        : glazingBarsFrom !== undefined
    )
      fail('glazingBarsFrom is a year in which the part is there, and goes with an opening with a sixth value');
    for (const [sideNumber, along, width, bottom, upper, narrow] of d.openings ?? []) {
      if (!walls[sideNumber]) fail(`side ${sideNumber} does not exist`);
      const [s0, s1] = [along - width / 2, along + width / 2];
      const { draw, l } = walls[sideNumber];
      if (s0 < 0 || s1 > l) fail(`an opening sticks out past the end of side ${sideNumber}`);
      if (!(upper > bottom && width > 0)) fail(`an opening on side ${sideNumber} has no height or width`);
      if (narrow !== undefined && !(NARROW.includes(narrow) && bottom !== 0))
        fail(`the sixth value of a window may only be: ${NARROW.join(', ')}`);
      if (bottom === 0) draw('door', rectangle(s0, s1, bottom, upper), A);
      else {
        draw('window-frame', rectangle(s0, s1, bottom, upper), A);
        draw('glass', rectangle(s0 + FRAME, s1 - FRAME, bottom + FRAME, upper - FRAME), B);
        if (narrow) drawGlazingBars(draw, [s0, s1, bottom, upper], narrow, { from: glazingBarsFrom });
      }
    }
    // Flat shapes on a wall, each one layer in front of the previous one, so that they may overlap
    for (const [i, [sideNumber, kind, points]] of (d.flatShapes ?? []).entries()) {
      const wall = walls[sideNumber];
      if (
        !(
          wall &&
          FLAT_SHAPE_KINDS.includes(kind) &&
          points?.length >= 3 &&
          points.every(([s, z]) => s >= 0 && s <= wall.l && Number.isFinite(z))
        )
      )
        fail(
          `flat shape ${i + 1} needs an existing side, a kind from ${FLAT_SHAPE_KINDS.join(', ')} and at least three points within that side`,
        );
      wall.draw(kind, points, A + 0.015 * i);
    }
  }

  return { faces, evidence, years };
}
