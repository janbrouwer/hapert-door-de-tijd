// The link in the address: there and back the same, and nonsense does nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readLink, makeLink } from '../../src/app/share-link.js';

test('a full state is the same there and back', () => {
  const state = {
    year: 1960,
    x: 146012.3,
    y: 375310.8,
    width: 620,
    bearing: 29.8,
    pitch: 54.5,
    tiles: '4_145600_374400',
    view: 'period',
    photo: 40,
    manual: 1960,
    now: 42.5,
    height: 8,
    parcels: 1,
    trees: 0,
    place: 'kasteeltje-hapert',
    story: 'kasteeltje-hapert:3',
    parcel: 'Bladel H 1',
    evidence: 0,
  };
  assert.deepEqual(readLink(makeLink(state)), state);
});

test('a year far before now and a negative turn stay right', () => {
  assert.deepEqual(readLink(makeLink({ year: -800000, bearing: -30 })), { year: -800000, bearing: 330 });
});

test('a year with an aerial photo is no own choice of the mix', () => {
  assert.deepEqual(readLink('?manual=2016'), {});
});

test('nonsense from the address does not count', () => {
  assert.deepEqual(readLink('?year=&tiles=4_a_1&x=abc&y=Infinity&height=99&evidence=7&photo=-5&now=101&trees=1'), {});
});

test('unknown parameters are ignored', () => {
  assert.deepEqual(readLink('?jaar=1900&building=x&foo=1'), {});
});
