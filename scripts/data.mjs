// Reads data/, checks the sources and then makes what may be published; nothing else decides that. It writes:
//   SOURCES.md                    readable overview with all credit lines
//
// yarn data     check and make
// yarn check    only check, and see that SOURCES.md is up to date
import { existsSync, lstatSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { error, errors } from './data/checks.mjs';
import { makeOverview } from './data/overview.mjs';
import { checkImages, checkPhotoLinks, checkPublic, refuseSymlinks } from './data/publishing.mjs';
import { readFolder } from './data/read.mjs';
import { checkSources, warnUnknownBuildings } from './data/sources.mjs';

const NAMED_BY_VIEWER = ['topotijdreis', 'bag', 'luchtfoto-pdok']; // src/ asks for these sources by id

const IN_DATA = ['LICENSE.md', 'sources', 'area.json', 'stories.yaml', 'places', 'subsurface.yaml'];

const withId = (places) => Object.entries(places).map(([id, o]) => ({ id, bag: o.bag }));

const checkOnly = process.argv.includes('--check');
if (existsSync('data'))
  for (const f of readdirSync('data'))
    if (f !== '.DS_Store' && !IN_DATA.includes(f)) error(join('data', f), 'does not belong here');
if (lstatSync('public', { throwIfNoEntry: false })?.isSymbolicLink()) error('public', 'a symlink is not allowed');
checkPublic();
refuseSymlinks('data');
const sources = readFolder('data/sources');
const rawPlaces = readFolder('data/places');
checkSources(sources, withId(rawPlaces));
for (const id of NAMED_BY_VIEWER)
  if (!sources[id]) error(`data/sources/${id}.yaml`, 'is missing, the viewer names this source');
checkImages(sources);
checkPhotoLinks(sources);

if (errors.length) {
  console.error(`${errors.length} ${errors.length === 1 ? 'error' : 'errors'} found:\n`);
  for (const f of [...new Set(errors)]) console.error(`  - ${f}`);
  // old output may not be published after all: it can still name an image of a source that is restricted now
  if (!checkOnly)
    for (const name of ['data.json', 'graph.json', 'llms.txt', 'wiki'])
      rmSync(`public/${name}`, { recursive: true, force: true });
  process.exit(1);
}

warnUnknownBuildings(sources);
const overview = makeOverview(sources);
if (checkOnly) {
  if (!existsSync('SOURCES.md') || readFileSync('SOURCES.md', 'utf8') !== overview) {
    console.error('SOURCES.md is out of date. Run: yarn data');
    process.exit(1);
  }
} else {
  writeFileSync('SOURCES.md', overview);
}
console.log(`OK: ${Object.keys(sources).length} sources.`);
