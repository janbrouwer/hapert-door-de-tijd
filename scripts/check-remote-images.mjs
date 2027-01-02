// Asks every remote picture address of data/sources/ once whether it still answers with an image. Run by hand, not in CI.
import { readFileSync, readdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { parse } from 'yaml';

const records = readdirSync('data/sources')
  .filter((name) => name.endsWith('.yaml'))
  .map((name) => [name.slice(0, -5), parse(readFileSync(`data/sources/${name}`, 'utf8')).remoteImage])
  .flatMap(([id, remote]) => (remote ? [remote.url, remote.small].filter(Boolean).map((url) => [id, url]) : []));

let failed = 0;
for (const [id, url] of records) {
  await sleep(1000); // at most one request per second per host
  const answer = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(20000) }).catch((e) => e);
  const type = answer.headers?.get('content-type');
  if (answer.status === 200 && type?.startsWith('image/')) continue;
  failed++;
  console.log(`${id}: ${answer.status ?? answer.message} ${type ?? ''} ${url}`);
}
console.log(`${records.length} remote addresses, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
