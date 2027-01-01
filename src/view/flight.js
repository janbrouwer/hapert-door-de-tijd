// Flights of the camera: to a spot, a card or a group, fitted to the free space on the screen.
import { s, shownView } from '../app/state.js';
import { tileView } from './landscape-view.js';
import { followView } from './extent.js';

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
