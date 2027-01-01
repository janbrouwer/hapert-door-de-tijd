// Turns the built data into one knowledge graph of records and claims; writes graph.json and llms.txt.
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const LLMS_TXT = `# Hapert door de tijd

> The history of Hapert and Dalem as a 3D landscape with a timeline.

- Site: https://janbrouwer.github.io/hapert-door-de-tijd/
- Knowledge graph: https://janbrouwer.github.io/hapert-door-de-tijd/graph.json
- Repository: https://github.com/janbrouwer/hapert-door-de-tijd
- Schema of every field and allowed value: \`docs/data.md\` and \`docs/data-*.md\` in the repository
- Keys are English, names and texts are Dutch.

## Graph

- \`graph.json\` holds \`nodes\` (\`id\`, \`type\`, \`label\`, \`fields\`) and \`edges\` (\`from\`, \`to\`, \`type\`).
- Claims that contradict each other both stay; \`certainty\` says how strong each one is.
- \`label\` is the usual name of a place; \`fields.names\` holds what it was called in other years.

| Node | Id | Meaning |
|---|---|---|
| \`place\` | \`place:<id>\` | a building, road, area, find or event |
| \`claim\` | \`claim:<place id>#<index>\` | one statement about a place, from a source |
| \`source\` | \`source:<id>\` | a book, photo, map, dataset or other source |
| \`story\` | \`story:<year>\` | a moment from before the land registry; a negative year is BC |

| Edge | From, to | Meaning |
|---|---|---|
| \`about\` | claim to place | what it is about |
| \`cites\` | claim or story to source | where it comes from |
| \`shows\` | source to place | the photo or map shows the place |
| \`partOf\` | place to place | is a part of |
| \`related\` | place to place | see also, in both directions |
| \`tells\` | story to place | a claim of that place tells the story |
`;

const list = (value) => [value ?? []].flat();
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

export function buildGraph(data) {
  const nodes = [];
  const edges = new Map(); // by content: a photo can show the same place twice
  const addNode = (type, id, label, fields) => {
    nodes.push({ id: `${type}:${id}`, type, label, fields });
    return `${type}:${id}`;
  };
  const addEdge = (from, type, to) => edges.set(`${from} ${type} ${to}`, { from, to, type });
  const addSources = (from, source) => list(source).forEach((id) => addEdge(from, 'cites', `source:${id}`));

  const placeByRegisterNumber = new Map(data.places.filter((p) => p.bag).map((p) => [p.bag, p.id]));
  for (const [id, source] of Object.entries(data.sources)) {
    const node = addNode('source', id, source.title, source);
    for (const { what } of source.shows ?? [])
      if (what) addEdge(node, 'shows', `place:${placeByRegisterNumber.get(what) ?? what}`);
  }

  for (const { id, claims = [], ...fields } of data.places) {
    const place = addNode('place', id, fields.name, fields);
    if (fields.partOf) addEdge(place, 'partOf', `place:${fields.partOf}`);
    for (const other of list(fields.related)) addEdge(place, 'related', `place:${other}`);
    // The id is the position in the claim list of the place
    claims.forEach((claimFields, index) => {
      const claim = addNode('claim', `${id}#${index}`, claimFields.heading ?? claimFields.text, claimFields);
      addEdge(claim, 'about', place);
      addSources(claim, claimFields.source);
    });
  }

  for (const story of data.stories) {
    const node = addNode('story', story.year, story.title, story); // the schema allows one story per year
    addSources(node, story.source);
    if (story.place) addEdge(node, 'tells', `place:${story.place}`);
  }

  // A photo may show a register number that has no place record; the number stays in the fields of the photo
  const ids = new Set(nodes.map((n) => n.id));
  return {
    nodes: nodes.sort((a, b) => compare(a.id, b.id)),
    edges: [...edges]
      .filter(([, e]) => ids.has(e.from) && ids.has(e.to))
      .sort(([a], [b]) => compare(a, b))
      .map(([, e]) => e),
  };
}

function writeGraph(folder) {
  const data = JSON.parse(readFileSync(join(folder, 'data.json'), 'utf8'));
  writeFileSync(join(folder, 'graph.json'), `${JSON.stringify(buildGraph(data))}\n`);
}

if (process.argv[1] && realpathSync(process.argv[1]) === import.meta.filename) {
  const root = process.argv[2] ?? '.';
  if (existsSync(join(root, 'public/data.json'))) {
    writeGraph(join(root, 'public'));
    writeFileSync(join(root, 'public/llms.txt'), LLMS_TXT);
  } else {
    console.error('public/data.json is missing: run `yarn data` first');
    process.exitCode = 1;
  }
}
