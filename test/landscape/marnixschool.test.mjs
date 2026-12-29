// Checks the model of the Marnixschool with the sizes from data/: whether no faces coincide and the windows sit on a wall.
import test from 'node:test';
import assert from 'node:assert/strict';
import { wings } from '../../src/landscape/wings.js';
import { checkOpenings, checkOverlaps, readShape, modelFaces, visibleIn } from './model-helpers.mjs';

const shape = readShape('marnixschool');
const O = shape.parts;
const faces = modelFaces(wings, shape);
const visible = visibleIn(faces);

test('no two faces of the school coincide, and every window sits on a wall that is at least as certain', () => {
  for (const year of [1970, 2019]) {
    checkOverlaps(visible(year), year, { sameSide: true });
    for (const level of [0, 1, 2]) checkOpenings(visible(year, level), O, year, `${year}, level ${level}`);
  }
});
