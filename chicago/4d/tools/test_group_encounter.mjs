// SPDX-License-Identifier: GPL-3.0-or-later
// T-4322 (People H37, "make groups respond to one another"), round 10: the review's 1904 encounter.
// The people review (tools/people_review_shots.mjs, encounter/prairie-encounter-1904-f00..f09) walks
// the visitor up to John J. Glessner on the Prairie Avenue walk at 19:10 on 15 June 1904, where his
// day has him talking with Frances on their evening walk (knot glessner_evening): ten frames 0.65 s
// apart, from 16 m east of him to 1.8 m, the camera (and the crosshair) on his head. On dev the two
// faced each other at first, then both turned to the camera; Frances walked off with her back to
// him and he tipped his hat to the camera. The cause: the visitor's look (person-attention.js holds
// whoever the crosshair rests on from within 12 m for 0.6 s) ended their chat outright (human-days.js
// attend: endSocial), which sent both indoors (restAfterTalk); John, held, was turned to the
// visitor, and his hands greeted the visitor 1.8-3.4 m in front of him (human-actions.js); and a
// chat whose time was up sent both away on the same frame.
//
// Deterministic, Node only, no browser. The real John and Frances records (data/humans/instances/
// 1904), the real doors, the real human-days.js, group-talk.js and person-attention.js, real
// HumanActor figures (humans.js: their turning and walking) with stand-in eyes and hands that record
// what they are asked to look at, greet and nod:
//
//   A. the encounter as the review stages it, started at 13 moments of the evening talk (their
//      coming together and the chat itself), the visitor then standing at 1.8 m looking at John for
//      20 s more, then looking away, 160 s in all: per frame of the strip and the look, the angle
//      each turns from the other, whether John is turned to the visitor, whether either walks off;
//      each greeting's aim; afterwards, how they part (one at a time, a last look and a nod each).
//   B. the hands (real human-actions.js on John's and Frances's own LOD1 rigs), replaying one run of
//      A: whether either greets the visitor unasked, and how far apart in time their standing hand
//      poses change (no mirrored lockstep).
//
// ENCOUNTER_BASE=<dir> loads human-days.js, person-attention.js and human-actions.js (and its
// driver-life.js) from <dir> instead, and prints the same numbers without asserting: the PR's
// "before" is this run against dev's files.
//
// What it cannot show: how it looks. A browser strip of the same encounter (the review's) is the
// visual check; software WebGL or texture filtering can still make far figures hard to read.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { registerHooks } from 'node:module';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const web = path.join(root, 'renderers/web');
const BASE = process.env.ENCOUNTER_BASE ? path.resolve(process.env.ENCOUNTER_BASE) : null;
const threeDir = pathToFileURL(path.join(web, 'vendor/three-0.185.1') + '/');
const hooks = registerHooks({
  resolve(spec, ctx, next) {
    if (spec === 'three') return { url: new URL('three.module.js', threeDir).href, shortCircuit: true };
    if (spec.startsWith('three/addons/')) return { url: new URL(spec.slice(6), threeDir).href, shortCircuit: true };
    return next(spec, ctx);
  },
});
const imp = (rel) => import(pathToFileURL(path.join(web, rel)).href);
const mod = (name) => import(pathToFileURL(BASE ? path.join(BASE, name) : path.join(web, 'js', name)).href);
const THREE = await import(new URL('three.module.js', threeDir).href);
const { HumanActor, headingToYaw } = await imp('js/humans.js');
const days = await mod('human-days.js');
const { createPersonAttention } = await mod('person-attention.js');
const { createHumanActions } = await mod('human-actions.js');
const { createGroupTalk } = await imp('js/group-talk.js');
const { createInteractions } = await imp('js/interact.js');
const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
hooks.deregister();
await MeshoptDecoder.ready;
const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
let checks = 0;
const ok = (cond, msg) => { checks++; if (!BASE) assert(cond, msg); };
const off = (a, b) => {
  const want = (Math.atan2(b.e - a.e, b.n - a.n) * 180 / Math.PI + 360) % 360;
  return Math.abs((((want - (a.heading ?? 0)) % 360) + 540) % 360 - 180);
};
const hdist = (p, q) => Math.hypot(p.e - q.e, p.n - q.n);

// ── A. the encounter ──────────────────────────────────────────────────────────────────
const DT = 0.05, STRIP = { start: 16, end: 1.8, frames: 10, step: 12 }, LOOK_ON_S = 20, TOTAL_S = 160;
function encounter(startAt) {
  const doors = readJson('data/humans/doors_1904.json');
  const actors = [];
  let clock = 0;
  const make = (file) => {
    const inst = readJson(`data/humans/instances/1904/${file}.json`);
    const a = new HumanActor({ instance: inst, assets: null });
    a.personId = inst.person_id;
    Object.defineProperty(a.root, 'visible', { get: () => !a.indoors, set() {} });
    a.rec = { greets: [], nods: [] };
    a.life = { attend: (p) => { a.lastLook = p ? { e: p.x, n: -p.z, t: clock } : null; }, nod: () => a.rec.nods.push(clock), eyePoint: () => false };
    a.actions = { talking: false, company: false, setTalk(on) { a.actions.talking = !!on; }, setCompany(on) { a.actions.company = !!on; },
      greet: () => a.rec.greets.push({ t: clock, aim: a.lastLook && a.lastLook.t === clock ? { e: a.lastLook.e, n: a.lastLook.n } : null }), hold() {} };
    actors.push(a);
    return a;
  };
  const john = make('hi_glessner_john_j_1904'), fran = make('hi_glessner_frances_m_1904');
  const visitor = { e: john.e + 60, n: john.n };
  const layer = days.createHumanDays({ humans: { actors, shown: true }, three: THREE, hour: () => 19 + 10 / 60, date: () => '1904-06-15',
    doors, interactions: createInteractions(), visitor: () => visitor, eye: () => new THREE.Vector3(visitor.e, 1.62, -visitor.n),
    groupTalk: createGroupTalk });
  // As main.js wires it (its `face` turns a held person to the visitor).
  const attention = createPersonAttention({ attend: (id, o) => layer.attend(id, o), now: () => clock,
    face: (id) => {
      const a = actors.find((x) => x.personId === id);
      if (!a || a.indoors || (a.path && !a.path.arrived && !a.path.pauseStand)) return;
      const to = (Math.atan2(visitor.e - a.e, visitor.n - a.n) * 180 / Math.PI + 360) % 360;
      const from = a.path?.pauseStand ? a.path.pauseHeading : a.heading ?? 0;
      if (Math.abs((((to - from) % 360) + 540) % 360 - 180) > 40) { if (!a.pausePath?.(to)) a.turnTo?.(to); }
    } });
  const frames = [];
  let looking = false, phase = 'before', n = 0;
  const tick = () => {
    clock += DT; layer.update(DT); for (const a of actors) a.walk(DT);
    // The crosshair on John's head, within LOOK_M as person-attention.js counts it, read 4 times a second as main.js does.
    if (++n % 5 === 0) attention.update({ looked: looking ? 'glessner_john_j' : null, lookedM: looking ? hdist(visitor, john) : Infinity });
    const row = { t: clock, phase, john: { e: john.e, n: john.n, heading: john.heading, state: john.state, indoors: john.indoors },
      fran: { e: fran.e, n: fran.n, heading: fran.heading, state: fran.state, indoors: fran.indoors }, visitor: { ...visitor },
      company: [john.actions.company, fran.actions.company] };
    frames.push(row);
    return row;
  };
  while (clock < startAt - 1e-9) tick();
  const strip = [], look = [], after = [];
  // The strip: 10 frames 0.65 s apart (12 + 1 app frames), the visitor stood each time nearer, on the line east of John.
  phase = 'strip'; looking = true;
  for (let f = 0; f < STRIP.frames; f++) {
    if (f) for (let k = 0; k < STRIP.step; k++) tick();
    const d = STRIP.start - (STRIP.start - STRIP.end) * f / (STRIP.frames - 1);
    visitor.e = john.e + d; visitor.n = john.n;
    strip.push({ ...tick(), d });
  }
  // Stood there, still looking at him.
  phase = 'look';
  const until = clock + LOOK_ON_S;
  while (clock < until) look.push(tick());
  // Looks away (walked 6 m off, turned to the street), and the evening goes on.
  phase = 'after'; looking = false;
  visitor.e = john.e + 8; visitor.n = john.n - 6;
  while (clock < TOTAL_S + startAt) after.push(tick());
  return { john, fran, strip, look, after, frames, startAt };
}

/** Facing, turning to the visitor, walking off, over a list of rows. */
function judge(rows, { together = false } = {}) {
  let worst = 0, back = 0, turned = 0, away = 0, n = 0;
  for (const r of rows) {
    const j = r.john, f = r.fran;
    if (j.indoors || f.indoors) { away++; n++; continue; }
    const sep = hdist(j, f);
    if (together && sep > 2.2) continue;
    n++;
    if (sep <= 2.2) worst = Math.max(worst, off(j, f), off(f, j));
    if (sep <= 2.2 && (off(f, j) > 90 || off(j, f) > 90)) back++;
    if (off(j, r.visitor) < 30 && off(j, f) > 60) turned++;
    if ((j.state === 'walking' && off(j, f) > 90) || (f.state === 'walking' && off(f, j) > 90)) away++;
  }
  return { worst, back, turned, away, n };
}
/** Each greeting's aim: at the other ('partner'), the visitor ('visitor') or nobody in particular. */
function aims(run) {
  const out = [];
  for (const [who, a] of [['John', run.john], ['Frances', run.fran]]) {
    for (const g of a.rec.greets) {
      const at = run.frames.findLast((r) => r.t <= g.t + 1e-9) ?? run.frames[0];
      const o = who === 'John' ? at.fran : at.john;
      const kind = !g.aim ? 'none' : hdist(g.aim, o) < 0.5 ? 'partner' : hdist(g.aim, at.visitor) < 0.5 ? 'visitor' : 'other';
      out.push({ who, t: g.t, kind, phase: at.phase });
    }
  }
  return out;
}

// The chat's coming together and its course: when the two first stand talking.
const probe = encounter(0);
const met = probe.frames.find((r) => !r.john.indoors && !r.fran.indoors && hdist(r.john, r.fran) <= 1.6 && r.john.state === 'standing' && r.fran.state === 'standing');
ok(!!met, 'John and Frances meet for their evening talk at 19:10');
const metAt = met?.t ?? 30;
// 13 starts: three while John is still walking up to her, ten over the chat's first 50 s.
const starts = [metAt - 24, metAt - 16, metAt - 8, ...Array.from({ length: 10 }, (_, i) => metAt + 1 + i * 5)];
const runs = starts.map((s) => encounter(Math.max(0, s)));
const sum = { worst: 0, back: 0, turned: 0, away: 0, frames: 0 };
const greetKinds = {};
const partings = [];
for (const run of runs) {
  const chatting = run.startAt >= metAt;
  const s = judge(run.strip, { together: !chatting }), l = judge(run.look);
  if (chatting) sum.worst = Math.max(sum.worst, s.worst, l.worst);
  sum.back += s.back + l.back; sum.turned += s.turned + l.turned; sum.away += s.away + l.away; sum.frames += s.n + l.n;
  for (const g of aims(run)) greetKinds[g.kind] = (greetKinds[g.kind] ?? 0) + 1;
  // How they part, after the look moved on: each one's first step off.
  const leave = (who) => run.after.find((r) => r[who].state === 'walking' || r[who].indoors)?.t ?? null;
  const lj = leave('john'), lf = leave('fran');
  const nodBefore = (a, t) => a.rec.nods.some((x) => x <= t + 1e-9 && x >= t - 1.5);
  if (lj !== null && lf !== null) partings.push({ start: run.startAt, gap: Math.abs(lj - lf), nods: nodBefore(run.john, lj) && nodBefore(run.fran, lf) });
}
const shown = runs[3 + 4];
console.log(`A. the review's encounter, ${runs.length} starts (they meet at ${metAt.toFixed(1)} s)${BASE ? ` [base ${BASE}]` : ''}`);
for (const [i, r] of shown.strip.entries()) {
  console.log(`   f${String(i).padStart(2, '0')} visitor ${r.d.toFixed(1)} m: apart ${hdist(r.john, r.fran).toFixed(2)} m, John off her ${off(r.john, r.fran).toFixed(0)}°, she off him ${off(r.fran, r.john).toFixed(0)}°, John off the visitor ${off(r.john, r.visitor).toFixed(0)}°${r.fran.state === 'walking' ? ', she walking' : ''}${r.fran.indoors ? ', she indoors' : ''}`);
}
const gaps = partings.map((p) => p.gap.toFixed(1)).join(', ');
console.log(`   strip + 20 s of looking (${sum.frames} frames): widest turn from each other while together ${sum.worst.toFixed(0)}°; frames with a back to the other ${sum.back}; John turned from her to the visitor ${sum.turned}; one walking off or gone in ${sum.away}`);
console.log(`   greetings by aim: ${JSON.stringify(greetKinds)}; partings once the look moved on ${partings.length} of ${runs.length}, gaps ${gaps || '-'} s, a nod before each step away in ${partings.filter((p) => p.nods).length}`);
ok(sum.worst <= 25, `the chat under way, they keep turned to each other through the strip and the look (widest ${sum.worst.toFixed(0)}°)`);
ok(sum.back === 0, `no frame with a back to the other while the visitor looks (${sum.back})`);
ok(sum.turned === 0, `John is never turned from her to the visitor by a look (${sum.turned} frames)`);
ok(sum.away === 0, `neither walks off or goes in while the visitor looks (${sum.away} frames)`);
ok((greetKinds.partner ?? 0) >= runs.length && !greetKinds.visitor && !greetKinds.other && !greetKinds.none, `every greeting the day engine gives is aimed at the one greeted (${JSON.stringify(greetKinds)})`);
ok(partings.length === runs.length, `once the look has moved on, every run's chat ends and they part (${partings.length} of ${runs.length})`);
ok(partings.every((p) => p.gap >= 0.6), `they part one at a time (gaps ${gaps} s)`);
ok(partings.every((p) => p.nods), 'each gives the other a nod as they turn away');
{
  const g = probe.john.rec.greets[0], h = probe.fran.rec.greets[0];
  ok(!!g && !!h && Math.abs(g.t - h.t) >= 0.6, `they greet as they meet, one then the other (${g?.t.toFixed(2)}, ${h?.t.toFixed(2)} s)`);
}

// ── B. the hands: real human-actions.js on their own rigs, replaying one run of A ─────────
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
async function rig(asset) {
  const bytes = fs.readFileSync(path.join(root, `assets/humans/web/${asset}.lod1.glb`));
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(geometryOnly(bytes), '');
  const r = new THREE.Group(); r.add(gltf.scene);
  const mixer = new THREE.AnimationMixer(gltf.scene);
  const clip = gltf.animations.find((a) => a.name === 'idle_natural_v1') ?? gltf.animations.find((a) => a.name === 'idle');
  if (clip) mixer.clipAction(clip).play();
  mixer.update(0); r.updateMatrixWorld(true);
  return { root: r, scene: gltf.scene, mixer };
}
{
  const yaw = headingToYaw;
  const rigs = { john: await rig('glessner_john_j_1904'), fran: await rig('glessner_frances_m_1904') };
  const acts = {
    john: createHumanActions({ id: 'glessner_john_j', scene: rigs.john.scene, greeting: 'brow', skirt: false }),
    fran: createHumanActions({ id: 'glessner_frances_m', scene: rigs.fran.scene, greeting: 'nod', skirt: true }),
  };
  ok(!!acts.john && !!acts.fran, 'their own rigs bind');
  // The run of A as the review found them (the chat under way), from 3 s before the strip to 20 s after it.
  const rows = shown.frames.filter((r) => r.t >= shown.startAt - 3 && r.t <= shown.startAt + 26);
  const visitorGreets = { john: [], fran: [] }, changes = { john: [], fran: [] }, poses = { john: [], fran: [] };
  const last = { john: null, fran: null };
  for (const r of rows) {
    for (const who of ['john', 'fran']) {
      const p = r[who], g = rigs[who], a = acts[who];
      if (p.indoors) continue;
      g.root.position.set(p.e, 0, -p.n); g.root.rotation.y = yaw(p.heading ?? 0); g.root.updateMatrixWorld(true);
      g.mixer.update(DT);
      a.setCompany?.(r.company[who === 'john' ? 0 : 1]);
      const viewer = new THREE.Vector3(r.visitor.e, 1.62, -r.visitor.n);
      a.apply(DT, { state: p.state === 'walking' ? 'walking' : 'standing', root: g.root, viewer });
      if (a.takeNod()) visitorGreets[who].push(r.t);
      if (a.pose !== last[who]) { if (last[who] !== null) changes[who].push(r.t); last[who] = a.pose; }
      poses[who].push(a.pose);
    }
  }
  const nearest = changes.john.length && changes.fran.length
    ? Math.min(...changes.john.map((t) => Math.min(...changes.fran.map((u) => Math.abs(t - u))))) : Infinity;
  let same = 0, both = 0;
  for (let i = 0; i < Math.min(poses.john.length, poses.fran.length); i++) { both++; if (poses.john[i] === poses.fran[i]) same++; }
  const list = (xs) => xs.map((t) => t.toFixed(1)).join(', ') || 'none';
  console.log(`B. their hands over the strip and the look (${rows.length} frames): greetings to the visitor unasked John ${visitorGreets.john.length}, Frances ${visitorGreets.fran.length}; pose changes John ${list(changes.john)}, Frances ${list(changes.fran)} (nearest two ${Number.isFinite(nearest) ? `${nearest.toFixed(1)} s` : 'none'} apart); the same pose ${both ? (100 * same / both).toFixed(0) : 0}% of frames`);
  ok(visitorGreets.john.length === 0 && visitorGreets.fran.length === 0, 'talking with each other, neither greets the visitor unasked (no hat to the camera)');
  ok(!Number.isFinite(nearest) || nearest >= 0.5, `their hand poses never change together (nearest ${nearest} s)`);
  ok(both === 0 || same / both < 0.5, `nor stand in the same pose most of the time (${both ? (100 * same / both).toFixed(0) : 0}%)`);
}
console.log(`test_group_encounter: ${BASE ? 'base numbers printed (not asserted)' : 'ok'} (${checks} checks)`);
