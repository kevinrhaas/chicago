#!/usr/bin/env node
/**
 * test_fleet_1871.mjs — the port of Chicago's vessels on 8 October 1871 (T-3877).
 *
 * Builds every template fleet-model.js makes (each kind and canvas state, near and far) and runs
 * the layer vessels.js hands a fleet doc to (fleet.js) on data/boats/vessels_1871.json, without
 * a browser:
 *
 *   - every template builds, carries the vessel material's attributes, spans its own hull, and
 *     the far one stays under its triangle budget (the whole fleet's far draw stays cheap);
 *   - every vessel in the file is of a kind the model builds, and every source it cites resolves;
 *   - the nine losses Andreas lists (II p. 77) are in the river by name, on a quay the fire reached;
 *   - on a summer afternoon every hull is drawn, the tugs and the offing schooners move, the
 *     schooners under way carry canvas, the tow keeps its distance behind its tug;
 *   - at night nothing moves and no canvas is set; in winter only the moored hulls are drawn;
 *   - on the fire clock the named losses char and burn down to the deck, the other hulls on
 *     quays the fire reached are gone before it comes, and those beyond it stay;
 *   - a pick on a hull answers with its own card, naming her if a source does.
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
const { FLEET_KINDS, TEMPLATE_KEYS, buildFleetTemplate } = await import('../renderers/web/js/fleet-model.js');
const { createVessels } = await import('../renderers/web/js/vessels.js');

const ROOT = new URL('../', import.meta.url);
const read = (p) => JSON.parse(fs.readFileSync(new URL(p, ROOT), 'utf8'));
const DEG = Math.PI / 180;
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks += 1; };

// --- 1. the templates -----------------------------------------------------------------------
const FAR_TRIS_MAX = 2600;
const sizes = {};
for (const key of TEMPLATE_KEYS) {
  for (const coarse of [false, true]) {
    const t = buildFleetTemplate(key, { coarse });
    const g = t.geometry;
    for (const a of ['position', 'normal', 'color', 'aSurf', 'aKind', '_confidence']) ok(g.getAttribute(a), `${key}: ${a} missing`);
    const tris = g.getAttribute('position').count / 3;
    sizes[`${key}${coarse ? ' far' : ''}`] = Math.round(tris);
    g.computeBoundingBox();
    const L = FLEET_KINDS[t.kind].hull.L;
    const span = g.boundingBox.max.x - g.boundingBox.min.x;
    ok(span >= L * 0.98 && span < L * 1.6, `${key}: spans ${span.toFixed(1)} m for a ${L} m hull`);
    ok(g.boundingBox.min.y > -FLEET_KINDS[t.kind].hull.T - 1, `${key}: reaches below her keel`);
    if (coarse) ok(tris <= FAR_TRIS_MAX, `${key}: the far template has ${tris} triangles (budget ${FAR_TRIS_MAX})`);
    else ok(!!t.lines || t.kind === 'canal_boat', `${key}: the near template has no rigging`);
    g.dispose();
  }
}

// --- 2. the file ------------------------------------------------------------------------------
const doc = read('data/boats/vessels_1871.json');
ok(doc.kind === 'fleet' && doc.scene === '1871', 'vessels_1871.json is not a fleet doc');
for (const [k, s] of Object.entries(doc.sources)) ok(fs.existsSync(new URL(`data/sources/${s.source}.json`, ROOT)), `source ${k} → ${s.source} not on disk`);
for (const v of doc.vessels) {
  ok(FLEET_KINDS[v.kind], `${v.id}: kind ${v.kind}`);
  for (const s of v.sources) ok(doc.sources[s], `${v.id}: cites ${s}`);
}
const NAMED = ['Navarino', 'N. C. Ford', 'Stampede', 'Ellington', 'Eclipse', 'Fontenelle', 'Glen Beulah', 'Valetta', 'Green Bay'];
for (const name of NAMED) {
  const v = doc.vessels.find((x) => x.name === name);
  ok(v && v.fate === 'burned' && v.state === 'moored', `${name} is not in the river as a loss`);
}
ok(doc.vessels.length >= 120, `only ${doc.vessels.length} vessels: the river is not crowded`);
for (const kind of Object.keys(FLEET_KINDS)) ok(doc.vessels.some((v) => v.kind === kind), `no ${kind} in the port`);

// --- 3. the layer -----------------------------------------------------------------------------
const listeners = new Set();
const fireApi = {
  iso: null,
  onFire(fn) { listeners.add(fn); fn(this.iso); return () => listeners.delete(fn); },
  // The test's fire: everything south of n = 2000 and east of e = -500 catches at 23:00 on the 8th.
  async catchAt(e, n) { return (n < 2000 && e > -500) ? '1871-10-08T23:00' : null; },
  set(iso) { this.iso = iso; for (const fn of listeners) fn(iso); },
};
let h = 16, sea = 'summer';
const realFetch = globalThis.fetch;
globalThis.fetch = async (u) => (String(u).endsWith('boats/vessels_1871.json')
  ? { ok: true, status: 200, json: async () => doc } : realFetch(u));
const problems = [];
const terrain = { groundHeight: () => -3, surfaceHeight: () => 0, isWater: () => true };
const layer = await createVessels({ dataBase: new URL('http://x/data/'), sceneId: '1871', terrain, problems,
  hour: () => h, season: () => sea, fire: () => fireApi });
ok(problems.length === 0, `problems: ${problems.join('; ')}`);
ok(layer.fleet && layer.vessels.length === doc.vessels.length, 'the layer did not take the fleet');
const cam = new THREE.PerspectiveCamera(50, 16 / 9, 1, 8000);
cam.position.set(900, 60, -60); cam.lookAt(600, 0, -60); cam.updateMatrixWorld();
const tick = (n = 4, dt = 0.25) => { for (let i = 0; i < n; i++) layer.update(dt, cam); };
const at = (id) => layer.vessels.find((v) => v.id === id);
tick();
ok(layer.census.drawn === doc.vessels.length, `summer afternoon: ${layer.census.drawn} of ${doc.vessels.length} drawn`);
ok(layer.census.sailing >= 3, `summer afternoon: ${layer.census.sailing} under canvas`);
ok(layer.census.near > 0, 'no near hulls in the full template');
const tug = at('v1871_tug_round_1'), tow = at('v1871_tug_tow_schooner'), towTug = at('v1871_tug_tow');
const t0 = { ...tug.pose };
tick(40);
ok(Math.hypot(tug.pose.e - t0.e, tug.pose.n - t0.n) > 20, 'the tug did not steam her round');
const gap = Math.hypot(tow.pose.e - towTug.pose.e, tow.pose.n - towTug.pose.n);
ok(gap > 30 && gap < 60, `the tow is ${gap.toFixed(0)} m behind her tug`);
ok(!tow.key.includes(':set'), 'a schooner under tow carries canvas');
// night
h = 23;
const n0 = { ...tug.pose };
tick(20);
ok(Math.hypot(tug.pose.e - n0.e, tug.pose.n - n0.n) < 0.01, 'the tug steams at night');
ok(layer.census.sailing === 0, 'canvas set at night');
// winter
h = 14; sea = 'winter';
tick();
const moored = doc.vessels.filter((v) => v.state === 'moored').length;
ok(layer.census.drawn === moored, `winter: ${layer.census.drawn} drawn, ${moored} moored`);
sea = 'summer';
// the fire
fireApi.set('1871-10-08T21:30');
await new Promise((r) => setTimeout(r, 50));
tick();
const nav = at('v1871_navarino');
ok(nav.catchMin != null && nav.char === 0, 'the Navarino burns before the fire reaches her');
fireApi.set('1871-10-08T23:40');
tick();
ok(nav.present && nav.char > 0.9, `the Navarino is not a hulk after the fire (${nav.char})`);
const towed = layer.vessels.filter((v) => v.rec.fate === 'towed' && v.catchMin != null);
ok(towed.length > 10 && towed.every((v) => !v.present), 'hulls on burnt quays are still there after the fire');
const spared = layer.vessels.filter((v) => v.rec.fate === 'spared' && v.rec.bank[1] >= 2000);
ok(spared.every((v) => v.present), 'hulls the fire never reached are gone');
fireApi.set(null);
tick();
ok(nav.char === 0 && towed.every((v) => v.present), 'the city before the fire did not come back');
// a pick
cam.position.set(nav.pose.e + 60, 25, -(nav.pose.n + 30)); cam.lookAt(nav.pose.e, 4, -nav.pose.n); cam.updateMatrixWorld();
tick(1);
const pick = layer.pickAt(new THREE.Vector2(0, 0), cam);
ok(pick?.record?.sidecar?.name === 'The propeller Navarino', `the pick answered ${pick?.record?.sidecar?.name}`);
ok(pick.record.sidecar.attributes.fire.confidence === 'attested', 'her loss is not attested on her card');
// --- 4. the helm (fleet-helm.js, Kevin 2026-12-04: "make sure we can pilot and drive boats in 1871") ---
{
  const { createBoatPilot, blockedAt } = await import('../renderers/web/js/boat-pilot.js');
  const cityDoc = read('data/context/1871.json');
  const city = { doc: cityDoc, group: new THREE.Group() };
  const said = [];
  const helmProblems = [];
  const fleet = await createVessels({ dataBase: new URL('http://x/data/'), sceneId: '1871', terrain, problems: helmProblems,
    hour: () => 16, season: () => 'summer', fire: () => null, city: () => city, pilot: () => pilot });
  const pilot = createBoatPilot({ nav: () => fleet.nav, ground: (e, n) => fleet.bed(e, n), hulls: () => fleet.hulls(),
    standable: () => true, say: (t) => said.push(t) });
  const helm = fleet.helm;
  ok(fleet.things.includes(helm.thing), 'the fleet offers no Take the helm');
  ok(helm.bridges.rows.length === cityDoc.bridges.length, `the swing bridges: ${helm.bridges.rows.length} of ${cityDoc.bridges.length}`);
  for (const kind of Object.keys(FLEET_KINDS)) ok(fleet.nav.kinds[kind]?.max_speed_m_s > 0, `no handling for ${kind}`);
  // Stand on the quay by a moored tug: the thing stands at her.
  const moored = fleet.vessels.find((v) => v.id === 'v1871_main_stem_015');
  const step = (n, dt = 0.1) => { for (let i = 0; i < n; i++) { pilot.update(dt); fleet.update(dt, cam); } };
  cam.position.set(moored.rec.bank[0], 1.6, -moored.rec.bank[1]); cam.updateMatrixWorld();
  step(2);
  ok(helm.thing.state === 'here' && Math.hypot(helm.thing.at[0] - moored.pose.e, helm.thing.at[1] - moored.pose.n) < 1,
    'Take the helm does not stand at the nearest hull');
  const craft = fleet.craftOf(moored.id);
  ok(craft.helm.y > 2 && craft.helm.y < 8, `the tug's helm eye is at ${craft.helm.y} m`);
  ok(pilot.take(craft) && helm.held === moored && helm.thing.state !== 'aboard', 'the tug was not taken');
  step(1);
  ok(helm.thing.state === 'aboard', 'aboard, the thing does not offer Go ashore');
  // Ahead at full: she makes her way and turns to her helm, and nothing she lay against holds her.
  const from = { ...moored.pose };
  pilot.drive({ forward: 1, strafe: 0 });
  step(30);
  ok(Math.hypot(moored.pose.e - from.e, moored.pose.n - from.n) > 1, `the tug did not move (${pilot.blocked})`);
  // A closed swing bridge stops her; asked, it turns open in its time, and closes behind her.
  const state = helm.bridges.rows.find((r) => r.id === 'state_street_bridge');
  const across = { e: state.c[0], n: state.c[1], bearing: (Math.atan2(state.ue, state.un) / DEG + 90 + 360) % 360 };
  const why = blockedAt({ ...fleet.nav, obstacles: helm.bridges.obstaclesNear(across.e, across.n, 50) }, craft, across.e, across.n, across.bearing,
    { ground: () => -3, depth: false });
  ok(why === 'the bridge is closed', `a closed bridge said: ${why}`);
  moored.pose.e = state.c[0] - state.ue * 0 + Math.sin(across.bearing * DEG) * -90;
  moored.pose.n = state.c[1] + Math.cos(across.bearing * DEG) * -90;
  moored.pose.bearing = across.bearing;
  step(5);
  ok(helm.bridges.census.swinging === 1 && state.target === 90, 'the bridge ahead was not asked to open');
  step(200, 0.1);
  ok(state.angle === 90, `the bridge is at ${state.angle} degrees after 20 s`);
  // Open, she passes on either side of the protection pier the span lies along (not through it).
  const side = (k) => [across.e + state.ue * state.span * 0.3 * k, across.n + state.un * state.span * 0.3 * k];
  for (const k of [-1, 1]) {
    const stop = blockedAt({ ...fleet.nav, obstacles: helm.bridges.obstaclesNear(across.e, across.n, 50) }, craft, ...side(k), across.bearing,
      { ground: () => -3, depth: false });
    ok(!stop, `the open bridge still stops her (${k < 0 ? 'one' : 'other'} side: ${stop} at ${side(k).map((x) => x.toFixed(1))} heading ${across.bearing.toFixed(0)}, ${JSON.stringify(helm.bridges.obstaclesNear(across.e, across.n, 50).map((o) => o.id))})`);
  }
  ok(blockedAt({ ...fleet.nav, obstacles: helm.bridges.obstaclesNear(across.e, across.n, 50) }, craft, across.e, across.n, across.bearing,
    { ground: () => -3, depth: false }) === 'the pier', 'the open span\'s protection pier does not stop her');
  moored.pose.e += Math.sin(across.bearing * DEG) * 400; moored.pose.n += Math.cos(across.bearing * DEG) * 400;
  step(200, 0.1);
  ok(state.angle === 0 && !state.mesh, 'the bridge did not close behind her');
  // Ashore: she lies where she was left while the visitor is near, and goes home once they are far.
  pilot.leave({ land: false });
  ok(!helm.held && !moored.helm, 'she is still held ashore');
  cam.position.set(moored.pose.e + 20, 1.6, -moored.pose.n); cam.updateMatrixWorld();
  step(3);
  ok(Math.hypot(moored.pose.e - moored.rec.e, moored.pose.n - moored.rec.n) > 100, 'she went home with the visitor beside her');
  cam.position.set(-3000, 1.6, 3000); cam.updateMatrixWorld();
  step(3);
  ok(moored.pose.e === moored.rec.e && moored.pose.n === moored.rec.n && helm.census.home === 1, 'she did not go home');
  ok(helmProblems.length === 0, `helm problems: ${helmProblems.join('; ')}`);
  fleet.dispose();
}
layer.dispose();
console.log(`test_fleet_1871: OK — ${checks} checks; ${doc.vessels.length} vessels; triangles per template ${JSON.stringify(sizes)}`);
