// T-4100: the 1904 Prairie Avenue houses, walked inside with their census.
// node --test tools/test_interiors_1904.mjs   (from chicago/4d)
//
// interiors/shells/1904.json is every K01 house the 1904 doors lead into, as its generator
// draws it (tools/interiors_shells_1904.py, held to the generator here). Each is planned by
// interiors/lib/mansion.mjs with the 1904 room library and checked against the contract,
// its own openings and its census: every person data/humans/inside_1904.json places in the
// house has a room to sleep in. The planned rate per kit is printed, with the houses that
// cannot be planned as drawn named and why, and the openings no room answers counted.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { generateMansionPlan, mansardFaceHeight, clipToOutline, assignHousehold } from '../interiors/lib/mansion.mjs';
import { generateCoachPlan } from '../interiors/lib/coach.mjs';
import { validatePlan } from '../interiors/lib/plan.mjs';
import { checkList, anachronisms } from '../interiors/lib/anachronism.mjs';
import { area, rect } from '../interiors/lib/geometry.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const shells = read('interiors/shells/1904.json');
const library = read('interiors/library/rooms-1904.json');
const banned = read('interiors/anachronisms/1904.json');
const inside = read('data/humans/inside_1904.json');
const roster = new Map(read('data/humans/prairie_1904.json').people.map((p) => [p.person, p]));
const doors = read('data/humans/doors_1904.json');
const sourceIds = new Set(fs.readdirSync(path.join(ROOT, 'data/sources')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)));

const census = (id) => [...inside.people, ...inside.care].filter((p) => p.home === id).map((p) => ({
  person: p.person, role: roster.get(p.person)?.role ?? null,
  age_1904: roster.get(p.person)?.age_1904 ?? p.age_1904, care_only: !!p.care_only,
}));

// Houses the outside draws so that no plan can walk in, each with why (the test fails if
// one of them plans, so the list cannot go stale). Empty since 2026-12-08: Goodman (1612) and
// Sears/Meeker (1815), whose front doors stand below the principal floor, open on a sunk
// vestibule whose inner flight climbs the rest, as their records describe.
const NOT_AS_DRAWN = {};

const plans = new Map();
for (const h of shells.houses) plans.set(h.id, generateMansionPlan(h, library, census(h.id), { sourceIds }));

// The 1904 carriage houses (`outbuildings`), each planned by interiors/lib/coach.mjs.
// Carriage houses the outside draws so that no plan can walk in, each with why (the test
// fails if one of them plans, so the list cannot go stale).
const NO_DOOR = 'the district draft draws no door or window on its walls (each wall too short for the carriage door it lays), so nothing walks in';
const OB_NOT_AS_DRAWN = { house_2011_indiana_coach_house: NO_DOOR, house_2017_indiana_coach_house: NO_DOOR };
// Planned, but with no stall (the carriage and the stair fill the floor) or no storey over
// the carriage floor (the outside draws none): named so the counts cannot drift unseen.
const NO_STALL = {
  first_presbyterian_church_2029_indiana_stable: 'a 3.5 by 3.25 m shed: the carriage fills it',
  house_1922_calumet_stable_strip: 'a 5 by 3.25 m shed: the carriage fills it',
  house_1833_indiana_coach_house: 'a 5.75 m square house: the carriage and the stair fill its floor',
  house_2125_prairie_coach_house: 'a 7.2 by 6.9 m house with doors in three walls: the carriage and the stair fill its floor',
};
const NO_LOFT = {
  first_presbyterian_church_2029_indiana_stable: 'one storey under its roof, no loft drawn',
  house_1922_calumet_stable_strip: 'one storey under its roof, no loft drawn',
  house_2013_indiana_coach_house: 'one storey under its roof, no loft drawn',
  house_2023_indiana_coach_house: 'one storey under its roof, no loft drawn',
  house_1630_prairie_coach_house: 'a one-storey K16 frame stable',
};
const coachPlans = new Map();
for (const s of shells.outbuildings) coachPlans.set(s.id, generateCoachPlan(s, library, { sourceIds }));

// What the owner asked (2026-12-08): "nothing too low to stand in should be possible all
// buildings should be able to be walked into". Each problem a planned 1904 building has
// against standing height: a storey under 2.5 m (2.25 m under a roof), a room under 2.1 m,
// a walked door under 1.9 m clear over its sill or with a sill over 0.25 m, a sunk floor's
// steps, a flight whose rise or going is not the contract's.
const WALKED = new Set(['doorway', 'archway', 'sliding_doors', 'open', 'street_door']);
function tooLow(p) {
  const out = [];
  for (const l of p.levels) if (l.height_m < (l.roof ? 2.25 : 2.5)) out.push(`level ${l.index}: ${l.height_m} m`);
  for (const r of p.rooms) {
    if (!(r.ceiling?.height_m >= 2.1)) out.push(`room ${r.id}: a ${r.ceiling?.height_m} m ceiling`);
    if (r.steps && (r.steps.risers * 0.22 < r.sunk_m - 1e-6 || r.steps.width_m < 0.75)) out.push(`room ${r.id}: its steps do not climb its ${r.sunk_m} m`);
  }
  for (const q of p.portals) {
    if (!WALKED.has(q.kind)) continue;
    if (q.sill_m > 0.25) out.push(`portal ${q.id} (${q.kind}): a ${q.sill_m} m sill`);
    if (q.head_m - Math.max(0, q.sill_m) < 1.9) out.push(`portal ${q.id} (${q.kind}): ${(q.head_m - Math.max(0, q.sill_m)).toFixed(2)} m clear`);
  }
  for (const s of p.stairs) {
    const rise = p.levels[s.to.level].floor_m - p.levels[s.from.level].floor_m;
    const riser = rise / s.risers;
    if (s.to.level !== s.from.level + 1 || riser > 0.22 + 1e-6 || riser < 0.14 - 1e-6 || s.tread_m < 0.22 - 1e-6) out.push(`stair ${s.id}: ${riser.toFixed(3)} m risers, ${s.tread_m} m treads`);
  }
  return out;
}

test('the mansard face is the generator\'s own (mansard_face_height ported)', (t) => {
  const cases = [];
  for (const [rise, pitch, bulge, profile] of [[3.4, 74, 0, 'convex'], [2.8, 72, 0.07, 'convex'], [4.5, 78, 0.05, 'concave'], [5.76, 67, 0, 'convex']]) {
    for (const s of [0, 0.2, 0.45, 0.8, 1.2]) cases.push([s, rise, pitch, bulge, profile]);
  }
  const py = spawnSync('python3', ['-c', `
import json, sys
sys.path.insert(0, '.')
from generators.archetypes.k01_frontage_params import mansard_face_height
print(json.dumps([mansard_face_height(*c) for c in json.loads(sys.argv[1])]))
`, JSON.stringify(cases)], { cwd: ROOT, encoding: 'utf8' });
  if (py.status !== 0) { t.skip(`python could not load the generator: ${py.stderr.split('\n').slice(-2).join(' ')}`); return; }
  const want = JSON.parse(py.stdout);
  cases.forEach((c, i) => assert.ok(Math.abs(mansardFaceHeight(...c) - want[i]) < 1e-9, `${c}: ${mansardFaceHeight(...c)} vs ${want[i]}`));
});

test('every 1904 house door leads into a shell, or is named as not read yet', () => {
  const named = new Set([...shells.houses.map((h) => h.id), ...shells.not_exported.map((n) => n.id)]);
  const homes = new Set([...inside.people, ...inside.care].map((p) => p.home));
  for (const s of doors.structures ?? []) assert.ok(named.has(s.id ?? s.structure), `${s.id ?? s.structure} has no shell`);
  for (const h of homes) assert.ok(named.has(h), `${h}: a census home with no shell`);
});

test('the 1904 room library and anachronism list', () => {
  for (const k of ['reception_hall', 'parlor', 'library', 'dining_room', 'butlers_pantry', 'kitchen', 'back_stair', 'bedroom', 'bathroom', 'servants_room', 'attic_room', 'laundry',
    'stall', 'coach_room', 'harness_room', 'coachmans_quarters']) assert.ok(library.kinds[k], `the library has no ${k}`);
  for (const [id, k] of Object.entries(library.kinds)) {
    assert.equal(k.grade, 'reconstructed', id);
    assert.deepEqual(k.sources, [], `${id}: reconstructed, so it cites nothing`);
  }
  const tags = new Set(Object.values(library.kinds).flatMap((k) => (k.lamps ?? []).flatMap((l) => l.tags)));
  assert.ok(tags.has('gas') && tags.has('electric'), '1904 rooms are lit by gas and electricity both');
  assert.deepEqual(checkList(banned), []);
  for (const it of banned.items) {
    for (const s of it.sources) assert.ok(sourceIds.has(s), `${it.id}: ${s} does not resolve`);
    assert.ok(it.not_before > 1904, it.id);
  }
  assert.ok(!banned.items.some((it) => it.tags.includes('gas') || it.tags.includes('electric')), 'gas and electric light are both of 1904');
});

test('footprint parts: a wing room stands in its part, a window facing another part is refused', () => {
  const lv = [{ index: 0, floor_m: 0, height_m: 3 }];
  const room = (id, poly) => ({ id, level: 0, kind: 'x', polygon: poly, ceiling: { form: 'flat', height_m: 2.6 }, grade: 'reconstructed', sources: [] });
  const base = {
    schema: 'interior-plan/1', year: 1904, building: 'b', kit: 'k', library: 'l', grade: 'reconstructed', sources: [], levels: lv,
    footprint: { width_m: 4, depth_m: 4, parts: [{ id: 'main', polygon: rect(-2, -2, 2, 2) }, { id: 'wing', polygon: rect(-1, 2, 1, 5), levels: [0] }] },
    rooms: [room('a', rect(-2, -2, 2, 2)), room('w', rect(-1, 2, 1, 5))],
    stairs: [],
  };
  const p = (id, kind, rooms, edge) => ({ id, kind, rooms, edge, sill_m: 0, head_m: 2.1, grade: 'reconstructed', sources: [] });
  const ok = { ...base, portals: [p('d', 'street_door', ['a', 'outside'], [[-0.5, -2], [0.5, -2]]), p('j', 'doorway', ['a', 'w'], [[-0.45, 2], [0.45, 2]]), p('win', 'window', ['w', 'outside'], [[-0.3, 5], [0.3, 5]])] };
  assert.deepEqual(validatePlan(ok).errors, []);
  const bad = { ...ok, portals: [...ok.portals, p('in', 'window', ['a', 'outside'], [[-0.4, 2], [0.4, 2]])] };
  assert.ok(validatePlan(bad).errors.some((e) => /portal in: an outside opening must lie on the outer wall/.test(e)));
  const gone = { ...ok, footprint: { ...ok.footprint, parts: [ok.footprint.parts[0], { ...ok.footprint.parts[1], levels: [1] }] } };
  assert.ok(validatePlan(gone).errors.some((e) => /room w: polygon leaves the footprint/.test(e)));
  // a cant corner clips a room
  const c = clipToOutline(rect(0, -2, 2, 0), [[-2, -2], [1, -2], [2, -1], [2, 2], [-2, 2]]);
  assert.equal(c.length, 5);
  assert.ok(Math.abs(area(c) - 3.5) < 1e-9);
});

test('a household sleeps servants first in servants\' rooms, infants in the nursery', () => {
  const rooms = [
    { id: 'b1', kind: 'bedroom', polygon: rect(0, 0, 4, 4) }, { id: 'n', kind: 'nursery', polygon: rect(0, 0, 3, 3) },
    { id: 's', kind: 'servants_room', polygon: rect(0, 0, 3, 3) },
  ];
  const { household, unhoused } = assignHousehold(rooms, [
    { person: 'g', role: 'gentleman' }, { person: 'l', role: 'lady' }, { person: 'm', role: 'maid' }, { person: 'c', role: 'cook' }, { person: 'i', care_only: true },
  ]);
  assert.deepEqual(unhoused, []);
  const at = Object.fromEntries(household.map((h) => [h.person, h.room]));
  assert.equal(at.m, 's'); assert.equal(at.c, 's'); assert.equal(at.i, 'n'); assert.equal(at.g, 'b1'); assert.equal(at.l, 'b1');
});

test('every 1904 context house walks inside with its census', () => {
  const fails = [];
  const rate = new Map();
  let unanswered = 0, answered = 0, people = 0;
  const why = new Map();
  for (const h of shells.houses) {
    const r = plans.get(h.id);
    const k = rate.get(h.archetype) ?? rate.set(h.archetype, { n: 0, ok: 0 }).get(h.archetype);
    k.n++;
    if (h.id in NOT_AS_DRAWN) { assert.ok(!r.ok, `${h.id} now plans: take it off NOT_AS_DRAWN`); continue; }
    if (!r.ok) { fails.push(`${h.id}: ${r.errors.slice(0, 3).join(' | ')}`); continue; }
    k.ok++;
    const p = r.plan;
    // the census, every person in a room on a storey of this house
    const want = census(h.id).map((c) => c.person).sort();
    assert.deepEqual(p.household.map((x) => x.person).sort(), want, `${h.id}: the census does not all sleep in the house`);
    const ids = new Set(p.rooms.map((x) => x.id));
    for (const x of p.household) assert.ok(ids.has(x.room), `${h.id}: ${x.person} sleeps in no room`);
    people += want.length;
    assert.ok(p.rooms.some((x) => x.kind === 'kitchen'), `${h.id}: no kitchen`);
    assert.ok(p.rooms.some((x) => x.kind === 'reception_hall'), `${h.id}: no reception hall`);
    assert.ok(p.portals.some((x) => x.kind === 'street_door'), `${h.id}: no way in`);
    assert.deepEqual(anachronisms(p, banned), [], `${h.id}: an anachronism`);
    answered += p.portals.filter((x) => x.exterior).length;
    unanswered += p.unanswered.count;
    for (const o of p.unanswered.openings) why.set(o.why, (why.get(o.why) ?? 0) + 1);
    why.set('a bay window against a solid wall', (why.get('a bay window against a solid wall') ?? 0) + p.unanswered.bays);
    why.set('a dormer or roof light', (why.get('a dormer or roof light') ?? 0) + p.unanswered.roof_lights);
  }
  for (const n of shells.not_exported) {
    const k = rate.get(n.archetype) ?? rate.set(n.archetype, { n: 0, ok: 0 }).get(n.archetype);
    k.n++;
  }
  console.log('1904 houses planned, by kit:');
  for (const [kit, { n, ok }] of rate) console.log(`  ${kit.padEnd(16)} ${String(ok).padStart(3)} / ${String(n).padEnd(3)} ${(100 * ok / n).toFixed(0)} %`);
  console.log('not planned as drawn:');
  for (const [id, w] of Object.entries(NOT_AS_DRAWN)) console.log(`  ${id}: ${w}`);
  for (const n of shells.not_exported) console.log(`  ${n.id}: ${n.why}`);
  console.log(`${people} people of the census sleep in the ${[...plans.values()].filter((r) => r.ok).length} planned houses; ${answered} openings answered, ${unanswered} not:`);
  for (const [w, c] of [...why].filter(([, c]) => c).sort((a, b) => b[1] - a[1]).slice(0, 8)) console.log(`  ${String(c).padStart(4)}  ${w}`);
  assert.deepEqual(fails, []);
});

test('the contract refuses what is too low to stand in', () => {
  const lv = [{ index: 0, floor_m: 0, height_m: 3 }];
  const room = (id, h) => ({ id, level: 0, kind: 'x', polygon: rect(-2, -2, 2, 2), ceiling: { form: 'flat', height_m: h }, grade: 'reconstructed', sources: [] });
  const door = (head, sill = 0) => ({ id: 'd', kind: 'street_door', rooms: ['a', 'outside'], edge: [[-0.5, -2], [0.5, -2]], sill_m: sill, head_m: head, grade: 'reconstructed', sources: [] });
  const base = { schema: 'interior-plan/1', year: 1904, building: 'b', kit: 'k', library: 'l', grade: 'reconstructed', sources: [], levels: lv,
    footprint: { width_m: 4, depth_m: 4 }, rooms: [room('a', 2.6)], portals: [door(2.1)], stairs: [] };
  assert.deepEqual(validatePlan(base).errors, []);
  assert.deepEqual(tooLow(base), []);
  for (const bad of [
    { ...base, rooms: [room('a', 2.0)] },
    { ...base, portals: [door(1.8)] },
    { ...base, portals: [door(2.2, 0.4)] },
    { ...base, levels: [{ index: 0, floor_m: 0, height_m: 2.3 }], rooms: [room('a', 2.1)] },
  ]) {
    assert.ok(validatePlan(bad).errors.length, `the contract takes ${JSON.stringify(bad.rooms[0].ceiling)} / ${JSON.stringify(bad.portals[0])}`);
    assert.ok(tooLow(bad).length);
  }
});

test('every 1904 carriage house walks in: a carriage floor, stalls, a loft or a coachman\'s room over it, a stair', () => {
  const fails = [];
  const kinds = new Map();
  let answered = 0, unanswered = 0;
  for (const sh of shells.outbuildings) {
    const r = coachPlans.get(sh.id);
    if (sh.id in OB_NOT_AS_DRAWN) { assert.ok(!r.ok, `${sh.id} now plans: take it off OB_NOT_AS_DRAWN`); continue; }
    if (!r.ok) { fails.push(`${sh.id}: ${r.errors.slice(0, 3).join(' | ')}`); continue; }
    const p = r.plan;
    const k = new Set(p.rooms.map((x) => x.kind));
    for (const x of p.rooms) kinds.set(x.kind, (kinds.get(x.kind) ?? 0) + 1);
    assert.ok(p.portals.some((x) => x.kind === 'street_door'), `${sh.id}: no way in`);
    assert.ok(p.rooms.some((x) => x.level === 0 && (x.kind === 'coach_room' || x.kind === 'stable')), `${sh.id}: no carriage floor`);
    const stall = p.rooms.some((x) => x.kind === 'stall' || (x.kind === 'stable' && x.id !== 'g_stable'));
    assert.equal(stall, !(sh.id in NO_STALL), `${sh.id}: ${stall ? 'has a stall: take it off NO_STALL' : 'no stall'}`);
    const over = p.levels.length > 1;
    assert.equal(over, !(sh.id in NO_LOFT), `${sh.id}: ${over ? 'has a storey over: take it off NO_LOFT' : 'no storey over the carriage floor'}`);
    if (over) {
      assert.ok(k.has('hay_loft') || k.has('coachmans_quarters'), `${sh.id}: no loft or coachman's room`);
      for (let L = 1; L < p.levels.length; L++) assert.ok(p.stairs.some((s) => s.to.level === L), `${sh.id}: no stair to storey ${L}`);
    }
    assert.deepEqual(anachronisms(p, banned), [], `${sh.id}: an anachronism`);
    answered += p.portals.filter((x) => x.exterior).length;
    unanswered += p.unanswered.count;
  }
  const ok = [...coachPlans.values()].filter((r) => r.ok).length;
  console.log(`1904 carriage houses planned: ${ok} / ${shells.outbuildings.length}; ${answered} openings answered, ${unanswered} not (roof lights, basements, storeys too low)`);
  console.log(`  rooms: ${[...kinds].sort((a, b) => b[1] - a[1]).map(([kk, n]) => `${n} ${kk}`).join(', ')}`);
  for (const [id, w] of Object.entries(OB_NOT_AS_DRAWN)) console.log(`  not planned: ${id}: ${w}`);
  assert.deepEqual(shells.outbuildings_not_exported, [], 'a 1904 carriage house no reader draws');
  assert.deepEqual(fails, []);
});

test('nothing planned for 1904 is too low to stand in, and every building the scene enters has a plan', () => {
  const low = [];
  for (const [id, r] of [...plans, ...coachPlans]) if (r.ok) for (const w of tooLow(r.plan)) low.push(`${id}: ${w}`);
  assert.deepEqual(low, []);
  // every structure the 1904 scene sends people into: planned here, or named with why
  const LEFT = {
    glessner_house: 'the authored tier: an interior hand-built for the landmark',
    house_2000_prairie: 'K16 frame house whose street door is in a front block before a larger body',
    house_2010_prairie: 'K16 frame house whose street door is in a front block before a larger body',
    shortall_gregory_house_1638_prairie_front: 'the K16 cottage form, whose openings are not read yet',
    robbins_house_2126_prairie: 'a district draft that draws no door piece on its walls',
  };
  const planned = new Set([...plans].filter(([, r]) => r.ok).map(([id]) => id));
  const notExported = new Map(shells.not_exported.map((n) => [n.id, n.why]));
  const missing = [];
  for (const s of doors.structures) {
    const id = s.structure;
    if (planned.has(id)) { assert.ok(!(id in LEFT), `${id} now plans: take it off LEFT`); continue; }
    if (!(id in LEFT)) { missing.push(id); continue; }
    assert.ok(notExported.has(id) || id in NOT_AS_DRAWN, `${id}: named as left, but its shell is neither exported nor refused`);
  }
  assert.deepEqual(missing, [], 'a building the 1904 scene enters has no plan');
  console.log(`buildings the 1904 scene enters: ${doors.structures.length}, planned ${doors.structures.filter((s) => planned.has(s.structure)).length}; left:`);
  for (const [id, w] of Object.entries(LEFT)) console.log(`  ${id}: ${w}`);
});
