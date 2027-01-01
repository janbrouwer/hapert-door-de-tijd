// What everything on screen shares: the uniforms, the colors and the pieces of shader.
import * as THREE from 'three';
import { PHOTO_MARGIN } from '../landscape/aerial-photo.js';
import { texts } from '../texts.js';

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
export const PERIODS = [
  [1833, '#3d1c12', texts.until1832],
  [1900, '#8f3b1b', texts.from1833],
  [1950, '#d0702c', texts.from1900],
  [2000, '#efb25f', texts.from1950],
  [Infinity, '#fbecc8', texts.from2000],
];

export const EMPTY = new THREE.DataTexture(new Uint8Array([200, 200, 200, 255]), 1, 1);
EMPTY.needsUpdate = true;
sharedUniforms.uDetail.value = EMPTY;

// The aerial photo at a point: the sharp one if it is there, with a soft edge, otherwise that of the cell
// The photo of a cell is wider than the cell: position 0..1 in the cell becomes photoUv
export const PHOTO = `uniform sampler2D uPhotoTexture, uDetail; uniform vec4 uDetailRect; uniform float uDetailOn, uHasPhoto, uSize;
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

export const STYLE_COLORS = {
  thatch: ['#79716a', '#b9907b'],
  tiles: ['#a0685a', '#d2bba9'],
  barn: ['#9a9fa3', '#dcd8d0'],
  new: ['#5f5f64', '#ece8e1'],
};
export const linear = (hex) => new THREE.Color(hex).toArray();
// Models with a certainty per face: a color per kind. Below probable somewhat grayer
export const KIND_COLORS = {
  wall: '#e3dccd',
  roof: '#9a6f61',
  'orange-tiles': '#d48a62',
  'brown-brick': '#926b5c',
  plinth: '#7a7168',
  cornice: '#e6e0d4',
  'window-frame': '#e9e4d9',
  glass: '#626b72',
  door: '#665f58',
  brick: '#a97a64',
  'red-brick': '#8a4f3f',
  'light-brick': '#c3a994',
  stone: '#a9a79f',
  slate: '#54595f',
  cement: '#b5ad9c',
  lead: '#8a9096',
  'dark-brick': '#756454',
  'light-pointed-brick': '#a8988a',
  'roofing-felt': '#4a4a47',
  wood: '#6f675d',
  oak: '#9a5f33',
  green: '#2e4a40',
  red: '#8f2a30',
  'sail-stock': '#363b3f',
  aluminum: '#c9cdcb',
  'locomotive-green': '#2c4a3b',
  'locomotive-trim': '#20362b',
  interior: '#1f2624',
  boiler: '#343938',
  iron: '#2b2b2d',
  'tram-panel': '#8c7c52',
  'tram-roof': '#8f9092',
  'tram-trim': '#5d5e60',
  carriage: '#c4bcac',
  'carriage-trim': '#8f887c',
  'tram-window': '#2a3238',
  wagon: '#a1988b',
  'wagon-door': '#857d71',
  'church-door': '#a59a88',
  'old-wood': '#b9b1a3',
  plaster: '#d0c8b8',
  reveal: '#54483f',
  'soldier-course': '#86604f',
  'church-glass': '#7d8283',
  'window-wood': '#a19e95',
};
// Panes and boiler of the tram do not get grayer: otherwise the window band of a carriage disappears, and the boiler looks like a light plate in the opening
const DARK = ['tram-window', 'boiler'];
export const kindColor = (kind, level) =>
  level < 2 && !DARK.includes(kind)
    ? new THREE.Color(KIND_COLORS[kind]).lerp(new THREE.Color('#807d78'), 0.55).toArray()
    : linear(KIND_COLORS[kind]);
/** Equally light or dark, without color. */
export const gray = ([r, g, b]) => Array(3).fill(0.2126 * r + 0.7152 * g + 0.0722 * b);
// (highest - lowest) / brightness, in linear rgb: 95% of the aerial photo of 2016 stays below this, see docs/architecture-landscape.md
export const MAX_SATURATION = 0.6;
// Choice of the owner: a bit brighter than the brightest orange tiled roofs on the aerial photo (0.79 to 0.88), less bright than on the color photo (1.62)
export const MAX_ORANGE_TILES = 1.2;
/** Mixes a color that is brighter than the aerial photo with its own gray, down to that limit. */
export const muted = (color, limit) => {
  const grayed = gray(color);
  const share = (limit * grayed[0]) / (Math.max(...color) - Math.min(...color));
  return share < 1 ? color.map((value, i) => grayed[i] + share * (value - grayed[i])) : color;
};
