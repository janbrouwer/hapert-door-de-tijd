// Guards that wrong input of any kind is refused with a message and no old output: one long test over all kinds, so look here too. All names here are made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { BAG, LOOSE, make, publicFiles } from './helpers.mjs';

test('what the script refuses', (t) => {
  const refused = (extra, pattern) => {
    const m = make({ ...publicFiles, 'public/data.json': 'old', ...extra });
    t.after(() => rmSync(m.folder, { recursive: true }));
    assert.equal(m.out.status, 1, m.out.stdout);
    assert.match(m.out.stderr, pattern);
    assert.doesNotMatch(m.out.stderr, /\n\s+at /); // a message, no stack trace
    assert.equal(m.read('public/data.json'), null);
  };
  const place = publicFiles['data/places/test-mill.yaml'];
  refused({ 'data/places/test-mill.yaml': place.replace(/}$/, ', residents: [] }') }, /residents/);
  refused({ 'data/places/test-mill.yaml': place.replace('text: t', 'text: "zie private/x.jpg"') }, /private\//);
  refused({ [`data/places/${LOOSE}.yaml`]: place }, /16 digits/);
  refused({ 'data/area.json': '{ "name": "private/x" }' }, /data\/area\.json: a public file never refers to private\//);
  // A story with a place: the card is the claim with a heading, in the same year
  const village = (extra = '') => ({
    'data/places/village.yaml': `{ name: Dorp, kind: area, claims: [{ about: feature, when: "0710-07-29", heading: K, text: t, source: open-photo, certainty: certain${extra} }] }`,
  });
  const with710 = (fields, extra = village()) => ({
    ...extra,
    'data/stories.yaml': `[{ year: 710, title: T, landscape: fields, source: open-photo, ${fields} }]`,
  });
  const withVillage = make({ ...publicFiles, ...with710('place: village', village(', quote: c, translation: v')) });
  t.after(() => rmSync(withVillage.folder, { recursive: true }));
  assert.equal(withVillage.out.status, 0, withVillage.out.stderr);
  refused(with710('place: village, text: t'), /"text" is not possible for a story with "place"/);
  refused(with710('place: elsewhere'), /place "elsewhere"/);
  refused(with710('place: test-mill'), /place "test-mill"/); // no heading
  refused(
    {
      ...with710('place: village'),
      'data/places/village.yaml': village()['data/places/village.yaml'].replace('0710', '0711'),
    },
    /place "village"/,
  );
  refused(
    {
      ...with710('place: village'),
      'data/places/village.yaml': village()['data/places/village.yaml'].replace(
        'kind: area',
        'kind: area, mapOnly: true',
      ),
    },
    /place "village" has "mapOnly"/,
  );
  refused(village(', quote: c'), /"quote" and "translation"/);
  refused(village(', translation: v'), /"quote" and "translation"/);
  refused(village(', quote: 1, translation: v'), /"quote" and "translation"/);

  // Only known fields, otherwise a misspelled one leaks out
  const mill = (from, to) => ({ 'data/places/test-mill.yaml': place.replace(from, to) });
  refused(mill(/}$/, ', resident: [] }'), /unknown field "resident"/);
  refused(mill(/}$/, ', Residents: [] }'), /unknown field "Residents"/);
  refused(mill('text: t', 'text: t, residents: []'), /claims: unknown field "residents"/);
  refused(mill(/}$/, ', location: { residents: [] } }'), /location: unknown field "residents"/);

  refused(mill(`"${BAG}"`, '1111000000000001'), /in quotes/);
  refused(mill(/}$/, ', location: { margin: "5" } }'), /margin/);
  refused(mill('text: t', 'text: t, location: { description: x, rd: [1, 2], margin: 5 }'), /location: rd must be/);
  refused(
    mill('about: feature', 'about: construction'),
    /with "about: construction", "short" is missing\. Fill in the text that goes on the card/,
  );
  for (const years of ['1973', '{ from: 1973.5 }', '{ since: 1973 }', '{ from: 1973, to: 1972 }'])
    refused(
      mill(
        /}$/,
        `, shape: { parts: { door: { text: t, source: open-photo, certainty: certain, years: ${years} } } } }`,
      ),
      /"years" is/,
    );

  // Faces from the register and an anchor of its own: only for a model on a building from the BAG
  const part = '{ text: t, source: open-photo, certainty: certain }';
  const posts = `model: gate-posts, bearing: 0, opening: 3, post: 0.5, height: 2, plate: [0.7, 0.1], pyramid: 0.3, parts: { posts: ${part}, capping: ${part} }`;
  const shape = (extra, model = posts) => mill(/}$/, `, shape: { ${[model, extra].filter(Boolean).join(', ')} } }`);
  const noBag = (extra) =>
    mill(`bag: "${BAG}"`, `location: { rd: [145000, 375000], margin: 1 }, shape: { ${posts}, ${extra} }`);
  const outline = '[[145000, 375000], [145010, 375000], [145010, 375010]]';
  const register = `register: { from: 2022, without: [${outline}] }`;
  const anchor = 'anchor: [145000, 375000]';
  const good = make({ ...publicFiles, ...shape(`${register}, ${anchor}`) });
  t.after(() => rmSync(good.folder, { recursive: true }));
  assert.equal(good.out.status, 0, good.out.stderr);
  for (const extra of [noBag(register), noBag(anchor), shape(register, ''), shape(anchor, '')])
    refused(extra, /only possible for a building with bag and shape\.model/);
  for (const block of [
    '2022',
    `{ without: [${outline}] }`,
    `{ from: 2022.5, without: [${outline}] }`,
    '{ from: 2022 }',
    `{ from: 2022, without: ${outline} }`,
    '{ from: 2022, without: [[[145000, 375000], [145010, 375000]]] }',
    '{ from: 2022, without: [[[1, 2], [145010, 375000], [145010, 375010]]] }',
    `{ from: 2022, without: [${outline}], to: 2030 }`,
  ])
    refused(shape(`register: ${block}`), /shape\.register is \{ from, without \}/);
  refused(shape('anchor: [1, 2]'), /shape\.anchor is a point/);

  // An estimated year of a photo: only for a photo without a year, with whole years in order and a reason
  const estimate = (block, kind = 'photo', year = '') => ({
    'data/sources/open-photo.yaml': publicFiles['data/sources/open-photo.yaml']
      .replace('kind: photo', `kind: ${kind}`)
      .replace('year: 1960', `${year}yearEstimate: ${block}`),
  });
  const fine = '{ year: 1925, earliest: 1910, latest: 1940, text: w }';
  const m = make({ ...publicFiles, ...estimate(fine) });
  t.after(() => rmSync(m.folder, { recursive: true }));
  assert.equal(m.out.status, 0, m.out.stderr);
  refused(estimate(fine, 'newspaper'), /only possible for a photo/);
  refused(estimate(fine, 'photo', 'year: 1925, '), /together with "year"/);
  for (const block of [
    '1925',
    fine.replace('1925', '1925.5'),
    fine.replace('1910', '"1910-01-01"'),
    fine.replace('1925', '1909'),
    fine.replace('1940', '1924'),
    fine.replace(', text: w', ''),
    fine.replace('text: w', 'text: w, circa: true'),
  ])
    refused(estimate(block), /yearEstimate/);

  for (const content of [
    'claims: [null]',
    'claims: { about: start, text: t, source: open-photo, certainty: certain }',
  ]) {
    refused(
      { 'data/places/test-mill.yaml': `{ name: N, kind: building, ${content} }` },
      /data\/places\/test-mill\.yaml: "claims" must be a list/,
    );
  }

  for (const image of ['../x.jpg', 'folder/x.jpg', '.x.jpg']) {
    refused(
      {
        'data/sources/loose.yaml': `{ title: T, kind: photo, license: unknown, attribution: N, url: "https://example.org/x", image: ${image} }`,
      },
      /file name/,
    );
  }

  // Nothing unknown in the folders that are read or published
  for (const f of [
    'data/places/old.yml',
    'data/sources/folder/x.yaml',
    'data/residents.yaml',
    'data/contributors.yaml',
    'data/places/x.yaml.bak',
  ])
    refused({ [f]: 'x' }, /does not belong here/);
  for (const f of [
    'public/private.json',
    'public/.env',
    'public/landscape/.secret',
    'public/landscape/photo.jpg',
    'public/landscape/2/photo.webp',
    'public/subsurface/scan.PNG',
  ])
    refused({ [f]: 'x' }, /public\//);
});

test('an empty block or a folder as image gives a message, no stack trace', (t) => {
  const place = publicFiles['data/places/test-mill.yaml'];
  for (const [extra, pattern] of [
    [{ 'data/stories.yaml': '[null]' }, /stories\.yaml: .*list of blocks/],
    [{ 'data/subsurface.yaml': '[null]' }, /subsurface\.yaml: .*list of blocks/],
    [
      { 'data/places/test-mill.yaml': place.replace(/}$/, ', shape: { parts: { body: } } }') },
      /test-mill\.yaml: shape\.parts\.body/,
    ],
  ]) {
    const m = make({ ...publicFiles, 'public/data.json': 'old', ...extra });
    t.after(() => rmSync(m.folder, { recursive: true }));
    assert.equal(m.out.status, 1, m.out.stdout);
    assert.match(m.out.stderr, pattern);
    assert.doesNotMatch(m.out.stderr, /\n\s+at /);
    assert.equal(m.read('public/data.json'), null);
  }
});
