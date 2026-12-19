// T-4416. The 1893 fair heard: the crowd and its feet from the people drawn about the listener, the
// launches under way, the Midway's villages and barkers by place and hour, and the band concerts at the
// Court of Honor's two stands (alternating) and the lake shore's (evenings, from June). No browser,
// network or decode.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fairPlacements, fairSites, heardAt, crowdShare, within, concertNow, launchHeard, createFairAudio,
  FAIR_AUDIO_LIMITS } from '../renderers/web/js/fair-audio-1893.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const catalog = read('renderers/web/audio/catalog.json');
const doc = read('data/context/1893.json');
const placements = fairPlacements(catalog, '1893');
const sites = fairSites(doc, () => 0);

test('the fair sounds are catalogued, licensed, sourced, hosted and only for 1893', () => {
  assert.deepEqual(['fair-crowd', 'fair-footsteps', 'launch-hum', 'midway-calls'].filter((m) => placements[m]), ['fair-crowd', 'fair-footsteps', 'launch-hum', 'midway-calls']);
  assert.deepEqual(placements.music.map((p) => p.building).sort(), ['midway_16', 'midway_18', 'midway_24']);
  assert.deepEqual(placements.bands.map((p) => p.asset.id).sort(), ['band-belle-of-chicago-1893', 'band-on-parade-1893']);
  for (const year of ['1871', '1904', '1933', '1893_downtown']) {
    const other = fairPlacements(catalog, year);
    assert.equal(other.music.length + other.bands.length + Object.keys(other).length - 2, 0, `${year} hears none of the fair`);
  }
  const intake = read('assets/audio/intake.json').assets;
  const licences = fs.readFileSync(path.join(root, 'assets/LICENSES.md'), 'utf8');
  const all = [...Object.values(placements).filter((p) => p?.asset), ...placements.music, ...placements.bands]
    .filter((p, i, xs) => xs.findIndex((q) => q.asset.id === p.asset.id) === i);
  assert.equal(all.length, 9);
  for (const p of all) {
    const a = p.asset;
    assert(a.license === 'CC0-1.0' || /^Public domain/.test(a.license), `${a.id}: CC0 or public domain`);
    assert(fs.existsSync(path.join(root, a.original)) && fs.existsSync(path.join(root, a.evidence)), `${a.id}: original and evidence kept`);
    assert(licences.includes(a.original.replace(/^assets\//, '')), `${a.id}: original in LICENSES.md`);
    assert(licences.includes(a.evidence.replace(/^assets\//, '')), `${a.id}: evidence in LICENSES.md`);
    assert.deepEqual(intake.find((x) => x.id === a.id).scene_placement, a.scene_placement, 'catalogue mirrors intake');
    assert(a.duration_s <= FAIR_AUDIO_LIMITS.sourceSeconds, `${a.id}: within the fair's source budget`);
    assert(fs.existsSync(path.join(root, 'renderers/web/audio', a.url)), `${a.id}: delivery encoded`);
  }
});

test('the places: three Midway villages, the barkers\' show fronts, the Court of Honor\'s two stands and the lake shore\'s', () => {
  for (const id of ['midway_16', 'midway_18', 'midway_24', ...placements['midway-calls'].fronts]) assert(sites.buildings.has(id), id);
  assert.equal(sites.court.length, 2, 'two band stands in the Court of Honor');
  // East of the Administration Building (Report of the President p. 219).
  const admin = doc.fair_landmark;
  for (const s of sites.court) assert(s.e > admin.e && Math.hypot(s.e - admin.e, s.n - admin.n) < 200, `court stand at ${s.e.toFixed(0)},${s.n.toFixed(0)}`);
  // East of the centre of Manufactures, on the lake shore (p. 248).
  const man = sites.buildings.get('manufactures_liberal_arts');
  assert(sites.lake && sites.lake.e > man.e + 100 && Math.abs(sites.lake.n - man.n) < 120, 'the lake shore stand');
});

test('levels by distance, crowd, hour and date', () => {
  const p = { gain: .3, half_m: 20, max_distance_m: 150 };
  assert(heardAt(p, 0).gain > heardAt(p, 40).gain && heardAt(p, 40).gain > heardAt(p, 120).gain);
  assert(heardAt(p, 5).lowpassHz > heardAt(p, 120).lowpassHz, 'the top dulls with distance');
  assert.equal(heardAt(p, 150), null);
  const crowd = placements['fair-crowd'];
  assert.equal(crowdShare(crowd, 2), 0, 'a pair is not a crowd');
  assert.equal(crowdShare(crowd, crowd.people_full), 1);
  assert(within('21:30', [['09:00', '23:00']]) && !within('23:30', [['09:00', '23:00']]) && !within('07:00', [['09:00', '23:00']]));
  const band = placements.bands[0];
  assert.equal(concertNow(band, 'court', '15:00', '1893-07-08'), 'day');
  assert.equal(concertNow(band, 'court', '20:30', '1893-07-08'), 'evening');
  assert.equal(concertNow(band, 'lake', '15:00', '1893-07-08'), null, 'the lake shore stand plays in the evening');
  assert.equal(concertNow(band, 'lake', '20:30', '1893-07-08'), 'evening');
  assert.equal(concertNow(band, 'court', '20:30', '1893-05-10'), null, 'no evening concert before the fair kept open at night');
  assert.equal(concertNow(band, 'court', '10:00', '1893-07-08'), null);
  const hum = placements['launch-hum'], eye = { x: 0, y: 1.7, z: 0 };
  assert.equal(launchHeard(hum, [{ x: 8, y: 0, z: 0, speed: 0 }], eye), null, 'a moored launch is silent');
  const under = launchHeard(hum, [{ x: 8, y: 0, z: 0, speed: 3 }, { x: 60, y: 0, z: 0, speed: 3 }], eye);
  assert(under && under.at.x === 8, 'the nearest launch under way');
});

// A Web Audio stand-in (as tools/test_city_audio_1871.mjs).
const param = () => ({ value: 0, setValueAtTime(v) { this.value = v; }, setTargetAtTime(v) { this.value = v; } });
function context() {
  const sources = [];
  const node = () => ({ connect(to) { this.to = to; }, disconnect() { this.disconnected = true; }, gain: param() });
  return { currentTime: 0, sources, createGain: node,
    createPanner() { return { ...node(), positionX: param(), positionY: param(), positionZ: param() }; },
    createBiquadFilter() { return { ...node(), frequency: param(), Q: param() }; },
    createBufferSource() { const s = { ...node(), start(...args) { this.args = args; }, stop(t) { this.stopAt = t ?? 0; } }; sources.push(s); return s; } };
}
const decoded = (seconds) => ({ numberOfChannels: 1, length: Math.round(seconds * 48000), sampleRate: 48000, duration: seconds });
const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };

test('the engine plays what is near at its hour, alternates the court bands, and stays in budget', async () => {
  const ctx = context(), output = ctx.createGain(), requests = [];
  const cairo = sites.buildings.get('midway_18');
  // On the Midway's walk in front of the Street in Cairo.
  let eye = { x: cairo.x, y: 1.7, z: 11105 }, time = { hhmm: '21:30', date: '1893-07-08' };
  let fair = { doc, people: 20, near: 8, launches: [] };
  const env = () => ({ camera: { position: eye }, groundAt: () => 0, time, fair1893: fair });
  const engine = createFairAudio({ ctx, output, catalog: () => catalog, environment: env,
    decodeAudio: async (bytes) => decoded(bytes.byteLength / 100),
    fetcher: async (url) => { requests.push(String(url));
      const a = catalog.assets.find((x) => String(url).endsWith(x.url));
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(Math.round(a.duration_s * 100)) }; } });
  engine.sync({ enabled: true, year: '1871' });
  assert.equal(requests.length, 0, 'another year fetches nothing');
  const step = async () => { engine.sync({ enabled: true, year: '1893' }); await flush(); engine.sync({ enabled: true, year: '1893' }); };
  await step();
  const v = engine.state.voices;
  for (const k of ['fair-crowd', 'fair-footsteps', 'cairo-street-1893', 'midway-calls']) assert(v.includes(k), `${k} on the Midway at 21:30 (${v})`);
  assert(!v.includes('java-gamelan-1893'), 'the Javanese village is out of reach from Cairo Street');
  assert(!v.some((k) => k.startsWith('band:')), 'no band on the Midway');
  // After the Midway closes: only the people.
  time = { hhmm: '23:30', date: '1893-07-08' }; await step();
  assert.deepEqual(engine.state.voices.sort(), ['fair-crowd', 'fair-footsteps']);
  // Nobody about: silence.
  fair = { ...fair, people: 0, near: 0 }; await step();
  assert.deepEqual(engine.state.voices, []);
  // Between the Court of Honor's stands on a July evening: the two bands take the numbers in turn.
  const [a, b] = sites.court;
  eye = { x: (a.x + b.x) / 2, y: 1.7, z: (a.z + b.z) / 2 }; time = { hhmm: '20:00', date: '1893-07-08' };
  const stands = [];
  for (let t = 0; t < 140; t += 0.25) {
    ctx.currentTime = t; engine.sync({ enabled: true, year: '1893' }); await flush();
    for (const s of ctx.sources) if (!s.loop && s.args && !s.seen) { s.seen = true; stands.push(Math.round(s.to.to.to.positionX.value)); }
  }
  assert(stands.length >= 3, `${stands.length} numbers in 140 s`);
  assert(stands.every((x, i) => i === 0 || x !== stands[i - 1]), `the stands alternate (${stands})`);
  assert(engine.state.decodedBytes <= FAIR_AUDIO_LIMITS.decodedBytes, `${engine.state.decodedBytes} bytes decoded`);
  // A launch under way, heard; moored, silent.
  fair = { ...fair, launches: [{ x: eye.x + 6, y: 0, z: eye.z, speed: 2.5 }] }; await step();
  assert(engine.state.voices.includes('launch-hum'));
  fair = { ...fair, launches: [{ x: eye.x + 6, y: 0, z: eye.z, speed: 0 }] }; await step();
  assert(!engine.state.voices.includes('launch-hum'));
  engine.sync({ enabled: false, year: '1893' });
  assert.deepEqual(engine.state.voices, [], 'Ambience off: silent');
  engine.dispose();
});
