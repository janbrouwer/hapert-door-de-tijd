// The present boundaries as lines over the terrain: the village dashed, the municipality heavier and with dash-dot.
import * as THREE from 'three';
import { dash, piecesIn } from '../landscape/boundary.js';
import { lineMaterial, drawLines, followTerrain } from './parcels.js';

// pattern: [on, off, ...] in units of about 2 pixels (between 1.4 and 2.8), so that the dashes look equally large at every zoom.
// A dash gets round ends and so becomes a line width longer: that is why the gaps are wide.
// A dark line with a light edge, heavier than that of the parcels
const LINE_STYLES = {
  village: { pattern: [5, 4], line: [lineMaterial('#ffffff', 5), lineMaterial('#141416', 2.4)] },
  municipality: { pattern: [7, 5, 0.5, 5], line: [lineMaterial('#ffffff', 7), lineMaterial('#141416', 4)] },
};

export class Boundaries {
  /** lines: meta.lines, see docs/landscape-format.md. */
  constructor(lines, landscape) {
    this.lines = lines;
    this.landscape = landscape;
    this.group = new THREE.Group();
    this.kinds = lines.map(() => new THREE.Group());
    this.group.add(...this.kinds);
  }

  build(extent) {
    this.extent = extent;
    this.draw();
  }

  draw() {
    const { extent } = this;
    if (!extent || !this.unit) return;
    this.lines.forEach(({ kind, paths }, i) => {
      const { pattern, line } = LINE_STYLES[kind];
      const dashes = paths.flatMap((path) =>
        dash(
          path,
          pattern.map((length) => length * this.unit),
        ),
      );
      // Above the ordinary parcels (1), under a selected parcel (3)
      drawLines(this.kinds[i], piecesIn([dashes], extent.squares), line, 2, this.landscape, extent);
    });
  }

  /** meterPerPixel: how many meters a pixel is now. In steps of two, so that zooming does not redraw at every frame. */
  follow(camera, scale, meterPerPixel) {
    const unit = 2 ** Math.round(Math.log2(2 * meterPerPixel));
    if (unit !== this.unit) {
      this.unit = unit;
      this.draw();
    }
    followTerrain(this.group, camera, scale);
  }
}
