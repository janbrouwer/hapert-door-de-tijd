// The methods of TileView for the camera, and from screen to land and back: "this" is the TileView of tiles.js.
import * as THREE from 'three';
import { sharedUniforms } from './material.js';

export const tileCamera = {
  measure() {
    const r = this.container.getBoundingClientRect();
    this.viewWidth = Math.max(1, r.width);
    this.viewHeight = Math.max(1, r.height);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(this.viewWidth, this.viewHeight);
  },

  /** pixels: how many pixels at the bottom the timeline covers. */
  setBottomInset(pixels) {
    this.bottomInset = pixels;
  },

  /** view: { x, y } where you look at, scale in meters, turn and tilt in radians. */
  aim(camera, { x, y, scale, turn, tilt }) {
    const ratio = this.viewWidth / this.viewHeight;
    const distance = Math.max(8000, 1.5 * scale);
    camera.top = (scale * Math.max(1.3, 1.62 / ratio)) / 2;
    camera.bottom = -camera.top;
    camera.right = camera.top * ratio;
    camera.left = -camera.right;
    camera.far = distance * 3;
    camera.near = -camera.far; // behind the camera too: it looks without perspective, and looking flat the foreground drops out otherwise
    const down = (camera.top * 2 * (this.bottomInset ?? 0)) / 2 / this.viewHeight;
    camera.top -= down;
    camera.bottom -= down; // middle of the free space above the timeline
    camera.up.set(0, 0, 1);
    camera.position.set(
      x - distance * Math.cos(tilt) * Math.cos(turn),
      y - distance * Math.cos(tilt) * Math.sin(turn),
      distance * Math.sin(tilt),
    );
    camera.lookAt(x, y, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  },

  /** This many meters is a pixel of the screen, at the view last aimed. */
  screenPixel() {
    return (this.camera.top - this.camera.bottom) / this.viewHeight / this.renderer.getPixelRatio();
  },

  /** View ray under a spot on the screen: start point and direction. */
  ray(sx, sy, view) {
    this.aim(this.camera, view);
    const p = new THREE.Vector3((sx / this.viewWidth) * 2 - 1, 1 - (sy / this.viewHeight) * 2, -1).unproject(
      this.camera,
    );
    return [p, this.camera.getWorldDirection(new THREE.Vector3())];
  },

  /** Returns the spot of a building on the screen in pixels, measured at ground level. */
  screenPosition(view) {
    this.aim(this.camera, view);
    const { uBaseHeight, uFactor } = sharedUniforms;
    const toScreen = new THREE.Matrix4().multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    const p = new THREE.Vector3();
    return (building, on = 0) => {
      p.set(building.x, building.y, (building.groundLevel - uBaseHeight.value) * uFactor.value + on).applyMatrix4(
        toScreen,
      );
      return [((p.x + 1) / 2) * this.viewWidth, ((1 - p.y) / 2) * this.viewHeight];
    };
  },

  /** Returns a test whether a building is on the free screen. */
  onScreen(view) {
    const position = this.screenPosition(view);
    const below = this.viewHeight - (this.bottomInset ?? 0); // the timeline lies below that
    return (building) => {
      const [x, y] = position(building);
      return x >= 0 && x <= this.viewWidth && y >= 0 && y <= below;
    };
  },

  /** Returns a test whether a cell [x, y, size] touches the window, also beside and below the timeline: the rectangle around its corners, so also if it fills the whole window. rise: how many metres what stands on it sticks up. */
  cellOnScreen(view, rise = 0) {
    const position = this.screenPosition(view);
    return ([x, y, size]) => {
      const [px, py] = [0, 1].map((i) =>
        [
          [x, y],
          [x + size, y],
          [x, y + size],
          [x + size, y + size],
        ].flatMap(([a, b]) => {
          const ground = this.landscape.heightAt(a, b);
          return [ground, ground + rise].map((groundLevel) => position({ x: a, y: b, groundLevel })[i]);
        }),
      );
      return (
        Math.max(...px) >= 0 &&
        Math.min(...px) <= this.viewWidth &&
        Math.max(...py) >= 0 &&
        Math.min(...py) <= this.viewHeight
      );
    };
  },

  /** Point at height zero under a spot on the screen, for panning and zooming. */
  ground(sx, sy, view) {
    const [p, r] = this.ray(sx, sy, view);
    const t = -p.z / r.z;
    return [p.x + r.x * t, p.y + r.y * t];
  },
};
