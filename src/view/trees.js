// The single trees of now: per cell of 400 m first one shape per tree, and close by merged crowns from the worker.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { LIGHT, sharedUniforms } from './material.js';
import { touches } from '../landscape/boundary.js';

export const CELL = 400;
/** Fineness of the grid (m) with at most this many trees merged at once, for the memory. */
const BUDGET = { 2: 4000, 2.5: 9000 };

export const inYear = (year, from) => year >= from;
// The two brown beeches (source bomenstichting-1682879): planted between 1880 and 1890
const BEECH_PLANTED = 1885; const BEECH_FROM = 1890;
const SLOWING = 45; // years: how fast the growth of an old tree slows down, estimated
const sizeIn = (year) => 1 - Math.exp(-(year - BEECH_PLANTED) / SLOWING);
// A tree that is no longer there, left of the drive of the Belhuis (photo rce-166-595): trunk in RD, sizes in 1975. All estimated, also that it
// grew like the beeches. Gone before 2011, when we do not know
const GONE = { rd: [145658, 375450], year: 1975, height: 17, width: 16, base: 4, until: 2010 };

/** The tree cells "column_row" that touch one of the squares [x, y, size] on screen. */
export const cellNames = (names, squares) => names.filter((name) => squares.some((s) => touches([...cornerOf(name), CELL], s)));
const cornerOf = (name) => name.split('_').map((v) => v * CELL);

/** 0: one shape per tree. Otherwise the grid on which the crowns merge, by how large a tree of 7 m is on the screen. */
export function fineness(level, metersPerPoint) {
  const points = 7 / metersPerPoint;
  if (level === 2 && points >= 9.5) return 2;
  return level <= 3 && points >= 3.5 ? 2.5 : 0;
}

export function selectFine(cells, fine) {
  if (!fine) return [];
  let left = BUDGET[fine];
  return [...cells].sort((a, b) => a.distance - b.distance).filter((c, i) => (left -= c.trees.length) >= 0 || i === 0);
}

/** Eight whole decimeters and a tint per tree, see docs/landscape-format.md. */
export function readTrees(row, name) {
  const [i, j] = cornerOf(name).map((v) => v * 10);
  return Array.from({ length: row.length / 9 }, (_, k) => {
    const [x, y, h, w, b, beech, dx, dy, tint] = row.slice(9 * k, 9 * k + 9);
    return { x: (i + x) / 10, y: (j + y) / 10, height: h / 10, width: w / 10, base: Math.min(Math.max(b / 10, 0.8), (h / 10) * 0.45), beech: beech === 1, tint, trunk: [(i + x + dx) / 10, (j + y + dy) / 10] };
  });
}

// Muted gray green, that fits the woodland and the green of the map: from blue green (conifers) to yellow green
const [YELLOW, BLUE, BEECH, BARK] = ['#8b8f74', '#6e8772', '#75665f', '#786b5c'].map((c) => new THREE.Color(c));
const blend = new THREE.Color();
/** The tint of a tree on the aerial photo, as bytes: 5 x (light + 2) + (warm + 2). The beeches keep their own color. */
export function colorOf({ tint, beech }) {
  if (beech) blend.copy(BEECH);
  else blend.copy(BLUE).lerp(YELLOW, (tint % 5) / 4).multiplyScalar((1 + 0.07 * (Math.floor(tint / 5) - 2)) ** 2.2); // the color is linear here
  return blend.toArray().map((v) => Math.round(v * 255));
}

/** foot: [x, y] of the trunk of an old tree, which from its planting grows around that foot, fast first and then ever slower, to the size that was measured in `measured`. In between that size is estimated. until: the last year of a tree that is no longer there. */
const treeMaterial = (shape, from, foot, measured, until) => new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3, uniforms: { ...sharedUniforms, ...(foot && { uFoot: { value: new THREE.Vector2(...foot) } }) }, defines: { [shape]: 1, ...(foot && { GROWS: 1 }) },
  vertexShader: `uniform float uFactor, uBaseHeight, uYear, uPick, uEvidence; in float groundLevel; out vec3 vColor, vNormal; out float vRise;
    #ifdef SKIN
    in vec4 tint;
    #else
    in vec3 center, radius, tint;
    #endif
    #ifdef GROWS
    uniform vec2 uFoot;
    #endif
    void main(){
      #ifdef SKIN
      vec3 w = position; vNormal = normal; vColor = tint.rgb; vRise = tint.a * 2. - 1.;
      #else
      vec3 w = center + position * radius; vColor = tint;
      #ifdef TRUNK
      vNormal = normal; vRise = 0.;
      #else
      vNormal = normalize(position / radius); vRise = position.z * .85;
      #endif
      #endif
      #ifdef GROWS
      float grown = clamp((1. - exp(-(uYear - ${BEECH_PLANTED}.) / ${SLOWING}.)) / (1. - exp(-(${measured}. - ${BEECH_PLANTED}.) / ${SLOWING}.)), 0., 1.);
      w = vec3(uFoot, 0.) + (w - vec3(uFoot, 0.)) * grown;
      #endif
      w.z += (groundLevel - uBaseHeight) * uFactor; gl_Position = projectionMatrix * modelViewMatrix * vec4(w, 1.);
      if (uYear < ${from}. || uPick > .5) gl_Position = vec4(2., 2., 2., 1.);
      #ifdef GROWS
      if (uEvidence > 1.5 && uYear < ${measured}.) gl_Position = vec4(2., 2., 2., 1.); // the size of then is estimated
      ${until ? `if (uYear >= ${until + 1}. || uEvidence > 1.5) gl_Position = vec4(2., 2., 2., 1.); // gone, and all about it is estimated` : ''}
      #endif
      #ifdef TRUNK
      if (uEvidence > 1.5) gl_Position = vec4(2., 2., 2., 1.); // where the trunk stands is sometimes estimated: at most possible
      #endif
    }`,
  fragmentShader: `in vec3 vColor, vNormal; in float vRise; out vec4 colorOut; ${LIGHT}
    void main(){ colorOut = linearToOutputTexel(vec4(vColor * light(vNormal) * (.88 + .12 * vRise), 1.)); }`,
});

const threeMaterials = (...a) => ({ far: treeMaterial('BALL', ...a), trunk: treeMaterial('TRUNK', ...a), skin: treeMaterial('SKIN', ...a) });

// Twenty triangles, stretched to the box from -1 to 1: that makes the shape as wide and high as measured
const BALL = (() => { const g = new THREE.IcosahedronGeometry(1, 0); g.deleteAttribute('normal'); g.deleteAttribute('uv'); return mergeVertices(g).scale(1.1756, 1.1756, 1.1756); })();
const TRUNK = new THREE.CylinderGeometry(0.7, 1, 1, 5, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);

/** One shape, per tree with its own spot, size and color. */
function perTree(shape, trees, sizes, material) {
  const g = new THREE.InstancedBufferGeometry().copy(shape); g.instanceCount = trees.length;
  const [center, radius, tint] = [new Float32Array(trees.length * 3), new Float32Array(trees.length * 3), new Uint8Array(trees.length * 3)];
  trees.forEach((tree, i) => { const [c, r, t] = sizes(tree); center.set(c, i * 3); radius.set(r, i * 3); tint.set(t, i * 3); });
  g.setAttribute('center', new THREE.InstancedBufferAttribute(center, 3)); g.setAttribute('radius', new THREE.InstancedBufferAttribute(radius, 3)); g.setAttribute('tint', new THREE.InstancedBufferAttribute(tint, 3, true));
  g.setAttribute('groundLevel', new THREE.InstancedBufferAttribute(new Float32Array(trees.length), 1));
  return new THREE.Mesh(g, material);
}

export class Trees {
  constructor(landscape) {
    this.landscape = landscape; this.group = new THREE.Group(); this.active = true; this.cells = new Map(); this.wanted = []; this.failed = new Set(); this.seen = [];
    const from = landscape.meta.trees.year;
    this.from = from; this.materials = threeMaterials(from);
  }

  /** After every new extent. */
  async select(extent) {
    this.extent = extent; this.failed.clear();
    if (!this.active) return;
    if (!this.data) {
      this.request ??= this.landscape.trees().then((d) => { this.data = d; }, () => {}).finally(() => { this.request = null; }); // when it fails, again at the next extent
      await this.request;
    }
    if (this.data && this.active) this.setCells();
  }

  setCells() {
    const wanted = new Set(cellNames(Object.keys(this.data), this.extent.squares));
    for (const c of this.cells.values()) if (!wanted.has(c.cell)) this.remove(c);
    for (const name of wanted) if (!this.cells.has(name)) this.add(name);
    this.setGround(); this.changed = true;
  }

  /** Every old tree gets its own little cell, because it stands there earlier than its neighbours. Those first: they go first when merging. */
  add(name) {
    const all = readTrees(this.data[name], name); const numbers = [...all.keys()];
    for (const i of numbers.filter((i) => all[i].beech)) this.make(`${name}/${i}`, name, all, [i], BEECH_FROM, threeMaterials(BEECH_FROM, all[i].trunk, this.from));
    this.addGone(name);
    this.make(name, name, all, numbers.filter((i) => !all[i].beech), this.from, this.materials);
  }

  /** The vanished tree, when its spot falls in this cell. It is in no file: row [[]] gives the worker a whole crown without blobs. */
  addGone(name) {
    const [x, y] = GONE.rd.map((v, a) => v - this.landscape.meta.origin[a]);
    if (`${Math.floor(x / CELL)}_${Math.floor(y / CELL)}` !== name) return;
    // The size that the shader draws in `until`, so that the tree has the estimated size in GONE.year
    const scale = sizeIn(GONE.until) / sizeIn(GONE.year);
    const tree = { x, y, height: GONE.height * scale, width: GONE.width * scale, base: GONE.base * scale, beech: false, tint: 12, trunk: [x, y] };
    this.make(`${name}/gone`, name, [tree], [0], BEECH_FROM, threeMaterials(BEECH_FROM, tree.trunk, GONE.until, GONE.until), [[]]);
  }

  /** numbers: which trees of tree cell `cell` are in it. from: the first year in which they are to be seen. */
  make(name, cell, all, numbers, from, materials, row) {
    const trees = numbers.map((i) => all[i]); const corner = cornerOf(cell);
    const far = perTree(BALL, trees, (t) => [[t.x, t.y, (t.base + t.height) / 2], [t.width / 2, t.width / 2, (t.height - t.base) / 2], colorOf(t)], materials.far);
    const bark = BARK.toArray().map((v) => Math.round(v * 255));
    const trunk = perTree(TRUNK, trees, (t) => { const thick = Math.max(0.08, t.width * 0.031); return [[...t.trunk, -0.3], [thick, thick, Math.min(t.height * 0.6, t.base + (t.height - t.base) * 0.4) + 0.3], bark]; }, materials.trunk);
    trunk.visible = this.withTrunks ?? false; this.group.add(far, trunk); this.cells.set(name, { name, cell, numbers, row, count: all.length, from, materials, corner, trees, far, trunk, fine: 0, skin: null });
  }

  remove(c) {
    this.removeSkin(c);
    for (const m of [c.far, c.trunk]) { this.group.remove(m); m.geometry.dispose(); }
    if (c.materials !== this.materials) for (const m of Object.values(c.materials)) m.dispose();
    this.cells.delete(c.name);
  }

  removeSkin(c) {
    if (!c.skin) return;
    this.group.remove(c.skin); c.skin.geometry.dispose(); c.skin = null; c.fine = 0; c.far.visible = true;
  }

  /** The height of the ground under every trunk, from the loaded cells of the terrain. */
  setGround() {
    for (const c of this.cells.values()) {
      const ground = c.trees.map((t) => this.landscape.heightAt(...t.trunk, this.extent.n));
      for (const m of [c.far, c.trunk]) { const a = m.geometry.attributes.groundLevel; a.array.set(ground); a.needsUpdate = true; }
      // Around the whole cell, also with the height at its largest: what lies out of view is then not drawn
      const high = 45 + 10 * Math.max(...ground.map((h) => Math.abs(h - sharedUniforms.uBaseHeight.value)));
      c.sphere = new THREE.Sphere(new THREE.Vector3(c.corner[0] + CELL / 2, c.corner[1] + CELL / 2, 0), Math.hypot(CELL * 0.75, high));
      c.far.geometry.boundingSphere = c.trunk.geometry.boundingSphere = c.sphere;
      if (c.skin) this.groundUnderSkin(c, ground);
    }
  }

  groundUnderSkin(c, ground = c.far.geometry.attributes.groundLevel.array) {
    const a = c.skin.geometry.attributes.groundLevel; const first = c.skin.userData.first;
    for (let i = 0; i < c.trees.length; i++) a.array.fill(ground[i], first[i], first[i + 1]);
    a.needsUpdate = true; c.skin.geometry.boundingSphere = c.sphere;
  }

  /** Every frame. Only chooses again once the view rests for a moment, and does and makes nothing as long as nothing changes. eye: in photo mode the spot of the photographer. */
  follow(tileView, view, eye) {
    if (!tileView.ready) return; // on the way a coarser extent can stand there for a moment, and we do not throw the crowns away for that
    const year = Math.max(sharedUniforms.uYear.value, tileView.comparison?.uniformValues.uYear ?? -Infinity); // left or right of "Nu"
    const showsFrom = [this.from, BEECH_FROM].find((from) => inYear(year, from)) ?? 0; // the youngest first year of what there is to be seen
    // In photo mode the choice depends on the viewpoint only, so not on the flight to it
    const image = eye ? [eye.x, eye.y] : [view.x, view.y, view.scale, view.turn, view.tilt, tileView.viewWidth, tileView.viewHeight];
    if (image.length !== this.seen.length || image.some((v, i) => v !== this.seen[i]) || this.showsFrom !== showsFrom) {
      this.seen = image; this.showsFrom = showsFrom; this.since = performance.now();
    }
    if (!this.changed && !(this.since && performance.now() - this.since > 200)) return;
    this.changed = false; this.since = 0;
    if (this.active && this.cells.size) this.review(tileView, view, eye);
  }

  review(tileView, view, eye) {
    // The photographer stands among the trees: there always the finest grid and the trunks. The map camera says nothing then
    this.fine = !this.showsFrom ? 0 : eye ? 2 : fineness(this.extent.n, (tileView.camera.top - tileView.camera.bottom) / tileView.viewHeight);
    this.withTrunks = !!eye || 0.45 / tileView.screenPixel() >= 1; // a trunk narrower than a pixel we leave out
    for (const c of this.cells.values()) c.trunk.visible = this.withTrunks;
    const counts = (c) => c.from <= this.showsFrom && onScreen([...c.corner, CELL]);
    if (!this.fine) { this.abort(); for (const c of this.cells.values()) this.removeSkin(c); return; }
    const onScreen = eye ? () => true : tileView.cellOnScreen(view); const { x, y } = eye ?? view;
    for (const c of this.cells.values()) c.distance = Math.hypot(c.sphere.center.x - x, c.sphere.center.y - y);
    const chosen = selectFine([...this.cells.values()].filter(counts), this.fine);
    if (!chosen.length) this.abort(); // nothing to merge, also not what is still on the way
    const pending = this.busy?.fine === this.fine ? this.busy.c : null;
    this.wanted = chosen.filter((c) => c.fine !== this.fine && c !== pending && !this.failed.has(c.name));
    this.chosen = chosen;
    for (const c of this.cells.values()) if (!chosen.includes(c)) this.removeSkin(c);
    this.next();
  }

  /** One cell at a time to the worker, the nearest first. */
  next() {
    if (this.busy) return;
    let c; do { c = this.wanted.shift(); } while (c && this.cells.get(c.name) !== c);
    if (!c) return void this.stopWorker(); // done: its grids and garbage need not stay in memory
    if (!this.worker) {
      this.worker = new Worker(new URL('./tree-worker.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e) => this.done(e.data);
      // When the worker does not load it takes nothing any more: away with it first, the next cell gets a new one
      this.worker.onerror = () => { this.stopWorker(); if (this.busy) this.done({ failed: true }); };
    }
    this.busy = { c, fine: this.fine };
    this.worker.postMessage({
      url: new URL(`./landscape/trees/${c.cell}.json`, location.href).href, corner: c.corner, fine: this.fine, numbers: c.numbers, count: c.count, row: c.row,
      trees: c.trees.map(({ x, y, base, height, width }) => ({ x, y, base, height, width })), colors: c.trees.map(colorOf),
    });
  }

  done(result) {
    const { c, fine } = this.busy; this.busy = null;
    if (result.failed) this.failed.add(c.name);
    else if (this.cells.get(c.name) === c && this.fine === fine && this.chosen.includes(c)) { // meanwhile it can be out of view
      const g = new THREE.BufferGeometry(); g.setIndex(new THREE.BufferAttribute(result.index, 1));
      g.setAttribute('position', new THREE.BufferAttribute(result.position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(result.normal, 4, true));
      g.setAttribute('tint', new THREE.BufferAttribute(result.color, 4, true)); g.setAttribute('groundLevel', new THREE.BufferAttribute(new Float32Array(result.position.length / 3), 1));
      this.removeSkin(c); c.skin = new THREE.Mesh(g, c.materials.skin); c.skin.userData.first = result.first; c.fine = fine;
      this.groundUnderSkin(c); this.group.add(c.skin); c.far.visible = false; // at once: never a moment without trees
    }
    this.next();
  }

  /** The switch. Off frees the memory. */
  set(active) {
    this.active = active;
    if (active) { if (this.extent) this.select(this.extent); return; }
    for (const c of this.cells.values()) this.remove(c);
    this.abort();
  }

  abort() { this.stopWorker(); this.busy = null; this.wanted = []; }

  stopWorker() { this.worker?.terminate(); this.worker = null; }
}
