// Checks the time scale of the slider and the Dutch year texts.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  positionOfYear,
  yearAtPosition,
  yearText,
  demolitionText,
  constructionText,
  preciseEnough,
  existsIn,
  countChanges,
} from '../../src/app/time.js';

const stories = [{ year: -800000 }, { year: -1500 }, { year: 710 }];

test('now is on the right, the cadastre in the middle, prehistory on the left', () => {
  assert.equal(positionOfYear(2026, 2026, 1832), 1);
  assert.equal(positionOfYear(1832, 2026, 1832), 0.5);
  assert.ok(positionOfYear(-800000, 2026, 1832) < 0.001);
});

test('every year from the cadastre on is the same there and back', () => {
  for (let j = 1832; j <= 2026; j++)
    assert.equal(yearAtPosition(positionOfYear(j, 2026, 1832), 2026, 1832, stories), j);
});

test('before the cadastre the slider jumps to the nearest story', () => {
  assert.equal(yearAtPosition(0.06, 2026, 1832, stories), -1500);
  assert.equal(yearAtPosition(0.14, 2026, 1832, stories), 710);
});

test('years are readable', () => {
  assert.equal(yearText(1927), '1927');
  assert.equal(yearText(-10000), 'circa 10.000 v.Chr.');
  assert.equal(yearText(-1500), 'circa 1500 v.Chr.');
});

test('the demolition line says just as much as the claim', () => {
  assert.equal(demolitionText([1962, 1972]), 'gesloopt tussen 1962 en 1972');
  assert.equal(demolitionText([1961, 1961]), 'gesloopt in 1961');
  assert.equal(demolitionText([-Infinity, 1972]), 'gesloopt in 1972 of eerder');
  assert.equal(demolitionText([1962, Infinity]), 'gesloopt in 1962 of later');
  assert.equal(demolitionText([Infinity, Infinity]), '');
});

test('the construction line also says something with an open end, and nothing without a year', () => {
  assert.equal(constructionText([1892, 1898]), 'Gebouwd tussen 1892 en 1898');
  assert.equal(constructionText([1900, 1900]), 'Gebouwd in 1900');
  assert.equal(constructionText([1900, Infinity]), 'Gebouwd in 1900 of later');
  assert.equal(constructionText([-Infinity, 1832]), 'Gebouwd in 1832 of eerder');
  assert.equal(constructionText([-Infinity, Infinity]), '');
});

test('a year is precise with a range of two years at most', () => {
  assert.ok(preciseEnough([1961, 1961]));
  assert.ok(preciseEnough([1960, 1962]));
  assert.ok(preciseEnough(undefined), 'without a range the year is precise');
  for (const range of [
    [1962, 1972],
    [1962, Infinity],
    [-Infinity, Infinity],
    [2024, null],
    [null, 2011],
    [null, null],
  ])
    assert.ok(!preciseEnough(range), String(range));
});

test('a building stands from the year of construction up to and including the year of demolition', () => {
  assert.deepEqual(
    [1900, 1901, 1956, 1957].map((year) => existsIn({ from: 1901, to: 1956 }, year)),
    [false, true, true, false],
  );
  assert.ok(existsIn({ from: 1901, to: Infinity }, 2026));
});

test('added and demolished in a year, the uncertain ones too, with how many those are', () => {
  const buildings = [
    { from: 2011, fromRange: [2011, 2011], to: Infinity },
    { from: 2011, fromRange: [2005, 2011], to: Infinity },
    { from: 1900, to: 2011, toRange: [2011, 2016] },
    { from: 1900, to: 2011, toRange: [null, 2011] },
    { from: 1900, to: 2011 },
    { from: 1900, to: 2012, toRange: [2012, 2012] },
  ];
  assert.deepEqual(countChanges(buildings, 2011), { from: { count: 2, uncertain: 1 }, to: { count: 3, uncertain: 2 } });
  assert.deepEqual(countChanges(buildings, 1950), { from: { count: 0, uncertain: 0 }, to: { count: 0, uncertain: 0 } });
});
