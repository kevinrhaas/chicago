// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4293 (People H07, round 6). A jaunt's leg feeds the people's build queue its route and its
 * next speaker (tour-approach.js), in Node, without a browser.
 *
 *   node tools/test_tour_approach.mjs [--quick] [--cost <k>] [--json <file>]
 *
 * Part 1 (wiring): the real jaunts.js controller with a stub travel; its `meet` option is the
 * real tour-approach.js over the real human-approach.js track. Each phase must tell the track
 * the right route (the leg's own, in the ground plane) and the right hosts and speaker, and
 * forget them when the outing ends.
 *
 * Part 2 (effect): the real humans.js layer (real HumanActor build steps over the exported GLBs,
 * geometry only) on a model clock, as tools/test_people_approach.mjs runs it. A jaunt leg turns a
 * corner into a street of people the camera has not met (their sources not yet worked), at the
 * end of which the next stop's host stands at their mark. The host is a jaunt host already (the
 * stop is ahead: jaunt-hosts.js sets `jauntHost`), so `before` is dev's behaviour today; `after`
 * adds the controller's `meet` feed. The camera rides the leg at a pace, and the stop's words
 * start the frame the controller arrives (narration.js starts a stop's voice on arrival). Read:
 *
 *   host lead           seconds the speaker was drawn at the nearest level before their words
 *                       started (negative: they became themselves after speech began)
 *   requested detail    share of person-frames inside 20 m drawn at the level asked for, on the leg
 *   stand-in inside 10 m  person-seconds with no body of their own yet
 *   prepared held       geometry bytes of levels prepared ahead and parked unshown (peak, mean),
 *                       the figure's own (cloned) and its source's; textures are not loaded here
 *
 * THE CLOCK IS A MODEL, NOT A DEVICE'S (see test_people_approach.mjs): build steps cost a fixed
 * time per level and sources come ready a fixed number of frames after the store starts them.
 * T-4325 (H40): a step that yields a number costs that share of its level's time. H40 cut the
 * build's longest steps (the height measure, the hair's room, the skin, the eye fit) into slices
 * that yield human-build-steps.js SLICE (0): the same work, so the model charges each piece once,
 * at the step that finishes it, not once per slice (which made a near build 2.4 times as long).
 * No renderer: no shader warmup, texture upload, GPU memory or speech audio.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import { geometryOnly, gltfLoader } from './horse_walk_v2.mjs';

const argv = process.argv.slice(2);
const arg = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : null; };
const JSON_OUT = arg('json'), QUICK = argv.includes('--quick'), COST = Number(arg('cost') ?? 1);
const root = new URL('../', import.meta.url);
const web = new URL('renderers/web/', root);
const js = new URL('js/', web);
const three = new URL('vendor/three-0.185.1/', web);
const hooks = registerHooks({
  resolve(spec, ctx, next) {
    if (spec === 'three') return { url: new URL('three.module.js', three).href, shortCircuit: true };
    if (spec.startsWith('three/addons/')) return { url: new URL(spec.slice(6), three).href, shortCircuit: true };
    return next(spec, ctx);
  },
});
const THREE = await import(new URL('three.module.js', three));
const H = await import(new URL('humans.js', js));
const { createApproach, APPROACH_SPEECH_LEAD_S } = await import(new URL('human-approach.js', js));
const { createTourApproach, tourRoute } = await import(new URL('tour-approach.js', js));
const { createJaunts } = await import(new URL('jaunts.js', js));
hooks.deregister();

let checks = 0;
const ok = (name) => { checks++; console.log(`ok  ${name}`); };

// ---- The jaunt: stop A, then a leg round a corner to stop B, whose host speaks there.
const STAND_A = { e: 0, n: 0 }, CORNER = { e: 0, n: 60 }, STAND_B = { e: 62, n: 60 };
const MARK_B = { e: 64, n: 62.4 };
const ROUTE_EN = [[STAND_A.e, STAND_A.n], [CORNER.e, CORNER.n], [STAND_B.e, STAND_B.n]];
const jauntDoc = (speaker = 'tour_host_b') => ({
  schema_version: 1, id: 'fixture-tour-approach', content_version: 1, title: 'Tour approach fixture', scene: '1904',
  opening: { text: 'A fixture.' }, default_mode: 'walk', allowed_modes: ['walk', 'fly', 'instantly'], variables: {}, endings: [],
  stops: [
    { id: 'a', destination: { kind: 'place', id: 'a', ...STAND_A }, text: 'Stop A.', hosts: [{ person: 'tour_host_a', local_e: 1.5, local_n: 2 }], next: 'b' },
    { id: 'b', destination: { kind: 'place', id: 'b', ...STAND_B }, text: 'Stop B.', hosts: [{ person: speaker, local_e: MARK_B.e, local_n: MARK_B.n }, { person: 'tour_helper_b', local_e: 66, local_n: 58 }], next: '$end' },
  ],
});

/** A stub travel: `go` reports the leg's route as travel.js does, and lands only when told to. */
function stubTravel() {
  return {
    mode: 'walk', ride: null, reported: [],
    setMode(m) { this.mode = m; }, stop() { this.ride = null; },
    go(target, callbacks) {
      this.ride = { target, callbacks };
      const points = target.id === 'b' ? ROUTE_EN : [[STAND_A.e, STAND_A.n], [target.e, target.n]];
      this.reported.push(points);
      callbacks.onRoute?.({ ...callbacks.token, target, points });
      return true;
    },
    land() { const r = this.ride; this.ride = null; r?.callbacks.onArrive?.(r.callbacks.token); },
  };
}
function controller({ travel, track, withMeet = true }) {
  let meet = withMeet ? createTourApproach({ approach: () => track() }) : null;
  if (withMeet === 'route') meet = { ...meet, hosts() {} };
  if (withMeet === 'hosts') meet = { ...meet, route() {} };
  return createJaunts({ scene: '1904', load: async () => jauntDoc(), resolve: (x) => x, place: () => true, travel, enter: () => true,
    showMenu() {}, render() {}, openDetail() {}, closeDetail() {}, onError(e) { throw e; }, storage: null, meet });
}

// ---- Part 1: the wiring.
{
  const track = createApproach();
  track.sample(1 / 60, 0, 0);
  const travel = stubTravel();
  const j = controller({ travel, track: () => track });
  assert.equal(await j.start('fixture-tour-approach'), true);
  assert.equal(j.state.phase, 'atStop');
  assert.equal(track.route, null, 'at a stop there is no route');
  assert.equal(track.speaker, 'tour_host_a', 'the stop\'s first host speaks');
  assert.equal(track.speakingNow, true, 'at the stop, their words may start');
  assert.deepEqual([...track.hosts].sort(), ['tour_helper_b', 'tour_host_a', 'tour_host_b'], 'the hosts of the stop and of the stops ahead');
  ok('at stop A: no route; stop A\'s host speaks now; stop B\'s hosts are hosts already');
  j.next();
  assert.equal(j.state.phase, 'travelling');
  assert.deepEqual(track.route, tourRoute(ROUTE_EN), 'the leg\'s route, as travel planned it');
  assert.deepEqual(track.route[1], { x: 0, z: -60 }, 'local (e, n) is the ground plane (x, -z)');
  assert.equal(track.speaker, 'tour_host_b', 'the next stop\'s first host speaks next');
  assert.equal(track.speakingNow, false, 'not before the visitor arrives');
  assert.deepEqual([...track.hosts].sort(), ['tour_helper_b', 'tour_host_b']);
  ok('on the leg: the route round the corner, stop B\'s host speaks next, not yet');
  travel.land();
  assert.equal(j.state.phase, 'atStop');
  assert.equal(track.route, null, 'arrived, the leg\'s route is forgotten');
  assert.equal(track.speakingNow, true, 'arrived, their words may start');
  ok('arrived at stop B: route forgotten, the speaker speaks now');
  j.menu();
  assert.equal(track.route, null); assert.equal(track.speaker, null); assert.equal(track.hosts.size, 0);
  ok('the jaunt parked at the menu tells the queue nothing');
  j.resume(); assert.equal(track.speaker, 'tour_host_b');
  j.explore();
  assert.equal(track.speaker, null); assert.equal(track.hosts.size, 0);
  ok('resumed and left: told again, then released');
  // No layer (none made yet): no error.
  const k = controller({ travel: stubTravel(), track: () => null });
  assert.equal(await k.start('fixture-tour-approach'), true); k.next(); k.explore();
  ok('no people layer: the outing goes on');
}

// ---- Part 2: the effect, on the real layer.
const HZ = QUICK ? 30 : 60, DT = 1 / HZ;
const BUILD_STEP_MS = [3, 2, 1, 0.5].map((ms) => ms * COST);
const SOURCE_S = [0.6, 0.3, 0.1, 0.05].map((s) => s * COST);
const SOURCE_FRAMES = SOURCE_S.map((s) => Math.max(1, Math.round(s * HZ)));
let clock = 0;
const realNow = performance.now.bind(performance);

const loader = await gltfLoader();
const folder = new URL('assets/humans/web/', root);
const NEAR_ASSETS = ['reynolds_mary_1904_maid', 'ryan_kate_1904_cook', 'nelson_charles_1904_coachman', 'child_boy_1904'];
const CORNER_ASSETS = ['glessner_frances_m_1904', 'teen_girl_1904', 'billings_august_1904_stable_helper', 'nelson_christine_1904_errand'];
const HOST_ASSET = 'glessner_john_j_1904';
const bytes = new Map();
for (const id of [...NEAR_ASSETS, ...CORNER_ASSETS, HOST_ASSET]) for (const lod of [0, 1, 2, 3]) bytes.set(`${id}:${lod}`, geometryOnly(await fs.readFile(new URL(`${id}.lod${lod}.glb`, folder))));
async function parseAll() {
  const out = new Map();
  for (const [key, b] of bytes) out.set(key, await loader.parseAsync(b.slice(0), ''));
  return out;
}

function modelStore(gltfs) {
  const ready = new Set(), waiting = new Map();
  let working = null;
  return {
    acquire(id, lod, rank = () => 0) {
      const key = `${id}:${lod}`;
      if (ready.has(key)) return Promise.resolve(gltfs.get(key));
      let w = waiting.get(key);
      if (!w) { w = { key, lod, ranks: [], resolves: [] }; waiting.set(key, w); }
      w.ranks.push(rank);
      return new Promise((resolve) => w.resolves.push(resolve));
    },
    ready(id, lod) { return ready.has(`${id}:${lod}`); },
    release() {}, async variation() { return { persons: {} }; }, dispose() {},
    frame() {
      if (working && --working.left <= 0) {
        ready.add(working.key); waiting.delete(working.key);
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
  };
}
const rafs = [];
globalThis.requestAnimationFrame = (fn) => { rafs.push(fn); return rafs.length; };
const drain = () => new Promise((resolve) => setImmediate(resolve));

const person = (layer, id, asset, e, n, heading, extra = {}) => layer.add({ id, person_id: extra.person ?? null, scene: '1904', appearance: { asset_id: asset },
  placement: { local_e: e, local_n: n, heading_deg: heading }, animation: { clip: 'idle', loop: true, phase: (e * 0.13 + n * 0.07) % 1 },
  behaviour: { state: 'standing' }, display: 'shown', interaction: { selectable: true, opens: 'none', radius_m: 2 } });
function town(store, tier) {
  const layer = H.createHumanLayer({ assets: store, tier });
  // Along the first street (met on the way, sources worked by the time of the corner).
  for (let i = 0; i < 8; i++) person(layer, `tour_north_${i}`, NEAR_ASSETS[i % NEAR_ASSETS.length], (i % 2 ? 1 : -1) * (3 + (i % 3)), 8 + i * 6.5, (i * 53) % 360);
  // Round the corner: a street of people the camera has not met (their sources cold).
  for (let i = 0; i < 12; i++) person(layer, `tour_east_${i}`, CORNER_ASSETS[i % CORNER_ASSETS.length], 8 + i * 4.4, CORNER.n + (i % 2 ? 3.2 : -3.2) + (i % 3) * 0.5, (i * 71) % 360);
  // At stop B: the speaker at their mark, and two more people about the stand.
  person(layer, 'tour_host_b', HOST_ASSET, MARK_B.e, MARK_B.n, 225, { person: 'tour_host_b' });
  person(layer, 'tour_helper_b', CORNER_ASSETS[1], 66, 58, 270, { person: 'tour_helper_b' });
  person(layer, 'tour_by_b', CORNER_ASSETS[2], 58, 64, 160);
  return layer;
}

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

const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 2000);
function placeCamera(e, n, fe, fn) {
  camera.position.set(e, 1.6, -n);
  camera.lookAt(e + fe, 1.6, -(n + fn));
  camera.updateMatrixWorld(true);
}
/** The point `s` metres along the route, and the way it heads (looking a little ahead, as a ride eases its turns). */
function along(s) {
  const pts = ROUTE_EN.map(([e, n]) => ({ e, n }));
  const at = (d) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], L = Math.hypot(b.e - a.e, b.n - a.n);
      if (d <= L || i === pts.length - 2) { const k = Math.min(1, Math.max(0, d / L)); return { e: a.e + (b.e - a.e) * k, n: a.n + (b.n - a.n) * k }; }
      d -= L;
    }
    return pts.at(-1);
  };
  const p = at(s), q = at(s + 4), r = at(Math.max(0, s - 0.5));
  let fe = q.e - p.e, fn = q.n - p.n;
  if (Math.hypot(fe, fn) < 1e-6) { fe = p.e - r.e; fn = p.n - r.n; }
  return { ...p, fe, fn };
}
const LENGTH = Math.hypot(CORNER.e - STAND_A.e, CORNER.n - STAND_A.n) + Math.hypot(STAND_B.e - CORNER.e, STAND_B.n - CORNER.n);
const pct = (xs, p) => { if (!xs.length) return 0; const s = xs.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };

async function ride({ tier = 'full', speed, feed }) {
  const gltfs = await parseAll();
  const sourceGeoms = new Set();
  for (const g of gltfs.values()) g.scene.traverse((o) => { if (o.geometry) sourceGeoms.add(o.geometry); });
  const store = modelStore(gltfs);
  const layer = town(store, tier);
  const proto = H.HumanActor.prototype, original = proto.buildSteps;
  proto.buildSteps = function* (gltf, lod, variation) {
    const it = original.call(this, gltf, lod, variation);
    for (;;) {
      const r = it.next();
      clock += (BUILD_STEP_MS[lod] ?? 1) * (!r.done && typeof r.value === 'number' ? r.value : 1);
      if (r.done) return r.value; yield;
    }
  };
  performance.now = () => clock;
  const host = layer.actors.find((a) => a.id === 'tour_host_b');
  const travel = stubTravel();
  const j = controller({ travel, track: () => layer.approach, withMeet: feed });
  const frame = async () => {
    layer.update(DT, camera);
    store.frame();
    await drain(); await drain();
    clock += 1000 * DT;
    for (const fn of rafs.splice(0)) fn();
    await drain(); await drain();
  };
  const r = { frames: 0, near20: 0, ready20: 0, standIn10: 0, depth: [], hostReadyAt: null, speechAt: null, hostAtSpeech: null, held: [], heldPeak: { own: 0, source: 0 } };
  try {
    // At stop A a moment (its host speaks; stop B's hosts are out at their marks already).
    assert.equal(await j.start('fixture-tour-approach'), true);
    for (const a of layer.actors) if (a.id.endsWith('_b') && a.id.startsWith('tour_h')) a.jauntHost = true; // jaunt-hosts.js, for the stop ahead
    const a0 = along(0);
    for (let k = 0; k < HZ; k++) { placeCamera(a0.e, a0.n, a0.fe, a0.fn); await frame(); }
    j.next();
    let t = 0, s = 0;
    for (;;) {
      const p = along(Math.min(s, LENGTH));
      placeCamera(p.e, p.n, p.fe, p.fn);
      if (s >= LENGTH && r.speechAt == null) { travel.land(); r.speechAt = +t.toFixed(3); }
      await frame();
      t += DT; r.frames++;
      // The reading.
      let near = 0, ready = 0, own = 0, source = 0;
      for (const a of layer.actors) {
        for (const b of a.parked?.values?.() ?? []) if (b.prefetched) { const x = bodyBytes(b, sourceGeoms); own += x.own; source += x.source; }
        if (!a.inRange || a.indoors || !(a.distance < 20)) continue;
        const requested = H.chooseHumanLod(a.distance, a.tier, a.body ? a.lod : -1, a.instance.lod);
        near++; if (a.body && a.lod >= 0 && a.lod <= requested) ready++;
        if (a.distance < 10 && !a.body) r.standIn10 += DT;
      }
      r.near20 += near; r.ready20 += ready; r.depth.push(H.pendingBuilds());
      r.held.push(own + source);
      if (own + source > r.heldPeak.own + r.heldPeak.source) r.heldPeak = { own, source };
      const nearest = H.HUMAN_TIERS[tier][0];
      if (r.hostReadyAt == null && host.body && host.lod === nearest) r.hostReadyAt = +t.toFixed(3);
      if (r.speechAt != null && r.hostAtSpeech == null) r.hostAtSpeech = { lod: host.body ? host.lod : -1, distance: +host.distance.toFixed(2) };
      if (r.speechAt != null && t - r.speechAt > 3) break;
      s += speed * DT;
    }
  } finally {
    proto.buildSteps = original;
    performance.now = realNow;
  }
  const prefetch = layer.prefetchStats;
  j.explore();
  await Promise.all(layer.actors.map((a) => a.whenSettled?.()));
  layer.dispose();
  const MB = 1 / (1024 * 1024);
  return { tier, speed, feed, speech_at_s: r.speechAt, host_ready_at_s: r.hostReadyAt,
    host_lead_s: r.hostReadyAt == null ? null : +(r.speechAt - r.hostReadyAt).toFixed(3), host_at_speech: r.hostAtSpeech,
    requested_detail_20m_pct: r.near20 ? +((100 * r.ready20) / r.near20).toFixed(2) : 100, stand_in_s_10m: +r.standIn10.toFixed(3),
    queue_p95: pct(r.depth, 0.95), queue_max: Math.max(...r.depth), prefetch,
    prepared_held_mb: { peak: +((r.heldPeak.own + r.heldPeak.source) * MB).toFixed(2), peak_own: +(r.heldPeak.own * MB).toFixed(2), peak_source: +(r.heldPeak.source * MB).toFixed(2),
      mean: +((r.held.reduce((x, y) => x + y, 0) / Math.max(1, r.held.length)) * MB).toFixed(2) } };
}

const show = (w) => `${w.tier} ${w.speed} m/s ${w.feed ? 'after ' : 'before'}: speaker ${w.host_lead_s == null ? 'never at the nearest level' : w.host_lead_s >= 0 ? `ready ${w.host_lead_s} s before speech` : `ready ${-w.host_lead_s} s AFTER speech started`}`
  + ` (lod ${w.host_at_speech?.lod} at speech, ${w.host_at_speech?.distance} m), ${w.requested_detail_20m_pct}% requested detail inside 20 m, stand-in ${w.stand_in_s_10m} s inside 10 m,`
  + ` queue p95 ${w.queue_p95} max ${w.queue_max}, prepared ahead ${w.prefetch.prefetched} (drawn ${w.prefetch.used}), prepared held peak ${w.prepared_held_mb.peak} MB`
  + ` (own ${w.prepared_held_mb.peak_own}, source ${w.prepared_held_mb.peak_source}) mean ${w.prepared_held_mb.mean} MB`;

const out = { build: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: fileURLToPath(root), encoding: 'utf8' }).trim(), node: process.version, quick: QUICK,
  model: { hz: HZ, cost: COST, source_s: SOURCE_S, build_step_ms: BUILD_STEP_MS, route_en: ROUTE_EN, mark_b: MARK_B, lead_s: APPROACH_SPEECH_LEAD_S }, runs: [] };
// Paces: the Walk default (4.47 m/s) and a horse (11.18 m/s), travel-settings.js; Fly is high above.
const PACES = QUICK ? [11.18] : [4.47, 11.18];
if (argv.includes('--parts')) {
  // Each half of the feed alone (reported only): the route without the speaker, the speaker without the route.
  for (const speed of PACES) for (const feed of ['route', 'hosts']) { const w = await ride({ tier: 'full', speed, feed }); console.log(`${show(w)} [${feed} only]`); out.runs.push(w); }
}
const TIERS = QUICK ? ['full'] : ['full', 'balanced'];
for (const tier of TIERS) for (const speed of PACES) {
  const before = await ride({ tier, speed, feed: false });
  const after = await ride({ tier, speed, feed: true });
  console.log(show(before)); console.log(show(after));
  out.runs.push(before, after);
  if (COST !== 1) continue;
  // Floors on this model (not a device's numbers); a slower model only reports. The model's
  // queue is saturated at a horse's pace round the corner, so detail is held to no worse than
  // before (within half a point), not to the 99% of a walk.
  assert(after.host_lead_s != null && after.host_lead_s >= 0, `${tier} ${speed} m/s: the speaker is themselves (nearest level) when their words start`);
  assert(before.host_lead_s == null || after.host_lead_s > before.host_lead_s + 1e-9, `${tier} ${speed} m/s: the tour's feed has the speaker ready sooner than the host flag alone`);
  assert(after.requested_detail_20m_pct >= before.requested_detail_20m_pct - 0.5, `${tier} ${speed} m/s: no less requested detail inside 20 m on the leg`);
  assert(after.stand_in_s_10m <= before.stand_in_s_10m + 1e-9, `${tier} ${speed} m/s: no more stand-in inside 10 m`);
  ok(`${tier} ${speed} m/s: speaker ready ${after.host_lead_s} s before speech (${before.host_lead_s == null ? 'never' : `${before.host_lead_s} s`} without the feed)`);
}
// Light (phones) prepares nothing ahead, feed or not: only the order changes.
const light = await ride({ tier: 'light', speed: PACES.at(-1), feed: true });
console.log(show(light));
out.runs.push(light);
assert.equal(light.prefetch.prefetched, 0, 'Light prepares no level ahead, the tour\'s speaker included');
assert.equal(light.prepared_held_mb.peak, 0);
ok('light: nothing prepared ahead, nothing held');
if (JSON_OUT) await fs.writeFile(JSON_OUT, JSON.stringify(out, null, 1));
console.log(`tour approach: OK (${checks} checks)`);
