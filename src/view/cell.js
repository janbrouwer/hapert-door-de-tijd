// One cell on screen: its terrain with the drawn map, and its buildings.
import * as THREE from 'three';
import { makeContactShadow, footprints } from './contact-shadow.js';
import { drawMap } from './map.js';
import { SMOOTH_GLSL, groundUniforms, GROUND_COLOR_GLSL, REMOVED_GLSL } from './subsurface.js';
import { sharedUniforms, EMPTY, PHOTO, LIGHT } from './material.js';
import { makeBuildings } from './buildings.js';
import { cellImages, discard } from './cell-images.js';

const POINTS = 201;
const TEXTURE_SIZE = 1024;
const NO_CONTACT = new THREE.DataTexture(new Uint8Array(4), 1, 1);
NO_CONTACT.needsUpdate = true;

const RELIEF_STRENGTH = 0.6; // at full strength steep heaps turn black and it no longer reads as a map
const RELIEF_PHOTO = 0.75; // stronger than on the map, otherwise ditches get lost in the photo; at 1 forest edges turn black
const RELIEF_OLD_MAP = 0.7; // strong, otherwise it gets lost between the lines and letters; those stay readable this way
const CONTACT = 0.35; // how dark the ground gets against a wall
const SOFTER = 0.7; // this much of the light on slopes drops out where the relief image already shades

const grid = (() => {
  // a flat grid, shared by all cells
  const g = new THREE.BufferGeometry();
  const ij = new Uint16Array(POINTS * POINTS * 2);
  const index = new Uint32Array((POINTS - 1) ** 2 * 6);
  for (let j = 0, k = 0; j < POINTS; j++)
    for (let i = 0; i < POINTS; i++) {
      ij[k++] = i;
      ij[k++] = j;
    }
  for (let j = 0, k = 0; j < POINTS - 1; j++)
    for (let i = 0; i < POINTS - 1; i++) {
      const a = j * POINTS + i;
      index.set([a, a + 1, a + POINTS + 1, a, a + POINTS + 1, a + POINTS], k);
      k += 6;
    }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
  g.setAttribute('ij', new THREE.BufferAttribute(ij, 2));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
})();

/** A cell with terrain, map and buildings. Its methods for the photo, old map and relief are in cell-images.js, and are added below the class. */
export class Cell {
  constructor({ height, landUse, buildings, boundary }, x0, y0, size, allBuildings = buildings) {
    Object.assign(this, { x0, y0, size, landUse, boundary });
    this.contact = makeContactShadow(footprints(allBuildings, x0, y0, size), x0, y0, size);
    this.height = new THREE.DataTexture(height, POINTS + 2, POINTS + 2, THREE.RedFormat, THREE.FloatType);
    this.height.needsUpdate = true;
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = TEXTURE_SIZE;
    this.map = new THREE.CanvasTexture(this.canvas);
    this.map.colorSpace = THREE.SRGBColorSpace;
    this.map.anisotropy = 8;
    this.map.premultiplyAlpha = true;
    const photo = { uPhotoTexture: { value: EMPTY }, uHasPhoto: { value: 0 }, uSize: { value: size } }; // shared by terrain and roofs
    this.photoUniforms = photo;
    this.oldMapUniforms = { uOldMapTexture: { value: EMPTY }, uHasOldMap: { value: 0 } }; // only on the terrain, not on the roofs
    this.reliefUniforms = {
      uReliefTexture: { value: EMPTY },
      uHasRelief: { value: 0 },
      uReliefScale: { value: new THREE.Vector3(0, 1, 1) },
    }; // start, scale and 255 / neutral
    this.material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: {
        ...sharedUniforms,
        ...groundUniforms,
        ...photo,
        ...this.oldMapUniforms,
        ...this.reliefUniforms,
        uHeight: { value: this.height },
        uMap: { value: this.map },
        uContact: { value: this.contact?.texture ?? NO_CONTACT },
      },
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
    this.group = new THREE.Group();
    this.group.position.set(x0, y0, 0);
    this.group.userData.isCell = true;
    const terrain = new THREE.Mesh(grid, this.material);
    terrain.frustumCulled = false;
    this.group.add(terrain);
    this.buildings = makeBuildings(buildings, x0, y0, photo);
    if (this.buildings) this.group.add(this.buildings);
  }

  /** Draws the map again, but only if something changed in this cell. */
  draw(year, reconstruction) {
    const key = reconstruction ?? this.landUse.map((area) => (year >= area.from && year < area.to ? 1 : 0)).join('');
    if (key === this.key) return;
    this.key = key;
    drawMap(this.canvas, {
      x0: this.x0,
      y0: this.y0,
      size: this.size,
      landUse: this.landUse,
      boundary: this.boundary,
      year,
      reconstruction,
    });
    this.map.needsUpdate = true;
  }

  cleanUp() {
    this.cleanedUp = true;
    this.reliefTexture?.dispose();
    this.reliefTexture?.image.close();
    this.photoYear = null;
    this.forgetOldMap();
    this.height.dispose();
    this.map.dispose();
    discard(this.photoTexture);
    this.contact?.cleanUp();
    this.material.dispose();
    this.buildings?.geometry.dispose();
    this.buildings?.material.dispose();
  }
}

Object.assign(Cell.prototype, cellImages);
