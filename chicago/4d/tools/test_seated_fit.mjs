// SPDX-License-Identifier: GPL-3.0-or-later
// T-4311 (People H26): riders fit their seats, measured on the body.
//
// The 16 December review found the rider's pelvis JOINT on its moving target in every sampled
// pose; that says nothing about the body. This measures the body itself, CPU-skinned, against
// the real surfaces it sits and stands on, frame by frame: riders on the real saddle horse (its
// own walk, trot, canter and gallop), on each year's fitted tack (saddlery.js) and the side
// saddles, every body that rides, at the riding level and the coarse one (lod2, the phones'),
// posed by rider-pose.js with the H21 rein grip as riding.js poses them:
//   - sit: at a stand, 0.35 s taking the reins up (REIN_PICKUP_S), at 60 Hz;
//   - ride: a stride of each pace, moving with the horse (riderLife, a fixed seed);
//   - board / alight: riding.js draws no figure while the eye swings up or gets down (hidden
//     until seated, released when down), so there is no body to fit. The box climb onto a
//     carriage and the cab passenger have their own body checks (test_board_climb.mjs: soles on
//     the vehicle at every key; test_glessner_ride.mjs: his seat into the cushion and the box).
//
// Seat: the lowest point of the seat (skin and the cloth on the legs: the pelvis's and thighs'
// own vertices) over the drawn seat leather (its grid, in the trunk's frame). Rising at the trot
// the pelvis's points are taken less the rise riding.js asks for (the thighs stay on the
// leather). The ticket's 15 mm is held on how far the seat moves against the leather from where
// it sits at a stand. Feet: the lowest sole point over each iron's tread, in its footprint, every
// frame over the tread and moving no more than 15 mm on it. Habit (aside): the skirt laid on the
// habit (rider-drape.js) and the figure drawn from five sides twice a stride (rider_drawn.mjs, a
// software depth buffer at 300 px a metre): none of her legs shows (DRAWN_LEG_PX), and the habit
// before this ticket is drawn beside it to show the check catches the ticket's find (Mary
// Flynn's 1835 habit at lod2, 52 px from above at the walk).
//
// Found on 2026-12-22: every seat sat 2 to 7 cm into the drawn leather. The hip joints are where
// saddle_horses.json puts them (a man's about 9.6 cm over the leather; a woman astride 3.3 cm,
// T-3644's deeper seat), but a skinned standing figure's buttock and inner thigh hang below its
// seat bones with no flesh pressed flat, so the leather passed into them. And the iron's tread
// was drawn across the middle of its ring, fore and aft (saddlery.js): the sole crossed it by 2
// to 6 cm. Kevin, 2026-12-26: "Yes riders should not sink into saddles". Fixed (T-4311, round 8):
// the seat's flesh and cloth are pressed onto the leather (rider-drape.js seatPoint, measured
// here on its CPU twin as drawn: SINK_MM, CONTACT_MM; the seat as skinned is reported beside it),
// and each iron hangs where its foot bears, square across the foot with its arch over the instep
// (rider-pose.js soleOn, saddlery.js IRON): the lowest sole over the tread and 1 cm round it
// within SINK_MM under and CONTACT_MM over the tread's top, the arch no more than ARCH_MM into
// the foot.
//
// Limitations: CPU linear-blend skinning in Node, no GPU, no shader-side cloth beyond the CPU
// twins (drapePoint, pressPoint, habitVertex), a fixed seed. The owner's visual review in
// motion, from inside and outside the brougham, and device checks stay open (PEOPLE-REALISM.md).
// SEATED_FIT_ASSETS (comma list), SEATED_FIT_LODS, SEATED_FIT_SAMPLES (a stride), SEATED_FIT_DEBUG,
// SEATED_FIT_REPORT_ONLY (measure, check nothing), SEATED_FIT_BEFORE_ALL (draw the old habit on every side seat).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';

const here = new URL('../', import.meta.url);
const read = rel => fs.readFileSync(new URL(rel, here));
const json = rel => JSON.parse(read(rel));
const vendor = new URL('renderers/web/vendor/three-0.185.1/', here).href;
const hooks = registerHooks({ resolve: (s, c, next) => s === 'three' ? { url: vendor + 'three.module.js', shortCircuit: true }
  : s.startsWith('three/addons/') ? { url: vendor + 'addons/' + s.slice(13), shortCircuit: true } : next(s, c) });
const THREE = await import(vendor + 'three.module.js');
const { clone } = await import(vendor + 'addons/utils/SkeletonUtils.js');
const { fitTack } = await import('../renderers/web/js/saddlery.js');
const { REIN_GRIP } = await import('../renderers/web/js/rein-grip.js');
const { createRiderPose, saddleTargets } = await import('../renderers/web/js/rider-pose.js');
const { drapes, drapePoint, pressPoint, pressZone, HABIT, habitCloth, habitRest, headBalls, habitSheet, habitVertex, legBalls } = await import('../renderers/web/js/rider-drape.js');
const { garmentKind } = await import('../renderers/web/js/human-skirt.js');
const { createHorseGait, clipFromJson } = await import('../renderers/web/js/horse-rig.js');
const riding = await import('../renderers/web/js/riding.js');
const { gltfLoader, geometryOnly } = await import('./horse_walk_v2.mjs');
const { drawnCounts } = await import('./rider_drawn.mjs');
hooks.deregister();

let checks = 0;
const ok = (cond, msg) => { assert(cond, msg); checks++; };
const MM = 0.001, HZ = 60, DEG = Math.PI / 180;
/** The ticket's own figure: hips within 15 mm of the seat; a sole within 15 mm of its tread or floor. */
const SEAT_MM = 15, FOOT_MM = 15, DRAWN_LEG_PX = 10, ARCH_MM = 5;
/** T-4311, Kevin 2026-12-26 ("riders should not sink into saddles"): the drawn seat (its flesh and
 * cloth pressed onto the leather, rider-drape.js seatPoint) no deeper in the leather than SINK_MM,
 * a cushion's give, and on it: its lowest point no more than CONTACT_MM over it at a stand. */
/** T-4735: a finger's skin this near the rein holds it. */
const GRIP_MM = 6;
const SINK_MM = 10, CONTACT_MM = 15;
const config = json('data/transport/riding/saddle_horses.json');
const loops = json('data/transport/driven/loops.json');
const person = json('data/humans/visitor_person.json');
const spec = loops.horse_models[config.horse_model];
const loader = await gltfLoader();
const parse = async rel => loader.parseAsync(geometryOnly(read(rel)), '');
const mm = v => (v / MM).toFixed(1);
const report = [];
const seeded = seed => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const matName = m => (Array.isArray(m.material) ? m.material[0] : m.material)?.name ?? '';

/** Each vertex's strongest bone, by name. */
function dominant(m) {
  const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight, names = m.skeleton.bones.map(b => b.name);
  const out = new Array(m.geometry.attributes.position.count);
  for (let i = 0; i < out.length; i++) {
    let bj = 0, bw = -1;
    for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; bj = si.getComponent(i, k); } }
    out[i] = names[bj] ?? '';
  }
  return out;
}
/** The seat's and the soles' vertex lists of a figure: { seat: [[mesh, i]], sole: { l, r } }. */
function parts(meshes, asset) {
  const seat = [], sole = { l: [], r: [] }, footAll = { l: [], r: [] };
  for (const m of meshes) {
    const name = matName(m);
    if (/^(eyes|hair|headwear|teeth|accessory)/.test(name)) continue;
    const dom = dominant(m), foot = /^footwear/.test(name), draped = drapes(m, garmentKind(m, asset).kind);
    for (let i = 0; i < dom.length; i++) {
      const b = dom[i];
      if (!draped && !foot && /^(pelvis|thigh_[lr])$/.test(b)) seat.push([m, i, b]);
      const s = /^(foot|ball)_([lr])$/.exec(b);
      if (s && (foot || name.split('__')[0] === 'skin')) sole[s[2]].push([m, i, foot]);
      if (s) footAll[s[2]].push([m, i]);
    }
  }
  // A shod foot's sole is its shoe's; a bare foot's, its skin.
  for (const s of ['l', 'r']) if (sole[s].some(x => x[2])) sole[s] = sole[s].filter(x => x[2]);
  return { seat, sole, footAll };
}
const skinnedAt = ([m, i], out) => m.getVertexPosition(i, out).applyMatrix4(m.matrixWorld);

// ================================================================ A. riders on the saddle horse
const horseGltf = await parse('renderers/web/' + spec.file);
const clips = Object.fromEntries(['walk', 'trot', 'canter', 'gallop'].map(k => [k, clipFromJson(JSON.parse(read('renderers/web/' + spec[`${k}_clip_file`])))]));
const PACES = [['walk', config.ride.walk_m_s, spec.stride_m], ['trot', config.ride.trot_m_s, spec.trot_stride_m],
  ['canter', config.ride.canter_m_s, spec.canter_stride_m], ['gallop', config.ride.gallop_m_s, spec.gallop_stride_m]];
const STRIDE_SAMPLES = +(process.env.SEATED_FIT_SAMPLES ?? 12);
const YEARS = ['1812', '1835', '1904'], STAGE_YEARS = config.stage_scenes ?? [];
const womenOf = y => Object.values(person.outfits?.[y]?.female ?? {}).flat().map(o => o.asset);
const only = process.env.SEATED_FIT_ASSETS ? new Set(process.env.SEATED_FIT_ASSETS.split(',')) : null;
const lods = (process.env.SEATED_FIT_LODS ?? `${config.rider.lod},2`).split(',').map(Number);
const assetsOf = y => [...new Set(STAGE_YEARS.includes(y) ? [...(config.rider.also?.[y] ?? [])]
  : [config.rider.assets[y], ...(config.riders ?? []).filter(r => r.scene === y).map(r => r.asset), ...(config.rider.also?.[y] ?? []),
    ...Object.values(person.outfits?.[y] ?? {}).flat().map(o => o.asset)])].filter(a => !only || only.has(a));
// Each year's own tack (astride) and its side saddle (aside, its women).
const seatings = [];
for (const y of [...YEARS, ...STAGE_YEARS]) {
  for (const a of assetsOf(y)) seatings.push({ y, tk: null, asset: a, side: false });
  // T-4735: the year's own pad saddles (the camps' horses and the Native riders' rounds): each
  // rider who rides on one there, and the year's visitor, who may mount a camp's horse.
  for (const tk of new Set([...(config.rows ?? []), ...(config.riders ?? [])].filter(r => r.scene === y && r.tack).map(r => r.tack)))
    for (const a of assetsOf(y)) seatings.push({ y, tk, asset: a, side: false });
  const sk = config.side_saddle?.tack?.[y];
  if (sk) for (const a of womenOf(y).filter(a => assetsOf(y).includes(a))) seatings.push({ y, tk: sk, asset: a, side: true });
}
// The same body astride in two years on the same tack shape is one fit: seat each (asset, tack) once.
const tackKey = s => JSON.stringify(riding.tackFor(config, s.y, s.tk ? { tack: s.tk } : null).saddle);
const seen = new Set(), todo = seatings.filter(s => { const k = `${s.asset}|${tackKey(s)}|${s.side}`; if (seen.has(k)) return false; seen.add(k); return true; });
ok(only || (todo.length >= 10 && todo.some(s => s.side)), `riders to seat: ${todo.length} (bodies on their years' tack, ${todo.filter(s => s.side).length} aside)`);

/** The seat leather as drawn: its grid (saddlery.js gridGeometry 18 x 15) in the trunk's rest frame. */
function seatSurface(tack, S) {
  const mesh = tack.parts.onBody.children.find(m => m.isMesh && m.geometry.attributes.position.count === 18 * 15);
  ok(mesh, 'the saddle\'s seat leather is drawn (18 x 15 grid)');
  const env = tack.envelope, P = mesh.geometry.attributes.position, nu = 18, nv = 15;
  const zc = S.cantle_z_m, len = S.pommel_z_m - zc, half = S.seat_half_angle_deg;
  const q = new THREE.Vector3(), R = new Float64Array(nu * nv);
  for (let k = 0; k < nu * nv; k++) { q.fromBufferAttribute(P, k).sub(env.origin); R[k] = Math.hypot(q.dot(env.up), q.dot(env.side)); }
  // The drawn grid's points are in the horse root's frame at the fit (mesh-local = root rest frame).
  const toLocal = new THREE.Matrix4();
  return {
    mesh,
    /** World point -> { gap (radial, metres over the leather), on (over the seat) }. */
    frame() { mesh.updateMatrixWorld(true); toLocal.copy(mesh.matrixWorld).invert(); },
    gap(p) {
      q.copy(p).applyMatrix4(toLocal).sub(env.origin);
      const s = q.dot(env.dir), x = q.dot(env.side), y = q.dot(env.up);
      const u = (s - zc) / len, phi = Math.atan2(x, y) / DEG, v = (phi / half + 1) / 2;
      if (!(u >= 0 && u <= 1 && v >= 0 && v <= 1 && y > 0)) return null;
      const fi = u * (nu - 1), fj = v * (nv - 1), i0 = Math.min(nu - 2, Math.floor(fi)), j0 = Math.min(nv - 2, Math.floor(fj)), a = fi - i0, b = fj - j0;
      const r = (R[i0 * nv + j0] * (1 - b) + R[i0 * nv + j0 + 1] * b) * (1 - a) + (R[(i0 + 1) * nv + j0] * (1 - b) + R[(i0 + 1) * nv + j0 + 1] * b) * a;
      this.last = { u, phi };
      return Math.hypot(x, y) - r;
    },
  };
}
/** The tread each iron's foot rests on (the metal iron's tread bar, or the wooden box), by side. */
function treads(tack) {
  const out = {};
  tack.parts.free.updateMatrixWorld(true);
  for (const o of tack.parts.free.children) {
    const g = o.geometry?.type;
    const tread = g === 'TorusGeometry' ? o.children.find(c => c.geometry?.type === 'BoxGeometry') : g === 'BoxGeometry' ? o : null;
    if (!tread) continue;
    const side = o.position.x > 0 ? 1 : -1;
    out[side] = tread;
  }
  return out;
}
/**
 * T-4311: how far into the iron's arch a foot's points go (metres; <= 0 clear): each point against
 * the arch's tube (the torus's centre circle over its arc, saddlery.js IRON) in the iron's frame.
 */
function inArch(iron, pts) {
  const g = iron.geometry?.parameters;
  if (!g) return { depth: -Infinity, n: 0 };
  iron.updateWorldMatrix(true, false);
  const inv = iron.matrixWorld.clone().invert(), q = new THREE.Vector3();
  let depth = -Infinity, n = 0;
  for (const p of pts) {
    q.copy(p).applyMatrix4(inv);
    let ang = Math.atan2(q.y, q.x); if (ang < 0) ang += 2 * Math.PI;
    const t = ang <= g.arc ? ang : (ang - g.arc < 2 * Math.PI - ang ? g.arc : 0);
    const d = Math.hypot(q.x - g.radius * Math.cos(t), q.y - g.radius * Math.sin(t), q.z);
    if (d < g.tube) n++;
    depth = Math.max(depth, g.tube - d);
  }
  return { depth, n };
}
/** A tread's top face and footprint in the world: { centre, up, a, b, ha, hb } (half widths along a, b). */
function treadTop(tread, up) {
  tread.updateWorldMatrix(true, false);  // its iron was moved after the root's matrices: bring the chain up to date
  tread.geometry.computeBoundingBox();
  const bb = tread.geometry.boundingBox, half = bb.max.clone().sub(bb.min).multiplyScalar(.5), c = bb.max.clone().add(bb.min).multiplyScalar(.5).applyMatrix4(tread.matrixWorld);
  const e = tread.matrixWorld.elements, axes = [0, 1, 2].map(k => new THREE.Vector3(e[k * 4], e[k * 4 + 1], e[k * 4 + 2]).normalize());
  const hs = [half.x, half.y, half.z];
  const k = [0, 1, 2].reduce((best, k) => Math.abs(axes[k].dot(up)) > Math.abs(axes[best].dot(up)) ? k : best, 0);
  const n = axes[k].clone().multiplyScalar(Math.sign(axes[k].dot(up)));
  const [ka, kb] = [0, 1, 2].filter(x => x !== k);
  return { centre: c.addScaledVector(n, hs[k]), up: n, a: axes[ka], b: axes[kb], ha: hs[ka], hb: hs[kb] };
}

/**
 * The habit as drawn (T-3644, rider-drape.js; the ticket's coarse check): her figure with its
 * hanging cloth laid on the sheet and the rest draped and pressed as the shader does, the horse
 * and tack beside her, drawn from five sides at 300 px/m (rider_drawn.mjs). Returns the most
 * pixels of bare leg in a view and the view. `H` is the habit's knobs (HABIT, or a variant).
 */
function drawnHabit({ meshes, asset, pose, bones, root, actorRoot, tack, S, H }) {
  const env = tack.envelope, zone = pressZone(S), axis = new THREE.Vector3(0, S.axis_y_m, 0);
  const back = tack.bodyRest.clone().multiply(bones.horse_body.matrixWorld.clone().invert());
  const toEnv = new THREE.Matrix4().makeTranslation(0, -S.axis_y_m, 0).multiply(back);
  const habitOf = new Map();
  for (const m of meshes) { const kind = garmentKind(m, asset).kind; const rest = habitCloth(m, kind) && habitRest(m); if (rest) habitOf.set(m, { rest, lift: /garment_outer|apron/.test(matName(m)) || kind === 'ride' ? H.lift_m : 0 }); }
  const habitL = Math.max(.3, ...[...habitOf.values()].map(h => h.rest.below));
  const hips = pose.bones.thigh_l.getWorldPosition(new THREE.Vector3()).add(pose.bones.thigh_r.getWorldPosition(new THREE.Vector3())).multiplyScalar(.5).applyMatrix4(toEnv);
  const sheet = habitSheet(legBalls(pose.bones, toEnv).concat(headBalls(tack)), hips, H);
  const tris = [], p = new THREE.Vector3(), r = new THREE.Vector3();
  for (const m of meshes) {
    if (/^(eyes|hair|headwear|accessory)/.test(matName(m))) continue;
    const kind = garmentKind(m, asset).kind, draped = drapes(m, kind), hb = habitOf.get(m);
    const legsRest = !draped && !/^footwear/.test(matName(m)) ? habitRest(m) : null;
    const pos = m.geometry.attributes.position, P = [], leg = [];
    for (let i = 0; i < pos.count; i++) {
      m.getVertexPosition(i, p).applyMatrix4(m.matrixWorld).applyMatrix4(back);
      const qq = p.clone().sub(axis);
      if (hb) habitVertex(sheet, r.fromBufferAttribute(pos, i).applyMatrix4(hb.rest.matrix), qq, habitL, hb.lift, H);
      if (draped) drapePoint(qq, env, { seatHalfDeg: S.seat_half_angle_deg, over: hb ? zone : null, seat: zone.seat }); else pressPoint(qq, env, zone);
      P.push(qq);
      leg.push(!!legsRest && r.fromBufferAttribute(pos, i).applyMatrix4(legsRest.matrix).y < -.15);
    }
    const idx = m.geometry.index;
    for (let i = 0; i < idx.count; i += 3) {
      const a = idx.getX(i), b = idx.getX(i + 1), c = idx.getX(i + 2);
      tris.push([P[a], P[b], P[c], leg[a] && leg[b] && leg[c] ? 'leg' : 'figure']);
    }
  }
  root.traverse(m => {
    if (!m.isMesh || m.isSkinnedMesh && meshes.includes(m)) return;
    let o = m; while (o && o !== actorRoot) o = o.parent; if (o === actorRoot) return;
    const pos = m.geometry.attributes.position; if (!pos) return;
    const P = [];
    for (let i = 0; i < pos.count; i++) {
      (m.isSkinnedMesh ? m.getVertexPosition(i, p) : p.fromBufferAttribute(pos, i)).applyMatrix4(m.matrixWorld).applyMatrix4(back);
      P.push(p.clone().sub(axis));
    }
    const idx = m.geometry.index, n = idx ? idx.count : P.length - P.length % 3;
    for (let i = 0; i < n; i += 3) tris.push([P[idx ? idx.getX(i) : i], P[idx ? idx.getX(i + 1) : i + 1], P[idx ? idx.getX(i + 2) : i + 2], 'horse']);
  });
  const seen = drawnCounts(tris, { centre: hips.clone().add(new THREE.Vector3(0, -.15, 0)), size: 260, scale: 300,
    views: [['near side', 90, 10], ['near front', 40, 15], ['from above', 80, 50], ['near back', 130, 20], ['ahead', 10, 25]] });
  let leg = 0, view = '', figure = 0;
  for (const [v, n] of Object.entries(seen)) { figure += n.figure ?? 0; if ((n.leg ?? 0) > leg) { leg = n.leg; view = v; } }
  return { leg, view, figure };
}
/** T-4311: the habit before this ticket (its cloth began on the sheet only below the hips). */
const HABIT_BEFORE = Object.freeze({ ...HABIT, above_m: 0 }), TICKET_CASE = 'flynn_mary_1835_dress_study';

const near = horseGltf;
/**
 * T-4735: how each hand holds its rein, on the skin. The rein's line in the fist is the grip's
 * own (rein-grip.js path: over the index, out of the channel, the socket in the palm), carried on
 * through the palm by the same slant. Returns, for each finger and the thumb, the nearest of its
 * last two bones' skin to the rein's outside (metres; under 0, pressed into it).
 */
const FINGERS = ['index', 'middle', 'ring', 'pinky'], _rp = new THREE.Vector3();
function handParts(meshes) {
  const out = {};
  for (const m of meshes) {
    if (/^(eyes|hair|headwear|teeth|accessory)/.test(matName(m))) continue;
    dominant(m).forEach((b, i) => {
      const k = /^(index|middle|ring|pinky|thumb)_0[23]_([lr])$/.exec(b);
      if (k) ((out[k[2]] ??= {})[k[1]] ??= []).push([m, i]);
    });
  }
  return out;
}
function heldRein(pose, hands, s) {
  const [exit, out, socket] = pose.grip.path(s), far = socket.clone().addScaledVector(socket.clone().sub(out).normalize(), .05);
  const line = [exit, out, socket, far], seg = new THREE.Line3(), on = new THREE.Vector3(), gap = {};
  for (const f of [...FINGERS, 'thumb']) {
    let d = Infinity;
    for (const x of hands[s]?.[f] ?? []) {
      skinnedAt(x, _rp);
      for (let i = 0; i + 1 < line.length; i++) d = Math.min(d, _rp.distanceTo(seg.set(line[i], line[i + 1]).closestPointToPoint(_rp, true, on)));
    }
    gap[f] = d - REIN_GRIP.rein;
  }
  return gap;
}
/** The reins as drawn: each one's last ring of points (its end in the fist), root frame. */
const reinEnds = tack => tack.parts.free.children.filter(c => c.name === 'tack:rein').map(m => {
  const P = m.geometry.attributes.position, n = Math.min(4, P.count), c = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = P.count - n; i < P.count; i++) c.add(q.fromBufferAttribute(P, i));
  return c.multiplyScalar(1 / n).applyMatrix4(m.matrixWorld);
});

const riderStats = { seat: [], foot: [], frames: 0, offTread: 0, seatMissing: 0 };
const glbs = new Map();
const body = async (asset, lod) => { const k = `${asset}.lod${lod}`; if (!glbs.has(k)) glbs.set(k, await parse(`assets/humans/web/${k}.glb`)); return glbs.get(k); };
for (const s of todo) for (const lod of lods) {
  const file = `assets/humans/web/${s.asset}.lod${lod}.glb`;
  if (!fs.existsSync(new URL(file, here))) { ok(lod !== config.rider.lod, `${s.asset}: its riding level exists`); continue; }
  const T = riding.tackFor(config, s.y, s.tk ? { tack: s.tk } : null), S = T.saddle;
  const root = clone(near.scene);
  root.updateMatrixWorld(true);
  const bones = {}; root.traverse(n => { if (n.isBone) bones[n.name] = n; });
  const tack = fitTack(root, T), surf = seatSurface(tack, S), irons = treads(tack);
  const human = await body(s.asset, lod);
  const actorRoot = new THREE.Group(), fig = clone(human.scene);
  actorRoot.add(fig); root.add(actorRoot);
  const idle = human.animations.find(a => a.name === 'idle');
  if (idle) { const mx = new THREE.AnimationMixer(fig); mx.clipAction(idle).play(); mx.update(0); }
  actorRoot.updateMatrixWorld(true);
  const pose = createRiderPose(fig, actorRoot);
  ok(pose, `${s.asset} lod${lod}: the contract skeleton`);
  const meshes = []; fig.traverse(n => { if (n.isSkinnedMesh) meshes.push(n); });
  const { seat, sole, footAll } = parts(meshes, s.asset);
  ok(seat.length > 200 && sole.l.length > 10 && sole.r.length > 10, `${s.asset} lod${lod}: its seat and soles found (${seat.length}, ${sole.l.length}, ${sole.r.length})`);
  const hands = handParts(meshes);
  const gait = createHorseGait(root, { walk: clips.walk, walkCycle_m: spec.stride_m, trot: clips.trot, trotCycle_m: spec.trot_stride_m,
    canter: clips.canter, canterCycle_m: spec.canter_stride_m, gallop: clips.gallop, gallopCycle_m: spec.gallop_stride_m, rest: true });
  const fit = riding.fitFor(config.fit, s.asset, s.side ? 'side' : 'astride');
  const stirrups = s.side ? ['l'] : ['l', 'r'];
  // The habit before this ticket is drawn beside it on the ticket's own case (or every side seat with SEATED_FIT_BEFORE_ALL).
  const before = s.side && (process.env.SEATED_FIT_BEFORE_ALL || s.asset === TICKET_CASE && lod === 2);
  const row = { drawn: { leg: 0, where: 'none' }, before: { leg: 0, where: 'none' }, drawnFigure: 0, by: {}, hipsBy: {}, hips: [], footBy: {}, ballBy: {}, seat: [], seatDrawn: [], seatDrawnBy: {}, spread: 0, foot: { l: [], r: [] }, off: 0, missing: 0 };
  // T-4311: the seat as drawn, pressed onto the leather as the shader does (pressPoint, its CPU twin).
  const zone = pressZone(S), env = tack.envelope, back = new THREE.Matrix4(), backInv = new THREE.Matrix4(), qd = new THREE.Vector3();
  const life = {}, rand = seeded(s.asset.length * 7919 + lod);
  const v = new THREE.Vector3();
  const frame = (phase, { hold, L = {}, level = 0, at }) => {
    root.updateMatrixWorld(true);
    const t = saddleTargets(tack, fit, { lean: riding.leanAt(fit, level) + (L.lean ?? 0), rise: L.rise ?? 0, give: L.give ?? 0 }), w = t.world(root);
    pose.apply({ ...w, look: L.look ?? 0, sway: L.sway ?? 0, nod: L.nod ?? 0, ...riding.bodyPose(fit), reins: hold });
    tack.update(t.rootFrame(root, pose));
    for (const m of meshes) m.skeleton.update();
    surf.frame();
    // Rising at the trot the seat bones leave the leather by the rise asked for while the thighs stay on it:
    // the pelvis's points are taken less the rise, the thighs' as they are.
    const rise = L.rise ?? 0;
    back.copy(tack.bodyRest).multiply(backInv.copy(bones.horse_body.matrixWorld).invert()); backInv.copy(back).invert();
    let low = Infinity, lowAt = null, lowUV = null, hips = Infinity, lowDrawn = Infinity;
    for (const x of seat) {
      skinnedAt(x, v);
      qd.copy(v).applyMatrix4(back).sub(env.origin);
      const q0 = qd.clone();
      pressPoint(qd, env, zone);
      row.spread = Math.max(row.spread, qd.distanceTo(q0));
      const gd = surf.gap(qd.add(env.origin).applyMatrix4(backInv));
      if (gd !== null) lowDrawn = Math.min(lowDrawn, gd);
      let g = surf.gap(v);
      if (g === null) continue;
      if (x[2] === 'pelvis') { g -= rise; hips = Math.min(hips, g); }
      if (g < low) { low = g; lowAt = x; lowUV = surf.last; }
    }
    // SEATED_FIT_DEBUG: which part of her is lowest, where on the seat, and the hip joints over the leather.
    if (process.env.SEATED_FIT_DEBUG && phase === 'walk' && at === '0/12' && lowAt) {
      const j = n => mm(surf.gap(pose.bones[n].getWorldPosition(new THREE.Vector3())) ?? NaN);
      console.log(`    ${s.asset} lod${lod}: lowest ${lowAt[2]} (${lowAt[0].name}) ${mm(low)} mm at u ${lowUV.u.toFixed(2)}, phi ${lowUV.phi.toFixed(0)} deg; joints over the leather: pelvis ${j('pelvis')}, hips ${j('thigh_l')} / ${j('thigh_r')} mm`);
    }
    // T-4735: the hands closed on the reins, once they have taken them up.
    if (hold === 1) {
      const ends = reinEnds(tack);
      for (const h of ['l', 'r']) {
        const g = heldRein(pose, hands, h), R = row.rein ??= { fingers: [], thumb: [], end: 0 };
        R.fingers.push(...FINGERS.map(f => g[f]).sort((a, b) => a - b).slice(0, 3)); R.thumb.push(g.thumb);
        R.end = Math.max(R.end, Math.min(...ends.map(e => e.distanceTo(pose.grip.socket(h)))));
      }
    }
    if (!Number.isFinite(low)) { row.missing++; return; }
    row.seat.push(low); (row.by[phase] ??= []).push(low); (row.hipsBy[phase] ??= []).push(hips); row.hips.push(hips);
    row.seatDrawn.push(lowDrawn); (row.seatDrawnBy[phase] ??= []).push(lowDrawn);
    // Aside, drawn twice a stride: her bare legs must not show through the habit (and, for the
    // record, how the habit before this ticket fared on the same frame).
    if (s.side && (at === '0/12' || at === `${STRIDE_SAMPLES / 2}/${STRIDE_SAMPLES}`) && phase !== 'sit') {
      const d = drawnHabit({ meshes, asset: s.asset, pose, bones, root, actorRoot, tack, S, H: HABIT });
      row.drawnFigure += d.figure;
      if (d.leg > row.drawn.leg) row.drawn = { leg: d.leg, where: `${d.view} at ${phase} ${at}` };
      if (before) {
        const b = drawnHabit({ meshes, asset: s.asset, pose, bones, root, actorRoot, tack, S, H: HABIT_BEFORE });
        if (b.leg > row.before.leg) row.before = { leg: b.leg, where: `${b.view} at ${phase} ${at}` };
      }
    }
    // Each foot in an iron: its sole on the tread.
    for (const f of stirrups) {
      const tread = irons[f === 'l' ? 1 : -1];
      if (!tread) continue;
      const top = treadTop(tread, w.up);
      let best = Infinity;
      for (const x of sole[f]) {
        const d = skinnedAt(x, v).sub(top.centre);
        if (Math.abs(d.dot(top.a)) > top.ha + .01 || Math.abs(d.dot(top.b)) > top.hb + .01) continue;
        best = Math.min(best, d.dot(top.up));
      }
      // How the foot moves on the tread: its ball joint (where it bears) over the tread's top.
      // The lowest sole point is for where it stands; at the coarse level one vertex in or out
      // of the footprint moves that a few centimetres without the foot moving.
      const ball = pose.bones[`ball_${f}`].getWorldPosition(new THREE.Vector3()).sub(top.centre).dot(top.up);
      // T-4311: the iron's arch over the foot, not through it (its shoe or skin, the instep and toes).
      if (tread.parent?.geometry?.type === 'TorusGeometry') {
        const arch = inArch(tread.parent, footAll[f].map(x => skinnedAt(x, new THREE.Vector3())));
        row.arch = Math.max(row.arch ?? -Infinity, arch.depth); row.archN = Math.max(row.archN ?? 0, arch.n);
      }
      (row.ballBy[f] ??= []).push(ball);
      if (!Number.isFinite(best)) row.off++; else { row.foot[f].push(best); (row.footBy[`${phase} ${f}`] ??= []).push(best); }
    }
  };
  // Sit: at a stand, taking the reins up.
  gait.advance(0, 0, 0); gait.advance(0, 0, .5);
  const pick = Math.round(riding.REIN_PICKUP_S * HZ);
  for (let i = 0; i <= pick; i++) frame('sit', { hold: smooth(i / pick), at: `${(i / HZ).toFixed(2)} s` });
  // Ride: a stride of each pace.
  for (const [name, pace, cycle] of PACES) {
    gait.advance(0, pace, 0);
    for (let k = 0; k < STRIDE_SAMPLES; k++) {
      gait.advance(cycle / STRIDE_SAMPLES, pace, 0);
      const L = riding.riderLife(life, { level: gait.level, moving: gait.moving, phase: gait.phase, dt: cycle / pace / STRIDE_SAMPLES, now: k, rand });
      frame(name, { hold: 1, L, level: gait.level, at: `${k}/${STRIDE_SAMPLES}` });
    }
  }
  // At a stand with the reins up (the end of the sit) is the seat as fitted; through the paces it
  // must stay with the leather within the ticket's 15 mm of that, and each sole on its tread.
  const seat0 = row.by.sit.at(-1), hips0 = row.hipsBy.sit.at(-1), F = stirrups.map(f => row.foot[f]).flat();
  const ball0 = Object.fromEntries(stirrups.map(f => [f, row.ballBy[f][pick]]));
  // The hips (the pelvis's own points, less the rise) against where they sit at a stand; the
  // whole seat's (thighs too) for the record: rising, the inner thigh by the hip lifts a little.
  const seatMove = Math.max(...row.hips.map(e => Math.abs(e - hips0))), wholeMove = Math.max(...row.seat.map(e => Math.abs(e - seat0)));
  const footMove = Math.max(0, ...stirrups.flatMap(f => row.ballBy[f].map(e => Math.abs(e - ball0[f]))));
  const label = `${s.y}${s.tk ? ` (${s.tk})` : ''} ${s.asset} lod${lod}`;
  const drawn0 = row.seatDrawnBy.sit.at(-1), drawnLow = Math.min(...row.seatDrawn);
  report.push(`  ${label}: seat as skinned ${mm(seat0)} mm on the leather at a stand (hips ${mm(hips0)}), as drawn ${mm(drawn0)} mm (lowest ${mm(drawnLow)} through the paces; flesh and cloth spread ${mm(row.spread)} mm at most); the hips move ${mm(seatMove)} mm at most through the paces`
    + ` (the whole seat ${mm(wholeMove)}: ${mm(Math.min(...row.seat))} to ${mm(Math.max(...row.seat))}); lowest sole ${mm(Math.min(...F))} to ${mm(Math.max(...F))} mm on its tread`
    + ` (the ball moving ${mm(footMove)} mm on it), off it ${row.off} frames${row.arch !== undefined ? `; the iron's arch ${row.arch > 0 ? `${mm(row.arch)} mm into the foot (${row.archN} points)` : `${mm(-row.arch)} mm clear of the foot`}` : ''}${s.side ? `; habit drawn: ${row.drawn.leg} px of bare leg at most (${row.drawn.where})${before ? `, before T-4311 ${row.before.leg} px (${row.before.where})` : ''}` : ''}`);
  if (process.env.SEATED_FIT_DEBUG) console.log('    hips by phase', label, Object.entries(row.hipsBy).map(([k, a]) => `${k} ${mm(Math.min(...a))}..${mm(Math.max(...a))}`).join(', '));
  if (process.env.SEATED_FIT_DEBUG) console.log('    by phase', label, Object.entries(row.by).map(([k, a]) => `${k} ${mm(Math.min(...a))}..${mm(Math.max(...a))}`).join(', '));
  if (process.env.SEATED_FIT_DEBUG) console.log('    feet by phase', Object.entries(row.footBy).map(([k, a]) => `${k} ${mm(Math.min(...a))}..${mm(Math.max(...a))}`).join(', '));
  report.push(`    hands: three fingers' skin ${mm(Math.min(...row.rein.fingers))} to ${mm(Math.max(...row.rein.fingers))} mm off the rein, the thumb ${mm(Math.min(...row.rein.thumb))} to ${mm(Math.max(...row.rein.thumb))}; the rein ends ${mm(row.rein.end)} mm from the palm's grip`);
  riderStats.seat.push(...row.seat); (riderStats.seatDrawn ??= []).push(...row.seatDrawn); riderStats.spread = Math.max(riderStats.spread ?? 0, row.spread); riderStats.foot.push(...F); riderStats.offTread += row.off; riderStats.seatMissing += row.missing;
  riderStats.frames += row.seat.length + row.missing;
  riderStats.seatMove = Math.max(riderStats.seatMove ?? 0, seatMove); riderStats.footMove = Math.max(riderStats.footMove ?? 0, footMove);
  if (s.side) riderStats.drawn = Math.max(riderStats.drawn ?? 0, row.drawn.leg);
  if (!process.env.SEATED_FIT_REPORT_ONLY) {
    ok(row.missing === 0, `${label}: the seat is over the saddle's leather every frame (${row.missing} frames not)`);
    ok(seatMove <= SEAT_MM * MM, `${label}: the hips stay within ${SEAT_MM} mm of where they sit on the leather at a stand through walk, trot (less the rise), canter and gallop (${mm(seatMove)} mm)`);
    // T-4311: the seat as drawn sits on the leather, not in it, every frame, and touches it at a stand.
    ok(drawnLow >= -SINK_MM * MM, `${label}: the drawn seat no deeper in the leather than ${SINK_MM} mm at any pace (${mm(drawnLow)})`);
    ok(drawn0 <= CONTACT_MM * MM, `${label}: the drawn seat on the leather at a stand, within ${CONTACT_MM} mm (${mm(drawn0)})`);
    ok(row.off === 0, `${label}: each foot in an iron is over its tread every frame (${row.off} not)`);
    ok(footMove <= FOOT_MM * MM, `${label}: each foot's ball stays within ${FOOT_MM} mm of where it stands on its tread at a stand (${mm(footMove)} mm)`);
    // T-4311: each foot rests on its tread: its lowest sole point over it no deeper than a cushion's give, never off it.
    ok(Math.min(...F) >= -SINK_MM * MM && Math.max(...F) <= CONTACT_MM * MM, `${label}: the lowest sole point on its tread's top, ${SINK_MM} mm under to ${CONTACT_MM} mm over (${mm(Math.min(...F))} to ${mm(Math.max(...F))})`);
    ok(row.arch === undefined || row.arch <= ARCH_MM * MM, `${label}: the iron's arch over the foot, no more than ${ARCH_MM} mm into it (${mm(row.arch ?? 0)})`);
    // T-4735: three fingers closed on each rein and the thumb over it, the rein ending in the palm.
    ok(Math.max(...row.rein.fingers) <= GRIP_MM * MM && Math.min(...row.rein.fingers) >= -GRIP_MM * MM && Math.max(...row.rein.thumb) <= GRIP_MM * MM && row.rein.end <= .002,
      `${label}: both hands closed on the reins at every pace (fingers ${mm(Math.max(...row.rein.fingers))}, thumb ${mm(Math.max(...row.rein.thumb))} mm off; the rein's end ${mm(row.rein.end)} mm from the grip)`);
    if (s.side) {
      ok(row.drawnFigure > 20000 && row.drawn.leg <= DRAWN_LEG_PX, `${label}: aside, drawn from five sides twice a stride at each pace, her bare legs do not show through the habit (${row.drawn.leg} px at most, ${row.drawn.where})`);
      // The ticket's own find: Mary Flynn's 1835 habit at the far level showed 52 px of leg at
      // 1.4 m/s. The check must still see it on the habit as it was.
      if (s.asset === TICKET_CASE && lod === 2)
        ok(row.before.leg > DRAWN_LEG_PX, `${label}: the habit before T-4311 showed her leg (${row.before.leg} px, ${row.before.where}): the check sees the fault`);
    }
  }
  gait.dispose(); root.remove(actorRoot); tack.dispose();
}
for (const line of report) console.log(line);
// The fault T-4311 was opened for is still there in the skinned body: the drawn seat is the fix.
if (riderStats.seat.length) ok(Math.min(...riderStats.seat) < -SINK_MM / 1000, `as skinned the seat still sinks ${mm(-Math.min(...riderStats.seat))} mm into the leather somewhere: the check sees the fault`);
console.log(`riders: ${riderStats.frames} frames; the seat moves ${mm(riderStats.seatMove)} mm at most against the leather; as skinned it sits ${mm(-Math.max(...riderStats.seat))} to ${mm(-Math.min(...riderStats.seat))} mm into it, `
  + `as drawn ${mm(Math.min(...riderStats.seatDrawn))} to ${mm(Math.max(...riderStats.seatDrawn))} mm on it (spread ${mm(riderStats.spread)} mm at most); `
  + `soles move ${mm(riderStats.footMove)} mm at most, lowest sole ${mm(Math.min(...riderStats.foot))} to ${mm(Math.max(...riderStats.foot))} mm on the tread, off it ${riderStats.offTread} frames; habit ${riderStats.drawn ?? '-'} px of leg at most`);
console.log(`seated fit (T-4311): ${checks} checks PASS`);
