// Shaders and geometry for a cell: terrain from a height map, buildings that stand on the terrain.
import * as THREE from 'three';
import { normal } from '../landscape/normal.js';
import { bounds, wallLines } from '../landscape/boundary.js';
import { PHOTO_MARGIN } from '../landscape/aerial-photo.js';
import { oldMapLevel } from '../landscape/old-map.js';
import { covered, selectPieces } from '../landscape/carry-over.js';
import { makeContactShadow, footprints } from './contact-shadow.js';
import { drawMap } from './map.js';
import { texts } from '../texts.js';
import { SMOOTH_GLSL, groundUniforms, GROUND_COLOR_GLSL, layerWalls, REMOVED_GLSL } from './subsurface.js';

/** Shared by everything on screen. So moving a slider is changing a number. */
export const sharedUniforms = {
  uFactor: { value: 1 }, // height difference: only terrain and subsurface, not the buildings
  uBaseHeight: { value: 28 }, // height that is at 0, in meters NAP
  uYear: { value: 1932 },
  uViewMode: { value: 0 }, // 0 landscape, 1 certainty, 2 construction period, 3 subsurface
  uSelection: { value: Array(8).fill(-1) }, // numbers of the selected buildings, at most 8 in one spot
  uHighlightYears: { value: new THREE.Vector2(0.5, 0.5) }, // light up: buildings with this year as start (x) or end (y); 0.5 is no year
  uEvidence: { value: 1 }, // models with a certainty per face show only faces of at least this level
  uPhoto: { value: 0 }, // how strong the photo lies on the roofs
  uPhotoYear: { value: 0 }, // year of that photo
  uTerrainPhoto: { value: 0 }, // how strong the photo lies on the terrain, apart from the roofs
  uGrayness: { value: 0 }, // how gray the photo on the terrain is, from 0 to 1: the further before the first photo, the grayer
  uShowOldMap: { value: 0 }, // 1 if the terrain shows the old map instead of the drawn one
  uPick: { value: 0 }, // 1 while picking: buildings draw their number instead of color
  uDetail: { value: null }, // sharp aerial photo of what you see
  uDetailRect: { value: new THREE.Vector4(0, 0, 1, 1) }, // x, y, width, height in meters
  uDetailOn: { value: 0 },
  uRelief: { value: 1 }, // 0 in a reconstruction: that does not know the roads and ditches of now
  uShowGroundColor: { value: 0 }, // 1 if the ground gets the color of the top layer from GeoTOP
  uReliefFit: { value: 0 }, // how well the height of now fits the chosen year: relief on photo and old map
};
export const CERTAINTY_COLORS = ['#f1ead9', '#b9cbd9', '#5f8fb3', '#123f63'];
export const PERIODS = [[1833, '#3d1c12', texts.until1832], [1900, '#8f3b1b', texts.from1833], [1950, '#d0702c', texts.from1900], [2000, '#efb25f', texts.from1950], [Infinity, '#fbecc8', texts.from2000]];

const POINTS = 201; const TEXTURE_SIZE = 1024;
const EMPTY = new THREE.DataTexture(new Uint8Array([200, 200, 200, 255]), 1, 1); EMPTY.needsUpdate = true;
sharedUniforms.uDetail.value = EMPTY;
const NO_CONTACT = new THREE.DataTexture(new Uint8Array(4), 1, 1); NO_CONTACT.needsUpdate = true;

const RELIEF_STRENGTH = 0.6; // at full strength steep heaps turn black and it no longer reads as a map
const RELIEF_PHOTO = 0.75; // stronger than on the map, otherwise ditches get lost in the photo; at 1 forest edges turn black
const RELIEF_OLD_MAP = 0.7; // strong, otherwise it gets lost between the lines and letters; those stay readable this way
const CONTACT = 0.35; // how dark the ground gets against a wall
const SOFTER = 0.7; // this much of the light on slopes drops out where the relief image already shades

function photoTexture(image) {
  const fromCanvas = image instanceof HTMLCanvasElement; // an ImageBitmap is already flipped
  const t = fromCanvas ? new THREE.CanvasTexture(image) : new THREE.Texture(image); if (!fromCanvas) t.flipY = false;
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; t.needsUpdate = true; return t; // anisotropy: it stays sharp when seen at a slant
}

/** Draws the pieces of selectPieces on a canvas pixels wide. What stays empty is transparent. */
function compose(pieces, pixels) {
  const canvas = new OffscreenCanvas(pixels, pixels); const c = canvas.getContext('2d'); c.imageSmoothingQuality = 'high';
  for (const piece of pieces) c.drawImage(piece.image, ...piece.sourceRect, ...piece.targetRect);
  const t = new THREE.Texture(canvas); t.flipY = false; t.premultiplyAlpha = true; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; t.needsUpdate = true;
  t.userData.pieces = pieces.map(({ box, res }) => ({ box, res })); // remember what is how sharp where, for the next cell
  return t;
}

/** Frees the memory of a photo or old map. A canvas only does so when it has no size left. */
function discard(t) { t?.dispose(); t?.image.close?.(); if (t?.userData.pieces) t.image.width = t.image.height = 0; }

/** Puts the sharp photo over rect { x, y, width, height }, or removes it without arguments. */
export function setDetail(image, rect) {
  const old = sharedUniforms.uDetail.value; if (old !== EMPTY) { old.dispose(); old.image.close?.(); }
  sharedUniforms.uDetail.value = image ? photoTexture(image) : EMPTY; sharedUniforms.uDetailOn.value = image ? 1 : 0;
  if (image) sharedUniforms.uDetailRect.value.set(rect.x, rect.y, rect.width, rect.height);
}

// The aerial photo at a point: the sharp one if it is there, with a soft edge, otherwise that of the cell
// The photo of a cell is wider than the cell: position 0..1 in the cell becomes photoUv
const PHOTO = `uniform sampler2D uPhotoTexture, uDetail; uniform vec4 uDetailRect; uniform float uDetailOn, uHasPhoto, uSize;
  vec2 photoUv(vec2 at){ return (at + ${PHOTO_MARGIN}) / ${1 + 2 * PHOTO_MARGIN}; }
  vec4 aerialPhoto(vec2 uv, vec2 world){
    vec4 tint = texture(uPhotoTexture, uv); // color times opacity: a below 1 where a composed photo has nothing yet
    if (uDetailOn > .5) {
      vec2 q = (world - uDetailRect.xy) / uDetailRect.zw; vec2 edge = min(q, 1. - q) * uDetailRect.zw;
      tint = mix(tint, vec4(texture(uDetail, q).rgb, 1.), smoothstep(0., 8., min(edge.x, edge.y))); // mixed like this an empty piece gives no dark edge
    }
    tint.rgb /= max(tint.a, .001); return tint;
  }`;
/** The red of a selected building and parcel: the same as --accent in main.css. */
export const ACCENT = new THREE.Color('#c8382a');
export const LIGHT = `float light(vec3 n){ return .66 + .4 * max(dot(normalize(n), normalize(vec3(-.5, .35, .8))), 0.); }`;

const grid = (() => { // a flat grid, shared by all cells
  const g = new THREE.BufferGeometry(); const ij = new Uint16Array(POINTS * POINTS * 2); const index = new Uint32Array((POINTS - 1) ** 2 * 6);
  for (let j = 0, k = 0; j < POINTS; j++) for (let i = 0; i < POINTS; i++) { ij[k++] = i; ij[k++] = j; }
  for (let j = 0, k = 0; j < POINTS - 1; j++) for (let i = 0; i < POINTS - 1; i++) { const a = j * POINTS + i; index.set([a, a + 1, a + POINTS + 1, a, a + POINTS + 1, a + POINTS], k); k += 6; }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3)); g.setAttribute('ij', new THREE.BufferAttribute(ij, 2)); g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
})();

// Every cell has a material of its own, because every cell has its own photo. The program is shared
const buildingMaterial = (photo) => new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...sharedUniforms, ...photo },
  vertexShader: `uniform float uFactor, uBaseHeight, uYear, uViewMode, uSelection[8], uEvidence, uPhoto, uPhotoYear; uniform vec2 uHighlightYears;
    in float terrainLevel, number, roof, evidence, warm; in vec2 period, counted; in vec3 color, certaintyColor, periodColor, faceNormal; out vec3 vColor, vNormal; out float vSelected; flat out float vNumber, vPhoto, vGuessed, vGroup; out vec2 vPosition, vWorld;
    void main(){
      // Roofs show the photo, read straight from above, if the building stood then. Not in Certainty and Construction period
      vPhoto = roof * uPhoto * float(period.x <= uPhotoYear && uPhotoYear <= period.y && (uViewMode < .5 || uViewMode > 2.5));
      vPosition = position.xy; vWorld = (modelMatrix * vec4(position, 1.)).xy;
      vNormal = faceNormal; vSelected = 0.; vNumber = number; vGuessed = float(evidence < .5);
      vColor = uViewMode > 1.5 && uViewMode < 2.5 ? periodColor : uViewMode > .5 && uViewMode < 1.5 ? certaintyColor : color;
      // Without inventions a model with its own certainty gets one tint for the whole house, so that no part claims a color, except with ownColor.
      bool own = evidence < 8.;
      if (own && warm > .5 && uEvidence > .5 && (uViewMode < .5 || uViewMode > 2.5)) vColor = vec3(1.09, .99, .83) * dot(vColor, vec3(.2126, .7152, .0722));
      for (int i = 0; i < 8; i++) if (abs(number - uSelection[i]) < .5) vSelected = .8;
      vGroup = max(counted.x * float(period.x == uHighlightYears.x), counted.y * float(period.y == uHighlightYears.y)); if (vGroup > .5) vSelected = .95;
      vec3 p = position; float ground = (terrainLevel - uBaseHeight) * uFactor;
      p.z = ground + (p.z < .01 ? -.4 * uFactor : p.z); // walls run on a little, otherwise a gap opens on a slope
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      if (uYear < period.x || uYear > period.y || evidence < uEvidence - .5) gl_Position = vec4(2., 2., 2., 1.); // not in this year, or too uncertain
    }`,
  fragmentShader: `uniform float uPick; in vec3 vColor, vNormal; in float vSelected; flat in float vNumber, vPhoto, vGuessed, vGroup; in vec2 vPosition, vWorld; out vec4 colorOut; ${LIGHT} ${PHOTO}
    void main(){
      // When picking: number + 1 in red, green and blue, so that 0 stays 'no building'
      if (uPick > .5) { int n = int(vNumber + 1.5); colorOut = vec4(float(n & 255), float(n >> 8 & 255), float(n >> 16 & 255), 255.) / 255.; return; }
      // Outside the photo of the cell the roof keeps its own color, rather than a smeared edge
      vec2 uv = photoUv(vPosition / uSize); float within = float(uv == clamp(uv, 0., 1.));
      vec4 aerial = aerialPhoto(uv, vWorld); float photo = vPhoto * uHasPhoto * within * aerial.a; vec3 tint = mix(vColor, aerial.rgb, photo);
      float red = mix(vSelected, .3, vGroup * photo); // a clicked group keeps its real roof, with a red haze so that you see it straight from above too
      if (vGuessed > .5 && mod(gl_FragCoord.x + gl_FragCoord.y, 8.) < 3.) tint *= .6; // what we made up is hatched
      colorOut = linearToOutputTexel(vec4(mix(tint, vec3(${ACCENT.toArray().join(', ')}), red) * light(vNormal), 1.)); }`,
});
export const STYLE_COLORS = { thatch: ['#79716a', '#b9907b'], tiles: ['#a0685a', '#d2bba9'], barn: ['#9a9fa3', '#dcd8d0'], new: ['#5f5f64', '#ece8e1'] };
const linear = (hex) => new THREE.Color(hex).toArray();
// Models with a certainty per face: a color per kind. Below probable somewhat grayer
export const KIND_COLORS = { wall: '#e3dccd', roof: '#9a6f61', 'orange-tiles': '#d48a62', 'brown-brick': '#926b5c', plinth: '#7a7168', cornice: '#e6e0d4', 'window-frame': '#e9e4d9', glass: '#626b72', door: '#665f58', brick: '#a97a64', 'red-brick': '#8a4f3f', 'light-brick': '#c3a994', stone: '#a9a79f', slate: '#54595f', cement: '#b5ad9c', lead: '#8a9096', 'dark-brick': '#756454', 'light-pointed-brick': '#a8988a', 'roofing-felt': '#4a4a47', wood: '#6f675d', oak: '#9a5f33', green: '#2e4a40', red: '#8f2a30', 'sail-stock': '#363b3f', aluminum: '#c9cdcb', 'locomotive-green': '#2c4a3b', 'locomotive-trim': '#20362b', interior: '#1f2624', boiler: '#343938', iron: '#2b2b2d', 'tram-panel': '#8c7c52', 'tram-roof': '#8f9092', 'tram-trim': '#5d5e60', carriage: '#c4bcac', 'carriage-trim': '#8f887c', 'tram-window': '#2a3238', wagon: '#a1988b', 'wagon-door': '#857d71', 'church-door': '#a59a88', 'old-wood': '#b9b1a3', plaster: '#d0c8b8', reveal: '#54483f', 'soldier-course': '#86604f', 'church-glass': '#7d8283', 'window-wood': '#a19e95' };
// Panes and boiler of the tram do not get grayer: otherwise the window band of a carriage disappears, and the boiler looks like a light plate in the opening
const DARK = ['tram-window', 'boiler'];
const kindColor = (kind, level) => (level < 2 && !DARK.includes(kind) ? new THREE.Color(KIND_COLORS[kind]).lerp(new THREE.Color('#807d78'), 0.55).toArray() : linear(KIND_COLORS[kind]));
/** Equally light or dark, without color. */
const gray = ([r, g, b]) => Array(3).fill(0.2126 * r + 0.7152 * g + 0.0722 * b);
// (highest - lowest) / brightness, in linear rgb: 95% of the aerial photo of 2016 stays below this, see docs/architecture.md
const MAX_SATURATION = 0.6;
// Choice of the owner: a bit brighter than the brightest orange tiled roofs on the aerial photo (0.79 to 0.88), less bright than on the color photo (1.62)
const MAX_ORANGE_TILES = 1.2;
/** Mixes a color that is brighter than the aerial photo with its own gray, down to that limit. */
const muted = (color, limit) => {
  const grayed = gray(color); const share = (limit * grayed[0]) / (Math.max(...color) - Math.min(...color));
  return share < 1 ? color.map((value, i) => grayed[i] + share * (value - grayed[i])) : color;
};
const HUGE = 1e7; // Infinity is not allowed in a buffer

/** Makes one mesh of all buildings in a cell. A building has faces: [kind, ring, ...holes]. */
export function makeBuildings(buildings, x0, y0, photo) {
  const a = { position: [], evidence: [], counted: [], warm: [], roof: [], terrainLevel: [], number: [], period: [], color: [], certaintyColor: [], periodColor: [], faceNormal: [] };
  for (const building of buildings) {
    const [roof, wall] = (STYLE_COLORS[building.style] ?? STYLE_COLORS.tiles).map(linear);
    const certain = linear(CERTAINTY_COLORS[building.certainty]); const period = linear(PERIODS.find((p) => building.from < p[0])[1]);
    // evidence 9: ordinary building, always visible; the shader sees everything below 8 as a model
    for (const [i, [kind, ...rings]] of building.faces.entries()) {
      const level = building.evidence?.[i]; const own = level != null; // null: from the register next to a model, an ordinary building that is certain
      const part = building.years?.[i]; // a part with years of its own, within those of the building
      const time = [Math.max(-HUGE, building.from, part?.from ?? -HUGE), Math.min(HUGE, building.to, part?.to ?? HUGE)];
      // Does the start or end of this face count as construction or demolition of the building? An alteration does not
      const counted = [part?.from > building.from, part?.to < building.to].map((shorter) => (shorter || building.isBuilding === false ? 0 : 1));
      const tint = own ? kindColor(kind, level) : kind === 'roof' ? roof : wall; const color = building.ownColor === 'gray' ? gray(tint) : muted(tint, kind === 'orange-tiles' ? MAX_ORANGE_TILES : MAX_SATURATION);
      const certaintyColor = own ? linear(CERTAINTY_COLORS[level]) : level === null ? linear(CERTAINTY_COLORS[3]) : certain;
      const n = normal(rings[0], x0, y0);
      const axis = [0, 1, 2].reduce((m, i) => (Math.abs(n[i]) > Math.abs(n[m]) ? i : m), 0); const [u, v] = [[1, 2], [0, 2], [0, 1]][axis];
      const flat = rings.map((ring) => ring.map((p) => new THREE.Vector2(p[u], p[v]))); const points = rings.flat();
      // A vehicle stands on two points of the track: the ground runs along between them, so that it tilts with the slope
      const vehicle = building.axles?.[i]; const ground = vehicle ? (p) => { const [dx, dy] = [vehicle.b[0] - vehicle.a[0], vehicle.b[1] - vehicle.a[1]]; return vehicle.heightA + ((vehicle.heightB - vehicle.heightA) * ((p[0] - vehicle.a[0]) * dx + (p[1] - vehicle.a[1]) * dy)) / (dx * dx + dy * dy); } : () => building.groundLevel;
      for (const triangle of THREE.ShapeUtils.triangulateShape(flat[0], flat.slice(1))) for (const j of triangle) {
        const p = points[j];
        a.position.push(p[0] - x0, p[1] - y0, p[2]); a.terrainLevel.push(ground(p)); a.number.push(building.number ?? -2); a.period.push(...time);
        a.roof.push(kind === 'roof' ? 1 : 0); a.evidence.push(level ?? 9); a.counted.push(...counted); a.warm.push(building.ownColor ? 0 : 1); a.color.push(...color); a.certaintyColor.push(...certaintyColor); a.periodColor.push(...period); a.faceNormal.push(...n);
      }
    }
  }
  if (!a.position.length) return null;
  const g = new THREE.BufferGeometry(); const itemSizes = { evidence: 1, counted: 2, warm: 1, roof: 1, terrainLevel: 1, number: 1, period: 2 };
  for (const [name, values] of Object.entries(a)) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(values), itemSizes[name] ?? 3));
  const mesh = new THREE.Mesh(g, buildingMaterial(photo)); mesh.frustumCulled = false; return mesh;
}

const COARSE = 128; const SHARP = 1024; // pixels of the first and the largest image of a cell
const NO_COARSE = 256; // this small is there at once, nothing coarser has to come first

/** The two images of a cell: aerial photo (with a margin around the cell) and old map, and where they are on the cell and in the shader. */
const KINDS = {
  photo: { texture: 'photoTexture', year: 'shownPhotoYear', margin: PHOTO_MARGIN, uniforms: 'photoUniforms', textureUniform: 'uPhotoTexture', hasUniform: 'uHasPhoto' },
  oldMap: { texture: 'oldMapTexture', year: 'shownOldMapYear', margin: 0, uniforms: 'oldMapUniforms', textureUniform: 'uOldMapTexture', hasUniform: 'uHasOldMap' },
};
function put(cell, kind, t, year) {
  const spec = KINDS[kind]; discard(cell[spec.texture]); cell[spec.texture] = t; cell[spec.year] = year; cell[spec.uniforms][spec.textureUniform].value = t; cell[spec.uniforms][spec.hasUniform].value = 1;
}
/** Puts an image of the service on the cell. If that already shows something sharper from a composition, it goes underneath. */
function putImage(cell, kind, image, year) {
  const t = cell[KINDS[kind].texture];
  if (t?.userData.pieces && cell.yearOf(kind) === year) {
    const rect = cell.rectOf(kind); const width = t.image.width; const next = { box: rect, res: (rect[2] - rect[0]) / image.width, rect, image };
    if (t.userData.pieces.some((piece) => piece.res < next.res * 0.999)) {
      put(cell, kind, compose(selectPieces(rect, [next, ...cell.piecesOf(kind)], (rect[2] - rect[0]) / width), width), year);
      return void image.close?.();
    }
  }
  put(cell, kind, photoTexture(image), year);
}

/** A cell with terrain, map and buildings. */
export class Cell {
  constructor({ height, landUse, buildings, boundary }, x0, y0, size, allBuildings = buildings) {
    Object.assign(this, { x0, y0, size, landUse, boundary });
    this.contact = makeContactShadow(footprints(allBuildings, x0, y0, size), x0, y0, size);
    this.height = new THREE.DataTexture(height, POINTS + 2, POINTS + 2, THREE.RedFormat, THREE.FloatType); this.height.needsUpdate = true;
    this.canvas = document.createElement('canvas'); this.canvas.width = this.canvas.height = TEXTURE_SIZE;
    this.map = new THREE.CanvasTexture(this.canvas); this.map.colorSpace = THREE.SRGBColorSpace; this.map.anisotropy = 8; this.map.premultiplyAlpha = true;
    const photo = { uPhotoTexture: { value: EMPTY }, uHasPhoto: { value: 0 }, uSize: { value: size } }; // shared by terrain and roofs
    this.photoUniforms = photo;
    this.oldMapUniforms = { uOldMapTexture: { value: EMPTY }, uHasOldMap: { value: 0 } }; // only on the terrain, not on the roofs
    this.reliefUniforms = { uReliefTexture: { value: EMPTY }, uHasRelief: { value: 0 }, uReliefScale: { value: new THREE.Vector3(0, 1, 1) } }; // start, scale and 255 / neutral
    this.material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms: { ...sharedUniforms, ...groundUniforms, ...photo, ...this.oldMapUniforms, ...this.reliefUniforms, uHeight: { value: this.height }, uMap: { value: this.map }, uContact: { value: this.contact?.texture ?? NO_CONTACT } },
      vertexShader: `uniform highp sampler2D uHeight; uniform float uSize, uFactor, uBaseHeight; in vec2 ij; out vec2 vPosition, vWorld; out vec3 vNormal;
        ${REMOVED_GLSL}
        ${SMOOTH_GLSL}
        float H(ivec2 p){ return texelFetch(uHeight, p + 1, 0).r - removedThickness((modelMatrix * vec4(vec2(p) * uSize / ${POINTS - 1}., 0., 1.)).xy); }
        void main(){
          ivec2 p = ivec2(ij); vPosition = ij / ${POINTS - 1}.;
          vWorld = (modelMatrix * vec4(vPosition * uSize, 0., 1.)).xy;
          float h;
          if (uSmoothGrid.w > .5) { // reconstruction: only from the position in the world, so cells join up by themselves
            vec3 g = cubic(uSmooth, uSmoothGrid, vWorld) - cubic(uRemoved, uGrid, vWorld);
            h = g.x; vNormal = vec3(-g.yz * uFactor, 1.);
          } else {
            h = H(p); vNormal = vec3((H(p - ivec2(1, 0)) - H(p + ivec2(1, 0))) * uFactor, (H(p - ivec2(0, 1)) - H(p + ivec2(0, 1))) * uFactor, 2. * uSize / ${POINTS - 1}.);
          }
          gl_Position = projectionMatrix * modelViewMatrix * vec4(vPosition * uSize, (h - uBaseHeight) * uFactor, 1.);
        }`,
      fragmentShader: `uniform sampler2D uMap; uniform sampler2D uReliefTexture, uContact, uOldMapTexture; uniform float uShowOldMap, uHasOldMap, uTerrainPhoto, uGrayness, uPick, uRelief, uReliefFit, uHasRelief, uShowGroundColor, uViewMode; uniform vec3 uReliefScale; in vec2 vPosition, vWorld; in vec3 vNormal; out vec4 colorOut; ${LIGHT} ${PHOTO}
        ${GROUND_COLOR_GLSL}
        void main(){
          vec4 map = texture(uMap, vPosition); if (map.a < .5) discard; // outside the boundary of the area
          if (uPick > .5) { colorOut = vec4(0.); return; }
          vec4 aerial = aerialPhoto(photoUv(vPosition), vWorld); vec3 photoColor = mix(aerial.rgb, vec3(dot(aerial.rgb, vec3(.2126, .7152, .0722))), uGrayness);
          float photo = uHasPhoto * uTerrainPhoto * aerial.a;
          float relief = uRelief * uHasRelief;
          // The relief image is meant for the color on screen, here we compute linearly: hence the power
          float gray = texture(uReliefTexture, uReliefScale.x + vPosition * uReliefScale.y).r * uReliefScale.z;
          float hollow = pow(gray, 2.2); // 1 on flat terrain
          float shadow = mix(1., hollow, ${RELIEF_STRENGTH} * relief) * (1. - ${CONTACT} * texture(uContact, vPosition).r);
          // On photo and old map the relief fades with the year: it shows roads of now too. Not in Certainty and Construction period
          float then = relief * uReliefFit * float(uViewMode < .5 || uViewMode > 2.5);
          photoColor *= mix(1., hollow, ${RELIEF_PHOTO} * then);
          // The old map has its own buildings: no contact shadow there
          vec4 oldMapColor = texture(uOldMapTexture, vPosition); oldMapColor.rgb /= max(oldMapColor.a, .001);
          float old = uShowOldMap * uHasOldMap * oldMapColor.a;
          vec3 color = uShowGroundColor > .5 ? groundColor(vWorld) : mix(mix(map.rgb / map.a * shadow, oldMapColor.rgb * mix(1., hollow, ${RELIEF_OLD_MAP} * then), old), photoColor, photo);
          if (uViewMode > .5 && uViewMode < 2.5) color = vec3(dot(color, vec3(.3, .55, .15))) * .35 + .5; // calm background
          float l = mix(light(vNormal), light(vec3(0., 0., 1.)), ${SOFTER} * mix(relief * (1. - old), then, photo)); // flat stays equally light; on the old map the light stays at full strength
          colorOut = linearToOutputTexel(vec4(color * l, 1.));
        }`,
    });
    this.group = new THREE.Group(); this.group.position.set(x0, y0, 0); this.group.userData.isCell = true;
    const terrain = new THREE.Mesh(grid, this.material); terrain.frustumCulled = false; this.group.add(terrain);
    this.buildings = makeBuildings(buildings, x0, y0, photo); if (this.buildings) this.group.add(this.buildings);
  }

  /** Draws the map again, but only if something changed in this cell. */
  draw(year, reconstruction) {
    const key = reconstruction ?? this.landUse.map((area) => (year >= area.from && year < area.to ? 1 : 0)).join('');
    if (key === this.key) return;
    this.key = key; drawMap(this.canvas, { x0: this.x0, y0: this.y0, size: this.size, landUse: this.landUse, boundary: this.boundary, year, reconstruction }); this.map.needsUpdate = true;
  }

  /** The rect that the image of this kind covers. */
  rectOf(kind) { const margin = this.size * KINDS[kind].margin; return [this.x0 - margin, this.y0 - margin, this.x0 + this.size + margin, this.y0 + this.size + margin]; }

  /** The year of the image of this kind that the cell shows now, or null. */
  yearOf(kind) { return this[KINDS[kind].texture] ? this[KINDS[kind].year] : null; }

  /** What the current image shows, as pieces for selectPieces. */
  piecesOf(kind) {
    const t = this[KINDS[kind].texture]; if (!t) return [];
    const rect = this.rectOf(kind); const image = t.image;
    return (t.userData.pieces ?? [{ box: rect, res: (rect[2] - rect[0]) / image.width }]).map((piece) => ({ ...piece, rect, image }));
  }

  /** Is there a piece of the cell where the image of this kind shows nothing? Also true if there is no image yet. */
  hasGaps(kind) { const { x0, y0, size } = this; return !covered([x0, y0, x0 + size, y0 + size], this.piecesOf(kind), size / 200); }

  /**
   * Starts with what the cells in old of this year show on screen, where that is sharper than what this cell has.
   * pixels: how wide the image has to be on this screen.
   */
  carryOver(kind, old, year, pixels) {
    if (!year || old.includes(this)) return;
    const { x0, y0, size } = this;
    const fresh = old.filter((c) => c.yearOf(kind) === year && c.x0 < x0 + size && c.x0 + c.size > x0 && c.y0 < y0 + size && c.y0 + c.size > y0).flatMap((c) => c.piecesOf(kind));
    if (!fresh.length) return;
    const own = this.yearOf(kind) === year ? this.piecesOf(kind) : [];
    // Rather a whole image of another year than half an image of this year
    if (!own.length && this.yearOf(kind) && !covered([x0, y0, x0 + size, y0 + size], fresh, size / 200)) return;
    const rect = this.rectOf(kind); const width = Math.max(pixels, own[0]?.image.width ?? 0);
    const pieces = selectPieces(rect, [...fresh, ...own], (rect[2] - rect[0]) / width);
    if (pieces.every((s) => s.image === own[0]?.image)) return;
    put(this, kind, compose(pieces, width), year);
  }

  /** Loads the aerial photo of a year with wanted pixels, or nothing if that is there already or larger. Without a photo a coarse one comes first. */
  async photo(landscape, year, coarseOnly, wanted = SHARP) {
    const isNew = year !== this.photoYear; if (isNew) { this.photoYear = year; this.photoPixels = 0; this.photoFailed = null; this.running = { count: 0 }; } // running: sharp requests of this year
    const coarseFirst = wanted > NO_COARSE; const edge = this.size * PHOTO_MARGIN; const ask = (pixels) => landscape.photo(this.x0 - edge, this.y0 - edge, this.size + 2 * edge, year, pixels);
    // If the coarse one fails and a sharp one comes, that one will say so
    // Out of view over another year too, otherwise that is still there when the cell comes back
    if (isNew && coarseFirst && (coarseOnly || this.hasGaps('photo'))) ask(COARSE).then((image) => { if (image && year === this.photoYear && (this.shownPhotoYear !== year || this.photoTexture.userData.pieces)) { this.sharpPhoto = null; putImage(this, 'photo', image, year); } else image?.close?.(); }, () => { if (coarseOnly && year === this.photoYear) this.photoFailed = year; });
    if ((coarseOnly && coarseFirst) || wanted <= this.photoPixels) return;
    this.photoPixels = wanted; this.photoFailed = null; const running = this.running; running.count++; const havePixels = () => (this.sharpPhoto?.year === year && this.shownPhotoYear === year ? this.sharpPhoto.pixels : 0); // a swap may have put down another year
    let image;
    try { image = await ask(wanted).finally(() => running.count--); } catch (e) {
      if (year !== this.photoYear) return;
      // Do not report while another request is running, a less sharp one is there already or the cell is not in view. Again later
      if (!running.count && !havePixels() && !coarseOnly) throw e;
      if (this.photoPixels === wanted) this.photoPixels = havePixels();
      if (coarseOnly) this.photoFailed = year;
      return;
    }
    if (year !== this.photoYear || havePixels() > wanted) return void image.close?.(); // meanwhile another year, or a larger one already
    this.sharpPhoto = { year, pixels: wanted }; putImage(this, 'photo', image, year);
  }

  /** Loads the old map of a year, wanted pixels wide. Does nothing if an equally large or larger one is there or on its way. If there is no old map yet, a coarse one comes first. */
  async loadOldMap(landscape, year, signal, wanted = SHARP) {
    const isNew = year !== this.requestedOldMapYear; if (isNew) { this.requestedOldMapYear = year; this.oldMapPixels = 0; this.oldMapRequests = { count: 0 }; } // oldMapRequests: requests of this year
    const havePixels = () => (this.sharpOldMap?.year === year && this.shownOldMapYear === year ? this.sharpOldMap.pixels : 0);
    if (wanted <= this.oldMapPixels || wanted <= havePixels()) return;
    const ask = (pixels) => landscape.oldMap(this.x0, this.y0, this.size, year, signal, pixels);
    // Coarse only fills what is still empty. And only if coarse really is other tiles
    const isEmpty = () => this.hasGaps('oldMap') || (!!this.oldMapTexture.userData.pieces && this.shownOldMapYear === year);
    if (isNew && isEmpty() && oldMapLevel(this.size / COARSE) < oldMapLevel(this.size / wanted)) ask(COARSE).then((image) => {
      if (year !== this.requestedOldMapYear || !isEmpty()) return image.close();
      if (this.shownOldMapYear !== year) this.sharpOldMap = null;
      putImage(this, 'oldMap', image, year);
    }, () => {});
    this.oldMapPixels = wanted; const running = this.oldMapRequests; running.count++;
    let image;
    try { image = await ask(wanted).finally(() => running.count--); } catch (e) {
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
    this.sharpOldMap = { year, pixels: wanted }; putImage(this, 'oldMap', image, year);
  }

  /** Frees the memory of the old map and shows the drawn one until one is asked again. */
  forgetOldMap() {
    discard(this.oldMapTexture); this.oldMapTexture = this.requestedOldMapYear = this.shownOldMapYear = this.sharpOldMap = this.oldMapRequests = null;
    this.oldMapUniforms.uOldMapTexture.value = EMPTY; this.oldMapUniforms.uHasOldMap.value = 0;
  }

  /** Loads the relief image, once. If that fails, the ordinary light stays. */
  async relief(landscape) {
    if (this.reliefRequested || !landscape.relief) return;
    this.reliefRequested = true; const image = await landscape.relief(Math.log2(this.size / 100), this.x0 / this.size, this.y0 / this.size);
    if (this.cleanedUp) return image.close();
    const t = new THREE.Texture(image); t.flipY = false; t.format = THREE.RedFormat; t.anisotropy = 8; t.needsUpdate = true; // one channel saves three quarters of memory
    const { neutral, pixels, border } = landscape.meta.relief; const width = pixels + 2 * border;
    this.reliefUniforms.uReliefTexture.value = this.reliefTexture = t; this.reliefUniforms.uReliefScale.value.set(border / width, pixels / width, 255 / neutral); this.reliefUniforms.uHasRelief.value = 1;
  }

  cleanUp() { this.cleanedUp = true; this.reliefTexture?.dispose(); this.reliefTexture?.image.close(); this.photoYear = null; this.forgetOldMap(); this.height.dispose(); this.map.dispose(); discard(this.photoTexture); this.contact?.cleanUp(); this.material.dispose(); this.buildings?.geometry.dispose(); this.buildings?.material.dispose(); }
}

/** How deep the schematic wall goes below zero. size: that of the core, so that the depth does not jump when a cell is added. */
function wallDepth(boundary, size) {
  const [x0, y0, x1, y1] = boundary ? bounds(boundary) : [0, 0, size, size]; // a narrow area does not get a deep block
  return Math.min(size, Math.max(x1 - x0, y1 - y0)) * 0.075;
}

/** The walls of the extent: the layers from GeoTOP, or without GeoTOP a schematic build-up. */
export function makeWalls(landscape, { x, y, size, n, squares }) {
  const step = (100 * 2 ** n) / 200; const P = []; const H = []; const N = []; const I = []; const { boundary } = landscape.meta;
  for (const [from, to, nx, ny] of wallLines(boundary, squares, landscape.meta.size)) {
    const [a, b] = [from, to].map(([u, v]) => [u - x, v - y]); // relative to the core, see mesh.position
    const s = H.length; const count = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let i = 0; i <= count; i++) {
      const u = a[0] + ((b[0] - a[0]) * i) / count; const v = a[1] + ((b[1] - a[1]) * i) / count; const h = landscape.heightAt(x + u, y + v, n);
      P.push(u, v, 1, u, v, 0); H.push(h, h); N.push(nx, ny, 0, nx, ny, 0);
      if (i < count) { const k = s + i * 2; I.push(k, k + 1, k + 3, k, k + 3, k + 2); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setIndex(I);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('height', new THREE.BufferAttribute(new Float32Array(H), 1)); g.setAttribute('faceNormal', new THREE.BufferAttribute(new Float32Array(N), 3));
  const uDepth = { value: wallDepth(boundary, size) };
  const material = groundUniforms.uGrid.value.w ? layerWalls({ ...sharedUniforms, uDepth }, LIGHT) : new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...sharedUniforms, uDepth, uRiver: { value: 0 } },
    vertexShader: `uniform float uFactor, uBaseHeight, uDepth, uViewMode; in float height; in vec3 faceNormal; out vec3 vNormal; out float vBelow;
      void main(){
        vNormal = faceNormal; float depth = uDepth * (uViewMode > 2.5 ? 2.4 : 1.); float top = (height - uBaseHeight) * uFactor;
        float z = position.z > .5 ? top : -depth; vBelow = (top - z) / uDepth;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy, z, 1.);
      }`,
    fragmentShader: `uniform float uRiver, uPick; in vec3 vNormal; in float vBelow; out vec4 colorOut; ${LIGHT}
      void main(){
        if (uPick > .5) { colorOut = vec4(0.); return; }
        vec3 river = vec3(.46, .27, .1), sand = vec3(.74, .56, .25), soil = vec3(.13, .075, .035);
        vec3 color = uRiver > .5 ? river : mix(mix(soil, sand, smoothstep(.1, .22, vBelow)), river, smoothstep(.78, .84, vBelow));
        colorOut = linearToOutputTexel(vec4(color * light(vNormal), 1.));
      }`,
  });
  const mesh = new THREE.Mesh(g, material); mesh.position.set(x, y, 0); mesh.frustumCulled = false; return mesh;
}
