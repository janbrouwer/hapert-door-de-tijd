// Checks the tracked files for what may never be committed; runs in the Git hooks and in CI.
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync, realpathSync } from 'node:fs';
import { extname, join } from 'node:path';

// No HTML: the build keeps the comments in it, and every visitor can read them
const COMMENT = {
  '.js': /^\/[/*]/,
  '.mjs': /^\/[/*]/,
  '.css': /^\/\*/,
  '.jsonc': /^\/[/*]/,
  '.toml': /^#/,
  // A uv block (`# /// script`) is settings for uv, not an opening comment
  '.py': /^#(?! \/\/\/)/,
  '.sh': /^#/,
  '.yml': /^#/,
};

const IMAGE = /\.(jpe?g|png|webp|gif|avif|svg|tiff?|bmp|heic|heif|ico)$/i;

const MARKDOWN = /^((README|AGENTS|SOURCES|data\/LICENSE)\.md|docs\/[^/]+\.md|\.agents\/skills\/.+)$/;

// Not a trace: /home/ inside a web address, a git@host clone address, a retina file such as tile@2x.png
const PRIVATE_TRACE = /(?<![\w.-])\/(Users|home)\/\w+|\w(?<!(?<![\w.+-])git)@(?!example\.|\dx\.)[\w-]+\.[a-z]{2,}\b/;

const LONGEST = { lines: 400, characters: 16000 };

/** A file may be longer when its first ten lines hold `Limit <number> lines: <why it stays one file>`. */
function tooLong(file, text) {
  if (file.startsWith('public/') || file === 'SOURCES.md') return;
  const unit = /\.(js|mjs|css|py)$/.test(file) ? 'lines' : file.endsWith('.md') ? 'characters' : undefined;
  if (!unit) return;
  const size = unit === 'lines' ? text.replace(/\n$/, '').split('\n').length : text.length;
  const own = text
    .split('\n', 10)
    .join('\n')
    .match(/Limit (\d+) (lines|characters): \S/);
  const most = own?.[2] === unit ? Number(own[1]) : LONGEST[unit];
  if (size > most)
    return `${file}: ${size} ${unit}, at most ${most}; split it or state a Limit, see Writing in AGENTS.md`;
}

/** Docs point at code as `file`: `name`, `name`; a rename that forgets them makes the docs false. */
function deadReferences(root, file, text, tracked) {
  const problems = [];
  const folders = new Set(tracked.map((path) => path.split('/')[0]));
  for (const [, path, names] of text.matchAll(/`([\w.-]+\/[\w./-]*)`(?:: ((?:`[\w$]+`(?:, )?)+))?/g)) {
    // What the build makes is not in Git
    if (path.startsWith('public/') || path.endsWith('CLAUDE.md') || !folders.has(path.split('/')[0])) continue;
    if (!existsSync(join(root, path)))
      problems.push(
        `${file}: names ${path}, which does not exist; fix the doc, write the path from the root of the repository`,
      );
    else if (names && lstatSync(join(root, path)).isFile()) {
      const words = new Set(readFileSync(join(root, path), 'utf8').split(/[^\w$]+/));
      for (const [, name] of names.matchAll(/`([\w$]+)`/g)) {
        if (!words.has(name)) problems.push(`${file}: names ${name}, which is not in ${path}; fix the doc`);
      }
    }
  }
  return problems;
}

export function checkRepo(root, tracked) {
  const problems = [];
  for (const file of tracked) {
    if (/^(private|raw|people)\//.test(file)) problems.push(`${file}: tracked file under private/, raw/ or people/`);
    else if (/^(\.claude\/)?CLAUDE\.md$/.test(file))
      problems.push(`${file}: Claude Code then stops reading AGENTS.md, put the rules there`);
    else if (file.startsWith('.claude/skills/'))
      problems.push(`${file}: .claude/skills is a link to .agents/skills, put the file there`);
    else if (file.endsWith('.md') && !MARKDOWN.test(file))
      problems.push(
        `${file}: Markdown outside its places; plans and notes do not go in this repository; a doc goes in docs/`,
      );
    if (/(^|\/)package-lock\.json$/.test(file)) problems.push(`${file}: npm lock file, use Yarn`);
    // `yarn check` only looks in public/, so an image elsewhere would go public unseen
    if (IMAGE.test(file) && !file.startsWith('public/') && file !== 'docs/viewer.jpg')
      problems.push(
        `${file}: image outside public/, where no license check sees it; move it to public/images/ with a source, or remove it`,
      );
    const path = join(root, file);
    // shortcut: reads the working tree, not the index; read `git show :file` if partial staging ever lets something through
    if (!existsSync(path) || !lstatSync(path).isFile()) continue;
    const text = readFileSync(path, 'utf8');
    if (text.includes('\0')) {
      // The image rule above already reports an image
      if (!file.startsWith('public/') && !IMAGE.test(file))
        problems.push(
          `${file}: binary file outside public/, where no license check sees it; move it to public/ with a source, or remove it`,
        );
      continue;
    }
    const lines = text.split('\n');
    const comment = file.startsWith('.githooks/') ? /^#/ : COMMENT[extname(file)];
    if (comment && !comment.test(lines[lines[0].startsWith('#!') ? 1 : 0] ?? ''))
      problems.push(`${file}: no header comment`);
    if (file.endsWith('.md')) problems.push(...deadReferences(root, file, text, tracked));
    if (/\.[cm]?js$/.test(file) && /from ['"]node:test['"]/.test(text) && !/^test\/.+\.test\.mjs$/.test(file))
      problems.push(
        `${file}: imports node:test, but yarn test never runs it; name a test test/<folder>/<name>.test.mjs, or let a helper take what it needs from the test`,
      );
    const long = tooLong(file, text);
    if (long) problems.push(long);
    lines.forEach((line, i) => {
      if (/[\u2013\u2014]/.test(line)) problems.push(`${file}:${i + 1}: em or en dash; use a hyphen, comma or colon`);
      if (file !== 'yarn.lock' && PRIVATE_TRACE.test(line))
        problems.push(
          `${file}:${i + 1}: mail address or path of a home folder; remove it, or use an example.com address`,
        );
    });
  }
  return problems;
}

if (process.argv[1] && realpathSync(process.argv[1]) === import.meta.filename) {
  const root = join(import.meta.dirname, '..');
  const list = (...args) =>
    execFileSync('git', ['-C', root, 'ls-files', '-z', ...args], { encoding: 'utf8', maxBuffer: 1 << 26 })
      .split('\0')
      .filter(Boolean);
  const problems = checkRepo(root, list());
  // `yarn check` trusts what the build makes again, so a copy added with `git add -f` would go public unseen
  for (const file of list('-ci', '--exclude-per-directory=.gitignore'))
    problems.push(`${file}: tracked although .gitignore ignores it, remove it from Git`);
  if (problems.length) {
    console.log(problems.join('\n'));
    process.exitCode = 1;
  }
}
