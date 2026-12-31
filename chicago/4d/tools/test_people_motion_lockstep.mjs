// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4329 (People H44). The browser motion recorder's lockstep, proved in Node.
 *
 *   node tools/test_people_motion_lockstep.mjs [--frames 90] [--json <file>]
 *
 * tools/qa_people_motion_t3553.mjs holds a recorded run in lockstep (tools/people_motion_lockstep.mjs):
 * a virtual performance.now()/Date.now() it advances a frame at a time, a seeded Math.random(),
 * animation frames it delivers itself, and after every frame a wait until nothing that frame asked
 * for is in flight. This test drives the real people layer (humans.js: HumanActor, gait, life,
 * arms, face, skirt and hair over the exported GLBs, geometry only) through that same kit, frame
 * by frame through the recorder's own in-page code (tools/people_motion_recorder.mjs install(), the
 * function page.evaluate hands to Chrome), against a stand-in for the page's harness around the
 * real layer, and classifies its trace with tools/people_motion_classify.mjs. A visitor walks down a street of people, so figures cross
 * their level bands and new bodies are asked for in the middle of the run, as at a jaunt stop.
 *
 * What the browser left to chance is put back here on purpose, differently in every run:
 *   - each level's GLB arrives after a random real delay (a network, a worker);
 *   - the real clock is read in between, so the build queue's own budget (BUILD_SLICE_MS of
 *     performance.now()) would cut its turns in different places;
 *   - Math.random() has been drawn a different number of times before the run (a boot).
 * and it checks:
 *   1. Three lockstep runs give the same trace, frame for frame (its fingerprint, the classifier's
 *      digest and its counts), every frame settled, with new bodies built during the run.
 *   2. The same street through the same recorder free-running (QA_LOCKSTEP=0, as before T-4329's
 *      fix), bodies landing between its 30-frame calls or two calls later, gives two different traces:
 *      when work lands is in the trace, which is why the Mac's three runs differed and what the
 *      lockstep pins.
 *   3. The kit itself: the virtual clock reads the same at every frame of every run, the seeded
 *      chance repeats after any number of earlier draws, and release() gives the page back its
 *      own clock, chance and animation frames.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { geometryOnly, gltfLoader } from './horse_walk_v2.mjs';
import { classifyTrace } from './people_motion_classify.mjs';
import { installLockstep, traceDigest } from './people_motion_lockstep.mjs';
import { install, TH } from './people_motion_recorder.mjs';

const argv = process.argv.slice(2);
const arg = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : null; };
const FRAMES = Number(arg('frames')) || 90, JSON_OUT = arg('json');
const FPS = 30, DT = 1 / FPS, POSE_N = 4, POP_NEAR_M = 90;

const root = new URL('../', import.meta.url);
const web = new URL('renderers/web/', root);
const three = new URL('vendor/three-0.185.1/', web);
const hooks = registerHooks({ resolve(spec, ctx, next) {
  if (spec === 'three') return { url: new URL('three.module.js', three).href, shortCircuit: true };
  if (spec.startsWith('three/addons/')) return { url: new URL(spec.slice(6), three).href, shortCircuit: true };
  return next(spec, ctx);
} });
const THREE = await import(new URL('three.module.js', three));
const H = await import(new URL('js/humans.js', web));
// The hooks stay: the recorder's install() imports 'three' by name, as the page's import map has it.
void hooks;

// The page's animation frames: humans.js pumps its build queue by requestAnimationFrame when there is one.
const realRaf = [];
globalThis.requestAnimationFrame = (fn) => { realRaf.push(fn); return realRaf.length; };
globalThis.cancelAnimationFrame = () => {};
const L = installLockstep();
assert.equal(installLockstep(), L, 'installed once');

const loader = await gltfLoader();
const folder = new URL('assets/humans/web/', root);
const ASSETS = ['reynolds_mary_1904_maid', 'glessner_john_j_1904', 'ryan_kate_1904_cook', 'nelson_charles_1904_coachman', 'child_boy_1904'];
const bytes = new Map();
for (const id of ASSETS) for (const lod of [0, 1, 2, 3]) bytes.set(`${id}:${lod}`, geometryOnly(await fs.readFile(new URL(`${id}.lod${lod}.glb`, folder))));

/** A small seeded generator for the test's own jitter (never the page's Math.random). */
const jitterRng = (seed) => { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };
const busyWait = (ms) => { const t = L.realNow(); while (L.realNow() - t < ms) { /* a slow machine */ } };

const N = 14;
/** The street (test_human_stalls.mjs's, shorter): people walking and standing either side of the visitor's way. */
function street(assets) {
  const layer = H.createHumanLayer({ assets, tier: 'full' });
  for (let i = 0; i < N; i++) {
    const e = -12 + i * 3.1, n = i % 2 ? 2.2 + (i % 5) * 0.3 : -2.4 - (i % 3) * 0.4, walking = i % 3 !== 0;
    layer.add({ id: `hi_lockstep_${i}`, person_id: null, scene: '1904', appearance: { asset_id: ASSETS[i % ASSETS.length] },
      placement: { local_e: e, local_n: n, heading_deg: walking ? (i % 4 < 2 ? 90 : 270) : (i * 47) % 360 },
      animation: { clip: walking ? 'walk' : 'idle', loop: true, phase: (i * 0.37) % 1 },
      behaviour: { state: walking ? 'walking' : 'standing', route: walking ? [{ local_e: e + (i % 4 < 2 ? 20 : -20), local_n: n }, { local_e: e, local_n: n + 0.5 }] : undefined },
      display: 'shown', interaction: { selectable: true, opens: 'none', radius_m: 2 } });
  }
  return layer;
}
const camera = new THREE.PerspectiveCamera();
// The visitor goes 4 m/s down the street (a jaunt's travel) from 14 m short of it: each band in turn, nearer and nearer.
const eyeAt = (f) => camera.position.set(-26 + f * DT * 4, 1.6, -0.3);

// The page the recorder expects (window.__chicago4d), around the real people layer: step() is one
// frame of the app's loop (THREE.Clock's delta, the visitor moved by it, the people updated), and
// the recorder finds humans.js and human-skin.js among the page's loaded resources, as in Chrome.
globalThis.window = globalThis;
const loadedModules = [new URL('js/humans.js', web).href, new URL('js/human-skin.js', web).href].map((name) => ({ name }));
performance.getEntriesByType = (type) => (type === 'resource' ? loadedModules : []);
function page(layer) {
  // The app's loop clock, as main.js has it (three marks THREE.Clock deprecated; the page still uses it).
  const warn = console.warn; console.warn = () => {};
  const clock = new THREE.Clock();
  console.warn = warn;
  let t = 0;
  const walker = { state: { e: 0, n: 0 } };
  const a = {
    renderer: { setAnimationLoop() {}, render() {}, domElement: {} },
    humans: layer, walker, router: { pending: 0 }, jauntStage: null, crowd: null, days: null, terrain: null, clockReads: [],
    step() {
      // The page's own clock as this frame reads it (the virtual one, in lockstep).
      const L = window.__qaLockstep;
      if (L?.held) a.clockReads.push(+(performance.now() - L.base).toFixed(3));
      const dt = clock.getDelta();
      t += dt;
      eyeAt(t * FPS);
      walker.state.e = camera.position.x; walker.state.n = -camera.position.z;
      layer.update(dt, camera);
    },
  };
  layer.group.add(camera);
  return a;
}

/**
 * One recorded run of the street, through the recorder's own in-page code (people_motion_recorder.mjs
 * install, reset, frames, takeTrace), 30 frames a call as qa_people_motion_t3553.mjs plays them.
 * `lockstep`: held as the recorder holds the page. Otherwise free-running as it was before T-4329's
 * fix: frames(30) runs its 30 frames without waiting, and what was asked for lands between the calls
 * (a level's GLB `lag` calls after it was asked for).
 */
async function run({ lockstep, seed = 1, lag = 0, draws = 0 }) {
  const jitter = jitterRng(seed);
  for (let i = 0; i < draws; i++) Math.random();   // a boot that drew from chance
  H.buildTurnStats(true);
  const parsed = new Map();
  for (const [key, b] of bytes) parsed.set(key, await loader.parseAsync(b.slice(0), ''));
  let batch = 0, asked = 0;
  const due = [];   // free-running: [call, resolve, gltf]
  const assets = {
    async acquire(id, lod) {
      asked++;
      const gltf = parsed.get(`${id}:${lod}`);
      if (lockstep) {
        // A random real delay, with the real clock read meanwhile (a network, a worker, a busy page).
        await new Promise((resolve) => setTimeout(resolve, Math.floor(jitter() * 6)));
        busyWait(jitter() * 2);
        return gltf;
      }
      return new Promise((resolve) => due.push([batch + lag, resolve, gltf]));
    },
    release() {}, async variation() { return { persons: {} }; }, dispose() {},
  };
  const layer = street(assets);
  const a = page(layer);
  window.__chicago4d = a;
  const deliverReal = () => { const fns = realRaf.splice(0); for (const fn of fns) fn(performance.now()); };
  // Between two of the recorder's calls (a page.evaluate's round trip): animation frames and tasks run.
  const between = async () => {
    for (let i = due.length - 1; i >= 0; i--) if (due[i][0] <= batch) { const [, resolve, gltf] = due.splice(i, 1)[0]; resolve(gltf); }
    for (let i = 0; i < 60; i++) { deliverReal(); await new Promise((resolve) => setImmediate(resolve)); }
  };
  let lock = null, askedBefore = 0, frames = [];
  try {
    await install([TH, FPS, true, POSE_N, lockstep, 'street', 20000]);
    const R = a.__qaMotion;
    // The figures asked for where the visitor starts are in before the run (the recorder's load()).
    if (lockstep) await R.frames(1, 1000); else { await R.frames(1, 1000); for (let k = 0; k <= lag; k++) { batch++; await between(); } }
    askedBefore = asked;
    R.reset('street#1');
    for (let k = 0; k < FRAMES; k += 30) {
      await R.frames(Math.min(30, FRAMES - k), 15);
      batch++;
      if (lockstep) await new Promise((resolve) => setTimeout(resolve, Math.floor(jitter() * 4)));
      else await between();
    }
    R.flush(); R.take();
    lock = R.lockstep;
    frames = R.takeTrace();
  } finally {
    window.__qaLockstep?.release();
  }
  layer.dispose();
  // Let the last builds run out before the next run starts (the queues are the module's own).
  for (let i = 0; i < 200 && (H.pendingBuilds() || realRaf.length || due.length); i++) {
    for (const [, resolve, gltf] of due.splice(0)) resolve(gltf);
    deliverReal(); await new Promise((resolve) => setImmediate(resolve));
  }
  const result = classifyTrace({ hz: FPS, source: `lockstep street ${lockstep ? `seed ${seed}` : `lag ${lag}`}`, frames });
  const tiers = new Set(frames.flatMap((fr) => fr.people.filter((p) => p.tier !== 'crowd').map((p) => p.tier)));
  return { trace: traceDigest(frames), digest: result.digest, counts: result.counts, errors: result.errors.length, review: result.review.length,
    lockstep: lock, built_during_run: asked - askedBefore, tiers: [...tiers].sort(), frames: frames.length,
    posed: frames.reduce((n, fr) => n + fr.people.filter((p) => p.pose).length, 0),
    clock: a.clockReads, drawn: frames.map((fr) => fr.people.length) };
}

const out = { frames: FRAMES, people: N };

// ---- 3 (first: the kit alone). Virtual clock, seeded chance, release.
{
  const before = { now: performance.now, date: Date.now, random: Math.random, raf: globalThis.requestAnimationFrame };
  L.hold({ fps: 30, seed: 'kit' });
  assert.notEqual(performance.now, before.now, 'held: performance.now is the virtual clock');
  L.frame(5);
  const a = performance.now(), b = performance.now();
  assert.equal(+(a - L.base).toFixed(6), +(5 * 1000 / 30).toFixed(6), 'frame 5 reads 5/30 s on the virtual clock');
  assert(b > a && b - a < 0.01, 'each read within a frame moves the clock on a hair, so a loop on the clock ends');
  const d0 = Date.now(); L.frame(6); assert(Math.abs(Date.now() - d0 - 1000 / 30) < 0.01, 'Date.now() moves with it');
  L.seed('x'); const s1 = [Math.random(), Math.random(), Math.random()];
  L.seed('x'); Math.random();
  L.seed('x'); const s2 = [Math.random(), Math.random(), Math.random()];
  assert.deepEqual(s2, s1, 'the seeded chance repeats after any earlier draws');
  L.seed('y'); assert.notEqual(Math.random(), s1[0], 'another label, other numbers');
  let ran = 0; requestAnimationFrame(() => ran++);
  assert.equal(ran, 0, 'a held animation frame waits for the recorder');
  assert.equal(L.deliver(), 1); assert.equal(ran, 1, 'and runs when delivered');
  let n = 0;
  const settled = await L.settle(() => (++n < 4 ? 'still busy' : null));
  assert(settled.ok && n >= 5, 'settle waits until busy() has been quiet twice running');
  const gaveUp = await L.settle(() => 'never done', { maxMs: 30 });
  assert(!gaveUp.ok && gaveUp.why === 'never done', 'and says what it gave up on');
  L.stats.unsettled = 0;
  L.release();
  assert.equal(performance.now, before.now, 'release: the page\'s own performance.now');
  assert.equal(Date.now, before.date, 'release: Date.now');
  assert.equal(Math.random, before.random, 'release: Math.random');
  assert.equal(globalThis.requestAnimationFrame, before.raf, 'release: requestAnimationFrame');
  console.log('ok  the lockstep kit: virtual clock, seeded chance, held animation frames, settle, release');
}

// ---- 1. Three lockstep runs, each with its own arrival jitter, slow clock and earlier draws.
const held = [];
for (const [seed, draws] of [[1, 3], [2, 17], [3, 0]]) held.push(await run({ lockstep: true, seed, draws }));
for (const [i, r] of held.entries()) {
  assert.equal(r.lockstep?.unsettled, 0, `lockstep run ${i + 1}: every frame settled (${r.lockstep?.why})`);
  assert.equal(r.lockstep?.frames, FRAMES, `lockstep run ${i + 1}: every frame held`);
  assert(r.posed > FRAMES, `lockstep run ${i + 1}: bones recorded (${r.posed} posed rows)`);
  assert(r.built_during_run > 0, `lockstep run ${i + 1}: levels asked for during the run (${r.built_during_run})`);
}
assert(held[0].tiers.length >= 3, `the walk crosses level bands: ${held[0].tiers.join(', ')}`);
assert.equal(held[0].clock.length, FRAMES + 1);
assert.deepEqual(held[1].clock, held[0].clock, 'the virtual clock reads the same at every frame of every run');
assert.deepEqual(held[2].clock, held[0].clock);
for (const r of held.slice(1)) {
  assert.deepEqual(r.drawn, held[0].drawn, 'the same figures drawn at every frame');
  assert.equal(r.trace, held[0].trace, `the same trace, frame for frame (${r.trace} vs ${held[0].trace})`);
  assert.equal(r.digest, held[0].digest, 'the same classifier digest');
  assert.deepEqual(r.counts, held[0].counts, 'the same counts');
}
const line = (c) => Object.entries(c).filter(([, v]) => v).map(([k, v]) => `${k} ${v}`).join(', ') || 'none';
console.log(`ok  3 lockstep runs, ${FRAMES} frames, ${N} people, levels ${held[0].tiers.join('/')}, ${held[0].built_during_run} levels built mid-run: trace ${held[0].trace}, digest ${held[0].digest} each time (errors ${line(held[0].counts.errors)}; review ${line(held[0].counts.review)})`);
out.lockstep = held.map(({ clock, drawn, ...r }) => r);

// ---- 2. Free-running, as the recorder ran before: bodies landing between its calls, or two calls later.
const free = [await run({ lockstep: false, lag: 0 }), await run({ lockstep: false, lag: 2 })];
assert.notEqual(free[0].trace, free[1].trace, 'free-running, when a body lands changes the trace');
assert(free.some((r) => r.trace !== held[0].trace), 'and a free-running run is not the held one');
console.log(`ok  free-running, bodies in after the call that asked for them or two calls later: traces ${free[0].trace} and ${free[1].trace} differ (digests ${free[0].digest}, ${free[1].digest}; pose errors ${free[0].counts.errors.pose}, ${free[1].counts.errors.pose})`);
out.free = free.map(({ clock, drawn, ...r }) => r);
// Not asserted (it is the machine's): the free-running recorder run again as it was, three times.
const again = [free[0].trace];
for (let i = 0; i < 2; i++) again.push((await run({ lockstep: false, lag: 0 })).trace);
console.log(`    free-running again, the same way three times: ${new Set(again).size} distinct of 3 (${again.join(', ')}); the lockstep's: 1`);
out.free_repeats = again;

if (JSON_OUT) await fs.writeFile(JSON_OUT, JSON.stringify(out, null, 1));
console.log('PASS people motion lockstep');
