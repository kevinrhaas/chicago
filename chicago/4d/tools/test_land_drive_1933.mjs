#!/usr/bin/env node
// T-4413 land (Kevin, 2026-12-18: "everything you could board or drive you should be able to do
// both", "Or just ride if there is a captain also"). On the real 1933 context: every land vehicle
// with a driver's place (a Greyhound, the Cermak transfer coach, the Illinois Central electric,
// a South Side "L" local, the miniature train, the roller chair, the rickshaw, a Surface Lines
// streetcar, a parked car) is boarded, its controls taken, driven along its road under the keys,
// and got off; handed back it goes on along its road. The Sky Ride offers no controls. A car
// going about the streets is ridden beside its driver, who keeps the wheel.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { createContext } = await import('../renderers/web/js/context.js');
const { createWalker } = await import('../renderers/web/js/walker.js');
const { createTransitRide } = await import('../renderers/web/js/transit-ride.js');
const { createInteractions } = await import('../renderers/web/js/interact.js');
const { WALK } = await import('../renderers/web/js/travel-settings.js');
const { speedStep, laneStep, runTo, PACES } = await import('../renderers/web/js/land-drive-1933.js');

// ---- the pure steps
{
  // Kevin, 2026-12-25: "i would like your top speed to be 5x the current top speed", "keep it about the same throttle"
  const OLD = { greyhound: [4.5, 7.5], coach: [8, 11], car: [9, 13], truck: [7, 10], streetcar: [7.6, 10], electric: [14, 16.5], miniature: [2.2, 3.2], walked: [1.1, 1.6], pulled: [1.3, 3.2] };
  for (const [k, p] of Object.entries(PACES)) {
    assert.ok(Math.abs(p.vmax - 5 * OLD[k][0]) < 1e-9 && Math.abs(p.fast - 5 * OLD[k][1]) < 1e-9, k + ': five times its old top');
    const v = { speed: 0 };
    let t = 0, m = 0;
    for (; v.speed < p.fast - 1e-6 && t < 300; t += 0.1) { const was = v.speed; speedStep(v, { throttle: 1, fast: true }, p, 0.1); assert.ok(v.speed - was <= p.accel * 0.1 + 1e-9, k + ' gathers no quicker'); }
    assert.ok(v.speed > p.fast - 1e-3, k + ' gets to its top');
    // the brake down, it stands within the room it is given, never past it
    const need = p.fast * p.fast / (2 * p.brake);
    for (t = 0; v.speed > 0 && t < 120; t += 0.1) m += speedStep(v, { throttle: -1, noBack: true }, p, 0.1);
    assert.ok(t < 40 && m < need / 2, `${k}: stands in ${t.toFixed(0)} s, ${m.toFixed(0)} m`);
    v.speed = p.fast; m = 0;
    const room = 1.6 * need / 2;
    for (t = 0; t < 120; t += 0.1) m += speedStep(v, { throttle: 1, fast: true }, p, 0.1, room - m);
    assert.ok(m <= room + 1e-6 && v.speed < 0.3, `${k}: held open at its top, it is brought up short of what is ahead (${(room - m).toFixed(1)} m)`);
  }
  // an electric train: held open, on through the stations; let go, to the next it can stop at
  assert.equal(runTo([40, 900, 2000], { throttle: 1 }, { speed: 60 }, PACES.electric), 2000);
  assert.equal(runTo([40, 900, 2000], { throttle: 0 }, { speed: 60 }, PACES.electric), 900);
  assert.equal(runTo([40, 900, 2000], { throttle: 0 }, { speed: 5 }, PACES.electric), 40);
  const st = { speed: 0 };
  let s = 0;
  for (let i = 0; i < 100; i++) s += speedStep(st, { throttle: 1 }, PACES.car, 0.1);
  assert.ok(st.speed > 8 && st.speed <= PACES.car.vmax + 1e-9, 'opened up to its pace ' + st.speed);
  const wall = s + 25;
  for (let i = 0; i < 80; i++) s += speedStep(st, { throttle: 1 }, PACES.car, 0.1, wall - s);
  assert.ok(s <= wall + 1e-9 && st.speed < 0.5, 'held short of what is ahead ' + (wall - s) + ' ' + st.speed);
  const stand = { speed: 0 };
  for (let i = 0; i < 30; i++) speedStep(stand, { throttle: -1 }, PACES.electric, 0.1);
  assert.equal(stand.speed, 0, 'an electric railway does not back');
  for (let i = 0; i < 30; i++) speedStep(stand, { throttle: -1 }, PACES.car, 0.1);
  assert.ok(stand.speed < 0, 'a car backs after the brake is held');
  const lane = { lat: 0, swing: 0 };
  let kerb = null;
  for (let i = 0; i < 200; i++) kerb = laneStep(lane, 1, 0.5, 0.1, -0.45, 2.2) ?? kerb;
  assert.ok(lane.lat >= -0.45 - 1e-9 && kerb === 'the kerb', 'the wheel stops at the kerb');
}

const dataBase = new URL('../data/', import.meta.url);
const scene = JSON.parse(await readFile(new URL('scenes/1933.json', dataBase), 'utf8'));
const field = await loadHeightfield(scene.terrain_epoch);
const dry = (e, n) => field.contains(e, n) && field.sample(e, n) > field.meta.water_surface_m;
const terrain = { surfaceHeight: field.sample, walkHeight: field.sample, isWater: (e, n) => !dry(e, n) };
const original = globalThis.fetch;
let city;
try {
  globalThis.fetch = async (url) => new Response(await readFile(url));
  city = await createContext({ sceneId: '1933', dataBase, terrain, detail: 'full' });
} finally { globalThis.fetch = original; }
const camera = new THREE.PerspectiveCamera();
const walker = createWalker({ camera, terrain, decks: city.decks, spawn: scene.spawn });
walker.setContextFootprints((e, n) => city.footprintsNear(e, n));
const fair = city.fairTransit, traffic = city.cityTraffic;
assert.ok(fair && traffic, 'the 1933 transit and traffic');
let clock = 0;
const ride = createTransitRide({ sources: () => [fair, traffic.ride], now: () => clock, standable: dry, groundAt: (e, n) => walker.surfaceAt(e, n) });
const acts = createInteractions();
acts.add(ride.thing);
const state = walker.state;
const keys = { forward: 0, strafe: 0 };
function tick(dt) {
  clock += dt;
  fair.update(dt);
  ride.aim(state.e, state.n, { groundY: state.groundY });
  acts.update(dt);
  const intent = { ...keys };
  ride.steer(intent, dt);
  assert.equal(intent.forward, ride.driving ? 0 : keys.forward, 'driving uses up the keys');
  traffic.update(dt, camera);
  ride.hold(walker, WALK);
  assert.ok([state.e, state.n, state.eyeY].every(Number.isFinite));
}
const settle = () => { for (let i = 0; i < 120 && (ride.thing.running || ride.stepping); i++) tick(0.1); };
const carOf = (id) => fair.services.flatMap((s) => s.cars()).find((c) => c.id === id);
const report = [];

// ---- every fair service with a driver's place, from one of its stops
const wanted = { greyhound_firestone: 'bus', crt_motor_cermak: 'transfer bus', ic_18th_1933: 'electric train', crt_26th_s_1933: 'elevated train',
  enchanted_train_platform: 'miniature train', chair_flags_north: 'roller chair', rickshaw_states_west: 'rickshaw' };
for (const [stopId, word] of Object.entries(wanted)) {
  const place = fair.places.find((p) => p.id === 'stop:1933:' + stopId);
  assert.ok(place, stopId);
  walker.teleport({ local_e: place.e, local_n: place.n, yaw_deg: place.yaw_deg, platformY: place.platformY });
  ride.aim(state.e, state.n, { groundY: state.groundY });
  assert.equal(ride.target?.id, place.id, 'Board offered at ' + stopId);
  assert.ok(acts.act(ride.thing, 'board').ok, 'boarded at ' + stopId);
  settle();
  const id = ride.aboard.id;
  assert.equal(ride.aboard.word ?? word, word);
  const menu = ride.thing.actions.on.map((a) => a.id);
  assert.deepEqual(menu, ['alight', 'drive'], stopId + ' offers its controls: ' + menu);
  const before = fair.seat(id);
  assert.ok(acts.act(ride.thing, 'drive').ok);
  tick(0.05);
  assert.ok(ride.driving, 'driving the ' + word);
  settle();
  const at = fair.seat(id);
  assert.ok(Math.hypot(at.e - before.e, at.n - before.n) > 0.3, word + ': the eye goes to the driver\'s place');
  assert.ok(Math.hypot(state.e - at.e, state.n - at.n) < 0.05, word + ': and sits there');
  const body0 = { ...at.body };
  keys.forward = 1; keys.strafe = word === 'bus' ? -0.6 : 0;
  let top = 0;
  for (let i = 0; i < 120; i++) { tick(0.1); top = Math.max(top, Math.abs(ride.drive?.speed ?? 0)); }
  keys.forward = 0; keys.strafe = 0;
  const body1 = fair.seat(id).body;
  const gone = Math.hypot(body1.e - body0.e, body1.n - body0.n);
  assert.ok(gone > 4, `${word} driven ${gone.toFixed(1)} m (top ${top.toFixed(1)} m/s)`);
  // get off: it pulls up first, then the visitor steps down (or, between stations on a viaduct,
  // the motorman takes it on and the visitor gets off at the next one)
  assert.ok(acts.act(ride.thing, 'alight').ok);
  for (let i = 0; i < 1200 && ride.aboard; i++) tick(0.25);
  settle();
  assert.equal(ride.aboard, null, word + ' got off');
  assert.ok(!ride.driving);
  // handed back, it goes on along its road (a chair waits for its next hire at its end)
  const c0 = carOf(id), p0 = [c0.body?.e ?? c0.e, c0.body?.n ?? c0.n];
  let moved = 0;
  for (let i = 0; i < 400 && moved < 2; i++) { tick(0.5); const c = carOf(id); moved = Math.hypot((c.body?.e ?? c.e) - p0[0], (c.body?.n ?? c.n) - p0[1]); }
  assert.ok(moved >= 2 || /chair|rickshaw/.test(word), word + ' goes on along its road');
  report.push(`${word} driven ${gone.toFixed(0)} m at up to ${(top * 2.237).toFixed(0)} mph`);
}
// ---- the Sky Ride: ride-only
{
  const place = fair.places.find((p) => p.id === 'stop:1933:sky_mainland');
  walker.teleport({ local_e: place.e, local_n: place.n, yaw_deg: place.yaw_deg, platformY: place.platformY });
  ride.aim(state.e, state.n, { groundY: state.groundY });
  assert.ok(acts.act(ride.thing, 'board').ok);
  settle();
  assert.deepEqual(ride.thing.actions.on.map((a) => a.id), ['alight'], 'the Sky Ride has no controls');
  // Kevin, 2026-12-25: "you should always be able to exit ... land someone on the nearest walkable shore area": high over
  // the lagoon, between its towers, Get off now is offered and puts the visitor down on dry ground
  for (let i = 0; i < 400 && !ride.offNow; i++) tick(0.25);
  for (let i = 0; i < 80; i++) tick(0.25);
  assert.deepEqual(ride.thing.actions.on.map((a) => a.id), ['alight', 'off-now'], 'between stops: off at the next, or now');
  const over = { ...fair.seat(ride.aboard.id) };
  assert.ok(acts.act(ride.thing, 'off-now').ok);
  tick(0.05);
  settle();
  assert.equal(ride.aboard, null, 'off between its towers');
  assert.ok(dry(state.e, state.n) && Math.hypot(state.e - over.e, state.n - over.n) < 400 && state.eyeY < over.y, 'down on dry ground');
  report.push('Sky Ride ride-only');
}

// ---- the South Side: a streetcar at a corner, a parked car, a car standing at a crossing
walker.setContextFootprints(() => []);
const onRoad = (e, n) => traffic.network.pieces.some((p) => {
  const half = p.width / 2 + 0.5, P = p.line.pts;
  for (let i = 1; i < P.length; i++) {
    const [ax, ay] = P[i - 1], [bx, by] = P[i], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((e - ax) * dx + (n - ay) * dy) / L));
    if (Math.hypot(e - ax - dx * t, n - ay - dy * t) < half) return true;
  }
  return false;
});
/** The clear gap between two vehicles' plans (m; negative: they overlap), by separating axes. */
function gapOf(a, b) {
  const corners = (v) => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([x, y]) => [v.e + x * v.length / 2 * v.u - y * v.half * v.v, v.n + x * v.length / 2 * v.v + y * v.half * v.u]);
  const A = corners(a), B = corners(b);
  let gap = -Infinity;
  for (const [u, w] of [[a.u, a.v], [-a.v, a.u], [b.u, b.v], [-b.v, b.u]]) {
    const pa = A.map(([e, n]) => e * u + n * w), pb = B.map(([e, n]) => e * u + n * w);
    gap = Math.max(gap, Math.min(...pb) - Math.max(...pa), Math.min(...pa) - Math.max(...pb));
  }
  return gap;
}
function boardBeside(v) {
  // on the kerb side, a pace out from its flank
  const k = v.half + 1.2;
  // (T-4421: along its flank, if a car parked at the kerb there is nearer the hand)
  for (const t of [0, -0.3, 0.3].map((f) => f * v.length)) {
    walker.teleport({ local_e: v.e + t * v.u + k * v.v, local_n: v.n + t * v.v - k * v.u, yaw_deg: 0 });
    ride.aim(state.e, state.n, { groundY: state.groundY });
    if (ride.target?.id === v.id) return acts.act(ride.thing, 'board').ok;
  }
  return false;
}
// a streetcar standing at a corner
let car = null;
for (let i = 0; i < 600 && !car; i++) {
  tick(0.25);
  car = traffic.vehicles.find((v) => v.kind === 'streetcar' && v.wait > 3 && v.served);
}
assert.ok(car, 'a streetcar stands at a corner');
assert.ok(boardBeside(car), 'boarded the streetcar');
settle();
assert.equal(ride.aboard?.id, car.id);
const s0 = car.s;
for (let i = 0; i < 240 && car.s === s0; i++) tick(0.25);
assert.notEqual(car.s, s0, 'its motorman takes it on');
assert.ok(ride.thing.actions.on.some((a) => a.id === 'drive'), 'the streetcar\'s controller is offered');
assert.ok(acts.act(ride.thing, 'drive').ok);
settle();
assert.ok(ride.driving && car.driven);
keys.forward = 1;
let near = Infinity;
const sd = car.s;
for (let i = 0; i < 200; i++) {
  tick(0.1);
  for (const o of traffic.vehicles) if (o !== car && !o.parked && Math.hypot(o.e - car.e, o.n - car.n) < 30) near = Math.min(near, gapOf(o, car));
}
keys.forward = 0;
const ran = ((car.s - sd) % car.loop.length + car.loop.length) % car.loop.length;
assert.ok(ran > 10, 'the streetcar driven ' + ran.toFixed(1) + ' m');
assert.ok(near > -1, 'never into another vehicle (' + near.toFixed(2) + ' m)');
assert.ok(acts.act(ride.thing, 'alight').ok);
for (let i = 0; i < 200 && ride.aboard; i++) tick(0.1);
settle();
assert.equal(ride.aboard, null, 'off the streetcar');
assert.ok(!car.driven);
const s1 = car.s;
for (let i = 0; i < 400 && car.s === s1; i++) tick(0.25);
assert.notEqual(car.s, s1, 'the motorman takes it on again');
report.push(`streetcar ${car.label} ridden and driven ${ran.toFixed(0)} m`);

// a parked car, driven along its street and back to the kerb
const parked = traffic.vehicles.filter((v) => v.parked && v.kind === 'sedan').sort((a, b) => Math.abs(a.e - 1281) - Math.abs(b.e - 1281))
  .find((v) => boardBeside(v));
assert.ok(parked, 'got into a parked car');
settle();
assert.deepEqual(ride.thing.actions.on.map((a) => a.id), ['alight', 'drive']);
assert.ok(acts.act(ride.thing, 'drive').ok);
settle();
const p0 = [parked.e, parked.n];
let offRoad = 0, steps = 0;
// pulling out with the wheel hard over toward either kerb: it goes on, never stuck at the kerb
for (const side of [1, -1]) {
  const at = [parked.e, parked.n];
  keys.forward = 1; keys.strafe = side;
  for (let i = 0; i < 20; i++) { tick(0.1); if (!onRoad(parked.e, parked.n)) offRoad++; }
  assert.ok(Math.hypot(parked.e - at[0], parked.n - at[1]) > 0.5, 'pulled out with the wheel over to ' + side);
}
keys.forward = 1; keys.strafe = 0;
for (let i = 0; i < 160; i++) {
  keys.strafe = i > 30 && i < 50 ? -0.8 : 0;
  tick(0.1); steps++;
  if (!onRoad(parked.e, parked.n) || traffic.network.built(parked.e, parked.n)) offRoad++;
}
keys.forward = 0; keys.strafe = 0;
const drove = Math.hypot(parked.e - p0[0], parked.n - p0[1]);
assert.ok(drove > 8, 'the car driven ' + drove.toFixed(1) + ' m');
// the visitor's car standing in the street holds up only what is behind it: within a minute every
// vehicle about it moves again, but one queued (however far back) on the car itself. (A truck it
// pulled out beside once took the car for one in front and stood, the crossing it held with it,
// and the streetcars and both streets' queues behind them, for ever.)
{
  const byVisitor = (o) => { for (let x = o, k = 0; x && k < 12; x = x.by, k++) if (x === parked) return true; return false; };
  const about = traffic.vehicles.filter((o) => o !== parked && !o.parked && Math.hypot(o.e - parked.e, o.n - parked.n) < 40)
    .map((o) => ({ o, e: o.e, n: o.n, moved: false }));
  for (let i = 0; i < 600; i++) {
    tick(0.1);
    for (const a of about) if (Math.hypot(a.o.e - a.e, a.o.n - a.n) > 1) a.moved = true;
  }
  const still = about.filter((a) => !a.moved && !byVisitor(a.o)).map((a) => `${a.o.id} at ${a.o.e.toFixed(0)}, ${a.o.n.toFixed(0)}`);
  assert.deepEqual(still, [], 'the traffic about the visitor\'s car moves again within a minute');
  report.push(`${about.filter((a) => a.moved).length} of ${about.length} vehicles about it moved on in a minute`);
}
// and it backs, with the brake held from a stand
const p1 = [parked.e, parked.n];
keys.forward = -1;
for (let i = 0; i < 40; i++) { tick(0.1); if (!onRoad(parked.e, parked.n)) offRoad++; }
keys.forward = 0;
for (let i = 0; i < 20; i++) tick(0.1);
assert.ok(Math.hypot(parked.e - p1[0], parked.n - p1[1]) > 0.5, 'backed');
assert.equal(offRoad, 0, 'its wheels kept to the roadway');
// seen from its own wheel it is cut away at the belt (the eye looks out, not into its roof)
camera.position.set(state.e, state.eyeY, -state.n); camera.updateMatrixWorld();
tick(0.1);
const cutaway = traffic.group.getObjectByName('context:fair:city-traffic:sedan:cutaway');
assert.equal(cutaway?.count, 1, 'the car the visitor sits in is drawn cut away');
assert.ok(!['near', 'far'].some((lod) => traffic.group.getObjectByName(`context:fair:city-traffic:sedan:${lod}`).owners.includes(parked)), 'and only cut away');
assert.ok(acts.act(ride.thing, 'alight').ok);
for (let i = 0; i < 200 && ride.aboard; i++) tick(0.1);
settle();
assert.equal(ride.aboard, null, 'out of the car');
assert.ok(!parked.driven);
report.push(`parked ${parked.kind} driven ${drove.toFixed(0)} m, on the roadway every step`);

// a car standing at a crossing: ridden beside its driver, who keeps the wheel
const queuedOnVisitor = (o) => { for (let x = o, k = 0; x && k < 12; x = x.by, k++) if (x === parked) return true; return false; };
let auto = null;
for (let i = 0; i < 400 && !auto; i++) {
  tick(0.25);
  // (not one queued behind the visitor's own car, left in the roadway above: that waits for it)
  auto = traffic.vehicles.find((v) => !v.parked && !v.official && v.kind !== 'streetcar' && v.kind !== 'bus' && v.speed < 0.1 && v.lod === 'near' && !queuedOnVisitor(v) && boardBeside(v));
  if (!auto) { const v = traffic.vehicles.find((x) => !x.parked && !x.official && x.kind !== 'streetcar' && x.kind !== 'bus' && x.speed < 0.1); if (v) { camera.position.set(v.e, 2, -v.n); camera.updateMatrixWorld(); } }
}
assert.ok(auto, 'boarded a car standing at a crossing');
settle();
assert.deepEqual(ride.thing.actions.on.map((a) => a.id).filter((x) => x === 'drive'), [], 'its driver keeps the wheel');
const a0 = auto.s;
for (let i = 0; i < 400 && auto.s === a0; i++) tick(0.25);
assert.notEqual(auto.s, a0, 'and drives on with the visitor beside him');
ride.leave('travel', { land: false });
settle();
report.push(`${auto.kind} ridden beside its driver on ${auto.street}`);

// T-4421: a Chicago Motor Coach bus standing at a corner: boarded at its rear platform, ridden on
// (its driver keeps the wheel), and off at a corner
let coach = null;
for (let i = 0; i < 600 && !coach; i++) {
  tick(0.25);
  coach = traffic.vehicles.find((v) => v.kind === 'bus' && v.wait > 2 && v.served && v.lod === 'near' && boardBeside(v));
  if (!coach) { const v = traffic.vehicles.find((x) => x.kind === 'bus' && x.served); if (v) { camera.position.set(v.e, 2, -v.n); camera.updateMatrixWorld(); } }
}
assert.ok(coach, 'boarded a motor coach standing at a corner');
settle();
assert.deepEqual(ride.thing.actions.on.map((a) => a.id).filter((x) => x === 'drive'), [], 'the coach driver keeps the wheel');
const c0 = coach.s;
for (let i = 0; i < 400 && coach.s === c0; i++) tick(0.25);
assert.notEqual(coach.s, c0, 'the coach goes on with the visitor aboard');
ride.leave('travel', { land: false });
settle();
report.push(`motor coach ${coach.label} ridden`);
// Kevin, 2026-12-25 ("is there something wyou can add to help avoid getting stuck like this"): a car boxed in at the
// kerb by the one parked ahead, its throttle only held open, is worked out round it and away
{
  const boxed = traffic.vehicles.filter((v) => v.parked && !v.loose && v.kind === 'sedan' && Math.hypot(v.e - state.e, v.n - state.n) > 60)
    .filter((v) => traffic.vehicles.some((o) => { const z = (o.e - v.e) * v.u + (o.n - v.n) * v.v; return o.parked && !o.loose && z > 0 && z - o.length / 2 - v.length / 2 < 6.5 && Math.abs((o.e - v.e) * v.v - (o.n - v.n) * v.u) < 1.2; }))
    .filter((v, i, all) => i % Math.ceil(all.length / 6) === 0);
  assert.ok(boxed.length >= 4, 'cars boxed in at the kerb: ' + boxed.length);
  let out = 0;
  for (const v of boxed) {
    traffic.ride.take(v.id);
    let ran = 0;
    for (let i = 0; i < 400; i++) ran += Math.max(0, traffic.ride.drive(v.id, { throttle: 1, steer: 0 }, 0.05).speed * 0.05);
    if (ran > 40) out++;
    traffic.ride.give(v.id);
  }
  assert.ok(out >= boxed.length - 1, `${out} of ${boxed.length} boxed-in cars got away`);
  report.push(`${out} of ${boxed.length} boxed-in cars worked out from the kerb`);
}
city.dispose();
console.log('test_land_drive_1933: ' + report.join('; '));
