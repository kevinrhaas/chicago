#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4312 (People H27): the reference motion library's comparison harness.
//
//   node tools/motion_reference_compare.mjs            print the comparison
//   node tools/motion_reference_compare.mjs --write    re-derive data/humans/motion_library/comparison.json
//   node tools/motion_reference_compare.mjs --check    re-derive it and refuse a difference (check.sh)
//   node tools/motion_reference_compare.mjs --json F   the whole comparison as JSON (F = - for stdout)
//
// For each of the six profiles in data/humans/motion_library/manifest.json it drives the
// procedural layer (renderers/web/js/human-gait.js) on real exports at 60 Hz, plays the
// clips the manifest lists on the same bodies, and measures both the same way:
//
//   - CONTACT MARKERS. A foot is on the ground while its lowest skinned sole point is
//     within CONTACT.height_m of the ground and that same point moves less than
//     CONTACT.speed_m_s over it. Heel strike and toe-off are the frames that state changes.
//     They are matched to the markers the motion itself declares (the solver's own
//     `snapshot().stance`; a clip's manifest markers) and pass when every matched pair is
//     within one 60 Hz frame.
//   - LOOP CONTINUITY. A looping clip's last key must equal its first and its last step
//     must not jump against its first. The solver's steady cycle must not change a leg
//     joint by more at the cycle's wrap than anywhere else in the cycle.
//   - AGAINST THE MEASURED NORMS. Speed, cadence, stance share and the knee's flexion
//     through the cycle against data/humans/gait (WBDS walking at 1.24 m/s; the running
//     dataset at 2.5-4.5 m/s), the same tables human-gait.js is built from. A knee that
//     matches the curves it was built from proves the IK delivers them, not that the walk
//     is right: only an approved reference clip can say that.
//
// Where a clip and the solver both cover a profile it names, metric by metric, which is
// nearer the measured norm (`solver_wins`). No reference clip is approved yet (capture or
// licensing is the owner's decision, README.md), so every comparison here is against the
// project's own embedded clips and the published tables. Deterministic: no clocks, no
// randomness, numbers rounded before they are compared.
import fs from 'node:fs/promises';
import fss from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const here = new URL('../', import.meta.url);
const LIB = path.join(APP, 'data/humans/motion_library');
const MANIFEST = path.join(LIB, 'manifest.json');
const REPORT = path.join(LIB, 'comparison.json');

export const HZ = 60;
export const FRAME_S = 1 / HZ;
export const CONTACT = Object.freeze({ height_m: 0.006, speed_m_s: 0.12 });
/** A loop closes when its last key is its first, to well under what a 60 Hz frame of motion moves. */
export const CLOSURE = Object.freeze({ rotation_deg: 0.05, translation_m: 1e-4 });
const DEG = 180 / Math.PI;
// Every skinned vertex whose weights are mostly the foot's or the ball's: a shoe's heel edge is
// blended with the calf, and sampling only the fully weighted ones missed it by 12 mm at a heel strike.
const SOLE_STEP = 1, SOLE_WEIGHT = 0.5;
const LEG_BONES = ['pelvis', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r', 'ball_l', 'ball_r'];
const SIDES = ['l', 'r'];
const OFFSET = { l: 0, r: 0.5 };
const mod1 = (x) => ((x % 1) + 1) % 1;
const r = (x, d = 3) => (Number.isFinite(x) ? +x.toFixed(d) : null);

// ---- modules, loaded as test_human_gait.mjs loads them (the vendored three, no browser) ----
export async function loadModules() {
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
  const src = (await fs.readFile(new URL('renderers/web/js/human-gait.js', here), 'utf8')).replace("from 'three'", `from '${three}'`);
  const gait = await import(data(src));
  return { THREE, GLTFLoader, MeshoptDecoder, gait };
}

/** The GLB with its pictures stripped (the motion needs none). */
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

// ---- pure measurement helpers (exported for the self-test) ----

/**
 * Contact state per frame from the lowest sole point's height above the ground and its own
 * horizontal speed. `rows` = [{ h, v }] for one foot. Returns booleans.
 */
export function contactStates(rows, { height_m = CONTACT.height_m, speed_m_s = CONTACT.speed_m_s } = {}) {
  return rows.map((x) => x.h <= height_m && x.v <= speed_m_s);
}

/** Frames (indices) where a boolean series turns on (`strike`) and off (`off`). */
export function transitions(states) {
  const strike = [], off = [];
  for (let i = 1; i < states.length; i++) {
    if (states[i] && !states[i - 1]) strike.push(i);
    if (!states[i] && states[i - 1]) off.push(i);
  }
  return { strike, off };
}

/**
 * Pair each declared event frame with the nearest measured one of the same kind. Returns
 * the largest offset in frames (null when a declared event has no measured partner within
 * `window` frames) and the counts. With `length`, a declared event within `window` of
 * either end of the series is left out: its partner may lie outside what was measured.
 */
export function alignEvents(declared, measured, window = 12, length = Infinity) {
  let worst = 0, paired = 0, unmatched = 0;
  for (const d of declared) {
    if (Number.isFinite(length) && (d < window || d > length - 1 - window)) continue;
    let best = Infinity;
    for (const m of measured) best = Math.min(best, Math.abs(m - d));
    if (best <= window) { worst = Math.max(worst, best); paired++; } else unmatched++;
  }
  return { worst_frames: unmatched ? null : worst, paired, unmatched };
}

/** Bin a periodic signal by phase into 20 bins (0, 5, ... 95 %) and close it at 100 %. */
export function phaseCurve(samples) {
  const sum = new Array(20).fill(0), n = new Array(20).fill(0);
  for (const { c, y } of samples) { const i = Math.min(19, Math.floor(mod1(c + 0.025) * 20)); sum[i] += y; n[i]++; }
  const out = sum.map((s, i) => (n[i] ? s / n[i] : null));
  out.push(out[0]);
  return out;
}

export function rms(a, b) {
  let s = 0, k = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] != null && b[i] != null) { s += (a[i] - b[i]) ** 2; k++; }
  return k ? Math.sqrt(s / k) : null;
}

/**
 * The angle (deg) between two unit quaternions [x, y, z, w], in doubles and by atan2: acos of a
 * float32 dot near 1 reads about 0.03 deg for two identical keys.
 */
export function quatAngleDeg(a, b) {
  const [ax, ay, az, aw] = a, [bx, by, bz, bw] = b;
  // conj(a) * b
  const w = aw * bw + ax * bx + ay * by + az * bz;
  const x = aw * bx - ax * bw - ay * bz + az * by;
  const y = aw * by + ax * bz - ay * bw - az * bx;
  const z = aw * bz - ax * by + ay * bx - az * bw;
  return 2 * Math.atan2(Math.hypot(x, y, z), Math.abs(w)) * DEG;
}

/** A clip's loop closure: largest rotation (deg) / translation (m) between its first and last key, and the step jump. */
export function clipClosure(THREE, clip) {
  let rot = 0, pos = 0, stepJump = 0, tracks = 0;
  for (const t of clip.tracks) {
    const n = t.times.length, k = t.getValueSize();
    if (n < 2) continue;
    tracks++;
    const at = (i) => Array.from(t.values.subarray(i * k, i * k + k));
    if (k === 4) {
      const q0 = at(0), q1 = at(n - 1);
      rot = Math.max(rot, quatAngleDeg(q0, q1));
      if (n >= 3) {
        // The step out of the last key into the first must match the steps either side of the seam.
        const first = quatAngleDeg(q0, at(1)), last = quatAngleDeg(at(n - 2), q1);
        stepJump = Math.max(stepJump, Math.abs(first - last));
      }
    } else if (k === 3) {
      const a = at(0), b = at(n - 1);
      pos = Math.max(pos, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
    }
  }
  return { tracks, first_last_rotation_deg: rot, first_last_translation_m: pos, seam_step_change_deg: stepJump };
}

/**
 * Continuity of a steadily repeating motion: the largest per-frame change of a leg joint at
 * the frames where the cycle wraps against the largest anywhere else in the cycle.
 */
export function wrapContinuity(frames) {
  let atWrap = 0, elsewhere = 0, wraps = 0;
  for (let i = 1; i < frames.length; i++) {
    const wrap = frames[i].c < frames[i - 1].c;
    if (wrap) wraps++;
    const d = frames[i].jump;
    if (wrap) atWrap = Math.max(atWrap, d); else elsewhere = Math.max(elsewhere, d);
  }
  // A hitch: one frame's change standing above the mean of the frames either side of it.
  let hitch = 0, hitchAt = null;
  for (let i = 2; i < frames.length - 1; i++) {
    const h = frames[i].jump - (frames[i - 1].jump + frames[i + 1].jump) / 2;
    if (h > hitch) { hitch = h; hitchAt = { c: frames[i].c, bone: frames[i].bone ?? null }; }
  }
  return { wraps, wrap_max_deg_per_frame: atWrap, elsewhere_max_deg_per_frame: elsewhere, pass: wraps > 0 && atWrap <= elsewhere + 1e-6,
    hitch_deg: hitch, hitch_at: hitchAt };
}

// ---- the run of one body ----

/** A body: an asset id in assets/humans/web, or an app-relative .glb (a reference clip's own file). */
async function loadBody(ctx, asset, lod = 0) {
  const file = asset.endsWith('.glb') ? path.join(APP, asset) : path.join(APP, `assets/humans/web/${asset}.lod${lod}.glb`);
  const bytes = await fs.readFile(file);
  return new ctx.GLTFLoader().setMeshoptDecoder(ctx.MeshoptDecoder).parseAsync(geometryOnly(bytes), '');
}

function soles(gltf) {
  const out = [];
  gltf.scene.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const sk = o.skeleton, si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight, pos = o.geometry.attributes.position;
    const ids = { l: ['foot_l', 'ball_l'], r: ['foot_r', 'ball_r'] };
    for (let i = 0; i < pos.count; i += SOLE_STEP) for (const s of SIDES) {
      let w = 0;
      for (let k = 0; k < 4; k++) if (ids[s].includes(sk.bones[si.getComponent(i, k)]?.name)) w += sw.getComponent(i, k);
      if (w > SOLE_WEIGHT) out.push({ mesh: o, i, s });
    }
  });
  return out;
}

/**
 * Drive one body for `seconds` (+ a lead-in and a stop) at 60 Hz. `drive.kind` is 'solver'
 * (human-gait.js over the walk clip, as humans.js runs it) or 'clip' (the named clip alone,
 * the root carried forward at `speed_m_s`). Every frame logs the foot points and leg joints.
 */
export async function drive(ctx, asset, drive) {
  const { THREE } = ctx;
  const gltf = await loadBody(ctx, asset, drive.lod ?? 0);
  if (asset.endsWith('.glb')) asset = path.basename(asset, '.glb');
  const root = new THREE.Group(); root.add(gltf.scene);
  const mixer = new THREE.AnimationMixer(gltf.scene);
  const clipName = drive.kind === 'clip' ? drive.clip : 'walk';
  const clip = gltf.animations.find((a) => a.name === clipName);
  if (!clip) throw new Error(`${asset}: no clip ${clipName}`);
  mixer.clipAction(clip).play(); mixer.update(0); root.updateMatrixWorld(true);
  const gait = drive.kind === 'solver' ? ctx.gait.createHumanGait({ id: asset, scene: gltf.scene, profile: drive.profile }) : null;
  if (drive.kind === 'solver' && !gait?.bound) throw new Error(`${asset}: the gait does not bind`);
  const B = {}; gltf.scene.traverse((o) => { if (o.isBone) B[o.name] = o; });
  const S = soles(gltf);
  const v = new THREE.Vector3();
  const lead = drive.kind === 'solver' ? 0.4 : 0, seconds = drive.seconds, tail = drive.kind === 'solver' ? 2.5 : 0;
  const frames = Math.round((lead + seconds + tail) * HZ);
  const log = [];
  let prevSole = null, prevQ = null, vNow = 0;
  for (let f = 0; f < frames; f++) {
    const t = f * FRAME_S;
    const walking = t >= lead && t < lead + seconds;
    let moved = 0;
    if (drive.kind === 'clip' || walking) {
      const target = drive.speed_m_s ?? (gait ? gait.speed : 0);
      vNow = drive.kind === 'solver' && drive.accel_s ? vNow + (target - vNow) * (1 - Math.exp(-FRAME_S / drive.accel_s)) : target;
      moved = vNow * FRAME_S;
      root.rotation.y += (drive.turn_deg_s ?? 0) / DEG * FRAME_S;
      root.position.add(new THREE.Vector3(Math.sin(root.rotation.y), 0, Math.cos(root.rotation.y)).multiplyScalar(moved));
    }
    root.updateMatrixWorld(true);
    mixer.update(FRAME_S);
    if (gait) gait.apply(FRAME_S, { state: walking ? 'walking' : 'standing', moved });
    gltf.scene.updateMatrixWorld(true);
    // The lowest sole point of each foot and that point's own travel since the last frame.
    const low = { l: { h: Infinity, idx: -1, p: null }, r: { h: Infinity, idx: -1, p: null } };
    const now = new Map();
    for (let k = 0; k < S.length; k++) {
      const p = S[k]; p.mesh.getVertexPosition(p.i, v); p.mesh.localToWorld(v);
      now.set(k, v.clone());
      const h = v.y - root.position.y;
      if (h < low[p.s].h) low[p.s] = { h, idx: k, p: v.clone() };
    }
    const foot = {};
    for (const s of SIDES) {
      const was = prevSole?.get(low[s].idx);
      foot[s] = { h: low[s].h, v: was ? Math.hypot(low[s].p.x - was.x, low[s].p.z - was.z) / FRAME_S : Infinity };
    }
    prevSole = now;
    // Leg joints' local rotations, for continuity.
    const qs = LEG_BONES.map((n) => B[n].quaternion.clone());
    let jump = 0, jumpBone = null;
    if (prevQ) for (let k = 0; k < qs.length; k++) {
      const a = quatAngleDeg(qs[k].toArray(), prevQ[k].toArray());
      if (a > jump) { jump = a; jumpBone = LEG_BONES[k]; }
    }
    prevQ = qs;
    const W = (n) => B[n].getWorldPosition(new THREE.Vector3());
    const knee = (s) => 180 - W('thigh_' + s).sub(W('calf_' + s)).angleTo(W('foot_' + s).sub(W('calf_' + s))) * DEG;
    const phase = gait ? gait.phase : mod1(mixer._actions[0].time / clip.duration);
    log.push({ f, t, walking, phase, mode: gait ? gait.mode : 'clip', weight: gait ? gait.weight : 1,
      run: gait ? gait.run : 0, stance: gait ? gait.snapshot().stance : null, foot, jump, jumpBone,
      knee: { l: knee('l'), r: knee('r') }, root: root.position.clone() });
  }
  return { gait, clip, log, duration: clip.duration };
}

/** The steady stretch of a run: walking, fully weighted, past the first two strides. */
function steadyOf(run, drive) {
  if (drive.kind === 'clip') return run.log.filter((x) => x.t >= run.duration);
  const t0 = 0.4 + Math.max(1.6, drive.settle_s ?? 1.6), t1 = 0.4 + drive.seconds - 0.2;
  return run.log.filter((x) => x.walking && x.t > t0 && x.t < t1 && x.weight === 1 && x.mode === 'walk');
}

/** Measure one driven run against its own declared markers and the norms. */
function measure(ctx, run, drive, norm) {
  const steady = steadyOf(run, drive);
  if (steady.length < 60) throw new Error(`steady stretch of ${steady.length} frames is too short`);
  const out = { frames: steady.length };
  let dist = 0;
  for (let i = 1; i < steady.length; i++) dist += steady[i].root.distanceTo(steady[i - 1].root);
  const dur = steady.at(-1).t - steady[0].t;
  out.speed_m_s = r(dist / dur);
  // Markers: measured from the soles; declared by the solver (its stance flags) or the clip's markers.
  const markers = { l: null, r: null };
  let worst = 0, paired = 0, unmatched = 0, stanceShare = [];
  const strikeFrames = [];
  for (const s of SIDES) {
    const measured = transitions(contactStates(steady.map((x) => x.foot[s])));
    let declared;
    if (drive.kind === 'solver') declared = transitions(steady.map((x) => x.stance[s]));
    else {
      // The clip's markers (seconds into the cycle) laid over the steady frames.
      const m = drive.markers[s], T = run.duration;
      const at = (sec) => steady.flatMap((x, i) => (i > 0 && Math.floor((x.t - sec) / T) > Math.floor((steady[i - 1].t - sec) / T) ? [i] : []));
      declared = { strike: at(m.touchdown_s), off: at(m.toe_off_s) };
    }
    const a = alignEvents(declared.strike, measured.strike, 12, steady.length), b = alignEvents(declared.off, measured.off, 12, steady.length);
    unmatched += a.unmatched + b.unmatched; paired += a.paired + b.paired;
    worst = Math.max(worst, a.worst_frames ?? Infinity, b.worst_frames ?? Infinity);
    markers[s] = { declared_strikes: declared.strike.length, measured_strikes: measured.strike.length,
      strike_worst_frames: a.worst_frames, toe_off_worst_frames: b.worst_frames };
    strikeFrames.push(...measured.strike);
    // Stance share from the measured contacts, whole cycles only.
    const st = contactStates(steady.map((x) => x.foot[s]));
    const hs = measured.strike;
    for (let i = 1; i < hs.length; i++) {
      let on = 0; for (let k = hs[i - 1]; k < hs[i]; k++) on += st[k] ? 1 : 0;
      stanceShare.push(on / (hs[i] - hs[i - 1]));
    }
  }
  // Cadence from the measured strikes of both feet: steps over the time they span.
  strikeFrames.sort((a, b) => a - b);
  out.cadence_steps_min = strikeFrames.length > 2 ? r((strikeFrames.length - 1) / ((strikeFrames.at(-1) - strikeFrames[0]) * FRAME_S) * 60, 1) : null;
  out.stance_share = r(stanceShare.length ? stanceShare.reduce((a, b) => a + b, 0) / stanceShare.length : null);
  out.markers = { by_foot: markers, paired, unmatched, worst_frames: Number.isFinite(worst) ? worst : null,
    within_one_frame: unmatched === 0 && paired > 0 && worst <= 1 };
  // Knee through the cycle (left foot's cycle), against the norm.
  const knee = phaseCurve(steady.map((x) => ({ c: mod1(x.phase - OFFSET.l), y: x.knee.l })));
  out.knee_curve_deg = knee.map((x) => r(x, 1));
  if (norm?.knee) {
    out.knee_rms_vs_norm_deg = r(rms(knee, norm.knee), 2);
    out.knee_swing_peak_deg = r(Math.max(...knee.filter((x) => x != null)), 1);
    out.knee_loading_deg = r(Math.max(...knee.slice(1, 5).filter((x) => x != null)), 1);
    out.knee_loading_error_deg = r(Math.abs(out.knee_loading_deg - Math.max(...norm.knee.slice(1, 5))), 1);
  }
  if (norm?.stance) out.stance_share_error = r(Math.abs((out.stance_share ?? 0) - norm.stance), 3);
  // Continuity at the cycle's wrap.
  const cont = wrapContinuity(steady.map((x) => ({ c: mod1(x.phase), jump: x.jump, bone: x.jumpBone })));
  out.continuity = { wraps: cont.wraps, wrap_max_deg_per_frame: r(cont.wrap_max_deg_per_frame, 2),
    elsewhere_max_deg_per_frame: r(cont.elsewhere_max_deg_per_frame, 2), pass: cont.pass,
    largest_hitch_deg: r(cont.hitch_deg, 2), hitch_at: cont.hitch_at ? { cycle: r(cont.hitch_at.c, 2), bone: cont.hitch_at.bone } : null };
  // Planted travel: the most a contact point moves over the ground while it is on it.
  let slip = 0;
  for (const s of SIDES) for (const x of steady) if (x.foot[s].h <= CONTACT.height_m && x.foot[s].v <= CONTACT.speed_m_s) slip = Math.max(slip, x.foot[s].v * FRAME_S);
  out.contact_point_max_mm_per_frame = r(slip * 1000, 2);
  return out;
}

/** One clip on one body: its loop closure and, when it declares contacts, its markers and curves. */
async function measureClip(ctx, id, entry, body, clipName, speed, profile) {
  const gltf = await loadBody(ctx, body);
  const clip = gltf.animations.find((a) => a.name === clipName);
  if (!clip) throw new Error(`${body}: no clip ${clipName}`);
  const closure = clipClosure(ctx.THREE, clip);
  const c = { clip_id: id, duration_s: r(clip.duration, 4),
    closure: { tracks: closure.tracks, first_last_rotation_deg: r(closure.first_last_rotation_deg, 3),
      first_last_translation_m: r(closure.first_last_translation_m, 5), seam_step_change_deg: r(closure.seam_step_change_deg, 3) } };
  c.closure.pass = !entry.loop || (closure.first_last_rotation_deg < CLOSURE.rotation_deg && closure.first_last_translation_m < CLOSURE.translation_m);
  if (entry.contacts) {
    const d = { kind: 'clip', clip: clipName, speed_m_s: speed, seconds: 5 * clip.duration, markers: entry.contacts.markers };
    const run = await drive(ctx, body, d);
    Object.assign(c, measure(ctx, run, d, normFor(ctx, profile, speed)));
  }
  return c;
}

/** The norm a profile is judged by: WBDS walking (1.24 m/s) or the running tables at its speed. */
function normFor(ctx, profile, speed) {
  const g = ctx.gait;
  if (profile.norm === 'walk') return { knee: [...g.GAIT_CURVES.knee], stance: g.GAIT.stance, source: 'data/humans/gait/normative_gait.json (WBDS young adults, 1.24 m/s)' };
  if (profile.norm === 'run') return { knee: g.runTable('knee', speed), stance: g.runAt(g.RUN.stance, speed), source: `data/humans/gait/normative_running.json (interpolated to ${speed} m/s)` };
  return null;
}

/** Metric by metric, whether the solver is nearer the norm than the clip. */
function verdicts(solver, clip) {
  if (!clip) return [];
  const out = [];
  const cmp = (metric, a, b, lowerBetter = true) => {
    if (a == null || b == null) return;
    out.push({ metric, solver: a, clip: b, winner: (lowerBetter ? a < b : a > b) ? 'solver' : a === b ? 'tie' : 'clip' });
  };
  cmp('knee_rms_vs_norm_deg', solver.knee_rms_vs_norm_deg, clip.knee_rms_vs_norm_deg);
  cmp('stance_share_error', solver.stance_share_error, clip.stance_share_error);
  cmp('knee_loading_error_deg', solver.knee_loading_error_deg, clip.knee_loading_error_deg);
  cmp('marker_worst_frames', solver.markers.worst_frames ?? 99, clip.markers.worst_frames ?? 99);
  return out;
}

export async function buildComparison(manifest = JSON.parse(fss.readFileSync(MANIFEST, 'utf8'))) {
  const ctx = await loadModules();
  const clipsById = Object.fromEntries(manifest.clips.map((c) => [c.id, c]));
  const out = { schema: 'motion_reference_comparison_v1', ticket: 'T-4312', hz: HZ, contact: { ...CONTACT }, closure: { ...CLOSURE },
    note: 'Re-derived by tools/motion_reference_compare.mjs --write; check.sh runs --check. No reference clip is approved: comparisons are against the embedded project clips and the published gait tables.',
    profiles: [] };
  for (const profile of manifest.profiles) {
    const P = { id: profile.id, bodies: [] };
    for (const body of profile.comparison.bodies) {
      const row = { asset: body.asset };
      // Procedural.
      if (profile.comparison.procedural) {
        const d = { kind: 'solver', profile: body.profile, ...profile.comparison.procedural };
        const run = await drive(ctx, body.asset, d);
        const speed = d.speed_m_s ?? run.gait.speed;
        row.procedural = { drive: { ...profile.comparison.procedural }, ...measure(ctx, run, d, normFor(ctx, profile, speed)) };
        row.procedural.closing_step_s = (() => {
          const lastWalk = run.log.findLastIndex((x) => x.walking), idle = run.log.findIndex((x, i) => i > lastWalk && x.mode === 'idle');
          return idle > 0 ? r((idle - lastWalk) / HZ, 3) : null;
        })();
      } else row.procedural = null;
      // Clips this body carries for the profile.
      row.clips = [];
      for (const id of profile.comparison.clips ?? []) {
        const entry = clipsById[id];
        if (!entry || entry.kind !== 'embedded' || !entry.embedded) continue;
        const carries = entry.embedded.assets.includes('*') || entry.embedded.assets.includes(body.asset);
        if (!carries) continue;
        const speed = entry.speed_overrides?.[body.asset] ?? entry.speed_m_s;
        row.clips.push(await measureClip(ctx, id, entry, body.asset, entry.embedded.clip, speed, profile));
      }
      const walkClip = row.clips.find((c) => c.markers);
      row.solver_wins = row.procedural && walkClip ? verdicts(row.procedural, walkClip) : [];
      P.bodies.push(row);
    }
    // Reference clips (captured or licensed, on the shared rig, in their own GLB): measured on
    // their own body, and the solver driven on that same body at the clip's speed beside them.
    P.reference_clips = [];
    for (const id of profile.comparison.clips ?? []) {
      const entry = clipsById[id];
      if (!entry || entry.kind !== 'reference' || !entry.source?.file?.endsWith('.glb')) continue;
      const ref = await measureClip(ctx, id, entry, entry.source.file, entry.clip_name ?? id, entry.speed_m_s, profile);
      if (profile.comparison.procedural && entry.speed_m_s > 0) {
        const d = { kind: 'solver', profile: entry.solver_profile ?? profile.comparison.bodies[0]?.profile ?? {},
          ...profile.comparison.procedural, speed_m_s: entry.speed_m_s };
        const run = await drive(ctx, entry.source.file, d);
        const solver = measure(ctx, run, d, normFor(ctx, profile, entry.speed_m_s));
        ref.procedural_same_body = solver;
        ref.solver_wins = verdicts(solver, ref);
        ref.solver_vs_reference = {
          knee_curve_rms_deg: r(rms(solver.knee_curve_deg, ref.knee_curve_deg ?? []), 2),
          stance_share_difference: r(Math.abs((solver.stance_share ?? 0) - (ref.stance_share ?? 0)), 3),
          cadence_difference_steps_min: r(Math.abs((solver.cadence_steps_min ?? 0) - (ref.cadence_steps_min ?? 0)), 1),
        };
      }
      P.reference_clips.push(ref);
    }
    P.gaps = profile.gaps ?? [];
    out.profiles.push(P);
  }
  return out;
}

// ---- comparing a re-derivation with the committed file ----
const TOL = { _default: 1e-6, largest_hitch_deg: 0.3, cycle: 0.03, knee_loading_error_deg: 0.5, speed_m_s: 0.005, cadence_steps_min: 1.0, stance_share: 0.01, stance_share_error: 0.01,
  knee_rms_vs_norm_deg: 0.3, knee_swing_peak_deg: 0.5, knee_loading_deg: 0.5, contact_point_max_mm_per_frame: 0.3,
  wrap_max_deg_per_frame: 0.2, elsewhere_max_deg_per_frame: 0.2, closing_step_s: 0.02, first_last_rotation_deg: 0.01,
  first_last_translation_m: 1e-5, seam_step_change_deg: 0.01, solver: 0.5, clip: 0.5 };
export function diff(a, b, at = '', key = '', out = []) {
  if (typeof a === 'number' && typeof b === 'number') {
    const tol = key === 'knee_curve_deg' || /knee_curve_deg/.test(at) ? 0.5 : TOL[key] ?? TOL._default;
    if (Math.abs(a - b) > tol) out.push(`${at}: ${b} committed, ${a} now`);
    return out;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) { out.push(`${at}: ${b.length} entries committed, ${a.length} now`); return out; }
    a.forEach((x, i) => diff(x, b[i], `${at}[${i}]`, key, out));
    return out;
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (!(k in a) || !(k in b)) { out.push(`${at}.${k}: ${k in a ? 'new' : 'gone'}`); continue; }
      diff(a[k], b[k], `${at}.${k}`, k, out);
    }
    return out;
  }
  if (a !== b) out.push(`${at}: ${JSON.stringify(b)} committed, ${JSON.stringify(a)} now`);
  return out;
}

function print(rep) {
  for (const p of rep.profiles) {
    console.log(`\n== ${p.id}`);
    for (const b of p.bodies) {
      const s = b.procedural;
      if (s) console.log(`  ${b.asset} solver: ${s.speed_m_s} m/s, ${s.cadence_steps_min}/min, stance ${s.stance_share}, knee rms ${s.knee_rms_vs_norm_deg ?? '-'} deg, markers worst ${s.markers.worst_frames} frame(s) [${s.markers.within_one_frame ? 'PASS' : 'FAIL'}], wrap ${s.continuity.pass ? 'PASS' : 'FAIL'}`);
      for (const c of b.clips) console.log(`  ${b.asset} clip ${c.clip_id}: ${c.duration_s} s, closure ${c.closure.first_last_rotation_deg} deg [${c.closure.pass ? 'PASS' : 'FAIL'}]${c.markers ? `, ${c.speed_m_s} m/s, stance ${c.stance_share}, knee rms ${c.knee_rms_vs_norm_deg} deg, markers worst ${c.markers.worst_frames} [${c.markers.within_one_frame ? 'PASS' : 'FAIL'}]` : ''}`);
      for (const w of b.solver_wins) console.log(`    ${w.metric}: solver ${w.solver} vs clip ${w.clip} -> ${w.winner}`);
    }
    for (const c of p.reference_clips ?? []) {
      console.log(`  reference ${c.clip_id}: ${c.duration_s} s, closure [${c.closure.pass ? 'PASS' : 'FAIL'}]${c.markers ? `, markers worst ${c.markers.worst_frames} [${c.markers.within_one_frame ? 'PASS' : 'FAIL'}]` : ''}`);
      for (const w of c.solver_wins ?? []) console.log(`    ${w.metric}: solver ${w.solver} vs reference ${w.clip} -> ${w.winner}`);
    }
    for (const g of p.gaps) console.log(`  gap: ${g}`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const rep = await buildComparison();
  if (args.includes('--write')) {
    fss.writeFileSync(REPORT, JSON.stringify(rep, null, 1) + '\n');
    console.log(`wrote ${path.relative(APP, REPORT)}`);
  } else if (args.includes('--check')) {
    if (!fss.existsSync(REPORT)) { console.error(`motion comparison: ${path.relative(APP, REPORT)} is missing (run --write)`); process.exit(1); }
    const was = JSON.parse(fss.readFileSync(REPORT, 'utf8'));
    const found = diff(rep, was);
    if (found.length) {
      console.error(`motion comparison: ${found.length} difference(s) from the committed ${path.relative(APP, REPORT)}:`);
      for (const d of found.slice(0, 40)) console.error(`  ${d}`);
      console.error('Re-derive with --write if the change is deliberate, and say why in the PR.');
      process.exit(1);
    }
    console.log(`motion comparison: ${rep.profiles.length} profiles re-derive within tolerance: PASS`);
  } else {
    const j = args.indexOf('--json');
    if (j >= 0) {
      const text = JSON.stringify(rep, null, 1) + '\n';
      if (args[j + 1] === '-' || !args[j + 1]) process.stdout.write(text); else fss.writeFileSync(args[j + 1], text);
    } else print(rep);
  }
}
