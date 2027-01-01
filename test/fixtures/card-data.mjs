// The made-up places, sources and stories that the card tests share.
import { interpretPlace } from '../../src/stories/claims.js';

export const BAG = '9999000000000001';
export const b = (about, when, extra) => ({
  about,
  when,
  text: `${about} ${JSON.stringify(when)}`,
  source: 'book',
  certainty: 'probable',
  ...extra,
});
export const places = [
  {
    id: 'mill',
    name: 'Proefmolen',
    kind: 'building',
    bag: BAG,
    claims: [
      b(
        'start',
        { earliest: 1892, latest: 1898 },
        { source: 'f1990', heading: 'De molen wordt gebouwd', short: 'Molen gebouwd' },
      ),
      b('status', { earliest: 1967, latest: 1970 }, { source: ['f1967', 'f1970'], heading: 'De molen in verval' }),
      b('feature', undefined),
    ],
  },
  {
    id: 'swan',
    name: 'Proefcafé',
    kind: 'building',
    claims: [b('start', 1892), b('start', { earliest: 1900, latest: 1910 }, { certainty: 'possible' })],
  },
  {
    id: 'house',
    name: 'Proefhuis',
    kind: 'building',
    shape: { model: 'mansion' },
    claims: [b('feature', undefined), b('end', { earliest: 1962 }), b('start', 1925, { circa: true })],
  },
  { id: 'accident', name: 'Proefongeluk', kind: 'event', claims: [b('start', 1922, { source: 'portrait' })] },
  { id: 'field', name: 'Proefakker', kind: 'area', claims: [b('feature', undefined)] },
].map(interpretPlace);
export const photo = (year, extra) => ({
  kind: 'photo',
  title: `Foto ${year}`,
  year,
  url: 'https://voorbeeld.nl',
  shows: [{ what: 'mill', certainty: 'certain' }],
  ...extra,
});
export const sources = {
  book: { kind: 'book' },
  f1967: photo(1967),
  f1970: photo(1970, { image: 'mill.webp' }),
  f1990: photo(1990),
  portrait: { kind: 'photo', year: 1922, image: 'portrait.webp' }, // without shows: belongs to no building
};
export const stories = [
  { year: -800000, title: 'Rivieren', text: 't', source: 'book' },
  { year: -1500, title: 'Bronstijd', text: 't', source: ['book'] },
];
export const data = { places, sources };

// A house with a barn and a gate as parts
export const shown = (...ids) => ids.map((what) => ({ what, text: 'staat erop', certainty: 'certain' }));
export const parts = [
  {
    id: 'house',
    name: 'Proefhuis',
    kind: 'building',
    bag: BAG,
    claims: [b('start', 1854), b('end', 1962)],
  },
  {
    id: 'barn',
    name: 'Proefschuur',
    kind: 'building',
    partOf: 'house',
    shape: { model: 'barn' },
    claims: [b('start', 1900), b('end', 1950), b('feature', undefined)],
  },
  { id: 'gate', name: 'Proefpoort', kind: 'findspot', partOf: 'house', claims: [b('start', 2026)] },
].map(interpretPlace);
export const partSources = {
  book: { kind: 'book' },
  both: photo(1930, { image: 'both.webp', shows: shown('house', 'barn') }),
  inside: photo(1940, { image: 'inside.webp', shows: shown('barn') }),
  foto2026: photo(2026, { image: 'gate.webp', shows: shown('gate') }),
};
