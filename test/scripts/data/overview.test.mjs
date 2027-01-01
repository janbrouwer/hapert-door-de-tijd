// Guards the order of SOURCES.md and what is on the work list. All names here are made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { make, publicFiles } from './helpers.mjs';

test('SOURCES.md lists the sources by title, as the wiki does, map data first', (t) => {
  const source = (title, kind) => `{ title: ${title}, kind: ${kind}, license: CC0-1.0, attribution: Niemand }`;
  const m = make({
    ...publicFiles,
    'data/sources/a-book.yaml': source('Zulu', 'book'),
    'data/sources/b-book.yaml': source('Alfa', 'book'),
    'data/sources/c-map-data.yaml': source('Yankee', 'dataset'),
  });
  t.after(() => rmSync(m.folder, { recursive: true }));
  assert.equal(m.out.status, 0, m.out.stderr);
  assert.deepEqual(
    [...m.read('SOURCES.md').matchAll(/^\|.*`([a-z-]+)` \|$/gm)].map(([, id]) => id),
    ['bag', 'luchtfoto-pdok', 'topotijdreis', 'c-map-data', 'b-book', 'closed-photo', 'open-photo', 'a-book'],
  );
});
