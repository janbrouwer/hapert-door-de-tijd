// Guards the story cards: which there are, their order, years, photos and short titles. The test case is made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { interpretPlace } from '../../src/stories/claims.js';
import { mostImportant, checkCards, nearestCard, photoNearestYear, photosOf, placeCards, cards, cardForPhoto, selectAddresses, lifespan, periods, findCard, whenPresent, markerPhoto } from '../../src/stories/stories.js';
import { positionOfYear } from '../../src/app/time.js';

const BAG = '9999000000000001';
const b = (about, when, extra) => ({ about, when, text: `${about} ${JSON.stringify(when)}`, source: 'book', certainty: 'probable', ...extra });
const places = [
  { id: 'mill', name: 'Proefmolen', kind: 'building', bag: BAG, wanted: 'Wie weet meer?', claims: [
    b('start', { earliest: 1892, latest: 1898 }, { source: 'f1990', heading: 'De molen wordt gebouwd', short: 'Molen gebouwd' }),
    b('status', { earliest: 1967, latest: 1970 }, { source: ['f1967', 'f1970'], heading: 'De molen in verval' }),
    b('feature', undefined),
  ] },
  { id: 'swan', name: 'Proefcafé', kind: 'building', claims: [b('start', 1892), b('start', { earliest: 1900, latest: 1910 }, { certainty: 'possible' })] },
  { id: 'house', name: 'Proefhuis', kind: 'building', shape: { model: 'mansion' }, claims: [
    b('feature', undefined), b('end', { earliest: 1962 }), b('start', 1925, { circa: true }),
  ] },
  { id: 'accident', name: 'Proefongeluk', kind: 'event', claims: [b('start', 1922, { source: 'portrait' })] },
  { id: 'field', name: 'Proefakker', kind: 'area', claims: [b('feature', undefined)] },
].map(interpretPlace);
const photo = (year, extra) => ({ kind: 'photo', title: `Foto ${year}`, year, url: 'https://voorbeeld.nl', shows: [{ what: 'mill', certainty: 'certain' }], ...extra });
const sources = {
  book: { kind: 'book' },
  f1967: photo(1967), f1970: photo(1970, { image: 'mill.webp' }), f1990: photo(1990),
  portrait: { kind: 'photo', year: 1922, image: 'portrait.webp' }, // without shows: belongs to no building
};
const stories = [{ year: -800000, title: 'Rivieren', text: 't', source: 'book' }, { year: -1500, title: 'Bronstijd', text: 't', source: ['book'] }];
const data = { places, sources };

test('the general row: stories, claims with a heading and one card per place without a heading, by year', () => {
  const row = cards({ ...data, stories });
  assert.deepEqual(row.map((k) => [k.item, k.year, k.dateLabel, k.short]), [
    [null, -800000, 'Oertijd', 'Rivieren'],
    [null, -1500, '1500 v.Chr.', 'Bronstijd'],
    ['swan', 1892, '1892', 'Proefcafé'],
    ['mill', 1898, 'uiterlijk 1898', 'Molen gebouwd'], // a start jumps to the latest possible year
    ['accident', 1922, '1922', 'Proefongeluk'],
    ['house', 1925, 'rond 1925', 'Proefhuis'],
    ['mill', 1967, 'in 1967', 'De molen in verval'], // without short the heading is the short title
    ['field', null, 'Jaar onbekend', 'Proefakker'],
  ]);
  assert.equal(new Set(row.map((k) => k.id)).size, row.length);
  assert.deepEqual([row[0].headline, row[3].headline, row[5].headline], ['Rivieren', '1892-98', 'rond 1925']);
  // Only a photo that shows the building and is from those years: not the 1990 source, not the portrait
  assert.deepEqual(row.map((k) => k.photo ?? k.archive).filter(Boolean), ['f1970']);
});

test('a story with a place gives no card of its own: the story of that place is the card', () => {
  const row = cards({ ...data, stories: [...stories, { year: 710, title: 'Eerste vermelding', place: 'field', source: 'book' }] });
  assert.ok(!row.some((k) => k.id === 'story:710'));
  assert.ok(row.some((k) => k.id === 'story:-1500'));
});

test('a year without a date is "circa", with a date it is exact', () => {
  const village = (extra) => cards({ places: [interpretPlace({ id: 'village', name: 'Dorp', claims: [b('feature', 710, extra)] })], sources, stories: [] })[0];
  const dateLabels = (k) => [k.dateLabel, k.period, k.headline];
  assert.deepEqual(dateLabels(village()), Array(3).fill('circa 710 n.Chr.'));
  assert.deepEqual(dateLabels(village({ date: '0710-07-29' })), Array(3).fill('710 n.Chr.'));
});

test('of several photos at a claim the card shows the one with a viewpoint, otherwise the first', () => {
  const photoOf = (extra) => cards({ places, stories: [], sources: { ...sources, f1967: photo(1967, { image: 'ouder.jpg' }), f1970: photo(1970, { image: 'mill.webp', ...extra }) } }).find((k) => k.year === 1967).photo;
  assert.equal(photoOf({ viewpoint: {} }), 'f1970');
  assert.equal(photoOf(), 'f1967');
});

test('a mill: first the building itself, then claims and the photo that has no card yet', () => {
  const [own, ...rest] = placeCards(BAG, data, { name: 'de molen', mapData: { from: 1896, to: Infinity }, addresses: ['A 1', 'A 3', 'A 5', 'A 7'], inBag: true });
  assert.deepEqual([own.id, own.item, own.about, own.year, own.short], ['mill:about', 'mill', true, null, 'Over dit gebouw']);
  assert.ok(![own, ...rest].some((k) => 'request' in k)); // what we still look for stays in the data
  assert.deepEqual(own.facts, [['Gebouwd', 'tussen 1892 en 1898, volgens de kaartgegevens 1896'], ['Adres', 'A 1, A 3, A 5 en nog 1']]);
  assert.deepEqual(own.source, ['f1990', 'bag']);
  assert.deepEqual(rest.map((k) => [k.year, k.short, k.heading, k.photo, k.archive]), [
    [1898, 'Molen gebouwd', 'De molen wordt gebouwd', null, null],
    [1967, 'De molen in verval', 'De molen in verval', 'f1970', null],
    [1990, 'Foto bij de bron', 'Foto 1990', null, 'f1990'],
    [null, 'Bijzonderheid', 'Bijzonderheid', null, null],
  ]);
});

test('other sources, open ends, a model, a plain building and something that is no building', () => {
  const cardsOf = (item, more) => placeCards(item, data, { name: item, addresses: [], ...more });
  assert.equal(cardsOf('swan')[0].facts[0][1], '1892, een andere bron noemt 1900 tot 1910');
  const house = cardsOf('house');
  assert.deepEqual(house[0].facts.slice(0, 2), [['Gebouwd', 'rond 1925'], ['Gesloopt', '1962 of later']]);
  assert.deepEqual(house.slice(1).map((k) => k.short), ['Gebouwd', 'Gesloopt']); // with a model, what has no year goes in a fold-out
  const plain = cardsOf(BAG.replace(/1$/, '2'), { mapData: { from: 1967, to: Infinity }, inBag: true });
  assert.equal(plain.length, 1);
  assert.deepEqual(plain[0].facts.map((f) => f[1]), ['1967', 'niet bekend']);
  assert.deepEqual(cardsOf('accident').map((k) => k.short), ['Begin']); // one story and no building: one card
  const more = places.map((o) => (o.id === 'accident' ? { ...o, claims: [...o.claims, { about: 'status', when: 1923, text: 'Hersteld.', source: 'f1990', certainty: 'certain' }] } : o));
  const [accident, ...rest] = placeCards('accident', { ...data, places: more }, { name: 'accident' });
  assert.deepEqual([accident.short, accident.facts], ['Over deze plek', [['Jaar', '1922']]]);
  assert.deepEqual(rest.map((k) => k.short), ['Begin', 'Toestand']);
});

test('a demolished building: the year with its range, and that it is a block with a measured or estimated height', () => {
  const block = { from: 1982, fromRange: [1982, 1982], to: 2011, toRange: [2011, 2016], certainty: 2, blockSources: ['bag', 'ahn2'] };
  const firstOf = (item, more) => placeCards(item, data, { name: 'Pand', mapData: { ...block, ...more }, inBag: true })[0];
  const loose = BAG.replace(/1$/, '3');
  const measured = firstOf(loose);
  assert.deepEqual(measured.facts.slice(0, 2), [['Gebouwd', '1982'], ['Gesloopt', 'tussen 2011 en 2016']]);
  assert.match(measured.text, /blok met een plat dak.*gemeten vanuit de lucht/);
  assert.deepEqual(measured.source, ['bag', 'ahn2']);
  const estimated = firstOf(loose, { toRange: [null, 2011], certainty: 1 });
  assert.equal(estimated.facts[1][1], 'uiterlijk 2011');
  assert.match(estimated.text, /blok met een plat dak.*geschat/);
  assert.match(firstOf(BAG).text, /plat dak/); // also when there are stories about it
  assert.equal(firstOf(loose, { blockSources: undefined }).text, undefined);
  const rebuilt = { id: 'school', name: 'School', shape: { model: 'wings' }, claims: [] };
  assert.equal(placeCards('school', { places: [rebuilt], sources: data.sources }, { name: 'School', mapData: block })[0].text, undefined); // a model of its own is no block
  assert.deepEqual(lifespan(null, block), { from: 1982, to: 2016 });
});

test('a full date goes along on the card, the year stays the date label', () => {
  const tram = interpretPlace({ id: 'tram', name: 'Tram', claims: [b('start', 1897, { date: '1897-06-30' })] });
  const [k] = cards({ places: [tram], sources, stories: [] });
  assert.deepEqual([k.dateLabel, k.date], ['1897', '1897-06-30']);
});

test('a small card names one year, the open card the whole period', () => {
  const period = { earliest: 1900, latest: 1910 };
  const abouts = ['end', 'change', 'use']; // use stands for the four without a photo from that year
  const barn = interpretPlace({ id: 'barn', name: 'Schuur', claims: abouts.map((about) => b(about, period, { heading: about, source: 'f1905' })) });
  const shows = [{ what: 'barn', certainty: 'certain' }];
  const extra = { f1905: photo(1905, { shows }), old: photo(period, { shows }) }; // f1905 is not from the first year: so no "in 1900"
  const row = placeCards('barn', { places: [barn], sources: { ...sources, ...extra } }, { name: 'Schuur' }).slice(1);
  assert.deepEqual(row.map((k) => k.dateLabel), ['1900 of later', '1900 of later', 'vanaf 1900', '1900 of later']); // the last one is the photo card
  assert.ok(row.every((k) => k.period === '1900 tot 1910' && k.year === 1900));
});

test('lifespan and nearest card', () => {
  const [mill, swan] = places;
  assert.deepEqual(lifespan(mill), { from: 1892, to: Infinity });
  assert.deepEqual(lifespan(swan), { from: -Infinity, to: Infinity }); // sources disagree about the start
  assert.deepEqual(lifespan(null, { from: 1967, to: 1980 }), { from: 1967, to: 1980 });
  // As in public/data.json: JSON has no Infinity, an open year is null there
  const open = (start, end) => lifespan(JSON.parse(JSON.stringify(interpretPlace({ claims: [b('start', start), b('end', end)] }))));
  assert.deepEqual(open(1854, { earliest: 1962 }), { from: 1854, to: Infinity });
  assert.deepEqual(open({ latest: 1854 }, 1962), { from: -Infinity, to: Infinity });
  const row = cards({ ...data, stories });
  assert.equal(nearestCard(row, 1960, (j) => j).year, 1967);
  assert.equal(nearestCard([], 1960, (j) => j), null);
});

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
  ]) assert.match(errors(o).join('; '), message);
});

test('the real data: every place has a card', () => {
  const folder = new URL('../../data/', import.meta.url);
  const read = (f) => parse(readFileSync(new URL(f, folder), 'utf8'));
  const readFolder = (m) => readdirSync(new URL(m, folder)).filter((f) => f.endsWith('.yaml')).map((f) => [f.slice(0, -5), read(`${m}${f}`)]);
  const yearOf = (w) => (typeof w === 'string' ? Number(w.slice(0, 4)) : w);
  const real = readFolder('places/').map(([id, o]) => interpretPlace({ id, ...o, claims: o.claims.map((x) => ({ ...x, when: yearOf(x.when) })) }));
  const row = cards({ places: real, sources: Object.fromEntries(readFolder('sources/')), stories: read('stories.yaml') });
  for (const o of real) assert.ok(row.some((k) => k.item === o.id), o.id);
});

test('a claim with its own photo shows it, also without a year, and then no separate photo card is added', () => {
  const withPhoto = places.map((o) => ({ ...o, claims: o.claims.map((x) => (x.short === 'Molen gebouwd' ? { ...x, photo: 'undated' } : x)) }));
  const g = { places: withPhoto, sources: { ...sources, undated: photo(undefined, { image: 'old.jpg' }) } };
  assert.equal(cards({ ...g, stories: [] }).find((k) => k.short === 'Molen gebouwd').photo, 'undated');
  assert.equal(placeCards(BAG, g, { name: 'de molen' }).filter((k) => k.photo === 'undated').length, 1);
});

test('a place whose photos are all withheld has cards with source cards and no large photo', () => {
  const house = (photo) => ({ ...interpretPlace({ id: 'house', name: 'Proefhuis', kind: 'building', claims: [b('use', 1930, { photo: 'borrowed' }), b('use', 1950)] }), photo });
  const sourcesWith = (image) => ({ book: { kind: 'book' }, ...Object.fromEntries([['borrowed', 1930], ['front', 1940]].map(([id, year]) => [id, photo(year, { ...image, viewpoint: {}, shows: shown('house') })])) });
  const withheld = { places: [house('front')], sources: sourcesWith({ imageWithheld: true }) };
  const row = placeCards('house', withheld, { name: 'Proefhuis' });
  assert.deepEqual(row.filter((k) => k.photo), []);
  assert.deepEqual(row.slice(1).map((k) => [k.id, k.archive]), [['house:0', 'borrowed'], ['photo:front', 'front'], ['house:1', null]]);
  assert.equal(row.find((k) => k.id === 'photo:front').text, ''); // the card itself says that the photo is not here
  const important = (sources) => placeCards('house', { ...withheld, sources }, { name: 'Proefhuis' }).map((k) => !!k.important);
  assert.deepEqual(important(withheld.sources), important(sourcesWith({ image: 'a.webp' })));
  // The dot of the photographer still opens a card
  assert.deepEqual(cardForPhoto('borrowed', [], withheld), { item: 'house', card: 'house:0' });
  assert.deepEqual(cardForPhoto('borrowed', cards({ ...withheld, stories: [] }), withheld), { item: null, card: 'house:0' });
});

test('addresses: a current address goes first, otherwise the old ones are marked once as former', () => {
  const [old, current] = [{ address: 'Nijverheidsweg 5', withdrawn: true }, { address: 'Markt 1' }];
  assert.deepEqual(selectAddresses([old, current]), { addresses: [current], former: false });
  assert.deepEqual(selectAddresses([old]), { addresses: [old], former: true });
  assert.deepEqual(selectAddresses(), { addresses: [], former: false });
  const address = (addresses) => placeCards(BAG, data, { name: 'Pand', addresses, former: true, inBag: true })[0].facts.find(([label]) => label === 'Adres')[1];
  assert.equal(address(['A 1']), 'vroeger A 1');
  assert.equal(address(['A 1', 'A 3', 'A 5', 'A 7']), 'vroeger A 1, A 3, A 5 en nog 1');
});

test('an estimated year puts the photo in its place, but dates no claim', () => {
  const withClaim = (when, more) => ({
    places: [interpretPlace({ id: 'barn', name: 'Schuur', kind: 'building', claims: [b('start', when, more)] })],
    sources: { book: { kind: 'book' }, guess: photo(undefined, { image: 'old.jpg', yearEstimate: { year: 1925, earliest: 1910, latest: 1940, text: 't' }, shows: [{ what: 'barn', certainty: 'certain' }] }) },
  });
  const row = (g) => placeCards('barn', g, { name: 'Schuur' }).slice(1);
  // Not chosen at the claim: the estimate does not count there, even when the year fits
  const loose = withClaim(1925, { source: 'guess' });
  assert.equal(cards({ ...loose, stories: [] })[0].photo, null);
  const card = row(loose).find((k) => k.id === 'photo:guess');
  assert.deepEqual([card.year, card.dateLabel, card.period, card.headline], [1925, 'rond 1925', 'rond 1925, geschat', 'rond 1925']);
  // Chosen with `photo` at another year: also a card of its own, in its place in the order
  assert.deepEqual(row(withClaim(1857, { photo: 'guess' })).map((k) => [k.year, k.photo]), [[1857, 'guess'], [1925, 'guess']]);
  assert.deepEqual(row(withClaim({ earliest: 1920, latest: 1930 }, { photo: 'guess' })).map((k) => k.photo), ['guess']);
  // A real year outside the claim likewise
  const aged = withClaim(1857, { photo: 'guess' });
  aged.sources.guess = photo(1925, { image: 'old.jpg', shows: [{ what: 'barn', certainty: 'certain' }] });
  assert.deepEqual(row(aged).map((k) => [k.year, k.period]), [[1857, '1857'], [1925, '1925']]);
});

test('without its own card a dot opens the general card of the photo, otherwise that of the building', () => {
  // Photo a has no year and belongs to a claim: then there is no separate photo card
  const data = { places: [interpretPlace({ id: 'house', name: 'Huis', kind: 'building', claims: [b('start', 1900, { photo: 'a' })] })], sources: {
    book: { kind: 'book' },
    a: { kind: 'photo', image: 'a.jpg', shows: [{ what: 'house', certainty: 'certain' }] },
    b: { kind: 'photo', image: 'b.jpg', shows: [{ what: 'house', certainty: 'certain' }] },
    c: { kind: 'photo', image: 'c.jpg' },
  } };
  const general = [{ id: 'house:0', photo: 'a' }];
  assert.deepEqual(cardForPhoto('a', general, data), { item: null, card: 'house:0' });
  assert.deepEqual(cardForPhoto('b', general, data), { item: 'house', card: 'photo:b' });
  assert.equal(cardForPhoto('c', general, data), null);
});

test('the own card of a photo goes before the card of a claim that borrows it', () => {
  const data = { places: [interpretPlace({ id: 'house', name: 'Huis', kind: 'building', claims: [b('start', 1857, { photo: 'a' })] })], sources: {
    book: { kind: 'book' }, a: photo(1928, { image: 'a.jpg', shows: [{ what: 'house', certainty: 'certain' }] }),
  } };
  assert.deepEqual(cardForPhoto('a', [{ id: 'house:0', photo: 'a' }], data), { item: 'house', card: 'photo:a' });
});

test('when a place does not exist in the selected year, the label says when it did', () => {
  const labelAt = (spot, year) => whenPresent(periods(spot), year, (j) => positionOfYear(j, 2026, 1832));
  const placeOf = (kind, ...claims) => ({ place: interpretPlace({ kind, claims }) });
  // For a building in 3D the years in which it is drawn count, not those of the place. First and last year count
  const drawn = { ...placeOf('building', b('start', 1800)), faces: [], from: 1956, fromRange: [-Infinity, 1956], to: 1962, toRange: [1962, 1972] };
  assert.deepEqual([1955, 1956, 1962, 1963].map((j) => labelAt(drawn, j)), ['tot ca. 1967', '', '', 'tot ca. 1967']);
  // No start year known: the viewer draws the building from 1832, but that year does not go on the label
  assert.equal(labelAt({ ...drawn, from: 1832, fromRange: [-Infinity, Infinity] }, 1100), '');
  assert.equal(labelAt({ ...drawn, to: Infinity, toRange: undefined }, 1900), 'stond er al in 1956');
  // Before and after the period it says the same
  const demolished = placeOf('building', b('start', 1925), b('end', 1990));
  assert.deepEqual([1924, 1991].map((j) => labelAt(demolished, j)), ['1925 tot 1990', '1925 tot 1990']);
  const before = (...claims) => labelAt(placeOf('building', ...claims), 1700);
  assert.equal(before(b('start', 1925), b('end', { earliest: 1990, latest: 2002 })), '1925 tot ca. 1996');
  assert.equal(before(b('start', { earliest: 1854, latest: 1857 }), b('end', { earliest: 1962, latest: 1972 })), 'ca. 1855 tot ca. 1967');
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
  assert.equal(labelAt(placeOf('building', b('start', { earliest: -1600, latest: -1500 })), -2000), 'vanaf circa 1550 v.Chr.');
  const accident = placeOf('event', b('start', 1916));
  assert.deepEqual([1900, 1916, 2000].map((j) => labelAt(accident, j)), ['1916', '', '1916']);
  // In use twice: the period nearest on the slider goes on the label. Same start and end year: said once
  const find = placeOf('findspot', b('use', -1500), b('use', { earliest: 1100, latest: 1500 }));
  assert.deepEqual([-1600, -1500, -1400, 1000, 1500, 2026].map((j) => labelAt(find, j)), ['circa 1500 v.Chr.', '', 'circa 1500 v.Chr.', '1100 tot 1500', '', '1100 tot 1500']);
  assert.equal(labelAt(placeOf('area', b('feature', undefined), b('use', undefined)), 1500), ''); // nothing known, so no text
});

test('a place that is only on the map keeps its card, marked so the timeline skips it', () => {
  const gate = { id: 'gate', name: 'Poort', mapOnly: true, claims: [{ about: 'start', when: 1854, text: 'Gebouwd.', source: 'b', certainty: 'possible' }] };
  const [card] = cards({ places: [gate], sources: {}, stories: [] });
  assert.deepEqual([card.item, card.mapOnly], ['gate', true]);
  assert.equal(checkCards({ ...gate, mapOnly: false }, 1832).length, 1);
});

test('important is a story with a heading or with a photo, a loose photo never', () => {
  const claims = [b('use', 1920, { heading: 'Alleen een kop' }), b('use', 1967, { source: 'f1967' }), b('use', 1865), b('use', 1930, { source: 'f1930' }), b('use', 1940, { photo: 'f1990' })];
  const g = { places: [interpretPlace({ id: 'mill', name: 'Molen', kind: 'building', claims })], sources: {
    book: { kind: 'book' }, f1930: photo(1930), f1967: photo(1967, { image: 'a.jpg' }), f1990: photo(1990, { image: 'b.jpg' }),
  } };
  const row = placeCards('mill', g, { name: 'de molen' });
  assert.equal(row.length, 7);
  // 1930 only has a link to the archive: that is no photo
  assert.deepEqual(mostImportant(row).slice(1).map((k) => k.year), [1920, 1940, 1967]);
  assert.equal(mostImportant(row)[0].about, true);
});

test('without important cards the row stays whole', () => {
  const place = interpretPlace({ id: 'mill', name: 'Molen', kind: 'building', claims: [b('use', 1865)] });
  const bare = placeCards('mill', { places: [place], sources }, { name: 'de molen' });
  assert.ok(bare.length > 1);
  assert.deepEqual(mostImportant(bare), bare);
});

const photoOfTower = (year, extra, shows) => photo(year, { image: 'tower.jpg', shows: [{ what: 'tower', certainty: 'certain', ...shows }], ...extra });
const towers = {
  places: ['tower', 'only-details', 'only-archive'].map((id) => interpretPlace({ id, name: id, kind: 'building', claims: [] })),
  sources: {
    f1963: photoOfTower(1963), f1970: photoOfTower(1970), g1970: photoOfTower(1970, { viewpoint: {} }),
    d2008: photoOfTower(2008, {}, { detail: true }), h2008: photoOfTower(2008), a1990: photoOfTower(1990, { image: undefined }),
    r1910: photoOfTower(undefined, { yearEstimate: { year: 1910 } }),
    detail: photo(1970, { image: 'd.jpg', shows: [{ what: 'only-details', certainty: 'certain', detail: true }] }),
    archive: photo(1970, { shows: [{ what: 'only-archive', certainty: 'certain' }] }),
  },
};

test('the photo at a year is the nearest one, also before the first photo', () => {
  for (const [year, id] of [[1850, 'r1910'], [1962, 'f1963'], [1970, 'g1970'], [2008, 'h2008'], [1990, 'h2008']]) assert.equal(photoNearestYear('tower', year, towers), id, String(year));
});

test('the photos of a place are in order of time, without details and archive photos', () => {
  assert.deepEqual(photosOf('tower', towers).map((f) => f.id), ['r1910', 'f1963', 'f1970', 'g1970', 'h2008']);
  // A place with parts: the photos of all parts, and a photo showing two of them only once
  assert.deepEqual(photosOf('barn', { places: parts, sources: partSources }).map((f) => f.id), ['both', 'inside', 'foto2026']);
});

test('a detail photo is only in the series when the card passes it, in its place in time', () => {
  assert.deepEqual(photosOf('tower', towers, ['d2008']).map((f) => f.id), ['r1910', 'f1963', 'f1970', 'g1970', 'd2008', 'h2008']);
});

test('only details, only archive or a building without a place: no photo', () => {
  assert.equal(photoNearestYear('only-details', 1970, towers), null);
  assert.equal(photoNearestYear('only-archive', 1970, towers), null);
  assert.equal(photoNearestYear('9999000000000009', 1970, towers), null);
});

test('a photo that a claim borrows can be the large photo too, but a detail cannot', () => {
  const claims = [b('use', 1916, { photo: 'tram' }), b('use', 1970, { photo: 'inside' }), b('use', 2016, { photo: 'tram' })];
  const g = { places: [interpretPlace({ id: 'accident', name: 'Ongeluk', kind: 'event', claims })], sources: {
    old: photo(1900, { image: 'old.jpg', shows: [{ what: 'accident', certainty: 'certain' }] }),
    tram: photo('1916-05', { image: 'tram.jpg', shows: [{ what: 'tramway', certainty: 'certain' }] }),
    inside: photo(1970, { image: 'b.jpg', shows: [{ what: 'accident', certainty: 'certain', detail: true }] }),
  } };
  assert.equal(photoNearestYear('accident', 1916, g), 'tram');
  assert.equal(photoNearestYear('accident', 1970, g), 'tram');
  assert.equal(photoNearestYear('accident', 1850, g), 'old');
});

test('a line is not built or demolished but has been in use', () => {
  const line = interpretPlace({ id: 'line', name: 'Proeflijn', kind: 'line', claims: [b('start', 1897), b('end', 1937)] });
  const [own] = placeCards('line', { places: [line], sources }, { name: 'Proeflijn' });
  assert.deepEqual(own.facts, [['In gebruik vanaf', '1897'], ['Tot', '1937']]);
});

test('an accident on a line keeps its own location and does not change the start of the line', () => {
  const location = { description: 'In de bocht', rd: [145000, 375858], margin: 150 };
  const line = interpretPlace({ id: 'line', name: 'Proeflijn', kind: 'line', claims: [
    b('start', 1897), b('construction', undefined, { short: '1896 of 1898', source: 'f1990' }), b('feature', 1916, { heading: 'Ongeluk', location })] });
  const [own, ...rest] = placeCards('line', { places: [line], sources }, { name: 'Proeflijn' });
  assert.deepEqual(own.facts, [['Gebouwd', '1896 of 1898'], ['In gebruik vanaf', '1897']]);
  assert.ok(own.source.includes('f1990'));
  assert.deepEqual(own.location, null);
  const accident = rest.find((k) => k.heading === 'Ongeluk');
  assert.deepEqual(accident.location, location);
});

test('what has a construction year does not say it was built twice, and its long "short" does not go on a small card', () => {
  const long = '1896 of 1898 (locomotief)';
  const barn = interpretPlace({ id: 'barn', name: 'Schuur', kind: 'building', claims: [b('start', 1900), b('construction', undefined, { short: long })] });
  const [own, ...rest] = placeCards('barn', { places: [barn], sources }, { name: 'Schuur' });
  assert.deepEqual(own.facts.slice(0, 2), [['Gebouwd', long], ['In gebruik vanaf', '1900']]);
  assert.ok(!rest.some((k) => k.short === long));
  assert.deepEqual(checkCards(barn, 1832), []);
  assert.match(checkCards({ ...barn, claims: [b('construction', undefined, { short: 'x'.repeat(41) })] }, 1832)[0], /at most 40/);
  assert.match(checkCards({ ...barn, claims: [b('construction', 1900, { short: long, heading: 'Kop' })] }, 1832)[0], /at most 20/);
});

// A house with a barn and a gate as parts
const shown = (...ids) => ids.map((what) => ({ what, text: 'staat erop', certainty: 'certain' }));
const parts = [
  { id: 'house', name: 'Proefhuis', kind: 'building', bag: BAG, wanted: 'Vraag over het huis', claims: [b('start', 1854), b('end', 1962)] },
  { id: 'barn', name: 'Proefschuur', kind: 'building', partOf: 'house', shape: { model: 'barn' }, wanted: 'Vraag over de schuur', claims: [b('start', 1900), b('end', 1950), b('feature', undefined)] },
  { id: 'gate', name: 'Proefpoort', kind: 'findspot', partOf: 'house', claims: [b('start', 2026)] },
].map(interpretPlace);
const partSources = {
  book: { kind: 'book' },
  both: photo(1930, { image: 'both.webp', shows: shown('house', 'barn') }),
  inside: photo(1940, { image: 'inside.webp', shows: shown('barn') }),
  foto2026: photo(2026, { image: 'gate.webp', shows: shown('gate') }),
};

test('a place with parts has one row', () => {
  const g = { places: parts, sources: partSources };
  const row = (item) => placeCards(item, g, { name: 'Proefhuis' });
  const [own, ...rest] = row('house');
  assert.deepEqual(row('barn').map((k) => k.id), row('house').map((k) => k.id));
  assert.deepEqual(rest.map((k) => [k.id, k.item]), [
    ['house:0', 'house'], ['barn:0', 'barn'], ['photo:both', 'house'], ['photo:inside', 'barn'], // the feature without a year belongs to a model
    ['barn:1', 'barn'], ['house:1', 'house'], ['gate:0', 'gate'], ['photo:foto2026', 'gate'],
  ]);
  assert.equal(own.id, 'house:about');
  assert.deepEqual(own.facts.slice(0, 2), [['Gebouwd', '1854'], ['Gesloopt', '1962']]);
  assert.ok(![own, ...rest].some((k) => 'request' in k)); // the question about a part stays in the data too
  assert.deepEqual(['barn:0', 'gate:0'].map((id) => rest.find((k) => k.id === id).short), ['Gebouwd', 'Begin']); // a gate is no building
  assert.equal(photoNearestYear('house', 2026, g), 'foto2026');
});

test('a photo on the card of a claim gets no card of its own through another part', () => {
  const row = (when, more = []) => {
    const house = { id: 'house', name: 'Proefhuis', kind: 'building', claims: [b('start', when, { photo: 'postcard' })] };
    const members = [house, { id: 'barn', name: 'Proefschuur', partOf: 'house', claims: more }];
    return placeCards('house', { places: members.map(interpretPlace), sources: { book: { kind: 'book' }, postcard: photo(1930, { image: 'a.webp', shows: shown('barn') }) } }, { name: 'Proefhuis' })
      .filter((k) => k.photo === 'postcard').map((k) => k.id);
  };
  assert.deepEqual(row(1930), ['house:0']);
  assert.deepEqual(row(1900), ['house:0', 'photo:postcard']); // another year: also a card of its own, but one
  assert.deepEqual(row(1930, [b('use', 1900, { photo: 'postcard' })]), ['barn:0', 'house:0']);
});

test('a photo that only a claim of a part borrows also counts for the place', () => {
  const members = [{ id: 'house', claims: [] }, { id: 'barn', partOf: 'house', claims: [b('start', 1900, { photo: 'borrowed' })] }];
  assert.equal(photoNearestYear('house', 1900, { places: members, sources: { borrowed: photo(1900, { image: 'a.webp', shows: [] }) } }), 'borrowed');
});

const lifted = interpretPlace({ id: 'barn', name: 'Schuur', kind: 'building', claims: [
  b('start', 1900, { heading: 'Schuur gebouwd', source: 'book' }), b('start', 1905, { underHeading: 'Schuur gebouwd' }), b('use', 1902, { underHeading: 'Schuur gebouwd' }),
] });

test('a claim with "underHeading" is on the card of the claim with that heading, by year', () => {
  const g = { places: [lifted], sources };
  const ofPlace = placeCards('barn', g, { name: 'Schuur' });
  for (const row of [ofPlace.slice(1), cards({ ...g, stories: [] })]) {
    assert.deepEqual(row.map((k) => [k.id, k.year, k.mergedIds, k.subclaims.map((x) => x.when)]), [['barn:0', 1900, ['barn:2', 'barn:1'], [1902, 1905]]]);
    assert.equal(findCard(row, 'barn:1'), row[0]);
    assert.equal(findCard(row, 'barn:9'), undefined);
  }
  assert.equal(ofPlace[0].facts[0][1], '1900, een andere bron noemt 1905'); // the facts read all claims
});

test('photos of a place from the same year come on one card', () => {
  const entry = (id, year, extra) => [id, photo(year, { image: `${id}.webp`, shows: shown('house'), ...extra })];
  const g = { places: parts, sources: { book: { kind: 'book' }, ...Object.fromEntries([
    entry('a', 1930), entry('b', 1930, { viewpoint: {} }), entry('c', 1930),
    entry('estimated', undefined, { yearEstimate: { year: 1930, earliest: 1930, latest: 1930 } }),
    entry('barnPhoto', 1930, { shows: shown('barn') }), entry('archive', 1930, { image: undefined }),
  ]) } };
  const row = (onTop) => placeCards('house', g, { name: 'Proefhuis', onTop }).filter((k) => k.id.startsWith('photo:'));
  assert.deepEqual(row().map((k) => [k.id, k.short, k.mergedIds]), [
    ['photo:b', "3 foto's", ['photo:a', 'photo:c']], // with a viewpoint on top
    ['photo:estimated', 'Foto', []], ['photo:archive', 'Foto bij de bron', []], ['photo:barnPhoto', 'Foto', []],
  ]);
  const [merged] = row('photo:c'); // the tapped photo on top
  assert.deepEqual([merged.id, merged.photo, merged.heading, merged.mergedIds], ['photo:c', 'c', "3 foto's", ['photo:a', 'photo:b']]);
  assert.deepEqual(cardForPhoto('c', [], g), { item: 'house', card: 'photo:c' });
});

test('photos without a year, a photo with only a period and a claim with its own photo each keep their own card', () => {
  const house = interpretPlace({ id: 'house', name: 'Proefhuis', kind: 'building', claims: [b('start', 1930, { photo: 'own' })] });
  const entry = (id, year) => [id, photo(year, { image: `${id}.webp`, shows: shown('house') })];
  const g = { places: [house], sources: { book: { kind: 'book' }, ...Object.fromEntries([
    entry('own', 1930), entry('a', 1930), entry('series', { earliest: 1930, latest: 1935 }), entry('undated1'), entry('undated2'),
  ]) } };
  assert.deepEqual(placeCards('house', g, { name: 'Proefhuis' }).slice(1).map((k) => [k.id, k.mergedIds]), [['house:0', []], ['photo:a', []], ['photo:series', []], ['photo:undated1', []], ['photo:undated2', []]]);
});

test('a photo in the source of a claim with "underHeading" keeps its own card', () => {
  const house = interpretPlace({ id: 'house', name: 'Proefhuis', kind: 'building', claims: [b('start', 1900, { heading: 'Huis gebouwd' }), b('use', 1930, { underHeading: 'Huis gebouwd', source: 'f1930' })] });
  const g = { places: [house], sources: { book: { kind: 'book' }, f1930: photo(1930, { image: 'a.webp', shows: shown('house') }) } };
  assert.deepEqual(placeCards('house', g, { name: 'Proefhuis' }).slice(1).map((k) => k.id), ['house:0', 'photo:f1930']);
});

test('the check of "underHeading"', () => {
  const errors = (...claims) => checkCards({ name: 'Kort', claims }, 1832).join('; ');
  const heading = b('start', 1900, { heading: 'Kop' });
  assert.equal(errors(heading, b('start', 1905, { underHeading: 'Kop' })), '');
  const noHeading = (x) => `"underHeading" says "${x}", but that must be the "heading" of one other claim of the same place. Check that this heading exists, is literally the same and occurs only once`;
  assert.equal(errors(heading, b('start', 1905, { underHeading: 'Andere kop' })), noHeading('Andere kop'));
  assert.equal(errors(heading, heading, b('start', 1905, { underHeading: 'Kop' })), noHeading('Kop'));
  for (const [field, value] of [['heading', 'Eigen'], ['short', 'Eigen'], ['photo', 'f1990'], ['circa', true], ['location', {}], ['quote', 'x'], ['translation', 'x']]) {
    assert.equal(errors(heading, b('start', 1905, { underHeading: 'Kop', [field]: value })), `This claim is under "Kop". Remove "${field}", because it is not shown then`, field);
  }
  assert.equal(errors(heading, b('start', 1905, { underHeading: 'Kop', heading: 'Eigen', circa: true })), 'This claim is under "Kop". Remove "heading" and "circa", because they are not shown then');
  assert.match(errors(heading, b('start', 1905, { underHeading: 'Kop', heading: 'Eigen', short: 'Eigen', circa: true })), /Remove "heading", "short" and "circa"/);
});

test('the pin of a place takes its chosen photo, else the first photo that is published, never a page or a withheld one', () => {
  const photo = (year, extra) => ({ kind: 'photo', year, image: 'a.jpg', shows: [{ what: 'p' }], ...extra });
  const place = { id: 'p', claims: [] };
  const data = (sources) => ({ places: [place], sources });
  assert.equal(markerPhoto(place, data({ later: photo(1960), first: photo(1950) })), 'first');
  assert.equal(markerPhoto({ ...place, photo: 'later' }, data({ later: photo(1960), first: photo(1950) })), 'later');
  // Withheld: the public data has no image, and the mark alone is enough too
  const withheld = { old: photo(1920, { image: undefined, imageWithheld: true }), closed: photo(1930, { imageWithheld: true }), page: photo(1945, { kind: 'archive' }) };
  assert.equal(markerPhoto({ ...place, photo: 'closed' }, data(withheld)), null);
  assert.equal(markerPhoto(null, data(withheld)), null);
});
