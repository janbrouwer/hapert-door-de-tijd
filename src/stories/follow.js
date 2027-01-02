// Following one building or place: only its cards in the row, the button for all cards, and its years on the slider.
import { BAG_NUMBER, aboutItem, stopYears, hasPicture } from '../places/links.js';
import { nearestCard, lifespan } from './place-years.js';
import { placeCards, mostImportant } from './place-cards.js';
import { findCard } from './card.js';
import { texts } from '../texts.js';
import { NOW, landscapePhone, el, $ } from '../app/page.js';
import { data, sources, cadastreYear, demo } from '../app/load.js';
import { s } from '../app/state.js';
import { general, onSlider, currentRow } from './timeline.js';
import { mainSpot, spotAddresses, buildingName, spotOf } from '../places/spots.js';
import { markSelection } from '../places/markers.js';
import { openCard, refreshPhoto, storyRow } from './open-card.js';
import { restTimer, followSlider } from '../app/slider.js';
import { setYear, showYear } from '../app/year.js';
import { keepVisible } from '../view/flight.js';
import { fitLayout } from '../app/layout.js';

/** Only this building or place in the row, with its own card open (or `card`, from a link). If `p` is a part of a place, you follow the whole place and the story of that part opens.
 * At another place and at every tap on a part the slider jumps to the year of the story nearest to the chosen year, except when you open a link (moveSlider: false). The map does not fly there. */
export function follow(p, { card, evidence, moveSlider = true } = {}) {
  const spot = mainSpot(p);
  const storyCard =
    moveSlider && (spot !== p || s.follow?.tapped !== p)
      ? nearestCard(
          general.filter((k) => k.item === p.place?.id),
          s.year,
          onSlider,
        )
      : null;
  const place = spot.place;
  const mapData = place ? spot.mapData : spot;
  const { addresses, former } = spotAddresses(spot);
  const list = placeCards(place?.id ?? spot.id, data, {
    name: buildingName(spot),
    mapData,
    addresses: addresses.map((a) => a.address),
    former,
    inBag: BAG_NUMBER.test(spot.id),
    onTop: card,
  });
  const { events: own } = aboutItem(spot.id, data, mapData);
  const photo = s.follow?.building === spot ? s.follow.photo : hasPicture(sources[place?.photo]) ? place.photo : null; // after sliding the opening photo does not come back
  s.follow = { building: spot, tapped: p, cards: list, lifespan: lifespan(place, mapData), photo, text: null };
  if (!place || place.kind === 'building') {
    // an event or area is not built or demolished
    const years = (d, fallback) =>
      d ? [d.earliest ?? -Infinity, d.latest ?? Infinity] : (fallback ?? [-Infinity, Infinity]);
    s.follow.text = {
      events: own,
      stops: stopYears(own, cadastreYear, NOW),
      fromRange: years(place?.start, spot.fromRange),
      toRange: years(place?.end, spot.toRange ?? [spot.to, spot.to]),
      inBag: (demo && !place) || BAG_NUMBER.test(spot.id),
    };
  }
  // First only what matters. If a dot or link asks for another card, the whole row is open
  const wantedId =
    card ?? (spot === p || !moveSlider ? undefined : (storyCard?.id ?? list.find((k) => k.item === p.place?.id)?.id)); // tapping a part opens the story of that part, also without a year
  const requested = findCard(list, wantedId);
  const shortRow = mostImportant(list);
  s.follow.visible = landscapePhone.matches || (requested && !shortRow.includes(requested)) ? list : shortRow;
  const { year } = s;
  s.selection = null;
  setRow();
  showFollow();
  openCard(requested ?? list[0], { fly: false, evidence });
  if (storyCard)
    setYear(storyCard.year); // after openCard: that clears the selected ground layer, otherwise setYear stops following
  else if (!requested && s.year !== year) setYear(year); // a place with only one card: the year of the link stays
  refreshPhoto(); // the card was made before the year jumped
  if (moveSlider) keepVisible(p);
}

/** The button that opens and closes the row, or null when there is nothing to show or hide. It does not fit on a phone held sideways.
 * where: 'more' for the box in the row, 'body' for the card of the place. After a tap the button in the same spot gets the focus. */
export function allButton(where) {
  const { cards: all, visible } = s.follow;
  if (landscapePhone.matches || mostImportant(all).length === all.length) return null;
  const open = visible === all;
  return el('button', {
    type: 'button',
    className: 'all',
    textContent: open ? texts.onlyMostImportant : texts.allCards(all.length - 1),
    ariaExpanded: String(open),
    onclick: () => showAllCards(!open, { focus: where }),
  });
}
/** The row of what you follow, with the button in it. */
function setRow() {
  storyRow.set(s.follow.visible, allButton('more'));
}
/** The row open or closed. The year and the map stay, and the open card too if it is still in the row. */
function showAllCards(open, { focus } = {}) {
  clearTimeout(restTimer);
  const scrolled = storyRow.card()?.scrollTop;
  s.follow.visible = open ? s.follow.cards : mostImportant(s.follow.cards);
  setRow();
  const k = s.selection?.card;
  if (k) {
    s.selection.card = s.follow.visible.includes(k) ? k : s.follow.visible[0];
    s.selection.building = spotOf(s.selection.card);
    storyRow.open(s.selection.card.id);
    markSelection();
  } else if (focus)
    storyRow.setNearest(nearestCard(currentRow(), s.year, onSlider)?.id, true); // no scrolling: the button stays under your finger
  else followSlider({ atOnce: true });
  fitLayout();
  showYear();
  if (focus === 'body') storyRow.card().scrollTop = scrolled; // the new card starts at the top
  if (focus) $('story-row').querySelector(`.${focus} .all`)?.focus({ preventScroll: true });
}
// Held sideways the row is always open, and after turning back it stays open
landscapePhone.addEventListener('change', turnRow);
/** With the photo open the row waits until it is closed. Rebuilding earlier gives the building in the comparison a color, and then the button that must get the focus back disappears. */
function turnRow() {
  if ($('photo-mode').open) return $('photo-mode').addEventListener('close', turnRow, { once: true }); // turning twice adds the same function only once
  if (!s.follow) return;
  const had = ['.enlarge', '.stand-here', 'h2'].find((button) => document.activeElement?.matches(button));
  showAllCards(landscapePhone.matches || s.follow.visible === s.follow.cards);
  if (!had) return;
  const card = storyRow.card();
  const button = card?.querySelector(had);
  if (!button) return;
  button.focus({ preventScroll: true });
  card.scrollTop += Math.max(0, button.getBoundingClientRect().bottom - card.getBoundingClientRect().bottom); // in a low card the button is below the edge
}

/** The name of the place you follow, on the button below the year and on its own card: it can differ per year. */
export function showName() {
  if (!s.follow) return;
  const current = buildingName(s.follow.building);
  const own = s.follow.cards.find((k) => k.about === true);
  const name = texts.nameInSentence(current);
  $('follow-name').textContent = texts.onlyPlace(name);
  $('follow-close').ariaLabel = texts.backToAll(name);
  if (!own || own.heading === current) return;
  own.heading = own.dateLabel = current;
  storyRow.rename(own.id);
  if (s.selection?.card === own) storyRow.card().querySelector('h2').textContent = current;
}

/** The dots, the lighter part of the slider and the button below the year. */
export function showFollow() {
  $('follow-row').hidden = !s.follow;
  $('follow-close').hidden = !s.follow;
  showName();
  for (const dot of $('anchors').querySelectorAll('i')) dot.remove();
  // One dot per year. If the place has stories that matter, the other years are lighter and those dots lie below
  const years = [...new Set(s.follow?.cards.map((k) => k.year).filter((j) => j !== null))];
  const importantYears = new Set(s.follow?.cards.filter((k) => k.important).map((k) => k.year));
  const isLight = (j) => importantYears.size > 0 && !importantYears.has(j);
  $('anchors').append(
    ...years
      .sort((a, b) => isLight(b) - isLight(a))
      .map((j) => el('i', { className: isLight(j) ? 'light' : '', style: `left:${onSlider(j) * 100}%` })),
  );
  const { from = -Infinity, to = Infinity } = s.follow?.lifespan ?? {};
  // 12px: half the knob of the slider, like the margin of #anchors
  const onTrack = (j) => `calc(12px + (100% - 24px) * ${onSlider(j)})`;
  $('slider').style.setProperty('--from', Number.isFinite(from) ? onTrack(from) : '0px');
  $('slider').style.setProperty('--to', to <= NOW ? onTrack(to) : '100%');
}
