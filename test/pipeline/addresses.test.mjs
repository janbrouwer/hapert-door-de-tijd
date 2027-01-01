// Checks the matching of BAG addresses to buildings, and the list of demolished buildings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fetchAll, matchAddresses } from '../../pipeline/addresses.mjs';

const square = (x, y, m = 10) => [
  [
    [x, y],
    [x + m, y],
    [x + m, y + m],
    [x, y + m],
    [x, y],
  ],
];
const building = (uuid, identificatie, status, x, count = 0) => ({
  id: uuid,
  properties: { identificatie, status, bouwjaar: 1970, documentdatum: '2022-01-24', aantal_verblijfsobjecten: count },
  geometry: { type: 'Polygon', coordinates: square(x, 10) },
});
const unit = (number, main, buildings, status = 'Verblijfsobject in gebruik') => ({
  id: number,
  properties: {
    identificatie: number,
    hoofdadres_identificatie: main,
    gebruiksdoel: 'woonfunctie',
    status,
    'pand.href': buildings.map((p) => `https://x/collections/pand/items/${p}`),
  },
});
const address = (number, unitNumber, huisnummer, extra = {}) => ({
  id: number,
  properties: {
    identificatie: number,
    adresseerbaar_object_identificatie: unitNumber,
    openbare_ruimte_naam: 'Markt',
    huisnummer,
    huisletter: null,
    toevoeging: null,
    postcode: null,
    woonplaats_naam: 'Hapert',
    status: 'Naamgeving uitgegeven',
    ...extra,
  },
});
const boundary = { type: 'MultiPolygon', coordinates: [square(0, 0, 100)] };

test('addresses per building, secondary addresses too; outside the boundary does not count', () => {
  const buildings = [
    building('a', 'A', 'Pand in gebruik', 10, 1),
    building('b', 'B', 'Pand in gebruik', 30),
    building('c', 'C', 'Pand in gebruik', 500, 1),
  ];
  const result = matchAddresses(
    buildings,
    [unit('v', 'n1', ['a', 'c'])],
    [
      address('n2', 'v', '10'),
      address('n1', 'v', '2', {
        huisletter: 'a',
        toevoeging: '1',
        postcode: '5527AA',
        status: 'Naamgeving ingetrokken',
      }),
    ],
    boundary,
    [0, 0],
  );
  assert.deepEqual(result.addresses, {
    A: [
      { address: 'Markt 2a-1', locality: 'Hapert', postcode: '5527AA', withdrawn: true },
      { address: 'Markt 10', locality: 'Hapert' },
    ],
  });
  assert.deepEqual(result.counts, {
    buildings: 2,
    withoutAddress: 1,
    oneAddress: 0,
    multipleAddresses: 1,
    demolished: 0,
  });
});

test('demolished building: outline in meters from the origin, document date stays a document date', () => {
  const result = matchAddresses([building('g', 'G', 'Pand gesloopt', 20)], [], [], boundary, [5, 5]);
  assert.deepEqual(result.demolished, [{ id: 'G', yearBuilt: 1970, documentDate: '2022-01-24', rings: square(15, 5) }]);
});

test('an incomplete answer stops', () => {
  assert.throws(() => matchAddresses([], [unit('v', 'n1', [])], [], boundary, [0, 0]), /main address/);
  assert.throws(
    () =>
      matchAddresses(
        [building('a', 'A', 'Pand in gebruik', 10, 2)],
        [unit('v', 'n1', ['a'])],
        [address('n1', 'v', '1')],
        boundary,
        [0, 0],
      ),
    /addressable units/,
  );
});

test('a building that never was does not count, and year of construction 9999 is unknown', () => {
  const never = [
    building('a', 'A', 'Niet gerealiseerd pand', 10),
    building('b', 'B', 'Pand ten onrechte opgevoerd', 30),
  ];
  const g = building('g', 'G', 'Pand gesloopt', 50);
  g.properties.bouwjaar = 9999;
  const result = matchAddresses([...never, g], [], [], boundary, [0, 0]);
  assert.equal(result.counts.buildings, 0);
  assert.equal(result.demolished[0].yearBuilt, null);
});

test('an address comes once per building, preferably the one in use; withdrawn stays as history', () => {
  const units = [
    unit('old', 'n1', ['a'], 'Verblijfsobject ingetrokken'),
    unit('current', 'n2', ['a'], 'Verbouwing verblijfsobject'),
    unit('gone', 'n3', ['a'], 'Verblijfsobject ingetrokken'),
  ];
  const result = matchAddresses(
    [building('a', 'A', 'Pand in gebruik', 10, 3)],
    units,
    [address('n1', 'old', '1'), address('n2', 'current', '1', { postcode: '5527AA' }), address('n3', 'gone', '3')],
    boundary,
    [0, 0],
  );
  assert.deepEqual(result.addresses.A, [
    { address: 'Markt 1', locality: 'Hapert', postcode: '5527AA' },
    { address: 'Markt 3', locality: 'Hapert', withdrawn: true },
  ]);
});

test('a planned or never realised address does not count, an unknown status stops', () => {
  const statuses = [
    'Verblijfsobject gevormd',
    'Niet gerealiseerd verblijfsobject',
    'Verblijfsobject ten onrechte opgevoerd',
  ];
  const result = matchAddresses(
    [building('a', 'A', 'Pand in gebruik', 10)],
    statuses.map((s, i) => unit(`v${i}`, `n${i}`, ['a'], s)),
    statuses.map((_, i) => address(`n${i}`, `v${i}`, `${i}`)),
    boundary,
    [0, 0],
  );
  assert.deepEqual(result.addresses, {});
  assert.equal(result.counts.withoutAddress, 1);
  assert.throws(
    () => matchAddresses([], [unit('v', 'n', [], 'Iets nieuws')], [address('n', 'v', '1')], boundary, [0, 0]),
    /Unknown status/,
  );
});

test('a demolished building with more than one outer ring stops', () => {
  const g = building('g', 'G', 'Pand gesloopt', 20);
  g.geometry = { type: 'MultiPolygon', coordinates: [square(20, 10), square(40, 10)] };
  assert.throws(() => matchAddresses([g], [], [], boundary, [0, 0]), /outer ring/);
});

test('saved pages of another area stop', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'bag-'));
  t.after(() => rmSync(dir, { recursive: true }));
  mkdirSync(join(dir, 'pand'));
  const page = {
    features: [{ properties: { identificatie: 'A' } }],
    links: [{ rel: 'self', href: 'https://x/items?bbox=1%2C2%2C3%2C4' }],
  };
  writeFileSync(join(dir, 'pand', '0000.json'), JSON.stringify(page));
  assert.equal((await fetchAll(dir, 'pand', [1, 2, 3, 4])).all.length, 1);
  await assert.rejects(fetchAll(dir, 'pand', [1, 2, 3, 5]), /another area/);
});
