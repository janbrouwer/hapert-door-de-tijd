// Flights of the camera: to a spot, a card or a group, fitted to the free space on the screen.
import { title, portraitPhone, $, landscapePhone } from '../app/page.js';
import { s, shownView } from '../app/state.js';
import { tileView } from './landscape-view.js';
import { limitView, followView } from './extent.js';

/** The free space around the title and the controls, in pixels. */
function freeSpace() {
  const titleRect = title.getBoundingClientRect();
  const panelRect = $('panel').getBoundingClientRect();
  const top = landscapePhone.matches ? 52 : 0;
  const bottom = tileView.viewHeight - tileView.bottomInset;
  const r = tileView.viewWidth - 60; // 52: the buttons at the top, 60: compass and zoom
  const right = Math.min(
    r,
    $('settings').getBoundingClientRect().left,
    !portraitPhone.matches && panelRect.width ? panelRect.left : r,
  );
  return { titleRect, panelRect, top, bottom, r, right };
}
/** Without an open card the title and the panel are in a corner: the areas beside and below them. */
function freeAreas() {
  const { titleRect, panelRect, top, bottom, r, right } = freeSpace();
  const margin = 24;
  return [
    [0, titleRect.bottom, portraitPhone.matches ? r : right, bottom],
    [titleRect.right, top, right, bottom],
    [0, Math.max(titleRect.bottom, panelRect.bottom), r, bottom],
  ].map(([l, t, r, b]) => [l + margin, t + margin, r - margin, b - margin]);
}
/** Flies as close as possible with all buildings in view, measured as the camera sees them. */
export function flyToGroup(group) {
  const screenPosition = tileView.screenPosition(s.view);
  const points = group.flatMap((p) =>
    p.faces.flatMap(([, ring]) =>
      ring.map(([x, y, height]) => screenPosition({ x, y, groundLevel: p.groundLevel }, height)),
    ),
  );
  flyToFit(points, freeAreas(), 220);
}
/**
 * Flies so that the screen points (at the view of now) fit in the area [left, top, right, bottom] where they can be largest,
 * not closer than `minScale` meters. A fifth number at an area: that many times larger it has to get there to be chosen. The map does not turn. Returns false without a free area.
 */
function flyToFit(points, areas, minScale) {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  const ratioIn = ([l, t, r, b]) => (r > l && b > t ? Math.max((x1 - x0) / (r - l), (y1 - y0) / (b - t)) : Infinity);
  const closest = minScale / s.view.scale;
  const choice = (v) => Math.max(ratioIn(v), closest) * (v[4] ?? 1);
  const area = areas.reduce((a, b) => (choice(b) < choice(a) ? b : a));
  if (ratioIn(area) === Infinity) return false;
  const center = [tileView.viewWidth / 2, (tileView.viewHeight - tileView.bottomInset) / 2]; // the camera looks without perspective, so zooming scales everything around this point
  const f = Math.max(ratioIn(area), closest);
  const k = viewWith(
    { ...s.view, scale: s.view.scale * f },
    [(x0 + x1) / 2, (y0 + y1) / 2].map((v, i) => center[i] + (v - center[i]) / f),
    [(area[0] + area[2]) / 2, (area[1] + area[3]) / 2],
  );
  limitView(k);
  fly(k);
  return true;
}
/** View k, moved so that what is at screen position `from` gets to screen position `to`. */
export function viewWith(k, from, to) {
  const a = tileView.ground(...from, k);
  const b = tileView.ground(...to, k);
  return { ...k, x: k.x + a[0] - b[0], y: k.y + a[1] - b[1] };
}
export function fly(k) {
  s.flight = { from: { ...shownView }, start: performance.now() };
  Object.assign(s.view, k);
  followView();
}
/** Dragging, scrolling, pinching or a key: stay right where you are now. */
export function stopFlight() {
  s.fittedTo = null;
  if (!s.flight) return;
  s.flight = null;
  Object.assign(s.view, shownView);
  followView();
}
addEventListener(
  'keydown',
  (e) => {
    if (!s.beforePhoto && !e.target.closest?.('.stand-here, .enlarge')) stopFlight();
  },
  true,
);
