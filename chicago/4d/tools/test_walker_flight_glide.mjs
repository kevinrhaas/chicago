/**
 * Kevin 2026-12-17 (the Palmer House guest stair, filmed): walking up a flight, the eye glides
 * up the line of the nosings at an even pace instead of climbing in jerks a riser at a time,
 * and settles at its standing height at the head; a lone curb is still taken within a quarter
 * second, and the eye never drops behind the stair (it would cut the treads ahead).
 *
 * A synthetic flight of decks (20 risers of 0.17 m on 0.3 m treads) on flat ground, walked at
 * 24 frames a second, as a film is shot.
 */
import assert from 'node:assert/strict';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { createWalker, WALK, RAMP_HALF_M } = await import('../renderers/web/js/walker.js');
const { createIntent } = await import('../renderers/web/js/controls/intent.js');

let checks = 0;
const ok = (cond, msg) => { assert(cond, msg); checks += 1; };
const flat = { walkHeight: () => 0, surfaceHeight: () => 0, isWater: () => false };
const RISERS = 20, R = 0.17, T = 0.3, W = 2;

function decksFor(risers) {
  const decks = [];
  // tread k (1..risers) spans north from k*T to (k+1)*T; the last runs on as the landing
  for (let k = 1; k <= risers; k++) {
    const n0 = k * T, n1 = k === risers ? k * T + 200 : (k + 1) * T;
    decks.push({ id: 'tread' + k, y: k * R, pts: [[-W / 2, n0], [W / 2, n0], [W / 2, n1], [-W / 2, n1]] });
  }
  return decks;
}

function climb(risers, seconds, dt = 1 / 24) {
  const camera = new THREE.PerspectiveCamera();
  const w = createWalker({ camera, terrain: flat, footprints: [], decks: decksFor(risers),
    spawn: { local_e: 0, local_n: -1, yaw_deg: 0 } });
  const intent = createIntent();
  const cams = [], grounds = [];
  for (let i = 0; i < seconds / dt; i++) {
    intent.forward = 1;
    w.update(dt, intent);
    cams.push(camera.position.y); grounds.push(w.state.groundY);
  }
  return { w, cams, grounds };
}

ok(RAMP_HALF_M * 2 >= T, 'the floor is averaged over at least a tread');

{
  const { w, cams, grounds } = climb(RISERS, 8);
  ok(Math.abs(grounds.at(-1) - RISERS * R) < 1e-6, `the walk reaches the head of the flight (${grounds.at(-1).toFixed(3)} m)`);
  // the frames in the middle of the climb, clear of its start and end
  const first = grounds.findIndex(g => g > 6 * R), last = grounds.findIndex(g => g > (RISERS - 3) * R);
  ok(first > 0 && last > first + 8, 'the climb spans several frames');
  const rises = cams.slice(first + 1, last + 1).map((c, i) => c - cams[first + i]);
  const mean = rises.reduce((s, r) => s + r, 0) / rises.length;
  // jerk: each frame's rise against the mean of its neighbours' (the climb may still be
  // gathering pace at its foot, which is smooth; a riser taken in one frame is not)
  const worst = Math.max(...rises.slice(1, -1).map((r, i) => Math.abs(r - (rises[i] + rises[i + 2]) / 2) / mean));
  ok(rises.every(r => r > 0), 'the eye rises in every frame of the climb, never holding still between risers');
  ok(worst < 0.25, `and smoothly: no frame's rise jerks more than ${(worst * 100).toFixed(0)}% of the mean from its neighbours'`);
  // never behind: the eye is never lower over the stair than its feet's own floor allows
  const behind = Math.max(...cams.map((c, i) => grounds[i] + WALK.eyeHeight - c));
  ok(behind <= R / 2 + 1e-6, `the eye never trails the climb by more than half a riser (${behind.toFixed(3)} m)`);
  ok(Math.abs(cams.at(-1) - (RISERS * R + WALK.eyeHeight)) < 1e-3 && Math.abs(w.state.eyeY - (RISERS * R + WALK.eyeHeight)) < 1e-9,
    'and the eye settles at its standing height on the landing');
}

{
  // One step: the quick ease of T-3442, done within a quarter second.
  const { cams, grounds } = climb(1, 2);
  const at = grounds.findIndex(g => g > 0.1);
  ok(at > 0, 'the walk takes the single step');
  const settled = Math.round(0.25 * 24);
  ok(Math.abs(cams[at + settled] - (R + WALK.eyeHeight)) < 0.01, 'a lone step is eased out within a quarter second');
}

// T-4752: a raised 1871 sidewalk over the street (Sherman House).
// Descending must remain possible. The eye takes more than one frame,
// while the feet transfer to the actual street immediately.
for (const hz of [24, 60, 120]) {
  const camera = new THREE.PerspectiveCamera();
  const decks = decksFor(1);
  decks[0].y = 0.49;
  const w = createWalker({ camera, terrain: flat, footprints: [], decks,
    spawn: { local_e: 0, local_n: 1, yaw_deg: 180 } });
  const intent = createIntent();
  intent.forward = 1;
  let previous = WALK.eyeHeight + decks[0].y, left = 0, worst = 0;
  for (let i = 1; i <= hz; i++) {
    w.update(1 / hz, intent);
    const y = camera.position.y;
    worst = Math.max(worst, previous - y);
    if (!left && w.state.groundY === 0) left = i;
    if (left && i - left >= hz / 4) break;
    previous = y;
  }
  ok(left > 0 && w.state.groundY === 0, 'walk off the raised sidewalk');
  ok(worst < decks[0].y / 2, 'the eye descends by less than half the curb in a frame at ' + hz + ' Hz');
  ok(Math.abs(camera.position.y - WALK.eyeHeight) < 0.02, 'settled over the street in a quarter second');
}

console.log(`PASS: ${checks} checks — the eye glides up a flight, never trailing it, and a lone step is taken quickly`);
