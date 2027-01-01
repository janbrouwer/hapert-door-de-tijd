// The switch for the parcels of now, its message, and the card of a parcel.
import { texts } from '../texts.js';
import { PARCEL_MAX_LEVEL, Parcels } from './parcels.js';
import { $, el } from '../app/page.js';
import { landscape } from '../app/load.js';
import { s } from '../app/state.js';
import { tileView } from './landscape-view.js';
import { sourceLine } from '../stories/source-lines.js';
import { selectBuilding, showCard } from '../stories/open-card.js';

$('parcels-section').hidden = !landscape.meta.hasParcels;
let parcelsLoading = false;
export const parcelsOn = () => $('parcels').checked;
const parcelsMessage = (text) => {
  $('parcels-message').textContent = text;
  $('parcels-message').hidden = !text;
};
export const showParcelsMessage = () =>
  parcelsMessage(
    parcelsLoading ? texts.parcelsLoading : parcelsOn() && s.extent.n > PARCEL_MAX_LEVEL ? texts.zoomInForParcels : '',
  );
/** The parcels are only loaded when you switch them on for the first time. */
export async function setParcels() {
  if (parcelsLoading) return;
  if (parcelsOn() && !tileView.parcels) {
    parcelsLoading = true;
    showParcelsMessage();
    try {
      tileView.parcels = new Parcels(await landscape.parcels(), landscape);
    } catch {
      $('parcels').checked = false;
      parcelsLoading = false;
      parcelsMessage(texts.parcelsNotLoaded);
      return;
    }
    parcelsLoading = false;
    tileView.parcels.group.visible = !s.beforePhoto;
    tileView.scene.add(tileView.parcels.group);
    tileView.parcels.extent = tileView.shown;
  }
  if (!parcelsOn() && tileView.parcels?.selected) selectBuilding(null);
  tileView.parcels?.set(parcelsOn());
  showParcelsMessage();
}
$('parcels').onchange = setParcels;

export function selectParcel(p) {
  selectBuilding(null);
  if (!p) return;
  tileView.parcels.select(p);
  showCard(
    texts.selectedParcel,
    'card',
    texts.parcelName(p.name),
    el('p', { textContent: texts.parcelNote }),
    el('div', { className: 'claim', style: 'grid-template-columns:1fr' }, sourceLine('brk-percelen')),
  );
}
