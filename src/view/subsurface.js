// GeoTOP on the graphics card: the layers in the walls, and the ground level of an earlier year (layers taken off, smoothed in reconstructions and colored by the top layer).
import * as THREE from 'three';
import { cubicAt } from '../landscape/smooth.js';
import { topColors, topLayers, thicknessAt, layerAt, hiddenUnits, withoutLayers } from '../landscape/subsurface.js';

const floats = (data, width, height) => {
  const t = new THREE.DataTexture(data, width, height, THREE.RedFormat, THREE.FloatType);
  t.needsUpdate = true;
  return t;
};

/** Shared by terrain and walls. uGrid: west, south, cell size and whether there is GeoTOP. uSmoothGrid: the same, and whether the smooth ground level is on. */
export const groundUniforms = {
  uRemoved: { value: floats(new Float32Array(1), 1, 1) },
  uTopColors: { value: null },
  uRemaining: { value: null },
  uLayers: { value: null },
  uColors: { value: null },
  uLayer: { value: -1 },
  uGrid: { value: new THREE.Vector4(0, 0, 1, 0) },
  uBottom: { value: -50 },
  uStep: { value: 0.5 },
  uSmooth: { value: floats(new Float32Array(1), 1, 1) },
  uSmoothGrid: { value: new THREE.Vector4(0, 0, 1, 0) },
};

/** Shifts the terrain: the same bilinear calculation as thicknessAt, so that walls and terrain fit on each other. */
export const REMOVED_GLSL = `uniform highp sampler2D uRemoved; uniform vec4 uGrid;
  float removedThickness(vec2 world){
    ivec2 n = textureSize(uRemoved, 0) - 1; vec2 q = clamp((world - uGrid.xy) / uGrid.z - .5, vec2(0.), vec2(n));
    ivec2 a = ivec2(q), b = min(a + 1, n); vec2 d = q - vec2(a);
    return mix(mix(texelFetch(uRemoved, a, 0).r, texelFetch(uRemoved, ivec2(b.x, a.y), 0).r, d.x), mix(texelFetch(uRemoved, ivec2(a.x, b.y), 0).r, texelFetch(uRemoved, b, 0).r, d.x), d.y);
  }`;

/** The weights of the B-spline for the four points in a row, per direction. */
const WEIGHTS_GLSL = `mat4x2 weights(vec2 t){ vec2 t2 = t * t, t3 = t2 * t; return mat4x2((1. - t) * (1. - t) * (1. - t), 3. * t3 - 6. * t2 + 4., -3. * t3 + 3. * t2 + 3. * t + 1., t3) / 6.; }`;

/**
 * The color of the ground: the top layer per column, mixed smoothly so that you do not see blocks of 100 m.
 * A layer one column wide keeps two thirds of its color in the middle.
 */
export const GROUND_COLOR_GLSL = `uniform highp sampler2D uTopColors; uniform vec4 uGrid; ${WEIGHTS_GLSL}
  vec3 groundColor(vec2 world){
    vec2 q = (world - uGrid.xy) / uGrid.z - .5; ivec2 a = ivec2(floor(q)) - 1, n = textureSize(uTopColors, 0) - 1; mat4x2 w = weights(fract(q));
    vec4 sum = vec4(0.);
    for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) sum += texelFetch(uTopColors, clamp(a + ivec2(i, j), ivec2(0), n), 0) * w[i].x * w[j].y;
    return sum.rgb / max(sum.a, 1e-3);
  }`;

/** The same cubic B-spline as cubicAt, with the slope per meter too: (value, to the east, to the north). */
export const SMOOTH_GLSL = `uniform highp sampler2D uSmooth; uniform vec4 uSmoothGrid; ${WEIGHTS_GLSL}
  vec3 cubic(highp sampler2D s, vec4 grid, vec2 world){
    vec2 q = (world - grid.xy) / grid.z - .5, t = fract(q), t2 = t * t, t3 = t2 * t; ivec2 a = ivec2(floor(q)) - 1, n = textureSize(s, 0) - 1;
    mat4x2 w = weights(t);
    mat4x2 d = mat4x2(-(1. - t) * (1. - t), 3. * t2 - 4. * t, -3. * t2 + 2. * t + 1., t2) / 2.;
    vec3 sum = vec3(0.);
    for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) sum += texelFetch(s, clamp(a + ivec2(i, j), ivec2(0), n), 0).r * vec3(w[i].x * w[j].y, d[i].x * w[j].y, w[i].x * d[j].y);
    return sum / vec3(1., grid.z, grid.z);
  }`;

/** The bottom of the block with GeoTOP: everything for the subsurface, otherwise no deeper than for a schematic wall. */
const BOTTOM_GLSL = `uniform float uBottom;
  float blockBottom(float depth, float factor, float baseHeight, float viewMode){ float everything = (uBottom - baseHeight) * factor; return viewMode > 2.5 ? everything : max(everything, -max(depth, 20. * factor)); }`;

/** The walls with the real layers. Below the lowest block nothing is known, there the wall ends. */
export function layerWalls(uniforms, light) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    side: THREE.DoubleSide,
    uniforms: { ...uniforms, ...groundUniforms, uRiver: { value: 0 } },
    vertexShader: `uniform float uFactor, uBaseHeight, uDepth, uViewMode; in float height; in vec3 faceNormal; out vec3 vNormal, vPosition; ${BOTTOM_GLSL}
      void main(){
        vNormal = faceNormal; float bottom = blockBottom(uDepth, uFactor, uBaseHeight, uViewMode);
        float z = position.z > .5 ? max((height - uBaseHeight) * uFactor, bottom) : bottom;
        vPosition = vec3((modelMatrix * vec4(position.xy, 0., 1.)).xy, z / uFactor + uBaseHeight);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy, z, 1.);
      }`,
    fragmentShader: `uniform highp sampler3D uLayers; uniform highp sampler2D uRemaining; uniform sampler2D uColors; uniform vec4 uGrid; uniform float uBottom, uStep, uPick; uniform int uLayer; in vec3 vNormal, vPosition; out vec4 colorOut; ${light}
      void main(){
        // Look just inside the wall, because walls often run exactly along the edge of two columns
        ivec2 c = clamp(ivec2(floor((vPosition.xy - vNormal.xy * .5 - uGrid.xy) / uGrid.z)), ivec2(0), textureSize(uRemaining, 0) - 1);
        // If the ground level lies above the highest block, that block runs on: so there is no hole anywhere
        int top = int(texelFetch(uRemaining, c, 0).r); int k = clamp(int(floor((vPosition.z - uBottom) / uStep)), 0, max(top - 1, 0));
        int unit = top > 0 ? int(texelFetch(uLayers, ivec3(c, k), 0).r * 255. + .5) : 255;
        // Picking: see layerFromNumber. Unknown (255) cannot be chosen
        if (uPick > .5) { colorOut = unit == 255 ? vec4(0.) : vec4(float(unit + 1) / 255., 0., 1., 1.); return; }
        vec3 color = unit == 255 ? vec3(.35) : texelFetch(uColors, ivec2(unit, 0), 0).rgb;
        if (uLayer >= 0 && unit != uLayer) color = mix(color, vec3(.45), .8); // the chosen layer keeps its color
        colorOut = linearToOutputTexel(vec4(color * light(vNormal), 1.));
      }`,
  });
}

/**
 * Sets up GeoTOP. From now on landscape.heightAt gives the height of the chosen year.
 * setYear(year) returns true if layers were added or taken off.
 */
export function applySubsurface(geotop, landscape, table) {
  const { columns, rows, west, south, cellSize, bottom, step, units } = geotop.meta;
  const layers = new THREE.Data3DTexture(geotop.blocks, columns, rows, geotop.blocksHigh);
  layers.format = THREE.RedFormat;
  layers.unpackAlignment = 1;
  layers.needsUpdate = true;
  const colors = new THREE.DataTexture(new Uint8Array(units.flatMap((unit) => [...unit.color, 255])), units.length, 1);
  colors.colorSpace = THREE.SRGBColorSpace;
  colors.needsUpdate = true;
  groundUniforms.uLayers.value = layers;
  groundUniforms.uColors.value = colors;
  groundUniforms.uGrid.value.set(west, south, cellSize, 1);
  groundUniforms.uBottom.value = bottom;
  groundUniforms.uStep.value = step;
  let key = null;
  let current;
  let upper;
  const colorGround = () => {
    groundUniforms.uTopColors.value?.dispose();
    const t = new THREE.DataTexture(topColors(geotop, upper, groundUniforms.uLayer.value), columns, rows);
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    groundUniforms.uTopColors.value = t;
  };
  const setYear = (year) => {
    const hidden = hiddenUnits(year, units, table);
    const next = [...hidden].join();
    if (next === key) return false;
    key = next;
    current = withoutLayers(geotop, hidden);
    for (const [uniform, data] of [
      [groundUniforms.uRemoved, current.removed],
      [groundUniforms.uRemaining, Float32Array.from(current.top)],
    ]) {
      uniform.value?.dispose();
      uniform.value = floats(data, columns, rows);
    }
    upper = topLayers(geotop, current.top);
    colorGround();
    return true;
  };
  setYear(Infinity);
  const heightAt = landscape.heightAt;
  landscape.heightAt = (x, y, n) => heightAt(x, y, n) - thicknessAt(geotop, current.removed, x, y);
  /** The chosen unit (-1: none), on the walls and on the ground at once. */
  const select = (n) => {
    if (n === groundUniforms.uLayer.value) return;
    groundUniforms.uLayer.value = n;
    colorGround();
  };
  // In a reconstruction the thickness comes off the ground as smoothly as the smooth ground level
  return {
    setYear,
    select,
    layerAt: (x, y) => layerAt(geotop.meta, upper, x, y),
    hiddenAt: (year) => hiddenUnits(year, units, table),
    units,
    smoothThickness: (x, y) => cubicAt(geotop.meta, current.removed, x, y),
  };
}

/**
 * Before the cadastre year the ground level is the smoothed height of now, minus the younger layers: without the roads, ditches and heaps of now.
 * Call after applySubsurface. setYear returns true if the ground level switches.
 */
export function applySmooth(smooth, landscape, subsurface) {
  groundUniforms.uSmooth.value = floats(smooth.values, smooth.columns, smooth.rows);
  groundUniforms.uSmoothGrid.value.set(smooth.west, smooth.south, smooth.cellSize, 0);
  let active = false;
  const heightAt = landscape.heightAt;
  landscape.heightAt = (x, y, n) =>
    active ? cubicAt(smooth, smooth.values, x, y) - (subsurface?.smoothThickness(x, y) ?? 0) : heightAt(x, y, n);
  return {
    setYear(year, cadastreYear) {
      const next = year < cadastreYear;
      if (next === active) return false;
      active = next;
      groundUniforms.uSmoothGrid.value.w = Number(active);
      return true;
    },
  };
}
