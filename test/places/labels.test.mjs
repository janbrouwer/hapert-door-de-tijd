// The labels above the map: they do not touch, and when room is tight the year gives way. With a fake document, because Node has none.
import assert from 'node:assert/strict';
import test from 'node:test';
import { makeLabels, labelHeight, stack } from '../../src/places/labels.js';

const footprints = (...labels) => { stack(labels); return labels.map((m) => m.bottomY); };

test('labels on the same spot stack up, a label beside them stays', () => {
  assert.deepEqual(footprints(
    { name: 'Ongeluk\n1922', x: 200, y: 300, muted: true }, { name: 'De Kuil', x: 200, y: 300, muted: false },
    { name: 'De Zwaan', x: 205, y: 290, muted: false }, { name: 'Molen', x: 600, y: 300, muted: false },
  ), [256, 300, 202, 300]);
});

test('the label pointing lowest on the screen stays at the bottom, also when it comes later in the list', () => {
  const a = { name: 'De Kuil', x: 200, y: 300, muted: false };
  assert.deepEqual(footprints(a, { name: 'De Zwaan', x: 200, y: 344, muted: false }), [300, 344]);
  assert.deepEqual(footprints(a, { name: 'De Zwaan', x: 200, y: 343, muted: false }), [299, 343]);
});

const element = () => ({ children: [], style: { setProperty() {} }, classList: { toggle() {} }, append(...k) { this.children.push(...k); }, insertBefore(k) { this.children.push(k); }, setAttribute() {}, remove() {} });
globalThis.document = { createElement: element };
globalThis.Text = class {}; globalThis.addEventListener = () => {};

test('a name with years only stays in place over a dot when the name alone does not fit lifted either', () => {
  const layer = element(); const labels = makeLabels(layer, { select() {}, pin: element });
  labels.set([{ id: 'h', name: 'Het huis', count: 1, point: {}, height: () => 0, whenText: () => 'from 1900' }]);
  const button = layer.children.at(-1);
  const dot = [[190, 270], [210, 270], [210, 290], [190, 290]]; // below the name: lift by 23 pixels
  const caption = (bottomEdge) => { labels.draw(() => [200, 300], 800, 600, [{ left: 0, right: 800, top: 0, bottom: bottomEdge }], [dot]); return [button.children[0].children[1].textContent, button.style.transform.includes('277.0px')]; };
  assert.deepEqual(caption(228), ['Het huis', true]); // only the name fits when lifted
  assert.deepEqual(caption(240), ['Het huis\nfrom 1900', false]); // nothing fits lifted: rather touch the dot
});

test('when a label moves up for a dot, the label above it moves too', () => {
  const layer = element(); const labels = makeLabels(layer, { select() {}, pin: element });
  labels.set(['Ongeluk', 'De Kuil'].map((name, i) => ({ id: name, name, count: 1, point: { y: 299 + i }, height: () => 0, whenText: () => '' })));
  labels.draw((point) => [200, point.y], 800, 600, [], [[[190, 270], [210, 270], [210, 290], [190, 290]]], false, true);
  const [upper, lower] = layer.children.slice(-2).map((button) => Number(button.style.transform.match(/, ([\d.]+)px/)[1]));
  assert.deepEqual([upper, lower], [233, 277]);
});

// places: [name, x, y, selected]. Gives per name where its bottom comes, or null when hidden.
const setAndDraw = (places, { covered = [], keepFree = [], tight = false, closest = true }) => {
  const layer = element(); const labels = makeLabels(layer, { select() {}, pin: element });
  labels.set(places.map(([name, x, y, active = false]) => ({ id: name, name, active, count: 1, point: [x, y], height: () => 0, whenText: () => '' })));
  labels.draw((point) => point, 800, 600, covered, keepFree, tight, closest);
  return layer.children.slice(-places.length).map((button) => (button.hidden ? null : Number(button.style.transform.match(/, ([\d.]+)px/)[1])));
};
const block = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

test('names that just fit side by side stay', () => {
  for (const closest of [false, true]) assert.deepEqual(setAndDraw([['De Kuil', 200, 300], ['De Hoek', 283, 300]], { closest }), [300, 300]);
});

test('the selected name stays visible and no name lies over another', () => {
  for (const tight of [false, true]) {
    const footprints = setAndDraw([['aa', 200, 300], ['bb', 200, 299], ['cc', 200, 298], ['Gekozen', 200, 297, true]], { covered: [{ left: 0, right: 800, top: 0, bottom: 110 }], keepFree: [block(190, 270, 210, 290)], tight });
    assert.notEqual(footprints[3], null);
    const heights = footprints.filter((v) => v !== null).sort((a, b) => a - b);
    for (let i = 1; i < heights.length; i++) assert.ok(heights[i] - heights[i - 1] >= 44, `${heights}`);
  }
  const [selected, other] = setAndDraw([['Gekozen', 200, 400, true], ['De Kuil', 200, 330]], { keepFree: [block(150, 280, 250, 390)] });
  assert.ok(Math.abs(selected - other) >= 44, `${selected} ${other}`);
});

// A house around [100, 200] with a sloped roof: 4 meters high on one side, 8 on the other
const sloped = ['roof', [[95, 195, 4], [105, 195, 4], [105, 205, 8], [95, 205, 8]]];
const wall = ['wall', [[95, 195, 0], [105, 195, 0], [105, 195, 4], [95, 195, 4]]];
const chimney = ['roofing-felt', [[120, 200, 14], [121, 200, 14], [121, 201, 14]]];
const heightAt = (faces, years, year = 1950) => labelHeight({ x: 100, y: 200, faces, years })(year);

test('the label points at the roof above the point, not at a higher chimney elsewhere', () => {
  assert.ok(Math.abs(heightAt([wall, sloped, chimney]) - 6) < 1e-9);
  assert.ok(Math.abs(labelHeight({ x: 100, y: 197.5, faces: [sloped] })(1950) - 5) < 1e-9);
});

test('a roof face from other years does not count', () => {
  const later = ['roofing-felt', [[95, 195, 10], [105, 195, 10], [105, 205, 10], [95, 205, 10]]];
  const years = [undefined, { from: 1969 }];
  assert.ok(Math.abs(heightAt([sloped, later], years, 1968) - 6) < 1e-9);
  assert.equal(heightAt([sloped, later], years, 1969), 10);
  assert.equal(heightAt([later, sloped], [{ to: 1949 }], 1949), 10);
  assert.ok(Math.abs(heightAt([later, sloped], [{ to: 1949 }], 1950) - 6) < 1e-9);
});

test('with nothing above the point, the roof edge nearest to it seen from above counts', () => {
  const low = ['roof', [[104, 190, 3], [110, 190, 4], [110, 210, 4], [104, 210, 3]]]; // 4 meters beside the point
  assert.equal(heightAt([chimney, low]), 3);
  // Halfway a sloped edge the height there counts, not that of a corner
  assert.ok(Math.abs(heightAt([chimney, ['roof', [[95, 204, 2], [105, 204, 6], [105, 214, 6]]]]) - 4) < 1e-9);
  assert.equal(heightAt([low, chimney], [{ from: 1969 }]), 14);
  // A hole in the roof, such as a courtyard, is no roof above the point: its edge does count
  const court = ['roof', [[90, 190, 3], [110, 190, 3], [110, 210, 3], [90, 210, 3]], [[99, 199, 3], [101, 199, 3], [101, 201, 3], [99, 201, 3]]];
  assert.equal(heightAt([court, chimney]), 3);
});

test('with only walls the highest point counts, and without faces the ground', () => {
  const higher = ['wall', [[120, 200, 0], [121, 200, 0], [121, 200, 9]]];
  assert.equal(heightAt([wall, higher]), 9);
  assert.equal(heightAt([wall, higher], [undefined, { from: 1969 }]), 4);
  assert.equal(labelHeight({ x: 100, y: 200 })(1950), 0);
});
