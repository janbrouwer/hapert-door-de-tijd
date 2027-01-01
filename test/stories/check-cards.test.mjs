// Guards the check of the card fields of a place. The made-up data is in test/fixtures/card-data.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkCards } from '../../src/stories/check-cards.js';
import { b } from '../fixtures/card-data.mjs';

test('the check of the short titles', () => {
  const long = 'Een naam die te lang is voor de kaart';
  const errors = (o) => checkCards({ name: 'Kort', claims: [], ...o }, 1832);
  assert.deepEqual(errors({ claims: [b('start', 1900, { heading: 'Kop', circa: true })] }), []);
  const early = (extra) => checkCards({ name: 'Kort', claims: [b('use', -1500, extra)] }, 1832, [-1500]);
  assert.deepEqual([early(), early({ heading: 'Kop' })], [[], []]); // in the year of a story it is allowed
  for (const [o, message] of [
    [{ name: long, claims: [b('start', 1900)] }, /give a "short"/],
    [{ short: long }, /at most 20/],
    [{ claims: [b('start', 1820)] }, /name card.*before the cadastre/],
    [{ claims: [b('start', 1900, { heading: 'Deze kop is langer dan twintig' })] }, /give a "short" too/],
    [{ claims: [b('start', 1900, { heading: `${long} en nog langer`, short: 'a' })] }, /at most 40/],
    [{ claims: [b('start', 1900, { short: 12 })] }, /text/],
    [{ claims: [b('start', { earliest: 1820, latest: 1830 }, { heading: 'Te vroeg' })] }, /before the cadastre/],
    [{ claims: [b('start', { earliest: 1900, latest: 1910 }, { circa: true })] }, /exact year/],
  ])
    assert.match(errors(o).join('; '), message);
});

test('the check of "underHeading"', () => {
  const errors = (...claims) => checkCards({ name: 'Kort', claims }, 1832).join('; ');
  const heading = b('start', 1900, { heading: 'Kop' });
  assert.equal(errors(heading, b('start', 1905, { underHeading: 'Kop' })), '');
  const noHeading = (x) =>
    `"underHeading" says "${x}", but that must be the "heading" of one other claim of the same place. Check that this heading exists, is literally the same and occurs only once`;
  assert.equal(errors(heading, b('start', 1905, { underHeading: 'Andere kop' })), noHeading('Andere kop'));
  assert.equal(errors(heading, heading, b('start', 1905, { underHeading: 'Kop' })), noHeading('Kop'));
  for (const [field, value] of [
    ['heading', 'Eigen'],
    ['short', 'Eigen'],
    ['photo', 'f1990'],
    ['circa', true],
    ['location', {}],
    ['quote', 'x'],
    ['translation', 'x'],
  ]) {
    assert.equal(
      errors(heading, b('start', 1905, { underHeading: 'Kop', [field]: value })),
      `This claim is under "Kop". Remove "${field}", because it is not shown then`,
      field,
    );
  }
  assert.equal(
    errors(heading, b('start', 1905, { underHeading: 'Kop', heading: 'Eigen', circa: true })),
    'This claim is under "Kop". Remove "heading" and "circa", because they are not shown then',
  );
  assert.match(
    errors(heading, b('start', 1905, { underHeading: 'Kop', heading: 'Eigen', short: 'Eigen', circa: true })),
    /Remove "heading", "short" and "circa"/,
  );
});
