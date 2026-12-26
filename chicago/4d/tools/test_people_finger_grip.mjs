#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4329 (People H44): the maid's finger. The Mac browser check of 2026-12-24 (dev 40cb762c6)
// counted the 1904 maids' right little finger stepping about 41 deg in one frame 231 times; the
// CPU ratchet (tools/qa_people_motion_cpu.mjs) had the same step in the maid's brush walk
// (pinky_03_r 41.1 deg, 4 times at 30 Hz and twice at 120 Hz). The cause: the hold on a handle
// changed its slant across the palm between two of human-actions.js ROLL.slants in one frame, and
// gripShape's finger curls for the two slants differ (the whole little finger 23, 37 and 41 deg at
// its three joints), so the finger flipped between two fixed curls. T-4307 (merged after that
// check) eases the slant, mixes the two shapes and holds every finger joint on a handle to
// GRIP_SLEW. This keeps it from coming back, and covers one way in that T-4307 left open:
// a new level's bind reset the eased fingers, so the first frame of a level showed its own fit
// at once (lod3's simplified skin closes the pinky 8-23 deg less: 32.7 deg in one frame, lod3
// back to lod2, until the bind kept them).
//
// Gated, on the real 1904 maid body (reynolds_mary_1904_maid, LOD0 unless swapped) carrying her
// brush (scrub), shouldered broom (sweep) and pail (water):
//   - every finger and thumb joint of the holding hand turns no more than GRIP_SLEW.rate x dt in a
//     frame (dt as human-actions.js apply clamps it, to 0.1 s), walking with it at 30 and 120 Hz,
//     working at the brush in place, and on a browser-like clock (two-frame skips, a 100 ms stall);
//   - the same through level swaps mid-walk, lod0 -> 1 -> 2 -> 3 -> 2 -> 1 -> 0, at 30 Hz;
//   - the motion classifier (people_motion_classify.mjs) finds no pose error on a finger in the
//     brush walk, and finds the old defect when it is put back into that real trace (the little
//     finger's joints flipped to the other slant's curl as measured at 40cb762c6), at each flip.
//
//   node tools/test_people_finger_grip.mjs
//
// Node only: CPU pose, nothing drawn; no browser, GPU or device run (PEOPLE-REALISM.md).
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { geometryOnly, gltfLoader } from './horse_walk_v2.mjs';
import { classifyTrace } from './people_motion_classify.mjs';

const root = new URL('../', import.meta.url);
const web = new URL('renderers/web/', root);
const three = new URL('vendor/three-0.185.1/', web);
const hooks = registerHooks({ resolve(spec, ctx, next) {
  if (spec === 'three') return { url: new URL('three.module.js', three).href, shortCircuit: true };
  if (spec.startsWith('three/addons/')) return { url: new URL(spec.slice(6), three).href, shortCircuit: true };
  return next(spec, ctx);
} });
const THREE = await import(new URL('three.module.js', three));
const { HumanActor } = await import(new URL('js/humans.js', web));
const { GRIP_SLEW } = await import(new URL('js/human-actions.js', web));
const { parseVariationKit } = await import(new URL('js/human-variation.js', web));
const { TASKS } = await import(new URL('js/human-tasks.js', web));
hooks.deregister();

const ASSET = 'reynolds_mary_1904_maid';
const DEG = 180 / Math.PI, EPS_DEG = 0.05;
const loader = await gltfLoader();
const folder = new URL('assets/humans/web/', root);
const read = (name) => fs.readFile(new URL(name, folder));
const { buffer, byteOffset, byteLength } = await read('hm08_variation_kit.bin');
const variation = {
  kit: parseVariationKit(JSON.parse(await read('hm08_variation_kit.json')), buffer.slice(byteOffset, byteOffset + byteLength)),
  persons: JSON.parse(await read('hm08_variation_persons.json')).persons,
};
const gltfs = [];
for (const lod of [0, 1, 2, 3]) gltfs[lod] = await loader.parseAsync(geometryOnly(await read(`${ASSET}.lod${lod}.glb`)), '');

const FINGERS = (s) => ['index', 'middle', 'ring', 'pinky', 'thumb'].flatMap((f) => ['01', '02', '03'].map((k) => `${f}_${k}_${s}`));
// The fingers and thumb (not hand_r: the shouldered broom's wrist flips at the walk's start are
// qa_people_motion_cpu's baseline, a held-carry arm item, not the grip).
const FINGER = /^(index|middle|ring|pinky|thumb)_0[123]_[lr]$/;
const r6 = (x) => +x.toFixed(6);

/**
 * One run: the maid given `task`, walking 4 m (or working in place), `frames` frames on the clock
 * `dtAt(i)`, levels swapped at `swaps[i]`. Returns the worst finger step against its ceiling, and a
 * classifier trace of every bone.
 */
function run({ task, hz, seconds = 4, work = false, dtAt = () => 1 / hz, swaps = {} }) {
  const instance = { id: `hi_finger_${task}`, scene: '1904', appearance: { asset_id: ASSET }, lod: { policy: 'fixed', fixed: 0 },
    placement: { local_e: -10, local_n: 0, heading_deg: 90, anchor: 'terrain' }, animation: { clip: 'idle', loop: true, phase: 0 },
    behaviour: { state: 'standing' }, display: 'shown' };
  const actor = new HumanActor({ instance, assets: { release() {} } });
  const world = new THREE.Group();
  world.add(actor.root);
  actor.show(actor.build(gltfs[0], 0, variation));
  const camera = new THREE.Vector3(-10, 2.6, 8);
  if (work) actor.setState('working');
  assert(actor.setTask(task) && actor.task === task, `${task}: not a task`);
  actor.update(0, camera);
  if (!work) actor.walkPath([{ e: -10, n: 0 }, { e: -6, n: 0 }], { speed: null });
  const T = TASKS[task], sides = Object.keys((actor.dressed && T.skirt?.tool) || T.tool || {});
  assert(sides.length, `${task}: no hand holds anything`);
  const names = sides.flatMap(FINGERS);
  const skeleton = () => actor.body.meshes.find((m) => m.skeleton?.bones?.length).skeleton;
  let prev = null, t = 0;
  const worst = { deg: 0, cap: 0, bone: null, f: 0, over: 0, swap: 0, excess: -Infinity };
  const frames = [];
  const n = Math.round(seconds * hz);
  for (let i = 1; i <= n; i++) {
    const swap = swaps[i];
    if (swap !== undefined) actor.show(actor.build(gltfs[swap], swap, variation));
    const dt = dtAt(i);
    actor.update(dt, camera);
    world.updateMatrixWorld(true);
    t += dt;
    const bones = skeleton().bones;
    const q = names.map((name) => bones.find((b) => b.name === name)?.quaternion.clone());
    assert(q.every(Boolean), `${task}: a finger bone is missing`);
    // What human-actions.js apply lets a finger on a handle turn in this frame.
    const cap = GRIP_SLEW.rate * Math.min(dt, 0.1) * DEG + EPS_DEG;
    if (prev) {
      q.forEach((x, k) => {
        const d = x.angleTo(prev[k]) * DEG;
        if (d > cap) worst.over++;
        // The worst against its own frame's ceiling (a frame's ceiling follows its dt).
        if (d - cap > worst.excess) Object.assign(worst, { deg: d, cap, bone: names[k], f: i, excess: d - cap });
        if (swap !== undefined) worst.swap = Math.max(worst.swap, d);
      });
    }
    prev = q;
    const pose = {};
    for (const b of bones) if (b.name) pose[b.name] = [r6(b.quaternion.x), r6(b.quaternion.y), r6(b.quaternion.z), r6(b.quaternion.w)];
    frames.push({ f: i, t: r6(t), people: [{ id: instance.id, on: true, w: 1, tier: 'figure', look: `${ASSET}.lod${actor.lod ?? 0}`,
      gait: actor.gait ? { mode: actor.gait.mode, phase: r6(actor.gait.phase), weight: r6(actor.gait.weight), run: r6(actor.gait.run) } : null, pose }] });
  }
  actor.dispose();
  return { worst, sides, trace: { hz, source: `cpu ${ASSET} ${work ? 'working at' : 'walking with'} ${task} @${hz} Hz`, frames } };
}

const report = (label, r) => console.log(`${label}: hands ${r.sides.join('')}, finger step nearest its ceiling ${r.worst.deg.toFixed(1)} deg (${r.worst.bone} f${r.worst.f}, ceiling ${r.worst.cap.toFixed(1)})${r.worst.swap ? `, at level swaps ${r.worst.swap.toFixed(1)} deg` : ''}; over ${r.worst.over}`);
const runs = [];
const gate = (label, opts) => {
  const r = run(opts);
  report(label, r);
  assert.equal(r.worst.over, 0, `${label}: ${r.worst.bone} turned ${r.worst.deg.toFixed(1)} deg in frame ${r.worst.f}, over GRIP_SLEW's ${r.worst.cap.toFixed(1)}`);
  runs.push([label, r]);
  return r;
};

// Walking with each thing, at the audit's two clocks; working at the brush; a browser-like clock.
const brush30 = gate('scrub walk @30', { task: 'scrub', hz: 30 });
for (const task of ['scrub', 'sweep', 'water']) for (const hz of task === 'scrub' ? [120] : [30, 120]) gate(`${task} walk @${hz}`, { task, hz });
gate('scrub work @30', { task: 'scrub', hz: 30, work: true });
gate('scrub walk, browser clock', { task: 'scrub', hz: 60, dtAt: (i) => (i % 37 === 0 ? 0.1 : i % 3 ? 1 / 60 : 2 / 60) });
// Level swaps mid-walk with the brush in hand (frame -> level, at 30 Hz).
const swapped = gate('scrub walk, levels 0-1-2-3-2-1-0 @30', { task: 'scrub', hz: 30, swaps: { 30: 1, 45: 2, 60: 3, 75: 2, 90: 1, 105: 0 } });
assert(swapped.worst.swap > 0, 'the level swaps were not exercised');

// The classifier: no hand bone snaps in the brush walk ...
const handErrors = (r) => r.errors.filter((e) => e.class === 'pose' && FINGER.test(e.bone ?? ''));
for (const [label, r] of runs) {
  if (label.includes('browser')) continue;   // its clock skips on purpose: the classifier reads that as timing
  const found = handErrors(classifyTrace(r.trace));
  assert.equal(found.length, 0, `${label}: classifier pose errors on the fingers: ${found.map((e) => `f${e.f} ${e.rule}`).join('; ')}`);
}
// ... and the old defect, put back into that real trace, is caught at each flip: the little finger
// held at the other slant's curl for a stretch of frames (40cb762c6: pinky_01/02/03_r 23.1, 37.2 and
// 41.1 deg further closed, about the finger's own X, flipped at frames 15, 25, 31 of the 30 Hz walk).
const FLIP = { pinky_01_r: 23.1, pinky_02_r: 37.2, pinky_03_r: 41.1 };
const flips = [[15, 25], [31, 45], [70, 80]];
const broken = structuredClone(brush30.trace);
const turn = (q, deg) => new THREE.Quaternion(...q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -deg / DEG));
for (const [a, b] of flips) for (let i = a; i < b; i++) {
  const pose = broken.frames[i - 1].people[0].pose;
  for (const [bone, deg] of Object.entries(FLIP)) { const q = turn(pose[bone], deg); pose[bone] = [q.x, q.y, q.z, q.w].map(r6); }
}
const caught = handErrors(classifyTrace(broken));
const at = caught.map((e) => e.f).sort((x, y) => x - y);
console.log(`old pinky flip put back into the brush walk: ${caught.length} classifier pose errors on the fingers, at frames ${at.join(', ')} (${caught[0]?.rule ?? 'none'})`);
assert.deepEqual(at, flips.flat(), 'the classifier must catch the old little-finger flip at each of its frames');
assert(caught.every((e) => /^pinky_0[123]_r$/.test(e.bone)), 'caught on the little finger');

console.log(`T-4329 maid's finger: ${runs.length} runs, every finger on the brush, broom and pail within GRIP_SLEW (${(GRIP_SLEW.rate * DEG).toFixed(0)} deg/s) a frame, through level swaps; the old flip caught: PASS`);
