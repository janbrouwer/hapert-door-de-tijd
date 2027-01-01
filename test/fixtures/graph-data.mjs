// Invented built data in schema v2 for the graph, context and wiki tests.
const register = '1234567890123456';

export const publicData = {
  area: { name: 'Voorbeelddorp', cadastreYear: 1832 },
  sources: {
    'voorbeeld-kaart': {
      title: 'Voorbeeldkaart',
      kind: 'map',
      license: 'CC0-1.0',
      attribution: 'Voorbeeldarchief',
      year: 1900,
    },
    'voorbeeld-boek': { title: 'Voorbeeldboek', kind: 'book', license: 'copyright', attribution: 'Voorbeeldmaker' },
    'voorbeeld-foto': {
      title: 'Voorbeeldfoto',
      kind: 'photo',
      license: 'CC0-1.0',
      attribution: 'Voorbeeldmaker',
      year: 1910,
      image: ['voorbeeld-foto.jpg', 'voorbeeld-achterkant.jpg'],
      shows: [
        { what: 'voorbeeld-huis', text: 'Het huis staat links', certainty: 'certain', where: [[0.2, 0.3]] },
        { what: 'voorbeeld-huis', text: 'De schuur staat rechts', certainty: 'possible', where: [[0.8, 0.3]] },
        { what: register, text: 'De molen staat achteraan', certainty: 'probable' },
        { what: '9999999999999999', text: 'Een pand zonder eigen record', certainty: 'probable' },
      ],
      viewpoint: {
        rd: [100000, 400000],
        margin: 2,
        eyeHeight: 31.5,
        bearing: 90,
        certainty: 'probable',
        text: 'Voorbeeldstandpunt',
        provenance: 'Voorbeeldmeting',
        evidence: {
          subject: [100010, 400000],
          distances: [20],
          points: [{ name: 'voorbeeldhoek', rd: [100001, 400002], nap: 30.5, pixel: [120, 240], error: 3 }],
        },
      },
    },
    'gesloten-foto': {
      title: 'Gesloten voorbeeldfoto',
      kind: 'photo',
      license: 'copyright',
      attribution: 'Voorbeeldmaker',
      url: 'https://example.org/gesloten',
      shows: [{ what: 'voorbeeld-huis', text: 'De voorkant', certainty: 'certain' }],
    },
  },
  places: [
    {
      id: 'voorbeeld-huis',
      name: 'Voorbeeld-huis',
      kind: 'building',
      start: 1900,
      end: null,
      related: ['voorbeeld-molen'],
      shape: {
        length: 12,
        parts: { roof: { text: 'Het dak volgt de kaart', source: 'voorbeeld-kaart', certainty: 'probable', ridge: 9 } },
        dimensions: {
          width: {
            number: 7,
            unit: 'm',
            text: 'Gemeten op de kaart',
            source: 'voorbeeld-kaart',
            certainty: 'probable',
          },
        },
      },
      claims: [
        {
          about: 'feature',
          text: 'Het huis had een moestuin.',
          source: 'voorbeeld-boek',
          certainty: 'possible',
        },
        {
          about: 'end',
          when: { earliest: 1950, latest: 1955 },
          text: 'Het huis is gesloopt.',
          source: 'voorbeeld-boek',
          certainty: 'probable',
        },
        {
          about: 'start',
          when: 1900,
          date: '1900-05-31',
          heading: 'Huis gebouwd',
          text: 'Het huis staat op de kaart.',
          source: ['voorbeeld-kaart', 'voorbeeld-boek'],
          certainty: 'certain',
          photo: 'voorbeeld-foto',
        },
      ],
    },
    {
      id: 'voorbeeld-schuur',
      name: 'Voorbeeldschuur',
      kind: 'building',
      partOf: 'voorbeeld-huis',
      claims: [
        { about: 'status', text: 'De schuur hoorde bij het huis.', source: 'voorbeeld-boek', certainty: 'probable' },
      ],
    },
    {
      id: 'voorbeeld-molen',
      name: 'Voorbeeldmolen',
      kind: 'building',
      bag: register,
      claims: [
        { about: 'use', when: 1880, text: 'Hier werd graan gemalen.', source: 'voorbeeld-boek', certainty: 'probable' },
      ],
    },
  ],
  stories: [
    {
      year: -500,
      title: 'Voorbeeldtijd',
      text: 'Een verhaal zonder plek.',
      landscape: 'open',
      source: 'voorbeeld-boek',
    },
    { year: 1000, title: 'Eerste huis', place: 'voorbeeld-huis', landscape: 'fields', source: 'voorbeeld-boek' },
  ],
  subsurface: [
    {
      code: 'VB',
      name: 'voorbeeldzand',
      officialName: 'Voorbeeldformatie',
      age: 'Voorbeeldtijd',
      text: 'Zand uit het voorbeeld.',
      source: 'voorbeeld-kaart',
    },
  ],
};
