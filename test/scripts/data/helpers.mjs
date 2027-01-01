// Runs the data script on a made-up folder, shared by its tests. All names here are made up.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const BAG = '9999000000000001';
export const LOOSE = '9999000000000002';
export const script = join(dirname(fileURLToPath(import.meta.url)), '../../..', 'scripts', 'data.mjs');
export const publicFiles = {
  'data/area.json': '{ "cadastreYear": 1832 }',
  'data/stories.yaml': '[]',
  'data/subsurface.yaml': '[]',
  'data/sources/open-photo.yaml': `{ title: Open foto, kind: photo, year: 1960, url: "https://example.org/open", license: CC0-1.0, attribution: Niemand, shows: [{ what: "${BAG}", text: t, certainty: certain }] }`,
  'data/sources/closed-photo.yaml': `{ title: Closed photo, kind: photo, url: "https://example.org/closed", license: unknown, attribution: Niemand }`,
  ...Object.fromEntries(
    ['topotijdreis', 'bag', 'luchtfoto-pdok'].map((id) => [
      `data/sources/${id}.yaml`,
      `{ title: ${id}, kind: dataset, license: CC0-1.0, attribution: Niemand }`,
    ]),
  ),
  'data/places/test-mill.yaml': `{ name: Proefmolen, kind: building, bag: "${BAG}", claims: [{ about: feature, text: t, source: open-photo, certainty: certain }] }`,
};
export function make(files, ...args) {
  const folder = mkdtempSync(join(tmpdir(), 'timeline-'));
  const read = (f) => (existsSync(join(folder, f)) ? readFileSync(join(folder, f), 'utf8') : null);
  const write = (list) => {
    for (const [f, content] of Object.entries(list)) {
      mkdirSync(dirname(join(folder, f)), { recursive: true });
      writeFileSync(join(folder, f), content);
    }
  };
  const run = (...a) => spawnSync(process.execPath, [script, ...a], { cwd: folder, encoding: 'utf8' });
  write(files);
  return { folder, read, write, run, out: run(...args) };
}

/** Runs another script of the build on what the data script made. */
export function runScript({ folder }, name, arg) {
  const out = spawnSync(process.execPath, [join(dirname(script), name), arg], { cwd: folder, encoding: 'utf8' });
  assert.equal(out.status, 0, out.stderr);
  return out.stdout;
}

export const HASH_X = createHash('sha1').update('x').digest('hex'); // that is how the check knows the thumbnail belongs to the image 'x'

export const PLACE = 'data/places/test-mill.yaml';
export const PHOTO = 'data/sources/open-photo.yaml';

export const addTo = (file, fields) => ({ [file]: publicFiles[file].replace(/}$/, `, ${fields} }`) });
export const build = (t, files) => {
  const m = make({ ...publicFiles, ...files });
  t.after(() => rmSync(m.folder, { recursive: true }));
  return m;
};
export const accepts = (t, files) => {
  const m = build(t, files);
  assert.equal(m.out.status, 0, `${JSON.stringify(files)} ${m.out.stderr}`);
  return m;
};
export const refuses = (t, files, pattern) => {
  const { out } = build(t, files);
  assert.equal(out.status, 1, `${JSON.stringify(files)} ${out.stdout}`);
  assert.match(out.stderr, pattern, JSON.stringify(files));
  assert.doesNotMatch(out.stderr, /\n\s+at /);
};
