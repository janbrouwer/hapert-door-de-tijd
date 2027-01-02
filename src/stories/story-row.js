// The row of cards above the slider: small, nearest and open. Knows nothing about the map or years: open-card.js gives the callbacks.

const GAP = 8;
const EDGE = 12; // between the cards, and left of the selected card
const SMALL = 144;
const NEAR = 192;
const PHOTO = 52;
const OPEN = 340;
const OPEN_NARROW = 330;
const SIDEWAYS = 240; // the one card on a phone held sideways: fixed, so the bar beside it does not jump
const MORE = 176; // the box with the button for all cards
/** The width follows the text, estimated from the number of characters so nothing has to be measured: title and year always fit. */
const smallWidth = ({ short, dateLabel }) =>
  Math.max(SMALL, Math.ceil(Math.max(short.length * 8.6, dateLabel.length * 8.4)) + 26);
const largerWidth = ({ short, dateLabel }) =>
  Math.max(NEAR, Math.ceil(Math.max(short.length * 9.8, dateLabel.length * (dateLabel.length > 8 ? 10.5 : 15))) + 32);

const make = (tag, className, ...children) => {
  const e = Object.assign(document.createElement(tag), { className });
  e.append(...children.filter(Boolean));
  return e;
};

/**
 * viewport: the sliding box with the list in it. select(card): a small card is tapped. image(card): a function that puts the small picture on an img, or null.
 * content(card): the element of the open card. center(): the open card is in the middle instead of left. onlyOpen(): beside the bar only one card shows, the open card or else the nearest.
 */
export function makeStoryRow(viewport, { select, image, content, center, onlyOpen }) {
  const list = viewport.firstElementChild;
  let tiles = [];
  let more = null;
  let nearest = null;
  let large = false;
  let open = null;
  let loose = null;
  let clipped = null;

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const openWidth = () => Math.min(center() ? OPEN_NARROW : OPEN, viewport.clientWidth - 16);
  const isLarge = (t) => t.card === nearest && large && !onlyOpen();
  const widthOf = (t) => {
    if (t === more) return MORE;
    if (t.li === loose || t.card === open) return openWidth();
    return onlyOpen() ? SIDEWAYS : (t.photo ? PHOTO : 0) + (isLarge(t) ? largerWidth(t.card) : smallWidth(t.card));
  };
  const all = () =>
    [...tiles, more, loose && { li: loose }]
      .filter(Boolean)
      .sort((a, b) => [...list.children].indexOf(a.li) - [...list.children].indexOf(b.li));
  const find = (id) => tiles.find((t) => t.card.id === id);
  const selected = () => (loose ? { li: loose } : open ? tiles.find((t) => t.card === open) : null);
  const cardElement = () => selected()?.li.firstElementChild ?? null;

  /** Where the card will be, from the final widths and not from the animation. */
  function position(tile) {
    let x = 0;
    for (const t of all()) {
      if (t.li === tile.li) break;
      x += widthOf(t) + GAP;
    }
    return x;
  }

  function draw() {
    clipped = null; // an old target must no longer move the row back
    if (!nearest && onlyOpen()) nearest = tiles[0]?.card ?? null; // always a card, otherwise you cannot get back into the row
    list.style.paddingLeft = `${onlyOpen() ? EDGE : center() ? viewport.clientWidth / 2 : EDGE}px`;
    // With an open card the last one can be in the fixed spot too. Otherwise a large row stops at the last card, so it stays filled
    list.style.paddingRight = `${onlyOpen() ? 0 : center() || open || loose ? viewport.clientWidth : EDGE}px`;
    const i = tiles.findIndex((t) => t.card === open); // one Tab stop: beside the open card, otherwise the nearest
    const focusable = i >= 0 ? (tiles[i + 1] ?? tiles[i - 1]) : (tiles.find((t) => t.card === nearest) ?? tiles[0]);
    for (const t of tiles) {
      const isOpen = t.card === open;
      t.li.classList.toggle('open', isOpen);
      t.li.classList.toggle('near', !isOpen && t.card === nearest);
      t.li.classList.toggle('large', !isOpen && isLarge(t));
      t.li.style.width = `${widthOf(t)}px`;
      if (isOpen) {
        if (t.li.firstElementChild === t.button) t.li.replaceChildren(fill(content(t.card)));
      } else if (t.li.firstElementChild !== t.button) t.li.replaceChildren(t.button);
      t.button.tabIndex = t === focusable ? 0 : -1;
    }
    if (more) more.li.style.width = `${widthOf(more)}px`;
  }
  /** The content gets its final width at once, so the height is right while the card still grows. */
  const fill = (element) => {
    element.style.width = `${openWidth()}px`;
    return element;
  };

  function scrollToTile(tile, animate = true) {
    if (!tile) return;
    const left = onlyOpen() ? 0 : position(tile) + (center() ? widthOf(tile) / 2 : 0);
    clipped = left > viewport.scrollWidth - viewport.clientWidth ? tile : null; // a card that still grows: once more later
    viewport.scrollTo({ left, behavior: animate && !reducedMotion.matches ? 'smooth' : 'instant' });
  }
  list.addEventListener('transitionend', (e) => {
    if (e.propertyName === 'width' && clipped) scrollToTile(clipped);
  });
  // A mouse wheel slides the row, also up and down. With ctrl the page does not zoom, and a tall open card scrolls itself
  viewport.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey) return e.preventDefault();
      const card = e.target.closest('.card');
      if ((card && card.scrollHeight > card.clientHeight) || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return; // the browser does that
      e.preventDefault();
      viewport.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 16 : 1);
    },
    { passive: false },
  );

  function visible(tile) {
    const x = position(tile) + parseFloat(list.style.paddingLeft) - viewport.scrollLeft;
    return x >= 0 && x + widthOf(tile) <= viewport.clientWidth;
  }

  function newTile(card) {
    const picture = image(card);
    const img = picture && Object.assign(make('img'), { alt: '', loading: 'lazy' });
    picture?.(img);
    const button = make(
      'button',
      'small',
      img,
      make(
        'span',
        'text',
        make('span', card.dateLabel.length > 8 ? 'date-label long' : 'date-label', card.dateLabel),
        make('span', 'short', card.short),
      ),
    );
    button.type = 'button';
    button.onclick = () => select(card);
    const li = make('li', `story-tile${card.year === null && !card.about ? ' unknown' : ''}`, button);
    li.dataset.id = card.id;
    return { card, li, button, photo: !!picture };
  }

  list.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!d || !e.target.classList.contains('small')) return;
    e.preventDefault();
    let i = tiles.findIndex((t) => t.button === e.target) + d;
    if (tiles[i]?.card === open) i += d;
    const t = tiles[i];
    if (!t || onlyOpen()) return; // held sideways the rest is hidden
    e.target.tabIndex = -1;
    t.button.tabIndex = 0;
    t.button.focus({ preventScroll: true });
    if (!visible(t)) scrollToTile(t);
  });

  return {
    /** extra: a button that comes after the first card. It does not count as a card: the arrows skip it. */
    set(next, extra) {
      open = null;
      nearest = null;
      loose = null;
      clipped = null;
      tiles = next.map(newTile);
      list.replaceChildren(...tiles.map((t) => t.li));
      more = extra ? { li: make('li', 'story-tile more', extra) } : null;
      if (more) tiles[0].li.after(more.li);
    },
    /** The card closest to the selected year: gray edge, and large when the slider stands still. */
    setNearest(id, alsoLarge) {
      nearest = find(id)?.card ?? null;
      large = alsoLarge;
      draw();
    },
    open(id) {
      loose?.remove();
      loose = null;
      open = find(id)?.card ?? null;
      if (open) nearest = open;
      draw();
      scrollToTile(selected());
    },
    /** A card that does not belong in the row, such as a parcel: for a while in the fixed spot. The row stays whole. */
    showTemporary(element) {
      open = null;
      loose?.remove();
      loose = make('li', 'story-tile open', fill(element));
      loose.style.width = `${openWidth()}px`;
      list.insertBefore(loose, find(nearest?.id)?.li ?? list.firstChild);
      draw();
      scrollToTile(selected(), false);
    },
    /** Slides the card to the fixed spot, or only when it is not fully visible. */
    scrollTo(id, { animate = true, ifNeeded = false } = {}) {
      const t = find(id);
      if (t && !(ifNeeded && visible(t))) scrollToTile(t, animate);
    },
    /** The name on a card (`dateLabel`) has changed. */
    rename(id) {
      const t = find(id);
      if (!t) return;
      const { dateLabel } = t.card;
      Object.assign(t.button.querySelector('.date-label'), {
        textContent: dateLabel,
        className: dateLabel.length > 8 ? 'date-label long' : 'date-label',
      });
      t.li.style.width = `${widthOf(t)}px`;
      const chosen = selected();
      if (chosen && chosen.li !== t.li) scrollToTile(chosen); // the open card beside it keeps its place
    },
    focus(id) {
      find(id)?.button.focus({ preventScroll: true });
    },
    /** After another screen size. */
    refit() {
      draw();
      const e = cardElement();
      if (e) fill(e);
      scrollToTile(selected() ?? find(nearest?.id), false);
    },
    /** Takes away the small pictures that are gone. rebuild: the open card has one of them. */
    withoutPictures(rebuild) {
      for (const t of tiles)
        if (t.photo && !image(t.card)) {
          t.button.querySelector('img').remove();
          t.photo = false;
        }
      const t = rebuild && tiles.find((tile) => tile.card === open);
      if (t) {
        const focused = t.li.contains(document.activeElement);
        t.li.replaceChildren(fill(content(t.card)));
        if (focused) t.li.querySelector('h2').focus({ preventScroll: true });
      }
      draw();
    },
    card: cardElement,
    /** The box of the open card on the screen, with its final size. */
    rect() {
      const element = cardElement();
      if (!element) return null;
      const v = viewport.getBoundingClientRect();
      const w = openWidth();
      const left = v.left + (center() && !onlyOpen() ? (v.width - w) / 2 : EDGE);
      const bottom = v.bottom - parseFloat(getComputedStyle(list).paddingBottom);
      return { left, right: left + w, top: bottom - element.offsetHeight, bottom };
    },
  };
}
