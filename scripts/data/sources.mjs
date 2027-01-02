// Checks the sources in data/sources/, with their versions, estimated years and camera evidence.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { checkViewpoint } from '../../src/photos/photo-pose.js';
import { BAG_NUMBER, checkShows, isRd } from '../../src/places/links.js';
import { isBlock } from '../place-dimensions.mjs';
import { mayPublishImage, REMOTE_IMAGE_STARTS } from '../publish-rule.mjs';
import { checkFields, error, isListOfBlocks, when } from './checks.mjs';
import { SOURCE_FIELDS } from './known-keys.mjs';
import { LICENSES } from './licenses.mjs';

const SOURCE_KINDS = ['book', 'photo', 'map', 'dataset', 'website', 'archive', 'newspaper', 'excavation', 'oral'];

const EVIDENCE_FIELDS = [
  'points',
  'lines',
  'subject',
  'distances',
  'subjectMargin',
  'eyeAboveGround',
  'focalLength',
  'center',
];
const POINT_FIELDS = ['name', 'rd', 'nap', 'pixel', 'error', 'margin', 'check'];
const LINE_FIELDS = ['name', 'from', 'to', 'pixels', 'error', 'margin', 'check'];

/** The same photo somewhere else: a short name for the link and the address. */
function checkVersions(versions, f) {
  if (versions === undefined) return;
  const good = (v) =>
    v &&
    typeof v.name === 'string' &&
    v.name.trim() &&
    v.name.length <= 40 &&
    /^https?:\/\//.test(v.url) &&
    Object.keys(v).every((key) => ['name', 'url'].includes(key));
  if (!(Array.isArray(versions) && versions.length && versions.every(good)))
    error(
      f,
      '"versions" must be a list of { name, url }: name is at most 40 characters, url starts with http:// or https://',
    );
}

/** A picture that the visitor's browser loads from the publisher: only a plain address of a publisher on the list. */
function checkRemoteImage(source, f) {
  const remote = source.remoteImage;
  if (remote === undefined) return;
  if (source.kind !== 'photo') error(f, '"remoteImage" is only possible for a photo');
  if (source.image) error(f, '"remoteImage" cannot go together with "image": remove one of the two');
  if (mayPublishImage(source)) error(f, '"remoteImage" is only for a photo that may not be copied: use "image"');
  if (!source.url) error(f, '"remoteImage" needs "url", the record page of the publisher');
  if (!isBlock(remote) || !remote.url) return error(f, '"remoteImage" must be a block with "url" and maybe "small"');
  checkFields(remote, ['url', 'small'], 'remoteImage: ', f);
  for (const key of ['url', 'small']) {
    const address = remote[key];
    if (address === undefined) continue;
    const plain = typeof address === 'string' && address.startsWith('https://') && !/[?#]|%2f|%5c/i.test(address);
    const parsed = plain ? URL.parse(address)?.href : undefined;
    if (!REMOTE_IMAGE_STARTS.some((start) => parsed?.startsWith(`https://${start}`)))
      error(
        f,
        `remoteImage.${key} "${address}" must start with https://, have no ?, #, or encoded slash or backslash (%2f, %5c), and start with https:// and an entry of REMOTE_IMAGE_STARTS in scripts/publish-rule.mjs: ${REMOTE_IMAGE_STARTS.join(', ')}`,
      );
  }
}

/** The estimated year of a photo without a year: to put it in order, not a fact. */
function checkYearEstimate(source, f) {
  const g = source.yearEstimate;
  if (g === undefined) return;
  if (source.kind !== 'photo') error(f, '"yearEstimate" is only possible for a photo');
  if (source.year !== undefined) error(f, '"yearEstimate" cannot go together with "year"');
  const years = [g?.earliest, g?.year, g?.latest];
  const good =
    years.every(Number.isInteger) &&
    years[0] <= years[1] &&
    years[1] <= years[2] &&
    typeof g.text === 'string' &&
    g.text &&
    Object.keys(g).every((field) => ['year', 'earliest', 'latest', 'text'].includes(field));
  if (!good)
    error(
      f,
      '"yearEstimate" has only year, earliest, latest and text: whole years with earliest, year and latest in order, and the reason in text',
    );
}

/** The measurement behind a viewpoint: control points, straight edges and where the search for the camera starts. */
function checkEvidence(evidence, f) {
  const location = 'viewpoint.evidence: ';
  if (!isBlock(evidence)) return error(f, `${location}must be a block`);
  const numbers = (v, count) => Array.isArray(v) && v.length === count && v.every(Number.isFinite);
  const positive = (v) => Number.isFinite(v) && v > 0;
  const withMargin = (v, count) => numbers(v, count) && v.at(-1) > 0;
  const need = (good, field, form, at = '') => {
    if (!good) error(f, `${location}${at}"${field}" must be ${form}`);
  };
  const optional = (v, test) => v === undefined || test(v);
  checkFields(evidence, EVIDENCE_FIELDS, location, f);
  const { points, lines, subject, distances } = evidence;
  if (points === undefined && lines === undefined) error(f, `${location}"points" or "lines" is missing`);
  need(isRd(subject), 'subject', '[x, y] in RD meters');
  need(
    Array.isArray(distances) && distances.length && distances.every(positive),
    'distances',
    'a list of numbers above 0, in meters',
  );
  need(optional(evidence.subjectMargin, positive), 'subjectMargin', 'a number above 0, in meters');
  need(
    optional(evidence.eyeAboveGround, (v) => withMargin(v, 2)),
    'eyeAboveGround',
    '[meters, margin]',
  );
  need(
    optional(evidence.focalLength, (v) => withMargin(v, 2)),
    'focalLength',
    '[pixels, margin]',
  );
  need(
    optional(evidence.center, (v) => withMargin(v, 3)),
    'center',
    '[x, y, margin]',
  );
  /** What a point and a line share. Returns the usable entries, each with where it is. */
  const entries = (list, name, fields) => {
    if (list === undefined) return [];
    if (!(isListOfBlocks(list) && list.length)) {
      need(false, name, 'a list of blocks');
      return [];
    }
    return list.map((entry, i) => {
      const at = `${name} ${i + 1}: `;
      checkFields(entry, fields, `${location}${at}`, f);
      need(entry.name && typeof entry.name === 'string', 'name', 'a text', at);
      need(positive(entry.error), 'error', 'a number above 0, in pixels', at);
      need(optional(entry.margin, positive), 'margin', 'a number above 0, in meters', at);
      need(
        optional(entry.check, (v) => v === true),
        'check',
        'true, or left out',
        at,
      );
      return [entry, at];
    });
  };
  for (const [{ rd, nap, pixel }, at] of entries(points, 'points', POINT_FIELDS)) {
    need(isRd(rd), 'rd', '[x, y] in RD meters', at);
    need(Number.isFinite(nap), 'nap', 'a number, in meters NAP', at);
    need(
      Array.isArray(pixel) &&
        pixel.length === 2 &&
        pixel.every((n) => n === null || Number.isFinite(n)) &&
        pixel.some(Number.isFinite),
      'pixel',
      '[x, y], with null for at most one of the two',
      at,
    );
  }
  for (const [line, at] of entries(lines, 'lines', LINE_FIELDS)) {
    for (const end of ['from', 'to'])
      need(numbers(line[end], 3) && isRd(line[end].slice(0, 2)), end, '[x, y, nap], in RD meters and meters NAP', at);
    need(
      Array.isArray(line.pixels) && line.pixels.length && line.pixels.every((p) => numbers(p, 2)),
      'pixels',
      'a list of [x, y]',
      at,
    );
  }
}

export function checkSources(sources, places) {
  for (const [id, source] of Object.entries(sources)) {
    const f = `data/sources/${id}.yaml`;
    for (const field of ['title', 'kind', 'license', 'attribution'])
      if (!source[field]) error(f, `"${field}" is missing`);
    for (const field of Object.keys(source)) if (!SOURCE_FIELDS.includes(field)) error(f, `unknown field "${field}"`);
    if (source.kind && !SOURCE_KINDS.includes(source.kind))
      error(f, `kind "${source.kind}" does not exist, choose from: ${SOURCE_KINDS.join(', ')}`);
    if (source.license && !LICENSES[source.license])
      error(f, `license "${source.license}" does not exist, choose from: ${Object.keys(LICENSES).join(', ')}`);
    if (source.url && !/^https?:\/\//.test(source.url)) error(f, 'url must start with http:// or https://');
    if (source.license === 'permission' && !(source.permission?.from && source.permission?.date))
      error(f, 'license "permission" needs permission.from and permission.date');
    if (Array.isArray(source.image) && !source.image.length) error(f, '"image" is an empty list: leave "image" out');
    for (const image of [source.image ?? []].flat()) {
      if (typeof image !== 'string' || image !== basename(image) || image.startsWith('.'))
        error(f, `image "${image}" must be a file name only`);
      else if (!statSync(join('public/images', image), { throwIfNoEntry: false })?.isFile())
        error(
          f,
          `public/images/${image} ${existsSync(join('public/images', image)) ? 'is not a file' : 'does not exist'}`,
        );
    }
    if (source.image && !mayPublishImage(source))
      error(
        f,
        'image without open license or recorded permission: remove "image", or use an open license or permission',
      );
    checkRemoteImage(source, f);
    when(source.year, f, 'year');
    checkYearEstimate(source, f);
    checkVersions(source.versions, f);
    for (const text of checkShows(source, { places, sources })) error(f, text);
    if (source.viewpoint?.evidence !== undefined) checkEvidence(source.viewpoint.evidence, f);
    for (const text of checkViewpoint(source)) error(f, text);
  }
}

/** Not every building has a 3D model, so an unknown number is no error. Without the landscape there is nothing to compare. */
export function warnUnknownBuildings(sources) {
  const file = 'public/landscape/buildings.json';
  if (!existsSync(file)) return;
  const known = new Set(JSON.parse(readFileSync(file, 'utf8')).map((p) => p.id));
  for (const [id, b] of Object.entries(sources))
    for (const { what } of b.shows ?? [])
      if (BAG_NUMBER.test(what) && !known.has(what))
        console.warn(`Note, source ${id}: BAG number ${what} is not in ${file}`);
}
