// Guards what the data script publishes: images, the files in public/ and removal of old output. All names here are made up.
import { createHash } from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, renameSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { HASH_X, accepts, make, publicFiles, refuses, runScript } from './helpers.mjs';

test('an image needs an open license or a recorded permission', (t) => {
  refuses(
    t,
    {
      'data/sources/shut.yaml': '{ title: T, kind: photo, license: unknown, attribution: N, image: shut.jpg }',
      'public/images/shut.jpg': 'x',
      'public/images/thumbnails/shut.jpg': HASH_X,
    },
    /sources\/shut\.yaml: image without open license or recorded permission: remove "image"/,
  );
});

test('a named image must be a file in public/images/', (t) => {
  const source = {
    'data/sources/gone.yaml': '{ title: T, kind: photo, license: CC0-1.0, attribution: N, image: gone.jpg }',
  };
  refuses(t, source, /gone\.jpg does not exist/);
  refuses(t, { ...source, 'public/images/gone.jpg/x': 'x' }, /gone\.jpg is not a file/);
  const empty = '{ title: T, kind: photo, license: CC0-1.0, attribution: N, image: [] }';
  refuses(t, { 'data/sources/gone.yaml': empty }, /sources\/gone\.yaml: "image" is an empty list: leave "image" out/);
});

test('a public image needs a source and a current thumbnail', (t) => {
  const withSource = (source) => {
    const m = make({
      ...publicFiles,
      'public/images/loose.jpg': 'x',
      'public/images/thumbnails/loose.jpg': HASH_X,
      ...source,
    });
    t.after(() => rmSync(m.folder, { recursive: true }));
    return m.out;
  };
  const nested = withSource({
    'data/sources/loose.yaml': '{ title: T, kind: photo, license: CC0-1.0, attribution: N, image: loose.jpg }',
    'public/images/thumbnails/thumbnails/stray.jpg': 'x',
  });
  assert.equal(nested.status, 1, nested.stdout);
  assert.match(nested.stderr, /thumbnails\/thumbnails: there is no image left/);
  const noThumbnail = make({
    ...publicFiles,
    'data/sources/loose.yaml': '{ title: T, kind: photo, license: CC0-1.0, attribution: N, image: loose.jpg }',
    'public/images/loose.jpg': 'x',
  });
  t.after(() => rmSync(noThumbnail.folder, { recursive: true }));
  assert.match(noThumbnail.out.stderr, /thumbnails\/loose\.jpg: the thumbnail is missing/);
  const cropped = withSource({
    'data/sources/loose.yaml': '{ title: T, kind: photo, license: CC0-1.0, attribution: N, image: loose.jpg }',
    'public/images/loose.jpg': 'y',
  });
  assert.match(cropped.stderr, /thumbnails\/loose\.jpg: the image changed/);
  const loose = withSource({});
  assert.equal(loose.status, 1, loose.stdout);
  assert.match(loose.stderr, /belongs to no source/);
});

test('a photo used with permission is published in the data, the graph, the context pack and the wiki', (t) => {
  const m = make({
    ...publicFiles,
    'public/images/allowed.jpg': 'x',
    'public/images/thumbnails/allowed.jpg': HASH_X,
    'data/sources/allowed.yaml':
      '{ title: T, kind: photo, license: permission, permission: { from: x, date: 2027-01-01 }, attribution: N, image: allowed.jpg }',
  });
  t.after(() => rmSync(m.folder, { recursive: true }));
  assert.equal(m.out.status, 0, m.out.stderr);
  const node = (name, arg) => runScript(m, name, arg);
  node('graph.mjs', '.');
  node('wiki.mjs', '.');
  for (const source of [
    JSON.parse(m.read('public/data.json')).sources.allowed,
    JSON.parse(m.read('public/graph.json')).nodes.find((n) => n.id === 'source:allowed').fields,
  ]) {
    assert.deepEqual([source.image, source.permission], ['allowed.jpg', undefined]);
  }
  assert.match(node('context.mjs', 'allowed'), /public\/images\/allowed\.jpg/);
  assert.match(m.read('public/wiki/bronnen/allowed/index.html'), /<img src="[./]*images\/allowed\.jpg"/);
});

test('a symlink in data/ is not allowed, not as file and not as folder', (t) => {
  for (const link of ['data/places/link.yaml', 'data/sources', 'data']) {
    const m = make(publicFiles);
    t.after(() => rmSync(m.folder, { recursive: true }));
    const target = link.endsWith('.yaml') ? 'data/places/test-mill.yaml' : link;
    if (target === link) renameSync(join(m.folder, link), join(m.folder, 'elsewhere'));
    symlinkSync(join(m.folder, target === link ? 'elsewhere' : target), join(m.folder, link));
    const out = m.run();
    assert.equal(out.status, 1, link);
    assert.match(out.stderr, new RegExp(`${link}: a symlink`));
  }
});

test('in public/ only the files that the generators make are allowed, and no symlink', (t) => {
  const good = [
    '.DS_Store',
    'images/.DS_Store',
    'landscape/.DS_Store',
    'landscape/addresses.json',
    'landscape/demolished.json',
    'landscape/meta.json',
    'landscape/smooth.bin',
    'landscape/2/3/4.json',
    'landscape/2/3/4.webp',
    'landscape/2/3/4.height',
    'subsurface/columns.bin',
    'subsurface/layers.bin',
  ];
  const m = make({
    ...publicFiles,
    'data/places/.DS_Store': 'x',
    ...Object.fromEntries(
      good.map((f) => [
        `public/${f}`,
        f.endsWith('meta.json') ? '{ "size": 1, "maxLevel": 0, "baseHeight": 0, "sources": ["open-photo"] }' : '[]',
      ]),
    ),
  });
  t.after(() => rmSync(m.folder, { recursive: true }));
  assert.equal(m.out.status, 0, m.out.stderr);

  const wrong = [
    'landscape/a.pdf',
    'landscape/a.heif',
    'landscape/2/a.mp4',
    'landscape/a.zip',
    'subsurface/a.txt',
    'landscape/without',
    'landscape/2/3/x.json',
    'subsurface/2/3/4.json',
    'landscape/2/3/4.bin',
    'wiki/plekken/x/photo.jpg',
    'wiki/note.html',
    'landscape/residents.json',
    'subsurface/names.json',
    'subsurface/smooth.bin',
  ];
  const refused = make({
    ...publicFiles,
    ...Object.fromEntries([...wrong, 'images/.DS_Store/x', 'subsurface/.DS_Store/x'].map((f) => [`public/${f}`, 'x'])),
  });
  t.after(() => rmSync(refused.folder, { recursive: true }));
  for (const f of wrong) assert.match(refused.out.stderr, new RegExp(`public/${f}: does not belong here`), f);
  for (const f of ['images', 'subsurface'])
    assert.match(refused.out.stderr, new RegExp(`public/${f}/\\.DS_Store: a hidden file is not allowed`), f);

  symlinkSync(join(m.folder, 'data'), join(m.folder, 'public/landscape/2/link'));
  assert.match(m.run().stderr, /public\/landscape\/2\/link: .*symlink/);
});

const GENERATED = ['public/data.json', 'public/graph.json', 'public/llms.txt', 'public/wiki/index.html'];

test('what data, graph and wiki make is accepted in public/', (t) => {
  const m = make({
    ...publicFiles,
    'data/stories.yaml': '[{ year: -500, title: T, text: t, landscape: sand, source: open-photo }]',
  });
  t.after(() => rmSync(m.folder, { recursive: true }));
  assert.equal(m.out.status, 0, m.out.stderr);
  for (const name of ['graph.mjs', 'wiki.mjs']) runScript(m, name, '.');
  for (const args of [['--check'], []]) {
    const out = m.run(...args);
    assert.equal(out.status, 0, out.stderr);
  }
});

test('on an error all that the build made disappears, except when only checking', (t) => {
  const m = make(
    {
      ...publicFiles,
      ...Object.fromEntries(GENERATED.map((f) => [f, 'old'])),
      'data/places/test-mill.yaml': '{ name: Broken }',
    },
    '--check',
  );
  t.after(() => rmSync(m.folder, { recursive: true }));
  assert.equal(m.out.status, 1, m.out.stdout);
  for (const f of GENERATED) assert.equal(m.read(f), 'old', f);
  assert.equal(m.run().status, 1);
  for (const f of [...GENERATED, 'public/wiki']) assert.equal(existsSync(join(m.folder, f)), false, f);
});

test('a photo without image needs a link only where the site shows a card for it', (t) => {
  const source = (more) => ({
    'data/sources/unlinked.yaml': `{ title: T, kind: photo, license: unknown, attribution: N${more} }`,
  });
  const refusal = /sources\/unlinked\.yaml: source "unlinked" .*no image and no link.*add "url"/;
  for (const card of [
    ', shows: [{ what: test-mill, text: t, certainty: certain }]',
    ', viewpoint: { rd: [145000, 375000], eyeHeight: 2, certainty: estimated }',
  ])
    refuses(t, source(card), refusal);
  accepts(t, source(', shows: [{ what: test-mill, text: t, certainty: certain }], url: "https://example.org/u"'));
  const m = accepts(t, {
    ...source(''),
    'data/places/cites.yaml':
      '{ name: N, kind: building, claims: [{ about: feature, text: t, source: unlinked, certainty: certain }] }',
  });
  assert.equal(JSON.parse(m.read('public/data.json')).sources.unlinked.sharedUrl, undefined);
});

test('a photo without image is marked when another source has the same url, because that page is not the photo', (t) => {
  const source = (more) => `{ title: T, license: unknown, attribution: N, url: "https://example.org/group", ${more} }`;
  const m = accepts(t, {
    'data/sources/group-photo.yaml': source('kind: photo'),
    'data/sources/page.yaml': source('kind: website'),
  });
  const { sources } = JSON.parse(m.read('public/data.json'));
  assert.deepEqual(
    ['group-photo', 'page', 'closed-photo'].map((id) => sources[id].sharedUrl),
    [true, undefined, undefined],
  );
  assert.equal(sources['open-photo'].shows[0].what, 'test-mill'); // a BAG number with a place becomes that place
});

test('an image with a GPS position is refused', (t) => {
  // JPEG start, one APP1 block with a TIFF directory of one tag, JPEG end
  const jpeg = (tag, isLittle) => {
    const tiff = Buffer.alloc(26);
    tiff.write(isLittle ? 'II' : 'MM', 'latin1');
    const write = (value, at, size) =>
      isLittle ? tiff.writeUIntLE(value, at, size) : tiff.writeUIntBE(value, at, size);
    write(42, 2, 2);
    write(8, 4, 4);
    write(1, 8, 2);
    write(tag, 10, 2);
    const block = Buffer.concat([Buffer.from('Exif\0\0'), tiff]);
    return Buffer.concat([
      Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0, block.length + 2]),
      block,
      Buffer.from([0xff, 0xd9]),
    ]);
  };
  const withImage = (image) => ({
    'data/sources/photo.yaml': '{ title: T, kind: photo, license: CC0-1.0, attribution: N, image: photo.jpg }',
    'public/images/photo.jpg': image,
    'public/images/thumbnails/photo.jpg': createHash('sha1').update(image).digest('hex'),
  });
  for (const isLittle of [true, false])
    refuses(
      t,
      withImage(jpeg(0x8825, isLittle)),
      /"public\/images\/photo\.jpg" holds a GPS position: remove the metadata/,
    );
  const gps = jpeg(0x8825, true);
  const filled = Buffer.concat([gps.subarray(0, 2), Buffer.from([0xff]), gps.subarray(2)]); // a fill byte before the block
  const xmp = Buffer.from('<rdf:Description exif:GPSLatitude="51,22.2N"/>');
  for (const image of [filled, xmp]) refuses(t, withImage(image), /holds a GPS position/);
  accepts(t, withImage(jpeg(0x0110, true))); // the name of the camera is fine
});
