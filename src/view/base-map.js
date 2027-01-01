// What lies on the terrain: map, old map or aerial photo, the slider between them, and the attribution that goes with it.
import {
  photoMix,
  photoGrayness,
  reliefStrength,
  photoYearFor,
  PHOTO_YEARS,
  photoLabel,
} from '../landscape/aerial-photo.js';
import { oldMapYearFor, oldMapDateText, oldMapLabel } from '../landscape/old-map.js';
import { texts } from '../texts.js';
import { sharedUniforms } from './material.js';
import { NOW, $, el } from '../app/page.js';
import { demo, cadastreYear, landscape, sources, datasets } from '../app/load.js';
import { s } from '../app/state.js';
import { tileView } from './landscape-view.js';
import { nowPossible, showNow } from './now-tab.js';
import { sourceLabel } from '../places/source-label.js';

/** Roofs do not show the photo in certainty and period, and not on the imitated photo. */
const photoOnRoofs = () => !demo && (s.viewMode === 0 || s.viewMode === 3) && sharedUniforms.uPhoto.value > 0;
/** Sets the photo and the old map, and only requests what can be seen. */
export function showBaseMap() {
  if (!nowPossible()) s.now = null;
  const open = s.now !== null;
  // Open: the map always on the left. A cell has room for one photo, and that is now the one on the right
  const { shown, roofs } = open ? { shown: 0, roofs: 0 } : photoMix(s.year, cadastreYear, s.mix, s.manual);
  sharedUniforms.uTerrainPhoto.value = s.beforePhoto ? 0 : shown;
  sharedUniforms.uPhoto.value = roofs;
  sharedUniforms.uGrayness.value = photoGrayness(s.year);
  const { heightYear } = landscape.meta;
  sharedUniforms.uReliefFit.value = heightYear ? reliefStrength(s.year, heightYear) : 0; // before setPhoto: that loads the relief
  // Before setPhoto: with the comparison open the relief of the right is needed too
  tileView.comparison = open
    ? {
        from: s.now,
        uniformValues: {
          uYear: NOW,
          uTerrainPhoto: 1,
          uPhoto: 1,
          uGrayness: 0,
          uShowOldMap: 0,
          uReliefFit: heightYear ? reliefStrength(NOW, heightYear) : 0,
          uViewMode: s.viewMode === 3 ? 3 : 0,
        },
      }
    : null;
  tileView.setPhoto(
    open ? photoYearFor(NOW, cadastreYear) : shown > 0 || photoOnRoofs() ? photoYearFor(s.year, cadastreYear) : null,
  );
  tileView.setOldMap(
    s.beforePhoto || demo || s.oldMapGone || shown >= 1
      ? null
      : oldMapYearFor(s.year, cadastreYear, landscape.meta.mapFrom),
  );
  $('mix').value = Math.round(shown * 100);
  const percent = Number($('mix').value); // the slider rounds to its steps
  $('mix').setAttribute(
    'aria-valuetext',
    percent === 0 ? texts.map : percent === 100 ? texts.aerialPhoto : texts.photoOverMap(percent),
  );
  $('map').setAttribute('aria-pressed', percent === 0);
  $('photo').setAttribute('aria-pressed', percent === 100);
  for (const id of ['map', 'mix', 'photo']) $(id).disabled = s.year < cadastreYear || open;
  showAttribution();
  showNow();
}
/** If the photo service cannot be reached, the map comes back with a short message. */
tileView.onPhotoError = () => {
  if (!tileView.photoYear) return;
  s.now = null;
  s.mix = 0;
  showBaseMap();
  $('change').textContent = texts.aerialPhotoUnreachable;
};
/** And if the old map cannot be reached, the drawn one. */
tileView.onOldMapImage = () => showAttribution();
tileView.onOldMapError = () => {
  if (s.oldMapGone) return;
  s.oldMapGone = true;
  showBaseMap();
  $('change').textContent = texts.oldMapUnreachable;
};
/** The user chose a mix, from 0 (map) to 1 (aerial photo). */
function selectMix(mix) {
  s.mix = mix;
  s.manual = s.year < PHOTO_YEARS[0] ? s.year : null;
  s.oldMapGone = false;
  showBaseMap();
}
$('map').onclick = () => selectMix(0);
$('photo').onclick = () => selectMix(1);
$('mix').oninput = (e) => selectMix(e.target.value / 100);

/** On screen only what requires attribution (not CC0 or public domain), with a short name. Everything is under Bronnen. */
const SHORT = {
  ahn5: texts.heightSource,
  'brk-percelen': texts.parcelSource,
  'brk-bestuurlijke-gebieden': texts.municipalitySource,
};
const credited = datasets.filter(([, b]) => !['CC0-1.0', 'public-domain'].includes(b.license));
function showAttribution() {
  const wanted = tileView.oldMapYear;
  $('loading').textContent = texts.mapLoading(oldMapDateText(wanted));
  $('loading').hidden = !wanted || tileView.oldMapInView() === wanted;
  const shown = sharedUniforms.uTerrainPhoto.value;
  const photo = tileView.photoYear && shown > 0; // does a photo lie on the terrain?
  const link = (b, text = sourceLabel(b.attribution)) =>
    el('a', { href: b.url, target: '_blank', rel: 'noopener', textContent: text });
  const { demo } = landscape.meta;
  if (demo) {
    $('attribution').textContent = photo ? texts.demoPhotoAttribution : texts.demoAttribution;
    return;
  }
  const { heightYear } = landscape.meta; // the terrain is from then in every year, also in a reconstruction
  const oldMap = tileView.oldMapInView(); // what is there, not what was requested
  // With the comparison open: the photo of now on the right, on the left the old map is there already
  const label =
    tileView.photoYear && (s.now === null ? photoLabel(s.year, shown, photoOnRoofs()) : photoLabel(NOW, 1, 1));
  const { mapFrom, mapYear } = landscape.meta; // the BGT is on screen when the map can be seen (partly), from mapFrom on
  const parts = [
    ...(heightYear
      ? [
          oldMap !== null && s.year < heightYear
            ? texts.heightAndReliefOf(heightYear, s.year)
            : texts.heightOf(heightYear),
        ]
      : []),
    ...credited.filter(([id]) => !label || id !== 'luchtfoto-pdok').map(([id, b]) => link(b, SHORT[id])),
    ...(shown < 1 && mapYear && s.year >= mapFrom ? [texts.mapOf(mapYear)] : []),
    ...(oldMap === null ? [] : [link(sources.topotijdreis, oldMapLabel(oldMap))]),
    ...(label ? [link(sources['luchtfoto-pdok'], label)] : []),
  ];
  $('attribution').replaceChildren(...parts.flatMap((d, i) => (i ? [', ', d] : [d])));
}
