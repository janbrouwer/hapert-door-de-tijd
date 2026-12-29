// The two pages with lists: all places and stories, and all sources with their rights.
import { credit, html, linkList, otherNames, page, placeLink, section, sourceLink, storyLink } from "./page.js";
import { texts } from "./texts.js";

// Hidden until the script runs, so that a page without script has no box that does nothing
const FILTER = html`<div class="filter" hidden><label for="filter">${texts.filter}</label><input id="filter" type="search" autocomplete="off"><p role="status"></p></div>
`;
const FILTER_SCRIPT = html`<script>
const box = document.querySelector(".filter");
const plain = (text) => text.normalize("NFD").replace(/\\p{M}/gu, "").toLowerCase();
box.hidden = false;
box.querySelector("input").addEventListener("input", (event) => {
  const wanted = plain(event.target.value.trim());
  for (const item of document.querySelectorAll(".links > li")) item.hidden = !plain(item.textContent).includes(wanted);
  for (const part of document.querySelectorAll("section")) part.hidden = !part.querySelector("li:not([hidden])");
  box.querySelector("[role=status]").textContent = document.querySelector("section:not([hidden])") ? "" : "${texts.noMatch}";
});
</script>`;

export function indexPage(data) {
  const places = [...data.places].sort((a, b) => a.name.localeCompare(b.name, "nl"));
  return page({ title: texts.overview, up: "", body: html`<p>${texts.intro}</p>
${FILTER}${section(texts.places, linkList(places.map((p) => html`${placeLink("", p)}<p>${p.location?.description ?? p.locality}</p>${
    p.names && html`<p>${texts.otherNames}: ${otherNames(p).join(", ")}</p>`}`)))}${
    section(texts.stories, linkList(data.stories.map((s) => storyLink(data, "", s))))}${FILTER_SCRIPT}` });
}

/** All consulted sources in two groups. The caller says how a group and a source look, so a page and a Markdown file share one list. */
export function sourceList(sources, { group, row }) {
  const sorted = Object.entries(sources).filter(([, { status }]) => status !== "lead").sort(([, a], [, b]) => a.title.localeCompare(b.title, "nl"));
  const rows = (wanted) => sorted.filter(([, { kind }]) => (kind === "dataset") === wanted).map(([id, source]) => row(id, source));
  return [group(texts.mapData, rows(true)), group(texts.historicalSources, rows(false))];
}

export const sourcesPage = (data) => page({ title: texts.sources, up: "../", body: html`<p>${texts.sourcesIntro}</p>
${FILTER}${sourceList(data.sources, {
    group: (title, rows) => section(title, linkList(rows)),
    row: (id, source) => html`${sourceLink("../", id, source)}<p>${credit(source, source.rights)}</p>`,
  })}${FILTER_SCRIPT}` });
