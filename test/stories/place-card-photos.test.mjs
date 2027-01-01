// Guards which photos get a card of their own at a place. The made-up data is in test/fixtures/card-data.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { interpretPlace } from '../../src/stories/claims.js';
import { cards, cardForPhoto } from '../../src/stories/general-row.js';
import { placeCards } from '../../src/stories/place-cards.js';
import { b, photo, shown, parts } from '../fixtures/card-data.mjs';

test('an estimated year puts the photo in its place, but dates no claim', () => {
  const withClaim = (when, more) => ({
    places: [interpretPlace({ id: 'barn', name: 'Schuur', kind: 'building', claims: [b('start', when, more)] })],
    sources: {
      book: { kind: 'book' },
      guess: photo(undefined, {
        image: 'old.jpg',
        yearEstimate: { year: 1925, earliest: 1910, latest: 1940, text: 't' },
        shows: [{ what: 'barn', certainty: 'certain' }],
      }),
    },
  });
  const row = (g) => placeCards('barn', g, { name: 'Schuur' }).slice(1);
  // Not chosen at the claim: the estimate does not count there, even when the year fits
  const loose = withClaim(1925, { source: 'guess' });
  assert.equal(cards({ ...loose, stories: [] })[0].photo, null);
  const card = row(loose).find((k) => k.id === 'photo:guess');
  assert.deepEqual(
    [card.year, card.dateLabel, card.period, card.headline],
    [1925, 'rond 1925', 'rond 1925, geschat', 'rond 1925'],
  );
  // Chosen with `photo` at another year: also a card of its own, in its place in the order
  assert.deepEqual(
    row(withClaim(1857, { photo: 'guess' })).map((k) => [k.year, k.photo]),
    [
      [1857, 'guess'],
      [1925, 'guess'],
    ],
  );
  assert.deepEqual(
    row(withClaim({ earliest: 1920, latest: 1930 }, { photo: 'guess' })).map((k) => k.photo),
    ['guess'],
  );
  // A real year outside the claim likewise
  const aged = withClaim(1857, { photo: 'guess' });
  aged.sources.guess = photo(1925, { image: 'old.jpg', shows: [{ what: 'barn', certainty: 'certain' }] });
  assert.deepEqual(
    row(aged).map((k) => [k.year, k.period]),
    [
      [1857, '1857'],
      [1925, '1925'],
    ],
  );
});

test('a photo on the card of a claim gets no card of its own through another part', () => {
  const row = (when, more = []) => {
    const house = {
      id: 'house',
      name: 'Proefhuis',
      kind: 'building',
      claims: [b('start', when, { photo: 'postcard' })],
    };
    const members = [house, { id: 'barn', name: 'Proefschuur', partOf: 'house', claims: more }];
    return placeCards(
      'house',
      {
        places: members.map(interpretPlace),
        sources: { book: { kind: 'book' }, postcard: photo(1930, { image: 'a.webp', shows: shown('barn') }) },
      },
      { name: 'Proefhuis' },
    )
      .filter((k) => k.photo === 'postcard')
      .map((k) => k.id);
  };
  assert.deepEqual(row(1930), ['house:0']);
  assert.deepEqual(row(1900), ['house:0', 'photo:postcard']); // another year: also a card of its own, but one
  assert.deepEqual(row(1930, [b('use', 1900, { photo: 'postcard' })]), ['barn:0', 'house:0']);
});

test('photos of a place from the same year come on one card', () => {
  const entry = (id, year, extra) => [id, photo(year, { image: `${id}.webp`, shows: shown('house'), ...extra })];
  const g = {
    places: parts,
    sources: {
      book: { kind: 'book' },
      ...Object.fromEntries([
        entry('a', 1930),
        entry('b', 1930, { viewpoint: {} }),
        entry('c', 1930),
        entry('estimated', undefined, { yearEstimate: { year: 1930, earliest: 1930, latest: 1930 } }),
        entry('barnPhoto', 1930, { shows: shown('barn') }),
        entry('archive', 1930, { image: undefined }),
      ]),
    },
  };
  const row = (onTop) => placeCards('house', g, { name: 'Proefhuis', onTop }).filter((k) => k.id.startsWith('photo:'));
  assert.deepEqual(
    row().map((k) => [k.id, k.short, k.mergedIds]),
    [
      ['photo:b', "3 foto's", ['photo:a', 'photo:c']], // with a viewpoint on top
      ['photo:estimated', 'Foto', []],
      ['photo:archive', 'Foto bij de bron', []],
      ['photo:barnPhoto', 'Foto', []],
    ],
  );
  const [merged] = row('photo:c'); // the tapped photo on top
  assert.deepEqual(
    [merged.id, merged.photo, merged.heading, merged.mergedIds],
    ['photo:c', 'c', "3 foto's", ['photo:a', 'photo:b']],
  );
  assert.deepEqual(cardForPhoto('c', [], g), { item: 'house', card: 'photo:c' });
});

test('photos without a year, a photo with only a period and a claim with its own photo each keep their own card', () => {
  const house = interpretPlace({
    id: 'house',
    name: 'Proefhuis',
    kind: 'building',
    claims: [b('start', 1930, { photo: 'own' })],
  });
  const entry = (id, year) => [id, photo(year, { image: `${id}.webp`, shows: shown('house') })];
  const g = {
    places: [house],
    sources: {
      book: { kind: 'book' },
      ...Object.fromEntries([
        entry('own', 1930),
        entry('a', 1930),
        entry('series', { earliest: 1930, latest: 1935 }),
        entry('undated1'),
        entry('undated2'),
      ]),
    },
  };
  assert.deepEqual(
    placeCards('house', g, { name: 'Proefhuis' })
      .slice(1)
      .map((k) => [k.id, k.mergedIds]),
    [
      ['house:0', []],
      ['photo:a', []],
      ['photo:series', []],
      ['photo:undated1', []],
      ['photo:undated2', []],
    ],
  );
});

test('a photo in the source of a claim with "underHeading" keeps its own card', () => {
  const house = interpretPlace({
    id: 'house',
    name: 'Proefhuis',
    kind: 'building',
    claims: [
      b('start', 1900, { heading: 'Huis gebouwd' }),
      b('use', 1930, { underHeading: 'Huis gebouwd', source: 'f1930' }),
    ],
  });
  const g = {
    places: [house],
    sources: { book: { kind: 'book' }, f1930: photo(1930, { image: 'a.webp', shows: shown('house') }) },
  };
  assert.deepEqual(
    placeCards('house', g, { name: 'Proefhuis' })
      .slice(1)
      .map((k) => k.id),
    ['house:0', 'photo:f1930'],
  );
});
