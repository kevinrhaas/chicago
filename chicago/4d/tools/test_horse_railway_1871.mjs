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
const night = await R.mountHorseRailway1871({ dataBase: here, doc, height: () => 3.23, hour: () => 1.5, date: () => '1871-10-09' });
night.update(.016, new THREE.Vector3(830, 4, 300));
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
assert.ok(omni.snapshot().lines.length === doc.services.length + bus.runs.length, 'every omnibus run is a line of the layer');
omni.dispose();
console.log(`test_horse_railway_1871: ${bus.runs.length} omnibus runs, ${doc.departures.length} departure points`);
console.log(`test_horse_railway_1871: ok (${doc.sections.length} sections, ${doc.services.length} car lines, ${cells.length} track cells, ${tris} triangles)`);
