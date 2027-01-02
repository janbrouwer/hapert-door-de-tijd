// Which photos and claims belong to one building or place, and the check of `shows`. Pure, for viewer, data script and tests.
import { yearRange, CERTAINTY } from '../stories/claims.js';
import { constructionText, demolitionText } from '../app/time.js';
import { texts } from '../texts.js';

export const BAG_NUMBER = /^\d{16}$/;

/** A BAG number that a place exists for refers to that place. */
export const resolveId = (what, places) => places.find((o) => o.bag === what)?.id ?? what;

/** The id of the main place of a part, otherwise that of the place itself. Unknown stays as it is. */
export function mainId(what, places) {
  const id = resolveId(what, places);
  return places.find((o) => o.id === id)?.partOf ?? id;
}

/** The main place and then its parts. Empty for an unknown id. */
export function members(what, places) {
  const id = mainId(what, places);
  return [...places.filter((o) => o.id === id), ...places.filter((o) => o.partOf === id)];
}

/** The name of a place in that year: from `names`, otherwise the usual name. */
export const nameIn = (place, year) =>
  place.names?.find(({ from = -Infinity, to = Infinity }) => from <= year && year <= to)?.name ?? place.name;

export const isRd = (point) =>
  Array.isArray(point) &&
  point.length === 2 &&
  point[0] > 0 &&
  point[0] < 300000 &&
  point[1] > 300000 &&
  point[1] < 630000;

/** Both directions: whom `id` names in `related` and who names it there. */
export function linkedPlaces(id, places) {
  const own = places.find((o) => o.id === id)?.related ?? [];
  return places.filter((o) => own.includes(o.id) || o.related?.includes(id));
}

/** The year an arrow jumps to: a start only when it certainly stands there, the rest as early as possible. */
export function jumpYear(about, [earliest, latest]) {
  const [first, other] = about === 'start' ? [latest, earliest] : [earliest, latest];
  return Number.isFinite(first) ? first : other;
}

export const stopYears = (events, from, now) =>
  [...new Set(events.map((m) => m.jump).filter((j) => j >= from && j <= now))].sort((a, b) => a - b);

/** The line under the timeline when you follow a building. The first that fits wins. */
export function followText(year, { events, stops, fromRange, toRange, inBag }) {
  if (Number.isFinite(fromRange[0]) && year < fromRange[0]) return texts.notBuiltYet;
  if (Number.isFinite(fromRange[1]) && year < fromRange[1]) return constructionText(fromRange);
  const demolition = toRange.find(Number.isFinite);
  if (demolition !== undefined && year >= demolition) {
    const text = demolitionText(toRange);
    return text[0].toUpperCase() + text.slice(1);
  }
  const estimated = (m) => !!m.source?.yearEstimate; // only a photo has a `source`
  if (stops.includes(year)) {
    const all = events.filter((m) => m.jump === year);
    const here = all.filter((m) => !estimated(m));
    const start = (m) => (m.claim?.about ?? m.about) === 'start';
    const counted = (n, text) => n && text(n);
    const kinds = [
      here.some(start) && texts.builtThisYear,
      counted(here.filter((m) => m.kind === 'photo').length, texts.photoCount),
      counted(here.filter((m) => ['claim', 'mapData'].includes(m.kind) && !start(m)).length, texts.mentionCount),
    ];
    const around = counted(all.length - here.length, texts.photoCount);
    return [here.length && texts.inThisYear(kinds.filter(Boolean).join(', ')), around && texts.aroundThisYear(around)]
      .filter(Boolean)
      .join('. ');
  }
  if (!stops.length) return texts.noMoments;
  const known = stops.filter((j) => events.some((m) => m.jump === j && !estimated(m))); // an estimate dates nothing
  if (!known.length) return texts.noDatedMoments;
  const after = known.findIndex((j) => j > year);
  if (after === 0) return texts.firstMoment(known[0]);
  if (after > 0) return texts.noNewMoment(known[after - 1], known[after]);
  return inBag ? texts.stillThere : texts.endUnknown;
}

const rangeOfDate = (year) => yearRange(typeof year === 'string' ? Number(year.slice(0, 4)) : year);
/** The range of the year of a photo, or of the estimated year. */
export const photoRange = (source) => rangeOfDate(source.year ?? source.yearEstimate?.year);

/** [author, separator, rest] around the linked rights: many attributions already end with the name of the licence. The wiki uses this. */
export function creditParts({ attribution = '', rights, license }, separator) {
  const [before, ...after] = attribution.split(rights);
  if (after.length) {
    const author = before.replace(/[\s,;.(]*$/, '');
    return [author, before.slice(author.length), after.join(rights)];
  }
  // A name such as "CC0" or "Public domain" at the end is the licence that the rights name next
  const author = attribution.replace(/, ([^,]+)$/, (end, name) =>
    license?.toLowerCase().startsWith(name.toLowerCase().replaceAll(' ', '-')) ? '' : end,
  );
  return [author, separator, ''];
}

/** A picture in the repository, or one that the visitor's browser loads from the publisher. */
export const hasPicture = (source) => !!(source?.image || source?.remoteImage);

/** The rights behind the short credit under a picture. Nothing for a remote one with unknown rights: the credit already says where it stands. */
export const creditRights = (source) =>
  source.remoteImage && source.license === 'unknown' ? undefined : source.rights;

export const isRemote = (address) => !!address?.startsWith('https://');

/** The addresses of the images of a source. */
export const imagesOf = (source) => {
  if (source?.remoteImage) return [source.remoteImage.url];
  return [source?.image ?? []].flat().map((name) => `./images/${encodeURIComponent(name)}`);
};

/** On a card in the row a photo is small: the thumbnail from pipeline/thumbnails.py, or the publisher's small picture. */
export const thumbnailFor = (source) =>
  source?.remoteImage?.small ?? imagesOf(source)[0]?.replace(/^\.\/images\//, './images/thumbnails/') ?? null;

/**
 * Everything about one place or BAG number. mapData = { from, to } from the BAG, for what own research does not say.
 * events: { kind: "claim", id, claim } | { kind: "photo", id, source, shows: [] } | { kind: "mapData", id: "bag", about },
 * each with range and jump. undated: the same without those two. A photo with `source.yearEstimate` is at its estimated year.
 */
export function aboutItem(what, { places, sources }, mapData) {
  const item = resolveId(what, places);
  const events = [];
  const undated = [];
  const add = (event, about, m) =>
    m ? events.push({ ...event, range: m, jump: jumpYear(about, m) }) : undated.push(event);
  const place = places.find((o) => o.id === item);
  const claims = place?.claims ?? [];
  for (const b of claims) add({ kind: 'claim', id: item, claim: b }, b.about, yearRange(b.when));
  for (const [about, year] of [
    ['start', mapData?.from],
    ['end', mapData?.to],
  ]) {
    if (Number.isFinite(year) && !claims.some((b) => b.about === about && b.when !== undefined))
      add({ kind: 'mapData', about, id: 'bag' }, about, [year, year]);
  }
  for (const [id, source] of Object.entries(sources)) {
    const shows =
      source.kind === 'photo' ? (source.shows ?? []).filter((t) => t.what && resolveId(t.what, places) === item) : [];
    if (shows.length) add({ kind: 'photo', id, source, shows }, 'photo', photoRange(source));
  }
  return { events: events.sort((a, b) => a.jump - b.jump), undated };
}

/** Photos that belong nowhere: no `shows.what`, in no place, claim or part, and not left empty on purpose with `shows: []`. */
export function unplacedPhotos(sources, places) {
  const used = new Set(
    places.flatMap((o) =>
      [
        o.photo,
        ...(o.claims ?? []).flatMap((b) => [b.source, b.photo]),
        ...Object.values(o.shape?.parts ?? {}).map((d) => d.source),
      ].flat(),
    ),
  );
  return Object.entries(sources).filter(
    ([id, b]) => b.kind === 'photo' && !used.has(id) && b.shows?.length !== 0 && !b.shows?.some((t) => t.what),
  );
}

const SHOWS_FIELDS = ['what', 'location', 'text', 'certainty', 'source', 'where', 'detail'];
export const LOCATION_FIELDS = ['description', 'rd', 'margin'];
const SHOWS_CERTAINTY = Object.keys(CERTAINTY).filter((z) => z !== 'reconstruction'); // an idea of our own is no observation
const isFraction = (n) => typeof n === 'number' && n >= 0 && n <= 1;

/** Checks a `location`: of `shows` or of a claim. */
export function checkLocation(location, report) {
  const { description, rd, margin: meters } = location ?? {};
  for (const field of Object.keys(location ?? {}))
    if (!LOCATION_FIELDS.includes(field)) report(`location: unknown field "${field}"`);
  if (!description) report('location: "description" is missing');
  if (rd !== undefined && !isRd(rd)) report('location: rd must be [x, y] in RD meters');
  if ((rd !== undefined || meters !== undefined) && !(typeof meters === 'number' && meters > 0))
    report('location: rd needs margin, in meters and above 0');
}

/** Checks `shows` of a source. places: [{ id, bag }], sources: where `source` may come from. Returns the errors. */
export function checkShows(source, { places, sources }) {
  const errors = [];
  if (source.shows === undefined) return errors;
  if (!Array.isArray(source.shows)) return ['"shows" must be a list'];
  if (!['photo', 'map'].includes(source.kind)) errors.push('"shows" is only possible for a photo or map');
  const seen = new Map(); // item -> whether every entry so far had a `where`
  source.shows.forEach((t, i) => {
    const report = (text) => errors.push(`shows ${i + 1}: ${text}`);
    if (!t || typeof t !== 'object') return report('is empty or not a block with fields');
    for (const field of Object.keys(t)) if (!SHOWS_FIELDS.includes(field)) report(`unknown field "${field}"`);
    if ((t.what === undefined) === (t.location === undefined)) report('fill in exactly one of "what" and "location"');
    if (t.what !== undefined) {
      if (!(typeof t.what === 'string' && (BAG_NUMBER.test(t.what) || places.some((o) => o.id === t.what))))
        report(`"what: ${t.what}" is not a place or a BAG number in quotes`);
      else {
        const item = resolveId(t.what, places);
        if (seen.has(item) && !(seen.get(item) && t.where))
          report(`"${t.what}" is listed twice, that is only allowed with "where" on both`);
        seen.set(item, !!t.where && seen.get(item) !== false);
      }
    }
    if (t.location !== undefined) checkLocation(t.location, report);
    if (t.detail !== undefined && !(t.detail === true && source.kind === 'photo' && t.what !== undefined))
      report('"detail" can only be true, on a photo and next to "what". Otherwise leave the field out');
    if (!t.text) report('"text" is missing');
    if (!SHOWS_CERTAINTY.includes(t.certainty))
      report(`certainty "${t.certainty}" is not possible here, choose from: ${SHOWS_CERTAINTY.join(', ')}`);
    for (const id of t.source === undefined ? [] : [t.source].flat())
      if (!sources[id]) report(`source "${id}" does not exist`);
    if (t.where !== undefined) {
      if (
        !(
          Array.isArray(t.where) &&
          t.where.length &&
          t.where.every((p) => Array.isArray(p) && p.length === 2 && p.every(isFraction))
        )
      )
        report('where is a list of points [x, y] with numbers from 0 to 1');
      if ([source.image ?? []].flat().length > 1) report('where is not possible for a source with more than one image');
    }
  });
  return errors;
}

/** Every public image has a thumbnail for its card in the row that still matches it, and the other way round. Returns [file name, error]. */
export function checkThumbnails(images, thumbnails, isCurrent = () => true) {
  const run = 'run: uv run pipeline/thumbnails.py';
  return [
    ...images.filter((f) => !thumbnails.includes(f)).map((f) => [f, `the thumbnail is missing, ${run}`]),
    ...images
      .filter((f) => thumbnails.includes(f) && !isCurrent(f))
      .map((f) => [f, `the image changed since the thumbnail was made, ${run}`]),
    ...thumbnails
      .filter((f) => !images.includes(f))
      .map((f) => [f, `there is no image left for this thumbnail, ${run}`]),
  ];
}
