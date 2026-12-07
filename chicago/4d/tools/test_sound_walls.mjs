// T-4037. The town's sounds heard through the walls between: a building the listener walked into,
// a stockade, a covered tunnel and a closed cab, each with its openings; a building standing
// between the listener and a source; eased in and out over the place; a bounded number of line
// tests a tick. And the 1871 city layer heard through them. No browser, network or decode.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSoundWalls, wallsHeard, portalShare, outwardNormal, segmentThrough, mixMuffle, openness,
  CLEAR, SOUND_WALLS } from '../renderers/web/js/sound-walls.js';
import { createCityAudio, clockMinutes } from '../renderers/web/js/city-audio.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
// three's world from local E/N: x = e, z = -n.
const P = (e, n, y = 1.6) => ({ x: e, y, z: -n });
const rect = (e0, n0, e1, n1) => [[e0, n0], [e1, n0], [e1, n1], [e0, n1]];
// A house 10 x 10 m, 9 m tall, its front door on the north face at (5, 10); a stockade 40 x 40 m with
// a gate on its east side; the walls settled in (`settle` ticks to ease all the way in or out).
function town({ door = 0, gate = 0, special = () => null, near = null } = {}) {
  const obstacles = [
    { id: 'house', pts: rect(0, 0, 10, 10), top: 9, kind: 'building' },
    { id: 'fort', pts: rect(100, 0, 140, 40), top: 3.6, kind: 'enclosure' },
    { id: 'shed', pts: rect(30, 0, 34, 10), top: 4, kind: 'building' },
  ];
  const state = { door, gate };
  const walls = createSoundWalls({ obstacles: () => obstacles, stamp: () => 1, special, near,
    openings: (id) => (id === 'house' ? [{ e: 5, n: 10, open: state.door }] : id === 'fort' ? [{ e: 140, n: 20, open: state.gate }] : []),
    now: () => 0 });
  return { walls, state };
}
const settle = (walls, at, n = 20) => { for (let i = 0; i < n; i++) walls.tick(at); };

test('the geometry: a line through a building, a face\'s outward normal, an opening facing the source', () => {
  const box = rect(0, 0, 10, 10);
  assert.deepEqual(segmentThrough([-5, 5], [15, 5], box), { t0: 0.25, t1: 0.75 });
  assert.equal(segmentThrough([-5, 15], [15, 15], box), null, 'a line past it');
  assert.deepEqual(segmentThrough([5, 5], [15, 5], box), { t0: 0, t1: 0.5 }, 'from inside it');
  assert.deepEqual(outwardNormal(box, 5, 10).map((v) => Math.round(v) + 0), [0, 1], 'the north face looks north');
  assert.deepEqual(outwardNormal(box, 0, 4).map((v) => Math.round(v) + 0), [-1, 0], 'the west face looks west');
  const place = { kind: 'building', openings: [{ e: 5, n: 10, ne: 0, nn: 1, open: 1 }] };
  const front = portalShare(place, 5, 9, [5, 40]), back = portalShare(place, 5, 9, [5, -40]);
  assert(front > 0.85 && back < 0.15, `the door lets in the street it faces (${front.toFixed(2)}), not the yard behind (${back.toFixed(2)})`);
  assert(portalShare(place, 5, 9, [5, 40]) > portalShare(place, 5, 1, [5, 40]), 'the nearer the door, the more of it');
  assert.equal(portalShare({ ...place, openings: [{ ...place.openings[0], open: 0 }] }, 5, 9, [5, 40]), 0, 'shut, nothing');
  const half = mixMuffle({ gain: 0.2, hz: 500 }, 0.5);
  assert(half.gain > 0.2 && half.gain < 1 && half.hz > 500 && half.hz < CLEAR.hz);
  assert.equal(openness({ swing: 0.4 }), 0.4);
  assert.equal(openness({ state: 'open' }), 1);
  assert.equal(openness({ state: 'closed', running: { action: { id: 'open' }, t: 0.25 } }), 0.25);
  assert.equal(openness({ state: 'open', running: { action: { id: 'close' }, t: 0.25 } }), 0.75);
});

test('out of doors with nothing between, everything is heard as it is', () => {
  const { walls } = town();
  settle(walls, P(50, 50));
  assert.deepEqual(walls.heard(null), CLEAR, 'the bed');
  assert.deepEqual(walls.heard(P(60, 50)), CLEAR, 'a team across the street');
  assert.equal(walls.state.place, null);
  assert.deepEqual(wallsHeard(null, P(1, 1)), CLEAR, 'no walls at all: clear');
  assert.deepEqual(wallsHeard(() => { throw Error('gone'); }, P(1, 1)), CLEAR, 'a broken walls layer: clear, never thrown');
});

test('inside a house with its door shut the street is muffled, quieter and dulled; the door open toward it lets it in', () => {
  const { walls, state } = town();
  const inside = P(5, 8), street = P(5, 30);
  settle(walls, inside);
  assert.deepEqual(walls.state.place, { kind: 'building', id: 'house', openings: 1, open: 0 });
  const shut = walls.heard(street), bed = walls.heard(null);
  assert(Math.abs(shut.gain - SOUND_WALLS.rooms.building.gain) < 0.01 && shut.hz < 600, `shut: ${JSON.stringify(shut)}`);
  assert(Math.abs(bed.gain - shut.gain) < 0.01, 'the bed through the same walls');
  assert.deepEqual(walls.heard(P(3, 3)), CLEAR, 'a sound in the same room is heard as it is');
  state.door = 1; walls.tick(inside);
  const open = walls.heard(street), yard = walls.heard(P(5, -30));
  assert(open.gain > 0.6 && open.hz > 4000, `the open door toward the street: ${JSON.stringify(open)}`);
  assert(yard.gain < open.gain - 0.3 && yard.hz < open.hz / 3, `the yard behind the house stays muffled: ${JSON.stringify(yard)}`);
  walls.tick(P(5, 2));
  const deep = walls.heard(street);
  assert(deep.gain < open.gain && deep.hz < open.hz, 'further in from the open door, less of the street');
});

test('walking out brings the street back over about a second, never at once', () => {
  const { walls } = town();
  settle(walls, P(5, 8));
  const street = P(5, 30), out = P(5, 14);
  const steps = [];
  for (let i = 0; i < 8; i++) { walls.tick(out); steps.push(walls.heard(street).gain); }
  assert(steps[0] < 0.7, `one tick (a quarter second) out it is still mostly muffled: ${steps[0].toFixed(2)}`);
  for (let i = 1; i < steps.length; i++) assert(steps[i] >= steps[i - 1], 'rising every tick');
  assert(steps[5] > 0.95, `a second and a half out it is back: ${steps[5].toFixed(3)}`);
  settle(walls, out);
  assert.deepEqual(walls.heard(street), CLEAR, 'and then clear');
  assert.equal(walls.state.inside, 0);
  // And in again: eased the same way.
  walls.tick(P(5, 8));
  assert(walls.heard(street).gain > 0.5, 'stepping in is eased too');
});

test('a building between the listener and a source muffles it; above the roofs or the source in its own building does not', () => {
  const { walls } = town();
  settle(walls, P(5, 20));
  const behind = walls.heard(P(5, -20));
  assert.deepEqual(behind, SOUND_WALLS.between.building, 'a team behind the house');
  assert.deepEqual(walls.heard(P(40, -20)), CLEAR, 'a team in the clear to one side');
  const two = walls.heard(P(40, 5)); // from (5, 20) to (40, 5) the line passes the shed
  assert(two.gain <= SOUND_WALLS.between.building.gain, 'the shed between');
  settle(walls, P(5, 20, 40));
  assert.deepEqual(walls.heard(P(5, -20, 40)), CLEAR, 'flying over the roofs, nothing stands between');
  settle(walls, P(5, 20));
  assert.deepEqual(walls.heard(P(5, 5, 4)), CLEAR, 'a fire in the building itself is heard through its burning walls');
  // Behind two buildings is quieter than behind one, never below the cap's two.
  settle(walls, P(-10, 5));
  const one = walls.heard(P(20, 5)), both = walls.heard(P(40, 5));
  assert(both.gain < one.gain, 'behind the house and the shed');
});

test('a stockade muffles less than a house; its gate open toward the street lets it in', () => {
  const { walls, state } = town();
  settle(walls, P(130, 20));
  assert.equal(walls.state.place.kind, 'enclosure');
  const shut = walls.heard(P(170, 20));
  assert(shut.gain > SOUND_WALLS.rooms.building.gain && shut.gain <= SOUND_WALLS.rooms.enclosure.gain + 1e-9, `pickets: ${JSON.stringify(shut)}`);
  state.gate = 1; walls.tick(P(136, 20));
  assert(walls.heard(P(170, 20)).gain > shut.gain + 0.15, 'the gate open toward it, near it');
  assert.deepEqual(walls.heard(P(110, 10)), CLEAR, 'the parade inside is the same place');
  // Outside: a sound inside the stockade comes out through its open gate toward the listener.
  state.gate = 0; settle(walls, P(170, 20));
  const inShut = walls.heard(P(130, 20)); state.gate = 1; walls.tick(P(170, 20));
  const inOpen = walls.heard(P(130, 20));
  assert(inShut.gain < 1 && inOpen.gain > inShut.gain, `out of the fort through its gate: ${inShut.gain} -> ${inOpen.gain}`);
});

test('a covered tunnel and a closed cab are places the scene names, with their own openings', () => {
  let where = null;
  const portals = [{ e: 0, n: 0, ne: -1, nn: 0, open: 1 }, { e: 200, n: 0, ne: 1, nn: 0, open: 1 }];
  const { walls } = town({ special: () => where });
  where = { kind: 'tunnel', id: 'washington', openings: portals };
  settle(walls, P(100, 0, -6));
  const mid = walls.heard(P(100, 30, 1.6));
  assert(mid.gain < 0.2 && mid.hz < 400, `under the river, the street above is far off: ${JSON.stringify(mid)}`);
  walls.tick(P(196, 0, -3));
  const mouth = walls.heard(P(230, 0, 1.6));
  assert(mouth.gain > 0.6, `at the portal the street out beyond it comes in: ${mouth.gain}`);
  where = { kind: 'cab', id: 'cab', openings: [{ e: 60, n: 60, open: 0 }] };
  settle(walls, P(60, 60, 2));
  const cabShut = walls.heard(P(70, 60));
  where = { kind: 'cab', id: 'cab', openings: [{ e: 60, n: 60, open: 1 }] };
  walls.tick(P(60, 60, 2));
  assert(cabShut.gain === SOUND_WALLS.rooms.cab.gain && walls.heard(P(70, 60)).gain > cabShut.gain + 0.2, 'the carriage door open lets the street in');
});

test('outlines indexed elsewhere (the 1871 city\'s cells) are met too, and the line tests a tick are bounded', () => {
  const rows = [{ pts: rect(200, 0, 210, 10), base: 0, h: 8 }];
  const { walls } = town({ near: (e, n) => (e > 180 && e < 230 && n > -40 && n < 40 ? rows : []) });
  settle(walls, P(205, 20));
  assert.deepEqual(walls.heard(P(205, -20)), SOUND_WALLS.between.building, 'behind a context row (base + eave)');
  settle(walls, P(205, 5));
  assert.equal(walls.state.place.kind, 'building', 'and walked into');
  // The context rows, indexed apart from the scene's structures.
  const rowsWalls = createSoundWalls({ context: () => [{ pts: rect(300, 0, 310, 10), top: 12 }], contextStamp: () => 'a', now: () => 0 });
  settle(rowsWalls, P(305, 20));
  assert.deepEqual(rowsWalls.heard(P(305, -20)), SOUND_WALLS.between.building, 'behind a context row');
  // Twenty sources in twenty cells: the budget tests sixteen, the rest are heard through the room alone.
  settle(walls, P(50, 50));
  for (let i = 0; i < 20; i++) walls.heard(P(60 + i * 5, 50));
  assert.equal(walls.state.tests, SOUND_WALLS.budget);
  const before = walls.state.tested;
  for (let i = 0; i < 20; i++) walls.heard(P(60 + i * 5, 50));
  assert.equal(walls.state.tested, before, 'asked again in the same tick: answered from the cache or the room, no new test');
});

// A Web Audio stand-in, as test_city_audio_1871.mjs keeps one.
const param = () => ({ value: 0, setValueAtTime(v) { this.value = v; }, setTargetAtTime(v) { this.value = v; }, linearRampToValueAtTime(v) { this.value = v; }, cancelScheduledValues() {} });
function context() {
  const filters = [];
  const node = () => ({ connect(to) { this.to = to; }, disconnect() {}, gain: param() });
  return { currentTime: 0, filters, createGain: node,
    createPanner() { return { ...node(), positionX: param(), positionY: param(), positionZ: param() }; },
    createBiquadFilter() { const f = { ...node(), frequency: param(), Q: param() }; filters.push(f); return f; },
    createBufferSource() { return { ...node(), playbackRate: param(), start() {}, stop() {} }; },
    createBuffer(ch, n, sr) { const d = new Float32Array(n); return { numberOfChannels: ch, length: n, sampleRate: sr, duration: n / sr, getChannelData: () => d }; } };
}
const decoded = (seconds) => { const d = new Float32Array(Math.round(seconds * 48000)); return { numberOfChannels: 1, length: d.length, sampleRate: 48000, duration: seconds, getChannelData: () => d }; };
const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };

test('1871: the crowd and the fire beside a house are heard through its walls from inside it', async () => {
  const catalog = read('renderers/web/audio/catalog.json');
  const run = async (walls) => {
    const ctx = context(), output = ctx.createGain();
    const city = { fire: { minute: clockMinutes('1871-10-08T23:00'), sources: [{ x: 5, y: 6, z: -40, heat: 1, area: 300, d: 32 }], far: 0.5, nearest: 32 },
      crowd: { people: 12, runners: 4, frontM: 32, minute: clockMinutes('1871-10-08T23:00') } };
    const engine = createCityAudio({ ctx, output, catalog: () => catalog, walls,
      environment: () => ({ camera: { position: P(5, 8) }, groundAt: () => 3, city1871: city }),
      decodeAudio: async (bytes) => decoded(bytes.byteLength / 100),
      fetcher: async (url) => { const a = catalog.assets.find((x) => String(url).endsWith(x.url));
        return { ok: true, arrayBuffer: async () => new ArrayBuffer(Math.round(a.duration_s * 100)) }; } });
    engine.sync({ enabled: true, year: '1871' }); await flush(); engine.sync({ enabled: true, year: '1871' });
    return { gains: engine.state.gains, tops: ctx.filters.map((f) => f.frequency.value) };
  };
  const open = await run(null);
  const { walls } = town();
  settle(walls, P(5, 8));
  const shut = await run(walls);
  for (const k of ['fire-roar', 'fire-crowd', 'open-wind']) {
    assert(open.gains[k] > 0, `${k} heard out of doors`);
    assert(Math.abs(shut.gains[k] - open.gains[k] * SOUND_WALLS.rooms.building.gain) < 0.002, `${k}: ${open.gains[k]} -> ${shut.gains[k]}`);
  }
  assert(Math.max(...shut.tops) <= SOUND_WALLS.rooms.building.hz + 1, `every voice's top taken off: ${shut.tops}`);
  assert(Math.max(...open.tops) > 5000, 'out of doors the roar keeps its top');
});
