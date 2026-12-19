#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * test_fair_rail_runs_1893.mjs — T-4414: the 1893 trains and the Moving Sidewalk run.
 *
 * Kevin, 2026-12-18: "Nothing moves ... The Alley L and the Intramural railway both ran that day,
 * but their cars are parked and empty." For each line, over a stretch of fair time: the service
 * runs (trains move and call at their stops), a visitor boards at a stop, rides and gets off at a
 * later one (or, on the sidewalk, anywhere), the controls are offered where a crew drives, and no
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
const { fairRail } = await js('fair-rail-1893.js');
const { fairTransit1933 } = await js('fair-transit-1933.js');
const pierMod = await js('landing-pier-1893.js');
const { movingSidewalkRun, FAST_M_S } = await js('moving-sidewalk-1893.js');
const doc = JSON.parse(await readFile(new URL('../data/context/1893.json', import.meta.url)));
const flat = () => 0;
const said = [];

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
  const none = fairRail(doc, flat, 'light', null, [], { icRunning: false }).terminal;
  assert.equal(none.service.stops.length, 0, 'before 3 July no IC train runs into the station');
  said.push(`IC 8 trains, closest cars ${closest.toFixed(1)} m apart`);
}

// ---- the Moving Sidewalk: round the pier at six miles an hour, ride only ----
{
  const landing = pierMod.createLandingPier('full', null);
  const run = movingSidewalkRun({ loop: landing.sidewalk, frame: pierMod.SIDEWALK, bench: pierMod.sidewalkBench,
    slat: pierMod.sidewalkSlat, material: landing.sidewalk.material });
  const ft = fairTransit1933([run.service], () => false, { year: '1893' });
  const stop = run.stops[0];
  const offer = ft.boardable(stop.e, stop.n, 6, stop.y)[0];
  const car = ft.prepare(offer);
  assert.equal(ft.controls(car.id), null, 'the Moving Sidewalk is ride only');
  const a = ft.seat(car.id);
  ft.update(1); ft.update(1); ft.update(1); ft.update(1);
  const b = ft.seat(car.id);
  const d = Math.hypot(b.e - a.e, b.n - a.n);
  assert.ok(Math.abs(d - 4 * FAST_M_S) < 0.6, `the seat runs at six miles an hour (${d.toFixed(2)} m in 4 s)`);
  assert.ok(b.stop && !b.transfer && Math.hypot(b.stop.e - b.e, b.stop.n - b.n) < 4, 'step off anywhere onto the deck beside it');
  ft.release(car.id);
  assert.ok(run.riders().length > 100, 'riders sit on the benches');
  said.push(`Moving Sidewalk ${run.path.length.toFixed(0)} m loop, seat ${d.toFixed(2)} m in 4 s`);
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
console.log('PASS 1893 rail runs —', said.join('; '));
