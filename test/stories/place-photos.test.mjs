// Guards which photo of a place is shown large and in the pin. The made-up data is in test/fixtures/card-data.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { interpretPlace } from '../../src/stories/claims.js';
import { photosOf, photoNearestYear, markerPhoto } from '../../src/stories/place-photos.js';
import { b, photo, parts, partSources } from '../fixtures/card-data.mjs';

const photoOfTower = (year, extra, shows) =>
  photo(year, { image: 'tower.jpg', shows: [{ what: 'tower', certainty: 'certain', ...shows }], ...extra });

const towers = {
  places: ['tower', 'only-details', 'only-archive'].map((id) =>
    interpretPlace({ id, name: id, kind: 'building', claims: [] }),
  ),
  sources: {
    f1963: photoOfTower(1963),
    f1970: photoOfTower(1970),
    g1970: photoOfTower(1970, { viewpoint: {} }),
    d2008: photoOfTower(2008, {}, { detail: true }),
    h2008: photoOfTower(2008),
    a1990: photoOfTower(1990, { image: undefined }),
    r1910: photoOfTower(undefined, { yearEstimate: { year: 1910 } }),
    detail: photo(1970, { image: 'd.jpg', shows: [{ what: 'only-details', certainty: 'certain', detail: true }] }),
    archive: photo(1970, { shows: [{ what: 'only-archive', certainty: 'certain' }] }),
  },
};

test('the photo at a year is the nearest one, also before the first photo', () => {
  for (const [year, id] of [
    [1850, 'r1910'],
    [1962, 'f1963'],
    [1970, 'g1970'],
    [2008, 'h2008'],
    [1990, 'h2008'],
  ])
    assert.equal(photoNearestYear('tower', year, towers), id, String(year));
});

test('the photos of a place are in order of time, without details and archive photos', () => {
  assert.deepEqual(
    photosOf('tower', towers).map((f) => f.id),
    ['r1910', 'f1963', 'f1970', 'g1970', 'h2008'],
  );
  // A place with parts: the photos of all parts, and a photo showing two of them only once
  assert.deepEqual(
    photosOf('barn', { places: parts, sources: partSources }).map((f) => f.id),
    ['both', 'inside', 'foto2026'],
  );
});

test('a detail photo is only in the series when the card passes it, in its place in time', () => {
  assert.deepEqual(
    photosOf('tower', towers, ['d2008']).map((f) => f.id),
    ['r1910', 'f1963', 'f1970', 'g1970', 'd2008', 'h2008'],
  );
});

test('only details, only archive or a building without a place: no photo', () => {
  assert.equal(photoNearestYear('only-details', 1970, towers), null);
  assert.equal(photoNearestYear('only-archive', 1970, towers), null);
  assert.equal(photoNearestYear('9999000000000009', 1970, towers), null);
});

test('a photo that a claim borrows can be the large photo too, but a detail cannot', () => {
  const claims = [
    b('use', 1916, { photo: 'tram' }),
    b('use', 1970, { photo: 'inside' }),
    b('use', 2016, { photo: 'tram' }),
  ];
  const g = {
    places: [interpretPlace({ id: 'accident', name: 'Ongeluk', kind: 'event', claims })],
    sources: {
      old: photo(1900, { image: 'old.jpg', shows: [{ what: 'accident', certainty: 'certain' }] }),
      tram: photo('1916-05', { image: 'tram.jpg', shows: [{ what: 'tramway', certainty: 'certain' }] }),
      inside: photo(1970, { image: 'b.jpg', shows: [{ what: 'accident', certainty: 'certain', detail: true }] }),
    },
  };
  assert.equal(photoNearestYear('accident', 1916, g), 'tram');
  assert.equal(photoNearestYear('accident', 1970, g), 'tram');
  assert.equal(photoNearestYear('accident', 1850, g), 'old');
});

test('a photo that only a claim of a part borrows also counts for the place', () => {
  const members = [
    { id: 'house', claims: [] },
    { id: 'barn', partOf: 'house', claims: [b('start', 1900, { photo: 'borrowed' })] },
  ];
  assert.equal(
    photoNearestYear('house', 1900, {
      places: members,
      sources: { borrowed: photo(1900, { image: 'a.webp', shows: [] }) },
    }),
    'borrowed',
  );
});

test('the pin of a place takes its chosen photo, else the first photo that is published, never a page or one without image', () => {
  const photo = (year, extra) => ({ kind: 'photo', year, image: 'a.jpg', shows: [{ what: 'p' }], ...extra });
  const place = { id: 'p', claims: [] };
  const data = (sources) => ({ places: [place], sources });
  assert.equal(markerPhoto(place, data({ later: photo(1960), first: photo(1950) })), 'first');
  assert.equal(markerPhoto({ ...place, photo: 'later' }, data({ later: photo(1960), first: photo(1950) })), 'later');
  const linked = {
    old: photo(1920, { image: undefined }),
    closed: photo(1930, { image: undefined }),
    page: photo(1945, { kind: 'archive' }),
  };
  assert.equal(markerPhoto({ ...place, photo: 'closed' }, data(linked)), null);
  assert.equal(markerPhoto(null, data(linked)), null);
});
