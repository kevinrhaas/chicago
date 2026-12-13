// T-4084: the stable, shed, warehouse and works generator.
// node --test tools/test_interiors_works.mjs   (from chicago/4d)
//
// Every stable, industrial_shed, warehouse and factory of the 1871 town is planned and
// checked against the contract and its own outside here, and the failure rate per kit is
// printed. A building whose outside draws a walk-in door too small to walk through (under
// 0.58 m wide, as a narrow shed's scaled loading doors are, or under 1.9 m high, as a low
// stable's are) cannot be entered and is not planned; the test names those and fails on
// any other failure. Since T-4102 the outside draws none such: low stables and narrow
// sheds, warehouses and works are drawn from size variants of their kits, and every one plans.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateWorksPlan, plans } from '../interiors/lib/works.mjs';
import { plans as shopPlans } from '../interiors/lib/generate.mjs';
import { plans as housePlans } from '../interiors/lib/house.mjs';
import { validatePlan, PORTALS } from '../interiors/lib/plan.mjs';
import { formOf, exteriorOpenings, levels as storeyLevels } from '../interiors/lib/exterior.mjs';
import { anachronisms } from '../interiors/lib/anachronism.mjs';
import { contains } from '../interiors/lib/geometry.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const kit = read('data/context/1871/kit.json');
const library = read('interiors/library/rooms-1871.json');
const banned = read('interiors/anachronisms/1871.json');
const context = read('data/context/1871.json');
const buildings = context.buildings ?? context;
const template = (id) => kit.templates.find((t) => t.id === id);
const sourceIds = new Set(fs.readdirSync(path.join(ROOT, 'data/sources')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)));
const WORKS = ['stable', 'industrial_shed', 'warehouse', 'factory'];

/** Why the outside, as drawn, leaves no way in; null when it does not. */
function drawnUnenterable(t, b) {
  t = formOf(t, b);
  const lv = storeyLevels(t, b.eave_m);
  if (lv.some((z, i) => i > 0 && z - lv[i - 1] < 2.5)) return 'storeys drawn under 2.5 m';
  const ex = exteriorOpenings(t, { width_m: b.width_m, depth_m: b.depth_m, eave_m: b.eave_m });
  const len = (e) => Math.hypot(e[1][0] - e[0][0], e[1][1] - e[0][1]);
  const doors = ex.openings.filter((o) => o.portal === 'street_door');
  if (doors.some((o) => len(o.edge) < PORTALS.street_door.min_w)) return `a door drawn under ${PORTALS.street_door.min_w} m wide`;
  if (doors.some((o) => o.head_m < 1.9)) return 'a door drawn under 1.9 m high';
  return null;
}

test('every kit is planned by exactly one generator', () => {
  assert.deepEqual(kit.templates.filter(plans).map((t) => t.id).sort(), [...WORKS].sort());
  for (const t of kit.templates) {
    const n = [plans, shopPlans, housePlans].filter((p) => p(t)).length;
    assert.equal(n, 1, `${t.id} is planned by ${n} generators`);
  }
});

test('a storeyed building climbs by an open stair, one flight a storey, none over another', () => {
  for (const id of ['warehouse', 'factory']) {
    const kitT = template(id);
    for (const b of buildings.filter((x) => x.kit === id).slice(0, 60)) {
      const t = formOf(kitT, b);   // T-4102: the size variant the town draws it with
      const r = generateWorksPlan(b, t, library);
      if (!r.ok) continue;
      assert.equal(r.plan.stairs.length, t.storeys - 1, b.id);
      for (const s of r.plan.stairs) {
        const a = r.plan.rooms.find((x) => x.id === s.from.room);
        assert.ok(contains(a.polygon, s.polygon), `${b.id}: ${s.id}`);
      }
      assert.deepEqual(anachronisms(r.plan, banned), [], `${b.id}: anachronism`);
    }
  }
});

test('a frame stable is drawn as a stable, a livery, a smithy or a workshop, the same one every time', () => {
  const t = template('stable');
  const bs = buildings.filter((x) => x.kit === 'stable').slice(0, 1500);
  const schemes = new Set(bs.map((b) => generateWorksPlan(b, formOf(t, b), library).plan?.scheme).filter(Boolean));
  assert.deepEqual([...schemes].sort(), ['livery', 'smithy', 'stable', 'workshop']);
  const p = generateWorksPlan(bs[0], t, library);
  assert.deepEqual(p.plan, generateWorksPlan(bs[0], t, library).plan);
});

test('every stable, shed, warehouse and works of 1871 that can be entered is planned', () => {
  const report = [];
  for (const id of WORKS) {
    const kitT = template(id);
    const bs = buildings.filter((b) => b.kit === id);
    let ok = 0;
    const drawn = new Map();
    for (const b of bs) {
      const t = formOf(kitT, b);   // T-4102: the size variant the town draws it with
      const r = generateWorksPlan(b, t, library, { sourceIds });
      if (!r.ok) {
        const why = drawnUnenterable(t, b);
        assert.ok(why, `${b.id} (${id}) failed with a way in drawn:\n${r.errors.slice(0, 5).join('\n')}`);
        drawn.set(why, (drawn.get(why) ?? 0) + 1);
        continue;
      }
      ok++;
      const ex = exteriorOpenings(t, { width_m: b.width_m, depth_m: b.depth_m, eave_m: b.eave_m, attached: b.row === 'attached' });
      assert.deepEqual(validatePlan(r.plan, { openings: ex.openings, sourceIds }).errors, [], b.id);
    }
    report.push(`${id}: ${ok} of ${bs.length} planned (${(100 * (bs.length - ok) / Math.max(bs.length, 1)).toFixed(1)} % failed)`
      + [...drawn].map(([why, n]) => `\n    ${n} × ${why}, as the outside draws them`).join(''));
  }
  console.log(`interior plans, 1871 stables, sheds, warehouses and works:\n  ${report.join('\n  ')}`);
});
