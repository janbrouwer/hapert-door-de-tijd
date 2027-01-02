// Guards the rule that decides which images are published.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mayPublishImage } from '../../scripts/publish-rule.mjs';

test('every open license may be published', () => {
  for (const license of [
    'CC0-1.0',
    'public-domain',
    'CC-BY-3.0',
    'CC-BY-4.0',
    'CC-BY-SA-2.5',
    'CC-BY-SA-3.0',
    'CC-BY-SA-3.0-NL',
    'CC-BY-SA-4.0',
    'CC-BY-ND-4.0',
    'attribution',
  ]) {
    assert.equal(mayPublishImage({ license }), true, license);
  }
});

test('any other license may not', () => {
  assert.equal(mayPublishImage({ license: 'copyright' }), false);
  assert.equal(mayPublishImage({ license: 'unknown' }), false);
  assert.equal(mayPublishImage({ license: 'CC-BY-NC-4.0' }), false);
});

test('permission needs who and when', () => {
  assert.equal(mayPublishImage({ license: 'permission' }), false);
  assert.equal(mayPublishImage({ license: 'permission', permission: { from: 'x' } }), false);
  assert.equal(mayPublishImage({ license: 'permission', permission: { date: '2026-01-01' } }), false);
  assert.equal(mayPublishImage({ license: 'permission', permission: { from: 'x', date: '2026-01-01' } }), true);
  assert.equal(mayPublishImage({ license: 'copyright', permission: { from: 'x', date: '2026-01-01' } }), false);
});
