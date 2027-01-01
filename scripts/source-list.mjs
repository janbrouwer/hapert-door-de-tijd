// The sources in two groups, in the order in which the wiki and SOURCES.md list them.
import { texts } from './wiki/texts.js';

/** All sources in two groups. The caller says how a group and a source look, so a page and a Markdown file share one list. */
export function sourceList(sources, { group, row }) {
  const sorted = Object.entries(sources).sort(([, a], [, b]) => a.title.localeCompare(b.title, 'nl'));
  const rows = (wanted) =>
    sorted.filter(([, { kind }]) => (kind === 'dataset') === wanted).map(([id, source]) => row(id, source));
  return [group(texts.mapData, rows(true)), group(texts.historicalSources, rows(false))];
}
