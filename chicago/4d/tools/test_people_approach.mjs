// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4293 (People H07). A scripted camera walk past a street of people, in Node, without a browser:
 * how soon the people the camera walks up to are themselves, with and without the build queue's
 * prediction (renderers/web/js/human-approach.js).
 *
 *   node tools/test_people_approach.mjs [--base <git-ref>] [--quick] [--cost <k>] [--json <file>]
 *
 * Runs the real humans.js layer (real HumanActor and its build steps over the exported GLBs,
 * geometry only) on a synthetic Prairie-like street, with the camera walking it on a scripted
 * route: north at a walking pace, then briskly towards a group it has not met (their sources not
 * yet worked), a stop and a quick look back the way it came (turning away from them while their
 * nearer levels are being made), then on at a brisk pace past a host it is going to meet; then the same route
 * again (warm: the sources already worked). Each frame it reads, on the same clock:
 *
 *   stand-in seconds inside 10 m   person-seconds of a figure in range with no body of its own yet
 *                                  (drawn as the crowd's stand-in), all and in view
 *   requested detail inside 20 m   share of person-frames drawn at the level its distance asks
 *                                  (or finer)
 *   cold first-ready               the first time on the cold lap everyone within 20 m is ready
 *   queue depth                    builds waiting (pendingBuilds), p95 and max
 *   stale cancellations            builds let go before their first step and turns given up by a
 *                                  stale build under way (buildTurnStats), and levels prepared
 *                                  ahead, drawn, and parked unused (layer.prefetchStats)
 *   the host at speech             whether the host is drawn at the requested level the moment
 *                                  the camera is close enough for them to speak (6 m)
 *   prepared held                  geometry bytes of levels prepared ahead and parked unshown,
 *                                  peak and mean (T-4293 round 6): the figure's own (cloned) and
 *                                  its source's; geometry only, so no textures and no GPU copy
 *
 * THE CLOCK IS A MODEL, NOT THIS MACHINE'S: frames are 60 Hz and delivered by hand; a build step
 * costs a fixed time by level (BUILD_STEP_MS) on the queue's own clock (performance.now), and a
 * level's source becomes ready a fixed number of frames after the store starts on it, one at a
 * time, the lowest-ranked first (SOURCE_FRAMES: the fetch and the cloth workers). So before and
 * after are compared on equal terms and the run repeats exactly; the numbers are not a device's.
 * No renderer: there is no shader warmup (`prepare`), no texture upload and no speech audio.
 *
 * `--base <ref>` loads renderers/web/js from that revision (e.g. origin/dev before this change)
 * and runs the same walk on it: the before. Without it the after runs alone and its own floors
 * are checked. `--quick` walks a shorter street (the gate's run). `--cost k` multiplies every build
 * step's cost and every source's time by k (a slower device); the floors are then only reported.
 * `--memory` also walks Balanced (two laps) and reports what prepared levels hold on each tier.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import { geometryOnly, gltfLoader } from './horse_walk_v2.mjs';

const argv = process.argv.slice(2);
const arg = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : null; };
const BASE = arg('base'), JSON_OUT = arg('json'), QUICK = argv.includes('--quick'), COST = Number(arg('cost') ?? 1), MEMORY = argv.includes('--memory');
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
const current = await import(new URL('humans.js', js));
const base = BASE ? await import(new URL('humans.js', js).href + '?base') : null;
hooks.deregister();

// ---- The model clock. The gate's quick walk is a 30 Hz device (half the build turns a second).
const HZ = QUICK ? 30 : 60, DT = 1 / HZ;
/** A build step's cost on the queue's clock, ms, by level (a near level's steps carry hair and cloth). */
const BUILD_STEP_MS = [3, 2, 1, 0.5].map((ms) => ms * COST);
/** Seconds from the store starting on a level's source to its being ready (fetch, parse, cloth workers). */
const SOURCE_S = [0.6, 0.3, 0.1, 0.05].map((s) => s * COST);
const SOURCE_FRAMES = SOURCE_S.map((s) => Math.max(1, Math.round(s * HZ)));
let clock = 0;
const realNow = performance.now.bind(performance);

const loader = await gltfLoader();
const folder = new URL('assets/humans/web/', root);
const ASSETS = ['reynolds_mary_1904_maid', 'glessner_john_j_1904', 'ryan_kate_1904_cook', 'nelson_charles_1904_coachman', 'child_boy_1904'];
// The group the walk turns away from wear sources nobody nearer has worn: met cold.
const GROUP_ASSETS = ['glessner_frances_m_1904', 'teen_girl_1904', 'billings_august_1904_stable_helper', 'nelson_christine_1904_errand'];
const bytes = new Map();
for (const id of [...ASSETS, ...GROUP_ASSETS]) for (const lod of [0, 1, 2, 3]) bytes.set(`${id}:${lod}`, geometryOnly(await fs.readFile(new URL(`${id}.lod${lod}.glb`, folder))));
async function parseAll() {
  const out = new Map();
  for (const [key, b] of bytes) out.set(key, await loader.parseAsync(b.slice(0), ''));
  return out;
}

/**
 * The asset store, modelled: a level's source is worked one at a time, the lowest-ranked request
 * first (the real store hands `rank` to its cloth workers), SOURCE_FRAMES[lod] frames each; once
 * worked it stays (the warm lap finds it).
 */
function modelStore(gltfs) {
  const ready = new Set(), waiting = new Map();
  let working = null;
  return {
    stats: { worked: 0 },
    acquire(id, lod, rank = () => 0) {
      const key = `${id}:${lod}`;
      if (ready.has(key)) return Promise.resolve(gltfs.get(key));
      let w = waiting.get(key);
      if (!w) { w = { key, lod, ranks: [], resolves: [] }; waiting.set(key, w); }
      w.ranks.push(rank);
      return new Promise((resolve) => w.resolves.push(resolve));
    },
    ready(id, lod) { return ready.has(`${id}:${lod}`); },
    release() {},
    async variation() { return { persons: {} }; },
    dispose() {},
    frame() {
      if (working && --working.left <= 0) {
        ready.add(working.key); waiting.delete(working.key); this.stats.worked++;
        for (const r of working.resolves) r(gltfs.get(working.key));
        working = null;
      }
      if (working || !waiting.size) return;
      let best = null, bestRank = Infinity;
      for (const w of waiting.values()) {
        const r = Math.min(...w.ranks.map((f) => { const v = f(); return Number.isFinite(v) ? v : Infinity; }));
        if (best == null || r < bestRank) { best = w; bestRank = r; }
      }
      working = best; working.left = SOURCE_FRAMES[best.lod];
    },
    get depth() { return waiting.size; },
  };
}

// Frames by hand: a rAF callback runs when the walk says.
const rafs = [];
globalThis.requestAnimationFrame = (fn) => { rafs.push(fn); return rafs.length; };
const drain = () => new Promise((resolve) => setImmediate(resolve));

// ---- The street: people both sides of a north-south walk, some standing, some walking it.
const STREET_M = QUICK ? 56 : 130, N = QUICK ? 18 : 52, GROUP = QUICK ? 8 : 10;
const HOST_N = STREET_M - 12;
const WALK_M_S = 1.4, BRISK_M_S = 2.6, MID = Math.round(STREET_M * 0.4), TURN_N = MID + 10;
function street(H, store, tier) {
  const layer = H.createHumanLayer({ assets: store, tier });
  for (let i = 0; i < N; i++) {
    const n = 4 + (i * (STREET_M - 4)) / N, side = i % 2 ? 1 : -1, e = side * (3 + (i % 3) * 1.4), walking = i % 3 === 1;
    layer.add({ id: `hi_walk_${i}`, person_id: null, scene: '1904', appearance: { asset_id: ASSETS[i % ASSETS.length] },
      placement: { local_e: e, local_n: n, heading_deg: walking ? (i % 4 < 2 ? 0 : 180) : (i * 47) % 360 },
      animation: { clip: walking ? 'walk' : 'idle', loop: true, phase: (i * 0.37) % 1 },
      behaviour: { state: walking ? 'walking' : 'standing', route: walking ? [{ local_e: e, local_n: n + (i % 4 < 2 ? 12 : -12) }, { local_e: e + 0.4, local_n: n }] : undefined },
      display: 'shown', interaction: { selectable: true, opens: 'none', radius_m: 2 } });
  }
  // A group standing just past where the walk stops and looks back: met at a walking pace, then
  // turned away from while their nearer levels are still being made.
  for (let i = 0; i < GROUP; i++) {
    const n = TURN_N + 11 + i * 0.9, e = (i % 2 ? 1 : -1) * (2.5 + (i % 3) * 0.6);
    layer.add({ id: `hi_group_${i}`, person_id: null, scene: '1904', appearance: { asset_id: GROUP_ASSETS[i % GROUP_ASSETS.length] },
      placement: { local_e: e, local_n: n, heading_deg: (i * 71) % 360 }, animation: { clip: 'idle', loop: true, phase: (i * 0.23) % 1 },
      behaviour: { state: 'standing' }, display: 'shown', interaction: { selectable: true, opens: 'none', radius_m: 2 } });
  }
  // The host the walk is going to meet, standing by the walk near its end.
  layer.add({ id: 'hi_host', person_id: null, scene: '1904', appearance: { asset_id: 'glessner_john_j_1904' },
    placement: { local_e: 2.2, local_n: HOST_N, heading_deg: 180 }, animation: { clip: 'idle', loop: true, phase: 0 },
    behaviour: { state: 'standing' }, display: 'shown', interaction: { selectable: true, opens: 'none', radius_m: 2 } });
  return layer;
}

// ---- The route: (e, n) of the eye and the way it faces, by time.
const LEGS = [
  { kind: 'walk', from: -8, to: MID, speed: WALK_M_S },
  { kind: 'walk', from: MID, to: TURN_N, speed: BRISK_M_S },
  { kind: 'look back', at: TURN_N, turn: 0.4, hold: QUICK ? 2.5 : 4 },
  { kind: 'walk', from: TURN_N, to: STREET_M + 4, speed: BRISK_M_S },
];
function routeFrames() {
  const out = [];
  for (const leg of LEGS) {
    if (leg.kind === 'walk') {
      const s = (leg.to - leg.from) / leg.speed;
      for (let t = 0; t < s; t += DT) out.push({ n: leg.from + leg.speed * t, yaw: 0, leg });
    } else {
      const total = leg.turn * 2 + leg.hold;
      for (let t = 0; t < total; t += DT) {
        const k = t < leg.turn ? t / leg.turn : t < leg.turn + leg.hold ? 1 : 1 - (t - leg.turn - leg.hold) / leg.turn;
        out.push({ n: leg.at, yaw: Math.PI * Math.min(1, Math.max(0, k)), leg });
      }
    }
  }
  return out;
}
const FRAMES = routeFrames();
const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 2000);
function place({ n, yaw }) {
  // World x = east, z = -north; facing north is -z; yaw turns it round to face south.
  camera.position.set(0.4, 1.6, -n);
  camera.lookAt(0.4 + Math.sin(yaw) * 0.01, 1.6, -n - Math.cos(yaw) * 10);
  camera.updateMatrixWorld(true);
}

const pct = (xs, p) => { if (!xs.length) return 0; const s = xs.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };

/** Bytes of the geometry a level's body holds: its own (cloned for the figure) and its source's. */
function bodyBytes(body, sourceGeoms) {
  const seen = new Set(); let own = 0, source = 0;
  body.scene?.traverse?.((o) => {
    const g = o.geometry; if (!g || seen.has(g)) return; seen.add(g);
    let b = g.index?.array?.byteLength ?? 0;
    for (const a of Object.values(g.attributes ?? {})) b += a.array?.byteLength ?? 0;
    for (const list of Object.values(g.morphAttributes ?? {})) for (const a of list) b += a.array?.byteLength ?? 0;
    if (sourceGeoms.has(g)) source += b; else own += b;
  });
  return { own, source };
}

async function walk(H, { tier = 'full', route = false, laps = 2 } = {}) {
  const gltfs = await parseAll();
  const sourceGeoms = new Set();
  for (const g of gltfs.values()) g.scene.traverse((o) => { if (o.geometry) sourceGeoms.add(o.geometry); });
  const store = modelStore(gltfs);
  const layer = street(H, store, tier);
  // Each build step costs its level's time on the queue's clock; a step that yields a number costs
  // that share of it (human-build-steps.js: a slice of a step a later step finishes costs nothing).
  const proto = H.HumanActor.prototype, original = proto.buildSteps;
  const builds = [0, 0, 0, 0], steps = [0, 0, 0, 0];
  proto.buildSteps = function* (gltf, lod, variation) {
    const it = original.call(this, gltf, lod, variation);
    builds[lod]++;
    for (;;) {
      const r = it.next(), share = !r.done && typeof r.value === 'number' ? r.value : 1;
      clock += (BUILD_STEP_MS[lod] ?? 1) * share; steps[lod] += share;
      if (r.done) return r.value; yield;
    }
  };
  performance.now = () => clock;
  H.buildTurnStats?.(true);
  const host = layer.actors.find((a) => a.id === 'hi_host');
  if (route) layer.approach?.setHosts?.(['hi_host']);
  const laps_ = [];
  try {
    for (let lap = 0; lap < laps; lap++) {
      const r = { standIn10: 0, standIn10InView: 0, near20: 0, ready20: 0, firstAllReady: null, depth: [], hostAtSpeech: null, frames: 0, held: [], heldPeak: { own: 0, source: 0 } };
      let routeLeg = null, t = 0;
      for (const f of FRAMES) {
        place(f);
        if (route && f.leg !== routeLeg) {
          routeLeg = f.leg;
          layer.approach?.setRoute?.(f.leg.kind === 'walk' ? [{ x: 0.4, z: -f.leg.from }, { x: 0.4, z: -f.leg.to }] : null);
        }
        layer.update(DT, camera);
        store.frame();
        await drain(); await drain();
        // One frame's build turn, then let what finished show.
        clock += 1000 * DT;
        const fns = rafs.splice(0);
        for (const fn of fns) fn();
        await drain(); await drain();
        t += DT; r.frames++;
        // The reading.
        const fwdX = -camera.matrixWorld.elements[8], fwdZ = -camera.matrixWorld.elements[10];
        let near = 0, ready = 0, own = 0, source = 0;
        for (const a of layer.actors) {
          if (MEMORY) for (const b of a.parked?.values?.() ?? []) if (b.prefetched) { const x = bodyBytes(b, sourceGeoms); own += x.own; source += x.source; }
          if (!a.inRange || a.indoors || !(a.distance < 20)) continue;
          const requested = H.chooseHumanLod(a.distance, a.tier, a.body ? a.lod : -1, a.instance.lod);
          const ok = !!a.body && a.lod >= 0 && a.lod <= requested;
          near++; if (ok) ready++;
          if (a.distance < 10 && !a.body) {
            r.standIn10 += DT;
            const dx = a.root.position.x - camera.position.x, dz = a.root.position.z - camera.position.z, g = Math.hypot(dx, dz) || 1;
            if ((dx * fwdX + dz * fwdZ) / g > Math.cos((50 * Math.PI) / 180)) r.standIn10InView += DT;
          }
        }
        r.near20 += near; r.ready20 += ready;
        r.held.push(own + source);
        if (own + source > r.heldPeak.own + r.heldPeak.source) r.heldPeak = { own, source };
        if (lap === 0 && r.firstAllReady == null && near && ready === near) r.firstAllReady = +t.toFixed(3);
        r.depth.push(H.pendingBuilds());
        if (r.hostAtSpeech == null && host && host.distance < 6) r.hostAtSpeech = { t: +t.toFixed(3), lod: host.lod, ready: !!host.body && host.lod === (H.HUMAN_TIERS[tier]?.[0] ?? 0) };
      }
      laps_.push({ lap: lap ? 'warm' : 'cold', frames: r.frames, seconds: +(r.frames * DT).toFixed(1),
        stand_in_s_10m: +r.standIn10.toFixed(3), stand_in_s_10m_in_view: +r.standIn10InView.toFixed(3),
        requested_detail_20m_pct: r.near20 ? +((100 * r.ready20) / r.near20).toFixed(2) : 100,
        first_all_ready_s: r.firstAllReady, queue_p95: pct(r.depth, 0.95), queue_max: Math.max(...r.depth), host_at_speech: r.hostAtSpeech,
        prepared_held_mb: MEMORY ? { peak: +((r.heldPeak.own + r.heldPeak.source) / 1048576).toFixed(2), peak_own: +(r.heldPeak.own / 1048576).toFixed(2),
          peak_source: +(r.heldPeak.source / 1048576).toFixed(2), mean: +(r.held.reduce((x, y) => x + y, 0) / Math.max(1, r.held.length) / 1048576).toFixed(2) } : null });
      // Back to the start for the warm lap: the store keeps what it worked, the figures their levels.
      place(FRAMES[0]); layer.update(1 / 60, camera);
    }
  } finally {
    proto.buildSteps = original;
    performance.now = realNow;
  }
  const stats = H.buildTurnStats?.() ?? {};
  const prefetch = layer.prefetchStats ?? null;
  // Identities and levels at rest: stand still at the start until everything settles.
  for (let k = 0; k < 10 * HZ; k++) { place(FRAMES[0]); layer.update(DT, camera); store.frame(); await drain(); clock += 1000 * DT; for (const fn of rafs.splice(0)) fn(); await drain(); }
  const atRest = layer.actors.filter((a) => a.root.visible && a.body).map((a) => `${a.id}:${a.lod}:${a.body.assetId}`).sort();
  await Promise.all(layer.actors.map((a) => a.whenSettled?.()));
  layer.dispose();
  return { tier, route, laps: laps_, builds_by_level: builds, model_build_ms_by_level: builds.map((b, l) => (b ? +((steps[l] * BUILD_STEP_MS[l]) / b).toFixed(1) : null)), cancelled: stats.cancelled ?? null, preempted: stats.preempted ?? null, turns: stats.turns ?? null, prefetch, sources_worked: store.stats.worked, atRest };
}

const out = { build: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: fileURLToPath(root), encoding: 'utf8' }).trim(), base: BASE, node: process.version, quick: QUICK,
  model: { hz: HZ, cost: COST, source_s: SOURCE_S, build_step_ms: BUILD_STEP_MS, source_frames: SOURCE_FRAMES, street_m: STREET_M, people: N + 1, legs: LEGS.map(({ kind, from, to, at, speed, hold }) => ({ kind, from, to, at, speed, hold })) } };
const line = (name, w) => w.laps.map((l) => `${name} ${l.lap}: stand-in ${l.stand_in_s_10m} s inside 10 m (${l.stand_in_s_10m_in_view} in view), ${l.requested_detail_20m_pct}% requested detail inside 20 m, `
  + `${l.lap === 'cold' ? `first all-ready ${l.first_all_ready_s} s, ` : ''}queue p95 ${l.queue_p95} max ${l.queue_max}, host at speech ${l.host_at_speech ? (l.host_at_speech.ready ? 'ready' : `lod ${l.host_at_speech.lod}`) : 'never near'}`
  + (l.prepared_held_mb ? `, prepared held peak ${l.prepared_held_mb.peak} MB (own ${l.prepared_held_mb.peak_own}, source ${l.prepared_held_mb.peak_source}) mean ${l.prepared_held_mb.mean} MB` : '')).join('\n')
  + `\n${name}: cancelled ${w.cancelled ?? 'n/a'}, preempted ${w.preempted ?? 'n/a'}${w.prefetch ? `, prepared ahead ${w.prefetch.prefetched} (drawn ${w.prefetch.used}, taken over ${w.prefetch.taken}, let go ${w.prefetch.cancelled}, parked unused ${w.prefetch.parked})` : ''}`;

const after = await walk(current);
console.log(line('after', after));
out.after = after;
const afterRoute = QUICK ? null : await walk(current, { route: true });
if (afterRoute) { console.log(line('after+route', afterRoute)); out.after_route = afterRoute; }
if (MEMORY) { const balanced = await walk(current, { tier: 'balanced' }); console.log(line('balanced', balanced)); out.balanced = balanced; }
const light = await walk(current, { tier: 'light', laps: 1 });
console.log(`light: prepared ahead ${light.prefetch.prefetched}; ${light.atRest.length} drawn at rest`);
out.light = light;
let before = null;
if (base) {
  before = await walk(base);
  console.log(line('before', before));
  out.before = before;
}
if (JSON_OUT) await fs.writeFile(JSON_OUT, JSON.stringify(out, null, 1));
console.log(`model build ms by level (after): ${after.model_build_ms_by_level.join(', ')}; builds ${after.builds_by_level.join(', ')}`);

// Floors the change holds on this model (not a device's numbers); a slower model only reports.
for (const w of COST === 1 ? [after, afterRoute].filter(Boolean) : []) {
  const [cold, warm] = w.laps;
  assert.equal(warm.stand_in_s_10m, 0, 'warm lap: no stand-in inside 10 m');
  assert(warm.requested_detail_20m_pct >= 99, `warm lap: at least 99% requested detail inside 20 m (${warm.requested_detail_20m_pct})`);
  assert(cold.first_all_ready_s != null, 'cold lap: everyone within 20 m is ready at some point');
  assert(w.prefetch && w.prefetch.prefetched > 0 && w.prefetch.used > 0, 'levels are prepared ahead and drawn');
}
if (COST === 1) assert([after, afterRoute].filter(Boolean).some((w) => w.cancelled + w.preempted + w.prefetch.cancelled > 0), 'the look back lets go of (or preempts) builds nobody wants any more');
if (afterRoute && COST === 1) assert(afterRoute.laps[0].host_at_speech?.ready, 'the selected host is ready when the camera is close enough for them to speak');
// Lower tiers: Light prepares nothing ahead; every tier settles to the same figures and levels.
assert.equal(light.prefetch.prefetched, 0, 'Light (phones) prepares no level ahead');
if (before) {
  assert.deepEqual(after.atRest, before.atRest, 'full: the same figures, levels and sources at rest as before');
  const lightBefore = await walk(base, { tier: 'light', laps: 1 });
  assert.deepEqual(light.atRest, lightBefore.atRest, 'light: the same figures, levels and sources at rest as before');
  const balanced = await walk(current, { tier: 'balanced', laps: 1 }), balancedBefore = await walk(base, { tier: 'balanced', laps: 1 });
  assert.deepEqual(balanced.atRest, balancedBefore.atRest, 'balanced: the same figures, levels and sources at rest as before');
  console.log('ok  every tier settles to the same figures, levels and sources as before');
  const [bc, bw] = before.laps, [ac, aw] = after.laps;
  if (COST === 1) {
    assert(ac.stand_in_s_10m <= bc.stand_in_s_10m + 1e-9, 'cold: no more stand-in inside 10 m than before');
    assert(ac.requested_detail_20m_pct >= bc.requested_detail_20m_pct - 1e-9, 'cold: no less requested detail inside 20 m than before');
    assert(aw.requested_detail_20m_pct >= bw.requested_detail_20m_pct - 1e-9, 'warm: no less requested detail inside 20 m than before');
  }
}
console.log('people approach: OK');
