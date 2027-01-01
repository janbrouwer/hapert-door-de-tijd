// Fetches the BAG addresses and demolished buildings within pipeline/area.geojson from PDOK
// and writes addresses.json and demolished.json to public/landscape/ (or to the folder you pass).
//
// yarn addresses
//
// What is already in raw/bag/ is not fetched again. An interrupted download continues where it was.
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { findParcel } from '../src/view/parcels.js';

const BAG = 'https://api.pdok.nl/kadaster/bag/ogc/v2';
const RD = 'http://www.opengis.net/def/crs/EPSG/0/28992';

const NEVER_EXISTED = ['Niet gerealiseerd pand', 'Pand ten onrechte opgevoerd'];

// Every status of an addressable unit. An address that was only planned or never came does not count.
const UNIT_STATUS = {
  'Verblijfsobject in gebruik': 'use',
  'Verblijfsobject in gebruik (niet ingemeten)': 'use',
  'Verbouwing verblijfsobject': 'use',
  'Verblijfsobject ingetrokken': 'withdrawn',
  'Verblijfsobject gevormd': 'none',
  'Niet gerealiseerd verblijfsobject': 'none',
  'Verblijfsobject ten onrechte opgevoerd': 'none',
};

// BAG collection to the name of its count in downloads.json
const COUNT_NAMES = { pand: 'buildings', verblijfsobject: 'addressableUnits', adres: 'addresses' };

const faces = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);

/** From the raw BAG objects to the two files. A building counts when the center of its outline lies within the boundary. */
export function matchAddresses(buildings, units, addresses, boundary, origin) {
  const area = faces(boundary).map((rings) => ({ rings }));
  const inside = buildings.filter((p) => {
    if (NEVER_EXISTED.includes(p.properties.status)) return false;
    const points = faces(p.geometry).flatMap((v) => v[0]);
    const [x, y] = [0, 1].map(
      (axis) => (Math.min(...points.map((q) => q[axis])) + Math.max(...points.map((q) => q[axis]))) / 2,
    );
    return findParcel(area, x, y);
  });

  const perUnit = Map.groupBy(addresses, (a) => a.properties.adresseerbaar_object_identificatie);
  const perBuilding = new Map(); // id of the service (not the BAG number) to addressable units
  for (const { properties: v } of units) {
    const own = perUnit.get(v.identificatie) ?? [];
    if (!own.some((a) => a.properties.identificatie === v.hoofdadres_identificatie))
      throw new Error(`Addressable unit ${v.identificatie}: the main address is missing`);
    const kind = UNIT_STATUS[v.status];
    if (!kind) throw new Error(`Unknown status of an addressable unit: ${v.status}`);
    const lines =
      kind === 'none'
        ? []
        : own.map(({ properties: a }) => ({
            address: `${a.openbare_ruimte_naam} ${a.huisnummer}${a.huisletter ?? ''}${a.toevoeging ? `-${a.toevoeging}` : ''}`,
            locality: a.woonplaats_naam,
            ...(a.postcode && { postcode: a.postcode }),
            ...((kind === 'withdrawn' || a.status === 'Naamgeving ingetrokken') && { withdrawn: true }),
          }));
    for (const href of v['pand.href'] ?? []) {
      const id = href.split('/').pop();
      if (!perBuilding.has(id)) perBuilding.set(id, { units: 0, lines: [] });
      perBuilding.get(id).units++;
      perBuilding.get(id).lines.push(...lines);
    }
  }

  const result = {
    addresses: {},
    demolished: [],
    counts: { buildings: 0, withoutAddress: 0, oneAddress: 0, multipleAddresses: 0, demolished: 0 },
  };
  for (const { id, properties: p, geometry } of inside.sort((a, b) =>
    a.properties.identificatie.localeCompare(b.properties.identificatie),
  )) {
    const { units: found = 0, lines = [] } = perBuilding.get(id) ?? {};
    if (found < p.aantal_verblijfsobjecten)
      throw new Error(
        `Building ${p.identificatie}: ${found} of ${p.aantal_verblijfsobjecten} addressable units fetched`,
      );
    // once per address and locality: the last one wins, so the one in use goes last
    const unique = [
      ...new Map(
        lines.sort((a, b) => !!b.withdrawn - !!a.withdrawn).map((r) => [`${r.address}|${r.locality}`, r]),
      ).values(),
    ];
    if (unique.length)
      result.addresses[p.identificatie] = unique.sort((a, b) =>
        a.address.localeCompare(b.address, 'nl', { numeric: true }),
      );
    if (p.status === 'Pand gesloopt') {
      // the rings are flat in the file: a second outer ring would be read as a hole
      if (faces(geometry).length > 1) throw new Error(`Building ${p.identificatie}: more than one outer ring`);
      const rings = faces(geometry)[0].map((ring) =>
        ring.map(([x, y]) => [x - origin[0], y - origin[1]].map((m) => Math.round(m * 100) / 100)),
      );
      // documentDate is the date of the document in the register, not the day of demolition
      result.demolished.push({
        id: p.identificatie,
        yearBuilt: p.bouwjaar === 9999 ? null : p.bouwjaar,
        documentDate: p.documentdatum,
        rings,
      });
      result.counts.demolished++;
    } else {
      result.counts.buildings++;
      result.counts[['withoutAddress', 'oneAddress'][unique.length] ?? 'multipleAddresses']++;
    }
  }
  return result;
}

async function fetchPage(url) {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': 'hapert-door-de-tijd' },
        signal: AbortSignal.timeout(90_000),
      });
      if (!response.ok) throw Object.assign(new Error(`HTTP ${response.status}`), { status: response.status });
      const text = await response.text();
      const page = JSON.parse(text);
      if (page.numberReturned !== page.features.length) throw new Error('incomplete page');
      return { text, page };
    } catch (e) {
      if (attempt === 3 || [400, 403, 404, 410].includes(e.status))
        throw new Error(`Fetch failed: ${url}\n${e.message}`);
      await sleep(2000 * 2 ** attempt);
    }
  }
}

const following = (page) => page.links.find((l) => l.rel === 'next')?.href;

/** All pages of a collection. Complete only when the last page names no next one. */
export async function fetchAll(dir, kind, bbox) {
  const target = join(dir, kind);
  mkdirSync(target, { recursive: true });
  const names = readdirSync(target)
    .filter((n) => n.endsWith('.json'))
    .sort();
  const paths = names.map((n) => join(target, n));
  const pages = paths.map((p) => JSON.parse(readFileSync(p, 'utf8')));
  const self = pages[0]?.links.find((l) => l.rel === 'self').href;
  if (self && new URL(self).searchParams.get('bbox') !== String(bbox))
    throw new Error(`${kind}: the saved pages are of another area. Remove ${dir} and run again`);
  let url = pages.length
    ? following(pages.at(-1))
    : `${BAG}/collections/${kind}/items?f=json&limit=1000&bbox=${bbox}&bbox-crs=${RD}&crs=${RD}`;
  while (url) {
    const { text, page } = await fetchPage(url);
    const path = join(target, `${String(pages.length).padStart(4, '0')}.json`);
    writeFileSync(`${path}.part`, text);
    renameSync(`${path}.part`, path);
    paths.push(path);
    pages.push(page);
    url = following(page);
    await sleep(500);
  }
  const all = pages.flatMap((p) => p.features);
  if (!all.length || new Set(all.map((f) => f.properties.identificatie)).size !== all.length)
    throw new Error(`${kind}: empty or duplicate objects. Remove ${target} and run again`);
  return { all, paths };
}

async function main(target) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const landscape = target ?? join(root, 'public', 'landscape');
  const { origin } = JSON.parse(readFileSync(join(landscape, 'meta.json'), 'utf8'));
  const area = JSON.parse(readFileSync(join(root, 'pipeline', 'area.geojson'), 'utf8'));
  const [boundary, hapert] = ['outer-boundary', 'locality-hapert'].map(
    (id) => area.features.find((f) => f.id === id).geometry,
  );
  const points = faces(hapert).flatMap((v) => v[0]);
  // 500 m wider than Hapert: also for the strip around it, and a large building on the edge can have its address point outside
  const bbox = [Math.min, Math.min, Math.max, Math.max].map((f, i) =>
    Math.round(f(...points.map((p) => p[i % 2])) + (i < 2 ? -500 : 500)),
  );

  const raw = join(root, 'raw', 'bag');
  mkdirSync(raw, { recursive: true });
  const date =
    readdirSync(raw)
      .filter((n) => /^\d{4}-\d{2}-\d{2}$/.test(n))
      .sort()
      .at(-1) ?? new Date().toISOString().slice(0, 10);
  const sections = {};
  for (const kind of ['pand', 'verblijfsobject', 'adres']) sections[kind] = await fetchAll(join(raw, date), kind, bbox);
  const result = matchAddresses(sections.pand.all, sections.verblijfsobject.all, sections.adres.all, boundary, origin);

  writeFileSync(join(landscape, 'addresses.json'), JSON.stringify(result.addresses));
  writeFileSync(join(landscape, 'demolished.json'), JSON.stringify(result.demolished));

  const paths = Object.values(sections).flatMap((d) => d.paths);
  const download = {
    source: 'bag',
    version: date,
    url: `${BAG}/collections/{soort}/items`,
    dataDate: date,
    license: 'CC0-1.0',
    count: Object.fromEntries(Object.entries(sections).map(([kind, d]) => [COUNT_NAMES[kind], d.all.length])),
    withinBoundary: result.counts,
    retrieved: new Date(Math.max(...paths.map((p) => statSync(p).mtimeMs))).toISOString().slice(0, 10),
    bbox,
    files: paths.map((p) => ({
      name: p.split('/').slice(-2).join('/'),
      bytes: statSync(p).size,
      sha256: createHash('sha256').update(readFileSync(p)).digest('hex'),
    })),
  };
  const overview = join(root, 'pipeline', 'downloads.json');
  const content = existsSync(overview) ? JSON.parse(readFileSync(overview, 'utf8')) : { downloads: [] };
  content.downloads = [...content.downloads.filter((d) => d.source !== 'bag'), download];
  writeFileSync(overview, `${JSON.stringify(content, null, 1)}\n`);
  console.log(download.count, result.counts);
  for (const name of ['addresses.json', 'demolished.json'])
    console.log(name, `${(statSync(join(landscape, name)).size / 1e6).toFixed(2)} MB`);
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) await main(process.argv[2]);
