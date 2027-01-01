// What every part uses of the page itself: making and finding elements, the fixed elements, the screen sizes and the year of now. Imports nothing.
export const $ = (id) => document.getElementById(id);
export const el = (tag, properties = {}, ...children) => {
  const e = Object.assign(document.createElement(tag), properties);
  e.append(...children.filter((k) => k !== null && k !== undefined));
  return e;
};
export const NOW = new Date().getFullYear();

export const link = (url, text) =>
  url ? el('a', { href: url, target: '_blank', rel: 'noopener', textContent: text }) : text;
export const foldOut = (heading, ...parts) => el('details', {}, el('summary', { textContent: heading }), ...parts);

export const phone = matchMedia('(max-width: 719px), (max-height: 500px)'); // upright and sideways
export const portraitPhone = matchMedia(
  '(max-width: 719px) and (min-height: 501px), (max-width: 719px) and (orientation: portrait)',
);
export const landscapePhone = matchMedia('(max-height: 500px) and (orientation: landscape)');
export const narrow = matchMedia('(max-width: 899px)'); // the selected card is in the middle then
/** Is there more room for a photo above the open card than beside it? */
export const aboveCard = () => portraitPhone.matches || (narrow.matches && innerHeight > innerWidth);

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

export const timeBar = document.querySelector('.time');
export const footer = document.querySelector('.footer');
export const title = document.querySelector('.title');

export const container = $('landscape');

/** This many pixels a tap may move before it is dragging. A finger moves more than a mouse. */
export const tolerance = (e) => (e.pointerType === 'mouse' ? 6 : 12);
export const pointerPosition = (e) => {
  const r = container.getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top];
};
