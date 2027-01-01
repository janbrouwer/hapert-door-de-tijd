// The time slider with its arrows and years, and the card nearest to the chosen year.
import { yearAtPosition } from './time.js';
import { texts } from '../texts.js';
import { NOW, $, el } from './page.js';
import { cadastreYear, stories } from './load.js';
import { s } from './state.js';
import { onSlider } from '../stories/timeline.js';
import { setYear } from './year.js';

/** The user moves the time: the open card closes. The card of the place stays open, a parcel too, a ground layer as long as it is there in that year (setYear). */
export function selectYear(year) {
  setYear(year);
}

/** On the phone a year on or back, before the cadastre along the stories. */
function yearBeside(d) {
  if (s.year > cadastreYear || (s.year === cadastreYear && d > 0)) return s.year + d > NOW ? undefined : s.year + d;
  const old = [...stories.map((m) => m.year), cadastreYear].sort((a, b) => a - b);
  return d > 0 ? old.find((j) => j > s.year) : old.filter((j) => j < s.year).pop();
}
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
