// Guards one card: its years, its photo and the claims under its heading. The made-up data is in test/fixtures/card-data.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { interpretPlace } from '../../src/stories/claims.js';
import { findCard } from '../../src/stories/card.js';
import { cards } from '../../src/stories/general-row.js';
import { placeCards } from '../../src/stories/place-cards.js';
import { BAG, b, places, photo, sources } from '../fixtures/card-data.mjs';

test('a year without a date is "circa", with a date it is exact', () => {
  const village = (extra) =>
    cards({
      places: [interpretPlace({ id: 'village', name: 'Dorp', claims: [b('feature', 710, extra)] })],
      sources,
      stories: [],
    })[0];
  const dateLabels = (k) => [k.dateLabel, k.period, k.headline];
  assert.deepEqual(dateLabels(village()), Array(3).fill('circa 710 n.Chr.'));
  assert.deepEqual(dateLabels(village({ date: '0710-07-29' })), Array(3).fill('710 n.Chr.'));
});

test('of several photos at a claim the card shows the one with a viewpoint, otherwise the first', () => {
  const photoOf = (extra) =>
    cards({
      places,
      stories: [],
      sources: {
        ...sources,
        f1967: photo(1967, { image: 'ouder.jpg' }),
        f1970: photo(1970, { image: 'mill.webp', ...extra }),
      },
    }).find((k) => k.year === 1967).photo;
  assert.equal(photoOf({ viewpoint: {} }), 'f1970');
  assert.equal(photoOf(), 'f1967');
});

test('a full date goes along on the card, the year stays the date label', () => {
  const tram = interpretPlace({ id: 'tram', name: 'Tram', claims: [b('start', 1897, { date: '1897-06-30' })] });
  const [k] = cards({ places: [tram], sources, stories: [] });
  assert.deepEqual([k.dateLabel, k.date], ['1897', '1897-06-30']);
});

test('a small card names one year, the open card the whole period', () => {
  const period = { earliest: 1900, latest: 1910 };
  const abouts = ['end', 'change', 'use']; // use stands for the four without a photo from that year
  const barn = interpretPlace({
    id: 'barn',
    name: 'Schuur',
    claims: abouts.map((about) => b(about, period, { heading: about, source: 'f1905' })),
  });
  const shows = [{ what: 'barn', certainty: 'certain' }];
  const extra = { f1905: photo(1905, { shows }), old: photo(period, { shows }) }; // f1905 is not from the first year: so no "in 1900"
  const row = placeCards('barn', { places: [barn], sources: { ...sources, ...extra } }, { name: 'Schuur' }).slice(1);
  assert.deepEqual(
    row.map((k) => k.dateLabel),
    ['1900 of later', '1900 of later', 'vanaf 1900', '1900 of later'],
  ); // the last one is the photo card
  assert.ok(row.every((k) => k.period === '1900 tot 1910' && k.year === 1900));
});

test('a claim with its own photo shows it, also without a year, and then no separate photo card is added', () => {
  const withPhoto = places.map((o) => ({
    ...o,
    claims: o.claims.map((x) => (x.short === 'Molen gebouwd' ? { ...x, photo: 'undated' } : x)),
  }));
  const g = { places: withPhoto, sources: { ...sources, undated: photo(undefined, { image: 'old.jpg' }) } };
  assert.equal(cards({ ...g, stories: [] }).find((k) => k.short === 'Molen gebouwd').photo, 'undated');
  assert.equal(placeCards(BAG, g, { name: 'de molen' }).filter((k) => k.photo === 'undated').length, 1);
});

const lifted = interpretPlace({
  id: 'barn',
  name: 'Schuur',
  kind: 'building',
  claims: [
    b('start', 1900, { heading: 'Schuur gebouwd', source: 'book' }),
    b('start', 1905, { underHeading: 'Schuur gebouwd' }),
    b('use', 1902, { underHeading: 'Schuur gebouwd' }),
  ],
});

test('a claim with "underHeading" is on the card of the claim with that heading, by year', () => {
  const g = { places: [lifted], sources };
  const ofPlace = placeCards('barn', g, { name: 'Schuur' });
  for (const row of [ofPlace.slice(1), cards({ ...g, stories: [] })]) {
    assert.deepEqual(
      row.map((k) => [k.id, k.year, k.mergedIds, k.subclaims.map((x) => x.when)]),
      [['barn:0', 1900, ['barn:2', 'barn:1'], [1902, 1905]]],
    );
    assert.equal(findCard(row, 'barn:1'), row[0]);
    assert.equal(findCard(row, 'barn:9'), undefined);
  }
  assert.equal(ofPlace[0].facts[0][1], '1900, een andere bron noemt 1905'); // the facts read all claims
});

test('a photo with a remote picture gives a photo card, not a link card', () => {
  const remote = photo(1967, { remoteImage: { url: 'https://example.org/groot.jpg' } });
  const row = placeCards('mill', { places, sources: { ...sources, f1967: remote } }, { name: 'Molen' });
  const [k] = row.filter((c) => c.source.includes('f1967'));
  assert.deepEqual([k.photo, k.archive], ['f1967', null]);
});
