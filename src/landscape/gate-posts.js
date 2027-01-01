// Makes the faces of the two gate posts, and the open gates if there were any, from the sizes in data/, with how certain each face is.
import { CERTAINTY } from '../stories/claims.js';

const COUNTS = { plate: 2, dome: 3, gate: 2 }; // sizes with more than one number
const BARS = 14; // per gate, the real number cannot be counted in the photos

/** On the plate a `dome`, or with `pyramid` a point of that height. gate: height at the post and at the free end, may be left out. x, y: middle of the opening. bearing: compass bearing of the path. The z of the faces is in meters above the ground. */
export function gatePosts(x, y, { bearing, opening, post, height, plate, dome, pyramid, gate, parts }) {
  for (const [key, measure] of Object.entries({
    bearing,
    opening,
    post,
    height,
    plate,
    ...(pyramid === undefined ? { dome } : { pyramid }),
    ...(gate && { gate }),
  })) {
    const numbers = [measure].flat();
    if (numbers.length !== (COUNTS[key] ?? 1) || !numbers.every(Number.isFinite))
      throw new Error(`size "${key}" is missing or wrong`);
  }
  for (const part of ['posts', 'capping', ...(gate ? ['gates'] : [])])
    if (!parts?.[part]) throw new Error(`part "${part}" is missing`);
  const brickwork = parts.posts.kind ?? 'brick';
  if (!['brick', 'light-brick'].includes(brickwork)) throw new Error(`kind "${brickwork}" does not exist`);
  const faces = [];
  const evidence = [];
  const radians = (bearing * Math.PI) / 180;
  const across = [Math.cos(radians), -Math.sin(radians)];
  const axis = Math.PI / 2 - radians; // the direction of the path as a mathematical angle

  function face(part, kind, ring) {
    faces.push([kind, ring]);
    evidence.push(CERTAINTY[parts[part].certainty]);
  }
  /** From a regular polygon at z0 to one at z1, counterclockwise, so all faces look outward. */
  function ringSides(part, kind, [cx, cy], corners, [r0, z0], [r1, z1]) {
    const point = (r, z, i) => {
      const t = axis + ((i + 0.5) / corners) * 2 * Math.PI;
      return [cx + r * Math.cos(t), cy + r * Math.sin(t), z];
    };
    for (let i = 0; i < corners; i++)
      face(part, kind, [point(r0, z0, i), point(r0, z0, i + 1), point(r1, z1, i + 1), point(r1, z1, i)]);
    return Array.from({ length: corners }, (_, i) => point(r1, z1, i));
  }

  /** A beam along the path (l), across from the middle (d) and up (z), without an underside. */
  function beam(side, [l0, l1], [d0, d1], [z0, z1]) {
    const point = ([l, d, z]) => [
      x + Math.sin(radians) * l + across[0] * side * d,
      y + Math.cos(radians) * l + across[1] * side * d,
      z,
    ];
    const outline = [
      [l0, d0],
      [l1, d0],
      [l1, d1],
      [l0, d1],
    ];
    const rings = [
      outline.map((p) => [...p, z1]),
      ...outline.map((p, i) => {
        const q = outline[(i + 1) % 4];
        return [
          [...p, z0],
          [...q, z0],
          [...q, z1],
          [...p, z1],
        ];
      }),
    ];
    for (const ring of rings) face('gates', 'window-frame', (side > 0 ? ring.reverse() : ring).map(point));
  }

  const [width, thickness] = plate;
  const upper = height + thickness;
  for (const side of [-1, 1]) {
    const heart = [x, y].map((v, i) => v + (side * across[i] * (opening + post)) / 2);
    ringSides('posts', brickwork, heart, 4, [post * Math.SQRT1_2, 0], [post * Math.SQRT1_2, height]);
    if (gate) {
      // Swung open inward: from the front of the post along the path. Two halves together close the opening
      const length = opening / 2;
      const frontEnd = -post / 2;
      const step = length / BARS;
      const nearLine = opening / 2 - 0.03;
      for (let i = 0; i < BARS; i++)
        beam(
          side,
          [frontEnd + i * step, frontEnd + i * step + 0.07],
          [nearLine - 0.06, nearLine - 0.03],
          [0.05, gate[0] + ((gate[1] - gate[0]) * i) / (BARS - 1)],
        );
      for (const z of [0.2, gate[0] - 0.25])
        beam(side, [frontEnd, frontEnd + length - step + 0.07], [nearLine - 0.03, nearLine], [z, z + 0.08]);
    }
    const crown = ringSides(
      'capping',
      'stone',
      heart,
      4,
      [width * Math.SQRT1_2, height],
      [width * Math.SQRT1_2, upper],
    );
    if (pyramid !== undefined) {
      crown.forEach((p, i) => face('capping', 'stone', [p, crown[(i + 1) % 4], [...heart, upper + pyramid]]));
      continue;
    }
    face('capping', 'stone', crown);
    const [domeWidth, knobWidth, rise] = dome;
    const knobTop = upper + (rise * 2) / 3; // two thirds dome, one third knob
    ringSides('capping', 'stone', heart, 12, [domeWidth / 2, upper], [domeWidth * 0.4, upper + rise * 0.45]);
    ringSides('capping', 'stone', heart, 12, [domeWidth * 0.4, upper + rise * 0.45], [knobWidth / 2, knobTop]);
    face(
      'capping',
      'stone',
      ringSides('capping', 'stone', heart, 12, [knobWidth / 2, knobTop], [knobWidth / 2, upper + rise]),
    );
  }
  return { faces, evidence };
}
