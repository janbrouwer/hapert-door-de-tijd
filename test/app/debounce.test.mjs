// Checks that extents chosen in quick succession are not all loaded.
import test from 'node:test';
import assert from 'node:assert/strict';
import { debounce } from '../../src/app/debounce.js';

const clock = (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  return (ms) => t.mock.timers.tick(ms);
};

test('the first time at once, what follows quickly only when it rests, and then once', (t) => {
  const tick = clock(t);
  let times = 0;
  const run = debounce(() => times++, 150, 500);
  run();
  assert.equal(times, 1);
  for (let i = 0; i < 5; i++) {
    tick(30);
    run();
  }
  assert.equal(times, 1);
  tick(149);
  assert.equal(times, 1);
  tick(1);
  assert.equal(times, 2);
  tick(1000);
  assert.equal(times, 2);
  run();
  assert.equal(times, 3);
});

test('if it does not stop, then still every so often', (t) => {
  const tick = clock(t);
  let times = 0;
  const run = debounce(() => times++, 150, 500);
  for (let i = 0; i < 20; i++) {
    run();
    tick(50);
  }
  assert.ok(times >= 2 && times <= 3, `${times} times`);
});
