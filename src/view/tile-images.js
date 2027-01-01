// The methods of TileView for aerial photos, old maps, relief and detail: "this" is the TileView of tiles.js.
import { squaresBox } from '../landscape/boundary.js';
import { covers, detailRequest, photoSize, PHOTO_MARGIN } from '../landscape/aerial-photo.js';
import { sharedYear } from '../landscape/old-map.js';
import { covered } from '../landscape/carry-over.js';
import { sharedUniforms } from './material.js';
import { setDetail } from './cell-images.js';

export const PHOTO_WAIT = 800; // new land waits at most this long for its photos and old maps, in ms

export const tileImages = {
  /** Year of the old map that is really to be seen now, see sharedYear. Remembers the answer, so that draw() sees a change. */
  oldMapInView() {
    return (this.reported = sharedUniforms.uShowOldMap.value
      ? sharedYear(this.inView().map((c) => c.shownOldMapYear))
      : null);
  },

  /** year: photo year, or null for the drawn map. */
  setPhoto(year) {
    // In the demo the imitated photo shows no roofs, so there they keep their color
    if (year !== this.photoYear) this.clearDetail();
    this.photoYear = year;
    sharedUniforms.uPhotoYear.value = this.landscape.meta.demo ? 0 : (year ?? 0);
    const visible = new Set(this.inView()); // the sharp photo only for what you see, the rest gets it in swap
    for (const cell of this.cells()) {
      this.loadPhoto(cell, !visible.has(cell));
      this.loadRelief(cell);
    }
  },

  /** coarseOnly: for a cell that is not in view yet. The sharp photos of cells you never see held up the rest. */
  loadPhoto(cell, coarseOnly) {
    const year = this.photoYear;
    if (year)
      cell.photo(this.landscape, year, coarseOnly, this.pixelsFor(cell)).catch((e) => {
        if (cell.photoYear !== year) return; /* too late: another year chosen, or the cell is gone */
        cell.photoYear = null;
        cell.photoFailed = year;
        console.warn(e.message);
        this.onPhotoError?.();
      });
  },

  /** This wide the image of a cell has to be. Photo mode looks from close by, there it is the largest. */
  pixelsFor(cell, margin) {
    return this.ownPhoto ? 1024 : photoSize(cell.size, this.screenPixel(), margin);
  },

  loadPhotos() {
    for (const cell of this.cells(true)) this.loadPhoto(cell);
  },

  requestOldMaps() {
    for (const cell of this.cells(true)) this.requestOldMap(cell);
  },

  /** year: year of the old map, or null for the drawn map. */
  setOldMap(year) {
    const last = this.oldMapYear;
    if (year !== last) {
      this.oldMapAbort?.abort();
      this.oldMapAbort = new AbortController();
      clearTimeout(this.oldMapWait);
      this.oldMapWait = null;
      // On screen the previous map stays until the new one is there
      this.forgetOldMaps(year ? this.inView() : []);
    }
    this.oldMapYear = year;
    sharedUniforms.uShowOldMap.value = year ? 1 : 0;
    // An old map is many tiles, so only for the cells in view. The rest gets it when it comes into view (swap)
    const load = () => {
      this.requestOldMaps();
      for (const cell of this.cells()) this.loadRelief(cell);
    };
    // Dragging through time, many maps come by: only ask when the slider rests a moment. Also after a failed map (last is null then)
    if (year && last !== undefined && (last !== year || this.oldMapWait)) {
      clearTimeout(this.oldMapWait);
      this.oldMapWait = setTimeout(() => {
        this.oldMapWait = null;
        load();
      }, 250);
    } else load();
  },

  /** Frees the old maps of all cells that are not in view. */
  forgetOldMaps(kept) {
    for (const cell of this.cells()) if (!kept.includes(cell)) cell.forgetOldMap();
  },

  requestOldMap(cell) {
    const year = this.oldMapYear;
    if (!year || this.oldMapWait) return;
    const { signal } = this.oldMapAbort;
    cell.loadOldMap(this.landscape, year, signal, this.pixelsFor(cell, 0)).catch((e) => {
      if (cell.requestedOldMapYear !== year) return; // too late: another year chosen, or the cell is gone
      cell.requestedOldMapYear = null;
      if (signal.aborted) return void (this.oldMapYear === year && this.requestOldMap(cell)); // chosen away and back again
      console.warn(e.message);
      this.onOldMapError?.();
    });
  },

  /** Only if it can be seen: not in a reconstruction, and under an old map or covering aerial photo only while the year fits. */
  loadRelief(cell) {
    const drawnMap = !this.oldMapYear && !(this.photoYear && sharedUniforms.uTerrainPhoto.value >= 1);
    if (this.reconstruction || !(drawnMap || this.comparison || sharedUniforms.uReliefFit.value > 0)) return;
    cell.relief(this.landscape).catch((e) => console.warn(e.message));
  },

  clearDetail() {
    this.stopRequest();
    this.detail = null;
    setDetail();
  },

  stopRequest() {
    this.request?.stop.abort();
    this.request = null;
  },

  /** Picks the sharp photo only when the image rests a moment, otherwise you ask a new one at every step. */
  followDetail(view) {
    if (!this.ready || this.landscape.meta.demo) return;
    const { x, y, n, squares } = this.shown;
    const image = [
      view.x,
      view.y,
      view.scale,
      view.turn * 100,
      view.tilt * 100,
      this.viewWidth,
      this.viewHeight,
      this.bottomInset,
      this.photoYear,
      sharedUniforms.uFactor.value,
      x,
      y,
      n,
      squares.length,
    ]
      .map(Math.round)
      .join();
    if (image !== this.stillView) {
      this.stillView = image;
      this.stillSince = performance.now();
      return;
    }
    if (this.stillSince && performance.now() - this.stillSince > 300) {
      this.stillSince = null;
      this.loadPhotos();
      this.requestOldMaps();
      this.selectDetail(view);
    } // zoomed in: now larger cell photos and old maps
  },

  selectDetail(view) {
    const year = this.photoYear;
    if (!year) return this.clearDetail();
    const { n, squares } = this.shown;
    // The visible ground: the corners of the free screen at the height of the middle, within the extent
    const height =
      (this.landscape.heightAt(view.x, view.y, n) - sharedUniforms.uBaseHeight.value) * sharedUniforms.uFactor.value;
    const below = this.viewHeight - (this.bottomInset ?? 0);
    const corners = [
      [0, 0],
      [this.viewWidth, 0],
      [0, below],
      [this.viewWidth, below],
    ].map(([sx, sy]) => {
      const [p, r] = this.ray(sx, sy, view);
      const t = (height - p.z) / r.z;
      return [p.x + r.x * t, p.y + r.y * t];
    });
    const edge = squaresBox(squares);
    const box = [0, 1]
      .map((i) => Math.max(edge[i], Math.min(...corners.map((corner) => corner[i]))))
      .concat([0, 1].map((i) => Math.min(edge[i + 2], Math.max(...corners.map((corner) => corner[i])))));
    const screen = this.screenPixel();
    const wanted =
      box[0] < box[2] && box[1] < box[3]
        ? detailRequest(box, screen, (100 * 2 ** n * (1 + 2 * PHOTO_MARGIN)) / 1024, year)
        : null;
    if (!wanted) return this.clearDetail();
    if (covers(this.detail, box, wanted)) return this.stopRequest();
    if (covers(this.request?.wanted, box, wanted)) return;
    this.stopRequest();
    const stop = new AbortController();
    this.request = { wanted, stop };
    const pixels = [wanted.width, wanted.height].map((length) => Math.round(length / wanted.res));
    // If it fails, the photo of the cell simply stays
    this.landscape
      .photo(wanted.x, wanted.y, [wanted.width, wanted.height], year, pixels, stop.signal)
      .then((photo) => {
        if (stop.signal.aborted) return photo.close();
        setDetail(photo, wanted);
        this.detail = wanted;
        this.request = null;
      })
      .catch(() => {
        if (this.request?.stop === stop) this.request = null;
      });
  },

  /** Can the new land be shown without the drawn map showing between the photos or old maps? */
  imagesLoaded(view, now = performance.now()) {
    const photo = this.photoYear && (sharedUniforms.uTerrainPhoto.value > 0 || this.comparison) ? this.photoYear : null;
    const oldMap = this.oldMapYear;
    // With only the drawn map there is nothing to wait for. The demo has no small image
    if (!(photo || oldMap) || this.landscape.meta.demo) return true;
    this.waitingSince ??= now;
    if (now - this.waitingSince >= PHOTO_WAIT) return true;
    const wanted = new Set(this.target.squares.map(String));
    const onScreen = this.cellOnScreen(view);
    const old = this.previous ? this.previousCells : [];
    // What is on screen completely already, the cell takes over (carryOver): nobody has to wait for that
    const isThere = (c, kind, year) =>
      covered(
        [c.x0, c.y0, c.x0 + c.size, c.y0 + c.size],
        old.filter((o) => o.yearOf(kind) === year).flatMap((o) => o.piecesOf(kind)),
        c.size / 200,
      );
    return [...this.cells()].every(
      (c) =>
        !wanted.has(String([c.x0, c.y0, c.size])) ||
        !onScreen([c.x0, c.y0, c.size]) ||
        ((!photo || c.photoTexture || c.photoFailed === photo || isThere(c, 'photo', photo)) &&
          (!oldMap || c.oldMapTexture || isThere(c, 'oldMap', oldMap))),
    );
  },

  /** New cells start with what is on screen of the same land already, so that nothing gets blurrier first. */
  carryOver(old, view) {
    if (this.landscape.meta.demo) return; // the imitated photo has north up, and is there right away anyway
    // The whole screen: beside and below the timeline you see land too. Photo mode looks another way than the map
    const onScreen = view && !this.ownPhoto ? this.cellOnScreen(view) : () => true;
    for (const cell of this.cells(true)) {
      if (!onScreen([cell.x0, cell.y0, cell.size])) continue;
      cell.carryOver('photo', old, this.photoYear, this.pixelsFor(cell));
      cell.carryOver('oldMap', old, this.oldMapYear, this.pixelsFor(cell, 0));
    }
  },
};
