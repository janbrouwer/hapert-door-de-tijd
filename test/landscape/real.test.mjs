// Checks reading the landscape: when there is none, when it fails, and that the height of a cell stays in memory as long as that cell is in use.
import test from 'node:test';
import assert from 'node:assert/strict';
import { realLandscape } from '../../src/landscape/real.js';

test('forget: a cell that has been loaded again keeps its height', async (t) => {
  const files = {
    'meta.json': { size: 400, maxLevel: 0, baseHeight: 0, origin: [0, 0], sources: [] },
    'buildings.json': [],
    '0/0/0.json': [],
  };
  t.mock.method(globalThis, 'fetch', async (url) => {
    const key = Object.keys(files).find((n) => String(url).endsWith(n));
    return key ? Response.json(files[key]) : new Response(new Int16Array(203 * 203).fill(3000).buffer);
  });
  const landscape = await realLandscape();
  const earlier = await landscape.loadCell(0, 0, 0);
  const later = await landscape.loadCell(0, 0, 0);
  landscape.forget(0, 0, 0, earlier.height);
  assert.equal(landscape.heightAt(50, 50), 30);
  landscape.forget(0, 0, 0, later.height);
  assert.equal(landscape.heightAt(50, 50), 0);
});

test('addresses: without a readable addresses.json an empty block, otherwise the content', async (t) => {
  let addresses = () => new Response('<!doctype html>');
  t.mock.method(globalThis, 'fetch', async (url) =>
    String(url).endsWith('addresses.json')
      ? addresses()
      : Response.json(String(url).endsWith('buildings.json') ? [] : { size: 400 }),
  );
  assert.deepEqual((await realLandscape()).addresses, {});
  addresses = () => new Response('', { status: 404 });
  assert.deepEqual((await realLandscape()).addresses, {});
  addresses = () => Response.json({ 1: [{ url: 'Test 1' }] });
  assert.deepEqual((await realLandscape()).addresses, { 1: [{ url: 'Test 1' }] });
});

test('only a missing meta.json means that there is no landscape, any other failure is reported', async (t) => {
  let answer;
  t.mock.method(globalThis, 'fetch', async () => answer());
  for (const none of [
    () => new Response('', { status: 404 }),
    () => new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } }),
  ]) {
    answer = none;
    assert.equal(await realLandscape(), null);
  }
  for (const failure of [
    () => new Response('', { status: 500 }),
    () => {
      throw new TypeError('no network');
    },
    () => new Response('{ broken', { headers: { 'content-type': 'application/json' } }),
  ]) {
    answer = failure;
    await assert.rejects(realLandscape());
  }
});

test('heightAt reads from minLevel and interpolates between the points', async () => {
  const meta = { size: 1600, minLevel: 2, maxLevel: 3, baseHeight: 28 };
  const cm = new Int16Array(203 * 203);
  for (let v = 0; v < 203; v++) for (let u = 0; u < 203; u++) cm[v * 203 + u] = u * 100 + v * 10;
  const answers = { 'meta.json': meta, 'buildings.json': [], '2/0/0.json': [] };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const path = url.replace('./landscape/', '');
    return new Response(path.endsWith('.height') ? cm : JSON.stringify(answers[path]), {
      headers: { 'content-type': 'application/json' },
    });
  };
  try {
    const l = await realLandscape();
    await l.loadCell(2, 0, 0);
    assert.equal(l.heightAt(0, 0).toFixed(3), '1.100');
    assert.equal(l.heightAt(3, 1, 2).toFixed(3), '2.650');
  } finally {
    globalThis.fetch = realFetch;
  }
});
