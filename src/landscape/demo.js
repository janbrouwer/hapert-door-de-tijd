// Rebuilt landscape, so that the viewer works without downloaded map data.
// Nothing of this is real. As soon as public/landscape/ exists, this is no longer used.
//
// A landscape always delivers the same (see also real.js):
//   meta                   { size, maxLevel, baseHeight, sources, demo }
//   loadCell(n, i, j)      { height: Float32Array of 203 x 203, landUse: [...], buildings: [...] }
//   heightAt(x, y)         ground level in meters NAP
//   photo(x, y, size, year)  aerial photo as canvas or ImageBitmap
import { texts } from '../texts.js';

const { sin, exp, abs, floor, round } = Math;
const SIZE = 1600;
const NOW = new Date().getFullYear();

const pseudoRandom = (a, b) => {
  const v = sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - floor(v);
};
const brook = (y) => 1060 + 150 * sin(y * 0.0026) + 35 * sin(y * 0.011);
const road = (x) => 900 - 0.16 * x + 45 * sin(x * 0.005);

function heightAt(x, y) {
  let h = 27.5 + (SIZE - y) * 0.0011 + 0.7 * sin(x * 0.006 + 1) * sin(y * 0.0052 + 2);
  h += 1.4 * exp(-((x - 520) ** 2 / 60000 + (y - 1050) ** 2 / 26000)); // domed field
  h += 1.1 * exp(-((x - 420) ** 2 / 40000 + (y - 420) ** 2 / 30000));
  const d = x - brook(y);
  return h - 1.7 * exp((-d * d) / 3200) - 0.7 * exp((-d * d) / 10);
}

const rectangle = (x, y, width, height) => [
  [
    [x, y],
    [x + width, y],
    [x + width, y + height],
    [x, y + height],
  ],
];
const strip = (line, width) => {
  const left = [];
  const right = [];
  line.forEach((p, i) => {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(line.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = ((-(b[1] - a[1]) / l) * width) / 2;
    const ny = (((b[0] - a[0]) / l) * width) / 2;
    left.push([p[0] + nx, p[1] + ny]);
    right.unshift([p[0] - nx, p[1] - ny]);
  });
  return [left.concat(right)];
};
const series = (f, step = 10) => Array.from({ length: SIZE / step + 1 }, (_, i) => f(i * step));

function makeLandUse() {
  const result = [];
  const add = (kind, rings, from = -Infinity, to = Infinity) =>
    result.push({ kind, rings, from, to, tint: floor(pseudoRandom(result.length, 3) * 997) });
  const heath = (x, y) => y < 330 + 60 * sin(x * 0.01);
  for (let j = 0; j * 40 < SIZE; j++)
    for (let i = 0; i * 64 < SIZE; i++) {
      const x = i * 64;
      const y = j * 40;
      const wet = abs(x + 32 - brook(y + 20)) < 75;
      if (wet) {
        add('pasture', rectangle(x, y, 64, 40));
        continue;
      }
      if (heath(x, y)) {
        add('heath', rectangle(x, y, 64, 40), -Infinity, 1921);
        add('woodland', rectangle(x, y, 64, 40), 1921);
        continue;
      }
      add('field', rectangle(x, y, 64, 40), -Infinity, 1966);
    }
  // After the land consolidation: larger parcels
  for (let j = 0; j * 160 < SIZE; j++)
    for (let i = 0; i * 128 < SIZE; i++) {
      const x = i * 128;
      const y = j * 160;
      if (y >= 320 && abs(x + 64 - brook(y + 80)) >= 120)
        add(pseudoRandom(i, j) > 0.45 ? 'grassland' : 'field', rectangle(x, y, 128, 160), 1966);
    }
  add(
    'water',
    strip(
      series((y) => [brook(y), y]),
      5,
    ),
  );
  const mainRoad = series((x) => [x, road(x)]);
  add('sand-path', strip(mainRoad, 6), 600, 1953);
  add('verge', strip(mainRoad, 11), 1953);
  add('road', strip(mainRoad, 5.5), 1953);
  const newRoad = series((y) => [700 + y * 0.05, y]);
  add('verge', strip(newRoad, 12), 1967);
  add('road', strip(newRoad, 6), 1967);
  return result;
}

/** Simple gable roof on a rectangle. Faces: [kind, ring], with z relative to the ground level. */
export function gableRoof(x, y, length, width, eaves, ridge, angle) {
  const c = Math.cos(angle);
  const s = sin(angle);
  const l = length / 2;
  const halfWidth = width / 2;
  const p = (u, v, z) => [round((x + u * c - v * s) * 100) / 100, round((y + u * s + v * c) * 100) / 100, z];
  return [
    ['wall', [p(-l, -halfWidth, 0), p(l, -halfWidth, 0), p(l, -halfWidth, eaves), p(-l, -halfWidth, eaves)]],
    ['wall', [p(l, halfWidth, 0), p(-l, halfWidth, 0), p(-l, halfWidth, eaves), p(l, halfWidth, eaves)]],
    [
      'wall',
      [p(l, -halfWidth, 0), p(l, halfWidth, 0), p(l, halfWidth, eaves), p(l, 0, ridge), p(l, -halfWidth, eaves)],
    ],
    [
      'wall',
      [p(-l, halfWidth, 0), p(-l, -halfWidth, 0), p(-l, -halfWidth, eaves), p(-l, 0, ridge), p(-l, halfWidth, eaves)],
    ],
    ['roof', [p(-l, -halfWidth, eaves), p(l, -halfWidth, eaves), p(l, 0, ridge), p(-l, 0, ridge)]],
    ['roof', [p(l, halfWidth, eaves), p(-l, halfWidth, eaves), p(-l, 0, ridge), p(l, 0, ridge)]],
  ];
}

function makeBuildings() {
  const result = [];
  let counter = 0;
  const r = () => pseudoRandom(++counter, 7);
  for (let i = 0; i < 88; i++) {
    const x = 60 + (i / 88) * 1480 + r() * 12;
    const sideFace = i % 2 ? 1 : -1;
    const y = road(x) + sideFace * (17 + r() * 12);
    if (abs(x - brook(y)) < 28 || abs(x - 700 - y * 0.05) < 20) continue;
    const old = r() < 0.3;
    const from = old ? 1832 : round(1850 + 170 * Math.sqrt(r()));
    const barn = !old && r() < 0.12;
    const to = r() < 0.2 ? Math.min(NOW - 2, from + 40 + round(r() * 110)) : Infinity;
    const angle = Math.atan2(road(x + 5) - road(x - 5), 10) + (r() - 0.5) * 0.25;
    const shape =
      from < 1900
        ? [23 + r() * 5, 8.5, 2.5, 7.4]
        : barn
          ? [38 + r() * 18, 17, 3.6, 6.6]
          : [9 + r() * 4, 8 + r() * 2, 4.6, 8.6];
    result.push({
      id: `voorbeeld-${i}`,
      name: from < 1900 ? texts.farmhouse : barn ? texts.barn : texts.house,
      x,
      y,
      groundLevel: heightAt(x, y),
      style: from < 1900 ? 'thatch' : barn ? 'barn' : 'tiles',
      from,
      to,
      fromRange: old ? [-Infinity, 1832] : r() < 0.4 ? [from - 6, from + 6] : [from, from],
      certainty: old || r() < 0.4 ? 3 : r() < 0.6 ? 2 : 1,
      faces: gableRoof(x, y, shape[0], shape[1], shape[2], shape[3], angle),
    });
  }
  return result;
}

/** Imitated aerial photo: faces with noise, plough furrows and tree crowns. Only to show the rendering. */
function demoPhoto(landUse, x0, y0, size, year) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 1024;
  const c = cv.getContext('2d');
  const k = 1024 / size;
  const X = (x) => (x - x0) * k;
  const Y = (y) => 1024 - (y - y0) * k;
  const color = {
    field: ['#a08e6c', '#8f8560', '#b1a27e', '#7f8a55'],
    grassland: ['#6f8550', '#7b8f58', '#667c4a'],
    pasture: ['#64794a', '#6c8250'],
    woodland: ['#3d4d31', '#435437'],
    water: ['#3f4d4c'],
    verge: ['#7d8a5e'],
    road: ['#8b8984'],
  };
  c.fillStyle = '#6f8550';
  c.fillRect(0, 0, 1024, 1024);
  for (const v of landUse) {
    if (year < v.from || year >= v.to) continue;
    const p = color[v.kind] ?? ['#8a8a6a'];
    c.save();
    c.beginPath();
    for (const r of v.rings) {
      r.forEach((q, i) => (i ? c.lineTo(X(q[0]), Y(q[1])) : c.moveTo(X(q[0]), Y(q[1]))));
      c.closePath();
    }
    c.fillStyle = p[v.tint % p.length];
    c.fill('evenodd');
    if (v.kind === 'field' && size <= 400) {
      c.clip('evenodd');
      c.strokeStyle = 'rgba(50,40,20,.13)';
      c.lineWidth = 0.5 * k;
      const [a] = v.rings;
      for (let y = a[0][1]; y < a[2][1]; y += 3) {
        c.beginPath();
        c.moveTo(X(a[0][0]), Y(y));
        c.lineTo(X(a[1][0]), Y(y));
        c.stroke();
      }
    }
    if (v.kind === 'woodland' && size <= 800) {
      c.clip('evenodd');
      for (let i = 0; i < 60; i++) {
        const [a] = v.rings;
        const q = [
          a[0][0] + pseudoRandom(i, v.tint) * (a[1][0] - a[0][0]),
          a[0][1] + pseudoRandom(v.tint, i) * (a[2][1] - a[0][1]),
        ];
        c.fillStyle = i % 2 ? 'rgba(25,38,20,.6)' : 'rgba(86,107,66,.6)';
        c.beginPath();
        c.arc(X(q[0]), Y(q[1]), 4 * k, 0, 7);
        c.fill();
      }
    }
    c.restore();
  }
  const image = c.getImageData(0, 0, 1024, 1024);
  const d = image.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = (((i * 7919) % 104729) / 104729) * 22 - 11;
    d[i] += r;
    d[i + 1] += r;
    d[i + 2] += r;
  }
  c.putImageData(image, 0, 0);
  return cv;
}

export function demoLandscape() {
  const landUse = makeLandUse();
  const buildings = makeBuildings();
  return {
    meta: { size: SIZE, maxLevel: 2, baseHeight: 28, sources: [], demo: true },
    heightAt,
    buildings,
    photo: async (x, y, size, year, pixels) => (pixels < 256 ? null : demoPhoto(landUse, x, y, size, year)), // drawing is fast enough: no coarse image first
    async loadCell(n, i, j) {
      const size = 100 * 2 ** n;
      const x0 = i * size;
      const y0 = j * size;
      const step = size / 200;
      const height = new Float32Array(203 * 203);
      for (let v = 0, k = 0; v < 203; v++)
        for (let u = 0; u < 203; u++) height[k++] = heightAt(x0 + (u - 1) * step, y0 + (v - 1) * step);
      const touches = (f) =>
        f.rings[0].some((p) => p[0] >= x0 - 80 && p[0] <= x0 + size + 80 && p[1] >= y0 - 80 && p[1] <= y0 + size + 80);
      return {
        height,
        landUse: landUse.filter(touches),
        buildings: buildings.filter((p) => p.x >= x0 && p.x < x0 + size && p.y >= y0 && p.y < y0 + size),
      };
    },
  };
}
