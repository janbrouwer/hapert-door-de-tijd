// Guards the cards of a building or place: which there are, their facts and their order. The made-up data is in test/fixtures/card-data.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { interpretPlace } from '../../src/stories/claims.js';
import { cards, cardForPhoto } from '../../src/stories/general-row.js';
import { selectAddresses, placeCards, mostImportant } from '../../src/stories/place-cards.js';
import { photoNearestYear } from '../../src/stories/place-photos.js';
import { lifespan } from '../../src/stories/place-years.js';
import { checkCards } from '../../src/stories/check-cards.js';
import { BAG, b, places, photo, sources, data, shown, parts, partSources } from '../fixtures/card-data.mjs';

test('a mill: first the building itself, then claims and the photo that has no card yet', () => {
  const [own, ...rest] = placeCards(BAG, data, {
    name: 'de molen',
    mapData: { from: 1896, to: Infinity },
    addresses: ['A 1', 'A 3', 'A 5', 'A 7'],
    inBag: true,
  });
  assert.deepEqual(
    [own.id, own.item, own.about, own.year, own.short],
    ['mill:about', 'mill', true, null, 'Over dit gebouw'],
  );
  assert.ok(![own, ...rest].some((k) => 'request' in k)); // what we still look for stays in the data
  assert.deepEqual(own.facts, [
    ['Gebouwd', 'tussen 1892 en 1898, volgens de kaartgegevens 1896'],
    ['Adres', 'A 1, A 3, A 5 en nog 1'],
  ]);
  assert.deepEqual(own.source, ['f1990', 'bag']);
  assert.deepEqual(
    rest.map((k) => [k.year, k.short, k.heading, k.photo, k.archive]),
    [
      [1898, 'Molen gebouwd', 'De molen wordt gebouwd', null, null],
      [1967, 'De molen in verval', 'De molen in verval', 'f1970', null],
      [1990, 'Foto bij de bron', 'Foto 1990', null, 'f1990'],
      [null, 'Bijzonderheid', 'Bijzonderheid', null, null],
    ],
  );
});

test('other sources, open ends, a model, a plain building and something that is no building', () => {
  const cardsOf = (item, more) => placeCards(item, data, { name: item, addresses: [], ...more });
  assert.equal(cardsOf('swan')[0].facts[0][1], '1892, een andere bron noemt 1900 tot 1910');
  const house = cardsOf('house');
  assert.deepEqual(house[0].facts.slice(0, 2), [
    ['Gebouwd', 'rond 1925'],
    ['Gesloopt', '1962 of later'],
  ]);
  assert.deepEqual(
    house.slice(1).map((k) => k.short),
    ['Gebouwd', 'Gesloopt'],
  ); // with a model, what has no year goes in a fold-out
  const plain = cardsOf(BAG.replace(/1$/, '2'), { mapData: { from: 1967, to: Infinity }, inBag: true });
  assert.equal(plain.length, 1);
  assert.deepEqual(
    plain[0].facts.map((f) => f[1]),
    ['1967', 'niet bekend'],
  );
  assert.deepEqual(
    cardsOf('accident').map((k) => k.short),
    ['Begin'],
  ); // one story and no building: one card
  const more = places.map((o) =>
    o.id === 'accident'
      ? {
          ...o,
          claims: [
            ...o.claims,
            { about: 'status', when: 1923, text: 'Hersteld.', source: 'f1990', certainty: 'certain' },
          ],
        }
      : o,
  );
  const [accident, ...rest] = placeCards('accident', { ...data, places: more }, { name: 'accident' });
  assert.deepEqual([accident.short, accident.facts], ['Over deze plek', [['Jaar', '1922']]]);
  assert.deepEqual(
    rest.map((k) => k.short),
    ['Begin', 'Toestand'],
  );
});

test('a demolished building: the year with its range, and that it is a block with a measured or estimated height', () => {
  const block = {
    from: 1982,
    fromRange: [1982, 1982],
    to: 2011,
    toRange: [2011, 2016],
    certainty: 2,
    blockSources: ['bag', 'ahn2'],
  };
  const firstOf = (item, more) =>
    placeCards(item, data, { name: 'Pand', mapData: { ...block, ...more }, inBag: true })[0];
  const loose = BAG.replace(/1$/, '3');
  const measured = firstOf(loose);
  assert.deepEqual(measured.facts.slice(0, 2), [
    ['Gebouwd', '1982'],
    ['Gesloopt', 'tussen 2011 en 2016'],
  ]);
  assert.match(measured.text, /blok met een plat dak.*gemeten vanuit de lucht/);
  assert.deepEqual(measured.source, ['bag', 'ahn2']);
  const estimated = firstOf(loose, { toRange: [null, 2011], certainty: 1 });
  assert.equal(estimated.facts[1][1], 'uiterlijk 2011');
  assert.match(estimated.text, /blok met een plat dak.*geschat/);
  assert.match(firstOf(BAG).text, /plat dak/); // also when there are stories about it
  assert.equal(firstOf(loose, { blockSources: undefined }).text, undefined);
  const rebuilt = { id: 'school', name: 'School', shape: { model: 'wings' }, claims: [] };
  assert.equal(
    placeCards('school', { places: [rebuilt], sources: data.sources }, { name: 'School', mapData: block })[0].text,
    undefined,
  ); // a model of its own is no block
  assert.deepEqual(lifespan(null, block), { from: 1982, to: 2016 });
});

test('a place whose photos all lack an image has cards with source cards and no large photo', () => {
  const house = (photo) => ({
    ...interpretPlace({
      id: 'house',
      name: 'Proefhuis',
      kind: 'building',
      claims: [b('use', 1930, { photo: 'borrowed' }), b('use', 1950)],
    }),
    photo,
  });
  const sourcesWith = (image) => ({
    book: { kind: 'book' },
    ...Object.fromEntries(
      [
        ['borrowed', 1930],
        ['front', 1940],
      ].map(([id, year]) => [id, photo(year, { ...image, viewpoint: {}, shows: shown('house') })]),
    ),
  });
  const linked = { places: [house('front')], sources: sourcesWith({}) };
  const row = placeCards('house', linked, { name: 'Proefhuis' });
  assert.deepEqual(
    row.filter((k) => k.photo),
    [],
  );
  assert.deepEqual(
    row.slice(1).map((k) => [k.id, k.archive]),
    [
      ['house:0', 'borrowed'],
      ['photo:front', 'front'],
      ['house:1', null],
    ],
  );
  assert.equal(row.find((k) => k.id === 'photo:front').text, ''); // the card itself says that the photo is not here
  const important = (sources) =>
    placeCards('house', { ...linked, sources }, { name: 'Proefhuis' }).map((k) => !!k.important);
  assert.deepEqual(important(linked.sources), important(sourcesWith({ image: 'a.webp' })));
  // The dot of the photographer still opens a card
  assert.deepEqual(cardForPhoto('borrowed', [], linked), { item: 'house', card: 'house:0' });
  assert.deepEqual(cardForPhoto('borrowed', cards({ ...linked, stories: [] }), linked), {
    item: null,
    card: 'house:0',
  });
});

test('addresses: a current address goes first, otherwise the old ones are marked once as former', () => {
  const [old, current] = [{ address: 'Nijverheidsweg 5', withdrawn: true }, { address: 'Markt 1' }];
  assert.deepEqual(selectAddresses([old, current]), { addresses: [current], former: false });
  assert.deepEqual(selectAddresses([old]), { addresses: [old], former: true });
  assert.deepEqual(selectAddresses(), { addresses: [], former: false });
  const address = (addresses) =>
    placeCards(BAG, data, { name: 'Pand', addresses, former: true, inBag: true })[0].facts.find(
      ([label]) => label === 'Adres',
    )[1];
  assert.equal(address(['A 1']), 'vroeger A 1');
  assert.equal(address(['A 1', 'A 3', 'A 5', 'A 7']), 'vroeger A 1, A 3, A 5 en nog 1');
});

test('important is a story with a heading or with a photo, a loose photo never', () => {
  const claims = [
    b('use', 1920, { heading: 'Alleen een kop' }),
    b('use', 1967, { source: 'f1967' }),
    b('use', 1865),
    b('use', 1930, { source: 'f1930' }),
    b('use', 1940, { photo: 'f1990' }),
  ];
  const g = {
    places: [interpretPlace({ id: 'mill', name: 'Molen', kind: 'building', claims })],
    sources: {
      book: { kind: 'book' },
      f1930: photo(1930),
      f1967: photo(1967, { image: 'a.jpg' }),
      f1990: photo(1990, { image: 'b.jpg' }),
    },
  };
  const row = placeCards('mill', g, { name: 'de molen' });
  assert.equal(row.length, 7);
  // 1930 only has a link to the archive: that is no photo
  assert.deepEqual(
    mostImportant(row)
      .slice(1)
      .map((k) => k.year),
    [1920, 1940, 1967],
  );
  assert.equal(mostImportant(row)[0].about, true);
});

test('without important cards the row stays whole', () => {
  const place = interpretPlace({ id: 'mill', name: 'Molen', kind: 'building', claims: [b('use', 1865)] });
  const bare = placeCards('mill', { places: [place], sources }, { name: 'de molen' });
  assert.ok(bare.length > 1);
  assert.deepEqual(mostImportant(bare), bare);
});

test('a line is not built or demolished but has been in use', () => {
  const line = interpretPlace({
    id: 'line',
    name: 'Proeflijn',
    kind: 'line',
    claims: [b('start', 1897), b('end', 1937)],
  });
  const [own] = placeCards('line', { places: [line], sources }, { name: 'Proeflijn' });
  assert.deepEqual(own.facts, [
    ['In gebruik vanaf', '1897'],
    ['Tot', '1937'],
  ]);
});

test('an accident on a line keeps its own location and does not change the start of the line', () => {
  const location = { description: 'In de bocht', rd: [145000, 375858], margin: 150 };
  const line = interpretPlace({
    id: 'line',
    name: 'Proeflijn',
    kind: 'line',
    claims: [
      b('start', 1897),
      b('construction', undefined, { short: '1896 of 1898', source: 'f1990' }),
      b('feature', 1916, { heading: 'Ongeluk', location }),
    ],
  });
  const [own, ...rest] = placeCards('line', { places: [line], sources }, { name: 'Proeflijn' });
  assert.deepEqual(own.facts, [
    ['Gebouwd', '1896 of 1898'],
    ['In gebruik vanaf', '1897'],
  ]);
  assert.ok(own.source.includes('f1990'));
  assert.deepEqual(own.location, null);
  const accident = rest.find((k) => k.heading === 'Ongeluk');
  assert.deepEqual(accident.location, location);
});

test('what has a construction year does not say it was built twice, and its long "short" does not go on a small card', () => {
  const long = '1896 of 1898 (locomotief)';
  const barn = interpretPlace({
    id: 'barn',
    name: 'Schuur',
    kind: 'building',
    claims: [b('start', 1900), b('construction', undefined, { short: long })],
  });
  const [own, ...rest] = placeCards('barn', { places: [barn], sources }, { name: 'Schuur' });
  assert.deepEqual(own.facts.slice(0, 2), [
    ['Gebouwd', long],
    ['In gebruik vanaf', '1900'],
  ]);
  assert.ok(!rest.some((k) => k.short === long));
  assert.deepEqual(checkCards(barn, 1832), []);
  assert.match(
    checkCards({ ...barn, claims: [b('construction', undefined, { short: 'x'.repeat(41) })] }, 1832)[0],
    /at most 40/,
  );
  assert.match(
    checkCards({ ...barn, claims: [b('construction', 1900, { short: long, heading: 'Kop' })] }, 1832)[0],
    /at most 20/,
  );
});

test('a place with parts has one row', () => {
  const g = { places: parts, sources: partSources };
  const row = (item) => placeCards(item, g, { name: 'Proefhuis' });
  const [own, ...rest] = row('house');
  assert.deepEqual(
    row('barn').map((k) => k.id),
    row('house').map((k) => k.id),
  );
  assert.deepEqual(
    rest.map((k) => [k.id, k.item]),
    [
      ['house:0', 'house'],
      ['barn:0', 'barn'],
      ['photo:both', 'house'],
      ['photo:inside', 'barn'], // the feature without a year belongs to a model
      ['barn:1', 'barn'],
      ['house:1', 'house'],
      ['gate:0', 'gate'],
      ['photo:foto2026', 'gate'],
    ],
  );
  assert.equal(own.id, 'house:about');
  assert.deepEqual(own.facts.slice(0, 2), [
    ['Gebouwd', '1854'],
    ['Gesloopt', '1962'],
  ]);
  assert.deepEqual(
    ['barn:0', 'gate:0'].map((id) => rest.find((k) => k.id === id).short),
    ['Gebouwd', 'Begin'],
  ); // a gate is no building
  assert.equal(photoNearestYear('house', 2026, g), 'foto2026');
});
