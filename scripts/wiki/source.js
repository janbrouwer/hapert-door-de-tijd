// The wiki page of one source, and how a photo or its source card looks on every page.
import {
  credit,
  evidence,
  facts,
  html,
  list,
  mentionedBy,
  page,
  placeLink,
  section,
  sourceLink,
  sourceYear,
} from './page.js';
import { texts } from './texts.js';

const UP = '../../';

const image = (up, file, title) =>
  html`<img src="${up}../images/${encodeURIComponent(file)}" alt="${title}" loading="lazy">`;
const remoteImage = ({ url }, title) =>
  html`<img src="${url}" alt="${title}" loading="lazy" referrerpolicy="no-referrer">`;
const pictures = (up, source) => {
  if (source.remoteImage) return [remoteImage(source.remoteImage, source.title)];
  return list(source.image).map((file) => image(up, file, source.title));
};
const originalLink = ({ url, kind, sharedUrl }) =>
  /^https?:\/\//.test(url ?? '') &&
  html`<p><a class="button" href="${url}">${sharedUrl ? texts.openSourceSite : kind === 'photo' ? texts.viewAtSource : texts.openAtSource}</a></p>`;
const rights = ({ rights: words, licenseUrl }) => (licenseUrl ? html`<a href="${licenseUrl}">${words}</a>` : words);

const viewpointText = ({ viewpoint: { certainty, margin } }) =>
  html`<p>${texts.photographer}: ${
    certainty === 'certain' ? texts.photographerCertain : texts.photographerEstimated
  }. ${texts.photographerMargin(Math.max(1, Math.round(margin)))}</p>`;

/** The photo with its credit, or a card with a link when there is no image. */
export function photoOrCard(data, up, id) {
  const source = data.sources[id];
  const [picture] = pictures(up, source);
  const title = html`<h3>${sourceLink(up, id, source)}</h3><p>${sourceYear(source) || texts.yearUnknown}</p>`;
  const viewpoint = source.viewpoint && viewpointText(source);
  return picture
    ? html`<figure>${picture}<figcaption>${title}<p>${credit(source, rights(source))}</p>${viewpoint}</figcaption></figure>
`
    : html`<div class="source-card">${title}<p>${source.publisher}</p>${source.kind === 'photo' && html`<p>${texts.photoElsewhere}</p>`}${viewpoint}${originalLink(source)}</div>
`;
}

export function sourcePage(data, graph, id) {
  const source = data.sources[id];
  const { title, kind, creator, publisher, attribution, shows = [], viewpoint, url, yearEstimate } = source;
  const images = pictures(UP, source);
  const placeOf = (what) => data.places.find((p) => what && (p.id === what || p.bag === what));
  const shown = shows.map((entry) => {
    const place = placeOf(entry.what);
    return html`<article>${place && html`<h3>${placeLink(UP, place)}</h3>`}<p>${entry.text}${/[.!?]$/.test(entry.text) ? '' : '.'}</p>${
      entry.location && html`<p>${texts.location}: ${entry.location.description}</p>`
    }${evidence(data, UP, entry)}</article>
`;
  });
  return page({
    title,
    up: UP,
    body: html`${facts([
      [texts.kind, texts.kinds[kind]],
      [texts.year, sourceYear(source)],
      [texts.creator, creator],
      [texts.publisher, publisher],
      [texts.attribution, attribution],
      [texts.rights, source.license === 'unknown' ? texts.rightsUnknown : rights(source)],
    ])}${yearEstimate && html`<p>${texts.yearEstimateReason(yearEstimate)}</p>`}${images.map(
      (picture) => html`<figure>${picture}</figure>
`,
    )}${kind === 'photo' && !images.length && url && html`<p>${texts.photoElsewhere}</p>`}${originalLink(source)}
${section(texts.shows, shown)}${viewpoint && section(texts.viewpoint, html`${viewpointText(source)}<p>${viewpoint.provenance}</p><p>${viewpoint.text}</p>`)}${section(
  texts.mentionedBy,
  mentionedBy(data, graph, UP, `source:${id}`),
)}`,
  });
}
