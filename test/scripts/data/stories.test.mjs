// Guards the checks on stories. All names here are made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { make, publicFiles } from './helpers.mjs';

test('a second story in one year is refused', (t) => {
  const story = '{ year: 1500, title: T, text: t, landscape: sand, source: open-photo }';
  const m = make({ ...publicFiles, 'data/stories.yaml': `[${story}, ${story}]` });
  t.after(() => rmSync(m.folder, { recursive: true }));
  assert.equal(m.out.status, 1, m.out.stdout);
  assert.match(m.out.stderr, /data\/stories\.yaml: there are two stories in 1500/);
});
