// Setting the year, and the lines below it: how many buildings, what changed, and the group that lights up.
import { followText } from '../places/links.js';
import { existsIn, yearText, positionOfYear, countChanges } from './time.js';
import { PHOTO_YEARS } from '../landscape/aerial-photo.js';
import { texts } from '../texts.js';
import { sharedUniforms } from '../view/material.js';
import { groundUniforms } from '../view/subsurface.js';
import { NOW, $, el } from './page.js';
import { stories, cadastreYear, countedBuildings, subsurface, smooth, demo, sources } from './load.js';
import { s } from './state.js';
import { tileView } from '../view/landscape-view.js';
import { closeCard, selectBuilding } from '../stories/open-card.js';
import { showName } from '../stories/follow.js';
import { selectYear, setArrows } from './slider.js';
import { showShape, showLegend } from '../view/view-modes.js';
import { showBaseMap } from '../view/base-map.js';
import { inExtent, reselectCells } from '../view/extent.js';
import { showTreesMessage } from '../view/tree-switch.js';
import { fly, flyToGroup } from '../view/flight.js';
import { sourceSeries } from '../places/source-label.js';

/** Only what you see counts. That way you walk through the history of a single yard. */
const inView = () => {
  const visible = tileView.onScreen(s.view);
  return (p) => inExtent(p) && visible(p);
};
/** Years in which something changes anywhere in the area, also when the year is uncertain. Not only in view: then the number would change with the zoom. */
function changes() {
  const years = new Set([...stories.map((m) => m.year), cadastreYear]);
  for (const p of countedBuildings) {
    if (p.from > cadastreYear && Number.isFinite(p.from)) years.add(p.from);
    if (p.to > cadastreYear && p.to <= NOW) years.add(p.to);
  }
  return [...years].sort((a, b) => a - b);
}
const lastChange = () =>
  changes()
    .filter((j) => j <= s.year)
    .pop();

/** The buildings tapped below the year light up. group: { kind: 'from' or 'to', year }, or null. */
export function setGroup(group) {
  s.group = group;
  sharedUniforms.uHighlightYears.value.set(
    group?.kind === 'from' ? group.year : 0.5,
    group?.kind === 'to' ? group.year : 0.5,
  );
}
export function selectGroup(kind) {
  const line = $('change');
  const hadFocus = line.contains(document.activeElement); // Escape can also come from the map or the slider
  if (s.group) {
    const { year, backTo, flownTo } = s.group;
    setGroup(null);
    selectYear(year);
    if (Object.keys(flownTo).every((k) => flownTo[k] === s.view[k])) fly(backTo); // looked further yourself: then you stay there
  } else {
    if (tileView.parcels?.selected) closeCard(); // otherwise the card of the parcel lies over the buildings
    const year = lastChange();
    const group = countedBuildings.filter((p) => p[kind] === year);
    const backTo = { ...s.view };
    setGroup({ kind, year });
    selectYear(year);
    flyToGroup(group);
    Object.assign(s.group, { backTo, flownTo: { ...s.view } });
  }
  if (hadFocus) (line.querySelector(`[data-kind="${kind}"]`) ?? line.querySelector('button') ?? $('landscape')).focus(); // the button with the focus has been replaced
}
function groupButton(kind, ...content) {
  const button = el('button', { type: 'button', onclick: () => selectGroup(kind) }, ...content);
  button.dataset.kind = kind;
  return button;
}
/** Only replace when something else comes: this runs at every slide, and the focus must stay. */
function setLine(...parts) {
  const next = el('span', {}, ...parts);
  if ($('change').innerHTML !== next.innerHTML) $('change').replaceChildren(...next.childNodes);
}

export function setYear(year) {
  if (year !== s.year) s.oldMapGone = false;
  if (s.group && year !== s.group.year) setGroup(null);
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
  if (subsurface?.hiddenAt(year).has(groundUniforms.uLayer.value)) selectBuilding(null); // that layer was not there yet
  tileView.setYear(year, reconstruction);
  showTreesMessage();
  showShape();
  showLegend();
  showBaseMap();
  showYear();
}
export function showYear() {
  showName();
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
  $('slider').value = Math.round(positionOfYear(year, NOW, cadastreYear) * 1000);
  $('slider').setAttribute('aria-valuetext', headline);
  const last = lastChange();
  const counts = countChanges(countedBuildings, last);
  const parts = [
    ['from', texts.added],
    ['to', texts.removed],
  ]
    .filter(([kind]) => counts[kind].count)
    .map(([kind, word]) => [
      kind,
      texts.withUncertain(`${texts.buildingCount(counts[kind].count)} ${word}`, counts[kind]),
    ]);
  const followed = !s.selection?.card || s.selection.building === s.follow?.building ? s.follow?.text : null; // at the card of a part this says nothing about the whole place
  $('when-text').textContent = !followed
    ? ''
    : year < s.follow.lifespan.from
      ? texts.notBuiltYet
      : year > s.follow.lifespan.to
        ? texts.demolished
        : '';
  setLine(
    ...(s.group
      ? [groupLine()]
      : story
        ? [texts.storySource(sourceSeries([story.source].flat().map((b) => sources[b])).map((r) => r.text))]
        : followed && !$('when-text').textContent
          ? [followText(year, followed)]
          : last <= cadastreYear
            ? [
                year === cadastreYear
                  ? demo
                    ? texts.allOfCadastralMap
                    : texts.vanishedBuildingsMissing
                  : texts.noChangesAfter(cadastreYear),
              ]
            : [
                last === year ? texts.changesThisYear : texts.lastChangeIn(last),
                ...parts.flatMap(([kind, text], i) => [i ? ', ' : null, s.follow ? text : groupButton(kind, text)]),
              ]),
  );
  setArrows();
}

/** As long as a group lights up: a pressed button with a cross. */
function groupLine() {
  const { kind, year } = s.group;
  const counts = countChanges(countedBuildings, year)[kind];
  const n = counts.count;
  const text = kind === 'to' ? texts.lastSeen(n) : texts.newBuildings(n);
  const button = groupButton(
    kind,
    texts.withUncertain(text, counts),
    el('span', { ariaHidden: 'true', textContent: '\u00a0✕' }),
  );
  button.setAttribute('aria-pressed', 'true');
  return button;
}
