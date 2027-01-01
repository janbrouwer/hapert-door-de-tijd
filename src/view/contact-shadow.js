// Soft dark edge on the terrain around the buildings that exist in the chosen year, drawn per cell on the graphics card.
import * as THREE from 'three';

const REACH = 2.5; // meters outside the wall
const SHADOW_UP_TO = 1600; // larger cells: the edge is narrower than a pixel
const HUGE = 1e7; // Infinity is not allowed in a buffer

/** The footprint of a building: its roof faces seen from above, for a model only what is at least probable (for the tram possible). Computed once per building. */
function makeFootprint(building) {
  const atLeast = { roof: 2, 'orange-tiles': 2, 'roofing-felt': 2, slate: 2, cement: 2, 'tram-roof': 1 }; // a carriage is 'possible', but always gets a shadow
  // cement is also the light flat roof of the factory, but on the church it is on the wall: there only what lies flat counts
  const isFlat = ([kind, ring]) => kind !== 'cement' || ring.every((p) => p[2] === ring[0][2]);
  const roofFaces = building.faces
    .map((_, i) => i)
    .filter((i) => (building.evidence?.[i] ?? 9) >= atLeast[building.faces[i][0]] && isFlat(building.faces[i]));
  const rings = roofFaces.map((i) => building.faces[i][1]);
  const years = roofFaces.map((i) => building.years?.[i]);
  const points = rings.flat();
  const [xs, ys] = [0, 1].map((axis) => points.map((p) => p[axis]));
  return { rings, years, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
}

/** The buildings, of neighbour cells too, whose shadow can fall in this cell. */
export function footprints(buildings, x0, y0, size) {
  if (size > SHADOW_UP_TO) return [];
  return buildings.filter((building) => {
    const [a, b, c, d] = (building.footprint ??= makeFootprint(building)).box;
    return a < x0 + size + REACH && c > x0 - REACH && b < y0 + size + REACH && d > y0 - REACH;
  });
}

/** Every segment of the roof edges as [ax, ay, bx, by], with [from, to] of the building or of the part. */
export function lines(buildings, x0, y0) {
  const line = [];
  const period = [];
  for (const building of buildings)
    building.footprint.rings.forEach((ring, k) =>
      ring.forEach(([x, y], i) => {
        const part = building.footprint.years?.[k];
        const [u, v] = ring[(i + 1) % ring.length];
        line.push(x - x0, y - y0, u - x0, v - y0);
        period.push(Math.max(-HUGE, building.from, part?.from ?? -HUGE), Math.min(HUGE, building.to, part?.to ?? HUGE));
      }),
    );
  return { line, period };
}

/**
 * Returns null if there is nothing to draw. Otherwise { texture, draw(renderer, year), cleanUp() }: red is how close
 * a spot lies to a wall. The graphics card skips buildings from another year, so sliding costs almost nothing.
 */
export function makeContactShadow(buildings, x0, y0, size) {
  const { line, period } = lines(buildings, x0, y0);
  if (!line.length) return null;
  const quad = new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.index = quad.index;
  g.setAttribute('position', quad.attributes.position);
  g.setAttribute('line', new THREE.InstancedBufferAttribute(new Float32Array(line), 4));
  g.setAttribute('period', new THREE.InstancedBufferAttribute(new Float32Array(period), 2));
  g.instanceCount = period.length / 2;
  const year = { value: 0 };
  // The largest of all segments counts, so that overlapping edges do not get darker
  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    side: THREE.DoubleSide,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    blending: THREE.CustomBlending,
    blendEquation: THREE.MaxEquation,
    uniforms: { uYear: year },
    vertexShader: `uniform float uYear; in vec4 line; in vec2 period; out vec2 vPosition; flat out vec4 vLine;
      void main(){
        vec2 d = line.zw - line.xy; float l = length(d); vec2 r = l > 0. ? d / l : vec2(1., 0.);
        vLine = line; vPosition = line.xy + r * ((position.x + .5) * (l + ${(2 * REACH).toFixed(1)}) - ${REACH}) + vec2(-r.y, r.x) * position.y * ${(2 * REACH).toFixed(1)};
        gl_Position = vec4(vPosition / ${size}. * 2. - 1., 0., 1.);
        if (uYear < period.x || uYear > period.y) gl_Position = vec4(2., 2., 2., 1.); // does not exist in this year
      }`,
    fragmentShader: `in vec2 vPosition; flat in vec4 vLine; out vec4 colorOut;
      void main(){
        vec2 d = vLine.zw - vLine.xy; vec2 p = vPosition - vLine.xy; float h = clamp(dot(p, d) / max(dot(d, d), 1e-4), 0., 1.);
        float a = max(1. - length(p - d * h) / ${REACH}, 0.); colorOut = vec4(a);
      }`,
  });
  const scene = new THREE.Scene();
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const camera = new THREE.Camera();
  const side = Math.min(1024, size * 2);
  const target = new THREE.WebGLRenderTarget(side, side, {
    format: THREE.RedFormat,
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  let drawn = null;
  return {
    texture: target.texture,
    draw(renderer, next) {
      // Per segment, because a part can have years of its own: one tram leaves, the other arrives
      const key = period.map((j, i) => (i % 2 ? '' : Number(next >= j && next <= period[i + 1]))).join('');
      if (key === drawn) return;
      drawn = key;
      year.value = next;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
    },
    cleanUp() {
      target.dispose();
      g.dispose();
      material.dispose();
    },
  };
}
