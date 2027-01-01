// Checks which aerial photo a year gets, how strong it lies on the terrain and what is asked of the service.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canCompareNow,
  covers,
  detailRequest,
  photoGrayness,
  photoLabel,
  photoMix,
  photoSize,
  photoUrl,
  photoYear,
  photoYearFor,
  reliefStrength,
  terrainStrength,
} from '../../src/landscape/aerial-photo.js';

test('a photo is never newer than the chosen year', () => {
  assert.equal(photoYear(2015), null);
  assert.equal(photoYear(2019), 2019);
  assert.equal(photoYear(2100), 2026);
});

test('the url asks for the right year and extent in RD', () => {
  const u = new URL(photoUrl([145000, 374000], 100, 200, 400, 2018)).searchParams;
  assert.equal(u.get('LAYERS'), '2018_ortho25');
  assert.equal(u.get('BBOX'), '145100,374200,145500,374600');
  assert.equal(new URL(photoUrl([0, 0], 0, 0, 100, 2023)).searchParams.get('LAYERS'), '2023_orthoHR');
});

test('the sharp photo follows what you see, and only if the cell photo is too coarse', () => {
  const box = [1000, 2000, 1200, 2180];
  const request = detailRequest(box, 0.12, 0.39, 2023);
  assert.ok(
    request.x <= 1000 && request.y <= 2000 && request.x + request.width >= 1200 && request.y + request.height >= 2180,
  );
  assert.equal(request.res, 0.12);
  assert.equal(detailRequest(box, 0.5, 0.39, 2023), null); // zoomed far out: the cell photo is sharp enough
  assert.equal(detailRequest(box, 0.05, 0.39, 2018).res, 0.25); // never ask for more pixels than exist
  assert.ok(detailRequest([0, 0, 400, 400], 0.05, 1, 2023).res <= 0.15); // then more than one request
  assert.ok(detailRequest([0, 0, 900, 900], 0.05, 1, 2023).res >= 900 / 3200); // but not without end
});

test('a small shift asks no new photo, zooming far in or another year does', () => {
  const box = [1000, 2000, 1200, 2180];
  const has = detailRequest(box, 0.1, 0.39, 2023);
  const near = box.map((v) => v + 10);
  assert.ok(covers(has, near, detailRequest(near, 0.1, 0.39, 2023)));
  const far = box.map((v) => v + 200);
  assert.ok(!covers(has, far, detailRequest(far, 0.1, 0.39, 2023)));
  assert.ok(!covers(has, box, detailRequest(box, 0.1, 0.39, 2024)));
  const close = [1080, 2070, 1120, 2100];
  assert.ok(!covers(detailRequest(box, 0.2, 0.39, 2023), close, detailRequest(close, 0.05, 0.39, 2023))); // became too coarse
  assert.ok(!covers(null, box, has));
});

test('before 2016 we show the photo of 2016, in a reconstruction no photo', () => {
  assert.equal(photoYearFor(2023, 1832), 2023);
  assert.equal(photoYearFor(1932, 1832), 2016);
  assert.equal(photoYearFor(1832, 1832), 2016);
  assert.equal(photoYearFor(1600, 1832), null);
});

test('the photo on the terrain fades from 2015 to nothing in 1990', () => {
  assert.equal(terrainStrength(2024), 1);
  assert.equal(terrainStrength(2015), 1);
  assert.equal(terrainStrength(2002.5), 0.5);
  assert.equal(terrainStrength(1990), 0);
  assert.equal(terrainStrength(1932), 0);
});

test('the photo turns gray gradually, twice as fast as it fades', () => {
  assert.deepEqual(
    [2024, 2015, 2012, 2008, 2002, 1960].map((year) => Math.round(photoGrayness(year) * 100)),
    [0, 0, 24, 56, 100, 100],
  );
});

test('a manual choice holds exactly in that year and fades over the same time further back', () => {
  const shown = (year, manual) => photoMix(year, 1832, 1, manual).shown;
  assert.deepEqual(
    [1960, 1950, 1930, 2000].map((year) => shown(year, 1960)),
    [1, 0.6, 0, 1],
  );
});

test('the relief on photo and old map fades from the year of the height survey to nothing in 1990', () => {
  assert.equal(reliefStrength(2026, 2024), 1);
  assert.equal(reliefStrength(2024, 2024), 1);
  assert.equal(reliefStrength(2007, 2024), 0.5);
  assert.equal(reliefStrength(1990, 2024), 0);
  assert.equal(reliefStrength(1960, 2024), 0);
});

test('the text at the source says what you see of the photo', () => {
  assert.equal(photoLabel(2019, 0.5, false), 'Luchtfoto 2019: Beeldmateriaal Nederland');
  assert.equal(photoLabel(2019, 0, true), 'Luchtfoto 2019: Beeldmateriaal Nederland');
  assert.equal(photoLabel(1950, 0.5, true), 'Luchtfoto 2016, niet uit 1950 (Beeldmateriaal Nederland)');
  assert.equal(photoLabel(1950, 0, true), 'Daken: luchtfoto 2016 (Beeldmateriaal Nederland)');
  assert.equal(photoLabel(1950, 0, false), '');
});

test('the slider shows what you see on the terrain, the roofs follow the wish', () => {
  assert.deepEqual(photoMix(2019, 1832, 0.5, null), { shown: 0.5, roofs: 0.5 });
  assert.deepEqual(photoMix(1960, 1832, 1, null), { shown: 0, roofs: 1 }); // by itself to the map, the photo stays on the roofs
  assert.deepEqual(photoMix(2002.5, 1832, 0.5, null), { shown: 0.25, roofs: 0.5 });
  assert.deepEqual(photoMix(1960, 1832, 0.5, 1960), { shown: 0.5, roofs: 0.5 }); // a manual choice holds exactly
  assert.deepEqual(photoMix(1600, 1832, 1, 1960), { shown: 0, roofs: 0 }); // reconstruction
});

test('the Now tab is only there in a year with an old map, before the first aerial photo', () => {
  assert.equal(canCompareNow(1831, 1832), false); // reconstruction
  assert.equal(canCompareNow(1832, 1832), true);
  assert.equal(canCompareNow(2015, 1832), true);
  assert.equal(canCompareNow(2016, 1832), false);
});

test('the size of the cell photo follows how large the cell is on screen, in real pixels', () => {
  // 400 m with the margin is 450 m
  assert.equal(photoSize(400, 450 / 100), 256);
  assert.equal(photoSize(400, 450 / 320), 256); // stretching by a quarter does not show
  assert.equal(photoSize(400, 450 / 321), 512);
  assert.equal(photoSize(400, 450 / 640), 512);
  assert.equal(photoSize(400, 450 / 641), 1024);
  assert.equal(photoSize(400, 0.01), 1024); // a cell never gives more than 1024, the sharp photo is for that
});
