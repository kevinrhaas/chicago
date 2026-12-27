#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4329 (People H44, round 9): the maid's hands round her broom as she sweeps. The independent
// review of 2026-12-26 (build-server pictures of dev 9cd753abe, run 51998593361, software WebGL,
// tools/people_review_shots.mjs on #3351: finger/mary-sweep-hand-f00..f07, mary-sweep-left-hand)
// saw her lower hand open with the broom handle passing through her palm, across the whole sweep.
// Drawn on the CPU from the same figure, the same page set-up and the same camera, dev shows the
// same picture, and what it is: the handle lies on the palm (0 to 1 mm into its skin) and the
// fingers stop beside it, their last bones 127-137 deg round it from the palm's side (90 is its side,
// 180 its far side), so from the palm side the handle crosses an open hand in front of the fingers.
// gripShape (human-actions.js) held the handle off the palm's furthest skin (MakeHuman's palm pad
// stands 25 mm off the finger bones) and closed each finger's joints together until it first met
// the handle. It now lets the pad give 8 mm and wraps each finger as far round the handle as it goes.
//
// Gated, on the real figure (reynolds_mary_1904_maid) set up as tools/human_task_strip.html sets
// it up (createHumanLayer, fixed level, facing east, stepped at 30 Hz), sweeping, at LOD0 and LOD1,
// two sweep cycles after the work is taken up, both hands on the handle every frame:
//   - closed round it: the fingers' last bones (index, middle, ring; the middle one of the three)
//     come round over the handle, at least OPEN_WRAP_DEG round it (people_motion_classify.mjs);
//   - contact, not penetration: a finger's middle and last bones' skin no more than FINGER_IN_M
//     inside the handle in 95% of frames (FINGER_MAX_M in any), and the handle no deeper into the
//     hand (the palm's pad and the fingers' roots) than PALM_IN_M;
//   - on the handle: the fist's grip point within 5 mm of the handle's axis;
//   - the H44 classifier, fed each frame's `palm` and `open` contacts for both hands, finds no
//     contact error; and finds the old open hand put back into that real trace (each hand's wrap at
//     dev's own, measured below), and a handle through the palm, at their frames.
//
//   node tools/test_people_broom_grip.mjs [--json FILE]
//
// Node only: CPU skinning (three's SkinnedMesh.getVertexPosition), nothing drawn by a GPU; no
// browser, device or person has looked at it (PEOPLE-REALISM.md).
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { geometryOnly, gltfLoader } from './horse_walk_v2.mjs';
import { classifyTrace, TH } from './people_motion_classify.mjs';

const args = process.argv.slice(2);
const jsonOut = args.includes('--json') ? args[args.indexOf('--json') + 1] : null;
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
const { TASKS } = await import(new URL('human-tasks.js', js));
const { parseVariationKit } = await import(new URL('human-variation.js', js));
hooks.deregister();

const ASSET = 'reynolds_mary_1904_maid', TASK = 'sweep', HZ = 30, DT = 1 / HZ;
const MM = 0.001;
// A finger's pad gives 3 mm (human-actions.js GRIP_FIT.press), and a skinned vertex 2.5 mm more
// (the fit reads a thinned skin, and the stroke eases the fingers between two fitted holds): through
// most frames (p95). FINGER_MAX_M in any frame: the fingers settling as the frames start (GRIP_SLEW).
const FINGER_IN_M = 0.0055, FINGER_MAX_M = 0.0075;
const GRIP_OFF_M = 0.005;
// Dev 9cd753abe as this file measures it (before the change; LOD0 / LOD1, both cycles): the fingers'
// last bones 127-137 deg round the handle (upper hand) and 127-134 (lower), lying beside it; the
// handle 0-1 mm into the palm, the fingers 1.6-5.4 mm. Put back into the real trace below as the old
// open hand: each hand's LOD0 middle.
const DEV_WRAP = { l: 132, r: 128 };

const loader = await gltfLoader();
const folder = new URL('assets/humans/web/', root);
const read = (n) => fs.readFile(new URL(n, folder));
const bytes = new Map();
for (const lod of [0, 1]) bytes.set(lod, geometryOnly(await read(`${ASSET}.lod${lod}.glb`)));
const kitBin = await read('hm08_variation_kit.bin');
const VARIATION = { kit: parseVariationKit(JSON.parse(await read('hm08_variation_kit.json')), kitBin.buffer.slice(kitBin.byteOffset, kitBin.byteOffset + kitBin.byteLength)),
  persons: JSON.parse(await read('hm08_variation_persons.json')).persons };
const assets = { async acquire(_id, lod) { return loader.parseAsync(bytes.get(lod).slice(0), ''); }, release() {}, async variation() { return VARIATION; }, dispose() {} };
const rafs = [];
globalThis.requestAnimationFrame = (fn) => { rafs.push(fn); return rafs.length; };
const drain = () => new Promise((r) => setImmediate(r));
async function settle() {
  for (let i = 0; i < 20000; i++) {
    await drain();
    if (rafs.length) { rafs.splice(0).forEach((f) => f()); continue; }
    if (!H.pendingBuilds()) { await drain(); if (!rafs.length && !H.pendingBuilds()) return; }
  }
  throw Error('builds never settled');
}

const FINGERS = ['index', 'middle', 'ring', 'pinky'];
/** Each skinned piece's vertices of hand `s` by part: `palm` (the hand bone's) and each finger bone's. */
function regions(body, s) {
  const out = [];
  body.traverse((m) => {
    if (!m.isSkinnedMesh || /^(eyes|hair|headwear|teeth|footwear|accessory__)/.test(m.material?.name ?? '')) return;
    const g = m.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, names = m.skeleton.bones.map((b) => b.name);
    const part = {};
    for (let i = 0; i < g.attributes.position.count; i++) {
      let best = -1, bw = 0, hand = 0;
      for (let k = 0; k < 4; k++) {
        const j = si.getComponent(i, k), w = sw.getComponent(i, k);
        if (names[j] === `hand_${s}`) hand += w;
        if (w > bw) { bw = w; best = j; }
      }
      const key = hand >= 0.5 ? 'palm' : bw >= 0.5 && new RegExp(`^(index|middle|ring|pinky|thumb)_0([123])_${s}$`).exec(names[best] ?? '');
      if (!key) continue;
      (part[key === 'palm' ? 'palm' : `${key[1]}${key[2]}`] ??= []).push(i);
    }
    if (Object.keys(part).length) out.push({ m, part });
  });
  return out;
}
const skinned = (regs, keys) => {
  const pts = [], v = new THREE.Vector3();
  for (const { m, part } of regs) for (const k of keys) for (const i of part[k] ?? []) { m.getVertexPosition(i, v); pts.push(v.clone().applyMatrix4(m.matrixWorld)); }
  return pts;
};
/** The broom's handle as drawn (task-props.js `handle`: a round stick along its part's +Y), world. */
function handleOf(actor) {
  let h = null;
  for (const g of Object.values(actor.taskState?.tools ?? {})) {
    g?.updateMatrixWorld(true);
    g?.traverse((m) => {
      const G = m.isMesh && m.geometry?.type === 'CylinderGeometry' ? m.geometry.parameters : null;
      if (!G || G.openEnded || G.radiusTop !== G.radiusBottom || G.radialSegments > 8 || m.scale.y < 4 * m.scale.x) return;
      const half = new THREE.Vector3(0, 0.5 * G.height, 0);
      const len = m.scale.y * G.height;
      if (h && h.len > len) return;
      h = { a: half.clone().negate().applyMatrix4(m.matrixWorld), b: half.applyMatrix4(m.matrixWorld), len,
        r: new THREE.Vector3().setFromMatrixColumn(m.matrixWorld, 0).length() * G.radiusTop };
    });
  }
  return h;
}
const closest = (p, a, b) => {
  const ab = b.clone().sub(a), t = THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / ab.lengthSq(), 0, 1);
  return a.clone().addScaledVector(ab, t);
};
const median = (a) => { const b = [...a].sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };

/**
 * Hand `s` on handle `h` now: how deep the handle is into the hand (palm and finger skin; `fingerIn`
 * the fingers alone), how far round the handle each finger's last bone has come (degrees from the
 * handle's palm side toward the fingers: the centroid of that bone's skin about the handle's axis,
 * square to it), and the fist's grip point off the axis.
 */
function measure(actor, regs, s, h) {
  const bone = (n) => actor.body.scene.getObjectByName(n).getWorldPosition(new THREE.Vector3());
  const ax = h.b.clone().sub(h.a).normalize();
  const radial = (p) => { const c = closest(p, h.a, h.b); return p.clone().sub(c); };
  let palmIn = 0, fingerIn = 0;
  // The palm with the fingers' roots (their first bones lie in the palm's pad); a finger's middle and last bones.
  for (const v of skinned(regs, ['palm', ...FINGERS.map((f) => `${f}1`)])) palmIn = Math.max(palmIn, h.r - radial(v).length());
  let fingerAt = null;
  for (const k of FINGERS.flatMap((f) => [`${f}2`, `${f}3`])) for (const v of skinned(regs, [k])) { const d = h.r - radial(v).length(); if (d > fingerIn) { fingerIn = d; fingerAt = k; } }
  // The handle's palm side: from its axis toward the palm's middle (the hand bone to the knuckles);
  // the fingers' side: from the wrist to the knuckles, square to both.
  const hand = bone(`hand_${s}`), knuckle = bone(`middle_01_${s}`);
  const toPalm = hand.clone().lerp(knuckle, 0.6).sub(closest(knuckle, h.a, h.b));
  toPalm.addScaledVector(ax, -toPalm.dot(ax)).normalize();
  const side = knuckle.clone().sub(hand);
  side.addScaledVector(ax, -side.dot(ax)).addScaledVector(toPalm, -side.dot(toPalm)).normalize();
  const wraps = {};
  for (const f of FINGERS) {
    const pts = skinned(regs, [`${f}3`]);
    const c = pts.reduce((a, v) => a.add(v), new THREE.Vector3()).multiplyScalar(1 / pts.length);
    const d = radial(c);
    let th = Math.atan2(d.dot(side), d.dot(toPalm)) * 180 / Math.PI;
    if (th < -60) th += 360;
    wraps[f] = th;
  }
  const g = actor.actions.gripFrame(s);
  return { in_m: Math.max(palmIn, fingerIn), palm_in_m: palmIn, finger_in_m: fingerIn, finger_at: fingerAt, wraps,
    wrap_deg: median([wraps.index, wraps.middle, wraps.ring]), off_m: g ? radial(g.pos).length() : Infinity };
}

async function run(lod) {
  const layer = H.createHumanLayer({ assets, tier: 'full', heightAt: () => 0 });
  const camera = new THREE.PerspectiveCamera(32, 1.6, 0.1, 60);
  camera.position.set(2.4, 1.4, 2.4); camera.lookAt(0, 0.9, 0); camera.updateMatrixWorld(true);
  const id = `hi_broom_grip_lod${lod}`;
  layer.add({ id, contract_version: 1, scene: '1904', appearance: { asset_id: ASSET }, placement: { local_e: 0, local_n: 0, heading_deg: 90, anchor: 'terrain' },
    animation: { clip: 'idle', loop: true, phase: 0 }, behaviour: { state: 'working' }, interaction: { selectable: false, radius_m: 0, opens: 'none' },
    lod: { policy: 'fixed', fixed: lod }, display: 'shown' }, { person: null });
  const a = layer.actors.find((x) => x.id === id);
  a.setTask(TASK); a.setState('working');
  for (let i = 0; i < 600 && !a.body; i++) { layer.update(0, camera, null, 0); await settle(); }
  assert(a.body, `lod${lod}: the figure never built`);
  // As the strip page and the review: 0.1 s, then 1.2 s at the work (taken up), then the frames.
  for (let i = 0; i < Math.round(1.3 * HZ); i++) layer.update(DT, camera, null, DT);
  assert.equal(a.lod, lod, `lod${lod}: drawn at level ${a.lod}`);
  const regs = { l: regions(a.body.scene, 'l'), r: regions(a.body.scene, 'r') };
  const n = Math.round(2 * TASKS[TASK].cycle * HZ), frames = [], rows = [];
  for (let i = 0; i < n; i++) {
    layer.update(DT, camera, null, DT);
    a.root.updateMatrixWorld(true);
    const h = handleOf(a), line = a.actions.taskLine;
    assert(h && line, `lod${lod} f${i}: no broom handle in both hands`);
    const contacts = [];
    const row = { f: i };
    for (const s of ['l', 'r']) {
      const m = measure(a, regs[s], s, h);
      row[s] = { ...m, top: line.top === s };
      contacts.push({ a: id, b: `${id}/broom@${s}`, kind: 'palm', part: s, in_m: +m.in_m.toFixed(6) });
      contacts.push({ a: id, b: `${id}/broom@${s}`, kind: 'open', part: s, wrap_deg: +m.wrap_deg.toFixed(3) });
    }
    rows.push(row);
    frames.push({ f: i, t: +((i + 1) * DT).toFixed(6), contacts, people: [{ id, on: true, w: 1, tier: 'figure', look: `${ASSET}.lod${lod}` }] });
  }
  layer.dispose();
  await settle();
  return { lod, rows, trace: { hz: HZ, source: `cpu ${ASSET} sweeping, lod${lod} @${HZ} Hz`, frames } };
}

const runs = [];
for (const lod of [0, 1]) runs.push(await run(lod));
const fail = [];
const summary = [];
for (const { lod, rows, trace } of runs) {
  for (const s of ['l', 'r']) {
    const at = (k) => rows.map((r) => r[s][k]);
    const wrap = at('wrap_deg'), fin = at('finger_in_m'), all = at('in_m'), off = at('off_m');
    const lo = Math.min(...wrap), hi = Math.max(...wrap);
    const line = `lod${lod} ${s === 'l' ? 'upper (left)' : 'lower (right)'} hand: fingers ${lo.toFixed(0)}-${hi.toFixed(0)} deg round the handle; `
      + `handle into the hand at most ${(Math.max(...all) / MM).toFixed(1)} mm (fingers ${(Math.max(...fin) / MM).toFixed(1)}, p95 ${([...fin].sort((x, y) => x - y)[Math.floor(0.95 * (fin.length - 1))] / MM).toFixed(1)}; palm ${(Math.max(...at('palm_in_m')) / MM).toFixed(1)}); grip point off the axis at most ${(Math.max(...off) / MM).toFixed(1)} mm`;
    console.log(line);
    summary.push(line);
    if (lo < TH.OPEN_WRAP_DEG) fail.push(`lod${lod} ${s}: the fingers only ${lo.toFixed(0)} deg round the handle (under ${TH.OPEN_WRAP_DEG}): an open hand`);
    const finP95 = [...fin].sort((x, y) => x - y)[Math.floor(0.95 * (fin.length - 1))];
    if (finP95 > FINGER_IN_M) fail.push(`lod${lod} ${s}: a finger ${(finP95 / MM).toFixed(1)} mm inside the handle in 5% of frames (over ${FINGER_IN_M / MM})`);
    if (Math.max(...fin) > FINGER_MAX_M) fail.push(`lod${lod} ${s}: a finger ${(Math.max(...fin) / MM).toFixed(1)} mm inside the handle (over ${FINGER_MAX_M / MM})`);
    if (Math.max(...all) > TH.PALM_IN_M) fail.push(`lod${lod} ${s}: the handle ${(Math.max(...all) / MM).toFixed(1)} mm into the hand (over ${TH.PALM_IN_M / MM})`);
    if (Math.max(...off) > GRIP_OFF_M) fail.push(`lod${lod} ${s}: the grip point ${(Math.max(...off) / MM).toFixed(1)} mm off the handle`);
  }
  const errs = classifyTrace(trace).errors.filter((e) => e.class === 'contact');
  if (errs.length) fail.push(`lod${lod}: classifier contact errors: ${errs.map((e) => `f${e.f} ${e.rule}`).join('; ')}`);
}

// The H44 classifier catches the old open hand put back into the real LOD0 trace (each hand's wrap
// at dev's, frames 10-30), and a handle through the palm (the lower hand 20 mm in, frames 40-44).
const broken = structuredClone(runs[0].trace);
for (let i = 10; i < 30; i++) for (const c of broken.frames[i].contacts) if (c.kind === 'open') c.wrap_deg = DEV_WRAP[c.part];
for (let i = 40; i < 45; i++) for (const c of broken.frames[i].contacts) if (c.kind === 'palm' && c.part === 'r') c.in_m = 0.02;
const caught = classifyTrace(broken).errors.filter((e) => e.class === 'contact');
const found = caught.map((e) => `${e.kind}@${e.f}`).sort();
console.log(`old open hand and a handle through the palm put back into the LOD0 trace: ${caught.length} contact errors (${caught.map((e) => `f${e.f} ${e.rule}`).join('; ')})`);
const want = ['open@12', 'open@12', 'palm@42'];
if (JSON.stringify(found) !== JSON.stringify(want)) fail.push(`the classifier should catch the old open hand (both hands) at frame 12 and the handle through the palm at frame 42; found ${found.join(', ') || 'nothing'}`);

if (jsonOut) await fs.writeFile(jsonOut, JSON.stringify({ ticket: 'T-4329', asset: ASSET, task: TASK, hz: HZ, bounds: { open_wrap_deg: TH.OPEN_WRAP_DEG, palm_in_m: TH.PALM_IN_M, finger_in_m: FINGER_IN_M, finger_max_m: FINGER_MAX_M, grip_off_m: GRIP_OFF_M },
  summary, runs: runs.map(({ lod, rows }) => ({ lod, rows })) }, null, 1));
for (const f of fail) console.log(`  FAIL ${f}`);
console.log(`T-4329 maid's hands round the broom, sweeping, LOD0 and LOD1: ${fail.length ? 'FAIL' : 'PASS'}`);
process.exit(fail.length ? 1 : 0);
