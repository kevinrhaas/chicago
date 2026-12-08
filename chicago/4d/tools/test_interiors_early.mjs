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
// drawn, leaves no plan possible (a wing drawn outside the record's footprint, an L-shaped
// footprint, a pole or a parade ground, …). A building the generator calls plannable and
// then fails to plan fails the test. Counts are printed per archetype, with the 1835 town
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
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateEarlyPlan, prepare, roofAt, ARCHETYPES } from '../interiors/lib/early.mjs';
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
      assert.equal(p.stairs.length, p.levels.length - 1, `${y} ${b.id}: a flight a level`);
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
    for (const { b, r } of results[y].filter((x) => x.r.ok)) {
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
    for (const { b, r } of results[y].filter((x) => x.r.ok)) {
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
  const wing = ex[1835].buildings.find((x) => x.id === 'sauganash_hotel');
  assert.match(prepare(wing).reason, /wing outside the record's footprint/);
  const flag = ex[1812].buildings.find((x) => x.fort_kind === 'flagstaff');
  assert.match(prepare(flag).reason, /not a building/);
});
