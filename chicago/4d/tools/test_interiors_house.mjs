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
// T-4102: half the frame cottages are drawn at one and a half storeys (kit-recipe.json, the
// timber_cottage `half` variant), each with a garret lit by its front gable window, and no
// planned room, door or flight is lower than a person stands (tooLowToStand, below).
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
import { formOf, exteriorOpenings, levels as storeyLevels, roofHeight, gableWindows } from '../interiors/lib/exterior.mjs';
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

// T-4102: nothing a visitor walks may be too low to stand in (the owner, 2026-12-08: "nothing too
// low to stand in should be possible"). The contract's least heights (lib/plan.mjs): a room's
// ceiling 2.1 m, a walked portal's head 1.9 m, 2.0 m of headroom over a flight. Under a roof
// these are read from the roof as drawn, not from the plan's own numbers: a room must have at
// least MIN_STAND_M2 of floor under 2.1 m of clear, a door its head of clear at both jambs, a
// flight 2.0 m of clear over the whole of its outline, which is where it lands.
const STAND_M = 2.1, DOOR_M = 1.9, FLIGHT_M = 2.0, MIN_STAND_M2 = 1.2, STAND_W_M = 0.5, SLAB_M = 0.3;
const GRID_M = 0.05;   // a room's floor is read on this grid, so it may read up to a cell short each side
function inPoly([x, z], poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
function tooLowToStand(plan, t, b) {
  const out = [];
  const top = plan.levels.at(-1);
  const f = top.roof ? roofHeight(t, b) : null;
  const clear = (p) => f(p[0], p[1]) - ROOF_M;
  const underRoof = (level) => top.roof && level === top.index;
  for (const lv of plan.levels) if (!lv.roof && lv.height_m - SLAB_M < STAND_M) out.push(`level ${lv.index}: ${(lv.height_m - SLAB_M).toFixed(2)} m clear`);
  const rooms = new Map(plan.rooms.map((r) => [r.id, r]));
  for (const r of plan.rooms) {
    if (!(r.ceiling.height_m >= STAND_M)) out.push(`room ${r.id}: a ${r.ceiling.height_m} m ceiling`);
    if (!underRoof(r.level)) continue;
    const xs = r.polygon.map((p) => p[0]), zs = r.polygon.map((p) => p[1]);
    // the floor under STAND_M of roof: its area, and its widest run across and along. Found
    // first on a 0.2 m grid, then read on a GRID_M grid within 0.2 m of what was found (a floor
    // the coarse grid misses is under 0.2 m wide, too narrow, and reads as none)
    const x0r = Math.min(...xs), x1r = Math.max(...xs), z0r = Math.min(...zs), z1r = Math.max(...zs);
    const rectRoom = r.polygon.length === 4 && r.polygon.every((p) => (p[0] === x0r || p[0] === x1r) && (p[1] === z0r || p[1] === z1r));
    const inside = rectRoom ? () => true : (p) => inPoly(p, r.polygon);
    let bx = [Infinity, -Infinity], bz = [Infinity, -Infinity];
    for (let x = x0r + 0.1; x < x1r; x += 0.2) for (let z = z0r + 0.1; z < z1r; z += 0.2) {
      if (clear([x, z]) >= STAND_M) { bx = [Math.min(bx[0], x), Math.max(bx[1], x)]; bz = [Math.min(bz[0], z), Math.max(bz[1], z)]; }
    }
    const g = GRID_M, x0 = Math.max(x0r, bx[0] - 0.2), z0 = Math.max(z0r, bz[0] - 0.2);
    const nx = Math.max(0, Math.floor((Math.min(x1r, bx[1] + 0.2) - x0) / g)), nz = Math.max(0, Math.floor((Math.min(z1r, bz[1] + 0.2) - z0) / g));
    const col = new Int32Array(nx);
    let stand = 0, across = 0, along = 0;
    for (let j = 0; j < nz; j++) {
      let run = 0;
      for (let i = 0; i < nx; i++) {
        const p = [x0 + (i + 0.5) * g, z0 + (j + 0.5) * g];
        if (clear(p) >= STAND_M && inside(p)) { stand += g * g; run++; col[i]++; across = Math.max(across, run); along = Math.max(along, col[i]); }
        else { run = 0; col[i] = 0; }
      }
    }
    // a cell short at each side: 2 * GRID_M off each run, and that border off the area
    const wide = Math.min(across, along) * g + 2 * g;
    if (wide < STAND_W_M || stand + 2 * g * (across + along) * g < MIN_STAND_M2) {
      out.push(`room ${r.id}: a floor ${(Math.min(across, along) * g).toFixed(2)} m wide and ${stand.toFixed(2)} m² under ${STAND_M} m of roof`);
    }
  }
  for (const p of plan.portals) {
    if (!PORTALS[p.kind]?.walk) continue;
    if (!(p.head_m >= DOOR_M)) out.push(`portal ${p.id}: a ${p.head_m} m head`);
    const r = p.rooms.map((id) => rooms.get(id)).find((x) => x);
    if (r && underRoof(r.level)) for (const q of p.edge) if (clear(q) < p.head_m) out.push(`portal ${p.id}: ${clear(q).toFixed(2)} m of roof over its jamb`);
  }
  for (const s of plan.stairs) {
    if (!underRoof(s.to.level)) continue;
    const xs = s.polygon.map((p) => p[0]), zs = s.polygon.map((p) => p[1]);
    const c = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
    for (const q of [...s.polygon, c]) if (clear(q) < FLIGHT_M - 0.01) out.push(`stair ${s.id}: lands under ${clear(q).toFixed(2)} m of roof at ${q}`);
  }
  // a roof that holds no room has no level under it and no flight up into it
  if (!top.roof && plan.stairs.some((s) => s.to.level >= plan.levels.length)) out.push('a flight climbs into an unfloored roof');
  return out;
}

test('a plan with a room, door or flight too low to stand in is caught (T-4102)', () => {
  const b = buildings.find((x) => x.kit === 'timber_cottage' && formOf(template('timber_cottage'), x).variant === 'half');
  const r = generateHousePlan(b, template('timber_cottage'), library);
  assert.ok(r.ok && r.plan.levels.at(-1).roof, b.id);
  const tf = formOf(template('timber_cottage'), b);
  assert.deepEqual(tooLowToStand(r.plan, tf, b), []);
  // the same plan under the one-storey roof: its garret and flight would stand too low
  const one = template('timber_cottage');
  assert.ok(roofTooLow(one, b, r.plan.levels[0].height_m) || tooLowToStand(r.plan, one, b).length, `${b.id}: the one-storey roof would hold it`);
  const low = structuredClone(r.plan);
  low.rooms.find((x) => x.level === 0).ceiling.height_m = 2.0;
  assert.match(tooLowToStand(low, tf, b).join('\n'), /a 2 m ceiling/);
  const door = structuredClone(r.plan);
  door.portals.find((x) => x.kind === 'doorway').head_m = 1.8;
  assert.match(tooLowToStand(door, tf, b).join('\n'), /a 1.8 m head/);
});

test('half the frame cottages are drawn at one and a half storeys, each with a garret lit from its gable (T-4102)', () => {
  const kitT = template('timber_cottage');
  const bs = buildings.filter((x) => x.kit === 'timber_cottage');
  const half = bs.filter((x) => formOf(kitT, x).variant === 'half');
  const share = kitT.variants.find((v) => v.variant === 'half').when.share_by_id;
  assert.equal(share, 0.5);
  assert.ok(Math.abs(half.length / bs.length - share) < 0.02, `${half.length} of ${bs.length}`);
  for (const b of half.slice(0, 300)) {
    const t = formOf(kitT, b);
    assert.equal(gableWindows(t).length, 1);
    const r = generateHousePlan(b, kitT, library);
    assert.ok(r.ok, b.id);
    const top = r.plan.levels.at(-1);
    assert.equal(top.roof, 'gable', `${b.id}: no garret`);
    const win = r.plan.portals.find((p) => p.exterior?.floor === t.storeys);
    assert.ok(win && r.plan.rooms.find((x) => x.id === win.rooms[0]).kind === 'garret', `${b.id}: the gable window is not answered from the garret`);
  }
});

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
      // T-4080: a closet off a chamber is the chamber's (tools/test_interiors_shapes.mjs checks it)
      r.plan = { ...r.plan, rooms: r.plan.rooms.filter((x) => x.kind !== 'clothes_closet') };
      const g = r.plan.rooms.filter((x) => x.level === 0);
      assert.ok(g.some((x) => x.kind === 'parlor') && g.some((x) => x.kind === 'kitchen'), `${b.id}: ground rooms`);
      const roof = r.plan.levels.at(-1).roof ? r.plan.levels.length - 1 : null;
      // T-4078: over a kitchen ell, a servant's room or a water closet
      for (const x of r.plan.rooms.filter((x) => x.level > 0 && x.level !== roof)) assert.ok(['chamber', 'house_hall', 'servants_room', 'water_closet'].includes(x.kind), `${b.id}: ${x.kind} upstairs`);
      for (const x of r.plan.rooms.filter((x) => x.level === roof)) assert.ok(['garret', 'attic_chamber'].includes(x.kind), `${b.id}: ${x.kind} under the roof`);
      for (const s of r.plan.stairs) {
        const foot = r.plan.rooms.find((x) => x.id === s.from.room);
        // the storeys' flights stand in a hall; the flight to the roof in any room but the parlor
        if (s.to.level === roof) assert.ok(!['parlor', 'water_closet'].includes(foot.kind), `${b.id}: the garret stair stands in the ${foot.kind}`);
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

test('every house of 1871 is planned, reachable, stair-safe, high enough to stand in and answers its outside', () => {
  const report = [];
  for (const id of HOUSES) {
    const kitT = template(id);
    const bs = buildings.filter((b) => b.kit === id);
    let ok = 0, roofed = 0, low = 0, noFlight = 0, half = 0;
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
      if (t.variant === 'half') half++;
      assert.deepEqual(tooLowToStand(r.plan, t, b), [], `${b.id}: too low to stand in`);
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
      + (half ? `, ${half} at one and a half storeys` : '')
      + (kitT.roof === 'flat' ? '' : `, ${roofed} with a room under the roof, ${low} with a roof drawn too low to stand in`
        + (noFlight ? `, ${noFlight} with no room below for its flight` : ''))
      + [...drawn].map(([why, n]) => `\n    ${n} × ${why}, as the outside draws them`).join(''));
  }
  console.log(`interior plans, 1871 houses:\n  ${report.join('\n  ')}`);
});
