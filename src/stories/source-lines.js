// Lines with a date, a text, a source and a certainty, for the cards and the dialog.
import { yearText } from '../app/time.js';
import { texts } from '../texts.js';
import { el, link } from '../app/page.js';
import { sources } from '../app/load.js';

export const CERTAINTY_TEXT = { reconstruction: texts.reconstruction, possible: texts.possible, probable: texts.probable, certain: texts.certain };

export const dateText = (b) => {
  if (b.date) return new Date(`${b.date}T12:00`).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric' });
  if (typeof b.when === 'number') return yearText(b.when); if (!b.when) return '';
  const { earliest, latest } = b.when; return earliest === undefined ? texts.noLaterThan(latest) : latest === undefined ? (b.about === 'end' ? texts.orLater(earliest) : texts.from(earliest)) : texts.fromTo(earliest, latest);
};
export const sourceLine = (ids) => el('small', {}, ...[ids].flat().flatMap((id, i) => [i ? ', ' : '', link(sources[id].url, sources[id].attribution)]));
export const claimLine = (b) => { const source = sourceLine(b.source); source.append(`, ${CERTAINTY_TEXT[b.certainty]}`); return el('div', { className: 'claim' }, el('b', { textContent: dateText(b) }), el('div', {}, b.text, source)); };
/** Residents are only in the private layer, so only under yarn dev. */
export const residentLine = ({ resident, person }) => { const line = claimLine({ ...resident, text: person?.name ?? resident.name }); line.firstChild.textContent ||= texts.yearUnknown; return line; };
