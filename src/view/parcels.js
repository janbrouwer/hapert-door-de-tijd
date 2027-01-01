// The present parcels as lines over the terrain, and picking a parcel. boundaries.js uses the line drawing too.
import * as THREE from 'three';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { inside, inSquares, bounds, piecesIn } from '../landscape/boundary.js';
import { ACCENT, sharedUniforms } from './material.js';

/** Larger extents show no parcels: too many lines to tell apart. */
export const PARCEL_MAX_LEVEL = 4;

const rectOf = (p) => (p.rect ??= bounds([p.rings]));
const parcelTouches = (p, { squares }) => {
  const [x0, y0, x1, y1] = rectOf(p);
  return squares.some(([x, y, size]) => x0 < x + size && x1 > x && y0 < y + size && y1 > y);
};

/** Does the selection of this parcel have to go at this extent? Another window or another height removes cells without you looking away. */
export const parcelDropsOut = (p, extent, moved) => extent.n > PARCEL_MAX_LEVEL || (moved && !parcelTouches(p, extent));

/** The parcel at this point, or null. Holes do not belong to it. */
export const findParcel = (parcels, x, y) =>
  parcels.find((p) => {
    const [x0, y0, x1, y1] = rectOf(p);
    return x >= x0 && x <= x1 && y >= y0 && y <= y1 && inside([p.rings], x, y);
  }) ?? null;

/**
 * Walks along the view ray (direction of length 1, downwards) until under the terrain and returns [x, y] of the hit point.
 * height(x, y) is the z of the terrain, or null where there is no terrain. top: the terrain gets no higher or deeper than this.
 */
export function groundPoint(from, direction, height, step, top) {
  const at = (t) => from.map((v, i) => v + direction[i] * t);
  const heightAbove = (t) => {
    const [x, y, z] = at(t);
    const h = height(x, y);
    return h === null ? null : z > h;
  };
  let previous = null;
  for (let t = (top - from[2]) / direction[2]; at(t)[2] >= -top; t += step) {
    const now = heightAbove(t);
    if (now === false && previous !== null) {
      let [a, b] = [previous, t];
      for (let i = 0; i < 20; i++) {
        const m = (a + b) / 2;
        if (heightAbove(m) === false) b = m;
        else a = m;
      }
      return at(b).slice(0, 2);
    }
    previous = now ? t : null;
  }
  return null;
}

// Without depth of its own: otherwise the line disappears behind its own light edge
export const lineMaterial = (color, linewidth) => new LineMaterial({ color, linewidth, depthWrite: false });
// Dark line with a light edge: readable on the aerial photo and on the pale map
const LINE = [lineMaterial('#ffffff', 2.6), lineMaterial('#4b2a55', 1.2)];
const SELECTED = [lineMaterial('#ffffff', 7), lineMaterial(ACCENT, 4)];

/**
 * Draws segments [a, b] on the terrain of the extent, with a point per step of the height grid.
 * Every material is a line of its own over the same points, from bottom to top.
 */
export function drawLines(group, pieces, materials, order, landscape, extent) {
  for (const line of group.children) line.geometry.dispose();
  group.clear();
  if (!pieces.length) return;
  const step = (100 * 2 ** extent.n) / 200;
  const P = [];
  const z = (x, y) => landscape.heightAt(x, y, extent.n) - sharedUniforms.uBaseHeight.value;
  for (const [a, b] of pieces) {
    const count = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    let last = [a[0], a[1], z(...a)];
    for (let i = 1; i <= count; i++) {
      const x = a[0] + ((b[0] - a[0]) * i) / count;
      const y = a[1] + ((b[1] - a[1]) * i) / count;
      const point = [x, y, z(x, y)];
      P.push(...last, ...point);
      last = point;
    }
  }
  const g = new LineSegmentsGeometry().setPositions(P);
  materials.forEach((m, i) => {
    const line = new LineSegments2(g, m);
    line.frustumCulled = false;
    line.renderOrder = order + i / 10;
    group.add(line);
  });
}

/**
 * Follows the height slider, and shifts the lines towards the camera so that they do not disappear in the terrain.
 * The camera is parallel, so on screen they stay in place.
 */
export function followTerrain(group, camera, scale, atLeast = 2, part = 0.004) {
  camera.getWorldDirection(group.position).multiplyScalar(-Math.max(atLeast, scale * part));
  group.scale.z = sharedUniforms.uFactor.value;
}

/** [x, y] where the view ray hits the terrain of the extent, or null. */
export function groundAt(landscape, extent, from, direction) {
  const factor = sharedUniforms.uFactor.value;
  const height = (x, y) =>
    inSquares(extent.squares, x, y)
      ? (landscape.heightAt(x, y, extent.n) - sharedUniforms.uBaseHeight.value) * factor
      : null;
  return groundPoint(from, direction, height, (100 * 2 ** extent.n) / 200, 100 * factor);
}

export class Parcels {
  constructor(parcels, landscape) {
    this.parcels = parcels;
    this.landscape = landscape;
    this.active = false;
    this.extent = null;
    this.selected = null;
    this.group = new THREE.Group();
    this.lines = new THREE.Group();
    this.outline = new THREE.Group();
    this.group.add(this.lines, this.outline);
  }

  set(active) {
    this.active = active;
    if (!active) this.selected = null;
    this.build(this.extent);
  }

  build(extent) {
    this.extent = extent;
    this.draw(this.lines, this.active ? this.parcels : [], LINE, 1);
    this.select(this.selected);
  }

  select(parcel) {
    this.selected = parcel;
    this.draw(this.outline, parcel ? [parcel] : [], SELECTED, 3);
  }

  /** Lines on the terrain, clipped to the extent. */
  draw(group, parcels, materials, order) {
    const extent = this.extent;
    const pieces = [];
    const seen = new Set(); // neighbouring parcels share their boundaries
    if (extent && extent.n <= PARCEL_MAX_LEVEL) {
      for (const p of parcels) {
        if (!parcelTouches(p, extent)) continue;
        for (const [a, b] of piecesIn([p.rings], extent.squares)) {
          const key = a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]) ? `${a} ${b}` : `${b} ${a}`;
          if (!seen.has(key)) {
            seen.add(key);
            pieces.push([a, b]);
          }
        }
      }
    }
    drawLines(group, pieces, materials, order, this.landscape, extent);
  }

  follow(camera, scale) {
    followTerrain(this.group, camera, scale);
  }

  /** The parcel where the view ray hits the terrain of the extent. */
  parcelAt(from, direction) {
    const extent = this.extent;
    if (!extent || extent.n > PARCEL_MAX_LEVEL) return null;
    const point = groundAt(this.landscape, extent, from, direction);
    return point && findParcel(this.parcels, ...point);
  }
}
