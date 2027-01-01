// The link to exactly this view: what goes in the address and how we read it back. A new setting is added here.
import { PHOTO_YEARS } from '../landscape/aerial-photo.js';

const number = (text) => {
  const v = text.trim() ? Number(text) : NaN;
  return Number.isFinite(v) ? v : undefined;
};
const integer = (low, high) => (text) => {
  const v = number(text);
  return Number.isInteger(v) && v >= low && v <= high ? v : undefined;
};
const percent = (text) => {
  const v = number(text);
  return v >= 0 && v <= 100 ? v : undefined;
};
const word = (text) => text || undefined;
/** Level and bottom left corner of the extent: level_x_y, in RD. */
const square = (text) => (/^\d_-?\d+_-?\d+$/.test(text) ? text : undefined);
/** Per key how to read it. undefined: the value does not count. */
const KEYS = {
  year: integer(-Infinity, Infinity),
  x: number,
  y: number,
  width: number,
  bearing: number,
  pitch: number,
  tiles: square,
  view: word,
  photo: integer(0, 100),
  manual: integer(1, PHOTO_YEARS[0] - 1),
  now: percent,
  height: integer(1, 10),
  parcels: integer(1, 1),
  trees: integer(0, 0),
  place: word,
  story: word,
  layer: word,
  parcel: word,
  evidence: integer(0, 2),
};
const ONE_DECIMAL = ['x', 'y', 'width', 'bearing', 'pitch', 'now'];

/**
 * state: values as they go in the address. x and y in RD, width in meters, now in percent of the screen.
 * bearing and pitch in degrees as in web maps: clockwise from north, and 0 is straight from above.
 */
export function makeLink(state) {
  const parts = new URLSearchParams();
  for (const key of Object.keys(KEYS)) {
    let v = state[key];
    if (v === undefined) continue;
    if (key === 'bearing') v = ((v % 360) + 360) % 360;
    parts.set(key, ONE_DECIMAL.includes(key) ? Math.round(v * 10) / 10 : v);
  }
  return `?${parts}`.replaceAll('%3A', ':'); // a colon is allowed as is in a query
}

export function readLink(search) {
  const parts = new URLSearchParams(search);
  const state = {};
  for (const [key, read] of Object.entries(KEYS)) {
    const v = read(parts.get(key) ?? '');
    if (v !== undefined) state[key] = v;
  }
  return state;
}
