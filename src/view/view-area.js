// What the photographer of the photo on the open card saw, flat on the terrain: a fan from the dot with an edge on both sides.
import * as THREE from 'three';
import { inSquares, piecesIn, squaresBox } from '../landscape/boundary.js';
import { sharedUniforms } from './material.js';
import { lineMaterial, drawLines, followTerrain } from './parcels.js';

// Full up to 60% of the length, after that it fades to nothing
const FADE = 'clamp((1. - distance(vPosition, uApex) / uLength) / .4, 0., 1.)';
const HEADER = 'uniform vec2 uApex, uForward, uAngles; uniform float uLength; varying vec2 vPosition;';

export class ViewArea {
  constructor(landscape) {
    this.landscape = landscape;
    this.area = null;
    this.extent = null;
    this.uniforms = {
      uApex: { value: new THREE.Vector2() },
      uForward: { value: new THREE.Vector2() },
      uAngles: { value: new THREE.Vector2() },
      uLength: { value: 1 },
    };
    this.group = new THREE.Group();
    this.face = new THREE.Group();
    this.edges = new THREE.Group();
    this.group.add(this.face, this.edges);
  }

  /** area: from viewArea() in photo-pose.js, or null. */
  set(area) {
    this.area = area;
    this.draw();
  }

  build(extent) {
    this.extent = extent;
    this.draw();
  }

  /** Only the first time: the color comes from the style sheet. */
  materials() {
    if (this.cached) return this.cached;
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
    // White 40% with accent 20% over it, mixed the way the style sheet does: in sRGB
    const color = new THREE.Color(accent).getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
    const mix = (v) => (v * 0.2 + 0.4 * 0.8) / 0.52;
    const face = new THREE.MeshBasicMaterial({
      color: new THREE.Color().setRGB(mix(color.r), mix(color.g), mix(color.b), THREE.SRGBColorSpace),
      opacity: 0.52,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    face.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = `${HEADER}\n${shader.vertexShader.replace('void main() {', 'void main() { vPosition = position.xy;')}`;
      // uForward points in the viewing direction; uAngles is how many radians left and right of it
      shader.fragmentShader = `${HEADER}\n${shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `vec2 q = vPosition - uApex; float angle = atan(dot(q, vec2(uForward.y, -uForward.x)), dot(q, uForward));
        if (angle < -uAngles.x || angle > uAngles.y) discard;
        diffuseColor.a *= ${FADE};
        #include <opaque_fragment>`,
      )}`;
    };
    // Accent of 2 pixels with 1 white on each side
    const edges = [lineMaterial('#ffffff', 4), lineMaterial(accent, 2)];
    for (const edge of edges) {
      edge.transparent = true;
      edge.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, this.uniforms);
        shader.vertexShader = `${HEADER}\n${shader.vertexShader.replace('void main() {', 'void main() { vPosition = (position.y < 0.5 ? instanceStart : instanceEnd).xy;')}`;
        // Without round ends: those overlap, and then the line does not fade
        shader.fragmentShader = `${HEADER}\n${shader.fragmentShader.replace('float alpha = opacity;', `if (abs(vUv.y) > 1.) discard; float alpha = opacity * ${FADE};`)}`;
      };
    }
    return (this.cached = { face, edges });
  }

  draw() {
    for (const mesh of this.face.children) mesh.geometry.dispose();
    this.face.clear();
    const extent = this.extent;
    const area = this.area;
    let pieces = [];
    if (extent && area) {
      const [top, left] = area.points;
      const right = area.points.at(-1);
      const b = (area.bearing * Math.PI) / 180;
      this.uniforms.uApex.value.set(...top);
      this.uniforms.uForward.value.set(Math.sin(b), Math.cos(b));
      this.uniforms.uAngles.value.set(area.left, area.right);
      this.uniforms.uLength.value = area.length;
      pieces = piecesIn(
        [
          [
            [top, left],
            [top, right],
          ],
        ],
        extent.squares,
      );
      this.drawFace(area.points, extent);
    }
    drawLines(this.edges, pieces, pieces.length ? this.materials().edges : [], 4.5, this.landscape, extent);
  }

  /** Exactly the vertices and triangles of the terrain (see material.js), so that it sinks in nowhere. The shader cuts out the shape. */
  drawFace(points, extent) {
    const step = (100 * 2 ** extent.n) / 200;
    const edge = squaresBox(extent.squares);
    const [[i0, i1], [j0, j1]] = [0, 1].map((axis) => {
      const values = points.map((p) => p[axis]);
      return [
        Math.floor(Math.max(edge[axis], Math.min(...values)) / step),
        Math.ceil(Math.min(edge[axis + 2], Math.max(...values)) / step),
      ];
    });
    const columns = i1 - i0 + 1;
    const rows = j1 - j0 + 1;
    if (columns < 2 || rows < 2) return;
    const P = new Float32Array(columns * rows * 3);
    const index = [];
    for (let j = 0, k = 0; j < rows; j++)
      for (let i = 0; i < columns; i++) {
        const x = (i0 + i) * step;
        const y = (j0 + j) * step;
        P[k++] = x;
        P[k++] = y;
        P[k++] = this.landscape.heightAt(x, y, extent.n) - sharedUniforms.uBaseHeight.value;
      }
    for (let j = 0; j < rows - 1; j++)
      for (let i = 0; i < columns - 1; i++) {
        if (!inSquares(extent.squares, (i0 + i + 0.5) * step, (j0 + j + 0.5) * step)) continue;
        const a = j * columns + i;
        index.push(a, a + 1, a + columns + 1, a, a + columns + 1, a + columns);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setIndex(index);
    const mesh = new THREE.Mesh(g, this.materials().face);
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    this.face.add(mesh);
  }

  follow(camera, scale) {
    followTerrain(this.group, camera, scale);
  }
}
