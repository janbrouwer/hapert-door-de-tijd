// One card of the story line: its years, photo and texts. Pure, without DOM.
import { yearRange } from './claims.js';
import { hasPicture, jumpYear } from '../places/links.js';
import { yearText } from '../app/time.js';
import { texts } from '../texts.js';
import { jumpOf } from './name-claim.js';

/** A year that fits on a card of 144 px. */
function yearWord(year) {
  const text = yearText(year);
  if (text.endsWith(texts.yearsAgo)) return texts.prehistory;
  return text.endsWith(texts.beforeChrist) ? text.replace(`${texts.circa} `, '') : text;
}

export function dateLabel(m, circa, about) {
  if (!m) return texts.yearUnknown;
  const [v, l] = m;
  if (v === l) return circa ? texts.around(yearWord(v)) : yearWord(v);
  if (!Number.isFinite(v)) return texts.noLaterThan(yearWord(l));
  // A demolition without a latest year: saying only "from" would read as if it was gone by then
  if (!Number.isFinite(l)) return about === 'end' ? texts.orLater(yearWord(v)) : texts.from(yearWord(v));
  return texts.fromTo(yearWord(v), yearWord(l));
}

/** One year for the small card, the year the slider jumps to. Nothing without two years. seen: a photo from that year shows it. */
function oneYear(about, m, seen) {
  const [v, l] = m ?? [];
  if (!Number.isFinite(v) || !Number.isFinite(l) || v === l) return null;
  if (about === 'start') return texts.noLaterThan(yearWord(l));
  if (['end', 'change', 'photo'].includes(about)) return texts.orLater(yearWord(v)); // one event, date unknown
  return (seen ? texts.inYear : texts.from)(yearWord(v));
}

/** The large year at the top left. */
function headline(m, circa, about) {
  const [v, l] = m ?? [];
  if (!(v >= 1000 && Number.isFinite(l) && v !== l)) return dateLabel(m, circa, about);
  return Math.floor(v / 100) === Math.floor(l / 100) ? `${v}-${String(l).slice(-2)}` : `${v}-${l}`;
}

export function card({
  id,
  item,
  about,
  m,
  circa = false,
  short,
  heading,
  text,
  location = null,
  source,
  certainty = null,
  photo = null,
  archive = null,
  date = null,
  seen = false,
  important = false,
  mergedIds = [],
  subclaims = [],
}) {
  const exact = (t) => (date ? t.replace(`${texts.circa} `, '') : t); // with a full date the year is no approximation
  const period = exact(dateLabel(m, circa, about));
  return {
    id,
    item,
    year: m ? jumpYear(about, m) : null,
    range: m,
    circa,
    dateLabel: exact(oneYear(about, m, seen) ?? period),
    period,
    headline: exact(headline(m, circa, about)),
    short,
    heading,
    text,
    location,
    source: [source].flat(),
    certainty,
    photo,
    archive,
    date,
    important,
    mergedIds,
    subclaims,
  };
}

/** The photo of a card, also when we only have the link to its source. */
export const photoOf = (k) => k?.photo ?? k?.archive;

/** Can the photo be from the years of the claim? m: the range of the claim. */
export const fromThoseYears = (photo, m) => !!m && !!photo.range && photo.range[0] <= m[1] && photo.range[1] >= m[0];

/** The photos from the source of a claim that show this item and are from those years. An estimated year dates nothing. */
export function photosAt(claim, events) {
  const m = yearRange(claim.when);
  if (!m) return [];
  return [claim.source]
    .flat()
    .filter((id) =>
      events.some((f) => f.kind === 'photo' && !f.source.yearEstimate && f.id === id && fromThoseYears(f, m)),
    );
}

export function claimCard(place, claim, events, sources, titles) {
  const photos = photosAt(claim, events);
  const withImage = photos.filter((id) => hasPicture(sources[id]));
  const photo = withImage.find((id) => sources[id].viewpoint) ?? withImage[0] ?? null; // at a photo with a viewpoint you can go and stand
  const chosen = claim.photo ?? photo ?? photos.find((id) => sources[id].url) ?? null;
  const hasImage = hasPicture(sources[chosen]);
  const m = yearRange(claim.when);
  const seen = events.some(
    (f) => f.kind === 'photo' && photos.includes(f.id) && f.range[0] === m?.[0] && f.range[1] === m[0],
  );
  const cardId = (b) => `${place.id}:${place.claims.indexOf(b)}`;
  const subclaims = claim.heading
    ? place.claims.filter((b) => b.underHeading === claim.heading).sort((a, b) => jumpOf(a) - jumpOf(b) || 0)
    : [];
  return card({
    subclaims,
    mergedIds: subclaims.map(cardId),
    id: cardId(claim),
    item: place.id,
    about: claim.about,
    m,
    seen,
    circa: !!claim.circa,
    ...titles,
    text: claim.text,
    date: claim.date,
    location: claim.location ?? null,
    source: claim.source,
    certainty: claim.certainty,
    photo: hasImage ? chosen : null,
    archive: hasImage ? null : chosen,
    important: !!(claim.heading || claim.photo || photo),
  });
}

export const byYear = (a, b) => (a.year ?? Infinity) - (b.year ?? Infinity) || 0;

/** The card with this id, or the card it was merged into. */
export const findCard = (row, id) => row.find((k) => k.id === id || k.mergedIds?.includes(id));
