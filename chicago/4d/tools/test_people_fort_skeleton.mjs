// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4325 (People H40). The Fort's crowd in 1812, posed in Node, with each figure's matrices made only
 * when what makes them has changed (renderers/web/js/human-world-matrices.js) and without.
 *
 *   node tools/test_people_fort_skeleton.mjs            the gate (tools/check.sh runs it; about 20 s)
 *   node tools/test_people_fort_skeleton.mjs --timing   the same, the two runs one after the other and
 *                                                       timed for longer (evidence, not a gate)
 *   node tools/test_people_fort_skeleton.mjs --json F   also write what was read to F
 *
 * The owner's Mac check (2026-12-24, M5 Max, Chromium 159, Metal) read people CPU p95 17.3 ms at the
 * Fort at Full against a 3 ms target, the skeleton pass alone 7.0 ms. This runs the real humans.js
 * layer (HumanActor with its gait, life, arms, face, cloth and joints, over the exported GLBs,
 * geometry only) on every record of data/humans/instances/1812, the eye walking in to the parade
 * before the gate and standing there, and checks:
 *
 *   1. Nothing drawn changes. Two processes (a process each, so no state one leaves in a module can
 *      reach the other), one with the remembered matrices and one with three.js's own: every frame,
 *      every drawn figure's every bone (place, turn, size and world matrix), every skinned piece's
 *      world matrix and every morph weight fold into one digest, which must be the same in both, with
 *      the same figures drawn, at the same levels, and the same number of posed frames each.
 *   2. The work goes. Over the standing frames, the local matrices three.js composes for each posed
 *      figure a frame, and the Euler angles it works out from a quaternion: the remembered run must
 *      compose at most COMPOSE_SHARE of what the other does and at most COMPOSE_CEILING a posed figure,
 *      and work out at most EULER_CEILING angles. Counts, not times, so the gate is the same on any
 *      machine: a change that brings the remaking back fails here, whatever the clock says.
 *   3. It prints each run's per-pass times (layer.measure(), this machine's clock, the median and the
 *      least of ten-frame chunks): where the time goes in Node, never a hardware frame rate. The
 *      ticket's 3 ms p95 needs the reference machine in the browser.
 *
 *   4. People outside the picture are posed less often, and nobody sees it (humans.js createUnseen).
 *      A third run draws the same walk through a real camera (the two above see everyone), then turns
 *      it once round while standing. Every frame every figure stands where it does in the first run (PLACE_M);
 *      every figure in the picture is posed as often as in that run, with no time saved up; none
 *      outside it waits longer than UNSEEN_POSE_S and a frame; and over the turn at most
 *      UNSEEN_SHARE of the first run's poses are made.
 *
 * All runs use a stepped clock for the walk (a build's time budget never depends on this machine's
 * speed) and settle every build between frames, so the runs build the same bodies on the same
 * frames.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import { geometryOnly, gltfLoader } from './horse_walk_v2.mjs';

const argv = process.argv.slice(2);
const arg = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : null; };
const CHILD = arg('child'), OUT = arg('out'), TIMING = argv.includes('--timing'), JSON_OUT = arg('json');
// The gate's bars. Without the remembered matrices the Fort's standing frames compose about 1,260
// matrices a posed figure (the people's update and the renderer's own bringing-up-to-date of the
// group, which this does each frame) and work out about 180 Euler angles; with them about 205
// and none.
const COMPOSE_SHARE = 0.2, COMPOSE_CEILING = 250, EULER_CEILING = 1, UNSEEN_SHARE = 0.7, PLACE_M = 0.02;

const WALK = 240, STAND = 60, DT = 1 / 60;
// The soldiers' middle (the mean of the garrison's records), and the eye's walk in to 10 m west of it.
const CE = 1145.3, CN = 215.4;
const eyeAt = (camera, f) => { const t = Math.min(1, f / WALK); return camera.position.set(CE - 40 + 30 * t, 1.6, -(CN - 6 + 6 * t)); };

if (!CHILD) {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'fort-skeleton-'));
  const run = (mode) => new Promise((resolve, reject) => {
    const out = path.join(tmp, `${mode}.json`);
    const p = spawn(process.execPath, [fileURLToPath(import.meta.url), '--child', mode, '--out', out, ...(TIMING ? ['--timing'] : [])], { stdio: ['ignore', 'inherit', 'inherit'] });
    p.on('close', (code) => { if (code) reject(Error(`${mode} run exited ${code}`)); else fs.readFile(out, 'utf8').then((t) => resolve(JSON.parse(t)), reject); });
  });
  const [on, off, view] = TIMING ? [await run('on'), await run('off'), await run('view')] : await Promise.all([run('on'), run('off'), run('view')]);
  await fs.rm(tmp, { recursive: true, force: true });
  assert.equal(on.frames.length, WALK + STAND, 'every frame read');
  const first = on.frames.findIndex((x, i) => x !== off.frames[i]);
  if (first >= 0) {
    const a = new Map(on.figures[first].map((x) => x.split(':'))), b = new Map(off.figures[first].map((x) => x.split(':')));
    const differ = [...new Set([...a.keys(), ...b.keys()])].filter((k) => a.get(k) !== b.get(k));
    assert.fail(`frame ${first + 1} differs with the remembered matrices: ${differ.slice(0, 8).join(', ')}`);
  }
  assert.deepEqual(on.visible, off.visible, 'the same figures drawn, at the same levels, every frame');
  assert.deepEqual(on.animated, off.animated, 'the same number of posed frames for every figure');
  assert(on.drawn >= 80, `a crowd at the Fort: ${on.drawn} drawn standing at the parade`);
  console.log(`ok  the Fort, 1812: ${on.records} people, ${WALK + STAND} frames walking in and standing; ${on.drawn} drawn at the end; every drawn bone, skinned piece and morph the same to the bit with the remembered matrices (digest ${on.digest})`);

  const per = (r, k) => r.work[k] / r.work.posed;
  const cOn = per(on, 'composes'), cOff = per(off, 'composes'), eOn = per(on, 'eulers'), eOff = per(off, 'eulers');
  console.log(`ok  work a posed figure a frame (${(on.work.posed / STAND).toFixed(1)} posed a frame): local matrices composed ${cOff.toFixed(1)} -> ${cOn.toFixed(1)}, Euler angles worked out ${eOff.toFixed(1)} -> ${eOn.toFixed(1)}`);
  assert(cOn <= COMPOSE_SHARE * cOff, `the remembered run composes ${cOn.toFixed(1)} matrices a posed figure, over ${COMPOSE_SHARE} of three.js's own ${cOff.toFixed(1)}`);
  assert(cOn <= COMPOSE_CEILING, `the remembered run composes ${cOn.toFixed(1)} matrices a posed figure, over the ceiling ${COMPOSE_CEILING}`);
  assert(eOn <= EULER_CEILING, `the remembered run works out ${eOn.toFixed(1)} Euler angles a posed figure, over the ceiling ${EULER_CEILING}`);

  const line = (r) => `skeleton ${r.time.skeleton.median} (least ${r.time.skeleton.least}), cloth ${r.time.cloth.median}, expression ${r.time.expression.median}, people update ${r.time.update.median} (least ${r.time.update.least}) ms`;
  console.log(`ok  time a frame (Node, this machine, median of ${on.time.chunks} ten-frame chunks${TIMING ? '' : ', both runs at once'}): three.js's own ${line(off)}; remembered ${line(on)}`);

  // (Which body is built first follows the camera, so on a frame of the walk one may be drawn in one run only.)
  // Their place is the walk's, but one easing off a step is moved by his own feet, so not to the bit.
  on.places.forEach((row, i) => {
    const there = new Map(row);
    for (const [id, at] of view.places[i]) {
      const was = there.get(id);
      if (was) assert(at.every((x, k) => Math.abs(x - was[k]) < (k < 3 ? PLACE_M : 1e-6)), `frame ${i + 1}: ${id} stands elsewhere when the camera sees only some of them`);
    }
  });
  assert.deepEqual(view.faults, [], 'nobody in the picture is short of a pose, and nobody outside it waits too long');
  const share = view.work.posed / on.work.posed;
  console.log(`ok  through a real camera turning once round: ${view.inPicture.toFixed(1)} of ${view.drawn} drawn are in the picture; ${(on.work.posed / STAND).toFixed(1)} -> ${(view.work.posed / STAND).toFixed(1)} posed a frame, everyone where they were, everyone in the picture posed as before; ${line(view)}`);
  assert(share <= UNSEEN_SHARE, `poses made over the turn, ${share.toFixed(2)} of everyone's, over ${UNSEEN_SHARE}`);
  if (JSON_OUT) await fs.writeFile(JSON_OUT, JSON.stringify({ node: process.version, frames: WALK + STAND, on: { work: on.work, time: on.time, drawn: on.drawn, digest: on.digest }, off: { work: off.work, time: off.time, drawn: off.drawn, digest: off.digest } }, null, 1));
  console.log('fort skeleton: OK');
  process.exit(0);
}

// ---- One run, in a process of its own: `--child on` (remembered), `--child off` (three.js's own) or
// `--child view` (remembered, through a camera that sees only what is before it).
const root = new URL('../', import.meta.url);
const web = new URL('renderers/web/', root);
const js = new URL('js/', web);
const three = new URL('vendor/three-0.185.1/', web);
const hooks = registerHooks({ resolve(spec, ctx, next) {
  if (spec === 'three') return { url: new URL('three.module.js', three).href, shortCircuit: true };
  if (spec.startsWith('three/addons/')) return { url: new URL(spec.slice(6), three).href, shortCircuit: true };
  return next(spec, ctx);
} });
const THREE = await import(new URL('three.module.js', three));
const H = await import(new URL('humans.js', js));
const W = await import(new URL('human-world-matrices.js', js));
hooks.deregister();
W.setRememberWorldMatrices(CHILD !== 'off');

const loader = await gltfLoader();
const dir = new URL('data/humans/instances/1812/', root);
const index = JSON.parse(await fs.readFile(new URL('index.json', dir)));
const records = [];
for (const id of index.instances) records.push(JSON.parse(await fs.readFile(new URL(`${id}.json`, dir))));
const gltfs = new Map();
for (const id of new Set(records.map((r) => r.appearance.asset_id))) {
  for (const lod of [0, 1, 2, 3]) gltfs.set(`${id}:${lod}`, await loader.parseAsync(geometryOnly(await fs.readFile(new URL(`assets/humans/web/${id}.lod${lod}.glb`, root))), ''));
}

// Frames by hand: a rAF callback runs when this says, and every build settles between frames.
const rafs = [];
globalThis.requestAnimationFrame = (fn) => { rafs.push(fn); return rafs.length; };
const drain = () => new Promise((resolve) => setImmediate(resolve));
async function settle() {
  for (let i = 0; i < 40000; i++) {
    await drain();
    if (rafs.length) { for (const fn of rafs.splice(0)) fn(); continue; }
    if (!H.pendingBuilds()) { await drain(); if (!rafs.length && !H.pendingBuilds()) return; }
  }
  throw Error('builds never settled');
}

const f64 = new Float64Array(1), u32 = new Uint32Array(f64.buffer);
const fold = (h, x) => { f64[0] = x; h = Math.imul(h ^ u32[0], 16777619) >>> 0; return Math.imul(h ^ u32[1], 16777619) >>> 0; };
const word = (h, s) => { for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; return h; };
/** One drawn figure: its level, every bone's place, turn, size and world matrix, its pieces' world matrices, its morphs. */
function digestFigure(a) {
  let h = word(2166136261, a.id);
  h = fold(h, a.lod);
  a.body.scene.traverse((o) => {
    if (o.isBone) { const p = o.position, q = o.quaternion, s = o.scale; for (const x of [p.x, p.y, p.z, q.x, q.y, q.z, q.w, s.x, s.y, s.z]) h = fold(h, x); }
    if (o.isBone || o.isSkinnedMesh) for (const x of o.matrixWorld.elements) h = fold(h, x);
  });
  for (const m of a.body.faces) for (const w of m.morphTargetInfluences ?? []) h = fold(h, w);
  return h;
}

const assets = { async acquire(id, lod) { return gltfs.get(`${id}:${lod}`); }, release() {}, async variation() { return { persons: {} }; }, dispose() {} };
const layer = H.createHumanLayer({ assets, tier: 'full' });
for (const r of records) layer.add(r);
const VIEW = CHILD === 'view';
const camera = VIEW ? new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 500) : new THREE.Camera();
// Walking in, it looks the way it goes (east); standing, it turns once round.
const look = (f) => { if (VIEW) camera.rotation.y = -Math.PI / 2 - Math.max(0, f - WALK) / STAND * 2 * Math.PI; camera.updateMatrixWorld(true); };
const frustum = new THREE.Frustum(), clip = new THREE.Matrix4(), box = new THREE.Box3();
const places = [], faults = [], lastPose = new Map();
let inPicture = 0;
/** One frame of the view run: who is in the picture, and how long each has gone unposed. */
function readView(f, drawn) {
  frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  for (const a of drawn) {
    const p = a.root.position;
    box.min.set(p.x - 0.5, p.y, p.z - 0.5); box.max.set(p.x + 0.5, p.y + 1.9, p.z + 0.5);
    const seen = frustum.intersectsBox(box), n = a.counters.animated, last = lastPose.get(a);
    if (!last || last.n !== n || a.distance >= H.ANIMATE_M) lastPose.set(a, { n, f });
    else if ((f - last.f) * DT > H.UNSEEN_POSE_S + DT + 1e-6) faults.push(`${a.id} frame ${f}: unposed ${f - last.f} frames`);
    if (seen && f > WALK) inPicture++;
    if (seen && (a.unseen || (a.unseenS != null && a.distance < H.ANIMATE_M))) faults.push(`${a.id} frame ${f}: in the picture at ${a.distance.toFixed(1)} m and short of a pose`);
  }
}

// The walk and the stand on a stepped clock (a garment's or a build's time budget is never this
// machine's), every build settled between frames.
const realNow = performance.now.bind(performance);
let clock = 0;
performance.now = () => clock;
const frames = [], figures = [], visible = [];
const countCalls = (proto, name, into) => { const f = proto[name]; proto[name] = function (...x) { work[into]++; return f.apply(this, x); }; return () => { proto[name] = f; }; };
const work = { composes: 0, eulers: 0, posed: 0 };
eyeAt(camera, 0); layer.update(0, camera); await settle();
let undo = null, posed0 = 0;
for (let f = 1; f <= WALK + STAND; f++) {
  if (f === WALK + 1) {
    // Count over the standing frames (the walk's builds are done by then).
    undo = [countCalls(THREE.Matrix4.prototype, 'compose', 'composes'), countCalls(THREE.Euler.prototype, 'setFromQuaternion', 'eulers')];
    posed0 = layer.actors.reduce((s, a) => s + a.counters.animated, 0);
  }
  clock += DT * 1000;
  eyeAt(camera, f); look(f); layer.update(DT, camera);
  if (f <= WALK) await settle();
  // As the renderer would before drawing: the whole group brought up to date.
  layer.group.updateMatrixWorld(true);
  const drawn = layer.actors.filter((a) => a.root.visible && a.body);
  const rows = drawn.map((a) => `${a.id}:${digestFigure(a).toString(16)}`);
  figures.push(rows);
  places.push(drawn.map((a) => [a.id, [...a.root.position.toArray(), ...a.root.quaternion.toArray()]]));
  if (VIEW) readView(f, drawn);
  frames.push(word(2166136261, rows.join('|')).toString(16));
  visible.push(drawn.map((a) => `${a.id}@${a.lod}`).join(','));
}
for (const u of undo) u();
work.posed = layer.actors.reduce((s, a) => s + a.counters.animated, 0) - posed0;
await settle();
const drawn = layer.actors.filter((a) => a.root.visible && a.body).length;
const animated = layer.actors.map((a) => a.counters.animated);

// Timed: the real clock, the per-pass report a ten-frame chunk at a time, the eye where it stands.
performance.now = realNow;
const T = layer.measure();
const chunks = { skeleton: [], cloth: [], expression: [], update: [] };
const CHUNKS = TIMING ? 60 : 20;
for (let f = 0; f < 30; f++) layer.update(DT, camera);
for (let c = 0; c < CHUNKS; c++) {
  T.reset();
  for (let f = 0; f < 10; f++) { look(WALK + (c * 10 + f) % STAND); layer.update(DT, camera); }
  const r = T.report();
  for (const k of ['skeleton', 'cloth', 'expression']) chunks[k].push(r.passes[k].mean_ms);
  chunks.update.push(r.update_ms.mean);
}
const stat = (xs) => { const s = xs.slice().sort((a, b) => a - b); return { median: +s[s.length >> 1].toFixed(2), least: +s[0].toFixed(2) }; };
const time = { chunks: CHUNKS, ...Object.fromEntries(Object.entries(chunks).map(([k, v]) => [k, stat(v)])) };
layer.dispose();
await fs.writeFile(OUT, JSON.stringify({ records: records.length, frames, figures, visible, animated, drawn, work, time, places, faults: faults.slice(0, 20), inPicture: inPicture / STAND, digest: word(2166136261, frames.join('')).toString(16) }));
process.exit(0);
