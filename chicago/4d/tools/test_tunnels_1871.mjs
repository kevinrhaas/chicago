/**
 * test_tunnels_1871.mjs — T-3887: the 1871 river tunnels, the Lake Tunnel and the crib are
 * walked as the sources build them (renderers/web/js/tunnels-1871-walk.js on
 * data/tunnels/1871.json). Run from chicago/4d: node tools/test_tunnels_1871.mjs
 *
 * Checks that a visitor:
 *   - goes down an open approach on its ramp from the street, at the documented grade, and is
 *     kept off its railing from the street beside it;
 *   - walks the covered way below the street while the street over it stays the street's;
 *   - walks the Lake Tunnel under its crown, rides its railway from the shore shaft to the crib's
 *     and back, and rides a cage up the crib's shaft onto its deck, and off the deck no further;
 * and that the fire night's crowd goes through the LaSalle Street tunnel northward under the
 * river on a path that carries its own floor.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTunnelWalk, profileAt, tunnelCrowd, crowdShare, fireMinute, insidePoly } from '../renderers/web/js/tunnels-1871-walk.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const doc = JSON.parse(readFileSync(path.join(HERE, '../data/tunnels/1871.json'), 'utf8'));
let failed = 0;
const ok = (cond, msg) => { if (!cond) { failed++; console.log(`FAIL ${msg}`); } else console.log(`ok   ${msg}`); };
const near = (a, b, tol = 0.02) => Math.abs(a - b) <= tol;

const walk = createTunnelWalk(doc);
const street = doc.street_y;
const [wash, lasalle] = walk.rivers;
ok(wash.t.id === 'washington_street_tunnel_1871' && lasalle.t.id === 'lasalle_street_tunnel_1871', 'both river tunnels are read');

/** Walk a visitor from (e, n) by (de, dn) a frame for `frames` frames, as walker.js does. */
function stroll(e, n, de, dn, frames, y0) {
  let y = y0;
  for (let i = 0; i < frames; i++) {
    const e0 = e, n0 = n;
    e += de; n += dn;
    const held = walk.clamp(e, n, y, 0.34, e0, n0);
    if (held) { e = held.e; n = held.n; }
    const f = walk.floorAt(e, n, y);
    y = f ?? street;
  }
  return { e, n, y };
}

for (const r of walk.rivers) {
  const name = r.t.name;
  // Down the ramp from the street end: the floor follows the documented grade.
  const s = 40, [e, n] = r.f.world(s, 0);
  ok(near(walk.floorAt(e, n, street), street - s / r.t.grade, 0.01), `${name}: ${s} m down the approach the floor is 1 in ${r.t.grade} below the street`);
  // Walked in from the street end, a visitor reaches the portal's foot below the street.
  const [ea, na] = r.f.world(-3, 0.5), [eb, nb] = r.f.world(r.p0 - 3, 0.5);
  const k = 600;
  const end = stroll(ea, na, (eb - ea) / k, (nb - na) / k, k, street);
  ok(end.y < street - 4, `${name}: walked down the approach from the street, the visitor stands ${(street - end.y).toFixed(1)} m below it at the portal`);
  // ... and on through the arch, under the river, and up the other side to the street.
  const [ec, nc] = r.f.world(r.L + 3, r.lanes[1] * 0.0 + r.lanes[0]);
  const [ed, nd] = r.f.world(r.p0 + 1, r.lanes[0]);
  const deep = stroll(end.e, end.n, (ed - end.e) / 200, (nd - end.n) / 200, 200, end.y);
  const through = stroll(deep.e, deep.n, (ec - deep.e) / 4000, (nc - deep.n) / 4000, 4000, deep.y);
  const { s: sEnd } = r.f.local(through.e, through.n);
  ok(sEnd > r.L - 1 && near(through.y, street, 0.15), `${name}: through the covered way and up the far approach to the street (s ${sEnd.toFixed(1)} of ${r.L.toFixed(1)})`);
  // The lowest floor walked is the documented floor under the river.
  ok(near(profileAt(r.t.profile, (r.p0 + r.p1) / 2), r.t.floor_y, 0.01), `${name}: the floor under the river is ${r.t.floor_y.toFixed(2)} m (${((street - r.t.floor_y) / 0.3048).toFixed(0)} ft under the street)`);
  // The street over the covered way stays the street's.
  const [eo, no] = r.f.world((r.p0 + r.p1) / 2 - 40, 0);
  ok(walk.floorAt(eo, no, street) === null, `${name}: a visitor on the street over the covered way stays on the street`);
  ok(near(walk.floorAt(eo, no, street - 8), profileAt(r.t.profile, (r.p0 + r.p1) / 2 - 40), 0.01), `${name}: one below it walks the covered way's floor`);
  // From the street beside the cut, the railing keeps the visitor out.
  const [es, ns] = r.f.world(r.p0 / 2, r.t.passage_w + 4), [et, nt] = r.f.world(r.p0 / 2, 0);
  const side = stroll(es, ns, (et - es) / 300, (nt - ns) / 300, 300, street + 0.15);
  const { x: xs } = r.f.local(side.e, side.n);
  ok(Math.abs(xs) > doc.dress.clear_w / 2 + doc.dress.wall && side.y === street, `${name}: walking at the cut from the street beside it stops at the railing (${xs.toFixed(2)} m off the line)`);
  // Inside, the walls keep the visitor in the cut.
  const [ei, ni] = r.f.world(r.p0 * 0.6, 0), [ej, nj] = r.f.world(r.p0 * 0.6, 20);
  const yIn = walk.floorAt(ei, ni, street);
  const wall = stroll(ei, ni, (ej - ei) / 300, (nj - ni) / 300, 300, yIn);
  ok(Math.abs(r.f.local(wall.e, wall.n).x) < doc.dress.clear_w / 2, `${name}: walking at the wall from inside the cut stays in it`);
  // The figures' ground follows the ramp in an open approach and not elsewhere.
  ok(near(walk.figureFloor(e, n), street - s / r.t.grade, 0.01) && walk.figureFloor(eo, no) === null, `${name}: the town's people stand on the ramp's paving, not over the cut`);
}

// The Lake Tunnel.
const lt = doc.lake_tunnel, lf = walk.lake.frame;
ok(near(lt.length_m, 2 * 1609.344, 1), 'the Lake Tunnel is two miles long');
const mid = lf.world(1600, 0);
const yMid = walk.floorAt(mid[0], mid[1], walk.lake.floor(1600));
ok(near(yMid, walk.lake.floor(1600), 0.01), 'the Lake Tunnel has a floor two thirds of a mile out');
ok(walk.eyeCap(mid[0], mid[1], yMid) <= lt.inside_h - 0.25, 'the eye stoops under the crown (5 ft 2 in inside)');
ok(walk.floorAt(mid[0], mid[1], 3.2) === null, 'over the Lake Tunnel, at the surface, is not the tunnel');
const keyS = lt.keystone_s;
ok(near(keyS, 1.5 * 1609.344, 2), 'the marble block is a mile and a half out');
// Down the shore shaft by its cage, then the ride out and the cage up onto the crib.
const shore = walk.shaftOf('shore'), cribShaft = walk.shaftOf('crib');
let guard = 0;
while (!walk.stepCage(shore, shore.bottom, 0.1) && guard++ < 2000);
ok(near(shore.cage.y, shore.bottom, 1e-6), `the shore cage goes down ${(shore.top - shore.bottom).toFixed(1)} m (about ${((shore.top - shore.bottom) / 0.3048).toFixed(0)} ft)`);
ok(near(walk.floorAt(shore.at[0], shore.at[1], shore.bottom), shore.bottom, 1e-6), 'a visitor in the cage at the foot stands in it');
walk.startRide('shore');
let t = 0;
while (walk.stepRide(0.1) && t < 3000) t += 0.1;
ok(!walk.ride.active && walk.ride.at === 'crib', `the tunnel railway rides out to the crib in ${(t / 60).toFixed(1)} minutes`);
const off = walk.alight();
ok(Math.hypot(off.e - cribShaft.at[0], off.n - cribShaft.at[1]) < cribShaft.r, 'off the car, the visitor stands at the foot of the crib’s shaft');
cribShaft.cage.y = cribShaft.bottom;
guard = 0;
while (!walk.stepCage(cribShaft, cribShaft.top, 0.1) && guard++ < 2000);
ok(near(walk.floorAt(cribShaft.at[0], cribShaft.at[1], cribShaft.top), doc.crib.top_y, 1e-6), 'the crib’s cage comes up level with the deck');
// On the deck, and kept on it.
const deck = [doc.crib.at[0] + 6, doc.crib.at[1] - 6];
ok(near(walk.floorAt(deck[0], deck[1], doc.crib.top_y), doc.crib.top_y, 1e-6), `the crib's deck stands ${(doc.crib.top_y / 0.3048).toFixed(0)} ft over the water`);
const toLake = stroll(deck[0], deck[1], 0.05, -0.05, 800, doc.crib.top_y);
ok(insidePoly(toLake.e, toLake.n, walk.pent), 'walking off the crib’s edge is stopped at its edge');
walk.startRide('crib');
t = 0;
while (walk.stepRide(0.1) && t < 3000) t += 0.1;
ok(walk.ride.at === 'shore', 'and back to the shore');

// The fire night's crowd.
ok(fireMinute('1871-10-09T02:00') === 1560, 'the fire clock counts from midnight before the fire');
ok(crowdShare(lasalle.t.fire, fireMinute('1871-10-08T22:00')) === 0 && crowdShare(lasalle.t.fire, 1560) === 1, 'the LaSalle Street tunnel fills toward 2 a.m. and is empty before the fire crosses the river');
const v = { e: lasalle.t.a[0], n: lasalle.t.a[1] + 200 };
const crowd = tunnelCrowd(walk, { minute: 1560, v, within: 400, wearers: [{ person: 'p1', asset_id: 'man_a' }, { person: 'p2', asset_id: 'woman_a' }] });
const north = crowd.filter((p) => p.person.includes('lasalle'));
ok(north.length > 40, `${north.length} people go through the LaSalle Street tunnel at 2 a.m.`);
ok(north.every((p) => p.path.every((q) => q.length === 3) && p.path[p.path.length - 1][1] > p.path[0][1]), 'every one of them northward, on a path that carries its own floor');
ok(north.every((p) => Math.min(...p.path.map((q) => q[2])) < lasalle.t.floor_y + 0.01), 'and under the river on the covered way’s floor');
ok(north.every((p) => lasalle.f.local(p.path[3][0], p.path[3][1]).x < 0), 'keeping to the right (the east roadway)');
ok(tunnelCrowd(walk, { minute: null, v, within: 400, wearers: [{ person: 'p', asset_id: 'a' }] }).length === 0, 'nobody before the fire');

if (failed) { console.log(`test_tunnels_1871: ${failed} FAILED`); process.exit(1); }
console.log('test_tunnels_1871: ok');
