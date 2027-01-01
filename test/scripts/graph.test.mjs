// Guards the knowledge graph: its nodes and edges, and the command without data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildGraph } from '../../scripts/graph.mjs';
import { publicData } from '../fixtures/graph-data.mjs';

const edges = (graph, type, from) =>
  graph.edges.filter((e) => e.type === type && (!from || e.from === from)).map((e) => [e.from, e.to]);

function runWithoutData(t) {
  const root = mkdtempSync(join(tmpdir(), 'graph-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'public'));
  return spawnSync(process.execPath, [join(import.meta.dirname, '../../scripts/graph.mjs'), root], {
    encoding: 'utf8',
  });
}

test('every claim becomes a node with an about edge and a cites edge per source', () => {
  const graph = buildGraph(publicData);
  assert.equal(graph.nodes.filter((n) => n.type === 'claim').length, 5);
  assert.equal(graph.nodes.find((n) => n.id === 'claim:voorbeeld-huis#2').fields.text, 'Het huis staat op de kaart.');
  assert.deepEqual(edges(graph, 'about', 'claim:voorbeeld-huis#2'), [
    ['claim:voorbeeld-huis#2', 'place:voorbeeld-huis'],
  ]);
  assert.deepEqual(
    edges(graph, 'cites', 'claim:voorbeeld-huis#2').map(([, to]) => to),
    ['source:voorbeeld-boek', 'source:voorbeeld-kaart'],
  );
  assert.deepEqual(
    edges(graph, 'cites', 'claim:voorbeeld-huis#0').map(([, to]) => to),
    ['source:voorbeeld-boek'],
  );
});

test('a photo that shows two places has two shows edges', () => {
  assert.deepEqual(
    edges(buildGraph(publicData), 'shows', 'source:voorbeeld-foto').map(([, to]) => to),
    ['place:voorbeeld-huis', 'place:voorbeeld-molen'],
  );
});

test('no edge points at a missing node', () => {
  const graph = buildGraph(publicData);
  const ids = new Set(graph.nodes.map((n) => n.id));
  assert.equal(ids.size, graph.nodes.length);
  assert.deepEqual(
    graph.edges.filter((e) => !ids.has(e.from) || !ids.has(e.to)),
    [],
  );
});

test('a story with a place gets a tells edge, a story without one gets none', () => {
  const graph = buildGraph(publicData);
  assert.deepEqual(edges(graph, 'tells'), [['story:1000', 'place:voorbeeld-huis']]);
  assert.ok(graph.nodes.some((n) => n.id === 'story:-500'));
});

test('places link through partOf and related', () => {
  const graph = buildGraph(publicData);
  assert.deepEqual(edges(graph, 'partOf'), [['place:voorbeeld-schuur', 'place:voorbeeld-huis']]);
  assert.deepEqual(edges(graph, 'related'), [['place:voorbeeld-huis', 'place:voorbeeld-molen']]);
});

test('two runs on the same data give the same bytes', () => {
  const reordered = {
    ...publicData,
    sources: Object.fromEntries(Object.entries(publicData.sources).reverse()),
    places: publicData.places.toReversed(),
  };
  assert.equal(JSON.stringify(buildGraph(reordered)), JSON.stringify(buildGraph(publicData)));
});

test('without public/data.json the command exits 1 and names yarn data', (t) => {
  const { status, stderr } = runWithoutData(t);
  assert.equal(status, 1);
  assert.match(stderr, /^[^\n]*yarn data[^\n]*\n$/);
});
