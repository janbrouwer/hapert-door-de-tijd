// Loads and shows the extent with 3DTilesRendererJS.
//
// The cells follow the grid of GeoTOP: level 0 is 100 x 100 m, every level doubles it.
// An extent is a set of whole cells on one level: every cell that touches the window.
// This file says which squares are drawn; images, camera and picking are in tile-images.js, tile-camera.js and tile-pick.js.
import * as THREE from 'three';
import { TilesRenderer } from '3d-tiles-renderer';
import { BaseRegion, LoadRegionPlugin } from '3d-tiles-renderer/plugins';
import { cellExists, coveredBySquares, squaresBox, touches } from '../landscape/boundary.js';
import { Boundaries } from './boundaries.js';
import { ViewArea } from './view-area.js';
import { Trees } from './trees.js';
import { sharedUniforms } from './material.js';
import { Cell } from './cell.js';
import { makeWalls } from './walls.js';
import { tileImages } from './tile-images.js';
import { tileCamera } from './tile-camera.js';
import { tilePick } from './tile-pick.js';

/** Describes the existing cells as 3D Tiles. Levels above maxLevel get no content. */
export function makeTileset({ size, minLevel = 0, maxLevel, cells }) {
  const exists = cellExists({ cells });
  const top = Math.ceil(Math.log2(size / 100));
  const tile = (n, i, j) => {
    const side = 100 * 2 ** n;
    if (i * side >= size || j * side >= size || (n <= maxLevel && !exists(n, i, j))) return null;
    const t = {
      level: n,
      square: [i * side, j * side, side],
      refine: 'REPLACE',
      geometricError: n > minLevel ? 0.25 * 2 ** n : 0,
      boundingVolume: { box: [(i + 0.5) * side, (j + 0.5) * side, 0, side / 2, 0, 0, 0, side / 2, 0, 0, 0, 400] },
    };
    if (n <= maxLevel) t.content = { uri: `${n}/${i}/${j}.cell` };
    if (n > minLevel)
      t.children = [0, 1, 2, 3].map((k) => tile(n - 1, i * 2 + (k & 1), j * 2 + (k >> 1))).filter(Boolean);
    return n > maxLevel && !t.children.length ? null : t;
  };
  return { asset: { version: '1.1' }, geometricError: 1e6, root: tile(top, 0, 0) };
}

/** Only what touches a wanted cell, and the same level of detail everywhere. So nothing sticks out of the extent. */
class Extent extends BaseRegion {
  constructor(n, squares) {
    super({ mask: true });
    Object.assign(this, { n, squares });
  }
  intersectsTile(_, t) {
    return this.squares.some((square) => touches(t.square, square));
  }
  calculateDistance() {
    return 0;
  }
  calculateError(t) {
    return t.level > this.n ? 1e6 : 0;
  }
}

/** The 3D view. Its methods for images are in tile-images.js, for the camera in tile-camera.js, for picking in tile-pick.js; they are added below the class. */
export class TileView {
  constructor(container, landscape) {
    this.container = container;
    this.landscape = landscape;
    this.scene = new THREE.Scene();
    this.ready = false;
    this.pending = new Map();
    this.error = null;
    this.failedTiles = [];
    this.failed = false; // failed: a cell of this extent did not come
    this.ownCamera = null; // () => camera or null: then that one draws instead of the normal view (photo mode)
    this.comparison = null; // comparison open: { from: part of the width, uniformValues: values of sharedUniforms to the right of it }
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0, 0);
    container.append(this.renderer.domElement);
    this.camera = new THREE.OrthographicCamera();
    this.loadCamera = new THREE.OrthographicCamera();
    this.exists = cellExists(landscape.meta);
    this.tiles = new TilesRenderer('https://landscape.local/tileset.json');
    this.tiles.errorTarget = 1.5;
    this.area = new LoadRegionPlugin();
    this.tiles.registerPlugin({
      name: 'CELLS',
      fetchData: async (url) =>
        url.endsWith('tileset.json') ? new Response(JSON.stringify(makeTileset(landscape.meta))) : new ArrayBuffer(8),
      parseToMesh: async (_, tile) => {
        const {
          level: n,
          square: [x, y, size],
        } = tile;
        const data = await this.fetchCell(n, x / size, y / size);
        this.pending.delete(`${n}/${x / size}/${y / size}`);
        const cell = new Cell(data, x, y, size, this.landscape.buildings);
        cell.draw(this.year, this.reconstruction);
        cell.contact?.draw(this.renderer, this.year);
        cell.group.userData.owner = cell;
        this.loadPhoto(cell, true);
        if (n === this.target.n) this.requestOldMap(cell);
        this.loadRelief(cell);
        const group = new THREE.Group();
        group.add(cell.group);
        return group;
      },
    });
    this.tiles.loadAncestors = false; // only what is shown, coarser cells above it are not needed
    this.tiles.registerPlugin(this.area);
    this.tiles.setCamera(this.loadCamera);
    this.scene.add(this.tiles.group);
    this.tiles.addEventListener('load-error', (e) => {
      this.error = e.error;
      this.failed = true;
      if (e.tile) this.failedTiles.push(e.tile);
    });
    // An extent with its successor and coarser cells is at most about 100 cells; full is full, then nothing loads any more.
    // What was in view longer ago leaves memory
    this.tiles.lruCache.minSize = 64;
    this.tiles.lruCache.maxSize = 160;
    if (landscape.meta.lines) {
      this.boundaries = new Boundaries(landscape.meta.lines, landscape);
      this.scene.add(this.boundaries.group);
    }
    this.viewArea = new ViewArea(landscape);
    this.scene.add(this.viewArea.group);
    if (landscape.meta.trees) {
      this.trees = new Trees(landscape);
      this.scene.add(this.trees.group);
    }
    this.disposed = [];
    this.tiles.addEventListener('dispose-model', ({ scene }) =>
      scene.traverse((o) => {
        if (o.userData.owner) this.disposed.push(o.userData.owner);
      }),
    );
  }

  /** track: a Track, drawn along with every extent. */
  setTrack(track) {
    this.track = track;
    this.scene.add(track.group);
  }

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
      this.previousCells = [...this.cells(true)];
      this.previous = new THREE.Group();
      this.scene.add(this.previous);
      for (const cell of this.cells(true)) {
        const g = new THREE.Group();
        g.position.copy(cell.group.position);
        for (const m of cell.group.children) {
          const copy = new THREE.Mesh(m.geometry, m.material);
          copy.frustumCulled = false;
          g.add(copy);
        }
        this.previous.add(g);
      }
    }
    this.target = { ...(coarse || extent) };
    this.waitingSince = null;
    this.ready = false;
    this.failed = false;
    this.tiles.group.visible = false;
    const { n, squares } = this.target;
    // The library holds on to a failed cell and never tries it again, and then the old land stayed. resetFailedTiles does not help: that leaves it in lruCache
    for (const tile of this.failedTiles.splice(0)) this.tiles.lruCache.remove(tile);
    this.area.clearRegions();
    this.area.addRegion(new Extent(n, squares));
    // Ask for the cells right away all at once, without waiting for the library
    const loaded = this.loaded();
    for (const [x, y, size] of squares.filter((square) => !loaded(square)))
      this.fetchCell(n, x / size, y / size).catch((e) => {
        this.error = e;
        this.failed = true;
        this.pending.delete(`${n}/${x / size}/${y / size}`);
      });
    // A cell from memory has often given up its old map: ask again right away, because the new land waits for it
    const wanted = new Set(squares.map(String));
    for (const cell of this.cells()) if (wanted.has(String([cell.x0, cell.y0, cell.size]))) this.requestOldMap(cell);
  }

  /** Returns a test whether a cell [x, y, size] is in memory already. */
  loaded() {
    const present = new Set([...this.cells()].map((c) => String([c.x0, c.y0, c.size])));
    return (square) => present.has(String(square));
  }

  *cells(onlyVisible = false) {
    const result = [];
    this.tiles.forEachLoadedModel((scene, tile) => {
      if (!onlyVisible || this.tiles.visibleTiles.has(tile))
        scene.traverse((o) => {
          if (o.userData.isCell) result.push(o.userData.owner);
        });
    });
    yield* result;
  }

  /** The cells on screen now: while a new extent loads still the previous ones. */
  inView() {
    return this.previous ? this.previousCells : this.ready ? [...this.cells(true)] : [];
  }

  /** Runs run with the values of the right of the line, and then puts everything back. */
  withComparison(run) {
    const old = Object.keys(this.comparison.uniformValues).map((k) => [k, sharedUniforms[k].value]);
    try {
      for (const [k, v] of Object.entries(this.comparison.uniformValues)) sharedUniforms[k].value = v;
      return run();
    } finally {
      for (const [k, v] of old) sharedUniforms[k].value = v;
    }
  }

  setYear(year, reconstruction) {
    this.year = year;
    this.reconstruction = reconstruction;
    sharedUniforms.uYear.value = year;
    sharedUniforms.uRelief.value = reconstruction ? 0 : 1;
    sharedUniforms.uShowGroundColor.value = Number(reconstruction === 'ground');
    if (this.walls) this.walls.material.uniforms.uRiver.value = reconstruction === 'river' ? 1 : 0;
    for (const cell of this.cells()) {
      cell.draw(year, reconstruction);
      cell.contact?.draw(this.renderer, year);
      this.loadRelief(cell);
    }
  }

  complete() {
    const visible = [...this.tiles.visibleTiles];
    const wanted = new Set(this.target.squares.map(String));
    return visible.length === wanted.size && visible.every((t) => wanted.has(String(t.square)));
  }

  /** After another height of the terrain: the walls and the lines run over it. */
  followHeight() {
    if (!this.shown) return;
    this.setWalls();
    this.trees?.setGround();
    this.parcels?.build(this.parcels.extent);
    this.boundaries?.build(this.shown);
    this.track?.build(this.shown);
    this.viewArea.build(this.shown);
  }

  setWalls() {
    if (this.walls) {
      this.scene.remove(this.walls);
      this.walls.geometry.dispose();
      this.walls.material.dispose();
    }
    this.walls = makeWalls(this.landscape, this.shown);
    this.scene.add(this.walls);
    this.walls.material.uniforms.uRiver.value = this.reconstruction === 'river' ? 1 : 0;
  }

  swap(view) {
    if (this.previous) {
      this.carryOver(this.previousCells, view);
      this.scene.remove(this.previous);
      this.previous = this.previousCells = null;
    } // before forgetOldMaps and cleanUpCells: those clean up the old images
    this.shown = { ...this.target };
    this.setWalls();
    this.parcels?.build(this.shown);
    this.boundaries?.build(this.shown);
    this.track?.build(this.shown);
    this.viewArea.build(this.shown);
    this.trees?.select(this.shown); // not waited for: the land is there already
    this.tiles.group.visible = true;
    this.ready = true;
    this.setYear(this.year, this.reconstruction);
    this.forgetOldMaps([...this.cells(true)]); // what left the view with the previous extent
    for (const cell of this.cells(true)) {
      this.requestOldMap(cell);
      this.loadPhoto(cell, !!this.next);
    } // only now the sharp photo, not for the coarse in between step
    this.onSwap?.();
  }

  /** Is there something of the previous land on the screen that the new one does not have? */
  loses(view) {
    if (!this.previous) return false;
    const onScreen = this.cellOnScreen(view);
    return this.previousCells.some((c) => {
      const square = [c.x0, c.y0, c.size];
      return !coveredBySquares(square, this.target.squares) && onScreen(square);
    });
  }

  /** moving: the camera still moves to its target by itself. The cells are chosen for that target, so until there the previous land stays if needed. */
  draw(view, moving) {
    const { squares, x, y, size } = this.target;
    const [x0, y0, x1, y1] = squaresBox(squares.length ? squares : [[x, y, size]]); // without cells the core, otherwise the camera computes with NaN; we always load for the whole extent, also when you are zoomed in
    // Twice as wide: an L or a row of cells, and the time bar that shifts the camera, must not let anything fall out of view
    this.aim(this.loadCamera, { ...view, x: (x0 + x1) / 2, y: (y0 + y1) / 2, scale: 2 * Math.max(x1 - x0, y1 - y0) });
    this.tiles.setResolutionFromRenderer(this.loadCamera, this.renderer);
    this.tiles.update();
    if (!this.ready && this.complete() && this.imagesLoaded(view) && !(moving && this.loses(view))) this.swap(view);
    if (this.next && (this.ready || this.failed)) this.select(this.next);
    if (!this.previous) this.cleanUpCells();
    this.aim(this.camera, view);
    const own = this.ownCamera?.();
    if (own) {
      // Photo mode looks over the ground from close by: there every cell at its largest
      if (this.ready && this.ownPhoto !== this.shown) {
        this.ownPhoto = this.shown;
        this.loadPhotos();
      }
      this.track?.followPhoto();
      this.trees?.follow(this, view, own.userData.eye);
      this.renderer.render(this.scene, own);
    } else {
      this.ownPhoto = null;
      this.aim(this.camera, view); // ownCamera() may have just closed photo mode, and then the camera has moved
      this.parcels?.follow(this.camera, view.scale);
      this.boundaries?.follow(this.camera, view.scale, (this.camera.top - this.camera.bottom) / this.viewHeight);
      this.track?.follow(this.camera, view.scale, (this.camera.top - this.camera.bottom) / this.viewHeight);
      this.viewArea.follow(this.camera, view.scale);
      this.trees?.follow(this, view);
      this.render();
      this.followDetail(view);
    }
    const reported = this.reported;
    if (this.oldMapInView() !== reported) this.onOldMapImage?.();
  }

  /** With the comparison open: twice the same image, each on one side of the line, with another time. */
  render() {
    const draw = () => {
      this.track?.show();
      this.renderer.render(this.scene, this.camera);
    };
    if (!this.comparison) return void draw();
    const r = this.renderer;
    const x = Math.round(this.comparison.from * this.viewWidth);
    r.setScissorTest(true);
    try {
      r.setScissor(0, 0, x, this.viewHeight);
      draw();
      this.withComparison(() => {
        r.setScissor(x, 0, this.viewWidth - x, this.viewHeight);
        draw();
      });
    } finally {
      r.setScissorTest(false);
    }
  }

  /** Only once the previous image is gone: that still uses these cells, and then they would come back into memory for good. */
  cleanUpCells() {
    for (const cell of this.disposed.splice(0)) {
      cell.cleanUp();
      this.landscape.forget?.(
        Math.log2(cell.size / 100),
        cell.x0 / cell.size,
        cell.y0 / cell.size,
        cell.height.image.data,
      );
    }
  }
}
Object.assign(TileView.prototype, tileImages, tileCamera, tilePick);
