// Finds out in which years the old map really changes within the boundary, and writes src/landscape/old-maps.json.
// Looks at every year from 1864 to now, at the map levels of the viewer. Per year it keeps only the fingerprint of each tile
// (raw/topotijdreis/). When those differ, tile_diff.py compares the images: the service sometimes saves the same map again.
//
// yarn old-maps   (continues where it was; delete the folder raw/topotijdreis/ to redo everything)
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { OLD_MAP_LEVELS, ORIGIN, resolution, TILE_SIZE, tileUrl, tilePosition } from '../src/landscape/old-map.js';
import { inside, boundaryPieces, bounds } from '../src/landscape/boundary.js';

// Only from 1864: the services of 1850, 1853 and 1863 show the same map, partly shifted, and the one of 1815 is a rough sketch. See docs/architecture-landscape.md
const FIRST = 1864;
const LAST = new Date().getFullYear();
const CONCURRENT = 4;
const CACHE = 'raw/topotijdreis';
const IMAGE = ['ffd8ff', '89504e47']; // start of a JPEG and a PNG
const boundary = JSON.parse(readFileSync('pipeline/area.geojson', 'utf8')).features[0].geometry.coordinates;

/** All tiles that touch the boundary, as "level/row/column". */
function tilesInside() {
  const [x0, y0, x1, y1] = bounds(boundary);
  const result = [];
  for (const level of OLD_MAP_LEVELS) {
    const [a, b] = [tilePosition(x0, y1, level), tilePosition(x1, y0, level)];
    const size = TILE_SIZE * resolution(level);
    for (let row = a.row; row <= b.row; row++)
      for (let column = a.column; column <= b.column; column++) {
        const x = ORIGIN[0] + column * size;
        const y = ORIGIN[1] - (row + 1) * size; // bottom left in RD
        if (boundaryPieces(boundary, x, y, size).length || inside(boundary, x + size / 2, y + size / 2))
          result.push(`${level}/${row}/${column}`);
      }
  }
  return result;
}

async function fetchWithRetry(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': 'hapert-door-de-tijd' },
        signal: AbortSignal.timeout(30000),
      });
      if (response.status >= 500 || response.status === 429) throw new Error(`status ${response.status}`);
      return response;
    } catch (e) {
      if (attempt === 4) throw new Error(`Failed: ${url} (${e.message})`);
      await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }
}

async function fetchImage(url) {
  const response = await fetchWithRetry(url);
  const content = Buffer.from(await response.arrayBuffer());
  // Look at the content: since 2022 the service calls its JPEGs application/octet-stream
  if (!response.ok || !IMAGE.some((start) => content.toString('hex', 0, 4).startsWith(start)))
    throw new Error(`Tile missing: ${url} (${response.status})`);
  return content;
}

/** At most CONCURRENT requests at once. */
async function forAll(list, run) {
  let following = 0;
  await Promise.all(
    Array.from({ length: CONCURRENT }, async () => {
      while (following < list.length) await run(list[following++]);
    }),
  );
}

async function tileFile(year, tile) {
  const path = `${CACHE}/tiles/${year}-${tile.replaceAll('/', '-')}`;
  if (!existsSync(path)) {
    writeFileSync(`${path}.part`, await fetchImage(tileUrl(year, ...tile.split('/'))));
    renameSync(`${path}.part`, path);
  }
  return path;
}

/** Is something really drawn differently in one of these tiles? Stops as soon as that is so. */
async function reallyDifferent(previous, next, tiles) {
  for (let i = 0; i < tiles.length; i += 20) {
    const pairs = [];
    await forAll(tiles.slice(i, i + 20), async (t) =>
      pairs.push([await tileFile(previous, t), await tileFile(next, t)].join('\t')),
    );
    if (
      execFileSync('uv', ['run', '--quiet', 'pipeline/tile_diff.py'], {
        input: pairs.join('\n'),
        encoding: 'utf8',
      }).trim() === 'different'
    )
      return true;
  }
  return false;
}

/** null when there is no service for this year. Every other error stops the script. */
async function service(year) {
  const url = `${tileUrl(year, 0, 0, 0).split('/tile/')[0]}?f=json`;
  const data = await (await fetchWithRetry(url)).json();
  if (data.error?.code === 404) return null;
  if (data.error || !data.serviceItemId)
    throw new Error(`Unexpected answer from ${url}: ${JSON.stringify(data.error ?? data).slice(0, 200)}`);
  return { item: data.serviceItemId, maps: data.copyrightText };
}

const save = (path, content) => {
  writeFileSync(`${path}.part`, JSON.stringify(content));
  renameSync(`${path}.part`, path);
};

async function readYear(year, needed) {
  const path = `${CACHE}/${year}.json`;
  const previous = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null;
  if (previous?.none) return previous;
  const data = previous ?? { ...(await service(year)), tiles: {} };
  // The service for this year may still appear later, so we do not remember that
  if (!data.item) {
    if (year < LAST) save(path, { none: true });
    return { none: true };
  }
  try {
    await forAll(
      needed.filter((t) => !data.tiles[t]),
      async (tile) => {
        data.tiles[tile] = createHash('sha1')
          .update(await fetchImage(tileUrl(year, ...tile.split('/'))))
          .digest('hex')
          .slice(0, 16);
      },
    );
  } finally {
    save(path, data);
  }
  return data;
}

mkdirSync(`${CACHE}/tiles`, { recursive: true });
const needed = tilesInside();
console.log(`${needed.length} tiles per year, levels ${OLD_MAP_LEVELS.join(', ')}`);
const years = [];
const without = [];
let previous = null;
for (let year = FIRST; year <= LAST; year++) {
  const now = await readYear(year, needed);
  if (now.none) {
    without.push(year);
    continue;
  }
  // compared with the last map we kept, so that small differences do not pile up unnoticed
  const different = previous ? needed.filter((t) => now.tiles[t] !== previous.tiles[t]) : needed;
  if (!different.length || (previous && !(await reallyDifferent(previous.year, year, different)))) continue;
  years.push(year);
  previous = { ...now, year };
  console.log(
    `${year}: ${OLD_MAP_LEVELS.map((n) => `${different.filter((t) => t.startsWith(`${n}/`)).length}`).join('/')} tiles different (level ${OLD_MAP_LEVELS.join('/')})  ${now.maps}`,
  );
}
writeFileSync(
  'src/landscape/old-maps.json',
  `${JSON.stringify({ explanation: 'Made by yarn old-maps. Years in which the map changes inside the boundary.', years })}\n`,
);
console.log(`\n${years.length} map years. No service for: ${without.join(', ') || 'no year at all'}`);
