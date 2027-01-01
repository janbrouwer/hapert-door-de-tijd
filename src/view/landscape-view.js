// Makes the one 3D view of the landscape, with the track of the tram in it.
import { trackLine } from '../landscape/tram.js';
import { sharedUniforms } from './material.js';
import { TileView } from './tiles.js';
import { Track } from './track.js';
import { $ } from '../app/page.js';
import { landscape, places } from '../app/load.js';

sharedUniforms.uBaseHeight.value = landscape.meta.baseHeight;

export const tileView = new TileView($('landscape'), landscape);
const trackPlace = places.find((o) => o.shape?.track);
if (trackPlace && landscape.meta.origin) {
  const { track, trams } = trackPlace.shape;
  const years = trams.map((t) => t.years);
  const points = trackLine(track).map((p) => p.map((v, i) => v - landscape.meta.origin[i]));
  tileView.setTrack(
    new Track(
      points,
      track.gauge,
      { from: Math.min(...years.map((j) => j.from)), to: Math.max(...years.map((j) => j.to)) },
      landscape,
    ),
  );
}
