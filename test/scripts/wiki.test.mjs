// Guards the wiki pages: provenance on every page, a photo without image as a link, safe text and paths.
// Limit 550 lines: one wiki, its page tests share the fixture data and the helpers that build it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'yaml';
import { measure, whenText } from '../../scripts/wiki/page.js';
import { publicData } from '../fixtures/graph-data.mjs';

// The graph fixture as the data script writes it: rights in words, and a photo without image
const closedPhoto = publicData.sources['gesloten-foto'];
const wikiData = {
  ...publicData,
  sources: {
    ...publicData.sources,
    'voorbeeld-kaart': {
      ...publicData.sources['voorbeeld-kaart'],
      rights: 'Vrij te gebruiken (CC0 1.0)',
      licenseUrl: 'https://example.org/cc0',
      url: 'https://example.org/kaart',
    },
    'voorbeeld-boek': { ...publicData.sources['voorbeeld-boek'], rights: 'Auteursrechtelijk beschermd' },
    'gesloten-foto': {
      ...closedPhoto,
      year: '1962-09',
      publisher: 'Voorbeeldarchief',
      url: 'https://example.org/foto',
      rights: 'Auteursrechtelijk beschermd',
    },
  },
};

function run(t, data) {
  const root = mkdtempSync(join(tmpdir(), 'wiki-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'public'));
  writeFileSync(join(root, 'public/data.json'), JSON.stringify(data));
  const script = (name) =>
    spawnSync(process.execPath, [join(import.meta.dirname, '../../scripts', name), root], { encoding: 'utf8' });
  assert.equal(script('graph.mjs').status, 0);
  return { root, ...script('wiki.mjs') };
}

/** Every file of the wiki by its path. */
function filesOf({ root, status, stderr }) {
  assert.equal(status, 0, stderr);
  const wiki = join(root, 'public/wiki');
  const files = readdirSync(wiki, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
  const pages = Object.fromEntries(
    files.sort().map((file) => [file.slice(wiki.length + 1), readFileSync(file, 'utf8')]),
  );
  assert.ok(pages['index.html'], 'no pages written');
  return pages;
}

/** The content of one section of a page, empty when the page does not have it. */
const sectionOf = (page, title) => page.split(`<h2>${title}</h2>`)[1]?.split('</section>')[0] ?? '';

const withPlaces = (...places) => ({
  ...wikiData,
  places: [...wikiData.places, ...places.map((p) => ({ name: 'Voorbeeld', kind: 'building', ...p }))],
});
const claim = (fields) => ({
  about: 'start',
  text: 'Een voorbeeld.',
  source: 'voorbeeld-boek',
  certainty: 'probable',
  ...fields,
});

test('a place page lists every claim with its source link and certainty', (t) => {
  const page = filesOf(run(t, wikiData))['plekken/voorbeeld-huis/index.html'];
  const claims = page
    .split('<article class="claim"')
    .slice(1)
    .map((part) => part.split('</article>')[0]);
  const expected = [
    ['Het huis staat op de kaart.', 'Zekerheid: zeker', ['voorbeeld-kaart', 'voorbeeld-boek']],
    ['Het huis is gesloopt.', 'Zekerheid: waarschijnlijk', ['voorbeeld-boek']],
    ['Het huis had een moestuin.', 'Zekerheid: mogelijk', ['voorbeeld-boek']],
  ];
  assert.equal(claims.length, expected.length);
  expected.forEach(([text, certainty, sources], i) => {
    assert.ok(claims[i].includes(text) && claims[i].includes(certainty), claims[i]);
    assert.deepEqual(
      [...claims[i].matchAll(/bronnen\/([^/]+)\//g)].map(([, id]) => id),
      sources,
    );
  });
});

test('a photo without image is a source card with the link and the sentence', (t) => {
  const files = filesOf(run(t, wikiData));
  const card = files['plekken/voorbeeld-huis/index.html'].match(/<div class="source-card">.*?<\/div>/s)[0];
  for (const part of [
    'Gesloten voorbeeldfoto',
    'september 1962',
    'Voorbeeldarchief',
    'Deze foto staat niet op deze site.',
    'Bekijk de foto bij de bron',
    'https://example.org/foto',
  ])
    assert.ok(card.includes(part), part);
  const own = files['bronnen/gesloten-foto/index.html'];
  assert.ok(!own.includes('<img'));
  assert.ok(own.includes('Deze foto staat niet op deze site.') && own.includes('>Bekijk de foto bij de bron<'));
  assert.ok(files['plekken/voorbeeld-huis/index.html'].includes('../../../images/voorbeeld-foto.jpg'));
});

test('a link to a page that several sources share does not promise the photo', (t) => {
  const files = filesOf(
    run(t, {
      ...wikiData,
      sources: { ...wikiData.sources, 'gesloten-foto': { ...wikiData.sources['gesloten-foto'], sharedUrl: true } },
    }),
  );
  for (const path of ['plekken/voorbeeld-huis/index.html', 'bronnen/gesloten-foto/index.html']) {
    assert.ok(files[path].includes('href="https://example.org/foto">Naar de website van de bron<'), path);
    assert.ok(!files[path].includes('Bekijk de foto bij de bron'), path);
  }
});

test('search engines leave the wiki alone, like the viewer', (t) => {
  const line = '<meta name="robots" content="noindex">';
  assert.ok(readFileSync(join(import.meta.dirname, '../../index.html'), 'utf8').includes(line));
  for (const [path, text] of Object.entries(filesOf(run(t, wikiData))))
    if (path.endsWith('.html')) assert.ok(text.includes(line), path);
});

test('the wiki pages have the icon of the viewer', (t) => {
  const [line] = readFileSync(join(import.meta.dirname, '../../index.html'), 'utf8').match(/<link rel="icon"[^>]*>/);
  for (const [path, text] of Object.entries(filesOf(run(t, wikiData))))
    if (path.endsWith('.html')) assert.ok(text.includes(line), path);
});

test('text is escaped', (t) => {
  const title = 'Een <b>vet</b> "boek"';
  const files = filesOf(
    run(t, {
      ...wikiData,
      sources: { ...wikiData.sources, 'voorbeeld-boek': { ...wikiData.sources['voorbeeld-boek'], title } },
    }),
  );
  assert.ok(files['bronnen/voorbeeld-boek/index.html'].includes('Een &lt;b&gt;vet&lt;/b&gt; &quot;boek&quot;'));
  for (const [path, text] of Object.entries(files)) assert.ok(!text.includes('<b>'), path);
});

test('a source page shows its rights and a link to the original, a source without url has no link', (t) => {
  const files = filesOf(run(t, wikiData));
  assert.ok(files['bronnen/voorbeeld-kaart/index.html'].includes('Vrij te gebruiken (CC0 1.0)'));
  assert.ok(files['bronnen/voorbeeld-kaart/index.html'].includes('href="https://example.org/kaart"'));
  assert.ok(files['bronnen/voorbeeld-kaart/index.html'].includes('>Bekijk bij de bron<')); // a map is not a photo
  const without = files['bronnen/voorbeeld-boek/index.html'];
  assert.ok(without.includes('Auteursrechtelijk beschermd'));
  assert.ok(!without.includes('Bekijk bij de bron') && !/href="(http|undefined|")/.test(without));
});

test('an id with a slash or dots is refused', (t) => {
  for (const [id, data] of [
    ['../buiten', withPlaces({ id: '../buiten', claims: [] })],
    ['..', { ...wikiData, sources: { ...wikiData.sources, '..': wikiData.sources['voorbeeld-boek'] } }],
  ]) {
    const result = run(t, data);
    assert.equal(result.status, 1);
    assert.ok(result.stderr.includes(`"${id}"`), result.stderr);
    assert.ok(!existsSync(join(result.root, 'public/wiki')));
  }
});

test('a story of a place shows the claim with a heading in that year', (t) => {
  const places = wikiData.places.map((p) =>
    p.id === 'voorbeeld-molen'
      ? {
          ...p,
          claims: [
            ...p.claims,
            {
              about: 'start',
              when: { earliest: 900, latest: 1000 },
              heading: 'Eerste molen',
              text: 'Hier stond al een molen.',
              source: 'voorbeeld-kaart',
              certainty: 'possible',
            },
          ],
        }
      : p,
  );
  const stories = [
    { year: 1000, title: 'Molentijd', place: 'voorbeeld-molen', landscape: 'fields', source: 'voorbeeld-kaart' },
  ];
  const page = filesOf(run(t, { ...wikiData, places, stories }))['verhalen/1000/index.html'];
  assert.ok(page.includes('Hier stond al een molen.') && !page.includes('Hier werd graan gemalen.'));
  assert.ok(page.includes('../../../?place=voorbeeld-molen&amp;year=1000'));
});

test('a date reads as the source gives it', () => {
  const cases = [
    [{ when: 1900, date: '1900-05-31' }, '31 mei 1900'],
    [{ when: 1925, circa: true }, 'rond 1925'],
    [{ when: { earliest: null, latest: 1956 }, about: 'start' }, 'uiterlijk 1956'],
    [{ when: { earliest: 1956 }, about: 'end' }, '1956 of later'],
    [{ when: { earliest: 1956 }, about: 'use' }, 'vanaf 1956'],
    [{ when: { earliest: 1854, latest: 1857 }, about: 'start' }, 'tussen 1854 en 1857'],
    [{ when: { earliest: 1896, latest: 1897 }, about: 'start' }, 'in 1896 of 1897'],
    [{ when: { earliest: 1857, latest: 1865 }, about: 'use' }, '1857 tot 1865'],
    [{ when: { earliest: 1896, latest: 1897 }, about: 'construction' }, '1896 tot 1897'],
    [{ when: -1510 }, 'circa 1510 v.Chr.'],
    [{ when: -800000 }, 'circa 800.000 jaar geleden'],
    [{ when: 150 }, 'circa 150 n.Chr.'],
    [{ when: { earliest: null, latest: null }, about: 'start' }, ''],
    [{}, ''],
  ];
  for (const [value, text] of cases) assert.equal(whenText(value), text);
});

test('a building year is an estimate when the strongest claim says around', (t) => {
  const start = { earliest: 1850, latest: 1850, certainty: 2, contradiction: false };
  const files = filesOf(
    run(
      t,
      withPlaces(
        {
          id: 'rond',
          start,
          claims: [claim({ when: 1850, circa: true }), claim({ when: 1850, certainty: 'possible' })],
        },
        {
          id: 'precies',
          start,
          claims: [claim({ when: 1850 }), claim({ when: 1850, circa: true, certainty: 'possible' })],
        },
      ),
    ),
  );
  assert.ok(files['plekken/rond/index.html'].includes('<dt>Gebouwd</dt><dd>rond 1850</dd>'));
  assert.ok(files['plekken/precies/index.html'].includes('<dt>Gebouwd</dt><dd>1850</dd>'));
});

test('a contradiction names what the sources disagree about', (t) => {
  const contradiction = { earliest: 1850, latest: 1850, certainty: 2, contradiction: true };
  const files = filesOf(
    run(
      t,
      withPlaces(
        {
          id: 'bouw',
          start: contradiction,
          claims: [claim({ when: 1850 }), claim({ when: 1860, certainty: 'possible' })],
        },
        {
          id: 'sloop',
          end: contradiction,
          claims: [claim({ about: 'end', when: 1850 }), claim({ about: 'end', when: 1860, certainty: 'possible' })],
        },
        {
          id: 'dag',
          start: contradiction,
          claims: [claim({ when: 1850, date: '1850-06-01' }), claim({ when: 1850, date: '1850-06-08' })],
        },
        {
          id: 'lijn',
          kind: 'line',
          start: contradiction,
          claims: [claim({ when: 1850, date: '1850-06-01' }), claim({ when: 1850, date: '1850-06-08' })],
        },
      ),
    ),
  );
  const sentences = (id) => files[`plekken/${id}/index.html`].match(/De bronnen [^<]*/g);
  assert.deepEqual(sentences('bouw'), ['De bronnen zijn het niet eens over het bouwjaar.']);
  assert.deepEqual(sentences('sloop'), ['De bronnen zijn het niet eens over het jaar van de sloop.']);
  assert.deepEqual(sentences('lijn'), [
    'De bronnen zijn het niet eens over de precieze dag in 1850 waarop dit in gebruik kwam.',
  ]);
  assert.deepEqual(sentences('dag'), ['De bronnen noemen verschillende datums in 1850 voor de bouw.']);
});

test('a source page explains an estimated year', (t) => {
  const { year, ...photo } = wikiData.sources['voorbeeld-foto'];
  const yearEstimate = { year: 1916, earliest: 1897, latest: 1935, text: 'De tram rijdt er al.' };
  const page = filesOf(
    run(t, { ...wikiData, sources: { ...wikiData.sources, 'voorbeeld-foto': { ...photo, yearEstimate } } }),
  )['bronnen/voorbeeld-foto/index.html'];
  assert.ok(
    page.includes('We schatten dat de foto van rond 1916 is, ergens tussen 1897 en 1935. De tram rijdt er al.'),
  );
});

test('related places link to each other under Zie ook only', (t) => {
  const files = filesOf(run(t, wikiData));
  for (const [id, other] of [
    ['voorbeeld-huis', 'voorbeeld-molen'],
    ['voorbeeld-molen', 'voorbeeld-huis'],
  ]) {
    const page = files[`plekken/${id}/index.html`];
    assert.ok(sectionOf(page, 'Zie ook').includes(`plekken/${other}/`), id);
    assert.ok(!sectionOf(page, 'Wordt genoemd bij').includes(`plekken/${other}/`), id);
  }
});

test('a source links back to every page that uses it', (t) => {
  const extra = (id) => ({ [id]: { ...wikiData.sources['voorbeeld-kaart'], title: id } });
  const data = withPlaces({
    id: 'gebruiker',
    photo: 'bron-plekfoto',
    claims: [claim({ photo: 'bron-foto' })],
    shape: { parts: { roof: { text: 'Een dak', source: 'bron-dak', certainty: 'probable' } } },
  });
  const [first, ...others] = wikiData.sources['voorbeeld-foto'].shows;
  const sources = {
    ...wikiData.sources,
    ...extra('bron-plekfoto'),
    ...extra('bron-foto'),
    ...extra('bron-dak'),
    ...extra('bron-toont'),
    'voorbeeld-foto': { ...wikiData.sources['voorbeeld-foto'], shows: [{ ...first, source: 'bron-toont' }, ...others] },
  };
  const files = filesOf(run(t, { ...data, sources }));
  for (const [id, target] of [
    ['bron-plekfoto', 'plekken/gebruiker/'],
    ['bron-foto', 'plekken/gebruiker/'],
    ['bron-dak', 'plekken/gebruiker/'],
    ['bron-toont', 'bronnen/voorbeeld-foto/'],
  ]) {
    assert.ok(sectionOf(files[`bronnen/${id}/index.html`], 'Wordt genoemd bij').includes(target), id);
  }
});

test('the map opens in a year in which the place is there', (t) => {
  const files = filesOf(
    run(
      t,
      withPlaces(
        {
          id: 'periode',
          start: { earliest: 1854, latest: 1857 },
          claims: [claim({ when: { earliest: 1854, latest: 1857 } })],
        },
        { id: 'oud', start: { earliest: 1700, latest: 1700 }, claims: [claim({ when: 1700 })] },
      ),
    ),
  );
  assert.ok(files['plekken/periode/index.html'].includes('?place=periode&amp;year=1857"'));
  assert.ok(files['plekken/oud/index.html'].includes('?place=oud&amp;year=1832"'));
});

test('a license that the attribution already names is printed once, with its link', (t) => {
  const photo = {
    ...wikiData.sources['voorbeeld-foto'],
    attribution: 'Voorbeeldmaker, CC BY 4.0',
    rights: 'CC BY 4.0',
    licenseUrl: 'https://example.org/by',
  };
  const files = filesOf(run(t, { ...wikiData, sources: { ...wikiData.sources, 'voorbeeld-foto': photo } }));
  assert.ok(
    files['plekken/voorbeeld-huis/index.html'].includes(
      '<p>Voorbeeldmaker, <a href="https://example.org/by">CC BY 4.0</a></p>',
    ),
  );
  assert.ok(files['bronnen/index.html'].includes('<p>Voorbeeldmaker, CC BY 4.0</p>'));
  assert.ok(files['bronnen/index.html'].includes('<p>Voorbeeldarchief. Vrij te gebruiken (CC0 1.0)</p>'));
  const short = { ...wikiData.sources['voorbeeld-kaart'], attribution: 'Voorbeeldmaker, Voorbeeldarchief, CC0' };
  const unknown = { ...wikiData.sources['voorbeeld-boek'], license: 'unknown', rights: 'Rechten onbekend' };
  const free = {
    ...wikiData.sources['voorbeeld-foto'],
    license: 'public-domain',
    attribution: 'Voorbeeldmaker, Public domain',
    rights: 'Publiek domein',
  };
  const others = filesOf(
    run(t, {
      ...wikiData,
      sources: { ...wikiData.sources, 'voorbeeld-kaart': short, 'voorbeeld-boek': unknown, 'voorbeeld-foto': free },
    }),
  );
  assert.ok(others['bronnen/index.html'].includes('<p>Voorbeeldmaker. Publiek domein</p>'));
  assert.ok(
    others['bronnen/index.html'].includes('<p>Voorbeeldmaker, Voorbeeldarchief. Vrij te gebruiken (CC0 1.0)</p>'),
  );
  assert.ok(others['bronnen/voorbeeld-boek/index.html'].includes('<dt>Auteursrechten</dt><dd>Onbekend</dd>'));
});

test('a story year is not an estimate when its claim has a full date', (t) => {
  const stories = [
    { year: 710, title: 'Vermelding', place: 'akte', landscape: 'fields', source: 'voorbeeld-boek' },
    { year: 150, title: 'Romeinse tijd', landscape: 'open', source: 'voorbeeld-boek' },
  ];
  const files = filesOf(
    run(t, {
      ...withPlaces({
        id: 'akte',
        claims: [claim({ about: 'feature', when: 710, date: '0710-07-29', heading: 'Genoemd' })],
      }),
      stories,
    }),
  );
  assert.ok(files['verhalen/710/index.html'].includes('<dd>710 n.Chr.</dd>'));
  assert.ok(
    files['index.html'].includes('Vermelding, 710 n.Chr.<') &&
      files['index.html'].includes('Romeinse tijd, circa 150 n.Chr.<'),
  );
});

test('the explanation of a model shows without parts', (t) => {
  const page = filesOf(
    run(t, withPlaces({ id: 'model', claims: [], shape: { explanation: 'Getekend naar de kaart.' } })),
  )['plekken/model/index.html'];
  assert.ok(page.includes('Getekend naar de kaart.'));
});

test('only a quote with a translation says that the second text is the translation', (t) => {
  const files = filesOf(
    run(
      t,
      withPlaces(
        { id: 'latijn', claims: [claim({ quote: 'Exemplum antiquum', translation: 'Een oud voorbeeld' })] },
        { id: 'nederlands', claims: [claim({ quote: 'Een out voorbeelt' })] },
      ),
    ),
  );
  assert.ok(
    files['plekken/latijn/index.html'].includes(
      '<blockquote>Exemplum antiquum</blockquote><p>Nederlandse vertaling:</p><p>Een oud voorbeeld</p></details>',
    ),
  );
  assert.ok(files['plekken/nederlands/index.html'].includes('<blockquote>Een out voorbeelt</blockquote></details>'));
});

test('a list of dimensions keeps its decimals readable', () => {
  assert.equal(measure({ number: [1.5, 2.3], unit: 'm' }, 'width'), 'Breedte: 1,5; 2,3 meter');
  assert.equal(measure({ number: 3.5, range: [3, 4], unit: 'm' }, 'width'), 'Breedte: 3,5 meter (tussen 3 en 4)');
});

test('a list of lists keeps its groups', () => {
  assert.equal(
    measure(
      {
        number: [
          [1, 2.5],
          [-3, 4],
        ],
        unit: 'm',
      },
      'width',
    ),
    'Breedte: (1; 2,5); (-3; 4) meter',
  );
});

test('the full name of a dimension goes before its last word', () => {
  assert.equal(measure({ number: 5, unit: 'm' }, 'roof.ridge'), 'Hoogte van de nok: 5 meter');
  assert.equal(measure({ number: 5, unit: 'm' }, 'sizes.locomotive.height'), 'Hoogte van de locomotief: 5 meter');
});

test('the height of a gate names the post, that of another model does not', (t) => {
  const dimensions = {
    height: { number: 2, unit: 'm', text: 'Een voorbeeld.', source: 'voorbeeld-boek', certainty: 'probable' },
  };
  const files = filesOf(
    run(
      t,
      withPlaces(
        ...['gate-posts', 'mansion'].map((model) => ({ id: model, shape: { model, dimensions }, claims: [] })),
      ),
    ),
  );
  assert.ok(files['plekken/gate-posts/index.html'].includes('<h3>Hoogte van een paal: 2 meter</h3>'));
  assert.ok(files['plekken/mansion/index.html'].includes('<h3>Hoogte: 2 meter</h3>'));
});

test('every dimension in the data has a Dutch label', () => {
  const folder = new URL('../../data/places/', import.meta.url);
  const dimensions = readdirSync(folder).flatMap((file) =>
    Object.entries(parse(readFileSync(new URL(file, folder), 'utf8')).shape?.dimensions ?? {}),
  );
  assert.ok(dimensions.length > 0);
  assert.deepEqual(
    dimensions.filter(([name, dimension]) => !/^\p{Lu}.*: /u.test(measure(dimension, name))).map(([name]) => name),
    [],
  );
});

test('the names of a place in other years show on its page and in its line of the index', (t) => {
  const names = [
    { name: 'Oude naam', to: 1990 },
    { name: 'Tussennaam', from: 1991, to: 1995 },
    { name: 'Nieuwe naam', from: 1996 },
  ];
  const files = filesOf(run(t, withPlaces({ id: 'genoemd', names, claims: [] }, { id: 'naamloos', claims: [] })));
  const all = ['Oude naam (tot en met 1990)', 'Tussennaam (1991 tot en met 1995)', 'Nieuwe naam (vanaf 1996)'];
  assert.ok(files['plekken/genoemd/index.html'].includes(`<dt>Heette ook</dt><dd>${all.join('<br>')}</dd>`));
  const line = (id) =>
    files['index.html']
      .split('<li>')
      .find((item) => item.includes(`plekken/${id}/`))
      .split('</li>')[0];
  assert.ok(line('genoemd').includes(`<p>Heette ook: ${all.join(', ')}</p>`), line('genoemd'));
  for (const text of [files['plekken/naamloos/index.html'], line('naamloos')])
    assert.ok(!text.includes('Heette ook'), text);
});

test('a remote picture shows on the wiki, without telling the publisher which page asked', (t) => {
  const remoteImage = { url: 'https://example.org/ver.jpg' };
  const source = { ...wikiData.sources['gesloten-foto'], remoteImage };
  const files = filesOf(run(t, { ...wikiData, sources: { ...wikiData.sources, 'gesloten-foto': source } }));
  for (const path of ['plekken/voorbeeld-huis/index.html', 'bronnen/gesloten-foto/index.html']) {
    assert.match(files[path], /<img src="https:\/\/example\.org\/ver\.jpg"[^>]* referrerpolicy="no-referrer"/, path);
    assert.ok(!files[path].includes('Deze foto staat niet op deze site.'), path);
  }
});
