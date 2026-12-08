// T-4081: the house generator. node --test tools/test_interiors_house.mjs   (from chicago/4d)
//
// Every house and cottage of the 1871 town (timber_cottage, timber_house, timber_hip,
// brick_cottage, brick_rowhouse, brick_mansard, villa_hip) is planned and checked against
// the contract and its own outside here, and the failure rate per kit is printed.
//
// Two kinds of house cannot be planned because of how the outside draws them, and the
// test names them rather than hiding them: a house whose storeys are drawn under 2.5 m
// floor to floor (most brick_rowhouses, three storeys in walls of 6.6 to 7.7 m), and a
// front door drawn under 0.58 m (four narrow villa_hips, a 13 m template scaled to 5 m).
// Any other failure fails the test, and the four frame kits and the brick cottage must
// all plan.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateHousePlan, plans, lampFor } from '../interiors/lib/house.mjs';
import { plans as shopPlans } from '../interiors/lib/generate.mjs';
import { validatePlan, PORTALS } from '../interiors/lib/plan.mjs';
import { exteriorOpenings, levels as storeyLevels } from '../interiors/lib/exterior.mjs';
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
    const t = template(id);
    for (const b of buildings.filter((x) => x.kit === id).slice(0, 200)) {
      const r = generateHousePlan(b, t, library);
      if (!r.ok) continue;
      const g = r.plan.rooms.filter((x) => x.level === 0);
      assert.ok(g.some((x) => x.kind === 'parlor') && g.some((x) => x.kind === 'kitchen'), `${b.id}: ground rooms`);
      for (const x of r.plan.rooms.filter((x) => x.level > 0)) assert.ok(['chamber', 'house_hall'].includes(x.kind), `${b.id}: ${x.kind} upstairs`);
      for (const s of r.plan.stairs) {
        const foot = r.plan.rooms.find((x) => x.id === s.from.room);
        assert.equal(foot.kind, 'house_hall', `${b.id}: stair ${s.id} stands in a ${foot.kind}`);
        assert.ok(contains(foot.polygon, s.polygon));
      }
      assert.equal(r.plan.stairs.length, t.storeys - 1, `${b.id}: a flight a storey`);
      for (const x of r.plan.rooms) assert.ok(library.kinds[x.kind] && area(x.polygon) >= 1.2);
      assert.deepEqual(anachronisms(r.plan, banned), [], `${b.id}: anachronism`);
    }
  }
});

test('every house of 1871 is planned, reachable, stair-safe and answers its outside', () => {
  const report = [];
  for (const id of HOUSES) {
    const t = template(id);
    const bs = buildings.filter((b) => b.kit === id);
    let ok = 0;
    const drawn = new Map();
    for (const b of bs) {
      const r = generateHousePlan(b, t, library, { sourceIds });
      if (!r.ok) {
        const why = drawnUnplannable(t, b);
        assert.ok(why, `${b.id} (${id}) failed with the outside drawn plannable:\n${r.errors.slice(0, 5).join('\n')}`);
        drawn.set(why, (drawn.get(why) ?? 0) + 1);
        continue;
      }
      ok++;
      const ex = exteriorOpenings(t, { width_m: b.width_m, depth_m: b.depth_m, eave_m: b.eave_m, attached: b.row === 'attached' });
      assert.deepEqual(validatePlan(r.plan, { openings: ex.openings, sourceIds }).errors, [], b.id);
    }
    const failed = bs.length - ok;
    if (MUST_ALL_PLAN.includes(id)) assert.equal(failed, 0, `${id}: ${failed} failed`);
    report.push(`${id}: ${ok} of ${bs.length} planned (${(100 * failed / Math.max(bs.length, 1)).toFixed(1)} % failed)`
      + [...drawn].map(([why, n]) => `\n    ${n} × ${why}, as the outside draws them`).join(''));
  }
  console.log(`interior plans, 1871 houses:\n  ${report.join('\n  ')}`);
});
