// The viewpoint of a photo: the frame on screen, the date and the check.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { parse } from 'yaml';
import {
  axes,
  firstYear,
  checkViewpoint,
  photoRect,
  groupDots,
  canStand,
  monthText,
  liftClear,
  fan,
  viewArea,
} from '../../src/photos/photo-pose.js';
import { gatePosts } from '../../src/landscape/gate-posts.js';
import { readPlace } from '../landscape/model-helpers.mjs';

const read = (path) => parse(readFileSync(new URL(`../../data/${path}`, import.meta.url), 'utf8'));
const source = read('sources/rce-molen-1970.yaml');
const s = source.viewpoint;

test('the photo fits whole in the free space, in the middle', () => {
  assert.deepEqual(photoRect([200, 100], { left: 0, top: 50, right: 400, bottom: 450 }), {
    x: 0,
    y: 150,
    width: 400,
    height: 200,
    scale: 2,
  });
});

test('the year slider starts at the construction of the place, and at least 50 years back', () => {
  const startFor = (facesOf, photo) => firstYear([facesOf, facesOf], photo, 1832, 2026);
  assert.deepEqual(
    [1901, 1892, 1854, -Infinity, 2026].map((facesOf) => startFor(facesOf, 2026)),
    [1901, 1892, 1854, 1832, 1976],
  );
  assert.equal(startFor(1901, 1890), 1890); // not after the year of the photo
  assert.equal(startFor(1700, 1800), 1832); // and never before the cadastre
});

test('"Ga hier staan" is only possible with a viewpoint and a year or estimated year', () => {
  assert.deepEqual(
    [
      { viewpoint: {}, year: 1916 },
      { viewpoint: {}, yearEstimate: { year: 1945 } },
      { viewpoint: {} },
      { year: 1916 },
      undefined,
    ].map(canStand),
    [true, true, false, false, false],
  );
});

test('the month is shown if it is known', () => {
  assert.equal(monthText('1970-06'), 'Juni 1970');
  assert.equal(monthText(1970), '1970');
});

test('every mistake in a viewpoint is reported once', () => {
  const withField = (field, value) => ({ ...source, viewpoint: { ...s, [field]: value } });
  const faults = [
    { ...source, kind: 'map' },
    { ...source, year: { earliest: 1969, latest: 1970 } },
    { ...source, viewpoint: 'there' },
    withField('eyeHeight', undefined),
    withField('height', 2),
    withField('rd', [1, 2]),
    withField('certainty', 'fixed'),
    ...['eyeHeight', 'pitch', 'roll', 'bearing', 'margin', 'focalLength'].map((v) => withField(v, 'much')),
    ...['size', 'center'].flatMap((v) => [withField(v, [3106]), withField(v, [3106, -1])]),
  ];
  for (const b of faults) assert.equal(checkViewpoint(b).length, 1, JSON.stringify(b));
});

test('a viewpoint may be without a year, and may have evidence', () => {
  assert.deepEqual(checkViewpoint({ ...source, year: undefined }), []);
  assert.deepEqual(checkViewpoint({ ...source, image: undefined }), []); // the photo itself may be at its source only
  assert.deepEqual(checkViewpoint({ ...source, viewpoint: { ...s, evidence: {} } }), []);
});

test('a viewpoint without "shows.what" gives no dot, so the data check reports that', () => {
  for (const shows of [undefined, [], [{ text: 't', certainty: 'certain' }]])
    assert.equal(checkViewpoint({ ...source, shows }).length, 1, JSON.stringify(shows));
});

const distance = ([x, y]) => Math.hypot(x, y);

test('the cone points in the viewing direction, is 44 degrees wide and lies flat on the ground', () => {
  // Straight from above, north up, 2 pixels per meter: to the east
  const above = fan([2, 0], [0, -2], 90);
  assert.deepEqual(above[0], [0, 0]);
  for (const p of above.slice(1)) assert.ok(Math.abs(distance(p) - 52) < 1e-9);
  const angles = above.slice(1).map(([x, y]) => (Math.atan2(y, x) * 180) / Math.PI);
  assert.ok(Math.abs(Math.min(...angles) + 22) < 1e-9 && Math.abs(Math.max(...angles) - 22) < 1e-9);
  // At an angle, north and south half as high: sideways 52 pixels, forward half of that
  const sideways = fan([3, 0], [0, -1.5], 90);
  const forward = fan([3, 0], [0, -1.5], 0);
  assert.ok(Math.abs(Math.max(...sideways.map(([x]) => x)) - 52) < 1e-9);
  assert.ok(Math.abs(Math.min(...forward.map(([, y]) => y)) + 26) < 1e-9);
  // A rotated map rotates the cone along, and the length stays
  const turned = fan([0, 2], [2, 0], 90);
  assert.ok(turned.slice(1).every(([, y]) => y > 0));
  assert.ok(Math.abs(Math.max(...turned.map(distance)) - 52) < 1e-9);
});

test('dots closer than 48 pixels become one, beyond that they do not', () => {
  assert.deepEqual(
    groupDots([
      [0, 0],
      [48, 0],
    ]).map((g) => g.members),
    [[0], [1]],
  );
  assert.deepEqual(
    groupDots([
      [0, 0],
      [47, 0],
    ]),
    [{ x: 23.5, y: 0, members: [0, 1] }],
  );
  // After merging nothing may lie within 48 pixels any more
  const groups = groupDots([
    [0, 0],
    [30, 0],
    [58, 0],
    [300, 0],
  ]);
  assert.deepEqual(
    groups.map((g) => g.members.sort()),
    [[0, 1, 2], [3]],
  );
});

test('a name goes up until it is 8 pixels clear of dot and cone', () => {
  const box = { left: 0, right: 100, top: 100, bottom: 130 };
  const block = (x0, y0, x1, y1) => [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];
  assert.equal(liftClear(box, []), 0);
  assert.equal(liftClear(box, [block(120, 100, 140, 130)]), 0); // beside it
  assert.equal(liftClear(box, [block(40, 138, 60, 160)]), 0); // exactly 8 pixels below it
  assert.equal(liftClear(box, [block(40, 120, 60, 150)]), 18);
  assert.equal(liftClear(box, [block(40, 120, 60, 150), block(40, 80, 60, 90)]), 58); // above the first one lies another
  // A slanted cone only counts below the name, not with its whole rectangle
  assert.ok(
    Math.abs(
      liftClear(box, [
        [
          [105, 130],
          [200, 100],
          [200, 130],
        ],
      ]) -
        (8 + (3 * 30) / 95),
    ) < 1e-9,
  );
});

test('if clear does not work within the limit, then the height with the least overlap', () => {
  const box = { left: 0, right: 100, top: 100, bottom: 130 };
  const block = (y0, y1) => [
    [40, y0],
    [60, y0],
    [60, y1],
    [40, y1],
  ];
  assert.equal(liftClear(box, [block(130, 150)], 45), 8);
  // There is something below and above: clear would be 68 up. All the way at 45 the name lies over the upper block
  const lift = liftClear(box, [block(120, 150), block(70, 90)], 45);
  assert.equal(lift, 2); // so far that it touches the lower block less, without running into the upper one
});

test('the view area has the real angle of the photo and reaches to 1.35 times the subject', () => {
  const { left, right, length, points } = viewArea(s, [0, 0], [0, -100]);
  assert.equal(Math.round(((left + right) * 180) / Math.PI), 40);
  assert.equal(length, 135);
  assert.deepEqual(points[0], [0, 0]);
  const bearingOf = ([x, y]) => ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360;
  assert.ok(Math.abs(bearingOf(points[1]) - (s.bearing - (left * 180) / Math.PI)) < 1e-9);
  assert.ok(Math.abs(bearingOf(points.at(-1)) - (s.bearing + (right * 180) / Math.PI)) < 1e-9);
  for (const [x, y] of points.slice(1)) assert.ok(Math.abs(Math.hypot(x, y) - 135) < 1e-9);
});

/** How many pixels the nearest of `points` (RD and m NAP) lies from [u, v] on the photo. */
function besidePhoto(p, points, [u, v]) {
  const { right, down, forward } = axes(p);
  return Math.min(
    ...points.map((point) => {
      const d = [point[0] - p.rd[0], point[1] - p.rd[1], point[2] - p.eyeHeight];
      const lift = (axis) => d.reduce((sum, x, i) => sum + x * axis[i], 0);
      return Math.hypot(
        ...[right, down].map((axis, i) => p.center[i] + (p.focalLength * lift(axis)) / lift(forward) - [u, v][i]),
      );
    }),
  );
}
/** The corner points of the posts of a gate. ground: in m NAP. */
function gateCorners(id, ground) {
  const {
    location: {
      rd: [x, y],
    },
    shape,
  } = readPlace(id);
  return gatePosts(x, y, shape).faces.flatMap(([, ring]) => ring.map(([a, b, z]) => [a, b, z + ground]));
}

test('the new entrance gate and the houses behind it lie in the 3D model at the same place as on the photo', () => {
  const posts = gateCorners('toegangspoort-nieuw', 28.5);
  const roofs = [
    [146036.14, 375632.39, 32.42],
    [146019.52, 375600.82, 33.57],
    [146000.37, 375587.89, 36.53],
  ]; // corners from 3DBAG
  const onPhoto = [
    [posts, [602, 1386]],
    [posts, [1621, 1425]],
    [posts, [622, 799]],
    [posts, [1620, 817]], // foot and capping plate of every post
    [[roofs[0]], [358, 629]],
    [[roofs[1]], [446, 667]],
    [[roofs[2]], [669, 639]],
  ];
  const { viewpoint } = read('sources/foto-nieuwe-toegangspoort.yaml');
  for (const [points, spot] of onPhoto)
    assert.ok(besidePhoto(viewpoint, points, spot) < 15, `the 3D model lies too far from ${spot} on the photo`);
});

test('the old entrance gate lies in the 3D model at the same place as on the postcard and the photo from 1962', () => {
  const posts = gateCorners('toegangspoort-oud', 28.62);
  const onPhoto = {
    'foto-oprijlaan-oude-poort': [
      [192, 239],
      [305, 239],
    ],
    'foto-oude-poort-rhce-147186': [
      [108, 187],
      [212, 141],
    ],
  }; // outer corners of the posts
  for (const [id, spots] of Object.entries(onPhoto)) {
    const { viewpoint } = read(`sources/${id}.yaml`);
    for (const spot of spots)
      assert.ok(besidePhoto(viewpoint, posts, spot) < 5, `the 3D model lies too far from ${spot} on ${id}`);
  }
});

// Photos under a 3D model without a viewpoint of their own, with the reason
const WITHOUT_VIEWPOINT = {
  'commons-sint-severinuskerk-hapert':
    'the camera was only computed back to measure the church; trees hide much and the estimate is too coarse for "Ga hier staan"',
  'breda-bba07037': 'we suspect where this tram derailed, but there is no measured point on the photo',
  'foto-oude-poort-rhce-147192': 'the same shot as foto-oprijlaan-oude-poort',
  'foto-kasteeltje-rhce-147185':
    'only used to recognise and check the walls on the courtyard, the viewpoint was not computed precisely',
  'rce-101-629': 'the bearing was computed, but the distance of the photographer may be off by about 17 meters',
  'hm-693612': 'the bearing was computed, but the distance of the photographer may be off by about 18 meters',
  'hm-366860': 'the spot is not certain: a corner we kept apart as a check comes out 10 pixels beside the right spot',
  'foto-claassen-garage-zwartwit':
    'at the computed spot a house from 1958 stands in front of the factory, while the factory is clearly seen on the photo',
  'rhc-eindhoven-147072': 'no viewpoint was measured',
  'straatbeeld-marnixschool-2010-10': 'only used for the colour of the walls, nothing was measured on it',
};

test('every photo a 3D model was made with has a viewpoint', () => {
  const models = readdirSync(new URL('../../data/places/', import.meta.url))
    .map((name) => readPlace(name.replace('.yaml', '')))
    .filter((o) => o.shape?.model);
  const ids = new Set(models.flatMap((o) => Object.values(o.shape.parts).flatMap((d) => d.source)));
  const without = [...ids].filter((id) => {
    const b = read(`sources/${id}.yaml`);
    return b.kind === 'photo' && !b.viewpoint;
  });
  assert.ok(ids.size > 5);
  assert.deepEqual(without.sort(), Object.keys(WITHOUT_VIEWPOINT).sort());
});
