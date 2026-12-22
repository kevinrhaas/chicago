// SPDX-License-Identifier: GPL-3.0-or-later
// The real three.js camera, no GPU or town assets required.
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from '../renderers/web/vendor/three-0.185.1/three.module.js';
import { createRig } from '../renderers/web/js/camera1835-rig.js';

const camera = new PerspectiveCamera(65, 16 / 9, 0.1, 1000);
const eye = new Vector3(0, 1.62, 0);
const terrain = { surfaceHeight: () => 0, isWater: () => false };
const footprints = [], decks = [], posts = [], people = [];
const rig = createRig({ terrain, footprints, decks, occluders: () => posts,
  bodies: (e, n, r, lo) => lo <= 1.8 ? people : [] });
function frame(options = {}, count = 1) {
  let state;
  for (let i = 0; i < count; i++) {
    camera.position.copy(eye);
    camera.rotation.set(0, 0, 0);
    state = rig.update({ camera, dt: 1 / 60, mode: 'follow', yaw: 0, pitch: 0, ...options });
    assert.equal(camera.rotation.z, 0);
    assert.ok(Number.isFinite(camera.position.length()));
  }
  return state;
}
const distance = () => camera.position.distanceTo(eye);
const near = (a, b, tol = 0.001) => assert.ok(Math.abs(a - b) <= tol, a + ' vs ' + b);

// Native position and lens, six views, speed changes and direct camera takeover.
assert.equal(frame({ mode: 'first' }).visible, false);
assert.equal(distance(), 0);
for (const mode of ['shoulder', 'close', 'follow', 'orbit', 'high']) {
  assert.equal(frame({ mode, reduced: true }).visible, true);
  assert.ok(camera.position.y > eye.y && camera.position.z > 0);
}
frame({ reduced: true, speed: 12 });
near(distance(), 5);
const resting = camera.fov;
frame({ speed: 10 }, 120);
assert.ok(distance() > 6 && camera.fov > resting && camera.position.y > 3);
frame({}, 120);
near(distance(), 5);
frame({ mode: 'orbit', orbit: true, reduced: true });
near(camera.rotation.y, 0);
const spin = frame({ mode: 'orbit', orbit: true }, 60);
near(spin.yaw, 0.39);
near(frame({ mode: 'orbit', yaw: spin.yaw }).yaw, spin.yaw);
for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
  frame({ mode: 'orbit', yaw, reduced: true, zoom: 1.5 });
  near(distance(), 9);
  assert.ok(camera.getWorldDirection(new Vector3()).dot(eye.clone().sub(camera.position).normalize()) > 0.99);
}
frame({ mode: 'high', yaw: Math.PI - 0.01, reduced: true });
assert.ok(Math.abs(frame({ mode: 'shoulder', yaw: -Math.PI + 0.01 }).yaw) > 3.1);
assert.ok(distance() < 8 && distance() > 3);
eye.x = 50;
frame({ mode: 'first' });
near(distance(), 0);
near(camera.fov, 65);
eye.x = 0;
const focus = new Vector3(3, 3, -5);
frame({ mode: 'first', focus }, 120);
camera.updateMatrixWorld();
const projected = focus.clone().project(camera);
near(projected.x, 0);
near(projected.y, 0);
camera.fov = 72;
frame({ mode: 'high' }, 60);
rig.reset();
near(camera.fov, 72);

// Obstruction responses use live state. A narrow gate must catch even a high-speed switch.
frame();
let shut = true;
footprints.push({ walls: [{ a: [-1, -2], b: [1, -2], half: 0.05, blocks: () => shut }] });
frame();
assert.ok(distance() > 1 && distance() < 1.85);
shut = false;
frame();
assert.ok(distance() < 3);
frame({}, 100);
near(distance(), 5);
footprints.push({ pts: [[-1,-0.45], [1,-0.45], [1,-1], [-1,-1]] });
assert.equal(frame().visible, false);
assert.ok(distance() < 0.45);
footprints.pop();
posts.push({ e: 0, n: -3, r: 0.15 });
frame({ reduced: true });
assert.ok(distance() > 2 && distance() < 3);
posts.pop();
people.push({ id: 'moving', e: 0, n: -1, r: 0.26 });
frame({ reduced: true });
assert.ok(distance() < 1);
people[0].n = -4;
frame({ reduced: true, mode: 'high' });
near(distance(), 8); // the arm passes over this pedestrian
people[0].n = 0;
frame({ reduced: true, scale: 1.5 });
near(distance(), 7.5); // a shared driver seat
people.pop();
terrain.surfaceHeight = (e,n) => n < -2.5 ? 3 : 0;
frame({ reduced: true });
assert.ok(distance() < 2.6);
terrain.surfaceHeight = () => -2;
terrain.isWater = () => true;
frame({ pitch: 1.3, reduced: true });
assert.ok(camera.position.y >= 0.2);
decks.push({ y: 3, pts: [[-1,-2], [1,-2], [1,-4], [-1,-4]] });
frame({ reduced: true });
assert.ok(distance() < 2.1);
frame({ mode: 'first' }, 100);
near(distance(), 0);
near(camera.fov, 72);
console.log('1835 camera rig OK — presets, motion, lens, orbit, focus, gate, wall, tree, person, seat, ground, water and deck');
