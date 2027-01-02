// Old topographic maps of the Kadaster (Topotijdreis), straight from the open tile service of Esri Nederland.
// One service per year, in RD, tiles of 256 pixels with row 0 in the north. Which years show something new here is worked out by yarn old-maps.
import found from './old-maps.json' with { type: 'json' };
import { fetchUrl } from './aerial-photo.js';
import { texts } from '../texts.js';

export const OLD_MAP_YEARS = found.years;
export const OLD_MAP_LEVELS = [9, 10, 11]; // together one map series (up to 1:6000), coarser levels show another map
export const ORIGIN = [-30515500, 31112400]; // top left
export const TILE_SIZE = 256;
export const resolution = (level) => 3251.206502413005 / 2 ** level; // meters per pixel

export const tileUrl = (year, level, row, column) =>
  `https://tiles.arcgis.com/tiles/nSZVuSZjHpEZZbRo/arcgis/rest/services/Historische_tijdreis_${year}/MapServer/tile/${level}/${row}/${column}`;

/** In which tile does an RD point lie, and on which pixel in it? */
export function tilePosition(x, y, level) {
  const u = (x - ORIGIN[0]) / resolution(level);
  const v = (ORIGIN[1] - y) / resolution(level);
  const [column, row] = [Math.floor(u / TILE_SIZE), Math.floor(v / TILE_SIZE)];
  return { column, row, px: u - column * TILE_SIZE, py: v - row * TILE_SIZE };
}

/** The tiles for a square of size meters from (x, y) bottom left, and where they land on a canvas of pixels wide. */
export function tilesFor(x, y, size, pixels, level) {
  const one = tilePosition(x, y + size, level);
  const other = tilePosition(x + size, y, level);
  const meter = TILE_SIZE * resolution(level);
  const scale = pixels / size;
  // whole pixels, otherwise seams stay between the tiles
  const left = (column) => Math.round((ORIGIN[0] + column * meter - x) * scale);
  const top = (row) => Math.round((y + size - (ORIGIN[1] - row * meter)) * scale);
  const result = [];
  for (let row = one.row; row <= other.row; row++)
    for (let column = one.column; column <= other.column; column++) {
      result.push({
        row,
        column,
        x: left(column),
        y: top(row),
        width: left(column + 1) - left(column),
        height: top(row + 1) - top(row),
      });
    }
  return result;
}

/** The map level that fits the asked meters per pixel best. */
export const oldMapLevel = (meter) =>
  Math.max(OLD_MAP_LEVELS[0], Math.min(OLD_MAP_LEVELS.at(-1), Math.round(Math.log2(resolution(0) / meter))));

/**
 * Year of the old map that belongs to a chosen year: the last up to and including that year, and before the first map the first.
 * Null when the drawn map is up: in a reconstruction and from `from` on (mapFrom in meta.json).
 */
export const oldMapYearFor = (year, cadastreYear, from = Infinity, years = OLD_MAP_YEARS) =>
  year < cadastreYear || year >= from ? null : (years.filter((j) => j <= year).pop() ?? years[0] ?? null);

/** Of the map years that the cells in view show: that one year, 0 if they differ or one is missing, null if there is no old map. */
export const sharedYear = (years) => (!years.some(Boolean) ? null : years.every((j) => j === years[0]) ? years[0] : 0);

/** The oldest map comes from the service of 1864, but is from around 1850. See docs/architecture-landscape.md. */
export const oldMapDateText = (oldMapYear) => (oldMapYear === OLD_MAP_YEARS[0] ? texts.around(1850) : oldMapYear);

/** Without a map year the text only names an old map and the source. */
export const oldMapLabel = (oldMapYear) =>
  texts.oldMapSource(
    oldMapYear === OLD_MAP_YEARS[0]
      ? texts.mapOf(oldMapDateText(oldMapYear))
      : oldMapYear
        ? texts.newestMapIn(oldMapYear)
        : texts.oldMap,
  );

// Since 2022 the service calls its tiles application/octet-stream. If it is no image after all, createImageBitmap fails
export const isTile = (response) =>
  response.ok && /^(image\/|application\/octet-stream)/.test(response.headers.get('content-type') ?? '');

// Neighbouring cells ask for the same tiles at once: a running request is shared.
// No more than PARALLEL requests: the browser refuses hundreds at once.
const pending = new Map();
const queue = [];
const PARALLEL = 8;
let busy = 0;
function runNext() {
  while (busy < PARALLEL && queue.length) {
    const { url, signal, resolve, reject } = queue.shift();
    if (signal?.aborted) {
      pending.delete(url);
      reject(signal.reason);
      continue;
    } // no longer needed
    busy++;
    const once = async () => {
      const response = await fetchUrl(url, undefined, 'hapert-old-maps', 600, isTile);
      if (!isTile(response)) throw new Error(texts.oldMapMissing(response.status));
      return response.blob();
    };
    once()
      .catch(once)
      .then(resolve, reject)
      .finally(() => {
        busy--;
        pending.delete(url);
        runNext();
      });
  }
}
/** first: to the front of the queue, for the coarse images. */
export function fetchTile(url, signal, first) {
  let request = pending.get(url);
  if (request)
    request.signal = signal; // the last asker counts: an aborted predecessor does not drag it along
  else {
    request = { url, signal };
    request.promise = new Promise((resolve, reject) =>
      queue[first ? 'unshift' : 'push'](Object.assign(request, { resolve, reject })),
    );
    pending.set(url, request);
    queueMicrotask(runNext);
  }
  return request.promise;
}

// How the map of a year was drawn: per sheet [east, north, scale], the north sheet first. See docs/architecture-landscape.md.
const NORTH_1949 = [5.9, -11.6, 0.0033];
const SOUTH_1953 = [5.6, -0.2, 0];
const SHEETS_1917 = [
  [1.4, -25.5, 0.004],
  [-1.1, -22.9, 0.0043],
];
const SHEETS_1927 = [
  [9.7, -10.5, 0.0037],
  [7.3, -17.3, 0.0047],
];
const DEVIATION = {
  1901: [
    [-1, -14.7, 0.0042],
    [-4, -18.7, 0.0039],
  ],
  1917: SHEETS_1917,
  1921: SHEETS_1917,
  1927: SHEETS_1927,
  1929: SHEETS_1927,
  1931: SHEETS_1927,
  1949: [NORTH_1949, [1, -11.9, 0.0053]],
  1952: [NORTH_1949, SOUTH_1953],
  1953: [[1.4, 5.2, 0], SOUTH_1953],
};
const CENTERS = [
  [145500, 375600],
  [146100, 373800],
]; // the point around which the scale holds
const SHEET_EDGE = 375000; // on the drawn map

/** Which pieces of the drawn map make up a square at its real place? Per piece: the square on the drawn map, and from which to which real y it holds. */
export function oldMapPieces(x, y, size, year) {
  const sheets = DEVIATION[year];
  if (!sheets) return [{ x, y, size, from: y, to: y + size }];
  const [[, north, scale]] = sheets;
  const edge = (SHEET_EDGE - north + scale * CENTERS[0][1]) / (1 + scale);
  return sheets
    .map(([east, north, scale], i) => ({
      x: x + east + scale * (x - CENTERS[i][0]),
      y: y + north + scale * (y - CENTERS[i][1]),
      size: size * (1 + scale),
      from: i ? y : Math.max(y, edge),
      to: i ? Math.min(y + size, edge) : y + size,
    }))
    .filter((p) => p.to > p.from);
}

/** Glues the tiles of a square (in RD) into one image, with south on top just like the aerial photo. */
export async function fetchOldMap(x, y, size, year, pixels = 1024, signal) {
  const level = oldMapLevel(size / pixels);
  const rowOf = (real) => Math.round(((y + size - real) * pixels) / size); // both pieces use the same image row, so no seam appears
  const pieces = oldMapPieces(x, y, size, year);
  const tiles = pieces.flatMap((p) => {
    const [top, bottom] = [rowOf(p.to), rowOf(p.from)];
    return tilesFor(p.x, p.y, p.size, pixels, level)
      .filter((t) => t.y < bottom && t.y + t.height > top)
      .map((t) => ({ ...t, top, bottom }));
  });
  const requests = tiles.map(async (t) =>
    createImageBitmap(await fetchTile(tileUrl(year, level, t.row, t.column), signal, pixels <= 128)),
  ); // only the coarse image goes first
  let images;
  try {
    images = await Promise.all(requests);
    signal?.throwIfAborted();
  } catch (e) {
    for (const request of requests)
      request.then(
        (b) => b.close(),
        () => {},
      ); // what is ready or still gets ready is closed
    throw e;
  }
  const canvas = new OffscreenCanvas(pixels, pixels);
  const c = canvas.getContext('2d');
  c.imageSmoothingQuality = 'high';
  tiles.forEach((t, i) => {
    if (pieces.length > 1) {
      c.save();
      c.beginPath();
      c.rect(0, t.top, pixels, t.bottom - t.top);
      c.clip();
    }
    c.drawImage(images[i], t.x, t.y, t.width, t.height);
    images[i].close();
    if (pieces.length > 1) c.restore();
  });
  return createImageBitmap(canvas, { imageOrientation: 'flipY' });
}
