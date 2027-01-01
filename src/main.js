// Entry of the viewer: connects the parts, puts what the link asks for on screen and starts drawing. The parts are in the folders beside this file.
import { $, container, title, footer, timeBar } from './app/page.js';
import { buildings, landscape } from './app/load.js';
import { s, shared, HEIGHT } from './app/state.js';
import { tileView } from './view/landscape-view.js';
import { setYear } from './app/year.js';
import { setFactor, setViewMode, VIEWS } from './view/view-modes.js';
import { setPanel, largeScreen, closedBefore } from './app/panel.js';
import { followView, zoom } from './view/extent.js';
import { sizeObserver, fitLayout } from './app/layout.js';
import { draw } from './view/draw.js';
import './view/gestures.js';
import './app/sources-dialog.js';

for (const part of [container, title, footer, timeBar, $('panel')]) sizeObserver.observe(part);
fitLayout();
setFactor(shared.height ?? HEIGHT);
setViewMode(Math.max(0, VIEWS.indexOf(shared.view)));
setPanel(largeScreen.matches && !closedBefore());
setYear(s.year);
followView();

draw();

window.viewer = {
  s,
  tileView,
  setYear,
  setViewMode,
  followView,
  zoom,
  buildings,
  landscape,
}; // for the browser console and for screenshot scripts; the viewer only reads whether it is there, in index.html
