// What every wiki page shares: escaped HTML, the page around the content, links between pages, and dates in words.
import { readFileSync } from 'node:fs';
import { yearText } from '../../src/app/time.js';
import { creditParts, jumpYear as jumpYearOfRange } from '../../src/places/links.js';
import { yearRange } from '../../src/stories/claims.js';
import { texts } from './texts.js';

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

class Markup {
  constructor(text) {
    this.text = text;
  }
}

function render(value) {
  if (value instanceof Markup) return value.text;
  if (Array.isArray(value)) return value.map(render).join('');
  return value == null || value === false ? '' : String(value).replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

/** A template literal in which every value is escaped, unless it was made by this same function. */
export const html = (strings, ...values) => new Markup(String.raw({ raw: strings }, ...values.map(render)));

export const list = (value) => [value ?? []].flat();

// The icon is defined once, in the page of the viewer
const [ICON] = readFileSync(new URL('../../index.html', import.meta.url), 'utf8').match(/<link rel="icon"[^>]*>/);

// Links name index.html, because not every server looks for it in a folder
export const page = ({ title, up, body }) =>
  html`<!DOCTYPE html>
<html lang="nl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
${new Markup(ICON)}
<title>${title === texts.site ? title : `${title} - ${texts.site}`}</title>
<link rel="stylesheet" href="${up}wiki.css">
</head>
<body>
<header><p>${texts.site}</p><nav><a href="${up}../">${texts.toMap}</a><a href="${up}index.html">${texts.overview}</a><a href="${up}bronnen/index.html">${texts.sources}</a></nav></header>
<main>
<h1>${title}</h1>
${body}
</main>
</body>
</html>
`.text;

export const section = (title, content) =>
  list(content).length
    ? html`<section><h2>${title}</h2>${content}</section>
`
    : '';

export const linkList = (links) =>
  links.length ? html`<ul class="links">${links.map((link) => html`<li>${link}</li>`)}</ul>` : [];

/** Label and value per row; a row without a value is left out. */
export const facts = (
  rows,
) => html`<dl>${rows.filter(([, value]) => value).map(([label, value]) => html`<dt>${label}</dt><dd>${value}</dd>`)}</dl>
`;

export const placeLink = (up, { id, name }) => html`<a href="${up}plekken/${id}/index.html">${name}</a>`;
export const sourceLink = (up, id, { title }) => html`<a href="${up}bronnen/${id}/index.html">${title}</a>`;
export const storyLink = (data, up, story) =>
  html`<a href="${up}verhalen/${story.year}/index.html">${story.title}, ${storyYear(data, story)}</a>`;

export function mapLink(up, text, { place, year }) {
  const query = new URLSearchParams({ ...(place && { place }), ...(year !== undefined && { year }) });
  return html`<p><a class="button" href="${up}../?${query}">${text}</a></p>
`;
}

/** The certainty of a statement, and a link to every source it rests on. */
export const evidence = (data, up, { certainty, source }) =>
  html`<div class="evidence"><p>${texts.certainty}: ${texts.certaintyLevels[certainty]}</p>${list(source).map(
    (id) => html`<p>${texts.source}: ${sourceLink(up, id, data.sources[id])}</p>`,
  )}</div>`;

/** The attribution and the rights; many attributions already end with the name of the license. */
export function credit(source, shownRights) {
  const [maker, separator, after] = creditParts(source, '. ');
  return html`${maker}${separator}${shownRights}${after}`;
}

/** A link to every record that links to this one, each once. */
export function mentionedBy(data, graph, up, id) {
  const from = new Set(
    graph.edges
      .filter((e) => e.to === id && !['shows', 'about', 'related'].includes(e.type))
      .map((e) => e.from.replace(/^claim:(.*)#.*$/, 'place:$1')),
  );
  // The graph has no edge for a chosen photo, or for a source under a model or under what a photo shows
  const uses = (sources) => sources.flatMap(list).some((source) => `source:${source}` === id);
  const blocks = ({ shape }) => [shape?.parts, shape?.dimensions].flatMap((group) => Object.values(group ?? {}));
  return linkList([
    ...data.places
      .filter(
        (p) =>
          from.has(`place:${p.id}`) ||
          uses([p.photo, ...p.claims.map((c) => c.photo), ...blocks(p).map((b) => b.source)]),
      )
      .map((p) => placeLink(up, p)),
    ...data.stories.filter((s) => from.has(`story:${s.year}`)).map((s) => storyLink(data, up, s)),
    ...Object.entries(data.sources)
      .filter(([, { shows = [] }]) => uses(shows.map((entry) => entry.source)))
      .map(([other, source]) => sourceLink(up, other, source)),
  ]);
}

export const number = (value) => value.toLocaleString('nl-NL');

// A story of a place has no text of its own: the claims with a heading in its year tell it
export const storyClaims = ({ places }, { place, year }) =>
  (places.find((p) => p.id === place)?.claims ?? []).filter((claim) => claim.heading && jumpYear(claim) === year);

/** The year of a story; a claim with a full date makes it exact. */
export const storyYear = (data, story) =>
  storyClaims(data, story).some((claim) => claim.date)
    ? yearText(story.year).replace('circa ', '')
    : yearText(story.year);

/** A year, a month or a day, written as 1900, 1900-05 or 1900-05-31. */
function dateText(date) {
  if (/^\d{4}$/.test(date)) return yearText(Number(date));
  const day = date.length > 7;
  return new Date(`${day ? date : `${date}-01`}T12:00`).toLocaleDateString('nl-NL', {
    ...(day && { day: 'numeric' }),
    month: 'long',
    year: 'numeric',
  });
}

const LASTING = ['use', 'shape', 'feature', 'status', 'construction']; // lasts the whole period; anything else happened once, somewhere in it

export function whenText({ when, date, circa, about }) {
  if (date || typeof when === 'string') return dateText(date ?? when);
  if (when == null) return '';
  if (typeof when === 'number') return circa ? texts.around(yearText(when).replace('circa ', '')) : yearText(when);
  const { earliest, latest } = when;
  if (earliest == null && latest == null) return '';
  if (earliest == null) return texts.atLatest(yearText(latest));
  if (latest == null) return texts[about === 'end' ? 'orLater' : 'from'](yearText(earliest));
  if (earliest === latest) return whenText({ when: earliest, circa });
  const once = latest - earliest === 1 ? 'eitherYear' : 'between'; // no year lies between two in a row
  return texts[LASTING.includes(about) ? 'through' : once](yearText(earliest), yearText(latest));
}

/** Each name of a place in other years, with those years. */
export const otherNames = ({ names = [] }) =>
  names.map(
    ({ name, from, to }) =>
      `${name} (${[from && (to ? from : texts.from(from)), to && texts.upToAndIncluding(to)].filter(Boolean).join(' ')})`,
  );

export const sourceYear = ({ year, yearEstimate }) =>
  whenText({ when: year }) || (yearEstimate ? texts.yearEstimated(yearEstimate.year) : '');

/** The year the time slider of the viewer jumps to. A date counts by its year; undefined when nothing is known. */
export function jumpYear({ when, about }) {
  const range = yearRange(typeof when === 'string' ? parseInt(when, 10) : when);
  const year = range && jumpYearOfRange(about, range);
  return Number.isFinite(year) ? year : undefined;
}

export const byYear = (yearOf) => (a, b) => (yearOf(a) ?? Infinity) - (yearOf(b) ?? Infinity) || 0; // Infinity - Infinity is NaN

export function measure({ number: value, range, unit }, name) {
  const property = texts.properties[name] ?? texts.properties[name.split('.').at(-1)];
  const amount = (item) => (Array.isArray(item) ? `(${item.map(number).join('; ')})` : number(item));
  return [
    property && `${property}: `,
    `${list(value).map(amount).join('; ')} ${texts.units[unit]}`.trim(),
    range && ` (${texts.between(...range.map(number))})`,
  ]
    .filter(Boolean)
    .join('');
}
