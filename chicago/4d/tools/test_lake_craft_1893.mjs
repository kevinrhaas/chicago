#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4407: the 1893 lake craft, the whaleback Christopher Columbus and the Viking, make their trips
// and are ridden and steered.
//
// Loads the 1893 context, then: each trip keeps her whole hull in her depth, off the Landing Pier,
// out of the lagoons' inlets and inside the map; an hour of the service brings each round to her
// berth, clear of the other; a visitor on the pier or the stage rides the trip with the crew; takes
// her helm, steers, hands her back and she is on her trip again; the Interact menu offers the helm.
// T-4407: aboard the Columbus a visitor comes up the gangway, walks both her promenades and the stairs
// between them, takes the wheel from her captain, gives it back and goes down the gangway to the pier.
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
const THREE = await import('three');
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
  lines.push(`${s.boats[0].id} ${Math.round(s.path.total)} m, at least ${least.toFixed(1)} m under her`);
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

// 5. T-4407: the Christopher Columbus on foot: up her gangway, about her decks, to the wheel and back, and off.
{
  const js = (f) => import(new URL('js/' + f, base));
  const [{ createTransitRide }, { createInteractions }, { createWalker }, { WALK }, W, { COLUMBUS_DECKS, floorsOf }, { COLUMBUS_WHEEL }, { COLUMBUS_PASSENGERS }] =
    await Promise.all(['transit-ride.js', 'interact.js', 'walker.js', 'travel-settings.js', 'ride-walk.js', 'ride-floors.js', 'fair-boats-1893.js', 'lake-craft-1893.js'].map(js));
  const s = byId.get('christopher_columbus'), b = s.boats[0], stop = s.stops[0], F = s.fittings;
  const plan = floorsOf('columbus');
  // every place in her plan stands on a drawn deck with nothing between it and the visitor's head, and
  // all of it is one floor: the two promenades joined by the stern stairs
  s.group.updateMatrixWorld(true);
  const solid = []; s.group.traverse((o) => { if (o.isMesh && !o.isInstancedMesh) solid.push(o); });
  const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), room0 = { e: b.pose.e, n: b.pose.n, heading: b.pose.bearing, y: lake, floors: plan };
  const cell = 0.4, seen = new Map(), key = (r, f, h) => `${Math.round(r / cell)},${Math.round(f / cell)},${Math.round(h * 2)}`;
  const start = W.nearestFloor(room0, 0, -22.6, COLUMBUS_DECKS.upper), queue = [start];
  seen.set(key(start.r, start.f, start.h), start);
  while (queue.length) {
    const p = queue.pop();
    for (const [dr, df] of [[cell, 0], [-cell, 0], [0, cell], [0, -cell]]) {
      const q = W.stepAboard(room0, p.r, p.f, dr, df, p.h), k = key(q.r, q.f, q.h);
      if (!seen.has(k)) { seen.set(k, q); queue.push(q); }
    }
  }
  let low = 0, up = 0, rough = 0;
  for (const q of seen.values()) {
    if (Math.abs(q.h - COLUMBUS_DECKS.upper) < 0.01) up++; else if (Math.abs(q.h - COLUMBUS_DECKS.lower) < 0.01) low++;
    const at = W.fromRoom(room0, q.r, q.f);
    ray.set(new THREE.Vector3(at.e, lake + q.h + 1.62, -at.n), down);
    const hit = ray.intersectObjects(solid, false)[0], off = hit ? hit.distance - 1.62 : 9;
    const tread = Math.abs(q.h - COLUMBUS_DECKS.upper) > 0.01 && Math.abs(q.h - COLUMBUS_DECKS.lower) > 0.01 ? 0.5 : 0.1;
    assert.ok(Math.abs(off) < tread, `r ${q.r.toFixed(2)} f ${q.f.toFixed(2)} h ${q.h.toFixed(2)}: her deck is ${off.toFixed(2)} m off the feet`);
    if (Math.abs(off) > 0.05) rough++;
  }
  assert.ok(up > 600 && low > 600, `both promenades are reached (${up} places above, ${low} below)`);
  for (const f of plan) assert.ok([...seen.values()].some((q) => q.r >= f[0] - 0.4 && q.r <= f[2] + 0.4 && q.f >= f[1] - 0.4 && q.f <= f[3] + 0.4), `floor ${f} is joined to the rest`);
  for (const q of COLUMBUS_PASSENGERS) assert.ok(!plan.some(([r0, f0, r1, f1, h]) => !Array.isArray(h) && Math.abs(h - q.h) < 0.1 && q.r > r0 - 0.2 && q.r < r1 + 0.2 && q.f > f0 - 0.2 && q.f < f1 + 0.2), `a passenger stands in the way at ${q.f.toFixed(1)}, ${q.r}`);

  const decks = city.decks, fences = (e, n) => city.footprintsNear(e, n);
  const dry = (e, n) => decks.some((d) => d.pts && inside([e, n], d.pts)) || !terrain.isWater(e, n);
  for (const quiet of [false, true]) {
    let clock = 0, fades = 0;
    const heard = [], camera = new THREE.PerspectiveCamera(), walker = createWalker({ camera, terrain, decks });
    walker.setContextFootprints(fences);
    const fade = () => fades++, opts = { say: (x) => heard.push(x), reducedMotion: () => quiet, now: () => clock, transfer: fade };
    const ride = createTransitRide({ sources: [transit], groundAt: (e, n) => walker.surfaceAt(e, n) ?? -3, standable: dry, ...opts });
    const pilot = createBoatPilot({ nav: () => s.nav, ground: s.bed, hulls: () => [], standable: dry, ...opts });
    s.connect({ pilot: () => pilot, ride: () => ride, say: (x) => heard.push(x), source: () => transit });
    const acts = createInteractions(); acts.add(ride.thing); acts.add(s.thing);
    const st = walker.state;
    let last = null, leap = 0, fadeAt = 0, faded = 0;   // (a fade covers the frame it begins on and the next)
    const local = () => W.toRoom({ e: b.pose.e, n: b.pose.n, heading: b.pose.bearing }, st.e, st.n);
    const tick = (step = 0.1, intent = null) => {
      clock += step; transit.update(step); s.observe(st.e, st.n); ride.aim(st.e, st.n, { groundY: st.groundY }); acts.update(step);
      if (pilot.craft) { pilot.drive(intent ?? { forward: 0, strafe: 0 }); pilot.update(step); }
      else if (intent) ride.steer(intent, step, intent.bearing ?? 0);
      if (!pilot.hold(walker, WALK)) ride.hold(walker, WALK);
      if (fades !== fadeAt) faded = 2;
      if (last && !quiet && --faded < 0 && !(b.mode === 'held')) leap = Math.max(leap, Math.hypot(st.e - last[0], st.n - last[1], st.eyeY - last[2]) / step);
      last = [st.e, st.n, st.eyeY]; fadeAt = fades;
    };
    const until = (ok, most = 400, step = 0.1) => { let i = 0; for (; i < most && !ok(); i++) tick(step); return ok(); };
    // she comes in: the gangways and the gates run out only once she lies there, and nobody boards before
    for (let i = 0; i < 6000 && b.stop; i++) tick(0.2);
    for (let i = 0; i < 6000 && !(b.stop && b.v === 0); i++) tick(0.2);
    assert.ok(b.stop && F.out < 0.5 && b.car.stop === null, 'just alongside, her gangways still run out');
    walker.teleport({ local_e: stop.e, local_n: stop.n, yaw_deg: stop.yaw_deg });
    assert.ok(Math.abs(st.groundY - stop.y) < 0.05, 'on the pier deck at the gate');
    assert.ok(until(() => F.out > 0.99, 100), 'out in a few seconds');
    tick(); leap = 0;
    const board = ride.thing.actions.off[0];
    assert.equal(board.label, 'Board the whaleback steamer');
    assert.ok(acts.act(ride.thing, 'board').ok);
    let along = 0, top = -9;
    for (let i = 0; i < 80 && (i < 2 || ride.stepping); i++) { tick(); const p = local(); if (Math.abs(p.f + 13.18) < 0.3) { along++; if (fades === 0) top = Math.max(top, st.eyeY - lake); } }
    tick();
    if (!quiet) assert.ok(along > 20 && Math.abs(top - 2.56 - WALK.eyeHeight) < 0.2, `up the gangway to her doorway (${along} steps, ${top.toFixed(2)} m)`);
    if (!quiet) assert.equal(fades, 1, 'one fade, up the stair inside her');
    assert.ok(Math.abs(st.groundY - lake - COLUMBUS_DECKS.upper) < 0.03 && Math.abs(local().r) < 0.1, 'out on the upper promenade');
    assert.equal(ride.aboard.seated, false, 'on their feet');
    assert.ok(ride.walkable, 'and free to walk her decks');
    // round her decks: down the stern stair, forward along the lower promenade to her bow, back and up, and
    // along the upper one to the pilot house, while she runs
    const route = [[0, -30.9], [4.3, -33], [4.35, -36.3], [4.3, -37.1], [0, -37.1], [0, -35.3], [5.1, -35.3], [5.1, 0], [5.1, 35], [3, 38], [3, 46], [3, 38], [-5.1, 37],
      [-5.1, 0], [-5.1, -35.3], [0, -35.3], [0, -37.1], [-4.3, -37.1], [-4.35, -36.3], [-4.3, -33], [-2.8, -30.9], [-2.9, -22], [-2.9, 22], [-3.15, 23.5], [-3.15, 34], [0, 36.9], [3.2, 34.2], [3.15, 30.6]];
    let lowest = 9, highest = 0, off = 0;
    for (const [r, f] of route) {
      let i = 0;
      for (; i < 1200; i++) {
        const p = local(), d = Math.hypot(r - p.r, f - p.f);
        if (d < 0.35) break;
        tick(0.1, { forward: 1, strafe: 0, sprint: true, bearing: (b.pose.bearing + Math.atan2(r - p.r, f - p.f) * 180 / Math.PI + 360) % 360 });
        const h = st.groundY - lake; lowest = Math.min(lowest, h); highest = Math.max(highest, h);
        off = Math.max(off, W.nearestFloor({ ...room0, floors: plan }, local().r, local().f, h).d);
      }
      assert.ok(i < 1200, `walked to r ${r}, f ${f} (stuck at ${local().r.toFixed(2)}, ${local().f.toFixed(2)}, ${(st.groundY - lake).toFixed(2)})`);
    }
    assert.ok(Math.abs(lowest - COLUMBUS_DECKS.lower) < 0.03 && Math.abs(highest - COLUMBUS_DECKS.upper) < 0.03, `both decks walked (${lowest.toFixed(2)} to ${highest.toFixed(2)} m)`);
    assert.ok(off < 0.35, `never off her decks (${off.toFixed(2)} m)`);
    assert.ok(!ride.thing.actions.on.some((a) => a.id === 'sit'), 'no seat to go back to on open decks');
    // the captain at the wheel, his hands on it; asked for it he stands aside, and the visitor has it
    const man = () => s.captains()[0];
    assert.ok(man().station && !man().hidden, 'the captain has the wheel');
    const behind = W.toRoom({ e: b.pose.e, n: b.pose.n, heading: b.pose.bearing }, man().e, man().n);
    assert.ok(Math.abs(behind.r - COLUMBUS_WHEEL.z) < 0.05 && COLUMBUS_WHEEL.x - behind.f > 0.3 && COLUMBUS_WHEEL.x - behind.f < 0.5, 'square behind the wheel');
    assert.ok(until(() => b.mode === 'circuit' && !b.stop && b.s > s.path.total * 0.3 && b.s < s.path.total * 0.6, 12000, 0.2), 'out on the lake');
    s.observe(st.e, st.n);
    assert.equal(s.thing.state, 'riding');
    assert.ok(acts.act(s.thing, 'pilot').ok);
    tick(); until(() => pilot.craft && !pilot.stepping, 100);
    assert.equal(ride.aboard, null); assert.ok(pilot.craft, 'at the wheel');
    let p = local();
    assert.ok(Math.abs(p.f - 31) < 0.05 && Math.abs(p.r - 4) < 0.05, 'standing at it');
    for (let i = 0; i < 20; i++) tick();
    assert.ok(!man().station && Math.hypot(man().e - st.e, man().n - st.n) > 0.9 && !man().hidden, 'the captain stands aside, still aboard');
    const b0 = b.pose.bearing;
    for (let i = 0; i < 200; i++) tick(0.1, { forward: 1, strafe: 1 });
    assert.ok(Math.abs(((b.pose.bearing - b0 + 540) % 360) - 180) > 8 && b.v > 1, 'she answers the wheel');
    // handed back: on their feet beside the wheel, a passenger; she goes back to her trip with them
    assert.ok(acts.act(s.thing, 'handback').ok, `handed back: ${heard.at(-1)}`);
    for (let i = 0; i < 15; i++) tick();
    assert.ok(ride.aboard && !pilot.craft, 'a passenger again');
    p = local();
    assert.ok(Math.hypot(p.f - 31, p.r - 4) < 1.2 && Math.abs(st.groundY - lake - COLUMBUS_DECKS.upper) < 0.05, `beside the wheel (${p.r.toFixed(1)}, ${p.f.toFixed(1)})`);
    assert.ok(until(() => !!man().station, 100), 'the captain takes the wheel again');
    for (let i = 0; i < 40; i++) tick(0.1, { forward: 1, strafe: 0, bearing: (b.pose.bearing + 180) % 360 });
    assert.ok(local().f < 29, 'and walk away from it');
    // home: off by the gangway onto the pier
    assert.equal(ride.stopInfo.button, 'Get off at next stop');
    assert.ok(acts.act(ride.thing, 'alight').ok);
    fades = fadeAt = 0;
    assert.ok(until(() => !ride.aboard, 12000, 0.2), 'she comes home');
    assert.ok(F.out > 0.98, 'her gangways out before anybody goes down them');
    let steps = 0;
    for (let i = 0; i < 80 && ride.stepping; i++) { tick(); if (Math.abs(local().f + 13.18) < 0.4) steps++; }
    tick();
    if (!quiet) assert.ok(steps > 20 && fades === 1, `down the gangway (${steps} steps, ${fades} fade)`);
    assert.ok(Math.hypot(st.e - stop.e, st.n - stop.n) < 0.05 && Math.abs(st.groundY - stop.y) < 0.05, 'on the pier');
    assert.ok(until(() => F.out < 0.01, 4000, 0.2) && b.v < 0.1, 'and the gangways are in before she moves off');
    if (!quiet) assert.ok(leap < 14, `no leap of the eye (${leap.toFixed(1)} m/s)`);
    transit.update(0.1);
  }
  helms.push(`her decks: ${up} and ${low} places of ${cell} m walked, ${rough} on a tread`);
}
const lapText = [...laps].map(([id, r]) => `${id} ${r.laps}`).join(', ');
console.log(`1893 lake craft: ${lines.join('; ')}; an hour: rounds ${lapText}, never within ${closest.toFixed(0)} m of each other;`,
  `rides: ${rides.join(', ')}; at the helm: ${helms.join(', ')}.`);
city.dispose();
