// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4325 (H40). People's frame work on a busy street, in Node, without a browser.
 *
 *   node --expose-gc tools/test_human_stalls.mjs [--base <git-ref>] [--json <file>]
 *
 * Runs the real humans.js layer (real HumanActor, gait, life, arms, face, skirt and hair over the
 * exported GLBs, geometry only) on a synthetic street of 40 people, walking and standing at every
 * distance band, with the eye walking down it, and checks:
 *
 *   1. Measuring is free of side effects: the same street with the per-pass clock on
 *      (layer.measure) poses every bone, morph and visible figure exactly as with it off (a
 *      digest of every drawn figure's bones and morph weights, and the visible ids, every frame).
 *   2. The same number of posed updates per figure (near-pose frequency) and the same visible ids.
 *   3. The steady-state update allocates little: bytes a frame, measured with no GC in between,
 *      held under a ceiling well below what dev allocated before T-4325 (see --base).
 *   4. The build turns (takeSteps) under a deterministic clock: once a step of each phase has been
 *      seen, no turn runs past its budget, and every job finishes in the same nearest-first order
 *      with the same result.
 *   5. It prints the per-pass report (skeleton, variation, cloth, expression, preparation, other)
 *      and the build turns, from this machine's clock.
 *   6. T-4455: building a figure leaves its shared parse as every figure finds it. Two runs on ONE
 *      set of parsed GLTFs give the same per-frame digest as runs on fresh parses, and as a run
 *      in which every figure is built from a parse nothing was built from before. (Before T-4455
 *      the third figure of a parse fitted its eye pivots to globes the second had moved in the
 *      shared geometry, so runs on a used parse diverged from frame 1.)
 *   7. T-4325 leftover: the build's long steps are cut into steps of their own. A body's height
 *      (human-height.js boxSteps, a slice of skinned vertices a step) is Box3.setFromObject's to
 *      the bit, with the same boxes left on its meshes, however it is sliced; every built body's
 *      height, hair cards and their room (human-hair-room.js, in steps) fold into a build digest
 *      that is the same with the clock on and off, on every kind of parse, and against --base;
 *      and after warmup (each parse's first figure readies its source) no build step reaches
 *      STEP_CEILING_MS on this machine.
 *
 * `--base <ref>` loads renderers/web/js from that git revision too (e.g. origin/dev before this
 * change), runs the same street on it, and requires the same digest: the pooled path poses as the
 * old one did. CI runs without it (the base is the branch itself once merged). The base runs with
 * every figure built from an untouched parse (`each`), so a base that wrote into its shared parse
 * (before T-4455) is compared as each of its figures would be built alone; the base's own street
 * on shared parses is run too, and every figure that differs is named with what differs.
 *
 * Timings here are Node's on whatever machine runs it: evidence of where the time goes, never a
 * hardware frame rate. The ticket's 3 ms p95 and its flame graphs need the reference machine.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { execFileSync, spawnSync } from 'node:child_process';
import { registerHooks } from 'node:module';
import { PerformanceObserver } from 'node:perf_hooks';
import v8 from 'node:v8';
import { fileURLToPath } from 'node:url';
import { geometryOnly, gltfLoader } from './horse_walk_v2.mjs';

// The allocation reading needs gc() and a young generation big enough for a run with no GC.
if (typeof globalThis.gc !== 'function') {
  const r = spawnSync(process.execPath, ['--expose-gc', '--min-semi-space-size=128', '--max-semi-space-size=128', fileURLToPath(import.meta.url), ...process.argv.slice(2)], { stdio: 'inherit' });
  process.exit(r.status ?? 1);
}

const argv = process.argv.slice(2);
const arg = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : null; };
const BASE = arg('base'), JSON_OUT = arg('json');
const root = new URL('../', import.meta.url);
const web = new URL('renderers/web/', root);
const js = new URL('js/', web);
const three = new URL('vendor/three-0.185.1/', web);
const repoPath = (url) => execFileSync('git', ['ls-files', '--full-name', fileURLToPath(url)], { cwd: fileURLToPath(root), encoding: 'utf8' }).trim();
const baseSources = new Map();
const hooks = registerHooks({
  resolve(spec, ctx, next) {
    if (spec === 'three') return { url: new URL('three.module.js', three).href, shortCircuit: true };
    if (spec.startsWith('three/addons/')) return { url: new URL(spec.slice(6), three).href, shortCircuit: true };
    // A module of the base revision imports the base revision's neighbours.
    if (ctx.parentURL?.endsWith('?base') && (spec.startsWith('./') || spec.startsWith('../'))) {
      const url = new URL(spec, ctx.parentURL.slice(0, -5));
      if (url.href.startsWith(js.href) && url.pathname.endsWith('.js')) return { url: `${url.href}?base`, shortCircuit: true };
    }
    return next(spec, ctx);
  },
  load(url, ctx, next) {
    if (!url.endsWith('?base')) return next(url, ctx);
    const file = new URL(url.slice(0, -5));
    if (!baseSources.has(url)) {
      const rel = repoPath(file) || fileURLToPath(file).slice(fileURLToPath(new URL('../../', root)).length);
      let source;
      try { source = execFileSync('git', ['show', `${BASE}:${rel}`], { cwd: fileURLToPath(root), encoding: 'utf8', maxBuffer: 64 << 20 }); }
      catch { source = null; }
      baseSources.set(url, source);
    }
    const source = baseSources.get(url);
    return source == null ? next(url.slice(0, -5), ctx) : { format: 'module', source, shortCircuit: true };
  },
});
const THREE = await import(new URL('three.module.js', three));
const current = await import(new URL('humans.js', js));
const height = await import(new URL('human-height.js', js));
const { clone: cloneSkinned } = await import(new URL('addons/utils/SkeletonUtils.js', three));
const base = BASE ? await import(new URL('humans.js', js).href + '?base') : null;
hooks.deregister();

const loader = await gltfLoader();
const folder = new URL('assets/humans/web/', root);
// Two dressed women (skirts), two men and a child: every pose layer, the skirt included.
const ASSETS = ['reynolds_mary_1904_maid', 'glessner_john_j_1904', 'ryan_kate_1904_cook', 'nelson_charles_1904_coachman', 'child_boy_1904'];
// Each run parses its own copies: a build may fit shared pieces of its source in place.
const bytes = new Map();
for (const id of ASSETS) for (const lod of [0, 1, 2, 3]) bytes.set(`${id}:${lod}`, geometryOnly(await fs.readFile(new URL(`${id}.lod${lod}.glb`, folder))));
async function parseAll() {
  const out = new Map();
  for (const [key, b] of bytes) out.set(key, await loader.parseAsync(b.slice(0), ''));
  return out;
}
// `each`: every acquire is a parse of its own, so no figure is built from a parse another used.
const EACH = { get: (key) => loader.parseAsync(bytes.get(key).slice(0), '') };

// Frames are delivered by hand: a rAF callback runs when the test says, so runs repeat exactly.
const rafs = [];
globalThis.requestAnimationFrame = (fn) => { rafs.push(fn); return rafs.length; };
const drain = () => new Promise((resolve) => setImmediate(resolve));
async function settle(H) {
  for (let i = 0; i < 20000; i++) {
    await drain();
    if (rafs.length) { const fns = rafs.splice(0); for (const fn of fns) fn(); continue; }
    if (!H.pendingBuilds()) { await drain(); if (!rafs.length && !H.pendingBuilds()) return; }
  }
  throw Error('builds never settled');
}

const N = 40, FRAMES = +(process.env.FRAMES ?? 90), HOT = 180, DT = 1 / 60;
function street(H, gltfs) {
  const assets = { async acquire(id, lod) { return gltfs.get(`${id}:${lod}`); }, release() {}, async variation() { return { persons: {} }; }, dispose() {} };
  const layer = H.createHumanLayer({ assets, tier: 'full' });
  for (let i = 0; i < N; i++) {
    const e = -48 + i * 2.4, n = i % 2 ? 2.5 + (i % 5) * 0.3 : -2.5 - (i % 3) * 0.4, walking = i % 3 !== 0;
    layer.add({ id: `hi_street_${i}`, person_id: null, scene: '1904', appearance: { asset_id: ASSETS[i % ASSETS.length] },
      placement: { local_e: e, local_n: n, heading_deg: walking ? (i % 4 < 2 ? 90 : 270) : (i * 47) % 360 },
      animation: { clip: walking ? 'walk' : 'idle', loop: true, phase: (i * 0.37) % 1 },
      behaviour: { state: walking ? 'walking' : 'standing', route: walking ? [{ local_e: e + (i % 4 < 2 ? 30 : -30), local_n: n }, { local_e: e, local_n: n + 0.5 }] : undefined },
      display: 'shown', interaction: { selectable: true, opens: 'none', radius_m: 2 } });
  }
  return layer;
}
// T-4325: a camera of no kind of its own sees everyone, so everyone in reach is posed as in the picture
// (humans.js createUnseen; tools/test_people_fort_skeleton.mjs measures a real one).
const camera = new THREE.Camera();
const eyeAt = (f) => camera.position.set(-6 + f * DT * 0.9, 1.6, -0.3);

// Every drawn figure's bones and morph weights, and which are drawn, folded into one hash.
const f64 = new Float64Array(1), u32 = new Uint32Array(f64.buffer);
function digestFrame(layer, h, parts = null) {
  const mix = (x) => { f64[0] = x; h = Math.imul(h ^ u32[0], 16777619) >>> 0; h = Math.imul(h ^ u32[1], 16777619) >>> 0; };
  for (const a of layer.actors) {
    if (!a.root.visible || !a.body) continue;
    for (const ch of a.id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    mix(a.lod);
    a.body.scene.traverse((o) => {
      if (o.isBone) { const q = o.quaternion, p = o.position; mix(q.x); mix(q.y); mix(q.z); mix(q.w); mix(p.x); mix(p.y); mix(p.z); }
    });
    for (const m of a.body.faces) for (const w of m.morphTargetInfluences ?? []) mix(w);
    // T-4455: the same, a figure and a part at a time (eye bones, other bones, morphs), to name
    // what differs between two runs. Not part of `h`.
    if (parts) {
      const k = [2166136261, 2166136261, 2166136261], put = (i, x) => { f64[0] = x; k[i] = Math.imul(k[i] ^ u32[0], 16777619) >>> 0; k[i] = Math.imul(k[i] ^ u32[1], 16777619) >>> 0; };
      a.body.scene.traverse((o) => {
        if (!o.isBone) return;
        const i = /^eye_[lr]$/.test(o.name) ? 0 : 1, q = o.quaternion, p = o.position;
        put(i, q.x); put(i, q.y); put(i, q.z); put(i, q.w); put(i, p.x); put(i, p.y); put(i, p.z);
      });
      for (const m of a.body.faces) for (const w of m.morphTargetInfluences ?? []) put(2, w);
      parts.push(`${a.id}@${a.lod}:${k.map((x) => x.toString(16)).join('/')}`);
    }
  }
  return h;
}

// T-4325: what each body was built as, once, the first frame it is drawn: its figure's height,
// each skinned mesh's box (the height's side effect), and its hair cards with their room.
function digestBody(a, h) {
  const mix = (x) => { f64[0] = x; h = Math.imul(h ^ u32[0], 16777619) >>> 0; h = Math.imul(h ^ u32[1], 16777619) >>> 0; };
  mix(a.proxy.scale.y);
  a.body.scene.traverse((o) => {
    if (!o.isMesh) return;
    for (const ch of o.name) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    const b = o.boundingBox;
    if (b) { mix(b.min.x); mix(b.min.y); mix(b.min.z); mix(b.max.x); mix(b.max.y); mix(b.max.z); } else mix(o.geometry.boundingBox ? 1 : 0);
    if (!/^hair_cards/.test(o.name)) return;
    for (const name of ['position', 'chiHairFree']) for (const x of o.geometry.attributes[name]?.array ?? []) mix(x);
  });
  return h;
}

async function run(H, { measure = false, gltfs = null, quick = false } = {}) {
  const layer = street(H, gltfs ?? await parseAll());
  const timing = measure ? layer.measure() : null;
  // Load everyone in reach at once (one zero-time frame), then frames with every build settled
  // between them, so where builds end never depends on this machine's speed.
  eyeAt(0); layer.update(0, camera); await settle(H);
  let h = 2166136261;
  const visible = [], frames = [], parts = [], bodies = new Map(), seen = new WeakSet();
  const shapes = () => { for (const a of layer.actors) if (a.body && !seen.has(a.body)) { seen.add(a.body); if (!bodies.has(`${a.id}@${a.lod}`)) bodies.set(`${a.id}@${a.lod}`, digestBody(a, 2166136261).toString(16)); } };
  shapes();
  for (let f = 1; f <= FRAMES; f++) {
    eyeAt(f); layer.update(DT, camera); await settle(H);
    shapes();
    const p = [];
    frames.push(digestFrame(layer, 2166136261, p).toString(16));
    parts.push(p);
    h = digestFrame(layer, h);
    visible.push(layer.actors.filter((a) => a.root.visible).map((a) => a.id).join(','));
  }
  const animated = layer.actors.map((a) => a.counters.animated);
  const built = [...bodies].sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0)).map(([k, v]) => `${k}:${v}`);
  if (quick) { layer.dispose(); await settle(H); return { digest: h.toString(16), frames, parts, visible, animated, bodies: built }; }
  // The hot loop: steady state, nothing left to build, no awaits; allocation read around it.
  for (let f = 0; f < 30; f++) { eyeAt(FRAMES); layer.update(DT, camera); }
  await settle(H);
  // The loading frames' own report: the builds' variation and preparation steps, turn by turn.
  const loaded = timing ? timing.report() : null;
  timing?.reset();
  globalThis.gc(); globalThis.gc();
  // Small objects are made in the young generation; between two scavenges its used size grows
  // by exactly what was allocated. Read it around chunks of ten frames and keep the chunks no
  // collection fell in (the GC entries carry their start on the same clock).
  const young = () => v8.getHeapSpaceStatistics().reduce((s, sp) => s + (/^new/.test(sp.space_name) ? sp.space_used_size : 0), 0);
  const gcAt = [];
  const watch = new PerformanceObserver((list) => { for (const e of list.getEntries()) gcAt.push([e.startTime, e.startTime + e.duration]); });
  watch.observe({ entryTypes: ['gc'] });
  const chunks = [];
  const t0 = performance.now();
  for (let f = 0; f < HOT; f += 10) {
    const c0 = performance.now(), y0 = young();
    for (let k = 0; k < 10; k++) layer.update(DT, camera);
    const y1 = young();
    chunks.push([c0, performance.now(), y1 - y0]);
  }
  const ms = performance.now() - t0;
  await drain(); await drain();
  watch.disconnect();
  const clean = chunks.filter(([a, b, d]) => d >= 0 && !gcAt.some(([g0, g1]) => g1 >= a && g0 <= b));
  const posedHot = layer.actors.reduce((s, a) => s + a.counters.animated, 0) - animated.reduce((s, x) => s + x, 0);
  const report = timing ? timing.report() : null;
  await settle(H);
  const drawn = layer.actors.filter((a) => a.root.visible).length, lods = layer.actors.map((a) => a.lod).join('');
  layer.dispose();
  return { digest: h.toString(16), frames, parts, visible, animated, drawn, lods, hot: { frames: HOT, ms_per_frame: ms / HOT, bytes_per_frame: clean.length ? clean.reduce((x, c) => x + c[2], 0) / (10 * clean.length) : null, clean_chunks: clean.length, gcs: gcAt.length, posed_per_frame: posedHot / HOT }, report, built: loaded, bodies: built };
}

// ---- 4. the build turns, on a clock the test advances (the page's own performance.now).
async function turns(H) {
  const layer = H.createHumanLayer({ assets: { dispose() {} } });
  const realNow = performance.now.bind(performance);
  let clock = 0;
  performance.now = () => clock;
  const order = [], results = [], spans = [];
  try {
    H.buildTurnStats?.(true);
    // Twelve shared bodies at fixed distances, eight steps each, each step as long as that step
    // of every body (0.4 to 2.6 ms: a body's parts cost what they cost), all under the budget.
    const STEPS = [0.4, 1.2, 2.6, 0.5, 1.4, 2.2, 0.7, 1.8];
    const cost = (j, k) => STEPS[k];
    const jobs = Array.from({ length: 12 }, (_, j) => layer.scheduleCrowdBody(() => 10 + ((j * 5) % 12), function* () {
      for (let k = 0; k < 8; k++) { clock += cost(j, k); yield; }
      return `body-${j}`;
    }).then((v) => { order.push(j); results.push(v); }));
    let guard = 0;
    while (order.length < jobs.length && guard++ < 1000) {
      await drain();
      const fns = rafs.splice(0);
      for (const fn of fns) { const t = clock; fn(); spans.push(clock - t); }
    }
    await Promise.all(jobs);
  } finally { performance.now = realNow; }
  layer.dispose();
  return { order, results, spans, stats: H.buildTurnStats?.() ?? null };
}

const out = { build: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: fileURLToPath(root), encoding: 'utf8' }).trim(), base: BASE, node: process.version, street: { people: N, frames: FRAMES, hot_frames: HOT } };

const off = await run(current);
const on = await run(current, { measure: true });
assert.equal(on.digest, off.digest, 'measuring the passes leaves every pose, morph and drawn figure as it was');
assert.deepEqual(on.visible, off.visible, 'the same figures drawn every frame with the clock on');
assert.deepEqual(on.animated, off.animated, 'the same posed updates per figure with the clock on');
assert.deepEqual(on.bodies, off.bodies, 'every body built (height, mesh boxes, hair cards and their room) the same with the clock on');
assert(off.bodies.length >= N, `every figure's body digested (${off.bodies.length})`);
assert(off.drawn >= 30, `a busy street: ${off.drawn} of ${N} drawn`);
assert(new Set(off.lods).size >= 3, `every near band in play (${off.lods})`);
console.log(`ok  ${N} people, ${FRAMES} frames: digest ${off.digest} the same with the per-pass clock on; ${off.drawn} drawn, LODs ${off.lods}`);
out.digest = off.digest;
out.hot = { off: off.hot, on: on.hot };
out.report = on.report;
out.built = on.built;

// 6. T-4455: the same street on one set of parses, twice, and with every figure on a parse of
// its own, poses every frame as on fresh parses.
const PARTS = ['eye bones', 'other bones', 'morphs'];
function explain(a, b) {
  // Per figure: the first frame it differs and which parts; a figure drawn in one run only too.
  const out = new Map();
  for (let f = 0; f < a.parts.length; f++) {
    const A = new Map(a.parts[f].map((x) => x.split(':'))), B = new Map(b.parts[f].map((x) => x.split(':')));
    for (const id of new Set([...A.keys(), ...B.keys()])) {
      const x = A.get(id)?.split('/'), y = B.get(id)?.split('/');
      const what = !x || !y ? ['drawn in one run only'] : PARTS.filter((_, i) => x[i] !== y[i]);
      if (!what.length) continue;
      const o = out.get(id) ?? { first: f + 1, frames: 0, what: new Set() };
      o.frames++; for (const w of what) o.what.add(w);
      out.set(id, o);
    }
  }
  return [...out].map(([id, o]) => ({ id, first_frame: o.first, frames: o.frames, what: [...o.what] }));
}
const firstDiff = (a, b) => { const i = a.frames.findIndex((x, k) => x !== b.frames[k]); return i < 0 ? null : i + 1; };
{
  const shared = await parseAll();
  const once = await run(current, { gltfs: shared, quick: true });
  const twice = await run(current, { gltfs: shared, quick: true });
  const each = await run(current, { gltfs: EACH, quick: true });
  for (const [name, x] of [['the first run on one set of parses', once], ['a second run on the same parses', twice], ['every figure on a parse of its own', each]]) {
    assert.equal(firstDiff(x, off), null, `${name} poses as on fresh parses: first different frame ${firstDiff(x, off)}; ${JSON.stringify(explain(off, x).slice(0, 6))}`);
    assert.deepEqual(x.visible, off.visible, `${name}: the same figures drawn every frame`);
    assert.deepEqual(x.bodies, off.bodies, `${name}: every body built the same (height, mesh boxes, hair cards and their room)`);
  }
  console.log(`ok  T-4455: ${FRAMES} per-frame digests the same on fresh parses, twice on one set of parses and with every figure on a parse of its own`);
  out.same_parse = { frames: FRAMES, fresh: off.frames.at(-1), shared_twice: twice.frames.at(-1), each: each.frames.at(-1) };
}

const r = on.report;
for (const pass of ['skeleton', 'cloth', 'expression', 'preparation', 'variation', 'other']) assert(pass in r.passes, `report names ${pass}`);
assert(r.passes.skeleton.total_ms > 0 && r.passes.expression.total_ms > 0 && r.passes.cloth.total_ms > 0, 'the posing passes are timed');
assert.equal(r.frames, HOT, 'one report row per hot frame');
console.log(`ok  per-pass ms a frame (Node, this machine; mean / p95): ` + Object.entries(r.passes).map(([k, v]) => `${k} ${v.mean_ms}${v.p95_ms != null ? ' / ' + v.p95_ms : ''}`).join(', ')
  + `; people update ${r.update_ms.mean} / ${r.update_ms.p95} ms, max ${r.update_ms.max}`);

const b = on.built;
assert(b.passes.variation.total_ms > 0 && b.passes.preparation.total_ms > 0 && b.turns.count > 0, 'the builds\' variation and preparation steps are timed');
console.log(`ok  loading (real clock, this machine): variation ${b.passes.variation.total_ms} ms, preparation ${b.passes.preparation.total_ms} ms in ${b.turns.steps} steps over ${b.turns.count} turns; longest step ${b.turns.step_max_ms} ms (${b.turns.step_max_phase}), longest turn ${b.turns.max_ms} ms, ${b.turns.over_stall} over ${b.turns.over_stall_ms} ms`);

// 7. T-4325 leftover: the long build steps cut up. The height measured in slices is
// Box3.setFromObject's, with the same boxes left behind, however finely it is sliced.
{
  const boxes = (scene) => { const out = []; scene.traverse((o) => { if (o.isMesh) out.push(o.boundingBox ? [...o.boundingBox.min, ...o.boundingBox.max] : !!o.geometry.boundingBox); }); return out; };
  let bodies = 0, slices = 0;
  for (const [key, b] of bytes) {
    const g = await loader.parseAsync(b.slice(0), '');
    const whole = cloneSkinned(g.scene);
    whole.updateMatrixWorld(true);
    const want = new THREE.Box3().setFromObject(whole);
    for (const slice of [1, 257, height.HEIGHT_SLICE, Infinity]) {
      const cut = cloneSkinned(g.scene);
      cut.updateMatrixWorld(true);
      const steps = height.boxSteps(cut, slice);
      let r = steps.next(), n = 0;
      while (!r.done) { r = steps.next(); n++; }
      for (const k of ['min', 'max']) for (const x of ['x', 'y', 'z']) assert(Object.is(r.value[k][x], want[k][x]), `${key} sliced by ${slice}: box ${k}.${x} ${r.value[k][x]} is Box3.setFromObject's ${want[k][x]}`);
      assert.deepEqual(boxes(cut), boxes(whole), `${key} sliced by ${slice}: the same boxes left on its meshes as Box3.setFromObject leaves`);
      slices += n;
    }
    // T-4325: the renderer first asks for a sphere on a posed, dressed figure.
    // Recompute it again after a movement. A cached bind pose, or the height
    // box's centre/radius, would change sorting and picking.
    const meshes = [];
    whole.traverse((m) => { if (m.isSkinnedMesh) meshes.push(m); });
    assert(meshes.length > 0);
    height.useFigureSpheres(whole);
    const original = THREE.SkinnedMesh.prototype.computeBoundingSphere;
    for (let pose = 0; pose < 2; pose++) {
      whole.position.set(1393.85, 0.2, 3253);
      whole.scale.set(1.1, 0.97, 1.03);
      whole.rotation.y = 0.7 * pose;
      whole.traverse((o) => { if (o.isBone) o.rotation.z += 0.013 * pose; });
      whole.updateMatrixWorld(true);
      for (const m of meshes) {
        assert.notEqual(m.computeBoundingSphere, original);
        if (m.morphTargetInfluences) m.morphTargetInfluences.fill(0.27 * pose);
        if (pose) m.bindMatrix.makeTranslation(0.02, 0.01, -0.03);
        m.boundingSphere = null;
        m.computeBoundingSphere();
        const got = [...m.boundingSphere.center, m.boundingSphere.radius];
        original.call(m);
        assert.deepEqual(got, [...m.boundingSphere.center, m.boundingSphere.radius], `${key}: pose ${pose} skinned sphere`);
      }
    }
    // A street resident's guard contains the walking volume, transformed
    // even for quantised meshes. Sorting remains at Three's centre, and
    // a camera turned away cannot suppress a different camera's draw.
    const street = cloneSkinned(g.scene);
    street.traverse(m => { if (m.isSkinnedMesh) m.frustumCulled = false; });
    height.useFigureSpheres(street, true);
    const observer = new THREE.PerspectiveCamera(65, 1, 0.1, 200);
    const sun = new THREE.OrthographicCamera(-50, 50, 50, -50, .1, 200);
    sun.position.set(0, 0, 70);
    const frustum = camera => {
      camera.updateMatrixWorld();
      return new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    };
    const eyeView = frustum(observer), sunView = frustum(sun);
    const placement = new THREE.Group();
    placement.add(street);
    placement.position.z = 30;
    placement.rotation.y = 1.4;
    placement.updateMatrixWorld(true);
    let guarded = 0;
    street.traverse(m => {
      if (!m.isSkinnedMesh || !m.frustumCulled) return;
      guarded++;
      m.boundingSphere = null;
      m.computeBoundingSphere();
      const firstDraw = m.boundingSphere.clone();
      original.call(m);
      const initial = m.boundingSphere.clone();
      m.computeBoundingSphere();
      assert.deepEqual(m.boundingSphere, firstDraw, key + ' first visit and recomputation agree');
      assert.deepEqual(m.boundingSphere.center, initial.center, key + ' keeps the sorting centre');
      assert(m.boundingSphere.radius >= initial.radius);
      const world = m.boundingSphere.clone().applyMatrix4(m.matrixWorld);
      assert(world.radius >= world.center.distanceTo(new THREE.Vector3(0, 1, 30)) + 3.49);
      assert(!eyeView.intersectsObject(m) && sunView.intersectsObject(m), key + ' offscreen resident still casts into the light');
    });
    assert(guarded > 0, key + ' has guarded street meshes');
    placement.position.z = -10;
    placement.rotation.y = -0.83;
    street.traverse(m => { if (m.isBone) m.rotation.x += .01; });
    placement.updateMatrixWorld(true);
    street.traverse(m => {
      if (m.isSkinnedMesh && m.frustumCulled) assert(eyeView.intersectsObject(m), key + ' turns into view');
    });
    const unusual = cloneSkinned(g.scene);
    unusual.traverse(m => { if (m.isSkinnedMesh) { m.frustumCulled = false; m.bindMode = THREE.DetachedBindMode; } });
    height.useFigureSpheres(unusual, true);
    unusual.traverse(m => { if (m.isSkinnedMesh) assert(!m.frustumCulled, key + ' detached skins stay live'); });
    const first = meshes[0], get = first.getVertexPosition;
    // T-4325. A byte attribute with a custom reader must keep using it.
    // Likewise changing the weight format after assembly cannot leave the
    // byte path in effect.
    const weights = first.geometry.attributes.skinWeight;
    const customWeights = weights.clone();
    let reads = 0;
    customWeights.getX = function (i) { reads++; return 0.5 * weights.getX(i); };
    const floats = new THREE.BufferAttribute(new Float32Array(weights.count * 4), 4);
    for (let i = 0; i < weights.count; i++) {
      floats.setXYZW(i, weights.getX(i), weights.getY(i), weights.getZ(i), weights.getW(i));
    }
    for (const format of [customWeights, floats]) {
      first.geometry.setAttribute('skinWeight', format);
      first.computeBoundingSphere();
      const got = first.boundingSphere.clone();
      original.call(first);
      assert.deepEqual(got, first.boundingSphere, key + ' preserves custom and floating-point weights');
    }
    assert.equal(reads, 2 * weights.count, key + ' both sphere paths read custom weights');
    first.geometry.setAttribute('skinWeight', weights);
    first.getVertexPosition = function (i, v) { return get.call(this, i, v).multiplyScalar(2); };
    const sphere = first.boundingSphere;
    first.computeBoundingSphere();
    assert.equal(first.boundingSphere, sphere, 'existing sphere updated in place');
    const changed = sphere.clone();
    original.call(first);
    assert.deepEqual(changed, sphere, 'honours a custom vertex method installed after assembly');
    first.computeBoundingSphere = () => {};
    const custom = first.computeBoundingSphere;
    height.useFigureSpheres(whole);
    assert.equal(first.computeBoundingSphere, custom, 'leave custom bounds alone');
    bodies++;
  }
  const phases = on.built.turns.phases, warm = Object.entries(phases).filter(([k]) => k !== 'source');
  const [worst, ms] = warm.reduce((w, [k, v]) => (v.max_ms > w[1] ? [k, v.max_ms] : w), ['', 0]);
  const STEP_CEILING_MS = 50;
  assert(ms < STEP_CEILING_MS, `after warmup no build step reaches ${STEP_CEILING_MS} ms on this machine: ${worst} took ${ms} ms`);
  console.log(`ok  T-4325: ${bodies} bodies' heights measured in slices (${slices} yields over 4 slice sizes) are Box3.setFromObject's to the bit; the longest step after warmup ${ms} ms (${worst}); the parse's first figure readies its source in steps up to ${phases.source?.max_ms ?? 0} ms`);
  out.steps = { warm_max_ms: ms, warm_max_phase: worst, source_max_ms: phases.source?.max_ms ?? null, phases };
}

// 3. Allocation in the steady state.
const allocated = off.hot.bytes_per_frame;
if (allocated == null) console.log(`note a GC fell inside every chunk of the hot loop (${off.hot.gcs}); allocation not read this run`);
else {
  const perPosed = allocated / Math.max(1, off.hot.posed_per_frame);
  console.log(`ok  steady state: ${Math.round(allocated)} bytes a frame (${Math.round(perPosed)} per posed figure, ${off.hot.posed_per_frame.toFixed(1)} posed a frame), ${off.hot.ms_per_frame.toFixed(2)} ms a frame`);
  // Dev before T-4325 measured about 82,000 bytes per posed figure on this street (Node 22); the
  // pooled path about 28,000. The ceiling holds the pooling without pinning V8's object sizes.
  assert(perPosed < 45000, `allocation per posed figure ${Math.round(perPosed)} B, ceiling 45,000`);
  out.bytes_per_posed = perPosed;
}

// 4. Build turns.
const t = await turns(current);
const expectedOrder = Array.from({ length: 12 }, (_, j) => j).sort((a, b) => (10 + ((a * 5) % 12)) - (10 + ((b * 5) % 12)) || a - b);
assert.deepEqual(t.results.slice().sort(), expectedOrder.map((j) => `body-${j}`).sort(), 'every shared body built, with its own result');
assert.deepEqual(t.order, expectedOrder, 'nearest first, as before');
const budget = current.BUILD_SLICE_MS / 2, longest = 2.6;
// The first body's turns learn its eight steps; from then on no turn may pass the budget.
let seen = 0, firstDone = 0;
for (const [i, s] of t.spans.entries()) { seen += s; if (seen >= 0.4 + 1.2 + 2.6 + 0.5 + 1.4 + 2.2 + 0.7 + 1.8 - 1e-9) { firstDone = i + 1; break; } }
const over = t.spans.slice(firstDone).filter((s) => s > budget + 1e-9);
assert.equal(over.length, 0, `no shared turn past its ${budget} ms budget once each step has been seen (over: ${over.map((s) => s.toFixed(2))})`);
assert(Math.max(...t.spans) < budget + longest + 1e-9, 'while it learns, no turn runs more than one step past its budget');
console.log(`ok  build turns: ${t.spans.length} turns of at most ${Math.max(...t.spans).toFixed(2)} ms (budget ${budget} ms), none over after the first; nearest-first order kept`);
out.turns = { current: { turns: t.spans.length, max_ms: Math.max(...t.spans), over_budget: t.spans.filter((s) => s > budget + 1e-9).length } };

if (base) {
  // The base with every figure on an untouched parse: what each of its figures is when built alone.
  const alone = await run(base, { gltfs: EACH, quick: true });
  assert.equal(firstDiff(off, alone), null, `every figure poses as ${BASE}'s built from an untouched parse: first different frame ${firstDiff(off, alone)}; ${JSON.stringify(explain(alone, off).slice(0, 6))}`);
  assert.deepEqual(off.visible, alone.visible, `the same figures drawn every frame as ${BASE}`);
  assert.deepEqual(off.bodies, alone.bodies, `every body built as ${BASE}'s (height, mesh boxes, hair cards and their room)`);
  console.log(`ok  ${BASE} with every figure on an untouched parse: the same ${FRAMES} per-frame digests`);
  const old = await run(base);
  const moved = explain(old, off);
  out.base_shared = { digest: old.digest, differs: moved };
  if (old.digest !== off.digest) {
    console.log(`note ${BASE} on its own shared parses differs from this branch in ${moved.length} of ${N} figures (first frame ${firstDiff(old, off)}): `
      + moved.map((m) => `${m.id} [${m.what.join(', ')}] from frame ${m.first_frame}`).join('; '));
    // Only what a used parse changed may differ: the eye bones of figures built after another of
    // their parse moved its shared eyes (T-4455). Anything else is a real change of pose.
    assert(moved.every((m) => m.what.every((w) => w === 'eye bones')), `only eye bones differ from ${BASE}'s shared run`);
  }
  assert.deepEqual(off.visible, old.visible, `the same figures drawn every frame as ${BASE}`);
  assert.deepEqual(off.animated, old.animated, `the same posed updates per figure as ${BASE}`);
  const tb = await turns(base);
  assert.deepEqual(tb.results.slice().sort(), t.results.slice().sort());
  out.hot.base = old.hot;
  out.turns.base = { turns: tb.spans.length, max_ms: Math.max(...tb.spans), over_budget: tb.spans.filter((s) => s > budget + 1e-9).length };
  const ob = old.hot.bytes_per_frame;
  console.log(`ok  ${BASE} on its own shared parses: digest ${old.digest}${old.digest === off.digest ? ' (the same)' : ' (eye bones only, above)'}; it allocated ${ob == null ? '(GC in window)' : Math.round(ob) + ' bytes a frame (' + Math.round(ob / Math.max(1, old.hot.posed_per_frame)) + ' per posed figure)'}, ${old.hot.ms_per_frame.toFixed(2)} ms a frame;`
    + ` its turns: ${tb.spans.length}, longest ${Math.max(...tb.spans).toFixed(2)} ms, ${out.turns.base.over_budget} over budget`);
}
if (JSON_OUT) await fs.writeFile(JSON_OUT, JSON.stringify(out, null, 1));
console.log('human stalls: OK');
