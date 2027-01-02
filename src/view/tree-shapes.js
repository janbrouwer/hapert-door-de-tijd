// How a tree looks: its shapes, colors and shaders.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { LIGHT, sharedUniforms } from './material.js';

const SLOWING = 45; // years: how fast the growth of an old tree slows down, estimated

const BARK = new THREE.Color('#786b5c');
const blend = new THREE.Color();
/** The color of a tree on the summer photo (0xRRGGBB), as bytes in linear light. */
export function colorOf({ color }) {
  return blend
    .setHex(color)
    .toArray()
    .map((v) => Math.round(v * 255));
}

/** years: the four flights. Every tree has its own height at every flight (attribute flights), and is not there at height 0.
 * old: trees with a planting year (attribute old: trunk, planting year and the year of the measured size; until: the last year). Before the first
 * flight they grow around the foot of their trunk, fast first and then ever slower, to the measured size. In between that size is estimated. */
const treeMaterial = (shape, years, old) =>
  new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: { ...sharedUniforms },
    defines: { [shape]: 1, ...(old && { GROWS: 1 }) },
    vertexShader: `uniform float uFactor, uBaseHeight, uYear, uPick, uEvidence; in float groundLevel; out vec3 vColor, vNormal; out float vRise;
    #ifdef SKIN
    in vec4 tint;
    #else
    in vec3 center, radius, tint;
    #endif
    in vec4 flights;
    #ifdef GROWS
    in vec4 old;
    in float until;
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
      float part = uYear >= ${years[3]}. ? flights.w : uYear >= ${years[2]}. ? flights.z : uYear >= ${years[1]}. ? flights.y : flights.x;
      w.z *= part;
      #ifdef GROWS
      float grown = uYear < ${years[0]}. ? max(0., (1. - exp((old.z - uYear) / ${SLOWING}.)) / (1. - exp((old.z - old.w) / ${SLOWING}.))) : 1.;
      w = vec3(old.xy, 0.) + (w - vec3(old.xy, 0.)) * grown;
      bool hidden = uYear < old.z || uYear >= until + 1. || (uEvidence > 1.5 && uYear < ${years[0]}.); // before the first flight the size is estimated
      #else
      bool hidden = uYear < ${years[0]}.;
      #endif
      w.z += (groundLevel - uBaseHeight) * uFactor; gl_Position = projectionMatrix * modelViewMatrix * vec4(w, 1.);
      if (hidden || part == 0. || uPick > .5) gl_Position = vec4(2., 2., 2., 1.);
      #ifdef TRUNK
      if (uEvidence > 1.5) gl_Position = vec4(2., 2., 2., 1.); // where the trunk stands is sometimes estimated: at most possible
      #endif
    }`,
    fragmentShader: `in vec3 vColor, vNormal; in float vRise; out vec4 colorOut; ${LIGHT}
    void main(){ colorOut = linearToOutputTexel(vec4(vColor * light(vNormal) * (.88 + .12 * vRise), 1.)); }`,
  });

export const threeMaterials = (...a) => ({
  far: treeMaterial('BALL', ...a),
  trunk: treeMaterial('TRUNK', ...a),
  skin: treeMaterial('SKIN', ...a),
});

// Twenty triangles, stretched to the box from -1 to 1: that makes the shape as wide and high as measured
export const BALL = (() => {
  const g = new THREE.IcosahedronGeometry(1, 0);
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  return mergeVertices(g).scale(1.1756, 1.1756, 1.1756);
})();
export const TRUNK = new THREE.CylinderGeometry(0.7, 1, 1, 5, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);

/** One shape, per tree with its own spot, size and color. */
export function perTree(shape, trees, sizes, material) {
  const g = new THREE.InstancedBufferGeometry().copy(shape);
  g.instanceCount = trees.length;
  const [center, radius, tint] = [
    new Float32Array(trees.length * 3),
    new Float32Array(trees.length * 3),
    new Uint8Array(trees.length * 3),
  ];
  trees.forEach((tree, i) => {
    const [c, r, t] = sizes(tree);
    center.set(c, i * 3);
    radius.set(r, i * 3);
    tint.set(t, i * 3);
  });
  g.setAttribute('center', new THREE.InstancedBufferAttribute(center, 3));
  g.setAttribute('radius', new THREE.InstancedBufferAttribute(radius, 3));
  g.setAttribute('tint', new THREE.InstancedBufferAttribute(tint, 3, true));
  g.setAttribute('groundLevel', new THREE.InstancedBufferAttribute(new Float32Array(trees.length), 1));
  g.setAttribute(
    'flights',
    new THREE.InstancedBufferAttribute(Uint8Array.from(trees.flatMap((t) => t.flights)), 4, true),
  );
  return new THREE.Mesh(g, material);
}

export { BARK };
