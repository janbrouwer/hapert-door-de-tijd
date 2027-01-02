// Photo mode: the window with the photos of a place, the flight to where the photographer stood and back, and the sliders from photo to 3D model and through the years. Without a building only the photo at large size.
// Limit 450 lines: one window, every step reads and changes the same state.
import { sourceParts } from '../places/source-label.js';
import { creditRights, isRemote } from '../places/links.js';
import { MathUtils } from 'three';
import { firstYear, photoRect } from './photo-pose.js';
import { texts } from '../texts.js';

const FLIGHT = 1000;
const FADE = 250; // ms

/** open(series, index): the photos of a place, each { source, image, building, fromRange, name, year }, and the tapped one. Without a building only the photo. Without an image only the 3D model with a link to the source. year: the heading above it. prepare sets up the landscape, ready() says whether it is there, restore puts everything back. setYear: the 3D model in another year. factor: { read(), set(v) } of the height. buildingAt(e, camera): the tapped building, name(building), highlight(building or null) and showOnMap(building, year) for selecting a building. tolerance(e): this many pixels a tap may move. pictureFailed(source): a remote picture did not load. */
export function makePhotoMode(
  dialog,
  {
    tileView,
    camera,
    prepare,
    ready,
    restore,
    setYear,
    factor,
    cadastreYear,
    currentYear,
    reducedMotion,
    buildingAt,
    name: buildingName,
    highlight,
    showOnMap,
    tolerance,
    pictureFailed,
  },
) {
  const find = (selector) => dialog.querySelector(selector);
  const [haze, photo, header, panel, slider, loading, broken] = [
    '.haze',
    '.photo',
    'header',
    'section',
    '.mix',
    '.loading',
    '.broken',
  ].map(find);
  const [years, about, explanation, resetYear] = ['.years', '.about', '.about-photo', '.reset-year'].map(find);
  const [ends, atSource] = ['.ends', '.at-source'].map(find);
  const [startMark, centerMark] = ['.marks .start', '.marks .center'].map(find);
  const [previous, next, counter] = ['.previous', '.next', '.counter'].map(find);
  const [selected, selectedName, showButton] = ['.selected', '.selected p', '.selected button'].map(find);
  const wide = matchMedia('(min-aspect-ratio: 1/1)'); // the same condition as in main.css
  let phase = 'closed'; // closed, plain (only the photo), loading, there, back
  let t = 0;
  let cover = 0;
  let clarity = 1;
  let photoYear;
  let time = 0;
  let startFactor = 1;
  let current;
  let opener;
  let series = [];
  let index = 0;
  let explanationOpen = false;
  let fetching = null; // the image of the next photo, still on its way
  let tapped = null;
  let afterwards = null;
  let pressedAt = null; // the tapped building, what is left to do after closing, and where the tap started
  let swapSoon = false; // the next photo with a viewpoint waits until the previous one is gone
  let flight = {}; // for camera.set: from the previous viewpoint to this one (from), or halfway from there back to the map (to)

  /** The whole photo in the space that title and panel leave free. */
  function layout() {
    const plain = phase === 'plain';
    const [width, height] = plain
      ? [dialog.clientWidth, dialog.clientHeight]
      : [tileView.viewWidth, tileView.viewHeight];
    const belowButton = plain ? find('.back').getBoundingClientRect().bottom + 8 : 0; // the whole photo, so not below the button
    const free = wide.matches
      ? {
          left: panel.getBoundingClientRect().right + 12,
          right: width - 12,
          top: belowButton,
          bottom: plain ? height - 12 : height,
        }
      : {
          left: 0,
          right: width,
          top: Math.max(header.getBoundingClientRect().bottom + 8, belowButton),
          bottom: panel.getBoundingClientRect().top - 8,
        };
    for (const [arrow, x] of [
      [previous, free.left + 8],
      [next, free.right - 56],
    ])
      Object.assign(arrow.style, { left: `${x}px`, top: `${(free.top + free.bottom) / 2 - 24}px` });
    if (plain && !photo.naturalWidth) {
      photo.style.opacity = 0;
      return null;
    } // not loaded yet
    const rect = photoRect(plain ? [photo.naturalWidth, photo.naturalHeight] : current.source.viewpoint.size, free);
    Object.assign(photo.style, {
      left: `${rect.x}px`,
      top: `${rect.y}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
    });
    const strength = plain ? 1 : cover * (1 - slider.value / 100);
    photo.style.opacity = strength;
    if (!plain) haze.style.opacity = strength * clarity; // in another year only the haze goes
    return rect;
  }

  /** Every frame: the camera for the landscape, or null for the normal view. */
  function nextFrame() {
    if (phase === 'plain') return t === 1 ? camera.camera : null; // the landscape stays ready behind the photo
    const now = performance.now();
    const elapsed = now - time;
    time = now;
    if (phase === 'loading') {
      if (!ready()) {
        if (tileView.failed && !tileView.ready && loading.textContent !== texts.landscapeNotLoaded)
          loading.textContent = texts.landscapeNotLoaded; // once, otherwise a screen reader keeps repeating it
        layout();
        return null;
      }
      phase = 'there';
      loading.hidden = true;
    }
    camera.start(tileView.camera); // every frame: after turning or enlarging the normal view has another size
    const fade = reducedMotion.matches ? 1 : elapsed / FADE;
    clarity = MathUtils.clamp(clarity + (Number(years.value) === photoYear ? fade : -fade), 0, 1);
    if (phase === 'back') {
      // first the photo away, then fly back
      cover = Math.max(0, cover - fade);
      if (!cover) t = reducedMotion.matches ? 0 : Math.max(0, t - elapsed / FLIGHT);
      if (!cover && !t) {
        close();
        return null;
      }
    } else if (swapSoon) {
      cover = Math.max(0, cover - fade);
      if (!cover) {
        swapSoon = false;
        show();
      }
    } else {
      t = reducedMotion.matches ? 1 : Math.min(1, t + elapsed / FLIGHT);
      if (t === 1) flight = {};
      if (t >= 0.95) cover = Math.min(1, cover + fade);
    }
    factor.set(flight.from ? 1 : startFactor + (1 - startFactor) * MathUtils.smoothstep(t, 0, 1)); // the photo only fits at true height
    const { building, source } = current;
    return camera.set(
      t,
      {
        viewpoint: source.viewpoint,
        target: { x: building.x, y: building.y, groundLevel: building.groundLevel },
        rect: layout(),
        viewWidth: tileView.viewWidth,
        viewHeight: tileView.viewHeight,
      },
      flight,
    );
  }

  /** Nothing selected in the photo any more. */
  function clear() {
    if (!tapped) return;
    if (selected.contains(document.activeElement)) find('.back').focus(); // otherwise the focus falls on `body`
    tapped = null;
    selected.hidden = true;
    highlight(null);
  }

  function close() {
    if (phase === 'closed') return;
    clear(); // before restore: that lights up again what was selected on the map
    phase = 'closed';
    fetching = null;
    swapSoon = false;
    flight = {};
    photo.onload = photo.onerror = null;
    photo.removeAttribute('src');
    haze.removeAttribute('src'); // otherwise the next one shows the previous photo for a moment
    if (tileView.ownCamera === nextFrame) {
      tileView.ownCamera = null;
      restore();
    } // first: on a hidden button the focus cannot return
    if (dialog.open) dialog.close();
    opener?.focus({ preventScroll: true });
    const run = afterwards;
    afterwards = null;
    run?.();
  }
  function goBack() {
    if (phase === 'loading' || phase === 'plain') return close();
    if (phase !== 'there') return;
    if (flight.from) {
      flight = { to: camera.last };
      t = 1;
    } // halfway between two photos: back from here
    clear();
    fetching = null;
    swapSoon = false;
    phase = 'back';
  }

  find('.back').onclick = goBack;
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    goBack();
  });
  dialog.addEventListener('close', () => {
    if (!dialog.open) close();
  }); // a second Escape closes the browser's dialog itself
  /** What a screen reader says at the slider. */
  const describeSlider = () =>
    slider.setAttribute(
      'aria-valuetext',
      slider.value === '0' ? texts.photo : slider.value === '100' ? texts.model : texts.modelOverPhoto(slider.value),
    );
  slider.oninput = () => {
    describeSlider();
    if (slider.value === '0') clear();
    layout();
  }; // without the 3D model nothing is selected
  /** Everything that depends on the chosen year. */
  function showModelYear() {
    const other = Number(years.value) !== photoYear;
    years.setAttribute('aria-valuetext', years.value);
    find('.model-year span').textContent = years.value;
    resetYear.style.visibility = other ? '' : 'hidden';
    find('.demolished').hidden = !other;
  }
  function selectModelYear() {
    clear();
    showModelYear();
    setYear(Number(years.value));
    layout();
  }
  years.oninput = () => {
    if (slider.value < 50) {
      slider.value = 50;
      describeSlider();
    } // otherwise the photo covers the change
    selectModelYear();
  };
  resetYear.onclick = () => {
    years.value = photoYear;
    years.focus();
    selectModelYear();
  };
  const setExplanation = (open) => {
    explanation.hidden = !open;
    about.ariaExpanded = open;
  };
  about.onclick = () => {
    clear();
    setExplanation((explanationOpen = explanation.hidden));
  }; // never both above the panel

  /** Still busy with the previous step, or with opening. A landscape that does not load holds nothing up. */
  const busy = () =>
    fetching ||
    swapSoon ||
    phase === 'back' ||
    (phase === 'loading' && !(tileView.failed && !tileView.ready)) ||
    (phase === 'there' && cover < 1);
  function step(d) {
    if (series.length < 2 || busy()) return;
    clear();
    const target = (index + d + series.length) % series.length;
    const image = (fetching = new Image()); // the previous photo stays until this one is there
    // shortcut: the neighbours are not fetched ahead; only do that when the wait on a slow line is noticed
    if (isRemote(series[target].image)) image.referrerPolicy = 'no-referrer';
    image.onload = image.onerror = () => {
      if (fetching !== image) return; // closed in the meantime
      fetching = null;
      index = target;
      if (series[index].building && phase === 'there') swapSoon = true;
      else show();
    };
    image.src = series[target].image;
  }
  previous.onclick = () => step(-1);
  next.onclick = () => step(1);

  // A tap on the image selects the building behind it in the 3D model. A swipe, or a slide that ends on the image, is no tap
  const onImage = (e) => e.target === dialog || e.target.matches('.haze, .photo, .shadow');
  dialog.addEventListener('pointerdown', (e) => {
    pressedAt = e.isPrimary && onImage(e) ? [e.clientX, e.clientY] : null;
  });
  dialog.addEventListener('click', (e) => {
    const start = pressedAt;
    pressedAt = null;
    if (!start || !onImage(e) || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > tolerance(e)) return;
    if (phase !== 'there' || t < 1 || busy() || slider.value === '0') return;
    const hit = buildingAt(e, camera.camera);
    if (!hit) return clear();
    tapped = hit;
    highlight(hit);
    setExplanation((explanationOpen = false));
    selected.hidden = false;
    selectedName.textContent = buildingName(hit);
  });
  showButton.onclick = () => {
    const p = tapped;
    const year = Number(years.value);
    afterwards = () => showOnMap(p, year);
    goBack();
  };
  // On `document`: after a tap on plain text the focus is on `body`
  document.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (
      !d ||
      !dialog.open ||
      series.length < 2 ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.target.matches('input[type=range]')
    )
      return;
    e.preventDefault();
    step(d);
  });

  new ResizeObserver(() => {
    if (phase === 'plain') layout();
  }).observe(dialog); // turning or enlarging: no frame loop runs here

  /** Puts the photo series[index] in the window. */
  function show() {
    current = series[index];
    const { source, image, building, fromRange, name, year } = current;
    const plain = !building;
    if (plain) {
      phase = 'plain';
      cover = 0;
    } else if (phase !== 'there') {
      phase = 'loading';
      cover = 0;
    } // t stays: after the first flight the camera is there right away
    else if (!reducedMotion.matches) {
      flight = { from: camera.last };
      t = 0;
    }
    time = performance.now();
    clarity = 1;
    slider.value = 50;
    describeSlider(); // halfway: photo and 3D model lie over each other right away
    dialog.classList.toggle('plain', plain);
    panel.ariaLabel = plain ? texts.aboutThePhoto : texts.fromPhotoToNow;
    find('h2').textContent = plain ? name : texts.photoHeading(name, !!source.year);
    find('header p').textContent = plain ? year[0].toUpperCase() + year.slice(1) : year.toLowerCase();
    find('.year-number').textContent = plain
      ? ''
      : texts.imageOfYear(
          texts.photo,
          !!source.year,
          source.year ? String(source.year).slice(0, 4) : texts.around(source.yearEstimate.year),
        );
    counter.textContent = texts.photoCounter(index + 1, series.length);
    counter.hidden = previous.hidden = next.hidden = series.length < 2;
    const link = (url, text, a = document.createElement('a')) => {
      Object.assign(a, { textContent: text, target: '_blank', rel: 'noopener' });
      if (url) a.href = url;
      else a.removeAttribute('href');
      return a;
    };
    find('.creator').replaceChildren(...sourceParts(source, link));
    link(source.licenseUrl, creditRights(source), find('.rights'));
    find('.creator').nextSibling.textContent = source.attribution && creditRights(source) ? ', ' : '';
    find('.viewpoint').textContent = plain
      ? ''
      : `${source.viewpoint.certainty === 'certain' ? '' : texts.photographerEstimated}${source.viewpoint.text}`;
    slider.hidden = ends.hidden = !image;
    atSource.hidden = !!image;
    if (!image) {
      const [title, note, link] = atSource.children;
      title.textContent = source.title;
      note.textContent = texts.photoNotHere;
      Object.assign(link, { href: source.url, textContent: texts.viewAtSource(source), hidden: !source.url });
    }
    setExplanation(plain || !image || explanationOpen); // with only the photo the explanation is always open, without a button. Without the photo it starts open
    if (!plain) {
      photoYear = Number(String(source.year ?? source.yearEstimate.year).slice(0, 4));
      const start = firstYear(fromRange, photoYear, cadastreYear, currentYear);
      Object.assign(years, { min: start, max: currentYear });
      years.value = photoYear;
      startMark.textContent = start;
      showModelYear();
      centerMark.hidden = start > 1931; // later, 1950 touches the start of the slider in the narrowest panel
      centerMark.style.left = `${((1950 - start) / (currentYear - start)) * 100}%`;
      find('.marks i').style.left = `${((photoYear - start) / (currentYear - start)) * 100}%`;
    }
    loading.textContent = texts.landscapeLoading;
    loading.hidden = phase !== 'loading';
    broken.hidden = true;
    photo.hidden = haze.hidden = !image;
    photo.onload = plain ? layout : null;
    haze.style.opacity = plain ? 1 : 0;
    const remote = isRemote(image);
    photo.onerror = () => {
      if (phase === 'closed') return;
      if (remote) {
        pictureFailed(source);
        current.image = null;
        if (building && phase !== 'back') return show(); // only the 3D model, with the link
      }
      broken.hidden = phase === 'back'; // closing goes on, without a message
      photo.hidden = haze.hidden = true;
    };
    photo.alt = source.title;
    if (image) {
      // only with a new src: on its own a new policy loads the old picture again
      photo.referrerPolicy = haze.referrerPolicy = remote ? 'no-referrer' : '';
      photo.src = haze.src = image;
    }
    if (!plain) {
      if (tileView.ownCamera === nextFrame)
        setYear(photoYear); // the normal view from before the photo has been kept already
      else {
        prepare(building, photoYear);
        tileView.ownCamera = nextFrame;
      }
    }
    const focused = document.activeElement; // a button that does not belong to this photo, or a link that was replaced: otherwise the focus falls on `body`
    if (
      !dialog.contains(focused) ||
      !focused.getClientRects().length ||
      getComputedStyle(focused).visibility === 'hidden'
    )
      next.focus();
    layout();
  }

  function open(photos, startIndex) {
    if (phase !== 'closed') return;
    opener = document.activeElement;
    series = photos;
    index = startIndex;
    t = 0;
    startFactor = factor.read();
    explanationOpen = false;
    dialog.showModal(); // the landscape behind it cannot be used then
    show();
  }

  return { open };
}
