// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4293 (People H07, the 1871 half). The Mac check of 2026-12-24 found Prairie (1904) ready and
 * 1871 not: on the dev site, after the fire at Clark and Washington, seconds 20 to 40 averaged 0.3
 * whole street walkers inside 20 m at the requested detail against 14.3 still drawn as the crowd's
 * coarse bodies, with 83 builds cancelled and 25 still queued. This is that corner in Node.
 *
 *   node tools/test_walkers_ready_1871.mjs [--quick] [--base <git-ref>] [--build <k>] [--source <k>]
 *        [--json <file>] [--seconds]
 *
 * The real layers: the street crowd (crowd.js) with the fire's source (fire-crowd.js), its walkers
 * made whole figures near the visitor (crowd-walkers.js) by the real people layer (humans.js
 * HumanActor, its build queue and its steps over the exported GLBs, geometry only). Clark Street
 * north and south, Washington Street east and west, 80 ft roadways and 16 ft walks crossing at the
 * eye. Two times:
 *
 *   after the fire   the burnt district on the Wednesday morning (10:00, the roam's start), its
 *                    clock held as the roam opens, the crowd in its after mode (after-fire.js
 *                    afterDensity and AFTER_CROWD, as main.js wires it): sightseers, errands, laden;
 *   fire night       the Monday at 1:30, the front coming up Clark Street, the fire's clock running
 *                    a minute a second (fire-clock.js DEFAULT_RATE): the dense crowd fleeing laden,
 *                    running, and sightseers going the other way.
 *
 * The eye stands in the crossing looking up Clark Street, turns to look along Washington Street
 * and back, then walks east along Washington and back. Each frame, on the same clock, every street
 * walker inside 20 m of the eye is read as a whole figure at the level its distance asks
 * (humans.js chooseHumanLod) or finer, a whole figure at a coarser level, or still the crowd's
 * coarse body (waiting for the figure it was handed to, or not handed to one); and the same for
 * those in view (within 50 degrees of where the eye looks, or within 6 m). Also: the stand-in
 * seconds inside 10 m in view (a walker there drawn only as the crowd's body), the build queue's
 * depth, the builds let go (cancelled before their first step, preempted under way), the sources
 * worked and let go, and the geometry the walkers' figures hold (their own cloned levels, drawn
 * and parked, and the sources held), peak and mean.
 *
 * THE CLOCK IS A MODEL, NOT A DEVICE'S (tools/test_people_approach.mjs's): 60 Hz frames delivered
 * by hand, a build step costs a fixed time by level on the queue's own clock, and a level's source
 * becomes ready a fixed number of frames after the store starts on it, one at a time, the lowest
 * rank first, held while anyone holds it and let go after the last (humans.js createHumanAssets).
 * The 1871 corner's model device is slower than Prairie's walk: build steps 8x and sources 4x
 * tools/test_people_approach.mjs's (--build, --source to change them). At those costs the queue
 * backs up as the Mac's did (tens of builds cancelled, 20 or more waiting at its worst); at
 * Prairie's costs this corner is ready either way. No renderer: no shader warmup, no texture
 * upload, no network.
 *
 * Gated (the default costs): after the first 5 s, the share of walker-seconds inside 20 m in view
 * at the requested detail, and the stand-in seconds inside 10 m in view, in both times. With
 * `--base <ref>` the same corner on that revision's renderers/web/js (the before) runs too, and
 * the after must hold at least the before's readiness in view. `--quick` shortens both times
 * (the gate's run).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import { geometryOnly, gltfLoader } from './horse_walk_v2.mjs';

const argv = process.argv.slice(2);
const arg = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : null; };
const BASE = arg('base'), JSON_OUT = arg('json'), QUICK = argv.includes('--quick'), SECONDS_OUT = argv.includes('--seconds');
const BUILD_K = Number(arg('build') ?? 8), SOURCE_K = Number(arg('source') ?? 4);
const GATED = BUILD_K === 8 && SOURCE_K === 4;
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
async function modules(suffix = '') {
  const at = (f) => new URL(f, js).href + suffix;
  return { H: await import(at('humans.js')), C: await import(at('crowd.js')), F: await import(at('fire-crowd.js')), A: await import(at('after-fire.js')), M: await import(at('fire-map.js')) };
}
const current = await modules();
const base = BASE ? await modules('?base') : null;
hooks.deregister();

// ---- The model clock.
const HZ = 60, DT = 1 / HZ;
/** A build step's cost on the queue's clock, ms, by level (tools/test_people_approach.mjs's, times BUILD_K). */
const BUILD_STEP_MS = [3, 2, 1, 0.5].map((ms) => ms * BUILD_K);
/** Seconds from the store starting on a level's source to its being ready (fetch, parse, cloth). */
const SOURCE_S = [0.6, 0.3, 0.1, 0.05].map((s) => s * SOURCE_K);
const SOURCE_FRAMES = SOURCE_S.map((s) => Math.max(1, Math.round(s * HZ)));
let clock = 0;
const realNow = performance.now.bind(performance);

// The town's people whose dresses the crowd wears (fire-crowd.js `people`): exported sources.
const DRESSES = ['mahoney_patrick_1835', 'peck_philip_1835', 'bardwell_otis_1835', 'flynn_mary_1835_dress_study', 'reynolds_mary_1904_maid',
  'nelson_charles_1904_coachman', 'ryan_kate_1904_cook', 'teen_boy_1904', 'child_girl_1904', 'anonymous_working_driver_1904'];
const PEOPLE = DRESSES.map((asset_id, i) => ({ person: `townsperson_${i}`, asset_id }));
const loader = await gltfLoader();
const folder = new URL('assets/humans/web/', root);
const bytes = new Map();
for (const id of DRESSES) for (const lod of [0, 1, 2, 3]) bytes.set(`${id}:${lod}`, geometryOnly(await fs.readFile(new URL(`${id}.lod${lod}.glb`, folder))));
async function parseAll() {
  const out = new Map();
  for (const [key, b] of bytes) out.set(key, await loader.parseAsync(b.slice(0), ''));
  return out;
}
/** Bytes of the geometry under `scene` not in `skip`, each geometry once. */
function geometryBytes(scene, skip = null) {
  const seen = new Set();
  let n = 0;
  scene?.traverse?.((o) => {
    const g = o.geometry;
    if (!g || seen.has(g) || skip?.has(g)) return;
    seen.add(g);
    n += g.index?.array?.byteLength ?? 0;
    for (const a of Object.values(g.attributes ?? {})) n += a.array?.byteLength ?? 0;
    for (const list of Object.values(g.morphAttributes ?? {})) for (const a of list) n += a.array?.byteLength ?? 0;
  });
  return n;
}

/**
 * The asset store, modelled on humans.js createHumanAssets: a level's source is fetched, parsed
 * and worked as cloth one at a time, the lowest-ranked request first (a source nobody ranks, by
 * its level's own distance), SOURCE_FRAMES[lod] frames each; held while anyone holds it (acquire
 * and release counted), and let go, to be worked again from the start when next asked for, once
 * the last holder releases it.
 */
function modelStore(gltfs) {
  const entries = new Map();
  let working = null;
  return {
    stats: { worked: 0, dropped: 0 },
    acquire(id, lod, rank = null) {
      const key = `${id}:${lod}`;
      let e = entries.get(key);
      if (!e) { e = { key, lod, refs: 0, ready: false, ranks: [], resolves: [] }; entries.set(key, e); }
      e.refs++;
      if (e.ready) return Promise.resolve(gltfs.get(key));
      if (rank != null) e.ranks.push(typeof rank === 'function' ? rank : () => rank);
      return new Promise((resolve) => e.resolves.push(resolve));
    },
    ready(id, lod) { return entries.get(`${id}:${lod}`)?.ready === true; },
    release(id, lod) {
      const key = `${id}:${lod}`, e = entries.get(key);
      if (!e || --e.refs > 0) return;
      entries.delete(key);
      if (e.ready) this.stats.dropped++;
    },
    /** Keys of the sources held and worked now. */
    held() { return [...entries.values()].filter((e) => e.ready).map((e) => e.key); },
    async variation() { return { persons: {} }; },
    dispose() {},
    frame() {
      if (working && --working.left <= 0) {
        working.ready = true; working.ranks = []; this.stats.worked++;
        for (const r of working.resolves.splice(0)) r(gltfs.get(working.key));
        working = null;
      }
      if (working) return;
      let best = null, bestRank = Infinity;
      for (const e of entries.values()) {
        if (e.ready) continue;
        let r = [0, 8, 20, 45][e.lod];
        if (e.ranks.length) { r = Infinity; for (const f of e.ranks) { const v = f(); if (Number.isFinite(v) && v < r) r = v; } }
        if (best == null || r < bestRank) { best = e; bestRank = r; }
      }
      if (best) { working = best; working.left = SOURCE_FRAMES[best.lod]; }
    },
  };
}

const rafs = [];
globalThis.requestAnimationFrame = (fn) => { rafs.push(fn); return rafs.length; };
const drain = () => new Promise((resolve) => setImmediate(resolve));

// ---- The corner: Clark Street (north-south) and Washington Street (east-west), crossing at the origin.
const STREETS = [
  { street_id: 'clark', name: 'Clark Street', a: [0, -260], b: [0, 0], width_m: 24.4, walk_m: 4.9 },
  { street_id: 'clark', name: 'Clark Street', a: [0, 0], b: [0, 260], width_m: 24.4, walk_m: 4.9 },
  { street_id: 'washington', name: 'Washington Street', a: [-260, 0], b: [0, 0], width_m: 24.4, walk_m: 4.9 },
  { street_id: 'washington', name: 'Washington Street', a: [0, 0], b: [260, 0], width_m: 24.4, walk_m: 4.9 },
];
/** Where the eye stands: in the crossing, a step south-west of its middle. */
const EYE = { e: -3, n: -3 };
const NEAR_M = 20, CLOSE_M = 10, SETTLE_S = 5;

/** The two times. `minute(t)` the fire's clock t seconds in; `catchAt` the minute a place burns. */
function scenarios(m) {
  const wednesday = m.M.minutesOf('1871-10-11T10:00'), monday = m.M.minutesOf('1871-10-09T01:30');
  return [
    // Every place here burned on the Monday morning; Wednesday 10:00, the clock held.
    { name: 'after the fire', seconds: QUICK ? 40 : 60, minute: () => wednesday, catchAt: () => monday - 60, after: true },
    // The front coming up Clark Street from the south at about 15 m a fire minute; a minute a second.
    { name: 'fire night', seconds: QUICK ? 30 : 40, minute: (t) => monday - 30 + t, catchAt: (e, n) => monday + (n + 260) / 15 - 17, after: false },
  ];
}

/** The eye at t of `seconds`: looks up Clark, turns along Washington and back, walks east 40 m and back. */
function eyeAt(t, seconds) {
  const k = t / seconds;
  let e = EYE.e, yaw = 0;   // yaw 0 faces north
  if (k < 0.35) yaw = 0;
  else if (k < 0.5) yaw = ((k - 0.35) / 0.15) * (Math.PI / 2);
  else if (k < 0.6) yaw = Math.PI / 2 - ((k - 0.5) / 0.1) * (Math.PI / 2);
  else if (k < 0.8) { yaw = Math.PI / 2; e = EYE.e + ((k - 0.6) / 0.2) * 40; }
  else { yaw = -Math.PI / 2; e = EYE.e + 40 - ((k - 0.8) / 0.2) * 40; }
  return { e, n: EYE.n, yaw };
}
const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 2000);
function place({ e, n, yaw }) {
  camera.position.set(e, 1.6, -n);
  camera.lookAt(e + Math.sin(yaw) * 10, 1.6, -n - Math.cos(yaw) * 10);
  camera.updateMatrixWorld(true);
}

async function corner(m, sc, { tier = 'full' } = {}) {
  const { H, C, F, A } = m;
  const gltfs = await parseAll();
  const sourceGeoms = new Set();
  const sourceBytes = new Map();
  for (const [key, g] of gltfs) { g.scene.traverse((o) => { if (o.geometry) sourceGeoms.add(o.geometry); }); sourceBytes.set(key, geometryBytes(g.scene)); }
  const store = modelStore(gltfs);
  const humans = H.createHumanLayer({ assets: store, tier });
  // The walkers' figures, as crowd-walkers.js makes them (humans.createActor), seen here.
  const made = [];
  const createActor = humans.createActor.bind(humans);
  humans.createActor = (instance, o) => { const a = createActor(instance, o); made.push(a); return a; };
  const problems = [];
  const days = { outdoors: () => [], get when() { return { date: '1871-10-11', hour: 10 }; }, get handedBack() { return 0; } };
  const crowd = C.createCrowd({ humans, days, tier, scene: '1871', run: true, problems, assetIds: DRESSES });
  let t = 0;
  const afterCrowd = sc.after ? { density: (burnt, mm) => A.afterDensity(burnt, mm), kinds: A.AFTER_CROWD.kinds } : null;
  const source = F.createFireCrowd({ streets: STREETS, catchAt: sc.catchAt, minute: () => sc.minute(t), people: PEOPLE, tier: () => tier, after: () => afterCrowd });
  crowd.addSource({ outdoors: (v, within, limit) => source.outdoors(v, within, limit) });
  // Each build step costs its level's time on the queue's clock (a step yielding a number, that share).
  const proto = H.HumanActor.prototype, original = proto.buildSteps;
  proto.buildSteps = function* (gltf, lod, variation) {
    const it = original.call(this, gltf, lod, variation);
    for (;;) {
      const r = it.next(), share = !r.done && typeof r.value === 'number' ? r.value : 1;
      clock += (BUILD_STEP_MS[lod] ?? 1) * share;
      if (r.done) return r.value; yield;
    }
  };
  performance.now = () => clock;
  H.buildTurnStats?.(true);
  const r = { near: 0, ready: 0, whole: 0, coarse: 0, waiting: 0, nearV: 0, readyV: 0, standIn: 0, depth: [], held: [], bySecond: [] };
  const fwd = new THREE.Vector3(), cosView = Math.cos((50 * Math.PI) / 180);
  let sec = null;
  try {
    for (; t < sc.seconds; t += DT) {
      const at = eyeAt(t, sc.seconds);
      place(at);
      humans.update(DT, camera);
      crowd.update(DT, camera, { e: at.e, n: at.n });
      store.frame();
      await drain(); await drain();
      clock += 1000 * DT;
      for (const fn of rafs.splice(0)) fn();
      await drain(); await drain();
      // The reading: who inside 20 m of the eye is drawn how.
      camera.getWorldDirection(fwd);
      const inView = (e, n, d) => d < 6 || ((e - at.e) * fwd.x + (at.n - n) * fwd.z) / Math.max(1e-6, Math.hypot(e - at.e, n - at.n)) > cosView;
      let near = 0, ready = 0, whole = 0, coarse = 0, waiting = 0, nearV = 0, readyV = 0, standIn = 0, own = 0;
      for (const a of made) {
        if (a.disposed) continue;
        if (a.body) own += geometryBytes(a.body.scene, sourceGeoms);
        for (const b of a.parked?.values?.() ?? []) own += geometryBytes(b.scene, sourceGeoms);
        if (!a.body || a.root.visible === false || a.indoors) continue;
        const d = Math.hypot(a.e - at.e, a.n - at.n);
        if (!(d < NEAR_M)) continue;
        const ok = a.lod >= 0 && a.lod <= H.chooseHumanLod(a.distance, a.tier, -1, a.instance.lod);
        near++; whole++; if (ok) ready++;
        if (inView(a.e, a.n, d)) { nearV++; if (ok) readyV++; }
      }
      for (const p of crowd.sample(600)) {
        if (!p.key.startsWith('fire:') || !(p.d < NEAR_M) || p.wm + p.wf < 0.5 || (p.fade ?? 1) < 1) continue;
        near++; coarse++;
        if (p.walker === 'waiting') waiting++;
        if (inView(p.e, p.n, p.d)) { nearV++; if (p.d < CLOSE_M) standIn += DT; }
      }
      const held = own + store.held().reduce((n, k) => n + (sourceBytes.get(k) ?? 0), 0);
      if (t >= SETTLE_S) {
        r.near += near * DT; r.ready += ready * DT; r.whole += whole * DT; r.coarse += coarse * DT; r.waiting += waiting * DT;
        r.nearV += nearV * DT; r.readyV += readyV * DT; r.standIn += standIn;
      }
      r.depth.push(H.pendingBuilds());
      r.held.push(held);
      const s = Math.floor(t);
      if (s !== sec) { sec = s; r.bySecond.push({ s, near, ready, whole, coarse, waiting, nearV, readyV, queue: H.pendingBuilds(), walkers: crowd.census().walkersNow }); }
    }
  } finally {
    proto.buildSteps = original;
    performance.now = realNow;
  }
  const stats = H.buildTurnStats?.() ?? {};
  const span = sc.seconds - SETTLE_S, depth = r.depth.slice().sort((a, b) => a - b), MB = 1048576;
  const out = {
    scenario: sc.name, tier, seconds: sc.seconds,
    walkers_20m: +(r.near / span).toFixed(2), requested_20m: +(r.ready / span).toFixed(2), whole_20m: +(r.whole / span).toFixed(2),
    coarse_20m: +(r.coarse / span).toFixed(2), waiting_20m: +(r.waiting / span).toFixed(2),
    requested_20m_pct: r.near ? +((100 * r.ready) / r.near).toFixed(1) : 100,
    requested_20m_in_view_pct: r.nearV ? +((100 * r.readyV) / r.nearV).toFixed(1) : 100,
    whole_20m_pct: r.near ? +((100 * r.whole) / r.near).toFixed(1) : 100,
    stand_in_s_10m_in_view: +r.standIn.toFixed(2),
    queue_p95: depth[Math.floor(0.95 * (depth.length - 1))], queue_max: depth.at(-1),
    figures_made: made.length, sources_worked: store.stats.worked, sources_let_go: store.stats.dropped,
    cancelled: stats.cancelled ?? null, preempted: stats.preempted ?? null, prefetch: humans.prefetchStats ?? null,
    held_mb: { peak: +(Math.max(...r.held) / MB).toFixed(1), mean: +(r.held.reduce((x, y) => x + y, 0) / r.held.length / MB).toFixed(1) },
    problems: problems.slice(0, 3), by_second: r.bySecond,
  };
  crowd.dispose();
  humans.dispose();
  return out;
}

const line = (who, x) => `${who} ${x.scenario}: inside 20 m ${x.walkers_20m} walkers, ${x.requested_20m} at requested detail (${x.requested_20m_pct}%; in view ${x.requested_20m_in_view_pct}%), `
  + `${x.whole_20m} whole (${x.whole_20m_pct}%), ${x.coarse_20m} coarse (${x.waiting_20m} waiting); stand-in in view inside 10 m ${x.stand_in_s_10m_in_view} s; `
  + `queue p95 ${x.queue_p95} max ${x.queue_max}; figures ${x.figures_made}, cancelled ${x.cancelled}, preempted ${x.preempted}; `
  + `sources worked ${x.sources_worked} (let go ${x.sources_let_go}); held ${x.held_mb.peak} MB peak, ${x.held_mb.mean} MB mean`
  + (x.prefetch ? `; prepared ahead ${x.prefetch.prefetched} (drawn ${x.prefetch.used})` : '');
const out = { build: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: fileURLToPath(root), encoding: 'utf8' }).trim(), base: BASE, quick: QUICK,
  model: { hz: HZ, build_k: BUILD_K, source_k: SOURCE_K, build_step_ms: BUILD_STEP_MS, source_s: SOURCE_S, eye: EYE, near_m: NEAR_M }, after: [], before: [] };
for (const [who, m] of [['after', current], ...(base ? [['before', base]] : [])]) {
  for (const sc of scenarios(m)) {
    const x = await corner(m, sc);
    out[who].push(x);
    console.log(line(who, x));
    if (SECONDS_OUT) for (const b of x.by_second.filter((b) => b.s % 5 === 0)) console.log(`  ${b.s}s near ${b.near} (in view ${b.nearV}) ready ${b.ready} (in view ${b.readyV}) whole ${b.whole} coarse ${b.coarse} waiting ${b.waiting} queue ${b.queue} walkers ${b.walkers}`);
  }
}
if (JSON_OUT) await fs.writeFile(JSON_OUT, JSON.stringify(out, null, 1));

// Floors on this model (not a device's numbers); other costs only report. On origin/dev before
// T-4293 fire night read 11-12% in view and 0.7-4.2 s of stand-in; after, 39-45% and 0.6-1.6 s.
// After the fire reads 81-90% before and 84-93% after (a floor here, the --base check for the rest).
const [after, night] = out.after;
for (const x of out.after) assert.deepEqual(x.problems, [], `${x.scenario}: no layer problems`);
assert(after.walkers_20m > 6 && night.walkers_20m > 20, `the corner is busy (${after.walkers_20m}, ${night.walkers_20m} walkers inside 20 m)`);
if (GATED) {
  assert(after.requested_20m_in_view_pct >= 80, `after the fire: at least 80% of walker-seconds in view inside 20 m at the requested detail (${after.requested_20m_in_view_pct}%)`);
  assert(after.requested_20m_pct >= 80, `after the fire: at least 80% of all walker-seconds inside 20 m at the requested detail (${after.requested_20m_pct}%)`);
  assert(after.stand_in_s_10m_in_view <= 1, `after the fire: at most 1 s of stand-in inside 10 m in view (${after.stand_in_s_10m_in_view})`);
  assert(night.requested_20m_in_view_pct >= 30, `fire night: at least 30% of walker-seconds in view inside 20 m at the requested detail (${night.requested_20m_in_view_pct}%)`);
  assert(night.stand_in_s_10m_in_view <= 2.5, `fire night: at most 2.5 s of stand-in inside 10 m in view (${night.stand_in_s_10m_in_view})`);
}
if (base) {
  out.after.forEach((a, i) => {
    const b = out.before[i];
    assert(a.requested_20m_in_view_pct >= b.requested_20m_in_view_pct - 0.5, `${a.scenario}: no less requested detail in view than before (${a.requested_20m_in_view_pct}% vs ${b.requested_20m_in_view_pct}%)`);
    assert(a.stand_in_s_10m_in_view <= b.stand_in_s_10m_in_view + 0.05, `${a.scenario}: no more stand-in in view than before (${a.stand_in_s_10m_in_view} vs ${b.stand_in_s_10m_in_view} s)`);
  });
}
console.log('walkers ready 1871: OK');
