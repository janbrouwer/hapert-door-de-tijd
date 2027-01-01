// Mouse, fingers, keys and buttons on the map: what they move and what a tap selects.
import { layerFromNumber } from '../landscape/subsurface.js';
import { inside } from '../landscape/boundary.js';
import { $, container, pointerPosition, tolerance } from '../app/page.js';
import { buildings, landscape, subsurface } from '../app/load.js';
import { s, SLOPED, FROM_ABOVE, shownView } from '../app/state.js';
import { tileView } from './landscape-view.js';
import { letGo } from '../stories/open-card.js';
import { follow } from '../stories/follow.js';
import { selectLayer, isColored } from './view-modes.js';
import { parcelsOn, selectParcel } from './parcel-switch.js';
import { zoom, followView, clamp, pan, turn } from './extent.js';
import { stopFlight } from './flight.js';

$('zoom-in').onclick = () => zoom(0.6);
$('zoom-out').onclick = () => zoom(1 / 0.6);
$('compass').onclick = () => {
  stopFlight();
  const fullTurn = 2 * Math.PI;
  const k = s.view;
  k.turn = Math.PI / 2 + Math.round((k.turn - Math.PI / 2) / fullTurn) * fullTurn;
  followView();
};
$('tilt').onclick = () => {
  stopFlight();
  s.view.tilt = s.view.tilt > 1.1 ? SLOPED : FROM_ABOVE;
  followView();
};

const fingers = new Map();
let travelled = 0;

// Scrolling and dragging on a label works on the map below it. A tap still opens the label
const labelLayer = $('labels');
for (const part of [container, labelLayer]) {
  part.addEventListener(
    'wheel',
    (e) => {
      if (!e.ctrlKey && e.target.closest('.label-menu')) return;
      e.preventDefault();
      const d = e.deltaY * (e.deltaMode === 1 ? 16 : 1);
      zoom(Math.exp(clamp(d, -240, 240) * (e.ctrlKey ? 0.01 : 0.0016)), ...pointerPosition(e));
    },
    { passive: false },
  );
  part.oncontextmenu = (e) => e.preventDefault();
}
const press = (e) => {
  if (!fingers.size) travelled = 0;
  fingers.set(e.pointerId, pointerPosition(e));
  container.classList.add('dragging');
};
container.onpointerdown = (e) => {
  press(e);
  container.setPointerCapture(e.pointerId);
};
labelLayer.onpointerdown = (e) => {
  if (e.target.closest('.label, .dot')) press(e);
};
container.onpointermove = (e) => {
  const old = fingers.get(e.pointerId);
  if (!old) return;
  const now = pointerPosition(e);
  travelled += Math.hypot(now[0] - old[0], now[1] - old[1]);
  if (fingers.size === 2) {
    const other = [...fingers].find(([id]) => id !== e.pointerId)[1];
    const distanceTo = (p) => Math.hypot(p[0] - other[0], p[1] - other[1]);
    const angle = (p) => Math.atan2(p[1] - other[1], p[0] - other[0]);
    const mid = [(now[0] + other[0]) / 2, (now[1] + other[1]) / 2];
    let d = angle(now) - angle(old);
    if (d > Math.PI) d -= 2 * Math.PI;
    if (d < -Math.PI) d += 2 * Math.PI;
    pan([(old[0] + other[0]) / 2, (old[1] + other[1]) / 2], mid);
    zoom(distanceTo(old) / Math.max(1, distanceTo(now)), ...mid);
    turn(d);
  } else if (travelled > tolerance(e)) {
    if (e.buttons & 2 || e.shiftKey || e.ctrlKey) turn((old[0] - now[0]) * 0.006, (now[1] - old[1]) * 0.005);
    else pan(old, now);
  }
  fingers.set(e.pointerId, now);
  if (travelled <= tolerance(e)) return;
  Object.assign(shownView, s.view); // dragging follows the hand directly
  container.setPointerCapture(e.pointerId); // also when the dragging started on a label: then it is no tap on that label
};
const release = (e) => {
  fingers.delete(e.pointerId);
  if (!fingers.size) container.classList.remove('dragging');
};
container.onpointercancel = release;
labelLayer.onpointermove = container.onpointermove;
labelLayer.onpointerup = labelLayer.onpointercancel = release;
container.onpointerup = (e) => {
  const isTap = fingers.size === 1 && travelled <= tolerance(e) && e.button === 0;
  release(e);
  if (!isTap) return;
  const number = tileView.pick(...pointerPosition(e), shownView, e.pointerType === 'mouse' || parcelsOn() ? 5 : 14); // with the parcels on you must be able to tap right beside a house too
  if (buildings[number]) return follow(buildings[number]);
  const layer = layerFromNumber(number);
  if (layer !== null) return selectLayer(layer);
  const parcel = parcelsOn() ? tileView.parcelAt(...pointerPosition(e), shownView) : null;
  if (parcel) return selectParcel(parcel);
  // Only colored ground can be selected, so not the gray of certainty (1) and period (2). The tab Nu is only open from 1832 on, so to the right of the line there is nothing then either
  if (!isColored() || s.viewMode === 1 || s.viewMode === 2) return letGo();
  const point = tileView.groundPointAt(...pointerPosition(e), shownView);
  if (!point || (landscape.meta.boundary && !inside(landscape.meta.boundary, ...point))) return letGo();
  const topLayer = subsurface.layerAt(...point);
  if (topLayer !== null) selectLayer(topLayer);
  else letGo();
};
container.onkeydown = (e) => {
  const step = 60;
  const m = [tileView.viewWidth / 2, tileView.viewHeight / 2];
  const direction = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
  if (direction) pan(m, [m[0] + direction[0], m[1] + direction[1]]);
  else if (e.key === '+' || e.key === '=') zoom(0.7);
  else if (e.key === '-') zoom(1 / 0.7);
  else return;
  e.preventDefault();
};
