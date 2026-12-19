// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * rolling-chair-attendants-1893.js — T-4415: the rolling chairs' attendants, posed once.
 *
 * The Report (printed p. 313): the Columbian Roller Chair Company's attendants, chiefly college
 * students, wore "a light-blue uniform and cap". Here the 1904 suit body (the one the fair's men
 * and the Columbian Guard wear) is dressed in human-wear.js's `chair_1893` and baked by
 * fair-figures-1893.js's bakeFigure through its own walk clip: STEPS poses with both hands on the
 * chair's push bar (the wrists reached onto the bar, the palms laid on it, cab-passenger.js's
 * reach), STEPS walking free (the attendant beside a visitor who pushes), and one standing at
 * the bar. rolling-chairs-1893.js picks the step from the ground the chair has covered, so the
 * feet keep time with the wheels (a stride of STRIDE_M, human-gait.js's walk at the push pace).
 *
 * Reconstructed (L-1893-rolling-chairs): the attendant's body and the shade and cut of the uniform.
 */
import * as THREE from 'three';
import { bakeFigure } from './fair-figures-1893.js';
import { reach, layHand } from './cab-passenger.js';
import { wearFor } from './human-wear.js';
import { dressCloth } from './human-looks.js';
import { wearCut } from './human-menswear.js';
import { dressHat } from './human-hats.js';
import { ATTENDANT, STEPS, BAR_Y, BAR_Z, PUSHER_Z } from './rolling-chairs-1893.js';

const V = () => new THREE.Vector3();

/** The dress: the chair company's uniform on the suit body (`wear`, human-wear.js). */
function dressWear(root, wear = ATTENDANT.wear) {
  const worn = wearFor(wear);
  dressCloth(root, worn);
  wearCut(root, worn);
  if (worn?.hat) dressHat(root, worn.hat, { lod: 3 });
}

/** Both hands onto the bar: `ahead` m in front of the soles (behind, negative), `y` up, `half` m
 *  each side of the middle (T-4430: the 1933 chair's handle and the rickshaw's crossbar too). */
export function handsOnBar(root, ahead = BAR_Z - PUSHER_Z, y = BAR_Y, half = 0.21) {
  return barHands(root, ahead, y, half);
}
function barHands(root, ahead = BAR_Z - PUSHER_Z, y = BAR_Y, half = 0.21) {
  const bones = new Map();
  root.traverse((o) => { if (o.isBone) bones.set(o.name, o); });
  for (const [side, x] of [['l', 1], ['r', -1]]) {
    const upper = bones.get(`upperarm_${side}`), lower = bones.get(`lowerarm_${side}`), hand = bones.get(`hand_${side}`);
    if (!upper || !lower || !hand) continue;
    // the figure faces +z, so its left (l) is +x
    reach(upper, lower, hand, new THREE.Vector3(half * x, y, ahead), new THREE.Vector3(0.7 * x, -1, ahead < 0 ? 0.3 : -0.3));
    const middle = bones.get(`middle_01_${side}`), index = bones.get(`index_01_${side}`), pinky = bones.get(`pinky_01_${side}`);
    if (middle && index && pinky) layHand(hand, middle, index, pinky, V().set(0, -0.35, 1).normalize(), V().set(-x, 0, 0));
  }
}

/**
 * Bake the attendant into `layer` (rolling-chairs-1893.js attendantLayer) from humans.js's asset
 * `store`. Each bake yields to the page between poses. Returns the dress id held (to release).
 */
export async function bakeAttendants(layer, store, { isDisposed = () => false, wear = ATTENDANT.wear, bar = null } = {}) {
  const dressOf = (root) => dressWear(root, wear);
  const handsOnBar = bar ? (root) => barHands(root, bar.ahead, bar.y, bar.half) : barHands;
  const gltf = await store.acquire(ATTENDANT.dress, 3, () => 0);
  if (isDisposed()) return ATTENDANT.dress;
  const walk = gltf.animations?.find((c) => c.name === 'walk') ?? null;
  const pause = () => new Promise((r) => setTimeout(r, 0));
  layer.add('bar:-1', bakeFigure(gltf, null, false, { dress: dressOf, pose: handsOnBar }));
  await pause();
  if (!walk) return ATTENDANT.dress;
  for (let k = 0; k < STEPS && !isDisposed(); k++) {
    const time = walk.duration * k / STEPS;
    layer.add(`bar:${k}`, bakeFigure(gltf, null, false, { clip: walk, time, dress: dressOf, pose: handsOnBar }));
    await pause();
    layer.add(`free:${k}`, bakeFigure(gltf, null, false, { clip: walk, time, dress: dressOf }));
    await pause();
  }
  return ATTENDANT.dress;
}
