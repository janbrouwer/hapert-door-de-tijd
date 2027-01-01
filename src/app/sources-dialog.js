// Fills the dialog Bronnen.
import { imagesOf } from '../places/links.js';
import { sourceCredit } from '../places/source-label.js';
import { texts } from '../texts.js';
import { el, link, $ } from './page.js';
import { sources } from './load.js';

const NEW_ISSUE = 'https://github.com/janbrouwer/hapert-door-de-tijd/issues/new';

const sourceCard = (b) =>
  el(
    'div',
    { className: 'claim', style: 'grid-template-columns:1fr' },
    el(
      'div',
      {},
      b.title,
      el('small', {}, ...sourceCredit(b, link, el('br')), b.url ? ', ' : '. ', link(b.licenseUrl, b.rights)),
      b.image
        ? el(
            'div',
            { className: 'images' },
            ...imagesOf(b).map((src) =>
              el(
                'a',
                { href: src, target: '_blank', rel: 'noopener' },
                el('img', { src, alt: b.title, loading: 'lazy' }),
              ),
            ),
          )
        : null,
    ),
  );
$('sources-content').replaceChildren(
  el('p', { className: 'wiki-link' }, link('./wiki/bronnen/index.html', texts.allSources)),
  el('h3', { textContent: texts.historicalSources }),
  el('p', { textContent: texts.photosShownSmaller }),
  el('p', {}, texts.yourPhoto, link(NEW_ISSUE, texts.githubMessage), '.'),
  ...Object.values(sources)
    .filter((b) => b.kind !== 'dataset')
    .map((b) => sourceCard(b)),
  el('h3', { textContent: texts.movingTheMap }),
  el('p', { textContent: texts.movingTheMapNote }),
);

$('open-sources').onclick = () => $('sources').showModal();
document.querySelectorAll('[data-close]').forEach((k) => {
  k.onclick = () => k.closest('dialog').close();
});
