#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4407: the 1893 gondolas row their round trips, and are ridden and rowed.
//
// Loads the 1893 context, then: every trip keeps clear of every bridge; an hour of the service
// keeps every gondola afloat, clear of every other moving hull and coming round to her stage;
// a visitor on a stage rides the round trip with the gondolier; takes the oar, rows, hands her
// back and she is on her trip again; the stage is walkable and the Interact menu offers the oar.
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
await import('three');
const { createContext } = await import(new URL('js/context.js', base));
const { createBoatPilot, hullLines } = await import(new URL('js/boat-pilot.js', base));
const { canalCrossings } = await import(new URL('js/fair-crossings-1893.js', base));
const { islandCrossings } = await import(new URL('js/island-crossings-1893.js', base));
const { nearbyRide } = await import(new URL('js/nearby-menu.js', base));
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
const gondolas = city.gondolas, transit = city.fairTransit, launches = city.launches;
assert.equal(gondolas?.length, 5, 'five gondolas, each on her own round trip');
for (const g of gondolas) assert.equal(g.boats.length, 1);

// 1. No trip runs under a bridge: her canopy is not measured against the spans.
const cross = (p1, p2, q1, q2) => { const d = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  return (d(q1, q2, p1) > 0) !== (d(q1, q2, p2) > 0) && (d(p1, p2, q1) > 0) !== (d(p1, p2, q2) > 0); };
const bridges = [...canalCrossings, ...islandCrossings];
assert.equal(bridges.length, 13);
for (const g of gondolas) {
  const pts = g.path.total && Array.from({ length: Math.ceil(g.path.total) + 1 }, (_, i) => g.path.at(i));
  for (let i = 1; i < pts.length; i++) for (const br of bridges)
    assert.ok(!cross([pts[i - 1].e, pts[i - 1].n], [pts[i].e, pts[i].n], br.a, br.b), `${g.boats[0].id} rows under ${br.id}`);
}

// 2. An hour of the service, with the launches running too.
const dt = 0.5;
const depthAt = (e, n) => level - field.sample(e, n);
const all = () => [...launches.boats, ...gondolas.flatMap((g) => g.boats)];
const keelOf = (b) => hullLines(b.pose.e, b.pose.n, b.pose.bearing, b.L, b.B).keel;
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
const laps = new Map(gondolas.map((g) => [g.boats[0].id, { last: g.boats[0].s, laps: 0, docked: 0 }]));
let shallowest = Infinity, closest = Infinity;
for (let t = 0; t < 3600; t += dt) {
  transit.update(dt);
  const boats = all();
  for (const g of gondolas) {
    const b = g.boats[0];
    for (const [e, n] of hullLines(b.pose.e, b.pose.n, b.pose.bearing, b.L, b.B).points) {
      const d = depthAt(e, n);
      shallowest = Math.min(shallowest, d);
      assert.ok(d > 0.15, `${b.id} aground at ${e.toFixed(1)}, ${n.toFixed(1)} after ${t} s`);
    }
    const r = laps.get(b.id);
    if (b.s < r.last - g.path.total / 2) r.laps++;
    r.last = b.s;
    if (b.stop && b.v === 0) r.docked++;
    for (const o of boats) {
      if (o === b || Math.hypot(o.pose.e - b.pose.e, o.pose.n - b.pose.n) > 40) continue;
      closest = Math.min(closest, keelGap(keelOf(b), keelOf(o)) - (b.B + o.B) / 2);
    }
  }
}
assert.ok(closest > 1.5, `a gondola's hull came within ${closest.toFixed(1)} m of another`);
for (const [id, r] of laps) {
  assert.ok(r.laps >= 4, `${id} came round ${r.laps} times in an hour`);
  assert.ok(r.docked > 0, `${id} waited at her stage`);
}
const lapText = [...laps.values()].map((r) => r.laps).join('/');

// 3. Ride with the gondolier: board at a stage, round the trip, back to it.
const g0 = gondolas[0], stage = g0.stops[0];
assert.ok(city.decks.some((d) => d.id === 'gondola_stage:' + g0.boats[0].id), 'her stage is walkable');
const offer = transit.boardable(stage.e, stage.n, 10).find((o) => o.station.stop.id === stage.id);
assert.ok(offer, 'Board the gondola at her stage');
assert.equal(offer.word, 'gondola');
let car = null;
for (let t = 0; t < 900 && !car; t += dt) { car = transit.prepare(offer); if (!car) transit.update(dt); }
assert.ok(car && car.stop?.id === stage.id, 'a gondola alongside the stage to board');
let seat = transit.seat(car.id);
transit.hold(car.id, false); // seated: transit-ride.js lets her go
let left = false, back = null;
for (let t = 0; t < 1200 && back === null; t += dt) {
  transit.update(dt);
  seat = transit.seat(car.id);
  if (!seat.stop) left = true;
  else if (left && seat.stop.id === stage.id) back = t;
}
assert.ok(back !== null, 'the round trip ends back at her stage');
transit.release(car.id);

// 4. Take the oar, row, hand her back.
const boat = g0.boats[0];
const craft = g0.craftOf(boat);
const said = [];
const pilot = createBoatPilot({ nav: () => craft.nav(), ground: craft.bed, hulls: craft.hulls, standable: (e, n) => !terrain.isWater(e, n), say: (s) => said.push(s), reducedMotion: () => true });
const start = { ...boat.pose };
assert.ok(pilot.take(craft));
assert.equal(boat.mode, 'held');
for (let t = 0; t < 20; t += 0.1) { pilot.drive({ forward: 1, strafe: 0 }); pilot.update(0.1); }
const run = Math.hypot(boat.pose.e - start.e, boat.pose.n - start.n);
assert.ok(run > 8, `she makes way at the oar (${run.toFixed(1)} m in 20 s)`);
g0.connect({ pilot: () => pilot, ride: () => null, say: () => {}, source: () => transit });
g0.observe(boat.pose.e, boat.pose.n);
const things = new Map([[g0.thing.id, g0.thing]]);
assert.equal(nearbyRide({ pilot }, { get: (id) => things.get(id) ?? null }), g0.thing, 'at the oar, the Nearby menu lists her');
assert.deepEqual(g0.thing.actions.aboard.map((a) => a.label), ['Hand her back to the gondolier', 'Go ashore']);
boat.handback = true;
pilot.leave({ land: false });
let rejoined = null;
for (let t = 0; t < 600 && rejoined === null; t += dt) { transit.update(dt); if (boat.mode === 'circuit') rejoined = t; }
assert.ok(rejoined !== null, 'handed back, she is on her trip again');

// 5. From her stage, the Interact thing offers the oar.
let waiting = false;
for (let t = 0; t < 900 && !waiting; t += dt) { transit.update(dt); waiting = boat.stop?.id === stage.id && boat.v === 0; }
assert.ok(waiting, 'she comes round to her stage again');
g0.observe(stage.e, stage.n);
assert.equal(g0.thing.state, 'here');
assert.ok(g0.thing.at, 'Row the gondola is offered from her stage');
assert.equal(g0.thing.actions.here[0].label, 'Row the gondola');
console.log(`1893 gondolas: ${gondolas.length} round trips (${gondolas.map((g) => Math.round(g.path.total)).join('/')} m) clear of ${bridges.length} bridges;`,
  `an hour: rounds ${lapText}, shallowest ${shallowest.toFixed(2)} m under a hull, closest hulls ${closest.toFixed(1)} m;`,
  `round trip from ${stage.name} in ${Math.round(back)} s; at the oar ${run.toFixed(0)} m in 20 s; back on her trip in ${Math.round(rejoined)} s.`);
city.dispose();
