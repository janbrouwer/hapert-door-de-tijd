// A new cell starts with the photos and old maps that are on screen already.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TileView } from '../../src/view/tiles.js';
import { tick, service, makeCell, onScreen, oldMapOnScreen, drawn, withImage } from './cell-helpers.mjs';

const cleanable = (c) =>
  Object.assign(c, { height: { dispose() {} }, map: { dispose() {} }, material: { dispose() {} } });
test('carry over: a new cell starts with the photos already on screen', async () => {
  const old = [await withImage(0, 400, 'photo', 'west'), await withImage(400, 400, 'photo', 'east')];
  const c = makeCell(800);
  c.carryOver('photo', old, 2020, 512);
  assert.deepEqual(drawn(c.photoTexture), ['west', 'east']);
  assert.equal(c.photoTexture.image.width, 512);
  assert.equal(c.shownPhotoYear, 2020);
  assert.equal(c.photoUniforms.uPhotoTexture.value, c.photoTexture);
  assert.equal(c.photoUniforms.uHasPhoto.value, 1);
});

test('carry over: not of another year, not from far away, and not if the cell itself is already that sharp', async () => {
  const old = [await withImage(0, 400, 'photo', 'west', 2019), await withImage(1600, 400, 'photo', 'far')];
  const c = makeCell(800);
  c.carryOver('photo', old, 2020, 512);
  assert.ok(!c.photoTexture);
  const itself = await withImage(0, 400, 'photo', 'own');
  const own = itself.photoTexture;
  itself.carryOver('photo', [await withImage(0, 800, 'photo', 'coarser')], 2020, 1024);
  assert.equal(itself.photoTexture, own);
});

test('carry over: a coarse image that comes later only goes underneath, the sharp one replaces everything', async () => {
  const { requests, landscape } = service();
  const c = makeCell(800);
  const ready = c.photo(landscape, 2020);
  await tick();
  c.carryOver('photo', [await withImage(0, 400, 'photo', 'west')], 2020, 512);
  const first = c.photoTexture.image;
  const coarse = requests[0].ready();
  await tick();
  assert.deepEqual(drawn(c.photoTexture), ['2020-128', 'canvas']);
  assert.ok(coarse.closed);
  assert.equal(first.width, 0);
  const canvas = c.photoTexture.image;
  requests[1].ready();
  await ready;
  assert.equal(onScreen(c), '2020-1024');
  assert.equal(canvas.width, 0);
});

test('carry over: a composed cell passes on what it shows, and cleaning up frees the canvas', async () => {
  const coarse = makeCell(800);
  coarse.carryOver('photo', [await withImage(0, 400, 'photo', 'west')], 2020, 512);
  const left = makeCell(400);
  left.carryOver('photo', [coarse], 2020, 512);
  assert.deepEqual(drawn(left.photoTexture), ['canvas']);
  const canvas = left.photoTexture.image;
  cleanable(left).cleanUp();
  assert.equal(canvas.width, 0);
});

test('carry over: the old map too, and its coarse version goes underneath', async () => {
  const old = [await withImage(0, 400, 'oldMap', 'west', 1953)];
  const { requests, landscape } = service();
  const c = makeCell(800);
  const ready = c.loadOldMap(landscape, 1953);
  await tick();
  c.carryOver('oldMap', old, 1953, 512);
  assert.equal(c.shownOldMapYear, 1953);
  assert.deepEqual(drawn(c.oldMapTexture), ['west']);
  requests[0].ready();
  await tick();
  assert.deepEqual(drawn(c.oldMapTexture), ['1953-128', 'canvas']);
  const canvas = c.oldMapTexture.image;
  requests[1].ready();
  await ready;
  assert.equal(oldMapOnScreen(c), '1953-1024');
  assert.equal(canvas.width, 0);
});

test('carry over: only for cells on screen', () => {
  const requested = [];
  const fresh = (x0) => ({
    x0,
    y0: 0,
    size: 400,
    carryOver(kind) {
      requested.push([x0, kind]);
    },
  });
  const tileView = Object.assign(Object.create(TileView.prototype), {
    landscape: { meta: {} },
    cells: () => [fresh(0), fresh(400)],
    cellOnScreen:
      () =>
      ([x]) =>
        x === 0,
    screenPixel: () => 1,
  });
  tileView.carryOver([{}], {});
  assert.deepEqual(requested, [
    [0, 'photo'],
    [0, 'oldMap'],
  ]);
});

test('carry over: also for land beside and below the timeline', () => {
  const requested = [];
  const fresh = {
    x0: 0,
    y0: 0,
    size: 400,
    carryOver(kind) {
      requested.push(kind);
    },
  };
  // A screen 800 high with a timeline of 200: the cell lies from 650 to 750
  const tileView = Object.assign(Object.create(TileView.prototype), {
    viewWidth: 400,
    viewHeight: 800,
    bottomInset: 200,
    landscape: { meta: {}, heightAt: () => 0 },
    cells: () => [fresh],
    screenPixel: () => 1,
    screenPosition:
      () =>
      ({ x, y }) => [x / 4, 650 + y / 4],
  });
  tileView.carryOver([{}], {});
  assert.deepEqual(requested, ['photo', 'oldMap']);
});

test('carry over: in photo mode the image is as large as what is loaded there', () => {
  const requested = [];
  const fresh = {
    size: 400,
    carryOver(kind, old, year, viewWidth) {
      requested.push(viewWidth);
    },
    photo(landscape, year, coarseOnly, viewWidth) {
      requested.push(viewWidth);
      return Promise.resolve();
    },
  };
  const tileView = Object.assign(Object.create(TileView.prototype), {
    landscape: { meta: {} },
    photoYear: 2020,
    ownPhoto: {},
    cells: () => [fresh],
    screenPixel: () => 100,
  });
  tileView.carryOver([{}], {});
  tileView.loadPhoto(fresh);
  assert.deepEqual(requested, [1024, 1024, 1024]);
});
