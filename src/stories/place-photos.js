// The photos of a place: all large ones, the one nearest a year and the one in the pin. Pure, without DOM.
import { photoRange, members, aboutItem, jumpYear, hasPicture } from '../places/links.js';

/** The photos of a place to show large, oldest first. A photo that a claim borrows counts too, and the photos of the parts. extra: photos that also take part as a detail. */
export function photosOf(item, data, extra = []) {
  const { places, sources } = data;
  const parts = members(item, places);
  const own = (parts.length ? parts.map((o) => o.id) : [item])
    .flatMap((id) => aboutItem(id, data).events)
    .filter((m) => m.kind === 'photo');
  // A borrowed photo that shows this item itself is already in `own`, with its `detail`
  const borrowed = parts
    .flatMap((o) => o.claims ?? [])
    .map((b) => b.photo)
    .flatMap((id) => {
      const source = sources[id];
      const m = source && photoRange(source);
      return m && !own.some((f) => f.id === id) ? [{ id, source, shows: [], jump: jumpYear('photo', m) }] : [];
    });
  const photos = [...own, ...borrowed].filter(
    (m) => hasPicture(m.source) && (extra.includes(m.id) || !m.shows.length || m.shows.some((t) => !t.detail)),
  );
  // A photo showing several parts comes in at every part
  return photos.filter((m, i) => photos.findIndex((f) => f.id === m.id) === i).sort((a, b) => a.jump - b.jump);
}

/** The source of the photo of a place closest to `year`, or null. At equal distance a photo with a viewpoint goes first, then the oldest. */
export function photoNearestYear(item, year, data) {
  return (
    photosOf(item, data).sort(
      (a, b) => Math.abs(a.jump - year) - Math.abs(b.jump - year) || !!b.source.viewpoint - !!a.source.viewpoint,
    )[0]?.id ?? null
  );
}

/** The source whose photo stands in the pin of a place, whatever year is chosen, or null: its own `photo`, else the first one. Never a source without image, and never a page of a manuscript. */
export function markerPhoto(place, data) {
  if (!place) return null;
  const published = (b) => hasPicture(b) && b.kind === 'photo';
  return [place.photo, ...photosOf(place.id, data).map((f) => f.id)].find((id) => published(data.sources[id])) ?? null;
}
