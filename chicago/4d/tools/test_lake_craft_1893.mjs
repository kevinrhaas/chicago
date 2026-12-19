#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4407: the 1893 lake craft, the whaleback Christopher Columbus and the Viking, make their trips
// and are ridden and steered.
//
// Loads the 1893 context, then: each trip keeps her whole hull in her depth, off the Landing Pier,
// out of the lagoons' inlets and inside the map; an hour of the service brings each round to her
// berth, clear of the other; a visitor on the pier or the stage rides the trip with the crew; takes
// her helm, steers, hands her back and she is on her trip again; the Interact menu offers the helm.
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
const { nearbyRide } = await import(new URL('js/nearby-menu.js', base));
const dataBase = new URL('../data/', import.meta.url);
const doc = JSON.parse(await readFile(new URL('../data/context/1893.json', import.meta.url)));
const field = await loadHeightfield(doc.terrain_epoch);
const lake = field.meta.water_surface_m;
const terrain = { surfaceHeight: field.sample, walkHeight: field.sample, groundHeight: field.sample, isWater: (e, n) => field.sample(e, n) <= lake };
const fetch0 = globalThis.fetch;
let city;
try {
  globalThis.fetch = async () => Response.json(doc);
  city = await createContext({ sceneId: '1893', dataBase, terrain, detail: 'full' });
} finally { globalThis.fetch = fetch0; }
const services = city.lakeCraft, transit = city.fairTransit;
assert.equal(services?.length, 2, 'the Christopher Columbus and the Viking');
const byId = new Map(services.map((s) => [s.boats[0].id, s]));
assert.ok(byId.has('christopher_columbus') && byId.has('viking_ship'));

const inside = ([e, n], pts) => {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ei, ni] = pts[i], [ej, nj] = pts[j];
    if ((ni > n) !== (nj > n) && e < (ej - ei) * (n - ni) / (nj - ni) + ei) c = !c;
  }
  return c;
};
const pier = city.decks.filter((d) => /^great_landing_pier:\d+$/.test(d.id ?? ''));
assert.ok(pier.length > 0, 'the Landing Pier is walkable');
const bounds = { e: [2470, 5985], n: [-12645, -10400] };
const depthAt = (e, n) => lake - field.sample(e, n);
const segDist = (p, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
  const t = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};
/** Her whole hull where she lies: in her depth, off the pier and inside the map. */
function hullOk(s, b, p, why) {
  const draft = s.nav.kinds[Object.keys(s.nav.kinds)[0]].draft_m;
  let least = Infinity;
  for (const pt of hullLines(p.e, p.n, p.bearing, b.L, b.B).points) {
    const d = depthAt(...pt);
    least = Math.min(least, d);
    assert.ok(d >= draft + 0.2, `${b.id} ${why}: ${d.toFixed(2)} m of water at ${pt.map((x) => x.toFixed(1))} for a ${draft} m draft`);
    assert.ok(!pier.some((dk) => inside(pt, dk.pts)), `${b.id} ${why}: her hull over the pier at ${pt.map((x) => x.toFixed(1))}`);
    assert.ok(pt[0] > bounds.e[0] && pt[0] < bounds.e[1] && pt[1] > bounds.n[0] && pt[1] < bounds.n[1], `${b.id} ${why}: off the map`);
  }
  return least;
}

// 1. Every metre of each trip, as the service poses her.
const lines = [];
for (const s of services) {
  const b = s.boats[0];
  let least = Infinity;
  for (let x = 0; x <= s.path.total; x += 1) least = Math.min(least, hullOk(s, b, s.path.pose(x, b.L), `${x} m along her trip`));
  // ...and out of the lagoons: her line never crosses an inlet's gate
  for (const o of s.nav.obstacles.filter((o) => o.kind === 'inlet'))
    for (let x = 0; x <= s.path.total; x += 1) assert.ok(!inside([s.path.at(x).e, s.path.at(x).n], o.pts), `${b.id} enters ${o.id}`);
  // ...and clear of the battleship Illinois and her pier (T-4441): never over them, never within 4 m.
  const keep = s.nav.obstacles.filter((o) => /^battleship_illinois/.test(o.id ?? ''));
  assert.equal(keep.length, 2, `${b.id} keeps off the battleship and her pier`);
  let clear = Infinity;
  for (let x = 0; x <= s.path.total; x += 1) {
    const p = s.path.pose(x, b.L);
    for (const pt of hullLines(p.e, p.n, p.bearing, b.L, b.B).points) for (const o of keep) {
      assert.ok(!inside(pt, o.pts), `${b.id} ${x} m along her trip: her hull over ${o.id}`);
      clear = Math.min(clear, ...o.pts.map((q, i) => segDist(pt, q, o.pts[(i + 1) % o.pts.length])));
    }
  }
  assert.ok(clear >= 4, `${b.id} passes ${clear.toFixed(1)} m from the battleship or her pier`);
  lines.push(`${s.boats[0].id} ${Math.round(s.path.total)} m, at least ${least.toFixed(1)} m under her, ${clear.toFixed(0)} m off the Illinois`);
}

// 2. An hour of the service.
const dt = 0.5;
const keelOf = (b) => hullLines(b.pose.e, b.pose.n, b.pose.bearing, b.L, b.B).keel;
const segGap = ([a, b], [c, d]) => {
  const pd = (p, s0, s1) => { const dx = s1[0] - s0[0], dy = s1[1] - s0[1], L2 = dx * dx + dy * dy;
    const t = L2 ? Math.max(0, Math.min(1, ((p[0] - s0[0]) * dx + (p[1] - s0[1]) * dy) / L2)) : 0;
    return Math.hypot(p[0] - s0[0] - t * dx, p[1] - s0[1] - t * dy); };
  return Math.min(pd(a, c, d), pd(b, c, d), pd(c, a, b), pd(d, a, b));
};
const laps = new Map(services.map((s) => [s.boats[0].id, { last: s.boats[0].s, laps: 0, docked: 0 }]));
let closest = Infinity;
for (let t = 0; t < 3600; t += dt) {
  transit.update(dt);
  for (const s of services) {
    const b = s.boats[0];
    hullOk(s, b, b.pose, `after ${t} s`);
    const r = laps.get(b.id);
    if (b.s < r.last - s.path.total / 2) r.laps++;
    r.last = b.s;
    if (b.stop && b.v === 0) r.docked++;
  }
  const [a, c] = services.map((s) => s.boats[0]);
  closest = Math.min(closest, segGap(keelOf(a), keelOf(c)) - (a.B + c.B) / 2);
}
assert.ok(closest > 20, `the two came within ${closest.toFixed(1)} m`);
const want = { christopher_columbus: 3, viking_ship: 5 };
for (const [id, r] of laps) {
  assert.ok(r.laps >= want[id], `${id} came round ${r.laps} times in an hour`);
  assert.ok(r.docked > 0, `${id} waited at her berth`);
}

// 3. Ride each trip with her crew, from the pier or the stage; both are listed as stops.
const places = transit.places.map((p) => p.label);
for (const label of ['Christopher Columbus, Landing Pier', 'The Viking’s landing stage']) assert.ok(places.includes(label), `${label} listed`);
const said = [];
const rides = [];
for (const s of services) {
  const stop = s.stops[0];
  assert.ok(city.decks.some((d) => d.y !== undefined && d.pts && inside([stop.e, stop.n], d.pts)), `${stop.name} stands on a deck`);
  const offer = transit.boardable(stop.e, stop.n, 10).find((o) => o.station.stop.id === stop.id);
  assert.ok(offer, `Board at ${stop.name}`);
  let car = null;
  for (let t = 0; t < 1800 && !car; t += dt) { car = transit.prepare(offer); if (!car) transit.update(dt); }
  assert.ok(car && car.stop?.id === stop.id, `${s.boats[0].id} alongside ${stop.name} to board`);
  transit.seat(car.id);
  transit.hold(car.id, false);
  let left = false, back = null;
  for (let t = 0; t < 2400 && back === null; t += dt) {
    transit.update(dt);
    const seat = transit.seat(car.id);
    if (!seat.stop) left = true;
    else if (left && seat.stop.id === stop.id) back = t;
  }
  assert.ok(back !== null, `the trip ends back at ${stop.name}`);
  transit.release(car.id);
  rides.push(`${s.boats[0].id} round in ${Math.round(back)} s`);
}

// 4. Take her helm, steer, hand her back; from her berth the Interact thing offers the helm.
const labels = { christopher_columbus: ['Steer the Columbus', 'Hand her back to the captain'], viking_ship: ['Steer the Viking', 'Hand her back to the crew'] };
const helms = [];
for (const s of services) {
  const boat = s.boats[0], craft = s.craftOf(boat);
  const pilot = createBoatPilot({ nav: () => craft.nav(), ground: craft.bed, hulls: craft.hulls, standable: (e, n) => !terrain.isWater(e, n), say: (x) => said.push(x), reducedMotion: () => true });
  // wait until she is out on her trip, in open water
  for (let t = 0; t < 1200 && !(boat.mode === 'circuit' && !boat.stop && boat.s > s.path.total * 0.3); t += dt) transit.update(dt);
  const start = { ...boat.pose };
  assert.ok(pilot.take(craft), `take the helm of ${boat.id}`);
  assert.equal(boat.mode, 'held');
  for (let t = 0; t < 30; t += 0.1) { pilot.drive({ forward: 1, strafe: 0 }); pilot.update(0.1); hullOk(s, boat, boat.pose, 'at the helm'); }
  const run = Math.hypot(boat.pose.e - start.e, boat.pose.n - start.n);
  assert.ok(run > 15, `${boat.id} makes way at the helm (${run.toFixed(1)} m in 30 s)`);
  s.connect({ pilot: () => pilot, ride: () => null, say: () => {}, source: () => transit });
  s.observe(boat.pose.e, boat.pose.n);
  const things = new Map([[s.thing.id, s.thing]]);
  assert.equal(nearbyRide({ pilot }, { get: (id) => things.get(id) ?? null }), s.thing, 'at her helm, the Nearby menu lists her');
  assert.deepEqual(s.thing.actions.aboard.map((a) => a.label), [labels[boat.id][1], 'Go ashore']);
  boat.handback = true;
  pilot.leave({ land: false });
  let rejoined = null;
  for (let t = 0; t < 900 && rejoined === null; t += dt) { transit.update(dt); hullOk(s, boat, boat.pose, 'handed back'); if (boat.mode === 'circuit') rejoined = t; }
  assert.ok(rejoined !== null, `${boat.id} handed back is on her trip again`);
  let waiting = false;
  for (let t = 0; t < 2400 && !waiting; t += dt) { transit.update(dt); waiting = boat.stop?.id === s.stops[0].id && boat.v === 0; }
  assert.ok(waiting, `${boat.id} comes round to her berth again`);
  s.observe(s.stops[0].e, s.stops[0].n);
  assert.equal(s.thing.state, 'here');
  assert.equal(s.thing.actions.here[0].label, labels[boat.id][0]);
  helms.push(`${boat.id} ${run.toFixed(0)} m in 30 s, back on her trip in ${Math.round(rejoined)} s`);
}
const lapText = [...laps].map(([id, r]) => `${id} ${r.laps}`).join(', ');
console.log(`1893 lake craft: ${lines.join('; ')}; an hour: rounds ${lapText}, never within ${closest.toFixed(0)} m of each other;`,
  `rides: ${rides.join(', ')}; at the helm: ${helms.join(', ')}.`);
city.dispose();
