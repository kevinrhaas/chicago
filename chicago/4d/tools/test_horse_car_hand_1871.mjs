#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/** Kevin, 2026-12-25: "when i was riding in the horse car i could not switch to driving and could not
 * walk around the car ... you should be able to interact and switch to driving and back and forth
 * between driving and riding" (renderers/web/js/horse-car-hand-1871.js, ride-walk.js,
 * horse-railway-1871.js, transit-ride.js).
 *
 * Holds, on a double line's car, a single line's and an omnibus: the timetable's place and its inverse
 * agree; the passenger walks from the back platform through the car to the front one and back, never
 * off its floor nor through a bench, while it goes; the reins are taken and handed back, twice, from
 * the Interact actions; driven, it gathers way at the crew's own pull to more than four times their
 * pace, never leaves its track, slows for the line's end and the car ahead and never runs through one;
 * at the end its crew changes it round and it goes back the other way; and handed back, it goes on
 * from where it is, with no jump. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';

const here = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', here).href;
registerHooks({ resolve: (s, c, next) => s === 'three' ? { url: vendor + 'three.module.js', shortCircuit: true }
  : s.startsWith('three/addons/') ? { url: vendor + 'addons/' + s.slice(13), shortCircuit: true } : next(s, c) });
const THREE = await import(vendor + 'three.module.js');
const R = await import(new URL('renderers/web/js/horse-railway-1871.js', here).href);
const { createTransitRide } = await import('../renderers/web/js/transit-ride.js');
const { createInteractions } = await import('../renderers/web/js/interact.js');
const W = await import('../renderers/web/js/ride-walk.js');
const { TOP_SCALE } = await import('../renderers/web/js/drive-speed.js');
const doc = JSON.parse(fs.readFileSync(new URL('data/transport/horse_railways_1871.json', here), 'utf8'));
const car = doc.car, dt = 1 / 20;

// the letter boards are painted on a canvas no test has
const nothing = new Proxy(function () {}, { get: (t, k) => (k === 'measureText' ? () => ({ width: 10 }) : k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => nothing, set: () => true });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => nothing, style: {} }) };

// 1. the timetable and its inverse
for (const sv of [...doc.services, ...doc.omnibus.runs]) {
  const L = R.pathOf(sv.loop, true).length, tt = R.createTimetable({ ...sv, length_m: L }, sv.vehicle === 'omnibus' ? doc.omnibus : car);
  for (let t = 1.3; t < tt.period; t += tt.period / 97) {
    const a = tt.place(t);
    if (a.hold) continue;
    const u = tt.timeAt({ s: a.s, leg: a.leg, dwell: a.dwell?.end ?? null, t: a.dwell ? a.dwell.u * a.dwell.span : 0 }), b = tt.place(u);
    assert.ok(Math.abs(a.s - b.s) < .05 && a.leg === b.leg && !!a.dwell === !!b.dwell, `${sv.id} at ${t.toFixed(1)}: ${JSON.stringify([a, b])}`);
  }
}

// 2. the car's floor: from one platform to the other, never over a bench
const floors = R.carFloors(car), flat = { e: 0, n: 0, heading: 0, y: 0, floors };
{
  let at = { r: -.55, f: -(car.body_m / 2 + car.platform_m / 2) };
  for (let k = 0; k < 400 && at.f < car.body_m / 2 + car.platform_m * .5; k++) { at = W.stepAboard(flat, at.r, at.f, 0, .05); assert.ok(W.onFloor(flat, at.r, at.f)); }
  assert.ok(at.f > car.body_m / 2 + car.platform_m * .45, `walked through to the far platform (${at.f.toFixed(2)})`);
  assert.ok(!W.onFloor(flat, .8, 0) && !W.onFloor(flat, .8, car.body_m / 2) && !W.onFloor(flat, 0, 9), 'not over a bench, through the end wall or off the car');
  // and from either corner of the back platform, looking up to 15 degrees off the car's line, in at the door
  for (const side of [-1, 1]) for (const off of [-15, -4, 0, 4, 15]) {
    const a = off * Math.PI / 180;
    let q = { r: side * (car.width_m / 2 - .34), f: -(car.body_m / 2 + car.platform_m * .8) };
    for (let k = 0; k < 160; k++) { q = W.stepAboard(flat, q.r, q.f, .05 * Math.sin(a), .05 * Math.cos(a)); assert.ok(W.onFloor(flat, q.r, q.f)); }
    assert.ok(q.f > 0, `in from the ${side < 0 ? 'left' : 'right'} corner at ${off} degrees (${q.r.toFixed(2)}, ${q.f.toFixed(2)})`);
  }
}

const speedOf = { peak: {} };
async function ridden(id, startAt) {
  const sv = [...doc.services, ...doc.omnibus.runs].find(s => s.id === id), bus = !doc.services.includes(sv);
  const layer = await R.mountHorseRailway1871({ dataBase: here, doc, height: () => 3.23, hour: () => 15, date: () => '1871-10-08' });
  const path = R.pathOf(sv.loop, true), tt = R.createTimetable({ ...sv, length_m: path.length }, bus ? doc.omnibus : car);
  let t0 = null;
  for (let t = 0; t < tt.period && t0 === null; t += .5) { const p = tt.place(t + 30); if (!p.dwell && !p.hold && Math.abs(p.s - startAt * path.length) < 1.5) t0 = t; }
  assert.ok(t0 !== null, id);
  layer.setClock(t0);
  const p0 = path.at(startAt * path.length), cam = new THREE.Vector3(p0.e + 3, 5, -p0.n);
  for (let i = 0; i < 6; i++) { layer.update(0, cam); await new Promise(r => setTimeout(r, 20)); }
  const bc = layer.boardable(p0.e, p0.n, 40).find(c => c.id === `horse-car:${id}:0`);
  assert.ok(bc, `${id}: the car is built`);
  const walker = { state: { e: bc.e - Math.sin(bc.yaw) * 2.9 + Math.cos(bc.yaw) * 2, n: bc.n + Math.cos(bc.yaw) * 2.9 + Math.sin(bc.yaw) * 2, eyeY: 5, pitch: 0, flying: false, yaw: 0 },
    get bearingDeg() { return ((-this.state.yaw * 180 / Math.PI) % 360 + 360) % 360; }, apply() {}, teleport(o) { this.state.e = o.local_e; this.state.n = o.local_n; } };
  let clock = 0;
  const ride = createTransitRide({ sources: () => [layer], now: () => clock }), interactions = createInteractions();
  interactions.add(ride.thing);
  ride.aim(walker.state.e, walker.state.n);
  assert.equal(ride.target?.id, bc.id);
  assert.ok(interactions.act(ride.thing, 'board').ok);
  const step = (intent = {}) => {
    clock += dt;
    interactions.update?.(dt);
    ride.steer({ forward: 0, strafe: 0, ...intent }, dt, walker.bearingDeg);
    layer.update(dt, cam);
    const on = ride.hold(walker, { eyeHeight: 1.6 });
    cam.set(walker.state.e, walker.state.eyeY, -walker.state.n);
    return on;
  };
  for (let k = 0; k < 20 * 6; k++) step();
  assert.ok(ride.aboard, `${id}: aboard`);
  const acts = () => ride.thing.actions.on.map(a => a.label);
  return { sv, bus, layer, path, walker, ride, interactions, step, acts, id: bc.id, clock: () => clock };
}
/** Where the car is along its line, off its own track by how much. */
const offTrack = (path, e, n) => { let best = 1e9; for (let s = 0; s < path.length; s += 1) { const p = path.at(s); best = Math.min(best, Math.hypot(p.e - e, p.n - n)); } return best; };
const nearestAhead = (g) => { const me = g.layer.places().find(p => `horse-car:${p.id}` === g.id); return Math.min(...g.layer.places().filter(p => p.id.startsWith(g.sv.id + ':') && p.id !== me.id).map(p => Math.hypot(p.e - me.e, p.n - me.n))); };

// 3. walking about a moving horse car
{
  const g = await ridden('state_street', .2);
  const { ride, walker, layer } = g;
  assert.ok(ride.walkable, 'there is a floor to walk');
  assert.ok(g.acts().includes('Take the reins'), g.acts().join());
  let last = null, jump = 0, seen = new Set(), moved = 0;
  const walk = (forward, s, face) => {
    for (let k = 0; k < s / dt; k++) {
      const room = layer.room(g.id);
      if (face !== null) walker.state.yaw = -(room.heading + face) * Math.PI / 180;
      assert.ok(g.step({ forward }));
      const now = layer.room(g.id), at = W.toRoom(now, walker.state.e, walker.state.n);
      if (last) { const j = Math.hypot(at.r - last.r, at.f - last.f); jump = Math.max(jump, j); moved += j; }
      last = at;
      assert.ok(W.nearestFloor(now, at.r, at.f).d < .45, `the eye keeps over the floor: ${JSON.stringify(at)}`);
      assert.ok(Math.abs(walker.state.eyeY - (now.y + 1.6)) < .1, 'at a standing eye over it');
      seen.add(at.f > car.body_m / 2 ? 'front' : at.f < -car.body_m / 2 ? 'back' : 'inside');
    }
  };
  const e0 = layer.room(g.id);
  walk(1, 9, 0); walk(1, 9, 180); walk(1, 9, 0);
  const e1 = layer.room(g.id);
  assert.deepEqual([...seen].sort(), ['back', 'front', 'inside'], 'both platforms and through the car');
  assert.ok(Math.hypot(e1.e - e0.e, e1.n - e0.n) > 30, 'while it went on its way');
  assert.ok(jump < .2, `never a jump aboard (${jump.toFixed(3)} m a frame)`);
  assert.ok(g.acts().includes('Back to your place'));
  assert.ok(g.interactions.act(ride.thing, 'sit').ok); for (let k = 0; k < 60; k++) g.step();
  assert.ok(!ride.walking);
  layer.dispose();
}

// 4. driving: a double line, a single line and an omnibus
for (const [id, at, secs] of [['state_street', .12, 200], ['madison_street', .1, 260], ['archer_road', .05, 200], ['omnibus_sherman_wells', .1, 150]]) {
  const g = await ridden(id, at), { ride, layer } = g, crew = (g.bus ? doc.omnibus : car).speed_m_s;
  for (let turn = 0; turn < 2; turn++) {   // back and forth between riding and driving
    assert.ok(g.interactions.act(ride.thing, 'drive').ok, `${id}: Take the reins`);
    g.step();
    assert.ok(ride.driving, `${id}: driving`);
    assert.ok(g.acts().includes('Hand back the reins') && g.acts().includes('Get off'), g.acts().join());
    if (turn) break;
    for (let k = 0; k < 20; k++) g.step({ forward: 1 });
    assert.ok(g.interactions.act(ride.thing, 'hand-back').ok);
    for (let k = 0; k < 60; k++) g.step();
    assert.ok(!ride.driving && ride.aboard, `${id}: riding again`);
  }
  let prev = layer.places().find(p => `horse-car:${p.id}` === g.id), peak = 0, dv = 0, v0 = ride.drive.speed, close = 1e9, legs = 0, far = 0, held = new Set();
  let wasDwell = false;
  for (let k = 0; k < secs / dt; k++) {
    assert.ok(g.step({ forward: 1 }), `${id}: aboard`);
    const now = layer.places().find(p => `horse-car:${p.id}` === g.id), v = ride.drive.speed;
    assert.ok(Math.hypot(now.e - prev.e, now.n - prev.n) <= v * dt + .16, `${id}: never jumps along the line at ${(k * dt).toFixed(1)} s`);
    dv = Math.max(dv, v - v0); v0 = v; peak = Math.max(peak, v); prev = now;
    if (ride.drive.held) held.add(ride.drive.held);
    const dw = !!layer.snapshot().built.find(x => `horse-car:${x.id}` === g.id)?.dwell;
    if (wasDwell && !dw) legs++;
    wasDwell = dw;
    if (k % 20 === 0) { close = Math.min(close, nearestAhead(g)); if (k % 200 === 0) far = Math.max(far, offTrack(g.path, now.e, now.n)); }
  }
  assert.ok(far < .8, `${id}: on its own track (${far.toFixed(2)} m)`);
  assert.ok(dv <= crew / 4 * dt + 1e-6, `${id}: gathers way at the crew's own pull`);
  speedOf.peak[id] = +(peak / crew).toFixed(2);
  if (id !== 'state_street') assert.ok(peak > crew * (TOP_SCALE - 1), `${id}: ${peak.toFixed(1)} m/s, over four times the crew's ${crew}`);
  if (g.bus) assert.ok(legs >= 1 || held.has('the omnibus ahead'), `${id}: on past its stand (${JSON.stringify([peak, prev, [...held]])})`);
  const s = layer.snapshot().built.find(x => `horse-car:${x.id}` === g.id);
  assert.ok(s, 'still drawn');
  // handed back: eased to the driver's pace first, then on from there
  assert.ok(g.interactions.act(ride.thing, 'hand-back').ok);
  let q = layer.places().find(p => `horse-car:${p.id}` === g.id), hop = 0, back = null;
  for (let k = 0; k < 40 / dt; k++) { g.step(); const now = layer.places().find(p => `horse-car:${p.id}` === g.id); hop = Math.max(hop, Math.hypot(now.e - q.e, now.n - q.n)); q = now; if (!ride.driving && back === null) back = k * dt; }
  assert.ok(back !== null, `${id}: handed back`);
  assert.ok(hop <= peak * dt + .16, `${id}: no jump on handing back (${hop.toFixed(2)} m)`);
  console.log(`  ${id}: peak ${(peak * 2.237).toFixed(0)} mph (${speedOf.peak[id]}x), ends turned ${legs}, held by ${[...held].join(', ') || 'nothing'}, nearest car of the line ${close.toFixed(0)} m, handed back in ${back.toFixed(1)} s`);
  layer.dispose();
}

// 5. in to a line's end at full pace: slowed in time, the crew change it round, and away back
{
  const g = await ridden('blue_island_avenue', .3), { ride, layer, walker } = g;
  assert.ok(g.interactions.act(ride.thing, 'drive').ok);
  let arrive = null, left = null, vIn = 0, turn = 0, last = null, jump = 0;
  for (let k = 0; k < 170 / dt; k++) {
    g.step({ forward: 1 });
    const b = layer.snapshot().built.find(x => `horse-car:${x.id}` === g.id), v = ride.drive.speed;
    if (b.dwell && arrive === null) arrive = k * dt;
    if (arrive === null) vIn = v;
    if (arrive !== null && !b.dwell && left === null) left = k * dt;
    if (last && k > 100) { const m = Math.hypot(walker.state.e - last.e, walker.state.n - last.n); jump = Math.max(jump, m - v * dt); turn = Math.max(turn, Math.abs((((walker.state.yaw - last.yaw) * 180 / Math.PI + 540) % 360) - 180)); }
    last = { ...walker.state };
  }
  assert.ok(arrive !== null && left !== null, 'in to the end and off again');
  assert.ok(vIn < 1, `stood in time (${vIn.toFixed(2)} m/s as it came to the end)`);
  assert.ok(left - arrive < 60, `changed round in ${(left - arrive).toFixed(0)} s`);
  assert.ok(jump < .22 && turn < 12, `the visitor walks through to the other platform (${jump.toFixed(2)} m, ${turn.toFixed(1)} deg a frame)`);
  console.log(`  line end: changed round in ${(left - arrive).toFixed(0)} s, the visitor walked through`);
  layer.dispose();
}
console.log('test_horse_car_hand_1871: ok', JSON.stringify(speedOf.peak));
