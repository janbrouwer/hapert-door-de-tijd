// How a tree looks: its shapes, colors and shaders.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { LIGHT, sharedUniforms } from './material.js';

// The two brown beeches (source bomenstichting-1682879): planted between 1880 and 1890
const BEECH_PLANTED = 1885;
const SLOWING = 45; // years: how fast the growth of an old tree slows down, estimated
export const sizeIn = (year) => 1 - Math.exp(-(year - BEECH_PLANTED) / SLOWING);

const BARK = new THREE.Color('#786b5c');
const blend = new THREE.Color();
/** The color of a tree on the summer photo (0xRRGGBB), as bytes in linear light. */
export function colorOf({ color }) {
  return blend
    .setHex(color)
    .toArray()
    .map((v) => Math.round(v * 255));
}

/** foot: [x, y] of the trunk of an old tree, which from its planting grows around that foot, fast first and then ever slower, to the size that was measured in `measured`. In between that size is estimated. until: the last year of a tree that is no longer there.
 * years: the four flights. An ordinary tree has its own height at every flight (attribute flights), and is not there at height 0. */
const treeMaterial = (shape, from, { foot, measured, until, years } = {}) =>
  new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: { ...sharedUniforms, ...(foot && { uFoot: { value: new THREE.Vector2(...foot) } }) },
    defines: { [shape]: 1, ...(foot && { GROWS: 1 }), ...(years && { FLIGHT: 1 }) },
    vertexShader: `uniform float uFactor, uBaseHeight, uYear, uPick, uEvidence; in float groundLevel; out vec3 vColor, vNormal; out float vRise;
    #ifdef SKIN
    in vec4 tint;
    #else
    in vec3 center, radius, tint;
    #endif
    #ifdef GROWS
    uniform vec2 uFoot;
    #endif
    #ifdef FLIGHT
    in vec4 flights;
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
      #ifdef FLIGHT
      float part = ${years && `uYear >= ${years[3]}. ? flights.w : uYear >= ${years[2]}. ? flights.z : uYear >= ${years[1]}. ? flights.y : flights.x`};
      w.z *= part;
      #endif
      w.z += (groundLevel - uBaseHeight) * uFactor; gl_Position = projectionMatrix * modelViewMatrix * vec4(w, 1.);
      if (uYear < ${from}. || uPick > .5) gl_Position = vec4(2., 2., 2., 1.);
      #ifdef FLIGHT
      if (part == 0.) gl_Position = vec4(2., 2., 2., 1.);
      #endif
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

/** A tree without its own heights: there at every flight. */
export const FULL = [255, 255, 255, 255];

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
    new THREE.InstancedBufferAttribute(Uint8Array.from(trees.flatMap((t) => t.flights ?? FULL)), 4, true),
  );
  return new THREE.Mesh(g, material);
}

export { BARK };
