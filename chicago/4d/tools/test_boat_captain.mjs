#!/usr/bin/env node
/**
 * test_boat_captain.mjs — riding a boat while her captain sails her (T-4413, boat-captain.js).
 *
 * On the committed ground of 1835 and 1871 (the box heightfields) and through the very helm a
 * visitor uses (boat-pilot.js): a crewed schooner at her berth offers Ride beside Take the helm;
 * her master takes her out on her own water, never aground or through a pier, comes about and lays
 * her alongside her berth again; one on the harbour loop goes on round it; a rowboat with nobody
 * aboard offers only the oars; at night her crew does not sail; riding, the visitor can take the
 * helm and steer. 1871: a tug on her round is ridden round it, and a moored hull is taken out and
 * back past the quays.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export async function resolve(s, c, n) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return n(s, c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { loadHeightfield } = await import('./measure_anchors.mjs');
const { createVessels } = await import('../renderers/web/js/vessels.js');
const { createBoatPilot, blockedAt } = await import('../renderers/web/js/boat-pilot.js');
const { outAndBackPlan, loopPlan, createCaptain } = await import('../renderers/web/js/boat-captain.js');
const ROOT = new URL('../', import.meta.url);
const read = (p) => JSON.parse(fs.readFileSync(new URL(p, ROOT), 'utf8'));
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const quiet = process.argv.includes('--quiet');
const log = (...a) => { if (!quiet) console.log(...a); };

async function terrainOf(epoch) {
  const hf = await loadHeightfield(epoch);
  const raw = (e, n) => (hf.contains(e, n) ? hf.sample(e, n) : 0);
  return { groundHeight: raw, inBounds: (e, n) => hf.contains(e, n), surfaceHeight: (e, n) => Math.max(raw(e, n), 0),
    walkHeight: (e, n) => Math.max(raw(e, n), 0), isWater: (e, n) => raw(e, n) < 0 };
}
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 3000);
const camAt = (e, n) => { camera.position.set(e, 2, -n); camera.updateMatrixWorld(true); };
const actions = (thing) => thing.actions[thing.state];

// A ride: run the frames, keep every pose the captain gives her, and check each against the rules.
function sail(pilot, layer, secs, { check = true, stopWhenMoored = true } = {}) {
  const track = [];
  for (let i = 0; i < secs * 10; i++) {
    pilot.update(0.1);
    const p = pilot.craft.pose;
    camAt(p.e, p.n);
    layer.update(0.1, camera);
    track.push([p.e, p.n, p.bearing]);
    if (stopWhenMoored && pilot.captainPhase === 'moored') break;
  }
  return track;
}

/* ------------------------------------------------------------------ 1835 */
{
  const doc = read('data/boats/vessels_1835.json');
  globalThis.fetch = async (u) => (String(u).endsWith('boats/vessels_1835.json') ? { ok: true, status: 200, json: async () => doc } : { ok: false, status: 404, json: async () => ({}) });
  const terrain = await terrainOf('e1834_harbor_cut');
  let hour = 10, pilot = null;
  const layer = await createVessels({ dataBase: 'http://x/data/', sceneId: '1835', terrain, problems: [], hour: () => hour, season: () => 'summer', date: () => '1835-07-01', pilot: () => pilot });
  const said = [];
  pilot = createBoatPilot({ nav: () => layer.nav, ground: (e, n) => layer.bed(e, n), hulls: () => layer.hulls(), standable: (e, n) => !terrain.isWater(e, n), say: (t) => said.push(t), reducedMotion: () => true });
  const thing = (id) => layer.things.find((t) => t.id === `vessel:${id}`);
  // A rowboat with nobody aboard: only the oars.
  ok(actions(thing('vessel_rowboat_water_1')).map((a) => a.id).join() === 'pilot', 'a rowboat offers only the oars');
  // At night her crew does not sail.
  hour = 23;
  ok(/night/.test(actions(thing('vessel_schr_hiram')).find((a) => a.id === 'ride').refuse()), 'her crew sails at night');
  hour = 10;
  for (const id of ['vessel_schr_hiram', 'vessel_schr_philips', 'vessel_schr_whig', 'vessel_schooner_offing_1835']) {
    const v = layer.vessels.find((x) => x.id === id);
    camAt(v.pose.e, v.pose.n);
    layer.update(0.1, camera);
    const t = thing(id);
    const ride = actions(t).find((a) => a.id === 'ride');
    ok(ride && actions(t)[0].id === 'pilot', `${id}: Ride beside Take the helm`);
    ok(ride.refuse() === null, `${id}: refused: ${ride.refuse()}`);
    const berth = { ...v.pose };
    ride.steps[0].run(0);
    ok(pilot.active && pilot.captained, `${id}: not riding`);
    layer.update(0.1, camera);
    ok(t.state === 'aboard' && actions(t).some((a) => a.id === 'helm'), `${id}: riding, Take the helm is not offered`);
    const track = sail(pilot, layer, 900);
    const far = Math.max(...track.map(([e, n]) => Math.hypot(e - berth.e, n - berth.n)));
    log(id, 'out', far.toFixed(0), 'm,', (track.length / 10).toFixed(0), 's,', pilot.captainPhase);
    ok(far > 60, `${id}: she went only ${far.toFixed(0)} m out`);
    ok(pilot.captainPhase === 'moored', `${id}: not home in 15 minutes (${pilot.captainPhase})`);
    const p = pilot.craft.pose;
    ok(Math.hypot(p.e - berth.e, p.n - berth.n) < 0.5 && [0, 180].some((k) => Math.abs(((p.bearing - berth.bearing - k + 720) % 360) - 180) > 179), `${id}: not alongside her berth`);
    // Under way she was never where the rules refuse (her own start excepted).
    const craft = pilot.craft;
    let bad = 0;
    for (const [e, n, b] of track.slice(30, -150)) if (blockedAt(layer.nav, craft, e, n, b, { ground: layer.bed })) bad++;
    ok(bad === 0, `${id}: ${bad} poses aground or through a pier`);
    pilot.leave();
    ok(!pilot.active, 'ashore');
  }
  // A schooner on the harbour loop goes on round it.
  {
    const v = layer.vessels.find((x) => x.id === 'vessel_schr_jesse_smith');
    camAt(v.pose.e, v.pose.n); layer.update(0.1, camera);
    const ride = actions(thing(v.id)).find((a) => a.id === 'ride');
    ok(ride?.refuse() === null, `loop schooner refused: ${ride?.refuse()}`);
    ride.steps[0].run(0);
    const from = { ...v.pose };
    const track = sail(pilot, layer, 240);
    let run = 0;
    for (let i = 1; i < track.length; i++) run += Math.hypot(track[i][0] - track[i - 1][0], track[i][1] - track[i - 1][1]);
    log('loop', run.toFixed(0), 'm in 240 s', pilot.blocked);
    ok(run > 300 && pilot.captainPhase === 'under way', `on her loop she made ${run.toFixed(0)} m`);
    // Riding, the visitor takes the helm and steers.
    ok(pilot.takeHelm() && !pilot.captained, 'the helm was not handed over');
    pilot.drive({ forward: 0, strafe: 1 });
    const b0 = pilot.craft.pose.bearing;
    for (let i = 0; i < 50; i++) pilot.update(0.1);
    ok(Math.abs(((pilot.craft.pose.bearing - b0 + 540) % 360) - 180) > 2, 'at the helm she does not answer it');
    pilot.leave();
  }
}

/* ------------------------------------------------------------------ 1871 */
{
  const doc = read('data/boats/vessels_1871.json');
  globalThis.fetch = async (u) => (String(u).endsWith('boats/vessels_1871.json') ? { ok: true, status: 200, json: async () => doc } : { ok: false, status: 404, json: async () => ({}) });
  const terrain = await terrainOf('e1871_prefire');
  const city = { doc: read('data/context/1871.json'), group: new THREE.Group() };
  let pilot = null;
  const layer = await createVessels({ dataBase: new URL('http://x/data/'), sceneId: '1871', terrain, problems: [],
    hour: () => 11, season: () => 'summer', fire: () => null, city: () => city, pilot: () => pilot });
  pilot = createBoatPilot({ nav: () => layer.nav, ground: (e, n) => layer.bed(e, n), hulls: () => layer.hulls(), standable: (e, n) => !terrain.isWater(e, n), say: () => {}, reducedMotion: () => true });
  const helm = layer.helm;
  const near = (v) => { camAt(v.rec.bank?.[0] ?? v.pose.e, v.rec.bank?.[1] ?? v.pose.n); for (let i = 0; i < 2; i++) layer.update(0.1, camera); };
  // A canal boat: only her tiller.
  const canal = layer.vessels.find((v) => v.kind === 'canal_boat' && v.rec.state === 'moored');
  near(canal);
  if (helm.thing.name === (canal.rec.title ?? '').replace(/^The /, 'the ') || helm.thing.at[0] === canal.pose.e) ok(!actions(helm.thing).some((a) => a.id === 'ride'), 'a canal boat offers a ride under her own power');
  // A tug on her round.
  const tug = layer.vessels.find((v) => v.kind === 'tug' && v.rec.route);
  camAt(tug.pose.e, tug.pose.n); for (let i = 0; i < 2; i++) layer.update(0.1, camera);
  const ride = actions(helm.thing).find((a) => a.id === 'ride');
  ok(ride && ride.refuse() === null, `tug ride refused: ${ride?.refuse()}`);
  ride.steps[0].run(0);
  ok(pilot.captained && helm.held, 'riding the tug');
  const track = sail(pilot, layer, 240);
  let run = 0;
  for (let i = 1; i < track.length; i++) run += Math.hypot(track[i][0] - track[i - 1][0], track[i][1] - track[i - 1][1]);
  log('tug round', tug.id, run.toFixed(0), 'm in', track.length / 10, 's', pilot.blocked);
  ok(run > 300, `the tug made ${run.toFixed(0)} m on her round`);
  pilot.leave();
  // A moored hull, out and back.
  let done = 0, tried = 0, refused = 0;
  const sample = [];
  for (const kind of ['propeller', 'tug', 'schooner', 'bark', 'sidewheeler', 'schooner3']) sample.push(...layer.vessels.filter((x) => x.rec.state === 'moored' && x.kind === kind).filter((_, k) => k % 7 === 0).slice(0, 2));
  sample.push(...layer.vessels.filter((x) => x.rec.state === 'anchored').slice(0, 2));
  for (const v of sample) {
    near(v);
    const r = actions(helm.thing).find((a) => a.id === 'ride');
    if (!r || helm.thing.at[0] !== v.pose.e) continue;
    const why = r.refuse();
    if (why) { ok(/clear of her quay/.test(why), `${v.id}: refused ${why}`); refused++; continue; }
    tried++;
    const berth = { ...v.pose };
    r.steps[0].run(0);
    ok(pilot.captained, `${v.id}: not riding`);
    const tr = sail(pilot, layer, 900);
    const far = Math.max(...tr.map(([e, n]) => Math.hypot(e - berth.e, n - berth.n)));
    log('moored', v.id, 'out', far.toFixed(0), 'm,', tr.length / 10, 's,', pilot.captainPhase, pilot.blocked);
    if (pilot.captainPhase === 'moored' && far > 20) done++;
    pilot.leave();
  }
  log('1871 hulls', tried, 'ridden,', refused, 'refused');
  ok(tried >= 8 && done === tried && refused <= 3, `1871 hulls taken out and home again: ${done} of ${tried} (${refused} refused)`);
}
console.log(`test_boat_captain: ${checks} checks passed`);
