// The camera between the normal view (t 0) and the place of the photographer (t 1). Everything in between is mixed.
import * as THREE from 'three';
import { axes, frustum } from '../photos/photo-pose.js';

/** A copy of the camera that draws only the square of 2 x radius + 1 pixels around (sx, sy). Not with setViewOffset: that computes the own projection of the photo camera anew. */
export function pickCamera(camera, sx, sy, viewWidth, viewHeight, radius) {
  const size = 2 * radius + 1;
  const copy = camera.clone();
  const x = (2 * (Math.floor(sx) + 0.5)) / viewWidth - 1;
  const y = 1 - (2 * (Math.floor(sy) + 0.5)) / viewHeight;
  const [fx, fy] = [viewWidth / size, viewHeight / size];
  copy.projectionMatrix.premultiply(
    new THREE.Matrix4().set(fx, 0, 0, -x * fx, 0, fy, 0, -y * fy, 0, 0, 1, 0, 0, 0, 0, 1),
  );
  copy.projectionMatrixInverse.copy(copy.projectionMatrix).invert();
  return copy;
}

export class PhotoCamera {
  /** origin: RD point of x 0, y 0 in the picture. baseHeight: height in meters NAP that is at 0. ground(x, y): height of the ground in the picture. */
  constructor({ origin, baseHeight, ground }) {
    this.origin = origin;
    this.baseHeight = baseHeight;
    this.ground = ground;
    this.camera = new THREE.PerspectiveCamera();
  }

  /** Remembers the normal orthographic view, as a camera with a very small opening angle. */
  start(ortho) {
    const forward = ortho.getWorldDirection(new THREE.Vector3());
    const { left, right, top, bottom } = ortho;
    const H = top - bottom;
    this.from = {
      q: ortho.quaternion.clone(),
      target: ortho.position.clone().addScaledVector(forward, -ortho.position.z / forward.z),
      H,
      T: 0.001,
      k: (right - left) / H,
      cx: (right + left) / (right - left),
      cy: (top + bottom) / H,
    };
  }

  /** The end pose: eye and direction from the viewpoint, the opening angle from the place of the photo. target: { x, y, groundLevel } of the building, groundLevel in NAP. */
  end({ viewpoint, target, rect, viewWidth, viewHeight }) {
    const { right, down, forward } = Object.fromEntries(
      Object.entries(axes(viewpoint)).map(([name, vector]) => [name, new THREE.Vector3(...vector)]),
    );
    const [ox, oy] = this.origin;
    const eye = new THREE.Vector3(viewpoint.rd[0] - ox, viewpoint.rd[1] - oy, viewpoint.eyeHeight - this.baseHeight);
    this.camera.userData.eye = eye; // for the trees: they choose their fineness by the viewpoint
    const q = new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(right, down.negate(), forward.clone().negate()),
    );
    const distance = new THREE.Vector3(target.x, target.y, target.groundLevel - this.baseHeight + 4)
      .sub(eye)
      .dot(forward); // to a little above the foot of the building
    const { left, right: toRight, top, bottom } = frustum(viewpoint, rect, viewWidth, viewHeight);
    const height = top - bottom;
    return {
      eye,
      q,
      target: eye.clone().addScaledVector(forward, distance),
      H: distance * height,
      T: height / 2,
      k: (toRight - left) / height,
      cx: (left + toRight) / (toRight - left),
      cy: (top + bottom) / height,
    };
  }

  /** from and to: poses like `last`. With a `from` of your own it flies from viewpoint to viewpoint. */
  set(t, pose, { from = this.from, to = this.end(pose) } = {}) {
    const arch = from !== this.from;
    const a = from;
    const b = to;
    const { camera } = this;
    const e = THREE.MathUtils.smoothstep(t, 0, 1);
    const lin = (p, q) => p + (q - p) * e;
    const log = (p, q) => Math.exp(lin(Math.log(p), Math.log(q)));
    camera.quaternion.copy(a.q).slerp(b.q, e);
    const H = log(a.H, b.H);
    const T = log(a.T, b.T);
    const distance = H / (2 * T);
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    camera.position.copy(a.target).lerp(b.target, e).addScaledVector(forward, -distance);
    if (arch && t < 1) camera.position.z += Math.sin(Math.PI * e) * Math.min(12, 0.3 * a.eye.distanceTo(b.eye)); // over the houses instead of through them
    if (t < 1) {
      // never under the terrain on the way
      const free = Math.min(0.3, b.eye.z - this.ground(b.eye.x, b.eye.y));
      const g = this.ground(camera.position.x, camera.position.y);
      // And from above to the eye: there are houses behind the photographer, the camera would fly through them otherwise
      // Not between two viewpoints: the camera would jump up on departure
      const glidePath = arch
        ? -Infinity
        : b.eye.z + Math.min(25, 0.35 * Math.hypot(camera.position.x - b.eye.x, camera.position.y - b.eye.y));
      camera.position.z = Math.max(camera.position.z, g + free, glidePath);
    }
    camera.updateMatrixWorld();
    const near = Math.max(0.3, 0.3 * (camera.position.z - this.ground(camera.position.x, camera.position.y)));
    const h = near * T;
    const k = lin(a.k, b.k);
    const cx = lin(a.cx, b.cx);
    const cy = lin(a.cy, b.cy);
    camera.projectionMatrix.makePerspective(
      h * k * (cx - 1),
      h * k * (cx + 1),
      h * (cy + 1),
      h * (cy - 1),
      near,
      distance + 6000,
    );
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    this.last = {
      q: camera.quaternion.clone(),
      target: camera.position.clone().addScaledVector(forward, distance),
      H,
      T,
      k,
      cx,
      cy,
      eye: camera.position.clone(),
    };
    return camera;
  }
}
