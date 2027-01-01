// The buildings of a cell as one mesh, standing on the terrain.
import * as THREE from 'three';
import { normal } from '../landscape/normal.js';
import {
  sharedUniforms,
  CERTAINTY_COLORS,
  PERIODS,
  PHOTO,
  ACCENT,
  LIGHT,
  STYLE_COLORS,
  linear,
  kindColor,
  gray,
  muted,
  MAX_SATURATION,
  MAX_ORANGE_TILES,
} from './material.js';

// Every cell has a material of its own, because every cell has its own photo. The program is shared
const buildingMaterial = (photo) =>
  new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    side: THREE.DoubleSide,
    uniforms: { ...sharedUniforms, ...photo },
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
const HUGE = 1e7; // Infinity is not allowed in a buffer

/** Makes one mesh of all buildings in a cell. A building has faces: [kind, ring, ...holes]. */
export function makeBuildings(buildings, x0, y0, photo) {
  const a = {
    position: [],
    evidence: [],
    counted: [],
    warm: [],
    roof: [],
    terrainLevel: [],
    number: [],
    period: [],
    color: [],
    certaintyColor: [],
    periodColor: [],
    faceNormal: [],
  };
  for (const building of buildings) {
    const [roof, wall] = (STYLE_COLORS[building.style] ?? STYLE_COLORS.tiles).map(linear);
    const certain = linear(CERTAINTY_COLORS[building.certainty]);
    const period = linear(PERIODS.find((p) => building.from < p[0])[1]);
    // evidence 9: ordinary building, always visible; the shader sees everything below 8 as a model
    for (const [i, [kind, ...rings]] of building.faces.entries()) {
      const level = building.evidence?.[i];
      const own = level != null; // null: from the register next to a model, an ordinary building that is certain
      const part = building.years?.[i]; // a part with years of its own, within those of the building
      const time = [Math.max(-HUGE, building.from, part?.from ?? -HUGE), Math.min(HUGE, building.to, part?.to ?? HUGE)];
      // Does the start or end of this face count as construction or demolition of the building? An alteration does not
      const counted = [part?.from > building.from, part?.to < building.to].map((shorter) =>
        shorter || building.isBuilding === false ? 0 : 1,
      );
      const tint = own ? kindColor(kind, level) : kind === 'roof' ? roof : wall;
      const color =
        building.ownColor === 'gray'
          ? gray(tint)
          : muted(tint, kind === 'orange-tiles' ? MAX_ORANGE_TILES : MAX_SATURATION);
      const certaintyColor = own
        ? linear(CERTAINTY_COLORS[level])
        : level === null
          ? linear(CERTAINTY_COLORS[3])
          : certain;
      const n = normal(rings[0], x0, y0);
      const axis = [0, 1, 2].reduce((m, i) => (Math.abs(n[i]) > Math.abs(n[m]) ? i : m), 0);
      const [u, v] = [
        [1, 2],
        [0, 2],
        [0, 1],
      ][axis];
      const flat = rings.map((ring) => ring.map((p) => new THREE.Vector2(p[u], p[v])));
      const points = rings.flat();
      // A vehicle stands on two points of the track: the ground runs along between them, so that it tilts with the slope
      const vehicle = building.axles?.[i];
      const ground = vehicle
        ? (p) => {
            const [dx, dy] = [vehicle.b[0] - vehicle.a[0], vehicle.b[1] - vehicle.a[1]];
            return (
              vehicle.heightA +
              ((vehicle.heightB - vehicle.heightA) * ((p[0] - vehicle.a[0]) * dx + (p[1] - vehicle.a[1]) * dy)) /
                (dx * dx + dy * dy)
            );
          }
        : () => building.groundLevel;
      for (const triangle of THREE.ShapeUtils.triangulateShape(flat[0], flat.slice(1)))
        for (const j of triangle) {
          const p = points[j];
          a.position.push(p[0] - x0, p[1] - y0, p[2]);
          a.terrainLevel.push(ground(p));
          a.number.push(building.number ?? -2);
          a.period.push(...time);
          a.roof.push(kind === 'roof' ? 1 : 0);
          a.evidence.push(level ?? 9);
          a.counted.push(...counted);
          a.warm.push(building.ownColor ? 0 : 1);
          a.color.push(...color);
          a.certaintyColor.push(...certaintyColor);
          a.periodColor.push(...period);
          a.faceNormal.push(...n);
        }
    }
  }
  if (!a.position.length) return null;
  const g = new THREE.BufferGeometry();
  const itemSizes = { evidence: 1, counted: 2, warm: 1, roof: 1, terrainLevel: 1, number: 1, period: 2 };
  for (const [name, values] of Object.entries(a))
    g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(values), itemSizes[name] ?? 3));
  const mesh = new THREE.Mesh(g, buildingMaterial(photo));
  mesh.frustumCulled = false;
  return mesh;
}
