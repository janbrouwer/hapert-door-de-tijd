// Writes the built-up demo landscape in the real file format.
// Handy as an example and to test the reader: yarn demo
// Remove public/landscape/ again afterwards, or replace it with real data.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { demoLandscape } from '../src/landscape/demo.js';

const target = process.argv[2] ?? 'public/landscape';
if (existsSync(`${target}/meta.json`) && !JSON.parse(readFileSync(`${target}/meta.json`, 'utf8')).demo) {
  console.error(`${target} holds real data. I will not overwrite that.`);
  process.exit(1);
}
const write = (path, content) => {
  mkdirSync(dirname(`${target}/${path}`), { recursive: true });
  writeFileSync(`${target}/${path}`, content);
};
const json = (o) => JSON.stringify(o, (_, v) => (v === Infinity || v === -Infinity ? null : v));
const landscape = demoLandscape();
const { size, maxLevel } = landscape.meta;

write('meta.json', json({ ...landscape.meta, origin: [0, 300000] }));
write('buildings.json', json(landscape.buildings));
for (let n = 0; n <= maxLevel; n++) {
  const count = size / (100 * 2 ** n);
  for (let j = 0; j < count; j++)
    for (let i = 0; i < count; i++) {
      const cell = await landscape.loadCell(n, i, j);
      write(`${n}/${i}/${j}.height`, Buffer.from(Int16Array.from(cell.height, (h) => Math.round(h * 100)).buffer));
      write(`${n}/${i}/${j}.json`, json(cell.landUse));
    }
}
console.log(`Demo landscape is in ${target}/`);
