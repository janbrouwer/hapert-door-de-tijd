// Makes the link to what is on screen now.
import { makeLink } from './share-link.js';
import { sharedUniforms } from '../view/material.js';
import { groundUniforms } from '../view/subsurface.js';
import { subsurface } from './load.js';
import { s, originX, originY, DEGREES, MIX, HEIGHT } from './state.js';
import { tileView } from '../view/landscape-view.js';
import { VIEWS } from '../view/view-modes.js';
import { parcelsOn } from '../view/parcel-switch.js';
import { treesOn } from '../view/tree-switch.js';

export const currentLink = () => {
  const k = s.view;
  const u = s.extent;
  return makeLink({
    year: s.year,
    x: k.x + originX,
    y: k.y + originY,
    width: k.scale,
    bearing: 90 - k.turn * DEGREES,
    pitch: 90 - k.tilt * DEGREES,
    tiles: `${u.n}_${u.x + originX}_${u.y + originY}`,
    view: s.viewMode ? VIEWS[s.viewMode] : undefined,
    photo: s.mix === MIX ? undefined : Math.round(s.mix * 100),
    manual: s.manual ?? undefined,
    now: s.now === null ? undefined : s.now * 100,
    height: sharedUniforms.uFactor.value === HEIGHT ? undefined : sharedUniforms.uFactor.value,
    parcels: parcelsOn() ? 1 : undefined,
    trees: treesOn() ? undefined : 0,
    place: s.follow?.building.id,
    story: s.selection?.card?.id,
    layer: subsurface?.units[groundUniforms.uLayer.value]?.code,
    parcel: tileView.parcels?.selected?.name,
    evidence: sharedUniforms.uEvidence.value === 1 ? undefined : sharedUniforms.uEvidence.value,
  });
};
