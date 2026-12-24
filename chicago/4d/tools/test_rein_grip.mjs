// SPDX-License-Identifier: GPL-3.0-or-later
// T-4307 (People H21): a rider's hands closed on the reins (renderers/web/js/rein-grip.js,
// rider-pose.js `reins`, saddlery.js `grips`), measured at 60 Hz from pickup through release.
//
// Fixture: every figure that rides (saddle_horses.json: the years' riders, the town's riders,
// the staged riders and the side-saddle bodies), at the riding level (lod1) and the coarse one
// (lod2), loaded from assets/humans/web with their own skin, seated by rider-pose.js on a
// fitted seat (saddle_horses.json `fit`, the body's own) that rises and falls 2 cm twice a
// stride, moving with the horse by riding.js riderLife (deterministic seed), 0.35 s picking
// the reins up (hold 0 -> 1), 1.5 s at the walk, 1.5 s at the trot, 0.35 s letting them go.
// Every frame the hands' skin is skinned on the CPU (three's SkinnedMesh.getVertexPosition)
// and measured against the rein's way through the fist (rider-pose.js rootFrame `grips`):
//
//   - palm error: the rein's centre to the palm's skin under the socket, less the rein's
//     radius (held frames); p95 under 10 mm, and every held frame finds the palm;
//   - no inverted palm: once half held, the palm faces the other hand and the thumb is up;
//   - no open rein hand: every finger's middle or last bone's skin within 10 mm of the rein;
//   - no missed handoff: once half held the rein's end is the socket, every frame;
//   - no knuckle or finger through the rein (skin inside its core, 1.5 mm vertex tolerance)
//     and no fingertip through the palm (3 mm);
//   - the fingers' bends within Napier's limits, the wrist within its ranges, and all 15
//     finger and thumb joints moved when held (the 16 December review found none moved);
//   - at hold 0 the hands are exactly as rider-pose.js left them (board-climb.js unchanged).
// And the metric's own cases: the baseline (no grip; the rein at the middle knuckle as before)
// is caught as an open hand with the rein off the palm, and a hand turned palm-out is caught.
//
// Getting down (T-4307 round 2): on the real horse and its fitted tack (saddlery.js fitTack, the
// 1904 saddle, the side saddle for the side-saddle bodies), each figure held on its reins, then
// let go as riding.js does before a rider gets down (rein-grip.js letGo, REIN_LET_GO.s at 60 Hz),
// then stood down (rider-pose.js release, the tack's empty saddle). Measured every frame:
//   - the hands open with no jump: no finger, thumb or wrist joint turns more than 10 degrees a
//     frame, and once let go every finger joint is the standing clip's;
//   - the reins leave the hands with no jump: the drawn rein's end (saddlery.js, its last ring)
//     moves at most 30 mm a frame, onto the neck, and the last let-go frame is the empty
//     saddle's rein to the millimetre (getting down moves no rein);
//   - while a rein is on its way it stays on the hand's path (never back at the knuckle bone),
//     and no finger, thumb or palm skin is inside the drawn rein's core (1.5 mm tolerance);
//   - the baseline, getting down at once as before, is caught by the same two jump measures.
//
// Limitations: CPU linear-blend skinning of the loaded GLB (no shader-side cloth or sleeve
// fitting), a fitted seat in place of the horse's trunk, no glove folds, no visual review. The
// owner's visual review in motion and device checks stay open (PEOPLE-REALISM.md).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import { performance } from 'node:perf_hooks';

const here = new URL('../', import.meta.url);
const read = rel => fs.readFileSync(new URL(rel, here));
const vendor = new URL('renderers/web/vendor/three-0.185.1/', here).href;
const hooks = registerHooks({ resolve: (s, c, next) => s === 'three' ? { url: vendor + 'three.module.js', shortCircuit: true }
  : s.startsWith('three/addons/') ? { url: vendor + 'addons/' + s.slice(13), shortCircuit: true } : next(s, c) });
const THREE = await import(vendor + 'three.module.js');
const { clone } = await import(vendor + 'addons/utils/SkeletonUtils.js');
const { createRiderPose, saddleTargets } = await import('../renderers/web/js/rider-pose.js');
const { REIN_GRIP, REIN_LET_GO, letGo } = await import('../renderers/web/js/rein-grip.js');
const riding = await import('../renderers/web/js/riding.js');
const { fitTack } = await import('../renderers/web/js/saddlery.js');
const { gltfLoader, geometryOnly } = await import('./horse_walk_v2.mjs');
hooks.deregister();

let checks = 0;
const ok = (cond, msg) => { assert(cond, msg); checks++; };
const config = JSON.parse(read('data/transport/riding/saddle_horses.json'));
const person = JSON.parse(read('data/humans/visitor_person.json'));
const HZ = 60, PICK = riding.REIN_PICKUP_S, RIDE = 3, LET = riding.REIN_PICKUP_S;
const MM = 0.001, R = REIN_GRIP.rein, DEG = Math.PI / 180;
const FINGERS = ['index', 'middle', 'ring', 'pinky'];
const LIMITS = [80, 105, 75];   // Napier (human-actions.js GRIP.limits), degrees

// Every body that rides, in any year (test_riding.mjs's set, by name).
const assets = new Set(process.env.RIDER_ASSETS ? process.env.RIDER_ASSETS.split(',') : [
  ...Object.values(config.rider.assets), ...(config.riders ?? []).map(r => r.asset),
  ...Object.values(config.rider.also ?? {}).flat(), ...Object.keys(config.fit.bodies ?? {}),
  ...Object.keys(config.fit.side?.bodies ?? {})]);
const sideBodies = new Set(Object.keys(config.fit.side?.bodies ?? {}));
const lods = (process.env.RIDER_LODS ?? `${config.rider.lod},2`).split(',').map(Number);
ok((process.env.RIDER_ASSETS || assets.size >= 8) && (process.env.RIDER_LODS || lods.includes(config.rider.lod)), `the riders (${assets.size}) at the riding level and the coarse one`);

// The town's riders, the visitor and staged riders all take up their reins as riding.js poses them.
ok(/reins: r\.reins/.test(read('renderers/web/js/riding.js').toString()) && /rider\?\.grips\?\.\[r\.side\]/.test(read('renderers/web/js/saddlery.js').toString()),
  'riding.js poses its riders with the reins taken up, and saddlery.js draws each rein through the fist');

const loader = await gltfLoader();
// The real horse and the tack on it, astride and aside (riding.js tackFor), for getting down.
const horseSpec = JSON.parse(read('data/transport/driven/loops.json')).horse_models[config.horse_model];
const horseScene = (await loader.parseAsync(geometryOnly(read('renderers/web/' + horseSpec.file)), '')).scene;
const tacked = {};
for (const [k, row] of [['astride', null], ['side', { tack: config.side_saddle?.tack?.['1904'] }]]) {
  if (k === 'side' && !row.tack) continue;
  const root = clone(horseScene); root.updateMatrixWorld(true);
  tacked[k] = { root, tack: fitTack(root, riding.tackFor(config, '1904', row)) };
}
ok(letGo(0).hold === 1 && letGo(0).drop === 0 && letGo(1).hold === 0 && letGo(1).drop === 1
  && letGo(REIN_LET_GO.slide[0]).drop === 0 && letGo(REIN_LET_GO.open).hold === 0 && letGo(REIN_LET_GO.lift[0]).lift === 0 && letGo(1).lift === 1
  && REIN_LET_GO.lift[0] < REIN_LET_GO.open && REIN_LET_GO.slide[0] >= REIN_LET_GO.lift[0], 'the let-go: hands open, the reins come off the palms, then slide, 0 to 1');
// riding.js lets the reins go before a stage rider gets down, and jaunt-stage.js holds the figure up meanwhile.
{
  const rs = read('renderers/web/js/riding.js').toString(), js = read('renderers/web/js/jaunt-stage.js').toString();
  ok(/reins: r\.reins \* lg\.hold, transfer, drop: lg\.drop, lift: lg\.lift/.test(rs) && /r\.letting = true; return false;/.test(rs) && /unseat\(null, \{ now: true \}\)/.test(rs)
    && /h\.unseat\(parent\) === false/.test(js) && /return letting;/.test(js), 'riding.js lets go of the reins before getting down; jaunt-stage.js waits for it');
}
const LETGO = { joint: 10 * DEG, rein: 0.03 };
const reinWays = (tack) => {
  // Each drawn rein's centre line (the middle of each ring of its 4-sided tube), world, by side.
  const out = {};
  tack.parts.free.children.filter(c => c.name === 'tack:rein').forEach((m, i) => {
    const P = m.geometry.attributes.position, pts = [];
    for (let k = 0; k + 3 < P.count; k += 4) {
      const c = new THREE.Vector3();
      for (let j = 0; j < 4; j++) c.add(new THREE.Vector3().fromBufferAttribute(P, k + j));
      pts.push(c.multiplyScalar(0.25).applyMatrix4(m.matrixWorld));
    }
    out[i === 0 ? 'l' : 'r'] = pts;
  });
  return out;
};
const allLet = { through: 0, frames: 0, joint: 0, rein: 0, core: 0, end: 0, baseJoint: Infinity, baseRein: Infinity };
// A seeded random for riderLife, so the run is the same every time.
const seeded = seed => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const holdAt = t => t < PICK ? smooth(t / PICK) : t < PICK + RIDE ? 1 : smooth(1 - (t - PICK - RIDE) / LET);

function regions(meshes, s) {
  // Per skinned mesh: the vertices of this hand, by part (palm, each finger's 02/03, the thumb's).
  const out = [];
  for (const m of meshes) {
    if (/^(eyes|hair|headwear|teeth)/.test(m.material?.name ?? '')) continue;
    const g = m.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, names = m.skeleton.bones.map(b => b.name);
    const part = {};
    for (let i = 0; i < g.attributes.position.count; i++) {
      let best = -1, bw = 0, hand = 0;
      for (let k = 0; k < 4; k++) {
        const j = si.getComponent(i, k), w = sw.getComponent(i, k);
        if (names[j] === `hand_${s}`) hand += w;
        if (w > bw) { bw = w; best = j; }
      }
      const n = names[best] ?? '';
      const key = hand >= 0.5 ? 'palm' : bw >= 0.5 && new RegExp(`^(index|middle|ring|pinky|thumb)_0([123])_${s}$`).exec(n);
      if (!key) continue;
      const k2 = key === 'palm' ? 'palm' : `${key[1]}${key[2]}`;
      (part[k2] ??= []).push(i);
    }
    out.push({ m, part });
  }
  return out;
}
const skinned = (regs, keys) => {
  const pts = [], v = new THREE.Vector3();
  for (const { m, part } of regs) for (const k of keys) for (const i of part[k] ?? []) {
    m.getVertexPosition(i, v); pts.push(v.clone().applyMatrix4(m.matrixWorld));
  }
  return pts;
};
const segDist = (p, a, b) => {
  const ab = b.clone().sub(a), t = THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / Math.max(ab.lengthSq(), 1e-12), 0, 1);
  return a.clone().addScaledVector(ab, t).distanceTo(p);
};
const polyDist = (p, way) => { let d = Infinity; for (let i = 1; i < way.length; i++) d = Math.min(d, segDist(p, way[i - 1], way[i])); return d; };
const p95 = a => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.min(b.length - 1, Math.floor(0.95 * b.length))] : NaN; };

/** One hand's measures this frame: `way` the rein through the fist (world), `frame` the hand's axes. */
function measure(regs, way, socket, frame, medial, up) {
  const n = frame.palm, palm = skinned(regs, ['palm']);
  // The palm's skin under the socket: the most palmward palm vertex within 15 mm of the line.
  let surf = -Infinity;
  for (const v of palm) {
    const d = v.clone().sub(socket), along = d.dot(n);
    if (d.addScaledVector(n, -along).length() <= 0.015) surf = Math.max(surf, along);
  }
  const palmErr = Number.isFinite(surf) ? -surf - R : Infinity;
  // The rein through the fist: from beyond the little finger's side to out over the index.
  const channel = [socket.clone().addScaledVector(way[1].clone().sub(socket).normalize(), -0.05), ...way.slice().reverse()];
  const gaps = {};
  for (const f of FINGERS) gaps[f] = Math.min(...skinned(regs, [`${f}2`, `${f}3`]).map(v => polyDist(v, channel))) - R;
  let core = 0, deepest = 0;
  for (const v of skinned(regs, [...FINGERS.flatMap(f => [`${f}1`, `${f}2`, `${f}3`]), 'thumb2', 'thumb3', 'palm'])) {
    const d = polyDist(v, channel);
    if (d < R - 1.5 * MM) { core++; deepest = Math.max(deepest, R - d); }
  }
  // A fingertip through the palm: under the palm's own skin where it lies over the palm (the
  // palm's skin within 7 mm across, as a height field along the palm's normal), by 3 mm or more.
  let tipIn = 0, tipDeep = 0;
  for (const v of skinned(regs, FINGERS.map(f => `${f}3`))) {
    const h = v.clone().sub(socket).dot(n);
    let top = -Infinity;
    for (const u of palm) {
      const d = u.clone().sub(v), along = d.dot(n);
      if (d.addScaledVector(n, -along).lengthSq() <= 49e-6) top = Math.max(top, u.clone().sub(socket).dot(n));
    }
    if (h < top - 3 * MM) { tipIn++; tipDeep = Math.max(tipDeep, top - h); }
  }
  return { palmErr, gaps, core, deepest, tipIn, tipDeep, inverted: !(n.dot(medial) > 0.3 && frame.index.dot(up) > 0.3), facing: n.dot(medial), thumbUp: frame.index.dot(up) };
}

const fake = (seatY) => ({ seat: () => new THREE.Vector3(0, seatY, 0), stirrupBar: side => new THREE.Vector3(side * 0.17, seatY - 0.06, 0.12) });
const report = [];
const all = { palm: [], open: 0, inverted: 0, missed: 0, core: 0, tipIn: 0, frames: 0, held: 0, applyMs: [], bindMs: [], jump: 0, short: 0 };
for (const asset of assets) for (const lod of lods) {
  const file = `assets/humans/web/${asset}.lod${lod}.glb`;
  if (!fs.existsSync(new URL(file, here))) { ok(lod !== config.rider.lod, `${asset}: its riding level exists`); continue; }
  const gltf = await loader.parseAsync(geometryOnly(read(file)), '');
  const horse = new THREE.Group(), actorRoot = new THREE.Group(), body = clone(gltf.scene);
  actorRoot.add(body); horse.add(actorRoot);
  const idle = gltf.animations.find(a => a.name === 'idle');
  const mixer = new THREE.AnimationMixer(body);
  if (idle) { mixer.clipAction(idle).play(); mixer.update(0); }
  horse.updateMatrixWorld(true);
  const pose = createRiderPose(body, actorRoot);
  ok(pose, `${asset} lod${lod}: the contract skeleton`);
  const meshes = []; body.traverse(o => { if (o.isSkinnedMesh) meshes.push(o); });
  const regs = { l: regions(meshes, 'l'), r: regions(meshes, 'r') };
  const seat = sideBodies.has(asset) && !config.fit.bodies?.[asset] ? 'side' : 'astride';
  const fit = riding.fitFor(config.fit, asset, seat);
  const life = {}, rand = seeded(asset.length * 7919 + lod);
  const finger = n => pose.bones[n];
  const base = new Map(Object.values(pose.bones).map(b => [b, b.quaternion.clone()]));
  const row = { asset, lod, palm: [], open: 0, inverted: 0, missed: 0, core: 0, deepest: 0, tipIn: 0, minFacing: 1, maxJump: 0 };
  let last = null, first = true;
  const frames = Math.round((PICK + RIDE + LET) * HZ);
  let phase = 0;
  for (let fi = 0; fi <= frames; fi++) {
    // Walk, then over half a second up into the trot (strides a second: 0.95 walking, 1.45 trotting).
    const t = fi / HZ, hold = holdAt(t), level = smooth((t - PICK - RIDE / 2 + 0.25) / 0.5);
    if (fi) phase = (phase + (0.95 + 0.5 * level) / HZ) % 1;
    const L = riding.riderLife(life, { level, moving: 1, phase, dt: 1 / HZ, now: t, rand });
    const tack = fake(1.4 + 0.02 * Math.sin(2 * Math.PI * 2 * phase));
    const targets = saddleTargets(tack, fit, { lean: riding.leanAt(fit, level) + (L.lean ?? 0), rise: L.rise ?? 0, give: L.give ?? 0 });
    const w = targets.world(horse);
    const t0 = performance.now();
    if (first) { pose.apply({ ...w, reins: 1e-9 }); all.bindMs.push(performance.now() - t0); first = false; }
    const t1 = performance.now();
    pose.apply({ ...w, look: L.look, sway: L.sway, nod: L.nod, ...riding.bodyPose(fit), reins: hold });
    all.applyMs.push(performance.now() - t1);
    ok(pose.grip, `${asset} lod${lod}: the hands bind to the reins`);
    horse.updateMatrixWorld(true);
    const frame = targets.rootFrame(horse, pose);
    all.frames++;
    for (const [s, sign] of [['l', 1], ['r', -1]]) {
      const medial = new THREE.Vector3().crossVectors(w.up, w.forward).normalize().multiplyScalar(s === 'l' ? -1 : 1);
      const socket = pose.grip.socket(s), path = pose.grip.path(s), hf = pose.grip.frame(s);
      if (hold < 0.5) {
        if (hold === 0) {
          // Let go: every finger joint back as the standing clip has it.
          const moved = FINGERS.flatMap(f => ['01', '02', '03'].map(k => `${f}_${k}_${s}`)).filter(n => finger(n).quaternion.angleTo(base.get(finger(n))) > 1e-6);
          ok(moved.length === 0 && socket === null && frame.grips[sign] === null, `${asset} lod${lod} ${s}: at hold 0 the hand is the clip's (${moved.length} moved)`);
        }
        continue;
      }
      // The rein's end is the socket, through the fist (no missed handoff).
      const way = frame.grips[sign]?.map(p => horse.localToWorld(p.clone()));
      const end = frame.hands[sign] && horse.localToWorld(frame.hands[sign].clone());
      if (!way || !end || end.distanceTo(socket) > 0.5 * MM || way[2].distanceTo(socket) > 0.5 * MM) { row.missed++; continue; }
      const m = measure(regs[s], path, socket, hf, medial, w.up);
      if (m.inverted) row.inverted++;
      row.minFacing = Math.min(row.minFacing, m.facing, m.thumbUp);
      if (last?.[s]) row.maxJump = Math.max(row.maxJump, socket.distanceTo(last[s]));
      if (hold < 1) continue;
      all.held++;
      if (!(m.palmErr < Infinity)) row.missed++; else row.palm.push(Math.abs(m.palmErr));
      if (Object.values(m.gaps).some(g => g > 10 * MM)) row.open++;
      row.core += m.core; row.deepest = Math.max(row.deepest, m.deepest); row.tipIn += m.tipIn; row.tipDeep = Math.max(row.tipDeep ?? 0, m.tipDeep);
      // The bends within the fingers' limits; all 15 joints moved.
      let moved = 0;
      for (const f of [...FINGERS, 'thumb']) ['01', '02', '03'].forEach((k, i) => {
        const b = finger(`${f}_${k}_${s}`), a = b.quaternion.angleTo(base.get(b)) / DEG;
        if (a > 0.5) moved++;
        if (f !== 'thumb') ok(a <= LIMITS[i] + 0.5, `${asset} lod${lod} ${s} ${f}_${k}: bends ${a.toFixed(1)} of ${LIMITS[i]} degrees`);
      });
      ok(moved === 15, `${asset} lod${lod} ${s}: all 15 finger and thumb joints close on the rein (${moved})`);
      const ws = pose.gripState[s].wrist, W = REIN_GRIP.wrist;
      ok(Math.abs(ws.flex) <= Math.max(W.flex, W.ext) + 1e-6 && Math.abs(ws.dev) <= Math.max(W.radial, W.ulnar) + 1e-6 && Math.abs(ws.twist) <= W.twist + 1e-6
        && Math.abs(pose.gripState[s].fore) <= REIN_GRIP.foreMax + 1e-6, `${asset} lod${lod} ${s}: the wrist within its ranges`);
      all.short = Math.max(all.short, pose.gripState[s].short);
    }
    last = { l: pose.grip.socket('l'), r: pose.grip.socket('r') };
    if (!last.l || !last.r) last = null;

    // The metric's own cases, once a figure is fully held (mid-walk).
    if (fi === Math.round((PICK + 0.5) * HZ)) {
      const s = 'r', medial = new THREE.Vector3().crossVectors(w.up, w.forward).normalize();
      const hf = pose.grip.frame(s), socket = pose.grip.socket(s), path = pose.grip.path(s);
      const flipped = { palm: hf.palm.clone().negate(), index: hf.index.clone().negate(), along: hf.along };
      ok(measure(regs[s], path, socket, flipped, medial, w.up).inverted, `${asset} lod${lod}: a hand turned palm-out, thumb down is caught as inverted`);
      // Baseline (before T-4307): no grip, the rein ended at the middle knuckle bone.
      pose.apply({ ...w, look: L.look, sway: L.sway, nod: L.nod, ...riding.bodyPose(fit), reins: 0 });
      horse.updateMatrixWorld(true);
      const knuckle = pose.bones.middle_01_r.getWorldPosition(new THREE.Vector3());
      const hb = pose.bones.hand_r.getWorldQuaternion(new THREE.Quaternion());
      const ax = pose.grip.hands.r.ax, bf = { palm: ax.palm.clone().applyQuaternion(hb), index: ax.index.clone().applyQuaternion(hb), along: ax.along.clone().applyQuaternion(hb) };
      const b = measure(regs[s], [knuckle.clone().addScaledVector(bf.index, 0.04), knuckle], knuckle, bf, medial, w.up);
      const open = Object.values(b.gaps).some(g => g > 10 * MM);
      row.baseline = { palmErr: b.palmErr, open, core: b.core, facing: b.facing, thumbUp: b.thumbUp };
      ok(open || b.palmErr > 10 * MM || b.core > 0, `${asset} lod${lod}: the old open hand, rein at the knuckle bone, is caught by the metric`);
      pose.apply({ ...w, look: L.look, sway: L.sway, nod: L.nod, ...riding.bodyPose(fit), reins: hold });
      horse.updateMatrixWorld(true);
    }
  }
  // The 1893 show transfers the reins, raises the free hand and resumes riding.
  const salute = saddleTargets(fake(1.4), fit, {});
  for (const transfer of [0, .5, 1, .5, 0]) {
    const targets = salute.world(horse);
    targets.hands.r.addScaledVector(targets.up, .66 * transfer);
    pose.apply({ ...targets, reins: 1, transfer });
    horse.updateMatrixWorld(true);
    const frame = salute.rootFrame(horse, pose, transfer);
    ok(frame.grips[1] && frame.grips[-1], 'both reins follow a grip throughout the salute');
    ok(!!pose.grip.path('r') === (transfer < 1), 'right hand opens and takes up the rein again');
    ok((frame.grips[-1] === frame.grips[1]) === (transfer === 1), 'both reins in the left hand at full salute');
  }
  // Getting down: held on the real tack, let go as riding.js does, then stood down.
  {
    const T = tacked[seat] ?? tacked.astride, troot = T.root;
    troot.add(actorRoot);
    const tgt = saddleTargets(T.tack, fit, {});
    const joints = ['l', 'r'].flatMap(s => ['hand', 'lowerarm', ...[...FINGERS, 'thumb'].flatMap(f => ['01', '02', '03'].map(k => `${f}_${k}`))].map(n => `${n}_${s}`));
    const pose1 = (hold, drop, lift = 0) => {
      pose.apply({ ...tgt.world(troot), ...riding.bodyPose(fit), reins: hold, drop, lift });
      troot.updateMatrixWorld(true);
      T.tack.update(tgt.rootFrame(troot, pose));
      troot.updateMatrixWorld(true);
      return { q: joints.map(n => pose.bones[n].quaternion.clone()), ways: reinWays(T.tack) };
    };
    const step = (a, b) => ({ joint: Math.max(...a.q.map((q, i) => q.angleTo(b.q[i]))),
      rein: Math.max(...['l', 'r'].map(s => a.ways[s].at(-1).distanceTo(b.ways[s].at(-1)))) });
    // The baseline: held, then got down at once (as before).
    const held = pose1(1, 0);
    for (const s of ['l', 'r']) ok(held.ways[s].at(-1).distanceTo(pose.grip.socket(s)) < 2 * MM, `${asset} lod${lod} ${s}: held on the tack, the rein ends at the socket`);
    pose.release(); T.tack.update(null); troot.updateMatrixWorld(true);
    const stood = { q: joints.map(n => pose.bones[n].quaternion.clone()), ways: reinWays(T.tack) }, base = step(held, stood);
    ok(base.joint > LETGO.joint && base.rein > LETGO.rein, `${asset} lod${lod}: getting down at once (before) is caught: a joint jumps ${(base.joint / DEG).toFixed(0)} deg, a rein ${(base.rein / MM).toFixed(0)} mm`);
    allLet.baseJoint = Math.min(allLet.baseJoint, base.joint); allLet.baseRein = Math.min(allLet.baseRein, base.rein);
    // The let-go, at 60 Hz, from held.
    // The hand's skin and what is worn on it (a cuff, a glove), apart from a thing carried on the
    // arm (an accessory: a market basket), counted on its own and not held to the rein.
    const carriedMat = r => /^accessory__/.test(r.m.material?.name ?? '');
    const bodyRegs = { l: regs.l.filter(r => !carriedMat(r)), r: regs.r.filter(r => !carriedMat(r)) };
    const carried = { l: regs.l.filter(carriedMat), r: regs.r.filter(carriedMat) };
    let last = pose1(1, 0), u = 0, worstJ = 0, worstR = 0, core = 0, through = 0;
    while (u < 1) {
      u = Math.min(1, u + 1 / (HZ * REIN_LET_GO.s));
      const lg = letGo(u), now = pose1(lg.hold, lg.drop, lg.lift), d = step(last, now);
      worstJ = Math.max(worstJ, d.joint); worstR = Math.max(worstR, d.rein); allLet.frames++;
      for (const [s, sign] of [['l', 1], ['r', -1]]) {
        if (lg.drop < 1) ok(pose.grip.path(s) && tgt.rootFrame(troot, pose).grips[sign], `${asset} lod${lod} ${s}: a rein on its way stays on the hand's path (u ${u.toFixed(2)})`);
        if (lg.drop >= 1) continue;
        const way = now.ways[s];
        for (const v of skinned(bodyRegs[s], [...FINGERS.flatMap(f => [`${f}1`, `${f}2`, `${f}3`]), 'thumb2', 'thumb3', 'palm'])) if (polyDist(v, way) < R - 1.5 * MM) core++;
        for (const v of skinned(carried[s], ['palm'])) if (polyDist(v, way) < R - 1.5 * MM) through++;
      }
      last = now;
    }
    // Let go: every finger joint the clip's (hold 0), and getting down now moves no rein.
    // (component by component: angleTo reads float noise in a not-quite-unit quaternion as degrees)
    const clipQ = joints.filter(n => !/^(hand|lowerarm)_/.test(n)).map(n => { const a = pose.bones[n].quaternion.toArray(), b = stood.q[joints.indexOf(n)].toArray(); return Math.max(...a.map((x, i) => Math.abs(x - b[i]))); });
    pose.release(); T.tack.update(null); troot.updateMatrixWorld(true);
    const down = reinWays(T.tack), end = Math.max(...['l', 'r'].map(s => down[s].at(-1).distanceTo(last.ways[s].at(-1))));
    ok(Math.max(...clipQ) < 1e-6, `${asset} lod${lod}: let go, the fingers are the standing clip's (${Math.max(...clipQ).toExponential(1)} off)`);
    ok(worstJ <= LETGO.joint, `${asset} lod${lod}: the hands open with no jump (${(worstJ / DEG).toFixed(1)} deg a frame at most)`);
    ok(worstR <= LETGO.rein, `${asset} lod${lod}: the reins leave the hands with no jump (${(worstR / MM).toFixed(1)} mm a frame at most)`);
    ok(end <= 1 * MM, `${asset} lod${lod}: getting down after the let-go moves no rein (${(end / MM).toFixed(2)} mm)`);
    ok(core === 0, `${asset} lod${lod}: no hand skin inside a rein on its way out (${core} vertices)`);
    row.letGo = { joint: worstJ, rein: worstR, end, core, through, baseJoint: base.joint, baseRein: base.rein };
    allLet.through += through;
    allLet.joint = Math.max(allLet.joint, worstJ); allLet.rein = Math.max(allLet.rein, worstR); allLet.core += core; allLet.end = Math.max(allLet.end, end);
    horse.add(actorRoot);
  }
  const P = p95(row.palm);
  report.push(`${asset} lod${lod}: palm p95 ${(P / MM).toFixed(2)} mm (max ${(Math.max(...row.palm) / MM).toFixed(2)}), open ${row.open}, inverted ${row.inverted}, missed ${row.missed}, `
    + `rein-core vertices ${row.core} (deepest ${(row.deepest / MM).toFixed(2)} mm), tips in palm ${row.tipIn} (deepest ${((row.tipDeep ?? 0) / MM).toFixed(1)} mm), socket step max ${(row.maxJump / MM).toFixed(1)} mm/frame, `
    + `least facing ${row.minFacing.toFixed(2)}; let-go ${(row.letGo.joint / DEG).toFixed(1)} deg/frame, rein ${(row.letGo.rein / MM).toFixed(1)} mm/frame, through a carried thing ${row.letGo.through} (at once: ${(row.letGo.baseJoint / DEG).toFixed(0)} deg, ${(row.letGo.baseRein / MM).toFixed(0)} mm); baseline palm ${(row.baseline.palmErr / MM).toFixed(1)} mm open ${row.baseline.open} facing ${row.baseline.facing.toFixed(2)} thumb-up ${row.baseline.thumbUp.toFixed(2)}`);
  all.palm.push(...row.palm); all.open += row.open; all.inverted += row.inverted; all.missed += row.missed; all.core += row.core; all.tipIn += row.tipIn;
  all.jump = Math.max(all.jump, row.maxJump);
  if (!process.env.REIN_GRIP_REPORT_ONLY) {
    ok(P < 10 * MM, `${asset} lod${lod}: p95 palm-to-rein error ${(P / MM).toFixed(2)} mm under 10 mm`);
    ok(row.open === 0, `${asset} lod${lod}: no open rein hand (${row.open} frames)`);
    ok(row.inverted === 0, `${asset} lod${lod}: no inverted palm (${row.inverted} frames)`);
    ok(row.missed === 0, `${asset} lod${lod}: no missed handoff (${row.missed} frames)`);
    ok(row.core === 0, `${asset} lod${lod}: no knuckle or finger through the rein (${row.core} vertices, deepest ${(row.deepest / MM).toFixed(2)} mm)`);
    ok(row.tipIn === 0, `${asset} lod${lod}: no fingertip through the palm (${row.tipIn} vertices)`);
    ok(row.maxJump < 15 * MM, `${asset} lod${lod}: the rein's end moves smoothly with the hand (${(row.maxJump / MM).toFixed(1)} mm a frame at most)`);
  }
}
for (const line of report) console.log('  ' + line);
const ms = a => `p50 ${[...a].sort((x, y) => x - y)[a.length >> 1].toFixed(3)} p95 ${p95(a).toFixed(3)} ms`;
console.log(`rein grip (T-4307): ${all.frames} frames at ${HZ} Hz, ${all.held} held hand-frames; palm p95 ${(p95(all.palm) / MM).toFixed(2)} mm; open ${all.open}, inverted ${all.inverted}, missed ${all.missed}, `
  + `rein-core ${all.core}, tips in palm ${all.tipIn}; let-go ${allLet.frames} frames: joints ${(allLet.joint / DEG).toFixed(1)} deg/frame, rein end ${(allLet.rein / MM).toFixed(1)} mm/frame at most, `
  + `skin in a leaving rein ${allLet.core} (a carried thing ${allLet.through}, not held), down ${(allLet.end / MM).toFixed(2)} mm (at once before: >= ${(allLet.baseJoint / DEG).toFixed(0)} deg, ${(allLet.baseRein / MM).toFixed(0)} mm); wrist range cut at most ${(all.short / DEG).toFixed(1)} deg; bind ${ms(all.bindMs)}, apply ${ms(all.applyMs)}; ${checks} checks PASS`);
