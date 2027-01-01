// Guards the general row and which card a photo opens. The made-up data is in test/fixtures/card-data.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { interpretPlace } from '../../src/stories/claims.js';
import { cards, cardForPhoto } from '../../src/stories/general-row.js';
import { checkCards } from '../../src/stories/check-cards.js';
import { b, photo, stories, data } from '../fixtures/card-data.mjs';

test('the general row: stories, claims with a heading and one card per place without a heading, by year', () => {
  const row = cards({ ...data, stories });
  assert.deepEqual(
    row.map((k) => [k.item, k.year, k.dateLabel, k.short]),
    [
      [null, -800000, 'Oertijd', 'Rivieren'],
      [null, -1500, '1500 v.Chr.', 'Bronstijd'],
      ['swan', 1892, '1892', 'Proefcafé'],
      ['mill', 1898, 'uiterlijk 1898', 'Molen gebouwd'], // a start jumps to the latest possible year
      ['accident', 1922, '1922', 'Proefongeluk'],
      ['house', 1925, 'rond 1925', 'Proefhuis'],
      ['mill', 1967, 'in 1967', 'De molen in verval'], // without short the heading is the short title
      ['field', null, 'Jaar onbekend', 'Proefakker'],
    ],
  );
  assert.equal(new Set(row.map((k) => k.id)).size, row.length);
  assert.deepEqual([row[0].headline, row[3].headline, row[5].headline], ['Rivieren', '1892-98', 'rond 1925']);
  // Only a photo that shows the building and is from those years: not the 1990 source, not the portrait
  assert.deepEqual(row.map((k) => k.photo ?? k.archive).filter(Boolean), ['f1970']);
});

test('a story with a place gives no card of its own: the story of that place is the card', () => {
  const row = cards({
    ...data,
    stories: [...stories, { year: 710, title: 'Eerste vermelding', place: 'field', source: 'book' }],
  });
  assert.ok(!row.some((k) => k.id === 'story:710'));
  assert.ok(row.some((k) => k.id === 'story:-1500'));
});

test('the real data: every place has a card', () => {
  const folder = new URL('../../data/', import.meta.url);
  const read = (f) => parse(readFileSync(new URL(f, folder), 'utf8'));
  const readFolder = (m) =>
    readdirSync(new URL(m, folder))
      .filter((f) => f.endsWith('.yaml'))
      .map((f) => [f.slice(0, -5), read(`${m}${f}`)]);
  const yearOf = (w) => (typeof w === 'string' ? Number(w.slice(0, 4)) : w);
  const real = readFolder('places/').map(([id, o]) =>
    interpretPlace({ id, ...o, claims: o.claims.map((x) => ({ ...x, when: yearOf(x.when) })) }),
  );
  const row = cards({
    places: real,
    sources: Object.fromEntries(readFolder('sources/')),
    stories: read('stories.yaml'),
  });
  for (const o of real)
    assert.ok(
      row.some((k) => k.item === o.id),
      o.id,
    );
});

test('without its own card a dot opens the general card of the photo, otherwise that of the building', () => {
  // Photo a has no year and belongs to a claim: then there is no separate photo card
  const data = {
    places: [
      interpretPlace({ id: 'house', name: 'Huis', kind: 'building', claims: [b('start', 1900, { photo: 'a' })] }),
    ],
    sources: {
      book: { kind: 'book' },
      a: { kind: 'photo', image: 'a.jpg', shows: [{ what: 'house', certainty: 'certain' }] },
      b: { kind: 'photo', image: 'b.jpg', shows: [{ what: 'house', certainty: 'certain' }] },
      c: { kind: 'photo', image: 'c.jpg' },
    },
  };
  const general = [{ id: 'house:0', photo: 'a' }];
  assert.deepEqual(cardForPhoto('a', general, data), { item: null, card: 'house:0' });
  assert.deepEqual(cardForPhoto('b', general, data), { item: 'house', card: 'photo:b' });
  assert.equal(cardForPhoto('c', general, data), null);
});

test('the own card of a photo goes before the card of a claim that borrows it', () => {
  const data = {
    places: [
      interpretPlace({ id: 'house', name: 'Huis', kind: 'building', claims: [b('start', 1857, { photo: 'a' })] }),
    ],
    sources: {
      book: { kind: 'book' },
      a: photo(1928, { image: 'a.jpg', shows: [{ what: 'house', certainty: 'certain' }] }),
    },
  };
  assert.deepEqual(cardForPhoto('a', [{ id: 'house:0', photo: 'a' }], data), { item: 'house', card: 'photo:a' });
});

test('a place that is only on the map keeps its card, marked so the timeline skips it', () => {
  const gate = {
    id: 'gate',
    name: 'Poort',
    mapOnly: true,
    claims: [{ about: 'start', when: 1854, text: 'Gebouwd.', source: 'b', certainty: 'possible' }],
  };
  const [card] = cards({ places: [gate], sources: {}, stories: [] });
  assert.deepEqual([card.item, card.mapOnly], ['gate', true]);
  assert.equal(checkCards({ ...gate, mapOnly: false }, 1832).length, 1);
});
