// Checks the sizes and the 3D model in the shape of a place.
import { isBlock, placeDimensions } from '../place-dimensions.mjs';
import { DIMENSION_UNITS, checkCertainty, checkFields, checkSource, checkUnit, error } from './checks.mjs';
import { KNOWN_KEYS } from './known-keys.mjs';

const DIMENSION_FIELDS = ['number', 'unit', 'source', 'certainty', 'text'];
export const SIMPLE_BUILDING_KEYS = ['length', 'width', 'eaves', 'ridge', 'rotation']; // a shape without a model

/** Checks `dimensions` and returns the shape the model reads, a copy. */
export function checkDimensions(shape, sources, f) {
  if (!isBlock(shape.dimensions)) {
    error(f, 'shape.dimensions: must be a block');
    return { ...shape, dimensions: undefined };
  }
  const isKnown = (name) => name.split('.').every((key) => KNOWN_KEYS.has(key)); // checkDimensionNames reports the others
  const taken = new Set();
  const placed = placeDimensions(
    { ...shape, dimensions: Object.fromEntries(Object.entries(shape.dimensions).filter(([name]) => isKnown(name))) },
    (name) => taken.add(name),
  );
  for (const [name, dimension] of Object.entries(shape.dimensions)) {
    const location = `shape.dimensions.${name}: `;
    if (!isBlock(dimension)) {
      error(f, `${location}must be a block`);
      continue;
    }
    const { number, unit, source, certainty, text } = dimension;
    checkFields(dimension, DIMENSION_FIELDS, location, f);
    const isNumbers = (v, depth = 0) =>
      Number.isFinite(v) || (depth < 2 && Array.isArray(v) && v.length > 0 && v.every((x) => isNumbers(x, depth + 1)));
    if (!isNumbers(number)) error(f, `${location}"number" must be a number, a list of numbers or a list of lists`);
    checkUnit(unit, DIMENSION_UNITS, location, f);
    checkSource(source, sources, f, location);
    checkCertainty(certainty, location, f);
    if (!text || typeof text !== 'string') error(f, `${location}"text" is missing or not a text`);
    if (taken.has(name)) error(f, `${location}this key is also written as a plain number, keep one of the two`);
  }
  return { ...placed, dimensions: shape.dimensions };
}

export function checkDimensionNames({ dimensions = {} }, keys, f) {
  for (const name of Object.keys(dimensions))
    if (!keys.has(name)) error(f, `shape.dimensions.${name}: is no key that the model reads`);
}

/** A model the viewer cannot build stops the whole page: try it here already. */
export function checkModel(shape, f) {
  if (![undefined, true, false, 'gray'].includes(shape.ownColor))
    error(f, 'shape.ownColor must be true, false or gray');
}
