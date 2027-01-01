// Checks how the claims of several sources become one year range.
import test from 'node:test';
import assert from 'node:assert/strict';
import { interpret, yearRange } from '../../src/stories/claims.js';

const b = (when, certainty = 'probable') => ({ about: 'start', when, certainty });

test('a year and a range both become a range', () => {
  assert.deepEqual(yearRange(1892), [1892, 1892]);
  assert.deepEqual(yearRange({ latest: 1832 }), [-Infinity, 1832]);
});

test('two sources that overlap make the range smaller', () => {
  const d = interpret([b({ earliest: 1832, latest: 1900 }), b({ earliest: 1868, latest: 1927 })], 'start');
  assert.deepEqual([d.earliest, d.latest, d.contradiction], [1868, 1900, false]);
});

test('a stronger source wins, but the contradiction stays visible', () => {
  const d = interpret([b(1892, 'certain'), b(1850, 'possible')], 'start');
  assert.deepEqual([d.earliest, d.latest, d.contradiction], [1892, 1892, true]);
});

test('equally strong sources that clash give the widest range', () => {
  const d = interpret([b(1892), b(1901)], 'start');
  assert.deepEqual([d.earliest, d.latest, d.contradiction], [1892, 1901, true]);
});

test('two different dates in the same year are a contradiction too', () => {
  const d = interpret(
    [
      { ...b(1897), date: '1897-06-30' },
      { ...b(1897), date: '1897-07-07' },
    ],
    'start',
  );
  assert.deepEqual([d.earliest, d.latest, d.contradiction], [1897, 1897, true]);
});
