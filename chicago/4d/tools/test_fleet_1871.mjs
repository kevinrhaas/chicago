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
 *   - on the fire clock the named losses burn with their own flames, on them, their masts burning
 *     away to the deck; the other hulls on quays the fire reached fade out before it comes, and
 *     those beyond it stay; and main.js hands the boats the fire (T-4644);
 *   - a pick on a hull answers with its own card, naming her if a source does;
 *   - every hull under way trails a wake, and none at rest does (Kevin, 2026-12-25);
 *   - nothing pops (T-3553): the lines are the same at both details and carry their thickness and
 *     a line down each spar; walking up the river at Full, Balanced and Light no hull's share of
 *     the near template or of being drawn jumps in a step, and every drawn rigged hull has lines.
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
const { prepareStaticTemplate } = await import('../renderers/web/js/upload-release.js');

const ROOT = new URL('../', import.meta.url);
const read = (p) => JSON.parse(fs.readFileSync(new URL(p, ROOT), 'utf8'));
const DEG = Math.PI / 180;
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks += 1; };

// --- 1. the templates -----------------------------------------------------------------------
const FAR_TRIS_MAX = 2600;
const sizes = {};
const linesAt = {};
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
    ok(!!t.lines || t.kind === 'canal_boat', `${key}: the ${coarse ? 'far' : 'near'} template has no rigging`);
    // T-3553 (no pop): the lines are the same at either detail, each with its thickness.
    if (t.lines) {
      const pos = Array.from(t.lines.getAttribute('position').array);
      linesAt[key] ??= JSON.stringify(pos);
      ok(linesAt[key] === JSON.stringify(pos), `${key}: the rigging changes between the near and far template (it would pop)`);
      const rope = t.lines.getAttribute('aRope');
      ok(rope && rope.count === pos.length / 3, `${key}: lines carry no thickness`);
      let spars = 0;
      for (let i = 0; i < rope.count; i++) {
        ok(rope.getX(i) > 0.005 && rope.getX(i) < 1.2, `${key}: line ${i} is ${rope.getX(i)} m thick`);
        if (rope.getZ(i) > 0.5) spars++;
      }
      ok(spars >= 2, `${key}: no line down her spars (a mast thinner than a pixel would vanish)`);
    }
    // T-4009: expand each indexed hull into its original draw order. Every attribute of
    // every corner, including the surface and paint mask, must have the original bits.
    const original = { ...g.attributes };
    prepareStaticTemplate(g);
    ok(g.index?.count === tris * 3 && g.attributes.position.count < tris * 3, key + ' did not share corners');
    const expanded = g.toNonIndexed();
    for (const [name, a] of Object.entries(original)) {
      assert.deepEqual(Buffer.from(expanded.attributes[name].array.buffer), Buffer.from(a.array.buffer), key + ' ' + name);
    }
    expanded.dispose();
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
  hulls: null,
  setHulls(fn) { this.hulls = fn; },
  set(iso) { this.iso = iso; for (const fn of listeners) fn(iso); },
};
let h = 16, sea = 'summer';
const realFetch = globalThis.fetch;
globalThis.fetch = async (u) => (String(u).endsWith('boats/vessels_1871.json')
  ? { ok: true, status: 200, json: async () => doc } : realFetch(u));
const problems = [];
const terrain = { groundHeight: () => -3, surfaceHeight: () => 0, isWater: () => true };
const layer = await createVessels({ lowMem: true, dataBase: new URL('http://x/data/'), sceneId: '1871', terrain, problems,
  hour: () => h, season: () => sea, fire: () => fireApi });
ok(problems.length === 0, `problems: ${problems.join('; ')}`);
ok(layer.fleet && layer.vessels.length === doc.vessels.length, 'the layer did not take the fleet');
const cam = new THREE.PerspectiveCamera(50, 16 / 9, 1, 8000);
cam.position.set(900, 60, -60); cam.lookAt(600, 0, -60); cam.updateMatrixWorld();
// Simulate each hull's first upload before exercising tier changes, the fire and a pick.
const uploaded = new Set();
const tick = (n = 4, dt = 0.25) => {
  for (let i = 0; i < n; i++) {
    layer.update(dt, cam);
    for (const slot of layer.fleet.meshes.values()) {
      if (!slot?.used || uploaded.has(slot)) continue;
      const { mesh, aFleet, aSeed } = slot;
      const g = mesh.geometry;
      ok(g.userData.uploadReleased && g.boundingBox && g.boundingSphere, mesh.name + ' has no upload marks or bounds');
      for (const a of [...Object.values(g.attributes), g.index]) {
        a.onUploadCallback();
        if (!a.isInstancedBufferAttribute) assert.equal(a.array, null, mesh.name);
      }
      ok(mesh.instanceMatrix.array && mesh.instanceColor.array && aFleet.array && aSeed.array, mesh.name + ' lost instance data');
      uploaded.add(slot);
    }
  }
};
const at = (id) => layer.vessels.find((v) => v.id === id);
tick();
ok(layer.census.drawn === doc.vessels.length, `summer afternoon: ${layer.census.drawn} of ${doc.vessels.length} drawn`);
ok(layer.census.sailing >= 3, `summer afternoon: ${layer.census.sailing} under canvas`);
ok(layer.census.near > 0, 'no near hulls in the full template');
ok(uploaded.size > 0, 'no phone hulls were uploaded');
const fullNear = layer.census.near;
// T-4187: a Detail change re-tiers the fleet live, without a reload, and eases it: at the switch
// nothing moves, then every hull's share of the near template and of being drawn changes by a
// little each frame until the new level's fleet stands.
const shares = () => layer.vessels.map((v) => [v.drawn ? v.nearF : 0, v.drawn ? v.farF : 0]);
const retiers = (to, frames = 20, dt = 1 / 15) => {
  layer.setDetail(to);
  let before = shares(), worst = 0;
  tick(1, 0);
  const still = shares().every(([n, f], i) => Math.abs(n - before[i][0]) < 1e-9 && Math.abs(f - before[i][1]) < 1e-9);
  for (let i = 0; i < frames; i++) {
    tick(1, dt);
    const now = shares();
    for (const [j, [n, f]] of now.entries()) worst = Math.max(worst, Math.abs(n - before[j][0]), Math.abs(f - before[j][1]));
    before = now;
  }
  return { still, worst };
};
const h0 = h;
h = 4;   // before dawn: nothing moves but the switch
tick(1, 0);
const toLight = retiers('light');
ok(toLight.still, 'a Full to Light switch moved hulls the frame it was made (it would pop)');
ok(toLight.worst < 0.35, `a Full to Light switch moved a hull's share by ${toLight.worst.toFixed(2)} in one frame (it would pop)`);
ok(layer.census.near < fullNear && layer.census.retier === 0, 'a Full to Light switch kept Full near hulls');
ok(layer.vessels.length === doc.vessels.length, 'changing detail lost a vessel');
const toFull = retiers('full');
ok(toFull.still && toFull.worst < 0.35, `a Light to Full switch moved a hull's share by ${toFull.worst.toFixed(2)} in one frame (it would pop)`);
ok(layer.census.near === fullNear && layer.census.drawn === doc.vessels.length,
  'switching back to Full did not restore its fleet at the same camera and time');
h = h0;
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
// the fire (T-4644: the hours below are the test's own fire, 23:00 at every quay it reaches)
const { hullBurn, hullCatch, hullFlames, hullHeights, hullRecord, poseHullRecord, catchPlaces, RAIN_FROM, WHOLE_M, CROSS_MIN } = await import('../renderers/web/js/fleet-fire.js');
fireApi.set('1871-10-08T21:30');
await new Promise((r) => setTimeout(r, 50));
tick();
const nav = at('v1871_navarino');
ok(nav.catchMin != null && nav.char === 0 && !nav.burn?.heat, 'the Navarino burns before the fire reaches her');
ok(typeof fireApi.hulls === 'function' && fireApi.hulls('1871-10-08T21:30').length === 0, 'hulls are handed to the fire before it reaches them');
const lineCount = () => layer.census.lines;
const linesWhole = lineCount();
fireApi.set('1871-10-08T23:20');
tick();
ok(nav.present && nav.burn.heat > 0.9 && nav.char > 0.5, `twenty minutes on the Navarino is not well alight (${JSON.stringify(nav.burn)})`);
const alight = fireApi.hulls('1871-10-08T23:20');
ok(alight.length === NAMED.length && alight.every((r) => r.st.heat > 0.9 && r.goodsEmit.list.length >= 6), `${alight.length} hulls alight, of the nine lost`);
ok(alight.every((r) => doc.vessels.find((v) => v.id === r.hull).fate === 'burned'), 'a hull no source lists as lost is alight');
fireApi.set('1871-10-09T00:10');
tick();
ok(nav.present && nav.char > 0.9 && nav.burn.cut < 4, `the Navarino's masts still stand (${nav.burn.cut})`);
ok(lineCount() < linesWhole, 'the burnt hulls kept their rigging');
const towed = layer.vessels.filter((v) => v.rec.fate === 'towed' && v.catchMin != null);
ok(towed.length > 10 && towed.every((v) => !v.present), 'hulls on burnt quays are still there after the fire');
const spared = layer.vessels.filter((v) => v.rec.fate === 'spared' && v.rec.bank[1] >= 2000);
ok(spared.every((v) => v.present), 'hulls the fire never reached are gone');
// Run on a minute at a time, a towed hull fades out; she never goes at a stroke.
fireApi.set('1871-10-08T22:14'); tick();
ok(towed.every((v) => v.present && v.there === 1), 'towed clear too soon');
fireApi.set('1871-10-08T22:16'); tick(4);
ok(towed.every((v) => v.present && v.there > 0.5 && v.there < 1), `a towed hull went at a stroke (${towed[0].there})`);
tick(24);
ok(towed.every((v) => !v.present), 'a towed hull never went');
fireApi.set(null);
tick();
ok(nav.char === 0 && nav.burn === null && towed.every((v) => v.present && v.there === 1), 'the city before the fire did not come back');
// the hulls' own fire, by its parts
ok(hullCatch({ own: 300, upwind: [100, null, 5], from: 50 }).at === 100 + CROSS_MIN, 'the bank up the gale does not set her alight');
ok(hullCatch({ own: 100, upwind: [100], from: 50 }).at === 100, 'her own quay does not set her alight');
ok(hullCatch({ own: null, upwind: [100], from: 50 }) === null, 'a hull at a quay that never burned is in the fire');
ok(hullCatch({ own: 20, upwind: [], from: 50 }) === null, 'the Saturday fire\'s cold ground set a hull alight');
ok(catchPlaces({ e: 0, n: 0, bank: [0, 9] }, 225).upwind.every(([e, n]) => e < 0 && n < 0), 'up a south-west gale is not to the south-west');
{
  let was = hullBurn(0, { top: 38, deck: 2 });
  for (let m = 1; m <= 900; m++) {
    const b = hullBurn(m, { top: 38, deck: 2, quayAfter: 120 });
    ok(b.cut <= was.cut && b.char >= was.char && b.cut >= 2.5, `her burning runs back at ${m} min`);
    ok(Math.abs(b.heat - was.heat) < 0.2, `her flames jump at ${m} min`);
    was = b;
  }
  ok(was.heat === 0 && was.embers === 0 && was.char === 1, 'she still burns after fifteen hours');
  ok(hullBurn(100, { quayAfter: 120 }).heat > 0.4, 'she is out before her quay has burnt');
}
for (const v of layer.vessels.filter((x) => x.rec.fate === 'burned')) {
  // every flame stands on her: within her length and beam, from her deck to her mastheads
  const k = FLEET_KINDS[v.kind].hull, { deck, top } = hullHeights(v.kind), b = v.rec.bearing * DEG;
  for (const f of hullFlames(v.kind, v.rec, v.seed)) {
    const de = f.x - v.rec.e, dn = -f.z - v.rec.n;
    const along = de * Math.sin(b) + dn * Math.cos(b), across = de * Math.cos(b) - dn * Math.sin(b);
    ok(Math.abs(along) <= k.L / 2 && Math.abs(across) <= k.B / 2 && f.y >= deck - 0.5 && f.y <= top, `${v.id}: a flame stands off her (${along.toFixed(1)}, ${across.toFixed(1)}, ${f.y.toFixed(1)})`);
  }
  const rec = hullRecord(v), whole = poseHullRecord(rec, { ...hullBurn(11, { top, deck }), cut: WHOLE_M }).goodsEmit.list.length;
  ok(poseHullRecord(rec, hullBurn(60, { top, deck })).goodsEmit.list.length < whole, `${v.id}: flames hang where her masts were`);
}
// The app hands the boats the fire's clock, and the fire the boats (T-4644: main.js never did, so
// in the app no hull ever burned while this test's own fire burned them all).
{
  const main = fs.readFileSync(new URL('renderers/web/js/main.js', ROOT), 'utf8');
  const call = main.slice(main.indexOf('await createVessels({'));
  ok(/^\s*fire: \(\) => api\.fire/m.test(call.slice(0, call.indexOf('\n  });'))), 'main.js does not give the boats the fire (createVessels fire)');
  ok(/setHulls\(fn\)/.test(main) && /engine\.setHulls\(fireState\.hulls\)/.test(main), 'main.js does not give the fire the burning hulls');
  ok(read('data/fire/1871.json').rain.t === RAIN_FROM, 'fleet-fire.js holds another hour for the rain than data/fire/1871.json');
}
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
  // Kevin, 2026-12-25 ("there are time when piloting something like i got stuck at the bridge here"): a tug held at
  // full ahead and steered roughly up the river's middle gets through every main stem bridge, both ways, however
  // it is aimed at the pier, and at far more than her old top speed.
  let peak = 0, swept = 0;
  // (this test's water is open all round, so the river's middle is the line through the bridge)
  const line = (r, b) => Array.from({ length: 41 }, (_, k) => [r.c[0] + Math.sin(b * DEG) * (k - 20) * 10, r.c[1] + Math.cos(b * DEG) * (k - 20) * 10]);
  const stem = helm.bridges.rows.filter((r) => !r.rail && Math.abs(r.un) > 0.7 && r.c[0] > -900 && r.c[0] < 900 && r.c[1] > -80);
  for (const r of stem) for (const dir of [1, -1]) for (const aim of [0, 0.27]) {
    const bearing = Math.atan2(r.ue, r.un) / DEG + 90 * dir;
    const way = line(r, bearing), pier = 20;
    if (pilot.active) pilot.leave({ land: false });
    for (const x of helm.bridges.rows) { x.angle = 0; x.target = 0; x.waiting = false; }
    pilot.take(craft); moored.speed = 0;
    let i = -1;
    for (let k = Math.max(0, pier - 16); k < pier - 5 && i < 0; k++) {
      const b = Math.atan2(way[k + 1][0] - way[k][0], way[k + 1][1] - way[k][1]) / DEG;
      if (!blockedAt(fleet.nav, craft, ...way[k], b, { ground: fleet.bed, hulls: () => fleet.hulls() })) { i = k; Object.assign(moored.pose, { e: way[k][0], n: way[k][1], bearing: b }); }
    }
    if (i < 0) continue;
    let through = false, t = 0;
    for (; t < 180 && !through; t += 0.1) {
      const p2 = moored.pose;
      while (i < way.length - 1 && Math.hypot(way[i][0] - p2.e, way[i][1] - p2.n) < 35) i++;
      const to = [way[i][0] + (Math.abs(i - pier) < 6 ? r.ue * r.span * aim : 0), way[i][1] + (Math.abs(i - pier) < 6 ? r.un * r.span * aim : 0)];
      const err = ((Math.atan2(to[0] - p2.e, to[1] - p2.n) / DEG - p2.bearing + 540) % 360 + 360) % 360 - 180;
      pilot.drive({ forward: 1, strafe: Math.abs(err) > 10 ? Math.sign(err) * 0.95 : 0 });
      step(1);
      peak = Math.max(peak, pilot.speed);
      through = (p2.e - r.c[0]) * Math.sin(bearing * DEG) + (p2.n - r.c[1]) * Math.cos(bearing * DEG) > r.W / 2 + craft.length / 2 + 12;
    }
    ok(through, `the tug stuck at ${r.id} (${dir > 0 ? 'one' : 'other'} way, aimed ${aim}, held by ${pilot.blocked})`);
    swept++;
  }
  ok(swept >= 12, `only ${swept} passages of the main stem's bridges tried`);
  ok(peak > 9, `the tug made no more than ${peak.toFixed(1)} m/s between the bridges`);
  if (pilot.active) pilot.leave({ land: false });
  ok(helmProblems.length === 0, `helm problems: ${helmProblems.join('; ')}`);
  fleet.dispose();
}
layer.dispose();

// --- 4a. the railways' river crossings swing too (T-4117; Kevin 2026-12-09, at the bark Fontenelle's
// helm by Kinzie and Kingsbury: "it penetrated went through the tracks ... if we run into a bridge we
// should stop and not penetrate, it should raise if the bridge correctly was raised in the era") -----
{
  const { createBoatPilot, blockedAt } = await import('../renderers/web/js/boat-pilot.js');
  const { railSwingRows, TRAIN_NEAR_M } = await import('../renderers/web/js/swing-bridges-1871.js');
  const cityDoc = read('data/context/1871.json');
  const railDoc = read('data/railway/1871.json');
  const city = { doc: cityDoc, group: new THREE.Group() };
  // A railway group as railway.js makes one: a mesh of ties under the Kinzie crossing.
  const railGroup = new THREE.Group();
  const tieMat = new THREE.MeshStandardMaterial();
  const ties = new THREE.InstancedMesh(new THREE.BoxGeometry(2.6, 0.12, 0.2), tieMat, 1);
  ties.position.set(-80, 3.3, -202); railGroup.add(ties);
  let trainAt = null;   // a train's body at (e, n), or none
  let gates = null;   // T-4170: what the swing bridges tell the trains (the spans not shut)
  // its way: toward the Kinzie crossing at `speed`; and a car standing in a yard beside it, which no bridge waits for
  let trainSpeed = 5;
  const trains = { runningNear: (e, n, r) => (trainAt && Math.hypot(trainAt[0] - e, trainAt[1] - n) < r
    ? [{ e: trainAt[0], n: trainAt[1], de: Math.sign(e - trainAt[0]), dn: Math.sign(n - trainAt[1]), speed: trainSpeed, length: 16 }] : []),
    bodiesNear: (e, n) => [{ e: e + 60, n: n + 60, r: 1.4 }],
    setGates: (fn) => { gates = fn; } };
  const probs = [];
  const fleet = await createVessels({ dataBase: new URL('http://x/data/'), sceneId: '1871', terrain, problems: probs,
    hour: () => 16, season: () => 'summer', fire: () => null, city: () => city, pilot: () => pilot,
    rail: () => ({ doc: railDoc, group: railGroup, trains }) });
  const pilot = createBoatPilot({ nav: () => fleet.nav, ground: (e, n) => fleet.bed(e, n), hulls: () => fleet.hulls(),
    standable: () => true, say: (t) => heard.push(t) });
  const heard = [];
  const helm = fleet.helm;
  const railRows = helm.bridges.rows.filter((r) => r.rail);
  const decks = railDoc.tracks.flatMap((t) => (t.deck ?? []).filter((d) => d.kind === 'bridge').map((d) => `${t.line}`));
  ok(railRows.length >= 4 && helm.bridges.rows.length === cityDoc.bridges.length + railRows.length,
    `the railways' swing bridges: ${railRows.length} for ${decks.length} decks over water`);
  // Every railway deck over the river has a span; a double track's two decks are one bridge.
  for (const t of railDoc.tracks) for (const d of (t.deck ?? []).filter((x) => x.kind === 'bridge')) {
    ok(railRows.some((r) => r.rail.tracks.includes(t.id)), `${t.id}'s river crossing has no swing span`);
  }
  const kinzie = railRows.find((r) => r.rail.tracks.includes('cnw_wells_a'));
  ok(kinzie && kinzie.rail.tracks.includes('cnw_wells_b') && kinzie.span > 30 && kinzie.span <= 70,
    `the North-Western's Kinzie Street crossing: ${kinzie?.rail.tracks} span ${kinzie?.span}`);
  // On dry land nothing swings: a heightfield all land gives no rows.
  ok(railSwingRows(railDoc, () => 3).length === 0, 'a railway on dry land made a swing bridge');
  // A closed railway bridge stops her; she never passes through its deck.
  // The bark moored in the North Branch just below the crossing.
  const v = fleet.vessels.find((x) => x.id === 'v1871_north_branch_057') ?? fleet.vessels.find((x) => x.kind === 'bark');
  const craft = fleet.craftOf(v.id);
  // Up the North Branch from the south (Kinzie Street's own bridge stands just north of it).
  const across = { e: kinzie.c[0], n: kinzie.c[1], bearing: (Math.atan2(kinzie.ue, kinzie.un) / DEG - 90 + 360) % 360 };
  const obst = () => helm.bridges.obstaclesNear(across.e, across.n, 80);
  ok(blockedAt({ ...fleet.nav, obstacles: obst() }, craft, across.e, across.n, across.bearing, { ground: () => -3, depth: false })
    === 'the bridge is closed', 'a closed railway bridge did not stop her');
  // Put her 90 m off and steaming for it: while a train is on the bridge it stays shut and she is held short.
  ok(pilot.take(craft), 'the bark was not taken');
  const step = (k, dt = 0.1) => { for (let i = 0; i < k; i++) { pilot.update(dt); fleet.update(dt, cam); } };
  const put = (d) => { v.pose.e = across.e - Math.sin(across.bearing * DEG) * d; v.pose.n = across.n - Math.cos(across.bearing * DEG) * d; v.pose.bearing = across.bearing; };
  put(65);
  trainAt = [kinzie.c[0] + kinzie.ue * 20, kinzie.c[1] + kinzie.un * 20];
  pilot.drive({ forward: 1, strafe: 0 });
  step(400);
  const reach = Math.hypot(v.pose.e - across.e, v.pose.n - across.n);
  ok(kinzie.target === 0 && kinzie.angle === 0 && helm.bridges.waiting(kinzie.id) === 'a train',
    `the railway bridge swung with a train on it (target ${kinzie.target}, angle ${kinzie.angle})`);
  ok(reach > craft.beam / 2 && reach < 45 && pilot.easing === 'a train is on the bridge' && pilot.speed < 0.1, `she went through the railway bridge or never reached it (${reach.toFixed(1)} m off, heard ${heard.join(' / ')})`);
  // The train gone, the bridge opens for her; she passes beside the pivot pier.
  trainAt = null;
  put(65);
  step(220);
  ok(kinzie.target === 90 && kinzie.angle === 90, `the railway bridge did not open for her (${kinzie.angle})`);
  // T-4170 (L1): the trains are told the open span, and its deck's shadow is cut with it.
  ok(typeof gates === 'function' && gates().some((g) => g.id === kinzie.id && g.half > kinzie.span / 2), 'the trains were not told the railway span is open');
  ok(ties.customDepthMaterial?.userData?.swingCut === true || !ties.castShadow, 'the cut railway deck keeps its old shadow');
  ok(helm.bridges.census.swinging >= 1 && kinzie.mesh?.visible, 'no swung span drawn');
  ok(tieMat.userData.swingCut === true, 'the railway\'s own deck is not cut where the span is turned');
  const side = (k) => [across.e + kinzie.ue * kinzie.span * 0.3 * k, across.n + kinzie.un * kinzie.span * 0.3 * k];
  for (const k of [-1, 1]) ok(!blockedAt({ ...fleet.nav, obstacles: obst() }, craft, ...side(k), across.bearing, { ground: () => -3, depth: false }),
    'the open railway bridge still stops her');
  // A train coming while she is clear of the sweep: the span closes for it.
  put(400);
  trainAt = [kinzie.c[0] + kinzie.ue * (TRAIN_NEAR_M - 20), kinzie.c[1] + kinzie.un * (TRAIN_NEAR_M - 20)];
  pilot.leave({ land: false });
  helm.bridges.ask(craft); step(220);
  ok(kinzie.angle === 0, `the railway bridge stayed open for the train (${kinzie.angle})`);
  step(10);
  ok(!gates().some((g) => g.id === kinzie.id), 'a shut railway span is still told to the trains as open');
  ok(probs.length === 0, `problems: ${probs.join('; ')}`);
  fleet.dispose();
}

// --- 4a'. T-4170 (L2): the horse railways' tracks over the street spans; the cars told which are open ---
{
  const { createSwingBridges, horseTracksOver, openStreetSpans, buildSpanGeometry } = await import('../renderers/web/js/swing-bridges-1871.js');
  const horseDoc = read('data/transport/horse_railways_1871.json');
  const sb = createSwingBridges({ city: () => ({ doc: read('data/context/1871.json'), group: new THREE.Group() }) });
  const streetRows = sb.rows.filter((r) => !r.rail);
  const carried = streetRows.filter((r) => horseTracksOver(r, horseDoc).length);
  const clark = streetRows.find((r) => Math.hypot(r.c[0] - 576, r.c[1] - 61) < 30);
  ok(clark && horseTracksOver(clark, horseDoc).length === 2, `Clark Street's span carries the North Division's two tracks (${clark && horseTracksOver(clark, horseDoc)})`);
  ok(carried.length >= 3 && carried.length < streetRows.length, `horse tracks on ${carried.length} of ${streetRows.length} street spans`);
  for (const r of carried) for (const o of horseTracksOver(r, horseDoc)) ok(Math.abs(o) < r.W / 2, `${r.id}: a track off its deck (${o})`);
  const plain = buildSpanGeometry(clark).getAttribute('position').count;
  clark.horse = { offsets: horseTracksOver(clark, horseDoc), half: 0.75 };
  ok(buildSpanGeometry(clark).getAttribute('position').count > plain, 'the turned span draws no rails');
  clark.horse = null;
  ok(openStreetSpans(streetRows).length === 0, 'a shut street span told to the horse cars as open');
  clark.target = 90;
  ok(openStreetSpans(streetRows).map((g) => g.id).join() === clark.id, 'an opening street span not told to the horse cars');
  clark.target = 0;
  sb.dispose();
}

// --- 4b. at a schooner's helm, her deck holds still (Kevin 2026-12-06: "the people looked like they
// were jumping up and down and the surfaces on the boat were moving as the boat moved") -----------
// Her wear is keyed to her, not to where she lies; her heel comes and goes slowly as the wind crosses
// her stern; a hand carried aboard stands on her deck as it is drawn (heave and heel), never a jump.
{
  const { fleetDeckPlan } = await import('../renderers/web/js/fleet-model.js');
  const cityDoc = read('data/context/1871.json');
  const city = { doc: cityDoc, group: new THREE.Group() };
  const probs = [];
  let take = null;
  // One hand at her starboard rail, a figure as humans.js makes it (only what fleet-helm.js asks of one).
  // Kevin, 2026-12-09: "these guys all still jump up and down when the boat is moving". His gait
  // keeps his planted feet in the world, so it is handed her move since the last frame (`carry`)
  // and he is put on her deck BEFORE he is posed: the stub keeps what each frame's pose was given.
  const hand = { personId: 'p_hand', e: 0, n: 0, heading: 0, standY: null, indoors: false, root: new THREE.Object3D(),
    carried: null, posedAt: null, posedWith: null,
    carry(m) { if (this.carried) this.carried.premultiply(m); else this.carried = m.clone(); },
    update() { this.posedAt = this.root.position.clone(); this.posedWith = this.carried; this.carried = null; },
    place() { this.root.position.set(this.e, this.standY ?? 0, -this.n); }, stopPath() {}, setState() {} };
  const humans = { withhold: () => () => {}, get: () => hand, transferred: () => false };
  const fleet = await createVessels({ dataBase: new URL('http://x/data/'), sceneId: '1871', terrain, problems: probs,
    hour: () => 11, season: () => 'summer', fire: () => null, city: () => city,
    people: () => ({ humans, hands: (id) => (id === take?.id ? ['p_hand'] : []), decks: null }), pilot: () => null });
  take = fleet.vessels.find((v) => v.kind === 'schooner' && v.rec.state === 'moored');
  ok(take, 'no moored schooner to take');
  const plan = fleetDeckPlan('schooner');
  const hx = 0, hz = plan.half(0) - 0.6;
  const b = (take.rec.bearing ?? 0) * DEG;
  hand.e = take.rec.e + Math.sin(b) * hx + Math.cos(b) * hz; hand.n = take.rec.n + Math.cos(b) * hx - Math.sin(b) * hz;
  const at = new THREE.PerspectiveCamera(62, 16 / 9, 0.5, 28000);
  at.position.set(take.pose.e, 4, -take.pose.n); at.updateMatrixWorld();
  fleet.update(0.1, at);
  const seed0 = take.seed;
  fleet.craftOf(take.id).begin();
  ok(take.hands?.length === 1 && take.hands[0].actor === hand, 'her hand at the rail was not carried');
  const windFrom = 225;
  let worstY = 0, worstHeel = 0, lastY = null, lastHeel = take.heel, off = 0, crossed = false;
  let posedOff = 0, rideOff = 0, rides = 0, lastFoot = null;
  for (let i = 0; i < 240; i++) {
    // Way on, and her head swung slowly through the wind astern (relative 180 at bearing 45).
    take.speed = 3;
    take.pose.bearing = (20 + i * 0.25) % 360;
    take.pose.e += Math.sin(take.pose.bearing * DEG) * 0.3; take.pose.n += Math.cos(take.pose.bearing * DEG) * 0.3;
    at.position.set(take.pose.e, 4, -take.pose.n); at.updateMatrixWorld();
    fleet.update(0.1, at);
    if ((((windFrom - take.pose.bearing) % 360) + 360) % 360 < 180) crossed = true;
    worstHeel = Math.max(worstHeel, Math.abs(take.heel - lastHeel)); lastHeel = take.heel;
    // Where her deck is under his feet as she is drawn: her matrix on the plan's floor at his spot.
    const foot = new THREE.Vector3(hx, plan.floor(hx, hz), hz).applyMatrix4(take.matrix);
    off = Math.max(off, Math.abs(hand.standY - foot.y), Math.hypot(hand.e - foot.x, hand.n + foot.z));
    if (lastY !== null) worstY = Math.max(worstY, Math.abs(hand.standY - lastY));
    lastY = hand.standY;
    // Posed where he stands this frame, and told how her deck moved since the last: where his
    // foot was then, carried by that move, is where it is now (her deck, rigid, under way).
    posedOff = Math.max(posedOff, hand.posedAt ? hand.posedAt.distanceTo(foot) : Infinity);
    if (lastFoot) {
      if (hand.posedWith) { rides++; rideOff = Math.max(rideOff, lastFoot.clone().applyMatrix4(hand.posedWith).distanceTo(foot)); }
      else rideOff = Infinity;
    }
    lastFoot = foot.clone();
  }
  ok(posedOff < 1e-6, `her hand was posed ${posedOff.toFixed(3)} m from where he stands on her deck this frame`);
  ok(rides > 200 && rideOff < 0.01, `her hand's gait was not carried with her deck (${rides} frames carried, ${rideOff.toFixed(3)} m off): it walks him after the hull`);
  ok(crossed, 'the test never brought the wind across her stern');
  ok(off < 1e-6, `her hand stood ${off.toFixed(3)} m off her deck as drawn`);
  ok(worstHeel <= 1.5 * DEG * 0.1 + 1e-9, `her heel changed ${(worstHeel / DEG).toFixed(2)} degrees in 0.1 s (at a stroke)`);
  ok(worstY < 0.03, `her hand jumped ${worstY.toFixed(3)} m in 0.1 s`);
  ok(take.seed === seed0, 'her wear seed changed as she moved');
  for (const m of fleet.fleet.meshes.values()) {
    if (!m) continue;
    for (let i = 0; i < m.used; i++) ok(m.aSeed.getX(i) >= 0 && m.aSeed.getX(i) < 1, `${m.mesh.name}: wear seed ${m.aSeed.getX(i)}`);
  }
  const slots = [...fleet.fleet.meshes.values()].filter((m) => m && m.used);
  const hers = slots.some((m) => [...Array(m.used).keys()].some((i) => Math.abs(m.aSeed.getX(i) - Math.fround(seed0)) < 1e-6));
  ok(hers, 'her own wear seed is not drawn with her');
  ok(take.pose.y === take.heave, 'the helm eye does not ride her heave');
  ok(probs.length === 0, `schooner helm problems: ${probs.join('; ')}`);
  fleet.dispose();
}

// --- 4c. the wakes (wakes-1871.js, Kevin 2026-12-25: "i think the boats are missing their wakes in 1871") ---
// Every hull under way trails one from the first frame, astern of her and inside Kelvin's wedge, with
// nothing left of it at its end; none lies behind a hull at rest; it goes with the evening, comes with a
// hull taken out, bends where she turns, holds at the helm's fastest, and is gone after she stops.
{
  const { WEDGE, MAX_WAKES, wakeStrength } = await import('../renderers/web/js/wakes-1871.js');
  ok(Math.abs(Math.atan(WEDGE) / DEG - 19.47) < 0.01, 'the wedge is not Kelvin\'s');
  ok(wakeStrength(0, 22) === 0 && wakeStrength(3.2, 22) > 0.7 && wakeStrength(16, 22) > wakeStrength(3.2, 22) && wakeStrength(16, 22) <= 1.5, 'a wake does not grow with her way');
  let hr = 16;
  const probs = [];
  const fleet = await createVessels({ dataBase: new URL('http://x/data/'), sceneId: '1871', terrain, problems: probs,
    hour: () => hr, season: () => 'summer', fire: () => null });
  const { wakes } = fleet.fleet, geo = wakes.mesh.geometry;
  const eye = new THREE.PerspectiveCamera(50, 16 / 9, 1, 8000);
  eye.position.set(1900, 150, -150); eye.updateMatrixWorld();
  const run = (n, dt = 0.1) => { for (let i = 0; i < n; i++) fleet.update(dt, eye); };
  const RINGS = geo.getAttribute('position').count / MAX_WAKES / 5;
  // Ribbon k's points: where, how far astern and abeam, age, and how much is left of it there.
  const ribbon = (k) => Array.from({ length: RINGS * 5 }, (_, i) => {
    const j = k * RINGS * 5 + i, g = (name, c) => geo.getAttribute(name).array[j * geo.getAttribute(name).itemSize + c];
    return { e: g('position', 0), n: -g('position', 2), y: g('position', 1), x: g('aWake', 0), side: g('aWake', 1), age: g('aWake', 3), left: g('aTrack', 3), made: g('aHull', 2) };
  });
  const sound = (what) => {
    for (const a of ['position', 'aWake', 'aHull', 'aTrack', 'aRun']) {
      const { array, itemSize } = geo.getAttribute(a), n = wakes.census.wakes * RINGS * 5 * itemSize;
      for (let i = 0; i < n; i++) if (!Number.isFinite(array[i])) ok(false, `${what}: ${a}[${i}] is ${array[i]}`);
    }
    for (let k = 0; k < wakes.census.wakes; k++) {
      const r = ribbon(k);
      ok(r.slice(-5).every((p) => p.left === 0), `${what}: ribbon ${k} ends at a stroke`);
      ok(r.every((p) => p.y > 0 && p.y < 0.1), `${what}: ribbon ${k} does not lie on the water`);
    }
  };
  run(1);
  const goers = fleet.vessels.filter((v) => v.rec.route);
  ok(wakes.mesh.visible && wakes.census.wakes === goers.length, `${wakes.census.wakes} wakes for ${goers.length} hulls under way`);
  sound('at the opening');
  goers.forEach((v, k) => {
    const r = ribbon(k), f = [Math.sin(v.pose.bearing * DEG), Math.cos(v.pose.bearing * DEG)];
    ok(Math.hypot(r[2].e - v.pose.e, r[2].n - v.pose.n) < v.L * 0.51, `${v.id}: her wake does not start at her bow`);
    ok(r.some((p) => p.left > 0.9 && p.x > v.L * 2), `${v.id}: no wake laid astern of her at the opening`);
    ok(r.filter((p) => p.x > v.L * 0.6 && p.x < v.L * 1.4).every((p) => (p.e - v.pose.e) * f[0] + (p.n - v.pose.n) * f[1] < 6), `${v.id}: her wake runs ahead of her`);
  });
  run(300);
  ok(wakes.census.wakes === goers.length, 'a wake was lost as she went');
  sound('under way');
  // the evening: they lie still, and what they left fades within its life
  hr = 21; run(1);
  ok(wakes.census.wakes === goers.length, 'the wakes went at a stroke with the evening');
  run(500, 0.25);
  ok(wakes.census.wakes === 0 && !wakes.mesh.visible, `${wakes.census.wakes} wakes behind hulls at rest`);
  // a moored tug taken out by the visitor and driven fast, turning hard
  const v = fleet.vessels.find((x) => x.kind === 'tug' && x.rec.state === 'moored'), craft = fleet.craftOf(v.id);
  craft.begin();
  const p = { e: 2200, n: -300, bearing: 90 };
  craft.move(p); run(1);
  ok(wakes.census.wakes === 0, 'a hull set down elsewhere trailed a wake across the town');
  for (const [u, turn] of [[3, 0], [16, 0], [16, 13], [5, -13]]) {
    for (let i = 0; i < 120; i++) {
      p.bearing = (p.bearing + turn * 0.1 + 360) % 360;
      p.e += Math.sin(p.bearing * DEG) * u * 0.1; p.n += Math.cos(p.bearing * DEG) * u * 0.1;
      craft.move(p, { speed: u }); run(1);
    }
    ok(wakes.census.wakes === 1, `at ${u} m/s, turning ${turn} a second, ${wakes.census.wakes} wakes`);
    sound(`at ${u} m/s, turning ${turn}`);
    ok(ribbon(0)[0].made > 0.7, `at ${u} m/s her wake is made at ${ribbon(0)[0].made}`);
  }
  // she stops: it fades where it lies, and is let go
  run(400, 0.25);
  ok(wakes.census.wakes === 0, 'her wake outlived her stopping');
  // far off, none
  hr = 16; eye.position.set(-9000, 150, -150); eye.updateMatrixWorld(); run(2);
  ok(wakes.census.wakes === 0, 'wakes drawn from 10 km off');
  ok(probs.length === 0, `wake problems: ${probs.join('; ')}`);
  fleet.dispose();
}

// --- 4. nothing pops as the visitor walks up (T-3553, Kevin 2026-12-04) --------------------------
// Walk up the main river from the west in 2 m steps at each detail: every hull's share of the near
// template and of being drawn at all changes a little per step, never at a stroke; the near
// template never holds more than its cap; and every drawn hull with masts has her lines.
const { createFleet } = await import('../renderers/web/js/fleet.js');
// T-4941. Watch the Green Bay's mast tips and shrouds with a fixed
// visitor. Each endpoint stays fixed in the ship's own frame as she rolls.
for (const detail of ['full', 'light']) {
  const green = doc.vessels.find(v => v.name === 'Green Bay');
  const fleet = createFleet({ doc: { ...doc, vessels: [green] }, detail, terrain, hour: () => 16 },
    { group: new THREE.Group(), census: { refused: 0 }, things: [] });
  const eye = new THREE.PerspectiveCamera(60, 16 / 9, .1, 8000);
  eye.position.set(green.e - 5, 3, -green.n + 10);
  eye.lookAt(green.e, 29, -green.n);
  fleet.update(.01, eye);
  const hull = fleet.vessels[0];
  const inverse = hull.matrix.clone().invert();
  const lines = ['fleet-rigging', 'fleet-rigging-fine'].map(name => {
    const g = fleet.group.getObjectByName(name).geometry;
    const attr = g.attributes.position;
    const local = Array.from({ length: g.drawRange.count }, (_, i) =>
      new THREE.Vector3().fromBufferAttribute(attr, i).applyMatrix4(inverse));
    ok(local.length > 0, detail + ' exercises ' + name);
    return { g, attr, local, colorVersion: g.attributes.color.version };
  });
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  let gap = 0;
  for (let frame = 0; frame < 60; frame++) {
    fleet.update(.1, eye);
    for (const { g, attr, local, colorVersion } of lines) {
      assert.equal(g.attributes.position, attr);
      assert.equal(g.attributes.color.version, colorVersion, 'steady membership does not re-upload colours');
      for (let i = 0; i < local.length; i++) {
        gap = Math.max(gap, a.fromBufferAttribute(attr, i).distanceTo(b.copy(local[i]).applyMatrix4(hull.matrix)));
      }
    }
  }
  ok(gap < .001, detail + ' rigging separates from its hull by ' + gap + ' m');
  fleet.dispose();
}
h = 16; sea = 'summer';
for (const detail of ['full', 'balanced', 'light']) {
  const probs = [];
  const f = createFleet({ doc, terrain, problems: probs, detail, hour: () => 16, season: () => 'summer', fire: () => null },
    { group: new THREE.Group(), census: { refused: 0 }, things: [] });
  ok(probs.length === 0, `${detail}: ${probs.join('; ')}`);
  const walkCam = new THREE.PerspectiveCamera(62, 16 / 9, 0.5, 28000);
  const prev = new Map();
  let worstNear = 0, worstFar = 0, steps = 0, linesMin = Infinity;
  for (let e = -2600; e <= 1400; e += 2) {
    walkCam.position.set(e, 3, -60); walkCam.lookAt(e + 100, 3, -60); walkCam.updateMatrixWorld();
    f.update(0, walkCam);
    steps++;
    for (const v of f.vessels) {
      if (v.rec.route) continue;   // the movers move on their own
      const p = prev.get(v);
      if (p) { worstNear = Math.max(worstNear, Math.abs(v.nearF - p.nearF)); worstFar = Math.max(worstFar, Math.abs(v.farF - p.farF)); }
      prev.set(v, { nearF: v.nearF, farF: v.farF });
    }
    let near = 0;
    for (const m of f.fleet.meshes.values()) if (m && m.mesh.name.endsWith('|near')) near += m.used;
    ok(near <= ({ full: 22, balanced: 14, light: 8 })[detail], `${detail}: ${near} hulls in the near template at e=${e}`);
    const rigged = f.vessels.filter((v) => v.drawn && v.char <= 0.5 && v.kind !== 'canal_boat').length;
    if (rigged) linesMin = Math.min(linesMin, f.census.lines / rigged);
  }
  ok(worstNear < 0.2, `${detail}: a hull's share of the near template jumped ${worstNear.toFixed(2)} in one 2 m step (a pop)`);
  ok(worstFar < 0.05, `${detail}: a hull's fade far off jumped ${worstFar.toFixed(2)} in one 2 m step (a pop)`);
  ok(linesMin >= 8, `${detail}: only ${linesMin.toFixed(1)} line ends per drawn rigged hull (masts and rigging would be missing far off)`);
  ok([...f.fleet.meshes.values()].every(m => !m.mesh.geometry.userData.uploadReleased),
    detail + ': detail alone must not release hulls');
  f.dispose();
}

console.log(`test_fleet_1871: OK — ${checks} checks; ${doc.vessels.length} vessels; triangles per template ${JSON.stringify(sizes)}`);
