// Draws every frame: moves the camera to its goal, then the landscape, the dots and the labels.
import { reducedMotion, $ } from '../app/page.js';
import { s, shownView } from '../app/state.js';
import { tileView } from './landscape-view.js';

export function draw() {
  if (s.flight && !reducedMotion.matches) {
    const t = Math.min(1, (performance.now() - s.flight.start) / 800);
    const e = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
    for (const k of Object.keys(shownView))
      shownView[k] =
        k === 'scale'
          ? s.flight.from[k] * (s.view[k] / s.flight.from[k]) ** e
          : s.flight.from[k] + (s.view[k] - s.flight.from[k]) * e;
    if (t === 1) s.flight = null;
  } else {
    s.flight = null;
    for (const k of Object.keys(shownView))
      shownView[k] += (s.view[k] - shownView[k]) * (reducedMotion.matches ? 1 : 0.22);
  }
  const moving =
    !!s.flight ||
    Object.keys(shownView).some(
      (k) => Math.abs(shownView[k] - s.view[k]) > (k === 'turn' || k === 'tilt' ? 0.01 : 0.01 * shownView.scale),
    ); // radians and meters
  tileView.draw(shownView, moving);
  if (tileView.error) {
    console.error(tileView.error);
    tileView.error = null;
  }
  $('load-failed').hidden = !tileView.failed; // a next extent asks again
  requestAnimationFrame(draw);
}
