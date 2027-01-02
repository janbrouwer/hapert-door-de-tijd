// Opens and closes a card in the row or in the fixed spot, and keeps the selection right.
import { photoNearestYear } from './place-photos.js';
import { makeStoryRow } from './story-row.js';
import { icon } from '../photos/viewpoints.js';
import { texts } from '../texts.js';
import { sharedUniforms } from '../view/material.js';
import { groundUniforms } from '../view/subsurface.js';
import { $, narrow, landscapePhone, el, phone } from '../app/page.js';
import { data, sources, subsurface } from '../app/load.js';
import { s } from '../app/state.js';
import { tileView } from '../view/landscape-view.js';
import { timeline } from './timeline.js';
import { spotOf } from '../places/spots.js';
import { thumbnailOf, showPicture } from '../places/images.js';
import { photoOf } from './card.js';
import { markSelection } from '../places/markers.js';
import { setImage, setStandButton, yearLine, photoSource } from '../photos/card-photo.js';
import { showLarge } from '../photos/stand-here.js';
import { cardContent } from './card-content.js';
import { allButton, follow, showFollow } from './follow.js';
import { step, restTimer, followSlider } from '../app/slider.js';
import { setGroup, setYear, showYear } from '../app/year.js';
import { showLayerChoice } from '../view/view-modes.js';
import { setPanel } from '../app/panel.js';
import { flyToCard, stopFlight } from '../view/flight.js';
import { followSize, fitLayout } from '../app/layout.js';

export const storyRow = makeStoryRow($('story-row'), {
  select: (k) => openCard(k),
  image: (k) => {
    const address = thumbnailOf(k.photo);
    return address && ((img) => showPicture(img, sources[k.photo], address, pictureFailed));
  },
  content: (k) => cardContent(k, { step, closeButton, allButton, follow, flyToCard, openCard, showLarge, followSize }),
  center: () => narrow.matches,
  onlyOpen: () => landscapePhone.matches,
});

/** A remote picture did not load: from now on the photo has none, on the row, the open card and the pins. */
export function pictureFailed(source) {
  delete source.remoteImage;
  if (sources[s.follow?.photo] === source) s.follow.photo = null;
  const k = s.selection?.card;
  const shown = k?.about ? storyRow.card()?.querySelector('.enlarge')?.dataset.photo : k && photoOf(k);
  storyRow.withoutPictures(!!shown && sources[shown] === source);
  if (!s.beforePhoto) markSelection(); // in photo view nothing lights up; leaving it marks again
}

const closeButton = () =>
  el(
    'button',
    { type: 'button', className: 'close', ariaLabel: texts.close, onclick: dismiss },
    icon('m5 5 10 10m0-10L5 15'),
  );

/** The photo on the open card of the place follows the slider. The card itself stays: fold-outs stay open and you stay where you had scrolled. */
export function refreshPhoto() {
  const k = s.selection?.card;
  const card = k?.about === true ? storyRow.card() : undefined;
  const button = card?.querySelector('.enlarge');
  if (!button) return;
  const id = s.follow.photo ?? photoNearestYear(k.item, s.year, data);
  if (!id || id === button.dataset.photo) return;
  setImage(button, id);
  const standButton = card.querySelector('.stand-here');
  if (standButton) setStandButton(standButton, id);
  card.querySelector('.photo-year').textContent = yearLine(sources[id]);
  card.querySelector('.photo-source').replaceChildren(...photoSource(id));
}

/** Nothing selected any more. Our own idea is only off as long as the card says so. */
export const clearSelection = () => {
  s.selection = null;
  s.fittedTo = null;
  tileView.parcels?.select(null);
  sharedUniforms.uEvidence.value ||= 1;
  subsurface?.select(-1);
  showLayerChoice();
};

/** Opens a card: the year jumps along and the map flies to the spot. */
export function openCard(k, { fly = true, focus = true, evidence } = {}) {
  stopFlight(); // a flight to the previous card should not go on
  setGroup(null);
  if (phone.matches) setPanel(false);
  clearSelection();
  if (evidence !== undefined) sharedUniforms.uEvidence.value = evidence;
  clearTimeout(restTimer);
  s.selection = { card: k, building: spotOf(k) };
  storyRow.open(k.id);
  markSelection();
  if (k.year !== null) setYear(k.year);
  else showYear();
  fitLayout();
  if (focus) storyRow.card().querySelector('h2').focus({ preventScroll: true });
  if (fly && s.selection.building) flyToCard();
}

/** Closed, back to the size of the nearest card. What you follow stays. */
export function closeCard({ focus = false } = {}) {
  if (!s.selection) return;
  const k = s.selection.card;
  const layer = groundUniforms.uLayer.value;
  clearSelection();
  storyRow.open(null);
  if (k) {
    storyRow.setNearest(k.id, true);
    storyRow.scrollTo(k.id);
    if (focus) storyRow.focus(k.id);
  } else {
    followSlider();
    if (focus) $('legend').querySelector(`[data-layer="${layer}"]`)?.focus();
  }
  markSelection();
  fitLayout();
  showYear();
}

/** All stories again, at the year on the slider. */
export function showAll({ focus = false } = {}) {
  s.follow = null;
  clearSelection();
  storyRow.set(timeline);
  showFollow();
  markSelection();
  fitLayout();
  showYear();
  const k = followSlider({ atOnce: true });
  if (k && focus) storyRow.focus(k.id);
}
/** Every cross and Escape. */
export function dismiss() {
  if (s.follow) showAll({ focus: true });
  else closeCard({ focus: true });
}

$('follow-close').onclick = dismiss;

/** One selection at a time: a building, a ground layer or a parcel. With null nothing is selected and you follow nothing any more. */
export function selectBuilding(p) {
  if (p) follow(p);
  else if (s.selection || s.follow) showAll();
}
/** A tap on empty ground: nothing selected any more. A story from the row with all stories stays open, otherwise a reader loses it with one miss. */
export function letGo() {
  if (s.follow || !s.selection?.card) selectBuilding(null);
}

/** A card in the fixed spot that does not belong in the row: the row stays whole. */
export function showCard(label, className, title, ...parts) {
  if (phone.matches) setPanel(false);
  clearTimeout(restTimer);
  s.selection = {};
  const heading = el('h2', { textContent: title, tabIndex: -1 });
  const card = el(
    'div',
    { className, role: 'region', ariaLabel: label },
    el('div', { className: 'body' }, el('div', { className: 'top' }, heading, closeButton()), ...parts),
  );
  followSize(card);
  storyRow.showTemporary(card);
  markSelection();
  fitLayout();
  heading.focus({ preventScroll: true });
}
