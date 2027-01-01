// The short link text of a source, from the attribution. The full attribution is under Bronnen and in SOURCES.md.
import { texts } from '../texts.js';

/** The attribution without a license at the end: the viewer shows that as a link of its own behind it. */
export const withoutLicense = (text) => text.replace(/, (CC BY[^,]*|CC0|Public domain)$/, '');

export function sourceLabel(attribution) {
  const parts = withoutLicense(attribution)
    .replace(/^((Fotograaf|Maker) (onbekend|nog niet bevestigd|niet genoemd)|Onbekend|Bart Beex(?=, De Rosdoek)), /, '')
    .replace(/, fotograaf onbekend$/, '')
    .replace(/gedeeld in de |afgedrukt in (de )?|gepubliceerd door /, '')
    .replace(/Facebookgroep /, 'Facebook: ')
    .replace(/ en afgedrukt in .*$/, '') // the link goes to the first place, the other one is with the versions
    .replace(/(De Rosdoek \d+).*$/, '$1')
    // archive numbers, with the date of the shot behind it
    .replace(/, (([Cc]ollectie|molen) [^,]*|[^, ]*\d[^, ]*( tot en met [^, ]+)?)(, \d{1,2} \p{L}+ \d{4})?(?=,|$)/gu, '')
    .replace(/^RHCe\b/, 'RHC Eindhoven')
    .replace('Rijksdienst voor het Cultureel Erfgoed', 'RCE')
    .split(', ');
  while (parts.length > 1 && parts.join(', ').length > 40) parts.pop();
  return parts.join(', ');
}

/** The other versions of the same photo. `link` makes a link of an address and a text. */
const alsoParts = (source, link) =>
  source.versions
    ? [` (${texts.alsoAt}`, ...source.versions.flatMap((v, i) => [i ? ', ' : '', link(v.url, v.name)]), ')']
    : [];

/** The link to the source, with the other versions behind it. */
export const sourceParts = (source, link) => [
  link(source.url, sourceLabel(source.attribution)),
  ...alsoParts(source, link),
];

/** The sources of a line: the same link once, and equal texts to different places numbered. */
export function sourceSeries(sources) {
  const unique = new Map(sources.map((b) => [`${sourceLabel(b.attribution)}|${b.url?.replace(/\/$/, '')}`, b]));
  const seen = {};
  return [...unique.values()].map((b) => {
    const label = sourceLabel(b.attribution);
    const number = (seen[label] = (seen[label] ?? 0) + 1);
    return { url: b.url, text: number > 1 ? `${label} (${number})` : label };
  });
}

/** The full attribution with the short link. When the attribution starts with the link text, that part is the link. */
export function sourceCredit(source, link, lineBreak) {
  const full = withoutLicense(source.attribution);
  const label = sourceLabel(source.attribution);
  if (source.url && full.startsWith(label))
    return [link(source.url, label), full.slice(label.length), ...alsoParts(source, link)];
  return [full, ...(source.url ? [lineBreak, ...sourceParts(source, link)] : alsoParts(source, link))];
}
