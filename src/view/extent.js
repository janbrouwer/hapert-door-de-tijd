// Moves the view by hand within the area, and selects the cells that belong to it.
import { debounce } from '../app/debounce.js';
import {
  selectSquares,
  selectExtent,
  sameSquares,
  selectCoarse,
  mergeSquares,
  inSquares,
} from '../landscape/boundary.js';
import { texts } from '../texts.js';
import { parcelDropsOut } from './parcels.js';
import { $ } from '../app/page.js';
import { left, right, bottom, top, areaSize, landscape, minLevel, exists, maxLevel } from '../app/load.js';
import { maxScale, FROM_ABOVE, s } from '../app/state.js';
import { tileView } from './landscape-view.js';
import { selectBuilding } from '../stories/open-card.js';
import { showYear } from '../app/year.js';
import { showParcelsMessage } from './parcel-switch.js';
import { stopFlight } from './flight.js';

export const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
const CLOSEST = 50; // meters in view, closer is impossible
export const isClosest = (k) => k.scale <= CLOSEST + 1; // the camera gets there smoothly
export const inExtent = (p, u = s.extent) => !!u.squares && inSquares(u.squares, p.x, p.y);
/** Keeps the view within the area. */
export function limitView(k) {
  k.scale = clamp(k.scale, CLOSEST, maxScale);
  const margin = (width) => Math.min(width / 2, k.scale * 0.35);
  k.x = clamp(k.x, left + margin(right - left), right - margin(right - left));
  k.y = clamp(k.y, bottom + margin(top - bottom), top - margin(top - bottom));
  k.tilt = clamp(k.tilt, 0.25, FROM_ABOVE);
}
/** The cells of level n at view k, counted from the current ones. Changes nothing. */
function extentAt(k) {
  const screenPosition = tileView.screenPosition(k);
  return (n) => {
    const cellSize = 100 * 2 ** n;
    const size = 4 * cellSize;
    const u = { n, size };
    for (const axis of ['x', 'y']) {
      // the core: only move when you are clearly past the edge, otherwise it jumps back and forth
      const old = s.extent[axis];
      const ideal = clamp(Math.round((k[axis] - size / 2) / cellSize) * cellSize, 0, areaSize - size);
      u[axis] =
        n === s.extent.n && old !== undefined && Math.abs(k[axis] - size / 2 - old) < cellSize * 0.7 ? old : ideal;
    }
    const toScreen = (x, y) => screenPosition({ x, y, groundLevel: landscape.heightAt(x, y) });
    u.squares = selectSquares({
      n,
      core: u,
      photoMode: !!s.beforePhoto,
      minLevel: tileView.shown && minLevel,
      previous: s.extent.squares,
      exists,
      size: areaSize,
      toScreen,
      viewWidth: tileView.viewWidth,
      viewHeight: tileView.viewHeight,
    });
    return u;
  };
}
const extentFor = (k) => selectExtent(extentAt(k), s.extent.n, minLevel, maxLevel);
/** Selects the cells at the view of now, and loads them if they are different ones. moved: the view itself changed. */
function followExtent(moved) {
  const u = extentFor(s.view);
  const changed = !sameSquares(u.squares, s.extent.squares);
  s.extent = u;
  if (changed) {
    viewMoved ||= moved;
    loadSoon();
  }
}
let viewMoved = false; // while loading waits: did the view move in that time?
// While pinching many extents come by: the ones you only pass are not loaded
const loadSoon = debounce(
  () => {
    const u = s.extent;
    // Photo mode waits for the real extent
    const coarse =
      !s.beforePhoto &&
      selectCoarse({ shown: tileView.shown, wanted: u, at: extentAt(s.view), maxLevel, loaded: tileView.loaded() });
    tileView.select(u, coarse);
    showParcelsMessage();
    const parcel = tileView.parcels?.selected;
    if (parcel && parcelDropsOut(parcel, u, viewMoved)) selectBuilding(null);
    viewMoved = false;
  },
  150,
  500,
);
/** After another size of the window or another height. Not before the first selection. */
export function reselectCells() {
  if (s.extent.squares && !s.extentFixed) followExtent();
}
// The height of land that was not loaded yet was unknown. And the core of the finest level waits until something is there,
// otherwise the first picture gets sharp later. Only add: that way it always ends. At once, without a coarse step in between
tileView.onSwap = () => {
  if (s.extentFixed || !sameSquares(tileView.shown.squares, s.extent.squares)) return; // also not after the coarse step in between
  const squares = mergeSquares(s.extent.squares, extentAt(s.view)(s.extent.n).squares);
  if (squares) {
    s.extent = { ...s.extent, squares };
    tileView.select(s.extent);
  }
};
export function followView() {
  const k = s.view;
  limitView(k);
  followExtent(true);
  $('zoom-in').disabled = isClosest(k);
  $('zoom-out').disabled = k.scale >= maxScale - 1;
  $('compass').querySelector('g').style.transform = `rotate(${k.turn - Math.PI / 2}rad)`;
  const flat = k.tilt > 1.1;
  $('tilt').textContent = flat ? '3D' : '2D';
  $('tilt').setAttribute('aria-label', flat ? texts.viewAtSlant : texts.viewFromAbove);
  showYear();
}
/** Zooms and keeps the point under the mouse or fingers in its place. */
export function zoom(factor, sx = tileView.viewWidth / 2, sy = tileView.viewHeight / 2) {
  stopFlight();
  const before = tileView.ground(sx, sy, s.view);
  s.view.scale = clamp(s.view.scale * factor, CLOSEST, maxScale);
  const after = tileView.ground(sx, sy, s.view);
  s.view.x += before[0] - after[0];
  s.view.y += before[1] - after[1];
  followView();
}
export function pan(from, to) {
  stopFlight();
  const a = tileView.ground(...from, s.view);
  const b = tileView.ground(...to, s.view);
  s.view.x += a[0] - b[0];
  s.view.y += a[1] - b[1];
  followView();
}
export function turn(angle, tilt = 0) {
  stopFlight();
  s.view.turn += angle;
  s.view.tilt += tilt;
  followView();
}
