#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4322 (People H37, round 9): a walker's rear leg kicked out and a parcel floating free of his
// hands. The independent review of 2026-12-26 (build-server pictures of dev, software WebGL,
// tools/people_review_shots.mjs on #3351: groups/state-street-sunday-1871-f02) saw a newsboy on
// State Street, a bundle and a paper in his hands (human-tasks.js `papers`), turned toward the kerb
// with his rear leg out almost level behind him, the foot about 40 cm off the walk, and the bundle
// in the air behind him, clear of his hands. Drawn on the CPU from the same figure, three things in
// dev give those pictures, and each is fixed:
//
//   1. THE KICK. humans.js counts what human-spacing.js moves a walker aside (its step aside, turned
//      toward: T-4320 `steer`) as ground the feet walked, up to 3 m/s on top of the walk. Steps aside
//      summed over a frame (for the visitor, to give way, apart from someone coming by) of 1.6 m/s
//      or more on a boy walking at 1.3 m/s put the gait into a run's stride (human-gait.js RUN.toRun
//      2.05 m/s): a foot lifted 0.23-0.37 m (a walk's 0.13-0.15). Now a push adds no more than keeps
//      the gait under a run (humans.js PUSH_READ_M_S); the rest is carried with the planted feet.
//   2. THE PARCEL. The things in the hands (task-props.js) hang in the layer's group, put in the
//      hands as the figure is posed. human-spacing.js runs after the figures, so its step aside and
//      its turn left them behind every frame by however far it moved the figure; spacing letting a
//      figure go (`steer` back to 0 at once) swung him round without them: 0.22-0.78 m off the hand
//      here. They are now carried with the figure wherever it is put (humans.js carryTaskThings).
//   3. BOTH FEET UP. A level swapped in while the walk clip was on (a figure walking off from his
//      work, the camera coming or going) measured his legs in the clip's crouch (human-life.js bind:
//      his hip 4 cm low), and the work's pose easing off him lifted both feet 6-7 cm off the walk
//      for half a second. The legs are now measured as the body was made (its skin's bind pose).
//
// Gated, on real figures (createHumanLayer, auto levels, 20 Hz as the review steps the app), five
// walkers with a thing in the hands (a newsboy and a boy with papers, a driver with a shovel, the maid
// with her broom, a girl with a basket), each:
//   A. SHOVED: walking 20 m while spacing (as human-spacing.js would, after the figures each frame)
//      steps them aside at 1.8-3 m/s for 0.6 s at a time, and turns them 60 degrees round someone
//      coming (STEER_RATE_DEG_S, their walk slowed to its share along the way), once letting the turn
//      go at once (out of spacing's list): neither foot lifted more than SWING_MAX_M while walking, and each
//      thing in the hands no more than CARRY_MAX_M from where its hand holds it once spacing has moved
//      the figure (the place in the hand's own frame, before spacing and after);
//   B. SWAPPED AS THE WALK STARTS: at their work, then walking off as the camera goes from 6 m to
//      25 m (LOD0 to LOD1 in the walk's first frame): the lower foot never more than STANCE_MAX_M off where it stands.
// And a newsboy set to run (2.6 m/s) still runs (a foot lifted more than RUN_MIN_M): the cap is on the push.
//
//   node tools/test_people_stride_parcel.mjs [--json FILE]
//   node tools/test_people_stride_parcel.mjs --seconds 60   T-4742: the same shoves over and over for a minute's walk,
//       the eye 6 m behind, and how far each thing ever is from the joint of the hand that has it
//
// Node only: CPU poses, nothing drawn by a GPU; no browser, device or person has looked at it
// (PEOPLE-REALISM.md). What put the newsboy of f02 in the picture is not reproduced (the town's day,
// the crowd and spacing together): these are the three faults that draw what it shows.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { geometryOnly, gltfLoader } from './horse_walk_v2.mjs';

const args = process.argv.slice(2);
const jsonOut = args.includes('--json') ? args[args.indexOf('--json') + 1] : null;
const SECONDS = args.includes('--seconds') ? +args[args.indexOf('--seconds') + 1] : 12, LONG = SECONDS > 12;
const root = new URL('../', import.meta.url);
const js = new URL('renderers/web/js/', root);
const three = new URL('renderers/web/vendor/three-0.185.1/', root);
const hooks = registerHooks({ resolve(spec, ctx, next) {
  if (spec === 'three') return { url: new URL('three.module.js', three).href, shortCircuit: true };
  if (spec.startsWith('three/addons/')) return { url: new URL(spec.slice(6), three).href, shortCircuit: true };
  return next(spec, ctx);
} });
const THREE = await import(new URL('three.module.js', three));
const H = await import(new URL('humans.js', js));
const { parseVariationKit } = await import(new URL('human-variation.js', js));
const SP = await import(new URL('human-spacing.js', js));
hooks.deregister();

const HZ = 20, DT = 1 / HZ;
// How high a foot is lifted, its ankle over where it stands still: shoved, 0.16-0.19 m with this
// change (the most in the step out of a turn round someone), 0.23-0.37 in dev; a run's 0.37.
const SWING_MAX_M = 0.21;
// The lower foot as the walk starts on a level just swapped in: 0.002-0.034 m over where it stands
// still with this change (heel-off), 0.061-0.070 in dev (both feet off the walk).
const STANCE_MAX_M = 0.045;
// Spacing's own step may land between the hand and the thing by a few mm of rounding, no more.
const CARRY_MAX_M = 0.01;
const RUN_MIN_M = 0.28;
const WALKERS = [
  { asset: 'teen_boy_1904', task: 'papers' },
  { asset: 'child_boy_1904', task: 'papers' },
  { asset: 'anonymous_working_driver_1904', task: 'shovel' },
  { asset: 'reynolds_mary_1904_maid', task: 'sweep' },
  { asset: 'teen_girl_1904', task: 'basket' },
];

const loader = await gltfLoader();
const folder = new URL('assets/humans/web/', root);
const read = (n) => fs.readFile(new URL(n, folder));
const kitBin = await read('hm08_variation_kit.bin');
const VARIATION = { kit: parseVariationKit(JSON.parse(await read('hm08_variation_kit.json')), kitBin.buffer.slice(kitBin.byteOffset, kitBin.byteOffset + kitBin.byteLength)),
  persons: JSON.parse(await read('hm08_variation_persons.json')).persons };
const rafs = [];
globalThis.requestAnimationFrame = (fn) => { rafs.push(fn); return rafs.length; };
const drain = () => new Promise((r) => setImmediate(r));
async function settle() {
  for (let i = 0; i < 20000; i++) {
    await drain();
    if (rafs.length) { rafs.splice(0).forEach((f) => f()); continue; }
    if (!H.pendingBuilds()) { await drain(); if (!rafs.length && !H.pendingBuilds()) return; }
  }
}

const W = new THREE.Vector3(), V = new THREE.Vector3(), M = new THREE.Matrix4();
async function figure(asset) {
  const bytes = new Map();
  for (const lod of [0, 1, 2, 3]) bytes.set(lod, geometryOnly(await read(`${asset}.lod${lod}.glb`)));
  const assets = { async acquire(_id, lod) { return loader.parseAsync(bytes.get(lod).slice(0), ''); }, release() {}, async variation() { return VARIATION; }, dispose() {} };
  const layer = H.createHumanLayer({ assets, tier: 'full', heightAt: () => 0 });
  const scene = new THREE.Scene(); scene.add(layer.group);
  const camera = new THREE.PerspectiveCamera(55, 1.6, 0.1, 400);
  const camAt = (e, n) => { camera.position.set(e, 1.62, -n); camera.updateMatrixWorld(true); };
  camAt(0, -6);
  layer.add({ id: asset, contract_version: 1, scene: '1871', appearance: { asset_id: asset }, placement: { local_e: 0, local_n: 0, heading_deg: 0, anchor: 'terrain' },
    animation: { clip: 'idle', loop: true, phase: 0 }, behaviour: { state: 'standing' }, interaction: { selectable: false, radius_m: 0, opens: 'none' },
    lod: { policy: 'auto' }, display: 'shown' }, { person: null });
  const a = layer.actors.find((x) => x.id === asset);
  for (let i = 0; i < 300 && !a.body; i++) { layer.update(0, camera, null, 0); await settle(); }
  assert(a.body, `${asset}: no body`);
  a.root.updateMatrixWorld(true);
  const ankle = Math.min(...['l', 'r'].map((s) => a.body.scene.getObjectByName(`foot_${s}`).getWorldPosition(W).y));
  // One app frame: what was built lands (between frames, as pumpBuilds does), then the figures.
  const frame = async () => { await settle(); layer.update(DT, camera, null, DT); a.root.updateMatrixWorld(true); };
  // Each foot's ankle over where it stands still (standing idle, before anything).
  const feet = () => ['l', 'r'].map((s) => a.body.scene.getObjectByName(`foot_${s}`).getWorldPosition(W).y - ankle);
  // Each thing in the hands, where it is in its hand's own frame.
  const inHand = () => {
    const out = {};
    for (const [side, g] of Object.entries(a.taskState?.tools ?? {})) {
      if (!g?.visible) continue;
      const hand = a.body.scene.getObjectByName(`hand_${side}`);
      hand.updateWorldMatrix(true, false); g.updateWorldMatrix(true, false);
      out[side] = V.setFromMatrixPosition(g.matrixWorld).applyMatrix4(M.copy(hand.matrixWorld).invert()).clone();
    }
    return out;
  };
  return { layer, camera, camAt, a, frame, feet, inHand };
}

async function shoved({ asset, task }) {
  const f = await figure(asset), { a } = f;
  a.setTask(task); a.setState('working');
  for (let i = 0; i < HZ; i++) await f.frame();
  a.walkPath([{ e: 0, n: 0 }, { e: 0, n: LONG ? 1.3 * SECONDS + 5 : 20 }], { speed: 1.3 });
  a.setState('walking');
  // Spacing's windows: [first frame, frames, kind, m/s east (+) or west (-) | degrees, let go at once].
  // A push (apart from someone, out of the visitor's way, giving way: steps aside summed) moves them
  // sideways as they walk on; a steer (anticipate: a way round someone coming) turns them toward
  // it and slows their walk to its share along the way (paceK = cos), as human-spacing.js does.
  const windows = [[20, 12, 'push', 2.4], [60, 16, 'steer', 60], [100, 12, 'push', 3.0], [140, 16, 'steer', -60, true], [180, 12, 'push', -1.8]];
  let hi = 0, carry = 0, carryAt = null, frames = 0, near = Infinity, far = 0;
  const steerMost = SP.STEER_RATE_DEG_S * DT;
  for (let t = 0; t < SECONDS * HZ && !a.path?.arrived; t++) {
    const i = LONG ? t % 210 : t;
    if (LONG) f.camAt(0, a.n - 6);
    await f.frame();
    frames++;
    if (a.state === 'walking') hi = Math.max(hi, ...f.feet());
    const held = f.inHand();
    for (const v of Object.values(held)) { near = Math.min(near, v.length()); far = Math.max(far, v.length()); }
    // human-spacing.js, after the figures.
    const w = windows.find(([at, n]) => i >= at && i < at + n);
    const ease = (now, want, most) => now + Math.max(-most, Math.min(most, want - now));
    const steer = w?.[2] === 'steer' ? w[3] : 0;
    a.steer = ease(a.steer ?? 0, steer, steerMost);
    if (windows.some(([at, n, , , snap]) => snap && i === at + n)) a.steer = 0;   // let go of: out of spacing's list
    a.paceK = Math.cos((a.steer * Math.PI) / 180);
    let side = Math.sin((a.steer * Math.PI) / 180) * 1.3 * DT;
    if (w?.[2] === 'push') side += w[3] * DT;
    if (side) a.spaceE = Math.max(-SP.MAX_M, Math.min(SP.MAX_M, (a.spaceE ?? 0) + side));
    else { const off = Math.abs(a.spaceE ?? 0); a.spaceE = off > 0 ? Math.sign(a.spaceE) * Math.max(0, off - SP.RELAX_M_S * DT) : 0; }
    a.place();
    a.root.updateMatrixWorld(true);
    const after = f.inHand();
    for (const side of Object.keys(held)) {
      if (!after[side]) continue;
      const d = held[side].distanceTo(after[side]);
      if (d > carry) { carry = d; carryAt = { frame: t, side }; }
    }
  }
  f.layer.dispose?.();
  return { hi: +hi.toFixed(3), carry: +carry.toFixed(3), carryAt, frames, hand_m: [+near.toFixed(3), +far.toFixed(3)] };
}

async function swapped({ asset, task }) {
  const f = await figure(asset), { a } = f;
  a.setTask(task); a.setState('working');
  for (let i = 0; i < 3 * HZ; i++) await f.frame();
  assert.equal(a.lod, 0, `${asset}: at LOD0 at its work`);
  a.walkPath([{ e: 0, n: 0 }, { e: 0, n: 20 }], { speed: 1.3 });
  a.setState('walking');
  let lo = 0, lods = new Set();
  for (let i = 0; i < 1.5 * HZ; i++) {
    f.camAt(1.5, a.n + 25);
    await f.frame();
    lods.add(a.lod);
    lo = Math.max(lo, Math.min(...f.feet()));
  }
  f.layer.dispose?.();
  return { lo: +lo.toFixed(3), lods: [...lods] };
}

async function running() {
  const f = await figure('teen_boy_1904'), { a } = f;
  a.setTask('papers'); a.setState('working');
  for (let i = 0; i < HZ; i++) await f.frame();
  a.walkPath([{ e: 0, n: 0 }, { e: 0, n: 30 }], { speed: 2.6 });
  a.setState('walking');
  let hi = 0;
  for (let i = 0; i < 4 * HZ; i++) { f.camAt(1.5, a.n - 5); await f.frame(); hi = Math.max(hi, ...f.feet()); }
  f.layer.dispose?.();
  return { hi: +hi.toFixed(3) };
}

const rows = [];
const fails = [];
for (const w of WALKERS) {
  const A = await shoved(w), B = await swapped(w);
  rows.push({ ...w, shoved: A, swapped: B });
  console.log(`${w.asset.padEnd(32)} ${w.task.padEnd(7)} shoved: foot lifted up to ${A.hi.toFixed(3)} m, thing off its hand ${A.carry.toFixed(3)} m` +
    `${A.carryAt ? ` (frame ${A.carryAt.frame}, ${A.carryAt.side})` : ''}${LONG ? `, ${A.hand_m.join('-')} m from the hand's joint for ${(A.frames / HZ).toFixed(0)} s` : ''}; swapped as the walk starts (LOD ${B.lods.join('>')}): lower foot up to ${B.lo.toFixed(3)} m`);
  if (!(A.hi <= SWING_MAX_M)) fails.push(`${w.asset}: shoved, a foot ${A.hi} m up (a run's stride), over ${SWING_MAX_M}`);
  if (!(A.carry <= CARRY_MAX_M)) fails.push(`${w.asset}: shoved, the ${w.task} thing ${A.carry} m off its hand, over ${CARRY_MAX_M}`);
  if (!(B.lo <= STANCE_MAX_M)) fails.push(`${w.asset}: swapped as the walk starts, both feet ${B.lo} m up, over ${STANCE_MAX_M}`);
  if (!B.lods.includes(1)) fails.push(`${w.asset}: the swap to LOD1 did not happen (${B.lods.join(',')})`);
}
const R = await running();
console.log(`teen_boy_1904 running at 2.6 m/s: foot lifted up to ${R.hi.toFixed(3)} m`);
if (!(R.hi >= RUN_MIN_M)) fails.push(`a newsboy set to run at 2.6 m/s no longer runs (feet ${R.hi} m, under ${RUN_MIN_M})`);
if (jsonOut) await fs.writeFile(jsonOut, JSON.stringify({ hz: HZ, bounds: { SWING_MAX_M, STANCE_MAX_M, CARRY_MAX_M, RUN_MIN_M }, rows, running: R, fails }, null, 1));
if (fails.length) { console.error(`FAIL test_people_stride_parcel\n  ${fails.join('\n  ')}`); process.exit(1); }
console.log(`PASS test_people_stride_parcel: ${WALKERS.length} walkers, shoved and swapped; the run still runs`);
