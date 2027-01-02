// SPDX-License-Identifier: GPL-3.0-or-later
// T-4956: the visitor's steps fall by ground covered, sound like what is underfoot, and keep silent
// whenever no step was taken; the wheels of a team going by take the street they roll on.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createStepper, strideOf, pickTake, createFootsteps, STEPS, GROUND } from '../renderers/web/js/footsteps.js';
import { createUnderfoot, createFooting, createCarSources, fairWalkFinder } from '../renderers/web/js/underfoot.js';
import { createTransportAudio, swellAt, airHz, wheelsOn, PASSING } from '../renderers/web/js/transport-audio.js';
const read = p => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url)));
const catalog = read('renderers/web/audio/catalog.json');
const square = (e0, e1, n0, n1) => [[e0, n0], [e1, n0], [e1, n1], [e0, n1]];
let seed = 7; const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ---- steps by distance, at any frame rate
for (const v of [.5, 1.4, 4.47, 10.19]) for (const dt of [1 / 60, 1 / 20]) {
  const s = createStepper(); let e = 0, steps = 0; const at = [];
  s.move(0, 0, dt);
  while (e < 60) { e += v * dt; if (s.move(e, 0, dt)) { steps++; at.push(e); } }
  const gaps = at.slice(1).map((x, i) => x - at[i]), mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  assert(Math.abs(mean - strideOf(v)) < .03 * strideOf(v), `${v} m/s: ${mean} m a step, not ${strideOf(v)}`);
  assert(gaps.every(g => Math.abs(g - strideOf(v)) <= v * dt + 1e-9), 'each within a frame of its place');
  assert(v / strideOf(v) < 3.1, 'never a machine gun');
}
assert(Math.abs(strideOf(1.4) - .734) < 1e-9);
{
  const s = createStepper(), feet = [];
  for (let i = 0; i < 400; i++) { const f = s.move(i * .025, 0, 1 / 60); if (f) feet.push(f); }
  assert(feet.length > 4 && feet.every((f, i) => !i || f !== feet[i - 1]), 'left, right, left');
  for (let i = 0; i < 200; i++) assert.equal(s.move(10, 0, 1 / 60), 0, 'standing');
  assert.equal(s.move(400, 90, 1 / 60), 0, 'put elsewhere is not a step'); assert.equal(s.move(400.02, 90, 1 / 60), 0);
  for (let i = 0; i < 200; i++) assert.equal(s.move(400 + i * .05, 90, 1 / 60, false), 0, 'carried');
}
{ let last = -1, before = -1; for (let i = 0; i < 2000; i++) { const t = pickTake(6, last, before, chance); assert(t >= 0 && t < 6 && t !== last && t !== before); before = last; last = t; } }

// ---- what is underfoot
const state = { snow: 0, wet: 0, room: null, place: null };
const weather = { snow: () => state.snow, wet: () => state.wet, room: () => state.room, place: () => state.place };
const decks = [{ id: 'wharf', y: 2, pts: square(20, 30, -5, 5) }];
const in1835 = createUnderfoot({ year: '1835', ...weather, worn: e => e < 10, zoneAt: e => (e > 40 ? 'z04_marsh' : 'z02_mesic_prairie'),
  deckAt: (e, n) => decks.find(d => e > 20 && e < 30 && Math.abs(n) < 5) ?? null });
const word = (u, e, n = 0, y = 2) => u.at(e, n, y).surface;
assert.deepEqual([5, 15, 25, 35, 45].map(e => word(in1835, e)), ['earth', 'grass', 'plank', 'grass', 'mud']);
state.wet = .8; assert.deepEqual([5, 15, 25].map(e => word(in1835, e)), ['mud', 'grass', 'plank'], 'rain makes the track mud');
state.snow = .9; assert.deepEqual([5, 15, 25].map(e => word(in1835, e)), ['snow', 'snow', 'snow']);
state.room = { kind: 'parlor' }; assert.equal(word(in1835, 5), 'boards', 'no snow in a room'); assert.equal(in1835.road(5, 0).surface, 'snow');
state.room = null; state.place = { kind: 'tunnel' }; assert.equal(word(in1835, 5), 'stone'); state.place = null; state.snow = state.wet = 0;
{
  const row = (n, surface, e0 = -50) => ({ a: [e0, n], b: [50, n], width_m: 12, surface });
  const u = createUnderfoot({ year: '1871', ...weather, context: () => ({ streetRows: () => [row(0, 'dirt'), row(40, 'woodblock'), row(80, 'setts')],
    flagFrontages: [{ e: [-50, 0], n: [88, 92] }], floorHeight: (e, n) => (Math.abs((n % 40) - 9) < 2 ? 3.38 : Math.abs(((n + 6) % 40) - 6) <= 6 ? 3.23 : null) }) });
  assert.deepEqual([0, 9, 20, 40, 80].map(n => word(u, 10, n, 3.2)), ['earth', 'plank', 'earth', 'stone', 'stone']);
  assert.equal(u.at(10, 40, 3.2).paving, 'woodblock'); assert.equal(word(u, -10, 89, 3.4), 'stone', 'a flagged front');
}
{
  const grid = read('data/street_grid/1904.json'), u = createUnderfoot({ year: '1904', ...weather, grid });
  const mid = ring => { const [a, , c] = ring; return [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2]; };
  const f = grid.faces[0].bands;
  assert.equal(u.at(...mid(f.walk[0]), 0).surface, 'stone'); assert.equal(u.at(...mid(f.parkway[0]), 0).surface, 'grass');
  assert.equal(u.at(...mid(grid.carriageways[0].quads_local_m[0]), 0).surface, 'stone'); assert.equal(u.at(0, 9000, 0).surface, 'grass');
}
for (const year of ['1893', '1933']) {
  const doc = read(`data/context/${year}.json`), find = fairWalkFinder(doc.fair_walks);
  let slices = 0; while (!find.ready) { find.build(); slices++; }
  const u = createUnderfoot({ year, ...weather, context: () => ({ doc }) }); for (let i = 0; i < slices; i++) u.tick();
  const s = doc.batches[0].rows[0]; assert.equal(u.at((s[0] + s[2]) / 2, (s[1] + s[3]) / 2, 0).surface, 'stone', 'a mapped street');
  const seen = new Set();
  for (const l of doc.fair_walks.filter(w => w.finish !== 'edging')) {
    const { pavingData } = await import('../renderers/web/js/paving-data.js'), { coords, indices } = pavingData(l);
    for (let i = 0; i < indices.length; i += 999) { const p = [0, 1, 2].map(k => indices[i + k]); if (p.some(q => q === undefined)) continue;
      const e = p.reduce((a, q) => a + coords[2 * q], 0) / 300, n = p.reduce((a, q) => a + coords[2 * q + 1], 0) / 300; assert(find.find(e, n), 'a walk is found at each of its triangles'); seen.add(u.at(e, n, 0).surface); }
  }
  assert(seen.has('stone') && seen.has('earth') && (year === '1933' || seen.has('plank')), `${year}: ${[...seen]}`);
  }

// ---- heard: the real catalogue's cuts, through a context that only keeps count
const param = (v = 0) => ({ value: v, setValueAtTime(x) { this.value = x; }, setTargetAtTime(x) { this.value = x; }, linearRampToValueAtTime(x) { this.value = x; } });
function context() {
  const played = [], pans = [], filters = [];
  const node = () => ({ connect() {}, disconnect() {}, gain: param(1) });
  const buffer = (ch, n, rate = 48000, tag) => ({ tag, numberOfChannels: ch, length: n, sampleRate: rate, duration: n / rate, data: new Float32Array(n).fill(.1), getChannelData() { return this.data; } });
  return { currentTime: 0, played, pans, filters, buffer, createBuffer: buffer, createGain: node,
    createBiquadFilter() { const f = { ...node(), frequency: param(), Q: param(), gain: param() }; filters.push(f); return f; },
    createStereoPanner: () => ({ ...node(), pan: param() }),
    createPanner() { const p = { ...node(), positionX: param(), positionY: param(), positionZ: param() }; pans.push(p); return p; },
    createBufferSource() { const s = { ...node(), playbackRate: param(1), start(...a) { this.args = a; played.push(this); }, stop() {} }; return s; } };
}
const settle = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
{
  const ctx = context(), asked = [], people = [];
  const steps = createFootsteps({ ctx, output: ctx.createGain(), catalog: () => catalog, base: 'https://host/', random: chance, people: () => people,
    fetcher: async url => { asked.push(String(url).match(/([\w-]+)\.mp3/)[1]); return { ok: true, arrayBuffer: async () => asked.at(-1) }; },
    decodeAudio: async id => { const a = catalog.assets.find(x => x.id === id); return ctx.buffer(1, Math.round(a.duration_s * 48000), 48000, id); } });
  const walker = { state: { e: 0, n: 0, groundY: 2, flying: false, altitude: 0 } }, footing = createFooting({ underfoot: in1835, walker });
  const dt = 1 / 30;
  async function walk(to, v = 1.4, carried = false) { let i = 0; const n0 = ctx.played.length;
    while (walker.state.e < to - 1e-9) { walker.state.e = Math.min(to, walker.state.e + v * dt); steps.frame(footing.read(carried), dt); if (i++ % 8 === 0) { steps.ready(footing); await settle(); } for (const p of ctx.played) p.onended?.(); }
    return ctx.played.length - n0; }
  steps.sync({ enabled: false, year: '1835' }); await walk(3); assert.equal(asked.length, 0, 'nothing fetched with Effects down'); assert.equal(ctx.played.length, 0);
  steps.sync({ enabled: true, year: '1835' }); footing.read(false);
  for (let i = 0; i < 4; i++) { steps.ready(footing); await settle(); }
  assert.equal(asked.length, 2, 'the ground underfoot made ready before the first step'); steps.frame(footing, dt);
  for (const [to, ground] of [[10, 'earth'], [20, 'grass'], [30, 'plank'], [40, 'grass'], [48, 'mud']]) {
    const from = walker.state.e, n = await walk(to);
    assert(Math.abs(n - (to - from) / strideOf(1.4)) <= 2, `${ground}: ${n} steps in ${to - from} m`); assert.equal(steps.state.last.surface, ground);
  }
  assert(steps.state.decodedBytes <= STEPS.bytes && steps.state.surfaces.length <= STEPS.kept, `${steps.state.decodedBytes} bytes of ${steps.state.surfaces}`);
  for (let i = 2; i < ctx.played.length; i++) assert(ctx.played[i].buffer !== ctx.played[i - 1].buffer, 'never the same cut twice running');
  const quiet = async (why, set, carried) => { const keep = { ...walker.state }; Object.assign(walker.state, set); const n = await walk(walker.state.e + 8, 1.4, carried); assert.equal(n, 0, why); Object.assign(walker.state, { flying: keep.flying, altitude: keep.altitude }); };
  await quiet('no steps riding or boating', {}, true); await quiet('none flying', { flying: true }); await quiet('none in the air', { altitude: 3 });
  let n = ctx.played.length; for (let i = 0; i < 60; i++) steps.frame(footing.read(false), dt); assert.equal(ctx.played.length, n, 'none standing');
  walker.state.e = 2; steps.frame(footing.read(false), dt); assert.equal(ctx.played.length, n, 'none put elsewhere');
  for (let i = 0; i < 90; i++) { walker.state.e += .04; steps.frame(null, dt); } assert.equal(ctx.played.length, n, 'none while held');
  await walk(walker.state.e + 1); const loud = steps.state.last.gain; steps.setDuck(.3); await walk(walker.state.e + 2); assert(steps.state.last.gain < loud * .5, 'under speech'); steps.setDuck(1);
  // Another person walking past is heard where they are, on their own stride, and more quietly.
  const who = { e: walker.state.e + 4, n: 0, root: { visible: true, position: { y: 2 } }, gait: { bound: true, phase: 0 } }; people.push(who); n = ctx.played.length;
  for (let i = 0; i < 120; i++) { who.n += 1.3 * dt; who.gait.phase = (who.gait.phase + 1.3 * dt / 1.45) % 1; steps.frame(footing.read(false), dt); if (i % 8 === 0) { steps.ready(footing); await settle(); } for (const p of ctx.played) p.onended?.(); }
  const passed = ctx.played.length - n; assert(passed >= 5 && passed <= 8, `${passed} steps of a passer-by in 5.2 m`); assert(ctx.pans.length === passed && !steps.state.last.own && steps.state.last.gain < STEPS.own * STEPS.near * 1.2);
  steps.sync({ enabled: false, year: '1835' }); assert.equal(steps.state.decodedBytes, 0); steps.dispose();
  for (const g of Object.keys(GROUND)) assert(catalog.assets.some(a => a.runtime_enabled && a.scene_placement?.mode === 'footstep' && a.scene_placement.surface === g), g);
}

// ---- a team going by
assert(swellAt(20) === 1 && swellAt(0) === 1 + PASSING.swell && swellAt(5) > swellAt(8)); assert(airHz(4) === 18000 && airHz(48) < 4300);
assert(wheelsOn({ surface: 'plank' }).boom > 0 && wheelsOn({ surface: 'earth' }).hz < wheelsOn({ surface: 'stone', paving: 'setts' }).hz && wheelsOn({ surface: 'stone', paving: 'woodblock' }).hz < wheelsOn({ surface: 'stone', paving: 'asphalt' }).hz);
{
  const ctx = context(); let t = 0;
  const car = createCarSources({ now: () => t, eye: () => ({ x: 0, y: 5, z: 0 }), rail: () => ({ bodies: () => [{ id: 'horse-car:bus', e: -24 + 2.4 * t / 1000, n: 5 }, { id: 'horse-car:hack', e: 400, n: 0 }], boardable: () => [{ id: 'horse-car:bus', kind: 'omnibus' }] }) });
  const env = { camera: { position: { x: 0, y: 4.9, z: 0 } }, time: { date: '1871-10-08' }, season: 'fall', get transport() { return car(); }, roadAt: e => ({ surface: e < 0 ? 'stone' : 'plank', paving: e < 0 ? 'setts' : null }) };
  const only = { assets: catalog.assets.filter(a => a.scene_placement?.mode === 'moving-transport') };
  const engine = createTransportAudio({ ctx, output: ctx.createGain(), catalog: () => only, environment: () => env, now: () => t, random: () => .5,
    fetcher: async () => ({ ok: true, arrayBuffer: async () => 0 }), decodeAudio: async () => ctx.buffer(1, 48000 * 11) });
  const gains = [], xs = []; let silent = 0;
  for (; t < 20000; t += 250) {
    ctx.currentTime = t / 1000; for (const p of ctx.played) if (!p.over && p.args[0] + p.args[2] <= ctx.currentTime) { p.over = true; p.onended?.(); }
    engine.sync({ enabled: true, year: '1871' }); await settle();
    const s = engine.state.sources; if (t > 2000 && !engine.state.voices.some(k => k.startsWith('horse-car:bus:wood-wagon'))) silent++;
    if (s.length) { gains.push(Math.max(...s.map(x => x.gain))); xs.push(-24 + 2.4 * t / 1000); }
  }
  assert.equal(silent, 0, 'no gap as it goes by'); const top = gains.indexOf(Math.max(...gains)); assert(Math.abs(xs[top]) < 2, 'loudest abreast'); assert(gains[top] > 1.3 * gains[5]);
  const last = ctx.pans.at(-1).positionX.value; assert(last > xs.at(-1) && last < xs.at(-1) + 1.5 + 2.4, 'aimed ahead of the last reading');
  assert(ctx.filters.some(f => f.type === 'peaking' && f.gain.value > 0), 'planks boom'); engine.dispose();
}
console.log('FOOTSTEPS PASS — a step for each stride of ground covered; earth, grass, plank, boards, stone, snow and mud; silent riding, flying, standing, held or put elsewhere; a passer-by on their own gait; a team heard through as it goes by');
