// Connects photo mode to the map: what is prepared when you go and stand there, and what comes back afterwards.
import { photoRange } from '../places/links.js';
import { photosOf } from '../stories/place-photos.js';
import { makePhotoMode } from './photo-mode.js';
import { canStand } from './photo-pose.js';
import { sameSquares } from '../landscape/boundary.js';
import { sharedUniforms } from '../view/material.js';
import { PhotoCamera } from '../view/photo-camera.js';
import { $, reducedMotion, NOW, tolerance, pointerPosition } from '../app/page.js';
import { data, sources, demo, cadastreYear, buildings, landscape } from '../app/load.js';
import { s, shownView } from '../app/state.js';
import { tileView } from '../view/landscape-view.js';
import { earliestRange, buildingName, spots, mainOf, mainSpot } from '../places/spots.js';
import { imageOf } from '../places/images.js';
import { highlight, numbersOf, markSelection } from '../places/markers.js';
import { cardPhotos, photoHeading } from './card-photo.js';
import { refreshPhoto, pictureFailed } from '../stories/open-card.js';
import { follow } from '../stories/follow.js';
import { setYear } from '../app/year.js';
import { setFactor, setViewMode } from '../view/view-modes.js';
import { showParcelsMessage } from '../view/parcel-switch.js';
import { followView } from '../view/extent.js';
import { flyTo } from '../view/flight.js';
import { fitLayout } from '../app/layout.js';

/** A photo of card k large, with the other photos of that place to leaf through. If you can stand, you stand where the photographer stood. */
export function showLarge(id, k, spot) {
  const ofSpot = k.item ? photosOf(k.item, data, k.id.startsWith('photo:') ? cardPhotos(k) : []).map((f) => f.id) : [];
  const ids = ofSpot.includes(id) ? ofSpot : [id];
  const fromRange = spot && earliestRange(spot);
  photoMode.open(
    ids.map((f) => {
      const b = sources[f];
      return {
        source: b,
        image: imageOf(f),
        building: spot && !demo && canStand(b) ? spot : undefined,
        fromRange,
        name: spot ? buildingName(spots.get(mainOf(k.item)) ?? spot, photoRange(b)?.find(Number.isFinite)) : k.heading,
        year: photoHeading(b),
      };
    }),
    ids.indexOf(id),
  ); // the series is of the whole place, so the name too
}

/** Another year in photo mode: setYear lights up the followed building again, and here no building should light up. */
const setPhotoYear = (year) => {
  setYear(year);
  highlight([]);
};
const showLines = (active) => {
  for (const layer of [tileView.parcels, tileView.boundaries, tileView.viewArea])
    if (layer) layer.group.visible = active;
};
export const photoMode = makePhotoMode($('photo-mode'), {
  tileView,
  reducedMotion,
  cadastreYear,
  currentYear: NOW,
  setYear: setPhotoYear,
  tolerance,
  pictureFailed: (source) => pictureFailed(source), // read later: open-card.js imports this file back
  name: (p) => buildingName(mainSpot(p)),
  highlight: (p) => highlight(numbersOf(p)),
  buildingAt: (e, camera) =>
    buildings[tileView.pick(...pointerPosition(e), null, e.pointerType === 'mouse' ? 5 : 14, camera)],
  // Like a tap on the map. The year before it chooses the story nearest to it, the year after it puts the 3D model back
  showOnMap(building, year) {
    setYear(year);
    follow(building);
    setYear(year);
    refreshPhoto();
    flyTo(building);
  },
  camera: new PhotoCamera({
    origin: landscape.meta.origin,
    baseHeight: sharedUniforms.uBaseHeight.value,
    ground: (x, y) => (landscape.heightAt(x, y) - sharedUniforms.uBaseHeight.value) * sharedUniforms.uFactor.value,
  }),
  factor: { read: () => sharedUniforms.uFactor.value, set: (v) => setFactor(v) },
  prepare(building, photoYear) {
    s.extentFixed = true;
    s.beforePhoto = {
      view: { ...s.view },
      extent: s.extent,
      year: s.year,
      manual: s.manual,
      viewMode: s.viewMode,
      now: s.now,
      factor: sharedUniforms.uFactor.value,
      bottomInset: tileView.bottomInset,
      screen: `${innerWidth} ${innerHeight}`,
    };
    document.body.classList.add('photo-mode');
    s.now = null;
    setViewMode(0);
    setPhotoYear(photoYear);
    showLines(false);
    flyTo(building);
  },
  ready: () =>
    tileView.ready &&
    sameSquares(tileView.target.squares, s.extent.squares) &&
    !s.flight &&
    Math.abs(shownView.scale / s.view.scale - 1) < 0.01,
  restore() {
    const old = s.beforePhoto;
    s.beforePhoto = null;
    const center = () => tileView.ground(tileView.viewWidth / 2, tileView.viewHeight / 2, shownView);
    const here = center(); // what is in the middle of the view now
    setFactor(old.factor);
    s.manual = old.manual;
    setYear(old.year);
    s.now = old.now;
    setViewMode(old.viewMode); // the year first: that decides whether "Nu" is possible
    showLines(true);
    document.body.classList.remove('photo-mode');
    markSelection();
    fitLayout();
    // Only after measuring, because measuring can move the view. The attribution is still short until the old map is back:
    // with the bottom inset of then those two shifts cancel each other out
    if (old.screen === `${innerWidth} ${innerHeight}`) tileView.setBottomInset(old.bottomInset);
    const after = center();
    shownView.x += here[0] - after[0];
    shownView.y += here[1] - after[1]; // that stays there, also when the bottom inset is different again
    s.flight = { from: { ...shownView }, start: performance.now() };
    Object.assign(s.view, old.view); // and fly back from there
    if (reducedMotion.matches) Object.assign(shownView, s.view);
    s.extentFixed = false;
    s.extent = old.extent;
    if (!sameSquares(s.extent.squares, tileView.target.squares)) {
      tileView.select(s.extent);
      showParcelsMessage();
    }
    followView();
  },
});
