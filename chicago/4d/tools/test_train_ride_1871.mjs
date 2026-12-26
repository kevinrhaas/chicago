#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/** T-3945 ride (the owner, 2026-12-01: "I need to be able to board and ride or drive any of the trains"):
 * renderers/web/js/train-ride-1871.js over the mounted 1871 trains (trains-1871.js), driven through the
 * Interact key's own sequencer (interact.js) with a stand-in walker.
 *
 * Holds: a coach standing in a yard is boarded and left again, the visitor put down off the track; a
 * train made up at its platform is boarded, leaves soon after and carries the eye inside its coach (the
 * coach then drawn from inside only); the cab of an engine is climbed into, its throttle taken, it runs
 * no faster than an engine of 1871 and stops short of the end of the line; handed back, the engineer
 * has it; Climb down stops it and puts the visitor on clear ground; a moving train waved down pulls up. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';

const here = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', here).href;
registerHooks({ resolve: (s, c, next) => s === 'three' ? { url: vendor + 'three.module.js', shortCircuit: true }
  : s.startsWith('three/addons/') ? { url: vendor + 'addons/' + s.slice(13), shortCircuit: true } : next(s, c) });
const THREE = await import(vendor + 'three.module.js');
const T = await import(new URL('renderers/web/js/trains-1871.js', here).href);
const R = await import(new URL('renderers/web/js/train-ride-1871.js', here).href);
const { nearestFloor } = await import(new URL('renderers/web/js/ride-walk.js', here).href);
const { bearingToYaw, yawToBearing } = await import(new URL('renderers/web/js/angles.js', here).href);
const { createInteractions } = await import(new URL('renderers/web/js/interact.js', here).href);

const doc = JSON.parse(fs.readFileSync(new URL('data/transport/trains_1871.json', here), 'utf8'));
const layer = await T.mountTrains1871({ dataBase: new URL('data/', here), doc, hour: () => 16, document: null });
// the eye looks straight up, so trains may come on anywhere
const cam = new THREE.PerspectiveCamera(60, 1.6, 0.5, 28000);
cam.position.set(0, 5000, 0); cam.lookAt(0, 6000, 0); cam.updateMatrixWorld();

// the stand-in walker: what train-ride-1871.js reads and writes
const state = { e: 0, n: 0, eyeY: 1.6, groundY: 0, yaw: 0, pitch: 0, flying: false, altitude: 0, stepEase: 0, bob: 0 };
const walker = {
  state, applied: 0,
  get bearingDeg() { return yawToBearing(state.yaw); },
  apply() { this.applied++; },
  teleport({ local_e, local_n }) { state.e = local_e; state.n = local_n; state.eyeY = 1.6; this.teleported = [local_e, local_n]; },
};
const WALK = { eyeHeight: 1.6 };
const boards = [];
let shore = null;   // where a visitor can be put down, when that is not everywhere
const ride = R.createTrainRide({
  trains: layer,
  visitor: () => ({ e: state.e, n: state.n, y: state.eyeY, bearing: walker.bearingDeg, flying: state.flying }),
  standable: (e, n) => !shore || shore(e, n), groundAt: () => 0, walkEye: () => 1.6,
  onBoard: (on, why) => boards.push([on, why]),
});
const interactions = createInteractions();
for (const thing of ride.things) interactions.add(thing);

/** One frame of the town, in main.js's order. */
function frame(dt = 1 / 30) {
  interactions.update(dt);
  const intent = { forward: frame.forward ?? 0, strafe: 0, rise: 0, sprint: false };
  if (frame.face !== undefined && ride.active) state.yaw = bearingToYaw(frame.face());
  ride.drive(intent, dt, walker.bearingDeg);
  if (ride.active) assert.equal(intent.forward, 0, 'aboard, the keys never walk');
  ride.update(dt);
  layer.update(dt, cam);
  ride.hold(walker, WALK);
}
const run = (s, dt = 1 / 30) => { for (let t = 0; t < s; t += dt) frame(dt); };
const press = (id, action = null) => { const r = interactions.act(id, action); assert.ok(r.ok, `${id} ${action ?? ''}: ${r.why}`); return r; };
function standBy(c, off = 2.2) {
  // beside the car's middle, on its left
  const fe = Math.sin(c.yaw), fn = -Math.cos(c.yaw);
  state.e = c.e - fn * off; state.n = c.n + fe * off; state.eyeY = 1.6;
}
const offTrack = (e, n) => !layer.trackNear(e, n, 2.3);

layer.update(0.016, cam);

// 1. a coach standing in a yard: Board, then Get off on clear ground
const yardCoach = doc.standing.findIndex(c => c.kind === 'coach');
assert.ok(yardCoach >= 0, 'a coach stands in a yard');
standBy(layer.poseOf({ standing: yardCoach }, {}));
run(0.3);
assert.equal(ride.candidate?.kind, 'coach', 'beside a coach, the key offers it');
assert.equal(interactions.offer(ride.things[0]).label, 'Board');
press('train:near');
run(R.RIDE_S.board + 0.3);
let snap = ride.snapshot();
assert.ok(snap.aboard && snap.phase === 'seated' && snap.kind === 'coach' && snap.standing === yardCoach, `seated: ${JSON.stringify(snap)}`);
assert.ok(snap.inside, 'seated, the coach is drawn from inside');
const c0 = layer.poseOf({ standing: yardCoach }, {});
const local = R.worldToCar(c0, state.e, state.n, state.eyeY, {});
assert.ok(Math.abs(local.x) < 1.4 && Math.abs(local.z) < c0.length / 2 && local.y > 2, `the eye is in the coach: ${JSON.stringify(local)}`);
// T-4118 (Kevin, 2026-12-09: "anything you can get on and ride"): a passenger steps the views too:
// the seat, behind and above (the coach then drawn from outside), overhead; off, the seat's again.
{
  const glide = () => { const t0 = Date.now(); while (Date.now() - t0 < 520) { /* the view glides 0.45 s */ } frame(); frame(); };
  assert.equal(ride.view, 'helm');
  assert.equal(ride.cycleView(), 'chase', 'a passenger steps the view');
  frame(); glide();
  const l = R.worldToCar(c0, state.e, state.n, state.eyeY, {});
  assert.ok(Math.abs(l.z) > c0.length / 2 && l.y > 3.5 && state.pitch < 0, `from behind the coach and above: ${JSON.stringify(l)}`);
  assert.ok(!ride.snapshot().inside, 'from outside, the coach is drawn from outside');
  assert.equal(ride.cycleView(), 'overhead');
  frame(); glide();
  assert.ok(state.altitude >= 6 && state.altitude <= 16 && state.pitch < -1.0 /* T-4118: on land, low; the ground under a trestle lies further down */, `from above: ${state.eyeY} (${state.altitude})`);
}
assert.equal(interactions.offer(ride.things[1]).label, 'Get off');
press('train:aboard', 'get-off');
run(R.RIDE_S.alight + 0.5);
assert.ok(!ride.active, 'off again');
assert.equal(ride.view, 'helm', 'T-4118: off the train, the next ride starts in its seat');
assert.ok(walker.teleported && offTrack(...walker.teleported), 'put down off the track');

// 1b. Kevin, 2026-12-25 ("one time i wanted to leave a train and i could not at all because there was no shore"): with
// water all round but a shore 400 m off, Get off still gets off, onto that shore
{
  shore = (e) => e < c0.e - 400;
  standBy(c0);
  run(0.3);
  press('train:near');
  run(R.RIDE_S.board + 0.3);
  assert.ok(ride.seated, 'aboard over the water');
  walker.teleported = null;
  press('train:aboard', 'get-off');
  run(R.RIDE_S.alight + 0.5);
  assert.ok(!ride.active && walker.teleported, 'off with no ground beside the line');
  const d = Math.hypot(walker.teleported[0] - c0.e, walker.teleported[1] - c0.n);
  assert.ok(shore(...walker.teleported) && d < 440 && offTrack(...walker.teleported), `on the nearest shore, ${d.toFixed(0)} m off`);
  shore = null;
}

// 2. a train made up at its platform: it leaves soon after the visitor sits down, carrying them
let made = null;
for (let h = 6 * 3600; h < 22 * 3600 && !made; h += 300) {
  layer.setClock(h); layer.update(0, cam);
  for (const x of layer.snapshot().shown) {
    const info = layer.trip(x.id);
    if (info?.madeUp && !info.local && info.cars.includes('coach')) { made = info; break; }
  }
}
assert.ok(made, 'a train stands made up at its platform');
const ci = made.cars.indexOf('coach');
standBy(layer.poseOf({ trip: made.id, car: ci }, {}));
walker.teleported = null;
run(0.3);
assert.equal(ride.candidate?.kind, 'coach');
press('train:near');
run(R.RIDE_S.board + 0.3);
assert.ok(ride.seated, 'seated in the made-up train');
const start = [state.e, state.n];
run(60, 0.1);
const moved = Math.hypot(state.e - start[0], state.n - start[1]);
assert.ok(moved > 30, `the train left with the visitor aboard (${moved.toFixed(0)} m in a minute)`);
const cNow = layer.poseOf({ trip: made.id, car: ci }, {});
const l2 = R.worldToCar(cNow, state.e, state.n, state.eyeY, {});
assert.ok(Math.abs(l2.x) < 1.4 && Math.abs(l2.z) < cNow.length / 2, 'the eye rides in its coach');
assert.ok(ride.carried || ride.speed < 0.05, 'carried while it moves');
press('train:aboard', 'get-off');
run(R.RIDE_S.stop, 0.1);
assert.ok(!ride.active, 'asked, the train stopped and the visitor got off');
if (walker.teleported) assert.ok(offTrack(...walker.teleported), 'put down off the track');

// 3. the cab: climb in, take the throttle, drive, hand back, climb down
let eng = null;
for (let h = 6 * 3600; h < 22 * 3600 && !eng; h += 300) {
  layer.setClock(h); layer.update(0, cam);
  for (const x of layer.snapshot().shown) {
    const info = layer.trip(x.id);
    if (info?.madeUp && !info.local) { eng = info; break; }
  }
}
assert.ok(eng, 'an engine stands at its platform');
standBy(layer.poseOf({ trip: eng.id, car: 0 }, {}));
walker.teleported = null;
run(0.3);
assert.equal(ride.candidate?.kind, 'loco');
assert.equal(interactions.offer(ride.things[0]).label, 'Climb into the cab');
press('train:near');
run(R.RIDE_S.cab + 0.3);
assert.ok(ride.seated && ride.kind === 'loco', 'in the cab');
assert.equal(interactions.offer(ride.things[1]).label, 'Take the throttle');
press('train:aboard', 'throttle');
run(0.1);
assert.ok(ride.driving, 'the throttle taken');
// Kevin, 2026-12-25: five times the old top, "keep it about the same throttle": no quicker away than before
frame.forward = 1; run(20, 0.1);
assert.ok(ride.speed < 20 * R.TRAIN_DRIVE.accel_m_s2 + 0.3, `gathers way as it did (${ride.speed.toFixed(1)} m/s in 20 s)`);
frame.forward = 0;
let top = 0;
let stoppedAt = null;
for (let i = 0; i < 20000 && stoppedAt === null; i++) { frame(0.1); top = Math.max(top, ride.speed); if (i > 100 && ride.speed < 0.02) stoppedAt = i / 10; }
assert.ok(top > 3, `it gets under way (${top.toFixed(1)} m/s)`);
assert.ok(R.TRAIN_DRIVE.vmax_m_s === 5 * R.TRAIN_DRIVE.crew_m_s && top <= R.TRAIN_DRIVE.vmax_m_s + 0.01, 'the top is five times an engineer\'s');
assert.ok(top > 1.5 * R.TRAIN_DRIVE.crew_m_s, `and well past his pace on the way out of town (${(top * R.MPH).toFixed(1)} mph)`);
// held open, it is brought up short of whatever is ahead (a train, the end of the line on the map) and never runs on past it
assert.ok(stoppedAt !== null && ride.held, `held open, it stops of itself (${stoppedAt} s, held by ${ride.held})`);
const heldBy = ride.held;
press('train:aboard', 'hand-back');
run(0.1);
assert.ok(!ride.driving && layer.trip(eng.id) && !layer.trip(eng.id).driven, 'handed back to the engineer');
press('train:aboard', 'get-off');
run(R.RIDE_S.stop, 0.1);
assert.ok(!ride.active, 'climbed down');
if (walker.teleported) assert.ok(offTrack(...walker.teleported), 'put down off the track');

// 3b. Kevin, 2026-12-25 ("anything you can ride you should be able to walk around the vehicle like trains ... and you
// should be able to interact and switch to driving and back and forth between driving and riding"): in a running train,
// down the aisle, out onto the platform, over to the next coach, and back; then its throttle, and a coach again
{
  let two = null;
  for (let h = 6 * 3600; h < 22 * 3600 && !two; h += 300) {
    layer.setClock(h); layer.update(0, cam);
    for (const x of layer.snapshot().shown) { const i = layer.trip(x.id); if (i?.madeUp && !i.local && i.cars.filter(k => k === 'coach').length > 1) { two = i; break; } }
  }
  assert.ok(two, 'a train with two coaches stands made up');
  const at = two.cars.lastIndexOf('coach'), here = () => layer.poseOf(ride.car.ref, {}), heading = () => R.headingOf(here());
  standBy(here2(), 2.2); run(0.3); press('train:near'); run(R.RIDE_S.board + 0.3);
  function here2() { return layer.poseOf({ trip: two.id, car: at }, {}); }
  assert.ok(ride.seated && ride.kind === 'coach');
  run(30, 0.1);
  assert.ok(ride.speed > 1, 'on its way');
  const labels = () => ride.things[1].actions.aboard.map(a => a.label);
  assert.ok(labels().includes('Take the throttle'), labels().join());
  const first = ride.car.ref.car, cars = new Set(), places = new Set();
  let far = 0, jump = 0, last = null, outside = 0;
  const walk = (s, face) => {
    frame.forward = 1; frame.face = () => (heading() + face) % 360;
    for (let t = 0; t < s; t += 1 / 30) {
      frame(1 / 30);
      const l = R.worldToCar(here(), state.e, state.n, state.eyeY, {}), room = { heading: 0, e: 0, n: 0, floors: R.trainFloors('coach', here().length) };
      cars.add(ride.car.ref.car); far = Math.max(far, nearestFloor(room, -l.x, l.z).d);
      places.add(Math.abs(l.z) > here().length / 2 - 0.75 ? 'platform' : 'inside');
if (Math.abs(l.z) > here().length / 2 - 0.5 && !ride.snapshot().inside) outside++;
      if (last) jump = Math.max(jump, Math.hypot(state.e - last.e, state.n - last.n));
      last = { e: state.e, n: state.n };
    }
    frame.forward = 0; frame.face = undefined;
  };
  walk(22, 0); walk(22, 180); walk(22, 0);
  assert.ok(ride.walking && cars.size > 1, `walked through to the next coach (${[...cars]} of ${two.cars})`);
  assert.deepEqual([...places].sort(), ['inside', 'platform']);
  assert.ok(far < 0.5, `over the floor all the way (${far.toFixed(2)} m off it at most)`);
  assert.ok(jump < ride.speed / 30 + 0.6, `never a leap (${jump.toFixed(2)} m)`);
  assert.ok(outside > 10, 'the coach is drawn from outside while they stand on its platform');
  assert.ok(labels().includes('Sit down again'));
  press('train:aboard', 'sit'); run(0.2); assert.ok(!ride.walking && ride.seated);
  for (let k = 0; k < 2; k++) {
    press('train:aboard', 'throttle'); run(0.8);
    assert.ok(ride.driving && ride.kind === 'loco' && ride.car.tripId === two.id, 'at the throttle of the same train');
    assert.ok(labels().includes('Ride in a coach'), labels().join());
    press('train:aboard', 'coach'); run(1.5);
    assert.ok(!ride.driving && ride.kind === 'coach' && ride.seated && !layer.trip(two.id).driven, 'and riding in a coach of it again');
  }
  assert.ok(first >= 0);
  press('train:aboard', 'get-off'); run(R.RIDE_S.stop, 0.1);
  assert.ok(!ride.active, 'and off');
}

// 4. a train on the move, waved down, pulls up
let mover = null;
for (let h = 7 * 3600; h < 21 * 3600 && !mover; h += 600) {
  layer.setClock(h); layer.update(0, cam); run(2, 0.1);
  mover = layer.snapshot().shown.map(x => layer.trip(x.id)).find(i => i && !i.local && i.speed > 3 && i.cars.includes('coach'));
}
assert.ok(mover, 'a passenger train on the move');
assert.ok(layer.waveDown(mover.id), 'waved down');
let stood = false;
for (let i = 0; i < 1200 && !stood; i++) { layer.update(0.1, cam); stood = layer.stood({ trip: mover.id, car: 0 }); }
assert.ok(stood, 'it pulled up for the visitor');

// the inside of a coach: small, one mesh, only while aboard
const g = R.coachInteriorGeometry(doc.stock.coach.length_m);
const tris = g.getAttribute('position').count / 3;
assert.ok(tris < 6000, `the coach's inside is ${tris} triangles`);
assert.ok(boards.filter(([on]) => on).length >= 3 && boards.at(-1)[0] === false, 'told on and off each time');
// T-4170 (L4): the trains named in Spanish, the roads' and towns' names kept; and the coach's inside lit
{
  const out = { roadName: 'Michigan Central Railroad', kind: 'coach', trip: { dir: 'out', kind: 'express', t: 16 * 60 + 30, bound: 'Detroit' } };
  assert.match(R.trainWords(out, 'en'), /^the 4:30 p\.m\. .*Michigan Central express train for Detroit$/, "English as before");
  assert.match(R.trainWords(out, 'es'), /^el expreso del .*Michigan Central.* de las 4:30 p\. m\. a Detroit$/);
  assert.match(R.trainWords({ ...out, trip: { ...out.trip, dir: 'in', t: 13 * 60 + 5, bound: 'Cairo', kind: 'mail' } }, 'es'), /^el tren correo del .* desde Cairo, que llega a la 1:05 p\. m\.$/);
  assert.equal(R.trainShort({ ...out, trip: null }, 'es'), `un coche del ${R.trainWords({ ...out, trip: null }, 'es').match(/del (.*) en el patio/)[1]}`);
  assert.ok(!/[a-z]\.m\.|express|coach|train/.test(R.trainWords(out, 'es')), 'no English words left in the Spanish name');
  const m = new THREE.MeshStandardMaterial();
  R.coachFill(m);
  assert.ok(m.userData.coachFill?.value > 0 && m.userData.coachFill.value === R.COACH_FILL, 'the coach inside is given its fill light');
}
ride.dispose(); layer.dispose();
console.log(`train ride 1871: yard coach boarded and left; ${made.id} carried the visitor ${moved.toFixed(0)} m in a minute; `
  + `${eng.id} driven to ${(top * R.MPH).toFixed(1)} mph, brought up by ${heldBy} after ${stoppedAt} s, handed back; ${mover.id} waved down; coach inside ${tris} triangles`);
