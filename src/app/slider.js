// The time slider with its arrows and years, and the card nearest to the chosen year.
import { yearAtPosition } from './time.js';
import { nearestCard } from '../stories/place-years.js';
import { texts } from '../texts.js';
import { groundUniforms } from '../view/subsurface.js';
import { NOW, $, phone, el } from './page.js';
import { cadastreYear, stories } from './load.js';
import { s } from './state.js';
import { tileView } from '../view/landscape-view.js';
import { currentRow, onSlider } from '../stories/timeline.js';
import { markSelection, labels } from '../places/markers.js';
import { storyRow, refreshPhoto, clearSelection, openCard } from '../stories/open-card.js';
import { setYear } from './year.js';
import { fitLayout } from './layout.js';

export let restTimer;
/** The nearest card: an edge right away, large only when the slider rests for 200 ms. The row only scrolls when it is out of view.
 * With the card of the place open it only gets the edge and the row does not scroll, otherwise the open card goes out of view. Then the photo changes after those 200 ms. */
export function followSlider({ atOnce = false } = {}) {
  clearTimeout(restTimer);
  const k = nearestCard(currentRow(), s.year, onSlider);
  if (atOnce) {
    storyRow.setNearest(k?.id, true);
    if (k) storyRow.scrollTo(k.id, { animate: false });
    return k;
  }
  const ownCard = s.selection?.card?.about === true;
  const mark = (large) => {
    storyRow.setNearest(k?.id, large);
    if (k && !ownCard) storyRow.scrollTo(k.id, { ifNeeded: true });
  };
  mark(false);
  restTimer = setTimeout(() => {
    mark(!ownCard);
    refreshPhoto();
  }, 200);
  return k;
}
/** The user moves the time: the open card closes. The card of the place stays open, a parcel too, a ground layer as long as it is there in that year (setYear). */
export function selectYear(year) {
  const stays = () => groundUniforms.uLayer.value >= 0 || !!tileView.parcels?.selected;
  if (s.selection && !stays() && s.selection.card?.about !== true) {
    clearSelection();
    storyRow.open(null);
    markSelection();
    fitLayout();
  }
  if (s.follow) s.follow.photo = null; // from now on the large photo follows the slider
  labels.close(); // an open list still has the texts of the previous year
  setYear(year);
  if (!stays()) followSlider();
}

/** The previous or next story: beside the open card, or otherwise before or after the year on the slider. */
function beside(d) {
  const list = currentRow();
  const i = list.indexOf(s.selection?.card);
  if (i >= 0) return list[i + d];
  const withYear = list.filter((k) => k.year !== null);
  return d < 0 ? withYear.filter((k) => k.year < s.year).pop() : withYear.find((k) => k.year > s.year);
}
export function step(d, options) {
  const k = beside(d);
  if (k) openCard(k, options);
}
/** On the phone a year on or back, before the cadastre along the stories. */
function yearBeside(d) {
  if (s.year > cadastreYear || (s.year === cadastreYear && d > 0)) return s.year + d > NOW ? undefined : s.year + d;
  const old = [...stories.map((m) => m.year), cadastreYear].sort((a, b) => a - b);
  return d > 0 ? old.find((j) => j > s.year) : old.filter((j) => j < s.year).pop();
}
export function setArrows() {
  for (const [id, d, storyWord, year] of [
    ['previous', -1, texts.previousStory, texts.yearBack],
    ['next', 1, texts.nextStory, texts.yearForward],
  ]) {
    $(id).ariaLabel = phone.matches ? year : storyWord;
    $(id).disabled = (phone.matches ? yearBeside(d) : beside(d)) === undefined;
  }
}
for (const [id, d] of [
  ['previous', -1],
  ['next', 1],
])
  $(id).onclick = () => {
    if (!phone.matches) return step(d, { focus: false });
    const j = yearBeside(d);
    if (j !== undefined) selectYear(j);
  };
// Near now a step of the slider is less than a year: so the arrow keys go a year on or back themselves
$('slider').onkeydown = (e) => {
  const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
  if (!d || e.altKey || e.ctrlKey || e.metaKey) return;
  e.preventDefault();
  const j = yearBeside(d);
  if (j !== undefined) selectYear(j);
};
$('slider').oninput = (e) => selectYear(yearAtPosition(e.target.value / 1000, NOW, cadastreYear, stories));

for (const j of [cadastreYear, 1900, 1950, 2000])
  $('anchors').append(
    el('span', {
      textContent: j,
      className: j === 1900 || j === 2000 ? 'roomy' : '',
      style: `left:${onSlider(j) * 100}%`,
    }),
  );
$('anchors').append(
  el('span', { className: 'start', textContent: texts.prehistory }),
  el('span', { className: 'end', textContent: texts.now }),
);
