// SPDX-License-Identifier: GPL-3.0-or-later
/** T-3690: the 1871 city's people are put on its walks (renderers/web/js/town-1871.js), and the
 * people file, its drivers and their wagons agree. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { placeTown1871, walkIndex } from '../renderers/web/js/town-1871.js';
import { expandInside, templateSpanAt } from '../renderers/web/js/human-days.js';

// A street running north, its walk on the east side, a building behind the walk.
const walk = { id: 'w', kind: 'walk', a: [10, 0], b: [10, 200], width_m: 3, y: 3.32 };
const road = { id: 'r', kind: 'road', a: [0, 0], b: [0, 200], width_m: 16, y: 3.23 };
const house = { e: 16, n: 100, w: 6, d: 10 };
const city = {
  doc: { walk_surfaces: [walk, road] },
  containsBuilding: (e, n, pad = 0) => Math.abs(e - house.e) < house.w / 2 + pad && Math.abs(n - house.n) < house.d / 2 + pad,
  floorHeight: (e, n) => (Math.abs(e - 10) <= 1.5 ? 3.32 : Math.abs(e) <= 8 ? 3.23 : null),
};
const inside = {
  homes: { hh_a: 'the A house', hh_far: 'the far house' },
  people: [
    { person: 'p1', home: 'hh_a', near: [14, 98], asset_id: 'x', routine: 'r' },
    { person: 'p2', home: 'hh_a', near: [14, 98], asset_id: 'x', routine: 'r' },
    { person: 'p3', home: 'hh_far', near: [5000, 5000], asset_id: 'x', routine: 'r' },
  ],
  care: [],
};
const { doors, census } = placeTown1871(inside, city);
// T-4023: the census also counts the yards, their hands and the walks to work (none here).
assert.deepEqual(census, { households: 2, placed: 1, dropped: 1, faces: 1, workplaces: 0, unplaced_work: 0, river: 0, river_unplaced: 0,
  yards: 0, yard_hands: 0, walks_to_work: 0 }, 'one household placed at a building face, one with no walk dropped');
assert.equal(inside.people.length, 2, 'the household with no walk is not drawn');
const [s] = doors.structures;
assert.equal(s.structure, 'hh_a');
assert.equal(s.name, 'the A house');
const [door] = s.doors;
assert(door.leaf.local_e > 11 && door.leaf.local_e < 13.1, `the door is on the building's face behind the walk (${door.leaf.local_e})`);
assert(door.step.local_e < door.leaf.local_e, 'its step is toward the street');
assert(Math.abs(door.outward_deg - 270) < 1, `it opens toward the street (${door.outward_deg})`);
const onWalk = ([e, n]) => Math.abs(e - 10) <= 1.5 + 1e-9 && n >= 0 && n <= 200;
for (const p of inside.people) {
  assert.equal(p.door, 'hh_a:front');
  for (const [k, q] of Object.entries(p.points)) assert(onWalk(q), `${p.person} ${k} ${q} is on the walk`);
}
assert.notDeepEqual(inside.people[0].points.front, inside.people[1].points.front, 'two of a household do not stand on one spot');
assert.equal(walkIndex([road]).rows.length, 0, 'only walks are indexed');

// T-3553: a place of business down town has its own door on its walk; who works there stands and
// walks on that walk, and one whose place finds no walk keeps their day at home.
{
  const inside2 = {
    homes: { hh_a: 'the A house' },
    workplaces: { wk_a: { name: 'a store on Test Street', near: [13, 160] }, wk_far: { name: 'nowhere', near: [9000, 9000] } },
    people: [
      { person: 'q1', home: 'hh_a', near: [14, 98], asset_id: 'x', routine: 'r_town', work: 'wk_a' },
      { person: 'q2', home: 'hh_a', near: [14, 98], asset_id: 'x', routine: 'r_town', work: 'wk_far' },
    ],
    care: [],
  };
  const placed = placeTown1871(inside2, city);
  assert.equal(placed.census.workplaces, 1, 'the place of business on the walk is placed');
  assert.equal(placed.census.unplaced_work, 1, 'the one with no walk is let go');
  const shop = placed.doors.structures.find((x) => x.structure === 'wk_a');
  assert(shop && shop.name === 'a store on Test Street' && Math.abs(shop.doors[0].leaf.local_n - 160) < 7, 'its door is on its own walk');
  const [q1, q2] = inside2.people;
  assert(onWalk(q1.points.work) && onWalk(q1.points.work_end), 'before it and its stretch are on the walk');
  assert(Math.abs(q1.points.work[1] - 160) < 7, 'they stand before their place of business, not their home');
  assert.equal(q2.work, undefined, 'a place with no walk: the day is kept at home');
}

// T-3553 (the owner, 2026-12-09: "There were 4 kids crouched together ... I think there is supposed to
// be some marble playing"): a household's children at play kneel round one marbles ring on the walk
// before their door, a seat's distance from its middle and turned to it, a body's width apart; more
// than five make a second ring along the walk; their play stays at the ring (no `front_end`).
{
  const { PLAY_RING } = await import('../renderers/web/js/human-tasks.js');
  const kids = (n, home) => Array.from({ length: n }, (_, i) => ({ person: `${home}_k${i}`, home, near: [14, 98], asset_id: 'x', routine: 'child' }));
  const inside3 = { homes: { hh_a: 'the A house' }, people: [...kids(4, 'hh_a'), { person: 'grown', home: 'hh_a', near: [14, 98], asset_id: 'x', routine: 'r' }], care: [] };
  const placed = placeTown1871(inside3, city);
  assert.equal(placed.standing.rings, 1, 'four children: one ring');
  const four = inside3.people.filter((p) => p.routine === 'child');
  const [ce, cn] = four[0].play_ring;
  for (const p of four) {
    assert.deepEqual(p.play_ring, [ce, cn], `${p.person} plays at the household's one ring`);
    const [e, n, h] = p.points.front;
    assert(Math.abs(Math.hypot(e - ce, n - cn) - PLAY_RING.seat_m) < 0.02, `${p.person} kneels a seat's distance from the ring`);
    const to = ((Math.atan2(ce - e, cn - n) * 180) / Math.PI + 360) % 360;
    assert(Math.abs(((h - to + 540) % 360) - 180) < 1, `${p.person} is turned to the ring (${h} vs ${to.toFixed(1)})`);
    assert(onWalk([e, n]), `${p.person} kneels on the walk (${e}, ${n})`);
    assert.equal(p.points.front_end, undefined, `${p.person}'s play stays at the ring`);
    for (const o of four) if (o !== p) assert(Math.hypot(o.points.front[0] - e, o.points.front[1] - n) >= PLAY_RING.apart_m - 0.02, 'players a body\'s width apart');
  }
  assert(inside3.people.find((p) => p.person === 'grown').points.front_end, 'a grown-up keeps their walk along the front');
  const inside4 = { homes: { hh_a: 'the A house' }, people: kids(7, 'hh_a'), care: [] };
  assert.equal(placeTown1871(inside4, city).standing.rings, 2, 'seven children: two rings');
  assert(new Set(inside4.people.map((p) => p.play_ring.join())).size === 2 && inside4.people.every((p) => onWalk(p.points.front)), 'each ring on the walk');
}

// T-3553 (the owner, 2026-12-09: "In 1871 scene I saw a person standing in a cart, they broke the whole
// cart and walked through it"): nobody's place is in a parked vehicle or the river front's goods; each
// is moved out to clear ground, and those things go to the people layer as walls to keep out of.
{
  const { standingThings1871, thingIndex } = await import('../renderers/web/js/town-1871.js');
  // A dray in a dock yard, heading 0: it lies along its side (east), bed 1.85 m back, shafts to 4.3 m.
  const [dray] = standingThings1871({ props: { yard: [{ kind: 'wagon', e: 0, n: 0, heading_deg: 0, w: 2, d: 4.6 }] } });
  const es = dray.pts.map((q) => q[0]), ns = dray.pts.map((q) => q[1]);
  assert(Math.min(...es) < -1.8 && Math.max(...es) > 4.2 && Math.max(...ns) < 1 && Math.min(...ns) > -1, `a dock-yard dray lies along its side (${JSON.stringify(dray.pts)})`);
  // A parked farm-box wagon heading north: its bed and wheels, not a point.
  const [wagon] = standingThings1871({ parked: [{ id: 'w', model: 'farm_box_w01', at_local_enu_m: [5, 5], bearing_deg: 0 }] });
  const idx = thingIndex([wagon]);
  assert(idx.blocked(5, 5) && idx.blocked(5, 6.5) && idx.blocked(5.8, 3.4) && !idx.blocked(7, 5), 'the wagon\'s body is blocked, beside it is not');
  const out = idx.outOf([5, 5.5, 90]);
  assert(out && !idx.blocked(out[0], out[1]) && out[2] === 90, `a place in the wagon is moved out of it (${out})`);
  // Freight on a quay and goods on a walk: the size each is drawn at, from its seed.
  const goods = standingThings1871({ props: { freight: [{ e: 0, n: 0, heading_deg: 0, goods: 'crates', seed: 1 }], walk_goods: [{ e: 9, n: 9, heading_deg: 0, goods: 'sacks', seed: 2 }] } });
  const span = (t) => [Math.max(...t.pts.map((q) => q[0])) - Math.min(...t.pts.map((q) => q[0])), Math.max(...t.pts.map((q) => q[1])) - Math.min(...t.pts.map((q) => q[1]))];
  const [fw, fd] = span(goods[0]), [gw, gd] = span(goods[1]);
  assert(fw >= 2.4 && fw <= 4.8 && fd >= 1.6 && fd <= 3.2, `quay freight is a pile 2.4-4.6 m by 1.6-3 m (${fw}, ${fd})`);
  assert(gw >= 1.8 && gw <= 3.2 && gd >= 0.9 && gd <= 1.6, `walk goods are a pile 1.8-3 m by 0.9-1.4 m (${gw}, ${gd})`);
  // At placement: a worker whose place before the door falls in a wagon at the walk is moved out of it,
  // and the wagon goes with the doors as a wall the people layer keeps everyone out of.
  const inside5 = { homes: { hh_a: 'the A house' }, people: [{ person: 'r1', home: 'hh_a', near: [14, 98], asset_id: 'x', routine: 'r' }], care: [] };
  const probe = structuredClone(inside5);
  placeTown1871(probe, city);
  const [fe, fn] = probe.people[0].points.front;
  const parked = [{ id: 'cart', model: 'farm_box_w01', at_local_enu_m: [fe, fn], bearing_deg: 0 }];
  const placed = placeTown1871(inside5, city, { parked });
  const q = inside5.people[0].points.front;
  assert(!thingIndex(standingThings1871({ parked })).blocked(q[0], q[1]), `the place before the door is out of the cart (${q})`);
  assert(placed.standing.moved >= 1, 'a place was moved out of the cart');
  const row = placed.doors.structures.find((s) => s.structure === 'standing_things_1871');
  assert(row && row.walls.length === 1 && row.doors.length === 0, 'the cart goes to the people layer as a wall');
  console.log(`standing things 1871: a cart's place moved out (${placed.standing.moved}), children at ${placed.standing.rings} ring(s) PASS`);
}

// The generated file: every person has a template and a home; drivers are out all day; the
// wagons' drivers are those people.
const doc = JSON.parse(fs.readFileSync(new URL('../data/humans/inside_1871.json', import.meta.url)));
assert.equal(doc.format, 'chicago4d_inside_only_v2');
// T-3553: and the river's hands (some 880 aboard the moored hulls, at their gangways and on the bridges).
assert(doc.people.length > 3000 && doc.people.length < 4700, `${doc.people.length} people, bounded by the census at the 1835 scale`);
const homes = new Set(Object.keys(doc.homes));
for (const p of doc.people) {
  assert(doc.routines[p.routine], `${p.person} has a routine`);
  assert(homes.has(p.home) && Array.isArray(p.near), `${p.person} has a home and a place`);
}
expandInside(doc);
const at = (p, h) => templateSpanAt(doc.routines[p.routine], { ...p, points: { front: [0, 0, 0], front_end: [1, 0], stroll: [0, 0, 0], stroll_end: [1, 0] } }, '1871-10-08', h);
const out16 = doc.people.filter((p) => { const s = at(p, 16); return s && !s.indoors; }).length;
assert(out16 / doc.people.length > 0.5, `most are out of doors at four on the Sunday (${out16})`);
const drivers = doc.people.filter((p) => p.drives);
const loops = JSON.parse(fs.readFileSync(new URL('../data/transport/driven/loops.json', import.meta.url))).rows.filter((r) => r.scene === '1871');
assert.equal(drivers.length, loops.length, 'one carded driver a wagon');
for (const r of loops) {
  const d = drivers.find((p) => p.drives === r.id);
  assert(d && r.person_id === d.person && r.driver_asset === d.asset_id, `${r.id} is driven by its carded man`);
  assert(at(d, 16).away && at(d, 12).away, `${d.person} is out with his team, not at home or in the crowd`);
  assert.deepEqual(r.stops, [], `${r.id} stands at no door`);
}
// T-3553 (the owner, 2026-11-30: State Street on a July afternoon "not many people"): on a working
// day before the fire the business streets are crowded with those who work and shop down town;
// the Sunday and the days after the fire are as they were.
const works = doc.workplaces ?? {};
const inTown = ([e, n]) => e > 190 && e < 1140 && n > -970 && n < 20;
const whereAt = (p, date, h) => {
  const s = templateSpanAt(doc.routines[p.routine], { ...p, points: { front: [...p.near, 0], front_end: p.near, stroll: [...p.near, 0], stroll_end: p.near,
    ...(p.work ? { work: [...works[p.work].near, 0], work_end: works[p.work].near } : {}) } }, date, h);
  return s && !s.indoors && !s.away ? [s.at.local_e, s.at.local_n] : null;
};
const townAt = (date, h) => doc.people.filter((p) => { const q = whereAt(p, date, h); return q && inTown(q); }).length;
for (const p of doc.people) {
  if (!p.work) continue;
  // T-3553: a river hand's place is a hull at her quay or a swing bridge, his week the river's.
  if (p.river_routine) assert(works[p.work] && (works[p.work].vessel || works[p.work].bridge) && /_river$/.test(p.routine) && doc.routines[p.river_routine], `${p.person} works on the river`);
  // T-4023: a trade's working week goes to its own workplace (the directory's, a listed place of the
  // calling, a building going up, a yard or a beat): a reconstructed one within about two miles of
  // home, a printed one wherever the book prints it.
  else if (!/_town$/.test(p.routine)) {
    const w = works[p.work];
    // T-4023: and the hands of the yards, freight houses, elevators and mills, and the dray stands' men.
    // T-4172 (L10): and the section gangs on the track by the freight houses.
    assert(w && /_(shop|porter|dray|carpenter|mason|hod|lumber|coal|cooper|works|office|police|newsboy|freight|elevator|mill|dray_stand|track)$/.test(p.routine), `${p.person} has a trade's week and a place for it (${p.routine})`);
    if (!/_newsboy$/.test(p.routine)) assert(Math.hypot(w.near[0] - p.near[0], w.near[1] - p.near[1]) < 9000, `${p.person} walks to work (${p.work})`);
  } else assert(works[p.work] && inTown(works[p.work].near), `${p.person} works at a place down town`);
}
const weekday = townAt('1871-07-15', 15), sunday = townAt('1871-10-08', 15), after = townAt('1871-10-09', 15);
assert(weekday > 700, `a July weekday afternoon has the business streets crowded (${weekday} out down town)`);
assert(after < 250, `the day after the fire nobody goes to business in the ashes (${after} out down town)`);
for (const [k, variants] of Object.entries(doc.routines)) {
  for (const date of ['1871-10-08', '1871-10-09', '1871-10-12']) {
    const v = variants.find((x) => !x.dates || (date >= x.dates.from && date <= x.dates.to));
    // T-3553: on the Sunday the river's hands keep their hulls and bridges, all below or in by the evening.
    if (/_river$/.test(k) && date === '1871-10-08') {
      assert(v.spans.filter((sp) => sp.to > 19.25).every((sp) => sp.indoors), `${k} on the fire's Sunday is below or in by the evening, before the fire`);
      continue;
    }
    assert(!v.spans.some((sp) => sp.where === 'work' || sp.at === 'work'), `${k} on ${date} (the fire and the days after) keeps nobody at a place of business`);
  }
}
// T-4023: the yards' hands work on their yard's ground and come and go by its house's door; a dray
// stand's men carry to the pile at its tail; and one who lives within a short walk of work walks
// there along the streets at the end of "walking to work", never across the blocks.
const yardHands = doc.people.filter((p) => doc.workplaces[p.work]?.yard);
assert(yardHands.length > 60 && new Set(yardHands.map((p) => p.work)).size > 15, `the yards, freight houses, elevators and mills have their hands (${yardHands.length})`);
for (const p of yardHands) {
  const y = doc.workplaces[p.work].yard;
  assert(y.door?.leaf && y.spots.length >= 2 && y.piles.length === y.spots.length, `${p.work} has a door, places and piles`);
}
const standMen = doc.people.filter((p) => Array.isArray(doc.workplaces[p.work]?.pile));
assert(standMen.length > 20, `men load the drays standing at the doors (${standMen.length})`);
const walkers = doc.people.filter((p) => Array.isArray(p.commute));
assert(walkers.length > 100, `some walk to work (${walkers.length})`);
{
  // A walker whose working day has a walk to work in it (a dray-stand man has none: he stands at the
  // stand all day), so the pick does not hang on which household the directory lists first (T-4117).
  const w = walkers.find((p) => /_(shop|porter|lumber|works|dray_stand|carpenter)$/.test(p.routine)
    && p.commute.length && doc.routines[p.routine].find((v) => !v.dates).spans.some((sp) => sp.commute === 'to'));
  const pts = { front: [0, 0, 0], front_end: [1, 0], stroll: [0, 0, 0], stroll_end: [1, 0], work: [50, 50, 90], work_end: [55, 50] };
  const e = { ...w, points: pts, walkTo: w.commute };
  const spans = doc.routines[w.routine].find((v) => !v.dates).spans;
  const go = spans.find((sp) => sp.commute === 'to');
  const late = templateSpanAt(doc.routines[w.routine], e, '1871-07-14', go.to - 0.01 + (Number(w.shift) || 0));
  const early = templateSpanAt(doc.routines[w.routine], e, '1871-07-14', go.from + 0.01 + (Number(w.shift) || 0));
  assert(late.activity === 'walk' && late.once && late.via.length === w.commute.length && late.to_point.local_e === 50, `${w.person} walks to work by the streets`);
  assert(early.indoors && !early.away, `${w.person} is at home until it is time to go`);
  const far = templateSpanAt(doc.routines[w.routine], { ...e, walkTo: undefined }, '1871-07-14', go.to - 0.01 + (Number(w.shift) || 0));
  assert(far.indoors && far.away, 'without a short way the walk to work is off the scene');
}
console.log(`T-4023: ${yardHands.length} hands at ${new Set(yardHands.map((p) => p.work)).size} yards, ${standMen.length} at the dray stands, ${walkers.length} walk to work`);
console.log(`town people 1871: ${doc.people.length} people placed on the walks at run time; ${out16} out at 16:00; ${loops.length} wagons each led by its carded driver; down town at 15:00 ${weekday} on a July Saturday, ${sunday} on the Sunday, ${after} the day after the fire PASS`);

// The teams read the roadway alone, never a walk laid across it.
{
  const { roadHeightOf } = await import('../renderers/web/js/town-1871.js');
  const at = roadHeightOf([{ kind: 'road', a: [0, -100], b: [0, 100], width_m: 20, y: 3.23 },
    { kind: 'walk', a: [-20, 11], b: [20, 11], width_m: 3, y: 3.32 }]);
  assert.equal(at(0, 11), 3.23, 'a crossing walk is not the roadway');
  assert.equal(at(30, 0), null, 'off the roadway, no reading');
  const ctx = JSON.parse(fs.readFileSync(new URL('../data/context/1871.json', import.meta.url)));
  const road = roadHeightOf(ctx.walk_surfaces);
  const { routeFor } = await import('../renderers/web/js/transport-loop.js');
  // A team routed under the river (T-3887) reads the tunnel's own roadway there;
  // everywhere else it keeps to the one level street roadway.
  const { createTunnelWalk } = await import('../renderers/web/js/tunnels-1871-walk.js');
  const tunnelWalk = createTunnelWalk(JSON.parse(fs.readFileSync(new URL('../data/tunnels/1871.json', import.meta.url))));
  for (const r of loops) {
    const route = routeFor(r.route), ys = new Set();
    let under = 0;
    for (let s = 0; s < route.length; s += 2) {
      const p = route.at(s);
      if (r.tunnel_floor && tunnelWalk.roadFloor(p.e, p.n) != null) { under++; continue; }
      ys.add(road(p.e, p.n));
    }
    assert(!ys.has(null) && ys.size === 1, `${r.id} runs on one level roadway the whole way round (${[...ys]})`);
    assert(!r.tunnel_floor || under > 0, `${r.id} is routed through a tunnel and reaches it`);
  }
}
