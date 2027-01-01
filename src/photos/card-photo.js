// The photo on a card: the button, the year below it, the source line and the button to stand there.
import { monthText, canStand } from './photo-pose.js';
import { texts } from '../texts.js';
import { link } from '../app/page.js';
import { sources } from '../app/load.js';
import { sourceParts } from '../places/source-label.js';
import { dateText } from '../stories/source-lines.js';

/** The year of a photo, as it says below the card. */
const photoYearText = ({ year, yearEstimate: g }) =>
  (typeof year === 'string' ? year.slice(0, 4) : dateText({ when: year })) ||
  (g ? texts.estimated(texts.around(g.year)) : texts.photoYearUnknown);
/** The same above the large photo, with the month if it is known. */
export const photoHeading = (b) => (typeof b.year === 'string' ? monthText(b.year) : photoYearText(b));

/** The sources of the photos on a photo card. */
export const cardPhotos = (k) => [k.id, ...k.mergedIds].map((id) => id.slice('photo:'.length));

/** On the card of the place it says from which year the photo is: often that is not the year on the slider. */
const imageWord = (b) => (b.kind === 'photo' ? texts.photo : texts.image); // a page or drawing is no photo
export const yearLine = (b) =>
  b.year?.earliest && b.year.latest
    ? texts.imageBetween(imageWord(b), b.year.earliest, b.year.latest)
    : texts.imageOfYear(imageWord(b), !!b.year, photoYearText(b));
export const photoSource = (id) => {
  const b = sources[id];
  return [`${imageWord(b)} (${photoYearText(b)}): `, ...sourceParts(b, link), ', ', link(b.licenseUrl, b.rights)];
};
/** The stand-here button points to the photo that is there, and is gone when that photo does not allow it. */
export function setStandButton(button, id) {
  button.dataset.photo = id;
  button.hidden = !canStand(sources[id]);
}
