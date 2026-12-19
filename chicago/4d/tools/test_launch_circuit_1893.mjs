#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4407: the 1893 electric launches run their circuit, and are ridden and driven.
//
// Loads the 1893 context, then: the circuit clears every bridge's spans with the launch's awning;
// two and a half hours of the service keep every launch afloat, apart and calling at both landings;
// a visitor boards at a landing and rides to the next one; takes a launch's wheel, is kept off the
// lake and the floats, hands her back and goes ashore, and each time she returns to the circuit.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';

const base = new URL('../renderers/web/', import.meta.url);
const vendor = new URL('vendor/three-0.185.1/', base);
register('data:text/javascript,' + encodeURIComponent(`export function resolve(s,c,next) {
  if (s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if (s.startsWith('three/addons/')) return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`), import.meta.url);
const T = await import('three');
const { createContext } = await import(new URL('js/context.js', base));
const { createBoatPilot, blockedAt, hullLines } = await import(new URL('js/boat-pilot.js', base));
const { LAUNCH_CIRCUIT_1893: C } = await import(new URL('js/launch-circuit-1893-route.js', base));
const { LAUNCH, LAUNCH_KIND } = await import(new URL('js/launch-circuit-1893.js', base));
const dataBase = new URL('../data/', import.meta.url);
const doc = JSON.parse(await readFile(new URL('../data/context/1893.json', import.meta.url)));
const field = await loadHeightfield(doc.terrain_epoch);
const lake = field.meta.water_surface_m;
const level = doc.fair_basin.water_m;
const terrain = { surfaceHeight: field.sample, walkHeight: field.sample, groundHeight: field.sample, isWater: (e, n) => field.sample(e, n) <= lake };
const fetch0 = globalThis.fetch;
let city;
try {
  globalThis.fetch = async () => Response.json(doc);
  city = await createContext({ sceneId: '1893', dataBase, terrain, detail: 'full' });
} finally { globalThis.fetch = fetch0; }
city.group.updateMatrixWorld(true);
const launches = city.launches, transit = city.fairTransit;
assert.ok(launches && transit, 'the 1893 context carries its launches and their stops');
assert.equal(launches.boats.length, 5, 'five launches');
// the gondolas' stages and the lake craft's berths are their own (test_gondolas_1893, test_lake_craft_1893)
// (and the trains' stations are T-4414's, test_fair_rail_runs_1893)
const launchStops = new Set(launches.stops.map((s) => 'stop:1893:' + s.id));
const stopPlaces = transit.places.filter((p) => launchStops.has(p.id));
assert.deepEqual(stopPlaces.map((p) => p.label).sort(), ['Horticulture landing', 'Woman’s Building landing']);
assert.ok(transit.map.lines.some((l) => l.name === 'Electric launch circuit'), 'the circuit is on the map');

// 1. Under every bridge the awning clears the spans: its crown 2.77 m over the water on the keel line,
//    2.58 m at 1.27 m out, the gunwale (0.83 m) out to the side.
const rc = new T.Raycaster(); rc.far = 20;
const up = new T.Vector3(0, 1, 0);
const crossings = city.group.children.filter((m) => /^context:fair:crossing:/.test(m.name));
assert.ok(crossings.length >= 12);
let under = 0, tightest = Infinity;
for (let i = 1; i < C.route.length; i++) {
  const [a, b] = [C.route[i - 1], C.route[i]];
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), fe = (b[0] - a[0]) / L, fn = (b[1] - a[1]) / L;
  for (let k = 0; k < L; k += 0.5) {
    const e = a[0] + fe * k, n = a[1] + fn * k;
    for (const d of [-1.55, -1.27, -0.6, 0, 0.6, 1.27, 1.55]) {
      const need = Math.abs(d) > 1.27 ? 0.83 : 2.58 + 0.19 * (1 - (d / 1.27) ** 2);
      rc.set(new T.Vector3(e + fn * d, level + 0.05, -(n - fe * d)), up);
      const hit = rc.intersectObjects(crossings, true)[0];
      if (!hit) continue;
      under++;
      const room = hit.point.y - level - need;
      tightest = Math.min(tightest, room);
      assert.ok(room > 0.02, `the awning strikes ${hit.object.name} at ${e.toFixed(1)}, ${n.toFixed(1)} (${room.toFixed(2)} m)`);
    }
  }
}
assert.ok(under > 200, 'the circuit passes under the bridges');

// 2. The service, two and a half hours of it.
const dt = 0.5;
function keelGap([a, b], [c, d]) {
  const pd = (p, s0, s1) => {
    const dx = s1[0] - s0[0], dy = s1[1] - s0[1], L2 = dx * dx + dy * dy;
    const t = L2 ? Math.max(0, Math.min(1, ((p[0] - s0[0]) * dx + (p[1] - s0[1]) * dy) / L2)) : 0;
    return Math.hypot(p[0] - s0[0] - t * dx, p[1] - s0[1] - t * dy);
  };
  const side = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  if (side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b)) return 0;
  return Math.min(pd(a, c, d), pd(b, c, d), pd(c, a, b), pd(d, a, b));
}
const depthAt = (e, n) => level - field.sample(e, n);
const laps = new Map(launches.boats.map((b) => [b.id, { last: b.s, laps: 0, docks: new Set() }]));
let shallowest = Infinity, closest = Infinity, docked = 0;
for (let t = 0; t < 2.5 * 3600; t += dt) {
  transit.update(dt);
  for (const b of launches.boats) {
    const p = b.pose;
    for (const [e, n] of hullLines(p.e, p.n, p.bearing, b.L, b.B).points) {
      const d = depthAt(e, n);
      shallowest = Math.min(shallowest, d);
      assert.ok(d > 0.1, `${b.id} aground at ${e.toFixed(1)}, ${n.toFixed(1)} after ${t} s`);
    }
    const r = laps.get(b.id);
    if (b.s < r.last - 1000) r.laps++;
    r.last = b.s;
    if (b.stop && b.v === 0) { r.docks.add(b.stop.id); docked++; }
    for (const o of launches.boats) {
      if (o === b) continue;
      // the room between their hulls: keel to keel, less a beam
      const gap = Math.hypot(o.pose.e - p.e, o.pose.n - p.n) > 40 ? 40
        : keelGap(hullLines(p.e, p.n, p.bearing, b.L, b.B).keel, hullLines(o.pose.e, o.pose.n, o.pose.bearing, o.L, o.B).keel) - b.B;
      closest = Math.min(closest, gap);
    }
  }
}
assert.ok(closest > 3, `two launches' hulls came within ${closest.toFixed(1)} m`);
for (const [id, r] of laps) {
  assert.ok(r.laps >= 4, `${id} made ${r.laps} laps in two and a half hours`);
  assert.equal(r.docks.size, 2, `${id} called at both landings`);
}
const lapText = [...laps.values()].map((r) => r.laps).join('/');

// 3. Ride with the pilot: board at Horticulture, ride to the Woman's Building.
const hort = launches.stops.find((s) => s.id === 'horticulture_landing');
const offer = transit.boardable(hort.e, hort.n, 10).find((o) => o.station.stop.id === hort.id);
assert.ok(offer, 'Board at the Horticulture landing');
const car = transit.prepare(offer);
assert.ok(car && car.stop?.id === hort.id && car.word === 'electric launch', 'a launch alongside the float to board');
let seat = transit.seat(car.id);
assert.ok(Math.abs(seat.y - level - 0.16) < 0.01, 'the passenger sits on her floor');
transit.hold(car.id, false); // seated: transit-ride.js lets her go
let reached = null;
for (let t = 0; t < 1800 && !reached; t += dt) {
  transit.update(dt);
  seat = transit.seat(car.id);
  if (seat.stop && seat.stop.id !== hort.id) reached = { stop: seat.stop.id, t };
}
assert.equal(reached?.stop, 'womans_landing', 'the ride ends at the next landing');
transit.release(car.id);

// 4. Take the wheel.
const said = [];
const boat = launches.boats.find((b) => b.mode === 'circuit' && b.stop) ?? launches.boats[0];
const craft = launches.craftOf(boat);
const pilot = createBoatPilot({ nav: () => craft.nav(), ground: craft.bed, hulls: craft.hulls, standable: (e, n) => !terrain.isWater(e, n), say: (s) => said.push(s), reducedMotion: () => true });
const start = { ...boat.pose };
assert.ok(pilot.take(craft));
assert.equal(boat.mode, 'held');
for (let t = 0; t < 30; t += 0.1) { pilot.drive({ forward: 1, strafe: 0 }); pilot.update(0.1); }
const run = Math.hypot(boat.pose.e - start.e, boat.pose.n - start.n);
assert.ok(run > 25, `she makes way at the wheel (${run.toFixed(1)} m in 30 s)`);
for (let t = 0; t < 30; t += 0.5) transit.update(0.5);
assert.ok(launches.boats.filter((b) => b !== boat).every((b) => b.mode === 'circuit'), 'the others keep the circuit');
// her water: the lake is barred, so are the floats, and the banks
const nav = craft.nav();
for (const g of C.gates) {
  const ce = g.pts.reduce((a, p) => a + p[0], 0) / 4, cn = g.pts.reduce((a, p) => a + p[1], 0) / 4;
  const why = [0, 45, 90, 135].map((bearing) => blockedAt(nav, craft, ce, cn, bearing, { ground: craft.bed, depth: false }));
  assert.ok(why.every((w) => w === 'the launches keep off the lake'), g.id + ' bars the lake: ' + why);
}
const fl = nav.obstacles.find((o) => o.kind === 'float');
const fe0 = fl.pts.reduce((a, p) => a + p[0], 0) / fl.pts.length, fn0 = fl.pts.reduce((a, p) => a + p[1], 0) / fl.pts.length;
assert.equal(blockedAt(nav, craft, fe0, fn0, 0, { ground: craft.bed, depth: false }), 'the landing float');
assert.equal(blockedAt(nav, craft, 4400, -11000, 0, { ground: craft.bed }), 'aground on the bank');
// at the wheel the Nearby menu lists her own thing: Hand her back to the pilot, then Go ashore
launches.connect({ pilot: () => pilot, ride: () => null, say: () => {}, source: () => transit });
launches.observe(boat.pose.e, boat.pose.n);
const { nearbyRide } = await import(new URL('js/nearby-menu.js', base));
const things = new Map([[launches.thing.id, launches.thing]]);
const helmThing = nearbyRide({ pilot }, { get: (id) => things.get(id) ?? null });
assert.equal(helmThing, launches.thing, 'at the wheel, the Nearby menu lists the launch');
assert.equal(helmThing.state, 'aboard');
assert.deepEqual(helmThing.actions.aboard.map((a) => a.label), ['Hand her back to the pilot', 'Go ashore']);
// hand her back: her pilot takes her back to the circuit
boat.handback = true;
pilot.leave({ land: false });
assert.equal(boat.mode, 'rejoin', 'her pilot steers for the circuit');
let back = null;
for (let t = 0; t < 600 && !back; t += dt) { transit.update(dt); if (boat.mode === 'circuit') back = t; }
assert.ok(back !== null, 'handed back, she is on the circuit again');

// 5. Go ashore and walk away: her pilot brings her round.
const other = launches.boats.find((b) => b !== boat && b.mode === 'circuit' && !b.stop);
const c2 = launches.craftOf(other);
assert.ok(pilot.take(c2));
for (let t = 0; t < 8; t += 0.1) { pilot.drive({ forward: 1, strafe: 0.4 }); pilot.update(0.1); }
pilot.leave();
assert.equal(other.mode, 'left', 'ashore, she lies where she was left');
launches.observe(other.pose.e + 10, other.pose.n);
transit.update(1);
assert.equal(other.mode, 'left', 'she waits while the visitor is near');
launches.observe(0, 0);
let home = null;
for (let t = 0; t < 900 && home === null; t += dt) { transit.update(dt); if (other.mode === 'circuit') home = t; }
assert.ok(home !== null, 'once the visitor is away, she is back on the circuit');

// 6. The Interact thing: Take the wheel beside a launch at a float.
const atFloat = launches.boats.find((b) => b.stop && b.v === 0);
if (atFloat) {
  launches.observe(atFloat.stop.e, atFloat.stop.n);
  assert.equal(launches.thing.state, 'here');
  assert.ok(launches.thing.at, 'Drive the launch is offered from the float');
  assert.equal(launches.thing.actions.here[0].label, 'Drive the launch');
}
assert.ok(LAUNCH.speed_m_s < LAUNCH_KIND.max_speed_m_s);
console.log(`1893 electric launches: circuit clears ${crossings.length} bridges (${under} samples, tightest ${tightest.toFixed(2)} m);`,
  `2.5 h of service: laps ${lapText}, shallowest ${shallowest.toFixed(2)} m under a hull, closest hulls ${closest.toFixed(1)} m apart;`,
  `ride Horticulture to Woman's Building in ${Math.round(reached.t)} s; at the wheel ${run.toFixed(0)} m in 30 s, lake and floats barred;`,
  `handed back on the circuit in ${Math.round(back)} s, left one home in ${Math.round(home)} s.`);
city.dispose();
