// SPDX-License-Identifier: GPL-3.0-or-later
// T-4299 (People H13, "move eyes, lids, head and shoulders together"): three 30 s scenes played on
// the real bodies (their fitted eyes, CPU only, no WebGL) through the real gaze code, measured.
//
//   A. two-person dialogue: a man and a woman 1.4 m apart, their turns, addressees, glances and
//      nods played by group-talk.js (as human-days.js plays a knot's talk), each look sent to
//      human-life.js `attend` at the other's head as human-days.js `headOf` gives it;
//   B. a passing visitor: three people waiting at a kerb while the visitor walks past 2.5 m in
//      front, stops before them for 9 s, and walks on (human-life.js's own visitor glances);
//   C. a stationary group: four people of different heights (a girl among them) talking in a ring
//      while the visitor stands 3.5 m off and watches.
//
// Measured on each eye's fitted optical axis (human-skin.js fitEyePivots), every frame at 60 Hz:
//   - hold error: the angle between each eye's axis and the line from that eye to the TRUE eyes of
//     the one looked at (the midpoint of their two eye bones), or the visitor's eye, from 0.6 s
//     into a look until it ends (the matched eyeline); acceptance: within 3 degrees;
//   - target switches, and flicker: a look held under 0.3 s before the next;
//   - eye snaps: the eye's peak angular speed in the head (a saccade's main sequence peaks near
//     500-700 degrees a second; one frame's jump would read as far more);
//   - oscillation: the head turning back and forth and back again, each turn within 0.6 s of the
//     last (swings of 2 degrees or more); a single glance away and straight back is counted apart;
//   - visitor tracking: the share of the time the visitor is in front and near that each
//     bystander spends looking at them (on average over six casts of the waiting three, and the
//     most for any one), and the share with every bystander looking at once;
//   - blink synchrony: two people's blinks starting within 0.12 s of each other.
//
// What it cannot show: how it looks. The acceptance's 30 s visual review in motion (matched before
// and after views, lower tiers and identities intact) needs a browser and a person's eyes; it stays
// open. These numbers are a CPU replay of the animation layer only.
import fs from 'node:fs/promises';
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
const here = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', here);
const three = new URL('three.core.js', vendor).href;
const THREE = await import(three);
const data = text => `data:text/javascript;base64,${Buffer.from(text).toString('base64')}`;
const utils = {};
for (const name of ['BufferGeometryUtils', 'SkeletonUtils']) {
  utils[name] = data((await fs.readFile(new URL(`addons/utils/${name}.js`, vendor), 'utf8')).replace("from 'three'", `from '${three}'`));
}
const gltfURL = new URL('addons/loaders/GLTFLoader.js', vendor);
const loaderSource = (await fs.readFile(gltfURL, 'utf8')).replace(/from '([^']+)'/g, (_, spec) => {
  const name = Object.keys(utils).find(k => spec.endsWith(`/${k}.js`));
  return `from '${spec === 'three' ? three : name ? utils[name] : new URL(spec, gltfURL).href}'`;
});
const { GLTFLoader } = await import(data(loaderSource));
const { MeshoptDecoder } = await import(new URL('addons/libs/meshopt_decoder.module.js', vendor));
await MeshoptDecoder.ready;
globalThis.self ??= globalThis;
const js = async (name) => (await fs.readFile(new URL(`renderers/web/js/${name}`, here), 'utf8')).replace("from 'three'", `from '${three}'`);
const driverLife = data(await js('driver-life.js'));
const { createHumanLife, clearGestures, LIFE_MODES } = await import(data((await js('human-life.js')).replace("from './driver-life.js'", `from '${driverLife}'`)));
const { createGroupTalk } = await import(new URL('renderers/web/js/group-talk.js', here));
const hooks = registerHooks({ resolve: (s, c, next) => s === 'three' ? { url: three, shortCircuit: true } : next(s, c) });
const { fitEyePivots, fitEyeYaw } = await import(new URL('renderers/web/js/human-skin.js', here));
hooks.deregister();

const DEG = Math.PI / 180, SECONDS = 30;
/** The frame rate a scene is played at (60, and 30 as a phone draws). */
let HZ = 60, DT = 1 / HZ;
/** human-days.js and human-duties.js: a head's height over the feet when the body cannot say. */
const HEAD_M = 1.6;
/** The visitor's eye over the ground (main.js's walking camera). */
const VISITOR_EYE_M = 1.6;
const SETTLE_S = 0.6, FLICKER_S = 0.3, SYNC_S = 0.12;
export const LIMITS = Object.freeze({
  hold_deg: 3,            // the acceptance: matched eyelines within 3 degrees on holds
  eye_speed_dps: 700,     // above a saccade's main-sequence peak: a snap
  flicker: 0,             // looks held under FLICKER_S
  oscillation: 0,         // the head back, forth and back again, each turn within 0.6 s
  sync_blinks: 0,         // blinks of two people beginning within SYNC_S
  visitor_share: 0.4,     // the average share of a bystander's time the visitor is near spent looking at them
  visitor_stare: 0.7,     // and the most for any one of them
  visitor_all: 0.1,       // most of that time with every bystander looking at once
});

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
const glbs = new Map();
const world = (o, v = new THREE.Vector3()) => o.getWorldPosition(v);
const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, a.dot(b) / (a.length() * b.length())))) / DEG;

/** One person as humans.js stands them: a root at (x, z) turned to face (fx, fz), the body inside. */
async function person(id, asset, [x, z], [fx, fz], lod = 1) {
  if (!glbs.has(asset)) glbs.set(asset, geometryOnly(await fs.readFile(new URL(`assets/humans/web/${asset}.lod${lod}.glb`, here))));
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(glbs.get(asset).slice(0), '');
  const root = new THREE.Group(); root.position.set(x, 0, z); root.rotation.y = Math.atan2(fx - x, fz - z); root.add(gltf.scene);
  const mixer = new THREE.AnimationMixer(gltf.scene);
  mixer.clipAction(gltf.animations.find(a => a.name === 'idle')).play();
  mixer.update(0); root.updateMatrixWorld(true);
  fitEyePivots(gltf.scene);
  fitEyeYaw(gltf.scene);   // T-4298, round 9: each eye's own sideways limits, as humans.js fits them
  const bone = (name) => { let b = null; gltf.scene.traverse(o => { if (o.isBone && o.name === name) b = o; }); return b; };
  const eyes = ['eye_l', 'eye_r'].map(bone), head = bone('head');
  const heading = root.getWorldQuaternion(new THREE.Quaternion());
  const axes = eyes.map(b => new THREE.Vector3(...gltf.scene.userData.chiEyeForward[b.name])
    .applyQuaternion(heading).applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion()).invert()));
  const life = createHumanLife({ id, scene: gltf.scene });
  assert(life, `${asset} binds`);
  return { id, asset, root, mixer, life, eyes, head, axes, state: 'standing', get e() { return root.position.x; }, get n() { return -root.position.z; } };
}

/** human-days.js / human-duties.js `headOf`: where a look at `actor` is aimed. */
function headOf(actor) {
  const v = actor.root.getWorldPosition(new THREE.Vector3());
  if (actor.life?.eyePoint?.(v)) return v;
  v.y += HEAD_M;
  return v;
}

/** human-days.js / human-duties.js `look`: attend to `at`'s eyes, kept on them as they move. */
function look(actor, at, seconds) { const p = headOf(at); if (p) actor.life.attend(p, seconds, at.life); }

/** Each eye's origin and fitted optical axis in the world, and its direction in the head. */
function eyeRays(p) {
  const hq = p.head.getWorldQuaternion(new THREE.Quaternion()).invert();
  return p.eyes.map((b, j) => {
    const dir = p.axes[j].clone().applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion()));
    return { origin: world(b), dir, inHead: dir.clone().applyQuaternion(hq) };
  });
}
const trueEyes = (p) => world(p.eyes[0]).add(world(p.eyes[1])).multiplyScalar(0.5);

/**
 * Plays one scene for SECONDS at HZ. `direct(t, dt)` runs before the people move (the caller's
 * talk and the visitor's walk); `visitor()` is the visitor's eye (a Vector3) or null.
 */
function play(people, { direct = () => {}, visitor = () => null, bystanders = people } = {}) {
  const rec = new Map(people.map(p => [p.id, {
    look: null, lookAt: 0, looks: [], errors: [], peakSpeed: 0, blinks: [], lastBlink: 0, prevInHead: null,
    yaw: [], tracked: 0, near: 0,
  }]));
  let allTracking = 0, someNear = 0;
  const frames = Math.round(SECONDS * HZ);
  for (let i = 0; i < frames; i++) {
    const t = (i + 1) * DT;
    direct(t, DT);
    const eye = visitor(t);
    for (const p of people) {
      p.life.unwind(); p.mixer.update(DT);
      p.life.apply(DT, { state: p.state, root: p.root, viewer: eye });
    }
    for (const p of people) p.root.updateMatrixWorld(true);
    let tracking = 0, near = 0;
    for (const p of people) {
      const r = rec.get(p.id), snap = p.life.snapshot();
      // What this person is looking at now: someone they were told to attend to, or the visitor.
      const who = snap.attending ? p.attendingTo ?? 'point' : snap.gaze === 'visitor' ? 'visitor' : `free:${snap.gaze}`;
      if (who !== r.look) {
        if (r.look !== null) r.looks.push({ who: r.look, from: r.lookAt, to: t });
        r.look = who; r.lookAt = t;
      }
      const rays = eyeRays(p);
      // Hold error on a look at a person's eyes or the visitor's.
      const target = who === 'visitor' ? eye : people.find(q => q.id === who) ? trueEyes(people.find(q => q.id === who)) : null;
      if (target && t - r.lookAt >= SETTLE_S) {
        const reach = p.root.worldToLocal(target.clone());
        // Out of a person's reach (behind them) a look lets go: not a hold.
        if (Math.abs(Math.atan2(reach.x, reach.z)) <= 85 * DEG) {
          r.errors.push(Math.max(...rays.map(ray => angle(ray.dir, target.clone().sub(ray.origin)))));
        }
      }
      // Eye speed in the head (degrees a second), the faster eye.
      if (r.prevInHead) r.peakSpeed = Math.max(r.peakSpeed, ...rays.map((ray, j) => angle(ray.inHead, r.prevInHead[j]) / DT));
      r.prevInHead = rays.map(ray => ray.inHead);
      const b = p.life.blink;
      if (b > 0 && r.lastBlink === 0) r.blinks.push(t);
      r.lastBlink = b;
      r.yaw.push(snap.yaw_deg);
      // Visitor tracking: only while the visitor is near and in front, by human-life.js's own test.
      if (eye && bystanders.includes(p)) {
        const v = p.root.worldToLocal(eye.clone());
        const mode = LIFE_MODES[p.state] ?? LIFE_MODES.standing;
        if (Math.hypot(v.x, v.y - 1.5, v.z) < mode.visitor_m && Math.abs(Math.atan2(v.x, v.z)) < 100 * DEG) {
          r.near++; near++;
          if (who === 'visitor') { r.tracked++; tracking++; }
        }
      }
    }
    if (near) { someNear++; if (tracking === bystanders.length && near === bystanders.length) allTracking++; }
  }
  for (const r of rec.values()) if (r.look !== null) r.looks.push({ who: r.look, from: r.lookAt, to: SECONDS + DT });
  return { rec, allTracking, someNear };
}

/** The head's turning points (swings of 2 degrees or more: a zigzag with 2 degrees of hysteresis).
 *  `quick`: one closer than 0.6 s to the one before (a glance away and straight back);
 *  `oscillation`: two such in a row (back, forth and back again: a head that cannot settle). */
function reversals(yaw) {
  const turns = [];
  let dir = 0, ext = yaw[0], at = 0;
  for (let i = 1; i < yaw.length; i++) {
    const y = yaw[i];
    if (dir === 0) { if (Math.abs(y - ext) >= 2) { dir = Math.sign(y - ext); ext = y; at = i; } continue; }
    if ((y - ext) * dir > 0) { ext = y; at = i; continue; }
    if (Math.abs(y - ext) >= 2) { turns.push(at); dir = -dir; ext = y; at = i; }
  }
  let quick = 0, oscillation = 0;
  for (let k = 1; k < turns.length; k++) {
    if ((turns[k] - turns[k - 1]) * DT >= 0.6) continue;
    quick++;
    if (k >= 2 && (turns[k - 1] - turns[k - 2]) * DT < 0.6) oscillation++;
  }
  return { quick, oscillation };
}

/** Pairs of people whose blinks begin within SYNC_S of each other. */
function syncBlinks(rec) {
  const list = [...rec.entries()];
  let n = 0;
  for (let a = 0; a < list.length; a++) for (let b = 0; b < a; b++) {
    for (const ta of list[a][1].blinks) if (list[b][1].blinks.some(tb => Math.abs(ta - tb) < SYNC_S)) n++;
  }
  return n;
}

const pct = (xs, q) => { if (!xs.length) return 0; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };

function report(name, people, out, { visitor = false, quiet = false } = {}) {
  const rows = [];
  let worst = 0, flicker = 0, osc = 0, glances = 0, peak = 0, holdFrames = 0, switches = 0;
  for (const p of people) {
    const r = out.rec.get(p.id);
    const short = r.looks.filter(l => l.to - l.from < FLICKER_S && l.to < SECONDS);
    const { quick, oscillation: o } = reversals(r.yaw);
    worst = Math.max(worst, ...r.errors, 0); flicker += short.length; osc += o; glances += quick; peak = Math.max(peak, r.peakSpeed);
    holdFrames += r.errors.length; switches += r.looks.length - 1;
    rows.push({
      id: p.id, asset: p.asset, holds: r.errors.length, p50: +pct(r.errors, 0.5).toFixed(2), p95: +pct(r.errors, 0.95).toFixed(2),
      max: +Math.max(0, ...r.errors).toFixed(2), looks: r.looks.length, flicker: short.length, quick: quick, osc: o,
      peak_dps: Math.round(r.peakSpeed), blinks: r.blinks.length,
      ...(visitor ? { visitor_share: r.near ? +(r.tracked / r.near).toFixed(2) : 0 } : {}),
    });
  }
  const sync = syncBlinks(out.rec);
  const all = out.someNear ? out.allTracking / out.someNear : 0;
  if (!quiet) console.log(`\n${name}`), console.table(rows);
  if (!quiet) console.log(`  worst hold ${worst.toFixed(2)} deg over ${holdFrames} frames; ${switches} switches; ${flicker} flickers; ${glances} quick glances back; ${osc} oscillations; peak eye ${Math.round(peak)} deg/s; ${sync} blinks in step${visitor ? `; all looking at the visitor ${(all * 100).toFixed(0)} % of the time` : ''}`);
  return { worst, flicker, osc, peak, sync, all, rows, holdFrames };
}

const failures = [];
const check = (cond, msg) => { if (!cond) failures.push(msg); };

/** A talk's events as human-days.js plays them (stepGroupTalks): its looks through `look`. */
function talker(people) {
  const byId = new Map(people.map(p => [p.id, p]));
  return (kind, who, x, y) => {
    const m = byId.get(who);
    if (kind === 'talk') m.speaking = x;
    else if (kind === 'nod') m.life.nod();
    else if (kind === 'look') {
      const at = x === null ? null : byId.get(x);
      if (at) { m.attendingTo = at.id; look(m, at, y); } else if (x === null) { m.attendingTo = null; m.life.attend(null); }
    }
  };
}

const SCENES = {
  // A. Two-person dialogue. The visitor watches from 7 m off to the side: near enough to see
  // their eyes, not in their way.
  async dialogue() {
    const people = [
      await person('john', 'glessner_john_j_1904', [0, 0], [1.4, 0]),
      await person('frances', 'glessner_frances_m_1904', [1.4, 0], [0, 0]),
    ];
    const talk = createGroupTalk('talk:h13-dialogue'), emit = talker(people);
    const out = play(people, { direct: (t, dt) => talk.update(dt, ['john', 'frances'], emit), visitor: () => new THREE.Vector3(0.7, VISITOR_EYE_M, 7) });
    return report(`A. two-person dialogue, 1.4 m apart, 30 s at ${HZ} Hz`, people, out);
  },
  // B. A passing visitor: walks in from 14 m off at 1.4 m/s, 2.5 m in front of three people
  // waiting at a kerb, stops before them for 9 s, walks on.
  // `cast` names another three of the same bodies (their own seeds): a glance is chance, so the
  // share is judged over several casts.
  async passing(cast = '', quiet = false) {
    const people = [
      await person(`mary${cast}`, 'reynolds_mary_1904_maid', [-1.6, 0], [-1.6, 5]),
      await person(`teen${cast}`, 'teen_boy_1904', [0, 0], [0, 5]),
      await person(`charles${cast}`, 'nelson_charles_1904_coachman', [1.6, 0], [1.6, 5]),
    ];
    const at = (t) => {
      const walk = 1.4, stopAt = 10, stopFor = 9;
      const s = t < stopAt ? t * walk : t < stopAt + stopFor ? stopAt * walk : (t - stopFor) * walk;
      return new THREE.Vector3(-14 + s, VISITOR_EYE_M, 2.5);
    };
    const out = play(people, { visitor: at });
    return report(`B. three waiting at a kerb, the visitor passing 2.5 m in front (stops 9 s), 30 s at ${HZ} Hz${cast}`, people, out, { visitor: true, quiet });
  },
  // C. A stationary group: four of different heights talking in a ring, the visitor 3.5 m off.
  async group() {
    const ring = [['john', 'glessner_john_j_1904'], ['mary', 'reynolds_mary_1904_maid'], ['teen', 'teen_boy_1904'], ['girl', 'child_girl_1904']];
    const people = [];
    for (let k = 0; k < ring.length; k++) {
      const th = (k / ring.length) * 2 * Math.PI + 0.3, r = k === 3 ? 0.7 : 0.85;
      people.push(await person(ring[k][0], ring[k][1], [r * Math.sin(th), r * Math.cos(th)], [0, 0]));
    }
    const talk = createGroupTalk('talk:h13-group'), emit = talker(people), ids = people.map(p => p.id);
    const out = play(people, { direct: (t, dt) => talk.update(dt, ids, emit), visitor: () => new THREE.Vector3(0.4, VISITOR_EYE_M, 3.5) });
    return report(`C. four talking in a ring (a girl among them), the visitor 3.5 m off, 30 s at ${HZ} Hz`, people, out, { visitor: true });
  },
};

const summary = [];
for (const hz of [60, 30]) {
  HZ = hz; DT = 1 / hz;
  const results = {};
  for (const [name, scene] of Object.entries(SCENES)) { clearGestures(); results[name] = await scene(); }
  for (const [name, r] of Object.entries(results)) {
    const at = `${name} at ${hz} Hz`;
    check(r.holdFrames > HZ * 5, `${at}: too few hold frames (${r.holdFrames}) to judge`);
    check(r.worst <= LIMITS.hold_deg, `${at}: eyeline off by ${r.worst.toFixed(2)} deg on a hold (limit ${LIMITS.hold_deg})`);
    check(r.peak <= LIMITS.eye_speed_dps, `${at}: an eye snapped at ${Math.round(r.peak)} deg/s (limit ${LIMITS.eye_speed_dps})`);
    check(r.flicker <= LIMITS.flicker, `${at}: ${r.flicker} looks held under ${FLICKER_S} s`);
    check(r.osc <= LIMITS.oscillation, `${at}: the head went back and forth ${r.osc} times`);
    check(r.sync <= LIMITS.sync_blinks, `${at}: ${r.sync} blinks began in step`);
    if (name !== 'dialogue') {
      for (const row of r.rows) check(row.visitor_share <= LIMITS.visitor_stare, `${at}: ${row.id} looked at the visitor ${(row.visitor_share * 100).toFixed(0)} % of the time`);
      check(r.all <= LIMITS.visitor_all, `${at}: everyone looked at the visitor at once ${(r.all * 100).toFixed(0)} % of the time`);
    }
    summary.push(`${at}: hold worst ${r.worst.toFixed(2)} deg, peak eye ${Math.round(r.peak)} deg/s, ${r.flicker} flickers, ${r.osc} oscillations, ${r.sync} blinks in step${name !== 'dialogue' ? `, visitor ${Math.max(...r.rows.map(x => x.visitor_share)) * 100 | 0} % at most, all at once ${(r.all * 100).toFixed(0)} %` : ''}`);
  }
  // The visitor passing six casts of three: the share each spends looking at the visitor, on average.
  const shares = results.passing.rows.map(x => x.visitor_share);
  let allMost = results.passing.all;
  for (let k = 1; k < 6; k++) {
    clearGestures();
    const r = await SCENES.passing(`:${k}`, true);
    shares.push(...r.rows.map(x => x.visitor_share)); allMost = Math.max(allMost, r.all);
    for (const row of r.rows) check(row.visitor_share <= LIMITS.visitor_stare, `passing cast ${k} at ${hz} Hz: ${row.id} looked at the visitor ${(row.visitor_share * 100).toFixed(0)} % of the time`);
    check(r.all <= LIMITS.visitor_all, `passing cast ${k} at ${hz} Hz: everyone looked at the visitor at once ${(r.all * 100).toFixed(0)} % of the time`);
  }
  const mean = shares.reduce((a, b) => a + b, 0) / shares.length;
  check(mean <= LIMITS.visitor_share, `passing at ${hz} Hz: ${shares.length} bystanders looked at the visitor ${(mean * 100).toFixed(0)} % of the time on average`);
  summary.push(`passing, ${shares.length} bystanders in six casts at ${hz} Hz: visitor looked at ${(mean * 100).toFixed(0)} % of the time on average (${(Math.min(...shares) * 100).toFixed(0)}-${(Math.max(...shares) * 100).toFixed(0)} %), all three at once ${(allMost * 100).toFixed(0)} % at most`);
  // Deterministic: the busiest scene again gives the same numbers (seeded by the person and the talk).
  if (hz === 60) {
    clearGestures();
    const again = await SCENES.group();
    check(JSON.stringify(again.rows) === JSON.stringify(results.group.rows), 'the group scene played twice differs');
  }
}
console.log(`\n${summary.join('\n')}`);
if (failures.length) {
  console.log(`\nFAIL:\n  ${failures.join('\n  ')}`);
  process.exit(1);
}
console.log('\nT-4299 gaze scenes: PASS');
