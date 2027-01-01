// The methods of TileView for picking a parcel, ground or building: "this" is the TileView of tiles.js.
import * as THREE from 'three';
import { groundAt } from './parcels.js';
import { pickCamera } from './photo-camera.js';
import { sharedUniforms } from './material.js';

export const tilePick = {
  /** The parcel under a spot on the screen, or null. */
  parcelAt(sx, sy, view) {
    const [p, r] = this.ray(sx, sy, view);
    return this.parcels?.parcelAt(p.toArray(), r.toArray()) ?? null;
  },

  /** [x, y] of the terrain under a spot on the screen, or null. */
  groundPointAt(sx, sy, view) {
    const [p, r] = this.ray(sx, sy, view);
    return this.shown ? groundAt(this.landscape, this.shown, p.toArray(), r.toArray()) : null;
  },

  /**
   * Number of the building to be seen under this spot, or -1. Draws a small square around the spot
   * with the building number in every pixel, and takes the hit nearest to the middle.
   * photoCamera: the camera of photo mode, instead of the view.
   */
  pick(sx, sy, view, radius, photoCamera) {
    const size = 2 * radius + 1;
    const pixels = new Uint8Array(size * size * 4);
    const target = new THREE.WebGLRenderTarget(size, size);
    let camera = this.camera;
    if (photoCamera) camera = pickCamera(photoCamera, sx, sy, this.viewWidth, this.viewHeight, radius);
    else {
      this.aim(camera, view);
      camera.setViewOffset(
        this.viewWidth,
        this.viewHeight,
        Math.floor(sx) - radius,
        Math.floor(sy) - radius,
        size,
        size,
      );
    }
    const layers = [this.parcels, this.boundaries, this.track, this.viewArea, this.trees]
      .filter(Boolean)
      .map((layer) => [layer.group, layer.group.visible]); // off: being transparent they mix with the building numbers. In photo mode all but the trees are hidden already
    sharedUniforms.uPick.value = 1;
    for (const [group] of layers) group.visible = false;
    const draw = () => this.renderer.render(this.scene, camera);
    this.renderer.setRenderTarget(target);
    if (this.comparison && sx >= this.comparison.from * this.viewWidth) this.withComparison(draw);
    else draw();
    this.renderer.readRenderTargetPixels(target, 0, 0, size, size, pixels);
    this.renderer.setRenderTarget(null);
    sharedUniforms.uPick.value = 0;
    this.camera.clearViewOffset();
    target.dispose();
    for (const [group, visible] of layers) group.visible = visible;
    let number = -1;
    let best = Infinity;
    for (let i = 0; i < size * size; i++) {
      const n = pixels[4 * i] + 256 * pixels[4 * i + 1] + 65536 * pixels[4 * i + 2];
      const d = Math.hypot((i % size) - radius, Math.floor(i / size) - radius);
      if (n && d < best) {
        best = d;
        number = n - 1;
      }
    }
    return number;
  },
};
