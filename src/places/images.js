// The address of the image of a source, large and small, for the row, the card and photo mode.
import { imagesOf } from './links.js';
import { sources } from '../app/load.js';

export const imageOf = (id) => imagesOf(sources[id])[0] ?? null;
// On a card in the row a photo is small: the thumbnail from pipeline/thumbnails.py will do there.
export const thumbnailOf = (id) => imageOf(id)?.replace(/^\.\/images\//, './images/thumbnails/') ?? null;
