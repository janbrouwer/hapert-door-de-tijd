// Fills the dialog Bronnen.
import { creditParts, imagesOf } from '../places/links.js';
import { texts } from '../texts.js';
import { el, link, $ } from './page.js';
import { landscape, subsurface, sources, data, datasets } from './load.js';

const MISTAKE_FORM = 'https://github.com/janbrouwer/hapert-door-de-tijd/issues/new?template=fout.yml';

const sourceCard = (b) => {
  const [author, separator, after] = creditParts(b, '. ');
  return el('div', { className: 'claim', style: 'grid-template-columns:1fr' }, el('div', {}, link(b.url, b.title), el('small', {}, author, separator, link(b.licenseUrl, b.rights), after),
    b.image ? el('div', { className: 'images' }, ...imagesOf(b).map((src) => el('a', { href: src, target: '_blank', rel: 'noopener' }, el('img', { src, alt: b.title, loading: 'lazy' })))) : null));
};
$('sources-content').replaceChildren(
  el('p', { className: 'wiki-link' }, link('./wiki/bronnen/index.html', texts.allSources)),
  el('h3', { textContent: texts.mapDataInView }), ...(datasets.length ? [...datasets.map(([, b]) => sourceCard(b)), sourceCard(sources.topotijdreis), el('p', { textContent: texts.mapDataNote(landscape.meta.countWithoutModel) })] : [el('p', { textContent: texts.noMapData })]),
  ...(subsurface ? [el('h3', { textContent: texts.groundLayers }), el('p', { textContent: texts.officialLayerNames }), ...data.subsurface.map((l) => el('p', { textContent: `${l.name}: ${l.officialName}` }))] : []),
  el('h3', { textContent: texts.historicalSources }), el('p', {}, texts.yourPhoto, link(MISTAKE_FORM, texts.mistakeForm), '.'), ...Object.values(sources).filter((b) => b.kind !== 'dataset' && b.status !== 'lead').map((b) => sourceCard(b)),
  el('h3', { textContent: texts.movingTheMap }), el('p', { textContent: texts.movingTheMapNote }),
  el('h3', { textContent: texts.contributors }), el('p', { textContent: data.contributors.length ? data.contributors.map((b) => b.name).join(', ') : texts.noContributors }));

$('open-sources').onclick = () => $('sources').showModal();
document.querySelectorAll('[data-close]').forEach((k) => { k.onclick = () => k.closest('dialog').close(); });
