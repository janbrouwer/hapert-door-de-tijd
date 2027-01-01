// The pins above the map: they do not touch, and when room is tight the name gives way. With a fake document, because Node has none.
import assert from 'node:assert/strict';
import test from 'node:test';
import { ICONS } from '../../src/places/icons.js';
import { makeLabels, labelHeight, stack } from '../../src/places/labels.js';

const footprints = (...labels) => {
  stack(labels);
  return labels.map((m) => m.bottomY);
};

test('pins on the same spot stack up, a pin beside them stays', () => {
  assert.deepEqual(
    footprints(
      { x: 200, y: 300, d: 44, muted: true },
      { x: 200, y: 300, d: 44, muted: false },
      { x: 205, y: 290, d: 44, muted: false },
      { x: 260, y: 300, d: 44, muted: false },
    ),
    [246, 300, 192, 300],
  );
});

test('the pin pointing lowest on the screen stays at the bottom, also when it comes later in the list', () => {
  const a = { x: 200, y: 300, d: 32, muted: false };
  assert.deepEqual(footprints(a, { x: 200, y: 344, d: 32, muted: false }), [300, 344]);
  assert.deepEqual(footprints(a, { x: 200, y: 343, d: 32, muted: false }), [299, 343]);
});

const element = () => ({
  children: [],
  style: { setProperty() {} },
  classList: {
    toggle(name, on) {
      this[name] = on;
    },
  },
  append(...k) {
    this.children.push(...k);
  },
  insertBefore(k) {
    this.children.push(k);
  },
  setAttribute() {},
});
globalThis.document = { createElement: element };
globalThis.Image = class {};
globalThis.addEventListener = () => {};

// places: [name, x, y, extra]. Gives per place where the pin and the name stand.
const setAndDraw = (places, { width = 800, covered = [], keepFree = [], tight = false, closest = true } = {}) => {
  const layer = element();
  const labels = makeLabels(layer, { select() {} });
  labels.set(
    places.map(([name, x, y, extra]) => ({
      id: name,
      name,
      count: 1,
      point: [x, y],
      height: () => 0,
      whenText: () => '',
      ...extra,
    })),
  );
  labels.draw((point) => point, width, 600, covered, keepFree, tight, closest);
  return layer.children.slice(-places.length).map((button) => {
    const [disc, name, counter] = button.children;
    const [, bottom, lift] = button.hidden
      ? []
      : button.style.transform.match(/, ([\d.]+)px.* - ([\d.]+)px/).map(Number);
    return {
      bottom: bottom ?? null,
      lift,
      name: button.hidden || name.hidden ? null : name.textContent,
      left: !!button.classList.left,
      compact: !!button.classList.compact,
      disc,
      counter,
    };
  });
};
const block = (x0, y0, x1, y1) => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];

test('when a pin moves up for a dot, the pin above it moves too', () => {
  const [upper, lower] = setAndDraw(
    [
      ['Ongeluk', 200, 299],
      ['De Kuil', 200, 300],
    ],
    { keepFree: [block(190, 270, 210, 290)] },
  );
  assert.ok(lower.bottom < 300 && upper.bottom <= lower.bottom - 39, `${upper.bottom} ${lower.bottom}`);
});

test('a name that does not fit on the right stands left of the pin', () => {
  assert.equal(setAndDraw([['Hapertse molen', 200, 300]])[0].left, false);
  const [edge] = setAndDraw([['Hapertse molen', 780, 300]]);
  assert.deepEqual([edge.name, edge.left], ['Hapertse molen', true]);
});

test('when two names touch, the lower name disappears, not the pin', () => {
  for (const [ya, yb, names] of [
    [300, 310, ['aaaaaaaaaa', null]],
    [310, 300, [null, 'bbbbbbbbbb']],
  ]) {
    const result = setAndDraw(
      [
        ['aaaaaaaaaa', 100, ya],
        ['bbbbbbbbbb', 260, yb],
      ],
      { width: 330 },
    );
    assert.deepEqual(
      result.map((r) => r.name),
      names,
    );
    assert.ok(result.every((r) => r.bottom !== null));
  }
});

test('the selected name stands below the pin, above the point, and stays visible', () => {
  for (const tight of [false, true]) {
    const [selected] = setAndDraw([['Gekozen', 200, 300, { active: true }]], {
      covered: [{ left: 0, right: 800, top: 0, bottom: 110 }],
      keepFree: [block(190, 270, 210, 290)],
      tight,
    });
    assert.deepEqual([selected.name, selected.lift], ['Gekozen', 33]);
  }
});

test('a selected pin that fits beside a button only small is small and not gone', () => {
  const [selected] = setAndDraw([['Gekozen', 200, 300, { active: true }]], {
    covered: [{ left: 220, right: 800, top: 0, bottom: 600 }],
  });
  assert.deepEqual([selected.bottom, selected.compact, selected.name], [300, true, null]);
});

test('when the selected name does not fit with the years below it, only the name stands there', () => {
  const [selected] = setAndDraw([['Gekozen', 200, 300, { active: true, whenText: () => '1900-1950' }]], {
    covered: [{ left: 0, right: 800, top: 0, bottom: 200 }],
  });
  assert.deepEqual([selected.name, selected.lift, selected.compact], ['Gekozen', 33, false]);
});

test('a pin shows the photo, and without a photo a drawing', () => {
  const [photo, without] = setAndDraw([
    ['aa', 100, 300, { photo: './images/thumbnails/a.jpg' }],
    ['bb', 400, 300, { icon: 'mill' }],
  ]);
  assert.equal(photo.disc.style.backgroundImage, 'url("./images/thumbnails/a.jpg")');
  assert.ok(without.disc.innerHTML.includes(ICONS.mill) && !without.disc.style.backgroundImage);
});

test('when the photo does not load, the drawing comes back', () => {
  const Quiet = globalThis.Image;
  const pictures = [];
  globalThis.Image = class {
    constructor() {
      pictures.push(this);
    }
  };
  const layer = element();
  const labels = makeLabels(layer, { select() {} });
  labels.set([{ id: 'a', name: 'aa', count: 1, point: {}, height: () => 0, whenText: () => '', photo: './gone.jpg' }]);
  const draw = () => labels.draw(() => [200, 300], 800, 600, [], []);
  draw();
  pictures[0].onerror();
  draw();
  globalThis.Image = Quiet;
  assert.equal(layer.children.at(-1).classList['with-photo'], false);
});

test('a group shows the count and no name', () => {
  const result = setAndDraw(
    [
      ['aa', 200, 300],
      ['bb', 220, 300],
    ],
    { closest: false },
  );
  const group = result.find((r) => r.bottom !== null);
  assert.deepEqual(
    [group.counter.textContent, group.name, result.filter((r) => r.bottom === null).length],
    ['2', null, 1],
  );
});

// A house around [100, 200] with a sloped roof: 4 meters high on one side, 8 on the other
const sloped = [
  'roof',
  [
    [95, 195, 4],
    [105, 195, 4],
    [105, 205, 8],
    [95, 205, 8],
  ],
];
const wall = [
  'wall',
  [
    [95, 195, 0],
    [105, 195, 0],
    [105, 195, 4],
    [95, 195, 4],
  ],
];
const chimney = [
  'roofing-felt',
  [
    [120, 200, 14],
    [121, 200, 14],
    [121, 201, 14],
  ],
];
const heightAt = (faces, years, year = 1950) => labelHeight({ x: 100, y: 200, faces, years })(year);

test('the label points at the roof above the point, not at a higher chimney elsewhere', () => {
  assert.ok(Math.abs(heightAt([wall, sloped, chimney]) - 6) < 1e-9);
  assert.ok(Math.abs(labelHeight({ x: 100, y: 197.5, faces: [sloped] })(1950) - 5) < 1e-9);
});

test('a roof face from other years does not count', () => {
  const later = [
    'roofing-felt',
    [
      [95, 195, 10],
      [105, 195, 10],
      [105, 205, 10],
      [95, 205, 10],
    ],
  ];
  const years = [undefined, { from: 1969 }];
  assert.ok(Math.abs(heightAt([sloped, later], years, 1968) - 6) < 1e-9);
  assert.equal(heightAt([sloped, later], years, 1969), 10);
  assert.equal(heightAt([later, sloped], [{ to: 1949 }], 1949), 10);
  assert.ok(Math.abs(heightAt([later, sloped], [{ to: 1949 }], 1950) - 6) < 1e-9);
});

test('with nothing above the point, the roof edge nearest to it seen from above counts', () => {
  const low = [
    'roof',
    [
      [104, 190, 3],
      [110, 190, 4],
      [110, 210, 4],
      [104, 210, 3],
    ],
  ]; // 4 meters beside the point
  assert.equal(heightAt([chimney, low]), 3);
  // Halfway a sloped edge the height there counts, not that of a corner
  assert.ok(
    Math.abs(
      heightAt([
        chimney,
        [
          'roof',
          [
            [95, 204, 2],
            [105, 204, 6],
            [105, 214, 6],
          ],
        ],
      ]) - 4,
    ) < 1e-9,
  );
  assert.equal(heightAt([low, chimney], [{ from: 1969 }]), 14);
  // A hole in the roof, such as a courtyard, is no roof above the point: its edge does count
  const court = [
    'roof',
    [
      [90, 190, 3],
      [110, 190, 3],
      [110, 210, 3],
      [90, 210, 3],
    ],
    [
      [99, 199, 3],
      [101, 199, 3],
      [101, 201, 3],
      [99, 201, 3],
    ],
  ];
  assert.equal(heightAt([court, chimney]), 3);
});

test('with only walls the highest point counts, and without faces the ground', () => {
  const higher = [
    'wall',
    [
      [120, 200, 0],
      [121, 200, 0],
      [121, 200, 9],
    ],
  ];
  assert.equal(heightAt([wall, higher]), 9);
  assert.equal(heightAt([wall, higher], [undefined, { from: 1969 }]), 4);
  assert.equal(labelHeight({ x: 100, y: 200 })(1950), 0);
});
