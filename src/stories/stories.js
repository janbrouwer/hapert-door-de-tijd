// The cards of the story line, from the same data as the rest. Pure, without DOM, for viewer, data script and tests.
import { yearRange, CERTAINTY } from "./claims.js";
import { photoRange, mainId, members, aboutItem, jumpYear, resolveId } from "../places/links.js";
import { yearText } from "../app/time.js";
import { texts } from "../texts.js";

const HEADING_MAX = 40;
const SHORT_MAX = 20;
const ABOUT_WORD = { start: texts.built, end: texts.demolished, change: texts.change, use: texts.use, shape: texts.appearance, feature: texts.feature, status: texts.condition, construction: texts.built };

/** A year that fits on a card of 144 px. */
function yearWord(year) {
  const text = yearText(year);
  if (text.endsWith(texts.yearsAgo)) return texts.prehistory;
  return text.endsWith(texts.beforeChrist) ? text.replace(`${texts.circa} `, "") : text;
}

function dateLabel(m, circa, about) {
  if (!m) return texts.yearUnknown;
  const [v, l] = m;
  if (v === l) return circa ? texts.around(yearWord(v)) : yearWord(v);
  if (!Number.isFinite(v)) return texts.noLaterThan(yearWord(l));
  // A demolition without a latest year: saying only "from" would read as if it was gone by then
  if (!Number.isFinite(l)) return about === "end" ? texts.orLater(yearWord(v)) : texts.from(yearWord(v));
  return texts.fromTo(yearWord(v), yearWord(l));
}

/** One year for the small card, the year the slider jumps to. Nothing without two years. seen: a photo from that year shows it. */
function oneYear(about, m, seen) {
  const [v, l] = m ?? [];
  if (!Number.isFinite(v) || !Number.isFinite(l) || v === l) return null;
  if (about === "start") return texts.noLaterThan(yearWord(l));
  if (["end", "change", "photo"].includes(about)) return texts.orLater(yearWord(v)); // one event, date unknown
  return (seen ? texts.inYear : texts.from)(yearWord(v));
}

/** The large year at the top left. */
function headline(m, circa, about) {
  const [v, l] = m ?? [];
  if (!(v >= 1000 && Number.isFinite(l) && v !== l)) return dateLabel(m, circa, about);
  return Math.floor(v / 100) === Math.floor(l / 100) ? `${v}-${String(l).slice(-2)}` : `${v}-${l}`;
}

function card({ id, item, about, m, circa = false, short, heading, text, location = null, source, certainty = null, photo = null, archive = null, date = null, seen = false, important = false, mergedIds = [], subclaims = [] }) {
  const exact = (t) => (date ? t.replace(`${texts.circa} `, "") : t); // with a full date the year is no approximation
  const period = exact(dateLabel(m, circa, about));
  return { id, item, year: m ? jumpYear(about, m) : null, range: m, circa, dateLabel: exact(oneYear(about, m, seen) ?? period), period, headline: exact(headline(m, circa, about)), short, heading, text, location, source: [source].flat(), certainty, photo, archive, date, important, mergedIds, subclaims };
}

/** The photo of a card, also when we only have the link to its source. */
export const photoOf = (k) => k?.photo ?? k?.archive;

/** Can the photo be from the years of the claim? m: the range of the claim. */
const fromThoseYears = (photo, m) => !!m && !!photo.range && photo.range[0] <= m[1] && photo.range[1] >= m[0];

/** The photos from the source of a claim that show this item and are from those years. An estimated year dates nothing. */
function photosAt(claim, events) {
  const m = yearRange(claim.when);
  if (!m) return [];
  return [claim.source].flat().filter((id) => events.some((f) => f.kind === "photo" && !f.source.yearEstimate && f.id === id && fromThoseYears(f, m)));
}

function claimCard(place, claim, events, sources, titles) {
  const photos = photosAt(claim, events);
  const withImage = photos.filter((id) => sources[id].image);
  const photo = withImage.find((id) => sources[id].viewpoint) ?? withImage[0] ?? null; // at a photo with a viewpoint you can go and stand
  const chosen = claim.photo ?? photo ?? photos.find((id) => sources[id].url) ?? null;
  const hasImage = !!sources[chosen]?.image;
  const m = yearRange(claim.when);
  const seen = events.some((f) => f.kind === "photo" && photos.includes(f.id) && f.range[0] === m?.[0] && f.range[1] === m[0]);
  const cardId = (b) => `${place.id}:${place.claims.indexOf(b)}`;
  const subclaims = claim.heading ? place.claims.filter((b) => b.underHeading === claim.heading).sort((a, b) => jumpOf(a) - jumpOf(b) || 0) : [];
  return card({
    subclaims, mergedIds: subclaims.map(cardId),
    id: cardId(claim), item: place.id, about: claim.about, m, seen, circa: !!claim.circa,
    ...titles, text: claim.text, date: claim.date, location: claim.location ?? null, source: claim.source, certainty: claim.certainty,
    photo: hasImage ? chosen : null, archive: hasImage ? null : chosen,
    important: !!(claim.heading || claim.photo || photo),
  });
}

const byYear = (a, b) => (a.year ?? Infinity) - (b.year ?? Infinity) || 0;

/** Where the slider jumps to. Without a year last. */
const jumpOf = (b) => (yearRange(b.when) ? jumpYear(b.about, yearRange(b.when)) : Infinity);

/** Which claim the card with the name belongs to when none has a heading: the first with a year. */
function nameClaim(claims) {
  return [...claims].sort((a, b) => jumpOf(a) - jumpOf(b) || 0)[0];
}

/** The card with this id, or the card it was merged into. */
export const findCard = (row, id) => row.find((k) => k.id === id || k.mergedIds?.includes(id));

/** The cards of the general row, by year. Without a year last. mapOnly: counts for the label of the place, but is not in the row. */
export function cards({ places, sources, stories }) {
  // A story with a place has no card of its own: the claim with a heading of that place tells it
  const result = stories.filter((m) => !m.place).map((m) => {
    const story = card({ id: `story:${m.year}`, item: null, about: "story", m: [m.year, m.year], short: m.title, heading: m.title, text: m.text, source: m.source });
    return { ...story, headline: m.title };
  });
  for (const place of places) {
    const photos = aboutItem(place.id, { places, sources }).events;
    const make = (b, short, heading) => ({ ...claimCard(place, b, photos, sources, { short, heading }), mapOnly: !!place.mapOnly });
    const withHeading = (place.claims ?? []).filter((b) => b.heading);
    result.push(...withHeading.map((b) => make(b, b.short ?? b.heading, b.heading)));
    if (withHeading.length) continue;
    const first = nameClaim(place.claims ?? []);
    if (first) result.push(make(first, place.short ?? place.name, place.name));
  }
  return result.sort(byYear);
}

/** The years from the map data, with their range if there is one. Null: nothing known. */
const mapDataRange = (year, range) => { const m = range ?? [year, year]; return m.some(Number.isFinite) ? m : null; };

/** Built or demolished, with every source that says otherwise. Also gives the sources that go with it. */
function yearsFact(claims, about, fromMapData) {
  const all = claims.filter((b) => b.about === about && b.when !== undefined)
    .sort((a, b) => CERTAINTY[b.certainty] - CERTAINTY[a.certainty]);
  const seen = new Set();
  const phrases = [];
  const asFirst = (m, circa) => (m.every(Number.isFinite) && m[0] !== m[1] ? texts.between(m[0], m[1]) : dateLabel(m, circa, about));
  for (const b of all) {
    const m = yearRange(b.when);
    if (seen.has(String(m))) continue;
    seen.add(String(m));
    phrases.push(phrases.length ? texts.otherSourceSays(dateLabel(m, b.circa, about)) : asFirst(m, b.circa));
  }
  const source = all.flatMap((b) => b.source);
  if (fromMapData && !seen.has(String(fromMapData))) {
    phrases.push(phrases.length ? texts.mapDataSays(dateLabel(fromMapData, false, about)) : asFirst(fromMapData));
    source.push("bag");
  }
  return { text: phrases.join(", "), source };
}

/** The addresses to show: the current ones, and only without those the withdrawn ones (`former`). */
export function selectAddresses(all = []) {
  const current = all.filter((a) => !a.withdrawn);
  return current.length ? { addresses: current, former: false } : { addresses: all, former: all.length > 0 };
}

/** Makes one card of photos of the same place from the same year. The card with id `onTop` lies on top, otherwise a photo with a viewpoint. */
function merge(group, sources, onTop) {
  if (group.length === 1) return group[0];
  const first = group.find((k) => k.id === onTop) ?? group.find((k) => sources[k.photo].viewpoint) ?? group[0];
  const title = texts.photoCount(group.length);
  return { ...first, short: title, heading: title, mergedIds: group.filter((k) => k !== first).map((k) => k.id) };
}

/** The cards of a building or place: first the building itself, then claims and photos by year, also those of the parts. If a place without a building has only one story, that is the only card.
 * item: place or BAG number. The rest of the options is about the main place. */
export function placeCards(item, { places, sources }, { name, mapData, addresses = [], former = false, inBag, onTop }) {
  const id = mainId(item, places);
  const parts = members(id, places);
  const place = parts[0];
  const claims = place?.claims ?? [];
  const building = !place || place.kind === "building";
  const built = yearsFact(claims, "start", mapDataRange(mapData?.from, mapData?.fromRange));
  const demolished = yearsFact(claims, "end", mapDataRange(mapData?.to, mapData?.toRange));
  const more = addresses.length - 3;
  // A line and an event are not built or demolished like a house
  const [startWord, endWord] = { line: [texts.inUseFrom, texts.until], event: [texts.year, texts.until] }[place?.kind] ?? [texts.built, texts.demolished];
  const construction = claims.find((b) => b.about === "construction"); // another year than the start
  const facts = [
    ...(construction ? [[texts.built, construction.short]] : []),
    [construction && startWord === texts.built ? texts.inUseFrom : startWord, built.text || texts.notKnown],
    ...(demolished.text || !(inBag && building) ? [[endWord, demolished.text || texts.notKnown]] : []), // no row for a building that still stands
    [texts.address, addresses.length ? texts.addressList(addresses.slice(0, 3), former, more) : texts.notKnown],
  ];
  const own = {
    id: `${id}:about`, item: id, about: true, year: null, dateLabel: name, short: building ? texts.aboutBuilding : texts.aboutPlace, heading: name,
    facts: building ? facts : facts.filter(([, text]) => text !== texts.notKnown),
    location: null, source: [...new Set([...[construction?.source ?? []].flat(), ...built.source, ...demolished.source, ...(addresses.length ? ["bag"] : []), ...(mapData?.blockSources ?? [])])],
    // For a block the certainty is about the height. explanation: what you need to know about a model before you believe it
    text: place?.shape?.explanation ?? (mapData?.blockSources && !place?.shape?.model ? texts.drawnAsBlock(mapData.certainty > 1) : undefined),
  };

  // A loose BAG number has no place, but does have photos
  const rows = (parts.length ? parts : [{ id }]).map((member) => ({ member, ...aboutItem(member.id, { places, sources }) }));
  // A chosen photo (`photo`) from another year also gets its own card: that way the photos are in order
  const allEvents = rows.flatMap((r) => r.events);
  const otherYear = (b) => allEvents.some((f) => f.kind === "photo" && f.id === b.photo && !fromThoseYears(f, yearRange(b.when)));
  // Over all parts together: a photo on the card of one gets no card of its own at another
  const covered = new Set(rows.flatMap(({ member, events }) => (member.claims ?? []).filter((b) => !b.underHeading).flatMap((b) => [...photosAt(b, events), otherYear(b) ? null : b.photo])));
  const result = rows.flatMap(({ member, events, undated }) => [...events, ...undated].flatMap((m) => {
    if (m.kind === "claim") {
      const b = m.claim;
      if (b.underHeading) return []; // is on the card of the claim with that heading
      if (!m.range && member.shape?.model) return []; // the viewer shows those in a fold-out
      const memberBuilding = member.kind === "building";
      const word = !memberBuilding && b.about === "start" ? texts.start : !memberBuilding && b.about === "end" ? texts.end : ABOUT_WORD[b.about];
      const short = b.about === "construction" && !b.heading ? word : b.short ?? b.heading ?? word; // without a heading the `short` of a construction year is the text at "Gebouwd"
      return [claimCard(member, b, events, sources, { short, heading: b.heading ?? short })];
    }
    const { image, url, title } = m.source ?? {};
    if (m.kind !== "photo" || covered.has(m.id) || !(image || url)) return [];
    const photoCard = card({
      id: `photo:${m.id}`, item: member.id, about: "photo", m: m.range ?? null, circa: !!m.source.yearEstimate, short: image ? texts.photo : texts.photoAtSource, heading: title,
      text: "", source: m.id, certainty: m.shows[0].certainty,
      photo: image ? m.id : null, archive: image ? null : m.id,
    });
    return [m.source.yearEstimate ? { ...photoCard, period: texts.estimated(photoCard.period) } : photoCard];
  }));
  // A photo that shows several parts appears once: at the first part, the main place first
  const seen = new Set();
  const once = result.sort(byYear).filter((k) => !seen.has(k.id) && seen.add(k.id));
  // Only photos that we show ourselves and whose year is certain come together
  const groups = new Map();
  for (const k of once) {
    const [from, to] = k.range ?? [];
    const together = k.id.startsWith("photo:") && k.photo && from !== undefined && from === to && !sources[k.photo].yearEstimate;
    const key = together ? `${k.item} ${from}` : k.id;
    if (groups.has(key)) groups.get(key).push(k); else groups.set(key, [k]);
  }
  const stories = [...groups.values()].map((group) => merge(group, sources, onTop));
  // At a place without a building and with only one story its own card says nothing extra
  return !building && !place.shape && stories.length === 1 ? stories : [own, ...stories];
}

/** The card of the place and the stories that matter: with a heading or a photo of their own. Without any, the whole row. */
export function mostImportant(row) {
  return row.some((k) => k.important) ? row.filter((k) => k.about === true || k.important) : row;
}

/** The photos of a place to show large, oldest first. A photo that a claim borrows counts too, and the photos of the parts. extra: photos that also take part as a detail. */
export function photosOf(item, data, extra = []) {
  const { places, sources } = data;
  const parts = members(item, places);
  const own = (parts.length ? parts.map((o) => o.id) : [item]).flatMap((id) => aboutItem(id, data).events).filter((m) => m.kind === "photo");
  // A borrowed photo that shows this item itself is already in `own`, with its `detail`
  const borrowed = parts.flatMap((o) => o.claims ?? []).map((b) => b.photo).flatMap((id) => {
    const source = sources[id]; const m = source && photoRange(source);
    return m && !own.some((f) => f.id === id) ? [{ id, source, shows: [], jump: jumpYear("photo", m) }] : [];
  });
  const photos = [...own, ...borrowed].filter((m) => m.source.image && (extra.includes(m.id) || !m.shows.length || m.shows.some((t) => !t.detail)));
  // A photo showing several parts comes in at every part
  return photos.filter((m, i) => photos.findIndex((f) => f.id === m.id) === i).sort((a, b) => a.jump - b.jump);
}

/** The source of the photo of a place closest to `year`, or null. At equal distance a photo with a viewpoint goes first, then the oldest. */
export function photoNearestYear(item, year, data) {
  return photosOf(item, data).sort((a, b) => Math.abs(a.jump - year) - Math.abs(b.jump - year) || !!b.source.viewpoint - !!a.source.viewpoint)[0]?.id ?? null;
}

/** The source whose photo stands in the pin of a place, whatever year is chosen, or null: its own `photo`, else the first one. Never a withheld image, and never a page of a manuscript. */
export function markerPhoto(place, data) {
  if (!place) return null;
  const published = (b) => !!b?.image && b.kind === "photo" && !b.imageWithheld;
  return [place.photo, ...photosOf(place.id, data).map((f) => f.id)].find((id) => published(data.sources[id])) ?? null;
}

/** Outside these years the slider gets lighter. Only when the sources agree. */
export function lifespan(place, mapData) {
  if (!place) return { from: Number.isFinite(mapData?.from) ? mapData.from : -Infinity, to: mapData?.toRange?.[1] ?? mapData?.to ?? Infinity };
  const { start, end } = place;
  if (!start || start.contradiction || !Number.isFinite(start.earliest)) return { from: -Infinity, to: Infinity };
  return { from: start.earliest, to: end && !end.contradiction ? end.latest ?? Infinity : Infinity }; // open is null in data.json
}

/** The card with a year that is closest to `year` on the slider, or null. positionOf: year -> position on the slider. */
export function nearestCard(row, year, positionOf) {
  const distance = (k) => Math.abs(positionOf(k.year) - positionOf(year));
  return row.filter((k) => k.year !== null).reduce((a, b) => (a && distance(a) <= distance(b) ? a : b), null);
}

/**
 * In which years a place existed: [{ from, to, fromRange?, toRange?, instant? }]. Empty when we do not know.
 * The argument is the building or point on the map. For a building in 3D the years in which it is drawn count.
 */
export function periods({ faces, from, to, fromRange, toRange, place }) {
  // Without a known start year the viewer draws the building from 1832. That is no fact, so it does not go on the label
  if (faces) return [{ from: fromRange?.some(Number.isFinite) === false ? -Infinity : from, to, fromRange, toRange }];
  const { kind, start, end, claims = [] } = place ?? {};
  const first = yearRange(start); const last = yearRange(end);
  if (kind === "event" && first) return [{ from: first[0], to: first[1], instant: true }];
  if (start || end) return [{ from: first?.[0] ?? -Infinity, to: last?.[1] ?? Infinity, fromRange: first, toRange: last }];
  return claims.filter((b) => b.about === "use").map((b) => yearRange(b.when)).filter(Boolean).map(([v, l]) => ({ from: v, to: l }));
}

/** The text on the label when a place does not exist in `year`: the years in which it did. Empty when it does exist then, or when we do not know. positionOf: year -> position on the slider. */
export function whenPresent(times, year, positionOf) {
  if (!times.length || times.some((p) => year >= p.from && year <= p.to)) return "";
  const distance = ([j]) => Math.abs(positionOf(j) - positionOf(year));
  const ends = times.flatMap((p) => [[p.from, p], [p.to, p]]).filter(([j]) => Number.isFinite(j));
  const [j, p] = ends.reduce((a, b) => (distance(b) < distance(a) ? b : a));
  if (p.instant) return yearText(j);
  // One estimated year on the label: the middle between the earliest and the latest possible year. The story card shows both years
  const years = ([v, l]) => {
    if (!Number.isFinite(v) || !Number.isFinite(l)) return "";
    if (v === l) return yearText(v);
    const middle = yearText(Math.floor((v + l) / 2));
    return middle.startsWith(texts.circa) ? middle : texts.approximately(middle);
  };
  const start = p.fromRange ?? [p.from, p.from]; const end = p.toRange ?? [p.to, p.to];
  const from = years(start);
  let to = years(end);
  if (!to && Number.isFinite(end[0])) to = texts.orLater(yearText(end[0]));
  if (!to && Number.isFinite(end[1])) to = texts.noLaterThan(yearText(end[1]));
  if (to) return !from ? texts.untilYear(to) : from === to ? from : texts.fromTo(from, to);
  if (from) return texts.from(from);
  if (Number.isFinite(start[1])) return texts.alreadyThereIn(yearText(start[1]));
  return Number.isFinite(start[0]) ? texts.cameInOrLater(yearText(start[0])) : "";
}

/** Checks heading, short, circa and underHeading of a place. Returns the errors. Before the cadastre the slider only stops at the stories. */
export function checkCards(place, cadastreYear, storyYears = []) {
  const errors = [];
  if (![undefined, true].includes(place.mapOnly)) errors.push('"mapOnly" can only be true. Otherwise leave the field out');
  const unreachable = (b) => { const m = yearRange(b.when); const year = m && jumpYear(b.about, m); return m && year < cadastreYear && !storyYears.includes(year); };
  const checkText = (block, field, max) => {
    const t = block[field];
    if (t === undefined) return;
    if (typeof t !== "string" || !t) errors.push(`"${field}" must be text`);
    else if (t.length > max) errors.push(`${field} "${t}" is ${t.length} characters, at most ${max}`);
  };
  checkText(place, "short", SHORT_MAX);
  const claims = place.claims ?? [];
  for (const b of claims) {
    checkText(b, "heading", HEADING_MAX);
    checkText(b, "short", b.about === "construction" && !b.heading ? HEADING_MAX : SHORT_MAX); // without a heading a construction year does not go on a small card
    if (b.circa !== undefined && !(b.circa === true && typeof b.when === "number" && !b.date)) errors.push('"circa: true" is only possible for an exact year');
    if (b.underHeading !== undefined) {
      if (claims.filter((a) => a.heading === b.underHeading).length !== 1) errors.push(`"underHeading" says "${b.underHeading}", but that must be the "heading" of one other claim of the same place. Check that this heading exists, is literally the same and occurs only once`);
      const unused = ["heading", "short", "photo", "circa", "location", "quote", "translation"].filter((field) => b[field] !== undefined).map((field) => `"${field}"`);
      if (unused.length) errors.push(`This claim is under "${b.underHeading}". Remove ${[unused.slice(0, -1).join(", "), unused.at(-1)].filter(Boolean).join(" and ")}, because ${unused.length > 1 ? "they are" : "it is"} not shown then`);
    }
    if (b.heading === undefined) continue;
    if (b.short === undefined && String(b.heading).length > SHORT_MAX) errors.push(`heading "${b.heading}" is longer than ${SHORT_MAX} characters, give a "short" too`);
    if (unreachable(b)) errors.push(`heading "${b.heading}" can, before the cadastre (${cadastreYear}), only be in the year of a story`);
  }
  if (claims.length && !claims.some((b) => b.heading)) {
    if (place.short === undefined && place.name?.length > SHORT_MAX) errors.push(`the name is longer than ${SHORT_MAX} characters, give a "short"`);
    if (unreachable(nameClaim(claims))) errors.push(`the name card of "${place.name}" can, before the cadastre (${cadastreYear}), only be in the year of a story`);
  }
  return errors;
}

/** The card that belongs to the photo: its own card at the place, otherwise the one that borrows it, first in the general row (item null). Null: no card. */
export function cardForPhoto(id, general, data) {
  const what = data.sources[id]?.shows?.find((t) => t.what)?.what;
  const item = what && resolveId(what, data.places);
  const row = item ? placeCards(item, data, { name: "" }) : [];
  // The id of the photo itself, also when its card was merged into another: that photo then comes on top
  if (findCard(row, `photo:${id}`)) return { item, card: `photo:${id}` };
  const loose = general.find((k) => photoOf(k) === id);
  if (loose) return { item: null, card: loose.id };
  const borrowed = row.find((k) => photoOf(k) === id);
  return borrowed ? { item, card: borrowed.id } : null;
}
