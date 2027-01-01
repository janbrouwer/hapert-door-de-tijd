// First a coarse aerial photo on a cell, then the sharp one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { demoLandscape } from '../../src/landscape/demo.js';
import { TileView } from '../../src/view/tiles.js';
import { tick, service, makeCell, onScreen, pixels, withImage } from './cell-helpers.mjs';

test('aerial photo: a cell without a photo asks coarse and sharp at once, sharp replaces coarse', async () => {
  const { requests, landscape } = service();
  const c = makeCell();
  const ready = c.photo(landscape, 2020);
  await tick();
  assert.deepEqual(pixels(requests), ['2020-128', '2020-1024']);
  const coarse = requests[0].ready();
  await tick();
  assert.equal(onScreen(c), '2020-128');
  requests[1].ready();
  await ready;
  assert.equal(onScreen(c), '2020-1024');
  assert.ok(coarse.closed);
});

test('aerial photo: a coarse image that comes after the sharp one is closed', async () => {
  const { requests, landscape } = service();
  const c = makeCell();
  const ready = c.photo(landscape, 2020);
  await tick();
  requests[1].ready();
  await ready;
  const coarse = requests[0].ready();
  await tick();
  assert.equal(onScreen(c), '2020-1024');
  assert.ok(coarse.closed);
});

test('aerial photo: a coarse image of a year no longer asked for does not get on screen', async () => {
  const { requests, landscape } = service();
  const c = makeCell();
  c.photo(landscape, 2020);
  await tick();
  c.photo(landscape, 2021).catch(() => {});
  await tick();
  const old = requests[0].ready();
  await tick();
  assert.ok(old.closed && !c.photoTexture);
});

test('aerial photo: another year keeps the old photo until the sharp one is there', async () => {
  const { requests, landscape } = service();
  const c = makeCell();
  const first = c.photo(landscape, 2020);
  await tick();
  requests[1].ready();
  await first;
  c.photo(landscape, 2021);
  await tick();
  assert.deepEqual(pixels(requests.slice(2)), ['2021-1024']);
  assert.equal(onScreen(c), '2020-1024');
});

test('aerial photo: a failed coarse image says nothing, a failed sharp one does', async () => {
  const { requests, landscape } = service();
  const c = makeCell();
  const ready = c.photo(landscape, 2020);
  await tick();
  requests[0].failed(new Error('coarse'));
  requests[1].failed(new Error('sharp'));
  await assert.rejects(ready, /sharp/);
});

test('aerial photo: for the coarse in between step only the coarse image, the sharp one follows if the cell stays', async () => {
  const { requests, landscape } = service();
  const c = makeCell();
  await c.photo(landscape, 2020, true);
  assert.deepEqual(pixels(requests), ['2020-128']);
  requests[0].ready();
  await tick();
  assert.equal(onScreen(c), '2020-128');
  const ready = c.photo(landscape, 2020);
  await tick();
  assert.deepEqual(pixels(requests), ['2020-128', '2020-1024']);
  requests[1].ready();
  await ready;
  assert.equal(onScreen(c), '2020-1024');
});

test('aerial photo: if 256 is enough, no coarse image comes first, not for the coarse in between step either', async () => {
  const { requests, landscape } = service();
  const c = makeCell();
  const ready = c.photo(landscape, 2020, true, 256);
  await tick();
  assert.deepEqual(pixels(requests), ['2020-256']);
  requests[0].ready();
  await ready;
  await c.photo(landscape, 2020, false, 256);
  assert.deepEqual(pixels(requests), ['2020-256']);
  assert.equal(onScreen(c), '2020-256');
});

test('aerial photo: zooming in asks a bigger one and keeps the small one until it is there, zooming out asks nothing', async () => {
  const { requests, landscape } = service();
  const c = makeCell();
  const first = c.photo(landscape, 2020, false, 256);
  await tick();
  requests[0].ready();
  await first;
  const bigger = c.photo(landscape, 2020, false, 1024);
  await tick();
  assert.deepEqual(pixels(requests), ['2020-256', '2020-1024']);
  assert.equal(onScreen(c), '2020-256');
  requests[1].ready();
  await bigger;
  await c.photo(landscape, 2020, false, 512);
  assert.equal(requests.length, 2);
  assert.equal(onScreen(c), '2020-1024');
});

test('aerial photo: a smaller one that comes after the bigger one is closed', async () => {
  const { requests, landscape } = service();
  const c = makeCell();
  const small = c.photo(landscape, 2020, false, 512);
  await tick();
  const large = c.photo(landscape, 2020, false, 1024);
  await tick();
  assert.deepEqual(pixels(requests), ['2020-128', '2020-512', '2020-1024']);
  requests[2].ready();
  await large;
  const late = requests[1].ready();
  await small;
  assert.equal(onScreen(c), '2020-1024');
  assert.ok(late.closed);
});

test('aerial photo: if the bigger one fails, the small one stays and it is asked again later', async () => {
  const { requests, landscape } = service();
  const c = makeCell();
  const first = c.photo(landscape, 2020, false, 256);
  await tick();
  requests[0].ready();
  await first;
  const bigger = c.photo(landscape, 2020, false, 1024);
  await tick();
  requests[1].failed(new Error('gone'));
  await bigger;
  assert.equal(onScreen(c), '2020-256');
  c.photo(landscape, 2020, false, 1024);
  await tick();
  assert.equal(requests.length, 3);
});

test('aerial photo: after another year a cell out of view gets the coarse image of that year', async () => {
  const { requests, landscape } = service();
  const c = makeCell();
  const first = c.photo(landscape, 2020);
  await tick();
  requests[1].ready();
  await first;
  await c.photo(landscape, 2021, true);
  requests[2].ready();
  await tick();
  assert.deepEqual(pixels(requests.slice(2)), ['2021-128']);
  assert.equal(onScreen(c), '2021-128');
  c.photo(landscape, 2020, true);
  await tick();
  requests[3].ready();
  await tick();
  assert.equal(onScreen(c), '2020-128'); // and back
});

test('aerial photo: after another year only what is in view asks for the sharp photo', () => {
  const [front, back] = [{}, {}];
  const requested = [];
  const tileView = {
    landscape: { meta: {} },
    clearDetail() {},
    cells: () => [front, back],
    inView: () => [front],
    loadPhoto: (c, coarseOnly) => requested.push([c, coarseOnly]),
    loadRelief() {},
  };
  TileView.prototype.setPhoto.call(tileView, 2021);
  assert.equal(requested[0][0], front);
  assert.deepEqual(
    requested.map((g) => g[1]),
    [false, true],
  );
});

test('the demo has no coarse image', async () => {
  assert.equal(await demoLandscape().photo(0, 0, 400, 2020, 128), null);
});

test('aerial photo: a failed coarse image is remembered, so that nobody waits for it', async () => {
  const { requests, landscape } = service();
  const c = makeCell();
  await c.photo(landscape, 2020, true);
  requests[0].failed(new Error('coarse'));
  await tick();
  assert.equal(c.photoFailed, 2020);
});

test('aerial photo: a failed coarse image does not count while the sharp one is still coming', async () => {
  const { requests, landscape } = service();
  const c = makeCell();
  const ready = c.photo(landscape, 2020);
  await tick();
  requests[0].failed(new Error('coarse'));
  await tick();
  assert.ok(!c.photoFailed);
  requests[1].ready();
  await ready;
});

test('aerial photo: when the cell comes into view, its photo is waited for again', async () => {
  const { requests, landscape } = service();
  const c = makeCell();
  await c.photo(landscape, 2020, true);
  requests[0].failed(new Error('coarse'));
  await tick();
  c.photo(landscape, 2020);
  await tick();
  assert.ok(!c.photoFailed);
});

test('aerial photo: a failed small photo out of view says nothing and is asked again later', async () => {
  const { requests, landscape } = service();
  const c = makeCell();
  const first = c.photo(landscape, 2020, true, 256);
  await tick();
  requests[0].failed(new Error('gone'));
  await first;
  assert.equal(c.photoFailed, 2020);
  c.photo(landscape, 2020, false, 256);
  await tick();
  assert.equal(requests.length, 2);
});

test('aerial photo: of two sharp requests only the last one reports that it fails', async () => {
  for (const [first, then] of [
    [1, 2],
    [2, 1],
  ]) {
    // the coarse one is request 0
    const { requests, landscape } = service();
    const c = makeCell();
    const a = c.photo(landscape, 2020, false, 512);
    await tick();
    const b = c.photo(landscape, 2020, false, 1024);
    await tick();
    const [p, q] = first === 1 ? [a, b] : [b, a];
    requests[first].failed(new Error('one'));
    await p;
    requests[then].failed(new Error('two'));
    await assert.rejects(q, /two/);
  }
  const { requests, landscape } = service();
  const c = makeCell();
  const a = c.photo(landscape, 2020, false, 512);
  await tick();
  const b = c.photo(landscape, 2020, false, 1024);
  await tick();
  requests[1].failed(new Error('one'));
  await a;
  requests[2].ready();
  await b;
  assert.equal(onScreen(c), '2020-1024');
});

test('aerial photo: after a coarse photo of another year a smaller sharp one gets on screen again too', async () => {
  const { requests, landscape } = service();
  const c = makeCell();
  const first = c.photo(landscape, 2020);
  await tick();
  requests[1].ready();
  await first;
  await c.photo(landscape, 2021, true);
  requests[2].ready();
  await tick();
  const again = c.photo(landscape, 2020, false, 512);
  await tick();
  requests.at(-1).ready();
  await again;
  assert.equal(onScreen(c), '2020-512');
});

test('aerial photo: back to a year after a swap that put down another year, that year comes on screen again', async () => {
  const { requests, landscape } = service();
  const c = makeCell();
  const first = c.photo(landscape, 2020);
  await tick();
  requests[1].ready();
  await first;
  c.photo(landscape, 2021);
  await tick();
  c.carryOver('photo', [await withImage(0, 800, 'photo', 'fresh', 2021)], 2021, 512);
  assert.equal(c.shownPhotoYear, 2021);
  const again = c.photo(landscape, 2020, false, 512);
  await tick();
  requests.at(-1).ready();
  await again;
  assert.equal(onScreen(c), '2020-512');
  assert.equal(c.shownPhotoYear, 2020);
});

test('aerial photo: another year over a half filled cell asks for the coarse image too, over a whole one not', async () => {
  for (const [width, ask] of [
    [400, ['2021-128', '2021-1024']],
    [800, ['2021-1024']],
  ]) {
    const { requests, landscape } = service();
    const c = makeCell(800);
    c.carryOver('photo', [await withImage(0, width, 'photo', 'old')], 2020, 512);
    c.photo(landscape, 2021);
    await tick();
    assert.deepEqual(pixels(requests), ask);
    if (ask.length > 1) {
      requests[0].ready();
      await tick();
      assert.equal(onScreen(c), '2021-128');
    }
  }
});
