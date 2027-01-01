// What the viewer shows now: the state `s` that the parts share, with the values of the link as its start, and the view of the camera.
import { readLink } from './share-link.js';
import { yearAtPosition, positionOfYear } from './time.js';
import { NOW } from './page.js';
import {
  maxLevel,
  right,
  left,
  top,
  bottom,
  landscape,
  demo,
  cadastreYear,
  stories,
  minLevel,
  areaSize,
} from './load.js';

export const maxScale = Math.min(400 * 2 ** maxLevel, Math.max(right - left, top - bottom)) * 1.15;

export const SLOPED = 0.62;
export const FROM_ABOVE = 1.5; // tilt angle in radians
// Real data starts with the whole area of now on the aerial photo, the demo zoomed in on 1932. A link goes first
export const shared = readLink(location.search);
export const [originX, originY] = landscape.meta.origin ?? [0, 0]; // the link holds RD: the origin of the landscape shifts along with the area
export const DEGREES = 180 / Math.PI;
const startYear =
  shared.year === undefined
    ? demo
      ? 1932
      : NOW
    : yearAtPosition(positionOfYear(shared.year, NOW, cadastreYear), NOW, cadastreYear, stories);
export const MIX = demo ? 0 : 1;
export const HEIGHT = 1; // what is set like this does not go in the link
export const s = {
  year: startYear,
  group: null,
  viewMode: 0,
  mix: shared.photo === undefined ? MIX : shared.photo / 100,
  manual: shared.manual ?? null,
  now: null,
  selection: null,
  follow: null,
  extent: { n: minLevel },
  beforePhoto: null, // in photo mode: the state from before
  extentFixed: false, // in photo mode and on the way back only followView selects the cells
  fittedTo: null, // the sizes the last flight was fitted to, until you move the map yourself
  flight: null, // { from, start } while the map flies
  oldMapGone: false, // the old map cannot be reached: do not keep trying until you choose another year, or use the slider or a name
  viewArea: null, // what the photographer of the open photo saw, set by markSelection
  view: {
    x: shared.x === undefined ? (left + right) / 2 : shared.x - originX,
    y: shared.y === undefined ? (bottom + top) / 2 : shared.y - originY,
    scale: shared.width ?? (demo ? 400 : maxScale * 0.7),
    turn: shared.bearing === undefined ? 1.05 : (90 - shared.bearing) / DEGREES,
    tilt: shared.pitch === undefined ? SLOPED : (90 - shared.pitch) / DEGREES,
  },
};
// Which cells are there also depends on how you got there (followView switches only well past the edge), so the link holds that separately
if (shared.tiles) {
  const [n, X, Y] = shared.tiles.split('_').map(Number);
  const cellSize = 100 * 2 ** n;
  const size = 4 * cellSize;
  const [x, y] = [X - originX, Y - originY].map((v) =>
    Math.max(0, Math.min(areaSize - size, Math.round(v / cellSize) * cellSize)),
  );
  if (n >= minLevel && n <= maxLevel) s.extent = { n, size, x, y };
}
export const shownView = { ...s.view }; // where the camera is now; it moves smoothly to s.view
