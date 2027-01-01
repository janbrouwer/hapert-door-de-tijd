// Reads data/, checks everything and then makes what may be published; nothing else decides that. It writes:
//   public/data.json              for the viewer
//   SOURCES.md                    readable overview with all credit lines
//   raw/photos-without-place.md   work list for the owner, only when the folder raw/ exists
//
// yarn data     check and make
// yarn check    only check, and see that SOURCES.md is up to date
import { existsSync, mkdirSync, lstatSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { error, errors } from './data/checks.mjs';
import { checkLandscape, checkSubsurface } from './data/landscape.mjs';
import { makeOverview, makeWorkList } from './data/overview.mjs';
import { makePlaces } from './data/places.mjs';
import { checkImages, checkPhotoLinks, checkPublic, forViewer, refuseSymlinks } from './data/publishing.mjs';
import { readArea, readFolder, readList } from './data/read.mjs';
import { checkSources, warnUnknownBuildings } from './data/sources.mjs';
import { makeStories } from './data/stories.mjs';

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
const area = readArea();
const stories = makeStories(readList('data/stories.yaml'), sources, rawPlaces);
const storyYears = stories.map((m) => m.year);
const places = makePlaces(rawPlaces, sources, { cadastreYear: area?.cadastreYear, storyYears });
checkLandscape(sources);
const subsurface = checkSubsurface(readList('data/subsurface.yaml'), sources);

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
  mkdirSync('public', { recursive: true });
  writeFileSync(
    'public/data.json',
    JSON.stringify({ area, sources: forViewer(sources, places), places, stories, subsurface }),
  );
  writeFileSync('SOURCES.md', overview);
  if (existsSync('raw')) writeFileSync('raw/photos-without-place.md', makeWorkList(sources, places)); // raw/ is not in Git and we do not make it ourselves
}
console.log(`OK: ${Object.keys(sources).length} sources, ${places.length} places, ${stories.length} stories.`);
