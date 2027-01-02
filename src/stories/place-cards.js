// The cards of a building or place: its facts, stories and photos. Pure, without DOM.
import { yearRange, CERTAINTY } from './claims.js';
import { mainId, members, aboutItem, hasPicture } from '../places/links.js';
import { texts } from '../texts.js';
import { dateLabel, card, fromThoseYears, photosAt, claimCard, byYear } from './card.js';

const ABOUT_WORD = {
  start: texts.built,
  end: texts.demolished,
  change: texts.change,
  use: texts.use,
  shape: texts.appearance,
  feature: texts.feature,
  status: texts.condition,
  construction: texts.built,
};

/** The years from the map data, with their range if there is one. Null: nothing known. */
const mapDataRange = (year, range) => {
  const m = range ?? [year, year];
  return m.some(Number.isFinite) ? m : null;
};

/** Built or demolished, with every source that says otherwise. Also gives the sources that go with it. */
function yearsFact(claims, about, fromMapData) {
  const all = claims
    .filter((b) => b.about === about && b.when !== undefined)
    .sort((a, b) => CERTAINTY[b.certainty] - CERTAINTY[a.certainty]);
  const seen = new Set();
  const phrases = [];
  const asFirst = (m, circa) =>
    m.every(Number.isFinite) && m[0] !== m[1] ? texts.between(m[0], m[1]) : dateLabel(m, circa, about);
  for (const b of all) {
    const m = yearRange(b.when);
    if (seen.has(String(m))) continue;
    seen.add(String(m));
    phrases.push(phrases.length ? texts.otherSourceSays(dateLabel(m, b.circa, about)) : asFirst(m, b.circa));
  }
  const source = all.flatMap((b) => b.source);
  if (fromMapData && !seen.has(String(fromMapData))) {
    phrases.push(phrases.length ? texts.mapDataSays(dateLabel(fromMapData, false, about)) : asFirst(fromMapData));
    source.push('bag');
  }
  return { text: phrases.join(', '), source };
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
  const building = !place || place.kind === 'building';
  const built = yearsFact(claims, 'start', mapDataRange(mapData?.from, mapData?.fromRange));
  const demolished = yearsFact(claims, 'end', mapDataRange(mapData?.to, mapData?.toRange));
  const more = addresses.length - 3;
  // A line and an event are not built or demolished like a house
  const [startWord, endWord] = { line: [texts.inUseFrom, texts.until], event: [texts.year, texts.until] }[
    place?.kind
  ] ?? [texts.built, texts.demolished];
  const construction = claims.find((b) => b.about === 'construction'); // another year than the start
  const facts = [
    ...(construction ? [[texts.built, construction.short]] : []),
    [construction && startWord === texts.built ? texts.inUseFrom : startWord, built.text || texts.notKnown],
    ...(demolished.text || !(inBag && building) ? [[endWord, demolished.text || texts.notKnown]] : []), // no row for a building that still stands
    [texts.address, addresses.length ? texts.addressList(addresses.slice(0, 3), former, more) : texts.notKnown],
  ];
  const own = {
    id: `${id}:about`,
    item: id,
    about: true,
    year: null,
    dateLabel: name,
    short: building ? texts.aboutBuilding : texts.aboutPlace,
    heading: name,
    facts: building ? facts : facts.filter(([, text]) => text !== texts.notKnown),
    location: null,
    source: [
      ...new Set([
        ...[construction?.source ?? []].flat(),
        ...built.source,
        ...demolished.source,
        ...(addresses.length ? ['bag'] : []),
        ...(mapData?.blockSources ?? []),
      ]),
    ],
    // For a block the certainty is about the height. explanation: what you need to know about a model before you believe it
    text:
      place?.shape?.explanation ??
      (mapData?.blockSources && !place?.shape?.model ? texts.drawnAsBlock(mapData.certainty > 1) : undefined),
  };

  // A loose BAG number has no place, but does have photos
  const rows = (parts.length ? parts : [{ id }]).map((member) => ({
    member,
    ...aboutItem(member.id, { places, sources }),
  }));
  // A chosen photo (`photo`) from another year also gets its own card: that way the photos are in order
  const allEvents = rows.flatMap((r) => r.events);
  const otherYear = (b) =>
    allEvents.some((f) => f.kind === 'photo' && f.id === b.photo && !fromThoseYears(f, yearRange(b.when)));
  // Over all parts together: a photo on the card of one gets no card of its own at another
  const covered = new Set(
    rows.flatMap(({ member, events }) =>
      (member.claims ?? [])
        .filter((b) => !b.underHeading)
        .flatMap((b) => [...photosAt(b, events), otherYear(b) ? null : b.photo]),
    ),
  );
  const result = rows.flatMap(({ member, events, undated }) =>
    [...events, ...undated].flatMap((m) => {
      if (m.kind === 'claim') {
        const b = m.claim;
        if (b.underHeading) return []; // is on the card of the claim with that heading
        if (!m.range && member.shape?.model) return []; // the viewer shows those in a fold-out
        const memberBuilding = member.kind === 'building';
        const word =
          !memberBuilding && b.about === 'start'
            ? texts.start
            : !memberBuilding && b.about === 'end'
              ? texts.end
              : ABOUT_WORD[b.about];
        const short = b.about === 'construction' && !b.heading ? word : (b.short ?? b.heading ?? word); // without a heading the `short` of a construction year is the text at "Gebouwd"
        return [claimCard(member, b, events, sources, { short, heading: b.heading ?? short })];
      }
      const { url, title } = m.source ?? {};
      const image = hasPicture(m.source);
      if (m.kind !== 'photo' || covered.has(m.id) || !(image || url)) return [];
      const photoCard = card({
        id: `photo:${m.id}`,
        item: member.id,
        about: 'photo',
        m: m.range ?? null,
        circa: !!m.source.yearEstimate,
        short: image ? texts.photo : texts.photoAtSource,
        heading: title,
        text: '',
        source: m.id,
        certainty: m.shows[0].certainty,
        photo: image ? m.id : null,
        archive: image ? null : m.id,
      });
      return [m.source.yearEstimate ? { ...photoCard, period: texts.estimated(photoCard.period) } : photoCard];
    }),
  );
  // A photo that shows several parts appears once: at the first part, the main place first
  const seen = new Set();
  const once = result.sort(byYear).filter((k) => !seen.has(k.id) && seen.add(k.id));
  // Only photos that we show ourselves and whose year is certain come together
  const groups = new Map();
  for (const k of once) {
    const [from, to] = k.range ?? [];
    const together =
      k.id.startsWith('photo:') && k.photo && from !== undefined && from === to && !sources[k.photo].yearEstimate;
    const key = together ? `${k.item} ${from}` : k.id;
    if (groups.has(key)) groups.get(key).push(k);
    else groups.set(key, [k]);
  }
  const stories = [...groups.values()].map((group) => merge(group, sources, onTop));
  // At a place without a building and with only one story its own card says nothing extra
  return !building && !place.shape && stories.length === 1 ? stories : [own, ...stories];
}

/** The card of the place and the stories that matter: with a heading or a photo of their own. Without any, the whole row. */
export function mostImportant(row) {
  return row.some((k) => k.important) ? row.filter((k) => k.about === true || k.important) : row;
}
