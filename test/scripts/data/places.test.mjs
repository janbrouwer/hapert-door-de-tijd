// Guards the checks on places: relations, names, measured values and sourced dimensions. All names here are made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import { parse } from 'yaml';
import { HASH_X, PLACE, accepts, addTo, build, make, publicFiles, refuses } from './helpers.mjs';

test('related is a list of other places', (t) => {
  const P = 'data/places/test-mill.yaml';
  const withList = (list) => publicFiles[P].replace(/}$/, `, related: ${list} }`);
  const fresh = (extra) =>
    `{ name: N, kind: building, ${extra}claims: [{ about: feature, text: t, source: open-photo, certainty: certain }] }`;
  const run = (files) => {
    const m = make({ ...publicFiles, ...files });
    t.after(() => rmSync(m.folder, { recursive: true }));
    return m;
  };
  const stop = { 'data/places/stop.yaml': fresh('') };

  const good = run({ ...stop, [P]: withList('[stop]') });
  assert.equal(good.out.status, 0, good.out.stderr);
  assert.deepEqual(JSON.parse(good.read('public/data.json')).places.find((o) => o.id === 'test-mill').related, [
    'stop',
  ]);

  for (const files of [
    { [P]: withList('stop') },
    { [P]: withList('[no-such]') },
    { [P]: withList('[test-mill]') },
    { [P]: withList('[stop, stop]') },
  ]) {
    const m = run({ ...stop, ...files });
    assert.equal(m.out.status, 1, m.out.stdout);
    assert.match(m.out.stderr, /data\/places\/test-mill\.yaml: related/);
  }
});

test('partOf and photo of a place', (t) => {
  const P = 'data/places/test-mill.yaml';
  const fresh = (extra) =>
    `{ name: N, kind: building, ${extra}claims: [{ about: feature, text: t, source: open-photo, certainty: certain }] }`;
  const withFields = (fields) => publicFiles[P].replace(/}$/, `, ${fields} }`);
  const run = (files) => {
    const m = make({ ...publicFiles, ...files });
    t.after(() => rmSync(m.folder, { recursive: true }));
    return m;
  };
  const onMap = 'location: { rd: [145000, 375000] }, ';
  const part = (target) => fresh(`partOf: ${target}, ${onMap}`);
  const base = {
    'data/sources/image-photo.yaml':
      '{ title: Beeld, kind: photo, license: CC0-1.0, attribution: Niemand, image: b.jpg }',
    'public/images/b.jpg': 'x',
    'public/images/thumbnails/b.jpg': HASH_X,
    'data/places/dot.yaml': fresh(onMap),
    'data/places/nowhere.yaml': fresh(''),
    'data/places/porch.yaml': part('test-mill'),
  };

  const good = run({ ...base, [P]: withFields('photo: image-photo'), 'data/places/fence.yaml': part('dot') });
  assert.equal(good.out.status, 0, good.out.stderr);
  const out = JSON.parse(good.read('public/data.json')).places;
  assert.equal(out.find((o) => o.id === 'porch').partOf, 'test-mill');
  assert.equal(out.find((o) => o.id === 'test-mill').photo, 'image-photo');

  const errorLines = (files) => {
    const m = run({ ...base, ...files });
    assert.equal(m.out.status, 1, m.out.stdout);
    return m.out.stderr.split('\n').filter((r) => r.startsWith('  - '));
  };
  for (const target of ['no-such', 'door', 'porch', 'nowhere']) {
    const r = errorLines({ 'data/places/door.yaml': part(target) });
    assert.deepEqual(r, [
      `  - data/places/door.yaml: partOf: "${target}" must be the id of another place on the map, and that place may not have a partOf itself`,
    ]);
  }
  assert.deepEqual(errorLines({ 'data/places/door.yaml': fresh('partOf: test-mill, ') }), [
    '  - data/places/door.yaml: partOf is only possible for a place that is on the map itself: fill in bag or location.rd',
  ]);
  for (const photo of ['no-such', 'bag']) {
    assert.deepEqual(errorLines({ [P]: withFields(`photo: ${photo}`) }), [
      `  - ${P}: photo "${photo}" is not a photo or a source with an image`,
    ]);
  }
  const noImage = run({ ...base, [P]: withFields('photo: open-photo') });
  assert.equal(noImage.out.status, 0, noImage.out.stderr); // a photo without image
  const unlinked = '{ title: T, kind: photo, license: unknown, attribution: N }';
  assert.deepEqual(errorLines({ 'data/sources/unlinked.yaml': unlinked, [P]: withFields('photo: unlinked') }), [
    `  - ${P}: photo "unlinked" has no image and no link: add "url" to that source, or leave "photo" out`,
  ]);
});

test('the icon of a place is one of the drawings', (t) => {
  accepts(t, addTo('data/places/test-mill.yaml', 'icon: mill'));
  refuses(t, addTo('data/places/test-mill.yaml', 'icon: castle'), /icon "castle" does not exist/);
});

test('a value needs a number and a unit', (t) => {
  const files = (value) => ({ [PLACE]: publicFiles[PLACE].replace('text: t', `text: t, value: ${value}`) });
  const m = accepts(t, files('{ property: roof.ridge, number: 5.2, unit: m, range: [4.9, 5.4] }'));
  assert.equal(JSON.parse(m.read('public/data.json')).places[0].claims[0].value.number, 5.2);
  for (const [value, message] of [
    ['{ property: height, unit: m }', '"number"'],
    ['{ property: height, number: high, unit: m }', '"number"'],
    ['{ property: height, number: 5 }', 'unit "undefined"'],
    ['{ property: height, number: 5, unit: feet }', 'unit "feet"'],
    ['{ number: 5, unit: m }', '"property"'],
    ['{ property: Hoogte van het dak, number: 5, unit: m }', '"property"'],
    ['{ property: true, number: 5, unit: m }', '"property"'],
    ['{ property: [roof], number: 5, unit: m }', '"property"'],
    ['{ property: height, number: 5, unit: m, range: [6, 7] }', '"range"'],
    ['{ property: height, number: 5, unit: m, range: 6 }', '"range"'],
    ['{ property: height, number: 5, unit: m, secret: x }', 'unknown field "secret"'],
    ['5', 'must be a block'],
  ])
    refuses(t, files(value), new RegExp(`test-mill\\.yaml: claim "t": value: ${message}`));
});

const dimension = (number, fields = 'unit: m, text: t, source: open-photo, certainty: possible') =>
  `{ number: ${number}, ${fields} }`;
const PART = 'text: t, source: open-photo, certainty: certain';
const posts = (fields) =>
  addTo(
    PLACE,
    `shape: { model: gate-posts, bearing: 0, opening: 3, post: 0.5, height: 2, plate: [0.7, 0.1], pyramid: 0.3, parts: { posts: { ${PART} }, capping: { ${PART} } }, ${fields} }`,
  );

test('a dimension with a dotted name lands at that key in the shape', (t) => {
  const shapeOf = (files) => JSON.parse(accepts(t, files).read('public/data.json')).places[0].shape;
  const annex = 'length: 3, depth: 3, ridge: 3, eaves: 2, door: [1, 2, 0, 2]';
  const portal = '{ glazedFront: [1, 2, 0, 2], canopy: 2.5, door: [1, 2] }';
  const inPart = shapeOf(
    addTo(
      PLACE,
      `shape: { model: flat-roof, facing: 0, parts: {
    building: { ${PART}, length: 10, depth: 8, cornice: 4.2 }, openings: { ${PART}, windows: [], shutters: [], portal: ${portal} },
    chimneys: { ${PART}, sizes: [[1, 2, 1, 2, 5]] }, annex: { ${PART}, ${annex} }, rearAnnex: { ${PART}, length: 2 } }, dimensions: { building.height: ${dimension(4)} } }`,
    ),
  );
  assert.equal(inPart.parts.building.height, 4);
  assert.equal(inPart.dimensions['building.height'].certainty, 'possible'); // the evidence stays, the wiki shows it

  // a block of which every number is a dimension need not be there
  const details = ['carriage', 'inventedCarriageDetails'].map((name) => `${name}: { ${PART} }`).join(', ');
  const sizes = Object.entries({ length: 7, width: 2, height: 3, wheelbase: 2, wheelDiameter: 0.8 })
    .map(([key, number]) => `sizes.carriage.${key}: ${dimension(number)}`)
    .join(', ');
  const tram = shapeOf(
    addTo(
      PLACE,
      `shape: { model: tram, trams: [{ name: T, years: { from: 1900, to: 1910 }, center: [145000, 375000], vehicles: [carriage] }], parts: { ${details} },
    track: { sections: [{ name: S, margin: 1, points: [[144900, 375000], [145100, 375000]] }] }, dimensions: { ${sizes}, track.gauge: ${dimension(1.067)} } }`,
    ),
  );
  assert.deepEqual([tram.sizes.carriage.length, tram.track.gauge], [7, 1.067]);

  assert.equal(shapeOf(addTo(PLACE, `shape: { width: 5, dimensions: { ridge: ${dimension(6)} } }`)).ridge, 6); // a simple building
  const list = addTo(
    PLACE,
    `shape: { model: gate-posts, bearing: 0, opening: 3, post: 0.5, height: 2, pyramid: 0.3, parts: { posts: { ${PART} }, capping: { ${PART} } }, dimensions: { plate: ${dimension('[0.7, 0.1]')} } }`,
  );
  assert.deepEqual(shapeOf(list).plate, [0.7, 0.1]);
});

test('a dimension whose name is no key of the model is refused', (t) => {
  for (const name of [
    'wheelbase',
    'openning',
    'posts',
    'capping',
    'gates',
    'parts',
    'posts.height',
    'cap.ridge',
    'parts.posts.height',
    '__proto__.height',
    'anchor',
  ]) {
    refuses(
      t,
      posts(`dimensions: { ${name}: ${dimension(1)} }`),
      new RegExp(`test-mill\\.yaml: shape\\.dimensions\\.${name}: is no key`),
    );
  }
  refuses(
    t,
    addTo(PLACE, `shape: { dimensions: { cap.ridge: ${dimension(1)} } }`),
    /shape\.dimensions\.cap\.ridge: is no key/,
  );
  refuses(t, posts(`dimensions: { height: ${dimension(1)} }`), /shape\.dimensions\.height: .*also/);
  for (const [block, message] of [
    [dimension('high'), '"number"'],
    [dimension('[]'), '"number"'],
    [dimension('[[[1]]]'), '"number"'],
    [dimension(1, 'text: t, source: open-photo, certainty: possible'), 'unit "undefined"'],
    [dimension(1, `unit: m-nap, ${PART}`), 'unit "m-nap"'],
    [dimension(1, `unit: m2, ${PART}`), 'unit "m2"'],
    [dimension(1, 'unit: m, source: open-photo, certainty: possible'), '"text"'],
    [dimension(1, 'unit: m, text: t, certainty: possible'), '.*source'],
    [dimension(1, 'unit: m, text: t, source: open-photo'), 'certainty'],
    [dimension(1, `unit: m, ${PART}, secret: x`), 'unknown field "secret"'],
    ['3', 'must be a block'],
  ])
    refuses(t, posts(`dimensions: { gate: ${block} }`), new RegExp(`shape\\.dimensions\\.gate: ${message}`));
  refuses(t, posts('dimensions: 3'), /shape\.dimensions: must be a block/);
  // the mansion reads parts.far: the name of a part is no size
  const { shape } = parse(
    readFileSync(new URL('../../../data/places/kasteeltje-hapert.yaml', import.meta.url), 'utf8'),
  );
  const mansion = JSON.stringify(
    {
      ...shape,
      dimensions: {
        ...shape.dimensions,
        far: { number: 1, unit: 'm', text: 't', source: 'open-photo', certainty: 'possible' },
      },
    },
    (key, value) => (key === 'source' ? 'open-photo' : value),
  );
  refuses(t, addTo(PLACE, `shape: ${mansion}`), /shape\.dimensions\.far: is no key/);
  // a model that stops halfway did not read every key, so it says nothing about the names
  const stopped = build(
    t,
    addTo(
      PLACE,
      `shape: { model: flat-roof, facing: 0, parts: { annex: { ${PART} } }, dimensions: { annex.depth: ${dimension(3)} } }`,
    ),
  ).out.stderr;
  assert.match(stopped, /the model cannot be built/);
  assert.doesNotMatch(stopped, /is no key/);
});

test('a place can have other names in some years, and wrong years are refused', (t) => {
  const named = (names) => addTo(PLACE, `names: ${names}`);
  accepts(t, named('[{ name: A, to: 1900 }, { name: B, from: 1901 }]'));
  for (const names of [
    'A',
    '[]',
    '[{ name: A }]',
    '[{ from: 1900 }]',
    '[{ name: A, from: 1901, to: 1900 }]',
    '[{ name: A, from: "1900" }]',
  ])
    refuses(t, named(names), /names must be a list of/);
  refuses(t, named('[{ name: A, to: 1900 }, { name: B, from: 1900 }]'), /names: the years of two names overlap/);
});
