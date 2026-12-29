// Loads and shows the extent with 3DTilesRendererJS.
//
// The cells follow the grid of GeoTOP: level 0 is 100 x 100 m, every level doubles it.
// An extent is a set of whole cells on one level: every cell that touches the window.
import * as THREE from 'three';
import { TilesRenderer } from '3d-tiles-renderer';
import { BaseRegion, LoadRegionPlugin } from '3d-tiles-renderer/plugins';
import { cellExists, coveredBySquares, squaresBox, touches } from '../landscape/boundary.js';
import { covers, detailRequest, photoSize, PHOTO_MARGIN } from '../landscape/aerial-photo.js';
import { sharedYear } from '../landscape/old-map.js';
import { covered } from '../landscape/carry-over.js';
import { Boundaries } from './boundaries.js';
import { groundAt } from './parcels.js';
import { pickCamera } from './photo-camera.js';
import { ViewArea } from './view-area.js';
import { Trees } from './trees.js';
import { Cell, makeWalls, sharedUniforms, setDetail } from './material.js';

export const PHOTO_WAIT = 800; // new land waits at most this long for its photos and old maps, in ms

/** Describes the existing cells as 3D Tiles. Levels above maxLevel get no content. */
export function makeTileset({ size, minLevel = 0, maxLevel, cells }) {
  const exists = cellExists({ cells });
  const top = Math.ceil(Math.log2(size / 100));
  const tile = (n, i, j) => {
    const side = 100 * 2 ** n;
    if (i * side >= size || j * side >= size || (n <= maxLevel && !exists(n, i, j))) return null;
    const t = {
      level: n, square: [i * side, j * side, side], refine: 'REPLACE', geometricError: n > minLevel ? 0.25 * 2 ** n : 0,
      boundingVolume: { box: [(i + 0.5) * side, (j + 0.5) * side, 0, side / 2, 0, 0, 0, side / 2, 0, 0, 0, 400] },
    };
    if (n <= maxLevel) t.content = { uri: `${n}/${i}/${j}.cell` };
    if (n > minLevel) t.children = [0, 1, 2, 3].map((k) => tile(n - 1, i * 2 + (k & 1), j * 2 + (k >> 1))).filter(Boolean);
    return n > maxLevel && !t.children.length ? null : t;
  };
  return { asset: { version: '1.1' }, geometricError: 1e6, root: tile(top, 0, 0) };
}


/** Only what touches a wanted cell, and the same level of detail everywhere. So nothing sticks out of the extent. */
class Extent extends BaseRegion {
  constructor(n, squares) { super({ mask: true }); Object.assign(this, { n, squares }); }
  intersectsTile(_, t) { return this.squares.some((square) => touches(t.square, square)); }
  calculateDistance() { return 0; }
  calculateError(t) { return t.level > this.n ? 1e6 : 0; }
}

export class TileView {
  constructor(container, landscape) {
    this.container = container; this.landscape = landscape; this.scene = new THREE.Scene(); this.ready = false; this.pending = new Map(); this.error = null; this.failedTiles = []; this.failed = false; // failed: a cell of this extent did not come
    this.ownCamera = null; // () => camera or null: then that one draws instead of the normal view (photo mode)
    this.comparison = null; // comparison open: { from: part of the width, uniformValues: values of sharedUniforms to the right of it }
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); this.renderer.setClearColor(0, 0); container.append(this.renderer.domElement);
    this.camera = new THREE.OrthographicCamera(); this.loadCamera = new THREE.OrthographicCamera();
    this.exists = cellExists(landscape.meta);
    this.tiles = new TilesRenderer('https://landscape.local/tileset.json'); this.tiles.errorTarget = 1.5; this.area = new LoadRegionPlugin();
    this.tiles.registerPlugin({
      name: 'CELLS',
      fetchData: async (url) => (url.endsWith('tileset.json') ? new Response(JSON.stringify(makeTileset(landscape.meta))) : new ArrayBuffer(8)),
      parseToMesh: async (_, tile) => {
        const { level: n, square: [x, y, size] } = tile; const data = await this.fetchCell(n, x / size, y / size); this.pending.delete(`${n}/${x / size}/${y / size}`);
        const cell = new Cell(data, x, y, size, this.landscape.buildings); cell.draw(this.year, this.reconstruction); cell.contact?.draw(this.renderer, this.year); cell.group.userData.owner = cell; this.loadPhoto(cell, true); if (n === this.target.n) this.requestOldMap(cell); this.loadRelief(cell);
        const group = new THREE.Group(); group.add(cell.group); return group;
      },
    });
    this.tiles.loadAncestors = false; // only what is shown, coarser cells above it are not needed
    this.tiles.registerPlugin(this.area); this.tiles.setCamera(this.loadCamera); this.scene.add(this.tiles.group);
    this.tiles.addEventListener('load-error', (e) => { this.error = e.error; this.failed = true; if (e.tile) this.failedTiles.push(e.tile); });
    // An extent with its successor and coarser cells is at most about 100 cells; full is full, then nothing loads any more.
    // What was in view longer ago leaves memory
    this.tiles.lruCache.minSize = 64; this.tiles.lruCache.maxSize = 160;
    if (landscape.meta.lines) { this.boundaries = new Boundaries(landscape.meta.lines, landscape); this.scene.add(this.boundaries.group); }
    this.viewArea = new ViewArea(landscape); this.scene.add(this.viewArea.group);
    if (landscape.meta.trees) { this.trees = new Trees(landscape); this.scene.add(this.trees.group); }
    this.disposed = []; this.tiles.addEventListener('dispose-model', ({ scene }) => scene.traverse((o) => { if (o.userData.owner) this.disposed.push(o.userData.owner); }));
  }

  /** track: a Track, drawn along with every extent. */
  setTrack(track) { this.track = track; this.scene.add(track.group); }

  fetchCell(n, i, j) {
    const key = `${n}/${i}/${j}`;
    if (!this.pending.has(key)) this.pending.set(key, this.landscape.loadCell(n, i, j));
    return this.pending.get(key);
  }

  /**
   * Choose a new extent. While loading, the library shows coarser cells that stick out
   * of the extent. So the previous image stays until the new one is completely ready.
   */
  select(extent, coarse) {
    this.next = coarse ? extent : null; // with a coarse extent: first that one, and only then the wanted one
    if (this.shown && !this.previous) {
      this.previousCells = [...this.cells(true)]; this.previous = new THREE.Group(); this.scene.add(this.previous);
      for (const cell of this.cells(true)) { const g = new THREE.Group(); g.position.copy(cell.group.position); for (const m of cell.group.children) { const copy = new THREE.Mesh(m.geometry, m.material); copy.frustumCulled = false; g.add(copy); } this.previous.add(g); }
    }
    this.target = { ...(coarse || extent) }; this.waitingSince = null; this.ready = false; this.failed = false; this.tiles.group.visible = false;
    const { n, squares } = this.target;
    // The library holds on to a failed cell and never tries it again, and then the old land stayed. resetFailedTiles does not help: that leaves it in lruCache
    for (const tile of this.failedTiles.splice(0)) this.tiles.lruCache.remove(tile);
    this.area.clearRegions(); this.area.addRegion(new Extent(n, squares));
    // Ask for the cells right away all at once, without waiting for the library
    const loaded = this.loaded();
    for (const [x, y, size] of squares.filter((square) => !loaded(square))) this.fetchCell(n, x / size, y / size).catch((e) => { this.error = e; this.failed = true; this.pending.delete(`${n}/${x / size}/${y / size}`); });
    // A cell from memory has often given up its old map: ask again right away, because the new land waits for it
    const wanted = new Set(squares.map(String)); for (const cell of this.cells()) if (wanted.has(String([cell.x0, cell.y0, cell.size]))) this.requestOldMap(cell);
  }

  /** Returns a test whether a cell [x, y, size] is in memory already. */
  loaded() {
    const present = new Set([...this.cells()].map((c) => String([c.x0, c.y0, c.size])));
    return (square) => present.has(String(square));
  }

  * cells(onlyVisible = false) {
    const result = [];
    this.tiles.forEachLoadedModel((scene, tile) => { if (!onlyVisible || this.tiles.visibleTiles.has(tile)) scene.traverse((o) => { if (o.userData.isCell) result.push(o.userData.owner); }); });
    yield* result;
  }

  /** The cells on screen now: while a new extent loads still the previous ones. */
  inView() { return this.previous ? this.previousCells : this.ready ? [...this.cells(true)] : []; }

  /** Year of the old map that is really to be seen now, see sharedYear. Remembers the answer, so that draw() sees a change. */
  oldMapInView() { return (this.reported = sharedUniforms.uShowOldMap.value ? sharedYear(this.inView().map((c) => c.shownOldMapYear)) : null); }

  /** Runs run with the values of the right of the line, and then puts everything back. */
  withComparison(run) {
    const old = Object.keys(this.comparison.uniformValues).map((k) => [k, sharedUniforms[k].value]);
    try { for (const [k, v] of Object.entries(this.comparison.uniformValues)) sharedUniforms[k].value = v; return run(); } finally { for (const [k, v] of old) sharedUniforms[k].value = v; }
  }

  setYear(year, reconstruction) {
    this.year = year; this.reconstruction = reconstruction; sharedUniforms.uYear.value = year; sharedUniforms.uRelief.value = reconstruction ? 0 : 1; sharedUniforms.uShowGroundColor.value = Number(reconstruction === 'ground'); if (this.walls) this.walls.material.uniforms.uRiver.value = reconstruction === 'river' ? 1 : 0;
    for (const cell of this.cells()) { cell.draw(year, reconstruction); cell.contact?.draw(this.renderer, year); this.loadRelief(cell); }
  }

  /** year: photo year, or null for the drawn map. */
  setPhoto(year) {
    // In the demo the imitated photo shows no roofs, so there they keep their color
    if (year !== this.photoYear) this.clearDetail(); this.photoYear = year; sharedUniforms.uPhotoYear.value = this.landscape.meta.demo ? 0 : year ?? 0; const visible = new Set(this.inView()); // the sharp photo only for what you see, the rest gets it in swap
    for (const cell of this.cells()) { this.loadPhoto(cell, !visible.has(cell)); this.loadRelief(cell); } }

  /** coarseOnly: for a cell that is not in view yet. The sharp photos of cells you never see held up the rest. */
  loadPhoto(cell, coarseOnly) { const year = this.photoYear; if (year) cell.photo(this.landscape, year, coarseOnly, this.pixelsFor(cell)).catch((e) => { if (cell.photoYear !== year) return; /* too late: another year chosen, or the cell is gone */ cell.photoYear = null; cell.photoFailed = year; console.warn(e.message); this.onPhotoError?.(); }); }

  /** This wide the image of a cell has to be. Photo mode looks from close by, there it is the largest. */
  pixelsFor(cell, margin) { return this.ownPhoto ? 1024 : photoSize(cell.size, this.screenPixel(), margin); }

  /** This many meters is a pixel of the screen, at the view last aimed. */
  screenPixel() { return (this.camera.top - this.camera.bottom) / this.viewHeight / this.renderer.getPixelRatio(); }

  loadPhotos() { for (const cell of this.cells(true)) this.loadPhoto(cell); }

  requestOldMaps() { for (const cell of this.cells(true)) this.requestOldMap(cell); }

  /** year: year of the old map, or null for the drawn map. */
  setOldMap(year) {
    const last = this.oldMapYear;
    if (year !== last) {
      this.oldMapAbort?.abort(); this.oldMapAbort = new AbortController(); clearTimeout(this.oldMapWait); this.oldMapWait = null;
      // On screen the previous map stays until the new one is there
      this.forgetOldMaps(year ? this.inView() : []);
    }
    this.oldMapYear = year; sharedUniforms.uShowOldMap.value = year ? 1 : 0;
    // An old map is many tiles, so only for the cells in view. The rest gets it when it comes into view (swap)
    const load = () => { this.requestOldMaps(); for (const cell of this.cells()) this.loadRelief(cell); };
    // Dragging through time, many maps come by: only ask when the slider rests a moment. Also after a failed map (last is null then)
    if (year && last !== undefined && (last !== year || this.oldMapWait)) { clearTimeout(this.oldMapWait); this.oldMapWait = setTimeout(() => { this.oldMapWait = null; load(); }, 250); } else load();
  }

  /** Frees the old maps of all cells that are not in view. */
  forgetOldMaps(kept) { for (const cell of this.cells()) if (!kept.includes(cell)) cell.forgetOldMap(); }

  requestOldMap(cell) {
    const year = this.oldMapYear; if (!year || this.oldMapWait) return; const { signal } = this.oldMapAbort;
    cell.loadOldMap(this.landscape, year, signal, this.pixelsFor(cell, 0)).catch((e) => {
      if (cell.requestedOldMapYear !== year) return; // too late: another year chosen, or the cell is gone
      cell.requestedOldMapYear = null;
      if (signal.aborted) return void (this.oldMapYear === year && this.requestOldMap(cell)); // chosen away and back again
      console.warn(e.message); this.onOldMapError?.();
    });
  }

  /** Only if it can be seen: not in a reconstruction, and under an old map or covering aerial photo only while the year fits. */
  loadRelief(cell) { const drawnMap = !this.oldMapYear && !(this.photoYear && sharedUniforms.uTerrainPhoto.value >= 1); if (this.reconstruction || !(drawnMap || this.comparison || sharedUniforms.uReliefFit.value > 0)) return; cell.relief(this.landscape).catch((e) => console.warn(e.message)); }

  clearDetail() { this.stopRequest(); this.detail = null; setDetail(); }

  stopRequest() { this.request?.stop.abort(); this.request = null; }

  /** Picks the sharp photo only when the image rests a moment, otherwise you ask a new one at every step. */
  followDetail(view) {
    if (!this.ready || this.landscape.meta.demo) return;
    const { x, y, n, squares } = this.shown;
    const image = [view.x, view.y, view.scale, view.turn * 100, view.tilt * 100, this.viewWidth, this.viewHeight, this.bottomInset, this.photoYear, sharedUniforms.uFactor.value, x, y, n, squares.length].map(Math.round).join();
    if (image !== this.stillView) { this.stillView = image; this.stillSince = performance.now(); return; }
    if (this.stillSince && performance.now() - this.stillSince > 300) { this.stillSince = null; this.loadPhotos(); this.requestOldMaps(); this.selectDetail(view); } // zoomed in: now larger cell photos and old maps
  }

  selectDetail(view) {
    const year = this.photoYear; if (!year) return this.clearDetail();
    const { n, squares } = this.shown;
    // The visible ground: the corners of the free screen at the height of the middle, within the extent
    const height = (this.landscape.heightAt(view.x, view.y, n) - sharedUniforms.uBaseHeight.value) * sharedUniforms.uFactor.value;
    const below = this.viewHeight - (this.bottomInset ?? 0);
    const corners = [[0, 0], [this.viewWidth, 0], [0, below], [this.viewWidth, below]].map(([sx, sy]) => {
      const [p, r] = this.ray(sx, sy, view); const t = (height - p.z) / r.z; return [p.x + r.x * t, p.y + r.y * t];
    });
    const edge = squaresBox(squares);
    const box = [0, 1].map((i) => Math.max(edge[i], Math.min(...corners.map((corner) => corner[i])))).concat([0, 1].map((i) => Math.min(edge[i + 2], Math.max(...corners.map((corner) => corner[i])))));
    const screen = this.screenPixel();
    const wanted = box[0] < box[2] && box[1] < box[3] ? detailRequest(box, screen, (100 * 2 ** n * (1 + 2 * PHOTO_MARGIN)) / 1024, year) : null;
    if (!wanted) return this.clearDetail();
    if (covers(this.detail, box, wanted)) return this.stopRequest();
    if (covers(this.request?.wanted, box, wanted)) return;
    this.stopRequest(); const stop = new AbortController(); this.request = { wanted, stop };
    const pixels = [wanted.width, wanted.height].map((length) => Math.round(length / wanted.res));
    // If it fails, the photo of the cell simply stays
    this.landscape.photo(wanted.x, wanted.y, [wanted.width, wanted.height], year, pixels, stop.signal).then((photo) => {
      if (stop.signal.aborted) return photo.close();
      setDetail(photo, wanted); this.detail = wanted; this.request = null;
    }).catch(() => { if (this.request?.stop === stop) this.request = null; });
  }

  complete() {
    const visible = [...this.tiles.visibleTiles]; const wanted = new Set(this.target.squares.map(String));
    return visible.length === wanted.size && visible.every((t) => wanted.has(String(t.square)));
  }

  /** Can the new land be shown without the drawn map showing between the photos or old maps? */
  imagesLoaded(view, now = performance.now()) {
    const photo = this.photoYear && (sharedUniforms.uTerrainPhoto.value > 0 || this.comparison) ? this.photoYear : null; const oldMap = this.oldMapYear;
    // With only the drawn map there is nothing to wait for. The demo has no small image
    if (!(photo || oldMap) || this.landscape.meta.demo) return true;
    this.waitingSince ??= now; if (now - this.waitingSince >= PHOTO_WAIT) return true;
    const wanted = new Set(this.target.squares.map(String)); const onScreen = this.cellOnScreen(view); const old = this.previous ? this.previousCells : [];
    // What is on screen completely already, the cell takes over (carryOver): nobody has to wait for that
    const isThere = (c, kind, year) => covered([c.x0, c.y0, c.x0 + c.size, c.y0 + c.size], old.filter((o) => o.yearOf(kind) === year).flatMap((o) => o.piecesOf(kind)), c.size / 200);
    return [...this.cells()].every((c) => !wanted.has(String([c.x0, c.y0, c.size])) || !onScreen([c.x0, c.y0, c.size])
      || ((!photo || c.photoTexture || c.photoFailed === photo || isThere(c, 'photo', photo)) && (!oldMap || c.oldMapTexture || isThere(c, 'oldMap', oldMap))));
  }

  /** New cells start with what is on screen of the same land already, so that nothing gets blurrier first. */
  carryOver(old, view) {
    if (this.landscape.meta.demo) return; // the imitated photo has north up, and is there right away anyway
    // The whole screen: beside and below the timeline you see land too. Photo mode looks another way than the map
    const onScreen = view && !this.ownPhoto ? this.cellOnScreen(view) : () => true;
    for (const cell of this.cells(true)) { if (!onScreen([cell.x0, cell.y0, cell.size])) continue; cell.carryOver('photo', old, this.photoYear, this.pixelsFor(cell)); cell.carryOver('oldMap', old, this.oldMapYear, this.pixelsFor(cell, 0)); }
  }

  /** After another height of the terrain: the walls and the lines run over it. */
  followHeight() {
    if (!this.shown) return;
    this.setWalls(); this.trees?.setGround(); this.parcels?.build(this.parcels.extent); this.boundaries?.build(this.shown); this.track?.build(this.shown); this.viewArea.build(this.shown);
  }

  setWalls() {
    if (this.walls) { this.scene.remove(this.walls); this.walls.geometry.dispose(); this.walls.material.dispose(); }
    this.walls = makeWalls(this.landscape, this.shown); this.scene.add(this.walls); this.walls.material.uniforms.uRiver.value = this.reconstruction === 'river' ? 1 : 0;
  }

  swap(view) {
    if (this.previous) { this.carryOver(this.previousCells, view); this.scene.remove(this.previous); this.previous = this.previousCells = null; } // before forgetOldMaps and cleanUpCells: those clean up the old images
    this.shown = { ...this.target }; this.setWalls();
    this.parcels?.build(this.shown); this.boundaries?.build(this.shown); this.track?.build(this.shown); this.viewArea.build(this.shown);
    this.trees?.select(this.shown); // not waited for: the land is there already
    this.tiles.group.visible = true; this.ready = true; this.setYear(this.year, this.reconstruction);
    this.forgetOldMaps([...this.cells(true)]); // what left the view with the previous extent
    for (const cell of this.cells(true)) { this.requestOldMap(cell); this.loadPhoto(cell, !!this.next); } // only now the sharp photo, not for the coarse in between step
    this.onSwap?.();
  }

  measure() { const r = this.container.getBoundingClientRect(); this.viewWidth = Math.max(1, r.width); this.viewHeight = Math.max(1, r.height); this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); this.renderer.setSize(this.viewWidth, this.viewHeight); }

  /** pixels: how many pixels at the bottom the timeline covers. */
  setBottomInset(pixels) { this.bottomInset = pixels; }

  /** view: { x, y } where you look at, scale in meters, turn and tilt in radians. */
  aim(camera, { x, y, scale, turn, tilt }) {
    const ratio = this.viewWidth / this.viewHeight; const distance = Math.max(8000, 1.5 * scale);
    camera.top = (scale * Math.max(1.3, 1.62 / ratio)) / 2; camera.bottom = -camera.top; camera.right = camera.top * ratio; camera.left = -camera.right; camera.far = distance * 3;
    camera.near = -camera.far; // behind the camera too: it looks without perspective, and looking flat the foreground drops out otherwise
    const down = (camera.top * 2 * (this.bottomInset ?? 0)) / 2 / this.viewHeight; camera.top -= down; camera.bottom -= down; // middle of the free space above the timeline
    camera.up.set(0, 0, 1); camera.position.set(x - distance * Math.cos(tilt) * Math.cos(turn), y - distance * Math.cos(tilt) * Math.sin(turn), distance * Math.sin(tilt));
    camera.lookAt(x, y, 0); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  }

  /** View ray under a spot on the screen: start point and direction. */
  ray(sx, sy, view) {
    this.aim(this.camera, view); const p = new THREE.Vector3((sx / this.viewWidth) * 2 - 1, 1 - (sy / this.viewHeight) * 2, -1).unproject(this.camera);
    return [p, this.camera.getWorldDirection(new THREE.Vector3())];
  }

  /** Returns the spot of a building on the screen in pixels, measured at ground level. */
  screenPosition(view) {
    this.aim(this.camera, view); const { uBaseHeight, uFactor } = sharedUniforms;
    const toScreen = new THREE.Matrix4().multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse); const p = new THREE.Vector3();
    return (building, on = 0) => { p.set(building.x, building.y, (building.groundLevel - uBaseHeight.value) * uFactor.value + on).applyMatrix4(toScreen); return [((p.x + 1) / 2) * this.viewWidth, ((1 - p.y) / 2) * this.viewHeight]; };
  }

  /** Returns a test whether a building is on the free screen. */
  onScreen(view) {
    const position = this.screenPosition(view); const below = this.viewHeight - (this.bottomInset ?? 0); // the timeline lies below that
    return (building) => { const [x, y] = position(building); return x >= 0 && x <= this.viewWidth && y >= 0 && y <= below; };
  }

  /** Returns a test whether a cell [x, y, size] touches the window, also beside and below the timeline: the rectangle around its corners, so also if it fills the whole window. */
  cellOnScreen(view) {
    const position = this.screenPosition(view);
    return ([x, y, size]) => {
      const [px, py] = [0, 1].map((i) => [[x, y], [x + size, y], [x, y + size], [x + size, y + size]].map(([a, b]) => position({ x: a, y: b, groundLevel: this.landscape.heightAt(a, b) })[i]));
      return Math.max(...px) >= 0 && Math.min(...px) <= this.viewWidth && Math.max(...py) >= 0 && Math.min(...py) <= this.viewHeight;
    };
  }

  /** Is there something of the previous land on the screen that the new one does not have? */
  loses(view) {
    if (!this.previous) return false;
    const onScreen = this.cellOnScreen(view);
    return this.previousCells.some((c) => { const square = [c.x0, c.y0, c.size]; return !coveredBySquares(square, this.target.squares) && onScreen(square); });
  }

  /** Point at height zero under a spot on the screen, for panning and zooming. */
  ground(sx, sy, view) {
    const [p, r] = this.ray(sx, sy, view); const t = -p.z / r.z; return [p.x + r.x * t, p.y + r.y * t];
  }

  /** The parcel under a spot on the screen, or null. */
  parcelAt(sx, sy, view) {
    const [p, r] = this.ray(sx, sy, view); return this.parcels?.parcelAt(p.toArray(), r.toArray()) ?? null;
  }

  /** [x, y] of the terrain under a spot on the screen, or null. */
  groundPointAt(sx, sy, view) {
    const [p, r] = this.ray(sx, sy, view); return this.shown ? groundAt(this.landscape, this.shown, p.toArray(), r.toArray()) : null;
  }

  /** moving: the camera still moves to its target by itself. The cells are chosen for that target, so until there the previous land stays if needed. */
  draw(view, moving) {
    const { squares, x, y, size } = this.target;
    const [x0, y0, x1, y1] = squaresBox(squares.length ? squares : [[x, y, size]]); // without cells the core, otherwise the camera computes with NaN; we always load for the whole extent, also when you are zoomed in
    // Twice as wide: an L or a row of cells, and the time bar that shifts the camera, must not let anything fall out of view
    this.aim(this.loadCamera, { ...view, x: (x0 + x1) / 2, y: (y0 + y1) / 2, scale: 2 * Math.max(x1 - x0, y1 - y0) }); this.tiles.setResolutionFromRenderer(this.loadCamera, this.renderer); this.tiles.update();
    if (!this.ready && this.complete() && this.imagesLoaded(view) && !(moving && this.loses(view))) this.swap(view);
    if (this.next && (this.ready || this.failed)) this.select(this.next);
    if (!this.previous) this.cleanUpCells();
    this.aim(this.camera, view); const own = this.ownCamera?.();
    if (own) {
      // Photo mode looks over the ground from close by: there every cell at its largest
      if (this.ready && this.ownPhoto !== this.shown) { this.ownPhoto = this.shown; this.loadPhotos(); }
      this.track?.followPhoto(); this.trees?.follow(this, view, own.userData.eye); this.renderer.render(this.scene, own);
    } else {
      this.ownPhoto = null;
      this.aim(this.camera, view); // ownCamera() may have just closed photo mode, and then the camera has moved
      this.parcels?.follow(this.camera, view.scale); this.boundaries?.follow(this.camera, view.scale, (this.camera.top - this.camera.bottom) / this.viewHeight); this.track?.follow(this.camera, view.scale, (this.camera.top - this.camera.bottom) / this.viewHeight); this.viewArea.follow(this.camera, view.scale); this.trees?.follow(this, view); this.render();
      this.followDetail(view);
    }
    const reported = this.reported; if (this.oldMapInView() !== reported) this.onOldMapImage?.();
  }

  /** With the comparison open: twice the same image, each on one side of the line, with another time. */
  render() {
    const draw = () => { this.track?.show(); this.renderer.render(this.scene, this.camera); };
    if (!this.comparison) return void draw();
    const r = this.renderer; const x = Math.round(this.comparison.from * this.viewWidth);
    r.setScissorTest(true);
    try { r.setScissor(0, 0, x, this.viewHeight); draw(); this.withComparison(() => { r.setScissor(x, 0, this.viewWidth - x, this.viewHeight); draw(); }); } finally { r.setScissorTest(false); }
  }

  /** Only once the previous image is gone: that still uses these cells, and then they would come back into memory for good. */
  cleanUpCells() {
    for (const cell of this.disposed.splice(0)) { cell.cleanUp(); this.landscape.forget?.(Math.log2(cell.size / 100), cell.x0 / cell.size, cell.y0 / cell.size, cell.height.image.data); }
  }

  /**
   * Number of the building to be seen under this spot, or -1. Draws a small square around the spot
   * with the building number in every pixel, and takes the hit nearest to the middle.
   * photoCamera: the camera of photo mode, instead of the view.
   */
  pick(sx, sy, view, radius, photoCamera) {
    const size = 2 * radius + 1; const pixels = new Uint8Array(size * size * 4); const target = new THREE.WebGLRenderTarget(size, size);
    let camera = this.camera;
    if (photoCamera) camera = pickCamera(photoCamera, sx, sy, this.viewWidth, this.viewHeight, radius);
    else { this.aim(camera, view); camera.setViewOffset(this.viewWidth, this.viewHeight, Math.floor(sx) - radius, Math.floor(sy) - radius, size, size); }
    const layers = [this.parcels, this.boundaries, this.track, this.viewArea, this.trees].filter(Boolean).map((layer) => [layer.group, layer.group.visible]); // off: being transparent they mix with the building numbers. In photo mode all but the trees are hidden already
    sharedUniforms.uPick.value = 1;
    for (const [group] of layers) group.visible = false;
    const draw = () => this.renderer.render(this.scene, camera);
    this.renderer.setRenderTarget(target); if (this.comparison && sx >= this.comparison.from * this.viewWidth) this.withComparison(draw); else draw(); this.renderer.readRenderTargetPixels(target, 0, 0, size, size, pixels);
    this.renderer.setRenderTarget(null); sharedUniforms.uPick.value = 0; this.camera.clearViewOffset(); target.dispose();
    for (const [group, visible] of layers) group.visible = visible;
    let number = -1; let best = Infinity;
    for (let i = 0; i < size * size; i++) {
      const n = pixels[4 * i] + 256 * pixels[4 * i + 1] + 65536 * pixels[4 * i + 2]; const d = Math.hypot((i % size) - radius, Math.floor(i / size) - radius);
      if (n && d < best) { best = d; number = n - 1; }
    }
    return number;
  }
}
