// Reads the data files and checks on the way for unknown keys, private references and contact details.
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join, parse as parsePath } from 'node:path';
import { parse } from 'yaml';
import { checkFields, error, isListOfBlocks, when } from './checks.mjs';
import { KNOWN_KEYS } from './known-keys.mjs';

// These are allowed at one place only: the folder under data/, then the path within the record, with [] for an item of a list
const PLACED_KEYS = new Map(
  Object.entries({
    permission: 'sources:permission', // only where forViewer removes it
    evidence: 'sources:viewpoint.evidence',
    value: 'places:claims.[].value',
    dimensions: 'places:shape.dimensions',
  }),
);
const OWN_CHECK = ['evidence', 'value', 'dimensions']; // blocks whose own check refuses every unknown key
const TEXT_KEYS = [
  'text',
  'heading',
  'short',
  'name',
  'creator',
  'note',
  'title',
  'publisher',
  'url',
  'attribution',
  'locality',
  'description',
  'contributor',
  'rationale',
  'officialName',
  'age',
  'years',
  'code',
  'page',
  'provenance',
  'explanation',
  'quote',
  'translation',
];

const AREA_FIELDS = ['name', 'cadastreYear'];

/** The three text keys that hold something else at one place: more pages of a layer, the years of a part and the sizes of the short beam of a mill. */
const isOtherThanText = (key, value, path, f) =>
  (key === 'page' && Array.isArray(value) && value.every((x) => typeof x === 'string')) ||
  (key === 'years' && f.startsWith('data/places/')) ||
  path.join('.') === 'shape.tail.short';

/** What becomes public has only known keys: otherwise a stray name goes along unseen. */
function checkKeys(value, f, path = []) {
  if (!value || typeof value !== 'object') return;
  for (const [key, v] of Object.entries(value)) {
    const here = [...path, Array.isArray(value) ? '[]' : key];
    if (!Array.isArray(value)) {
      const known = PLACED_KEYS.has(key)
        ? PLACED_KEYS.get(key) === `${f.split('/')[1]}:${here.join('.')}`
        : KNOWN_KEYS.has(key);
      if (known && OWN_CHECK.includes(key)) continue;
      if (!known) error(f, `unknown field "${key}"`);
      else if (key === 'when' || key === 'year') when(v, f, key);
      else if (TEXT_KEYS.includes(key) && typeof v !== 'string' && !isOtherThanText(key, v, here, f))
        error(f, `"${key}" must be text, not empty, a number, a list or a block`);
    }
    checkKeys(v, f, here);
  }
}

function checkPrivateReference(text, file) {
  if (file.startsWith('data') && text.includes('private/')) error(file, 'a public file never refers to private/');
}

const MAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)+/u;
// Ten digits from 0, or +31 and nine, with at most a space, dash, slash or bracket between two digits
const PHONE =
  /(?<![\p{L}\p{N}_]|\d[.,])(?:(?:\+31|0031) ?(?:\(0\))?|0(?=[ )-]*[1-9]))(?:(?: ?[-)/\u2013]? ?)\d){9}(?![\p{L}\p{N}_]|[.,]\d)/u;

/** A pasted text must not bring the mail address or phone number of a private person into the public data. */
function checkContactDetails(value, file, key = '') {
  if (value && typeof value === 'object')
    for (const [k, v] of Object.entries(value)) checkContactDetails(v, file, key ? `${key}.${k}` : k);
  if (typeof value !== 'string') return;
  // the digits of a web address or a date are no phone number
  // a pasted number may hold a non-breaking space or a line break
  const match =
    value.match(MAIL) ??
    value
      .replace(/[^\S ]/g, ' ')
      .replace(/https?:\/\/\S+|\b\d\d[-/]\d\d[-/]\d{4}\b/g, '_')
      .match(PHONE);
  if (match) error(file, `"${key}" holds a mail address or phone number`);
}

function read(file) {
  try {
    const text = readFileSync(file, 'utf8');
    checkPrivateReference(text, file);
    const content = parse(text);
    if (file.startsWith('data')) {
      checkKeys(content, file);
      checkContactDetails(content, file);
    }
    return content;
  } catch (e) {
    error(file, `cannot read the file (${e.message.split('\n')[0]})`);
    return undefined;
  }
}
export function readFolder(folder) {
  const names = readdirSync(folder).filter((f) => f !== '.DS_Store');
  for (const f of names) if (!f.endsWith('.yaml')) error(join(folder, f), 'does not belong here, only .yaml files');
  return Object.fromEntries(
    names
      .filter((f) => f.endsWith('.yaml'))
      .sort()
      .map((f) => {
        const id = parsePath(f).name;
        if (!/^[a-z0-9-]+$/.test(id))
          error(join(folder, f), 'use only lowercase letters, digits and hyphens in the file name');
        return [id, read(join(folder, f))];
      })
      .filter(([, content]) => content),
  );
}

export function readList(f) {
  const list = read(f) ?? [];
  if (isListOfBlocks(list)) return list;
  error(f, 'must be a list of blocks');
  return [];
}

export function readArea(f = 'data/area.json') {
  if (lstatSync(f, { throwIfNoEntry: false })?.isSymbolicLink()) return error(f, 'a symlink is not allowed');
  try {
    const text = readFileSync(f, 'utf8');
    checkPrivateReference(text, f);
    const area = JSON.parse(text);
    checkKeys(area, f);
    checkFields(area, AREA_FIELDS, '', f);
    if (!Number.isInteger(area.cadastreYear)) error(f, 'cadastreYear must be a whole year');
    return area;
  } catch (e) {
    error(f, `cannot read the file (${e.message.split('\n')[0]})`);
  }
}
