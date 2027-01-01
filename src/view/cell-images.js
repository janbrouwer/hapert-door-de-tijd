// The methods of Cell for photo, old map and relief: "this" is a cell, its uniforms are made in the constructor in cell.js.
import * as THREE from 'three';
import { PHOTO_MARGIN } from '../landscape/aerial-photo.js';
import { oldMapLevel } from '../landscape/old-map.js';
import { covered, selectPieces } from '../landscape/carry-over.js';
import { sharedUniforms, EMPTY } from './material.js';

function photoTexture(image) {
  const fromCanvas = image instanceof HTMLCanvasElement; // an ImageBitmap is already flipped
  const t = fromCanvas ? new THREE.CanvasTexture(image) : new THREE.Texture(image);
  if (!fromCanvas) t.flipY = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  t.needsUpdate = true;
  return t; // anisotropy: it stays sharp when seen at a slant
}

/** Draws the pieces of selectPieces on a canvas pixels wide. What stays empty is transparent. */
function compose(pieces, pixels) {
  const canvas = new OffscreenCanvas(pixels, pixels);
  const c = canvas.getContext('2d');
  c.imageSmoothingQuality = 'high';
  for (const piece of pieces) c.drawImage(piece.image, ...piece.sourceRect, ...piece.targetRect);
  const t = new THREE.Texture(canvas);
  t.flipY = false;
  t.premultiplyAlpha = true;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  t.needsUpdate = true;
  t.userData.pieces = pieces.map(({ box, res }) => ({ box, res })); // remember what is how sharp where, for the next cell
  return t;
}

/** Frees the memory of a photo or old map. A canvas only does so when it has no size left. */
export function discard(t) {
  t?.dispose();
  t?.image.close?.();
  if (t?.userData.pieces) t.image.width = t.image.height = 0;
}

/** Puts the sharp photo over rect { x, y, width, height }, or removes it without arguments. */
export function setDetail(image, rect) {
  const old = sharedUniforms.uDetail.value;
  if (old !== EMPTY) {
    old.dispose();
    old.image.close?.();
  }
  sharedUniforms.uDetail.value = image ? photoTexture(image) : EMPTY;
  sharedUniforms.uDetailOn.value = image ? 1 : 0;
  if (image) sharedUniforms.uDetailRect.value.set(rect.x, rect.y, rect.width, rect.height);
}

const COARSE = 128;
const SHARP = 1024; // pixels of the first and the largest image of a cell
const NO_COARSE = 256; // this small is there at once, nothing coarser has to come first

/** The two images of a cell: aerial photo (with a margin around the cell) and old map, and where they are on the cell and in the shader. */
const KINDS = {
  photo: {
    texture: 'photoTexture',
    year: 'shownPhotoYear',
    margin: PHOTO_MARGIN,
    uniforms: 'photoUniforms',
    textureUniform: 'uPhotoTexture',
    hasUniform: 'uHasPhoto',
  },
  oldMap: {
    texture: 'oldMapTexture',
    year: 'shownOldMapYear',
    margin: 0,
    uniforms: 'oldMapUniforms',
    textureUniform: 'uOldMapTexture',
    hasUniform: 'uHasOldMap',
  },
};
function put(cell, kind, t, year) {
  const spec = KINDS[kind];
  discard(cell[spec.texture]);
  cell[spec.texture] = t;
  cell[spec.year] = year;
  cell[spec.uniforms][spec.textureUniform].value = t;
  cell[spec.uniforms][spec.hasUniform].value = 1;
}
/** Puts an image of the service on the cell. If that already shows something sharper from a composition, it goes underneath. */
function putImage(cell, kind, image, year) {
  const t = cell[KINDS[kind].texture];
  if (t?.userData.pieces && cell.yearOf(kind) === year) {
    const rect = cell.rectOf(kind);
    const width = t.image.width;
    const next = { box: rect, res: (rect[2] - rect[0]) / image.width, rect, image };
    if (t.userData.pieces.some((piece) => piece.res < next.res * 0.999)) {
      put(
        cell,
        kind,
        compose(selectPieces(rect, [next, ...cell.piecesOf(kind)], (rect[2] - rect[0]) / width), width),
        year,
      );
      return void image.close?.();
    }
  }
  put(cell, kind, photoTexture(image), year);
}

export const cellImages = {
  /** The rect that the image of this kind covers. */
  rectOf(kind) {
    const margin = this.size * KINDS[kind].margin;
    return [this.x0 - margin, this.y0 - margin, this.x0 + this.size + margin, this.y0 + this.size + margin];
  },

  /** The year of the image of this kind that the cell shows now, or null. */
  yearOf(kind) {
    return this[KINDS[kind].texture] ? this[KINDS[kind].year] : null;
  },

  /** What the current image shows, as pieces for selectPieces. */
  piecesOf(kind) {
    const t = this[KINDS[kind].texture];
    if (!t) return [];
    const rect = this.rectOf(kind);
    const image = t.image;
    return (t.userData.pieces ?? [{ box: rect, res: (rect[2] - rect[0]) / image.width }]).map((piece) => ({
      ...piece,
      rect,
      image,
    }));
  },

  /** Is there a piece of the cell where the image of this kind shows nothing? Also true if there is no image yet. */
  hasGaps(kind) {
    const { x0, y0, size } = this;
    return !covered([x0, y0, x0 + size, y0 + size], this.piecesOf(kind), size / 200);
  },

  /**
   * Starts with what the cells in old of this year show on screen, where that is sharper than what this cell has.
   * pixels: how wide the image has to be on this screen.
   */
  carryOver(kind, old, year, pixels) {
    if (!year || old.includes(this)) return;
    const { x0, y0, size } = this;
    const fresh = old
      .filter(
        (c) =>
          c.yearOf(kind) === year && c.x0 < x0 + size && c.x0 + c.size > x0 && c.y0 < y0 + size && c.y0 + c.size > y0,
      )
      .flatMap((c) => c.piecesOf(kind));
    if (!fresh.length) return;
    const own = this.yearOf(kind) === year ? this.piecesOf(kind) : [];
    // Rather a whole image of another year than half an image of this year
    if (!own.length && this.yearOf(kind) && !covered([x0, y0, x0 + size, y0 + size], fresh, size / 200)) return;
    const rect = this.rectOf(kind);
    const width = Math.max(pixels, own[0]?.image.width ?? 0);
    const pieces = selectPieces(rect, [...fresh, ...own], (rect[2] - rect[0]) / width);
    if (pieces.every((s) => s.image === own[0]?.image)) return;
    put(this, kind, compose(pieces, width), year);
  },

  /** Loads the aerial photo of a year with wanted pixels, or nothing if that is there already or larger. Without a photo a coarse one comes first. */
  async photo(landscape, year, coarseOnly, wanted = SHARP) {
    const isNew = year !== this.photoYear;
    if (isNew) {
      this.photoYear = year;
      this.photoPixels = 0;
      this.photoFailed = null;
      this.running = { count: 0 };
    } // running: sharp requests of this year
    const coarseFirst = wanted > NO_COARSE;
    const edge = this.size * PHOTO_MARGIN;
    const ask = (pixels) => landscape.photo(this.x0 - edge, this.y0 - edge, this.size + 2 * edge, year, pixels);
    // If the coarse one fails and a sharp one comes, that one will say so
    // Out of view over another year too, otherwise that is still there when the cell comes back
    if (isNew && coarseFirst && (coarseOnly || this.hasGaps('photo')))
      ask(COARSE).then(
        (image) => {
          if (image && year === this.photoYear && (this.shownPhotoYear !== year || this.photoTexture.userData.pieces)) {
            this.sharpPhoto = null;
            putImage(this, 'photo', image, year);
          } else image?.close?.();
        },
        () => {
          if (coarseOnly && year === this.photoYear) this.photoFailed = year;
        },
      );
    if ((coarseOnly && coarseFirst) || wanted <= this.photoPixels) return;
    this.photoPixels = wanted;
    this.photoFailed = null;
    const running = this.running;
    running.count++;
    const havePixels = () =>
      this.sharpPhoto?.year === year && this.shownPhotoYear === year ? this.sharpPhoto.pixels : 0; // a swap may have put down another year
    let image;
    try {
      image = await ask(wanted).finally(() => running.count--);
    } catch (e) {
      if (year !== this.photoYear) return;
      // Do not report while another request is running, a less sharp one is there already or the cell is not in view. Again later
      if (!running.count && !havePixels() && !coarseOnly) throw e;
      if (this.photoPixels === wanted) this.photoPixels = havePixels();
      if (coarseOnly) this.photoFailed = year;
      return;
    }
    if (year !== this.photoYear || havePixels() > wanted) return void image.close?.(); // meanwhile another year, or a larger one already
    this.sharpPhoto = { year, pixels: wanted };
    putImage(this, 'photo', image, year);
  },

  /** Loads the old map of a year, wanted pixels wide. Does nothing if an equally large or larger one is there or on its way. If there is no old map yet, a coarse one comes first. */
  async loadOldMap(landscape, year, signal, wanted = SHARP) {
    const isNew = year !== this.requestedOldMapYear;
    if (isNew) {
      this.requestedOldMapYear = year;
      this.oldMapPixels = 0;
      this.oldMapRequests = { count: 0 };
    } // oldMapRequests: requests of this year
    const havePixels = () =>
      this.sharpOldMap?.year === year && this.shownOldMapYear === year ? this.sharpOldMap.pixels : 0;
    if (wanted <= this.oldMapPixels || wanted <= havePixels()) return;
    const ask = (pixels) => landscape.oldMap(this.x0, this.y0, this.size, year, signal, pixels);
    // Coarse only fills what is still empty. And only if coarse really is other tiles
    const isEmpty = () =>
      this.hasGaps('oldMap') || (!!this.oldMapTexture.userData.pieces && this.shownOldMapYear === year);
    if (isNew && isEmpty() && oldMapLevel(this.size / COARSE) < oldMapLevel(this.size / wanted))
      ask(COARSE).then(
        (image) => {
          if (year !== this.requestedOldMapYear || !isEmpty()) return image.close();
          if (this.shownOldMapYear !== year) this.sharpOldMap = null;
          putImage(this, 'oldMap', image, year);
        },
        () => {},
      );
    this.oldMapPixels = wanted;
    const running = this.oldMapRequests;
    running.count++;
    let image;
    try {
      image = await ask(wanted).finally(() => running.count--);
    } catch (e) {
      if (running !== this.oldMapRequests) return; // meanwhile another year, or the map is forgotten
      // Aborted because you changed year and came back: then requestOldMap asks again. Do not report another error if a less sharp map is there already
      if (!running.count && (signal?.aborted || !havePixels())) {
        this.oldMapRequests = { count: 0 }; // a request that fails in the same tick stays silent then: otherwise everything is asked twice
        throw e;
      }
      if (this.oldMapPixels === wanted) this.oldMapPixels = havePixels(); // so the larger one is asked again later
      return;
    }
    if (year !== this.requestedOldMapYear || havePixels() > wanted) return void image.close(); // meanwhile another year, or a larger one already
    this.sharpOldMap = { year, pixels: wanted };
    putImage(this, 'oldMap', image, year);
  },

  /** Frees the memory of the old map and shows the drawn one until one is asked again. */
  forgetOldMap() {
    discard(this.oldMapTexture);
    this.oldMapTexture =
      this.requestedOldMapYear =
      this.shownOldMapYear =
      this.sharpOldMap =
      this.oldMapRequests =
        null;
    this.oldMapUniforms.uOldMapTexture.value = EMPTY;
    this.oldMapUniforms.uHasOldMap.value = 0;
  },

  /** Loads the relief image, once. If that fails, the ordinary light stays. */
  async relief(landscape) {
    if (this.reliefRequested || !landscape.relief) return;
    this.reliefRequested = true;
    const image = await landscape.relief(Math.log2(this.size / 100), this.x0 / this.size, this.y0 / this.size);
    if (this.cleanedUp) return image.close();
    const t = new THREE.Texture(image);
    t.flipY = false;
    t.format = THREE.RedFormat;
    t.anisotropy = 8;
    t.needsUpdate = true; // one channel saves three quarters of memory
    const { neutral, pixels, border } = landscape.meta.relief;
    const width = pixels + 2 * border;
    this.reliefUniforms.uReliefTexture.value = this.reliefTexture = t;
    this.reliefUniforms.uReliefScale.value.set(border / width, pixels / width, 255 / neutral);
    this.reliefUniforms.uHasRelief.value = 1;
  },
};
