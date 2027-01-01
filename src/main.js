// Entry of the viewer: connects the parts, puts what the link asks for on screen and starts drawing. The parts are in the folders beside this file.
import { $, container, title, footer, timeBar } from './app/page.js';
import { buildings, landscape } from './app/load.js';
import { s } from './app/state.js';
import { tileView } from './view/landscape-view.js';
import { setYear } from './app/year.js';
import { followView, zoom } from './view/extent.js';
import { sizeObserver, fitLayout } from './app/layout.js';
import { draw } from './view/draw.js';
import './app/sources-dialog.js';

for (const part of [container, title, footer, timeBar, $('panel')]) sizeObserver.observe(part);
fitLayout();
setYear(s.year);
followView();

draw();

window.viewer = {
  s,
  tileView,
  setYear,
  followView,
  zoom,
  buildings,
  landscape,
}; // for the browser console and for screenshot scripts; the viewer only reads whether it is there, in index.html
