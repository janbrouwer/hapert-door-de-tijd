// Every Dutch text that the code under src/ shows to a visitor, in one place to read and correct. index.html holds its own texts.
export const texts = {
  buildingCount: (n) => `${n} ${n === 1 ? 'pand' : 'panden'}`,
  buildingsInView: (n) => `${texts.buildingCount(n)} in beeld.`,
  firstCadastralMap: (n) => `De eerste kadasterkaart. ${texts.buildingsInView(n)}`,
  buildingsLeft: (n) =>
    n
      ? `Van de panden uit deze tijd ${n === 1 ? 'staat' : 'staan'} er hier nog ${n}.`
      : 'Uit deze tijd staat er hier geen pand meer.',
  notBuiltYet: 'Nog niet gebouwd',
  alsoAt: 'ook: ',
  mapDataInView: 'Kaartgegevens die je nu ziet',
  mapDataNote: (withoutModel) =>
    `We hebben de kaartgegevens bewerkt: alleen dit gebied is overgenomen, de vormen zijn eenvoudiger gemaakt en alles is geschikt gemaakt voor deze site.${withoutModel ? ` Van ${withoutModel} panden, vooral nieuwbouw, is er nog geen 3D-model. Die zie je niet. Ook panden die voor ongeveer 2010 zijn gesloopt, ontbreken meestal. De gesloopte panden die je wel ziet, zijn meestal getekend als een blok met een plat dak.` : ''}`,
  noMapData:
    'Er zijn nog geen echte kaartgegevens. Je ziet een voorbeeldlandschap: het terrein, de percelen en de panden zijn verzonnen. De verhalen zijn wel echt.',
  groundLayers: 'Grondlagen',
  officialLayerNames: 'De officiële namen van de lagen uit GeoTOP.',
  historicalSources: 'Historische bronnen',
  photosShownSmaller: "De foto's op deze site zijn verkleind, maar verder niet veranderd.",
  allSources: 'Alle bronnen op een rij',
  yourPhoto:
    "Op verzoek van de maker van een foto passen we de vermelding aan of halen we de foto weg. Zo'n verzoek kan via ",
  githubMessage: 'een bericht op GitHub',
  movingTheMap: 'Over de kaart bewegen',
  movingTheMapNote: 'Sleep om te schuiven. Draai met twee vingers of met de rechtermuisknop.',
  circa: 'circa',
  beforeChrist: 'v.Chr.',
  yearsAgo: 'jaar geleden',
  yearAfterChrist: (year) => `${texts.circa} ${year} n.Chr.`,
  yearBeforeChrist: (years) => `${texts.circa} ${years} ${texts.beforeChrist}`,
  yearLongAgo: (years) => `${texts.circa} ${years} ${texts.yearsAgo}`,
  demolishedInOrBefore: (year) => `gesloopt in ${year} of eerder`,
  demolishedInOrAfter: (year) => `gesloopt in ${year} of later`,
  demolishedIn: (year) => `gesloopt in ${year}`,
  demolishedBetween: (earliest, latest) => `gesloopt tussen ${earliest} en ${latest}`,
  builtInOrBefore: (year) => `Gebouwd in ${year} of eerder`,
  builtInOrAfter: (year) => `Gebouwd in ${year} of later`,
  builtIn: (year) => `Gebouwd in ${year}`,
  builtBetween: (earliest, latest) => `Gebouwd tussen ${earliest} en ${latest}`,

  aerialPhotoOf: (photoYear) => `Luchtfoto ${photoYear}: Beeldmateriaal Nederland`,
  laterAerialPhoto: (photoYear, year) => `Luchtfoto ${photoYear}, niet uit ${year} (Beeldmateriaal Nederland)`,
  roofPhoto: (photoYear) => `Daken: luchtfoto ${photoYear} (Beeldmateriaal Nederland)`,
  aerialPhotoMissing: (year) => `Luchtfoto ${year} is niet beschikbaar`,

  farmhouse: 'Langgevelboerderij',
  barn: 'Stal',
  house: 'Woonhuis',

  fileNotLoaded: (path, status) => `${path} kon niet worden geladen (${status})`,

  smoothGroundIncomplete: 'Het gladde maaiveld is onvolledig',
  noSmoothGround: (message) => `Geen glad maaiveld: ${message}`,

  subsurfaceIncomplete: 'De ondergrond is onvolledig',
  subsurfaceOtherOrigin: 'de ondergrond heeft een andere oorsprong dan het landschap',
  noSubsurface: (message) => `Geen ondergrond: ${message}`,

  builtThisYear: 'gebouwd',
  photoCount: (n) => `${n} ${n === 1 ? 'foto' : "foto's"}`,
  mentionCount: (n) => `${n} ${n === 1 ? 'vermelding' : 'vermeldingen'}`,
  inThisYear: (kinds) => `In dit jaar: ${kinds}`,
  aroundThisYear: (photos) => `Rond dit jaar, geschat: ${photos}`,
  noMoments: 'Over deze plek staat niets op de tijdlijn',
  noDatedMoments: 'Er is geen jaartal bekend',
  firstMoment: (year) => `Eerste bekende jaartal: ${year}`,
  noNewMoment: (previous, next) => `Tussen ${previous} en ${next} is er geen jaartal bekend`,
  stillThere: 'Staat er nog',
  endUnknown: 'Einde onbekend',

  until1832: 'Tot en met 1832',
  from1833: '1833 tot 1900',
  from1900: '1900 tot 1950',
  from1950: '1950 tot 2000',
  from2000: 'Vanaf 2000',
};
