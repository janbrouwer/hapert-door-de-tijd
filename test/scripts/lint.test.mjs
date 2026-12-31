// Guards that yarn lint refuses what it must: a name that does not exist, a warning and an unformatted file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const repo = join(import.meta.dirname, '../..');
const [, ...options] = JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8')).scripts.lint.split(' ');

for (const [name, code, passes] of [
  ['a clean file', 'export const a = 1;\n', true],
  ['a name that does not exist', 'export const a = b;\n', false],
  ['an unused import', "import { join } from 'node:path';\n", false],
  ['an unformatted file', 'export const a  = 1;\n', false],
]) {
  test(`yarn lint ${passes ? 'accepts' : 'refuses'} ${name}`, (t) => {
    const root = mkdtempSync(join(tmpdir(), 'lint-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    execFileSync('git', ['init', '-q', root]);
    for (const file of ['biome.jsonc', '.editorconfig', '.gitignore']) copyFileSync(join(repo, file), join(root, file));
    writeFileSync(join(root, 'a.mjs'), `// Why.\n${code}`);
    assert.equal(spawnSync(join(repo, 'node_modules/.bin/biome'), options, { cwd: root }).status === 0, passes);
  });
}
