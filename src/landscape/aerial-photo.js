// Aerial photos of Beeldmateriaal Nederland, straight from the open service of PDOK.
// Before 2016 there are no open years: then the photos of 2016 lie on the roofs and, if you want, on the terrain.
import { texts } from '../texts.js';

const SERVICE = 'https://service.pdok.nl/hwh/luchtfotorgb/wms/v1_0';
export const PHOTO_YEARS = [2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026];
const layer = (year) => `${year}_${year >= 2021 ? 'orthoHR' : 'ortho25'}`;

/** Newest photo year that is not after the chosen year, or null. */
export const photoYear = (year) => PHOTO_YEARS.filter((j) => j <= year).pop() ?? null;

const FIRST = PHOTO_YEARS[0];
const FADED = 1990; // back to here the oldest photo still glimmers through on the terrain
const DURATION = FIRST - 1 - FADED; // over this many years the photo fades, also a choice of your own
/** The photo shown for a chosen year, or null in a reconstruction from before the cadastre. */
export const photoYearFor = (year, cadastreYear) => (year < cadastreYear ? null : (photoYear(year) ?? FIRST));
const fade = (year, full, empty = FADED) => Math.max(0, Math.min(1, (year - empty) / (full - empty)));
/** The Now tab is only possible where another time is on the map on the left: from the cadastre to the first photo. */
export const canCompareNow = (year, cadastreYear) => year >= cadastreYear && year < FIRST;
/** How strong the photo lies on the terrain, from 0 to 1: at full strength from the year `full`, then fading over as many years as by default. */
export const terrainStrength = (year, full = FIRST - 1) => fade(year, full, full - DURATION);
/** How gray the photo on the terrain is, from 0 to 1: the color disappears twice as fast as the photo itself. */
export const photoGrayness = (year) => Math.min(1, 2 * (1 - terrainStrength(year)));
/** How strong the relief lies on photo and old map, from 0 to 1: full from the year of the height survey. */
export const reliefStrength = (year, heightYear) => fade(year, heightYear);
/**
 * How strong the photo lies, from 0 (map) to 1: shown on the terrain, roofs on the roofs.
 * mix is the wish of the user; manual: the year before the first photo in which they chose it, or null.
 * A choice of your own holds exactly in that year and fades further back.
 */
export function photoMix(year, cadastreYear, mix, manual) {
  if (year < cadastreYear) return { shown: 0, roofs: 0 };
  return { shown: mix * terrainStrength(year, manual ?? FIRST - 1), roofs: mix };
}
/** Empty if the photo can be seen nowhere. */
export function photoLabel(year, shown, roofs) {
  if (!shown && !roofs) return '';
  if (year >= FIRST) return texts.aerialPhotoOf(photoYear(year));
  return shown ? texts.laterAerialPhoto(FIRST, year) : texts.roofPhoto(FIRST);
}
/** A cell asks for its photo this fraction wider on every side: roofs sometimes stick out over the edge. */
export const PHOTO_MARGIN = 1 / 16;

/** How many pixels the photo of a cell needs. size: width of the cell in meters, perPixel: meters per screen pixel. Stretching by a quarter does not show. The old map has margin 0. */
export const photoSize = (size, perPixel, margin = PHOTO_MARGIN) =>
  [256, 512].find((pixels) => (size * (1 + 2 * margin)) / perPixel <= pixels * 1.25) ?? 1024;

/** Size of a pixel in meters in the source: 8 cm from 2021, 25 cm before. */
const sourceResolution = (year) => (year >= 2021 ? 0.08 : 0.25);
const SERVICE_PIXELS = 2500; // the service gives no more in one go
const MAX_PIXELS = 3200;
const SHARP_ENOUGH = 0.15; // more than one request only if one is not sharp enough
const GRID = 32; // on a grid you more often ask for the same photo

/**
 * Which sharp photo fits the visible ground? box = [x0, y0, x1, y1], screen and cell = meters per pixel.
 * Null if the photo of the cell is already sharp enough.
 */
export function detailRequest(box, screen, cell, year) {
  const [x, y] = [0, 1].map((i) => Math.floor((box[i] - GRID / 2) / GRID) * GRID);
  const [width, height] = [x, y].map((v, i) => Math.ceil((box[i + 2] + GRID / 2) / GRID) * GRID - v);
  const side = Math.max(width, height);
  const res = Math.max(
    sourceResolution(year),
    screen,
    Math.min(side / SERVICE_PIXELS, SHARP_ENOUGH),
    side / MAX_PIXELS,
  );
  return res < cell * 0.8 ? { x, y, width, height, res, year } : null;
}

/** Is the photo already there (or on its way) good enough for what you see now? */
export const covers = (has, [x0, y0, x1, y1], wanted) =>
  !!has &&
  !!wanted &&
  has.year === wanted.year &&
  has.res <= wanted.res * 1.35 &&
  has.x <= x0 &&
  has.y <= y0 &&
  has.x + has.width >= x1 &&
  has.y + has.height >= y1;

/** size and pixels: a number for a square, or [width, height]. */
export function photoUrl(origin, x, y, size, year, pixels = 1024) {
  const [X, Y] = [origin[0] + x, origin[1] + y];
  const [width, height = width] = [size].flat();
  const [pixelWidth, pixelHeight = pixelWidth] = [pixels].flat();
  const query = new URLSearchParams({
    SERVICE: 'WMS',
    VERSION: '1.3.0',
    REQUEST: 'GetMap',
    LAYERS: layer(year),
    STYLES: '',
    FORMAT: 'image/jpeg',
    CRS: 'EPSG:28992',
    BBOX: [X, Y, X + width, Y + height].join(','),
    WIDTH: pixelWidth,
    HEIGHT: pixelHeight,
  });
  return `${SERVICE}?${query}`;
}

// The service does not say how long a photo stays valid. So the browser keeps them itself, the oldest go out
const KEPT = 300; // the sharp photos of the cells and the coarse ones that preceded them
const isImage = (response) => response.ok && !!response.headers.get('content-type')?.startsWith('image/');
export async function fetchUrl(url, signal, name = 'hapert-aerial-photos', kept = KEPT, good = isImage) {
  const cache = await globalThis.caches?.open(name).catch(() => null);
  const old = await cache?.match(url).catch(() => null);
  if (old) return old;
  const response = await fetch(url, { signal });
  if (cache && good(response))
    cache
      .put(url, response.clone())
      .then(async () => {
        const all = await cache.keys();
        await Promise.all(all.slice(0, -kept).map((k) => cache.delete(k)));
      })
      .catch(() => {});
  return response;
}

async function fetchPart(origin, x, y, size, year, pixels, signal) {
  const response = await fetchUrl(photoUrl(origin, x, y, size, year, pixels), signal);
  if (!isImage(response)) throw new Error(texts.aerialPhotoMissing(year));
  return createImageBitmap(await response.blob(), { imageOrientation: 'flipY' });
}

/** Like fetchPart, but glues several requests together when the service does not give it in one go. */
export async function fetchPhoto(origin, x, y, size, year, pixels = 1024, signal) {
  const [width, height = width] = [size].flat();
  const [pixelWidth, pixelHeight = pixelWidth] = [pixels].flat();
  const [columns, rows] = [pixelWidth, pixelHeight].map((p) => Math.ceil(p / SERVICE_PIXELS));
  if (columns * rows === 1) return fetchPart(origin, x, y, size, year, pixels, signal);
  const [partWidth, partHeight] = [Math.round(pixelWidth / columns), Math.round(pixelHeight / rows)];
  const canvas = new OffscreenCanvas(partWidth * columns, partHeight * rows);
  const c = canvas.getContext('2d');
  await Promise.all(
    Array.from({ length: columns * rows }, async (_, k) => {
      const [i, j] = [k % columns, Math.floor(k / columns)];
      const part = await fetchPart(
        origin,
        x + (i * width) / columns,
        y + (j * height) / rows,
        [width / columns, height / rows],
        year,
        [partWidth, partHeight],
        signal,
      );
      c.drawImage(part, i * partWidth, j * partHeight);
      part.close(); // the parts are already upside down, so south on top
    }),
  );
  return createImageBitmap(canvas);
}
