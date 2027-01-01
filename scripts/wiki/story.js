// The wiki page of one story from before the land registry.
import {
  facts,
  html,
  linkList,
  list,
  mapLink,
  page,
  placeLink,
  section,
  sourceLink,
  storyClaims,
  storyYear,
} from './page.js';
import { claimBlock } from './place.js';
import { photoOrCard } from './source.js';
import { texts } from './texts.js';

const UP = '../../';

export function storyPage(data, story) {
  const place = data.places.find((p) => p.id === story.place);
  const claims = storyClaims(data, story);
  return page({
    title: story.title,
    up: UP,
    body: html`${facts([
      [texts.year, storyYear(data, story)],
      [texts.location, place && placeLink(UP, place)],
    ])}${story.text && html`<p>${story.text}</p>`}
${mapLink(UP, texts.yearOnMap, { place: story.place, year: story.year })}${claims.map((claim) => claimBlock(data, UP, place, claim))}${section(
  texts.photos,
  [...new Set(claims.flatMap((claim) => list(claim.photo)))].map((id) => photoOrCard(data, UP, id)),
)}${section(texts.sources, linkList(list(story.source).map((id) => sourceLink(UP, id, data.sources[id]))))}`,
  });
}
