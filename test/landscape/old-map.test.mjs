// Tile sums and the choice of year of the old maps.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sharedYear,
  fetchOldMap,
  fetchTile,
  isTile,
  OLD_MAP_YEARS,
  oldMapYearFor,
  oldMapLabel,
  oldMapLevel,
  oldMapPieces,
  oldMapDateText,
  tilePosition,
  tilesFor,
  tileUrl,
} from '../../src/landscape/old-map.js';
import { Cell } from '../../src/view/cell.js';
import { TileView } from '../../src/view/tiles.js';

test('a known RD point falls in the known tile and pixel, row 0 lies in the north', () => {
  const p = tilePosition(146020, 375780, 11);
  assert.deepEqual([p.column, p.row], [75446, 75631]);
  assert.ok(p.px >= 0 && p.px < 256 && p.py >= 0 && p.py < 256);
  const north = tilePosition(146020, 375780 + 500, 11);
  assert.ok(north.row < p.row);
  assert.equal(north.column, p.column);
  assert.ok(tilePosition(146020, 375781, 11).py < p.py || tilePosition(146020, 375781, 11).row < p.row);
  assert.equal(tilePosition(-30515500, 31112400, 0).row, 0);
});

test('the tiles of a square join up and cover the whole image', () => {
  const tiles = tilesFor(146000, 375000, 900, 1024, 11);
  const left = Math.min(...tiles.map((t) => t.x));
  const top = Math.min(...tiles.map((t) => t.y));
  const right = Math.max(...tiles.map((t) => t.x + t.width));
  const bottom = Math.max(...tiles.map((t) => t.y + t.height));
  assert.ok(left <= 0 && top <= 0 && right >= 1024 && bottom >= 1024);
  // the northernmost row (smallest row number) is at the top of the canvas
  const first = tiles.reduce((a, b) => (a.row < b.row ? a : b));
  assert.equal(first.y, top);
  const [a, b] = [tiles[0], tiles.find((t) => t.row === tiles[0].row && t.column === tiles[0].column + 1)];
  assert.equal(a.x + a.width, b.x);
});

test('the map level follows the size of a pixel, between 9 and 11', () => {
  assert.equal(oldMapLevel(450 / 1024), 11);
  assert.equal(oldMapLevel(1800 / 1024), 11);
  assert.equal(oldMapLevel(3600 / 1024), 10);
  assert.equal(oldMapLevel(7200 / 1024), 9);
  assert.equal(oldMapLevel(100), 9);
});

test('between two maps the earlier one stays, up to the first the first one counts', () => {
  const years = [1850, 1901, 1937];
  assert.equal(oldMapYearFor(1832, 1832, undefined, years), 1850);
  assert.equal(oldMapYearFor(1849, 1832, undefined, years), 1850);
  assert.equal(oldMapYearFor(1850, 1832, undefined, years), 1850);
  assert.equal(oldMapYearFor(1936, 1832, undefined, years), 1901);
  assert.equal(oldMapYearFor(2026, 1832, undefined, years), 1937); // without mapFrom the old maps run on until now
  assert.equal(oldMapYearFor(1831, 1832, undefined, [1815]), null); // a reconstruction never gets an old map
});

test('the oldest map is called the map of around 1850 in every year up to 1881', () => {
  assert.equal(OLD_MAP_YEARS[0], 1864); // in the services of 1850, 1853 and 1863 the same map lies less well in place
  assert.deepEqual([oldMapDateText(1864), oldMapDateText(1881)], ['rond 1850', 1881]);
  for (const year of [1832, 1850, 1853, 1864, 1880])
    assert.equal(oldMapLabel(oldMapYearFor(year, 1832)), 'Kaart van rond 1850: Kadaster, Topotijdreis');
  assert.equal(oldMapLabel(oldMapYearFor(1881, 1832)), 'Nieuwste kaart in 1881: Kadaster, Topotijdreis');
  assert.equal(oldMapLabel(0), 'Oude kaart: Kadaster, Topotijdreis');
});

test('from mapFrom on it is the turn of the drawn map', () => {
  const years = [1850, 1901, 1937];
  assert.equal(oldMapYearFor(2015, 1832, 2016, years), 1937);
  assert.equal(oldMapYearFor(2016, 1832, 2016, years), null);
  assert.equal(oldMapYearFor(2026, 1832, 2016, years), null);
});

test('a year on screen only if all cells show that map', () => {
  assert.equal(sharedYear([1953, 1953]), 1953);
  assert.equal(sharedYear([1953, 1963]), 0); // an old map, but no year
  assert.equal(sharedYear([1953, null]), 0);
  assert.equal(sharedYear([null, null]), null);
  assert.equal(sharedYear([]), null);
});

test('a new request does not join an aborted request in the queue', async (t) => {
  const waiting = [];
  t.mock.method(
    globalThis,
    'fetch',
    () =>
      new Promise((ready) =>
        waiting.push(() => ready(new Response('x', { headers: { 'content-type': 'image/png' } }))),
      ),
  );
  const busy = Array.from({ length: 8 }, (_, i) => fetchTile(`https://x/${i}`)); // all places taken
  const aborted = new AbortController();
  const old = fetchTile('https://x/double', aborted.signal);
  old.catch(() => {});
  aborted.abort();
  const fresh = fetchTile('https://x/double', new AbortController().signal);
  const tick = () => new Promise((r) => setImmediate(r));
  for (let i = 0; i < 20; i++) {
    await tick();
    waiting.splice(0).forEach((f) => f());
  }
  await Promise.all(busy);
  assert.equal((await fresh).size, 1);
});

test('a forgotten old map frees texture and image, also when it arrives too late', async () => {
  globalThis.HTMLCanvasElement ??= class {}; // photoTexture looks at it, node does not know it
  const images = [];
  const makeImage = () => {
    const b = {
      width: 1,
      height: 1,
      closed: false,
      close() {
        this.closed = true;
      },
    };
    images.push(b);
    return b;
  };
  const fakeCell = Object.assign(Object.create(Cell.prototype), {
    oldMapUniforms: { uOldMapTexture: { value: 'empty' }, uHasOldMap: { value: 0 } },
  });
  const landscape = { oldMap: async () => makeImage() };
  await Cell.prototype.loadOldMap.call(fakeCell, landscape, 1953);
  assert.equal(fakeCell.shownOldMapYear, 1953);
  let disposed = false;
  fakeCell.oldMapTexture.addEventListener('dispose', () => {
    disposed = true;
  });
  Cell.prototype.forgetOldMap.call(fakeCell);
  assert.ok(disposed && images[0].closed);
  assert.deepEqual(
    [fakeCell.oldMapTexture, fakeCell.shownOldMapYear, fakeCell.oldMapUniforms.uHasOldMap.value],
    [null, null, 0],
  );
  assert.notEqual(fakeCell.oldMapUniforms.uOldMapTexture.value, 'empty'); // the shared empty texture, not the thrown away one
  const late = Cell.prototype.loadOldMap.call(fakeCell, landscape, 1963);
  Cell.prototype.forgetOldMap.call(fakeCell);
  await late;
  assert.ok(images[1].closed && !fakeCell.oldMapTexture);
});

test('newer years send their tiles without an image type, an error message in JSON is no tile', () => {
  const answer = (type, status = 200) => new Response('', { status, headers: { 'content-type': type } });
  assert.ok(isTile(answer('image/jpeg')));
  assert.ok(isTile(answer('application/octet-stream'))); // this is how 2023 comes
  assert.ok(!isTile(answer('application/json')));
  assert.ok(!isTile(answer('image/jpeg', 404)));
});

test('what is not in view frees its old map, of the same year too', () => {
  const fakeCell = () => ({
    requestedOldMapYear: 1953,
    disposed: false,
    forgetOldMap() {
      this.disposed = true;
    },
  });
  const [visible, outside] = [fakeCell(), fakeCell()];
  TileView.prototype.forgetOldMaps.call({ cells: () => [visible, outside] }, [visible]);
  assert.deepEqual([visible.disposed, outside.disposed], [false, true]);
});

test('a failed tile is asked one more time, and no more often', async (t) => {
  let count = 0;
  const good = () => new Response('x', { headers: { 'content-type': 'image/png' } });
  t.mock.method(globalThis, 'fetch', async () => (++count === 1 ? new Response('', { status: 503 }) : good()));
  assert.equal((await fetchTile('https://x/hapert')).size, 1);
  assert.equal(count, 2);
  count = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    count++;
    throw new Error('gone');
  });
  await assert.rejects(fetchTile('https://x/dalem'), /gone/);
  assert.equal(count, 2);
});

test('if a tile of a square fails, the other images are closed', async (t) => {
  const images = [];
  let first;
  t.mock.method(globalThis, 'fetch', async (url) => {
    first ??= url;
    if (url === first) throw new Error('gone');
    return new Response('x', { headers: { 'content-type': 'image/png' } });
  });
  globalThis.createImageBitmap = async () => {
    const b = {
      closed: false,
      close() {
        this.closed = true;
      },
    };
    images.push(b);
    return b;
  };
  t.after(() => {
    delete globalThis.createImageBitmap;
  });
  await assert.rejects(fetchOldMap(146000, 375000, 900, 1953), /gone/);
  await new Promise((r) => setTimeout(r, 50));
  assert.ok(images.length && images.every((b) => b.closed));
});

/** Drawn place of a real point: the bottom left corner of a piece. */
const drawnPlace = (x, y, year) => {
  const [p] = oldMapPieces(x, y, 100, year);
  return [p.x, p.y, p.size].map((v) => Math.round(v * 100) / 100);
};

test('the map of 1927 is shifted and scaled down per sheet, the later and the oldest years are not', () => {
  assert.deepEqual(drawnPlace(146500, 376600, 1927), [146513.4, 376593.2, 100.37]); // north sheet
  assert.deepEqual(drawnPlace(147100, 372800, 1927), [147112.0, 372778.0, 100.47]); // south sheet
  for (const year of [1864, 1963])
    assert.deepEqual(oldMapPieces(146500, 376600, 100, year), [
      { x: 146500, y: 376600, size: 100, from: 376600, to: 376700 },
    ]);
});

test('a square across the sheet edge falls into two pieces that join up exactly', () => {
  const [north, south] = oldMapPieces(146000, 374600, 900, 1917);
  assert.deepEqual([south.from, south.to, north.to], [374600, north.from, 375500]);
  const edge = north.from; // with the numbers of the north sheet this point lies exactly on 375000 on the drawn map
  assert.ok(Math.abs(edge - 25.5 + 0.004 * (edge - 375600) - 375000) < 1e-6);
});

test('a square across the sheet edge asks each part from its own sheet, without overlap or gap', async (t) => {
  const drawn = [];
  let box;
  let clip = null;
  t.mock.method(globalThis, 'fetch', async (url) => new Response(url, { headers: { 'content-type': 'image/png' } }));
  const oldCanvas = globalThis.OffscreenCanvas;
  globalThis.createImageBitmap = async (source) => ({ url: await source.text?.(), close() {} });
  globalThis.OffscreenCanvas = class {
    getContext() {
      return {
        save() {},
        beginPath() {},
        rect: (...v) => {
          box = v;
        },
        clip: () => {
          clip = box;
        },
        restore: () => {
          clip = null;
        },
        drawImage: (b, ...place) => drawn.push(`${clip} ${b.url} ${place}`),
      };
    }
  };
  t.after(() => {
    delete globalThis.createImageBitmap;
    globalThis.OffscreenCanvas = oldCanvas;
  });
  await fetchOldMap(146000, 374600, 900, 1917, 900);
  const level = oldMapLevel(1);
  const expected = oldMapPieces(146000, 374600, 900, 1917).flatMap((p) => {
    const [top, bottom] = [p.to, p.from].map((real) => Math.round(375500 - real)); // image row: one meter per pixel
    return tilesFor(p.x, p.y, p.size, 900, level)
      .filter((v) => v.y < bottom && v.y + v.height > top)
      .map(
        (v) =>
          `${[0, top, 900, bottom - top]} ${tileUrl(1917, level, v.row, v.column)} ${[v.x, v.y, v.width, v.height]}`,
      );
  });
  assert.deepEqual(drawn.sort(), expected.sort());
});
