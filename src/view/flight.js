// Flights of the camera: to a spot, a card or a group, fitted to the free space on the screen.
import { existsIn } from '../app/time.js';
import { title, footer, portraitPhone, $, aboveCard, landscapePhone } from '../app/page.js';
import { s, shownView } from '../app/state.js';
import { tileView } from './landscape-view.js';
import { pointAtRd, onGround } from '../places/spots.js';
import { storyRow } from '../stories/open-card.js';
import { limitView, followView, clamp, pan } from './extent.js';

/** What a fitting flight depends on. Not on the height of the card: the picture stays put when a fold-out opens. */
export const fitSizes = () => [innerWidth, innerHeight, title.offsetHeight, footer.offsetHeight].join();

/** Flies in 800 ms so that the spot is in the middle of the view, to the right of or above the open card. Never zooms out. */
export function flyTo(p, down = 0) {
  const card = storyRow.rect();
  const k = { ...s.view, x: p.x, y: p.y, scale: Math.min(s.view.scale, 220) };
  const x =
    portraitPhone.matches || !card
      ? tileView.viewWidth / 2
      : Math.min(tileView.viewWidth - 80, Math.max(tileView.viewWidth / 2, card.right + 200));
  const y =
    portraitPhone.matches && card
      ? (title.getBoundingClientRect().bottom + card.top) / 2
      : (tileView.viewHeight - tileView.bottomInset) / 2;
  fly(viewWith(k, tileView.screenPosition(k)(p), [x, y + down]));
}
/** To the spot of the open card, or of the story itself if that has a location of its own. If that is unknown, the map stays put. At a photo with a viewpoint the dot, the view area and the subject fit together in the free space. */
export function flyToCard() {
  const z = s.viewArea;
  const card = storyRow.rect();
  const own = s.selection.card?.location;
  if (own) {
    const point = pointAtRd(own.rd);
    if (point) flyTo(point, 28);
    return;
  } // 28: room for the second line of the label, below the title
  if (!z) return flyTo(s.selection.building);
  s.fittedTo = fitSizes();
  const screenPosition = tileView.screenPosition(s.view);
  const p = z.building;
  const built = existsIn(p, s.year);
  const ground = [...z.points.map(onGround), p, s.selection.building]; // also the building of the card: at the postcard of the gate the kasteeltje
  const points = [
    ...ground.map((g) => screenPosition(g)),
    ...(p.faces ?? []).flatMap(([, ring]) =>
      ring.map(([x, y, height]) => screenPosition({ x, y, groundLevel: p.groundLevel }, built ? height : 0)),
    ),
  ];
  const { titleRect, panelRect, top, right, bottom } = freeSpace();
  // 30: 12 between the dot and the heading, plus half the dot. 24: room for the dot on the other sides
  // Above the card: below the heading. Only when it gets more than twice as small there, it goes beside it, below the button Weergave
  const topRight = () => $('settings').getBoundingClientRect().bottom + 24;
  const rightLimit = panelRect.width ? panelRect.left : tileView.viewWidth; // after turning a tablet the panel can still be open
  const fits =
    card && aboveCard()
      ? flyToFit(
          points,
          [
            [24, titleRect.bottom + 30, rightLimit - 24, card.top - 24],
            [titleRect.right + 30, topRight(), rightLimit - 24, card.top - 24, 2],
          ],
          100,
        )
      : flyToFit(
          points,
          card
            ? [
                [card.right + 24, titleRect.bottom + 30, right - 24, bottom - 24],
                [Math.max(card.right, titleRect.right) + 24, top + 24, right - 24, bottom - 24],
              ]
            : freeAreas(),
          220,
        );
  if (!fits) flyTo(p);
}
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
// First: Escape can start a flight again itself. In photo mode the map flies on, and Enter on the stand-here button or on the photo during the flight back must not stop it halfway
addEventListener(
  'keydown',
  (e) => {
    if (!s.beforePhoto && !$('photo-mode').open && !e.target.closest?.('.stand-here, .enlarge')) stopFlight();
  },
  true,
);

/** On an upright phone: if the selected building lies under the card, pan the view just enough. */
export function keepVisible(p) {
  if (!portraitPhone.matches) return;
  const [x, y] = tileView.screenPosition(s.view)(p);
  const free = tileView.viewHeight - tileView.bottomInset - 60; // 60: the row with the compass
  const target = clamp(y, Math.min(title.getBoundingClientRect().bottom + 40, free), free);
  if (x >= 0 && x <= tileView.viewWidth && y >= 0 && y <= tileView.viewHeight && target !== y) pan([x, y], [x, target]);
}
