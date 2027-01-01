// Checks the sizes and the 3D model in the shape of a place.
import { MODELS } from '../../src/landscape/models.js';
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

/** The shape as it is, but `keys` collects the path of every size that is read, as `dimensions` names it: without `parts`. The name of a part or block is no size. */
// shortcut: a key the model only unpacks or copies with a spread counts as read (`dome` next to `pyramid`; a part with `attachedTo` in `wings`), list the keys per model when that hides a mistake
function recordKeys(block, keys, path = [], isParts = false) {
  return new Proxy(block, {
    get(target, key) {
      const value = target[key];
      const toParts = key === 'parts' && !path.length;
      const here = toParts ? path : [...path, String(key)];
      if (isBlock(value)) return recordKeys(value, keys, here, toParts);
      if (!isParts && !toParts) keys.add(here.join('.'));
      return value;
    },
  });
}

/** A model the viewer cannot build stops the whole page: try it here already. */
export function checkModel(shape, f) {
  if (!Object.hasOwn(MODELS, shape.model))
    return error(f, `shape.model "${shape.model}" does not exist, choose from: ${Object.keys(MODELS).join(', ')}`);
  if (![undefined, true, false, 'gray'].includes(shape.ownColor))
    error(f, 'shape.ownColor must be true, false or gray');
  const keys = new Set(); // the model itself knows best which keys it has
  try {
    const { faces } = MODELS[shape.model](0, 0, recordKeys(shape, keys));
    if (!faces.every(([, ...rings]) => rings.flat(2).every(Number.isFinite)))
      error(f, 'shape: the model gives a point that is not a number, is a dimension missing?');
  } catch (e) {
    return error(f, `shape: the model cannot be built (${e.message})`);
  }
  checkDimensionNames(shape, keys, f);
}
