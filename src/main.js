// Entry of the viewer: connects the parts, puts what the link asks for on screen and starts drawing. The parts are in the folders beside this file.
import { findCard } from './stories/card.js';
import { sharedUniforms } from './view/material.js';
import { $, container, title, footer, timeBar, phone } from './app/page.js';
import { buildings, landscape } from './app/load.js';
import { s, shared, HEIGHT } from './app/state.js';
import { tileView } from './view/landscape-view.js';
import { timeline, general } from './stories/timeline.js';
import { markSelection } from './places/markers.js';
import { dismiss, storyRow, openCard, selectBuilding } from './stories/open-card.js';
import { setArrows, followSlider } from './app/slider.js';
import { selectGroup, setYear } from './app/year.js';
import { setFactor, setViewMode, VIEWS } from './view/view-modes.js';
import { choosePanel, setPanel, largeScreen, closedBefore } from './app/panel.js';
import { setNow, nowButton } from './view/now-tab.js';
import { followView, zoom } from './view/extent.js';
import { sizeObserver, fitLayout } from './app/layout.js';
import { draw } from './view/draw.js';
import './view/gestures.js';
import './app/sources-dialog.js';

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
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
setFactor(shared.height ?? HEIGHT);
setViewMode(Math.max(0, VIEWS.indexOf(shared.view)));
setPanel(largeScreen.matches && !closedBefore());
setYear(s.year);
followView();
markSelection();
followSlider({ atOnce: true });
// The rest of the link: what you follow, the open story, the ground layer or the parcel
sharedUniforms.uEvidence.value = shared.evidence || 1; // our own idea (0) only with the card that says so, see openCard
const storyCard = shared.story && findCard(timeline, shared.story);
if (storyCard) openCard(storyCard, { fly: false });

draw();

window.viewer = {
  s,
  tileView,
  setYear,
  setViewMode,
  followView,
  zoom,
  selectBuilding,
  buildings,
  landscape,
  storyRow,
  openCard,
  general,
}; // for the browser console and for screenshot scripts; the viewer only reads whether it is there, in index.html
