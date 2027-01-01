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
