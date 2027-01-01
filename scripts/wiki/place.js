// The wiki page of one place, and how a claim looks on every page.
import { CERTAINTY } from '../../src/stories/claims.js';
import {
  byYear,
  evidence,
  facts,
  html,
  jumpYear,
  linkList,
  list,
  mapLink,
  measure,
  mentionedBy,
  number,
  otherNames,
  page,
  placeLink,
  section,
  whenText,
} from './page.js';
import { photoOrCard } from './source.js';
import { texts } from './texts.js';

const UP = '../../';

function claimTitle({ kind }, { about, heading, short }) {
  const word = (kind !== 'building' && texts.claimTitlesNotBuilding[about]) || texts.claimTitles[about];
  return heading ?? (about === 'construction' ? word : (short ?? word));
}

export const claimBlock = (
  data,
  up,
  place,
  claim,
) => html`<article class="claim">${whenText(claim) && html`<p class="when">${whenText(claim)}</p>`}<h3>${claimTitle(place, claim)}</h3>
<p>${claim.text}</p>${claim.value && html`<p>${measure(claim.value, claim.value.property)}</p>`}${
  claim.location && html`<p>${texts.location}: ${claim.location.description}</p>`
}${
  claim.quote &&
  html`<details><summary>${texts.original}</summary><blockquote>${claim.quote}</blockquote>${
    claim.translation && html`<p>${texts.translation}</p><p>${claim.translation}</p>`
  }</details>`
}
${evidence(data, up, claim)}</article>
`;

/** The year the link into the viewer opens at. Before the land registry the viewer only knows the years of the stories. */
function viewerYear({ area, stories }, { start, claims }) {
  const year =
    jumpYear({ when: start, about: 'start' }) ??
    claims
      .map(jumpYear)
      .filter((y) => y !== undefined)
      .sort((a, b) => a - b)[0];
  return year === undefined || stories.some((s) => s.year === year) ? year : Math.max(year, area.cadastreYear);
}

/** Around, when every strongest claim that gives the year says so. */
function isCirca(when, about, claims) {
  const giving = claims.filter(
    (c) => c.about === about && c.when === when?.earliest && CERTAINTY[c.certainty] === when?.certainty,
  );
  return giving.length > 0 && giving.every((c) => c.circa);
}

const constructionOf = ({ claims }) => claims.find((c) => c.about === 'construction');

/** Start and end of a place, each with the key of its label in the texts. */
function periodsOf(place) {
  const [from, until] = { line: ['inUseFrom', 'until'], event: ['year', 'until'] }[place.kind] ?? [
    constructionOf(place) ? 'inUseFrom' : 'built',
    'demolished',
  ];
  return [
    { label: from, about: 'start', when: place.start },
    { label: until, about: 'end', when: place.end },
  ];
}

const yearFacts = (place) => [
  [texts.built, constructionOf(place)?.short],
  ...periodsOf(place).map(({ label, about, when }) => [
    texts[label],
    whenText({ when, about, circa: isCirca(when, about, place.claims) }),
  ]),
];

const contradictions = (place) =>
  periodsOf(place)
    .filter(({ when }) => when?.contradiction)
    .map(({ label, about }) => {
      const years = new Set(place.claims.filter((c) => c.about === about && c.when !== undefined).map(jumpYear));
      return html`<p>${years.size === 1 ? texts.otherDays[label]([...years][0]) : texts.contradictions[label]}</p>`;
    });

export function placePage(data, graph, place) {
  const { id, name, locality, location, claims, shape } = place;
  const photos = graph.edges
    .filter((e) => e.type === 'shows' && e.to === `place:${id}`)
    .map((e) => e.from.slice('source:'.length))
    .concat(claims.flatMap((c) => c.photo ?? []));
  const sorted = photos.sort(
    byYear((source) => jumpYear({ when: data.sources[source].year ?? data.sources[source].yearEstimate?.year })),
  );
  const partOf = data.places.find((p) => p.id === place.partOf);
  const block = (
    entry,
    title,
  ) => html`<article>${title && html`<h3>${title}</h3>`}<p>${entry.text}</p>${evidence(data, UP, entry)}</article>
`;
  const labelKey = (key) => (texts.properties[`${shape.model}.${key}`] ? `${shape.model}.${key}` : key); // some models give a size its own name
  const model = Object.values(shape?.parts ?? {}).map((part) => block(part));
  return page({
    title: name,
    up: UP,
    body: html`${facts([
      [texts.otherNames, place.names && otherNames(place).map((other, i) => html`${i > 0 && html`<br>`}${other}`)],
      [
        texts.location,
        [
          [locality, location?.description].filter(Boolean).join('. '),
          location?.margin && html`<br>${texts.locationMargin(number(location.margin))}`,
        ],
      ],
      ...yearFacts(place),
      [texts.partOf, partOf && placeLink(UP, partOf)],
    ])}${contradictions(place)}
${mapLink(UP, texts.placeOnMap, { place: id, year: viewerYear(data, place) })}${section(
  texts.claims,
  [...claims].sort(byYear(jumpYear)).map((claim) => claimBlock(data, UP, place, claim)),
)}${section(
  texts.photos,
  [...new Set([...list(place.photo), ...sorted])].map((source) => photoOrCard(data, UP, source)),
)}${section(
  texts.dimensions,
  Object.entries(shape?.dimensions ?? {}).map(([key, dimension]) =>
    block(dimension, measure(dimension, labelKey(key))),
  ),
)}${
  (shape?.explanation || model.length > 0) &&
  html`<section><details><summary>${texts.model}</summary>${shape.explanation && html`<p>${shape.explanation}</p>`}${model}</details></section>
`
}${section(texts.seeAlso, linkList(data.places.filter((p) => list(place.related).includes(p.id) || list(p.related).includes(id)).map((p) => placeLink(UP, p))))}${section(
  texts.mentionedBy,
  mentionedBy(data, graph, UP, `place:${id}`),
)}`,
  });
}
