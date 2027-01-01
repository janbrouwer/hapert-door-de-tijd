// Which claim the card with the name of a place belongs to, shared by the general row and the check of the cards.
import { yearRange } from './claims.js';
import { jumpYear } from '../places/links.js';

/** Where the slider jumps to. Without a year last. */
export const jumpOf = (b) => (yearRange(b.when) ? jumpYear(b.about, yearRange(b.when)) : Infinity);

/** Which claim the card with the name belongs to when none has a heading: the first with a year. */
export function nameClaim(claims) {
  return [...claims].sort((a, b) => jumpOf(a) - jumpOf(b) || 0)[0];
}
