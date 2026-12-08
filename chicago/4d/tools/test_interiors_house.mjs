// T-4081: the house generator. node --test tools/test_interiors_house.mjs   (from chicago/4d)
//
// Every house and cottage of the 1871 town (timber_cottage, timber_house, timber_hip,
// brick_cottage, brick_rowhouse, brick_mansard, villa_hip) is planned and checked against
// the contract and its own outside here, and the failure rate per kit is printed.
//
// A house whose storeys are drawn under 2.5 m floor to floor, or whose front door is drawn
// under 0.58 m, cannot be planned, and the test names it rather than hiding it. Since
// T-4102 the outside draws none: low brick_rowhouses get two storeys over a raised
// basement and narrow villa_hips three bays (size variants in the kit), so every house
// plans. Any other failure fails the test, and the four frame kits and the brick cottage
// must all plan.
//
// T-4082: a house whose drawn roof can hold a room has one, with its flight up from the top
// storey; a roof drawn too low to stand a flight under (roofTooLow) has none, and the
// count is printed. A house whose rooms below hold the flight on no draw keeps its roof
// unfloored on the last draw (roof.mjs NO_FLIGHT); under 1 % of a kit's roofs may.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateHousePlan, plans, lampFor } from '../interiors/lib/house.mjs';
import { plans as shopPlans } from '../interiors/lib/generate.mjs';
import { validatePlan, PORTALS } from '../interiors/lib/plan.mjs';
import { formOf, exteriorOpenings, levels as storeyLevels, roofHeight } from '../interiors/lib/exterior.mjs';
import { roofTooLow, ROOF_M, KNEE_M, STAIR_CLEAR_M, NO_FLIGHT } from '../interiors/lib/roof.mjs';
import { anachronisms } from '../interiors/lib/anachronism.mjs';
import { area, contains } from '../interiors/lib/geometry.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const kit = read('data/context/1871/kit.json');
const library = read('interiors/library/rooms-1871.json');
const banned = read('interiors/anachronisms/1871.json');
const context = read('data/context/1871.json');
const buildings = context.buildings ?? context;
const template = (id) => kit.templates.find((t) => t.id === id);
const sourceIds = new Set(fs.readdirSync(path.join(ROOT, 'data/sources')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)));
const HOUSES = ['timber_cottage', 'timber_house', 'timber_hip', 'brick_cottage', 'brick_rowhouse', 'brick_mansard', 'villa_hip'];
const MUST_ALL_PLAN = ['timber_cottage', 'timber_house', 'timber_hip', 'brick_cottage', 'brick_mansard'];

/** Why the outside, as drawn, leaves no plan possible; null when it does not. */
function drawnUnplannable(t, b) {
  t = formOf(t, b);
  const lv = storeyLevels(t, b.eave_m);
  if (lv.some((z, i) => i > 0 && z - lv[i - 1] < 2.5)) return 'storeys drawn under 2.5 m';
  const ex = exteriorOpenings(t, { width_m: b.width_m, depth_m: b.depth_m, eave_m: b.eave_m });
  const door = ex.openings.find((o) => o.side === 0 && o.floor === 0 && o.portal === 'street_door');
  if (Math.hypot(door.edge[1][0] - door.edge[0][0], door.edge[1][1] - door.edge[0][1]) < PORTALS.street_door.min_w) return `a front door drawn under ${PORTALS.street_door.min_w} m`;
  return null;
}

test('the house generator takes every house kit and no shop, warehouse or works', () => {
  assert.deepEqual(kit.templates.filter(plans).map((t) => t.id).sort(), [...HOUSES].sort());
  for (const t of kit.templates) assert.ok(!(plans(t) && shopPlans(t)), `${t.id} is claimed by both generators`);
});

test('a brick or stone house is lit by gas, a frame house by oil, a kitchen by oil', () => {
  assert.equal(lampFor(library.kinds.parlor, 'brick').kind, 'gas_pendant');
  assert.equal(lampFor(library.kinds.parlor, 'timber').kind, 'oil_lamp');
  assert.equal(lampFor(library.kinds.kitchen, 'stone').kind, 'oil_lamp');
});

test('the same house always gets the same plan, with both plans in use', () => {
  const t = template('timber_house');
  const bs = buildings.filter((x) => x.kit === 'timber_house');
  const a = generateHousePlan(bs[0], t, library), b = generateHousePlan(bs[0], t, library);
  assert.ok(a.ok);
  assert.deepEqual(a.plan, b.plan);
  const schemes = new Set(bs.slice(0, 2000).map((x) => generateHousePlan(x, t, library).plan?.scheme));
  assert.ok(schemes.has('centre_hall') && schemes.has('front_parlour'), [...schemes].join(', '));
});

test('a house has a parlor and a kitchen on the ground, its stair in a hall, and chambers above', () => {
  for (const id of ['timber_house', 'brick_mansard', 'villa_hip', 'timber_cottage']) {
    const kitT = template(id);
    for (const b of buildings.filter((x) => x.kit === id).slice(0, 200)) {
      const t = formOf(kitT, b);   // T-4102: the size variant the town draws it with
      const r = generateHousePlan(b, t, library);
      if (!r.ok) continue;
      const g = r.plan.rooms.filter((x) => x.level === 0);
      assert.ok(g.some((x) => x.kind === 'parlor') && g.some((x) => x.kind === 'kitchen'), `${b.id}: ground rooms`);
      const roof = r.plan.levels.at(-1).roof ? r.plan.levels.length - 1 : null;
      for (const x of r.plan.rooms.filter((x) => x.level > 0 && x.level !== roof)) assert.ok(['chamber', 'house_hall'].includes(x.kind), `${b.id}: ${x.kind} upstairs`);
      for (const x of r.plan.rooms.filter((x) => x.level === roof)) assert.ok(['garret', 'attic_chamber'].includes(x.kind), `${b.id}: ${x.kind} under the roof`);
      for (const s of r.plan.stairs) {
        const foot = r.plan.rooms.find((x) => x.id === s.from.room);
        // the storeys' flights stand in a hall; the flight to the roof in any room but the parlor
        if (s.to.level === roof) assert.notEqual(foot.kind, 'parlor', `${b.id}: the garret stair stands in the parlor`);
        else assert.equal(foot.kind, 'house_hall', `${b.id}: stair ${s.id} stands in a ${foot.kind}`);
        assert.ok(contains(foot.polygon, s.polygon));
      }
      assert.equal(r.plan.stairs.length, t.storeys - 1 + (roof === null ? 0 : 1), `${b.id}: a flight a storey`);
      for (const x of r.plan.rooms) assert.ok(library.kinds[x.kind] && area(x.polygon) >= 1.2);
      assert.deepEqual(anachronisms(r.plan, banned), [], `${b.id}: anachronism`);
    }
  }
});

test('a room under the roof stands under the roof as drawn, and its flight under 2 m of it (T-4082)', () => {
  for (const id of ['timber_house', 'timber_cottage', 'timber_hip', 'brick_mansard', 'villa_hip']) {
    const kitT = template(id);
    let roofed = 0;
    for (const b of buildings.filter((x) => x.kit === id).slice(0, 150)) {
      const t = formOf(kitT, b);   // T-4102: the size variant the town draws it with
      const r = generateHousePlan(b, t, library);
      if (!r.ok) continue;
      const lv = r.plan.levels.at(-1);
      const low = roofTooLow(t, b, r.plan.levels[t.storeys - 1].height_m);
      if (!lv.roof) {
        // a roof that could hold a room has one, unless no room below held its flight on any draw
        if (r.plan.under_roof !== NO_FLIGHT) assert.ok(low, `${b.id}: the roof could hold a room but none was planned`);
        if (low) assert.equal(r.plan.under_roof, low);
        continue;
      }
      roofed++;
      assert.equal(low, null, b.id);
      assert.equal(lv.roof, t.roof);
      assert.ok(Math.abs(lv.floor_m - b.eave_m) < 0.01, `${b.id}: the roof level stands at the eave`);
      const f = roofHeight(t, b);
      const clear = (p) => f(p[0], p[1]) - ROOF_M;
      for (const x of r.plan.rooms.filter((x) => x.level === lv.index)) {
        // every corner clears the knee wall, but where a dormer covers it
        for (const p of x.polygon) if (p[1] > -b.depth_m / 2 + 0.01) assert.ok(clear(p) >= KNEE_M - 0.01, `${b.id}: ${x.id} reaches under ${KNEE_M} m of roof at ${p}`);
        // its ceiling is the roof's highest clear over it, read on a 5 cm grid over its box
        // and on the ridge line and cross line where they cross it
        const xs = x.polygon.map((p) => p[0]), zs = x.polygon.map((p) => p[1]);
        const grid = (vs) => { const out = []; const a = Math.min(...vs), z = Math.max(...vs); for (let u = a; u <= z + 1e-9; u += 0.05) out.push(u); out.push(z); if (a < 0 && z > 0) out.push(0); return out; };   // T-4102: and its far side, which a 5 cm step can miss
        let peak = 0;
        for (const u of grid(xs)) for (const v of grid(zs)) peak = Math.max(peak, clear([u, v]));
        assert.ok(x.ceiling.height_m <= peak + 0.02, `${b.id}: ${x.id} ceiling ${x.ceiling.height_m} above the roof's ${peak.toFixed(2)} m`);
      }
      const s = r.plan.stairs.find((x) => x.to.level === lv.index);
      for (const p of s.polygon) assert.ok(clear(p) >= STAIR_CLEAR_M - 0.01, `${b.id}: the garret flight has ${clear(p).toFixed(2)} m of roof at ${p}`);
    }
    if (['timber_house', 'brick_mansard', 'villa_hip'].includes(id)) assert.ok(roofed > 100, `${id}: ${roofed} roof rooms`);
  }
});

test('a mansard roof\'s dormers are answered from the attic chambers, and a level under the roof is checked (T-4082)', () => {
  const t = template('brick_mansard');
  const b = buildings.find((x) => x.kit === 'brick_mansard');
  const r = generateHousePlan(b, t, library);
  assert.ok(r.ok, r.errors.join('\n'));
  const top = r.plan.levels.at(-1);
  assert.equal(top.roof, 'mansard');
  const dormers = r.plan.portals.filter((p) => p.exterior?.floor === t.storeys);
  assert.equal(dormers.length, 2);
  for (const p of dormers) assert.equal(r.plan.rooms.find((x) => x.id === p.rooms[0]).kind, 'attic_chamber');
  const ex = exteriorOpenings(t, { width_m: b.width_m, depth_m: b.depth_m, eave_m: b.eave_m });
  const bad = (mut) => { const p = structuredClone(r.plan); mut(p); return validatePlan(p, { openings: ex.openings }).errors.join('\n'); };
  assert.match(bad((p) => { p.levels.at(-1).height_m = 2.2; }), /under the ridge/);
  assert.match(bad((p) => { p.levels.at(-1).roof = 'dome'; }), /roof must be one of/);
  assert.match(bad((p) => { p.levels[0].roof = 'gable'; }), /must be the top level/);
  assert.match(bad((p) => { const x = p.rooms.find((y) => y.level === top.index); x.ceiling.height_m = top.height_m; }), /fit inside its storey/);
  assert.match(bad((p) => { p.portals = p.portals.filter((x) => x.exterior?.floor !== t.storeys); }), /exterior dormer at side 0, storey \d+.* has no opening inside/);
});

test('every house of 1871 is planned, reachable, stair-safe and answers its outside', () => {
  const report = [];
  for (const id of HOUSES) {
    const kitT = template(id);
    const bs = buildings.filter((b) => b.kit === id);
    let ok = 0, roofed = 0, low = 0, noFlight = 0;
    const drawn = new Map();
    for (const b of bs) {
      const t = formOf(kitT, b);   // T-4102: the size variant the town draws it with
      const r = generateHousePlan(b, t, library, { sourceIds });
      if (!r.ok) {
        const why = drawnUnplannable(t, b);
        assert.ok(why, `${b.id} (${id}) failed with the outside drawn plannable:\n${r.errors.slice(0, 5).join('\n')}`);
        drawn.set(why, (drawn.get(why) ?? 0) + 1);
        continue;
      }
      ok++;
      if (r.plan.levels.at(-1).roof) roofed++;
      else if (r.plan.under_roof === NO_FLIGHT) noFlight++;
      else if (r.plan.under_roof !== 'a flat roof') low++;
      const ex = exteriorOpenings(t, { width_m: b.width_m, depth_m: b.depth_m, eave_m: b.eave_m, attached: b.row === 'attached' });
      assert.deepEqual(validatePlan(r.plan, { openings: ex.openings, sourceIds }).errors, [], b.id);
    }
    const failed = bs.length - ok;
    if (MUST_ALL_PLAN.includes(id)) assert.equal(failed, 0, `${id}: ${failed} failed`);
    assert.ok(noFlight <= 0.01 * (roofed + noFlight), `${id}: ${noFlight} roofs that could hold a room have no flight up`);
    report.push(`${id}: ${ok} of ${bs.length} planned (${(100 * failed / Math.max(bs.length, 1)).toFixed(1)} % failed)`
      + (kitT.roof === 'flat' ? '' : `, ${roofed} with a room under the roof, ${low} with a roof drawn too low to stand in`
        + (noFlight ? `, ${noFlight} with no room below for its flight` : ''))
      + [...drawn].map(([why, n]) => `\n    ${n} × ${why}, as the outside draws them`).join(''));
  }
  console.log(`interior plans, 1871 houses:\n  ${report.join('\n  ')}`);
});
