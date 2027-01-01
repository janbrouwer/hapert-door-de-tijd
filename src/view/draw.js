// Draws every frame: moves the camera to its goal, then the landscape, the dots and the labels.
import { reducedMotion, aboveCard, $ } from '../app/page.js';
import { s, shownView } from '../app/state.js';
import { tileView } from './landscape-view.js';
import { onGround } from '../places/spots.js';
import { viewpoints, labels } from '../places/markers.js';
import { nowRect } from './now-tab.js';
import { isClosest, inExtent } from './extent.js';
import { covered } from '../app/layout.js';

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
  const toScreen = tileView.screenPosition(shownView);
  const coveredNow = [...covered, nowRect];
  // Outside the extent there is no land, so no dot or name hanging in the air there either
  const onLand = (p, on) => (!tileView.shown || inExtent(p, tileView.shown) ? toScreen(p, on) : [-9999, -9999]);
  // First the dots: the names stay clear of them, and of the view area. In photo mode both layers are hidden
  const keepFree = viewpoints.draw(onLand, tileView.viewWidth, tileView.viewHeight, coveredNow);
  if (s.viewArea) keepFree.push(s.viewArea.points.map((p) => toScreen(onGround(p))));
  labels.draw(
    onLand,
    tileView.viewWidth,
    tileView.viewHeight,
    coveredNow,
    keepFree,
    !!s.viewArea && aboveCard(),
    isClosest(shownView),
  );
  if (tileView.error) {
    console.error(tileView.error);
    tileView.error = null;
  }
  $('load-failed').hidden = !tileView.failed; // a next extent asks again
  requestAnimationFrame(draw);
}
