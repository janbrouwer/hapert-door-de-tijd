// Guards the commit message hook, which also checks pull request titles and bodies in CI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const hook = fileURLToPath(new URL('../.githooks/commit-msg', import.meta.url));

function accepts(t, message, env = process.env) {
  const dir = mkdtempSync(join(tmpdir(), 'commit-msg-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, 'message'), message);
  return spawnSync(hook, [join(dir, 'message')], { env }).status === 0;
}

test('a plain message is accepted', (t) => {
  assert.equal(
    accepts(t, 'Add the map\n\n## Why\nVisitors can look around.\n# Please enter the commit message.\n'),
    true,
  );
});

test('the first line is counted in characters, not bytes', (t) => {
  assert.equal(accepts(t, 'a'.repeat(96) + '\u00e9'.repeat(4) + '\n', { ...process.env, LC_ALL: 'C' }), true);
});

const refused = {
  'a co-author line': 'Add the map\n\nCo-authored-by: a <a@b.c>\n',
  'a generated-with footer': 'Add the map\n\nGenerated with a tool\n',
  'an em dash': 'Add the map\n\nOne \u2014 two\n',
  'an en dash': 'Add the map \u2013 now\n',
  'a first line over 100 characters': 'a'.repeat(101) + '\n',
  'a first line ending in a full stop': 'Add the map.\r\n',
  'a co-author line behind a # sign': 'Add the map\n\n# Co-Authored-By: x\n',
  'a title behind a # sign ending in a full stop': '# Add the map.\n',
};
for (const [name, message] of Object.entries(refused)) {
  test(`${name} is refused`, (t) => assert.equal(accepts(t, message), false));
}
