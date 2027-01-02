#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/** T-3806, T-3844: the 1871 horse railways (renderers/web/js/horse-railway-1871.js and
 * data/transport/horse_railways_1871.json, written by tools/lay_horse_railways_1871.py).
 *
 * T-3844 adds: every single line Edwards times runs its own cars, which meet only where a turnout
 * is laid; the horse path under each track; the fire's warped rails (each piece drawn warped from
 * its minute, the straight rail left out from then); the car horses' fitted tack.
 *
 * Holds: the file is what its tool writes; every source a section cites resolves; the four car
 * lines are the double-track ones and their runs are closed with a crossover at each stub; the
 * timetable keeps each line's cars a headway apart and stops them at the stubs; no car runs out of
 * hours, nor on the fire night from ten o'clock, nor on the Monday; the track draws as decals in
 * few cells; the car is the declared size; and a mounted railway builds nothing far from the eye. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';

const here = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', here).href;
registerHooks({ resolve: (s, c, next) => s === 'three' ? { url: vendor + 'three.module.js', shortCircuit: true }
  : s.startsWith('three/addons/') ? { url: vendor + 'addons/' + s.slice(13), shortCircuit: true } : next(s, c) });
const THREE = await import(vendor + 'three.module.js');
const R = await import(new URL('renderers/web/js/horse-railway-1871.js', here).href);
const { createLandmarks } = await import('../renderers/web/js/landmarks.js');
const { createTransportClearance } = await import('../renderers/web/js/transport-clearance.js');
const { createTunnelWalk } = await import('../renderers/web/js/tunnels-1871-walk.js');
const { footprintsFrom } = await import('../renderers/web/js/walker.js');

// the laid data is current: check.sh's step before this one runs lay_horse_railways_1871.py in its checking mode
const doc = JSON.parse(fs.readFileSync(new URL('data/transport/horse_railways_1871.json', here), 'utf8'));

// sources resolve
for (const s of doc.sections) for (const src of s.sources) assert.ok(fs.existsSync(new URL(`data/sources/${src.id}.json`, here)), `${s.id}: ${src.id}`);
for (const src of doc.hours.fire_sources) assert.ok(fs.existsSync(new URL(`data/sources/${src.id}.json`, here)), src.id);
const liberties = fs.readFileSync(new URL('docs/LIBERTIES.md', here), 'utf8');
assert.ok(liberties.includes(doc.liberty), `${doc.liberty} is in docs/LIBERTIES.md`);

// the car lines: the four double ones, and (T-3844) every single line with a timetable of its own
const ids = doc.services.filter(s => !s.single).map(s => s.id).sort();
assert.deepEqual(ids, ['clark_street', 'madison_street', 'randolph_street', 'state_street']);
const singles = doc.services.filter(s => s.single);
assert.equal(singles.length, doc.sections.filter(s => s.track === 'single').length, 'every single line runs cars');
assert.ok(fs.existsSync(new URL('docs/LIBERTIES.md', here)) && liberties.includes(doc.liberty_3844), `${doc.liberty_3844} is in docs/LIBERTIES.md`);
for (const sv of doc.services) {
  const sec = doc.sections.find(s => s.id === sv.section);
  assert.equal(sec.track, sv.single ? 'single' : 'double', sv.id);
  const p = R.pathOf(sv.loop, true);
  assert.ok(Math.abs(p.length - sv.length_m) < 1, `${sv.id} loop length`);
  // the stubs: the run turns back on itself at 0 and at the cusp
  const a = p.at(.5), b = p.at(p.length - .5);
  assert.ok(a.de * b.de + a.dn * b.dn < -.9, `${sv.id}: the run reverses at its first stub`);
  const c = p.at(sv.cusp_m[1] - .5), d = p.at(sv.cusp_m[1] + .5);
  assert.ok(c.de * d.de + c.dn * d.dn < -.9, `${sv.id}: the run reverses at its far stub`);
  // out and back are on two tracks, the right-hand one each way
  const mid = p.at(sv.cusp_m[1] / 2), back = p.at(sv.cusp_m[1] + (p.length - sv.cusp_m[1]) / 2);
  const off = Math.hypot(mid.e - back.e, mid.n - back.n);
  assert.ok(off < 400, `${sv.id}: halfway out and halfway back are near (${off.toFixed(0)} m)`);
}
// T-3844: on a single line two cars pass only at a turnout, each on its own side of it, never on the
// one track: over a whole period, sampled finer than a car's length of closing, no two cars come
// nearer than the two tracks of a turnout stand apart.
for (const sv of singles) {
  const path = R.pathOf(sv.loop, true);
  const tt = R.createTimetable({ ...sv, length_m: path.length }, doc.car);
  assert.equal(tt.count, sv.cars, `${sv.id}: cars`);
  if (tt.count > 1) assert.ok(sv.turnouts_m.length >= 1, `${sv.id}: cars that meet need a turnout`);
  for (let t = 0; t < tt.period; t += 0.5) {
    const poses = Array.from({ length: tt.count }, (_, k) => path.at(tt.place(t + k * sv.headway_s).s));
    for (let i = 0; i < poses.length; i++) for (let j = i + 1; j < poses.length; j++) {
      const gap = Math.hypot(poses[j].e - poses[i].e, poses[j].n - poses[i].n);
      assert.ok(gap > 2.2, `${sv.id}: two cars on one track at t=${t} (${gap.toFixed(2)} m apart)`);
    }
  }
}
// T-3844 (the owner: "I saw them totally flip"): at a stub the car does not turn (it is
// double-ended); the team walks round it, turning as it goes, never on the spot, and clear of the car
{
  const car = doc.car, round = R.teamRoundPath(car.horse_ahead_m);
  const a = round(0), b = round(1);
  assert.ok(Math.abs(a.z + car.horse_ahead_m) < 1e-6 && Math.abs(a.x) < 1e-6 && a.dz < -.99, 'the team sets off from the end it came in by, facing on');
  assert.ok(Math.abs(b.z - car.horse_ahead_m) < 1e-6 && Math.abs(b.x) < 1e-6 && b.dz > .99, 'and ends at the other, facing the way the car leaves');
  let prev = a, steepest = 0;
  for (let u = .005; u <= 1; u += .005) {
    const p = round(u), turn = Math.acos(Math.max(-1, Math.min(1, p.dz * prev.dz + p.dx * prev.dx)));
    steepest = Math.max(steepest, turn);
    if (Math.abs(p.z) < car.body_m / 2 + car.platform_m - .2) assert.ok(Math.abs(p.x) > car.width_m / 2 + car.horse_half_spacing_m + .3, `the team keeps clear of the car (${p.z.toFixed(2)}, ${p.x.toFixed(2)})`);
    prev = p;
  }
  assert.ok(steepest < .2, `the team turns as it walks (${steepest.toFixed(3)} rad in 0.5% of the walk)`);
  assert.ok(round.metres > 2 * car.horse_ahead_m, 'the walk round is longer than the car and its team');
}
// Kevin, 2026-12-12 ("I imagine the driver would get down and lead the horse around and re-hitch"):
// at a stub the driver gets down, unhooks the evener, leads the pair round and hooks on again; nothing
// he, the pair or the evener does moves in one frame, and he is never inside the car or the pair
{
  const car = doc.car, plan = R.lineEndPlan(car), hw = car.width_m / 2, Z0 = car.body_m / 2 + car.platform_m;
  const names = plan.steps.map(x => x.name);
  for (const want of ['down', 'unhook', 'lead', 'hook', 'up']) assert.ok(names.includes(want), `the line end has its ${want} step`);
  // the shortest stand a car makes (State Street at Lake) still fits it, closed up by no more than a fifth
  const stands = doc.services.map(sv => { const path = R.pathOf(sv.loop, true); return R.createTimetable({ ...sv, length_m: path.length }, car).stand; });
  const shortest = Math.min(...stands);
  assert.ok(plan.at(0, shortest).k > .76, `the driver's round fits a stand of ${shortest.toFixed(1)} s without hurrying (${plan.total.toFixed(1)} s planned)`);
  const placesBefore = R.crewPlaces(car, -1), placesAfter = R.crewPlaces(car, 1);   // came in -z leading (end a): leave = body +z
  for (const span of [shortest, 45, 400]) {
    const dt = 1 / 60;
    let last = plan.at(0, span), maxStep = 0, maxTurn = 0, maxDeck = 0, maxTeam = 0;
    const first = last.driver;
    assert.ok(Math.abs(first.z + placesBefore.driver.z * -1 * -1) < 1e-6 || Math.abs(first.z - placesBefore.driver.z) < 1e-6, 'he starts at his place on the platform he came in on');
    assert.ok(first.deck === 1 && last.team.u === 0 && last.evener.from === 'came' && last.reinsOverDash === 1, 'driving: on the deck, the pair and the evener where they came in');
    for (let t = dt; t <= span; t += dt) {
      const a = plan.at(t, span), d = a.driver;
      maxStep = Math.max(maxStep, Math.hypot(d.z - last.driver.z, d.x - last.driver.x));
      maxTurn = Math.max(maxTurn, Math.acos(Math.max(-1, Math.min(1, d.dz * last.driver.dz + d.dx * last.driver.dx))));
      maxDeck = Math.max(maxDeck, Math.abs(d.deck - last.driver.deck));
      maxTeam = Math.max(maxTeam, a.team.u - last.team.u);
      assert.ok(a.team.u >= last.team.u - 1e-9, 'the pair only goes forward round the car');
      // on the street he is never inside the car (its body and platforms) nor up on the deck
      if (d.deck < .02 && Math.abs(d.z) < Z0 + .05) assert.ok(Math.abs(d.x) > hw + .2, `on the street he keeps clear of the car (${d.z.toFixed(2)}, ${d.x.toFixed(2)}) at ${t.toFixed(2)} s`);
      // nor in a horse: he keeps a body's width from each horse's middle line (each about 0.3 m across)
      if (a.step !== 'brake' && a.step !== 'reins') {
        const p = plan.team(a.team.u);
        for (const side of [-1, 1]) {
          const hx = p.x + p.dz * side * car.horse_half_spacing_m, hz = p.z - p.dx * side * car.horse_half_spacing_m;
          const along = (d.z - hz) * p.dz + (d.x - hx) * p.dx, across = Math.abs(-(d.z - hz) * p.dx + (d.x - hx) * p.dz);
          if (along > -1.1 && along < 1.6) assert.ok(across > .42, `he does not walk through a horse (${a.step}, ${across.toFixed(2)} m from its line) at ${t.toFixed(2)} s`);
        }
      }
      last = a;
    }
    assert.ok(maxStep < 2.4 * dt, `he walks, never jumps (${(maxStep / dt).toFixed(2)} m/s at the most, stand ${span.toFixed(0)} s)`);
    assert.ok(maxTurn < 9 * dt, `he turns, never on the spot (${(maxTurn / dt).toFixed(2)} rad/s at the most)`);
    assert.ok(maxDeck < .05, 'he steps down and up, never drops');
    assert.ok(maxTeam * plan.team.metres < 2.2 * dt, `the pair walks round at a walk (${(maxTeam * plan.team.metres / dt).toFixed(2)} m/s at the most)`);
    const end = plan.at(span, span);
    assert.ok(Math.abs(end.driver.z - placesAfter.driver.z) < 1e-6 && Math.abs(end.driver.x - placesAfter.driver.x) < 1e-6 && end.driver.dz > .999, 'he ends at his place on the other platform, facing on');
    assert.ok(end.driver.deck === 1 && end.team.u === 1 && end.evener.from === 'leave' && end.evener.to === 'leave' && end.reinsOverDash === 1, 'the pair in and hooked on, the reins over the dash');
    assert.ok(end.driver.hold.from === 'reins' || end.driver.hold.to === 'reins' && end.driver.hold.f === 1, 'the reins back in his left hand');
    assert.ok(end.conductor.f === 1 && end.conductor.turn === 1, 'the conductor through the car and turned');
  }
  // the evener goes from the hook to his hand to behind the pair, and back, never in one step
  const seq = [];
  for (let t = 0; t <= 60; t += .05) { const ev = plan.at(t, 60).evener; const key = `${ev.from}>${ev.to}`; if (seq[seq.length - 1] !== key) seq.push(key); }
  assert.deepEqual(seq, ['came>came', 'came>hand', 'hand>trail', 'trail>trail', 'trail>hand', 'hand>leave', 'leave>leave'], `the evener's way: ${seq.join(', ')}`);
  // every hold blends between two of the driver's holds, one side at a time
  for (let t = 0; t <= 60; t += .25) { const h = plan.at(t, 60).driver.hold; assert.ok(R.HOLDS[h.from] && R.HOLDS[h.to] && R.HOLDS[h.from].side === R.HOLDS[h.to].side && R.blendHold(h.from, h.to, h.f)); }
}
// State Street runs Lake Street to Twenty-second; North Clark crosses the river
const st = doc.services.find(s => s.id === 'state_street');
const ns = st.loop.map(p => p[1]);
assert.ok(Math.max(...ns) > -130 && Math.min(...ns) < -3740, 'State Street from Lake to Twenty-second');
assert.ok(doc.services.find(s => s.id === 'clark_street').loop.some(p => p[1] > 1800), 'Clark Street to Division');
assert.ok(!doc.sections.some(s => /wells/i.test(s.id)), 'no Wells Street line in 1871 (built 1875)');

// timetable
const car = doc.car;
for (const sv of doc.services) {
  const path = R.pathOf(sv.loop, true);
  const tt = R.createTimetable({ ...sv, length_m: path.length }, car);
  const t = 1234.5;
  const places = Array.from({ length: tt.count }, (_, k) => tt.place(t + k * sv.headway_s));
  const moving = places.filter(p => !p.dwell);
  assert.ok(moving.length >= 1 || sv.single, sv.id);  // a single line's cars may all stand at once, at its two ends
  // two cars running the same way are at least nearly a headway's run apart
  const outs = moving.filter(p => p.leg === 'out').map(p => p.s).sort((x, y) => x - y);
  for (let i = 1; i < outs.length; i++) assert.ok(outs[i] - outs[i - 1] > 40, `${sv.id}: cars bunched (${(outs[i] - outs[i - 1]).toFixed(1)} m)`);
  for (const p of places) assert.ok(p.speed <= car.speed_m_s + 1e-6 && p.s >= 0 && p.s <= path.length + 1e-6);
}
// T-3868: two cars never stand on one stub. Over a whole timetable period, sampled every half second,
// no two cars of a double line overlap (each the car from its back dash to its leaders' noses, and at a
// stand both ends, where the team is walked round); where a stand at the stub would outlast the headway
// (State Street at Lake: a car a minute) the next car waits back at the stub's crossover.
{
  const { footprintOfPose } = await import(new URL('renderers/web/js/team-drive.js', here).href);
  const { overlaps } = await import(new URL('renderers/web/js/transport-crossings.js', here).href);
  const hw = car.width_m / 2 + .05, team = car.horse_ahead_m + 1.4, tail = car.body_m / 2 + car.platform_m, both = Math.max(team, tail);
  for (const sv of doc.services.filter(s => !s.single)) {
    assert.ok(sv.stub && sv.stub.hold_m > 0 && sv.stub.clear_m > 0, `${sv.id}: its stubs' room`);
    const path = R.pathOf(sv.loop, true);
    const tt = R.createTimetable({ ...sv, length_m: path.length }, car);
    assert.ok(tt.stand >= R.STAND_MIN_S, `${sv.id}: a stand at the stub of ${tt.stand.toFixed(1)} s is time to walk the team round`);
    if (tt.hold) assert.ok(tt.wait < sv.headway_s - 10, `${sv.id}: a car waits ${tt.wait.toFixed(1)} s, gone before the next comes up`);
    let held = 0;
    for (let t = 0; t < tt.period; t += 0.5) {
      const prints = [];
      for (let k = 0; k < tt.count; k++) {
        const pl = tt.place(t + k * sv.headway_s), p = path.at(pl.s);
        if (pl.hold) held++;
        prints.push({ k, pl, print: footprintOfPose({ e: p.e, n: p.n, yaw: Math.atan2(p.de, -p.dn) }, pl.dwell ? [-hw, -both, hw, both] : [-hw, -tail, hw, team]) });
        const standing = prints.filter(x => x.pl.dwell);
        assert.ok(new Set(standing.map(x => x.pl.dwell.end)).size === standing.length, `${sv.id}: two cars stand at one stub at t=${t}`);
      }
      for (let i = 0; i < prints.length; i++) for (let j = i + 1; j < prints.length; j++) {
        assert.ok(!overlaps(prints[i].print, prints[j].print), `${sv.id}: cars ${prints[i].k} and ${prints[j].k} overlap at t=${t} (s ${prints[i].pl.s.toFixed(1)}, ${prints[j].pl.s.toFixed(1)})`);
      }
    }
    if (sv.id === 'state_street') assert.ok(tt.hold > 0 && held > 0, 'State Street: a following car waits at the stub crossover');
  }
}
assert.equal(R.runDistance(0, 100, 2), 0);
assert.ok(Math.abs(R.runDistance(R.runTime(100, 2), 100, 2) - 100) < 1e-6);

// hours and the fire
const H = doc.hours;
// the horses' gait clips bind as loadGaitClip checks them (a walk bound to the wrong cycle left every car without horses)
{
  const spec = JSON.parse(fs.readFileSync('data/transport/driven/loops.json', 'utf8')).horse_models.current26_walk_v2;
  for (const g of ['walk', 'trot']) {
    const b = R.gaitBinding(spec, g);
    assert.ok(b, `the ${g} clip is bound`);
    const clip = JSON.parse(fs.readFileSync(`renderers/web/${b.file}`, 'utf8'));
    assert.equal(clip.name, b.name, `${g}: clip name`);
    assert.equal(clip.model_sha256, b.modelSha256, `${g}: model`);
    assert.equal(clip.cycle_m, b.cycle_m, `${g}: cycle (the gait refuses a clip whose cycle differs)`);
  }
}
assert.ok(R.inService(H, 15.66, '1871-10-08'), 'Sunday afternoon');
assert.ok(R.inService(H, 21, '1871-10-08'), 'Sunday at nine');
assert.ok(!R.inService(H, 22.5, '1871-10-08'), 'the fire night from ten');
assert.ok(!R.inService(H, 1.5, '1871-10-09') && !R.inService(H, 8, '1871-10-09'), 'the Monday');
assert.ok(!R.inService(H, 3, '1871-10-07') && R.inService(H, 12, '1871-10-07'), 'hours of service');

// track
const cells = R.trackGeometries(doc, () => 3.23);
// T-3844: the fire's pieces come last, latest first, and each is PIECE_VERTS long, so a draw range
// can leave out the warped ones
{
  const warpAt = (e, n) => (e > 600 && n < 0 ? 1500 + (e + n) % 100 : null);
  const cut = R.trackGeometries(doc, () => 3.23, { warpAt });
  const plain = R.trackGeometries(doc, () => 3.23);
  const count = g => g.reduce((a, c) => a + c.geometry.getAttribute('position').count, 0);
  assert.equal(count(cut), count(plain), 'the fire reorders the track and adds nothing');
  let warpable = 0;
  for (const c of cut) {
    assert.equal(c.fixedVerts + c.warpTimes.length * R.PIECE_VERTS, c.geometry.getAttribute('position').count, `cell ${c.key}: pieces`);
    for (let i = 1; i < c.warpTimes.length; i++) assert.ok(c.warpTimes[i - 1] >= c.warpTimes[i], `cell ${c.key}: latest first`);
    warpable += c.warpTimes.length;
    // a warped piece is the rail thrown up and bent, its face out, and no higher than two feet
    for (const pc of c.warpPieces.slice(0, 3)) {
      const out = { pos: [], col: [], conf: [], nor: [] };
      R.warpedPieceInto(out, pc, doc.gauge_m / 2 + doc.rail.head_m / 2, () => 3.23, { lift: doc.fire_warp.lift_max_m });
      assert.equal(out.pos.length, out.nor.length, 'a normal a vertex');
      let top = 0;
      for (let i = 1; i < out.pos.length; i += 3) top = Math.max(top, out.pos[i] - 3.23);
      assert.ok(top < doc.fire_warp.lift_max_m + .1, `warped rail ${top.toFixed(2)} m up`);
      for (let t = 0; t < out.pos.length; t += 9) {
        const p = out.pos, ux = p[t + 3] - p[t], uy = p[t + 4] - p[t + 1], uz = p[t + 5] - p[t + 2], vx = p[t + 6] - p[t], vy = p[t + 7] - p[t + 1], vz = p[t + 8] - p[t + 2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const dot = nx * out.nor[t] + ny * out.nor[t + 1] + nz * out.nor[t + 2];
        assert.ok(dot >= -1e-9, 'a warped face is wound the way its normal points');
      }
    }
  }
  assert.ok(warpable > 50, `pieces the fire reaches (${warpable})`);
  // the light tier's merged cells: the horse path and the dark bands in one draw, fewer triangles
  // than the rails alone
  const merged = R.trackGeometries(doc, () => 3.23, { warpAt, merged: true });
  for (const c of merged) assert.equal(c.fixedVerts + c.warpTimes.length * R.MERGED_PIECE_VERTS, c.geometry.getAttribute('position').count, `merged cell ${c.key}: pieces`);
  assert.ok(count(merged) < count(plain), 'the light tier draws fewer triangles for its track than the rails alone');
}
// T-3844: the horse path under each track, a cell at a time
{
  const pieces = R.trackPieces(doc);
  const beds = R.horsePathGeometries(doc, () => 3.23, pieces);
  assert.ok(beds.size === cells.length, 'a horse path in every cell with track');
  for (const g of beds.values()) {
    const p = g.getAttribute('position').array;
    for (let t = 0; t < p.length; t += 9) {
      const ux = p[t + 3] - p[t], uz = p[t + 5] - p[t + 2], vx = p[t + 6] - p[t], vz = p[t + 8] - p[t + 2];
      assert.ok(uz * vx - ux * vz > 0, 'the horse path faces the sky');
    }
  }
}
const tris = cells.reduce((a, c) => a + c.triangles, 0);
assert.ok(cells.length > 40 && cells.length < 400, `cells ${cells.length}`);
assert.ok(tris < 120000, `track triangles ${tris}`);
for (const c of cells) assert.ok(c.geometry.getAttribute('_confidence'), 'track grade channel');
// every rail strip faces the sky: a strip wound face-down is culled and the track is not drawn at all
for (const c of cells) {
  const p = c.geometry.getAttribute('position').array;
  for (let t = 0; t < p.length; t += 9) {
    const ux = p[t + 3] - p[t], uz = p[t + 5] - p[t + 2], vx = p[t + 6] - p[t], vz = p[t + 8] - p[t + 2];
    assert.ok(uz * vx - ux * vz > 0, `track cell ${c.key}: a strip faces down`);
  }
}

// T-3868: the crews. Each car's driver and conductor wear the 1871 town's own carded dress, for the
// body that dress was cut for, and are drawn at one level (on `auto` a moving car's crew never landed).
{
  const persons = JSON.parse(fs.readFileSync(new URL('assets/humans/web/hm08_variation_persons_1871.json', here), 'utf8')).persons;
  const garment = { mahoney_patrick_1835: 'garment_upper__shirt_unbleached_1835', glessner_john_j_1904: 'garment_outer__frock_coat_black' };
  assert.equal(doc.crew?.liberty, 'L-1871-horse-railways-3868');
  assert.ok(liberties.includes('### L-1871-horse-railways-3868'), 'the crew liberty is recorded');
  for (const role of ['driver', 'conductor']) {
    const k = doc.crew[role];
    assert.ok(garment[k.asset_id], `${role}: a body the town dresses (${k.asset_id})`);
    assert.ok(k.dress_of.length >= 5, `${role}: a few dresses to go round the cars`);
    for (const id of k.dress_of) {
      const d = persons[id]?.dress;
      assert.ok(d && d.colours?.[garment[k.asset_id]], `${role}: ${id} is a carded 1871 dress cut for ${k.asset_id}`);
    }
  }
  const src = fs.readFileSync(new URL('renderers/web/js/horse-railway-1871.js', here), 'utf8');
  assert.ok(/lod: \{ policy: 'fixed', fixed: 3 \}/.test(src) && /crewLevel\(actor, /.test(src), 'the crew is drawn at a level it holds to, stepped only once drawn');
  assert.equal(R.CREW_NEAR_M, 25);
}

// car
const g = R.carGeometry(car, doc.companies.ccr.livery, doc.gauge_m);
g.computeBoundingBox();
const bb = g.boundingBox;
const len = bb.max.z - bb.min.z, wid = bb.max.x - bb.min.x, hi = bb.max.y;
assert.ok(len > 6.6 && len < 7.6, `car length ${len.toFixed(2)}`);
assert.ok(wid > 2.0 && wid < 2.6, `car width ${wid.toFixed(2)}`);
assert.ok(hi > 3.0 && hi < 3.5, `car height ${hi.toFixed(2)}`);
assert.ok(bb.min.y >= -0.01, 'the wheels stand on the rail');
assert.ok(g.getAttribute('position').count / 3 < 6000, 'the car is cheap');
// Kevin, 2026-12-06 ("the chicago city railway the wheels dont rotate"): a running car's wheelsets are
// drawn on their own and turned as it goes, which way it goes; the still car's shape keeps them
{
  const bare = R.carGeometry(car, doc.companies.ccr.livery, doc.gauge_m, { wheels: false });
  const ws = R.carWheelsetGeometry(car, doc.companies.ccr.livery, doc.gauge_m);
  const n = x => x.getAttribute('position').count;
  assert.equal(n(g), n(bare) + 2 * n(ws), 'the still car is the running car and its two wheelsets');
  ws.computeBoundingBox();
  assert.ok(Math.abs(ws.boundingBox.max.y - car.wheel_d_m / 2) < .01 && ws.boundingBox.max.x > doc.gauge_m / 2, 'a wheelset is its wheels about its axle, on x');
  const src = fs.readFileSync(new URL('renderers/web/js/horse-railway-1871.js', here), 'utf8');
  assert.ok(/carGeometry\(car, [^\n]*\{ wheels: false \}\)/.test(src) && /b\.roll \+= step \* \(pose\.front \?\? 1\)/.test(src), 'a running car turns its own wheels, back or forth');
}

// mount: far from every line, nothing is built
const rail = await R.mountHorseRailway1871({ dataBase: here, doc, height: () => 3.23, hour: () => 15, date: () => '1871-10-08' });
rail.update(.016, new THREE.Vector3(-6000, 0, 6000));
let snap = rail.snapshot();
assert.equal(snap.built.length, 0);
assert.equal(snap.cellsShown, 0);
assert.ok(snap.running);
rail.update(.016, new THREE.Vector3(830, 4, 300));   // State and Washington
snap = rail.snapshot();
assert.ok(snap.cellsShown > 0, 'the track near State and Washington is drawn');
const near = rail.nearest(830, -300);
assert.ok(near && near.d < 160, `a State Street car is within reach (${near?.d?.toFixed(0)} m)`);
// Kevin, 2026-12-11 (State Street at Marble Place: "distance trolley cars just kind of appear out
// of no where"): past the built reach, and until a car's built self is drawn, each car is its card,
// out to CARD_FAR, coming in by distance, nearest first
{
  const listed = rail.cardList();
  assert.ok(listed.some(c => c.d > R.REACH.full + 20 && c.d < R.CARD_FAR.full), 'cars past the built reach are drawn, as cards');
  assert.ok(listed.some(c => c.d < R.REACH.full), 'a car in reach but not yet built is its card meanwhile');
  assert.ok(listed.every(c => c.d < R.CARD_FAR.full) && listed.length <= R.CARD_CAP.full, 'none past the cards\' reach, CARD_CAP at most');
  assert.ok(listed.every((c, i) => !i || c.d >= listed[i - 1].d), 'nearest first');
  assert.ok(listed.every(c => c.d > R.CARD_FAR.full * (1 - R.CARD_FADE) || c.fade === 1), 'inside the fade band a card is whole');
  for (const level of ['full', 'balanced', 'light']) {
    assert.equal(R.cardFade(0, level), 1); assert.equal(R.cardFade(R.CARD_FAR[level] + 1, level), 0);
    assert.ok(R.CARD_FAR[level] > R.REACH[level] + 200, `${level}: the cards reach well past the built cars`);
    for (let d = 0; d < 1000; d += .5) assert.ok(Math.abs(R.cardFade(d + .5, level) - R.cardFade(d, level)) < .01, `${level}: the fade is gradual at ${d} m`);
  }
  // walk south down State Street from Madison for two minutes: no car comes into sight whole
  for (const level of ['full', 'light']) {
  const walk = await R.mountHorseRailway1871({ dataBase: here, doc, height: () => 3.23, hour: () => 9.25, date: () => '1871-07-15', detail: () => level });
  const eye = new THREE.Vector3(level === 'full' ? 836 : 600, 1.6, 560);
  let prev = new Map(), most = 0, jumps = [];
  for (let f = 0; f < 1200; f++) {
    eye.z += .14;                            // 1.4 m/s south, frames of 0.1 s
    walk.update(.1, eye);
    const now = new Map(walk.cardList().map(c => [c.id, c]));
    most = Math.max(most, now.size);
    for (const [id, c] of now) if (f && c.fade - (prev.get(id)?.fade ?? 0) > .05) jumps.push(`${id} at ${c.d} m: ${prev.get(id)?.fade ?? 0} -> ${c.fade}`);
    prev = now;
  }
  assert.deepEqual(jumps, [], `${level}: no card comes in whole, at the reach's edge or the cap's`);
  console.log(`test_horse_railway_1871: ${level} cards: ${most} at most on the walk, ${listed.length} at State and Washington`);
  walk.dispose();
  }
}
const night = await R.mountHorseRailway1871({ dataBase: here, doc, height: () => 3.23, hour: () => 1.5, date: () => '1871-10-09' });
night.update(.016, new THREE.Vector3(830, 4, 300));
assert.equal(night.cardList().length, 0, 'no card out of service hours');
assert.equal(night.running, false);
assert.equal(night.snapshot().built.length, 0);
rail.dispose(); night.dispose();

// T-3898: Parmelee's omnibuses, Edwards' departure points and the network on the maps
const bus = doc.omnibus;
assert.ok(liberties.includes(bus.liberty), `${bus.liberty} is in docs/LIBERTIES.md`);
for (const run of bus.runs) {
  for (const src of run.sources) assert.ok(fs.existsSync(new URL(`data/sources/${src.id}.json`, here)), `${run.id}: ${src.id}`);
  const path = R.pathOf(run.loop, true);
  assert.ok(Math.abs(path.length - run.length_m) < .05, `${run.id}: its round closes (${path.length.toFixed(1)} m)`);
  assert.ok(run.cusp_m[1] > 100 && run.cusp_m[1] < run.length_m - 100, `${run.id}: the depot's stand is out on the round`);
  assert.ok(run.stand_from_door_m.every((d) => d < 70), `${run.id}: each stand is at its building (${run.stand_from_door_m})`);
  const table = R.createTimetable({ ...run, length_m: path.length }, bus);
  assert.equal(table.count, run.cars, `${run.id}: ${run.cars} omnibuses at its headway`);
  assert.ok(table.layover >= bus.dwell_s - 1, `${run.id}: each stands its layover at the doors`);
  // it never turns sharper than a team can: no corner of the round under 6 m radius
  for (let i = 1; i + 1 < run.loop.length; i++) {
    const [a, b, c] = [run.loop[i - 1], run.loop[i], run.loop[i + 1]];
    const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]), l2 = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const turn = Math.abs(Math.atan2((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])));
    if (turn > .02) assert.ok(Math.min(l1, l2) / turn > 1.5 || (l1 + l2) / 2 / turn > 6, `${run.id}: a corner at ${b} is too sharp`);
  }
}
for (const src of bus.sources) assert.ok(fs.existsSync(new URL(`data/sources/${src.id}.json`, here)), src.id);
const bg = R.omnibusGeometry(bus, bus.proprietor.livery);
bg.computeBoundingBox();
const bl = bg.boundingBox.max.z - bg.boundingBox.min.z, bw = bg.boundingBox.max.x - bg.boundingBox.min.x, bh = bg.boundingBox.max.y;
assert.ok(bl > 4.4 && bl < 5.6, `omnibus length ${bl.toFixed(2)}`);
assert.ok(bw > 1.9 && bw < 2.3, `omnibus width ${bw.toFixed(2)}`);
assert.ok(bh > 2.6 && bh < 3.1, `omnibus height ${bh.toFixed(2)}`);
assert.ok(bg.boundingBox.min.y >= -0.05, 'the omnibus stands on its wheels');

// T-4949: cast through the actual joints on the still coach and on the
// body used with spinning wheels. The post must overlap both the rail
// and the arched roof, and the suspension must reach both axle and sill.
const probe = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
const runningCoach = R.omnibusGeometry(bus, bus.proprietor.livery, { wheels: false });
for (const geometry of [bg, runningCoach]) {
  const coach = new THREE.Mesh(geometry, probe);
  const joined = (x, z, from, to, label) => {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, from, z), new THREE.Vector3(0, -1, 0));
    const hits = ray.intersectObject(coach);
    let depth = 0;
    for (const hit of hits) {
      if (hit.point.y < to) break;
      if (hit.face.normal.y > 0) depth++;
      else if (--depth === 0) assert.fail(`${label} detached at height ${hit.point.y.toFixed(3)} m`);
    }
    assert.ok(depth > 0, `${label} reaches ${to} m`);
  };
  for (const sign of [-1, 1]) {
    // Slightly off centre so the ray misses the diagonal of each box face.
    for (let i = 0; i < 6; i++) joined(sign * (bus.width_m / 2 - .117),
      -bus.body_m / 2 + .2 + i * (bus.body_m - .7) / 5, bus.roof_m + .25, bus.eaves_m + .025, 'baggage post');
    joined(sign * .56, -bus.wheelbase_m / 2 - .045, bus.floor_m + .02, bus.wheel_d_m[1] / 2, 'rear spring');
  }
  joined(.21, bus.wheelbase_m / 2 - .045, bus.floor_m + .02, bus.wheel_d_m[0] / 2, 'fore carriage');
}
probe.dispose();
runningCoach.dispose();
assert.ok(bg.getAttribute('position').count / 3 < 8000, `the omnibus is cheap (${bg.getAttribute('position').count / 3})`);

// The coach and both horses follow the same loop at different distances. Sweep the coach-sized
// envelope along every straight piece, including the closing piece and both headings at each
// bend. This covers the whole turnout without depending on a frame rate or hitting a thin wall
// by chance. Use the walker’s part-level solids so a board fence leaves its actual gates open.
const read1871 = (path) => JSON.parse(fs.readFileSync(new URL(`data/${path}.json`, here), 'utf8'));
const registry = new Map(read1871('scenes/1871').structure_ids.map((id) =>
  [id, { id, sidecar: read1871(`sidecars/1871/${id}`) }]));
const buildings = footprintsFrom(registry);
const landmarks = read1871('landmarks/1871');
const marks = createLandmarks({ doc: { ...landmarks, grounds: [] }, footprints: buildings,
  terrain: { surfaceHeight: () => 3.2 } });
const tunnels = read1871('tunnels/1871');
const halfCut = tunnels.dress.clear_w / 2 + tunnels.dress.wall;
const cuts = createTunnelWalk(tunnels).rivers.flatMap(({ t, f, open }) => open.map(([a, b]) => ({
  id: t.id, pts: [f.world(a, -halfCut), f.world(b, -halfCut), f.world(b, halfCut), f.world(a, halfCut)],
})));
const obstacles = [...buildings, ...marks.solids, ...cuts];
const { min, max } = bg.boundingBox;
const halfWidth = Math.max(-min.x, max.x);
const depotFence = landmarks.landmarks.find((landmark) => landmark.id === 'ic_yard_fence_1871');
for (const { id, loop } of bus.runs) {
  const path = R.pathOf(loop, true);
  const fenceCrossings = [];
  for (let i = 1; i < path.points.length; i++) {
    const [e, n] = path.points[i - 1], [e1, n1] = path.points[i];
    const pos = { e, n, yaw: Math.atan2(e1 - e, n - n1) };
    const length = Math.hypot(e1 - e, n1 - n);
    const clear = createTransportClearance({
      footprints: () => obstacles, margin_m: .2,
      envelope_local_xz_m: [-halfWidth, min.z, halfWidth, max.z + length],
    });
    assert.ok(clear(pos, pos), `${id} at ${e},${n} crosses ${clear.lastBlocker}`);
    if ((e < depotFence.e) !== (e1 < depotFence.e)) {
      fenceCrossings.push(n + (n1 - n) * (depotFence.e - e) / (e1 - e));
    }
  }
  if (id === 'omnibus_tremont_central') {
    assert.equal(fenceCrossings.length, 2, 'the depot loop enters and leaves through its fence');
    assert.ok(Math.abs(fenceCrossings[0] + 114.5) < 4, 'the omnibus enters through the Lake Street gate');
    assert.ok(Math.abs(fenceCrossings[1]) < 2, 'the omnibus leaves through the Water Street gate');
  }
}
marks.dispose();
bg.dispose();

assert.equal(doc.departures.length, 7, "Edwards' seven departure points");
for (const d of doc.departures) {
  const toSeg = ([ae, an], [be, bn]) => {
    const de = be - ae, dn = bn - an, l2 = de * de + dn * dn || 1;
    const t = Math.max(0, Math.min(1, ((d.at[0] - ae) * de + (d.at[1] - an) * dn) / l2));
    return Math.hypot(ae + t * de - d.at[0], an + t * dn - d.at[1]);
  };
  const dist = Math.min(...doc.sections.flatMap((s) => s.centre.slice(1).map((q, i) => toSeg(s.centre[i], q))));
  assert.ok(dist < 60, `${d.id}: on a line (${dist.toFixed(0)} m)`);
}
assert.ok(doc.not_laid.some((x) => x.line === 'Graceland'), 'the Graceland cars are recorded as not laid');
const tm = R.transitMap(doc);
assert.equal(tm.lines.length, doc.sections.length + bus.runs.length);
assert.equal(tm.stops.length, doc.departures.length);
assert.ok(tm.key.some((k) => k.dash) && tm.key.filter((k) => !k.stop).length === Object.keys(doc.companies).length + 1, 'the key names every company and the omnibuses');
const omni = await R.mountHorseRailway1871({ dataBase: here, doc, height: () => 3.23, hour: () => 15, date: () => '1871-10-08' });
omni.update(.016, new THREE.Vector3(-6000, 0, 6000));
assert.ok(omni.snapshot().lines.length === doc.services.length + bus.runs.length + (doc.hacks?.runs?.length ?? 0) + (doc.stands?.length ?? 0), 'every omnibus run, every hack and carriage round (T-4141) and every depot stand (T-4531) is a line of the layer');
omni.dispose();

// T-4531 (the 2026-12-22 photo review: "boxy cabs and an omnibus outside the Great Central"): the depot's
// waiting omnibus and hacks are the town's own vehicles, standing in the carriage way, clear of its doors.
{
  const st = doc.stands ?? [];
  assert.equal(st.filter((s) => s.vehicle === 'omnibus').length, 1, 'one omnibus waits at the depot');
  assert.equal(st.filter((s) => s.vehicle === 'hack').length, 3, 'three hacks wait at the depot');
  for (const s of st) {
    assert.ok(s.standing && s.grade === 'reconstructed' && s.liberty === 'L-1871-depot-stands-4531' && s.sources.length, `${s.id}: graded, sourced, labelled`);
    assert.ok(Math.hypot(s.at[0] - 1251, s.at[1] - 100) < 60 || Math.hypot(s.at[0] - 1251, s.at[1] + 100) < 80, `${s.id}: at the depot`);
  }
  const ats = st.map((s) => s.at);
  for (let i = 0; i < ats.length; i++) for (let j = i + 1; j < ats.length; j++)
    assert.ok(Math.hypot(ats[i][0] - ats[j][0], ats[i][1] - ats[j][1]) > 7, `${st[i].id} and ${st[j].id}: never two vehicles in one spot`);
  const eye = st[0].at;
  // (Built near the eye, with its pair and driver, is read in the browser: tools/photo_review_shots_1871.mjs
  // depot-frontage and depot-lane; node has no canvas for the boards or fetch for the horses.)
  const layer = await R.mountHorseRailway1871({ dataBase: here, doc, height: () => 3.23, hour: () => 10.5, date: () => '1871-10-08' });
  const at = () => layer.places().filter((p) => p.id.startsWith('stand_central_depot'));
  const far = new THREE.Vector3(-6000, 0, 6000);
  layer.update(.25, far);
  const a = at();
  assert.equal(a.length, st.length, 'each stand has its vehicle at half past ten');
  assert.ok(a.every((p, i) => p.speed === 0 && Math.hypot(p.e - st[i].at[0], p.n - st[i].at[1]) < .05), 'standing on its stand');
  layer.setClock(3600 * 5);
  layer.update(.25, far);
  const b = at();
  assert.ok(a.every((p, i) => Math.hypot(p.e - b[i].e, p.n - b[i].n) < 1e-6), 'and they stay where they stand');
  layer.dispose();
}

// T-4141 (the owner's walkthrough, 2026-12-11: downtown on the Sunday afternoon "nearly empty of people,
// horses and carriages"): hacks and private carriages ply the downtown streets, each a closed carriage with
// its driver on the box over a pair, built near the eye besides the cars (HACK_CAP), on every device.
{
  const hk = doc.hacks;
  assert.ok(hk && hk.runs.length >= 3, 'the hacks and carriages have their rounds');
  assert.equal(hk.liberty, 'L-1871-hacks-4141');
  assert.ok(hk.runs.some((r) => r.operator === 'hack') && hk.runs.some((r) => r.operator === 'carriage'), 'hacks and private carriages both');
  for (const r of hk.runs) {
    assert.equal(r.vehicle, 'hack');
    assert.ok(hk.proprietors[r.operator]?.livery?.body, `${r.id}: painted`);
    assert.ok(r.sources.length && r.grade === 'reconstructed', `${r.id}: its grade and source`);
    assert.ok(r.cusp_m[1] > 30 && r.cusp_m[1] < r.length_m - 30, `${r.id}: its two stands apart`);
    const tt = R.createTimetable({ ...r, length_m: r.length_m }, hk);
    assert.ok(tt.count >= 4, `${r.id}: ${tt.count} at work on it`);
  }
  // the streets the owner's cameras stand in see one go by: every one of State, Clark, Randolph, Lake and Dearborn is driven
  const on = (e0, e1, n0, n1) => hk.runs.some((r) => r.loop.some(([e, n]) => e >= e0 && e <= e1 && n >= n0 && n <= n1));
  assert.ok(on(820, 850, -500, -150), 'a round on State Street');
  assert.ok(on(570, 610, -500, -150), 'a round on Clark Street');
  assert.ok(on(720, 960, -275, -235), 'a round on Randolph Street');
  assert.ok(on(600, 820, -140, -95), 'a round on Lake Street');
  assert.ok(on(690, 730, -660, -280), 'a round on Dearborn Street');
  for (const lv of ['full', 'balanced', 'light']) assert.ok(R.HACK_CAP[lv] >= 3, `${lv}: hacks are drawn`);
  const g = R.hackGeometry(hk, hk.proprietors.hack.livery);
  g.computeBoundingBox();
  const bb = g.boundingBox;
  assert.ok(bb.max.y > hk.box_m && bb.max.y < hk.box_m + .5, 'its box stands over the boot');
  assert.ok(bb.max.x - bb.min.x < hk.track_m + .3, 'no wider than its wheels');
  assert.ok(g.getAttribute('position').count < 6000, `a carriage's body stays light (${g.getAttribute('position').count} vertices)`);
  g.dispose();
  const layer = await R.mountHorseRailway1871({ dataBase: here, doc, height: () => 3.23, hour: () => 16, date: () => '1871-10-08' });
  layer.update(.016, new THREE.Vector3(-6000, 0, 6000));
  const kinds = new Set(layer.places().map((p) => p.kind));
  assert.ok(kinds.has('hack') && kinds.has('carriage'), 'hacks and carriages are on their rounds at four on the Sunday');
  layer.dispose();
}

// Kevin, 2026-12-09, riding the State Street car south of Twenty-second on dev: "this guy ... just
// blends through the wall", "I saw inside his head while he was changing over for the next stop",
// "this carriage came up behind me ... it would reappear right on top of us ... chase us", "the
// wagons should move for the trains", "frame jumpiness". Each held here, against the module itself.
{
  const { createTransitRide } = await import(new URL('renderers/web/js/transit-ride.js', here).href);
  const { footprintOfPose } = await import(new URL('renderers/web/js/team-drive.js', here).href);
  const { overlaps } = await import(new URL('renderers/web/js/transport-crossings.js', here).href);
  const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  // 1, 2: the crew's walk through the car at a line end, for either end the car came in by
  for (const came of [-1, 1]) {
    const from = R.crewPlaces(car, came), to = R.crewPlaces(car, -came), door = car.body_m / 2;
    const first = R.crewChange(car, came, 0), last = R.crewChange(car, came, 1);
    for (const who of ['driver', 'conductor']) {
      assert.ok(near(first[who], from[who]) < 1e-9 && near(last[who], to[who]) < 1e-9, `came ${came}: the ${who} sets off from his place and ends at his new one`);
    }
    let prev = first;
    for (let f = 0; f <= 1.0001; f += .005) {
      const w = R.crewChange(car, came, f);
      assert.ok(near(w.driver, w.conductor) >= .45, `came ${came}, f ${f.toFixed(3)}: the driver and the conductor pass each other, not through (${near(w.driver, w.conductor).toFixed(2)} m)`);
      for (const who of ['driver', 'conductor']) {
        assert.ok(near(w[who], prev[who]) < .1, `came ${came}: the ${who} walks, he does not jump`);
        // through the end door (0.62 m wide), not the end wall beside it
        if (Math.abs(Math.abs(w[who].z) - door) < .08) assert.ok(Math.abs(w[who].x) <= .1, `came ${came}: the ${who} goes through the door (x ${w[who].x.toFixed(2)})`);
        // never onto a visitor riding either platform
        for (const sigma of [-1, 1]) assert.ok(near(w[who], R.riderSpot(car, sigma)) >= .55, `came ${came}, f ${f.toFixed(3)}: the ${who} keeps off a visitor on the ${sigma > 0 ? '+z' : '-z'} platform (${near(w[who], R.riderSpot(car, sigma)).toFixed(2)} m)`);
      }
      prev = w;
    }
    for (const sigma of [-1, 1]) for (const who of ['driver', 'conductor']) assert.ok(near(from[who], R.riderSpot(car, sigma)) >= .7, 'a crewman stands clear of a riding visitor');
  }
  assert.ok(R.EYE_CLEAR_M >= .4 && /< EYE_CLEAR_M[^\n]*actor\.root\.visible = false/.test(fs.readFileSync(new URL('renderers/web/js/horse-railway-1871.js', here), 'utf8')), 'a crewman about the eye is not drawn');

  // 3c: the car's ends are closed above the eaves: nothing seen through a car from behind it
  {
    const body = R.carGeometry(car, doc.companies.ccr.livery, doc.gauge_m, { wheels: false });
    const mesh = new THREE.Mesh(body, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    const ray = new THREE.Raycaster();
    let through = 0;
    for (const s of [-1, 1]) for (let y = 2.3; y <= 3.1; y += .05) for (let x = -.9; x <= .9; x += .1) {
      if (Math.abs(x) > .65 && y > 2.62 + (1.12 - Math.abs(x)) * .3) continue;   // over the roof's arch: the sky
      ray.set(new THREE.Vector3(x, y, s * 6), new THREE.Vector3(0, 0, -s)); ray.far = 6;
      if (!ray.intersectObject(mesh).length) through++;
    }
    assert.equal(through, 0, `no sight line through the car's end under its roof (${through} open)`);
    body.dispose();
  }

  // a mounted railway with crews (the people layer's figures stood in for) and a lettering canvas
  const fakeCanvas = !globalThis.document;
  if (fakeCanvas) {
    const nothing = new Proxy(function () {}, { get: (t, k) => (k === 'measureText' ? () => ({ width: 10 }) : nothing), apply: () => nothing, set: () => true });
    globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => nothing, style: {} }) };
  }
  const mountRide = async ({ detail = 'full', blockers = () => [], date = '1871-10-08' } = {}) => {
    const crew = [];
    const humans = { createActor: (instance) => { const a = { instance, root: new THREE.Group(), lod: 3, pending: false, e: 0, n: 0,
      update() { const at = this.tow?.(); if (at) { this.e = at.e; this.n = at.n; } this.root.visible = true; }, dispose() {} }; crew.push(a); return a; } };
    const layer = await R.mountHorseRailway1871({ dataBase: here, doc, height: () => 3.23, hour: () => 15, date: () => date, detail: () => detail, humans: () => humans, blockers });
    return { layer, crew };
  };
  const clockAt = (sv, want) => {
    const path = R.pathOf(sv.loop, true), tt = R.createTimetable({ ...sv, length_m: path.length }, car);
    for (let t = 0; t < tt.period; t += .25) { const p = tt.place(t + 30); if (want(p, path)) return { t, path }; }
    throw Error(`${sv.id}: no such moment`);
  };
  const settle = async (layer, cam) => { for (let i = 0; i < 6; i++) { layer.update(0, cam); await new Promise(r => setTimeout(r, 20)); } };

  // 1, 2, 4: riding State Street's southern car in to its Twenty-second Street end and out again, the
  // eye never jumps or swings, and no crewman comes within half a metre of it
  for (const end of ['a', 'b']) {
    const sv = doc.services.find(x => x.id === 'state_street_south');
    const { layer, crew } = await mountRide();
    const L = R.pathOf(sv.loop, true).length, target = end === 'a' ? L - 120 : sv.cusp_m[1] - 120;
    const { t, path } = clockAt(sv, p => !p.dwell && !p.hold && Math.abs(p.s - target) < 1);
    layer.setClock(t);
    const p0 = path.at(target), cam = new THREE.Vector3(p0.e + 3, 5, -p0.n);
    await settle(layer, cam);
    const id = `horse-car:${sv.id}:0`, bc = layer.boardable(p0.e, p0.n, 40).find(c => c.id === id);
    assert.ok(bc, `${end}: the car is built to board`);
    const walker = { state: { e: bc.e - Math.sin(bc.yaw) * 2.9 + Math.cos(bc.yaw) * 2, n: bc.n + Math.cos(bc.yaw) * 2.9 + Math.sin(bc.yaw) * 2, eyeY: 5, pitch: 0, flying: false, yaw: 0 },
      get bearingDeg() { return ((-this.state.yaw * 180 / Math.PI) % 360 + 360) % 360; }, apply() {}, teleport() {} };
    // T-4170: the ride's views and the step aboard glide on this frame clock, never the runner's
    // wall clock, so a slow CI runner and a fast laptop measure the same ride; the walker's bearing
    // follows its yaw as the walk's does
    let clock = 0;
    const ride = createTransitRide({ sources: () => [layer], now: () => clock });
    ride.aim(walker.state.e, walker.state.n);
    assert.equal(ride.target?.id, id);
    ride.thing.actions.off[0].steps[0].run(0);
    const dt = 1 / 15;
    let prev = null, jump = 0, turn = 0, closest = 9, stood = 0, sj = 0, st = 0;
    for (let f = 0; f < 15 * 330; f++) {
      clock += dt;
      layer.update(dt, cam);
      assert.ok(ride.hold(walker, { eyeHeight: 1.6 }), `${end}: still aboard after ${(f * dt).toFixed(1)} s`);
      cam.set(walker.state.e, walker.state.eyeY, -walker.state.n);
      if (layer.snapshot().built.find(x => `horse-car:${x.id}` === id)?.dwell) stood += dt;
      if (prev) {
        const j = Math.hypot(walker.state.e - prev.e, walker.state.n - prev.n), tn = Math.abs((((walker.state.yaw - prev.yaw) * 180 / Math.PI + 540) % 360) - 180);
        if (ride.stepping) { sj = Math.max(sj, j); st = Math.max(st, tn); } else { jump = Math.max(jump, j); turn = Math.max(turn, tn); }
      }
      prev = { e: walker.state.e, n: walker.state.n, yaw: walker.state.yaw };
      for (const a of crew) if (a.root.parent && a.root.visible && a.instance.id.includes(`${sv.id}:0`)) closest = Math.min(closest, Math.hypot(a.e - walker.state.e, a.n - walker.state.n));
    }
    assert.ok(stood > tt_stand(sv) - 2, `${end}: the ride took in the whole stand at the line end (${stood.toFixed(0)} s)`);
    assert.ok(jump < car.speed_m_s * dt + .03, `${end}: the eye moves with the car, never jumps (${jump.toFixed(3)} m in a frame)`);
    assert.ok(turn < 1.5, `${end}: the eye turns through the run's bends, never by a whole bend in a frame (${turn.toFixed(2)} deg)`);
    // the step aboard is its own walked glide (board-way.js), measured apart from the ride: never a cut
    assert.ok(sj < .25 && st < 20, `${end}: the step aboard is walked, never cut (${sj.toFixed(3)} m, ${st.toFixed(1)} deg in a frame)`);
    assert.ok(closest >= .5, `${end}: no crewman comes within half a metre of a riding visitor (${closest.toFixed(2)} m)`);
    layer.dispose();
  }
  function tt_stand(sv) { const path = R.pathOf(sv.loop, true); return R.createTimetable({ ...sv, length_m: path.length }, car).stand; }

  // 3a, 3b, 4: a ridden State Street car held again and again by a team on its track: the car behind
  // it never closes up on it (nor runs through it), the ridden car pulls up and gets away gradually,
  // and it is never put away while ridden
  {
    const sv = doc.services.find(x => x.id === 'state_street');
    let me = null, blocking = false;
    const team = () => (blocking && me ? [[footprintOfPose({ e: me.e + Math.sin(me.yaw) * 8, n: me.n - Math.cos(me.yaw) * 8, yaw: me.yaw }, [-.5, -.5, .5, .5], 0)]] : []);
    const { layer } = await mountRide({ blockers: team });
    const { t, path } = clockAt(sv, p => !p.dwell && p.leg === 'out' && Math.abs(p.s - 600) < 1);
    layer.setClock(t);
    const p0 = path.at(600), cam = new THREE.Vector3(p0.e, 5, -p0.n);
    await settle(layer, cam);
    const id = `horse-car:${sv.id}:0`, dt = 1 / 15;
    let gap = 1e9, dv = 0, held = 0, lastSpeed = null;
    for (let f = 0; f < 15 * 300; f++) {
      blocking = (f * dt) % 30 < 24;
      layer.update(dt, cam);
      const seat = layer.seat(id);
      assert.ok(seat, `the ridden car is drawn at ${(f * dt).toFixed(1)} s`);
      cam.set(seat.e, seat.y + 1.6, -seat.n);
      const snap = layer.snapshot(), mine = snap.built.find(x => `horse-car:${x.id}` === id);
      me = mine;
      if (mine.held) held += dt;
      if (lastSpeed !== null) dv = Math.max(dv, Math.abs(seat.speed - lastSpeed));
      lastSpeed = seat.speed;
      const at = layer.places().find(x => `horse-car:${x.id}` === id);
      for (const o of layer.places()) if (o.id !== at.id && o.id.startsWith(`${sv.id}:`)) gap = Math.min(gap, Math.hypot(o.e - at.e, o.n - at.n));
    }
    assert.ok(held > 100, `the car was held by the team on its track (${held.toFixed(0)} s)`);
    assert.ok(gap > 2.4, `no other State Street car comes onto the ridden one (${gap.toFixed(2)} m: only a car passing on the other track)`);
    assert.ok(dv <= car.speed_m_s * dt / R.BRAKE_S + 1e-3, `it pulls up and gets away over ${R.BRAKE_S} s, never in a frame (${dv.toFixed(3)} m/s in a frame)`);
    // the car ridden is kept even past the reach and the cap (Light keeps two)
    const far = new THREE.Vector3(cam.x + 600, 5, cam.z);
    for (let f = 0; f < 30; f++) { layer.update(dt, far); assert.ok(layer.seat(id), 'the ridden car is never put away'); }
    layer.dispose();
  }

  // 3d: a car under way claims its way ahead from the town's teams; it waits only for a team on its
  // track now, never for where a team's round would take it
  {
    const sv = doc.services.find(x => x.id === 'state_street');
    let ahead = null;
    const { layer } = await mountRide({ blockers: () => (ahead ? [ahead] : []) });
    const { t, path } = clockAt(sv, p => !p.dwell && p.leg === 'out' && Math.abs(p.s - 600) < 1 && p.speed > 2);
    layer.setClock(t);
    const p0 = path.at(600), cam = new THREE.Vector3(p0.e, 5, -p0.n);
    await settle(layer, cam);
    for (let f = 0; f < 3; f++) layer.update(1 / 30, cam);
    const id = `horse-car:${sv.id}:0`;
    const mine = layer.snapshot().built.find(x => `horse-car:${x.id}` === id);
    const ob = layer.obstacles().find(o => o.id === id);
    const fwd = [Math.sin(mine.yaw), -Math.cos(mine.yaw)], nose = car.horse_ahead_m + 1.4;
    const dot = (d) => { const e = mine.e + fwd[0] * d, n = mine.n + fwd[1] * d; return { corners: [[e - .1, n - .1], [e + .1, n - .1], [e + .1, n + .1], [e - .1, n + .1]], w: e - .1, e: e + .1, s: n - .1, n: n + .1 }; };
    assert.ok(overlaps(ob.print, dot(nose + R.GIVE_WAY_M - .5)), 'a town team keeps out of the way a moving car is about to take');
    // a team's footprint 1.5 s on (town-transport.js footprintsAhead) in the car's way, but not now
    ahead = [dot(60), dot(nose + 2)];
    for (let f = 0; f < 10; f++) layer.update(1 / 30, cam);
    assert.equal(layer.snapshot().built.find(x => `horse-car:${x.id}` === id).held, null, 'the car does not stop for where a team will be');
    ahead = [dot(nose + 2), dot(nose + 2)];
    for (let f = 0; f < 10; f++) layer.update(1 / 30, cam);
    assert.equal(layer.snapshot().built.find(x => `horse-car:${x.id}` === id).held, 'a team', 'it pulls up for a team standing on its track');
    layer.dispose();
  }
  // T-4170 (L5): an omnibus gives way to a horse car where its round crosses the car's track. At State
  // and Lake Streets, ten minutes of a weekday afternoon: the Tremont House omnibus pulls up for the State
  // Street cars (a coming one, and one standing at its Lake Street end), and no omnibus body is ever
  // over a car's.
  {
    const { layer } = await mountRide({ date: '1871-10-06' });
    const cam = new THREE.Vector3(828, 4, 118);
    const rect = (c, L, W) => { const fe = Math.sin(c.yaw), fn = -Math.cos(c.yaw); return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, k]) => [c.e + fe * a * L / 2 - fn * k * W / 2, c.n + fn * a * L / 2 + fe * k * W / 2]); };
    const apart = (A, B) => [A, B].some((P) => P.some((a, k) => { const q = P[(k + 1) % P.length], nx = q[1] - a[1], ny = a[0] - q[0];
      const x = A.map((v) => v[0] * nx + v[1] * ny), y = B.map((v) => v[0] * nx + v[1] * ny); return Math.max(...x) < Math.min(...y) || Math.max(...y) < Math.min(...x); }));
    let waited = 0, over = 0, buses = 0;
    for (let f = 0; f < 6000; f++) {
      layer.update(.1, cam);
      if (f % 10 === 0) await new Promise(r => setTimeout(r, 1));
      if (f % 5) continue;
      const b = layer.snapshot().built, om = b.filter(c => c.kind === 'omnibus'), cars = b.filter(c => c.kind === 'car');
      buses += om.length;
      waited += om.filter(c => /horse car/.test(c.held ?? '')).length;
      for (const o of om) for (const c of cars) if (!apart(rect(o, bus.body_m, bus.width_m), rect(c, car.body_m, car.width_m))) over++;
    }
    assert.ok(buses > 0, 'the Tremont House omnibus came by State and Lake');
    assert.ok(waited > 0, 'the omnibus never pulled up for a horse car');
    assert.equal(over, 0, `an omnibus drove over a horse car (${over} moments)`);
    layer.dispose();
  }
  if (fakeCanvas) delete globalThis.document;
}

console.log(`test_horse_railway_1871: ${bus.runs.length} omnibus runs, ${doc.departures.length} departure points`);
console.log(`test_horse_railway_1871: ok (${doc.sections.length} sections, ${doc.services.length} car lines, ${cells.length} track cells, ${tris} triangles)`);
