// T-4420: the boatmen at the helms of the 1933 lagoon boats and the 1893 fair boats (renderers/web/js/boat-crew.js).
// Pure checks: where each man stands on his boat as she lies and as she turns, that he steps off
// when the visitor takes her helm or leaves her, stays when her own man rides her, the cap on
// whole figures by detail, and that the figures are made by the shared people layer.
// T-4425: under way the men work their boats: the pilot's hands on his wheel's rim, turning with
// her turn; the gondolier's on his oar's loom through its stroke (read from lagoon-boats-1933.js's
// own oar), within his arms; at rest, hands free.
// T-4434: the launch's wheel mesh turns with her turn; the gondolier's feet stay on the deck (he
// leans from the ankles); the 1893 men hold their helms (fair-boats-1893.js GEAR_1893), worked under way.
import assert from 'node:assert/strict';
import { register } from 'node:module';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}',shortCircuit:true};if(s.startsWith('three/addons/'))return {url:new URL('addons/'+s.slice(13),'${vendor}').href,shortCircuit:true};return next(s,c);
}`), import.meta.url);
const { meshPoint, posePoint, STATIONS_1933, lagoonStations1933, fairStations1893, createBoatCrew, CREW_CAP, dress1933, dress1893,
  WHEEL_1933, OAR_1933, OAR_SWAY, UNDER_WAY_M_S, wheelGrip, oarGrip, oarPoint, toMan } = await import('../renderers/web/js/boat-crew.js');
import { readFileSync } from 'node:fs';
const { HELM_EYE } = await import('../renderers/web/js/lagoon-helm-1933.js');
const { FAIR_KINDS_1893 } = await import('../renderers/web/js/fair-boats-helm-1893.js');
const { GEAR_1893 } = await import('../renderers/web/js/fair-boats-1893.js');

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
  // T-4425: the pilot stands at his wheel (the visitor's eye is set further aft, to see over it).
  if (kind === 'launch') ok(WHEEL_1933.x - st.x > 0.1 && WHEEL_1933.x - st.x < 0.35, 'launch pilot a forearm short of his wheel');
  else ok(Math.hypot(st.x - HELM_EYE[kind].x, st.z - HELM_EYE[kind].z) < 0.6, `${kind} man where the visitor's eye takes her helm`);
}
// The covered launch's man keeps his hat under her awning (ridge 2.28 m above the water, 1.68 m above her boards).
ok(1.75 * STATIONS_1933.launch.scale < 2.28 - STATIONS_1933.launch.y, 'covered launch pilot clears the awning');

// T-4425: the wheel and the oar as lagoon-boats-1933.js draws them.
const boatsSrc = readFileSync(new URL('../renderers/web/js/lagoon-boats-1933.js', import.meta.url), 'utf8');
ok(boatsSrc.includes(`spar([${WHEEL_1933.x},${WHEEL_1933.y},z]`) && boatsSrc.includes(`${WHEEL_1933.y}+.${String(WHEEL_1933.r).split('.')[1]}*Math.sin`), 'wheel hub and rim as the launch draws them');
ok(boatsSrc.includes(`boat.oar.position.set(${OAR_1933.pivot.map((v) => String(v).replace(/^0\./, '.')).join(',')})`), 'oar pivot as the gondola draws it');
ok(boatsSrc.includes(`blade=(t,w)=>[${OAR_1933.dir[0]}*t+.77*w,${String(OAR_1933.dir[1]).replace('0.', '.')}*t,${OAR_1933.dir[2]}*t-.64*w]`), 'oar shaft as the gondola draws it');
// Shoulders in a man's frame (+x his left, y up, +z ahead), scaled; the reach to a fist.
const shoulders = (k) => ({ l: [0.18 * k, 1.42 * k, 0.02], r: [-0.18 * k, 1.42 * k, 0.02] });
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const REACH = 0.72;
{
  const st = STATIONS_1933.launch, S = shoulders(st.scale);
  let prev = null;
  for (const phi of [-110, -45, 0, 45, 110]) {
    const g = wheelGrip(st, phi);
    for (const side of ['l', 'r']) {
      // On the rim: in the wheel's plane, its radius from the hub.
      const hub = toMan(st, [WHEEL_1933.x - 0.02, WHEEL_1933.y, WHEEL_1933.z]);
      near(Math.hypot(g[side][0] - hub[0], g[side][1] - hub[1]), WHEEL_1933.r, `pilot's ${side} hand on the rim at ${phi}`, 1e-9);
      ok(g[side][2] > 0.1, `pilot's ${side} hand before him at ${phi}`);
      if (Math.abs(phi) <= 45) ok(dist(g[side], S[side]) < REACH, `pilot's ${side} hand within his arm at ${phi}: ${dist(g[side], S[side]).toFixed(2)}`);
    }
    ok(g.l[0] > g.r[0] || Math.abs(phi) > 45, `pilot's left hand to his left at ${phi}`);
    if (prev) ok(g.r[0] !== prev.r[0], `the rim goes round under his hands (${phi})`);
    prev = g;
  }
  // Turned to starboard, the top of the wheel goes to starboard (his right, -x).
  const a = wheelGrip(st, 0), b = wheelGrip(st, 40);
  ok((b.l[0] + b.r[0]) < (a.l[0] + a.r[0]), 'a turn to starboard takes the top of the wheel to his right');
}
{
  const st = STATIONS_1933.gondola, S = shoulders(st.scale);
  const seen = new Set();
  for (let k = 0; k < 16; k++) {
    const ph = k * Math.PI / 8, rot = { y: 0.31 * Math.sin(ph), x: 0.015 + 0.068 * Math.cos(ph) };
    const g = oarGrip(st, rot);
    ok(Math.abs(g.step) <= OAR_SWAY.max + 1e-12, `gondolier's rock within ${OAR_SWAY.max} m`);
    for (const side of ['l', 'r']) {
      // On the loom: the hand (put back by his rock) is on the oar's line as it lies.
      const onOar = toMan(st, oarPoint(rot, side === 'l' ? -0.55 : -0.44));
      near(dist([g[side][0], g[side][1], g[side][2] + g.step], onOar), 0, `gondolier's ${side} hand on the loom (${k})`, 1e-9);
      ok(dist(g[side], S[side]) < REACH, `gondolier's ${side} hand within his arm (${k}): ${dist(g[side], S[side]).toFixed(2)}`);
      ok(g[side][2] > 0.1 && g[side][1] > 0.7 && g[side][1] < 1.3, `gondolier's ${side} hand before him, waist to chest (${k}): ${g[side].map((v) => v.toFixed(2))}`);
    }
    seen.add(g.l.map((v) => v.toFixed(2)).join());
  }
  ok(seen.size > 8, 'his hands go where the oar goes through the stroke');
}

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

// T-4425: the layer puts his hands to work under way, free at rest, and a gondolier rocks with his stroke.
{
  const humans = fakeHumans();
  const oar = { x: 0.015, y: 0 };
  const lst = { key: 'L', kind: 'launch', e: 0, n: 0, y: 0, heading: 90, scale: 0.92, hidden: false, dress: { asset_id: 'glessner_john_j_1904' }, speed: 3, bearing: 90, oar: null, station: STATIONS_1933.launch };
  const gst = { key: 'G', kind: 'gondola', e: 3, n: 0, y: 0, heading: 35, scale: 1, hidden: false, dress: { asset_id: 'anonymous_working_driver_1904' }, speed: 1.2, bearing: 90, oar, station: STATIONS_1933.gondola };
  const crew = createBoatCrew({ humans, scene: '1933', tier: 'full', stations: () => [lst, gst], group });
  const camera = { position: { x: 0, y: 2, z: 0 } };
  crew.update(0.1, camera);
  const [pilot, gondolier] = humans.made;
  ok(pilot.handsOn && pilot.handsOn.r && pilot.handsOn.l, 'pilot under way: hands on his wheel');
  const level = pilot.handsOn.l[1];
  for (let i = 0; i < 15; i++) { lst.bearing += 2; crew.update(0.1, camera); }   // 20 degrees a second to starboard
  ok(pilot.handsOn.l[1] > level + 0.02 && pilot.handsOn.r[1] < level, 'her turn to starboard turns his wheel under his hands');
  {
    const g0 = oarGrip(STATIONS_1933.gondola, oar);
    ok(gondolier.handsOn && Math.abs(gondolier.handsOn.l[2] - (g0.l[2] + g0.step)) < 1e-9, 'gondolier under way: hands on the oar as it lies');
  }
  // T-4434: through the stroke his feet stay where they are and he leans from the ankles instead.
  oar.y = 0.31; crew.update(0.1, camera);
  const e1 = gondolier.e, n1 = gondolier.n, lean1 = gondolier.lean; oar.y = -0.31; crew.update(0.1, camera);
  near(gondolier.e, e1, 'the gondolier\'s feet stay put through the stroke (east)', 1e-9);
  near(gondolier.n, n1, 'the gondolier\'s feet stay put through the stroke (north)', 1e-9);
  ok(Math.abs(gondolier.lean - lean1) > 3 && Math.abs(gondolier.lean) <= 9 && Math.abs(lean1) <= 9, `he leans with his stroke instead (${lean1.toFixed(1)} to ${gondolier.lean.toFixed(1)} degrees)`);
  ok(pilot.lean === 0, 'the pilot stands upright at his wheel');
  lst.speed = 0; gst.speed = UNDER_WAY_M_S / 2; crew.update(0.1, camera);
  ok(pilot.handsOn === null && gondolier.handsOn === null, 'lying still: both stand easy');
  near(gondolier.e, gst.e, 'standing easy, the gondolier is at his station', 1e-9);
  gst.hidden = true; crew.update(0.1, camera);
  ok(gondolier.disposed, 'the visitor takes the gondola: her man steps off');
  crew.dispose();
}
// A boat with no gear drawn keeps her man standing at her helm with nothing to hold.
ok(fairStations1893({ boats: [fb('x', 'launch')], held: null })().every((x) => !x.station), 'an 1893 man with no gear stands at his helm');

// T-4434: the launch's wheel itself turns with her turn, drawn or not (her man away included).
{
  const humans = fakeHumans(), wheel = { rotation: { x: 0 } };
  const st = { key: 'W', kind: 'launch', e: 0, n: 0, y: 0, heading: 90, scale: 0.92, hidden: true, dress: { asset_id: 'glessner_john_j_1904' }, speed: 3, bearing: 90, oar: null, station: STATIONS_1933.launch, wheel };
  const crew = createBoatCrew({ humans, scene: '1933', tier: 'full', stations: () => [st], group });
  const camera = { position: { x: 0, y: 2, z: 0 } };
  for (let i = 0; i < 15; i++) { st.bearing += 2; crew.update(0.1, camera); }
  ok(wheel.rotation.x > 20 * DEG && wheel.rotation.x <= 45 * DEG, `her turn to starboard turns her wheel (${(wheel.rotation.x / DEG).toFixed(1)} degrees), her man away`);
  for (let i = 0; i < 30; i++) crew.update(0.1, camera);
  ok(wheel.rotation.x < 2 * DEG, 'steadied, her wheel comes back amidships');
  const b = boat('lagoon_launch_1', 'launch', 2300); b.wheel = wheel;
  ok(lagoonStations1933({ boats: [b] })()[0].wheel === wheel, 'the 1933 station carries her wheel');
  crew.dispose();
}
ok(boatsSrc.includes('wheel={at:[3.16,1.22,z],geometry:apart(mark,[3.16,1.22,z])}'), 'the launch draws her rim and spokes apart, about her hub');

// T-4434: the 1893 boatmen's gear, as fair-boats-1893.js draws it, and their hands on it.
const fairSrc = readFileSync(new URL('../renderers/web/js/fair-boats-1893.js', import.meta.url), 'utf8');
const landingSrc = readFileSync(new URL('../renderers/web/js/marine-landing-1893.js', import.meta.url), 'utf8');
ok(fairSrc.includes('working:!launch') && landingSrc.includes('if(working&&side>0)continue;'), 'the worked gondola\'s after oar is her gondolier\'s, not laid in its rest');
// The 1893 gondola's after rest (marine-landing-1893.js drawBoat: row(1, .58, .95) at the rest's top) is her oar's pivot.
{
  const L = 10.82, W = 1.44, t = 0.58;
  const half = 0.025 + (W * 0.5 - 0.025) * Math.pow(1 - t * t, 0.72);
  const piv = GEAR_1893.gondola.oar.pivot;
  near(piv[0], -t * L / 2, 'gondola oar pivot at her after rest (ahead)', 0.01);
  near(piv[2], half * 0.95, 'gondola oar pivot at her after rest (starboard)', 0.01);
  near(piv[1], 0.85, 'gondola oar pivot at the rest\'s top', 1e-9);
}
const H1893 = { launch: { length: 11.24, beam: 2.46 }, gondola: { length: 10.82, beam: 1.44 }, japan: { length: 9.8, beam: 2.04 }, sail: { length: 9.8, beam: 2.04 } };
for (const [kind, g] of Object.entries(GEAR_1893)) {
  const st = g.station, h = H1893[kind];
  ok(Math.abs(st.x) < h.length / 2 - 0.4 && Math.abs(st.z) < h.beam / 2 - 0.3, `1893 ${kind}: her man stands within her`);
  ok(st.y > 0.15 && st.y < 0.75, `1893 ${kind}: on her floor or stern deck`);
  const S = shoulders(st.scale);
  if (g.wheel) {
    ok(g.wheel.x - st.x > 0.1 && g.wheel.x - st.x < 0.35, '1893 pilot a forearm short of his wheel');
    for (const phi of [-45, 0, 45]) {
      const w = wheelGrip(st, phi, g.wheel);
      for (const side of ['l', 'r']) ok(dist(w[side], S[side]) < REACH && w[side][2] > 0.1 && w[side][1] > 0.7, `1893 pilot's ${side} hand on his wheel within his arm at ${phi}`);
    }
  }
  if (g.oar) {
    const seen = new Set();
    for (let k = 0; k < 16; k++) {
      const ph = k * Math.PI / 8, rot = { y: g.stroke * Math.sin(ph), x: 0.015 + 0.068 * Math.cos(ph) };
      const w = oarGrip(st, rot, undefined, OAR_SWAY, g.oar);
      ok(Math.abs(w.step) <= OAR_SWAY.max + 1e-12, `1893 ${kind}: his lean within ${OAR_SWAY.max} m at the shoulder`);
      for (const side of ['l', 'r']) {
        const onOar = toMan(st, oarPoint(rot, side === 'l' ? -0.55 : -0.44, g.oar));
        near(dist([w[side][0], w[side][1], w[side][2] + w.step], onOar), 0, `1893 ${kind}: ${side} hand on the loom (${k})`, 1e-9);
        ok(dist(w[side], S[side]) < REACH, `1893 ${kind}: ${side} hand within his arm (${k}): ${dist(w[side], S[side]).toFixed(2)}`);
        ok(w[side][2] > 0.1 && w[side][1] > 0.7 && w[side][1] < 1.3, `1893 ${kind}: ${side} hand before him, waist to chest (${k}): ${w[side].map((v) => v.toFixed(2))}`);
      }
      seen.add(w.l.map((v) => v.toFixed(2)).join());
    }
    ok(seen.size > 8, `1893 ${kind}: his hands go where the oar goes`);
    // The blade dips to the water at the end of the stroke's reach.
    const tip = oarPoint({ x: 0, y: 0 }, 0.96, g.oar);
    ok(tip[1] > -0.25 && tip[1] < 0.3, `1893 ${kind}: the blade at the water (${tip[1].toFixed(2)})`);
  }
}
{
  // The layer: 1893 men hold their gear lying still and work it under way; the visitor's hand works it too.
  const humans = fakeHumans();
  const gear = (kind) => ({ spec: GEAR_1893[kind], wheel: GEAR_1893[kind].wheel ? { rotation: { x: 0 } } : null, oar: GEAR_1893[kind].oar ? { rotation: { x: 0, y: 0 } } : null });
  const gl = fb('gl', 'launch', { gear: gear('launch') }), gg = fb('gg', 'gondola', { gear: gear('gondola') }), gj = fb('gj', 'japan', { gear: gear('japan') }), gs = fb('gs', 'sail', { gear: gear('sail') });
  for (const b of [gl, gg, gj, gs]) { b.pose = { e: 0, n: 0, bearing: 0 }; }
  gg.pose.e = 4; gj.pose.e = 8; gs.pose.e = 12;
  const h = { boats: [gl, gg, gj, gs], held: null };
  const list = fairStations1893(h)();
  for (const x of list) {
    const b = h.boats.find((q) => x.key.endsWith(':' + q.id)), st = GEAR_1893[b.kind].station;
    const at = posePoint(b.pose, st.x, st.z);
    near(x.e, at.e, `${b.kind}: her man at his station (east)`); near(x.n, at.n, `${b.kind}: her man at his station (north)`);
    near(x.y, b.mesh.position.y + st.y, `${b.kind}: her man on her boards`);
  }
  ok(list.find((x) => x.kind === 'sail').station === null, 'the sailing boat\'s man has no helm to hold');
  const crew = createBoatCrew({ humans, scene: '1893', tier: 'full', stations: fairStations1893(h), group });
  const camera = { position: { x: 0, y: 2, z: 0 } };
  crew.update(0.1, camera);
  const man = (id) => humans.made.find((a) => a.instance.id === `crew1893:${id}`);
  for (const id of ['gl', 'gg', 'gj']) ok(man(id).handsOn?.l && man(id).handsOn?.r, `1893 ${id}: lying still on the lagoon, hands on his helm`);
  ok(man('gs').handsOn === null, '1893 sailing boat: hands free');
  ok(gg.gear.oar.rotation.y === 0, 'lying still, the oar lies still');
  // Under way: 1.2 m/s north and turning to starboard.
  for (let i = 0; i < 20; i++) { for (const b of h.boats) { b.pose.n += 0.12; b.pose.bearing += 1.5; } crew.update(0.1, camera); }
  ok(Math.abs(gg.gear.oar.rotation.y) > 0.02 || Math.abs(gj.gear.oar.rotation.y) > 0.02, 'under way, the oars are worked through the stroke');
  ok(gl.gear.wheel.rotation.x > 30 * DEG, `under way and turning, the 1893 launch's wheel turns (${(gl.gear.wheel.rotation.x / DEG).toFixed(1)} degrees)`);
  const before = man('gg').handsOn.l.slice();
  for (let i = 0; i < 6; i++) { for (const b of h.boats) b.pose.n += 0.12; crew.update(0.1, camera); }
  ok(man('gg').handsOn.l.some((v, k) => Math.abs(v - before[k]) > 0.01), 'the 1893 gondolier\'s hands go with his oar');
  ok(man('gg').lean !== 0, 'and he leans with it');
  crew.dispose();
}
console.log(`test_boat_crew: ${checks} checks passed`);
