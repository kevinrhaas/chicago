// SPDX-License-Identifier: GPL-3.0-or-later
// T-4316 (People H31): movement with individual weight and timing, on the CPU (no WebGL), on the
// real exports and their clips. Deterministic; prints one line per check and an evidence JSON
// with --json <path>.
//
//   - bearings: every person draws their own counter-rotation, head steadiness and breath depth
//     within bounds, the same for the same id on every load; a young child holds the head on the
//     trunk (less steady in space) and breathes faster, by age;
//   - loads: a carried thing leans the trunk the way a body balances it (away from a hand's load,
//     forward under one on the back, back under one in front), within bounds, with the eyes kept
//     level and the feet exactly where they were; the dress's own basket is read from the export;
//   - ten simultaneous walkers (men, women in skirts, an errand woman with her basket, children
//     from two to nine) side by side: cadence and pelvis travel inside the reference ranges
//     (adults and Sutherland's children), no two neighbours phase-locked, each trunk its own;
//   - a 45 s waiting group of eight standing shoulder to shoulder: no two neighbours begin the
//     same gesture (a look to the same side, the weight onto the same leg) on the same beat, where
//     the same eight spread out of each other's reach do, by chance; and two runs agree exactly.
//
//   node tools/test_human_bearing.mjs [--json out.json]
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const here = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', here);
const three = new URL('three.core.js', vendor).href;
const THREE = await import(three);
const data = (text) => `data:text/javascript;base64,${Buffer.from(text).toString('base64')}`;
const utils = {};
for (const name of ['BufferGeometryUtils', 'SkeletonUtils']) {
  utils[name] = data((await fs.readFile(new URL(`addons/utils/${name}.js`, vendor), 'utf8')).replace("from 'three'", `from '${three}'`));
}
const gltfURL = new URL('addons/loaders/GLTFLoader.js', vendor);
const loaderSource = (await fs.readFile(gltfURL, 'utf8')).replace(/from '([^']+)'/g, (_, spec) => {
  const name = Object.keys(utils).find((k) => spec.endsWith(`/${k}.js`));
  return `from '${spec === 'three' ? three : name ? utils[name] : new URL(spec, gltfURL).href}'`;
});
const { GLTFLoader } = await import(data(loaderSource));
const { MeshoptDecoder } = await import(new URL('addons/libs/meshopt_decoder.module.js', vendor));
await MeshoptDecoder.ready;
globalThis.self ??= globalThis;
const js = async (name) => (await fs.readFile(new URL(`renderers/web/js/${name}`, here), 'utf8')).replace("from 'three'", `from '${three}'`);
const driverLife = data(await js('driver-life.js'));
const L = await import(data((await js('human-life.js')).replace("from './driver-life.js'", `from '${driverLife}'`)));
const { createHumanLife, bearingFor, breathsAtAge, BEARING, BREATH, REFERENCE, LOAD_KG, LOAD_LEAN, loadPosture, childCadenceAt, clearGestures } = L;
const { createHumanGait } = await import(data(await js('human-gait.js')));

const jsonOut = (() => { const i = process.argv.indexOf('--json'); return i > 0 ? process.argv[i + 1] : null; })();
const evidence = { ticket: 'T-4316', audit: 'H31', harness: 'tools/test_human_bearing.mjs', hz: 30, checks: {} };
const DEG = Math.PI / 180;

function geometryOnly(bytes) {
  const n = bytes.readUInt32LE(12), doc = JSON.parse(bytes.subarray(20, 20 + n));
  for (const m of doc.materials ?? []) {
    delete m.normalTexture; delete m.occlusionTexture; delete m.emissiveTexture;
    if (m.pbrMetallicRoughness) { delete m.pbrMetallicRoughness.baseColorTexture; delete m.pbrMetallicRoughness.metallicRoughnessTexture; }
  }
  const json0 = Buffer.from(JSON.stringify(doc)), json = Buffer.concat([json0, Buffer.alloc(-json0.length & 3, 32)]);
  const bin = bytes.subarray(28 + n), out = Buffer.alloc(28 + json.length + bin.length);
  out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(json.length, 12); out.writeUInt32LE(0x4e4f534a, 16); json.copy(out, 20);
  out.writeUInt32LE(bin.length, 20 + json.length); out.writeUInt32LE(0x004e4942, 24 + json.length); bin.copy(out, 28 + json.length);
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
}
const glbCache = new Map();
async function rig(asset, { lod = 2, clip = 'idle', at = [0, 0, 0], heading = 0 } = {}) {
  if (!glbCache.has(asset)) glbCache.set(asset, geometryOnly(await fs.readFile(new URL(`assets/humans/web/${asset}.lod${lod}.glb`, here))));
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(glbCache.get(asset).slice(0), '');
  const root = new THREE.Group(); root.position.set(...at); root.rotation.y = heading; root.add(gltf.scene);
  const mixer = new THREE.AnimationMixer(gltf.scene);
  const anim = gltf.animations.find((a) => a.name === clip) ?? gltf.animations.find((a) => a.name === 'idle');
  mixer.clipAction(anim).play(); mixer.update(0); root.updateMatrixWorld(true);
  const B = {}; gltf.scene.traverse((o) => { if (o.isBone) B[o.name] = o; });
  return { root, scene: gltf.scene, mixer, B };
}
const world = (o) => o.getWorldPosition(new THREE.Vector3());
/** A bone's world tilt: roll (+ to the figure's right) and pitch (+ forward) of its up axis, degrees. */
function tilt(bone, root) {
  const q = bone.getWorldQuaternion(new THREE.Quaternion());
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q).applyAxisAngle(new THREE.Vector3(0, 1, 0), -root.rotation.y);
  // Figure frame: +x the figure's left, +z forward.
  return { roll: Math.atan2(-up.x, up.y) / DEG, pitch: Math.atan2(up.z, up.y) / DEG };
}
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const pass = (k, line, rec) => { console.log(`${k}: ${line}: PASS`); evidence.checks[k] = rec ?? line; };

// ---- 1. Bearings: bounded, stable, conditioned on build and age.
{
  const ids = Array.from({ length: 400 }, (_, i) => `walker-${i}`);
  const all = ids.map((id) => bearingFor({ id, age: 35, stature: 1.72, shoulders: 0.344 }));
  for (const b of all) {
    assert(b.counter >= BEARING.counter[0] * 0.9 - 1e-9 && b.counter <= BEARING.counter[1] * 1.1 + 1e-9, `counter ${b.counter}`);
    assert(b.headSteady >= BEARING.headSteady[0] - 1e-9 && b.headSteady <= BEARING.headSteady[1] + 1e-9, `head ${b.headSteady}`);
    assert(b.breath >= BEARING.breath[0] && b.breath <= BEARING.breath[1], `breath ${b.breath}`);
    assert.equal(b.breathRate, 1, 'a grown person keeps the breath drawn for them');
  }
  assert.deepEqual(bearingFor({ id: 'walker-7', age: 35, stature: 1.72, shoulders: 0.344 }), all[7], 'the same person, the same bearing');
  const spread = (k) => Math.max(...all.map((b) => b[k])) - Math.min(...all.map((b) => b[k]));
  assert(spread('counter') > 0.15 && spread('headSteady') > 0.1 && spread('breath') > 0.25, 'people differ');
  const broad = bearingFor({ id: 'walker-7', age: 35, stature: 1.72, shoulders: 0.42 }), slight = bearingFor({ id: 'walker-7', age: 35, stature: 1.72, shoulders: 0.3 });
  assert(broad.counter < all[7].counter && slight.counter > all[7].counter, 'a broad chest turns back less');
  const kid = (age) => mean(ids.slice(0, 100).map((id) => bearingFor({ id, age, stature: 1.1, shoulders: 0.22 }).headSteady));
  const k2 = kid(2), k5 = kid(5), k9 = kid(9), grown = mean(all.slice(0, 100).map((b) => b.headSteady));
  assert(k2 < k5 && k5 < k9 && k9 <= grown + 1e-9 && k2 < 0.72, `head steadiness by age ${k2} ${k5} ${k9} ${grown}`);
  const rates = [1, 3, 6, 10, 14, 30].map((a) => breathsAtAge(a));
  for (let i = 1; i < rates.length; i++) assert(rates[i] <= rates[i - 1], 'breathing slows with age');
  assert(rates[0] >= 30 && rates[0] <= 40 && rates[2] >= 20 && rates[2] <= 26 && rates[5] === BREATH.adult, `breaths ${rates}`);
  pass('bearings', `400 people: counter x${Math.min(...all.map((b) => b.counter)).toFixed(3)}..${Math.max(...all.map((b) => b.counter)).toFixed(3)}, head steady ${Math.min(...all.map((b) => b.headSteady)).toFixed(3)}..${Math.max(...all.map((b) => b.headSteady)).toFixed(3)}; child head steady ${k2.toFixed(2)} at 2, ${k5.toFixed(2)} at 5, ${k9.toFixed(2)} at 9 vs ${grown.toFixed(2)} grown; breaths/min ${rates.map((r) => r.toFixed(0)).join(' ')} at 1, 3, 6, 10, 14, 30`,
    { counter: [Math.min(...all.map((b) => b.counter)), Math.max(...all.map((b) => b.counter))], headSteady: { age2: k2, age5: k5, age9: k9, adult: grown }, breathsPerMin: { 1: rates[0], 3: rates[1], 6: rates[2], 10: rates[3], 14: rates[4], 30: rates[5] } });
}

// ---- 2. Loads by statics: direction and bounds for every kind.
{
  const hand = (side) => ({ side, wrist_from_shoulder: [side === 'l' ? 0.205 : -0.205, -0.39, 0.05] });
  assert.deepEqual(loadPosture(null), { roll: 0, pitch: 0, effort: 1, kg: 0 });
  const basketL = loadPosture({ kind: 'basket', mode: 'hand', hold: hand('l') }, { stature: 1.62 });
  const basketR = loadPosture({ kind: 'basket', mode: 'hand', hold: hand('r') }, { stature: 1.62 });
  const bucket = loadPosture({ kind: 'bucket', mode: 'hand', hold: hand('r') }, { stature: 1.62 });
  const back = loadPosture({ kind: 'featherbed', mode: 'back' }, { stature: 1.75 });
  const front = loadPosture({ kind: 'blanket_bale', mode: 'front' }, { stature: 1.75 });
  const shoulder = loadPosture({ kind: 'bundle', mode: 'shoulder', hold: { side: 'r' } }, { stature: 1.75 });
  const childBack = loadPosture({ kind: 'featherbed', mode: 'back' }, { stature: 1.2, age: 9 });
  assert(basketL.roll > 1 && basketR.roll < -1 && Math.abs(basketL.roll + basketR.roll) < 1e-9, 'a hand load leans the trunk away from it');
  assert(Math.abs(bucket.roll) > Math.abs(basketR.roll), 'a heavier load leans further');
  assert(back.pitch > 1.5 && front.pitch < -1.5 && Math.abs(back.roll) < 1e-9, 'forward under a back load, back under a front one');
  assert(childBack.pitch > back.pitch, 'the same load leans a child further');
  for (const kind of Object.keys(LOAD_KG)) for (const mode of ['hand', 'shoulder', 'back', 'front', 'drag']) {
    const p = loadPosture({ kind, mode, hold: mode === 'hand' ? hand('l') : null }, { stature: 1.1, age: 5 });
    assert(Math.abs(p.roll) <= LOAD_LEAN.maxRoll_deg + 1e-9 && Math.abs(p.pitch) <= LOAD_LEAN.maxPitch_deg + 1e-9 && p.effort >= 1 && p.effort <= 1.35 + 1e-9, `${kind} ${mode} bounded`);
  }
  pass('load statics', `basket in the left hand roll ${basketL.roll.toFixed(2)} deg (right ${basketR.roll.toFixed(2)}), bucket ${bucket.roll.toFixed(2)}, bundle on the shoulder ${shoulder.roll.toFixed(2)}/${shoulder.pitch.toFixed(2)}, featherbed on the back pitch ${back.pitch.toFixed(2)} (a child of nine ${childBack.pitch.toFixed(2)}), bale in front ${front.pitch.toFixed(2)}; every kind within ${LOAD_LEAN.maxRoll_deg}/${LOAD_LEAN.maxPitch_deg} deg`,
    { basketL, basketR, bucket, shoulder, back, childBack, front });
}

// ---- 3. Loads on a real body: the trunk leans, the eyes stay level, the feet do not move.
{
  clearGestures();
  const run = async (load, state = 'standing') => {
    const r = await rig('glessner_john_j_1904', { at: [40, 0, 40], heading: 0.6 });
    const life = createHumanLife({ id: 'load-check', scene: r.scene, age: 45 });
    if (load) life.carry(load);
    const rows = [];
    for (let f = 0; f < 150; f++) {
      life.unwind(); r.mixer.update(1 / 30); life.apply(1 / 30, { state, root: r.root }); r.root.updateMatrixWorld(true);
      if (f >= 120) rows.push({ chest: tilt(r.B.spine_03, r.root), head: tilt(r.B.head, r.root), feet: ['foot_l', 'foot_r'].map((n) => world(r.B[n])) });
    }
    return rows;
  };
  const none = await run(null);
  const cases = {
    'basket, left hand': [{ kind: 'basket', mode: 'hand', hold: { side: 'l', wrist_from_shoulder: [0.205, -0.39, 0.05] } }, 'roll', 1],
    'bucket, right hand': [{ kind: 'bucket', mode: 'hand', hold: { side: 'r', wrist_from_shoulder: [-0.205, -0.39, 0.05] } }, 'roll', -1],
    'featherbed, back': [{ kind: 'featherbed', mode: 'back', hold: null }, 'pitch', 1],
    'bale, front': [{ kind: 'blanket_bale', mode: 'front', hold: null }, 'pitch', -1],
  };
  const out = {};
  for (const [name, [load, axis, sign]] of Object.entries(cases)) {
    const rows = await run(load);
    const d = mean(rows.map((x, k) => x.chest[axis] - none[k].chest[axis]));
    const head = Math.max(...rows.map((x, k) => Math.hypot(x.head.roll - none[k].head.roll, x.head.pitch - none[k].head.pitch)));
    const feet = Math.max(...rows.map((x, k) => Math.max(x.feet[0].distanceTo(none[k].feet[0]), x.feet[1].distanceTo(none[k].feet[1]))));
    assert(d * sign > 0.8 && Math.abs(d) < 10, `${name}: the chest leans ${d.toFixed(2)} deg in ${axis}`);
    assert(head < Math.abs(d) * 0.35 + 0.3, `${name}: the head is kept level (${head.toFixed(2)} deg against ${d.toFixed(2)})`);
    assert(feet < 1e-6, `${name}: the feet stay where they were (${(feet * 1000).toFixed(4)} mm)`);
    out[name] = { chest_deg: +d.toFixed(3), axis, head_deg: +head.toFixed(3), feet_mm: +(feet * 1000).toFixed(5) };
  }
  // Put down: back to the empty-handed trunk.
  {
    const r = await rig('glessner_john_j_1904', { at: [40, 0, 40], heading: 0.6 });
    const life = createHumanLife({ id: 'load-check', scene: r.scene, age: 45 });
    life.carry(cases['bucket, right hand'][0]);
    for (let f = 0; f < 60; f++) { life.unwind(); r.mixer.update(1 / 30); life.apply(1 / 30, { state: 'standing', root: r.root }); }
    life.carry(null);
    for (let f = 0; f < 90; f++) { life.unwind(); r.mixer.update(1 / 30); life.apply(1 / 30, { state: 'standing', root: r.root }); }
    assert(Math.abs(life.snapshot().load_roll_deg) < 0.2, `put down, the lean goes (${life.snapshot().load_roll_deg})`);
  }
  // The errand dress's own basket, read from the export's wardrobe.
  const errand = await rig('nelson_christine_1904_errand', { at: [44, 0, 40] });
  const own = createHumanLife({ id: 'errand', scene: errand.scene, age: 30 });
  assert(own.load.roll > 1, `the errand dress's basket leans her trunk (${own.load.roll.toFixed(2)})`);
  pass('load on a body', `${Object.entries(out).map(([k, v]) => `${k} ${v.chest_deg} deg ${v.axis}, head ${v.head_deg}, feet ${v.feet_mm} mm`).join('; ')}; errand dress's own basket ${own.load.roll.toFixed(2)} deg`, { ...out, errand_roll_deg: own.load.roll });
}

// ---- 4. Ten simultaneous walkers.
const WALKERS = [
  { asset: 'glessner_john_j_1904', sex: 'male', age: 47 },
  { asset: 'glessner_frances_m_1904', sex: 'female', age: 44, skirt: true },
  { asset: 'bardwell_otis_1835', sex: 'male', age: 30 },
  { asset: 'nelson_christine_1904_errand', sex: 'female', age: 30, skirt: true },
  { asset: 'mahoney_patrick_1835', sex: 'male', age: 38 },
  { asset: 'potawatomi_man_1812', sex: 'male', age: 33 },
  { asset: 'woman_working_1812', sex: 'female', age: 28, skirt: true },
  { asset: 'child_girl_1812', sex: 'female', age: 6, child: true },
  { asset: 'child_toddler_1904', sex: 'male', age: 2, child: true },
  { asset: 'child_boy_1904', sex: 'male', age: 9, child: true },
];
async function tenWalkers(stagger) {
  clearGestures();
  const hz = 30, dt = 1 / hz, seconds = 16, warm = 5;
  const ws = [];
  for (const [i, w] of WALKERS.entries()) {
    const r = await rig(w.asset, { clip: 'walk', at: [i * 1.1, 0, 0], heading: 0 });
    const id = `walker:${w.asset}:${i}`;
    const gait = createHumanGait({ id, scene: r.scene, profile: { sex: w.sex, age: w.age, skirt: !!w.skirt } });
    const life = createHumanLife({ id, scene: r.scene, age: w.age });
    assert(gait?.bound && life?.bound, `${w.asset} binds`);
    // A group does not set off on one beat: each starts a little after the last (`stagger`).
    ws.push({ ...w, id, r, gait, life, start: stagger ? ((i * 0.37) % 1.3) : 0, cycles: 0, lastPhase: null, pelvis: [], yawPel: [], yawThx: [], phases: [] });
  }
  const yaw = (b) => { const v = new THREE.Vector3(1, 0, 0).applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion())); return Math.atan2(-v.z, v.x) / DEG; };
  for (let f = 0; f < hz * seconds; f++) {
    const t = f * dt;
    for (const w of ws) {
      const walking = t >= w.start;
      const moved = walking ? w.gait.speed * w.gait.pace * dt : 0;
      w.r.root.position.z += moved; w.r.root.updateMatrixWorld(true);
      w.life.unwind(); w.r.mixer.update(dt);
      w.gait.apply(dt, { state: walking ? 'walking' : 'standing', root: w.r.root, moved });
      w.life.apply(dt, { state: walking ? 'walking' : 'standing', root: w.r.root, gait: w.gait });
      w.r.scene.updateMatrixWorld(true);
      if (t < warm) { w.lastPhase = w.gait.phase; continue; }
      if (w.lastPhase !== null && w.gait.phase < w.lastPhase - 0.5) w.cycles++;
      w.lastPhase = w.gait.phase;
      w.phases.push(w.gait.phase);
      w.pelvis.push(world(w.r.B.pelvis).y - w.r.root.position.y);
      w.yawPel.push(yaw(w.r.B.pelvis)); w.yawThx.push(yaw(w.r.B.spine_03));
    }
  }
  const span = seconds - warm, rows = [];
  for (const w of ws) {
    const cadence = (2 * w.cycles / span) * 60;
    const exact = w.gait.cadence * 60; // the walk's own cadence, steps a minute
    // Pelvis travel: the rise and fall over each step, averaged.
    const stepFrames = Math.round(hz * 60 / exact), travel = [];
    for (let k = 0; k + stepFrames <= w.pelvis.length; k += stepFrames) { const s = w.pelvis.slice(k, k + stepFrames); travel.push(Math.max(...s) - Math.min(...s)); }
    const pelvisTravel = mean(travel);
    // The thorax's yaw range against the pelvis's, in the world: a share of it taken back.
    const range = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };
    const thxShare = range(w.yawThx) / Math.max(1e-6, range(w.yawPel));
    rows.push({ asset: w.asset, age: w.age, start_s: +w.start.toFixed(2), cadence_counted: +cadence.toFixed(1), cadence: +exact.toFixed(1), pelvis_travel_mm: +(pelvisTravel * 1000).toFixed(1), thorax_over_pelvis_yaw: +thxShare.toFixed(3), counter: +w.life.bearing.counter.toFixed(3), head_steady: +w.life.bearing.headSteady.toFixed(3) });
    if (w.child) {
      const ref = childCadenceAt(Math.min(w.age, 7)), tol = REFERENCE.childCadence.tolerance;
      // Past seven the cadence moves toward an adult's (gaitProfile): between the two.
      const lo = w.age > 7 ? REFERENCE.adultCadence[0] : ref * (1 - tol), hi = ref * (1 + tol);
      assert(exact >= lo && exact <= hi, `${w.asset} at ${w.age}: ${exact.toFixed(0)} steps/min, reference ${lo.toFixed(0)}-${hi.toFixed(0)}`);
      assert(pelvisTravel > 0.006 && pelvisTravel < REFERENCE.pelvisTravel_m[1], `${w.asset}: pelvis travel ${(pelvisTravel * 1000).toFixed(1)} mm`);
    } else {
      assert(exact >= REFERENCE.adultCadence[0] && exact <= REFERENCE.adultCadence[1], `${w.asset}: ${exact.toFixed(0)} steps/min`);
      assert(pelvisTravel >= REFERENCE.pelvisTravel_m[0] && pelvisTravel <= REFERENCE.pelvisTravel_m[1], `${w.asset}: pelvis travel ${(pelvisTravel * 1000).toFixed(1)} mm`);
    }
    // The counted steps agree with the walk's own cadence within a step over the span.
    assert(Math.abs(cadence - exact) <= (2 / span) * 60 + 1e-6, `${w.asset}: counted ${cadence.toFixed(1)} vs ${exact.toFixed(1)}`);
    assert(thxShare < 0.95, `${w.asset}: the thorax turns less than the pelvis (${thxShare.toFixed(2)})`);
  }
  // Neighbours on the same beat: a step falls at phase 0 and 0.5, so the beat offset of a pair is
  // their phase difference folded to [0, 0.25] cycle. Counted as the share of frames under 0.03
  // (about a 30 Hz frame at a walking cadence).
  const beats = [];
  for (let i = 0; i + 1 < ws.length; i++) {
    const a = ws[i], b = ws[i + 1];
    const off = a.phases.map((p, k) => { const d = ((p - b.phases[k]) % 0.5 + 0.5) % 0.5; return Math.min(d, 0.5 - d); });
    beats.push({ pair: `${a.asset} / ${b.asset}`, same_beat_share: +(off.filter((x) => x < 0.03).length / off.length).toFixed(3), median_offset: +[...off].sort((x, y) => x - y)[off.length >> 1].toFixed(3) });
    assert(Math.abs(a.life.bearing.counter - b.life.bearing.counter) > 1e-3 || Math.abs(a.life.bearing.headSteady - b.life.bearing.headSteady) > 1e-3, 'neighbours carry their trunks alike');
  }
  return { span, rows, beats };
}
{
  const staggered = await tenWalkers(true);
  for (const b of staggered.beats) assert(b.same_beat_share < 0.5, `${b.pair} step on the same beat ${b.same_beat_share} of the time`);
  // Reported, not gated: all ten set off on the same frame.
  const together = await tenWalkers(false);
  const locked = together.beats.filter((b) => b.same_beat_share >= 0.5);
  pass('ten walkers', staggered.rows.map((r) => `${r.asset} ${r.cadence}/min ${r.pelvis_travel_mm} mm thx/pel ${r.thorax_over_pelvis_yaw}`).join('; ') + `; neighbours on the same beat ${staggered.beats.map((b) => b.same_beat_share).join(' ')} of the time (set off together: ${locked.length} pair(s) in step: ${locked.map((b) => b.pair).join(', ') || 'none'})`,
    { seconds: staggered.span, walkers: staggered.rows, neighbours: staggered.beats, set_off_together: { neighbours: together.beats, in_step: locked.map((b) => b.pair) } });
}

// ---- 5. A 45 s waiting group: no neighbours on the same gesture on the same beat.
async function waitingGroup(gap, n = 8, seconds = 45) {
  clearGestures();
  const hz = 30, dt = 1 / hz, people = [];
  const assets = ['bardwell_otis_1835', 'glessner_frances_m_1904', 'mahoney_patrick_1835', 'woman_working_1812', 'glessner_john_j_1904', 'nelson_christine_1904_errand', 'potawatomi_man_1812', 'child_girl_1812'];
  for (let i = 0; i < n; i++) {
    const r = await rig(assets[i % assets.length], { lod: 3, at: [i * gap, 0, 0], heading: 0 });
    const life = createHumanLife({ id: `wait:${i}`, scene: r.scene, age: i === 7 ? 6 : 35 });
    people.push({ r, life, onsets: [], last: { gaze: 0, shift: 0 } });
  }
  let waits = 0;
  for (let f = 0; f < hz * seconds; f++) {
    for (const p of people) {
      p.life.unwind(); p.r.mixer.update(dt); p.life.apply(dt, { state: 'standing', root: p.r.root });
      const b = p.life.beat;
      if (b.gazePicks !== p.last.gaze) { p.onsets.push({ t: f * dt, key: b.gaze }); p.last.gaze = b.gazePicks; }
      if (b.shifts !== p.last.shift) { p.onsets.push({ t: f * dt, key: b.shift }); p.last.shift = b.shifts; }
    }
  }
  for (const p of people) waits += p.life.beat.waits;
  const same = [];
  for (let i = 0; i + 1 < n; i++) {
    for (const a of people[i].onsets) for (const b of people[i + 1].onsets) {
      if (a.key === b.key && Math.abs(a.t - b.t) < REFERENCE.beat_s) same.push({ pair: [i, i + 1], key: a.key, t: +a.t.toFixed(3), dt: +(b.t - a.t).toFixed(3) });
    }
  }
  return { same, waits, gestures: people.reduce((s, p) => s + p.onsets.length, 0), onsets: people.map((p) => p.onsets.map((o) => `${o.t.toFixed(3)}:${o.key}`)) };
}
{
  const together = await waitingGroup(0.6);
  const again = await waitingGroup(0.6);
  assert.deepEqual(again.onsets, together.onsets, 'the waiting group repeats exactly');
  const apart = await waitingGroup(9);
  assert(together.gestures > 8 * 12, `the group keeps moving (${together.gestures} gestures in 45 s)`);
  assert.equal(together.same.length, 0, `neighbours on the same gesture on the same beat: ${JSON.stringify(together.same)}`);
  pass('waiting group', `8 standing 0.6 m apart for 45 s: ${together.gestures} gestures, ${together.same.length} neighbour pairs on the same gesture within ${REFERENCE.beat_s} s (${together.waits} waits for a neighbour); the same 8 spread 9 m apart (out of reach): ${apart.same.length} such coincidences by chance; two runs identical`,
    { gap_m: 0.6, seconds: 45, gestures: together.gestures, coincidences: together.same.length, waits: together.waits, control_apart_coincidences: apart.same.length, control_apart: apart.same });
}

if (jsonOut) await fs.writeFile(jsonOut, JSON.stringify(evidence, null, 1) + '\n');
console.log('human bearing (T-4316): PASS');
