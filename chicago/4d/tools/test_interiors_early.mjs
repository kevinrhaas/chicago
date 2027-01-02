// T-4099: the 1835 town and the 1812 settlement and fort, planned inside.
// node --test tools/test_interiors_early.mjs   (from chicago/4d)
//
// The 1835 and 1812 buildings are not built from a kit: six archetype generators draw each
// from its own record. tools/interiors_exteriors.py reads what they draw (every door and
// window, every storey, the gable) into interiors/exteriors/<year>.json, and
// interiors/lib/early.mjs plans each building from that, with the year's room library
// (interiors/library/rooms-1835.json, rooms-1812.json) and checked against the year's
// anachronism list (interiors/anachronisms/1835.json, 1812.json).
//
// Every building of the two scenes is planned or named here with the reason the outside, as
// drawn, leaves no plan possible (a pole or a parade ground, …). A building the generator
// calls plannable and then fails to plan fails the test. A building drawn as a main body with
// wings or as an L of rooms is planned part by part (T-4108, lib/compound.mjs), and what is
// checked here of a building's rooms under its roof is checked of each part under its own. Counts are printed per archetype, with the 1835 town
// census's roofs and the households seated in planned buildings.
//
// NOTHING TOO LOW TO STAND IN (owner, 2026-12-08: "nothing too low to stand in should be
// possible all buildings should be able to be walked into"). Every room and landing of a
// planned building stands at 2.1 m clear or more, under a floor or under the roof as drawn;
// every storey is 2.5 m floor to floor; every door a visitor walks through is 1.9 m to its
// head. The archetype generators draw the outside to that (T-4099), and no door of the two
// scenes is drawn under it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateEarlyPlan, prepare, roofAt, ARCHETYPES } from '../interiors/lib/early.mjs';
import { compoundViews } from '../interiors/lib/compound.mjs';
import { generatePlan, plans as shopPlans } from '../interiors/lib/generate.mjs';
import { generateHousePlan, plans as housePlans } from '../interiors/lib/house.mjs';
import { generateWorksPlan, plans as worksPlans } from '../interiors/lib/works.mjs';
import { validatePlan } from '../interiors/lib/plan.mjs';
import { anachronisms, checkList } from '../interiors/lib/anachronism.mjs';
import { area } from '../interiors/lib/geometry.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const YEARS = [1835, 1812];
const sourceIds = new Set(fs.readdirSync(path.join(ROOT, 'data/sources')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)));
const ex = Object.fromEntries(YEARS.map((y) => [y, read(`interiors/exteriors/${y}.json`)]));
const lib = Object.fromEntries(YEARS.map((y) => [y, read(`interiors/library/rooms-${y}.json`)]));
const banned = Object.fromEntries(YEARS.map((y) => [y, read(`interiors/anachronisms/${y}.json`)]));
const ROOF_M = 0.15, STAND_M = 2.1, WALK_HEAD_M = 1.9, MIN_STOREY_M = 2.5, STAIR_CLEAR_M = 2.0;

// one pass over both scenes, shared by the tests below
const results = Object.fromEntries(YEARS.map((y) => [y, ex[y].buildings.map((b) => ({ b, r: generateEarlyPlan(b, lib[y], { year: y, sourceIds }) }))]));
// a planned building, or each part of one of several parts, as a building of one rectangle
const views = (y) => results[y].filter((x) => x.r.ok).flatMap(({ b, r }) => (r.plan.parts ? compoundViews(b, r) : [{ b, r }]));

test('every scene structure is read, or named as no building', () => {
  for (const y of YEARS) {
    const scene = read(`data/sidecars/${y}/index.json`).structures.map((s) => s.id);
    const named = Object.values(ex[y].not_planned).flatMap((n) => n.ids);
    const got = [...ex[y].buildings.map((b) => b.id), ...named].sort();
    assert.deepEqual(got, [...scene].sort(), `${y}: the exteriors file and the scene disagree`);
    for (const [arch, n] of Object.entries(ex[y].not_planned)) assert.ok(n.why.length > 5 && !ARCHETYPES.includes(arch), arch);
  }
});

test('the 1835 and 1812 libraries and lists pass the gate, and refuse 1871\'s gas and kerosene', () => {
  const l1871 = read('interiors/library/rooms-1871.json');
  for (const y of YEARS) {
    assert.deepEqual(checkList(banned[y]), [], `${y} list`);
    assert.equal(banned[y].year, y);
    assert.equal(lib[y].year, y);
    for (const it of banned[y].items) for (const s of it.sources) assert.ok(sourceIds.has(s), `${y} list: ${it.id} cites ${s}, not in data/sources`);
    for (const [id, k] of Object.entries(lib[y].kinds)) {
      assert.ok(k.grade === 'reconstructed' ? k.sources.length === 0 : k.sources.every((s) => sourceIds.has(s)), `${y} ${id}: grade and sources`);
      for (const l of k.lamps ?? []) assert.ok(l.tags.every((t) => !banned[y].items.some((it) => it.tags.includes(t))), `${y} ${id}: ${l.kind} is refused by its own year`);
    }
    // a room lit as 1871 lights it is refused
    const lamps = Object.values(l1871.kinds).flatMap((k) => k.lamps ?? []).map((l, i) => ({ id: `l${i}`, room: 'g1', kind: l.kind, tags: l.tags }));
    const found = anachronisms({ year: y, lamps }, banned[y]);
    assert.equal(found.length, lamps.length, `${y}: ${lamps.length - found.length} of 1871's lamps pass the ${y} list`);
  }
  assert.ok(banned[1835].items.find((it) => it.tags.includes('gas')).not_before === 1850);
  assert.ok(!Object.values(lib[1812].kinds).some((k) => (k.lamps ?? []).some((l) => l.tags.includes('whale_oil'))), '1812 is lit by candle and fire');
});

test('the same building always gets the same plan', () => {
  for (const y of YEARS) {
    for (const { b, r } of results[y].filter((x) => x.r.ok).slice(0, 40)) {
      assert.deepEqual(generateEarlyPlan(b, lib[y], { year: y }).plan, r.plan, b.id);
    }
  }
});

test('every 1835 and 1812 building is planned and answers its outside, or is named with why', () => {
  const report = [];
  for (const y of YEARS) {
    const per = {};
    for (const { b, r } of results[y]) {
      const c = per[b.archetype] ??= { n: 0, ok: 0, garret: 0, open: 0, drawn: new Map() };
      c.n++;
      if (!r.ok) {
        assert.ok(r.drawn, `${y} ${b.id} (${b.archetype}) is drawn plannable but failed:\n${r.errors.slice(0, 5).join('\n')}`);
        const why = r.drawn.replace(/\d+(\.\d+)? m/g, '… m').replace(/^\d+ openings?/, 'openings');
        c.drawn.set(why, (c.drawn.get(why) ?? 0) + 1);
        continue;
      }
      c.ok++;
      const p = r.plan;
      if (p.open_to_roof) c.open++; else if (p.levels.at(-1).roof) c.garret++;
      assert.deepEqual(validatePlan(p, { openings: r.openings, sourceIds }).errors, [], `${y} ${b.id}`);
      assert.deepEqual(anachronisms(p, banned[y]), [], `${y} ${b.id}: anachronism`);
      assert.equal(p.year, y);
      // every opening drawn on the building is answered from inside
      assert.equal(p.portals.filter((x) => x.exterior).length, b.openings.length, `${y} ${b.id}: openings answered`);
      for (const x of p.rooms) assert.ok(lib[y].kinds[x.kind] && area(x.polygon) >= 1.2, `${y} ${b.id}: ${x.kind}`);
      for (const v of p.parts ? compoundViews(b, r) : [{ r }]) assert.equal(v.r.plan.stairs.length, v.r.plan.levels.length - 1, `${y} ${v.b?.id ?? b.id}: a flight a level`);
    }
    for (const [arch, c] of Object.entries(per)) {
      report.push(`${y} ${arch}: ${c.ok} of ${c.n} planned (${c.garret} with a garret, ${c.open} open to the roof)`
        + [...c.drawn].map(([why, n]) => `\n      ${n} × ${why}`).join(''));
    }
    for (const [arch, n] of Object.entries(ex[y].not_planned)) report.push(`${y} ${arch}: ${n.ids.length} not buildings (${n.why})`);
  }
  // the 1835 town census: its standing roofs, and its households in walkable buildings
  const census = read('data/town_census.json');
  const planned = new Set(results[1835].filter((x) => x.r.ok).map((x) => x.b.id));
  let seated = 0, seatedIn = 0;
  for (const { b } of results[1835]) {
    const sc = read(`data/sidecars/1835/${b.id}.json`);
    if ((sc.residents ?? []).length) { seated++; if (planned.has(b.id)) seatedIn++; }
  }
  report.push(`1835 census: ${census.buildings.standing} roofs standing, ${ex[1835].buildings.length} read as buildings, ${planned.size} planned; `
    + `${seatedIn} of the ${seated} buildings the census seats households in walk inside`);
  console.log(`interior plans, 1835 and 1812:\n  ${report.join('\n  ')}`);
  // the frame houses, stores and taverns of 1835 plan where drawn to the contract, and so do
  // the 1812 fort's barracks, quarters and blockhouses
  for (const id of ['first_fort_dearborn_blockhouse_nw', 'first_fort_dearborn_blockhouse_se', 'first_fort_dearborn_north_range',
    'first_fort_dearborn_soldiers_barracks_se', 'first_fort_dearborn_soldiers_barracks_sw', 'first_fort_dearborn_officers_barracks',
    'first_fort_dearborn_commanding_officers_barracks', 'kinzie_house_1812']) {
    assert.ok(results[1812].find((x) => x.b.id === id)?.r.ok, `${id} is not planned`);
  }
});

test('a fort is planned as a fort, a store as a store, a tavern as a tavern', () => {
  const kinds = (y, id) => results[y].find((x) => x.b.id === id).r.plan.rooms.map((x) => x.kind);
  assert.ok(kinds(1812, 'first_fort_dearborn_north_range').every((k) => k === 'barrack_room'));
  assert.ok(kinds(1812, 'first_fort_dearborn_blockhouse_nw').every((k) => k === 'blockhouse_floor'));
  assert.ok(kinds(1812, 'kinzie_house_1812').includes('trade_room'));
  for (const { b, r } of results[1835].filter((x) => x.r.ok)) {
    const ground = r.plan.rooms.filter((x) => x.level === 0).map((x) => x.kind);
    if (b.archetype === 'frame_storefront' && !/warehouse|packing|forwarding/.test(b.function)) assert.ok(ground.includes('store_room'), `${b.id}: ${ground}`);
    if (b.archetype === 'frame_tavern' && !/merchant|professional/.test(b.function)) assert.ok(ground.includes('bar_room'), `${b.id}: ${ground}`);
    for (const l of r.plan.lamps) assert.ok(!l.tags.includes('gas') && !l.tags.includes('kerosene'), `${b.id}: ${l.kind}`);
  }
});

test('a room under the roof stands under the roof as drawn, and its flight under 2 m of it', () => {
  let garrets = 0, open = 0;
  for (const y of YEARS) {
    for (const { b, r } of views(y)) {
      const lv = r.plan.levels.at(-1);
      if (!lv.roof) continue;
      assert.equal(b.roof.form, 'gable');
      const clear = (p) => roofAt(b.roof, p[0], p[1]) - lv.floor_m - ROOF_M;
      assert.ok(Math.abs(lv.floor_m + lv.height_m - b.roof.ridge_m) < 0.01, `${b.id}: the level reaches the ridge`);
      if (r.plan.open_to_roof) {
        open++;
        assert.equal(r.plan.levels.length, 1, `${b.id}: open to the roof is one level`);
        // a gable light is seen from the room under it
        for (const p of r.plan.portals.filter((x) => x.exterior)) assert.equal(p.exterior.floor, 0);
        continue;
      }
      garrets++;
      for (const x of r.plan.rooms.filter((x) => x.level === lv.index)) {
        for (const p of x.polygon) assert.ok(clear(p) >= STAND_M - 0.001, `${b.id}: ${x.id} reaches under ${STAND_M} m of roof at ${p}`);
        // its ceiling is the roof's highest clear over it, at its point nearest the ridge
        const xs = x.polygon.map((p) => p[0]), zs = x.polygon.map((p) => p[1]);
        const near = (vs) => Math.max(Math.min(...vs), Math.min(Math.max(...vs), b.roof.centre));
        const peak = clear(b.roof.ridge === 'x' ? [xs[0], near(zs)] : [near(xs), zs[0]]);
        assert.ok(x.ceiling.height_m <= peak + 0.02, `${b.id}: ${x.id} ceiling ${x.ceiling.height_m} above the roof's ${peak.toFixed(2)} m`);
      }
      const s = r.plan.stairs.find((x) => x.to.level === lv.index);
      for (const p of s.polygon) assert.ok(clear(p) >= STAIR_CLEAR_M - 0.01, `${b.id}: the garret flight has ${clear(p).toFixed(2)} m of roof at ${p}`);
    }
  }
  assert.ok(garrets > 250 && open > 80, `${garrets} garrets, ${open} open to the roof`);
});

test('nothing too low to stand in: every room, landing and doorway of 1835 and 1812 stands at standing height', () => {
  let rooms = 0, doors = 0, low = [];
  for (const y of YEARS) {
    for (const { b, r } of views(y)) {
      const p = r.plan;
      const byId = new Map(p.rooms.map((x) => [x.id, x]));
      // the clear over a plan point of a level: under the roof as drawn, or under a floor
      const clearAt = (lv, pt) => (lv.roof || (p.open_to_roof && b.roof.form === 'gable')
        ? roofAt(b.roof, pt[0], pt[1]) - lv.floor_m - ROOF_M : Infinity);
      for (const lv of p.levels) {
        if (!lv.roof && lv.height_m < MIN_STOREY_M - 1e-9) low.push(`${y} ${b.id}: level ${lv.index} is ${lv.height_m} m floor to floor`);
      }
      for (const x of p.rooms) {
        rooms++;
        const lv = p.levels[x.level];
        if (x.ceiling.height_m < STAND_M - 1e-9) low.push(`${y} ${b.id}: ${x.id} is ceiled at ${x.ceiling.height_m} m`);
        // the roof is a plane a side, so its least clear over a room is at a corner
        for (const pt of x.polygon) {
          const c = clearAt(lv, pt);
          if (c < STAND_M - 0.001) low.push(`${y} ${b.id}: ${x.id} has ${c.toFixed(2)} m of roof at ${pt}`);
        }
      }
      for (const s of p.stairs) {
        const lv = p.levels[s.to.level];
        for (const pt of s.polygon) {
          const c = clearAt(lv, pt);
          if (c < STAIR_CLEAR_M - 0.001) low.push(`${y} ${b.id}: the flight to level ${s.to.level} has ${c.toFixed(2)} m at ${pt}`);
        }
        // its landing is the room it arrives in, held to standing height above
        assert.ok(byId.get(s.to.room), `${b.id}: ${s.id} lands in no room`);
      }
      for (const q of p.portals) {
        if (!['street_door', 'doorway', 'sliding_doors', 'hoist_door'].includes(q.kind) || q.kind === 'hoist_door') continue;
        doors++;
        if (q.head_m < WALK_HEAD_M - 1e-9 || q.sill_m > 0.25) low.push(`${y} ${b.id}: ${q.kind} ${q.id} is ${q.head_m} m to its head over a ${q.sill_m} m sill`);
        const room = byId.get(q.rooms[0] === 'outside' ? q.rooms[1] : q.rooms[0]);
        const lv = p.levels[room.level];
        for (const pt of q.edge) {
          const c = clearAt(lv, pt);
          if (c < WALK_HEAD_M - 0.001) low.push(`${y} ${b.id}: ${q.kind} ${q.id} stands under ${c.toFixed(2)} m of roof`);
        }
      }
    }
    // and no door of the scene's buildings, planned or not, is drawn under a visitor's head
    for (const b of ex[y].buildings) {
      const g = b.levels[0]?.floor_m ?? 0;
      for (const o of b.openings) {
        if (o.portal === 'street_door' && o.side && o.head_m - g < WALK_HEAD_M - 1e-9) low.push(`${y} ${b.id}: a ${o.side} door drawn ${(o.head_m - g).toFixed(2)} m high`);
      }
    }
  }
  assert.deepEqual(low.slice(0, 20), [], `${low.length} places too low to stand in`);
  assert.ok(rooms > 1800 && doors > 1500, `${rooms} rooms, ${doors} doors`);
});

test('an outside the contract cannot answer is named, not planned', () => {
  // a door drawn under a visitor's head is named (none is now drawn so in 1835 or 1812)
  const shed = ex[1835].buildings.find((x) => x.archetype === 'outbuilding' && x.openings.some((o) => o.portal === 'street_door'));
  const lowered = { ...shed, openings: shed.openings.map((o) => (o.portal === 'street_door' ? { ...o, head_m: 1.88 } : o)) };
  assert.match(prepare(lowered).reason, /door drawn 1\.88 m high/);
  // an opening drawn on no wall of a rectangle is named (the reader gives a wing's openings
  // to the wing's own part, T-4108, so none is drawn so in 1835 or 1812)
  const win = shed.openings.find((o) => o.portal === 'window') ?? shed.openings[0];
  assert.match(prepare({ ...shed, openings: [...shed.openings, { ...win, side: null }] }).reason, /wing outside the record's footprint/);
  const flag = ex[1812].buildings.find((x) => x.fort_kind === 'flagstaff');
  assert.match(prepare(flag).reason, /not a building/);
});

// ------------------------------------------------------------------ buildings of several parts (T-4108)

// planned since T-4108: drawn as wings or an L, or answered as no plan of one rectangle could
const T4108 = ['peck_store', 'western_hotel', 'chicago_lighthouse_1832', 'fort_dearborn_root_house', 'fort_dearborn_root_house_b'];

test('a building of wings or an L is planned part by part, each part a rectangle joined to the next', () => {
  let n = 0;
  for (const y of YEARS) {
    for (const { b, r } of results[y].filter((x) => x.b.parts)) {
      n++;
      assert.ok(r.ok, `${y} ${b.id}: ${r.drawn ?? r.errors.slice(0, 3).join('; ')}`);
      const p = r.plan;
      assert.deepEqual(p.parts.map((q) => q.id), b.parts.map((q) => q.id), `${b.id}: its parts`);
      assert.deepEqual(p.levels, p.parts[0].levels, `${b.id}: the main body's levels`);
      for (const q of p.parts) assert.ok(p.rooms.some((x) => x.part === q.id), `${b.id}: ${q.id} has no room`);
      // every part is entered by its own door or through a doorway from the next part
      const joins = p.portals.filter((x) => x.rooms.every((id) => id !== 'outside') && new Set(x.rooms.map((id) => p.rooms.find((rm) => rm.id === id).part)).size === 2);
      for (const q of p.parts) {
        const own = p.portals.some((x) => x.kind === 'street_door' && x.exterior?.part === q.id);
        const joined = joins.some((x) => x.kind === 'doorway' && x.rooms.some((id) => p.rooms.find((rm) => rm.id === id).part === q.id));
        assert.ok(own || joined, `${b.id}: ${q.id} is entered by no door`);
      }
    }
  }
  assert.equal(n, 18, 'the 17 buildings of 1835 and the one of 1812 drawn as wings or an L');
  for (const id of ['sauganash_hotel', 'green_tree_tavern', 'cobweb_castle', 'jb_beaubien_homestead', 'wabansia_doctors_house',
    'wolf_point_tavern', 'mansion_house', ...T4108]) assert.ok(results[1835].find((x) => x.b.id === id)?.r.ok, `${id} is not planned`);
  assert.ok(results[1812].find((x) => x.b.id === 'lees_place_cabin_1812')?.r.ok, 'lees_place_cabin_1812 is not planned');
});

test('the contract refuses parts that overlap, a join between floors not level, and a part no door reaches', () => {
  const { b, r } = results[1835].find((x) => x.b.id === 'wolf_point_tavern');
  const p = r.plan;
  const ok = (plan) => validatePlan(plan, { openings: r.openings, sourceIds }).errors;
  assert.deepEqual(ok(p), []);
  const join = p.portals.find((x) => x.id.startsWith('j'));
  // the arm moved half a metre into the main body
  const arm = p.parts[1];
  const moved = { ...p, parts: [p.parts[0], { ...arm, polygon: arm.polygon.map(([x, z]) => [x - 0.5, z]) }] };
  assert.ok(ok(moved).some((m) => /parts main and room1 overlap/.test(m)), 'overlap');
  // the arm's floor raised a step over the main body's
  const raised = { ...p, parts: [p.parts[0], { ...arm, levels: arm.levels.map((l) => ({ ...l, floor_m: l.floor_m + 0.4 })) }] };
  assert.ok(ok(raised).some((m) => new RegExp(`portal ${join.id}: joins floors`).test(m)), 'floors');
  // no door into the arm: neither its own nor the join
  const shut = { ...p, portals: p.portals.filter((x) => x !== join && !(x.kind === 'street_door' && x.exterior?.part === 'room1')) };
  assert.ok(ok(shut).some((m) => /room room1\.g1 cannot be reached from the street through the building's parts/.test(m)), 'reached');
  assert.ok(ok({ ...p, levels: arm.levels.concat(arm.levels) }).some((m) => /levels must be the main part's/.test(m)), 'levels');
  assert.ok(b.parts.length === 2);
});

test('every plan of one rectangle is drawn as it was before buildings of several parts were planned', () => {
  // T-4108 added parts to the contract and the planner; a building of one rectangle is
  // planned byte for byte as before. The digests are of each scene's plans in order: the
  // 725 of 1835 and the 32 of 1812 planned before T-4108, and the 1871 shops, works and
  // every eighth house (the 1871 generators share only plan.mjs and the geometry with these).
  const sha = (plans) => {
    const h = crypto.createHash('sha256');
    for (const p of plans) { h.update(JSON.stringify(p)); h.update('\n'); }
    return h.digest('hex');
  };
  const before = (y) => results[y].filter((x) => x.r.ok && !x.b.parts && !T4108.includes(x.b.id)).map((x) => x.r.plan);
  const got = { 1835: [before(1835).length, sha(before(1835))], 1812: [before(1812).length, sha(before(1812))] };
  const kit = read('data/context/1871/kit.json'), lib1871 = read('interiors/library/rooms-1871.json');
  const ctx = read('data/context/1871.json');
  const T = new Map(kit.templates.map((t) => [t.id, t]));
  const plans1871 = { shops: [], houses: [], works: [] };
  let house = 0;
  for (const b of ctx.buildings ?? ctx) {
    const t = T.get(b.kit ?? b.template);
    if (!t) continue;
    const one = (r) => r.plan ?? r.errors ?? null;   // a plan, or why none was drawn
    if (shopPlans(t)) plans1871.shops.push(one(generatePlan(b, t, lib1871)));
    else if (housePlans(t)) { if (house++ % 8 === 0) plans1871.houses.push(one(generateHousePlan(b, t, lib1871))); }
    else if (worksPlans(t)) plans1871.works.push(one(generateWorksPlan(b, t, lib1871)));
  }
  for (const [k, ps] of Object.entries(plans1871)) got[`1871 ${k}`] = [ps.length, sha(ps)];
  assert.deepEqual(got, {
    1835: [725, '23ea764fb20821943086d70a1e033070d3487174d854b39555cba521bc510a6e'],
    1812: [32, '8d4a83569f3f3379be8c5a077f1bf02c43f9bbd2a442b4e9f58ba710271dbb8a'],
    // The 1871 shops, houses and works as T-4102 draws them (its exterior and roof-room
    // changes), with their windows to the street at the glass the town paints (T-4071: only
    // those portals' edges, sills and heads moved; every room, door and flight is as it was).
    // T-4113: 276 downtown buildings redrawn to the 1868-9 Sanborn sheets' storeys and
    // construction (data/context/1871.json `sanborn`); planned from dev's town the generator
    // still gives 6846f10c…, so only those buildings' plans moved.
    // T-4117: Archer Road drawn across its gap and State Street on south of Thirty-first take
    // the houses and works that stood in them, and the directory's trades are placed again on
    // the redrawn town; the shops are as they were.
    // T-4075 (2026-12-11): a flight leaves a LANDING_M landing at its foot where the hall is
    // long enough, and half of what is left where it is not (a garret flight first tries
    // places with a landing at both ends), so the shops', houses' and works' stairs (and the
    // wells and halls around them) moved; 1835 and 1812 are as they were.
    // T-4169: Mitchell's five missing streets, three parks, the Douglas tomb's ground, the lumber
    // slips' docks and their yards take the generic buildings that stood on them (6 shops, 6 houses,
    // 36 works fewer);
    // the rest are planned as they were.
    // T-4079: the works' rooms of work (liveries, smithies, hay lofts, hoist floors, factory
    // floors and boiler rooms) moved the works' plans; the shops and houses are as they were.
    // T-4167: Pine Street drawn through the works, named buildings set back off the walks and the
    // horse-car barns re-lay the generic buildings round them (13 shops, 3 houses more, 17 works fewer).
    // T-4192..T-4195: the missing places (Lind Block, named blocks, the Home for the Friendless,
    // seminaries, West Market Hall, Clarke and Bellinger houses...) take the generic buildings
    // that stood on their ground (22 shops, 8 houses, 8 works fewer).
    // T-4183: the town drawn to the 1868-9 Sanborn sheets redraws, adds and clears buildings on the
    // traced blocks, so every 1871 plan count and digest moves with it; and a garret flight now
    // keeps the passage past the stair well below (lib/roof.mjs), which moves the houses' digest.
    // T-4422: more blocks fitted to the sheets (and their rows pushed back) move them again.
    // 1871 leftovers rounds 2-4 (2026-12-20, #3059): Conley's Patch framed, Ogden's Grove hall, the
    // academies and Church of the Messiah take the generic buildings on their ground (2 houses fewer),
    // and the re-laid lots move the shops' occupancy readings.
    // North Clark Street drawn past the cemetery and the lines cleared (2026-12-25): seven lots set
    // back, a few taken off the tracks, so the sampled houses and works and their occupancy move.
    // T-4950 (2027-01-02): 19 shops' stairs (and nine's doors beside them) leave a turn at both
    // ends, or a garret door moves clear of the well; no room moved and no plan was lost.
    '1871 shops': [9862, 'f5369212b0573a9ce0d2cff090859c2b17fe3fa3bdf432d952a75d9444319e04'],
    // T-4078: a kitchen ell partitioned off the back range of 1,919 of these houses, and over it
    // a servant's room or a water closet; a house without an ell is planned byte for byte as before.
    // T-4080: closets, chimney breasts, coves and double parlours' archways and sliding doors
    // in about 2,800 of these houses (counted before T-4169), from their own seed
    // The street back on its own line, with houses west of it to LaSalle Street (2026-12-26): only the houses move.
    // T-4950 (2027-01-02): in 1,003 of these houses only the garret flight changes: it climbs
    // towards the partition door, so both garret rooms are reached.
    '1871 houses': [5045, '64bae0e52fb197b4ea6a2c716a45cffb254f0a6b53e1dfa92b18001535397536'],
    '1871 works': [9918, '361a9274a1383d841e35475dfbd77cf8656e681269a45afdb3015636d28550b8'],
  });
});
