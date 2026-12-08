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
// one of them plans, so the list cannot go stale).
const NOT_AS_DRAWN = {
  goodman_house_1612_prairie: 'its front door stands 1.15 m below the principal floor with its head 1.55 m above it: the vestibule and its inner flight between the two are not drawn',
  sears_meeker_house_1815_prairie: 'its front door is drawn at grade on an entrance block beside the main body, off its walls: the block, its vestibule and the flight up to the principal floor are not drawn',
};

const plans = new Map();
for (const h of shells.houses) plans.set(h.id, generateMansionPlan(h, library, census(h.id), { sourceIds }));

test('the shells are the K01 generator\'s own (python3 tools/interiors_shells_1904.py --check)', { timeout: 120000 }, (t) => {
  const py = spawnSync('python3', ['tools/interiors_shells_1904.py', '--check'], { cwd: ROOT, encoding: 'utf8' });
  if (py.status !== 0 && /ModuleNotFoundError|FileNotFoundError|ImportError/.test(py.stderr)) { t.skip(`python could not load the generator: ${py.stderr.split('\n').slice(-2).join(' ')}`); return; }
  assert.equal(py.status, 0, py.stdout + py.stderr);
});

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
