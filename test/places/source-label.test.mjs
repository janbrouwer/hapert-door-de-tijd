// Guards the short link text of a source. The names of makers below must stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sourceCredit, sourceLabel, sourceParts, sourceSeries } from '../../src/places/source-label.js';

test('the link text is short and the maker stays in front', () => {
  for (const [full, short] of [
    ['Fotograaf onbekend, gedeeld in de Facebookgroep Hapert zoals het was', 'Facebook: Hapert zoals het was'],
    [
      'Fotograaf onbekend, gedeeld in de Facebookgroep Hapert zoals het was en afgedrukt in De Rosdoek 145, maart 2013, blz. 22',
      'Facebook: Hapert zoals het was',
    ],
    ['Fotograaf onbekend, afgedrukt in De Rosdoek 145, maart 2013, blz. 18', 'De Rosdoek 145'],
    ['Bart Beex, De Rosdoek 145, maart 2013', 'De Rosdoek 145'],
    ['Fotograaf onbekend, gepubliceerd door Visit De Kempen', 'Visit De Kempen'],
    ['RHCe, Collectie 20096 - 147192, fotograaf onbekend', 'RHC Eindhoven'],
    ['RHCe, Collectie 20019 - 12167, A. van Bellekom', 'RHC Eindhoven, A. van Bellekom'],
    ['Gerard Dukker, Rijksdienst voor het Cultureel Erfgoed, 160.298', 'Gerard Dukker, RCE'],
    ['Rijksdienst voor het Cultureel Erfgoed, KLV-KB-Film-XVII-19', 'RCE'],
    ['BHIC, PNB001038464, 29 mei 1990', 'BHIC'],
    ['BHIC, PNB001038477 tot en met PNB001038480, 29 mei 1990', 'BHIC'],
    ['Stadsarchief Breda, collectie BBA, bba07037', 'Stadsarchief Breda'],
    ['Kempenmen, Wikimedia Commons, CC BY-SA 4.0', 'Kempenmen, Wikimedia Commons'],
    ['Onbekend, Wikimedia Commons, Public domain', 'Wikimedia Commons'],
    [
      'Provinciale Noordbrabantsche en \x27s Hertogenbossche Courant, 16 oktober 1924, via Delpher',
      'Provinciale Noordbrabantsche en \x27s Hertogenbossche Courant',
    ],
    ['Eindhovens Dagblad, 6 juli 2017', 'Eindhovens Dagblad, 6 juli 2017'],
  ])
    assert.equal(sourceLabel(full), short);
});

const link = (url, text) => `<${text} ${url}>`;
const source = { url: 'u', attribution: 'Kempenmen, Wikimedia Commons, CC BY-SA 4.0' };
const versions = [
  { name: 'A', url: 'a' },
  { name: 'B', url: 'b' },
];

test('the other versions stand behind the link to the source', () => {
  assert.equal(sourceParts(source, link).join(''), '<Kempenmen, Wikimedia Commons u>');
  assert.equal(
    sourceParts({ ...source, versions }, link).join(''),
    '<Kempenmen, Wikimedia Commons u> (ook: <A a>, <B b>)',
  );
});

test('the same source stands once in a line, and equal texts get a number', () => {
  const rce = (url) => ({ url, attribution: 'Rijksdienst voor het Cultureel Erfgoed, 101.631' });
  assert.deepEqual(
    sourceSeries([rce('a'), rce('b'), rce('a/'), rce('c')]).map((r) => r.text),
    ['RCE', 'RCE (2)', 'RCE (3)'],
  );
});

test('the full attribution says nothing twice', () => {
  const line = (b) => sourceCredit(b, link, '|').join('');
  assert.equal(line(source), '<Kempenmen, Wikimedia Commons u>');
  assert.equal(
    line({ url: 'u', attribution: 'Nieuwe Tilburgsche Courant, 13 maart 1920, via Delpher', versions: [versions[0]] }),
    '<Nieuwe Tilburgsche Courant u>, 13 maart 1920, via Delpher (ook: <A a>)',
  );
  assert.equal(
    line({ url: 'u', attribution: 'RHCe, Collectie 20096 - 147072' }),
    'RHCe, Collectie 20096 - 147072|<RHC Eindhoven u>',
  );
  assert.equal(line({ attribution: 'Mondeling', versions: [versions[0]] }), 'Mondeling (ook: <A a>)');
});
