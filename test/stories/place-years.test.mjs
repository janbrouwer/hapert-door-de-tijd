// Guards the years of a place and which card belongs to a year. The made-up data is in test/fixtures/card-data.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { interpretPlace } from '../../src/stories/claims.js';
import { cards } from '../../src/stories/general-row.js';
import { lifespan, nearestCard, periods, whenPresent } from '../../src/stories/place-years.js';
import { positionOfYear } from '../../src/app/time.js';
import { b, places, stories, data } from '../fixtures/card-data.mjs';

test('lifespan and nearest card', () => {
  const [mill, swan] = places;
  assert.deepEqual(lifespan(mill), { from: 1892, to: Infinity });
  assert.deepEqual(lifespan(swan), { from: -Infinity, to: Infinity }); // sources disagree about the start
  assert.deepEqual(lifespan(null, { from: 1967, to: 1980 }), { from: 1967, to: 1980 });
  // As in public/data.json: JSON has no Infinity, an open year is null there
  const open = (start, end) =>
    lifespan(JSON.parse(JSON.stringify(interpretPlace({ claims: [b('start', start), b('end', end)] }))));
  assert.deepEqual(open(1854, { earliest: 1962 }), { from: 1854, to: Infinity });
  assert.deepEqual(open({ latest: 1854 }, 1962), { from: -Infinity, to: Infinity });
  const row = cards({ ...data, stories });
  assert.equal(nearestCard(row, 1960, (j) => j).year, 1967);
  assert.equal(
    nearestCard([], 1960, (j) => j),
    null,
  );
});

test('when a place does not exist in the selected year, the label says when it did', () => {
  const labelAt = (spot, year) => whenPresent(periods(spot), year, (j) => positionOfYear(j, 2026, 1832));
  const placeOf = (kind, ...claims) => ({ place: interpretPlace({ kind, claims }) });
  // For a building in 3D the years in which it is drawn count, not those of the place. First and last year count
  const drawn = {
    ...placeOf('building', b('start', 1800)),
    faces: [],
    from: 1956,
    fromRange: [-Infinity, 1956],
    to: 1962,
    toRange: [1962, 1972],
  };
  assert.deepEqual(
    [1955, 1956, 1962, 1963].map((j) => labelAt(drawn, j)),
    ['tot ca. 1967', '', '', 'tot ca. 1967'],
  );
  // No start year known: the viewer draws the building from 1832, but that year does not go on the label
  assert.equal(labelAt({ ...drawn, from: 1832, fromRange: [-Infinity, Infinity] }, 1100), '');
  assert.equal(labelAt({ ...drawn, to: Infinity, toRange: undefined }, 1900), 'stond er al in 1956');
  // Before and after the period it says the same
  const demolished = placeOf('building', b('start', 1925), b('end', 1990));
  assert.deepEqual(
    [1924, 1991].map((j) => labelAt(demolished, j)),
    ['1925 tot 1990', '1925 tot 1990'],
  );
  const before = (...claims) => labelAt(placeOf('building', ...claims), 1700);
  assert.equal(before(b('start', 1925), b('end', { earliest: 1990, latest: 2002 })), '1925 tot ca. 1996');
  assert.equal(
    before(b('start', { earliest: 1854, latest: 1857 }), b('end', { earliest: 1962, latest: 1972 })),
    'ca. 1855 tot ca. 1967',
  );
  assert.equal(before(b('start', 1854), b('end', { earliest: 1962 })), '1854 tot 1962 of later');
  assert.equal(before(b('start', 1925), b('end', { latest: 1990 })), '1925 tot uiterlijk 1990');
  // Only an end. A start that is only a lower bound is dropped
  assert.equal(labelAt(placeOf('building', b('end', 1937)), 2000), 'tot 1937');
  assert.equal(before(b('start', { earliest: 1850 }), b('end', { earliest: 1962 })), 'tot 1962 of later');
  assert.equal(labelAt(placeOf('building', b('end', { latest: 1990 })), 2000), 'tot uiterlijk 1990');
  // Only a start
  assert.equal(before(b('start', 1925)), 'vanaf 1925');
  assert.equal(before(b('start', { earliest: 1892, latest: 1898 })), 'vanaf ca. 1895');
  assert.equal(before(b('start', { earliest: 1900 })), 'kwam er in 1900 of later');
  // Before our era the year text itself already says "circa"
  assert.equal(
    labelAt(placeOf('building', b('start', { earliest: -1600, latest: -1500 })), -2000),
    'vanaf circa 1550 v.Chr.',
  );
  const accident = placeOf('event', b('start', 1916));
  assert.deepEqual(
    [1900, 1916, 2000].map((j) => labelAt(accident, j)),
    ['1916', '', '1916'],
  );
  // In use twice: the period nearest on the slider goes on the label. Same start and end year: said once
  const find = placeOf('findspot', b('use', -1500), b('use', { earliest: 1100, latest: 1500 }));
  assert.deepEqual(
    [-1600, -1500, -1400, 1000, 1500, 2026].map((j) => labelAt(find, j)),
    ['circa 1500 v.Chr.', '', 'circa 1500 v.Chr.', '1100 tot 1500', '', '1100 tot 1500'],
  );
  assert.equal(labelAt(placeOf('area', b('feature', undefined), b('use', undefined)), 1500), ''); // nothing known, so no text
});
