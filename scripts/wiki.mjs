// Writes the wiki under public/wiki/: a page for every place, source and story, from the public data and graph only.
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { indexPage, sourcesPage } from './wiki/index.js';
import { placePage } from './wiki/place.js';
import { sourcePage } from './wiki/source.js';
import { storyPage } from './wiki/story.js';

function main(root) {
  const missing = ['public/data.json', 'public/graph.json'].find((file) => !existsSync(join(root, file)));
  if (missing) return `${missing} is missing: run \`yarn data\` and \`node scripts/graph.mjs\` first`;
  const read = (file) => JSON.parse(readFileSync(join(root, 'public', file), 'utf8'));
  const [data, graph] = [read('data.json'), read('graph.json')];

  // An id becomes a folder name, so anything outside the schema could write outside the wiki
  const ids = [...data.places.map((p) => p.id), ...Object.keys(data.sources), ...data.stories.map((s) => s.year)];
  const refused = ids.filter((id) => !/^[a-z0-9-]+$/.test(id));
  if (refused.length)
    return refused.map((id) => `id "${id}" may only have lowercase letters, digits and hyphens`).join('\n');

  const pages = [
    ['index.html', indexPage(data)],
    ['bronnen/index.html', sourcesPage(data)],
    ...data.places.map((place) => [`plekken/${place.id}/index.html`, placePage(data, graph, place)]),
    ...Object.keys(data.sources).map((id) => [`bronnen/${id}/index.html`, sourcePage(data, graph, id)]),
    ...data.stories.map((story) => [`verhalen/${story.year}/index.html`, storyPage(data, story)]),
  ];
  const wiki = join(root, 'public/wiki');
  rmSync(wiki, { recursive: true, force: true }); // a removed record leaves no page behind
  for (const [path, text] of pages) {
    mkdirSync(dirname(join(wiki, path)), { recursive: true });
    writeFileSync(join(wiki, path), text);
  }
  copyFileSync(join(import.meta.dirname, 'wiki/wiki.css'), join(wiki, 'wiki.css'));
  console.log(`${pages.length} wiki pages written`);
}

const problem = main(process.argv[2] ?? '.');
if (problem) {
  console.error(problem);
  process.exitCode = 1;
}
