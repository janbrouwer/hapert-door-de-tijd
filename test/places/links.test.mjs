// Guards how photos and claims are linked to places, and the check of `shows`. All names here are made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkShows,
  unplacedPhotos,
  linkedPlaces,
  mainId,
  members,
  nameIn,
  aboutItem,
  jumpYear,
  stopYears,
  followText,
  checkThumbnails,
  imagesOf,
  thumbnailFor,
  creditParts,
  creditRights,
} from '../../src/places/links.js';

const BAG = '9999000000000001';
const LOOSE = '9999000000000002';
const places = [
  {
    id: 'test-mill',
    bag: BAG,
    claims: [
      { about: 'start', when: { earliest: 1892, latest: 1898 }, text: 'built', source: 'f1990', certainty: 'probable' },
      {
        about: 'status',
        when: { earliest: 1967, latest: 1970 },
        text: 'decay',
        source: 'f1967',
        certainty: 'probable',
      },
      { about: 'feature', text: 'sand path', source: 'talk', certainty: 'possible' },
    ],
  },
  {
    id: 'test-accident',
    claims: [{ about: 'start', when: 1922, text: 'accident', source: 'portrait', certainty: 'certain' }],
  },
];
const tag = (what) => ({ what, text: 'is on it', certainty: 'certain' });
const sources = {
  f1990: { kind: 'photo', year: 1990, shows: [tag('test-mill')] },
  f1970: { kind: 'photo', year: 1970, shows: [tag(BAG)] },
  f1967: { kind: 'photo', year: '1967-04-01', shows: [tag('test-mill'), { ...tag('test-mill'), where: [[0.5, 0.5]] }] },
  loose: {
    kind: 'photo',
    shows: [tag(LOOSE), { location: { description: 'sand path' }, text: 't', certainty: 'certain' }],
  },
  portrait: { kind: 'photo', year: 1922 },
  map: { kind: 'map', year: 1950, shows: [tag('test-mill')] },
  talk: { kind: 'oral', year: 2026 },
};

test('jumpYear: start takes the latest, the rest the earliest, an open end the other', () => {
  assert.equal(jumpYear('start', [1892, 1898]), 1898);
  assert.equal(jumpYear('start', [1892, Infinity]), 1892);
  assert.equal(jumpYear('end', [1958, 1964]), 1958);
  assert.equal(jumpYear('end', [-Infinity, 1964]), 1964);
  assert.equal(jumpYear('photo', [1970, 1970]), 1970);
});

test('the address of an image is encoded, and a source without image has none', () => {
  assert.deepEqual(imagesOf({ image: 'a b.jpg' }), ['./images/a%20b.jpg']);
  assert.deepEqual(imagesOf({ kind: 'photo' }), []);
});

test('aboutItem: events in order, undated apart, a BAG number works too', () => {
  for (const id of ['test-mill', BAG]) {
    const { events, undated } = aboutItem(id, { places, sources }, { from: 1896, to: Infinity });
    assert.deepEqual(
      events.map((m) => m.jump),
      [1898, 1967, 1967, 1970, 1990],
    ); // the BAG year 1896 gives way to own research
    assert.deepEqual(
      events.map((m) => m.kind),
      ['claim', 'claim', 'photo', 'photo', 'photo'],
    );
    assert.equal(events[2].shows.length, 2);
    assert.deepEqual(events[0].range, [1892, 1898]);
    assert.deepEqual(
      undated.map((m) => m.claim.text),
      ['sand path'],
    );
  }
});

test('aboutItem: a portrait is no photo of the accident and a year of telling is no event', () => {
  assert.deepEqual(
    aboutItem('test-accident', { places, sources }).events.map((m) => m.kind),
    ['claim'],
  );
});

test('aboutItem: an ordinary building has events from the map data', () => {
  const { events, undated } = aboutItem(LOOSE, { places, sources }, { from: 1955, to: 2001 });
  assert.deepEqual(events, [
    { kind: 'mapData', about: 'start', id: 'bag', range: [1955, 1955], jump: 1955 },
    { kind: 'mapData', about: 'end', id: 'bag', range: [2001, 2001], jump: 2001 },
  ]);
  assert.deepEqual(
    undated.map((m) => m.id),
    ['loose'],
  );
});

const ctx = { places: [{ id: 'test-mill', bag: BAG }], sources };
const reports = (source, pattern) => assert.match(checkShows({ kind: 'photo', ...source }, ctx).join('\n'), pattern);

test('check of shows', () => {
  assert.deepEqual(
    checkShows(
      {
        kind: 'photo',
        shows: [
          tag('test-mill'),
          tag(LOOSE),
          {
            location: { description: 'o', rd: [145000, 375000], margin: 5 },
            text: 't',
            certainty: 'certain',
            where: [
              [0, 0],
              [1, 1],
            ],
          },
        ],
      },
      ctx,
    ),
    [],
  );
  assert.deepEqual(checkShows({ kind: 'newspaper' }, ctx), []);
  assert.deepEqual(checkShows({ kind: 'photo', shows: [{ ...tag('test-mill'), detail: true }] }, ctx), []);
  reports({ shows: [{ ...tag('test-mill'), detail: false }] }, /detail/);
  reports({ kind: 'map', shows: [{ ...tag('test-mill'), detail: true }] }, /detail/);
  reports({ shows: [{ location: { description: 'o' }, text: 't', certainty: 'certain', detail: true }] }, /detail/);
  reports({ shows: [tag('no-such-place')] }, /no-such-place/);
  reports({ shows: [tag(9999000000000000)] }, /not a place/);
  reports({ kind: 'newspaper', shows: [tag('test-mill')] }, /photo or map/);
  reports({ shows: tag('test-mill') }, /list/);
  reports({ shows: [{ ...tag('test-mill'), location: { description: 'o' } }] }, /exactly one/);
  reports({ shows: [{ text: 't', certainty: 'certain' }] }, /exactly one/);
  reports({ shows: [{ ...tag('test-mill'), color: 'red' }] }, /color/);
  reports({ shows: [{ what: 'test-mill', certainty: 'certain' }] }, /text/);
  reports({ shows: [{ ...tag('test-mill'), certainty: 'reconstruction' }] }, /reconstruction/);
  reports({ shows: [{ ...tag('test-mill'), source: 'gone' }] }, /gone/);
  reports({ shows: [{ ...tag('test-mill'), where: [[0.5, 1.2]] }] }, /where/);
  reports({ shows: [{ ...tag('test-mill'), where: [] }] }, /where/);
  reports({ image: ['a.jpg', 'b.jpg'], shows: [{ ...tag('test-mill'), where: [[0, 0]] }] }, /image/);
  reports(
    { shows: [{ location: { rd: [1, 2] }, text: 't', certainty: 'certain' }] },
    /description[\s\S]*rd[\s\S]*margin/,
  );
  reports({ shows: [tag('test-mill'), tag(BAG)] }, /listed twice/);
  reports(
    { shows: [{ location: { description: 'o', rd: [145000, 375000], margin: '5' }, text: 't', certainty: 'certain' }] },
    /margin/,
  );
});

test('stopYears: unique, ascending, from `from` up to and including now', () => {
  const events = [1990, 1898, 1967, 1967, 1800, 2030, 1832].map((jump) => ({ jump }));
  assert.deepEqual(stopYears(events, 1832, 1990), [1832, 1898, 1967, 1990]);
});

const mill = () => {
  const event = (kind, jump, extra) => ({ kind, jump, ...extra });
  const events = [
    event('claim', 1898, { claim: { about: 'start' } }),
    event('photo', 1967),
    event('claim', 1967, { claim: { about: 'status' } }),
    event('photo', 1970),
    event('photo', 1970),
    event('photo', 1970),
    event('claim', 1990, { claim: { about: 'status' } }),
    event('mapData', 1990, { about: 'end' }),
  ];
  return {
    events,
    stops: stopYears(events, 1832, 2026),
    fromRange: [1892, 1898],
    toRange: [Infinity, Infinity],
    inBag: true,
  };
};

test('followText: the mill, every line', () => {
  const m = mill();
  assert.equal(followText(1891, m), 'Nog niet gebouwd');
  assert.equal(followText(1895, m), 'Gebouwd tussen 1892 en 1898');
  assert.equal(followText(1898, m), 'In dit jaar: gebouwd');
  assert.equal(followText(1967, m), 'In dit jaar: 1 foto, 1 vermelding');
  assert.equal(followText(1970, m), "In dit jaar: 3 foto's");
  assert.equal(followText(1990, m), 'In dit jaar: 2 vermeldingen');
  assert.equal(followText(1930, m), 'Tussen 1898 en 1967 is er geen jaartal bekend');
  assert.equal(followText(2000, m), 'Staat er nog');
  assert.equal(followText(2000, { ...m, inBag: false }), 'Einde onbekend');
});

test('followText: an estimated year counts apart and is no moment with a known year', () => {
  const photo = (jump) => ({ kind: 'photo', jump, source: { yearEstimate: { year: jump } } });
  const withEvents = (...events) => ({
    events,
    stops: stopYears(events, 1832, 2026),
    fromRange: [-Infinity, Infinity],
    toRange: [Infinity, Infinity],
    inBag: true,
  });
  const m = withEvents(
    photo(1928),
    { kind: 'photo', jump: 1933, source: { year: 1933 } },
    photo(1933),
    photo(1933),
    photo(1940),
    photo(1940),
    { kind: 'claim', jump: 1950, claim: { about: 'status' } },
  );
  assert.equal(followText(1933, m), "In dit jaar: 1 foto. Rond dit jaar, geschat: 2 foto's");
  assert.equal(followText(1940, m), "Rond dit jaar, geschat: 2 foto's");
  assert.equal(followText(1928, m), 'Rond dit jaar, geschat: 1 foto');
  assert.equal(followText(1900, m), 'Eerste bekende jaartal: 1933');
  assert.equal(followText(1930, m), 'Eerste bekende jaartal: 1933');
  assert.equal(followText(1945, m), 'Tussen 1933 en 1950 is er geen jaartal bekend');
  assert.equal(followText(1960, m), 'Staat er nog');
  const onlyEstimated = withEvents(photo(1928), photo(1940));
  for (const year of [1900, 1930, 1960]) assert.equal(followText(year, onlyEstimated), 'Er is geen jaartal bekend');
});

test('followText: demolition, no and one moment', () => {
  const nothing = {
    events: [],
    stops: [],
    fromRange: [-Infinity, Infinity],
    toRange: [Infinity, Infinity],
    inBag: false,
  };
  assert.equal(followText(1900, nothing), 'Over deze plek staat niets op de tijdlijn');
  assert.equal(followText(1960, { ...nothing, toRange: [1958, 1964] }), 'Gesloopt tussen 1958 en 1964');
  assert.equal(followText(1964, { ...nothing, toRange: [-Infinity, 1964] }), 'Gesloopt in 1964 of eerder');
  assert.equal(
    followText(1963, { ...nothing, toRange: [-Infinity, 1964] }),
    'Over deze plek staat niets op de tijdlijn',
  );
  const one = {
    ...nothing,
    events: [{ kind: 'claim', jump: 1950, claim: { about: 'status' } }],
    stops: [1950],
    inBag: true,
  };
  assert.equal(followText(1940, one), 'Eerste bekende jaartal: 1950');
  assert.equal(followText(1950, one), 'In dit jaar: 1 vermelding');
  assert.equal(followText(1951, one), 'Staat er nog');
});

test('unplaced: not linked, not in a claim and not left empty on purpose', () => {
  const photo = (shows) => ({ kind: 'photo', ...(shows && { shows }) });
  const all = {
    linked: photo([tag('test-mill')]),
    source: photo(),
    chosen: photo(),
    part: photo(),
    empty: photo([]),
    onlyLocation: photo([{ location: { description: 'sand path' } }]),
    nothing: photo(),
    map: { kind: 'map' },
  };
  const used = [{ claims: [{ source: ['source'], photo: 'chosen' }], shape: { parts: { cap: { source: 'part' } } } }];
  assert.deepEqual(
    unplacedPhotos(all, used).map(([id]) => id),
    ['onlyLocation', 'nothing'],
  );
  assert.deepEqual(
    unplacedPhotos(all, [...used, { photo: 'nothing' }]).map(([id]) => id),
    ['onlyLocation'],
  );
});

test('mainId and members: a part points to its main place', () => {
  const some = [{ id: 'house', bag: BAG }, { id: 'shed', partOf: 'house' }, { id: 'loose' }];
  assert.deepEqual(
    ['house', 'shed', BAG, 'loose', LOOSE].map((w) => mainId(w, some)),
    ['house', 'house', 'house', 'loose', LOOSE],
  );
  assert.deepEqual(
    ['house', 'shed', 'loose', LOOSE].map((w) => members(w, some).map((o) => o.id)),
    [['house', 'shed'], ['house', 'shed'], ['loose'], []],
  );
});

test('linkedPlaces: noted on one side, visible on both, without neighbours or chains', () => {
  const all = [
    { id: 'line', related: ['stop-a', 'stop-b'] },
    { id: 'stop-a' },
    { id: 'stop-b', related: ['line'] },
    { id: 'bench', related: ['stop-a'] },
  ];
  const of = (id) => linkedPlaces(id, all).map((o) => o.id);
  assert.deepEqual(of('line'), ['stop-a', 'stop-b']);
  assert.deepEqual(of('stop-a'), ['line', 'bench']);
  assert.deepEqual(of('stop-b'), ['line']); // both sides name each other: once
  assert.deepEqual(of('bench'), ['stop-a']);
  assert.deepEqual(of(null), []);
});

test('every image has a thumbnail for its card in the row, and no old one is left', () => {
  assert.deepEqual(checkThumbnails(['a.jpg', 'b.png'], ['a.jpg', 'b.png']), []);
  assert.deepEqual(checkThumbnails(['a.jpg', 'b.png'], ['b.png', 'c.jpg']), [
    ['a.jpg', 'the thumbnail is missing, run: uv run pipeline/thumbnails.py'],
    ['c.jpg', 'there is no image left for this thumbnail, run: uv run pipeline/thumbnails.py'],
  ]);
});

test('a place can have another name in some years', () => {
  const church = {
    name: 'Nu',
    names: [
      { name: 'Eerst', to: 1900 },
      { name: 'Tussen', from: 1950, to: 1951 },
    ],
  };
  assert.deepEqual(
    [1900, 1901, 1950, 1951, 1952].map((year) => nameIn(church, year)),
    ['Eerst', 'Nu', 'Tussen', 'Tussen', 'Nu'],
  );
  assert.equal(nameIn({ name: 'Nu' }, 1900), 'Nu');
});

test('the licence is printed once when the attribution already ends with it', () => {
  const rights = 'CC BY-SA 4.0',
    license = 'CC-BY-SA-4.0';
  assert.deepEqual(creditParts({ attribution: `Maker, Commons, ${rights}`, rights, license }, ', '), [
    'Maker, Commons',
    ', ',
    '',
  ]);
  assert.deepEqual(
    creditParts(
      { attribution: 'Maker, Commons, CC0', rights: 'Vrij te gebruiken (CC0 1.0)', license: 'CC0-1.0' },
      ', ',
    ),
    ['Maker, Commons', ', ', ''],
  );
  assert.deepEqual(creditParts({ attribution: 'Maker', rights, license }, '. '), ['Maker', '. ', '']);
});

test('a photo with only a remote picture gives that address, and the small one as thumbnail', () => {
  const remoteImage = { url: 'https://example.org/groot.jpg', small: 'https://example.org/klein.jpg' };
  assert.deepEqual(imagesOf({ remoteImage }), [remoteImage.url]);
  assert.equal(thumbnailFor({ remoteImage }), remoteImage.small);
  assert.equal(thumbnailFor({ remoteImage: { url: remoteImage.url } }), remoteImage.url);
  assert.equal(thumbnailFor({ image: 'a.jpg' }), './images/thumbnails/a.jpg');
  assert.equal(thumbnailFor({}), null);
});

test('under a picture only a remote one with unknown rights says nothing about rights', () => {
  const source = { license: 'unknown', rights: 'Rechten onbekend', remoteImage: { url: 'https://example.org/a.jpg' } };
  assert.equal(creditRights(source), undefined);
  assert.equal(creditRights({ ...source, remoteImage: undefined }), source.rights);
  assert.equal(creditRights({ ...source, license: 'copyright' }), source.rights);
});
