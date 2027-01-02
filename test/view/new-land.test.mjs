// New land comes on screen: what it waits for, and what selecting and swapping do.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sharedUniforms } from '../../src/view/material.js';
import { TileView } from '../../src/view/tiles.js';
import { PHOTO_WAIT } from '../../src/view/tile-images.js';
import { makeCell, drawn, withImage } from './cell-helpers.mjs';

const turnPhotoOn = (t) => {
  const old = sharedUniforms.uTerrainPhoto.value;
  sharedUniforms.uTerrainPhoto.value = 1;
  t.after(() => {
    sharedUniforms.uTerrainPhoto.value = old;
  });
};

/** Tiles with two cells of 400 m, without renderer. onScreen: which squares you see. */
function twoCells({
  cells = [makeCell(), Object.assign(makeCell(), { x0: 400 })],
  onScreen = () => true,
  demo = false,
} = {}) {
  const tileView = Object.assign(Object.create(TileView.prototype), {
    photoYear: 2020,
    comparison: null,
    target: { squares: cells.map((c) => [c.x0, c.y0, c.size]) },
    landscape: { meta: { demo } },
    cells: () => cells,
    cellOnScreen: () => onScreen,
  });
  return { tileView, cells };
}

test('new land waits until every cell on screen has a photo', (t) => {
  turnPhotoOn(t);
  const {
    tileView,
    cells: [a, b],
  } = twoCells();
  assert.equal(tileView.imagesLoaded({}, 0), false);
  a.photoTexture = {};
  assert.equal(tileView.imagesLoaded({}, 1), false);
  b.photoTexture = {};
  assert.equal(tileView.imagesLoaded({}, 2), true);
});

test('new land does not wait for a cell out of view, a failed photo, or longer than the limit', (t) => {
  turnPhotoOn(t);
  assert.equal(twoCells({ onScreen: () => false }).tileView.imagesLoaded({}, 0), true);
  const failed = twoCells();
  for (const c of failed.cells) c.photoFailed = 2020;
  assert.equal(failed.tileView.imagesLoaded({}, 0), true);
  const slow = twoCells().tileView;
  assert.equal(slow.imagesLoaded({}, 1000), false);
  assert.equal(slow.imagesLoaded({}, 1000 + PHOTO_WAIT - 1), false);
  assert.equal(slow.imagesLoaded({}, 1000 + PHOTO_WAIT), true);
  assert.ok(PHOTO_WAIT <= 800);
});

test('new land does not wait when the drawn map or an old map is chosen, and not in the demo', (t) => {
  assert.equal(twoCells().tileView.imagesLoaded({}, 0), true); // uTerrainPhoto 0
  turnPhotoOn(t);
  assert.equal(twoCells({ demo: true }).tileView.imagesLoaded({}, 0), true);
});

/** Tiles with select and draw, without renderer: the cells are there at once, the photos are not. */
function chooser(t) {
  turnPhotoOn(t);
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const { tileView } = twoCells();
  const nothing = () => {};
  const squares = tileView.target.squares;
  let swapped = 0;
  Object.assign(tileView, {
    tiles: { group: {}, setResolutionFromRenderer: nothing, update: nothing },
    failedTiles: [],
    area: { clearRegions: nothing, addRegion: nothing },
    viewArea: { follow: nothing },
    complete: () => true,
    loaded: () => () => true,
    swap() {
      swapped++;
      this.ready = true;
    },
    aim: nothing,
    cleanUpCells: nothing,
    render: nothing,
    followDetail: nothing,
    oldMapInView: () => null,
    reported: null,
    camera: { top: 1, bottom: 0 },
    viewHeight: 1,
  });
  const extent = { n: 2, x: 0, y: 0, size: 400, squares };
  return {
    select: (at, coarse) => {
      now = at;
      tileView.select(extent, coarse);
    },
    draw: (at) => {
      now = at;
      tileView.draw({ scale: 1 });
      return swapped;
    },
  };
}

test('new land: selecting again while waiting restarts the waiting time', (t) => {
  const { select, draw } = chooser(t);
  select(0);
  assert.equal(draw(0), 0);
  select(500);
  assert.equal(draw(500), 0);
  assert.equal(draw(PHOTO_WAIT), 0);
  assert.equal(draw(PHOTO_WAIT + 500), 1);
});

test('new land: after the coarse in between step the waiting time restarts', (t) => {
  const { select, draw } = chooser(t);
  select(0, { n: 3, x: 0, y: 0, size: 800, squares: [[0, 0, 400]] });
  assert.equal(draw(0), 0); // the coarse one waits too
  assert.equal(draw(PHOTO_WAIT), 1);
  assert.equal(draw(PHOTO_WAIT + 1), 1);
  assert.equal(draw(2 * PHOTO_WAIT), 1);
  assert.equal(draw(2 * PHOTO_WAIT + 1), 2);
});

test('a cell that fills the screen is on screen, also without its middle or a corner in view', () => {
  // A phone looking 50 m wide, in the middle of a cell of 400 m
  const tileView = Object.assign(Object.create(TileView.prototype), {
    viewWidth: 390,
    viewHeight: 844,
    bottomInset: 0,
    landscape: { heightAt: () => 0 },
    screenPosition:
      () =>
      ({ x, y }) => [(x - 40) * 7.8, (y - 40) * 7.8],
  });
  const onScreen = tileView.cellOnScreen({});
  assert.equal(onScreen([0, 0, 400]), true);
  assert.equal(onScreen([400, 0, 400]), false);
  assert.equal(onScreen([0, 400, 400]), false);
});

test('trees in a cell just below the screen still stick into it', () => {
  // Seen at a slant, height moves up on the screen (smaller y)
  const tileView = Object.assign(Object.create(TileView.prototype), {
    viewWidth: 390,
    viewHeight: 844,
    landscape: { heightAt: () => 20 },
    screenPosition:
      () =>
      ({ x, y, groundLevel }) => [x, y + 850 - (groundLevel - 20)],
  });
  assert.equal(tileView.cellOnScreen({})([0, 0, 400]), false);
  assert.equal(tileView.cellOnScreen({}, 30)([0, 0, 400]), true);
});

test('new land does not wait for a cell fully covered by what is there', async (t) => {
  turnPhotoOn(t);
  const { tileView } = twoCells();
  Object.assign(tileView, { previous: {}, previousCells: [await withImage(0, 400, 'photo', 'half')] });
  assert.equal(tileView.imagesLoaded({}, 0), false);
  tileView.previousCells = [await withImage(0, 800, 'photo', 'old')];
  assert.equal(tileView.imagesLoaded({}, 1), true);
});

test('new land waits for the old map too, at most as long', async () => {
  const {
    tileView,
    cells: [a, b],
  } = twoCells();
  tileView.oldMapYear = 1953;
  assert.equal(tileView.imagesLoaded({}, 0), false);
  a.oldMapTexture = b.oldMapTexture = {};
  assert.equal(tileView.imagesLoaded({}, 1), true);
  a.oldMapTexture = null;
  assert.equal(tileView.imagesLoaded({}, PHOTO_WAIT - 1), false);
  assert.equal(tileView.imagesLoaded({}, PHOTO_WAIT), true);
  Object.assign(tileView, { previous: {}, previousCells: [await withImage(0, 800, 'oldMap', 'old', 1953)] });
  assert.equal(tileView.imagesLoaded({}, 2), true);
});

test('selecting: a cell that could not be loaded may try again once at the next selection', () => {
  const nothing = () => {};
  const gone = [];
  const tileView = Object.assign(Object.create(TileView.prototype), {
    failedTiles: ['a'],
    tiles: { group: {}, lruCache: { remove: (t) => gone.push(t) } },
    area: { clearRegions: nothing, addRegion: nothing },
    loaded: () => () => true,
    cells: () => [],
  });
  tileView.select({ n: 2, squares: [[0, 0, 400]] });
  tileView.select({ n: 2, squares: [[400, 0, 400]] });
  assert.deepEqual(gone, ['a']);
});

test('swapping: first the new cell takes over the old map, only then is that of the previous cell freed', async () => {
  const previous = await withImage(0, 400, 'oldMap', 'west', 1953);
  const fresh = makeCell(800);
  const nothing = () => {};
  const tileView = Object.assign(Object.create(TileView.prototype), {
    previous: {},
    previousCells: [previous],
    oldMapYear: 1953,
    target: { squares: [] },
    landscape: { meta: {} },
    tiles: { group: {} },
    scene: { remove: nothing },
    viewArea: { build: nothing },
    cells: (visible) => (visible ? [fresh] : [previous, fresh]),
    screenPixel: () => 1,
    cellOnScreen: () => () => true,
    setWalls: nothing,
    setYear: nothing,
    requestOldMap: nothing,
    loadPhoto: nothing,
  });
  tileView.swap({});
  assert.deepEqual(drawn(fresh.oldMapTexture), ['west']);
  assert.ok(!previous.oldMapTexture);
});
