#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * test_fair_rail_runs_1893.mjs — T-4414: the 1893 trains and the Moving Sidewalk run.
 *
 * Kevin, 2026-12-18: "Nothing moves ... The Alley L and the Intramural railway both ran that day,
 * but their cars are parked and empty." For each line, over a stretch of fair time: the service
 * runs (trains move and call at their stops), a visitor boards at a stop, rides and gets off at a
 * later one (on the sidewalk, at an opening in its rail), the controls are offered where a crew drives, and no
 * train passes through another, nor through the end of its track.
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const js = (f) => import(new URL('../renderers/web/js/' + f, import.meta.url).href);
const THREE = await import('three');
const { fairRail } = await js('fair-rail-1893.js');
const { fairTransit1933 } = await js('fair-transit-1933.js');
const pierMod = await js('landing-pier-1893.js');
const { movingSidewalkRun, FAST_M_S, SLOW_M_S } = await js('moving-sidewalk-1893.js');
const doc = JSON.parse(await readFile(new URL('../data/context/1893.json', import.meta.url)));
const flat = () => 0;
const said = [];

/** Kevin, 2026-12-25: the visitor's seat stands by their car's own floor, which goes with it, and they can walk it. */
const { nearestFloor, toRoom, stepAboard } = await js('ride-walk.js');
const walkable = {};
function floorCheck(ft, car, s) {
  const room = ft.room(car.id);
  if (!room) return;
  const at = toRoom(room, s.e, s.n), on = nearestFloor(room, at.r, at.f);
  assert.ok(on.d < 0.8, `${car.word}: its seat is ${on.d.toFixed(2)} m from its floor ${JSON.stringify(at)}`);
  assert.ok(Math.abs(room.y - s.y) < 0.35, `${car.word}: the floor is at the feet`);
  let far = 0;
  for (const [dr, df] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { let p = on; for (let k = 0; k < 300; k++) p = stepAboard(room, p.r, p.f, dr * 0.05, df * 0.05); far = Math.max(far, Math.hypot(p.r - on.r, p.f - on.f)); }
  walkable[car.word] = +far.toFixed(1);
}

/** Board at `stop`, ride on until the ride offers a stop again (or `seconds` pass), get off. */
function ride(ft, service, stop, seconds = 900) {
  const offer = ft.boardable(stop.e, stop.n, 12, stop.y).find((o) => o.station.stop.id === stop.id);
  assert.ok(offer, `the stop ${stop.id} offers a ride`);
  const car = ft.prepare(offer);
  assert.ok(car, `a car comes to ${stop.id}`);
  assert.ok(Math.hypot(car.e - stop.e, car.n - stop.n) < 9, `${stop.id}: the place aboard is beside the stop`);
  ft.hold(car.id, false);
  const first = ft.seat(car.id);
  let moved = 0, last = first, alighted = null;
  for (let t = 0; t < seconds; t++) {
    ft.update(1);
    const s = ft.seat(car.id);
    if (!s || s.end) break;
    if (t % 20 === 0) floorCheck(ft, car, s);
    moved = Math.max(moved, Math.hypot(s.e - first.e, s.n - first.n));
    last = s;
    if (moved > 30 && s.stop) { alighted = s.stop; break; }
  }
  ft.release(car.id);
  return { car, moved, last, alighted };
}

// ---- the Intramural: eight trains round the loop, a block apart ----
{
  const rail = fairRail(doc, flat, 'full', null);
  const run = rail.electric.run, line = run.line;
  const ft = fairTransit1933([run.service], () => false, { year: '1893' });
  const calls = line.trains.map(() => new Set());
  const start = line.trains.map((t) => t.u);
  let closest = Infinity;
  for (let t = 0; t < 1800; t++) {
    ft.update(1);
    for (const tr of line.trains) if (tr.at) calls[tr.i].add(tr.at.id);
    const us = line.trains.map((tr) => tr.u).sort((a, b) => a - b);
    for (let k = 0; k < us.length; k++) {
      const gap = ((us[(k + 1) % us.length] - us[k]) % line.length + line.length) % line.length;
      closest = Math.min(closest, gap);
    }
  }
  assert.ok(closest > line.train, `Intramural trains keep apart: closest head-to-head ${closest.toFixed(1)} m > a train's ${line.train} m`);
  for (const tr of line.trains) assert.ok(calls[tr.i].size >= 6, `Intramural train ${tr.i} called at ${calls[tr.i].size} stops in 30 minutes`);
  const stop = run.service.stops.find((s) => s.id.includes('62nd Street:south'));
  const r = ride(ft, run.service, stop);
  assert.ok(r.alighted && r.alighted.id !== stop.id, 'ride the Intramural from 62nd Street and get off at the next station');
  const car = ft.prepare(ft.boardable(stop.e, stop.n, 12, stop.y)[0]);
  assert.equal(ft.controls(car.id)?.label, 'Take the controller', 'the motorman offers his controller');
  ft.release(car.id);
  said.push(`Intramural ${line.trains.length} trains, closest ${closest.toFixed(0)} m apart, ${r.alighted.name.split(' · ')[0]} reached`);
}

// ---- the Intramural's riders step off and on at the stations (Kevin 2026-12-18, "Go for it") ----
{
  const rail = fairRail(doc, flat, 'full', null);
  const run = rail.electric.run, line = run.line, ex = run.exchange;
  // everywhere in view: nobody comes up from the fair or goes down into it (see the next block)
  ex.watch(() => true);
  const { GATE_HALF } = await js('intramural-train-1893.js');
  const tally = () => ex.census().map((p) => p.who).sort((a, b) => a - b).join(',');
  const before = tally(), people = ex.census().length;
  // the visitor's own bay is left as it is, whoever gets on and off elsewhere
  const visitorBay = () => run.seats.map((list) => list.filter((s) => s.door === run.visitorDoor).map((s) => s.who).join(',')).join(';');
  const bay0 = visitorBay();
  const seen = new Set();
  let offs = 0, ons = 0, longest = 0, through = 0, shut = 0, rolledOpen = 0, bumped = 0, crowded = 0;
  const standing = line.trains.map(() => 0);
  const kneesOf = (s) => [Math.min(s.z, s.z + s.face * 0.6), Math.max(s.z, s.z + s.face * 0.6)];
  for (let k = 0; k < 9000; k++) {
    run.service.update(0.1);
    for (const t of line.trains) {
      standing[t.i] = t.at && t.v === 0 ? standing[t.i] + 0.1 : 0;
      longest = Math.max(longest, standing[t.i]);
      if (t.v > 0 && ex.gateOf(t) > 0) rolledOpen++;
    }
    const live = ex.walkers.filter((w) => w.phase === 'walk' || w.phase === 'turn');
    for (const w of ex.walkers) if (!seen.has(w)) { seen.add(w); if (w.kind === 'off') offs++; else ons++; }
    for (const w of live) {
      const p = ex.where(w), door = run.doors[w.bay.d];
      // through the gate: only while it stands open, and inside its opening
      if (p.x > 1.1 && p.x < 1.5) {
        if (ex.gateOf(w.t) < 1) shut++;
        if (Math.abs(p.z - door.z) > GATE_HALF - 0.2) shut++;
      }
      // never through a seated rider (the seat and the knees in front of it)
      for (const s of run.seats[w.t.i]) {
        if (s.who < 0 || s.c !== w.c || s === w.seat) continue;
        const [lo, hi] = kneesOf(s);
        const dz = p.z < lo ? lo - p.z : p.z > hi ? p.z - hi : 0;
        if (Math.hypot(Math.max(0, Math.abs(p.x - s.x) - 0.2), dz) < 0.18) through++;
      }
      // nor through anyone waiting on the platform, nor another walker
      const stop = run.spots[ex.state[w.t.i].k];
      for (const list of stop ?? []) for (const q of list ?? []) {
        if (q.who < 0 || q === w.spot) continue;
        const d = run.doors[stop.indexOf(list)];
        if (d.c === w.c && Math.hypot(q.x - p.x, q.z - p.z) < 0.42) bumped++;
      }
      for (const o of live) if (o !== w && o.t === w.t && o.c === w.c && Math.hypot(ex.where(o).x - p.x, ex.where(o).z - p.z) < 0.42) crowded++;
    }
  }
  assert.equal(tally(), before, `nobody made or taken away: the same ${people} people, seated, waiting or stepping`);
  assert.ok(offs > 100 && ons > 100, `riders step off (${offs}) and on (${ons}) in 15 minutes`);
  assert.equal(shut, 0, 'nobody walks through a shut gate or its frame');
  assert.equal(through, 0, 'nobody squeezes past a seated rider');
  assert.equal(bumped, 0, 'nobody walks through someone waiting on the platform');
  assert.equal(crowded, 0, 'nobody walks through another rider');
  assert.equal(rolledOpen, 0, 'no train moves with its gates open');
  assert.ok(longest < 45, `a train stands at most ${longest.toFixed(0)} s while riders change`);
  assert.equal(visitorBay(), bay0, 'the bay of the visitor’s own bench keeps its riders');
  // "Wait and board" settles every exchange first: nobody is left mid-step
  ex.update(0.1);
  run.service.waitFor(run.service.stops[3].id);
  assert.equal(ex.walkers.length, 0, 'a wait for a train leaves nobody half way through a gate');
  assert.equal(tally(), before, 'and still nobody made or taken away');
  said.push(`Intramural riders ${offs} off, ${ons} on, ${people} people kept`);
}

// ---- the Intramural's riders go down the station stairs into the fair, and visitors come up ----
{
  const rail = fairRail(doc, flat, 'full', null);
  const run = rail.electric.run, ex = run.exchange, stops = run.line.stops;
  const withWay = ex.ways.filter(Boolean).length;
  assert.equal(withWay, stops.length, `every platform has its way down (${withWay} of ${stops.length} stops)`);
  // the north half's stair feet in view, the south half's not
  const watched = (p) => p.n > -11300;
  ex.watch(watched);
  let lane = 0, bumped = 0;
  for (let i = 0; i < 9000; i++) {
    run.service.update(0.2);
    if (i % 5) continue;
    for (const g of ex.goers) {
      if (g.phase !== 'walk' || (g.kind === 'leave' ? g.seg >= g.path.length - 4 : g.seg < 3)) continue;
      // along the platform's middle, clear of those waiting at the gates
      const p = ex.goerAt(g);
      (run.spots[g.k] ?? []).forEach((list, d) => list?.forEach((q) => {
        if (q.who < 0 || q === g.spot) return;
        const w = ex.spotWorld(g.k, d, q);
        if (Math.hypot(w.e - p.e, w.n - p.n) < 0.42) bumped++;
      }));
      lane++;
    }
  }
  const north = ex.counts.at.reduce((a, c, k) => (watched(stops[k]) ? a + c.released + c.arrived : a), 0);
  const south = ex.counts.at.reduce((a, c, k) => (!watched(stops[k]) ? a + c.released + c.arrived : a), 0);
  assert.equal(north, 0, 'nobody comes up or goes at a stair foot in view');
  assert.ok(ex.counts.released > 50 && ex.counts.arrived > 50, `riders go down into the fair (${ex.counts.released}) and visitors come up (${ex.counts.arrived}) where no one is looking`);
  assert.ok(south > 0 && lane > 0);
  assert.equal(bumped, 0, 'those going to and from the stairs never walk through anyone waiting');
  const fill = run.seats.flat(), full = fill.filter((s) => s.who >= 0).length / fill.length;
  assert.ok(full > 0.4 && full < 0.72, `the trains stay about two-thirds full (${(full * 100).toFixed(0)}%)`);
  said.push(`Intramural ${ex.counts.released} down the stairs, ${ex.counts.arrived} up, ${withWay} stairs, seats ${(full * 100).toFixed(0)}% full`);
}

// ---- the Alley L: one train a track, in to the buffer and out again ----
{
  const rail = fairRail(doc, flat, 'full', null);
  const alley = rail.alley;
  const ft = fairTransit1933([alley.service], () => false, { year: '1893' });
  const reached = alley.lines.map(() => false), out = alley.lines.map(() => false);
  for (let t = 0; t < 2400; t++) {
    ft.update(1);
    alley.lines.forEach((l, i) => {
      const tr = l.trains[0];
      assert.ok(tr.gone || tr.s <= l.length - 0.5 + 1e-6, `Alley L ${i} never passes its buffer`);
      if (tr.at?.end) reached[i] = true;
      if (reached[i] && tr.gone) out[i] = true;
    });
  }
  assert.deepEqual(reached, [true, true], 'both Alley L trains reach the Annex terminal');
  assert.deepEqual(out, [true, true], 'and back out of the scene');
  const stop = alley.service.stops[0];
  const r = ride(ft, alley.service, stop, 1200);
  assert.ok(r.moved > 100, `ride the Alley L out from the terminal (${r.moved.toFixed(0)} m)`);
  // the throttle: from a stand at the buffer, backing out, then handed back
  const car = ft.prepare(ft.boardable(stop.e, stop.n, 12, stop.y)[0]);
  ft.hold(car.id, false);
  assert.equal(ft.controls(car.id)?.label, 'Take the throttle');
  assert.ok(ft.take(car.id), 'the engineer hands over the throttle');
  const tr = alley.lines[0].trains[0], s0 = tr.s;
  for (let t = 0; t < 30; t++) { ft.drive(car.id, { throttle: -1 }, 1); ft.update(1); }
  assert.ok(tr.s < s0 - 20, 'the visitor backs the train out');
  for (let t = 0; t < 60; t++) { ft.drive(car.id, { throttle: 1 }, 1); ft.update(1); }
  assert.ok(tr.s <= alley.lines[0].length - 0.5, 'driven, it still stops short of the buffer');
  ft.give(car.id); ft.release(car.id);
  said.push(`Alley L 2 trains in and out, ridden ${r.moved.toFixed(0)} m`);
}

// ---- the Alley L's riders step off and on at the Annex terminal ----
{
  const rail = fairRail(doc, flat, 'full', null);
  const alley = rail.alley, { ALLEY_TRAIN } = await js('alley-run-1893.js');
  const half = ALLEY_TRAIN.coach_width_m / 2, cabin = ALLEY_TRAIN.coach_length_m / 2 - 1.02;
  alley.exchanges.forEach((x) => x.watch(() => true)); // all in view: nobody comes or goes
  const tally = () => alley.exchanges.map((x) => x.census().map((p) => p.who).sort((a, b) => a - b).join(',')).join('|');
  const before = tally();
  const seen = new Set();
  let offs = 0, ons = 0, walls = 0, through = 0, rolledOff = 0, bumped = 0;
  for (let k = 0; k < 24000; k++) {
    alley.service.update(0.1);
    alley.exchanges.forEach((ex, i) => {
      const t = alley.lines[i].trains[0];
      if (t.v > 0 && ex.walkers.some((w) => w.phase !== 'turn' || w.kind === 'on')) rolledOff++;
      for (const w of ex.walkers) {
        if (!seen.has(w)) { seen.add(w); if (w.kind === 'off') offs++; else ons++; }
        if (w.phase !== 'walk') continue;
        const p = ex.where(w), door = alley.doors[w.bay.d];
        // through the coach's side only over its end platform; inside, never through a wall
        if (Math.abs(p.x) > half - 0.25 && Math.abs(p.x) < half + 0.25 && Math.abs(p.z) < cabin) walls++;
        if (Math.abs(p.z) > cabin + 0.1 && Math.abs(p.z) < cabin + 0.95 && Math.abs(p.x) < 0.44 && Math.abs(p.z - door.z) > 1.2) walls++;
        for (const q of ex.spotsAt?.(0, w.bay.d) ?? []) if (q.who >= 0 && q !== w.spot && Math.hypot(q.x - p.x, q.z - p.z) < 0.42) bumped++;
        for (const s of alley.seats[i]) {
          if (s.who < 0 || s.c !== w.c || s === w.seat) continue;
          // the seated body: the seat's back edge to the knees, toward the engine (-z)
          const dz = p.z > s.z ? p.z - s.z : p.z < s.z - 0.6 ? s.z - 0.6 - p.z : 0;
          if (Math.hypot(Math.max(0, Math.abs(p.x - s.x) - 0.2), dz) < 0.18) through++;
        }
      }
    });
  }
  assert.equal(tally(), before, 'Alley L: nobody made or taken away');
  assert.ok(offs > 20 && ons > 20, `Alley L riders step off (${offs}) and on (${ons})`);
  assert.equal(walls, 0, 'Alley L riders leave by the end doors and platforms, never through a wall');
  assert.equal(through, 0, 'Alley L riders never squeeze past a seated rider');
  assert.equal(rolledOff, 0, 'no Alley L train moves while riders are getting off or on');
  assert.equal(bumped, 0, 'Alley L riders never walk through someone waiting on the platform');
  said.push(`Alley L riders ${offs} off, ${ons} on`);
}

// ---- the Alley L's riders go on across the concourse, and people come from it to ride ----
{
  const alley = fairRail(doc, flat, 'full', null).alley;
  assert.ok(alley.exchanges.every((x) => x.ways[0]), 'both Annex platforms lead to the concourse');
  for (let k = 0; k < 12000; k++) alley.service.update(0.2);
  const went = alley.exchanges.reduce((a, x) => a + x.counts.released, 0), came = alley.exchanges.reduce((a, x) => a + x.counts.arrived, 0);
  assert.ok(went > 10 && came > 10, `Alley L riders go off across the concourse (${went}) and people come to ride (${came})`);
  said.push(`Alley L ${went} off to the concourse, ${came} from it`);
}

// ---- the Illinois Central into the Terminal Station: eight tracks, never meeting ----
{
  const rail = fairRail(doc, flat, 'full', null, [], { icRunning: true });
  const ic = rail.terminal;
  const ft = fairTransit1933([ic.service], () => false, { year: '1893' });
  assert.equal(ic.lines.length, 8);
  const stood = ic.lines.map(() => false);
  let closest = Infinity;
  for (let t = 0; t < 3000; t++) {
    ft.update(1);
    const shown = ic.frames.map((f, i) => (ic.lines[i].trains[0].gone ? null : f.map((m) => [m.elements[12], m.elements[14]])));
    for (let i = 0; i < shown.length; i++) {
      if (ic.lines[i].trains[0].at?.end) stood[i] = true;
      for (let j = i + 1; j < shown.length; j++) if (shown[i] && shown[j])
        for (const p of shown[i]) for (const q of shown[j]) closest = Math.min(closest, Math.hypot(p[0] - q[0], p[1] - q[1]));
    }
  }
  assert.ok(stood.every(Boolean), 'every IC train comes in to its stop block');
  assert.ok(closest > 4, `no IC train passes through another (closest cars ${closest.toFixed(1)} m apart)`);
  const stop = ic.service.stops[3];
  const r = ride(ft, ic.service, stop, 1500);
  assert.ok(r.moved > 100, `ride an IC train out of the station (${r.moved.toFixed(0)} m)`);
  // Kevin, 2026-12-25: walking in from the platform, the coach has an inside; it is not drawn from anywhere else
  {
    const car = ft.prepare(ft.boardable(stop.e, stop.n, 12, stop.y)[0]);
    ic.service.riding(car.id, true); await ic.service.furnish();
    const room = ft.room(car.id), h = room.heading * Math.PI / 180;
    const cam = (f) => ({ position: { x: room.e + Math.sin(h) * f, y: room.y + 1.6, z: -(room.n + Math.cos(h) * f), isVector3: true } });
    const look = (f) => { const c = new THREE.PerspectiveCamera(); const p = cam(f).position; c.position.set(p.x, p.y, p.z); c.updateMatrixWorld(); ic.watch(c); return !!ic.inside(); };
    assert.equal(look(7.75), false, 'on the end platform the coach is seen from outside');
    assert.equal(look(3), true, 'in the aisle, from inside');
    assert.equal(look(20), false);
    ic.service.riding(car.id, false); ft.release(car.id);
  }
  const none = fairRail(doc, flat, 'light', null, [], { icRunning: false }).terminal;
  assert.equal(none.service.stops.length, 0, 'before 3 July no IC train runs into the station');
  said.push(`IC 8 trains, closest cars ${closest.toFixed(1)} m apart`);
}

// ---- the IC passengers step down out of the coaches and up again at the stand ----
{
  const rail = fairRail(doc, flat, 'full', null, [], { icRunning: true });
  const ic = rail.terminal;
  ic.exchanges.forEach((x) => x.watch(() => true)); // all in view: nobody comes or goes
  const tally = () => ic.exchanges.map((x) => x.census().map((p) => p.who).sort((a, b) => a - b).join(',')).join('|');
  const before = tally();
  const seen = new Set();
  let offs = 0, ons = 0, walls = 0, rolledOff = 0, bumped = 0, shown = 0;
  for (let k = 0; k < 12000; k++) {
    ic.service.update(0.25);
    ic.exchanges.forEach((ex, i) => {
      const t = ic.lines[i].trains[0];
      for (const w of ex.walkers) {
        if (!seen.has(w)) { seen.add(w); if (w.kind === 'off') offs++; else ons++; }
        if (t.v > 0 && (w.phase !== 'turn' || w.kind === 'on')) rolledOff++;
        if (w.phase !== 'walk') continue;
        const p = ex.where(w);
        // out of the body only by the end door, off the end platform only at its side
        if (Math.abs(p.z) < 7.45 - 0.05 && Math.abs(p.x) > 1.2 && Math.abs(p.x) < 1.6) walls++;
        if (Math.abs(p.z) > 7.45 && Math.abs(p.z) < 8.15 && Math.abs(p.x) > 0.3 && Math.abs(p.x) < 1.3 && Math.abs(Math.abs(p.z) - 7.8) > 0.05) walls++;
        for (const q of ex.spotsAt(0, w.bay.d)) if (q.who >= 0 && q !== w.spot && Math.hypot(q.x - p.x, q.z - p.z) < 0.42) bumped++;
      }
      shown += ex.walking().length;
    });
  }
  assert.equal(tally(), before, 'IC: nobody made or taken away');
  assert.ok(offs > 20 && ons > 20, `IC passengers step down (${offs}) and up (${ons})`);
  assert.equal(walls, 0, 'IC passengers go by the end doors and down the platform steps, never through a wall');
  assert.equal(rolledOff, 0, 'no IC train moves while passengers are getting off or on');
  assert.equal(bumped, 0, 'IC passengers never walk through someone waiting on the platform');
  assert.ok(shown > 0, 'those stepping are drawn');
  said.push(`IC passengers ${offs} down, ${ons} up`);
}

// ---- the IC passengers go on along the platform to the perron, and others come from it ----
{
  const ic = fairRail(doc, flat, 'full', null, [], { icRunning: true }).terminal;
  const ways = ic.exchanges.filter((x) => x.ways[0]).length;
  assert.ok(ways >= 6, `the platforms lead to the perron (${ways} of ${ic.exchanges.length})`);
  for (let k = 0; k < 8000; k++) ic.service.update(0.25);
  const went = ic.exchanges.reduce((a, x) => a + x.counts.released, 0), came = ic.exchanges.reduce((a, x) => a + x.counts.arrived, 0);
  assert.ok(went > 20 && came > 20, `IC passengers go off to the perron (${went}) and others come to ride (${came})`);
  said.push(`IC ${ways} platforms to the perron, ${went} off, ${came} on`);
}

// ---- the Moving Sidewalk (T-4407): onto the slow strip, across to a bench, sit, ride, back, off ----
{
  const { createTransitRide } = await js('transit-ride.js');
  const { createInteractions } = await js('interact.js');
  const { createWalker } = await js('walker.js');
  const { WALK } = await js('travel-settings.js');
  const { createPack, ITEMS } = await js('pack-items.js');
  const { onView } = await js('fair-calendar-1893.js');
  const landing = pierMod.createLandingPier('full', null);
  const make = (running) => movingSidewalkRun({ loop: landing.sidewalk, frame: pierMod.SIDEWALK, bench: pierMod.sidewalkBench,
    slat: pierMod.sidewalkSlat, post: pierMod.sidewalkPost, material: landing.sidewalk.material, running });
  const run = make(true);
  assert.ok(Math.abs(FAST_M_S - 2 * SLOW_M_S) < 1e-9 && Math.abs(FAST_M_S - 2.682) < 0.001, 'three and six miles an hour');
  // openings stand clear of the shed's posts, on both runs, and no farther apart than a short walk
  assert.ok(run.service.openings.length > 50, `openings in the queue rail (${run.service.openings.length})`);
  const terrain = { surfaceHeight: () => -3, walkHeight: () => -3, isWater: () => true };
  const inside = (e, n, pts) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [ei, ni] = pts[i], [ej, nj] = pts[j]; if ((ni > n) !== (nj > n) && e < (ej - ei) * (n - ni) / (nj - ni) + ei) c = !c; } return c; };
  for (const o of run.service.openings) {
    assert.ok(landing.decks.some((d) => inside(o.e, o.n, d.pts)), o.id + ' is on the pier deck');
    assert.ok(!landing.footprints.some((f) => inside(o.e, o.n, f.pts)), o.id + ' is clear');
  }
  for (const quiet of [false, true]) {
    let clock = 0;
    const store = new Map(), pack = createPack({ storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }, day: () => '2026-12-26' });
    assert.ok(pack.arrive('1893').includes('fare-1893'), 'five cents handed over on arrival');
    let boardings = 0, paid = 0;
    const ft = fairTransit1933([run.service], () => quiet, { year: '1893' });
    const camera = new THREE.PerspectiveCamera(), walker = createWalker({ camera, terrain, decks: landing.decks });
    walker.setContextFootprints(() => landing.footprints);
    const lines = [];
    const ride = createTransitRide({ sources: [ft], now: () => clock, reducedMotion: () => quiet, say: (x) => lines.push(x),
      groundAt: () => -3, standable: (e, n) => landing.decks.some((d) => inside(e, n, d.pts)),
      // main.js onBoard
      onBoard: (on, r) => { if (!on) return; boardings++; if (r.word === 'moving sidewalk' && pack.has('fare-1893') && pack.drop('fare-1893')) paid++; } });
    const acts = createInteractions(); acts.add(ride.thing);
    const st = walker.state;
    let jump = 0, last = null;
    const tick = (dt = 0.1, intent = null) => {
      clock += dt; ft.update(dt); ride.aim(st.e, st.n, { groundY: st.groundY }); acts.update(dt);
      if (intent) ride.steer(intent, dt, intent.bearing);
      ride.hold(walker, WALK);
      if (last && !quiet) jump = Math.max(jump, Math.hypot(st.e - last[0], st.n - last[1]) / dt);
      last = [st.e, st.n];
    };
    const id = () => ride.aboard?.id;
    const lateral = () => { const s = ft.seat(id()), room = ft.room(id()); return -toRoom(room, st.e, st.n).r; };
    const speed = (sec = 2) => { const p = [st.e, st.n]; for (let i = 0; i < sec * 10; i++) tick(); return Math.hypot(st.e - p[0], st.n - p[1]) / sec; };
    const doing = (label) => { const a = ride.thing.actions.on.find((x) => x.label === label); assert.ok(a, `${label} is offered (${ride.thing.actions.on.map((x) => x.label)})`); const r = acts.act(ride.thing, a.id); assert.ok(r.ok, label + ': ' + JSON.stringify(r)); for (let i = 0; i < 50 && (i < 2 || ride.stepping); i++) tick(); };
    // walk up to an opening half way along the pier, the length of the lake from either named stop
    const mid = run.service.openings.filter((o) => Math.hypot(o.e - run.stops[0].e, o.n - run.stops[0].n) > 200)[0];
    walker.teleport({ local_e: mid.e, local_n: mid.n, yaw_deg: mid.yaw_deg });
    last = null; tick();
    assert.equal(ride.thing.actions.off[0].label, 'Board the moving sidewalk');
    assert.ok(acts.act(ride.thing, 'board').ok);
    for (let i = 0; i < 60 && (i < 2 || ride.stepping); i++) tick();
    for (let i = 0; i < 10; i++) tick();
    assert.equal(ride.aboard.seated, false, 'standing on the slow platform first');
    assert.ok(Math.abs(lateral() - 0.99) < 0.05, 'on the outer strip');
    let v = speed();
    assert.ok(Math.abs(v - SLOW_M_S) < 0.02, `three miles an hour (${v.toFixed(2)} m/s)`);
    // across to the fast one, by the row, and sit
    doing('Step across to a bench');
    assert.equal(ride.aboard.seated, true, 'seated on a bench');
    v = speed();
    assert.ok(Math.abs(v - FAST_M_S) < 0.02, `six miles an hour (${v.toFixed(2)} m/s)`);
    floorCheck(ft, { id: id(), word: 'moving sidewalk' }, ft.seat(id()));
    const kept = (() => { const s = ft.seat(id()), at = new THREE.Vector3(s.e, s.y + 0.6, -s.n), m = new THREE.Vector3(); return Math.min(...run.riders().map((r) => m.setFromMatrixPosition(r.m).distanceTo(at))); })();
    assert.ok(kept > 0.4, `nobody already sits there (${kept.toFixed(2)} m)`);
    // back to the slow one by the row, and over to the benches again on foot
    for (let i = 0; i < 20; i++) tick();
    doing('Step back to the slow platform');
    assert.equal(ride.aboard.seated, false);
    v = speed(); assert.ok(Math.abs(v - SLOW_M_S) < 0.02, 'slow again');
    const facing = (deg) => ({ forward: 1, strafe: 0, sprint: false, bearing: (ft.room(id()).heading + deg) % 360 });
    for (let i = 0; i < 60; i++) tick(0.1, facing(0));             // a stroll along the slow strip: its floor comes along
    assert.ok(ride.walking && Math.abs(lateral() - 0.99) < 0.1);
    const kindOf = () => (Math.abs(ft.seat(id()).seated ? 1 : 0));
    for (let i = 0; i < 30 && !kindOf(); i++) tick(0.1, facing(90));
    assert.equal(kindOf(), 1, 'walked over the joint onto the fast platform');
    for (let i = 0; i < 15; i++) tick(0.1, facing(90));
    assert.ok(lateral() < 0.24, 'and in before a bench');
    for (let i = 0; i < 40 && kindOf(); i++) tick(0.1, facing(270));
    assert.equal(kindOf(), 0, 'and back over it');
    for (let i = 0; i < 10; i++) tick();
    doing('Step across to a bench');
    for (let i = 0; i < 20; i++) tick();
    assert.equal(boardings, 1, 'crossing between the strips is the one boarding');
    assert.equal(paid, 1, 'five cents, once');
    assert.ok(!pack.has('fare-1893'));
    // ask to get off from the bench: to the slow strip, along to the next opening, off onto the deck
    doing('Get off at next stop');
    let waited = 0;
    for (; waited < 400 && ride.aboard; waited++) tick();
    for (let i = 0; i < 80 && ride.stepping; i++) tick();
    tick();
    assert.equal(ride.aboard, null, 'off again');
    assert.ok(waited < 160, `at the next opening (${(waited / 10).toFixed(1)} s)`);
    const at = Math.min(...run.service.openings.map((o) => Math.hypot(o.e - st.e, o.n - st.n)));
    assert.ok(at < 0.05 && Math.abs(st.groundY - pierMod.SIDEWALK.level) < 0.05, `on the deck by an opening (${at.toFixed(2)} m, ${st.groundY})`);
    if (!quiet) assert.ok(jump < 8, `no jump of the eye (${jump.toFixed(1)} m/s at most)`);
    // a second trip is a second boarding, and with no five cents left nothing more is taken
    ride.aim(st.e, st.n, { groundY: st.groundY });
    assert.ok(acts.act(ride.thing, 'board').ok);
    for (let i = 0; i < 60 && (i < 2 || ride.stepping); i++) tick();
    assert.equal(boardings, 2); assert.equal(paid, 1);
    // off now, between openings: onto the deck beside, never into the shed
    for (let i = 0; i < 40; i++) tick();
    assert.ok(acts.act(ride.thing, 'off-now').ok);
    for (let i = 0; i < 80 && (i < 2 || ride.stepping); i++) tick();
    tick();
    assert.ok(!landing.footprints.some((f) => inside(st.e, st.n, f.pts)) && Math.abs(st.groundY - pierMod.SIDEWALK.level) < 0.05, 'off now, clear of the shed');
  }
  assert.ok(run.riders().length > 100, 'riders sit on the benches');
  assert.equal(ITEMS['fare-1893'].spent, 'moving-sidewalk');
  // before it ran: still, empty, refused, nothing charged
  assert.ok(!onView('moving_sidewalk_runs', '1893-07-02') && onView('moving_sidewalk_runs', '1893-07-03') && onView('moving_sidewalk_runs', '1893-07-08'));
  const idle = make(false), ft = fairTransit1933([idle.service], () => false, { year: '1893' });
  const before = Array.from(idle.meshes[0].instanceMatrix.array);
  for (let i = 0; i < 20; i++) ft.update(1);
  assert.deepEqual(Array.from(idle.meshes[0].instanceMatrix.array), before, 'the benches stand still');
  assert.equal(idle.riders().length, 0, 'and empty');
  const stop = idle.stops[0], offer = ft.boardable(stop.e, stop.n, 6, stop.y)[0];
  let took = 0;
  const shut = createTransitRide({ sources: [ft], onBoard: () => took++ }), acts = createInteractions(); acts.add(shut.thing);
  shut.aim(stop.e, stop.n, { groundY: stop.y });
  assert.match(shut.thing.actions.off[0].refuse(), /until July/);
  assert.ok(!acts.act(shut.thing, 'board').ok && !shut.aboard && took === 0, 'nobody boards and nothing is charged');
  assert.equal(ft.prepare(offer), null);
  assert.match(ft.places[0].sub, /Not running/);
  said.push(`Moving Sidewalk ${run.path.length.toFixed(0)} m loop, ${run.service.openings.length} openings, slow ${SLOW_M_S.toFixed(2)} and fast ${FAST_M_S.toFixed(2)} m/s, one fare a boarding, closed before 3 July`);
}
// ---- downtown's cable trains: round their loops a block apart, boarded at the corners ----
{
  const { createDowntownTransit } = await js('downtown-transit-1893.js');
  const down = JSON.parse(await readFile(new URL('../data/context/1893_downtown.json', import.meta.url)));
  const streets = down.batches.filter((b) => /^downtown_(main_)?streets$|^south_crossings$/.test(b.id)).flatMap((b) => b.rows);
  const cable = createDowntownTransit(down.downtown_transit, flat, null, 'full', streets).cable;
  const ft = fairTransit1933([cable.service], () => false, { year: '1893' });
  let closest = Infinity;
  for (let t = 0; t < 1200; t++) {
    ft.update(1);
    for (const l of cable.lines) {
      const us = l.trains.map((tr) => tr.u).sort((a, b) => a - b);
      for (let k = 0; k < us.length; k++) closest = Math.min(closest, ((us[(k + 1) % us.length] - us[k]) % l.length + l.length) % l.length);
    }
  }
  assert.ok(closest > Math.max(...cable.lines.map((l) => l.train)), `cable trains keep apart (${closest.toFixed(0)} m)`);
  assert.ok(cable.service.stops.every((s) => /Street|Avenue|loop/.test(s.name)), 'every corner is named');
  const stop = cable.service.stops.find((s) => /Monroe Street · north/.test(s.name)) ?? cable.service.stops[3];
  const r = ride(ft, cable.service, stop, 600);
  assert.ok(r.alighted && r.alighted.id !== stop.id, 'ride a cable train to the next corner');
  said.push(`cable ${cable.lines.reduce((a, l) => a + l.trains.length, 0)} trains, ${stop.name.split(' · ')[1]} to ${r.alighted.name.split(' · ')[1]}`);
}

// ---- the cable cars' riders step down at the corners and up again ----
{
  const { createDowntownTransit } = await js('downtown-transit-1893.js');
  const down = JSON.parse(await readFile(new URL('../data/context/1893_downtown.json', import.meta.url)));
  const streets = down.batches.filter((b) => /^downtown_(main_)?streets$|^south_crossings$/.test(b.id)).flatMap((b) => b.rows);
  const cable = createDowntownTransit(down.downtown_transit, flat, null, 'full', streets).cable;
  cable.exchanges.forEach((x) => x.watch(() => true)); // all in view: nobody comes or goes (next block)
  const tally = () => cable.exchanges.map((x) => x.census().map((p) => p.who).sort((a, b) => a - b).join(',')).join('|');
  const before = tally();
  const POSTS = [1.28, 2.4, 3.48];
  const seen = new Set();
  let offs = 0, ons = 0, posts = 0, through = 0, rolledOff = 0, bumped = 0, ahead = 0;
  for (let k = 0; k < 9000; k++) {
    cable.service.update(0.2);
    cable.runs.forEach((r) => {
      const ex = r.exchange;
      for (const w of ex.walkers) {
        if (!seen.has(w)) { seen.add(w); if (w.kind === 'off') offs++; else ons++; }
        if (w.t.v > 0 && (w.phase !== 'turn' || w.kind === 'on')) rolledOff++;
        if (w.phase !== 'walk') continue;
        const p = ex.where(w);
        // out between the side posts, never through one
        if (Math.abs(p.x) > 0.95 && Math.abs(p.x) < 1.2 && POSTS.some((z) => Math.abs(Math.abs(p.z) - z) < 0.2)) posts++;
        // only ever out on the curb side
        if (p.x > 1.0) posts++;
        const k = r.stops.indexOf(w.t.at);
        for (const q of ex.spotsAt(k, w.bay.d)) if (q.who >= 0 && q !== w.spot && Math.hypot(q.x - p.x, q.z - p.z) < 0.42) bumped++;
        for (const s of r.seats[w.t.i]) {
          if (s.who < 0 || s.c !== w.c || s === w.seat) continue;
          // the seated body: from the hips to the knees, the way the rider faces
          const lo = Math.min(s.z, s.z + s.face * 0.55), hi = Math.max(s.z, s.z + s.face * 0.55);
          const dz = p.z > hi ? p.z - hi : p.z < lo ? lo - p.z : 0;
          if (Math.hypot(Math.max(0, Math.abs(p.x - s.x) - 0.2), dz) < 0.12) through++;
        }
      }
      // the train's own corner: nobody waits on the track
      for (const list of ex.spotsAt(0, 0)) if (list && Math.abs(list.x) < 1.6) ahead++;
    });
  }
  assert.equal(tally(), before, 'cable cars: nobody made or taken away');
  assert.ok(offs > 20 && ons > 20, `cable car riders step down (${offs}) and up (${ons})`);
  assert.equal(posts, 0, 'cable car riders step out between the side posts, on the curb side');
  assert.equal(through, 0, 'cable car riders never squeeze past a seated rider');
  assert.equal(rolledOff, 0, 'no cable train moves while riders are stepping down or up');
  assert.equal(bumped, 0, 'cable car riders never walk through someone waiting');
  assert.equal(ahead, 0, 'nobody waits on the track');
  said.push(`cable car riders ${offs} down, ${ons} up`);
}

// ---- the cable cars' riders go on along the sidewalk, and people come off it to ride ----
{
  const { createDowntownTransit } = await js('downtown-transit-1893.js');
  const down = JSON.parse(await readFile(new URL('../data/context/1893_downtown.json', import.meta.url)));
  const streets = down.batches.filter((b) => /^downtown_(main_)?streets$|^south_crossings$/.test(b.id)).flatMap((b) => b.rows);
  const cable = createDowntownTransit(down.downtown_transit, flat, null, 'full', streets).cable;
  const ways = cable.exchanges.reduce((a, x) => a + x.ways.filter(Boolean).length, 0);
  const all = cable.service.stops.length;
  assert.equal(ways, all, `every corner has a way to the sidewalk (${ways} of ${all})`);
  for (let i = 0; i < 6000; i++) cable.service.update(0.2);
  const went = cable.exchanges.reduce((a, x) => a + x.counts.released, 0), came = cable.exchanges.reduce((a, x) => a + x.counts.arrived, 0);
  assert.ok(went > 10 && came > 10, `cable car riders walk off along the sidewalk (${went}) and people come to ride (${came})`);
  // the sidewalk's places are on the walk: past the curb, short of the fronts
  for (const x of cable.exchanges) x.ways.forEach((w) => { if (w) for (const e of w.ends) assert.ok(Number.isFinite(e.e) && Math.abs(e.y - 0.085) < 1e-6); });
  said.push(`cable ${ways} corners to the sidewalk, ${went} off, ${came} on`);
}
// ---- the Cottage Grove cable cars run down the fair scene's west edge, past the Midway ----
{
  const { cottageGroveCable } = await js('cottage-cable-1893.js');
  const { EDGES_1893 } = await js('edges-1893-data.js');
  const cg = cottageGroveCable(doc, flat, null, 'full');
  assert.ok(cg?.cable, 'the fair scene draws Cottage Grove, and its cable cars run');
  const cable = cg.cable;
  assert.equal(cable.runs.length, 2, 'a track each way');
  assert.ok(cable.service.stops.every((s) => /Street|Midway/.test(s.name)), 'every Cottage Grove stop is named');
  // the gate's ticket booths stand in the drawn street: no car body passes through one
  const gate = EDGES_1893.gates.find((g) => g.id === 'gate_cottage_grove');
  const [ge, gn] = gate.at, [oe, on] = gate.o;
  const toGate = (e, n) => { const de = e - ge, dn = n - gn; return { x: de * on + dn * (-oe), y: -(de * (-oe)) + dn * on }; };
  const booths = Array.from({ length: gate.booths }, (_, b) => { const side = b % 2 ? 1 : -1, k = Math.floor(b / 2); return { x: side * (2.9 + 1.25 + k * 3.0), y: 3.2 / 2 + 1.7 }; });
  const inBooth = (e, n, pad) => { const q = toGate(e, n); return booths.some((b) => Math.abs(q.x - b.x) < 1.25 + pad && Math.abs(q.y - b.y) < 1.25 + pad); };
  let hits = 0;
  for (const r of cable.runs) for (let u = 0; u < r.L; u += 0.5) {
    const p = r.route.at(u);
    for (const d of [-1.32, 0, 1.32]) if (inBooth(p.e + p.fn * d, p.n - p.fe * d, 0.15)) hits++;
  }
  assert.equal(hits, 0, 'no cable car runs through the Cottage Grove gate\'s ticket booths');
  // the northbound cars' riders at the Midway walk round the booths and in at the gate
  const k = cable.runs[1].stops.findIndex((s) => /Midway/.test(s.name));
  const way = cable.runs[1].exchange.ways[k];
  assert.ok(way, 'the Midway stop has a way in at the gate');
  const pts = [way.head, ...way.via, way.foot, ...way.ends];
  for (let i = 1; i < pts.length; i++) for (let f = 0; f <= 1; f += 0.05) {
    const e = pts[i - 1].e + (pts[i].e - pts[i - 1].e) * f, n = pts[i - 1].n + (pts[i].n - pts[i - 1].n) * f;
    assert.ok(!inBooth(e, n, 0.2), `the way in at the gate keeps clear of the booths (${e.toFixed(1)}, ${n.toFixed(1)})`);
  }
  assert.ok(way.ends.every((p) => toGate(p.e, p.n).y < -1.6), 'those who walk in stand inside the fence');
  // nobody made or taken away while in view; trains keep apart; ride from one stop to the next
  cable.exchanges.forEach((x) => x.watch(() => true));
  const tally = () => cable.exchanges.map((x) => x.census().map((p) => p.who).sort((a, b) => a - b).join(',')).join('|');
  const before = tally();
  let closest = Infinity;
  for (let i = 0; i < 3000; i++) {
    cable.service.update(0.2);
    for (const l of cable.lines) for (const a of l.trains) for (const b of l.trains) if (a !== b) {
      const d = ((b.u - a.u) % l.length + l.length) % l.length;
      closest = Math.min(closest, d);
    }
  }
  assert.equal(tally(), before, 'Cottage Grove cars: nobody made or taken away while in view');
  assert.ok(closest > Math.max(...cable.lines.map((l) => l.train)), `Cottage Grove trains keep apart (${closest.toFixed(0)} m)`);
  cable.exchanges.forEach((x) => x.watch(() => false));
  for (let i = 0; i < 6000; i++) cable.service.update(0.2);
  const went = cable.exchanges.reduce((a, x) => a + x.counts.released, 0), came = cable.exchanges.reduce((a, x) => a + x.counts.arrived, 0);
  assert.ok(went > 3 && came > 3, `riders walk in at the Midway gate (${went}) and people come out to ride (${came})`);
  const ft = fairTransit1933([cable.service], () => false, { year: '1893' });
  const stop = cable.service.stops.find((s) => /61st Street · south/.test(s.name));
  const r = ride(ft, cable.service, stop, 600);
  assert.ok(r.alighted && r.alighted.id !== stop.id, 'ride a Cottage Grove car to the next stop');
  said.push(`Cottage Grove ${cable.service.stops.length} stops, ${stop.name.split(' · ')[1]} to ${r.alighted.name.split(' · ')[1]}, ${went} in at the Midway, ${came} out`);
}
console.log('PASS 1893 rail runs —', said.join('; '));
assert.ok(['Alley L train', 'Illinois Central train', 'cable car', 'Intramural train', 'moving sidewalk'].every((w) => walkable[w] > 0.8), JSON.stringify(walkable));
console.log('floors to walk (farthest one way, m):', JSON.stringify(walkable));
