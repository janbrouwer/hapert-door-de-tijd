// First a coarse old map on a cell, then the sharp one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchOldMap, fetchTile, oldMapLevel, tileUrl, tilesFor } from '../../src/landscape/old-map.js';
import { sharedUniforms } from '../../src/view/material.js';
import { TileView } from '../../src/view/tiles.js';
import { tick, service, makeCell, oldMapOnScreen, pixels, withImage } from './cell-helpers.mjs';

test('old map: sharp replaces coarse, and the year is right for coarse too', async () => {
  const { requests, landscape } = service();
  const c = makeCell();
  const ready = c.loadOldMap(landscape, 1953);
  await tick();
  assert.deepEqual(pixels(requests), ['1953-128', '1953-1024']);
  const coarse = requests[0].ready();
  await tick();
  assert.equal(oldMapOnScreen(c), '1953-128');
  assert.equal(c.shownOldMapYear, 1953);
  requests[1].ready();
  await ready;
  assert.equal(oldMapOnScreen(c), '1953-1024');
  assert.ok(coarse.closed);
  c.loadOldMap(landscape, 1963);
  c.loadOldMap(landscape, 1953);
  await tick(); // 1953 is still there sharp
  assert.deepEqual(pixels(requests.slice(2)), ['1963-1024']);
});

test('old map: there and back while only a coarse image is there asks for the sharp one again', async () => {
  const { requests, landscape } = service();
  const c = makeCell();
  c.loadOldMap(landscape, 1953);
  await tick();
  requests[0].ready();
  await tick();
  c.loadOldMap(landscape, 1963);
  await tick();
  c.loadOldMap(landscape, 1953);
  await tick();
  assert.deepEqual(pixels(requests), ['1953-128', '1953-1024', '1963-1024', '1953-1024']);
});

test('old map: where coarse would fetch the same tiles, the cell asks only for the sharp one', async () => {
  const { requests, landscape } = service();
  makeCell(6400).loadOldMap(landscape, 1953);
  await tick();
  assert.deepEqual(pixels(requests), ['1953-1024']);
  makeCell(1600).loadOldMap(landscape, 1953, undefined, 256);
  await tick();
  assert.deepEqual(pixels(requests.slice(1)), ['1953-256']);
});

test('old map: the tiles of a coarse image go first in the queue', async (t) => {
  const requested = [];
  const waiting = [];
  t.mock.method(
    globalThis,
    'fetch',
    (url) =>
      new Promise((ready) => {
        requested.push(url);
        waiting.push(() => ready(new Response('x', { headers: { 'content-type': 'image/png' } })));
      }),
  );
  const all = Array.from({ length: 8 }, (_, i) => fetchTile(`https://x/${i}`)); // all places taken
  all.push(fetchTile('https://x/sharp'), fetchTile('https://x/coarse', undefined, true));
  globalThis.createImageBitmap = async () => ({ close() {} });
  t.after(() => {
    delete globalThis.createImageBitmap;
  });
  all.push(fetchOldMap(146000, 375000, 400, 1963, 256), fetchOldMap(150000, 379000, 400, 1963, 128));
  for (let i = 0; i < 60; i++) {
    await tick();
    waiting.splice(0).forEach((f) => f());
  }
  await Promise.all(all);
  assert.ok(requested.indexOf('https://x/coarse') < requested.indexOf('https://x/sharp'));
  const level = oldMapLevel(400 / 128);
  const of128 = tilesFor(150000, 379000, 400, 128, level).map((v) => tileUrl(1963, level, v.row, v.column));
  assert.ok(of128.every((a) => requested.indexOf(a) < requested.indexOf('https://x/sharp')));
  assert.equal(requested.indexOf('https://x/sharp'), 9 + of128.length); // only the coarse images go first, not that of 256
});

/** Tiles with an old map and a cell of 400 m, without renderer. screen.perPixel: meters per pixel. */
function oldMapView(t, landscape) {
  const old = sharedUniforms.uShowOldMap.value;
  t.after(() => {
    sharedUniforms.uShowOldMap.value = old;
  });
  const c = makeCell();
  const screen = { perPixel: 1.25 };
  const tileView = Object.assign(Object.create(TileView.prototype), {
    landscape,
    screenPixel: () => screen.perPixel,
    cells: () => [c],
    inView: () => [c],
    loadRelief() {},
    loadPhotos() {},
    selectDetail() {},
    ready: true,
    shown: { squares: [] },
  });
  return { tileView, c, screen };
}

test('old map: a small cell asks for a small map, after zooming in a large one and after zooming out no new one', async (t) => {
  let now = 1;
  t.mock.method(performance, 'now', () => now);
  const { requests, landscape } = service();
  const { tileView, c, screen } = oldMapView(t, landscape);
  const still = async () => {
    tileView.followDetail({});
    now += 400;
    tileView.followDetail({});
    await tick();
  };
  tileView.setOldMap(1953);
  await tick();
  assert.deepEqual(pixels(requests), ['1953-128', '1953-256']); // 320 pixels on screen: 256, because the old map has no margin
  requests[1].ready();
  await tick();
  screen.perPixel = 0.3;
  tileView.stillView = null;
  await still();
  assert.deepEqual(pixels(requests.slice(2)), ['1953-1024']);
  assert.equal(oldMapOnScreen(c), '1953-256');
  tileView.stillView = null;
  await still();
  assert.equal(requests.length, 3); // the large one is still on its way
  requests[2].ready();
  await tick();
  assert.equal(oldMapOnScreen(c), '1953-1024');
  screen.perPixel = 4;
  tileView.stillView = null;
  await still();
  assert.equal(requests.length, 3);
});

test('old map: a smaller one that arrives after the bigger one is thrown away', async () => {
  const { requests, landscape } = service();
  const c = makeCell();
  const small = c.loadOldMap(landscape, 1953, undefined, 512);
  await tick();
  const large = c.loadOldMap(landscape, 1953, undefined, 1024);
  await tick();
  assert.deepEqual(pixels(requests), ['1953-128', '1953-512', '1953-1024']);
  requests[2].ready();
  await large;
  const late = requests[1].ready();
  await small;
  assert.equal(oldMapOnScreen(c), '1953-1024');
  assert.ok(late.closed);
});

test('old map: if the bigger one fails, the small one stays and it is asked again later', async () => {
  const { requests, landscape } = service();
  const c = makeCell();
  const first = c.loadOldMap(landscape, 1953, undefined, 256);
  await tick();
  requests[1].ready();
  await first;
  const bigger = c.loadOldMap(landscape, 1953, undefined, 1024);
  await tick();
  requests[2].failed(new Error('gone'));
  await bigger;
  assert.equal(oldMapOnScreen(c), '1953-256');
  c.loadOldMap(landscape, 1953, undefined, 1024);
  await tick();
  assert.equal(requests.length, 4);
});

test('old map: if two requests fail, only the last one reports the error', async () => {
  const { requests, landscape } = service();
  const c = makeCell();
  const a = c.loadOldMap(landscape, 1953, undefined, 512);
  await tick();
  const b = c.loadOldMap(landscape, 1953, undefined, 1024);
  await tick();
  requests[1].failed(new Error('one'));
  await a;
  requests[2].failed(new Error('two'));
  await assert.rejects(b, /two/);
});

test('old map: if you change year while the large map loads and back again, the large one still comes', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { requests, landscape } = service();
  const { tileView, c, screen } = oldMapView(t, landscape);
  tileView.setOldMap(1953);
  await tick();
  requests[1].ready();
  await tick();
  screen.perPixel = 0.7;
  tileView.requestOldMap(c);
  screen.perPixel = 0.3;
  tileView.requestOldMap(c);
  await tick();
  assert.deepEqual(pixels(requests.slice(2)), ['1953-512', '1953-1024']);
  tileView.setOldMap(1963);
  tileView.setOldMap(1953);
  t.mock.timers.tick(250);
  await tick();
  requests[2].failed(new Error('aborted'));
  requests[3].failed(new Error('aborted'));
  await tick();
  assert.deepEqual(pixels(requests.slice(4)), ['1953-1024']);
  assert.equal(oldMapOnScreen(c), '1953-256');
  requests[4].ready();
  await tick();
  assert.equal(oldMapOnScreen(c), '1953-1024');
  assert.equal(requests.length, 5);
});

test('old map: another year over a half filled cell asks for the coarse image too, over a whole one not', async () => {
  for (const [width, ask] of [
    [400, ['1963-128', '1963-1024']],
    [800, ['1963-1024']],
  ]) {
    const { requests, landscape } = service();
    const c = makeCell(800);
    c.carryOver('oldMap', [await withImage(0, width, 'oldMap', 'old', 1953)], 1953, 512);
    c.loadOldMap(landscape, 1963);
    await tick();
    assert.deepEqual(pixels(requests), ask);
    if (ask.length > 1) {
      requests[0].ready();
      await tick();
      assert.equal(oldMapOnScreen(c), '1963-128');
    }
  }
});
