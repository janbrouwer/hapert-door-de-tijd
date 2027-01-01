// The tab Nu: today to the right of the line, the chosen year to the left.
import { canCompareNow } from '../landscape/aerial-photo.js';
import { texts } from '../texts.js';
import { $, tolerance } from '../app/page.js';
import { landscape, cadastreYear } from '../app/load.js';
import { s } from '../app/state.js';
import { tileView } from './landscape-view.js';
import { storyRow } from '../stories/open-card.js';
import { showBaseMap } from './base-map.js';

export const nowButton = $('now');
export let nowRect = null; // where the tab is, for the labels
export const nowPossible = () => !landscape.meta.demo && canCompareNow(s.year, cadastreYear);
/** Where the right side of the tab is at rest, in pixels. */
export const nowRest = () => {
  const { right } = nowButton.style;
  nowButton.style.right = '';
  const r = nowButton.getBoundingClientRect().right;
  nowButton.style.right = right;
  return r;
};
/** f: position of the line as part of the width, or null for closed. */
export function setNow(f) {
  const toggled = (f === null) !== (s.now === null);
  s.now = f;
  if (toggled) showBaseMap();
  else showNow();
}
export function showNow() {
  const open = s.now !== null;
  nowButton.hidden = !nowPossible();
  $('now-line').hidden = !open;
  // Only what you see makes way for the card or after turning: s.now keeps the chosen position
  const from = open ? Math.max(s.now, nowMin() / innerWidth) : null;
  if (open) tileView.comparison.from = from;
  nowButton.style.right = open ? `${(1 - from) * 100}%` : '';
  $('now-line').style.left = open ? `${from * 100}%` : '';
  nowRect = nowButton.getBoundingClientRect();
  nowButton.setAttribute('aria-expanded', open);
  nowButton.setAttribute('aria-label', open ? texts.closeComparison : texts.compareWithToday);
}
/** The line at x pixels, not past the rest position and not further left than it can go. */
const nowAt = (x, rest) => setNow(Math.max(Math.min(x, rest), nowMin()) / innerWidth);
/** The line no further left: the tab stays in view, and to the right of an open card that reaches as high. */
const nowMin = () => {
  const card = storyRow.rect();
  const tab = nowButton.getBoundingClientRect();
  return (tab.width && card && card.top < tab.bottom ? card.right : 0) + tab.width;
};
let nowDrag = null;
let nowDragged = false;
nowButton.onpointerdown = (e) => {
  if (e.button) return;
  nowDragged = false;
  nowDrag = { start: e.clientX, grip: e.clientX - nowButton.getBoundingClientRect().right, rest: nowRest() };
  nowButton.setPointerCapture(e.pointerId);
};
nowButton.onpointermove = (e) => {
  if (!nowDrag) return;
  if (Math.abs(e.clientX - nowDrag.start) > tolerance(e)) nowDragged = true;
  if (nowDragged) nowAt(e.clientX - nowDrag.grip, nowDrag.rest);
};
nowButton.onpointerup = () => {
  if (nowDragged && s.now !== null && s.now * innerWidth > nowDrag.rest - 24) setNow(null);
  nowDrag = null;
};
nowButton.onpointercancel = () => {
  nowDrag = null;
};
// After dragging a click follows too, that one does not count. From the keyboard (detail 0) always
nowButton.onclick = (e) => {
  if (!nowDragged || !e.detail) setNow(s.now === null ? 0.5 : null);
};
nowButton.onkeydown = (e) => {
  const step = { ArrowLeft: -0.05, ArrowRight: 0.05 }[e.key];
  if (!step) return;
  e.preventDefault();
  if (s.now === null && step > 0) return;
  const rest = nowRest();
  const x = (s.now === null ? rest : Math.max(s.now * innerWidth, nowMin())) + step * innerWidth; // from where you see it
  if (x >= rest) setNow(null);
  else nowAt(x, rest);
};
