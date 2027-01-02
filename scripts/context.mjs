// Prints everything known about one record as Markdown, for a person or agent that is about to work on it.
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { hasPicture } from '../src/places/links.js';
import { buildGraph } from './graph.mjs';

const REFERENCE_KEYS = { source: ['source', 'photo'], place: ['place', 'partOf', 'related'] };
const SOURCE_SUMMARY = [
  'kind',
  'year',
  'yearEstimate',
  'creator',
  'publisher',
  'license',
  'attribution',
  'url',
  'note',
];
const ONE_LINE_PER_ENTRY = ['parts', 'dimensions', 'evidence'];
// The edge a field states from its record to the one it names
const STATED_EDGE = { source: 'cites', place: 'tells', partOf: 'partOf', related: 'related' };

const list = (value) => [value ?? []].flat();
const bareId = (id) => id.slice(id.indexOf(':') + 1);
const show = (value) => (typeof value === 'string' ? value : JSON.stringify(value));

function fieldLines(fields, hidden = []) {
  return Object.entries(fields)
    .filter(([key, value]) => !hidden.includes(key) && value != null)
    .flatMap(([key, value]) =>
      ONE_LINE_PER_ENTRY.includes(key)
        ? Object.entries(value).map(([name, entry]) => `- ${key}.${name}: ${show(entry)}`)
        : [`- ${key}: ${show(value)}`],
    );
}

/** Every block inside fields, itself included, that holds one of the keys. */
function blocksWith(keys, value, path = []) {
  if (!value || typeof value !== 'object') return [];
  const own = keys.filter((key) => Object.hasOwn(value, key));
  return [
    ...(own.length ? [{ block: value, path, own }] : []),
    ...Object.entries(value).flatMap(([key, child]) => blocksWith(keys, child, [...path, key])),
  ];
}

function whenText({ when, date, circa }) {
  if (when === undefined) return 'undated';
  if (typeof when !== 'object') return `${circa ? 'around ' : ''}${date ?? when}`;
  if (when.earliest === undefined) return `${when.latest} or earlier`;
  return when.latest === undefined ? `${when.earliest} or later` : `${when.earliest} to ${when.latest}`;
}

const firstYear = ({ when }) => (when === undefined ? Infinity : parseInt(when.earliest ?? when.latest ?? when, 10));
const byTime = (a, b) =>
  firstYear(a.fields) - firstYear(b.fields) || bareId(a.id).localeCompare(bareId(b.id), 'en', { numeric: true });
const claimText = ({ fields }) => `**${whenText(fields)}** (${fields.about}, ${fields.certainty}) ${fields.text}`;
const describe = (node) => (node.type === 'claim' ? claimText(node) : node.label);

function sourceLine({ id, label, fields }) {
  const files = fields.remoteImage
    ? [fields.remoteImage.url]
    : list(fields.image).map((file) => `public/images/${file}`);
  const summary = SOURCE_SUMMARY.filter((key) => fields[key] !== undefined).map(
    (key) => `${key}: ${show(fields[key])}`,
  );
  return [`- \`${id}\` ${label}`, ...summary, ...(files.length ? [`files: ${files.join(', ')}`] : [])].join(' | ');
}

/** The edges and field mentions of a record that no other section of its pack states already. */
function linkLines({ graph, holders, nodes, node, claims, photos, sources }) {
  const mentions = holders
    .filter((n) => n !== node)
    .flatMap((n) =>
      blocksWith(REFERENCE_KEYS[node.type] ?? [], n.fields)
        .map(({ block, path, own }) => ({
          n,
          block,
          path,
          keys: own.filter((key) => list(block[key]).includes(bareId(node.id))),
        }))
        .filter(({ keys }) => keys.length),
    );
  // A link is left out only when the line that prints the other record already states that same relation
  const stated = new Set([
    ...claims.map((n) => `${n.id} about ${node.id}`),
    ...photos.map((p) => `${p.id} shows ${node.id}`),
    ...[...sources, ...photos].map((s) => `${node.id} cites ${s.id}`),
    ...mentions.flatMap(({ n, path, keys }) =>
      (path.length ? [path[0]] : keys)
        .map((key) => STATED_EDGE[key])
        .filter(Boolean)
        .map((type) => `${n.id} ${type} ${node.id}`),
    ),
  ]);
  const edges = graph.edges.filter(
    (e) => (e.from === node.id || e.to === node.id) && !stated.has(`${e.from} ${e.type} ${e.to}`),
  );
  const edgeLine = (e) => {
    const other = nodes.get(e.from === node.id ? e.to : e.from);
    return e.from === node.id
      ? `- this ${e.type} \`${e.to}\`: ${describe(other)}`
      : `- \`${e.from}\` ${e.type} this: ${describe(other)}`;
  };
  const mentionLine = ({ n, block, path, keys }) => {
    const detail = path.length ? `: ${block.text ?? JSON.stringify(block)}` : '';
    return `- \`${n.id}\` ${[...path, keys.join('+')].join('.')}: ${describe(n)}${detail}`;
  };
  return [
    ...edges.filter((e) => e.from === node.id).map(edgeLine),
    ...edges.filter((e) => e.to === node.id).map(edgeLine),
    ...mentions.map(mentionLine),
  ];
}

function packOf(graph, data, node) {
  const nodes = new Map(graph.nodes.map((n) => [n.id, n]));
  const pointingAt = (id, edgeType, nodeType) =>
    graph.edges
      .filter((e) => e.to === id && e.type === edgeType)
      .map((e) => nodes.get(e.from))
      .filter((n) => n.type === nodeType);

  const claims = pointingAt(node.id, 'about', 'claim').sort(byTime);
  const records = [node, ...claims];

  const named = (key) =>
    records
      .flatMap((n) => blocksWith([key], n.fields))
      .flatMap(({ block }) => list(block[key]))
      .map((id) => nodes.get(`source:${id}`))
      .filter(Boolean);
  const cited = named('source').filter((n) => n !== node);
  const self = node.type === 'source' ? [node] : [];
  const byId = (found) => [...new Set(found)].sort((a, b) => (a.id < b.id ? -1 : 1));
  const shown = [...self.filter((n) => hasPicture(n.fields)), ...pointingAt(node.id, 'shows', 'source')];
  const photos = byId([...shown, ...named('photo'), ...cited.filter((n) => n.fields.kind === 'photo')]);
  const sources = byId(cited).filter((n) => !photos.includes(n));
  const showsNode = ({ what }) => what && (what === bareId(node.id) || what === node.fields.bag);

  // Soil layers have no node, but do rest on sources
  const holders = [
    ...graph.nodes,
    ...data.subsurface.map((layer) => ({ id: `subsurface:${layer.code}`, label: layer.name, fields: layer })),
  ];
  const links = linkLines({ graph, holders, nodes, node, claims, photos, sources });

  const section = (title, lines) => (lines.length ? ['', `## ${title}`, '', ...lines] : []);
  const claimLines = (c) => [
    `- ${claimText(c)}`,
    `  - id: \`${c.id}\``,
    ...fieldLines(c.fields, ['when', 'date', 'circa', 'about', 'certainty', 'text']).map((line) => `  ${line}`),
  ];
  const photoLines = (p) => [
    sourceLine(p),
    ...(p.fields.shows ?? []).filter(showsNode).map((s) => `  - shows this: ${JSON.stringify(s)}`),
  ];
  const viewpointLines = (p) => ['', `### Viewpoint of \`${p.id}\``, '', ...fieldLines(p.fields.viewpoint)];
  return [
    `# ${node.label}`,
    '',
    `- id: \`${node.id}\``,
    ...fieldLines(node.fields, ['shape', 'viewpoint']),
    ...section('Claims', claims.flatMap(claimLines)),
    ...section('Sources', sources.map(sourceLine)),
    ...section('Photos', photos.flatMap(photoLines)),
    ...byId([...photos, ...self])
      .filter((p) => p.fields.viewpoint)
      .flatMap(viewpointLines),
    ...section('Shape', fieldLines(node.fields.shape ?? {})),
    ...section('Links', links),
    '',
  ].join('\n');
}

/** Without a type prefix an id can name more than one record: then every one of them. */
const recordsNamed = (graph, id) => graph.nodes.filter((n) => n.id === id || bareId(n.id) === id);

export function contextPack(graph, data, id) {
  return recordsNamed(graph, id)
    .map((node) => packOf(graph, data, node))
    .join('\n');
}

function idsThatStartTheSame(graph, id) {
  const ids = graph.nodes.map((n) => n.id).filter((other) => !other.includes('#'));
  const shortest = id.length - bareId(id).length + 3; // fewer letters in common says nothing
  for (let length = id.length; length >= shortest; length--) {
    const start = id.slice(0, length);
    const found = ids.filter((other) => (id.includes(':') ? other : bareId(other)).startsWith(start));
    if (found.length) return found;
  }
  return [];
}

function main(id) {
  const file = 'public/data.json';
  if (!id) return 'usage: yarn graph <id>';
  if (!existsSync(file)) return 'public/data.json is missing: run `yarn data` first';
  const data = JSON.parse(readFileSync(file, 'utf8'));
  const graph = buildGraph(data);
  if (!recordsNamed(graph, id).length)
    return [`no record "${id}"; ids that start the same:`, idsThatStartTheSame(graph, id).join('\n') || 'none'].join(
      '\n',
    );
  process.stdout.write(contextPack(graph, data, id));
}

if (process.argv[1] && realpathSync(process.argv[1]) === import.meta.filename) {
  const problem = main(process.argv[2]);
  if (problem) {
    console.error(problem);
    process.exitCode = 1;
  }
}
