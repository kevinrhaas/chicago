// SPDX-License-Identifier: GPL-3.0-or-later
// T-4314 (People H29). Starts, stops and pivots replayed on the real locomotion code, on
// the CPU: a HumanActor (renderers/web/js/humans.js) built from the real LOD0 export,
// walked by its own walkPath / stopPath / followPath, with the procedural gait
// (human-gait.js) posing the legs, at 30, 60 and 120 Hz. No renderer, no textures.
//
// The cases are the ticket's:
//   turn45, turn90, turn180   a path that turns 45, 90 or 180 degrees after 5 m
//   door                      along the walk, a quarter turn in, stopped at the door facing it
//   false_start               set off, stopped (stopPath) after 0.3 s, then away another way
//   redirect                  walking at pace, handed a new path that turns back sharply
//   interrupted               walking at pace, stopped mid-stride, then sent on to the end
//   hailed                    walking at pace, held by someone behind (pausePath: pulled up along
//                             the way, turned to them, stood), then on to the end (resumePath)
//
// What each replay is held to (the acceptance lines):
//   endpoint   the figure stands within ENDPOINT_M of its path's last point, and its feet
//              come to rest under it (their midpoint within ENDPOINT_M of where they stood
//              under it at the start)
//   spin       no planted shoe turns: its heading (ankle to ball, across the ground) moves
//              less than SPIN_DEG over any stance, in any gait mode (walking, closing steps)
//   treadmill  no planted shoe is carried over the ground: the summed travel of its grounded
//              sole vertices over one stance stays under DRIFT_M (H28's 10 mm per stance)
//   double     no foot touches down twice running without the other between
//   jump       no single-frame pose jump: tools/people_motion_classify.mjs's pose errors
//              (a bone rotation step far above its neighbours') are zero, and no tracked
//              point (root, pelvis, ankles) moves JUMP_RATIO times both neighbouring
//              frames' movement and more than JUMP_M in one frame
//   momentum   a planned start, stop or corner never changes the root's speed faster than
//              ACCEL_M_S2 (a stopPath() is a caller's instant stop by contract: its frame is
//              reported, not gated)
//   swerve     nor its velocity, speed and direction together, faster than SWERVE_M_S2: a corner
//              is walked round on an arc, or stood at and turned on the spot, never taken in a frame
//   turn       the body's turning rate gathers and runs down at no more than TURN_ACCEL_DEG_S2
//
//   node tools/qa_people_momentum.mjs --check                  the gate (tools/check.sh)
//   node tools/qa_people_momentum.mjs [--out DIR] [--case c] [--hz 30] [asset ...]   evidence
//
// What this cannot see: how it looks. Anticipation, weight and whether a stop reads as a
// person stopping are for a person watching it at speed and at quarter speed (the strip,
// tools/human_walk_strip.html), on the device; the numbers here are necessary, not enough.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { geometryOnly, gltfLoader } from './horse_walk_v2.mjs';
import { footSamples, isShoe } from './human_walk_contacts.mjs';
import { classifyTrace } from './people_motion_classify.mjs';

export const TH = Object.freeze({
  ENDPOINT_M: 0.05,    // T-4314: endpoint within 5 cm
  SPIN_DEG: 3,         // proposed: a planted shoe turns by less than 3 degrees over its stance
  DRIFT_M: 0.010,      // T-4313 (H28): loaded sole drift at most 10 mm per stance
  BAND_M: 0.008,       // human_walk_contacts.mjs: a sole vertex within 8 mm of the ground
  JUMP_M: 0.02,        // proposed: a point's single-frame move over 2 cm ...
  JUMP_RATIO: 3,       // ... and three times both neighbouring frames' moves
  ACCEL_M_S2: 3.0,     // proposed: a walker's planned speed change (gait initiation and
                       // termination run about 1-2 m/s^2; a run's pull-up RUN_STOP_M_S2 3.5)
  ACCEL_RUN_M_S2: 4.0,
  SWERVE_M_S2: 4.0,    // proposed: the root's velocity (speed and direction) changes no faster,
                       // over a tenth of a second: a corner is walked round, not taken in a frame
  TURN_ACCEL_DEG_S2: 2000,   // proposed: a turn gathers and runs down (humans.js TURN_ACCEL_DEG_S2 900;
                             // the frame it goes from gathering to running down reads up to twice
                             // that); stepped to its full rate, it read 6,600 at 30 Hz and up
});

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const CHECK = flag('--check');
const OUT = value('--out');
const ONLY_CASE = value('--case'), ONLY_HZ = Number(value('--hz')) || null;
const picked = args.filter((a, i) => !a.startsWith('--') && !['--out', '--case', '--hz'].includes(args[i - 1]));

const BODIES = ['glessner_john_j_1904', 'reynolds_mary_1904_maid', 'child_girl_1812'];
const RATES = [30, 60, 120];
const R2 = Math.SQRT1_2;
/** Each case: the first path, and events at seconds after it starts ({ at, stop } or { at, to }). */
export const CASES = Object.freeze({
  turn45: { path: [[0, 0], [5, 0], [5 + 4 * R2, 4 * R2]] },
  turn90: { path: [[0, 0], [5, 0], [5, 4]] },
  turn180: { path: [[0, 0], [5, 0], [1, 0]] },
  door: { path: [[0, 0], [4, 0], [4, 1.4]], endHeading: 0 },
  false_start: { path: [[0, 0], [5, 0]], events: [{ at: 0.3, stop: true }, { at: 1.3, to: [[-1.5, 3]] }] },
  redirect: { path: [[0, 0], [8, 0]], events: [{ at: 2.2, to: [[1, 3]] }] },
  interrupted: { path: [[0, 0], [8, 0]], events: [{ at: 1.9, stop: true }, { at: 2.9, to: [[8, 0]] }] },
  hailed: { path: [[0, 0], [8, 0]], events: [{ at: 1.9, pause: 215 }, { at: 4.6, resume: true }] },
});
const LEAD_S = 0.25, SETTLE_S = 1.2, LIMIT_S = 18;

const root = new URL('../', import.meta.url);
const web = new URL('renderers/web/', root);
const threeDir = new URL('vendor/three-0.185.1/', web);
const hooks = registerHooks({ resolve(spec, ctx, next) {
  if (spec === 'three') return { url: new URL('three.module.js', threeDir).href, shortCircuit: true };
  if (spec.startsWith('three/addons/')) return { url: new URL(spec.slice(6), threeDir).href, shortCircuit: true };
  return next(spec, ctx);
} });
const THREE = await import(new URL('three.module.js', threeDir));
const { HumanActor, roundCorners, ROUND_CUT_M, ROUND_MAX_DEG, ROUND_STEP_DEG } = await import(new URL('js/humans.js', web));
const { parseVariationKit } = await import(new URL('js/human-variation.js', web));
hooks.deregister();
const loader = await gltfLoader();
const folder = new URL('assets/humans/web/', root);
const read = (name) => fs.readFile(new URL(name, folder));
const kitBytes = await read('hm08_variation_kit.bin');
const variation = {
  kit: parseVariationKit(JSON.parse(await read('hm08_variation_kit.json')), kitBytes.buffer.slice(kitBytes.byteOffset, kitBytes.byteOffset + kitBytes.byteLength)),
  persons: JSON.parse(await read('hm08_variation_persons.json')).persons,
};

/** qa_people_motion_cpu.mjs's instance: the first record wearing the body, fixed LOD0. */
async function instanceFor(asset) {
  const year = asset.match(/_(\d{4})(?:_|$)/)?.[1] ?? '1904';
  const directory = new URL(`data/humans/instances/${year}/`, root);
  const json = async (id) => JSON.parse(await fs.readFile(new URL(`${id}.json`, directory)));
  let record;
  for (const id of (await json('index')).instances) {
    const candidate = await json(id);
    if (candidate.appearance?.asset_id === asset) { record = candidate; break; }
  }
  return {
    id: record?.id ?? `hi_momentum_qa_${asset}`, scene: year, person_id: record?.person_id,
    appearance: { asset_id: asset }, lod: { policy: 'fixed', fixed: 0 },
    placement: { local_e: 0, local_n: 0, heading_deg: 90, anchor: 'terrain' },
    animation: { clip: record?.animation?.clip ?? 'idle', loop: true, phase: record?.animation?.phase ?? 0 },
    behaviour: { state: 'standing' }, display: 'shown',
  };
}

const r6 = (x) => (Number.isFinite(x) ? +x.toFixed(6) : null);
const wrap = (d) => ((d + 540) % 360) - 180;
const median = (v) => { if (!v.length) return null; const s = v.slice().sort((a, b) => a - b), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };

/** One replay: `asset` on case `name` at `hz`. Returns its measures and a classifier trace. */
export function replay(gltf, instance, name, hz) {
  const spec = CASES[name];
  const actor = new HumanActor({ instance, assets: { release() {} } });
  actor.show(actor.build(gltf, 0, variation));
  const camera = new THREE.Vector3(3, 2.6, -7);
  actor.update(0, camera);
  actor.root.updateMatrixWorld(true);
  const samples = footSamples(actor.body.meshes);
  const shoes = { l: samples.l.filter(isShoe), r: samples.r.filter(isShoe) };
  for (const s of ['l', 'r']) if (!shoes[s].length) shoes[s] = samples[s];
  const skinned = actor.body.meshes.find((m) => m.skeleton?.bones?.length);
  const bones = skinned.skeleton.bones.filter((b) => b.name).sort((a, b) => a.name.localeCompare(b.name));
  const bone = (n) => bones.find((b) => b.name === n);
  const B = { pelvis: bone('pelvis'), foot_l: bone('foot_l'), foot_r: bone('foot_r'), ball_l: bone('ball_l'), ball_r: bone('ball_r') };
  const dt = 1 / hz, v = new THREE.Vector3(), w = new THREE.Vector3();
  const wp = (b) => b.getWorldPosition(new THREE.Vector3());
  const feetMid = () => { const l = wp(B.foot_l), r = wp(B.foot_r); return { x: (l.x + r.x) / 2 - actor.root.position.x, z: (l.z + r.z) / 2 - actor.root.position.z }; };
  const restMid = feetMid(), rows0 = { heading: actor.heading };
  // A shoe's heading: the body's forward as the foot bone carries it. The gait rolls a shoe
  // about its own across axis (heel, then ball), which leaves this heading as it is; the ankle
  // to ball line would swing a few degrees with the roll on a short, toed-out foot.
  const q = new THREE.Quaternion(), h0 = actor.heading * Math.PI / 180;
  const fwdLocal = Object.fromEntries(['l', 'r'].map((s) => [s, new THREE.Vector3(Math.sin(h0), 0, -Math.cos(h0)).applyQuaternion(B[`foot_${s}`].getWorldQuaternion(q).invert())]));
  // The head's heading the same way, against the body's (+ = turned right, as compass degrees).
  const headBone = bone('head');
  const headLocal = new THREE.Vector3(Math.sin(h0), 0, -Math.cos(h0)).applyQuaternion(headBone.getWorldQuaternion(q).invert());
  const headYaw = () => { v.copy(headLocal).applyQuaternion(headBone.getWorldQuaternion(q)); return Math.atan2(v.x, -v.z) * 180 / Math.PI; };
  const yawOf = (s) => { v.copy(fwdLocal[s]).applyQuaternion(B[`foot_${s}`].getWorldQuaternion(q)); return Math.atan2(v.x, v.z) * 180 / Math.PI; };
  const soles = (s) => shoes[s].map(([mesh, i]) => mesh.getVertexPosition(i, w).applyMatrix4(mesh.matrixWorld).clone());

  let target = spec.path.at(-1), stopFrames = [];
  const events = (spec.events ?? []).map((e) => ({ ...e, f: Math.round((LEAD_S + e.at) * hz) }));
  const startF = Math.round(LEAD_S * hz);
  const frames = [], rows = [];
  const track = { l: null, r: null };
  const per = { spin: 0, drift: 0, stances: 0, touchdowns: [] };
  let doneAt = null;
  for (let i = 1; i <= LIMIT_S * hz; i++) {
    if (i === startF) assert.ok(actor.walkPath(spec.path.map(([e, n]) => ({ e, n })), { endHeading: spec.endHeading ?? null }), `${name}: walkPath`);
    for (const ev of events) if (ev.f === i) {
      if (ev.stop) { actor.stopPath(); stopFrames.push(i); }
      else if (ev.pause != null) assert.ok(actor.pausePath(ev.pause), `${name}: pausePath`);
      else if (ev.resume) assert.ok(actor.resumePath(), `${name}: resumePath`);
      else { target = ev.to.at(-1); actor.walkPath([{ e: actor.e, n: actor.n }, ...ev.to.map(([e, n]) => ({ e, n }))]); }
    }
    actor.update(dt, camera);
    actor.root.updateMatrixWorld(true);
    const g = actor.gait, snap = g.snapshot();
    const row = { f: i, t: r6(i * dt), e: actor.e, n: actor.n, heading: actor.heading, state: actor.state, mode: g.mode,
      phase: g.phase, run: g.run, weight: g.weight, stance: { ...snap.stance }, head: wrap(headYaw() - actor.heading),
      pelvis: wp(B.pelvis), ankle: { l: wp(B.foot_l), r: wp(B.foot_r) } };
    rows.push(row);
    // Stances: from touchdown to lift-off, in any mode the gait is drawing.
    for (const s of ['l', 'r']) {
      const on = g.weight > 0.999 && row.stance[s], cur = on ? { yaw: yawOf(s), soles: soles(s) } : null;
      const was = track[s];
      // A touchdown: the gait set the foot down (at any weight it is drawing at).
      const prevRow = rows.at(-2);
      if (prevRow && prevRow.mode !== 'idle' && g.mode !== 'idle' && row.stance[s] && !prevRow.stance[s]) {
        per.touchdowns.push({ s, f: i, t: row.t, mode: g.mode, at: [r6(row.ankle[s].x), r6(row.ankle[s].z)] });
      }
      if (on && !was) {
        track[s] = { yaw0: cur.yaw, spin: 0, drift: 0, prev: cur.soles, f: i, mode: g.mode };
      } else if (on) {
        was.spin = Math.max(was.spin, Math.abs(wrap(cur.yaw - was.yaw0)));
        const moves = [];
        cur.soles.forEach((p, k) => { const q = was.prev[k]; if (p.y <= TH.BAND_M && q.y <= TH.BAND_M) moves.push(Math.hypot(p.x - q.x, p.z - q.z)); });
        if (moves.length) was.drift += median(moves);
        was.prev = cur.soles;
      }
      if (!on && was) {
        per.spin = Math.max(per.spin, was.spin); per.drift = Math.max(per.drift, was.drift); per.stances++;
        if (was.spin > (per.spinAt?.deg ?? 0)) per.spinAt = { s, from_f: was.f, to_f: i, deg: r6(was.spin) };
        if (was.drift > (per.driftAt?.m ?? 0)) per.driftAt = { s, from_f: was.f, to_f: i, m: r6(was.drift) };
        track[s] = null;
      }
    }
    const pose = {};
    for (const b of bones) pose[b.name] = [r6(b.quaternion.x), r6(b.quaternion.y), r6(b.quaternion.z), r6(b.quaternion.w)];
    frames.push({ f: i, t: r6(i * dt), people: [{ id: instance.id, on: true, w: 1, d: r6(camera.distanceTo(actor.root.position)),
      e: r6(actor.e), n: r6(actor.n), tier: 'figure', look: `${instance.appearance.asset_id}.lod0`, state: actor.state ?? null,
      gait: { mode: g.mode, phase: r6(g.phase), weight: r6(g.weight), run: r6(g.run), stance: snap.stance },
      at: { pelvis: [row.pelvis.x, row.pelvis.y, row.pelvis.z].map(r6), l: [row.ankle.l.x, row.ankle.l.y, row.ankle.l.z].map(r6), r: [row.ankle.r.x, row.ankle.r.y, row.ankle.r.z].map(r6) }, pose }] });
    const lastEvent = Math.max(startF, ...events.map((e) => e.f));
    if (doneAt === null && i > lastEvent && !actor.path && g.mode === 'idle') doneAt = i;
    if (doneAt !== null && i >= doneAt + SETTLE_S * hz) break;
  }
  for (const s of ['l', 'r']) if (track[s]) { per.spin = Math.max(per.spin, track[s].spin); per.drift = Math.max(per.drift, track[s].drift); }
  actor.dispose();

  // Endpoint: where it stands, and where its feet came to rest under it.
  const end = rows.at(-1);
  const endpoint = Math.hypot(end.e - target[0], end.n - target[1]);
  // (The rest midpoint turned with the body: yaw is pi - heading.)
  const mid = (() => {
    const l = end.ankle.l, r = end.ankle.r, p = { x: (l.x + r.x) / 2 - end.e, z: (l.z + r.z) / 2 + end.n };
    const a = -(end.heading - rows0.heading) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    return Math.hypot(p.x - (restMid.x * c + restMid.z * s), p.z - (-restMid.x * s + restMid.z * c));
  })();
  // Double steps: a foot down twice running.
  const doubles = [];
  for (let k = 1; k < per.touchdowns.length; k++) if (per.touchdowns[k].s === per.touchdowns[k - 1].s) doubles.push(per.touchdowns[k]);
  // Single-frame jumps of tracked points.
  const jumps = [];
  const pts = { root: (r) => ({ x: r.e, y: 0, z: -r.n }), pelvis: (r) => r.pelvis, ankle_l: (r) => r.ankle.l, ankle_r: (r) => r.ankle.r };
  for (const [k, at] of Object.entries(pts)) {
    const d = rows.map((r, j) => (j ? Math.hypot(at(r).x - at(rows[j - 1]).x, at(r).y - at(rows[j - 1]).y, at(r).z - at(rows[j - 1]).z) : 0));
    for (let j = 2; j < d.length - 1; j++) if (d[j] > TH.JUMP_M && d[j] > TH.JUMP_RATIO * Math.max(d[j - 1], d[j + 1])) jumps.push({ point: k, f: rows[j].f, m: r6(d[j]) });
  }
  // The root's speed and how fast it changed, outside a caller's instant stop: the ground
  // covered over a tenth of a second (frame by frame, so a corner's chord does not read as
  // a slowing), at every rate the same window, so 30 and 120 Hz are judged alike.
  const W = Math.max(1, Math.round(hz / 10)), span = W * dt;
  const step = rows.map((r, j) => (j ? Math.hypot(r.e - rows[j - 1].e, r.n - rows[j - 1].n) : 0));
  const covered = [0];
  for (let j = 1; j < rows.length; j++) covered[j] = covered[j - 1] + step[j];
  const speed = (j) => (j >= W ? (covered[j] - covered[j - W]) / span : null);
  let accel = 0, accelAt = null, accelStop = 0, vMax = 0;
  for (let j = 2 * W; j < rows.length; j++) {
    const a = Math.abs(speed(j) - speed(j - W)) / span;
    vMax = Math.max(vMax, speed(j));
    if (stopFrames.some((f) => rows[j].f >= f && rows[j].f < f + 2 * W)) { accelStop = Math.max(accelStop, a); continue; }
    if (a > accel) { accel = a; accelAt = rows[j].f; }
  }
  // The root's velocity as a vector, the same way: how fast its travel changes, speed and
  // direction together (a corner taken in one frame at 0.75 m/s reads about 10 m/s^2 here,
  // round an arc of half a metre about 1).
  const vel = (j) => (j >= W ? [(rows[j].e - rows[j - W].e) / span, (rows[j].n - rows[j - W].n) / span] : null);
  let swerve = 0, swerveAt = null, turnRate = 0, turnJerk = 0;
  for (let j = 2 * W; j < rows.length; j++) {
    if (stopFrames.some((f) => rows[j].f >= f && rows[j].f < f + 2 * W)) continue;
    const a = vel(j), b = vel(j - W), s = Math.hypot(a[0] - b[0], a[1] - b[1]) / span;
    if (s > swerve) { swerve = s; swerveAt = rows[j].f; }
  }
  // The body's turning rate, and how fast that changes (degrees a second, and a second squared).
  const rate = rows.map((r, j) => (j ? wrap(r.heading - rows[j - 1].heading) / dt : 0));
  for (let j = 2; j < rows.length; j++) {
    turnRate = Math.max(turnRate, Math.abs(rate[j]));
    turnJerk = Math.max(turnJerk, Math.abs(rate[j] - rate[j - 1]) / dt);
  }
  // Anticipation (evidence, not gated): how far the head is turned into the first corner (+ into
  // it) as the figure reaches it, and the body's own heading lead there.
  let lead = null;
  if (spec.path.length > 2 && !spec.events) {
    const [ce, cn] = spec.path[1], [ne, nn] = spec.path[2], [pe, pn] = spec.path[0];
    const turn = wrap(Math.atan2(ne - ce, nn - cn) * 180 / Math.PI - Math.atan2(ce - pe, cn - pn) * 180 / Math.PI);
    const k = rows.findIndex((r) => Math.hypot(r.e - ce, r.n - cn) < 0.03);
    if (k > 0) {
      const into = Math.sign(turn), legDeg = Math.atan2(ce - pe, cn - pn) * 180 / Math.PI;
      lead = { turn_deg: r6(turn), head_deg: r6(into * rows[k].head), body_deg: r6(into * wrap(rows[k].heading - legDeg)) };
    }
  }
  const heading = Math.max(0, ...rows.slice(1).map((r, j) => Math.abs(wrap(r.heading - rows[j].heading))));
  const classified = classifyTrace({ hz, source: `momentum ${name}`, frames });
  const poseErrors = classified.errors.filter((x) => x.class === 'pose');
  const done = doneAt !== null;
  const result = {
    case: name, hz, asset: instance.appearance.asset_id, done, seconds: r6((doneAt ?? rows.length) / hz - LEAD_S),
    endpoint_m: r6(endpoint), feet_rest_m: r6(mid), spin_deg: r6(per.spin), spin_at: per.spinAt ?? null, drift_m: r6(per.drift), drift_at: per.driftAt ?? null,
    stances: per.stances, touchdowns: per.touchdowns.length, steps: per.touchdowns.map((t) => `${t.s}${t.f}${t.mode === "walk" ? "" : "c"}`).join(" "), doubles, jumps, pose_errors: poseErrors.map((x) => ({ f: x.f, rule: x.rule })),
    slip_errors: classified.errors.filter((x) => x.class === 'slip').length,
    lead, accel_m_s2: r6(accel), accel_at_f: accelAt, stop_accel_m_s2: r6(accelStop), v_max_m_s: r6(vMax), heading_step_deg: r6(heading),
    swerve_m_s2: r6(swerve), swerve_at_f: swerveAt, turn_rate_deg_s: r6(turnRate), turn_accel_deg_s2: r6(turnJerk),
  };
  result.digest = createHash('sha256').update(JSON.stringify(rows.map((r) => [r6(r.e), r6(r.n), r6(r.heading), r6(r.phase)]))).digest('hex').slice(0, 8);
  return { result, trace: { hz, source: `momentum ${name} ${instance.appearance.asset_id} @${hz}`, frames }, touchdowns: per.touchdowns };
}

/** The acceptance lines a replay fails, in words. */
export function failures(r) {
  const out = [];
  if (!r.done) out.push(`never came to rest within ${LIMIT_S} s`);
  if (!(r.endpoint_m <= TH.ENDPOINT_M)) out.push(`stands ${(r.endpoint_m * 100).toFixed(1)} cm from its end`);
  if (!(r.feet_rest_m <= TH.ENDPOINT_M)) out.push(`feet rest ${(r.feet_rest_m * 100).toFixed(1)} cm off from under it`);
  if (!(r.spin_deg <= TH.SPIN_DEG)) out.push(`planted ${r.spin_at?.s} shoe spins ${r.spin_deg.toFixed(1)} deg (f${r.spin_at?.from_f}-${r.spin_at?.to_f})`);
  if (!(r.drift_m <= TH.DRIFT_M)) out.push(`planted ${r.drift_at?.s} shoe carried ${(r.drift_m * 1000).toFixed(1)} mm (f${r.drift_at?.from_f}-${r.drift_at?.to_f})`);
  for (const d of r.doubles) out.push(`${d.s} foot down twice running (f${d.f}, ${d.mode})`);
  for (const j of r.jumps) out.push(`${j.point} jumps ${(j.m * 100).toFixed(1)} cm at f${j.f}`);
  for (const p of r.pose_errors) out.push(`pose snaps at f${p.f}: ${p.rule}`);
  if (r.slip_errors) out.push(`${r.slip_errors} loaded-slip errors`);
  const cap = r.v_max_m_s > 2.2 ? TH.ACCEL_RUN_M_S2 : TH.ACCEL_M_S2;
  if (!(r.accel_m_s2 <= cap)) out.push(`root speed changes ${r.accel_m_s2.toFixed(1)} m/s^2 at f${r.accel_at_f} (over ${cap})`);
  if (!(r.swerve_m_s2 <= TH.SWERVE_M_S2)) out.push(`travel swerves ${r.swerve_m_s2.toFixed(1)} m/s^2 at f${r.swerve_at_f} (over ${TH.SWERVE_M_S2}: a corner taken in one frame)`);
  if (!(r.turn_accel_deg_s2 <= TH.TURN_ACCEL_DEG_S2)) out.push(`turning rate changes ${Math.round(r.turn_accel_deg_s2)} deg/s^2 (over ${TH.TURN_ACCEL_DEG_S2}: a turn begun or ended at full rate)`);
  return out;
}

/** The rounding of a walked way's corners (humans.js roundCorners), on its own. */
export function checkRounding() {
  const P = (a) => a.map(([e, n, y = null]) => ({ e, n, y }));
  const bearing = (a, b) => Math.atan2(b.e - a.e, b.n - a.n) * 180 / Math.PI;
  for (const [name, path, corner] of [['a quarter turn left', [[0, 0], [3, 0], [3, 3]], 1], ['a quarter turn right', [[0, 0], [3, 0], [3, -3]], 1],
    ['45 degrees', [[0, 0], [5, 0], [7, 2]], 1], ['a zigzag of metre legs', [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2]], 1]]) {
    const src = P(path), out = roundCorners(src), c = src[corner];
    assert.ok(out.length > src.length, `${name}: rounded`);
    assert.deepEqual([out[0], out.at(-1)], [src[0], src.at(-1)], `${name}: the ends are kept`);
    const near = Math.min(...out.map((q) => Math.hypot(q.e - c.e, q.n - c.n)));
    assert.ok(near > 0.01 && near <= ROUND_CUT_M + 1e-9, `${name}: passes ${near.toFixed(3)} m inside the corner (at most ${ROUND_CUT_M})`);
    // No leg of the rounded way turns more than a step of the arc from the one before, or doubles back.
    for (let i = 1; i < out.length - 1; i++) {
      const turn = Math.abs(wrap(bearing(out[i], out[i + 1]) - bearing(out[i - 1], out[i])));
      assert.ok(turn <= ROUND_STEP_DEG + 1e-6, `${name}: point ${i} turns ${turn.toFixed(1)} degrees`);
    }
    const arc = out.filter((q) => q.round);
    assert.ok(Math.abs(arc[0].round.left) > Math.abs(arc.at(-1).round.left) - 1e-9 && Math.abs(arc.find((q) => Math.abs(q.round.left) < 1e-9)?.round.turn) > 0, `${name}: each arc point says what is left of its turn`);
  }
  // Left as laid: a reversal and a turn too sharp to round (stood at, turned on the spot), a
  // corner with a height of its own (a tread), and a way of one leg.
  for (const [name, path] of [['a reversal', [[0, 0], [5, 0], [1, 0]]], [`a turn over ${ROUND_MAX_DEG} degrees`, [[0, 0], [5, 0], [3, 3]]],
    ['a corner on a tread', [[0, 0], [3, 0, 0.4], [3, 3]]], ['one leg', [[0, 0], [3, 0]]]]) {
    const src = P(path);
    assert.deepEqual(roundCorners(src), src, `${name}: left as laid`);
  }
  return 'corners rounded within the cut, ends kept, reversals, sharp turns and treads left as laid';
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (CHECK) console.log(`T-4314 rounding: ${checkRounding()}: ok`);
  const bodies = picked.length ? picked : BODIES;
  const cases = ONLY_CASE ? [ONLY_CASE] : Object.keys(CASES);
  const rates = ONLY_HZ ? [ONLY_HZ] : RATES;
  const all = [], broke = [];
  for (const asset of bodies) {
    const instance = await instanceFor(asset);
    const gltf = await loader.parseAsync(geometryOnly(await read(`${asset}.lod0.glb`)), '');
    for (const name of cases) for (const hz of rates) {
      const { result, trace } = replay(gltf, instance, name, hz);
      // Deterministic: the first replay of each body runs twice and must agree.
      if (name === cases[0] && hz === rates[0]) {
        const again = replay(gltf, instance, name, hz).result;
        assert.equal(again.digest, result.digest, `${asset} ${name}@${hz}: a second replay disagrees`);
      }
      const bad = failures(result);
      all.push(result);
      console.log(`${asset} ${name}@${hz}: ${result.seconds.toFixed(2)} s, end ${(result.endpoint_m * 100).toFixed(1)} cm, feet ${(result.feet_rest_m * 100).toFixed(1)} cm, ` +
        `spin ${result.spin_deg.toFixed(2)} deg, drift ${(result.drift_m * 1000).toFixed(1)} mm, ${result.touchdowns} steps, ` +
        `accel ${result.accel_m_s2.toFixed(1)} m/s^2${result.stop_accel_m_s2 ? ` (stopPath ${result.stop_accel_m_s2.toFixed(0)})` : ''}` +
        `, swerve ${result.swerve_m_s2.toFixed(1)} m/s^2, turn ${Math.round(result.turn_rate_deg_s)} deg/s (${Math.round(result.turn_accel_deg_s2)} deg/s^2)` +
        `${bad.length ? `: ${bad.join('; ')}` : ': ok'}`);
      for (const b of bad) broke.push(`${asset} ${name}@${hz}: ${b}`);
      if (OUT) {
        await fs.mkdir(OUT, { recursive: true });
        await fs.writeFile(join(OUT, `${asset}-${name}-${hz}.json`), JSON.stringify({ result, trace }));
      }
    }
  }
  if (OUT) await fs.writeFile(join(OUT, 'summary.json'), JSON.stringify({ thresholds: TH, results: all }, null, 1));
  if (CHECK) {
    if (broke.length) {
      for (const b of broke) console.log(`FAIL ${b}`);
      process.exit(1);
    }
    console.log(`T-4314 starts, stops and pivots: ${all.length} replays (${bodies.length} bodies, ${cases.length} cases, ${rates.join('/')} Hz) on the real locomotion: PASS`);
  } else console.log(`${broke.length} failing lines over ${all.length} replays`);
}
