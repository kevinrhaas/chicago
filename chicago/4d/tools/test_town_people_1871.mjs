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
    assert(w && /_(shop|porter|dray|carpenter|mason|hod|lumber|coal|cooper|works|office|police|newsboy|freight|elevator|mill|dray_stand)$/.test(p.routine), `${p.person} has a trade's week and a place for it (${p.routine})`);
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
