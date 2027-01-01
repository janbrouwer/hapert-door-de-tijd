// Reads the landscape from public/landscape/. The format is in docs/landscape-format.md.
import { fetchPhoto } from './aerial-photo.js';
import { fetchOldMap } from './old-map.js';
import { texts } from '../texts.js';

const base = './landscape/';

async function fetchFile(path, kind) {
  const response = await fetch(base + path);
  if (!response.ok) throw new Error(texts.fileNotLoaded(path, response.status));
  return response[kind]();
}
const years = (o) => ({ ...o, from: o.from ?? -Infinity, to: o.to ?? Infinity });

/** Returns null if there is no real data yet. Any other failure throws: the invented landscape may not take the place of the real one. */
export async function realLandscape() {
  const response = await fetch(`${base}meta.json`);
  if (response.status === 404 || (response.ok && !response.headers.get('content-type')?.includes('json'))) return null;
  if (!response.ok) throw new Error(texts.fileNotLoaded('meta.json', response.status));
  const meta = await response.json();
  const [rawBuildings, addresses] = await Promise.all([
    fetchFile('buildings.json', 'json'),
    fetch(`${base}addresses.json`)
      .then((a) => (a.ok ? a.json() : {}))
      .catch(() => ({})), // not required
  ]);
  const buildings = rawBuildings.map((p) => ({ ...years(p), fromRange: p.fromRange ?? [p.from, p.from] }));
  const cells = new Map(); // height per cell, for heightAt and the walls
  const landscape = {
    meta,
    buildings,
    addresses,
    parcels: () => fetchFile('parcels.json', 'json'), // large, so only when the layer is switched on
    trees: () => fetchFile('trees/all.json', 'json'),
    photo: (x, y, size, year, pixels, signal) => fetchPhoto(meta.origin, x, y, size, year, pixels, signal),
    oldMap: (x, y, size, year, signal, pixels) =>
      fetchOldMap(meta.origin[0] + x, meta.origin[1] + y, size, year, pixels, signal),
    // Raw gray values, without color conversion, with the southernmost row first
    relief:
      meta.relief &&
      (async (n, i, j) =>
        createImageBitmap(await fetchFile(`${n}/${i}/${j}.webp`, 'blob'), {
          imageOrientation: 'flipY',
          colorSpaceConversion: 'none',
        })),
    async loadCell(n, i, j) {
      const [raw, landUse] = await Promise.all([
        fetchFile(`${n}/${i}/${j}.height`, 'arrayBuffer'),
        fetchFile(`${n}/${i}/${j}.json`, 'json'),
      ]);
      const cm = new Int16Array(raw);
      const height = Float32Array.from(cm, (v) => v / 100);
      cells.set(`${n}/${i}/${j}`, height);
      const size = 100 * 2 ** n;
      return {
        height,
        boundary: meta.boundary,
        landUse: landUse.map(years),
        buildings: buildings.filter((p) => Math.floor(p.x / size) === i && Math.floor(p.y / size) === j),
      };
    },
    /** Forgets the height of a cell, unless that cell has been loaded again in the meantime. */
    forget(n, i, j, height) {
      const key = `${n}/${i}/${j}`;
      if (cells.get(key) === height) cells.delete(key);
    },
    /** Reads from the finest cell already loaded, bilinear between the height points; on the points themselves that is exactly the terrain. */
    heightAt(x, y, level) {
      const { minLevel = 0, maxLevel } = meta;
      for (let n = level ?? minLevel; n <= (level ?? maxLevel); n++) {
        const size = 100 * 2 ** n;
        const step = size / 200;
        for (const [i, j] of [
          [Math.floor(x / size), Math.floor(y / size)],
          [Math.ceil(x / size) - 1, Math.floor(y / size)],
          [Math.floor(x / size), Math.ceil(y / size) - 1],
          [Math.ceil(x / size) - 1, Math.ceil(y / size) - 1],
        ]) {
          const h = cells.get(`${n}/${i}/${j}`);
          if (!h) continue;
          const u = (x - i * size) / step;
          const v = (y - j * size) / step;
          const u0 = Math.floor(u);
          const v0 = Math.floor(v);
          const du = u - u0;
          const dv = v - v0;
          const k = (v0 + 1) * 203 + u0 + 1; // +1: a row of the neighbouring cell surrounds the cell
          return (h[k] * (1 - du) + h[k + 1] * du) * (1 - dv) + (h[k + 203] * (1 - du) + h[k + 204] * du) * dv;
        }
      }
      return meta.baseHeight;
    },
  };
  return landscape;
}
