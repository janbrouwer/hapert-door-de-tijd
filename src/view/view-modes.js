// The view modes with their legend, the shape of the land, the height, and the card of a ground layer.
import { groundTint } from '../landscape/subsurface.js';
import { texts } from '../texts.js';
import { sharedUniforms, CERTAINTY_COLORS, PERIODS } from './material.js';
import { groundUniforms } from './subsurface.js';
import { el, $ } from '../app/page.js';
import { smooth, cadastreYear, subsurface, data, geotop, landscape } from '../app/load.js';
import { s } from '../app/state.js';
import { sourceLine } from '../stories/source-lines.js';
import { selectBuilding, showCard } from '../stories/open-card.js';
import { showBaseMap } from './base-map.js';
import { reselectCells } from './extent.js';

const subsurfaceLine = el('p', { className: 'explanation', hidden: true });
$('story').parentNode.after(subsurfaceLine);
// On the card of a ground layer
const colorLine = el('p', { className: 'explanation', textContent: texts.raisedGroundColor });
const isSmooth = () => !!smooth && s.year < cadastreYear;
/** The ground has the color of the top layer from GeoTOP: in every reconstruction, if there is GeoTOP. */
export const isColored = () => !!subsurface && s.year < cadastreYear;
/** A short sentence below the year; in the panel what the shape of the land is in this year. The legend explains the color. */
export function showShape() {
  const reconstruction = s.year < cadastreYear && (isSmooth() || !!subsurface);
  subsurfaceLine.textContent = reconstruction ? texts.reconstructionNote(isColored()) : '';
  subsurfaceLine.hidden = !reconstruction;
  $('shape').textContent = reconstruction ? texts.landscapeShape(isSmooth(), isLowered()) : '';
  $('shape').hidden = !reconstruction;
  colorLine.hidden = !isColored();
}
const isLowered = () => subsurface?.hiddenAt(s.year).size > 0;

const VIEW_MODES = [texts.landscapeView, texts.certaintyView, texts.periodView, texts.subsurfaceView];
export const VIEWS = ['landscape', 'certainty', 'period', 'subsurface']; // the same order, for the link
export function setViewMode(i) {
  s.viewMode = i;
  sharedUniforms.uViewMode.value = i;
  document.querySelectorAll('#view-modes button').forEach((k, n) => k.setAttribute('aria-pressed', n === i));
  showLegend();
  showShape();
  showBaseMap(); // in certainty and period the roofs show no photo
}
/** The layers from top to bottom, only those that are there in the chosen year. */
export function showLegend() {
  const i = s.viewMode;
  const line = (color, ...text) =>
    el('div', { className: 'legend' }, el('i', { style: `background:${color}` }), ...text);
  // Colored ground: on the left the color of the ground, on the right that of the wall
  const swatch = (color) =>
    isColored() ? `linear-gradient(90deg, rgb(${groundTint(color)}) 50%, rgb(${color}) 50%)` : `rgb(${color})`;
  let parts = (
    i === 1
      ? [
          [3, texts.certainLegend],
          [2, texts.probableLegend],
          [1, texts.possibleLegend],
          [0, texts.reconstructionLegend],
        ].map(([z, t]) => [CERTAINTY_COLORS[z], t])
      : i === 2
        ? PERIODS.map((p) => [p[1], p[2]])
        : []
  ).map(([color, text]) => line(color, text));
  if (subsurface && (i === 3 || (i === 0 && isColored()))) {
    const hiddenLayers = subsurface.hiddenAt(s.year);
    parts = [
      ...(isColored() ? [el('p', { className: 'explanation', textContent: texts.groundColorLegend() })] : []),
      ...subsurface.units.flatMap((e, n) => {
        const r = data.subsurface.find((l) => l.code === e.code);
        return hiddenLayers.has(n) ? [] : [r ? layerButton(swatch(e.color), r.name, n) : line(swatch(e.color), e.name)];
      }),
      el('p', {
        className: 'explanation',
        textContent: texts.geotopLegend(isColored(), -geotop.meta.bottom, isLowered()),
      }),
    ];
  } else if (i === 3)
    parts = [
      line('#6b5138', texts.soil),
      line('#dfc588', texts.coverSand),
      line('#b98f55', texts.riverSand),
      el('p', { className: 'explanation', textContent: texts.schematicExample }),
    ];
  // The boundary lines are on the map in every view mode and every year
  parts = [
    ...(landscape.meta.lines ?? []).map((l) =>
      el('div', { className: 'legend' }, el('i', { className: `boundary-line ${l.kind}` }), l.text),
    ),
    ...parts,
  ];
  // The walls with the layers are only at the edge, so zoomed in you do not see them
  if (i === 3) parts.unshift(el('p', { className: 'explanation', textContent: texts.zoomOutForLayers }));
  $('legend').classList.toggle('two', isColored() && (i === 0 || i === 3));
  $('legend').replaceChildren(...parts);
  showLayerChoice();
}
function layerButton(color, name, n) {
  const button = el(
    'button',
    { type: 'button', className: 'legend', onclick: () => selectLayer(groundUniforms.uLayer.value === n ? -1 : n) },
    el('i', { style: `background:${color}` }),
    name,
  );
  button.dataset.layer = n;
  return button;
}
export function showLayerChoice() {
  for (const k of $('legend').querySelectorAll('button'))
    k.setAttribute('aria-pressed', Number(k.dataset.layer) === groundUniforms.uLayer.value);
}
VIEW_MODES.forEach((name, i) =>
  $('view-modes').append(el('button', { type: 'button', textContent: name, onclick: () => setViewMode(i) })),
);
export const setFactor = (v) => {
  sharedUniforms.uFactor.value = v;
  $('factor').value = v;
  $('factor-value').textContent = `${v}×`;
  reselectCells();
};
$('factor').oninput = (e) => setFactor(Number(e.target.value));

/** A ground layer from GeoTOP, at position `n` in `units` (-1: none): on the walls and the ground only that one keeps its color. */
export function selectLayer(n) {
  const r = data.subsurface.find((l) => l.code === subsurface.units[n]?.code);
  selectBuilding(null);
  if (!r) return;
  subsurface.select(n);
  showLayerChoice();
  const pages = [r.page ?? []].flat();
  // With two pages the last word of the address says which one it is: Wierden, Kootwijk
  const pageLinks = pages.map((url) => {
    const name = url.split('-').pop();
    return el(
      'p',
      {},
      el('a', {
        href: url,
        target: '_blank',
        rel: 'noopener',
        textContent: texts.readMoreAtTno(pages.length > 1 ? name : ''),
      }),
    );
  });
  showCard(
    texts.selectedLayer,
    'card ground-layer',
    r.name[0].toUpperCase() + r.name.slice(1),
    el('p', { textContent: r.text }),
    el('p', { textContent: texts.layerAge(r.age, r.years) }),
    el('p', { className: 'explanation', textContent: texts.layerNote }),
    colorLine,
    ...pageLinks,
    el(
      'details',
      {},
      el('summary', { textContent: texts.provenance }),
      el('p', { textContent: texts.officialName(r.officialName) }),
      r.rationale ? el('p', { textContent: r.rationale }) : null,
      [r.source].flat().includes('ics-tijdschaal') ? el('p', { textContent: texts.timescaleNote }) : null,
      el('div', { className: 'claim', style: 'grid-template-columns:1fr' }, sourceLine([r.source, 'geotop'].flat())),
    ),
  );
}
