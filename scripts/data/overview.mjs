// Writes SOURCES.md and the work list of photos without a location.
import { unplacedPhotos } from '../../src/places/links.js';
import { sourceList } from '../source-list.mjs';
import { LICENSES } from './licenses.mjs';

const md = (t) =>
  String(t ?? '')
    .replace(/\|/g, '\\|')
    .replace(/\s+/g, ' '); // text in a table cell

export function makeOverview(sources) {
  const license = (b) => {
    const l = LICENSES[b.license];
    return l.url ? `[${l.text}](${l.url})` : l.text;
  };
  const row = (id, b) =>
    `| ${b.url ? `[${md(b.title)}](${b.url})` : md(b.title)} | ${md(b.attribution)}${b.versions ? ` (ook: ${b.versions.map((v) => `[${md(v.name)}](${v.url})`).join(', ')})` : ''} | ${license(b)} | \`${id}\` |`;
  const head = '| Bron | Naamsvermelding | Rechten | Onze eigen code |\n| --- | --- | --- | --- |';
  const [mapData, historical] = sourceList(sources, {
    group: (title, rows) => `## ${title}\n\n${head}\n${rows.join('\n')}`,
    row,
  });
  return `# Bronnen en naamsvermelding

<!-- Dit bestand wordt gemaakt door yarn data. Pas data/sources/ aan, niet dit bestand. -->

Dit zijn de bronnen van de site. De foto's op deze site zijn verkleind, maar verder niet veranderd.

${mapData}

We hebben de kaartgegevens bewerkt: alleen dit gebied is overgenomen, de vormen zijn eenvoudiger gemaakt en alles is geschikt gemaakt voor deze site.

${historical}

## Software

De site gebruikt de software [three.js](https://threejs.org) (MIT-licentie) en [3DTilesRendererJS](https://github.com/NASA-AMMOS/3DTilesRendererJS) (Apache-2.0-licentie).
`;
}

/** The public photos that still need a location, first those whose location is already known in words. */
export function makeWorkList(sources, places) {
  const description = (b) => (b.shows ?? []).map((t) => t.location.description).join(', ');
  const year = (b) => b.year ?? (b.yearEstimate ? `around ${b.yearEstimate.year}` : '');
  const all = unplacedPhotos(sources, places);
  const located = all
    .filter(([, b]) => description(b))
    .sort(([, a], [, b]) => description(a).localeCompare(description(b), 'nl', { numeric: true }));
  const unlocated = all.filter(([, b]) => !description(b));
  const table = (title, photos, location) => `## ${title} (${photos.length})

| Id | Year | Photo |${location ? ' Location |' : ''}
| --- | --- | --- |${location ? ' --- |' : ''}
${photos.map(([id, b]) => `| \`${id}\` | ${year(b)} | ${b.url ? `[${md(b.title)}](${b.url})` : md(b.title)} |${location ? ` ${md(description(b))} |` : ''}`).join('\n')}`;
  return `# Photos without a location (${all.length})

\`yarn data\` makes this list, so do not edit it. A photo leaves the list when you fill in a \`what\` under \`shows\` of the source, or put \`shows: []\` when you leave the photo unlinked on purpose. A year with a question mark may be the year of upload.

${table('Address or description known, not yet linked to a building or place', located, true)}

${table('Location still unknown', unlocated)}
`;
}
