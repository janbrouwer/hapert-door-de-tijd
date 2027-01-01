// Entry of the viewer: connects the parts, puts what the link asks for on screen and starts drawing. The parts are in the folders beside this file.
import { findCard } from './stories/card.js';
import { sharedUniforms } from './view/material.js';
import { groundUniforms } from './view/subsurface.js';
import { $, container, title, footer, timeBar, phone } from './app/page.js';
import { buildings, subsurface, landscape } from './app/load.js';
import { s, shared, HEIGHT } from './app/state.js';
import { tileView } from './view/landscape-view.js';
import { timeline, general } from './stories/timeline.js';
import { spots } from './places/spots.js';
import { labels, markSelection } from './places/markers.js';
import { photoMode } from './photos/stand-here.js';
import { dismiss, storyRow, closeCard, openCard, selectBuilding } from './stories/open-card.js';
import { follow } from './stories/follow.js';
import { setArrows, followSlider } from './app/slider.js';
import { selectGroup, setYear } from './app/year.js';
import { setFactor, setViewMode, VIEWS, selectLayer } from './view/view-modes.js';
import { choosePanel, setPanel, largeScreen, closedBefore } from './app/panel.js';
import { setParcels, parcelsOn, selectParcel } from './view/parcel-switch.js';
import { setNow, nowButton, nowRest } from './view/now-tab.js';
import { setTrees } from './view/tree-switch.js';
import { followView, zoom } from './view/extent.js';
import { sizeObserver, fitLayout } from './app/layout.js';
import { currentLink } from './app/current-link.js';
import { draw } from './view/draw.js';
import './view/gestures.js';
import './app/sources-dialog.js';

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
  // One thing at a time: first the list of places, then the open card or what you follow, then the lit buildings, the panel and the comparison
  if (labels.close({ focus: true })) return;
  if (s.selection || s.follow) dismiss();
  else if (s.group) selectGroup(s.group.kind);
  else if (!$('panel').hidden) {
    choosePanel(false);
    $('settings').focus();
  } else if (s.now !== null) {
    setNow(null);
    nowButton.focus();
  }
});

for (const part of [container, title, footer, timeBar, $('panel')]) sizeObserver.observe(part);
phone.addEventListener('change', setArrows);
storyRow.set(timeline);
fitLayout();
if (shared.trees === 0) setTrees(false);
setFactor(shared.height ?? HEIGHT);
setViewMode(Math.max(0, VIEWS.indexOf(shared.view)));
setPanel(largeScreen.matches && !closedBefore());
setYear(s.year);
followView();
markSelection();
followSlider({ atOnce: true });
// The rest of the link: what you follow, the open story, the ground layer or the parcel
sharedUniforms.uEvidence.value = shared.evidence || 1; // our own idea (0) only with the card that says so, see openCard
const linkBuilding = shared.place && [...buildings, ...spots.values()].find((p) => p.id === shared.place);
const storyCard = shared.story && findCard(timeline, shared.story);
if (linkBuilding) {
  follow(linkBuilding, { card: shared.story, evidence: linkBuilding.evidence && shared.evidence, moveSlider: false });
  if (!shared.story) closeCard();
} else if (storyCard) openCard(storyCard, { fly: false });
const linkLayer = shared.layer && subsurface ? subsurface.units.findIndex((e) => e.code === shared.layer) : -1;
if (linkLayer >= 0 && !s.selection && !s.follow && !subsurface.hiddenAt(s.year).has(linkLayer)) selectLayer(linkLayer);
if (shared.now !== undefined) setNow(Math.min((shared.now / 100) * innerWidth, nowRest() || innerWidth) / innerWidth); // the chosen position, also beside an open card. On the phone that hides the tab, and then the rest is 0
if (shared.parcels && landscape.meta.hasParcels) {
  $('parcels').checked = true;
  setParcels().then(() => {
    if (!parcelsOn() || s.selection || s.follow || tileView.parcels.selected || groundUniforms.uLayer.value >= 0)
      return;
    const parcel = tileView.parcels.parcels.find((p) => p.name === shared.parcel);
    if (parcel) selectParcel(parcel);
  });
}

let lastLink = currentLink();
// On the clock instead of at every button: that way you see every change in one place, and Safari refuses more than 100 replaceState calls per 30 s
setInterval(() => {
  if (s.beforePhoto) return; /* the link stays the one of the story */
  const next = currentLink();
  if (next !== lastLink) {
    lastLink = next;
    history.replaceState(history.state, '', next);
  }
}, 500);
draw();

window.viewer = {
  photoMode,
  s,
  tileView,
  setYear,
  setViewMode,
  followView,
  zoom,
  selectBuilding,
  selectParcel,
  selectLayer,
  buildings,
  landscape,
  storyRow,
  openCard,
  general,
}; // for the browser console and for screenshot scripts; the viewer only reads whether it is there, in index.html
