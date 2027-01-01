// The walls around the extent: the soil layers seen from the side.
import * as THREE from 'three';
import { bounds, wallLines } from '../landscape/boundary.js';
import { groundUniforms, layerWalls } from './subsurface.js';
import { sharedUniforms, LIGHT } from './material.js';

/** How deep the schematic wall goes below zero. size: that of the core, so that the depth does not jump when a cell is added. */
function wallDepth(boundary, size) {
  const [x0, y0, x1, y1] = boundary ? bounds(boundary) : [0, 0, size, size]; // a narrow area does not get a deep block
  return Math.min(size, Math.max(x1 - x0, y1 - y0)) * 0.075;
}

/** The walls of the extent: the layers from GeoTOP, or without GeoTOP a schematic build-up. */
export function makeWalls(landscape, { x, y, size, n, squares }) {
  const step = (100 * 2 ** n) / 200;
  const P = [];
  const H = [];
  const N = [];
  const I = [];
  const { boundary } = landscape.meta;
  for (const [from, to, nx, ny] of wallLines(boundary, squares, landscape.meta.size)) {
    const [a, b] = [from, to].map(([u, v]) => [u - x, v - y]); // relative to the core, see mesh.position
    const s = H.length;
    const count = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let i = 0; i <= count; i++) {
      const u = a[0] + ((b[0] - a[0]) * i) / count;
      const v = a[1] + ((b[1] - a[1]) * i) / count;
      const h = landscape.heightAt(x + u, y + v, n);
      P.push(u, v, 1, u, v, 0);
      H.push(h, h);
      N.push(nx, ny, 0, nx, ny, 0);
      if (i < count) {
        const k = s + i * 2;
        I.push(k, k + 1, k + 3, k, k + 3, k + 2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(I);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
  g.setAttribute('height', new THREE.BufferAttribute(new Float32Array(H), 1));
  g.setAttribute('faceNormal', new THREE.BufferAttribute(new Float32Array(N), 3));
  const uDepth = { value: wallDepth(boundary, size) };
  const material = groundUniforms.uGrid.value.w
    ? layerWalls({ ...sharedUniforms, uDepth }, LIGHT)
    : new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        side: THREE.DoubleSide,
        uniforms: { ...sharedUniforms, uDepth, uRiver: { value: 0 } },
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
  const mesh = new THREE.Mesh(g, material);
  mesh.position.set(x, y, 0);
  mesh.frustumCulled = false;
  return mesh;
}
