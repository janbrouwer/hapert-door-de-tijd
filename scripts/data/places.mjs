// Checks the places with their claims, and makes them as the viewer reads them.
import { interpretPlace } from '../../src/stories/claims.js';
import { BAG_NUMBER, LOCATION_FIELDS, checkLocation, isRd } from '../../src/places/links.js';
import { ICONS } from '../../src/places/icons.js';
import { checkCards } from '../../src/stories/check-cards.js';
import { isBlock } from '../place-dimensions.mjs';
import {
  DIMENSION_UNITS,
  checkCertainty,
  checkFields,
  checkSource,
  checkUnit,
  error,
  errors,
  isListOfBlocks,
  when,
} from './checks.mjs';
import { CLAIM_FIELDS, PLACE_FIELDS } from './known-keys.mjs';
import { SIMPLE_BUILDING_KEYS, checkDimensionNames, checkDimensions, checkModel } from './models.mjs';

const PLACE_KINDS = ['building', 'line', 'road', 'area', 'grounds', 'findspot', 'event'];
const ABOUT = ['start', 'end', 'change', 'use', 'shape', 'feature', 'status', 'construction'];

const VALUE_FIELDS = ['property', 'number', 'unit', 'range'];
const UNITS = [...DIMENSION_UNITS, 'm2', 'm-nap'];

function checkPhoto(photo, sources, f) {
  const source = Object.hasOwn(sources, photo) ? sources[photo] : undefined;
  if (photo !== undefined && !(source?.kind === 'photo' || source?.image))
    error(f, `photo "${photo}" is not a photo or a source with an image`);
  else if (source && !source.image && !source.url)
    error(f, `photo "${photo}" has no image and no link: add "url" to that source, or leave "photo" out`);
}

function checkValue(value, location, f) {
  if (!isBlock(value)) return error(f, `${location}must be a block`);
  const { property, number, unit, range } = value;
  checkFields(value, VALUE_FIELDS, location, f);
  if (typeof property !== 'string' || !/^[a-z][A-Za-z0-9]*(\.[a-z][A-Za-z0-9]*)*$/.test(property))
    error(
      f,
      `${location}"property" must be the name of a dimension or a camelCase word, such as roof.ridge or groundLevel`,
    );
  if (!Number.isFinite(number)) error(f, `${location}"number" must be a number`);
  checkUnit(unit, UNITS, location, f);
  if (
    range !== undefined &&
    !(
      Array.isArray(range) &&
      range.length === 2 &&
      range.every(Number.isFinite) &&
      range[0] <= number &&
      number <= range[1]
    )
  )
    error(f, `${location}"range" is [low, high] with the number inside`);
}

/** On a part or a tram a block, in subsurface.yaml `years` is a text. */
function checkYears(j, location, f) {
  if (
    j !== undefined &&
    !(
      j &&
      typeof j === 'object' &&
      !Array.isArray(j) &&
      Object.entries(j).every(([k, v]) => (k === 'from' || k === 'to') && Number.isInteger(v)) &&
      !(j.from > j.to)
    )
  )
    error(f, `${location}"years" is { from, to } in whole years, with from not after to`);
}

export function makePlaces(places, sources, { cadastreYear, storyYears }) {
  return Object.entries(places)
    .map(([id, raw]) => {
      const f = `data/places/${id}.yaml`;
      const o = raw.shape?.dimensions === undefined ? raw : { ...raw, shape: checkDimensions(raw.shape, sources, f) };
      if (BAG_NUMBER.test(id)) error(f, 'a file name of 16 digits looks like a BAG number, give the place a name');
      if (!o.name) error(f, '"name" is missing');
      if (!PLACE_KINDS.includes(o.kind))
        error(f, `kind "${o.kind}" does not exist, choose from: ${PLACE_KINDS.join(', ')}`);
      checkFields(o, PLACE_FIELDS, '', f);
      if (o.names !== undefined) {
        const isGood = (n) =>
          n &&
          typeof n.name === 'string' &&
          n.name &&
          Object.keys(n).every((k) => ['name', 'from', 'to'].includes(k)) &&
          [n.from, n.to].some((j) => j !== undefined) &&
          [n.from, n.to].every((j) => j === undefined || Number.isInteger(j)) &&
          !(n.from > n.to);
        const overlap = (a, b) =>
          (a.from ?? -Infinity) <= (b.to ?? Infinity) && (b.from ?? -Infinity) <= (a.to ?? Infinity);
        if (!(Array.isArray(o.names) && o.names.length && o.names.every(isGood)))
          error(
            f,
            'names must be a list of { name, from, to }: fill in from and to as whole years, at least one of the two, and from may not be later than to',
          );
        else if (o.names.some((a, i) => o.names.slice(i + 1).some((b) => overlap(a, b))))
          error(f, 'names: the years of two names overlap');
      }
      checkFields(o.location ?? {}, LOCATION_FIELDS, 'location: ', f);
      if (o.related !== undefined && !Array.isArray(o.related))
        error(f, 'related must be a list of ids, such as [tramstation-de-zwaan]');
      else
        for (const [i, other] of (o.related ?? []).entries()) {
          if (!(typeof other === 'string' && other !== id && Object.hasOwn(places, other)))
            error(f, `related: "${other}" must be the id of another place`);
          else if (o.related.indexOf(other) !== i) error(f, `related: "${other}" is listed twice`);
        }
      if (o.partOf !== undefined) {
        if (!(o.bag || o.location?.rd))
          error(f, 'partOf is only possible for a place that is on the map itself: fill in bag or location.rd');
        const whole =
          typeof o.partOf === 'string' && o.partOf !== id && Object.hasOwn(places, o.partOf) ? places[o.partOf] : null;
        if (!whole || whole.partOf !== undefined || !(whole.bag || whole.location?.rd))
          error(
            f,
            `partOf: "${o.partOf}" must be the id of another place on the map, and that place may not have a partOf itself`,
          );
      }
      checkPhoto(o.photo, sources, f);
      if (o.icon !== undefined && !Object.hasOwn(ICONS, o.icon))
        error(f, `icon "${o.icon}" does not exist, choose from: ${Object.keys(ICONS).join(', ')}`);
      if (o.claims != null && !isListOfBlocks(o.claims)) {
        error(f, '"claims" must be a list of blocks');
        return null;
      }
      if (!o.claims?.length) {
        error(f, 'at least one claim is needed');
        return null;
      }
      const point = o.location?.rd;
      if (point && !isRd(point)) error(f, 'location.rd must be [x, y] in RD meters');
      if (o.bag !== undefined && !(typeof o.bag === 'string' && BAG_NUMBER.test(o.bag)))
        error(f, 'bag must be a number of 16 digits, in quotes');
      if (o.extension !== undefined) {
        const { from, line, ...rest } = o.extension ?? {};
        if (o.bag === undefined || o.shape !== undefined)
          error(f, 'extension is only possible for a building with bag and without shape');
        if (
          !(
            Number.isInteger(from) &&
            Array.isArray(line) &&
            line.length === 2 &&
            line.every(isRd) &&
            String(line[0]) !== String(line[1]) &&
            !Object.keys(rest).length
          )
        )
          error(f, 'extension is { from, line }: from a whole year, line two different points [x, y] in RD meters');
      }
      const { register, anchor } = o.shape ?? {};
      if ((register !== undefined || anchor !== undefined) && (o.bag === undefined || !o.shape.model))
        error(f, 'shape.register and shape.anchor are only possible for a building with bag and shape.model');
      if (register !== undefined) {
        const { from, without, ...rest } = register ?? {};
        if (
          !(
            Number.isInteger(from) &&
            Array.isArray(without) &&
            without.every((ring) => Array.isArray(ring) && ring.length >= 3 && ring.every(isRd)) &&
            !Object.keys(rest).length
          )
        )
          error(
            f,
            'shape.register is { from, without }: "from" is a whole year, "without" is a list of outlines of at least three points [x, y] each, in RD meters',
          );
      }
      if (anchor !== undefined && !isRd(anchor))
        error(f, 'shape.anchor is a point [x, y] in RD meters, such as [145595.5, 375712]');
      const meters = o.location?.margin;
      if (meters !== undefined && !(typeof meters === 'number' && meters > 0))
        error(f, 'location.margin must be a number above 0, in meters');
      for (const [name, d] of Object.entries(o.shape?.parts ?? {})) {
        if (!d || typeof d !== 'object') {
          error(f, `shape.parts.${name}: is empty or not a block with fields`);
          continue;
        }
        if (!d.text) error(f, `shape.parts.${name}: "text" is missing`);
        checkCertainty(d.certainty, `shape.parts.${name}: `, f);
        checkSource(d.source, sources, f, `shape.parts.${name}: `);
        checkYears(d.years, `shape.parts.${name}: `, f);
      }
      for (const t of o.shape?.trams ?? []) checkYears(t.years, `shape.trams "${t.name}": `, f);
      if (o.shape?.model) {
        if (meters === undefined && o.bag === undefined)
          error(f, 'a model without bag needs location.margin, in meters');
        checkModel(o.shape, f);
      } else if (o.shape) checkDimensionNames(o.shape, new Set(SIMPLE_BUILDING_KEYS), f);
      const claims = (o.claims ?? []).map((b) => {
        checkFields(b, CLAIM_FIELDS, 'claims: ', f);
        if (!ABOUT.includes(b.about)) error(f, `"about: ${b.about}" does not exist, choose from: ${ABOUT.join(', ')}`);
        checkCertainty(b.certainty, '', f);
        if (!b.text) error(f, 'every claim needs a "text"');
        checkPhoto(b.photo, sources, f);
        checkSource(b.source, sources, f, `claim "${b.heading ?? b.text}": `);
        if (b.value !== undefined) checkValue(b.value, `claim "${b.heading ?? b.text}": value: `, f);
        if (b.about === 'construction' && !b.short)
          error(f, 'with "about: construction", "short" is missing. Fill in the text that goes on the card');
        const { quote, translation } = b;
        if (
          ![quote, translation].every((t) => t === undefined) &&
          ![quote, translation].every((t) => typeof t === 'string' && t)
        )
          error(f, '"quote" and "translation" are text and always go together');
        if (b.location !== undefined) checkLocation(b.location, (t) => error(f, t));
        return { ...b, ...when(b.when, f) };
      });
      for (const text of checkCards({ ...o, claims }, cadastreYear, storyYears)) error(f, text);
      return errors.length ? null : interpretPlace({ id, ...o, claims });
    })
    .filter(Boolean);
}
