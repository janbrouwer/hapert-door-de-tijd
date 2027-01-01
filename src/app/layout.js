// Measures the controls and the open card, so that nothing overlaps, and measures again when a size changes.
import { $, footer, timeBar, title, portraitPhone, landscapePhone, container } from './page.js';
import { s, shownView } from './state.js';
import { tileView } from '../view/landscape-view.js';
import { storyRow } from '../stories/open-card.js';
import { showYear } from './year.js';
import { showNow } from '../view/now-tab.js';
import { reselectCells } from '../view/extent.js';
import { fitSizes, flyToCard } from '../view/flight.js';

let touched = false; // until then you look where the link says, also when some height still changes while loading
for (const kind of ['pointerdown', 'keydown', 'wheel'])
  addEventListener(
    kind,
    () => {
      touched = true;
    },
    { capture: true, once: true, passive: true },
  );
export let covered = [];
let hadCard = false; // covered: the boxes of the controls, for the labels
/** Title, attribution, time bar and sheet are not always equally high: measure, so that nothing overlaps. */
export const fitLayout = () => {
  const style = document.documentElement.style;
  const open = !$('panel').hidden;
  for (const [name, part] of [
    ['--footer', footer],
    ['--time', timeBar],
  ])
    style.setProperty(name, `${part.offsetHeight}px`);
  style.setProperty('--header', `${title.getBoundingClientRect().bottom}px`); // limits the height of card and panel
  const card = storyRow.rect(); // only after the sizes above: those move the card
  style.setProperty('--sheet', `${open ? $('panel').offsetHeight : card ? card.bottom - card.top : 0}px`);
  tileView.measure();
  showNow();
  // Covered at the bottom: the time bar, or on an upright phone the panel or the open card
  const top =
    portraitPhone.matches && open
      ? $('panel').getBoundingClientRect().top
      : portraitPhone.matches && card
        ? card.top
        : timeBar.getBoundingClientRect().top;
  const old = tileView.bottomInset;
  const center = [tileView.viewWidth / 2, tileView.viewHeight / 2];
  const keepStill = touched && (!!card || hadCard) && old !== undefined;
  hadCard = !!card;
  const cameras = [s.view, shownView, s.flight?.from].filter(Boolean); // also the start of a flight, otherwise that jumps
  const before = keepStill && cameras.map((k) => tileView.ground(...center, k));
  tileView.setBottomInset(innerHeight - top);
  // A card that opens or closes does not move the landscape
  if (before)
    cameras.forEach((k, i) => {
      const after = tileView.ground(...center, k);
      k.x += before[i][0] - after[0];
      k.y += before[i][1] - after[1];
    });
  covered = [
    title,
    $('follow-close'),
    $('settings'),
    $('panel'),
    document.querySelector('.navigation'),
    timeBar,
    footer,
  ]
    .filter((e) => !e.hidden)
    .map((e) => e.getBoundingClientRect())
    .concat(card ?? []);
  // Held sideways the nearest card is on the left: 12 to 252 px, beside the bar
  if (landscapePhone.matches) {
    const r = timeBar.getBoundingClientRect();
    covered.push({ left: 12, right: 252, top: r.top, bottom: r.bottom });
  }
  reselectCells();
};
// Only count again when the map itself or a sheet over the map changes: otherwise an error message below the year disappears
let sheetContent = '';
export const sizeObserver = new ResizeObserver((resized) => {
  if (resized.some((g) => g.target === container)) storyRow.refit();
  fitLayout();
  const sheet = portraitPhone.matches && !$('panel').hidden ? $('panel') : storyRow.card();
  const content = sheet ? `${sheet.className} ${sheet.scrollHeight}` : '';
  if (content !== sheetContent || resized.some((g) => g.target === container)) showYear();
  sheetContent = content;
  // Turning, another window, or a title or attribution that gets higher only after the flight: then the card moves over the dot
  if (s.fittedTo !== null && !s.beforePhoto && s.fittedTo !== fitSizes()) flyToCard();
});

let measured;
/** Follow the height of the open card, for example when a fold-out opens. The previous one can go. */
export function followSize(card) {
  if (measured) sizeObserver.unobserve(measured);
  sizeObserver.observe((measured = card));
}
