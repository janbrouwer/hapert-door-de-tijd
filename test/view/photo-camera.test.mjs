// The camera of photo mode: at the end on the photo, at the start the normal view.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { parse } from 'yaml';
import { photoRect } from '../../src/photos/photo-pose.js';
import { PhotoCamera, pickCamera } from '../../src/view/photo-camera.js';
import { TileView } from '../../src/view/tiles.js';

const { viewpoint: s } = parse(
  readFileSync(new URL('../../data/sources/rce-molen-1970.yaml', import.meta.url), 'utf8'),
);
const [viewWidth, viewHeight] = [1280, 800];
const rect = photoRect(s.size, { left: 300, top: 0, right: 1268, bottom: 760 });
const pose = { viewpoint: s, target: { x: 12711, y: 14579.1, groundLevel: 29.84 }, rect, viewWidth, viewHeight };

/** The normal view of the mill, and the photo camera that starts there. */
function make() {
  const ortho = new THREE.OrthographicCamera();
  TileView.prototype.aim.call({ viewWidth, viewHeight, bottomInset: 0 }, ortho, {
    x: 12711,
    y: 14579.1,
    scale: 220,
    turn: 1.05,
    tilt: 0.62,
  });
  const photoCamera = new PhotoCamera({ origin: [132900, 360500], baseHeight: 31, ground: () => -2 });
  photoCamera.start(ortho);
  return { ortho, photoCamera };
}

const pixels = (point, camera) => {
  const p = point.clone().project(camera);
  return [((p.x + 1) / 2) * viewWidth, ((1 - p.y) / 2) * viewHeight];
};

test('at t 1 a point falls in its place in the photo', () => {
  const camera = make().photoCamera.set(1, pose);
  const [x, y] = pixels(new THREE.Vector3(12711, 14579.1, 29.84 - 31), camera);
  assert.ok(Math.abs(x - (rect.x + rect.scale * 2274.7)) < 0.3, `x ${x}`);
  assert.ok(Math.abs(y - (rect.y + rect.scale * 1831.0)) < 0.3, `y ${y}`);
});

test('at t 0 the image is that of the normal view', () => {
  const { ortho, photoCamera } = make();
  const camera = photoCamera.set(0, pose);
  for (const [dx, dy] of [
    [0, 0],
    [60, 0],
    [-60, 0],
    [0, 60],
    [40, -40],
  ]) {
    const point = new THREE.Vector3(12711 + dx, 14579.1 + dy, -2);
    const [a, b] = [pixels(point, ortho), pixels(point, camera)];
    assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1, `${dx}, ${dy}: ${a} and ${b}`);
  }
});

test('on the way the camera arrives from above, not between the houses behind the photographer', () => {
  const { photoCamera } = make();
  const eye = [s.rd[0] - 132900, s.rd[1] - 360500];
  for (const t of [0.8, 0.85, 0.9]) {
    const p = photoCamera.set(t, pose).position;
    const behind = Math.hypot(p.x - eye[0], p.y - eye[1]);
    const height = p.z - (s.eyeHeight - 31);
    const wanted = Math.min(25, 0.35 * behind);
    assert.ok(
      height >= wanted - 0.01,
      `t ${t}: ${height.toFixed(1)} m above the eye, ${behind.toFixed(0)} m behind it`,
    );
  }
});

test('from viewpoint to viewpoint the flight starts at the previous photo', () => {
  const { photoCamera } = make();
  const eye = photoCamera.set(1, pose).position.clone();
  const from = photoCamera.last;
  const other = { ...pose, viewpoint: { ...s, rd: [s.rd[0] + 40, s.rd[1] - 10], bearing: s.bearing + 70 } };
  assert.ok(photoCamera.set(0, other, { from }).position.distanceTo(eye) < 0.01);
});

test('the camera for tapping a building puts the tapped pixel in the middle of its square', () => {
  const camera = make().photoCamera.set(1, pose); // the photo is off centre, so the projection too
  const projection = camera.projectionMatrix.clone();
  for (const [sx, sy] of [
    [310.5, 40.5],
    [900.5, 700.5],
  ]) {
    const point = new THREE.Vector3((sx / viewWidth) * 2 - 1, 1 - (sy / viewHeight) * 2, 0.5).unproject(camera);
    const p = point.project(pickCamera(camera, sx, sy, viewWidth, viewHeight, 5));
    assert.ok(Math.hypot(p.x, p.y) < 1e-6, `${sx}, ${sy}: ${p.x}, ${p.y}`);
    const edge = new THREE.Vector3(((sx + 5.5) / viewWidth) * 2 - 1, 1 - (sy / viewHeight) * 2, 0.5).unproject(camera);
    assert.ok(Math.abs(edge.project(pickCamera(camera, sx, sy, viewWidth, viewHeight, 5)).x - 1) < 1e-6);
  }
  assert.deepEqual(camera.projectionMatrix.elements, projection.elements); // the photo camera itself stays as it was
});
