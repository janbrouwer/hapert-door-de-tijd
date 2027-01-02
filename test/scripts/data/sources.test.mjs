// Guards the checks on sources: versions, unknown keys and camera evidence. All names here are made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { PHOTO, PLACE, accepts, addTo, make, publicFiles, refuses } from './helpers.mjs';

test('other versions of the same photo: a short name and a link, listed in SOURCES.md', (t) => {
  const good = accepts(
    t,
    addTo('data/sources/open-photo.yaml', 'versions: [{ name: Het archief, url: "https://example.org/a" }]'),
  );
  assert.match(good.read('SOURCES.md'), /Niemand \(ook: \[Het archief\]\(https:\/\/example\.org\/a\)\)/);
  for (const block of [
    '{ name: a, url: "https://example.org" }',
    '[]',
    '[a]',
    '[{ url: "https://example.org" }]',
    '[{ name: "", url: "https://example.org" }]',
    `[{ name: ${'a'.repeat(41)}, url: "https://example.org" }]`,
    '[{ name: a }]',
    '[{ name: a, url: "ftp://example.org" }]',
    '[{ name: a, url: "https://example.org", text: t }]',
  ])
    refuses(t, addTo('data/sources/open-photo.yaml', `versions: ${block}`), /versions/);
});

test('a source refuses a key that is not in the list', (t) => {
  for (const key of ['accessed', 'status', 'mentionedIn'])
    refuses(t, addTo(PHOTO, `${key}: x`), new RegExp(`open-photo\\.yaml: unknown field "${key}"`));
});

test('evidence points need name, rd and pixel', (t) => {
  const point = '{ name: H, rd: [145001, 375002], nap: 30.5, pixel: [120, null], error: 3, margin: 0.2, check: true }';
  const line =
    '{ name: N, from: [145001, 375002, 35], to: [145005, 375002, 35], pixels: [[130, 90], [310, 95]], error: 2 }';
  const good = `subject: [145000, 375000], distances: [20, 40], subjectMargin: 1, eyeAboveGround: [1.6, 0.2], focalLength: [1000, 50], center: [500, 400, 20], points: [${point}], lines: [${line}]`;
  const viewpoint =
    'rd: [145000, 375050], margin: 2, eyeHeight: 32, bearing: 180, pitch: 0, roll: 0, size: [1000, 800], focalLength: 1000, center: [500, 400], certainty: probable, text: t, provenance: h';
  const files = (evidence) =>
    addTo(
      'data/sources/closed-photo.yaml',
      `shows: [{ what: test-mill, text: t, certainty: certain }], viewpoint: { ${viewpoint}, evidence: ${evidence} }`,
    );
  const m = accepts(t, files(`{ ${good} }`));
  assert.equal(JSON.parse(m.read('public/data.json')).sources['closed-photo'].viewpoint.evidence.points[0].name, 'H');
  accepts(t, files(`{ ${good.replace(`, points: [${point}]`, '')} }`));
  for (const [from, to, message] of [
    ['name: H, ', '', 'points 1: "name"'],
    ['rd: [145001, 375002], ', '', 'points 1: "rd"'],
    ['pixel: [120, null], ', '', 'points 1: "pixel"'],
    ['[120, null]', '[null, null]', 'points 1: "pixel"'],
    ['nap: 30.5, ', '', 'points 1: "nap"'],
    ['error: 3', 'error: 0', 'points 1: "error"'],
    ['margin: 0.2', 'margin: -1', 'points 1: "margin"'],
    ['check: true', 'check: false', 'points 1: "check"'],
    ['check: true', 'secret: x', 'points 1: unknown field "secret"'],
    ['from: [145001, 375002, 35]', 'from: [145001, 375002]', 'lines 1: "from"'],
    ['[[130, 90], [310, 95]]', '[]', 'lines 1: "pixels"'],
    ['subject: [145000, 375000], ', '', '"subject"'],
    ['distances: [20, 40], ', '', '"distances"'],
    ['[20, 40]', '[0, 40]', '"distances"'],
    ['[1.6, 0.2]', '1.6', '"eyeAboveGround"'],
    ['[500, 400, 20]', '[500, 400]', '"center"'],
    ['subjectMargin', 'secret', 'unknown field "secret"'],
    [`, points: [${point}], lines: [${line}]`, '', '"points" or "lines"'],
    [`[${point}]`, '[null]', '"points" must be a list of blocks'],
  ])
    refuses(
      t,
      files(`{ ${good.replace(from, to)} }`),
      new RegExp(`closed-photo\\.yaml: viewpoint\\.evidence: ${message}`),
    );
  refuses(t, files(''), /viewpoint\.evidence: must be a block/);
  // only at their own place, not anywhere in a shape
  for (const field of ['evidence', 'value'])
    refuses(t, addTo(PLACE, `shape: { ${field}: x }`), new RegExp(`unknown field "${field}"`));
});

test('the sources that the viewer names by id cannot be missing', (t) => {
  const { 'data/sources/bag.yaml': _, ...files } = publicFiles;
  const m = make(files);
  t.after(() => rmSync(m.folder, { recursive: true }));
  assert.equal(m.out.status, 1);
  assert.match(m.out.stderr, /data\/sources\/bag\.yaml: is missing/);
});

const ADDRESS = 'https://upload.wikimedia.org/wikipedia/commons/voorbeeld.jpg';
const remote = (fields) => ({
  'data/sources/ver.yaml': `{ title: Ver, kind: photo, url: "https://example.org/ver", attribution: Niemand, ${fields} }`,
});

test('a remote picture from elsewhere, with a query, next to a file, or where a copy is allowed is refused', (t) => {
  for (const [fields, words, license = 'unknown'] of [
    ['remoteImage: { url: "https://example.org/ver.jpg" }', /ver\.yaml: remoteImage\.url .*REMOTE_IMAGE_STARTS/],
    [`remoteImage: { url: "${ADDRESS}", small: "${ADDRESS}?token=1" }`, /ver\.yaml: remoteImage\.small/],
    [`remoteImage: { url: "${ADDRESS}" }, image: ver.jpg`, /cannot go together with "image"/],
    [
      `remoteImage: { url: "https://images.memorix.nl/other/thumb/640x480/x.jpg" }`,
      /ver\.yaml: remoteImage\.url .*REMOTE_IMAGE_STARTS/,
    ],
    [
      `remoteImage: { url: "https://upload.wikimedia.org/wikipedia/en/a/ab/X.jpg" }`,
      /ver\.yaml: remoteImage\.url .*REMOTE_IMAGE_STARTS/,
    ],
    [`remoteImage: { url: "https://images.memorix.nl/brd/..%2Fother/x.jpg" }`, /no .*encoded slash or backslash/],
    [`remoteImage: { url: "${ADDRESS}" }`, /use "image"/, 'CC-BY-4.0'],
  ])
    refuses(t, remote(`license: ${license}, ${fields}`), words);
});

test('a remote picture is built as written, also with unknown rights in the formal lists', (t) => {
  const built = (license) =>
    JSON.parse(accepts(t, remote(`license: ${license}, remoteImage: { url: "${ADDRESS}" }`)).read('public/data.json'))
      .sources.ver;
  assert.deepEqual(built('unknown').remoteImage, { url: ADDRESS });
  assert.equal(built('unknown').rights, 'Rechten onbekend');
  assert.equal(built('copyright').rights, 'Auteursrechtelijk beschermd');
});
