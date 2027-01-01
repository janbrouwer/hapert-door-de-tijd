// Checks the model of the Mariaschool with the sizes from data/: no coinciding faces, windows on a wall and the statue in front of the niche.
import test from 'node:test';
import assert from 'node:assert/strict';
import { wings } from '../../src/landscape/wings.js';
import { checkOpenings, checkOverlaps, readShape, modelFaces, visibleIn } from './model-helpers.mjs';

const shape = readShape('mariaschool');
const faces = modelFaces(wings, shape);
const visible = visibleIn(faces);

test('no two faces of the school coincide, and every window sits on a wall that is at least as certain', () => {
  for (const year of [1922, 1930, 1959, 1980]) {
    checkOverlaps(visible(year), year, { sameSide: true });
    for (const level of [0, 1, 2]) checkOpenings(visible(year, level), shape.parts, year, `${year}, level ${level}`);
  }
});

test('the statue of Mary stands in front of the dark niche, and that in front of the stone surround', () => {
  // The front lies on the side where u is lowest, so a lower u lies further forward
  const [stone, niche, statue] = ['stone', 'reveal', 'cornice'].map(
    (kind) => visible(1930).find((f) => f.part === 'statueOfMary' && f.kind === kind).points[0][0],
  );
  assert.ok(statue < niche - 0.01 && niche < stone - 0.01);
});
