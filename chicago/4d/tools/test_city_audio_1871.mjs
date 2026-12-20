// T-3865. 1871 and the Great Fire heard: the fire's roar and crackle by distance on the fire clock,
// crowd talk and fire-night shouting from the people drawn about the listener, the Court House bell,
// the 1871 teams and river. No browser, network or decode.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cityPlacements, fireRoar, fireCrackle, smoulder, openWind, crowdLevels, bellWindow, bellRound, bellHeard, clockMinutes,
  createCityAudio, CITY_AUDIO_LIMITS, FALL_MODES, ENGINE_MODES, fallHeard, timberRoar, steamerPump, whistleGap, shovelHeard, standsHum } from '../renderers/web/js/city-audio.js';
import { transportCandidates } from '../renderers/web/js/transport-audio.js';
import { hoofCandidates, hoofRecording } from '../renderers/web/js/hoof-contact-events.js';
import { waterKind, windGain, roamCueFor } from '../renderers/web/js/recorded-audio.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const catalog = read('renderers/web/audio/catalog.json');
const placements = cityPlacements(catalog, '1871');
const TEAMS = read('data/transport/driven/loops.json').rows.filter((r) => r.scene === '1871').map((r) => r.id);
const src = (d, heat = 1, area = 300) => ({ x: d, y: 6, z: 0, heat, area, d });

test('the 1871 city sounds are catalogued, CC0, sourced and only for 1871', () => {
  assert.deepEqual(Object.keys(placements).sort(), ['ball-bat', 'ball-bat-down', 'ball-bounce', 'ball-call', 'ball-catch', 'ball-cheer', 'collapse-chimney', 'collapse-frame', 'collapse-masonry', 'collapse-whoosh',
    'crowd-talk', 'engine-chuff', 'engine-cock', 'engine-valve', 'engine-whistle', 'fire-crackle', 'fire-crowd', 'fire-roar', 'fire-timber', 'open-wind', 'salvage-shovel', 'steamer-pump', 'steamer-whistle', 'struck-bell']);
  assert.deepEqual(cityPlacements(catalog, '1904'), {});
  assert.deepEqual(cityPlacements(catalog, '1835'), {});
  const intake = read('assets/audio/intake.json').assets;
  for (const p of Object.values(placements)) {
    const a = p.asset;
    assert.equal(a.license, 'CC0-1.0', a.id);
    assert.deepEqual(a.approved_eras, ['1871'], `${a.id} is approved for 1871 only`);
    assert.match(a.source_url, /^https:\/\/freesound\.org\/people\/[^/]+\/sounds\/\d+\/$/);
    const ev = read(a.evidence);
    assert.equal(ev.license, 'CC0-1.0'); assert.equal(ev.file_sha256, a.original_integrity.sha256);
    assert.deepEqual(intake.find((x) => x.id === a.id).scene_placement, a.scene_placement, 'catalogue mirrors intake');
    assert(fs.existsSync(path.join(root, 'renderers/web/audio', a.url)), a.url);
    assert(a.duration_s <= CITY_AUDIO_LIMITS.sourceSeconds);
  }
  assert(JSON.stringify(read('data/liberties.json')).includes('L-city-audio-1871-3865'));
  // T-3891: the falls are short single sounds, each from its own catalogued recording.
  for (const mode of Object.values(FALL_MODES)) assert(placements[mode] && !placements[mode].asset.loop && placements[mode].asset.duration_s < 6, mode);
  assert(JSON.stringify(read('data/liberties.json')).includes('L-1871-collapse-3891'));
  // T-4121: the engines' beats, jets and whistle are single sounds; the safety valves a loop.
  for (const mode of Object.values(ENGINE_MODES)) assert(placements[mode] && !placements[mode].asset.loop && placements[mode].asset.duration_s < 4, mode);
  assert(placements['engine-valve'].asset.loop);
  assert(JSON.stringify(read('data/liberties.json')).includes('L-1871-engine-sound-4121'));
});

test('the roar grows as the fire comes nearer and as more of the city burns, and loses its top far off', () => {
  const p = placements['fire-roar'];
  assert.equal(fireRoar(p, { sources: [], far: 0 }), null, 'nothing alight: silent');
  assert.equal(fireRoar(p, null), null);
  const one = (d) => fireRoar(p, { sources: [src(d)], far: 0 });
  assert(one(5).gain > one(40).gain && one(40).gain > one(200).gain, 'nearer is louder');
  assert(one(5).gain > p.gain * 0.4 && one(5).gain <= p.gain, `one house alight beside you: ${one(5).gain}`);
  assert(one(800) === null || one(800).gain < 0.01, 'one house far off is hardly heard');
  const district = fireRoar(p, { sources: [src(500)], far: 2.5 });
  assert(district.gain > 0.15, `a burning district half a kilometre off is a clear rumble: ${district.gain}`);
  assert(one(5).lowpassHz > 5000 && district.lowpassHz < 1500, 'far roar is a low rumble');
  const hot = fireRoar(p, { sources: [src(30, 1)], far: 0 }), dying = fireRoar(p, { sources: [src(30, 0.2)], far: 0 });
  assert(hot.gain > dying.gain, 'a building burning down is quieter than one at its height');
  assert.deepEqual(Object.values(one(10).at).map((v) => +v.toFixed(6)), [10, 6, 0], 'heard from the building');
});

test('the crackle is the nearest building alight, within its reach', () => {
  const p = placements['fire-crackle'];
  assert(fireCrackle(p, { sources: [src(3)] }).gain > fireCrackle(p, { sources: [src(30)] }).gain);
  assert.equal(fireCrackle(p, { sources: [src(p.max_distance_m + 1)] }), null);
  assert.equal(fireCrackle(p, { sources: [] }), null);
  assert.deepEqual(p.asset.id, 'wood-fire', 'the library\'s campfire, already hosted');
});

test('the crowd talks where people are, shouts near the front on the fire night, and is hushed away from it', () => {
  const talk = placements['crowd-talk'], panic = placements['fire-crowd'];
  const day = (people) => crowdLevels(talk, panic, { people, runners: 0, frontM: Infinity, minute: null });
  assert.deepEqual(day(0), { talk: 0, panic: 0 }, 'an empty street is silent');
  assert(day(10).talk > day(6).talk && day(6).talk > 0, 'more people, more talk');
  // T-3553 (the owner, 2026-11-30: "i walk up to just a couple people i hear crowd noises not a
  // discussion"): a pair or a knot is heard as itself (street-talk.js), never as a crowd.
  assert.equal(day(2).talk, 0, 'two people talking are not a crowd');
  assert.equal(day(talk.people_few).talk, 0, 'nor is a knot of a few');
  assert(Math.abs(day(talk.people_full).talk - talk.gain) < 1e-9, 'a busy street is the crowd at its full level');
  assert.equal(day(10).panic, 0, 'nobody screams before the fire');
  assert(day(100).talk <= talk.gain + 1e-9);
  const night = (frontM, people = 10, runners = 0) => crowdLevels(talk, panic, { people, runners, frontM, minute: 1530 });
  assert(night(30).panic > night(120).panic && night(120).panic > 0, 'shouting grows toward the front');
  assert.equal(night(400).panic, 0, 'far from the front: no shouting');
  assert(night(400).talk < day(10).talk * 0.5, '"Very little was said by anyone" away from it');
  assert(night(10).talk < night(400).talk, 'near the front the shouting takes over');
  assert(night(60, 4, 4).panic > night(60, 4, 0).panic, 'runners add to it');
  assert.deepEqual(night(30, 0), { talk: 0, panic: 0 }, 'nobody drawn there: nobody heard');
});

test('T-4175: a ball game\'s stands are heard between the plays, across the field, fading off the grounds', async () => {
  const talk = placements['crowd-talk'];
  assert(talk?.stands && talk.stands.gain > 0 && talk.stands.gain <= 0.4, 'the street talk carries a stands level within the cap');
  const at = { x: 1200, y: 3, z: 300 };
  const hum = (people, d, talkGain = 0) => standsHum(talk, { people, d, at }, talkGain)?.gain ?? 0;
  assert.equal(hum(0, 10), 0, 'no game, no stands');
  assert.equal(standsHum(talk, null), null, 'nothing heard without stands');
  assert(hum(3541, 20) > hum(1400, 20) && hum(1400, 20) > 0, 'a fuller stand is louder');
  assert(hum(1400, 20) > hum(1400, 120) && hum(1400, 120) > 0, 'nearer louder, still heard across the field');
  assert.equal(hum(1400, talk.stands.far_m + 5), 0, 'gone well off the grounds');
  assert(hum(1400, 20, talk.gain) < 0.01 * hum(1400, 20), 'where the crowd\'s own talk is at its full, the stands add nothing more');
  const near = standsHum(talk, { people: 1400, d: 20, at }), far = standsHum(talk, { people: 1400, d: 180, at });
  assert(far.lowpassHz < near.lowpassHz, 'duller far off');
  // the stands' spectators present, counted whatever the device draws (ball-crowd-1871.js heard)
  const { createBallCrowd } = await import('../renderers/web/js/ball-crowd-1871.js');
  const doc = read('data/humans/ball_games_1871.json'), home = doc.players.diamond.home;
  const at16 = createBallCrowd({ doc, date: () => '1871-09-29', hour: () => 16, people: [{ asset_id: 'x', person: 'p' }] });
  const st = at16.heard(home[0], home[1]);
  assert(st && st.people > 1000 && st.d < 40, `the stands full and near the plate at 16:00 (${st?.people}, ${st?.d})`);
  const off = createBallCrowd({ doc, date: () => '1871-09-30', hour: () => 16, people: [{ asset_id: 'x', person: 'p' }] });
  assert.equal(off.heard(home[0], home[1]), null, 'no game that day, nobody in the stands');
  const late = createBallCrowd({ doc, date: () => '1871-09-29', hour: () => 19, people: [{ asset_id: 'x', person: 'p' }] });
  assert.equal(late.heard(home[0], home[1]), null, 'the stands empty after the game');
});

test('the Court House bell rings from the 9:28 alarm until the tower is left at 1:30', () => {
  const p = placements['struck-bell'];
  assert.equal(bellWindow(p, clockMinutes('1871-10-08T21:27')), null);
  assert.equal(bellWindow(p, clockMinutes('1871-10-08T21:28')).pattern, 'box');
  assert.equal(bellWindow(p, clockMinutes('1871-10-08T23:40')).pattern, 'rung');
  assert.equal(bellWindow(p, clockMinutes('1871-10-09T01:29')).pattern, 'rung');
  assert.equal(bellWindow(p, clockMinutes('1871-10-09T01:30')), null, 'Schaffer leaves the tower');
  assert.equal(bellWindow(p, clockMinutes('1871-10-09T02:05')), null, 'the bell falls at 2:05');
  assert.equal(bellWindow(p, null), null, 'the city before the fire: no alarm');
  const box = bellRound(bellWindow(p, clockMinutes('1871-10-08T21:40')));
  assert.equal(box.strikes.length, 9, 'Box 342: three, four and two strokes');
  const gaps = box.strikes.slice(1).map((t, i) => +(t - box.strikes[i]).toFixed(2));
  assert.deepEqual(gaps, [1.3, 1.3, 2.6, 1.3, 1.3, 1.3, 2.6, 1.3]);
  assert(bellHeard(p, 100).gain > bellHeard(p, 1000).gain && bellHeard(p, 1000).gain > 0.03, 'heard across the city');
  assert(bellHeard(p, 100).lowpassHz > bellHeard(p, 1500).lowpassHz);
  assert.equal(bellHeard(p, p.max_distance_m + 1), null);
  assert(Math.hypot(p.at.e - 516.7, p.at.n + 328.2) < 1, 'at the Court House (data/fire/1871.json control court_house)');
});

// A Web Audio stand-in: the nodes made, the strikes started.
const param = () => ({ value: 0, setValueAtTime(v) { this.value = v; }, setTargetAtTime(v) { this.value = v; }, linearRampToValueAtTime(v) { this.value = v; }, cancelScheduledValues() {} });
function context() {
  const sources = [];
  const node = () => ({ connect(to) { this.to = to; }, disconnect() { this.disconnected = true; }, gain: param() });
  return { currentTime: 0, sources, createGain: node,
    createPanner() { return { ...node(), positionX: param(), positionY: param(), positionZ: param() }; },
    createBiquadFilter() { return { ...node(), frequency: param(), Q: param() }; },
    createBufferSource() { const s = { ...node(), playbackRate: param(), start(...args) { this.args = args; }, stop(t) { this.stopAt = t ?? 0; } }; sources.push(s); return s; },
    createBuffer(ch, n, sr) { const d = new Float32Array(n); return { numberOfChannels: ch, length: n, sampleRate: sr, duration: n / sr, getChannelData: () => d }; } };
}
const decoded = (seconds) => { const d = new Float32Array(Math.round(seconds * 48000)); return { numberOfChannels: 1, length: d.length, sampleRate: 48000, duration: seconds, getChannelData: () => d }; };
const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };

test('the engine starts the fire, crowd and bell voices only on their cue, inside the decode budget, and stops them', async () => {
  const ctx = context(), output = ctx.createGain(), requests = [];
  let city = { fire: { minute: clockMinutes('1871-10-08T23:00'), sources: [src(8)], far: 0.5, nearest: 8 },
    crowd: { people: 9, runners: 3, frontM: 8, minute: clockMinutes('1871-10-08T23:00') } };
  const env = () => ({ camera: { position: { x: 0, y: 1.7, z: 0 } }, groundAt: () => 3, city1871: city });
  const engine = createCityAudio({ ctx, output, catalog: () => catalog, environment: env,
    // Each recording decodes to its catalogued length (carried through the fetch as a byte count).
    decodeAudio: async (bytes) => decoded(bytes.byteLength / 100),
    fetcher: async (url) => { requests.push(String(url));
      const a = catalog.assets.find((x) => String(url).endsWith(x.url));
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(Math.round(a.duration_s * 100)) }; } });
  engine.sync({ enabled: true, year: '1904' });
  assert.equal(requests.length, 0, 'another year fetches nothing');
  engine.sync({ enabled: true, year: '1871' }); await flush();
  engine.sync({ enabled: true, year: '1871' }); await flush();
  const s = engine.state;
  assert.deepEqual(s.voices.filter((v) => v !== 'struck-bell').sort(), ['fire-crackle', 'fire-crowd', 'fire-roar', 'open-wind'], 'the crowd hushed beside the fire, in the gale');
  assert(s.decodedBytes <= CITY_AUDIO_LIMITS.decodedBytes, `${s.decodedBytes} bytes decoded`);
  for (let t = 0; t < 6; t += 0.25) { ctx.currentTime = t; engine.sync({ enabled: true, year: '1871' }); }
  const strikes = ctx.sources.filter((x) => x.buffer && x.buffer.duration < 3 && !x.loop);
  assert(strikes.length >= 2, `the bell is struck (${strikes.length} strokes in 6 s)`);
  assert(strikes.every((x, i) => i === 0 || x.args[0] - strikes[i - 1].args[0] >= 2.2), 'rung steadily, a stroke at a time');
  // The fire put out (the city before it): the fire and shouting stop; people talk.
  city = { fire: { minute: null, sources: [], far: 0, nearest: Infinity }, crowd: { people: 9, runners: 0, frontM: Infinity, minute: null } };
  engine.sync({ enabled: true, year: '1871' }); await flush(); engine.sync({ enabled: true, year: '1871' });
  assert.deepEqual(engine.state.voices.filter((v) => v !== 'struck-bell'), ['crowd-talk']);
  // The burnt district: a ruin smoulders near, sightseers talk, the wind blows over it.
  city = { fire: { minute: clockMinutes('1871-10-11T10:00'), sources: [], far: 0, nearest: Infinity, smoulder: [{ x: 6, y: 4, z: 0, glow: .8, d: 6 }] },
    heaps: [], ruins: true, crowd: { people: 6, runners: 0, frontM: Infinity, minute: null } };
  engine.sync({ enabled: true, year: '1871' }); await flush(); engine.sync({ enabled: true, year: '1871' });
  assert.deepEqual(engine.state.voices.filter((v) => v !== 'struck-bell').sort(), ['crowd-talk', 'open-wind', 'smoulder']);
  assert(engine.state.decodedBytes <= CITY_AUDIO_LIMITS.decodedBytes);
  engine.sync({ enabled: false, year: '1871' });
  assert.deepEqual(engine.state.voices, [], 'Ambience off: silent');
  engine.dispose();
});

test('the 1871 teams are heard as the other years\' are: harness, wheels and hoofs, every season and the fire night', () => {
  assert.equal(TEAMS.length, 13);
  const actor = (id) => ({ id, scene: '1871', moving: true, speed: 1.3, anchors: { harness: { x: 4, y: 1, z: 0 }, wagon: { x: 6, y: 1, z: 0 } } });
  for (const [season, date] of [['fall', '1871-10-08'], ['fall', '1871-10-09'], ['summer', '1871-07-15'], ['spring', '1871-04-15'], ['winter', '1871-02-15']]) {
    const env = { camera: { position: { x: 0, y: 1.7, z: 0 } }, season, time: { date }, transport: [actor(TEAMS[0])] };
    const ids = transportCandidates(catalog, env, '1871').map((c) => c.asset.id).sort();
    assert.deepEqual(ids, ['horse-harness', 'wood-wagon'], `${date}`);
    const hoof = hoofRecording(catalog, '1871');
    assert(hoof, 'the hoof recording is approved for 1871');
    assert.deepEqual(hoofCandidates(hoof, env, '1871'), [], 'no hoof without a gait (anchors.hoof)');
  }
  const wrong = { camera: { position: { x: 0, y: 1.7, z: 0 } }, season: 'fall', time: { date: '1871-10-08' }, transport: [{ ...actor('fort_wagon_loop_1812') }] };
  assert.deepEqual(transportCandidates(catalog, wrong, '1871'), [], 'only the 1871 teams');
});

test('the 1871 river is heard on its own water and the town keeps a faint leaf rustle', () => {
  const zone = catalog.water_zones['1871'];
  assert.equal(zone.epoch, 'e1871_prefire');
  const main = zone.features.find((f) => f.id === 'main_stem');
  const [e, n] = main.line[Math.floor(main.line.length / 2)];
  const terrain = { epochId: 'e1871_prefire', lakeShore: null };
  assert.equal(waterKind({ x: e, z: -n }, terrain, zone), 'river');
  assert.equal(waterKind({ x: e, z: -(n + 250) }, terrain, zone), null, 'dry ground is not the river');
  assert(windGain('1871', 'fall', null) > 0 && windGain('1871', 'summer', null) < windGain('1835', 'summer', null));
});

test('after the fire the ruins and coal heaps smoulder, quieter and dulled, and the wind blows over the open ground', () => {
  const p = placements['fire-crackle'];
  const ember = (d, glow = 1) => ({ x: d, y: 1, z: 0, glow, d });
  const near = smoulder(p, [ember(30), ember(5)]);
  assert.equal(near.at.x, 5, 'the nearest heap');
  assert(near.gain > 0 && near.gain < p.gain, 'quieter than a building alight');
  assert(near.lowpassHz <= 3000, 'its top taken off');
  assert(smoulder(p, [ember(5, .2)]).gain < near.gain, 'a ruin barely smoking is fainter');
  assert.equal(smoulder(p, [ember(p.smoulder.max_distance_m + 1)]), null);
  assert.equal(smoulder(p, []), null);
  const w = placements['open-wind'];
  assert.equal(openWind(w, {}), null, 'before the fire the leaves are the wind');
  assert(openWind(w, { burning: true }).gain > openWind(w, { ruins: true }).gain, 'the fire night\'s gale is the stronger');
  assert(openWind(w, { ruins: true }).gain > 0);
  assert(!('at' in openWind(w, { ruins: true })), 'not positional');
  // After the fire people talk as sightseers do, not hushed as on the fire night.
  const t = placements['crowd-talk'], f = placements['fire-crowd'];
  assert(crowdLevels(t, f, { people: 8, runners: 0, frontM: Infinity, minute: null }).talk
    > crowdLevels(t, f, { people: 8, runners: 0, frontM: Infinity, minute: 900 }).talk);
});

test('each 1871 roam has its own bed: the city, the fire night by its clock, the burnt district', () => {
  const id = (roam) => roamCueFor(catalog, '1871', roam)?.asset.id;
  assert.equal(id({ kind: 'city', at: null }), 'score-bed-1871-city');
  assert.equal(id({ kind: 'fire', at: '1871-10-08T21:40' }), 'score-fire-1-rising', 'the West Side burning');
  assert.equal(id({ kind: 'fire', at: '1871-10-09T01:30' }), 'score-fire-2-inferno', 'over the river');
  assert.equal(id({ kind: 'fire', at: '1871-10-10T02:00' }), 'score-fire-3-ruins', 'after the rain');
  assert.equal(id({ kind: 'ruins', at: '1871-10-11T10:00' }), 'score-fire-3-ruins');
  const ids = new Set(['city', 'fire', 'ruins'].map((kind) => id({ kind, at: '1871-10-09T01:30' })));
  assert.equal(ids.size, 3, 'three roams, three beds');
  assert(roamCueFor(catalog, '1871', { kind: 'city' }).loop, 'a bed loops');
  assert.equal(roamCueFor(catalog, '1904', { kind: 'city' }), null, 'other years keep their playlists');
  assert.equal(roamCueFor(catalog, '1871', null), null);
  for (const rows of Object.values(catalog.roam_score.roams['1871'])) for (const r of rows) {
    const a = catalog.assets.find((x) => x.id === r.cue);
    assert.equal(a.era, '1871'); assert.equal(a.playlist, false); assert(a.delivery?.opus ?? a.opus ?? a.url, r.cue);
  }
});

test('T-3891: a fall is heard once, where it fell, nearer louder and brighter, a few at a time', async () => {
  const p = placements['collapse-masonry'];
  assert(fallHeard(p, 5, 1).gain > fallHeard(p, 60, 1).gain && fallHeard(p, 60, 1).gain > fallHeard(p, 300, 1).gain, 'nearer is louder');
  assert(fallHeard(p, 5, 1).lowpassHz > fallHeard(p, 300, 1).lowpassHz, 'far off it loses its top');
  assert(fallHeard(p, 10, 1).gain > fallHeard(p, 10, 0.1).gain, 'a bigger piece is louder');
  assert.equal(fallHeard(p, p.max_distance_m + 1, 1), null, 'beyond its reach: unheard');
  const ctx = context(), output = ctx.createGain();
  const fall = (id, kind, d, ageMs = 50) => ({ id, kind, x: d, y: 4, z: 0, size: 0.8, d, ageMs });
  let city = { fire: { minute: clockMinutes('1871-10-08T23:00'), sources: [], far: 0, nearest: Infinity, falls: [] } };
  const engine = createCityAudio({ ctx, output, catalog: () => catalog,
    environment: () => ({ camera: { position: { x: 0, y: 1.7, z: 0 } }, groundAt: () => 3, city1871: city }),
    decodeAudio: async (bytes) => decoded(bytes.byteLength / 100),
    fetcher: async (url) => { const a = catalog.assets.find((x) => String(url).endsWith(x.url));
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(Math.round(a.duration_s * 100)) }; } });
  engine.sync({ enabled: true, year: '1871' }); await flush();
  const short = () => ctx.sources.filter((x) => x.buffer && !x.loop && x.args && x.buffer.duration > 3);
  city.fire.falls = [fall(1, 'whoosh', 20), fall(2, 'frame', 25), fall(3, 'masonry', 2000), fall(4, 'chimney', 30, 9000)];
  engine.sync({ enabled: true, year: '1871' });
  assert.equal(short().length, 2, 'the roof\'s whoosh and the wall\'s crash; not one out of reach, nor one long past');
  engine.sync({ enabled: true, year: '1871' });
  assert.equal(short().length, 2, 'each fall once');
  city.fire.falls = Array.from({ length: 9 }, (_, i) => fall(10 + i, 'frame', 15));
  engine.sync({ enabled: true, year: '1871' });
  assert(short().length <= 2 + CITY_AUDIO_LIMITS.fallVoices, 'a few at a time');
  const before = short().length;
  city.fire.falls = [fall(30, 'frame', 400), fall(31, 'frame', 5)];
  engine.sync({ enabled: true, year: '1871' });
  const played = short().slice(before);
  assert.equal(played.length, 1, 'with every voice taken, only the fall beside the listener is heard');
  assert(ctx.sources.some((x) => x.stopAt !== undefined && x.buffer?.duration > 3), 'it takes the voice of a fainter fall');
  assert(engine.state.decodedBytes <= CITY_AUDIO_LIMITS.decodedBytes);
  engine.dispose();
});

test('T-4121: the engines are heard beat by beat, in time, nearer louder, a few voices at a time; standing valves as a loop', async () => {
  const p = placements['engine-chuff'];
  assert(fallHeard(p, 10, 1).gain > fallHeard(p, 10, 0.35).gain, 'an engine working hard is louder than one running easy');
  assert(fallHeard(p, 10, 1).gain > fallHeard(p, 200, 1).gain && fallHeard(p, 10, 1).lowpassHz > fallHeard(p, 400, 1).lowpassHz);
  assert(fallHeard(placements['engine-whistle'], 1200, 1), 'a whistle carries across the city');
  assert.equal(fallHeard(placements['engine-cock'], 300, 1), null, 'the cocks\' hiss does not');
  const ctx = context(), output = ctx.createGain();
  const s = (id, kind, d, ageMs = 0, work = 1) => ({ id, kind, x: d, y: 4, z: 0, work, d, ageMs });
  let city = { engines: { sounds: [], valves: [] } };
  const engine = createCityAudio({ ctx, output, catalog: () => catalog,
    environment: () => ({ camera: { position: { x: 0, y: 1.7, z: 0 } }, groundAt: () => 3, city1871: city }),
    decodeAudio: async (bytes) => decoded(bytes.byteLength / 100),
    fetcher: async (url) => { const a = catalog.assets.find((x) => String(url).endsWith(x.url));
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(Math.round(a.duration_s * 100)) }; } });
  city.engines.sounds = [s(1, 'chuff', 20)];
  engine.sync({ enabled: true, year: '1871' }); await flush();
  const shots = () => ctx.sources.filter((x) => x.buffer && !x.loop && x.args);
  // beats drawn 0, 120 and 240 ms before the read are placed the same moment after each was drawn
  city.engines.sounds = [s(2, 'chuff', 20, 240), s(3, 'chuff', 20, 120), s(4, 'chuff', 20, 0), s(5, 'chuff', 20, 5000), s(6, 'whistle', 30)];
  engine.sync({ enabled: true, year: '1871' });
  const beats = shots().filter((x) => x.buffer.duration < 1).map((x) => x.args[0]).sort((a, b) => a - b);
  assert.equal(beats.length, 3, 'each fresh beat once; a stale one not at all');
  assert(Math.abs(beats[1] - beats[0] - 0.12) < 1e-9 && Math.abs(beats[2] - beats[1] - 0.12) < 1e-9, `in time: ${beats}`);
  assert.equal(shots().filter((x) => x.buffer.duration > 3).length, 1, 'the whistle');
  engine.sync({ enabled: true, year: '1871' });
  assert.equal(shots().length, 4, 'nothing twice');
  city.engines.sounds = Array.from({ length: 20 }, (_, i) => s(10 + i, 'chuff', 15));
  engine.sync({ enabled: true, year: '1871' });
  assert(shots().length <= 4 + CITY_AUDIO_LIMITS.engineVoices, 'a few voices at a time');
  assert.equal(engine.state.voices.includes('engine-valve'), false);
  city.engines.valves = [{ x: 30, y: 4.5, z: 0, d: 30 }, { x: 5, y: 4.5, z: 0, d: 5 }];
  engine.sync({ enabled: true, year: '1871' }); await flush(); engine.sync({ enabled: true, year: '1871' });
  assert(engine.state.voices.includes('engine-valve'), 'a standing engine blowing off');
  assert.equal(ctx.sources.find((x) => x.loop && x.buffer?.duration > 3)?.to?.to?.to?.positionX?.value, 5, 'from the nearest');
  city.engines.valves = [];
  engine.sync({ enabled: true, year: '1871' });
  assert(engine.state.decodedBytes <= CITY_AUDIO_LIMITS.decodedBytes);
  engine.dispose();
});

test('T-4171: the big fire under the roar, the steamers at work, their whistles, the shovels, and the town bell', async () => {
  // The town bell, near, in place of the church bell heard from a distance.
  assert.equal(placements['struck-bell'].asset.id, 'town-bell-1871');
  // The church bell stays only as the treks' goal bell (trek-chime.js), placed nowhere in the city.
  assert.equal(catalog.assets.find((a) => a.id === 'bell-strike-1871').scene_placement.mode, 'trek-chime', 'the church bell left the city');
  assert.ok(Object.values(placements).every((p) => p.asset.id !== 'bell-strike-1871'), 'the church bell left the city');
  // A large fire: only big buildings and blocks, or a district alight beyond a floor.
  const t = placements['fire-timber'];
  assert.equal(timberRoar(t, { sources: [src(8, 1, 300)], far: 0.5 }), null, 'a house alight and a district far off: the houses\' roar alone');
  const big = (d, area = 4000) => timberRoar(t, { sources: [src(d, 1, area)], far: 0 });
  assert(big(20).gain > big(200).gain && big(200).gain > 0, 'a block alight: nearer is louder');
  assert(big(20).gain <= t.gain, 'within its level');
  assert(big(20).lowpassHz > big(200, 12000).lowpassHz, 'its top dulled far off');
  assert(timberRoar(t, { sources: [src(500, 1, 300)], far: 6 }).gain > 0.1, 'a whole district burning beyond: the big fire too');
  assert(t.asset.loop && t.asset.duration_s <= 14);
  // The steamers: the nearest at work is heard, an idle one is not.
  const p = placements['steamer-pump'];
  const eng = (d, working = true) => ({ x: d, y: 1, z: 0, d, working });
  assert.equal(steamerPump(p, [eng(10, false)]), null, 'an idle engine is silent');
  assert.equal(steamerPump(p, []), null);
  assert(steamerPump(p, [eng(10)]).gain > steamerPump(p, [eng(80)]).gain, 'nearer is louder');
  assert.equal(steamerPump(p, [eng(90), eng(12), eng(30, false)]).at.x, 12, 'the nearest at work');
  assert.equal(steamerPump(p, [eng(p.max_distance_m + 1)]), null, 'beyond its reach');
  const w = placements['steamer-whistle'];
  const gaps = Array.from({ length: 20 }, (_, n) => whistleGap(w, 'a', n));
  assert(gaps.every((g) => g >= w.every_s[0] && g <= w.every_s[1]), 'now and then');
  assert.notEqual(whistleGap(w, 'a', 0), whistleGap(w, 'b', 0), 'two engines do not whistle together');
  assert(!w.asset.loop && w.asset.duration_s < 2);
  // The shovels: the nearest within reach.
  const sh = placements['salvage-shovel'];
  assert.equal(shovelHeard(sh, []), null);
  assert.equal(shovelHeard(sh, [{ x: 40, y: 0, z: 0, d: 40 }]), null, 'out of reach');
  assert(shovelHeard(sh, [{ x: 3, y: 0, z: 0, d: 3 }]).gain > shovelHeard(sh, [{ x: 20, y: 0, z: 0, d: 20 }]).gain);
  // The engine: a working steamer's pumps loop and its whistle sounds; men shovelling are heard.
  const ctx = context(), output = ctx.createGain();
  const city = { fire: { minute: clockMinutes('1871-10-09T01:00'), sources: [], far: 0, nearest: Infinity }, crowd: { people: 0 },
    steamers: [eng(14)], diggers: [] };
  const engine = createCityAudio({ ctx, output, catalog: () => catalog,
    environment: () => ({ camera: { position: { x: 0, y: 1.7, z: 0 } }, groundAt: () => 3, city1871: city }),
    decodeAudio: async (bytes) => decoded(bytes.byteLength / 100),
    fetcher: async (url) => { const a = catalog.assets.find((x) => String(url).endsWith(x.url));
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(Math.round(a.duration_s * 100)) }; } });
  for (let i = 0; i < 3; i++) { engine.sync({ enabled: true, year: '1871' }); await flush(); }
  assert(engine.state.voices.includes('steamer-pump'), 'its pumps at work');
  let whistles = 0;
  for (let s = 0; s < 400; s += 0.25) {
    ctx.currentTime = s; engine.sync({ enabled: true, year: '1871' });
    if (s === 20) await flush();
  }
  whistles = ctx.sources.filter((x) => x.buffer && x.buffer.duration < 2 && !x.loop && x.args).length;
  assert(whistles >= 2 && whistles <= 9, `it whistles now and then (${whistles} in 400 s)`);
  city.steamers = [eng(14, false)];
  engine.sync({ enabled: true, year: '1871' });
  assert(!engine.state.voices.includes('steamer-pump'), 'idle: the pumps stop');
  city.diggers = [{ x: 4, y: 0.3, z: 2, d: 4.5 }];
  engine.sync({ enabled: true, year: '1871' }); await flush(); engine.sync({ enabled: true, year: '1871' });
  assert(engine.state.voices.includes('salvage-shovel'), 'a man shovelling beside you');
  assert(engine.state.decodedBytes <= CITY_AUDIO_LIMITS.decodedBytes);
  engine.dispose();
});
