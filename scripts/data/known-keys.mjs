// Every key that may become public; a key that is not listed here is refused.
import { LOCATION_FIELDS } from '../../src/places/links.js';
import { MODEL_KEYS } from './model-keys.mjs';

export const SOURCE_FIELDS = [
  'title',
  'kind',
  'creator',
  'publisher',
  'year',
  'url',
  'license',
  'attribution',
  'permission',
  'image',
  'remoteImage',
  'contributor',
  'note',
  'shows',
  'viewpoint',
  'yearEstimate',
  'versions',
];

// Unknown fields do not go out: a misspelled field would otherwise become public
export const PLACE_FIELDS = [
  'name',
  'kind',
  'locality',
  'location',
  'claims',
  'shape',
  'bag',
  'short',
  'mapOnly',
  'related',
  'extension',
  'partOf',
  'photo',
  'names',
  'icon',
];

export const CLAIM_FIELDS = [
  'about',
  'when',
  'text',
  'source',
  'certainty',
  'heading',
  'short',
  'circa',
  'photo',
  'location',
  'quote',
  'translation',
  'underHeading',
  'value',
];

// Every key that may be in a public YAML or in area.json. A new dimension in a model puts its key in model-keys.mjs.
export const KNOWN_KEYS = new Set([
  ...SOURCE_FIELDS,
  ...PLACE_FIELDS,
  ...LOCATION_FIELDS,
  ...CLAIM_FIELDS,
  'from',
  'to',
  'date',
  'what',
  'where',
  'detail',
  'earliest',
  'latest',
  'cadastreYear', // permission, shows, when, area
  'eyeHeight',
  'bearing',
  'pitch',
  'tilt',
  'roll',
  'focalLength',
  'center',
  'size',
  'provenance', // viewpoint
  'line',
  'annex', // extension
  'landscape',
  'code',
  'text',
  'officialName',
  'age',
  'years',
  'rationale',
  'page',
  'place', // stories, subsurface
  'small', // remoteImage
  ...MODEL_KEYS,
]);
