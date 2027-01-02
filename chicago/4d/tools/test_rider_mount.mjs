// SPDX-License-Identifier: GPL-3.0-or-later
// T-4737: up into the saddle and down again (renderers/web/js/rider-mount.js), measured on the real
// skinned figures on the real horse and its fitted tack, frame by frame at 30 a second:
//   - the standing foot stays where it stands till it leaves the ground, and no sole goes under it;
//   - the left sole is on the near iron from when it takes his weight till he rides, its leather no
//     longer than a strap's give (aside her habit hides it);
//   - each hand is where it holds: the mane, the cantle, the pommel, the reins;
//   - no more of the body is in the horse or its saddle than a seated rider's, past what the press
//     takes up (rider-drape.js pressPoint, as it is drawn);
//   - nothing jumps: no joint moves faster than a quick man's, and the last frame is the riding pose;
//   - a town rider's stopping places (riding.js stopAhead) come once a round of STOP_EVERY_M.
// RIDER_MOUNT_ALL=1: every body on every year's tack (the gate takes one of each way of riding).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';

const here = new URL('../', import.meta.url), read = rel => fs.readFileSync(new URL(rel, here)), json = rel => JSON.parse(read(rel));
const vendor = new URL('renderers/web/vendor/three-0.185.1/', here).href;
const hooks = registerHooks({ resolve: (s, c, next) => s === 'three' ? { url: vendor + 'three.module.js', shortCircuit: true }
  : s.startsWith('three/addons/') ? { url: vendor + 'addons/' + s.slice(13), shortCircuit: true } : next(s, c) });
const THREE = await import(vendor + 'three.module.js');
const { clone } = await import(vendor + 'addons/utils/SkeletonUtils.js');
const { fitTack } = await import('../renderers/web/js/saddlery.js');
const { createRiderPose, saddleTargets } = await import('../renderers/web/js/rider-pose.js');
const { createMountMove, between, MOUNT_S } = await import('../renderers/web/js/rider-mount.js');
const { pressPoint, pressZone, drapes } = await import('../renderers/web/js/rider-drape.js');
const { garmentKind } = await import('../renderers/web/js/human-skirt.js');
const { createHorseGait, clipFromJson } = await import('../renderers/web/js/horse-rig.js');
const riding = await import('../renderers/web/js/riding.js');
const { gltfLoader, geometryOnly } = await import('./horse_walk_v2.mjs');
hooks.deregister();

let checks = 0;
const ok = (cond, msg) => { assert(cond, msg); checks++; };
const near = (a, b, e, msg) => ok(Math.abs(a - b) <= e, `${msg}: ${a} against ${b}`);

// --- the numbers between keys: through each key, no swing past one, still where a number holds
{
  const at = [0, .3, .5, 1], rows = [[0, 2], [1, 2], [1, 5], [4, 5]], o = [0, 0];
  for (let i = 0; i < 4; i++) { between(at, rows, at[i], o); near(o[0], rows[i][0], 1e-9, 'a key is passed through'); }
  let last = -1;
  for (let i = 0; i <= 200; i++) { between(at, rows, i / 200, o); ok(o[0] >= last - 1e-12 && o[1] > 2 - 1e-9 && o[1] < 5 + 1e-9, 'no swing past a key'); last = o[0]; }
  between(at, rows, .4, o); near(o[0], 1, 1e-12, 'held from one key to the next');
}
// --- a town rider's stopping places
{
  let stops = 0, was = Infinity;
  for (let d = 0; d < 10 * riding.STOP_EVERY_M; d += .1) { const a = riding.stopAhead(d, .37); ok(a >= 0 && a < riding.STOP_EVERY_M, 'ahead of him'); if (a > was) stops++; was = a; }
  ok(stops === 10, `a place every ${riding.STOP_EVERY_M} m (${stops} in ten)`);
}

const config = json('data/transport/riding/saddle_horses.json'), spec = json('data/transport/driven/loops.json').horse_models[config.horse_model];
const person = json('data/humans/visitor_person.json');
const loader = await gltfLoader(), parse = async rel => loader.parseAsync(geometryOnly(read(rel)), '');
const horse = await parse('renderers/web/' + spec.file), clip = k => clipFromJson(JSON.parse(read('renderers/web/' + spec[`${k}_clip_file`])));
const walk = clip('walk');
const pad = y => [...config.rows, ...config.riders].find(r => r.scene === y && r.tack)?.tack ?? null;
const womenOf = y => Object.values(person.outfits?.[y]?.female ?? {}).flat().map(o => o.asset);
const menOf = y => [...new Set([config.rider.assets[y], ...config.riders.filter(r => r.scene === y).map(r => r.asset)])];
let todo = [];
for (const y of ['1812', '1835', '1904']) {
  for (const a of menOf(y)) todo.push([y, a, /potawatomi/.test(a) ? pad(y) : null, false]);
  const sk = config.side_saddle?.tack?.[y];
  for (const a of womenOf(y)) todo.push([y, a, sk ?? null, !!sk]);
}
if (!process.env.RIDER_MOUNT_ALL) {
  const first = f => todo.find(f);
  todo = [first(t => t[0] === '1835' && !t[2] && !t[3]), first(t => t[0] === '1904' && !t[3]), first(t => /potawatomi/.test(t[1])), first(t => t[0] === '1812' && womenOf('1812').includes(t[1])),
    first(t => t[0] === '1835' && t[3]), first(t => t[0] === '1904' && t[3])];
  ok(todo.every(Boolean), 'one of each way of riding');
}

const V = () => new THREE.Vector3(), cm = v => (v * 100).toFixed(1);
for (const [y, asset, tk, aside] of todo) for (const lod of process.env.RIDER_MOUNT_ALL ? [1, 2] : [aside ? 2 : 1]) {
  const file = `assets/humans/web/${asset}.lod${lod}.glb`;
  if (!fs.existsSync(new URL(file, here))) continue;
  const T = riding.tackFor(config, y, tk ? { tack: tk } : null), S = T.saddle, root = clone(horse.scene); root.updateMatrixWorld(true);
  const tack = fitTack(root, T), human = await parse(file), actorRoot = new THREE.Group(), fig = clone(human.scene);
  actorRoot.add(fig); root.add(actorRoot);
  const idle = human.animations.find(a => a.name === 'idle');
  if (idle) { const mx = new THREE.AnimationMixer(fig); mx.clipAction(idle).play(); mx.update(0); }
  actorRoot.updateMatrixWorld(true);
  const pose = createRiderPose(fig, actorRoot), meshes = []; fig.traverse(n => { if (n.isSkinnedMesh) meshes.push(n); });
  createHorseGait(root, { walk, walkCycle_m: spec.stride_m, rest: true }).advance(0, 0, 1 / 30);
  root.updateMatrixWorld(true);
  const fit = riding.fitFor(config.fit, asset, aside ? 'side' : 'astride');
  const t0 = saddleTargets(tack, fit, { lean: riding.leanAt(fit, 0) }), args = () => ({ ...t0.world(root), ...riding.bodyPose(fit) });
  pose.apply({ ...args(), reins: 1 }); t0.rootFrame(root, pose);
  // the riding pose itself, to come down into
  const ride = {}; for (const [n, b] of Object.entries(pose.bones)) ride[n] = root.worldToLocal(b.getWorldPosition(V()));
  const move = createMountMove({ pose, tack, root, actorRoot, aside }), env = tack.envelope, zone = pressZone(S);
  // skin and the cloth on the limbs: what must not be in the horse (hanging cloth is laid on it)
  const pts = [];
  for (const m of meshes) { const n = (Array.isArray(m.material) ? m.material[0] : m.material)?.name ?? '';
    if (/^(eyes|hair|teeth|headwear)/.test(n) || drapes(m, garmentKind(m, asset).kind)) continue;
    const c = m.geometry.attributes.position.count; for (let i = 0; i < c; i += 7) pts.push([m, i]); }
  const back = new THREE.Matrix4(), q = V(), p = V(), lengths = [];
  const F = Math.round(MOUNT_S.on * 30), prev = {}, W = { deep: 0, at: '', sole: 0, slip: 0, under: 0, strap: 0, fast: 0, who: '', hand: 0, which: '' };
  const J = ['pelvis', 'head', 'hand_l', 'hand_r', 'foot_l', 'foot_r', 'calf_l', 'calf_r', 'lowerarm_l', 'lowerarm_r'], stood = {};
  let strap0 = null;
  for (let i = 0; i <= F; i++) {
    const t = i / F, did = move.place(t, args()), frame = move.tackFrame(t, t0.rootFrame(root, pose, did.transfer));
    tack.update(frame); root.updateMatrixWorld(true);
    for (const m of meshes) m.skeleton.update();
    const at = {}; for (const n of J) at[n] = root.worldToLocal(pose.bones[n].getWorldPosition(V()));
    for (const n of J) { if (prev[n]) { const v = at[n].distanceTo(prev[n]) * 30; if (v > W.fast) { W.fast = v; W.who = `${n} at ${t.toFixed(2)}`; } } prev[n] = at[n]; }
    const sl = pose.soleAt('l', root), sr = pose.soleAt('r', root);
    for (const [s, sole, till] of [['l', sl, .12], ['r', sr, .31]]) {
      W.under = Math.max(W.under, -sole.y);
      if (t <= till) { stood[s] ??= sole.clone(); W.slip = Math.max(W.slip, Math.hypot(sole.x - stood[s].x, sole.z - stood[s].z)); }
    }
    // the near foot in its iron (the iron itself goes with the sole: its strap tells if it is stretched)
    if (t >= .31) {
      const bar = tack.hanging(1).setY(tack.hanging(1).y + .5), L = frame.feet[1].distanceTo(bar); strap0 ??= L; lengths.push(L);
      W.sole = Math.max(W.sole, sl.distanceTo(frame.feet[1]));
    }
    // the hands at their holds
    const K = move.keys;
    const holds = [[.13, aside ? .5 : .8, 'hand_l', K.mane, 'mane'], [.31, .46, 'hand_r', K.cantle, 'cantle'], [aside ? .58 : .66, aside ? .64 : .8, 'hand_r', K.pommel, 'pommel']];
    for (const [a, b, n, h, name] of holds) if (t >= a && t <= b) { const d = at[n].distanceTo(h); if (d > W.hand) { W.hand = d; W.which = `${name} at ${t.toFixed(2)}`; } }
    // how deep any of him is in the horse or its saddle, as drawn
    if (i % 3 === 0) {
      back.copy(tack.bodyRest).multiply(new THREE.Matrix4().copy(tack.bodyBone.matrixWorld).invert());
      for (const [m, k] of pts) {
        m.getVertexPosition(k, p).applyMatrix4(m.matrixWorld); q.copy(p).applyMatrix4(back).sub(env.origin);
        pressPoint(q, env, zone);
        const x = q.dot(env.side), yy = q.dot(env.up), s = q.dot(env.dir);
        if (s < env.s0 + env.ds || s > env.s0 + env.ds * (env.ns - 2)) continue;
        const d = env.radius(s, Math.atan2(x, yy) * 180 / Math.PI) - Math.hypot(x, yy);
        if (process.env.RIDER_MOUNT_DEBUG && d > .005) { const b = (Math.floor(t * 20) / 20).toFixed(2), o = (W.by ??= {})[b] ??= ['', 0]; if (d * 100 > o[1]) { o[0] = m.skeleton.bones[m.geometry.attributes.skinIndex.getX(k)].name; o[1] = +(d * 100).toFixed(1); } }
        if (d > W.deep) { W.deep = d; const sk = m.geometry.attributes.skinIndex; W.at = `${m.skeleton.bones[sk.getX(k)].name} at ${t.toFixed(2)}`; }
      }
    }
  }
  const end = Math.max(...J.map(n => prev[n].distanceTo(ride[n]))), strap = Math.max(...lengths) - Math.min(...lengths);
  const who = `${y} ${asset} lod${lod}${aside ? ' aside' : tk ? ' on a pad' : ''}`;
  console.log(`${who}: standing feet slip ${cm(W.slip)} cm, ${cm(W.under)} under the ground; near sole ${cm(W.sole)} cm off its iron, its strap gives ${cm(strap)}; hands ${cm(W.hand)} cm off their holds (${W.which}); ${cm(W.deep)} cm in the horse (${W.at}); fastest ${W.fast.toFixed(1)} m/s (${W.who}); ends ${cm(end)} cm from the riding pose`);
  if (W.by) console.log('   ', Object.entries(W.by).sort().map(([k, v]) => `${k} ${v.join(' ')}`).join(', '));
  if (process.env.RIDER_MOUNT_REPORT) continue;
  ok(W.slip < .02 && W.under < .015, `${who}: the standing feet stand still on the ground`);
  ok(W.sole < .02, `${who}: the near sole on its iron`);
  ok(strap < .13, `${who}: the strap is no longer and no shorter than it hangs`);
  ok(W.hand < .065, `${who}: each hand on its hold`);
  ok(W.deep < .03, `${who}: no body through the horse`);
  ok(W.fast < 5.5, `${who}: nothing jumps`);
  ok(end < .002, `${who}: he comes down into the riding pose`);
}
console.log(`rider mount (T-4737): ${checks} checks PASS`);
