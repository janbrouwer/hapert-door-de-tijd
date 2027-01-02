// The content of the open card, from top to bottom. What a button on it does is passed in.
import { members, linkedPlaces, mainId, hasPicture } from '../places/links.js';
import { CERTAINTY } from './claims.js';
import { photoNearestYear } from './place-photos.js';
import { photoOf, findCard } from './card.js';
import { icon, cameraIcon } from '../photos/viewpoints.js';
import { canStand } from '../photos/photo-pose.js';
import { texts } from '../texts.js';
import { sharedUniforms } from '../view/material.js';
import { el, foldOut, link } from '../app/page.js';
import { places, data, sources, demo } from '../app/load.js';
import { s } from '../app/state.js';
import { currentRow, general, timeline } from './timeline.js';
import { spotOf, spotAddresses, spots, mainOf } from '../places/spots.js';
import { imageOf, showPicture } from '../places/images.js';
import { pictureFailed } from './open-card.js';
import { dateText, claimLine, sourceLine, CERTAINTY_TEXT } from './source-lines.js';
import { yearLine, setStandButton, photoSource, cardPhotos, photoButton } from '../photos/card-photo.js';

/** The open card, from top to bottom. The rest are the functions behind its buttons, and followSize(card) that watches its height. */
export function cardContent(k, { step, closeButton, allButton, follow, flyToCard, openCard, showLarge, followSize }) {
  const place = places.find((o) => o.id === k.item);
  const spot = spotOf(k);
  const [, number] = k.id.match(/:(\d+)$/) ?? [];
  const claim = place?.claims[number];
  const location = k.location ?? place?.location;
  const title = el('h2', { textContent: k.heading, tabIndex: -1 });
  const ownPhoto = k.about ? (s.follow.photo ?? photoNearestYear(k.item, s.year, data)) : null; // the large photo on the card of the place
  const list = currentRow();
  const i = list.indexOf(k);
  const stepButton = (d, name, path) =>
    el(
      'button',
      { type: 'button', className: 'step', ariaLabel: name, disabled: !list[i + d], onclick: () => step(d) },
      icon(path),
    );
  const buttons = [
    ...(list.length > 1
      ? [
          stepButton(-1, texts.previousStory, 'm12 4.5-5.5 5.5 5.5 5.5'),
          stepButton(1, texts.nextStory, 'm8 4.5 5.5 5.5L8 15.5'),
        ]
      : []),
    closeButton(),
  ];
  // A remote picture that did not load leaves a photo card as a link card
  const photo = hasPicture(sources[k.photo]) ? k.photo : null;
  const archive = k.archive ?? (photo ? null : k.photo);
  const largePhoto = ownPhoto ?? photo;
  const standPhoto = largePhoto ?? archive;
  const parts = [
    ownPhoto && el('p', { className: 'photo-year', textContent: yearLine(sources[ownPhoto]) }),
    el(
      'div',
      { className: 'top' },
      k.about ? title : el('strong', { textContent: k.date ? dateText(k) : k.period }),
      ...buttons,
    ),
    k.about ? null : title,
  ];
  if (k.facts)
    parts.push(
      el(
        'dl',
        {},
        ...k.facts.flatMap(([label, text]) => [el('dt', { textContent: label }), el('dd', { textContent: text })]),
      ),
    );
  if (k.about) parts.push(allButton('body')); // on an upright phone the button in the row is out of view
  const { addresses, former } = k.about ? spotAddresses(spot) : { addresses: [] };
  if (addresses.length > 3)
    parts.push(
      foldOut(
        texts.allAddresses(addresses.length, former),
        ...addresses.map((a) => el('p', { textContent: `${a.address}, ${a.locality}` })),
      ),
    );
  if (k.text) parts.push(el('p', { textContent: k.text }));
  if (claim?.quote)
    parts.push(
      foldOut(
        texts.originalText,
        el('blockquote', { textContent: claim.quote }),
        el('p', { textContent: claim.translation }),
      ),
    );
  parts.push(...(k.subclaims ?? []).map(claimLine));
  if (archive)
    parts.push(
      el(
        'p',
        { className: 'not-here' },
        `${texts.photoNotHere} `,
        sources[archive]?.url ? link(sources[archive].url, texts.viewAtSource(sources[archive])) : null,
      ),
    );
  // On the card of the place the photo changes with the slider: there the button is always present, sometimes hidden
  const standButton =
    standPhoto && spot && !demo && (k.about || canStand(sources[standPhoto]))
      ? el(
          'button',
          { type: 'button', className: 'stand-here', onclick: () => showLarge(standButton.dataset.photo, k, spot) },
          cameraIcon(),
          texts.standHere,
        )
      : null;
  if (standButton) {
    setStandButton(standButton, standPhoto);
    parts.push(standButton);
  }
  if (demo && !place && k.about) parts.push(el('p', { textContent: texts.exampleBuilding }));
  // Only where the date is in dispute. Without a spot on the map there is no other card that can say it
  if (
    place?.contradiction &&
    (k.about ||
      !spot ||
      ['start', 'end'].includes(claim?.about) ||
      general
        .filter((a) => a.item === k.item)
        .map((a) => a.id)
        .join() === k.id)
  )
    parts.push(el('p', { textContent: texts.sourcesDisagree }));
  const spotMembers = k.about === true || s.follow?.cards.length === 1 ? members(k.item, places) : [];
  const seeAlso = [...new Set(spotMembers.flatMap((o) => linkedPlaces(o.id, places)))].filter(
    (o) => spots.has(o.id) && !spotMembers.includes(o),
  );
  if (seeAlso.length)
    parts.push(
      el(
        'div',
        { className: 'see-also' },
        el('span', { textContent: texts.seeAlso }),
        ...seeAlso.map((o) =>
          el('button', {
            type: 'button',
            textContent: o.name,
            onclick: () => {
              follow(spots.get(o.id));
              flyToCard();
            },
          }),
        ),
      ),
    );
  const alsoHere = s.follow || !k.item ? [] : timeline.filter((a) => mainOf(a.item) === mainOf(k.item) && a !== k);
  if (alsoHere.length)
    parts.push(
      el(
        'div',
        { className: 'see-also' },
        el('span', {
          textContent: k.location || alsoHere.some((a) => a.location) ? texts.moreStories : texts.alsoHere,
        }),
        ...alsoHere.map((a) =>
          el('button', {
            type: 'button',
            textContent: a.dateLabel,
            ariaLabel: `${a.dateLabel}, ${a.heading}`,
            onclick: () => openCard(a, { fly: !!(k.location || a.location || sources[photoOf(a)]?.viewpoint) }),
          }),
        ),
      ),
    );
  if (spotMembers.length && place)
    parts.push(el('p', { className: 'wiki-link' }, link(`./wiki/plekken/${place.id}/index.html`, texts.allAboutPlace)));

  const where =
    place &&
    [
      !spot && place.name,
      !spot && place.locality,
      !k.facts?.some(([, text]) => text === location?.description) && location?.description,
      location?.margin && texts.placeMargin(location.margin, place.shape?.track && !k.location),
      (!spot || (k.location && !k.location.rd)) && texts.notOnMapYet,
    ].filter(Boolean);
  const footer = where ? where.map((line) => el('small', { textContent: line })) : [];
  const ids = demo && !place ? k.source.filter((id) => id !== 'bag') : k.source;
  const estimate = sources[photoOf(k)]?.yearEstimate;
  if (standPhoto) footer.push(el('small', { className: 'photo-source' }, ...photoSource(standPhoto)));
  if (footer.length) parts.push(el('div', { className: 'provenance' }, ...footer));
  const origin = []; // behind texts.provenance
  if (ids.length) {
    const source = sourceLine(ids);
    source.prepend(texts.sourcePrefix);
    origin.push(el('div', { className: 'provenance' }, source));
  }
  const models = spotMembers.flatMap((o) =>
    o.shape?.model && spots.get(o.id)?.evidence ? [{ o, building: spots.get(o.id) }] : [],
  );
  if (models.length) origin.push(...modelParts(models, spotMembers.length > 1));
  else if (k.certainty) {
    const photoCard = k.id.startsWith('photo:'); // the certainty is then at what is in the photo
    // With merged photos the photo you see now comes first, then the rest
    const photos = photoCard ? cardPhotos(k) : [photoOf(k)];
    const aboutPhoto = (id) => {
      const onPhoto = (sources[id]?.shows ?? []).filter((t) => t.what && mainId(t.what, places) === mainOf(k.item));
      const viewpoint = id === photoOf(k) ? sources[id]?.viewpoint : undefined; // only at the photo you see now
      return [
        photos.length > 1 ? el('h3', { textContent: sources[id].title }) : null,
        ...onPhoto.map((t) => el('p', { textContent: texts.onPhoto(t.text, CERTAINTY_TEXT[t.certainty]) })),
        ...(viewpoint
          ? [
              texts.photographerPlace(viewpoint.certainty === 'certain'),
              texts.photographerMargin(Math.max(1, Math.round(viewpoint.margin))),
              viewpoint.provenance,
            ].map((text) => el('p', { textContent: text }))
          : []),
      ];
    };
    origin.push(
      photoCard ? null : el('p', { textContent: texts.certaintyIs(CERTAINTY_TEXT[k.certainty]) }),
      estimate ? el('p', { textContent: texts.photoEstimate(estimate) }) : null,
      ...photos.flatMap(aboutPhoto),
    );
  }
  if (origin.some(Boolean)) parts.push(foldOut(texts.provenance, ...origin.filter(Boolean)));
  // Without a spot on the map there is no building to tap: the rest is here
  const otherClaims = place && !spot ? place.claims.filter((b, n) => !findCard(general, `${place.id}:${n}`)) : [];
  if (otherClaims.length) parts.push(foldOut(texts.moreAbout(place.name), ...otherClaims.map(claimLine)));

  const image = !largePhoto
    ? null
    : !standButton || k.about
      ? photoButton(largePhoto, spot, k, showLarge) // without the stand-here button, and where the photo changes, the photo itself is the button
      : el('img', {
          alt: sources[k.photo].title,
          loading: 'lazy',
          className: 'go-to',
          onclick: () => {
            standButton.focus({ preventScroll: true });
            standButton.click();
          },
        }); // the photo does what the button does, which is there for keyboard and screen reader
  if (image?.tagName === 'IMG') showPicture(image, sources[photo], imageOf(photo), pictureFailed);
  const card = el(
    'div',
    { className: 'card', role: 'region', ariaLabel: k.about ? texts.aboutPlace : texts.story },
    image,
    el('div', { className: 'body' }, ...parts),
  );
  followSize(card);
  return card;
}

/** At a model with a certainty per face: choose what you see, and where each part comes from. */
function modelParts(models, withNames) {
  const buttons = [
    [2, texts.onlyFromPhotos],
    [1, texts.alsoPossible],
    [0, texts.alsoOurIdea],
  ].map(([level, text]) => {
    const button = el('button', { type: 'button', textContent: text });
    button.setAttribute('aria-pressed', sharedUniforms.uEvidence.value === level);
    // Only change the uniform, do not rebuild the panel: that way the keyboard keeps its place
    button.onclick = () => {
      sharedUniforms.uEvidence.value = level;
      for (const k of button.parentNode.children) k.setAttribute('aria-pressed', k === button);
    };
    return button;
  });
  const group = el('div', { className: 'segments' }, ...buttons);
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', texts.whatToSee);
  // In its own color and with the same certainty everywhere, at least probable, the buttons change nothing
  const choice = models.every(
    ({ building: { ownColor, evidence } }) =>
      ownColor && evidence.filter((n) => n !== null).every((n, _, own) => n === own[0] && n >= CERTAINTY.probable),
  )
    ? []
    : [el('p', { className: 'explanation', textContent: texts.whatToSee }), group];
  // No year, so one column
  const partLine = (part) =>
    el('div', { className: 'claim', style: 'grid-template-columns:1fr' }, claimLine(part).lastChild);
  // No fold-out here: the card puts this behind texts.provenance itself
  // With parts the buttons are at the top once, and each part has its name above it
  return [
    ...(withNames ? choice : []),
    ...models.flatMap(({ o, building }) => [
      withNames ? el('h3', { textContent: o.name }) : null,
      o.partOf && o.shape.explanation ? el('p', { textContent: o.shape.explanation }) : null, // that of the main place is on the card already
      building.ownColor === true ? null : el('p', { textContent: texts.colorsNotMeasured }),
      ...(withNames ? [] : choice),
      ...[...Object.values(o.shape.parts), ...o.claims.filter((b) => !dateText(b))].map(partLine),
    ]),
  ];
}
