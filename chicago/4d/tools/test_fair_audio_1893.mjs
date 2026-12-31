// T-4416. The 1893 fair heard: the crowd and its feet from the people drawn about the listener, the
// launches under way, the Midway's villages and barkers by place and hour, and the band concerts at the
// Court of Honor's two stands (alternating) and the lake shore's (evenings, from June). No browser,
// network or decode.
import test from 'node:test';
import { musicFor, scoreCueFor } from '../renderers/web/js/recorded-audio.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fairPlacements, bandProgramme, fairSites, heardAt, crowdShare, within, concertNow, launchHeard, trainHeard, createFairAudio,
  FAIR_AUDIO_LIMITS, FAIR_MODES } from '../renderers/web/js/fair-audio-1893.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const catalog = read('renderers/web/audio/catalog.json');
const doc = read('data/context/1893.json');
const placements = fairPlacements(catalog, '1893');

test('both fair tours use the app score from opening through finale, separate from music at the fair', () => {
  for (const [year, id, bed] of [
    ['1893', 'columbian-exposition-fairgrounds', 'score-bed-1904-places'],
    ['1933', 'century-of-progress-fairgrounds', 'score-bed-1904-architecture'],
  ]) {
    const jaunt = read(`data/sidecars/${year}/jaunts/${id}.json`);
    assert.equal(read(`data/sidecars/${year}/jaunts/catalog.json`).jaunts.find(row => row.id === id).music, true);
    const cue = (phase, stop) => scoreCueFor(catalog, { id, phase, stop });
    assert.equal(cue('opening').asset.score_role, 'opening');
    for (const stop of jaunt.stops) {
      const at = cue('atStop', stop.id);
      assert.equal(at.asset.id, bed);
      assert.equal(at.loop, true);
      assert(at.asset.delivery.opus.bytes && at.asset.delivery.aac.bytes);
    }
    assert.equal(cue('outcome').asset.score_role, 'closing');
    assert(!musicFor(catalog, year).some(a => a.id.startsWith('score-')));
  }
});
const sites = fairSites(doc, () => 0);

test('the fair sounds are catalogued, licensed, sourced and hosted', () => {
  assert.deepEqual(['fair-crowd', 'fair-footsteps', 'launch-hum', 'midway-calls'].filter((m) => placements[m]), ['fair-crowd', 'fair-footsteps', 'launch-hum', 'midway-calls']);
  assert.deepEqual(placements.music.map((p) => p.building).sort(), ['midway_16', 'midway_18', 'midway_24']);
  assert.equal(placements.bands.length, 15, 'fifteen band numbers: twelve programmed for 4 July, three repertoire marches (T-4431)');
  // Each band's programme follows the 4 July 1893 programmes: their own pieces, in their order.
  assert.deepEqual(bandProgramme(placements.bands, 'chicago').map((p) => p.asset.id),
    ['band-american-republic-1893', 'band-poet-and-peasant-1893', 'band-jolly-fellows-1893', 'band-nearer-my-god-1893', 'band-belle-of-chicago-1893']);
  assert.deepEqual(bandProgramme(placements.bands, 'iowa').map((p) => p.asset.id),
    ['band-poet-and-peasant-1893', 'band-jolly-fellows-1893', 'band-forge-in-the-forest-1893', 'band-high-school-cadets-1893', 'band-on-parade-1893']);
  assert.deepEqual(bandProgramme(placements.bands, 'cincinnati').map((p) => p.asset.id),
    ['band-espana-1893', 'band-zampa-1893', 'band-awakening-of-the-lion-1893', 'band-american-republic-1893', 'band-william-tell-1893']);
  // T-4431: the Fourth keeps its printed programmes; another day each band plays a programme of the day,
  // eight numbers, half at least its own, the same each time the day comes round, different band to band
  // and day to day, opening with a march where one is to hand.
  assert.deepEqual(bandProgramme(placements.bands, 'chicago', '1893-07-04').map((p) => p.asset.id),
    bandProgramme(placements.bands, 'chicago').map((p) => p.asset.id), 'the Fourth: the printed programme');
  const ids = (band, d) => bandProgramme(placements.bands, band, d).map((p) => p.asset.id);
  const days = ['1893-06-03', '1893-07-08', '1893-08-15', '1893-09-21', '1893-10-28'];
  const seen = new Set();
  for (const band of ['chicago', 'iowa', 'cincinnati']) for (const d of days) {
    const list = ids(band, d), own = new Set(bandProgramme(placements.bands, band).map((p) => p.asset.id));
    assert.equal(list.length, 8, `${band} ${d}: eight numbers`);
    assert.equal(new Set(list).size, 8, `${band} ${d}: no number twice`);
    assert(list.filter((id) => own.has(id)).length >= 4, `${band} ${d}: half its own numbers`);
    assert.deepEqual(ids(band, d), list, `${band} ${d}: the same each time`);
    assert(placements.bands.find((p) => p.asset.id === list[0]).repertoire || !list.some((id) => placements.bands.find((p) => p.asset.id === id).repertoire), `${band} ${d}: a march opens`);
    seen.add(list.join());
  }
  assert.equal(seen.size, 15, 'every band and day its own programme');
  assert(placements.bands.filter((p) => p.repertoire).length === 3 && placements.bands.filter((p) => p.repertoire).every((p) => !p.bands), 'three repertoire marches, named to no band');
  for (const year of ['1871', '1904']) {
    const other = fairPlacements(catalog, year);
    assert.equal(other.music.length + other.bands.length + other.trains.length + Object.keys(other.fireworks).length + Object.keys(other).length - 4, 0, `${year} hears none of the fair`);
  }
  const intake = read('assets/audio/intake.json').assets;
  const licences = fs.readFileSync(path.join(root, 'assets/LICENSES.md'), 'utf8');
  assert.deepEqual(Object.keys(placements.fireworks).sort(), ['finale', 'show'], 'the show and its finale');
  const all = [...Object.values(placements).filter((p) => p?.asset), ...placements.music, ...placements.bands, ...placements.trains, ...Object.values(placements.fireworks)]
    .filter((p, i, xs) => xs.findIndex((q) => q.asset.id === p.asset.id) === i);
  assert.equal(all.length, 28, 'T-4441: three train recordings and the Moving Sidewalk');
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
  assert.equal(concertNow(band, 'lake', '15:00', '1893-07-08'), 'day', 'the Cincinnati Band played the lake shore at 2:30');
  assert.equal(concertNow(band, 'lake', '20:30', '1893-07-08'), 'evening');
  assert.equal(concertNow(band, 'court', '20:30', '1893-05-10'), null, 'no evening concert before the fair kept open at night');
  assert.equal(concertNow(band, 'court', '10:00', '1893-07-08'), null);
  const hum = placements['launch-hum'], eye = { x: 0, y: 1.7, z: 0 };
  assert.equal(launchHeard(hum, [{ x: 8, y: 0, z: 0, speed: 0 }], eye), null, 'a moored launch is silent');
  const under = launchHeard(hum, [{ x: 8, y: 0, z: 0, speed: 3 }, { x: 60, y: 0, z: 0, speed: 3 }], eye);
  assert(under && under.at.x === 8, 'the nearest launch under way');
  // T-4441: the fair's trains, each recording from its own runs' cars, silent at a platform.
  assert.deepEqual(placements.trains.map((p) => p.runs.join('+')).sort(), ['alley+ic', 'cable', 'intramural+electric', 'sidewalk']);
  // T-4441: the Moving Sidewalk heard from the nearest stretch of its loop, never from a train.
  const walk = placements.trains.find((p) => p.runs.includes('sidewalk'));
  assert.ok(trainHeard(walk, [{ kind: 'sidewalk', x: 6, y: 0, z: 0, speed: 2.68 }], eye), 'the Moving Sidewalk running beside you');
  assert.equal(trainHeard(walk, [{ kind: 'intramural', x: 6, y: 0, z: 0, speed: 9 }], eye), null, 'not the Intramural');
  const elec = placements.trains.find((p) => p.runs.includes('intramural')), steam = placements.trains.find((p) => p.runs.includes('alley'));
  assert.equal(trainHeard(elec, [{ kind: 'intramural', x: 10, y: 0, z: 0, speed: 0 }], eye), null, 'a train at its station is silent');
  assert.equal(trainHeard(elec, [{ kind: 'alley', x: 10, y: 0, z: 0, speed: 9 }], eye), null, 'the electric cars do not sound like steam');
  const near = trainHeard(steam, [{ kind: 'ic', x: 30, y: 0, z: 0, speed: 8 }, { kind: 'alley', x: 12, y: 0, z: 0, speed: 8 }], eye);
  assert(near && near.at.x === 12, 'the nearest steam train under way');
  const slow = trainHeard(steam, [{ kind: 'alley', x: 12, y: 0, z: 0, speed: 2 }], eye);
  assert(slow.gain < near.gain, 'harder at speed');
  assert.equal(trainHeard(steam, [{ kind: 'alley', x: 500, y: 0, z: 0, speed: 9 }], eye), null, 'out of reach');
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

test('only shared visitors and matching vehicles cross districts, with approved placement and evidence', () => {
  const downtown = fairPlacements(catalog, '1893_downtown');
  assert.deepEqual(Object.keys(downtown).sort(), ['bands', 'fair-crowd', 'fair-footsteps', 'fireworks', 'music', 'trains']);
  assert.deepEqual(downtown.trains.map(p => p.asset.id), ['train-cable-1893']);
  assert.deepEqual([downtown.bands, downtown.music, downtown.fireworks], [[], [], {}]);
  const shared = fairPlacements(catalog, '1933');
  const intake = read('assets/audio/intake.json').assets;
  const approved = ['crowd-walla-1893', 'fair-footsteps-1893', 'launch-hum-1893', 'train-intramural-1893'];
  assert.deepEqual(catalog.assets.filter(a => a.approved_eras?.includes('1933') && FAIR_MODES.includes(a.scene_placement?.mode))
    .map(a => a.id).sort(), approved);
  assert.deepEqual(Object.keys(shared).sort(), ['bands', 'fair-crowd', 'fair-footsteps', 'fireworks', 'launch-hum', 'music', 'trains']);
  assert.deepEqual([shared.bands, shared.music, shared.fireworks], [[], [], {}]);
  const voices = [shared['fair-crowd'], shared['fair-footsteps'], shared['launch-hum'], ...shared.trains];
  assert.deepEqual(voices.map(p => p.asset.id), approved);
  for (const { asset: a } of voices) {
    assert.equal(a.license, 'CC0-1.0');
    assert.deepEqual(a.approved_eras, a.id === 'crowd-walla-1893' ? ['1812', '1835', '1893', '1933'] : ['1893', '1933']);
    assert.deepEqual(a.approved_eras, intake.find(b => b.id === a.id).approved_eras);
    assert.deepEqual(a.scene_placement.scenes, a.approved_eras);
    for (const override of [{ approved_eras: ['1893'] }, { runtime_enabled: false }, { delivery: {} }, { license: 'unknown' },
      { scene_placement: { ...a.scene_placement, scenes: ['1893'] } }, { id: 'other' }]) {
      const bad = fairPlacements({ assets: [{ ...a, ...override }] }, '1933');
      assert.deepEqual(bad, { music: [], bands: [], fireworks: {}, trains: [] });
    }
  }
});

test('1812 and 1835 outdoor gatherings are quiet for a handful of people and never inherit fair attractions', async () => {
  const ctx = context(), env = { camera: { position: { x: 0, y: 1.5, z: 0 } } };
  const engine = createFairAudio({ ctx, output: ctx.createGain(), catalog: () => catalog,
    environment: () => env, decodeAudio: async () => decoded(5),
    fetcher: async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }) });
  for (const year of ['1812', '1835']) {
    const { 'fair-crowd': crowd, ...rest } = fairPlacements(catalog, year);
    assert.equal(crowd.asset.id, 'crowd-walla-1893');
    assert.deepEqual(rest, { music: [], bands: [], fireworks: {}, trains: [] });
    const step = () => engine.sync({ enabled: true, year, duck: .3 });
    env.settlementCrowd = { people: 4, near: 4 };
    step(); assert.equal(engine.state.loading, 0);
    env.settlementCrowd = { people: 24, near: 15 };
    step(); await flush(); step();
    assert.deepEqual(engine.state.gains, { 'fair-crowd': .027 });
    env.settlementCrowd = null; step(); assert.deepEqual(engine.state.voices, []);
  }
  engine.dispose();
});

test('electric rail and launches follow moving cars in 1933, then yield to the downtown cable car', async () => {
  const ctx = context(), eye = { x: 0, y: 1.5, z: 0 };
  const car = { body: { e: 1, n: 0, y: 0 }, speed: 0 };
  const boat = { e: 0, n: 1, speed: 0, word: 'launch' };
  const other = { e: 1, n: 0, speed: 4 };
  const env = { camera: { position: eye },
    fair1933: { services: [{ cars: () => [car, boat, { ...other, word: 'gondola' }, { ...other, word: 'bus' }] }] },
    fairDowntown: { people: 25, near: 15, trains: [{ kind: 'cable', x: 1, y: 1, z: 0, speed: 3 }] } };
  const engine = createFairAudio({ ctx, output: ctx.createGain(), catalog: () => catalog,
    environment: () => env, decodeAudio: async () => decoded(5),
    fetcher: async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }) });
  const step = (year = '1933', duck = 1) => engine.sync({ enabled: true, year, duck, scorePlaying: true });
  step(); assert.equal(engine.state.loading, 0);
  boat.speed = 3; car.speed = -5; car.id = 'crt_local_1';
  step(); await flush(); step();
  const train = 'train:train-intramural-1893';
  assert.deepEqual(engine.state.voices.sort(), ['launch-hum', train]);
  const level = engine.state.gains[train];
  car.id = 'ic_suburban_local';
  step('1933', .3); assert(Math.abs(engine.state.gains[train] - level * .3) < .001);
  car.word = 'streetcar'; car.id = 'a'; boat.speed = 0;
  step(); assert.deepEqual(engine.state.voices, [train]);
  car.body.e = 500;
  step(); assert.deepEqual(engine.state.voices, []);
  step('1893_downtown'); await flush(); step('1893_downtown');
  assert.deepEqual(engine.state.voices.sort(), ['fair-crowd', 'fair-footsteps', 'train:train-cable-1893']);
  engine.dispose();
});

test('1933 hears visitors on the walk, quiets under narration, and fades below the Sky Ride', async () => {
  const ctx = context(), requests = [], eye = { x: 12, y: 1.7, z: -12 };
  let fair = { people: 0, near: 0 };
  const engine = createFairAudio({ ctx, output: ctx.createGain(), catalog: () => catalog,
    environment: () => ({ camera: { position: eye }, groundAt: () => 0, fair1933: fair,
      get fair1893() { throw Error('1933 must not read the other fair'); } }),
    decodeAudio: async () => decoded(5),
    fetcher: async url => {
      requests.push(String(url).split('/').pop());
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) };
    } });
  const step = (duck = 1) => engine.sync({ enabled: true, year: '1933', duck, scorePlaying: true });
  step(); assert.deepEqual(requests, [], 'empty walks require no audio');
  fair = { people: 30, near: 15 };
  step(); await flush(); step();
  assert.deepEqual(requests.sort(), ['crowd-walla-1893.mp3', 'fair-footsteps-1893.mp3']);
  assert.deepEqual(engine.state.gains, { 'fair-crowd': .09, 'fair-footsteps': .12 });
  step(.3);
  assert.deepEqual(engine.state.gains, { 'fair-crowd': .027, 'fair-footsteps': .036 });
  eye.y = 18; step();
  assert.deepEqual(engine.state.voices, ['fair-crowd']);
  assert(engine.state.gains['fair-crowd'] < .09);
  eye.y = 60; step(); assert.deepEqual(engine.state.voices, []);
  eye.y = 1.7; step(); assert.equal(engine.state.voices.length, 2);
  fair = null; step(); assert.deepEqual(engine.state.voices, []);
  fair = { people: 30, near: 15 };
  step(); assert.equal(engine.state.loading, 2);
  engine.sync({ enabled: false, year: '1933' });
  assert.equal(engine.state.loading, 0);
  await flush(); step(); await flush(); step();
  assert.equal(engine.state.voices.length, 2, 'mute during a load does not strand the recordings');
  engine.sync({ enabled: true, year: '1904' });
  assert.equal(engine.state.decodedBytes, 0);
  assert.deepEqual(engine.state.voices, []);
  engine.dispose();
});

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
  engine.sync({ enabled: true, year: '1893', scorePlaying: true });
  assert(!engine.state.voices.includes('cairo-street-1893'), 'no competing Midway music over the tour');
  assert(engine.state.voices.includes('fair-crowd') && engine.state.voices.includes('midway-calls'));
  await step();
  assert(engine.state.voices.includes('cairo-street-1893'), 'the Midway returns when the score ends');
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
  const beforeConcert = requests.length;
  for (const t of [0, 2, 4]) {
    ctx.currentTime = t;
    engine.sync({ enabled: true, year: '1893', scorePlaying: true });
    await flush();
  }
  assert.equal(requests.length, beforeConcert, 'no band is fetched under a Jaunt score');
  assert.equal(engine.state.playing.length, 0);
  for (let t = 4; t < 140; t += 0.25) {
    ctx.currentTime = t; engine.sync({ enabled: true, year: '1893' }); await flush();
    for (const s of ctx.sources) if (!s.loop && s.args && !s.seen) { s.seen = true; stands.push(Math.round(s.to.to.to.positionX.value)); }
  }
  assert(stands.length >= 3, `${stands.length} numbers in 140 s`);
  assert(stands.every((x, i) => i === 0 || x !== stands[i - 1]), `the stands alternate (${stands})`);
  // The south stand is the Chicago Band's, the north the Iowa State Band's; each plays its own pieces.
  const south = [...sites.court].sort((p, q) => p.n - q.n)[0];
  const heardBands = new Set();
  for (let t = 140; t < 400; t += 0.25) {
    ctx.currentTime = t; engine.sync({ enabled: true, year: '1893' }); await flush();
    for (const n of engine.state.playing) heardBands.add(`${n.band}:${n.piece}`);
  }
  for (const k of heardBands) {
    const [band, piece] = k.split(':');
    assert(bandProgramme(placements.bands, band, time.date).some((p) => p.asset.id === piece), `${piece} is on the ${band} programme for ${time.date}`);
  }
  assert([...heardBands].some((k) => k.startsWith('chicago:')) && [...heardBands].some((k) => k.startsWith('iowa:')), `both court bands play (${[...heardBands]})`);
  assert(south.n < Math.max(...sites.court.map((c) => c.n)));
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

// T-4428: the fireworks' reports, held to the show's clock and late by the sound's travel.
test('the fireworks are heard with their bursts, late by distance, the finale in its last minute', async () => {
  const ctx = context(), output = ctx.createGain();
  const at = { x: 5450, y: 180, z: 11570 };
  let eye = { x: 5150, y: 1.7, z: 11570 }, fw = { on: true, clock: 10, finale: false, at };
  const env = () => ({ camera: { position: eye }, groundAt: () => 0, time: { hhmm: '21:10', date: '1893-07-08' },
    fair1893: { doc, people: 0, near: 0, launches: [], fireworks: fw } });
  const engine = createFairAudio({ ctx, output, catalog: () => catalog, environment: env,
    decodeAudio: async (bytes) => decoded(bytes.byteLength / 100),
    fetcher: async (url) => { const a = catalog.assets.find((x) => String(url).endsWith(x.url));
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(Math.round(a.duration_s * 100)) }; } });
  const step = async () => { engine.sync({ enabled: true, year: '1893' }); await flush(); engine.sync({ enabled: true, year: '1893' }); };
  const d = Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z), late = d / 343;
  // Before the first reports have crossed the water: nothing yet.
  fw = { ...fw, clock: late * .5 }; await step();
  assert(!engine.state.voices.some((k) => k.startsWith('fireworks')), 'not before the sound arrives');
  fw = { ...fw, clock: 10 }; ctx.currentTime = 3; await step();
  assert(engine.state.voices.includes('fireworks:show'), engine.state.voices.join());
  const show = ctx.sources.filter((s) => s.loop && s.args).at(-1);
  const dur = placements.fireworks.show.asset.duration_s;
  assert(Math.abs(show.args[1] - (((10 - late) % dur) + dur) % dur) < 1e-6, `started at the show's place less ${late.toFixed(2)} s (${show.args[1]})`);
  // Kept in step: a small drift is let be, a jump restarts it in its place.
  ctx.currentTime = 3.2; fw = { ...fw, clock: 10.2 }; await step();
  assert.equal(ctx.sources.filter((s) => s.loop && s.args).length, 1, 'in step: not restarted');
  fw = { ...fw, clock: 18 }; await step();
  assert.equal(ctx.sources.filter((s) => s.loop && s.args).length, 2, 'a jump in the show clock restarts it in place');
  // Farther off, quieter; out of hearing, silent.
  const near = engine.state.gains['fireworks:show'];
  eye = { x: 3900, y: 1.7, z: 11570 }; await step();
  assert(engine.state.gains['fireworks:show'] < near, 'quieter from the Court of Honor');
  eye = { x: 1500, y: 1.7, z: 11570 }; await step();
  assert(!engine.state.voices.includes('fireworks:show'), 'out of hearing past 3.2 km');
  // The finale has its own recording; the show's ends with it.
  eye = { x: 5150, y: 1.7, z: 11570 }; fw = { ...fw, finale: true, clock: 3570 }; await step(); await step();
  assert(engine.state.voices.includes('fireworks:finale') && !engine.state.voices.includes('fireworks:show'), engine.state.voices.join());
  fw = { ...fw, on: false }; await step();
  assert(!engine.state.voices.some((k) => k.startsWith('fireworks')), 'silent when the show is over');
  engine.dispose();
});
