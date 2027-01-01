// The list of errors and the checks that every kind of record shares: fields, text, years, certainty, units and cited sources. The checks on a whole file are in read.mjs.
import { CERTAINTY } from '../../src/stories/claims.js';
import { isBlock } from '../place-dimensions.mjs';

export const DATE = /^(\d{4})-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/; // only for the year of a source

export const DIMENSION_UNITS = ['m', 'deg', 'ratio', 'count']; // a model has no areas, and its heights are above the ground

export const errors = [];
export const error = (file, text) => errors.push(`${file}: ${text}`);

/** A full date is allowed too: the year counts for the timeline, the date stays readable. */
export function when(value, file, field = 'when') {
  if (value === undefined || Number.isFinite(value)) return { when: value };
  if (typeof value === 'string' && DATE.test(value)) return { when: Number(value.slice(0, 4)), date: value };
  if (field === 'year' && typeof value === 'string' && MONTH.test(value)) return { when: Number(value.slice(0, 4)) };
  const parts = value && typeof value === 'object' && !Array.isArray(value) ? Object.entries(value) : [];
  if (parts.length && parts.every(([k, v]) => (k === 'earliest' || k === 'latest') && Number.isFinite(v))) {
    if (value.earliest > value.latest) error(file, `earliest (${value.earliest}) is after latest (${value.latest})`);
    return { when: value };
  }
  error(
    file,
    `"${field}" must be a year, ${field === 'year' ? 'a year and month (1970-06), ' : ''}a date (1897-07-07) or { earliest, latest }, not ${JSON.stringify(value)}`,
  );
  return {};
}

export function checkFields(block, fields, location, f) {
  for (const field of Object.keys(block)) if (!fields.includes(field)) error(f, `${location}unknown field "${field}"`);
}

export const isListOfBlocks = (v) => Array.isArray(v) && v.every(isBlock);

export function checkCertainty(value, location, f) {
  if (!(value in CERTAINTY))
    error(f, `${location}certainty "${value}" does not exist, choose from: ${Object.keys(CERTAINTY).join(', ')}`);
}

export const checkUnit = (unit, units, location, f) => {
  if (!units.includes(unit))
    error(f, `${location}unit "${unit}" is not possible here, choose from: ${units.join(', ')}`);
};

export function checkSource(source, sources, f, location = '') {
  if (!source) return error(f, `${location}a claim without a source is not possible`);
  for (const id of [source].flat())
    if (typeof id !== 'string' || !sources[id]) error(f, `${location}source "${id}" does not exist in data/sources/`);
}

export function checkText(block, fields, location, f) {
  for (const field of fields)
    if (block[field] !== undefined && typeof block[field] !== 'string')
      error(f, `${location}"${field}" must be text, not a number, list or block`);
}
