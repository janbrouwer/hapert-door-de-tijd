// Checks the card fields of a place, for the data script. Loads nothing of the viewer cards.
import { yearRange } from './claims.js';
import { jumpYear } from '../places/links.js';
import { nameClaim } from './name-claim.js';

const HEADING_MAX = 40;
const SHORT_MAX = 20;

/** Checks heading, short, circa and underHeading of a place. Returns the errors. Before the cadastre the slider only stops at the stories. */
export function checkCards(place, cadastreYear, storyYears = []) {
  const errors = [];
  if (![undefined, true].includes(place.mapOnly))
    errors.push('"mapOnly" can only be true. Otherwise leave the field out');
  const unreachable = (b) => {
    const m = yearRange(b.when);
    const year = m && jumpYear(b.about, m);
    return m && year < cadastreYear && !storyYears.includes(year);
  };
  const checkText = (block, field, max) => {
    const t = block[field];
    if (t === undefined) return;
    if (typeof t !== 'string' || !t) errors.push(`"${field}" must be text`);
    else if (t.length > max) errors.push(`${field} "${t}" is ${t.length} characters, at most ${max}`);
  };
  checkText(place, 'short', SHORT_MAX);
  const claims = place.claims ?? [];
  for (const b of claims) {
    checkText(b, 'heading', HEADING_MAX);
    checkText(b, 'short', b.about === 'construction' && !b.heading ? HEADING_MAX : SHORT_MAX); // without a heading a construction year does not go on a small card
    if (b.circa !== undefined && !(b.circa === true && typeof b.when === 'number' && !b.date))
      errors.push('"circa: true" is only possible for an exact year');
    if (b.underHeading !== undefined) {
      if (claims.filter((a) => a.heading === b.underHeading).length !== 1)
        errors.push(
          `"underHeading" says "${b.underHeading}", but that must be the "heading" of one other claim of the same place. Check that this heading exists, is literally the same and occurs only once`,
        );
      const unused = ['heading', 'short', 'photo', 'circa', 'location', 'quote', 'translation']
        .filter((field) => b[field] !== undefined)
        .map((field) => `"${field}"`);
      if (unused.length)
        errors.push(
          `This claim is under "${b.underHeading}". Remove ${[unused.slice(0, -1).join(', '), unused.at(-1)].filter(Boolean).join(' and ')}, because ${unused.length > 1 ? 'they are' : 'it is'} not shown then`,
        );
    }
    if (b.heading === undefined) continue;
    if (b.short === undefined && String(b.heading).length > SHORT_MAX)
      errors.push(`heading "${b.heading}" is longer than ${SHORT_MAX} characters, give a "short" too`);
    if (unreachable(b))
      errors.push(`heading "${b.heading}" can, before the cadastre (${cadastreYear}), only be in the year of a story`);
  }
  if (claims.length && !claims.some((b) => b.heading)) {
    if (place.short === undefined && place.name?.length > SHORT_MAX)
      errors.push(`the name is longer than ${SHORT_MAX} characters, give a "short"`);
    if (unreachable(nameClaim(claims)))
      errors.push(
        `the name card of "${place.name}" can, before the cadastre (${cadastreYear}), only be in the year of a story`,
      );
  }
  return errors;
}
