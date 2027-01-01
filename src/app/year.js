// Setting the year, and the lines below it: how many buildings, what changed, and the group that lights up.
import { existsIn, yearText } from './time.js';
import { PHOTO_YEARS } from '../landscape/aerial-photo.js';
import { texts } from '../texts.js';
import { $ } from './page.js';
import { stories, cadastreYear, countedBuildings, subsurface, smooth, demo } from './load.js';
import { s } from './state.js';
import { tileView } from '../view/landscape-view.js';
import { inExtent, reselectCells } from '../view/extent.js';

/** Only what you see counts. That way you walk through the history of a single yard. */
const inView = () => {
  const visible = tileView.onScreen(s.view);
  return (p) => inExtent(p) && visible(p);
};

export function setYear(year) {
  if (year !== s.year) s.oldMapGone = false;
  if (year >= PHOTO_YEARS[0]) s.manual = null;
  s.year = year;
  const story = stories.find((m) => m.year === year);
  const reconstruction = year < cadastreYear ? (subsurface ? 'ground' : (story?.landscape ?? 'open')) : null;
  const layersChanged = subsurface?.setYear(year);
  const smoothChanged = smooth?.setYear(year, cadastreYear);
  if (layersChanged || smoothChanged) {
    tileView.followHeight();
    reselectCells();
  } // at another height other cells come into view
  tileView.setYear(year, reconstruction);
  showYear();
}
export function showYear() {
  const { year } = s;
  const story = stories.find((m) => m.year === year);
  const isVisible = inView();
  const inSight = countedBuildings.filter((p) => existsIn(p, year) && isVisible(p));
  const k = s.selection?.card;
  const fits = k && (k.year === null || k.year === year); // from photo mode a story can be open at another year
  const headline = (fits ? k.headline : null) ?? (story ? story.title : yearText(year)); // always true for what you see
  $('year').textContent = headline;
  $('year').classList.toggle('word', !/^\d{4}/.test(headline) || headline.length > 7); // a range such as 1901-2000 does not fit large on a phone
  $('story').textContent = story
    ? ''
    : year === cadastreYear
      ? demo
        ? texts.firstCadastralMap(inSight.length)
        : texts.buildingsLeft(inSight.length)
      : texts.buildingsInView(inSight.length);
}
