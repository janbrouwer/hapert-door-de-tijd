// The track of the tram as lines over the terrain: two rails close up, one line from afar, only in the years of the tram.
import * as THREE from 'three';
import { piecesIn } from '../landscape/boundary.js';
import { lineMaterial, drawLines, followTerrain } from './parcels.js';
import { sharedUniforms } from './material.js';

const SEPARATE = 5; // pixels: if the rails are closer together than this, one line
const RAIL = lineMaterial('#3a3a3d', 1.6);
const FAR = [lineMaterial('#ffffff', 5), lineMaterial('#1d1d1f', 3)]; // ink with a pixel of white on both sides

/** The line a bit to the side, with at every bend the average of the two directions. */
function side(points, distance) {
  return points.map((p, i) => {
    const [a, b] = [points[i - 1] ?? p, points[i + 1] ?? p];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [p[0] - ((b[1] - a[1]) / l) * distance, p[1] + ((b[0] - a[0]) / l) * distance];
  });
}

export class Track {
  /** points: the middle of the track in meters of the landscape. years: { from, to }. */
  constructor(points, gauge, years, landscape) {
    this.landscape = landscape;
    this.years = years;
    this.gauge = gauge;
    this.rails = [-1, 1].map((sign) => side(points, (sign * gauge) / 2));
    this.center = points;
    // `group` may be hidden by picking, the two groups in it are about year and distance
    this.group = new THREE.Group();
    this.near = new THREE.Group();
    this.far = new THREE.Group();
    this.group.add(this.near, this.far);
  }

  build(extent) {
    const draw = (group, lines, materials) =>
      drawLines(group, piecesIn([lines], extent.squares), materials, 2.5, this.landscape, extent);
    draw(this.near, this.rails, [RAIL]);
    draw(this.far, [this.center], FAR);
  }

  follow(camera, scale, meterPerPixel) {
    this.separate = this.gauge / meterPerPixel >= SEPARATE;
    RAIL.worldUnits = false;
    RAIL.linewidth = Math.max(1.6, 0.08 / meterPerPixel); // a rail is about 8 cm wide
    followTerrain(this.group, camera, scale, 0.45, 0.003); // closer to the ground than the other lines, otherwise the rails lie over the wheels
  }

  /** In photo mode there is perspective: the rails are then 8 cm wide everywhere and lie just above the ground. */
  followPhoto() {
    this.separate = true;
    RAIL.worldUnits = true;
    RAIL.linewidth = 0.08;
    this.group.position.set(0, 0, 0.1);
    this.group.scale.z = sharedUniforms.uFactor.value;
    this.show();
  }

  /** Just before drawing, for the comparison with now too: that draws with another year. */
  show() {
    const year = sharedUniforms.uYear.value;
    const present = year >= this.years.from && year <= this.years.to;
    this.near.visible = present && this.separate;
    this.far.visible = present && !this.separate;
  }
}
