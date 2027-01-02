// Guards the repository check: what it must refuse in the tracked files.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, copyFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { checkRepo } from '../../scripts/check-repo.mjs';

function check(t, files) {
  const root = mkdtempSync(join(tmpdir(), 'check-repo-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  }
  return checkRepo(root, Object.keys(files));
}

test('a code file without a header comment is reported', (t) => {
  assert.deepEqual(check(t, { 'src/a.js': 'import x from "y";\n' }), ['src/a.js: no header comment']);
});

test('an em dash or en dash in tracked text is reported', (t) => {
  assert.deepEqual(check(t, { 'docs/x.md': 'a\nb\nc \u2014 d\n' }), [
    'docs/x.md:3: em or en dash; use a hyphen, comma or colon',
  ]);
  assert.deepEqual(check(t, { 'docs/x.md': 'a\nb\n1900\u20131910\n' }), [
    'docs/x.md:3: em or en dash; use a hyphen, comma or colon',
  ]);
});

test('a tracked file under private/, raw/ or people/ is reported', (t) => {
  assert.deepEqual(
    check(t, { 'private/README.md': 'x\n', 'private/a.txt': 'x\n', 'raw/b.txt': 'x\n', 'people/c.yaml': 'a: 1\n' }),
    [
      'private/README.md: tracked file under private/, raw/ or people/',
      'private/a.txt: tracked file under private/, raw/ or people/',
      'raw/b.txt: tracked file under private/, raw/ or people/',
      'people/c.yaml: tracked file under private/, raw/ or people/',
    ],
  );
});

test('a CLAUDE.md that keeps Claude Code from reading AGENTS.md is reported', (t) => {
  assert.deepEqual(check(t, { 'CLAUDE.md': 'x\n', '.claude/CLAUDE.md': 'x\n', 'AGENTS.md': 'x\n' }), [
    'CLAUDE.md: Claude Code then stops reading AGENTS.md, put the rules there',
    '.claude/CLAUDE.md: Claude Code then stops reading AGENTS.md, put the rules there',
  ]);
});

test('a tracked image outside public/ is reported, docs/viewer.jpg is not', (t) => {
  assert.deepEqual(
    check(t, { 'public/images/a.jpg': 'x\n', 'docs/viewer.jpg': 'x\n', 'docs/shut.jpg': 'x\n', 'src/SHUT.PNG': 'x\n' }),
    [
      'docs/shut.jpg: image outside public/, where no license check sees it; move it to public/images/ with a source, or remove it',
      'src/SHUT.PNG: image outside public/, where no license check sees it; move it to public/images/ with a source, or remove it',
    ],
  );
});

test('a tracked binary file outside public/ is reported, one under public/ is not', (t) => {
  assert.deepEqual(check(t, { 'docs/scan.pdf': '%PDF\0x\n', 'public/scan.pdf': '%PDF\0x\n' }), [
    'docs/scan.pdf: binary file outside public/, where no license check sees it; move it to public/ with a source, or remove it',
  ]);
});

test('package-lock.json is reported', (t) => {
  assert.deepEqual(check(t, { 'package-lock.json': '{}\n' }), ['package-lock.json: npm lock file, use Yarn']);
});

test('data records, images, generated files and the page need no header', (t) => {
  assert.deepEqual(
    check(t, {
      'data/sources/a.yaml': 'title: a\n',
      'public/images/a.jpg': '\0\u2014',
      'SOURCES.md': '# Sources\n',
      'yarn.lock': '',
      'index.html': '<!doctype html>\n',
      'scripts/a.mjs': '#!/usr/bin/env node\n// Why.\n',
    }),
    [],
  );
});

test('the command exits 1 with the message on a problem and 0 on a clean repository', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'check-repo-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'scripts'));
  copyFileSync(new URL('../../scripts/check-repo.mjs', import.meta.url), join(root, 'scripts/check-repo.mjs'));
  execFileSync('git', ['init', '-q', root]);
  const run = () => spawnSync(process.execPath, [join(root, 'scripts/check-repo.mjs')], { encoding: 'utf8' });
  assert.equal(run().status, 0);
  writeFileSync(join(root, 'package-lock.json'), '{}\n');
  execFileSync('git', ['-C', root, 'add', 'package-lock.json']);
  const { status, stdout } = run();
  assert.deepEqual([status, stdout], [1, 'package-lock.json: npm lock file, use Yarn\n']);
});

test('a file that is tracked although the repo ignores it is reported', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'check-repo-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'scripts'));
  copyFileSync(new URL('../../scripts/check-repo.mjs', import.meta.url), join(root, 'scripts/check-repo.mjs'));
  execFileSync('git', ['init', '-q', root]);
  writeFileSync(join(root, '.gitignore'), 'public/llms.txt\n');
  mkdirSync(join(root, 'public'));
  writeFileSync(join(root, 'public/llms.txt'), 'x\n');
  execFileSync('git', ['-C', root, 'add', '-f', 'public/llms.txt']);
  const { status, stdout } = spawnSync(process.execPath, [join(root, 'scripts/check-repo.mjs')], { encoding: 'utf8' });
  assert.deepEqual(
    [status, stdout],
    [1, 'public/llms.txt: tracked although .gitignore ignores it, remove it from Git\n'],
  );
});

test('a file over its limit is reported, unless its first lines give a higher limit and the reason', (t) => {
  const code = (first) => `${first}\n${'x\n'.repeat(400)}`;
  assert.deepEqual(
    check(t, {
      'src/a.js': code('// Why.'),
      'src/b.js': code('// Why. Limit 401 lines: one table.'),
      'src/c.js': code('// Why. Limit 401 lines:'),
      'src/d.js': code('// Why.').trimEnd(),
      'docs/a.md': 'x'.repeat(16001),
      'SOURCES.md': 'x'.repeat(16001),
      'public/a.js': code('// Why.'),
      'docs/b.md': `Limit 17000 characters: x\n${'x'.repeat(16001)}`,
      'src/e.js': code('// Why. Limit 900 characters: x'),
      'src/f.js': `// Why.\n${'x\n'.repeat(9)}// Limit 500 lines: x\n${'x\n'.repeat(390)}`,
    }),
    [
      'src/a.js: 401 lines, at most 400; split it or state a Limit, see Writing in AGENTS.md',
      'src/c.js: 401 lines, at most 400; split it or state a Limit, see Writing in AGENTS.md',
      'src/d.js: 401 lines, at most 400; split it or state a Limit, see Writing in AGENTS.md',
      'docs/a.md: 16001 characters, at most 16000; split it or state a Limit, see Writing in AGENTS.md',
      'src/e.js: 401 lines, at most 400; split it or state a Limit, see Writing in AGENTS.md',
      'src/f.js: 401 lines, at most 400; split it or state a Limit, see Writing in AGENTS.md',
    ],
  );
});

test('a hook, .jsonc or .toml without an opening comment is reported, a uv block is not one', (t) => {
  const uv = '# /// script\n# ///\n';
  assert.deepEqual(
    check(t, {
      '.githooks/x': '#!/bin/sh\nset -e\n',
      '.githooks/y': '#!/bin/sh\n# Why.\n',
      'a.jsonc': '{}\n',
      'a.toml': 'a = 1\n',
      'b.jsonc': '/* Why. */\n{}\n',
      'a.py': uv,
      'b.py': `# Why.\n${uv}`,
    }),
    [
      '.githooks/x: no header comment',
      'a.jsonc: no header comment',
      'a.toml: no header comment',
      'a.py: no header comment',
    ],
  );
});

test('a file or name that the docs mention and the code no longer has is reported', (t) => {
  assert.deepEqual(
    check(t, {
      'src/a.js': '// Why.\nconst b = 1;\n',
      'docs/a.md': '`src/a.js`: `b`, `c`; `src/gone.js`; `public/made.json`; `src/`: `b`\n',
    }),
    [
      'docs/a.md: names c, which is not in src/a.js; fix the doc',
      'docs/a.md: names src/gone.js, which does not exist; fix the doc, write the path from the root of the repository',
    ],
  );
});

test('a file in a .claude/skills folder of its own is reported, the link is not', (t) => {
  assert.deepEqual(check(t, { '.claude/skills/a/run.sh': '# Why.\n' }), [
    '.claude/skills/a/run.sh: .claude/skills is a link to .agents/skills, put the file there',
  ]);
});

test('Markdown outside its places is reported', (t) => {
  assert.deepEqual(
    check(t, {
      'README.md': 'x\n',
      'data/LICENSE.md': 'x\n',
      '.agents/skills/a/SKILL.md': 'x\n',
      'docs/a.md': 'x\n',
      'docs/plans/a.md': 'x\n',
      'notes.md': 'x\n',
    }),
    [
      'docs/plans/a.md: Markdown outside its places; plans and notes do not go in this repository; a doc goes in docs/',
      'notes.md: Markdown outside its places; plans and notes do not go in this repository; a doc goes in docs/',
    ],
  );
});

test('a test that yarn test never runs is reported', (t) => {
  const code = `// Why.\nimport test from "node:test";\n`;
  assert.deepEqual(check(t, { 'test/a.mjs': code, 'test/b/c.test.mjs': code, 'docs/a.md': code }), [
    'test/a.mjs: imports node:test, but yarn test never runs it; name a test test/<folder>/<name>.test.mjs, or let a helper take what it needs from the test',
  ]);
});

test('a mail address or the path of a home folder is reported', (t) => {
  // Built from parts, so the check does not refuse this file
  const at = '@';
  const mail = `a${at}b.nl\n`;
  const home = '/home' + '/a';
  const users = '/Users' + '/a';
  const allowed = [
    `a${at}example.org`,
    `https://site.nl${home}`,
    `https://x.nl${users}`,
    `git clone git${at}github.com:owner/repo.git`,
    `tile${at}2x.png {z}/{x}/{y}${at}2x.png`,
  ];
  const report = (at) => `${at}: mail address or path of a home folder; remove it, or use an example.com address`;
  assert.deepEqual(
    check(t, {
      'docs/a.md': `x\n${mail}`,
      'docs/b.md': `${users}/x\n`,
      'src/c.js': `// Why: ${home}\n`,
      'docs/d.md': `file://${users}\n`,
      'docs/e.md': `jan.git${at}b.nl\n`,
      'docs/f.md': `${allowed.join('\n')}\n`,
      'yarn.lock': mail,
    }),
    ['docs/a.md:2', 'docs/b.md:1', 'src/c.js:1', 'docs/d.md:1', 'docs/e.md:1'].map(report),
  );
});
