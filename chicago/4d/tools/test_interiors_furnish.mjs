#!/usr/bin/env node
/**
 * T-4073: furnish every room kind by rule (interiors/lib/furnish.mjs, the period kit
 * interiors/furniture/period-kit.json).
 *
 * The ticket's acceptance: no unfurnished room in the slice; walking routes stay clear; every
 * object carries a grade.
 *
 *   1. The kit: every furnishing group every room library names (1812, 1835, 1871, 1904) is a
 *      group of pieces; each piece has the Places catalog's fields and a rule that places it;
 *      nothing in it is on the anachronism list of a year that uses it; every basis it cites
 *      resolves in data/sources and is cited only for the years it covers.
 *   2. The slice building (context1871_core_0108_006_n_r03): every room furnished, every
 *      slot graded, its routes walked again with the furniture held off as walls are: every
 *      room and flight reached from the street as before, no walkable floor cut off, no
 *      piece on a flight, in a door or before a window it is taller than the sill of; its
 *      lamps spread (the six gas pendants of its sales room were hung at one point).
 *   3. The same over every 1871 kit (a few buildings a kit), a sample of the 1835 town and
 *      the 1812 settlement, and some 1904 houses and carriage houses.
 *   4. The same plan is furnished the same way every time.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generatePlan, plans as shopPlans } from '../interiors/lib/generate.mjs';
import { generateHousePlan, plans as housePlans } from '../interiors/lib/house.mjs';
import { generateWorksPlan, plans as worksPlans } from '../interiors/lib/works.mjs';
import { generateEarlyPlan } from '../interiors/lib/early.mjs';
import { generateMansionPlan } from '../interiors/lib/mansion.mjs';
import { generateCoachPlan } from '../interiors/lib/coach.mjs';
import { formOf } from '../interiors/lib/exterior.mjs';
import { validatePlan, GRADES, PORTALS } from '../interiors/lib/plan.mjs';
import { anachronisms } from '../interiors/lib/anachronism.mjs';
import { furnishPlan, groupOf, holdFurniture, slotCells } from '../interiors/lib/furnish.mjs';
import { bakeWalk, reach } from '../interiors/lib/walk.mjs';
import { SKIRTING, wallFaceInset } from '../interiors/lib/assemble.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const YEARS = [1812, 1835, 1871, 1904];
const kit = read('interiors/furniture/period-kit.json');
const catalog = read('places/furniture/catalog.json');
const lib = Object.fromEntries(YEARS.map((y) => [y, read(`interiors/library/rooms-${y}.json`)]));
const banned = Object.fromEntries(YEARS.map((y) => [y, read(`interiors/anachronisms/${y}.json`)]));
const sourceIds = new Set(fs.readdirSync(path.join(ROOT, 'data/sources')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)));
const pieces = new Map(kit.pieces.map((p) => [p.id, p]));
const ANCHORS = ['wall', 'corner', 'centre', 'around', 'hung', 'door'];
const SLICE = 'context1871_core_0108_006_n_r03';

const kit1871 = read('data/context/1871/kit.json');
const context = read('data/context/1871.json');
const buildings = context.buildings ?? context;
const template = (id) => kit1871.templates.find((t) => t.id === id);
function plan1871(b) {
  const t = template(b.kit);
  const g = shopPlans(t) ? generatePlan(b, t, lib[1871]) : housePlans(t) ? generateHousePlan(b, t, lib[1871])
    : worksPlans(t) ? generateWorksPlan(b, t, lib[1871]) : { ok: false };
  return g.ok ? { plan: g.plan, template: formOf(t, b) } : null;
}

/**
 * Everything the acceptance asks of one furnished plan, checked from the outside: the plan is
 * baked and walked again here, the furniture held off by holdFurniture, not by furnishPlan's own
 * bookkeeping. Answers a list of faults.
 */
function faultsOf(plan, f, opts = {}) {
  const F = [], P = f.plan, year = plan.year;
  const tag = (s) => `${plan.building} ${s}`;
  // no unfurnished room
  for (const r of plan.rooms) if (!P.slots.some((s) => s.room === r.id)) F.push(tag(`room ${r.id} (${r.kind}) is unfurnished`));
  // every object carries a grade, and what it cites resolves
  for (const s of P.slots) {
    if (!GRADES.includes(s.grade)) F.push(tag(`slot ${s.id}: grade ${s.grade}`));
    for (const id of s.sources ?? []) if (!sourceIds.has(id)) F.push(tag(`slot ${s.id}: source ${id} does not resolve`));
    if (s.grade !== 'reconstructed' && !(s.sources ?? []).length) F.push(tag(`slot ${s.id}: ${s.grade} with no source`));
    const b = kit.bases[s.basis];
    if (!b) F.push(tag(`slot ${s.id}: basis ${s.basis} is not the kit's`));
    else if (b.years && (year < b.years[0] || year > b.years[1])) F.push(tag(`slot ${s.id}: cites ${s.basis} (${b.years.join('-')}) in ${year}`));
  }
  for (const l of P.lamps) if (!GRADES.includes(l.grade ?? 'reconstructed')) F.push(tag(`lamp ${l.id}: grade ${l.grade}`));
  // the gate and the contract still pass
  F.push(...anachronisms(P, banned[year]).map(tag));
  const v = validatePlan(P, { sourceIds, ...(opts.validate ?? {}) });
  if (!v.ok) F.push(...v.errors.slice(0, 3).map((e) => tag(`contract: ${e}`)));
  // the routes, walked again with the furniture held off
  const bake = bakeWalk(plan, { template: opts.template ?? null });
  const before = reach(bake), held = holdFurniture(bake, P), after = reach(held);
  for (const id of before.rooms) if (!after.rooms.has(id)) F.push(tag(`room ${id} is no longer reached from the street`));
  for (const id of before.flights) if (!after.flights.has(id)) F.push(tag(`flight ${id} is no longer climbed`));
  let cut = 0;
  held.layers.forEach((L) => {
    const was = before.seen.get(L.key), is = after.seen.get(L.key);
    for (let c = 0; c < L.kind.length; c++) if (was[c] && L.kind[c] === 1 && !is[c]) cut++;
  });
  if (cut) F.push(tag(`${cut} walkable cells cut off by furniture`));
  // no standing piece on another room's floor, a flight, another piece, or in a door
  const flightCells = new Map(bake.layers.map((L) => [L.key, new Set()]));
  for (const fl of bake.flights) for (const c of fl.cells) { flightCells.get(fl.from).add(c); flightCells.get(fl.to).add(c); }
  const byId = new Map(plan.rooms.map((r) => [r.id, r]));
  const taken = new Map(bake.layers.map((L) => [L.key, new Map()]));
  const doorCells = new Map(bake.layers.map((L) => [L.key, new Set()]));
  for (const p of plan.portals) {
    if (!PORTALS[p.kind]?.walk) continue;
    const [a, b] = p.edge, len = Math.hypot(b[0] - a[0], b[1] - a[1]), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    for (const id of p.rooms) {
      const r = byId.get(id);
      if (!r) continue;
      const key = `${r.part ?? ''}#${r.level}`;
      for (const sgn of [1, -1]) {
        const n = [-(b[1] - a[1]) / len * sgn, (b[0] - a[0]) / len * sgn];
        // the doorway itself and 0.6 m inside it, across its width
        const probe = { at: [mid[0] + n[0] * 0.3, mid[1] + n[1] * 0.3], facing_deg: Math.atan2(n[1], n[0]) * 180 / Math.PI, footprint: [len, 0.6] };
        for (const c of slotCells(bake, probe)) if (bake.layers.find((L) => L.key === key).room[c] === bake.rooms.indexOf(id)) doorCells.get(key).add(c);
      }
    }
  }
  for (const s of P.slots) {
    if (!s.blocks) continue;
    const r = byId.get(s.room), key = `${r.part ?? ''}#${r.level}`, L = bake.layers.find((x) => x.key === key);
    const k = bake.rooms.indexOf(r.id);
    for (const c of slotCells(bake, s)) {
      if (L.room[c] !== k) { F.push(tag(`slot ${s.id} stands outside its room`)); break; }
      if (flightCells.get(key).has(c)) { F.push(tag(`slot ${s.id} stands on a flight`)); break; }
      if (doorCells.get(key).has(c)) { F.push(tag(`slot ${s.id} stands in a door`)); break; }
      const other = taken.get(key).get(c);
      if (other) { F.push(tag(`slot ${s.id} stands on ${other}`)); break; }
      taken.get(key).set(c, s.id);
    }
  }
  // lamps: no two of a room at one point
  const seen = new Map();
  for (const l of P.lamps) {
    const k = `${l.room} ${l.at.join(',')}`;
    if (seen.has(k)) F.push(tag(`lamps ${seen.get(k)} and ${l.id} hang at one point`));
    seen.set(k, l.id);
  }
  return F;
}

function furnish(plan, year, template = null) {
  return furnishPlan(plan, { library: lib[year], kit, template });
}

test('the kit: every furnishing group of every room library is pieces with a rule, a grade and a basis', () => {
  const catalogKeys = ['id', 'name', 'category', 'description', 'footprint', 'height'];
  const catalogIds = new Set(catalog.pieces.map((p) => p.id));
  assert.equal(kit.extends, 'places/furniture/catalog.json');
  for (const p of kit.pieces) {
    for (const k of catalogKeys) assert.ok(p[k] !== undefined, `piece ${p.id}: no ${k} (the Places catalog's fields)`);
    assert.ok(!catalogIds.has(p.id), `piece ${p.id} shadows a Places catalog piece`);
    assert.ok(ANCHORS.includes(p.anchor), `piece ${p.id}: anchor ${p.anchor}`);
    assert.ok(Array.isArray(p.footprint) && p.footprint.length === 2 && p.footprint.every((x) => x > 0), `piece ${p.id}: footprint`);
    assert.ok(p.height >= 0 && p.height < 2.5, `piece ${p.id}: height ${p.height}`);
    assert.ok(GRADES.includes(p.grade), `piece ${p.id}: grade ${p.grade}`);
    assert.ok(kit.bases[p.basis], `piece ${p.id}: basis ${p.basis}`);
    assert.ok(p.tags.length >= 1, `piece ${p.id}: no tags`);
  }
  for (const [id, b] of Object.entries(kit.bases)) {
    for (const s of b.sources) assert.ok(sourceIds.has(s), `basis ${id}: ${s} does not resolve in data/sources`);
    assert.ok(b.text.length > 40, `basis ${id}: say what it rests on`);
    // nothing in the kit claims more than a reconstruction: no page of the guides has been read
    assert.ok(id === 'reconstructed' ? !b.sources.length : b.sources.length, `basis ${id}`);
  }
  assert.ok(pieces.get(kit.fallback)?.anchor === 'hung', 'the fallback takes no floor');
  // every group every library names, and nothing in it on that year's list
  const used = new Set();
  for (const y of YEARS) {
    const list = new Map(banned[y].items.flatMap((it) => it.tags.map((t) => [t, it])));
    for (const [kind, k] of Object.entries(lib[y].kinds)) {
      for (const g of k.furnishing ?? []) {
        const es = groupOf(kit, y, kind, g);
        assert.ok(es?.length, `${y} ${kind}: group ${g} is not in the kit`);
        for (const e of es) {
          const p = pieces.get(e.piece);
          assert.ok(p, `${y} ${kind} ${g}: piece ${e.piece}`);
          assert.ok(e.n >= 1 || (e.per_m2 > 0 && e.min >= 1 && e.max >= e.min), `${g}: a count`);
          for (const t of p.tags) assert.ok(!list.has(t), `${y} ${kind} ${g}: ${p.id} carries "${t}", on the ${y} list`);
          used.add(p.id);
        }
      }
    }
  }
  // a trade's recipe (T-4083) furnishes a shop's rooms by the business that keeps them
  for (const y of YEARS) {
    const tf = path.join(ROOT, `interiors/library/trades-${y}.json`);
    if (!fs.existsSync(tf)) continue;
    const t = JSON.parse(fs.readFileSync(tf, 'utf8'));
    const recipes = [...Object.values(t.trades).flatMap((x) => Object.entries(x.rooms)), ...Object.values(t.above).flatMap((a) => [['upper_room', a.first], ['upper_room', a.rest]]).filter(([, r]) => r)];
    // kind names the room in messages only
    for (const [kind, r] of recipes) for (const g of r.furnishing ?? []) {
      const es = groupOf(kit, y, null, g); // a recipe's groups are its own, not the room kind's
      assert.ok(es?.length, `${y} trades ${kind}: group ${g} is not in the kit`);
      for (const e of es) { assert.ok(pieces.get(e.piece), `${y} trades ${g}: piece ${e.piece}`); used.add(e.piece); }
    }
  }
  used.add(kit.fallback);
  assert.deepEqual(kit.pieces.filter((p) => !used.has(p.id)).map((p) => p.id), [], 'pieces no room uses');
});

test('the slice: every room furnished, every object graded, every route walked as before', () => {
  const b = buildings.find((x) => x.id === SLICE);
  const { plan, template: form } = plan1871(b);
  const f = furnish(plan, 1871, form);
  assert.deepEqual(faultsOf(plan, f, { template: form }), []);
  assert.deepEqual(f.report.unfurnished, []);
  assert.deepEqual(f.report.missing, []);
  assert.equal(f.report.furnished, plan.rooms.length);
  // a shop below: a counter, its shelves behind it on the same wall, a show case
  const sales = f.plan.slots.filter((s) => s.room === 'g_sales');
  const counter = sales.find((s) => s.piece === 'shop_counter'), shelves = sales.find((s) => s.piece === 'wall_shelves');
  assert.ok(counter && shelves && sales.some((s) => s.piece === 'show_case'), 'the sales room has its counter, shelves and show case');
  assert.equal(counter.facing_deg, shelves.facing_deg, 'the shelves stand on the counter\'s wall');
  // the generator hung the sales room's six gas pendants at one point; furnished, they are spread
  const was = plan.lamps.filter((l) => l.room === 'g_sales');
  const now = f.plan.lamps.filter((l) => l.room === 'g_sales');
  assert.equal(was.length, 6);
  assert.equal(new Set(was.map((l) => l.at.join())).size, 1, 'the generator still hangs them at one point (furnishing spreads them)');
  assert.deepEqual(now.map((l) => [l.id, l.kind, l.at[1]]), was.map((l) => [l.id, l.kind, l.at[1]]), 'ids, kinds and heights kept');
  for (let i = 0; i < now.length; i++) for (let j = i + 1; j < now.length; j++) {
    assert.ok(Math.hypot(now[i].at[0] - now[j].at[0], now[i].at[2] - now[j].at[2]) >= 1.5, `${now[i].id} and ${now[j].id} hang 1.5 m apart or more`);
  }
  // a wall bracket hangs on a wall
  const hall = f.plan.rooms.find((r) => r.id === 'f1_hall'), br = f.plan.lamps.find((l) => l.room === 'f1_hall');
  const xs = hall.polygon.map((p) => p[0]), zs = hall.polygon.map((p) => p[1]);
  const edge = Math.min(br.at[0] - Math.min(...xs), Math.max(...xs) - br.at[0], br.at[2] - Math.min(...zs), Math.max(...zs) - br.at[2]);
  assert.ok(edge < 0.2, `the hall's gas bracket hangs on a wall (${edge.toFixed(2)} m off it)`);
});

test('Fifth and Randolph: the sales shelves and open stock rack clear opposite faces of their partition', () => {
  const { plan, template: form } = plan1871(buildings.find((b) => b.id === 'context1871_core_0074_036_n_r03'));
  const f = furnish(plan, 1871, form);
  const sales = plan.rooms.find((r) => r.id === 'g_sales');
  const partition = Math.max(...sales.polygon.map((p) => p[1]));
  const shelf = f.plan.slots.find((s) => s.room === sales.id && s.piece === 'wall_shelves' && s.facing_deg === 270);
  const rack = f.plan.slots.find((s) => s.room === 'g_back_store' && s.piece === 'rack' && s.facing_deg === 90);
  assert.ok(shelf && rack && Math.abs(shelf.at[0] - rack.at[0]) < (shelf.footprint[0] + rack.footprint[0]) / 2);
  assert.ok(shelf.at[1] + shelf.footprint[1] / 2 < partition - SKIRTING.proud_m);
  assert.ok(rack.at[1] - rack.footprint[1] / 2 > partition + SKIRTING.proud_m);
  const side = f.plan.slots.find((s) => s.room === sales.id && s.piece === 'wall_shelves' && s.facing_deg === 180);
  const inset = wallFaceInset(plan, sales, 1);
  assert.ok(inset > 0 && side.at[0] + side.footprint[1] / 2 < sales.polygon[1][0] - inset - SKIRTING.proud_m);
  assert.deepEqual(faultsOf(plan, f, { template: form }), []);
});

test('the same plan is furnished the same way every time', () => {
  const { plan, template: form } = plan1871(buildings.find((x) => x.id === SLICE));
  assert.equal(JSON.stringify(furnish(plan, 1871, form).plan), JSON.stringify(furnish(plan, 1871, form).plan));
});

const PER_KIT = 3;
test(`every 1871 kit, ${PER_KIT} a kit: no unfurnished room, every route walked as before`, () => {
  const F = [];
  let n = 0, rooms = 0, slots = 0, fallback = 0;
  for (const t of kit1871.templates) {
    const all = buildings.filter((b) => b.kit === t.id);
    const step = Math.max(1, Math.floor(all.length / (PER_KIT * 2)));
    for (let i = 0, got = 0; i < all.length && got < PER_KIT; i += step) {
      const g = plan1871(all[i]);
      if (!g) continue;
      got++; n++;
      const f = furnish(g.plan, 1871, g.template);
      F.push(...faultsOf(g.plan, f, { template: g.template }));
      rooms += g.plan.rooms.length; slots += f.plan.slots.length; fallback += f.report.fallback.length;
    }
  }
  console.log(`# 1871: ${n} plans, ${rooms} rooms, ${slots} pieces, ${fallback} rooms on the fallback peg rail`);
  assert.ok(n >= 40, `${n} plans`);
  assert.deepEqual(F, []);
});

test('the 1835 town and the 1812 settlement, sampled: no unfurnished room, every route walked as before', () => {
  const F = [];
  for (const [y, every] of [[1835, 12], [1812, 1]]) {
    const ex = read(`interiors/exteriors/${y}.json`);
    let n = 0;
    for (let i = 0; i < ex.buildings.length; i += every) {
      const r = generateEarlyPlan(ex.buildings[i], lib[y], { year: y, sourceIds });
      if (!r.ok) continue;
      n++;
      F.push(...faultsOf(r.plan, furnish(r.plan, y), { validate: { openings: r.openings } }));
    }
    assert.ok(n >= 30, `${y}: ${n} plans`);
  }
  assert.deepEqual(F, []);
});

test('1904, sampled: houses and carriage houses furnished, every route walked as before', () => {
  const shells = read('interiors/shells/1904.json');
  const inside = read('data/humans/inside_1904.json');
  const roster = new Map(read('data/humans/prairie_1904.json').people.map((p) => [p.person, p]));
  const census = (id) => [...inside.people, ...inside.care].filter((p) => p.home === id).map((p) => ({
    person: p.person, role: roster.get(p.person)?.role ?? null, age_1904: roster.get(p.person)?.age_1904 ?? p.age_1904, care_only: !!p.care_only }));
  const F = [];
  let n = 0;
  for (const h of shells.houses.filter((_, i) => i % 13 === 0)) {
    const r = generateMansionPlan(h, lib[1904], census(h.id), { sourceIds });
    if (!r.ok) continue;
    n++;
    F.push(...faultsOf(r.plan, furnish(r.plan, 1904), { validate: { openings: r.openings } }));
  }
  for (const o of shells.outbuildings.filter((_, i) => i % 13 === 0)) {
    const r = generateCoachPlan(o, lib[1904], { sourceIds });
    if (!r.ok) continue;
    n++;
    F.push(...faultsOf(r.plan, furnish(r.plan, 1904), { validate: { openings: r.openings } }));
  }
  assert.ok(n >= 8, `${n} plans`);
  assert.deepEqual(F, []);
});
