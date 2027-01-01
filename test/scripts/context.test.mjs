// Guards the context pack: everything known about one record, in a fixed order, and the command that prints it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildGraph } from '../../scripts/graph.mjs';
import { contextPack } from '../../scripts/context.mjs';
import { publicData } from '../fixtures/graph-data.mjs';

const pack = (data, id) => contextPack(buildGraph(data), data, id);
const linesWith = (text, part) => text.split('\n').filter((line) => line.includes(part));

function assertInOrder(text, parts) {
  let from = 0;
  for (const part of parts) {
    const at = text.indexOf(part, from);
    assert.notEqual(at, -1, `"${part}" is missing or out of order in:\n${text}`);
    from = at + part.length;
  }
}

function runIn(t, files, ...args) {
  const root = mkdtempSync(join(tmpdir(), 'context-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'public'));
  for (const [file, data] of Object.entries(files)) writeFileSync(join(root, file), JSON.stringify(data));
  return spawnSync(process.execPath, [join(import.meta.dirname, '../../scripts/context.mjs'), ...args], {
    cwd: root,
    encoding: 'utf8',
  });
}

test('the context pack of a place names its claims, sources, photos and the records that link to it', () => {
  const text = pack(publicData, 'voorbeeld-huis');
  assertInOrder(text, [
    '# Voorbeeld-huis',
    '`place:voorbeeld-huis`',
    '## Claims',
    '1900-05-31',
    'Het huis staat op de kaart.',
    '1950 to 1955',
    'Het huis is gesloopt.',
    'undated',
    'Het huis had een moestuin.',
    '## Sources',
    '`source:voorbeeld-boek`',
    'Voorbeeldboek',
    '`source:voorbeeld-kaart`',
    '## Photos',
    '`source:gesloten-foto`',
    '`source:voorbeeld-foto`',
    'public/images/voorbeeld-foto.jpg',
    'public/images/voorbeeld-achterkant.jpg',
    'Het huis staat links',
    'De schuur staat rechts',
    '### Viewpoint',
    'eyeHeight: 31.5',
    'evidence',
    'voorbeeldhoek',
    '## Shape',
    'parts.roof',
    'Het dak volgt de kaart',
    'dimensions.width',
    'Gemeten op de kaart',
    '## Links',
    '`place:voorbeeld-molen`',
    '`place:voorbeeld-schuur`',
    '`story:1000`',
  ]);
  assert.equal(pack(publicData, 'place:voorbeeld-huis'), text);
});

test('a photo linked by building number is in the pack of the place with that number', () => {
  assertInOrder(pack(publicData, 'voorbeeld-molen'), [
    '## Photos',
    '`source:voorbeeld-foto`',
    'De molen staat achteraan',
    '## Links',
    '`place:voorbeeld-huis`',
  ]);
});

test('the pack of a source names every record that rests on it, also a part, a dimension and a soil layer', () => {
  assertInOrder(pack(publicData, 'voorbeeld-kaart'), [
    '## Links',
    '`claim:voorbeeld-huis#2`',
    '`place:voorbeeld-huis` shape.parts.roof',
    '`place:voorbeeld-huis` shape.dimensions.width',
    '`subsurface:VB`',
  ]);
});

test('the command prints the pack from public/data.json, and exits 1 without it', (t) => {
  assert.equal(
    runIn(t, { 'public/data.json': publicData }, 'voorbeeld-huis').stdout,
    pack(publicData, 'voorbeeld-huis'),
  );
  assert.equal(runIn(t, {}, 'voorbeeld-huis').status, 1);
});

test('an unknown id exits 1 with the ids that start the same', (t) => {
  for (const id of ['voorbeeld-hut', 'place:voorbeeld-hut']) {
    const { status, stdout, stderr } = runIn(t, { 'public/data.json': publicData }, id);
    assert.deepEqual([status, stdout], [1, '']);
    assert.match(stderr, /place:voorbeeld-huis\n/);
    assert.doesNotMatch(stderr, /voorbeeld-molen|#/);
  }
  assert.doesNotMatch(runIn(t, { 'public/data.json': publicData }, 'sourc').stderr, /source:/);
});

test('a link stays when the other record is printed for another reason', () => {
  const data = structuredClone(publicData);
  data.places[0].claims[0].source = 'voorbeeld-foto';
  data.places[2].partOf = 'voorbeeld-huis';
  assertInOrder(pack(data, 'voorbeeld-foto'), [
    '## Links',
    '- this shows `place:voorbeeld-huis`',
    '`claim:voorbeeld-huis#0` source',
  ]);
  assertInOrder(pack(data, 'voorbeeld-molen'), [
    '## Links',
    '- this partOf `place:voorbeeld-huis`',
    '`place:voorbeeld-huis` related',
  ]);
  assert.doesNotMatch(pack(data, 'voorbeeld-huis'), /partOf this|shows this `|about this/);
});

test('the pack of a source prints itself once, under Photos only for its image, with its credit', () => {
  assert.doesNotMatch(pack(publicData, 'voorbeeld-kaart'), /## Sources|## Photos/);
  const photo = pack(publicData, 'voorbeeld-foto');
  assert.equal(linesWith(photo, '- `source:voorbeeld-foto`').length, 1);
  assertInOrder(photo, [
    '## Photos',
    '`source:voorbeeld-foto`',
    'attribution: Voorbeeldmaker',
    'public/images/voorbeeld-foto.jpg',
    '### Viewpoint',
  ]);
});
