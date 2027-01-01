// Checks the story cards in data/stories.yaml and puts them in order of year.
import { yearRange } from '../../src/stories/claims.js';
import { jumpYear } from '../../src/places/links.js';
import { checkFields, checkSource, error, when } from './checks.mjs';

const LANDSCAPES = ['river', 'sand', 'open', 'fields'];

const STORY_FIELDS = ['year', 'title', 'text', 'landscape', 'source', 'place'];

export function makeStories(stories, sources, places) {
  const f = 'data/stories.yaml';
  for (const m of stories) {
    checkFields(m, STORY_FIELDS, '', f);
    if (typeof m.year !== 'number' || !m.title || !(m.text || m.place !== undefined))
      error(f, 'every story needs year, title and text, or "place" instead of text');
    if (m.place !== undefined) {
      if (m.text !== undefined) error(f, '"text" is not possible for a story with "place": it would show nowhere');
      // The raw places: the checked ones only come after the stories, because they need the story years
      const claims =
        typeof m.place === 'string' && Object.hasOwn(places, m.place) ? [places[m.place].claims].flat() : [];
      const tellsIt = (b) => {
        const years = b?.heading && yearRange(when(b.when, f).when);
        return years && jumpYear(b.about, years) === m.year;
      };
      if (!claims.some(tellsIt))
        error(f, `place "${m.place}" must be a public place with a claim with a "heading" in ${m.year}`);
      else if (places[m.place].mapOnly)
        error(f, `place "${m.place}" has "mapOnly": then the story is not in the timeline`);
    }
    if (!LANDSCAPES.includes(m.landscape))
      error(f, `landscape "${m.landscape}" does not exist, choose from: ${LANDSCAPES.join(', ')}`);
    checkSource(m.source, sources, f, `story ${m.year}: `);
    if (stories.filter((x) => x.year === m.year).length > 1) error(f, `there are two stories in ${m.year}, merge them`); // the year is the id of the card
    if (String(m.title).length > 20) error(f, `the title "${m.title}" goes on a card, at most 20 characters`);
  }
  return [...stories].sort((a, b) => a.year - b.year);
}
