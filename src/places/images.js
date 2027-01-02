// The address of the image of a source, large and small, for the row, the card and photo mode.
import { imagesOf, thumbnailFor, isRemote } from './links.js';
import { sources } from '../app/load.js';

export const imageOf = (id) => imagesOf(sources[id])[0] ?? null;
export const thumbnailOf = (id) => thumbnailFor(sources[id]);

/** Puts a picture on an img. failed(source): only a remote one that does not load. */
export function showPicture(img, source, address, failed) {
  const remote = isRemote(address);
  img.referrerPolicy = remote ? 'no-referrer' : ''; // the publisher need not know which page asked
  img.onerror = remote ? () => failed(source) : null;
  img.src = address;
}
