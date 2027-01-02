// The switch for the trees and the line under it that says from which year they stand.
import { texts } from '../texts.js';
import { $ } from '../app/page.js';
import { landscape } from '../app/load.js';
import { s } from '../app/state.js';
import { tileView } from './landscape-view.js';
import { inYear } from './trees.js';

$('trees-section').hidden = !landscape.meta.trees;
export const treesOn = () => $('trees').checked;
export function showTreesMessage() {
  const { trees } = landscape.meta;
  const text = trees && treesOn() && !inYear(s.year, trees.years[0]) ? texts.treesFromYear(trees.years[0]) : '';
  $('trees-message').textContent = text;
  $('trees-message').hidden = !text;
}
export function setTrees(on = treesOn()) {
  $('trees').checked = on;
  tileView.trees?.set(on);
  showTreesMessage();
}
$('trees').onchange = () => setTrees();
