// Where the photographer stood: the check of `viewpoint` and the sums that go with it. Pure, for viewer, data script and tests.
import { CERTAINTY } from '../stories/claims.js';
import { isRd } from '../places/links.js';

const NUMBERS = ['margin', 'eyeHeight', 'bearing', 'pitch', 'roll', 'focalLength'];
const PAIRS = ['size', 'center']; // width and height, x and y, in pixels of the measured scan
const FIELDS = ['rd', ...NUMBERS, ...PAIRS, 'certainty', 'text', 'provenance'];

/** Checks `viewpoint` of a source. Returns the errors. */
export function checkViewpoint(source) {
  const s = source.viewpoint;
  if (s === undefined) return [];
  const errors = [];
  if (source.kind !== 'photo') errors.push('"viewpoint" is only possible for a photo');
  if (source.year !== undefined && !['number', 'string'].includes(typeof source.year))
    errors.push('with "viewpoint", "year" cannot be a period');
  if (!s || typeof s !== 'object' || Array.isArray(s)) return [...errors, '"viewpoint" must be a block with fields'];
  const report = (text) => errors.push(`viewpoint: ${text}`);
  if (!source.shows?.some((t) => t.what)) report('without "shows.what" there is no dot on the map');
  for (const field of Object.keys(s))
    if (field !== 'evidence' && !FIELDS.includes(field)) report(`unknown field "${field}"`);
  for (const field of FIELDS) {
    const v = s[field];
    if (v === undefined) report(`"${field}" is missing`);
    else if (field === 'rd' && !isRd(v)) report('rd must be [x, y] in RD meters');
    else if (NUMBERS.includes(field) && !Number.isFinite(v)) report(`"${field}" must be a number`);
    else if (
      PAIRS.includes(field) &&
      !(Array.isArray(v) && v.length === 2 && v.every((n) => Number.isFinite(n) && n > 0))
    )
      report(`"${field}" must be two numbers above 0`);
    else if (field === 'certainty' && !Object.hasOwn(CERTAINTY, v))
      report(`certainty "${v}" does not exist, choose from: ${Object.keys(CERTAINTY).join(', ')}`);
  }
  return errors;
}

const rad = (degrees) => (degrees * Math.PI) / 180;

/** The axes of the camera, each [east, north, up]. bearing clockwise from north, roll positive when the right side is lower. */
export function axes({ bearing, pitch, roll }) {
  const [b, h, q] = [bearing, pitch, roll].map(rad);
  const forward = [Math.sin(b) * Math.cos(h), Math.cos(b) * Math.cos(h), Math.sin(h)];
  const r0 = [Math.cos(b), -Math.sin(b), 0];
  const d0 = [0, 1, 2].map((i) => forward[(i + 1) % 3] * r0[(i + 2) % 3] - forward[(i + 2) % 3] * r0[(i + 1) % 3]); // forward x r0
  return {
    right: r0.map((v, i) => Math.cos(q) * v + Math.sin(q) * d0[i]),
    down: d0.map((v, i) => Math.cos(q) * v - Math.sin(q) * r0[i]),
    forward,
  };
}

/** Standing at a photo needs a known place and year. */
export const canStand = (source) => !!(source?.viewpoint && (source.year ?? source.yearEstimate));

/** The place of the photo on screen: whole in the free space, centred. scale is screen pixels per pixel of the scan. */
export function photoRect([photoWidth, photoHeight], { left, top, right, bottom }) {
  const scale = Math.min((right - left) / photoWidth, (bottom - top) / photoHeight);
  const width = photoWidth * scale;
  const height = photoHeight * scale;
  return { x: (left + right - width) / 2, y: (top + bottom - height) / 2, width, height, scale };
}

/** The first year of the year slider in photo mode: the construction of the place or else the cadastre, and if possible at least 50 years back. */
export const firstYear = (fromRange, photoYear, cadastreYear, now) =>
  Math.max(cadastreYear, Math.min(fromRange?.[0] ?? cadastreYear, now - 50, photoYear));

/** "1970-06" becomes "Juni 1970", a year alone stays a year. */
export function monthText(year) {
  const [j, month] = String(year).split('-');
  if (!month) return j;
  const text = new Date(Date.UTC(j, month - 1)).toLocaleDateString('nl-NL', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return text[0].toUpperCase() + text.slice(1);
}

/** The view frustum that puts the photo on its rect on a screen of viewWidth x viewHeight: tangents at depth 1, left and bottom negative. */
export function frustum({ focalLength, center: [mx, my] }, { x, y, scale }, viewWidth, viewHeight) {
  const hx = x + scale * mx;
  const hy = y + scale * my;
  const f = focalLength * scale;
  return { left: -hx / f, right: (viewWidth - hx) / f, top: hy / f, bottom: (hy - viewHeight) / f };
}

/**
 * The cone at a dot: points in pixels from the dot, flat on the ground around `bearing`. east and north: pixels on screen per meter.
 * The radius in meters is chosen so that sideways it is `length` pixels, forwards the tilt makes it shorter.
 */
export function fan([ex, ey], [nx, ny], bearing) {
  const length = 52;
  const spread = 44; // pixels and degrees
  const t = ex * ex + ey * ey + nx * nx + ny * ny;
  const d = ex * ny - ey * nx;
  const meters = length / Math.sqrt((t + Math.sqrt(Math.max(0, t * t - 4 * d * d))) / 2);
  return [
    [0, 0],
    ...Array.from({ length: 9 }, (_, i) => {
      const b = rad(bearing + (i / 8 - 0.5) * spread);
      const east = meters * Math.sin(b);
      const north = meters * Math.cos(b);
      return [east * ex + north * nx, east * ey + north * ny];
    }),
  ];
}

/**
 * What the photo shows, on the ground. left and right: angle in radians on either side of `bearing`. length: in meters.
 * points: the place of the photographer, then the arc from the left to the right side.
 */
export function viewArea({ bearing, focalLength, size: [width], center: [mx] }, [x, y], [ox, oy]) {
  const left = Math.atan(mx / focalLength);
  const right = Math.atan((width - mx) / focalLength);
  const length = 1.35 * Math.hypot(ox - x, oy - y);
  const arc = Array.from({ length: 5 }, (_, i) => {
    const b = rad(bearing) - left + (i / 4) * (left + right);
    return [x + length * Math.sin(b), y + length * Math.cos(b)];
  });
  return { bearing, left, right, length, points: [[x, y], ...arc] };
}

/** Two dots lie at least this far apart, in pixels. */
export const DOT_DISTANCE = 48;

/** Merges the two closest points until all groups are at least DOT_DISTANCE apart. members: indices into `points`. */
export function groupDots(points) {
  const groups = points.map(([x, y], i) => ({ x, y, members: [i] }));
  for (;;) {
    let pair = null;
    let shortest = DOT_DISTANCE;
    groups.forEach((a, i) =>
      groups.slice(i + 1).forEach((b) => {
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < shortest) {
          shortest = d;
          pair = [a, b];
        }
      }),
    );
    if (!pair) return groups;
    const [a, b] = pair;
    const n = a.members.length;
    const m = b.members.length;
    a.x = (a.x * n + b.x * m) / (n + m);
    a.y = (a.y * n + b.y * m) / (n + m);
    a.members.push(...b.members);
    groups.splice(groups.indexOf(b), 1);
  }
}

/** The highest and lowest point of a convex polygon between x = from and x = to, or null. */
function inStrip(polygon, from, to) {
  const ys = polygon.flatMap(([x, y], i) => {
    const [u, v] = polygon[(i + 1) % polygon.length];
    const cuts = [from, to].filter((g) => (x - g) * (u - g) < 0).map((g) => y + ((v - y) * (g - x)) / (u - x));
    return x >= from && x <= to ? [y, ...cuts] : cuts;
  });
  return ys.length ? [Math.min(...ys), Math.max(...ys)] : null;
}

/**
 * How many pixels the box of a name has to go up to stay `clearance` pixels clear of all polygons.
 * If that does not fit within `max`, the height up to `max` where it overlaps least.
 */
export function liftClear({ left, right, top, bottom }, polygons, max = Infinity) {
  const clearance = 8;
  const strips = polygons.map((v) => inStrip(v, left - clearance, right + clearance)).filter(Boolean);
  const touching = (lift) =>
    strips.filter(([upper, lower]) => upper < bottom - lift + clearance && lower > top - lift - clearance);
  let lift = 0;
  for (;;) {
    const higher = Math.max(lift, ...touching(lift).map(([upper]) => bottom + clearance - upper));
    if (higher - lift < 1e-6) break;
    lift = higher;
  }
  if (lift <= max) return lift;
  const overlap = (h) =>
    touching(h).reduce(
      (sum, [upper, lower]) => sum + Math.min(lower, bottom - h + clearance) - Math.max(upper, top - h - clearance),
      0,
    );
  let best = 0;
  for (let h = 1; h <= max; h++) if (overlap(h) < overlap(best)) best = h;
  return best;
}
