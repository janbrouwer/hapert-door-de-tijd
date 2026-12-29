// First a coarse image of aerial photo and old map, then the sharp one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { demoLandscape } from '../../src/landscape/demo.js';
import { fetchOldMap, fetchTile, oldMapLevel, tileUrl, tilesFor } from '../../src/landscape/old-map.js';
import { Cell, sharedUniforms } from '../../src/view/material.js';
import { PHOTO_WAIT, TileView } from '../../src/view/tiles.js';

globalThis.HTMLCanvasElement ??= class {}; // photoTexture looks at it, node does not know it

const tick = () => new Promise((r) => setImmediate(r));
const image = (name) => ({ name, width: 1, height: 1, closed: false, close() { this.closed = true; } });
/** A service that only answers when the test says so. */
function service() {
  const requests = [];
  const ask = (size, year, pixels) => new Promise((ready, failed) => requests.push({ size, year, pixels: pixels ?? 1024, ready: () => { const b = Object.assign(image(`${year}-${pixels ?? 1024}`), { width: pixels ?? 1024, height: pixels ?? 1024 }); ready(b); return b; }, failed }));
  return { requests, landscape: { meta: {}, photo: (x, y, size, year, pixels) => ask(size, year, pixels), oldMap: (x, y, size, year, signal, pixels) => ask(size, year, pixels) } };
}
const makeCell = (size = 400) => Object.assign(Object.create(Cell.prototype), { x0: 0, y0: 0, size, photoUniforms: { uPhotoTexture: {}, uHasPhoto: {} }, oldMapUniforms: { uOldMapTexture: {}, uHasOldMap: {} } });
const onScreen = (c) => c.photoUniforms.uPhotoTexture.value?.image.name;
const oldMapOnScreen = (c) => c.oldMapUniforms.uOldMapTexture.value?.image.name;
const pixels = (requests) => requests.map((v) => `${v.year}-${v.pixels}`);

test('aerial photo: a cell without a photo asks coarse and sharp at once, sharp replaces coarse', async () => {
  const { requests, landscape } = service(); const c = makeCell(); const ready = c.photo(landscape, 2020); await tick();
  assert.deepEqual(pixels(requests), ['2020-128', '2020-1024']);
  const coarse = requests[0].ready(); await tick(); assert.equal(onScreen(c), '2020-128');
  requests[1].ready(); await ready; assert.equal(onScreen(c), '2020-1024'); assert.ok(coarse.closed);
});

test('aerial photo: a coarse image that comes after the sharp one is closed', async () => {
  const { requests, landscape } = service(); const c = makeCell(); const ready = c.photo(landscape, 2020); await tick();
  requests[1].ready(); await ready; const coarse = requests[0].ready(); await tick();
  assert.equal(onScreen(c), '2020-1024'); assert.ok(coarse.closed);
});

test('aerial photo: a coarse image of a year no longer asked for does not get on screen', async () => {
  const { requests, landscape } = service(); const c = makeCell(); c.photo(landscape, 2020); await tick(); c.photo(landscape, 2021).catch(() => {}); await tick();
  const old = requests[0].ready(); await tick();
  assert.ok(old.closed && !c.photoTexture);
});

test('aerial photo: another year keeps the old photo until the sharp one is there', async () => {
  const { requests, landscape } = service(); const c = makeCell(); const first = c.photo(landscape, 2020); await tick(); requests[1].ready(); await first;
  c.photo(landscape, 2021); await tick();
  assert.deepEqual(pixels(requests.slice(2)), ['2021-1024']); assert.equal(onScreen(c), '2020-1024');
});

test('aerial photo: a failed coarse image says nothing, a failed sharp one does', async () => {
  const { requests, landscape } = service(); const c = makeCell(); const ready = c.photo(landscape, 2020); await tick();
  requests[0].failed(new Error('coarse')); requests[1].failed(new Error('sharp'));
  await assert.rejects(ready, /sharp/);
});

test('aerial photo: for the coarse in between step only the coarse image, the sharp one follows if the cell stays', async () => {
  const { requests, landscape } = service(); const c = makeCell(); await c.photo(landscape, 2020, true);
  assert.deepEqual(pixels(requests), ['2020-128']);
  requests[0].ready(); await tick(); assert.equal(onScreen(c), '2020-128');
  const ready = c.photo(landscape, 2020); await tick();
  assert.deepEqual(pixels(requests), ['2020-128', '2020-1024']);
  requests[1].ready(); await ready; assert.equal(onScreen(c), '2020-1024');
});

test('aerial photo: if 256 is enough, no coarse image comes first, not for the coarse in between step either', async () => {
  const { requests, landscape } = service(); const c = makeCell(); const ready = c.photo(landscape, 2020, true, 256); await tick();
  assert.deepEqual(pixels(requests), ['2020-256']);
  requests[0].ready(); await ready; await c.photo(landscape, 2020, false, 256);
  assert.deepEqual(pixels(requests), ['2020-256']); assert.equal(onScreen(c), '2020-256');
});

test('aerial photo: zooming in asks a bigger one and keeps the small one until it is there, zooming out asks nothing', async () => {
  const { requests, landscape } = service(); const c = makeCell(); const first = c.photo(landscape, 2020, false, 256); await tick(); requests[0].ready(); await first;
  const bigger = c.photo(landscape, 2020, false, 1024); await tick();
  assert.deepEqual(pixels(requests), ['2020-256', '2020-1024']); assert.equal(onScreen(c), '2020-256');
  requests[1].ready(); await bigger; await c.photo(landscape, 2020, false, 512);
  assert.equal(requests.length, 2); assert.equal(onScreen(c), '2020-1024');
});

test('aerial photo: a smaller one that comes after the bigger one is closed', async () => {
  const { requests, landscape } = service(); const c = makeCell(); const small = c.photo(landscape, 2020, false, 512); await tick(); const large = c.photo(landscape, 2020, false, 1024); await tick();
  assert.deepEqual(pixels(requests), ['2020-128', '2020-512', '2020-1024']);
  requests[2].ready(); await large; const late = requests[1].ready(); await small;
  assert.equal(onScreen(c), '2020-1024'); assert.ok(late.closed);
});

test('aerial photo: if the bigger one fails, the small one stays and it is asked again later', async () => {
  const { requests, landscape } = service(); const c = makeCell(); const first = c.photo(landscape, 2020, false, 256); await tick(); requests[0].ready(); await first;
  const bigger = c.photo(landscape, 2020, false, 1024); await tick(); requests[1].failed(new Error('gone')); await bigger;
  assert.equal(onScreen(c), '2020-256');
  c.photo(landscape, 2020, false, 1024); await tick(); assert.equal(requests.length, 3);
});

test('aerial photo: after another year a cell out of view gets the coarse image of that year', async () => {
  const { requests, landscape } = service(); const c = makeCell(); const first = c.photo(landscape, 2020); await tick(); requests[1].ready(); await first;
  await c.photo(landscape, 2021, true); requests[2].ready(); await tick();
  assert.deepEqual(pixels(requests.slice(2)), ['2021-128']); assert.equal(onScreen(c), '2021-128');
  c.photo(landscape, 2020, true); await tick(); requests[3].ready(); await tick(); assert.equal(onScreen(c), '2020-128'); // and back
});

test('aerial photo: after another year only what is in view asks for the sharp photo', () => {
  const [front, back] = [{}, {}]; const requested = [];
  const tileView = { landscape: { meta: {} }, clearDetail() {}, cells: () => [front, back], inView: () => [front], loadPhoto: (c, coarseOnly) => requested.push([c, coarseOnly]), loadRelief() {} };
  TileView.prototype.setPhoto.call(tileView, 2021);
  assert.equal(requested[0][0], front); assert.deepEqual(requested.map((g) => g[1]), [false, true]);
});

test('old map: sharp replaces coarse, and the year is right for coarse too', async () => {
  const { requests, landscape } = service(); const c = makeCell(); const ready = c.loadOldMap(landscape, 1953); await tick();
  assert.deepEqual(pixels(requests), ['1953-128', '1953-1024']);
  const coarse = requests[0].ready(); await tick(); assert.equal(oldMapOnScreen(c), '1953-128'); assert.equal(c.shownOldMapYear, 1953);
  requests[1].ready(); await ready; assert.equal(oldMapOnScreen(c), '1953-1024'); assert.ok(coarse.closed);
  c.loadOldMap(landscape, 1963); c.loadOldMap(landscape, 1953); await tick(); // 1953 is still there sharp
  assert.deepEqual(pixels(requests.slice(2)), ['1963-1024']);
});

test('old map: there and back while only a coarse image is there asks for the sharp one again', async () => {
  const { requests, landscape } = service(); const c = makeCell(); c.loadOldMap(landscape, 1953); await tick(); requests[0].ready(); await tick();
  c.loadOldMap(landscape, 1963); await tick(); c.loadOldMap(landscape, 1953); await tick();
  assert.deepEqual(pixels(requests), ['1953-128', '1953-1024', '1963-1024', '1953-1024']);
});

test('old map: where coarse would fetch the same tiles, the cell asks only for the sharp one', async () => {
  const { requests, landscape } = service(); makeCell(6400).loadOldMap(landscape, 1953); await tick();
  assert.deepEqual(pixels(requests), ['1953-1024']);
  makeCell(1600).loadOldMap(landscape, 1953, undefined, 256); await tick();
  assert.deepEqual(pixels(requests.slice(1)), ['1953-256']);
});

test('old map: the tiles of a coarse image go first in the queue', async (t) => {
  const requested = []; const waiting = [];
  t.mock.method(globalThis, 'fetch', (url) => new Promise((ready) => { requested.push(url); waiting.push(() => ready(new Response('x', { headers: { 'content-type': 'image/png' } }))); }));
  const all = Array.from({ length: 8 }, (_, i) => fetchTile(`https://x/${i}`)); // all places taken
  all.push(fetchTile('https://x/sharp'), fetchTile('https://x/coarse', undefined, true));
  globalThis.createImageBitmap = async () => ({ close() {} }); t.after(() => { delete globalThis.createImageBitmap; });
  all.push(fetchOldMap(146000, 375000, 400, 1963, 256), fetchOldMap(150000, 379000, 400, 1963, 128));
  for (let i = 0; i < 60; i++) { await tick(); waiting.splice(0).forEach((f) => f()); }
  await Promise.all(all);
  assert.ok(requested.indexOf('https://x/coarse') < requested.indexOf('https://x/sharp'));
  const level = oldMapLevel(400 / 128); const of128 = tilesFor(150000, 379000, 400, 128, level).map((v) => tileUrl(1963, level, v.row, v.column));
  assert.ok(of128.every((a) => requested.indexOf(a) < requested.indexOf('https://x/sharp')));
  assert.equal(requested.indexOf('https://x/sharp'), 9 + of128.length); // only the coarse images go first, not that of 256
});

/** Tiles with an old map and a cell of 400 m, without renderer. screen.perPixel: meters per pixel. */
function oldMapView(t, landscape) {
  const old = sharedUniforms.uShowOldMap.value; t.after(() => { sharedUniforms.uShowOldMap.value = old; });
  const c = makeCell(); const screen = { perPixel: 1.25 };
  const tileView = Object.assign(Object.create(TileView.prototype), { landscape, screenPixel: () => screen.perPixel, cells: () => [c], inView: () => [c], loadRelief() {}, loadPhotos() {}, selectDetail() {}, ready: true, shown: { squares: [] } });
  return { tileView, c, screen };
}

test('old map: a small cell asks for a small map, after zooming in a large one and after zooming out no new one', async (t) => {
  let now = 1; t.mock.method(performance, 'now', () => now);
  const { requests, landscape } = service(); const { tileView, c, screen } = oldMapView(t, landscape);
  const still = async () => { tileView.followDetail({}); now += 400; tileView.followDetail({}); await tick(); };
  tileView.setOldMap(1953); await tick();
  assert.deepEqual(pixels(requests), ['1953-128', '1953-256']); // 320 pixels on screen: 256, because the old map has no margin
  requests[1].ready(); await tick();
  screen.perPixel = 0.3; tileView.stillView = null; await still();
  assert.deepEqual(pixels(requests.slice(2)), ['1953-1024']); assert.equal(oldMapOnScreen(c), '1953-256');
  tileView.stillView = null; await still(); assert.equal(requests.length, 3); // the large one is still on its way
  requests[2].ready(); await tick(); assert.equal(oldMapOnScreen(c), '1953-1024');
  screen.perPixel = 4; tileView.stillView = null; await still(); assert.equal(requests.length, 3);
});

test('old map: a smaller one that arrives after the bigger one is thrown away', async () => {
  const { requests, landscape } = service(); const c = makeCell(); const small = c.loadOldMap(landscape, 1953, undefined, 512); await tick(); const large = c.loadOldMap(landscape, 1953, undefined, 1024); await tick();
  assert.deepEqual(pixels(requests), ['1953-128', '1953-512', '1953-1024']);
  requests[2].ready(); await large; const late = requests[1].ready(); await small;
  assert.equal(oldMapOnScreen(c), '1953-1024'); assert.ok(late.closed);
});

test('old map: if the bigger one fails, the small one stays and it is asked again later', async () => {
  const { requests, landscape } = service(); const c = makeCell(); const first = c.loadOldMap(landscape, 1953, undefined, 256); await tick(); requests[1].ready(); await first;
  const bigger = c.loadOldMap(landscape, 1953, undefined, 1024); await tick(); requests[2].failed(new Error('gone')); await bigger;
  assert.equal(oldMapOnScreen(c), '1953-256');
  c.loadOldMap(landscape, 1953, undefined, 1024); await tick(); assert.equal(requests.length, 4);
});

test('old map: if two requests fail, only the last one reports the error', async () => {
  const { requests, landscape } = service(); const c = makeCell(); const a = c.loadOldMap(landscape, 1953, undefined, 512); await tick(); const b = c.loadOldMap(landscape, 1953, undefined, 1024); await tick();
  requests[1].failed(new Error('one')); await a; requests[2].failed(new Error('two')); await assert.rejects(b, /two/);
});

test('old map: if you change year while the large map loads and back again, the large one still comes', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { requests, landscape } = service(); const { tileView, c, screen } = oldMapView(t, landscape);
  tileView.setOldMap(1953); await tick(); requests[1].ready(); await tick();
  screen.perPixel = 0.7; tileView.requestOldMap(c); screen.perPixel = 0.3; tileView.requestOldMap(c); await tick();
  assert.deepEqual(pixels(requests.slice(2)), ['1953-512', '1953-1024']);
  tileView.setOldMap(1963); tileView.setOldMap(1953); t.mock.timers.tick(250); await tick();
  requests[2].failed(new Error('aborted')); requests[3].failed(new Error('aborted')); await tick();
  assert.deepEqual(pixels(requests.slice(4)), ['1953-1024']); assert.equal(oldMapOnScreen(c), '1953-256');
  requests[4].ready(); await tick(); assert.equal(oldMapOnScreen(c), '1953-1024'); assert.equal(requests.length, 5);
});

test('the demo has no coarse image', async () => {
  assert.equal(await demoLandscape().photo(0, 0, 400, 2020, 128), null);
});

const turnPhotoOn = (t) => { const old = sharedUniforms.uTerrainPhoto.value; sharedUniforms.uTerrainPhoto.value = 1; t.after(() => { sharedUniforms.uTerrainPhoto.value = old; }); };

/** Tiles with two cells of 400 m, without renderer. onScreen: which squares you see. */
function twoCells({ cells = [makeCell(), Object.assign(makeCell(), { x0: 400 })], onScreen = () => true, demo = false } = {}) {
  const tileView = Object.assign(Object.create(TileView.prototype), { photoYear: 2020, comparison: null, target: { squares: cells.map((c) => [c.x0, c.y0, c.size]) }, landscape: { meta: { demo } }, cells: () => cells, cellOnScreen: () => onScreen });
  return { tileView, cells };
}

test('new land waits until every cell on screen has a photo', (t) => {
  turnPhotoOn(t);
  const { tileView, cells: [a, b] } = twoCells();
  assert.equal(tileView.imagesLoaded({}, 0), false);
  a.photoTexture = {}; assert.equal(tileView.imagesLoaded({}, 1), false);
  b.photoTexture = {}; assert.equal(tileView.imagesLoaded({}, 2), true);
});

test('new land does not wait for a cell out of view, a failed photo, or longer than the limit', (t) => {
  turnPhotoOn(t);
  assert.equal(twoCells({ onScreen: () => false }).tileView.imagesLoaded({}, 0), true);
  const failed = twoCells(); for (const c of failed.cells) c.photoFailed = 2020; assert.equal(failed.tileView.imagesLoaded({}, 0), true);
  const slow = twoCells().tileView; assert.equal(slow.imagesLoaded({}, 1000), false); assert.equal(slow.imagesLoaded({}, 1000 + PHOTO_WAIT - 1), false); assert.equal(slow.imagesLoaded({}, 1000 + PHOTO_WAIT), true);
  assert.ok(PHOTO_WAIT <= 800);
});

test('new land does not wait when the drawn map or an old map is chosen, and not in the demo', (t) => {
  assert.equal(twoCells().tileView.imagesLoaded({}, 0), true); // uTerrainPhoto 0
  turnPhotoOn(t);
  assert.equal(twoCells({ demo: true }).tileView.imagesLoaded({}, 0), true);
});

test('aerial photo: a failed coarse image is remembered, so that nobody waits for it', async () => {
  const { requests, landscape } = service(); const c = makeCell(); await c.photo(landscape, 2020, true);
  requests[0].failed(new Error('coarse')); await tick();
  assert.equal(c.photoFailed, 2020);
});

/** Tiles with select and draw, without renderer: the cells are there at once, the photos are not. */
function chooser(t) {
  turnPhotoOn(t); let now = 0; t.mock.method(performance, 'now', () => now);
  const { tileView } = twoCells(); const nothing = () => {}; const squares = tileView.target.squares; let swapped = 0;
  Object.assign(tileView, { tiles: { group: {}, setResolutionFromRenderer: nothing, update: nothing }, failedTiles: [], area: { clearRegions: nothing, addRegion: nothing }, viewArea: { follow: nothing }, complete: () => true, loaded: () => () => true,
    swap() { swapped++; this.ready = true; }, aim: nothing, cleanUpCells: nothing, render: nothing, followDetail: nothing, oldMapInView: () => null, reported: null, camera: { top: 1, bottom: 0 }, viewHeight: 1 });
  const extent = { n: 2, x: 0, y: 0, size: 400, squares };
  return { select: (at, coarse) => { now = at; tileView.select(extent, coarse); }, draw: (at) => { now = at; tileView.draw({ scale: 1 }); return swapped; } };
}

test('new land: selecting again while waiting restarts the waiting time', (t) => {
  const { select, draw } = chooser(t);
  select(0); assert.equal(draw(0), 0); select(500); assert.equal(draw(500), 0); assert.equal(draw(PHOTO_WAIT), 0); assert.equal(draw(PHOTO_WAIT + 500), 1);
});

test('new land: after the coarse in between step the waiting time restarts', (t) => {
  const { select, draw } = chooser(t);
  select(0, { n: 3, x: 0, y: 0, size: 800, squares: [[0, 0, 400]] }); assert.equal(draw(0), 0); // the coarse one waits too
  assert.equal(draw(PHOTO_WAIT), 1); assert.equal(draw(PHOTO_WAIT + 1), 1); assert.equal(draw(2 * PHOTO_WAIT), 1); assert.equal(draw(2 * PHOTO_WAIT + 1), 2);
});

test('a cell that fills the screen is on screen, also without its middle or a corner in view', () => {
  // A phone looking 50 m wide, in the middle of a cell of 400 m
  const tileView = Object.assign(Object.create(TileView.prototype), { viewWidth: 390, viewHeight: 844, bottomInset: 0, landscape: { heightAt: () => 0 }, screenPosition: () => ({ x, y }) => [(x - 40) * 7.8, (y - 40) * 7.8] });
  const onScreen = tileView.cellOnScreen({});
  assert.equal(onScreen([0, 0, 400]), true); assert.equal(onScreen([400, 0, 400]), false); assert.equal(onScreen([0, 400, 400]), false);
});

test('aerial photo: a failed coarse image does not count while the sharp one is still coming', async () => {
  const { requests, landscape } = service(); const c = makeCell(); const ready = c.photo(landscape, 2020); await tick();
  requests[0].failed(new Error('coarse')); await tick(); assert.ok(!c.photoFailed);
  requests[1].ready(); await ready;
});

test('aerial photo: when the cell comes into view, its photo is waited for again', async () => {
  const { requests, landscape } = service(); const c = makeCell(); await c.photo(landscape, 2020, true); requests[0].failed(new Error('coarse')); await tick();
  c.photo(landscape, 2020); await tick(); assert.ok(!c.photoFailed);
});

test('aerial photo: a failed small photo out of view says nothing and is asked again later', async () => {
  const { requests, landscape } = service(); const c = makeCell(); const first = c.photo(landscape, 2020, true, 256); await tick();
  requests[0].failed(new Error('gone')); await first; assert.equal(c.photoFailed, 2020);
  c.photo(landscape, 2020, false, 256); await tick(); assert.equal(requests.length, 2);
});

test('aerial photo: of two sharp requests only the last one reports that it fails', async () => {
  for (const [first, then] of [[1, 2], [2, 1]]) { // the coarse one is request 0
    const { requests, landscape } = service(); const c = makeCell(); const a = c.photo(landscape, 2020, false, 512); await tick(); const b = c.photo(landscape, 2020, false, 1024); await tick();
    const [p, q] = first === 1 ? [a, b] : [b, a];
    requests[first].failed(new Error('one')); await p; requests[then].failed(new Error('two')); await assert.rejects(q, /two/);
  }
  const { requests, landscape } = service(); const c = makeCell(); const a = c.photo(landscape, 2020, false, 512); await tick(); const b = c.photo(landscape, 2020, false, 1024); await tick();
  requests[1].failed(new Error('one')); await a; requests[2].ready(); await b; assert.equal(onScreen(c), '2020-1024');
});

test('aerial photo: after a coarse photo of another year a smaller sharp one gets on screen again too', async () => {
  const { requests, landscape } = service(); const c = makeCell(); const first = c.photo(landscape, 2020); await tick(); requests[1].ready(); await first;
  await c.photo(landscape, 2021, true); requests[2].ready(); await tick();
  const again = c.photo(landscape, 2020, false, 512); await tick(); requests.at(-1).ready(); await again;
  assert.equal(onScreen(c), '2020-512');
});

/** A canvas that remembers what was drawn on it. */
globalThis.OffscreenCanvas = class { constructor(width, height) { Object.assign(this, { width, height, drawn: [] }); } getContext() { return { drawImage: (b, ...place) => this.drawn.push([b.name ?? 'canvas', ...place]) }; } };
const large = (name) => ({ ...image(name), width: 1024, height: 1024 });
const drawn = (t) => t.image.drawn.map(([name]) => name);
const cleanable = (c) => Object.assign(c, { height: { dispose() {} }, map: { dispose() {} }, material: { dispose() {} } });
/** A cell with a sharp photo or old map on screen. */
async function withImage(x0, size, kind, name, year = 2020) {
  const c = Object.assign(makeCell(size), { x0 }); const source = large(name);
  const landscape = { photo: async (x, y, m, j, pixels) => (pixels < 1024 ? null : source), oldMap: async (x, y, m, j, signal, pixels) => (pixels < 1024 ? image('coarse') : source) };
  await (kind === 'photo' ? c.photo(landscape, year) : c.loadOldMap(landscape, year));
  return c;
}

test('carry over: a new cell starts with the photos already on screen', async () => {
  const old = [await withImage(0, 400, 'photo', 'west'), await withImage(400, 400, 'photo', 'east')];
  const c = makeCell(800); c.carryOver('photo', old, 2020, 512);
  assert.deepEqual(drawn(c.photoTexture), ['west', 'east']); assert.equal(c.photoTexture.image.width, 512); assert.equal(c.shownPhotoYear, 2020);
  assert.equal(c.photoUniforms.uPhotoTexture.value, c.photoTexture); assert.equal(c.photoUniforms.uHasPhoto.value, 1);
});

test('carry over: not of another year, not from far away, and not if the cell itself is already that sharp', async () => {
  const old = [await withImage(0, 400, 'photo', 'west', 2019), await withImage(1600, 400, 'photo', 'far')];
  const c = makeCell(800); c.carryOver('photo', old, 2020, 512); assert.ok(!c.photoTexture);
  const itself = await withImage(0, 400, 'photo', 'own'); const own = itself.photoTexture;
  itself.carryOver('photo', [await withImage(0, 800, 'photo', 'coarser')], 2020, 1024); assert.equal(itself.photoTexture, own);
});

test('carry over: a coarse image that comes later only goes underneath, the sharp one replaces everything', async () => {
  const { requests, landscape } = service(); const c = makeCell(800); const ready = c.photo(landscape, 2020); await tick();
  c.carryOver('photo', [await withImage(0, 400, 'photo', 'west')], 2020, 512); const first = c.photoTexture.image;
  const coarse = requests[0].ready(); await tick();
  assert.deepEqual(drawn(c.photoTexture), ['2020-128', 'canvas']); assert.ok(coarse.closed); assert.equal(first.width, 0);
  const canvas = c.photoTexture.image; requests[1].ready(); await ready;
  assert.equal(onScreen(c), '2020-1024'); assert.equal(canvas.width, 0);
});

test('carry over: a composed cell passes on what it shows, and cleaning up frees the canvas', async () => {
  const coarse = makeCell(800); coarse.carryOver('photo', [await withImage(0, 400, 'photo', 'west')], 2020, 512);
  const left = makeCell(400); left.carryOver('photo', [coarse], 2020, 512); assert.deepEqual(drawn(left.photoTexture), ['canvas']);
  const canvas = left.photoTexture.image; cleanable(left).cleanUp(); assert.equal(canvas.width, 0);
});

test('carry over: the old map too, and its coarse version goes underneath', async () => {
  const old = [await withImage(0, 400, 'oldMap', 'west', 1953)];
  const { requests, landscape } = service(); const c = makeCell(800); const ready = c.loadOldMap(landscape, 1953); await tick();
  c.carryOver('oldMap', old, 1953, 512); assert.equal(c.shownOldMapYear, 1953); assert.deepEqual(drawn(c.oldMapTexture), ['west']);
  requests[0].ready(); await tick(); assert.deepEqual(drawn(c.oldMapTexture), ['1953-128', 'canvas']);
  const canvas = c.oldMapTexture.image; requests[1].ready(); await ready; assert.equal(oldMapOnScreen(c), '1953-1024'); assert.equal(canvas.width, 0);
});

test('new land does not wait for a cell fully covered by what is there', async (t) => {
  turnPhotoOn(t);
  const { tileView } = twoCells(); Object.assign(tileView, { previous: {}, previousCells: [await withImage(0, 400, 'photo', 'half')] });
  assert.equal(tileView.imagesLoaded({}, 0), false);
  tileView.previousCells = [await withImage(0, 800, 'photo', 'old')]; assert.equal(tileView.imagesLoaded({}, 1), true);
});

test('new land waits for the old map too, at most as long', async () => {
  const { tileView, cells: [a, b] } = twoCells(); tileView.oldMapYear = 1953;
  assert.equal(tileView.imagesLoaded({}, 0), false); a.oldMapTexture = b.oldMapTexture = {}; assert.equal(tileView.imagesLoaded({}, 1), true);
  a.oldMapTexture = null; assert.equal(tileView.imagesLoaded({}, PHOTO_WAIT - 1), false); assert.equal(tileView.imagesLoaded({}, PHOTO_WAIT), true);
  Object.assign(tileView, { previous: {}, previousCells: [await withImage(0, 800, 'oldMap', 'old', 1953)] }); assert.equal(tileView.imagesLoaded({}, 2), true);
});

test('carry over: only for cells on screen', () => {
  const requested = []; const fresh = (x0) => ({ x0, y0: 0, size: 400, carryOver(kind) { requested.push([x0, kind]); } });
  const tileView = Object.assign(Object.create(TileView.prototype), { landscape: { meta: {} }, cells: () => [fresh(0), fresh(400)], cellOnScreen: () => ([x]) => x === 0, screenPixel: () => 1 });
  tileView.carryOver([{}], {});
  assert.deepEqual(requested, [[0, 'photo'], [0, 'oldMap']]);
});

test('aerial photo: back to a year after a swap that put down another year, that year comes on screen again', async () => {
  const { requests, landscape } = service(); const c = makeCell(); const first = c.photo(landscape, 2020); await tick(); requests[1].ready(); await first;
  c.photo(landscape, 2021); await tick();
  c.carryOver('photo', [await withImage(0, 800, 'photo', 'fresh', 2021)], 2021, 512); assert.equal(c.shownPhotoYear, 2021);
  const again = c.photo(landscape, 2020, false, 512); await tick(); requests.at(-1).ready(); await again;
  assert.equal(onScreen(c), '2020-512'); assert.equal(c.shownPhotoYear, 2020);
});

test('aerial photo: another year over a half filled cell asks for the coarse image too, over a whole one not', async () => {
  for (const [width, ask] of [[400, ['2021-128', '2021-1024']], [800, ['2021-1024']]]) {
    const { requests, landscape } = service(); const c = makeCell(800); c.carryOver('photo', [await withImage(0, width, 'photo', 'old')], 2020, 512);
    c.photo(landscape, 2021); await tick(); assert.deepEqual(pixels(requests), ask);
    if (ask.length > 1) { requests[0].ready(); await tick(); assert.equal(onScreen(c), '2021-128'); }
  }
});

test('old map: another year over a half filled cell asks for the coarse image too, over a whole one not', async () => {
  for (const [width, ask] of [[400, ['1963-128', '1963-1024']], [800, ['1963-1024']]]) {
    const { requests, landscape } = service(); const c = makeCell(800); c.carryOver('oldMap', [await withImage(0, width, 'oldMap', 'old', 1953)], 1953, 512);
    c.loadOldMap(landscape, 1963); await tick(); assert.deepEqual(pixels(requests), ask);
    if (ask.length > 1) { requests[0].ready(); await tick(); assert.equal(oldMapOnScreen(c), '1963-128'); }
  }
});

test('carry over: also for land beside and below the timeline', () => {
  const requested = []; const fresh = { x0: 0, y0: 0, size: 400, carryOver(kind) { requested.push(kind); } };
  // A screen 800 high with a timeline of 200: the cell lies from 650 to 750
  const tileView = Object.assign(Object.create(TileView.prototype), { viewWidth: 400, viewHeight: 800, bottomInset: 200, landscape: { meta: {}, heightAt: () => 0 }, cells: () => [fresh], screenPixel: () => 1, screenPosition: () => ({ x, y }) => [x / 4, 650 + y / 4] });
  tileView.carryOver([{}], {});
  assert.deepEqual(requested, ['photo', 'oldMap']);
});

test('carry over: in photo mode the image is as large as what is loaded there', () => {
  const requested = []; const fresh = { size: 400, carryOver(kind, old, year, viewWidth) { requested.push(viewWidth); }, photo(landscape, year, coarseOnly, viewWidth) { requested.push(viewWidth); return Promise.resolve(); } };
  const tileView = Object.assign(Object.create(TileView.prototype), { landscape: { meta: {} }, photoYear: 2020, ownPhoto: {}, cells: () => [fresh], screenPixel: () => 100 });
  tileView.carryOver([{}], {}); tileView.loadPhoto(fresh);
  assert.deepEqual(requested, [1024, 1024, 1024]);
});

test('selecting: a cell that could not be loaded may try again once at the next selection', () => {
  const nothing = () => {}; const gone = [];
  const tileView = Object.assign(Object.create(TileView.prototype), { failedTiles: ['a'], tiles: { group: {}, lruCache: { remove: (t) => gone.push(t) } }, area: { clearRegions: nothing, addRegion: nothing }, loaded: () => () => true, cells: () => [] });
  tileView.select({ n: 2, squares: [[0, 0, 400]] }); tileView.select({ n: 2, squares: [[400, 0, 400]] });
  assert.deepEqual(gone, ['a']);
});

test('swapping: first the new cell takes over the old map, only then is that of the previous cell freed', async () => {
  const previous = await withImage(0, 400, 'oldMap', 'west', 1953); const fresh = makeCell(800); const nothing = () => {};
  const tileView = Object.assign(Object.create(TileView.prototype), { previous: {}, previousCells: [previous], oldMapYear: 1953, target: { squares: [] }, landscape: { meta: {} }, tiles: { group: {} }, scene: { remove: nothing }, viewArea: { build: nothing },
    cells: (visible) => (visible ? [fresh] : [previous, fresh]), screenPixel: () => 1, cellOnScreen: () => () => true, setWalls: nothing, setYear: nothing, requestOldMap: nothing, loadPhoto: nothing });
  tileView.swap({});
  assert.deepEqual(drawn(fresh.oldMapTexture), ['west']); assert.ok(!previous.oldMapTexture);
});
