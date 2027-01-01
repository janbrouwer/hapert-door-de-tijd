// Which piece of which image ends up in the image of a new cell.
import test from 'node:test';
import assert from 'node:assert/strict';
import { covered, selectPieces } from '../../src/landscape/carry-over.js';

const piece = (rect, width, box = rect) => ({
  rect,
  box,
  res: (rect[2] - rect[0]) / width,
  image: { width, height: width },
});
const sizes = (s) => s.map(({ sourceRect, targetRect }) => ({ sourceRect, targetRect }));

test('from fine to coarse: every old cell lands in its own place, southernmost row first', () => {
  const old = [
    [0, 0],
    [400, 0],
    [0, 400],
    [400, 400],
  ].map(([x, y]) => piece([x, y, x + 400, y + 400], 800));
  const pieces = selectPieces([0, 0, 800, 800], old, 1);
  assert.deepEqual(
    sizes(pieces),
    [
      [0, 0],
      [400, 0],
      [0, 400],
      [400, 400],
    ].map(([x, y]) => ({ sourceRect: [0, 0, 800, 800], targetRect: [x, y, 400, 400] })),
  );
  assert.deepEqual(
    pieces.map((s) => s.res),
    [1, 1, 1, 1],
  ); // no sharper than the new image itself
});

test('from coarse to fine: a crop of the old image, with north in the later rows', () => {
  const old = [piece([0, 0, 800, 800], 400)];
  assert.deepEqual(sizes(selectPieces([400, 0, 800, 400], old, 1)), [
    { sourceRect: [200, 0, 200, 200], targetRect: [0, 0, 400, 400] },
  ]);
  assert.deepEqual(sizes(selectPieces([0, 400, 400, 800], old, 1)), [
    { sourceRect: [0, 200, 200, 200], targetRect: [0, 0, 400, 400] },
  ]);
  assert.equal(selectPieces([0, 400, 400, 800], old, 1)[0].res, 2);
});

test('partly covered: only the overlapping piece, and nothing of what lies beside it', () => {
  assert.deepEqual(sizes(selectPieces([400, 0, 800, 400], [piece([600, 0, 1000, 400], 400)], 1)), [
    { sourceRect: [0, 0, 200, 400], targetRect: [200, 0, 200, 400] },
  ]);
  assert.deepEqual(selectPieces([0, 0, 400, 400], [piece([800, 0, 1200, 400], 400)], 1), []);
});

test('the margin around the aerial photo counts, on both sides', () => {
  const [one] = selectPieces([-50, -50, 850, 850], [piece([-25, -25, 425, 425], 450)], 1);
  assert.deepEqual(
    [one.targetRect, one.sourceRect],
    [
      [25, 25, 450, 450],
      [0, 0, 450, 450],
    ],
  );
});

test('neighbouring pieces join on whole pixels, and the crop of the image follows those pixels', () => {
  const [a, b] = selectPieces(
    [0, 0, 400, 400],
    [piece([0, 0, 133, 400], 133), piece([133, 0, 400, 400], 267)],
    400 / 256,
  );
  assert.equal(a.targetRect[0] + a.targetRect[2], b.targetRect[0]);
  assert.equal(a.box[2], b.box[0]);
  assert.ok(Math.abs(b.sourceRect[0] - (b.box[0] - 133)) < 1e-9);
});

test('coarse first and sharp on top, the later one at equal sharpness, and what lies fully underneath is dropped', () => {
  const sharp = piece([0, 0, 200, 400], 400);
  const coarse = piece([0, 0, 400, 400], 100);
  assert.deepEqual(
    selectPieces([0, 0, 400, 400], [sharp, coarse], 1).map((s) => s.image),
    [coarse.image, sharp.image],
  );
  const one = piece([0, 0, 400, 400], 400);
  const two = piece([0, 0, 400, 400], 800);
  assert.deepEqual(
    selectPieces([0, 0, 400, 400], [sharp, one, two], 1).map((s) => s.image),
    [two.image],
  );
});

test('covered: together the pieces must cover the whole rectangle', () => {
  const d = (...box) => ({ box });
  assert.ok(covered([0, 0, 400, 400], [d(0, 0, 200, 400), d(200, 0, 400, 200), d(200, 200, 400, 400)]));
  assert.ok(!covered([0, 0, 400, 400], [d(0, 0, 200, 400), d(200, 0, 400, 200)]));
  assert.ok(covered([0, 0, 400, 400], [d(0.5, 0, 399.5, 400)], 2)); // half a pixel of rounding is no gap
  assert.ok(!covered([0, 0, 400, 400], []));
});
