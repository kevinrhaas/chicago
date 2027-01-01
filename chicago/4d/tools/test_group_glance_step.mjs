// SPDX-License-Identifier: GPL-3.0-or-later
// T-4322 (People H37, "make groups respond to one another"), round 12. The people review of dev with
// round 11 (build-server pictures, run 52130575776, 1871 State Street on a Sunday) still saw:
//   - a pack of near-identical walkers in the same sweaters and trousers advancing in step
//     (groups/state-street-sunday-1871-f02.jpg): a party of the 1871 street crowd
//     (town-crowd-1871.js) drew each member's body at random, so a party often wore one body twice,
//     and crowd.js began each member's stride at the party's shared place along its way, so two
//     abreast put the same foot down together the whole walk;
//   - two oncoming walkers looking straight at the camera (f07): human-life.js gave a walker the
//     same look at a visitor near in front as one standing (chance 0.75 of each new look, held
//     1.6-4.2 s), up to the moment they passed;
// and round 11 left "the 1835 town has 297 pairs under 0.6 m": a household's walk out of its door
// laid inside where its neighbours' knot at the door stands (street-knots.js).
//
// Deterministic, Node only, no browser:
//   A. two walking abreast pass a visitor standing on the walk (1.5 m to one side), from 20 m off
//      to 10 m past, in 12 casts, with the real human-life.js on real figures (lod1 GLBs): the share
//      of the time the visitor is near and in front that each spends looking at them, the longest
//      look, both looking at once, and any look still held inside GAZE.passing.from_m;
//   B. the real 1871 streets, doors and people, Sunday 1 October at 15:30 (the review's hour) and
//      Sunday 8 October at 16:00, downtown: parties with one body worn twice; and, with the real crowd
//      layer (crowd.js) reading them, two of a party abreast whose strides are within 0.08 of a
//      cycle of each other (the same foot down together). Before, a party member's stride began at
//      the party's place along its way (crowd.js `cycle ?? phase`, `phase` shared abreast), so the
//      before count is the share of abreast pairs with the same route phase;
//   C. 1835 (data/humans/inside_1835.json) with its knots at the doors (street-knots.js), each
//      quarter hour 06:00-22:00 on 1 July: times two of a household are out at once with a walk,
//      and those whose places or walk lines come within 0.6 m (as the crowd draws them, `outdoors`).
//
// GROUP_GLANCE_BASE=<dir> loads human-life.js, town-crowd-1871.js, human-days.js and crowd.js from <dir> instead
// and prints the same numbers without asserting (the PR's "before": this run against dev's files).
//
// What it cannot show: how it looks. C is on open ground (no walls given to the days, as
// test_group_room.mjs B), and A is the head and eyes only, not a whole walk drawn.
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { registerHooks } from 'node:module';
import { distanceToPolygon } from '../renderers/web/js/flight-clearance.js';
import { stateStreetPassing } from './state_street_passing_1871.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const web = path.join(root, 'renderers/web');
const jsDir = path.join(web, 'js');
const BASE = process.env.GROUP_GLANCE_BASE ? path.resolve(process.env.GROUP_GLANCE_BASE) : null;
const SWAPPED = new Set(['town-crowd-1871.js', 'human-days.js', 'crowd.js'].filter((f) => !BASE || fsSync.existsSync(path.join(BASE, f))));
const vendorDir = path.join(web, 'vendor/three-0.185.1');
const threeDir = pathToFileURL(vendorDir + '/');
const baseHref = BASE ? pathToFileURL(BASE + '/').href : null;
const hooks = registerHooks({
  resolve(spec, ctx, next) {
    if (spec === 'three') return { url: new URL('three.module.js', threeDir).href, shortCircuit: true };
    if (spec.startsWith('three/addons/')) return { url: new URL(spec.slice(6), threeDir).href, shortCircuit: true };
    if (BASE && spec.startsWith('./') && ctx.parentURL) {
      const name = spec.slice(2);
      if (SWAPPED.has(name)) return { url: new URL(name, baseHref).href, shortCircuit: true };
      if (ctx.parentURL.startsWith(baseHref)) return { url: pathToFileURL(path.join(jsDir, name)).href, shortCircuit: true };
    }
    return next(spec, ctx);
  },
});
const mod = (name) => import(pathToFileURL(BASE && SWAPPED.has(name) ? path.join(BASE, name) : path.join(jsDir, name)).href);
const THREE = await import(new URL('three.module.js', threeDir).href);
const tc = await mod('town-crowd-1871.js');
const days = await mod('human-days.js');
const crowdMod = await mod('crowd.js');
const { streetKnots } = await mod('street-knots.js');
const { createStreetDoors } = await mod('street-doors-1871.js');
const { CityPlacement } = await mod('city-footprints-1871.js');
const fc = await mod('fire-crowd.js');
const { fitEyePivots, fitEyeYaw } = await mod('human-skin.js');
hooks.deregister();
const readJson = (rel) => JSON.parse(fsSync.readFileSync(path.join(root, rel), 'utf8'));
let checks = 0;
const ok = (cond, msg) => { checks++; if (!BASE) assert(cond, msg); };
const t0 = Date.now();

// ── A. two walkers passing the visitor ───────────────────────────────────────────────────
{
  // human-life.js and its loader as test_human_gaze_scenes.mjs reads them (three.core, GLTFLoader).
  const three = new URL('three.core.js', threeDir).href;
  const T = await import(three);
  const data = (text) => `data:text/javascript;base64,${Buffer.from(text).toString('base64')}`;
  const utils = {};
  for (const name of ['BufferGeometryUtils', 'SkeletonUtils']) {
    utils[name] = data((await fs.readFile(path.join(vendorDir, `addons/utils/${name}.js`), 'utf8')).replace("from 'three'", `from '${three}'`));
  }
  const gltfURL = pathToFileURL(path.join(vendorDir, 'addons/loaders/GLTFLoader.js'));
  const loaderSource = (await fs.readFile(gltfURL, 'utf8')).replace(/from '([^']+)'/g, (_, spec) => {
    const name = Object.keys(utils).find((k) => spec.endsWith(`/${k}.js`));
    return `from '${spec === 'three' ? three : name ? utils[name] : new URL(spec, gltfURL).href}'`;
  });
  const { GLTFLoader } = await import(data(loaderSource));
  const { MeshoptDecoder } = await import(pathToFileURL(path.join(vendorDir, 'addons/libs/meshopt_decoder.module.js')).href);
  await MeshoptDecoder.ready;
  globalThis.self ??= globalThis;
  const js = async (dir, name) => (await fs.readFile(path.join(dir, name), 'utf8')).replace("from 'three'", `from '${three}'`);
  const driverLife = data(await js(jsDir, 'driver-life.js'));
  const lifeDir = BASE && fsSync.existsSync(path.join(BASE, 'human-life.js')) ? BASE : jsDir;
  const { createHumanLife, LIFE_MODES, GAZE } = await import(data((await js(lifeDir, 'human-life.js')).replace("from './driver-life.js'", `from '${driverLife}'`)));
  const FROM_M = GAZE.passing?.from_m ?? 2.6;
  const DEG = Math.PI / 180, HZ = 30, DT = 1 / HZ;
  const glbs = new Map();
  async function walker(id, asset) {
    if (!glbs.has(asset)) {
      const bytes = await fs.readFile(path.join(root, `assets/humans/web/${asset}.lod1.glb`));
      // Geometry only (as test_human_gaze_scenes.mjs: no textures to decode in Node).
      const n = bytes.readUInt32LE(12), doc = JSON.parse(bytes.subarray(20, 20 + n));
      for (const m of doc.materials ?? []) { delete m.normalTexture; delete m.occlusionTexture; delete m.emissiveTexture; if (m.pbrMetallicRoughness) { delete m.pbrMetallicRoughness.baseColorTexture; delete m.pbrMetallicRoughness.metallicRoughnessTexture; } }
      const json0 = Buffer.from(JSON.stringify(doc)), json = Buffer.concat([json0, Buffer.alloc(-json0.length & 3, 32)]);
      const bin = bytes.subarray(28 + n), out = Buffer.alloc(28 + json.length + bin.length);
      out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8);
      out.writeUInt32LE(json.length, 12); out.writeUInt32LE(0x4e4f534a, 16); json.copy(out, 20);
      out.writeUInt32LE(bin.length, 20 + json.length); out.writeUInt32LE(0x004e4942, 24 + json.length); bin.copy(out, 28 + json.length);
      glbs.set(asset, out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength));
    }
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(glbs.get(asset).slice(0), '');
    const rootObj = new T.Group(); rootObj.add(gltf.scene);
    const mixer = new T.AnimationMixer(gltf.scene);
    mixer.clipAction(gltf.animations.find((a) => a.name === 'walk') ?? gltf.animations.find((a) => a.name === 'idle')).play();
    mixer.update(0); rootObj.updateMatrixWorld(true);
    fitEyePivots(gltf.scene); fitEyeYaw(gltf.scene);
    const life = createHumanLife({ id, scene: gltf.scene });
    assert(life, `${asset} binds`);
    return { id, root: rootObj, mixer, life };
  }
  const CASTS = 12, SPEED = 1.3, SIDE = 1.5, FROM = 20, PAST = 10;
  const eye = new T.Vector3(0, 1.6, 0);
  const assets = ['mahoney_patrick_1835', 'glessner_john_j_1904', 'teen_boy_1904', 'glessner_frances_m_1904', 'teen_girl_1904', 'bardwell_otis_1835'];
  let near = 0, looked = 0, both = 0, bothNear = 0, inside = 0, longest = 0, maxShare = 0;
  for (let c = 0; c < CASTS; c++) {
    const pair = [await walker(`pass${c}a`, assets[c % assets.length]), await walker(`pass${c}b`, assets[(c + 2) % assets.length])];
    // Abreast, 0.78 m apart (group-pace.js PARTY.across_m), walking north past the visitor on their east.
    const lane = [SIDE, SIDE + 0.78];
    const per = pair.map(() => ({ near: 0, looked: 0, run: 0 }));
    const frames = Math.round((FROM + PAST) / SPEED * HZ);
    for (let i = 0; i < frames; i++) {
      const s = -FROM + i * DT * SPEED;     // their n, the visitor at 0
      let lookingNow = 0, nearNow = 0;
      pair.forEach((w, k) => {
        w.root.position.set(lane[k], 0, -s); w.root.rotation.y = Math.PI;   // facing north (three's -z)
        w.root.updateMatrixWorld(true);
        w.life.unwind(); w.mixer.update(DT);
        w.life.apply(DT, { state: 'walking', root: w.root, viewer: eye });
        const v = w.root.worldToLocal(eye.clone()), d = Math.hypot(v.x, v.y - 1.5, v.z);
        const isNear = d < (LIFE_MODES.walking?.visitor_m ?? 8) && Math.abs(Math.atan2(v.x, v.z)) < 70 * DEG;
        const look = w.life.snapshot().gaze === 'visitor';
        if (isNear) { per[k].near++; nearNow++; if (look) { per[k].looked++; lookingNow++; } }
        per[k].run = look ? per[k].run + DT : 0;
        longest = Math.max(longest, per[k].run);
        if (look && d <= FROM_M - 0.05) inside += DT;
      });
      if (nearNow === 2) { bothNear++; if (lookingNow === 2) both++; }
    }
    for (const p of per) { near += p.near; looked += p.looked; maxShare = Math.max(maxShare, p.near ? p.looked / p.near : 0); }
  }
  const share = near ? looked / near : 0, bothShare = bothNear ? both / bothNear : 0;
  console.log(`A. two walking abreast past a visitor 1.5 m off, ${CASTS} casts${BASE ? ' [base]' : ''}: each looks at the visitor ${(100 * share).toFixed(0)}% of the time the visitor is near and in front (most ${(100 * maxShare).toFixed(0)}%), longest look ${longest.toFixed(1)} s, both at once ${(100 * bothShare).toFixed(0)}%, a look held inside ${FROM_M} m ${inside.toFixed(1)} s`);
  ok(share < 0.12 && maxShare < 0.3, `walkers glance at the visitor, no more (${(100 * share).toFixed(0)}%, most ${(100 * maxShare).toFixed(0)}%)`);
  ok(longest <= 1.05, `no look at the visitor longer than a glance (${longest.toFixed(2)} s)`);
  ok(bothShare === 0, `never both of a pair looking at once (${(100 * bothShare).toFixed(0)}%)`);
  ok(inside === 0, `a look let go before they meet (${inside.toFixed(2)} s inside ${FROM_M} m)`);
}

// ── B. the 1871 street crowd's parties ───────────────────────────────────────────────────
const ctx = readJson('data/context/1871.json');
const inside1871 = readJson('data/humans/inside_1871.json');
const streets = ctx.streets.filter((r) => !Array.isArray(r) && r.width_m > 0);
const kit = new Map(readJson('data/context/1871/kit.json').templates.map((t) => [t.id, t]));
const CELL = 64, cells = new Map();
const put = (r, e, n, rad) => {
  for (let i = Math.floor((e - rad) / CELL); i <= Math.floor((e + rad) / CELL); i++) for (let k = Math.floor((n - rad) / CELL); k <= Math.floor((n + rad) / CELL); k++) {
    const q = `${i},${k}`;
    if (!cells.has(q)) cells.set(q, []);
    cells.get(q).push(r);
  }
};
for (const b of ctx.buildings) {
  const r = new CityPlacement(b, kit.get(b.kit), b.e, b.n, b.width_m, b.depth_m, b.eave_m, b.base_m, b.bearing_deg ?? 0, b.id, b.district);
  put(r, r.e, r.n, r.radius);
}
for (const l of readJson('data/landmarks/1871.json').landmarks) {
  const es = l.pts.map((p) => p[0]), ns = l.pts.map((p) => p[1]);
  const e = (Math.min(...es) + Math.max(...es)) / 2, n = (Math.min(...ns) + Math.max(...ns)) / 2;
  put({ id: `landmark:${l.id}`, pts: l.pts, landmark: true }, e, n, Math.max(Math.max(...es) - e, Math.max(...ns) - n));
}
// T-4741. Check the actual lens and sightline against the city's rotated shop fronts.
{
  const anchor = readJson('data/scenes/1871.json').anchors.find(a => a.id === 'sunday_state_street');
  const { cam, look } = stateStreetPassing(streets, anchor);
  const nearby = (e, n) => cells.get(`${Math.floor(e / CELL)},${Math.floor(n / CELL)}`) ?? [];
  const clearance = (e, n) => Math.min(...nearby(e, n).map(b => distanceToPolygon(e, n, b.pts)));
  const gap = clearance(cam.e, cam.n);
  ok(gap > 1, 'the State Street observer stands outside the shops');
  ok(look.n > cam.n && Math.abs(look.e - cam.e) < 3, 'the lens faces north along the walk');
  for (let i = 1; i <= 30; i++) {
    const e = cam.e + (look.e - cam.e) * i / 30;
    ok(clearance(e, cam.n + i) > 1, `the west walk is visible ${i} m ahead`);
  }
  console.log(`State Street passing camera at ${cam.e.toFixed(2)}, ${cam.n.toFixed(2)} clears the nearest wall by ${gap.toFixed(2)} m`);
}
const doors = createStreetDoors({ near: (e, n) => cells.get(`${Math.floor(e / CELL)},${Math.floor(n / CELL)}`) ?? [], along: fc.alongChain });
const STATE = { e: 835, n: -440 };
const fold = (x) => { const d = ((x % 1) + 1) % 1; return Math.min(d, 1 - d); };
{
  for (const [date, hour] of [['1871-10-01', 15.5], ['1871-10-08', 16]]) {
    const town = tc.createTownCrowd({ streets, hour: () => hour, date: () => date, people: inside1871.people, tier: () => 'full', doors, parties: true });
    const rows = town.outdoors(STATE, 600, Infinity);
    const by = new Map();
    for (const o of rows) if (o.party) (by.get(o.party.id) ?? by.set(o.party.id, []).get(o.party.id)).push(o);
    let parties = 0, twice = 0, abreast = 0, samePhase = 0;
    for (const ms of by.values()) {
      if (ms.length !== ms[0].party.n) continue;
      parties++;
      if (new Set(ms.map((o) => o.asset_id)).size < ms.length) twice++;
      for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) {
        if (ms[i].party.behind !== ms[j].party.behind) continue;
        abreast++;
        if (fold((ms[i].phase ?? 0) - (ms[j].phase ?? 0)) < 0.08) samePhase++;
      }
    }
    console.log(`B. ${date} ${hour} h, within 600 m of State Street${BASE ? ' [base]' : ''}: ${parties} whole parties, ${twice} wearing one body twice; ${abreast} pairs abreast, ${samePhase} sharing a place along their way (where a stride began before)`);
    ok(parties > 1000, `parties out (${parties})`);
    ok(twice === 0, `no party wears one body twice (${twice})`);
  }
  // The strides, as the crowd layer begins them: a short read of State Street.
  const H = 15.5, DATE = '1871-10-01';
  const source = tc.createTownCrowd({ streets, hour: () => H, date: () => DATE, people: inside1871.people, tier: () => 'full', doors, parties: true });
  // Stand-in whole figures (as test_crowd_parties.mjs C): they walk their path; nothing is drawn.
  const createActor = (instance) => ({ id: instance.id, instance, e: instance.placement.local_e, n: instance.placement.local_n, heading: instance.placement.heading_deg,
    body: null, disposed: false, root: new THREE.Object3D(), path: null, state: 'walking', yields: true, paceK: 1, strideK: 1, steer: 0, inRange: true,
    place() {}, setState(st) { this.state = st; }, walkPath(pts, { speed }) { this.path = { pts, speed, leg: 0, arrived: false }; return true; },
    update() {}, dispose() { this.disposed = true; } });
  const humans = { actors: [], shown: true, assets: { acquire() { return new Promise(() => {}); }, release() {} }, createActor };
  const dayStub = { outdoors: () => [], get when() { return { date: DATE, hour: H }; }, get handedBack() { return 0; } };
  const layer = crowdMod.createCrowd({ humans, days: dayStub, tier: 'full', scene: '1871', heightAt: () => 0 });
  const listed = source.outdoors(STATE, 120, Infinity);
  const rowOf = new Map(listed.map((o) => [o.person, o]));
  layer.addSource({ outdoors: (v, within, limit) => source.outdoors(v, Math.min(within, 120), limit) });
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 2000);
  camera.position.set(STATE.e, 1.6, -STATE.n); camera.lookAt(STATE.e, 1.6, -STATE.n + 30); camera.updateMatrixWorld();
  for (let f = 0; f < 10; f++) layer.update(0.05, camera, { e: STATE.e, n: STATE.n });
  const drawn = new Map(layer.sample(100000).map((p) => [p.key, p]));
  let pairs = 0, inStep = 0, unset = 0;
  const parties = new Map();
  for (const [key, p] of drawn) { const o = rowOf.get(key); if (o?.party) (parties.get(o.party.id) ?? parties.set(o.party.id, []).get(o.party.id)).push({ o, p }); }
  for (const ms of parties.values()) for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) {
    if (ms[i].o.party.behind !== ms[j].o.party.behind) continue;
    // Before (no `cycle` given) a stride began at the route phase.
    const ci = ms[i].p.cycle ?? ms[i].o.phase, cj = ms[j].p.cycle ?? ms[j].o.phase;
    if (ms[i].p.cycle == null || ms[j].p.cycle == null) unset++;
    pairs++;
    if (fold(ci - cj) < 0.08) inStep++;
  }
  layer.dispose();
  const share = pairs ? inStep / pairs : 0;
  console.log(`   the crowd layer's strides on State Street (${DATE} ${H} h): ${pairs} pairs of a party abreast drawn, ${inStep} (${(100 * share).toFixed(0)}%) within 0.08 of a cycle of each other${unset ? ` (${unset} pairs read before their stride was set: their route phase)` : ''}`);
  ok(pairs >= 20, `parties drawn abreast (${pairs})`);
  ok(share < 0.3, `two of a party abreast not in step (${(100 * share).toFixed(0)}%, about 16% by chance)`);
}

// ── C. 1835: households' walks and the knots at their doors ──────────────────────────────
{
  const inside = readJson('data/humans/inside_1835.json');
  const homeOf = new Map(inside.people.map((p) => [p.person, p.home]));
  let hour = 6;
  const layer = days.createHumanDays({ humans: { actors: [], shown: true }, hour: () => hour, date: () => '1835-07-01', doors: null,
    visitor: () => ({ e: 0, n: 0 }), inside, spawn: () => null, streetKnots });
  const sd = (q, a, b) => { const de = b.e - a.e, dn = b.n - a.n, L = de * de + dn * dn; const t = L > 0 ? Math.max(0, Math.min(1, ((q.e - a.e) * de + (q.n - a.n) * dn) / L)) : 0; return Math.hypot(q.e - a.e - t * de, q.n - a.n - t * dn); };
  const gap = (P, Q) => Math.min(sd(P[0], Q[0], Q[1]), sd(P[1], Q[0], Q[1]), sd(Q[0], P[0], P[1]), sd(Q[1], P[0], P[1]));
  let pairs = 0, through = 0, onHour = 0;
  const people = new Set();
  for (let h = 6; h <= 22; h += 0.25) {
    hour = h;
    const by = new Map();
    for (const o of layer.outdoors({ e: 0, n: 0 }, 1e5, 1e5)) {
      const home = homeOf.get(o.person);
      if (!home) continue;
      if (!by.has(home)) by.set(home, []);
      by.get(home).push({ person: o.person, walk: o.activity === 'walk' && !!o.to, line: [o.at, o.to ?? o.at] });
    }
    for (const l of by.values()) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
      if (!l[i].walk && !l[j].walk) continue;
      pairs++;
      if (gap(l[i].line, l[j].line) < 0.6) { through++; people.add(l[i].person); people.add(l[j].person); if (Number.isInteger(h) && h >= 7 && h <= 21) onHour++; }
    }
  }
  console.log(`C. 1835, 1 July, each quarter hour 06:00-22:00, knots at the doors${BASE ? ' [base]' : ''}: ${pairs} times two of a household are out at once with a walk; ${through} within 0.6 m (${people.size} people), ${onHour} of them on the hour 07:00-21:00`);
  ok(pairs > 20000, `the households are out (${pairs})`);
  ok(through <= pairs * 0.005, `all but a few of a household's walks keep 0.6 m from the others' places, knots and walks (${through})`);
}
console.log(`test_group_glance_step: ${checks} checks${BASE ? ' (base: not asserted)' : ', all pass'} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
