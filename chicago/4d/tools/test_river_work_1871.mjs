// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-3553 (Kevin, 2026-12-01, on the 1871 river front: "i see almost no people along the
 * riverfront, not on boats or tending boats or working outside in any of the buildings"): the
 * river's hands. The moored hulls' decks and gangways are ground (fleet-decks.js, from
 * fleet-model.js's deck plans); every hand's places aboard, at the gangway and on the quay, or on
 * a swing bridge, are found at run time (town-1871.js); and the people file gives every moored
 * hull near the city hands aboard and at her gangway, at the hours and seasons of the port.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export async function resolve(s, c, n) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return n(s, c);
}`)}`, import.meta.url);
const { FLEET_KINDS, fleetDeckPlan } = await import('../renderers/web/js/fleet-model.js');
const { createFleetDecks, GANG_MAX_M } = await import('../renderers/web/js/fleet-decks.js');
const { placeTown1871, bridgePlaces } = await import('../renderers/web/js/town-1871.js');
const { expandInside, templateSpanAt } = await import('../renderers/web/js/human-days.js');

// Every kind's places aboard are on her planking, above the water and below her rigging.
for (const kind of Object.keys(FLEET_KINDS)) {
  const p = fleetDeckPlan(kind);
  for (const [name, [x, z]] of Object.entries(p.places)) {
    const y = p.floor(x, z), y2 = p.floor(x, -z);
    assert(Number.isFinite(y) && y > 0.5 && y < 6, `${kind} ${name} stands on her (${y})`);
    assert(Number.isFinite(y2), `${kind} ${name} on her other side too`);
  }
  assert(Number.isFinite(p.floor(p.door.x, p.door.z)), `${kind}'s way below starts on her deck`);
  assert(Number.isFinite(p.floor(p.gang, p.half(p.gang) - 0.3)), `${kind}'s gangway starts on her deck`);
  assert.equal(p.floor(0, p.B), null, `${kind}: off her side is not her deck`);
}
// A propeller's hands on the hurricane deck stand on its roof, not in the deckhouse.
{
  const p = fleetDeckPlan('propeller');
  assert(p.floor(...p.places.roof.slice(0, 2)) > p.floor(...p.places.deck.slice(0, 2)) + 1.5, 'the propeller\'s roof is the hurricane deck');
}

// A schooner heading east at (0, 0), the bank to her north: water south of n = 7.5, the quay at 1.4 m.
{
  const doc = { vessels: [{ id: 'v1871_t', kind: 'schooner', state: 'moored', e: 0, n: 0, bearing: 90, bank: [0, 30] },
    { id: 'v1871_u', kind: 'tug', state: 'underway', e: 100, n: 0, bearing: 0 }] };
  const decks = createFleetDecks(doc, { isWater: (e, n) => n < 7.5, ground: () => 1.4, blocked: (e, n) => n > 16 });
  assert.equal(decks.census.moored, 1, 'only a moored hull is ground');
  assert.equal(decks.census.gangways, 1, 'her gangway reaches the quay');
  const plan = fleetDeckPlan('schooner');
  assert(Math.abs(decks.at(0, 1) - plan.floor(0, -1)) < 1e-9, 'her deck is her deck\'s height');
  assert.equal(decks.at(0, -30), null, 'the river beside her is not ground');
  const pl = decks.places('v1871_t');
  for (const k of ['deck', 'deck_end', 'bow', 'rail', 'roof', 'roof_end', 'gang']) {
    const y = decks.at(pl[k][0], pl[k][1]);
    assert(Number.isFinite(y) && y > 1, `${k} is aboard (${pl[k]}, ${y})`);
  }
  assert(pl.rail[1] > 0 && pl.roof_end[1] < 0, 'the rail she works is on the quay side, the far rail on the river side');
  assert(pl.quay[1] > 7.5 && pl.quay[1] < 7.5 + 2, `the gangway's quay end is just onto the quay (${pl.quay})`);
  assert(pl.pile[1] > pl.quay[1] + 2 && pl.pile[1] < 16, `the goods are piled up the quay short of the building (${pl.pile})`);
  assert.deepEqual(pl.yard, pl.pile, 'a dock too short for trucking up it: the goods go no further than the pile');
  // A deeper dock: the goods are trucked up it to short of the warehouse wall.
  const deep = createFleetDecks(doc, { isWater: (e, n) => n < 7.5, ground: () => 1.4, blocked: (e, n) => n > 40 }).places('v1871_t');
  assert(deep.yard[1] > deep.pile[1] + 6 && deep.yard[1] < 40 - 1.4, `the warehouse door is up the dock, short of the wall (${deep.yard})`);
  const mid = [(pl.gang[0] + pl.quay[0]) / 2, (pl.gang[1] + pl.quay[1]) / 2];
  const ym = decks.at(...mid);
  assert(ym > 1.3 && ym < plan.deckAt(-plan.L * 0.06) + 0.01, `the gangway runs from her deck down to the quay (${ym})`);
  assert(Math.abs(pl.quay[2] - 180) < 1, 'on the quay a hand faces her');
  assert(pl.door.leaf && pl.door.step && Number.isFinite(decks.at(pl.door.step.local_e, pl.door.step.local_n)), 'her way below is a door on her deck');
  // One with no quay within reach has no gangway, and nobody is put on the water.
  const far = createFleetDecks({ vessels: [{ id: 'v1871_w', kind: 'bark', state: 'moored', e: 0, n: 0, bearing: 90, bank: [0, 30] }] },
    { isWater: () => true, ground: () => 0 });
  assert.equal(far.census.gangways, 0);
  assert.equal(far.places('v1871_w').quay, undefined, `no quay within ${GANG_MAX_M} m, no quay place`);

  // The hands are put at those places, each a little apart; a hull not here sends hers home.
  const walk = { id: 'w', kind: 'walk', a: [10, 40], b: [10, 240], width_m: 3, y: 3.3 };
  const city = { doc: { walk_surfaces: [walk], bridges: [], walk_decks: [] }, containsBuilding: () => false, floorHeight: () => 3.3 };
  const inside = {
    homes: { hh: 'a boarding house' },
    workplaces: { rv_t: { name: 'a schooner', near: [0, 30], vessel: 'v1871_t' }, rv_x: { name: 'gone', near: [0, 30], vessel: 'v1871_gone' } },
    people: [
      { person: 'a', home: 'hh', near: [12, 100], asset_id: 'x', routine: 'sailor_river', river_routine: 'workman', work: 'rv_t' },
      { person: 'b', home: 'hh', near: [12, 100], asset_id: 'x', routine: 'sailor_river', river_routine: 'workman', work: 'rv_t' },
      { person: 'c', home: 'hh', near: [12, 100], asset_id: 'x', routine: 'stevedore_river', river_routine: 'workman', work: 'rv_x' },
    ],
    care: [],
  };
  const placed = placeTown1871(inside, city, { vesselPlaces: (id) => decks.places(id) });
  assert.equal(placed.census.river, 2);
  assert.equal(placed.census.river_unplaced, 1);
  const [a, b, c] = inside.people;
  assert.notDeepEqual(a.points.deck, b.points.deck, 'two hands of one crew do not stand on one spot');
  for (const k of ['deck', 'deck_end', 'rail', 'gang', 'bow']) assert(Number.isFinite(decks.at(a.points[k][0], a.points[k][1])), `${k} of a hand is still aboard`);
  assert.equal(a.work_door, 'v1871_t:below');
  assert(placed.doors.structures.some((s) => s.structure === 'rv_t' && s.doors[0].id === 'v1871_t:below'), 'her way below is a door of the day');
  assert.equal(c.work, undefined);
  assert.equal(c.routine, 'workman', 'a hand whose hull is not here keeps the plain week');
}

// A swing bridge's tender stands on its footway by the pivot, off the roadway.
{
  const city = { doc: { bridges: [{ id: 'b1', name: 'Test Street bridge', center: [0, 50], width_m: 20, roadway_m: 14 }],
    walk_decks: [{ id: 'b1', kind: 'bridge', y: 3.2, axis_endpoints: [[0, 0], [0, 100]] }] } };
  const pl = bridgePlaces(city, 'b1');
  for (const k of ['post', 'post_end', 'post_far']) {
    const off = Math.abs(pl[k][0]);
    assert(off > 7 && off < 10, `${k} is on a footway (${pl[k]})`);
  }
  assert(Math.abs(pl.post[1] - 50) < 3, 'the post is by the pivot');
  assert(Math.abs(pl.post_end[1] - 50) > 10, 'his walk goes along the footway');
  assert.equal(bridgePlaces(city, 'nope'), null);
}

// The people file: every moored hull near the city has hands aboard, most at her gangway too;
// on a July weekday morning the river is at work, at night its hands are below, in January the
// harbour is shut.
const doc = JSON.parse(fs.readFileSync(new URL('../data/humans/inside_1871.json', import.meta.url)));
const fleet = JSON.parse(fs.readFileSync(new URL('../data/boats/vessels_1871.json', import.meta.url)));
const ctx = JSON.parse(fs.readFileSync(new URL('../data/context/1871.json', import.meta.url)));
const moored = new Map(fleet.vessels.filter((v) => v.state === 'moored').map((v) => [v.id, v]));
const bridges = new Set(ctx.bridges.map((b) => b.id));
const river = doc.people.filter((p) => p.river_routine);
const byWork = new Map();
for (const p of river) {
  const w = doc.workplaces[p.work];
  assert(w && (moored.has(w.vessel) || bridges.has(w.bridge)), `${p.person}'s ${p.work} is a moored hull or a bridge of the scene`);
  byWork.set(p.work, (byWork.get(p.work) ?? 0) + 1);
}
for (const v of moored.values()) assert(byWork.get(`rv_1871_${v.id.slice(6)}`) > 0, `${v.id} has hands`);
for (const b of bridges) assert(byWork.get(`rv_1871_${b}`) >= 2, `${b} has its day and night tenders`);
const names = new Set(['deck', 'deck_end', 'bow', 'rail', 'roof', 'roof_end', 'gang', 'quay', 'pile', 'yard', 'post', 'post_end', 'post_far']);
for (const [k, variants] of Object.entries(doc.routines)) {
  if (!/_river$/.test(k)) continue;
  for (const v of variants) for (const sp of v.spans) {
    if (sp.indoors) continue;
    if (variants.indexOf(v) === variants.length - 1) {
      assert(names.has(sp.at), `${k}: ${sp.doing} is at a place of the river (${sp.at})`);
      for (const q of [sp.to_point, ...(sp.spots ?? [])].filter(Boolean)) assert(names.has(q), `${k}: ${q} is a place of the river`);
    }
  }
}
expandInside(doc);
const pts = {};
for (const n of names) pts[n] = [0, 0, 0];
const outAt = (date, h) => river.filter((p) => { const s = templateSpanAt(doc.routines[p.routine], { ...p, points: { ...pts, front: [0, 0, 0] } }, date, h); return s && !s.indoors && !s.away; }).length;
const morning = outAt('1871-07-15', 10), night = outAt('1871-07-15', 1.5), january = outAt('1871-01-17', 10);
assert(morning > river.length * 0.6, `a July morning has the river at work (${morning} of ${river.length})`);
assert(night < 40, `at half past one at night only the bridges' night men are out (${night})`);
assert(january < 40, `the harbour shut in January, nobody works the hulls (${january})`);
// A stevedore's haul is between the gangway and the pile on the quay.
const st = river.find((p) => p.routine === 'stevedore_river');
const sp = templateSpanAt(doc.routines[st.routine], { ...st, shift: 0, points: { ...pts, gang: [1, 2, 0], pile: [5, 6, 0] } }, '1871-07-15', 7);
assert.equal(sp.at.local_e, 1);
assert.deepEqual(sp.spots, [{ local_e: 5, local_n: 6 }], 'the haul\'s other place is the pile');
// A freight handler trucks the goods between the pile and the warehouse door up the dock.
const tr = river.find((p) => p.routine === 'trucker_river');
const tp = templateSpanAt(doc.routines[tr.routine], { ...tr, shift: 0, points: { ...pts, pile: [5, 6, 0], yard: [5, 26, 0] } }, '1871-07-15', 10);
assert(tp && !tp.indoors && tp.at.local_n === 26 && tp.spots?.[0]?.local_n === 6, 'at ten he trucks down the dock from the warehouse door to the pile');
console.log(`river work 1871: ${moored.size} moored hulls with hands, ${bridges.size} bridges tended, ${river.length} river hands; out at 10:00 in July ${morning}, at 01:30 ${night}, in January ${january} PASS`);
