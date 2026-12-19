// T-4420: the boatmen at the helms of the 1933 lagoon boats and the 1893 fair boats (renderers/web/js/boat-crew.js).
// Pure checks: where each man stands on his boat as she lies and as she turns, that he steps off
// when the visitor takes her helm or leaves her, stays when her own man rides her, the cap on
// whole figures by detail, and that the figures are made by the shared people layer.
import assert from 'node:assert/strict';
import { register } from 'node:module';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}',shortCircuit:true};if(s.startsWith('three/addons/'))return {url:new URL('addons/'+s.slice(13),'${vendor}').href,shortCircuit:true};return next(s,c);
}`), import.meta.url);
const { meshPoint, posePoint, STATIONS_1933, lagoonStations1933, fairStations1893, createBoatCrew, CREW_CAP, dress1933, dress1893 } = await import('../renderers/web/js/boat-crew.js');
const { HELM_EYE } = await import('../renderers/web/js/lagoon-helm-1933.js');
const { FAIR_KINDS_1893 } = await import('../renderers/web/js/fair-boats-helm-1893.js');

let checks = 0;
const ok = (v, m) => { assert.ok(v, m); checks++; };
const near = (a, b, m, tol = 1e-6) => { assert.ok(Math.abs(a - b) <= tol, `${m}: ${a} vs ${b}`); checks++; };
const DEG = Math.PI / 180;

// A 1933 boat's mesh: lagoon-helm-1933.js draw() sets rotation.y = (90 - bearing)°, +x ahead.
for (const bearing of [0, 37, 90, 181, 300]) {
  const mesh = { position: { x: 2200, y: -0.589, z: 3000 }, rotation: { y: (90 - bearing) * DEG }, scale: { x: 1 } };
  const bow = meshPoint(mesh, 5, 0, 0);
  near(bow.e, 2200 + 5 * Math.sin(bearing * DEG), `bow east at ${bearing}`, 1e-9);
  near(bow.n, -3000 + 5 * Math.cos(bearing * DEG), `bow north at ${bearing}`, 1e-9);
  near(((bow.bearing - bearing) + 540) % 360 - 180, 0, `heading at ${bearing}`, 1e-6);
  const stbd = meshPoint(mesh, 0, 0, 2);
  const p = posePoint({ e: 2200, n: -3000, bearing }, 0, 2);
  near(stbd.e, p.e, `starboard east at ${bearing}`, 1e-9);
  near(stbd.n, p.n, `starboard north at ${bearing}`, 1e-9);
}

// Each 1933 man stands aboard: within her hull, on her boards, at her helm.
const HULL = { launch: { length: 11.4, beam: 2.68, deck: 0.6 }, gondola: { length: 10.6, beam: 1.46, deck: 0.4 } };
for (const [kind, st] of Object.entries(STATIONS_1933)) {
  const h = HULL[kind];
  ok(Math.abs(st.x) < h.length / 2 - 1, `${kind} man inside her length`);
  ok(Math.abs(st.z) < h.beam / 2 - 0.25, `${kind} man inside her beam`);
  ok(Math.abs(st.y - h.deck) < 0.1, `${kind} man on her boards`);
  ok(Math.hypot(st.x - HELM_EYE[kind].x, st.z - HELM_EYE[kind].z) < 0.6, `${kind} man where the visitor's eye takes her helm`);
}
// The covered launch's man keeps his hat under her awning (ridge 2.28 m above the water, 1.68 m above her boards).
ok(1.75 * STATIONS_1933.launch.scale < 2.28 - STATIONS_1933.launch.y, 'covered launch pilot clears the awning');

// The 1933 rule: one man a boat, none on a boat the visitor holds or left.
const boat = (id, word, e) => ({ car: { id, word }, mesh: { position: { x: e, y: -0.589, z: 3000 }, rotation: { y: 0 }, scale: { x: 1 } } });
const b1 = boat('lagoon_shuttle_north', 'launch', 2100), b2 = boat('lagoon_shuttle_gate', 'gondola', 2110), b3 = boat('lagoon_launch_0', 'launch', 2500);
const away = new Set([b3]);
const s1933 = lagoonStations1933({ boats: [b1, b2, b3], isAway: (b) => away.has(b) })();
ok(s1933.length === 3, 'a station a 1933 boat');
ok(!s1933[0].hidden && !s1933[1].hidden && s1933[2].hidden, 'the man of a held or left 1933 boat is not aboard');
ok(s1933[1].kind === 'gondola' && s1933[0].kind === 'launch', '1933 kinds');
ok(s1933[0].dress.asset_id === 'glessner_john_j_1904' && s1933[0].dress.look1933?.role === 'operator' && s1933[0].dress.look1933?.jacket, '1933 pilot in an operator\'s jacket');
ok(s1933[0].dress.look1933.cap === 'peak', '1933 pilot in a peaked cap');
ok(JSON.stringify(dress1933('x')) === JSON.stringify(dress1933('x')), '1933 dress is stable');

// The 1893 rule: at the visitor's own hand or left, no man; ridden with her own man steering, he stays.
const fb = (id, kind, extra = {}) => ({ id, kind, k: FAIR_KINDS_1893[kind], pose: { e: 4400, n: -11100, bearing: 45 }, mesh: { position: { y: 0.19 } }, away: false, ...extra });
const g = fb('g', 'gondola'), l = fb('l', 'launch'), s = fb('s', 'sail', { away: true });
let captained = false;
const helm = { boats: [g, l, s], held: g };
const st1893 = fairStations1893(helm, () => ({ captained }));
let list = st1893();
ok(list.find((x) => x.key.endsWith(':g')).hidden, '1893 boat at the visitor\'s own hand: her man is not aboard');
ok(!list.find((x) => x.key.endsWith(':l')).hidden, '1893 boat at her place: her man aboard');
ok(list.find((x) => x.key.endsWith(':s')).hidden, '1893 boat left where the visitor left her: no man');
captained = true; list = st1893();
ok(!list.find((x) => x.key.endsWith(':g')).hidden, '1893 boat ridden with her own man: he stays at her helm');
for (const x of list) {
  const b = helm.boats.find((q) => x.key.endsWith(':' + q.id));
  const at = posePoint(b.pose, b.k.helm.x, b.k.helm.z);
  near(x.e, at.e, `${b.kind} man at her helm (east)`); near(x.n, at.n, `${b.kind} man at her helm (north)`);
  ok(x.y > b.mesh.position.y && x.y < b.mesh.position.y + 1.2, `${b.kind} man stands on her`);
}
ok(dress1893('launch').asset_id === 'glessner_john_j_1904' && dress1893('gondola').asset_id === 'anonymous_working_driver_1904', '1893 dress');

// The layer: whole figures from the shared people layer, nearest first, capped by detail, dropped when hidden.
function fakeHumans() {
  const made = [];
  return { made, createActor(instance, opts) {
    const a = { instance, opts, root: { removeFromParent() { a.removed = true; } }, updates: 0, disposed: false,
      setState(s) { a.state = s; }, place() {}, update() { a.updates++; a.e = a.tow().e; }, dispose() { a.disposed = true; } };
    made.push(a); return a;
  } };
}
const group = { kids: [], add(o) { this.kids.push(o); } };
const many = Array.from({ length: 12 }, (_, i) => ({ key: `k${i}`, e: i * 5, n: 0, y: 0, heading: 0, scale: 1, hidden: false, dress: { asset_id: 'glessner_john_j_1904' } }));
for (const tier of ['full', 'light']) {
  const humans = fakeHumans();
  const crew = createBoatCrew({ humans, scene: '1933', tier, stations: () => many, group });
  const camera = { position: { x: 0, y: 2, z: 0 } };
  crew.update(0.016, camera);
  ok(crew.figures.length === CREW_CAP[tier], `${tier}: capped at ${CREW_CAP[tier]}`);
  ok(crew.figures.every((a) => a.e < CREW_CAP[tier] * 5), `${tier}: nearest first`);
  ok(humans.made.every((a) => a.opts.identity.kind === 'extra' && a.instance.provenance.grade === 'reconstructed'), `${tier}: anonymous, reconstructed`);
  many[0].hidden = true;
  crew.update(0.016, camera);
  ok(humans.made[0].disposed && humans.made[0].removed, `${tier}: hidden man dropped`);
  many[0].hidden = false;
  crew.dispose();
  ok(crew.figures.length === 0, `${tier}: disposed`);
}
console.log(`test_boat_crew: ${checks} checks passed`);
