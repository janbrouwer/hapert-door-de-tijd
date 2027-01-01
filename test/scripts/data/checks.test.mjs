// Guards the checks every record shares: known keys, text, years and contact details. All names here are made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { PHOTO, PLACE, accepts, addTo, build, make, publicFiles, refuses } from './helpers.mjs';

test('no unknown key and no block where text belongs, in any public file', (t) => {
  const place = publicFiles['data/places/test-mill.yaml'];
  const P = 'data/places/test-mill.yaml';
  const S = 'data/sources/open-photo.yaml';
  const mill = (from, to) => [P, place.replace(from, to)];
  const extra = (more) => mill(/}$/, `, ${more} }`);
  const photo = (from, to) => [S, publicFiles[S].replace(from, to)];
  const story = (more) => [
    'data/stories.yaml',
    `[{ year: 1500, title: T, text: t, landscape: sand, source: open-photo${more} }]`,
  ];
  const layer = (more) => [
    'data/subsurface.yaml',
    `[{ code: C, name: N, text: v, officialName: O, age: H, source: open-photo${more} }]`,
  ];
  const part = (name, more) =>
    extra(`shape: { parts: { ${name}: { text: t, source: open-photo, certainty: certain${more} } } }`);
  const BLOCK = '{ name: Verzinsel }';
  const cases = [
    extra('shape: { secret: x }'),
    part('body', ', secret: x'),
    part('secret', ''),
    part('body', ', hip: { secret: x }'),
    mill('text: t', 'text: t, when: { earliest: 1900, secret: x }'),
    story(', secret: x'),
    layer(', secret: x'),
    layer(`, years: ${BLOCK}`),
    ['data/area.json', '{ "secret": "x" }'],
    ['data/area.json', '{ "name": { "secret": "x" } }'],
    photo('text: t', 'text: t, secret: x'),
    mill('text: t', `text: ${BLOCK}`),
    mill('name: Proefmolen', `name: ${BLOCK}`),
    photo('year: 1960', `year: 1960, creator: ${BLOCK}`),
    photo('year: 1960', `year: 1960, note: ${BLOCK}`),
    photo('year: 1960', 'year: { earliest: 1960, name: Verzinsel }'),
    [story('')[0], story('')[1].replace('year: 1500', `year: ${BLOCK}`)],
    ['data/area.json', '{ "name": [{ "name": "Verzinsel" }] }'],
  ];
  for (const [file, content] of cases) {
    const m = make({ ...publicFiles, [file]: content });
    t.after(() => rmSync(m.folder, { recursive: true }));
    assert.equal(m.out.status, 1, `${file}: ${content}`);
    assert.match(
      m.out.stderr,
      new RegExp(`${file}: .*(unknown field "secret"|must be text|"(when|year)" must be)`),
      content,
    );
    assert.equal(m.read('public/data.json'), null);
  }
  const m = make({
    ...publicFiles,
    [S]: publicFiles[S].replace('year: 1960', 'year: { earliest: 1960, latest: 1962 }'),
  });
  t.after(() => rmSync(m.folder, { recursive: true }));
  assert.equal(m.out.status, 0, m.out.stderr);
});

test('permission only at the top of a source, and every file only its own fields', (t) => {
  const place = publicFiles['data/places/test-mill.yaml'];
  const S = 'data/sources/open-photo.yaml';
  const P = 'data/places/test-mill.yaml';
  const story = (extra) => `[{ year: 1500, title: T, text: t, landscape: sand, source: open-photo${extra} }]`;
  const layer = '[{ code: C, name: N, text: v, officialName: O, age: H, source: open-photo, permission: x }]';
  for (const [file, content, field = 'permission'] of [
    ['data/stories.yaml', story(', permission: x')],
    ['data/subsurface.yaml', layer],
    ['data/area.json', '{ "permission": "x" }'],
    [P, place.replace(/}$/, ', shape: { permission: x } }')],
    [S, publicFiles[S].replace('text: t', 'text: t, permission: x')],
    ['data/stories.yaml', story(', creator: x'), 'creator'],
    ['data/area.json', '{ "creator": "x" }', 'creator'],
  ]) {
    const m = make({ ...publicFiles, [file]: content });
    t.after(() => rmSync(m.folder, { recursive: true }));
    assert.equal(m.out.status, 1, `${file}: ${content}`);
    assert.match(m.out.stderr, new RegExp(`${file}: .*unknown field "${field}"`), content);
  }
});

test('when and year: only a year, date or { earliest, latest } with numbers', (t) => {
  const S = 'data/sources/open-photo.yaml';
  const P = 'data/places/test-mill.yaml';
  const year = (w) => [
    S,
    publicFiles[S]
      .replace('kind: photo', 'kind: website')
      .replace(/, shows: .* }$/, ' }')
      .replace('year: 1960', `year: ${w}`),
  ];
  const when = (w) => [P, publicFiles[P].replace('text: t', `text: t, when: ${w}`)];
  const wrong = [
    'Verzinsel',
    '"1960"',
    '{}',
    '[1960]',
    '{ earliest: 1900, latest: Verzinsel }',
    '{ earliest: Verzinsel, latest: 1900 }',
    '{ earliest: 1900, name: x }',
  ];
  for (const [file, content] of [
    ...wrong.map(year),
    ...wrong.map(when),
    [P, publicFiles[P].replace(/}$/, ', shape: { when: Verzinsel } }')],
  ]) {
    const m = make({ ...publicFiles, [file]: content });
    t.after(() => rmSync(m.folder, { recursive: true }));
    assert.equal(m.out.status, 1, `${file}: ${content}`);
    assert.match(m.out.stderr, new RegExp(`${file}: .*"(when|year)" must be`), content);
  }
  for (const [file, content] of [
    '1960',
    '1960-07-01',
    '{ earliest: 1900 }',
    '{ earliest: 1900, latest: 1910 }',
  ].flatMap((w) => [year(w), when(w)])) {
    const m = make({ ...publicFiles, [file]: content });
    t.after(() => rmSync(m.folder, { recursive: true }));
    assert.equal(m.out.status, 0, `${content} ${m.out.stderr}`);
  }
});

test('cadastreYear is a required number', (t) => {
  for (const [file, content, field] of [
    ['data/area.json', '{ "cadastreYear": "Verzinsel" }', 'cadastreYear'],
    ['data/area.json', '{}', 'cadastreYear'],
  ]) {
    const m = make({ ...publicFiles, [file]: content });
    t.after(() => rmSync(m.folder, { recursive: true }));
    assert.equal(m.out.status, 1, content);
    assert.match(m.out.stderr, new RegExp(`${file}: ${field} must be`));
  }
});

test('area.json: no symlink, and broken JSON gives a message and removes old data', (t) => {
  for (const [content, pattern] of [
    ['{ broken', /data\/area\.json: cannot read the file/],
    ['null', /data\/area\.json: /],
    [null, /data\/area\.json: a symlink/],
  ]) {
    const m = make({ ...publicFiles, 'public/data.json': 'old', 'elsewhere.json': '{}' });
    t.after(() => rmSync(m.folder, { recursive: true }));
    rmSync(join(m.folder, 'data/area.json'));
    if (content === null) symlinkSync('../elsewhere.json', join(m.folder, 'data/area.json'));
    else m.write({ 'data/area.json': content });
    m.write({ 'public/data.json': 'old' });
    const out = m.run();
    assert.equal(out.status, 1, out.stdout);
    assert.match(out.stderr, pattern);
    assert.doesNotMatch(out.stderr, /\n\s+at /);
    assert.equal(m.read('public/data.json'), null);
  }
});

test('the year of a source may have a month, but no thirteenth', (t) => {
  const source = (year) => ({
    ...publicFiles,
    'data/sources/month.yaml': `{ title: Verzonnen, kind: photo, year: "${year}", url: "https://example.org/month", license: CC0-1.0, attribution: Niemand }`,
  });
  const good = make(source('1970-06'));
  const bad = make(source('1970-13'));
  t.after(() => [good, bad].forEach((m) => rmSync(m.folder, { recursive: true })));
  assert.equal(good.out.status, 0, good.out.stderr);
  assert.equal(bad.out.status, 1);
  assert.match(bad.out.stderr, /month\.yaml: "year" must be .*a year and month \(1970-06\)/);
});

test('a block with its own check is refused where that check does not look', (t) => {
  const hidden = '{ geheim: Jan Verzonnen }';
  const claim = 'about: feature, text: t, source: open-photo, certainty: certain';
  const photo = (viewpoint) =>
    addTo(
      'data/sources/closed-photo.yaml',
      `shows: [{ what: test-mill, text: t, certainty: certain }], viewpoint: ${viewpoint}`,
    );
  const place = (fields) => ({ [PLACE]: `{ name: Proefmolen, kind: building, ${fields} }` });
  const shape = (value) => addTo(PLACE, `shape: ${value}`);
  const whole = (files) => Object.fromEntries(Object.entries(files).map(([file, text]) => [file, `[${text}]`]));
  const records = {
    evidence: [
      photo(`[{ evidence: ${hidden} }]`),
      photo(`[[{ evidence: ${hidden} }]]`),
      photo(`{ evidence: [${hidden}] }`),
      photo(`{ evidence: [[${hidden}]] }`),
      photo(`{ center: [{ evidence: ${hidden} }] }`),
      whole(photo(`{ evidence: ${hidden} }`)),
    ],
    value: [
      place(`claims: [[{ ${claim}, value: ${hidden} }]]`),
      place(`claims: { ${claim}, value: ${hidden} }`),
      place(`claims: [{ ${claim}, value: [${hidden}] }]`),
      place(`claims: [{ ${claim}, value: [[${hidden}]] }]`),
      place(`claims: [{ ${claim}, location: [{ value: ${hidden} }] }]`),
      whole(place(`claims: [{ ${claim}, value: ${hidden} }]`)),
    ],
    dimensions: [
      shape(`[{ dimensions: ${hidden} }]`),
      shape(`[[{ dimensions: ${hidden} }]]`),
      shape(`{ dimensions: [${hidden}] }`),
      shape(`{ dimensions: [[${hidden}]] }`),
      shape(`{ parts: [{ dimensions: ${hidden} }] }`),
      whole(shape(`{ dimensions: ${hidden} }`)),
    ],
  };
  for (const [key, list] of Object.entries(records))
    for (const files of list) {
      const m = build(t, files);
      assert.equal(m.read('public/data.json'), null, JSON.stringify(files));
      assert.equal(m.out.status, 1);
      assert.match(m.out.stderr, new RegExp(`unknown field "${key}"|${key}: must be a block`), JSON.stringify(files));
    }
});

test('text is never a number', (t) => {
  refuses(
    t,
    { [PHOTO]: publicFiles[PHOTO].replace('attribution: Niemand', 'attribution: 1984') },
    /open-photo\.yaml: "attribution" must be text/,
  );
});

test('an empty text key is refused', (t) => {
  refuses(
    t,
    { 'data/sources/noted.yaml': '{ title: T, kind: book, license: CC0-1.0, attribution: N, note: }' },
    /"note" must be text, not empty, a number, a list or a block/,
  );
});

test('no mail address or phone number in a public record', (t) => {
  const found = (file, key) =>
    new RegExp(`${file}: "${key.replaceAll('.', '\\.')}" holds a mail address or phone number`);
  const note = (text) => ({
    'data/sources/noted.yaml': `{ title: T, kind: book, license: CC0-1.0, attribution: N, note: ${JSON.stringify(text)} }`,
  });
  for (const phone of [
    '06 12345678',
    '0031 6 12345678',
    '0612345678',
    '06 - 12 34 56 78',
    '+31 6 12345678',
    '+31(0)612345678',
    '040-1234567',
    '0497 381234',
    '(0497) 38 12 34',
    '06\u00a012345678',
    '06\n12345678',
    '06/12345678',
    '0497/381234',
    '06\u201312345678',
  ]) {
    refuses(t, note(`Bel ${phone} even.`), found('noted\\.yaml', 'note'));
  }
  refuses(t, note('Mail iemand@example.org.'), found('noted\\.yaml', 'note'));
  for (const [files, pattern] of [
    [
      {
        'data/places/test-mill.yaml': publicFiles['data/places/test-mill.yaml'].replace(
          'text: t',
          'text: iemand@example.org',
        ),
      },
      found('test-mill\\.yaml', 'claims.0.text'),
    ],
    [
      { 'data/stories.yaml': '[{ year: 1500, title: T, text: 06 12345678, landscape: sand, source: open-photo }]' },
      found('stories\\.yaml', '0.text'),
    ],
    [
      {
        'data/subsurface.yaml':
          '[{ code: C, name: N, text: 06 12345678, officialName: O, age: H, source: open-photo }]',
      },
      found('subsurface\\.yaml', '0.text'),
    ],
  ])
    refuses(t, files, pattern);
  for (const text of [
    'In 1896 en 1898, van 1935-05-15 tot 05-05-1945 12 uur.',
    'Op 05/05/1945 12 uur.',
    'Postcode 5527 AA of 5527AB, huisnummer 12.',
    'Tekeningen 2.86.101 tot en met 2.86.103, foto BBA0703712345.',
    'Pand 0770100000012345, 10 x 15 cm, 0,756 m, 145112.8 375866.5.',
    'Zie https://example.org/item/0612345678?id=0497381234 voor de foto.',
  ])
    accepts(t, note(text));
});
