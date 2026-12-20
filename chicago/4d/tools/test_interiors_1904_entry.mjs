// T-4440: the 1904 Prairie Avenue houses walked into (Kevin, 2026-12-19).
// node --test tools/test_interiors_1904_entry.mjs   (from chicago/4d)
//
// interiors/lib/prairie-1904.mjs puts each house's plan (mansion.mjs on interiors/shells/1904.json)
// where buildings.js draws the house, and interior-entry.js prepares it on the worker
// (door.mjs prepareEntry's `mansion` payload). Held here:
//   - every house plans in the page's frame, as test_interiors_1904 plans it in the shells' own;
//   - the frame is turned, never mirrored: each plan's front door lands at the house's own front
//     door (data/humans/doors_1904.json, the leaf house-doors.js hangs and swings), within the
//     reach interior-entry.js binds the two by (PASSAGE_M), and the shells' frame placed as it is
//     would not (its off-centre doors land at the wrong end of the front);
//   - a record is refused for a house drawn mirrored or tipped;
//   - a sample of houses is prepared whole (plan, walk, mesh, furniture) through the worker's payload.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { planShell, houseRecord, censusOf, housePlan, planToKit } from '../interiors/lib/prairie-1904.mjs';
import { generateMansionPlan } from '../interiors/lib/mansion.mjs';
import { prepareEntry, contextFrame, toWorld, inRing } from '../interiors/lib/door.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const shells = read('interiors/shells/1904.json');
const library = read('interiors/library/rooms-1904.json');
const inside = read('data/humans/inside_1904.json');
const roster = read('data/humans/prairie_1904.json');
const doors = new Map(read('data/humans/doors_1904.json').structures.map((s) => [s.structure, s]));
// interior-entry.js PASSAGE_M (not imported: that module needs a page's three.js)
const PASSAGE_M = 3.5;

/** The matrix buildings.js draws a house's GLB with, from its placement (house-doors.js enu() undone). */
function matrixOf(pl, y = 0) {
  const th = (pl.rotation_deg * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th);
  // GLB x = u, -z = v; world e = x, n = -z: e = le + u c + v s, n = ln - u s + v c
  return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, pl.local_e, y, -pl.local_n, 1];
}
const plans = new Map();
for (const h of shells.houses) plans.set(h.id, housePlan(h, library, censusOf(inside, roster, h.id)));

test('every 1904 house plans in the page frame as it does in the shells\' own', () => {
  const bad = [];
  for (const h of shells.houses) {
    const own = generateMansionPlan(h, library, censusOf(inside, roster, h.id));
    if (own.ok && !plans.get(h.id).ok) bad.push(`${h.id}: ${plans.get(h.id).errors.join('; ')}`);
  }
  assert.deepEqual(bad, []);
  const ok = [...plans.values()].filter((g) => g.ok).length;
  console.log(`# ${ok} of ${shells.houses.length} houses plan`);
  assert.equal(ok, shells.houses.length);
});

test('planShell mirrors x and keeps every ring\'s winding', () => {
  const h = shells.houses.find((x) => x.id === 'armour_corwith_house_1945_prairie');
  const m = planShell(h);
  const area = (r) => r.reduce((a, p, i) => a + p[0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * p[1], 0) / 2;
  h.parts.forEach((p, i) => assert.ok(Math.abs(area(p.outline) - area(m.parts[i].outline)) < 1e-9, p.id));
  // the corner house's canted corner is on its north: the kit's v = W at the front, the plan's x < 0
  const [u, v] = planToKit(h, ...m.parts[0].outline.find(([x, z]) => z < -h.depth_m / 2 + 1e-6 && x < 0));
  assert.ok(Math.abs(u - h.depth_m) < 1e-6 && v > h.width_m / 2, `front corner at u ${u}, v ${v}`);
  assert.equal(h.parts[0].outline[0][0], shells.houses.find((x) => x.id === h.id).parts[0].outline[0][0], 'the file is not changed');
});

test('each plan\'s front door stands at its house\'s own front door (turned, never mirrored)', () => {
  const far = [], mirrored = [];
  let n = 0;
  for (const h of shells.houses) {
    const row = doors.get(h.id), front = row?.doors?.find((d) => d.id.endsWith(':front'));
    if (!row?.placement || !front?.leaf) continue;
    const rec = houseRecord(h, matrixOf(row.placement));
    assert.ok(rec, h.id);
    const plan = plans.get(h.id).plan, frame = contextFrame(rec);
    const doorsAt = plan.portals.filter((p) => p.kind === 'street_door').map((p) => toWorld(frame, (p.edge[0][0] + p.edge[1][0]) / 2, (p.edge[0][1] + p.edge[1][1]) / 2));
    const d = Math.min(...doorsAt.map(([e, nn]) => Math.hypot(e - front.leaf.local_e, nn - front.leaf.local_n)));
    n++;
    if (!(d < PASSAGE_M)) far.push(`${h.id}: ${d.toFixed(2)} m`);
    // the same shell placed unmirrored: its doors x would run the other way
    const own = generateMansionPlan(h, library, censusOf(inside, roster, h.id)).plan;
    const ownAt = own.portals.filter((p) => p.kind === 'street_door').map((p) => toWorld(frame, (p.edge[0][0] + p.edge[1][0]) / 2, (p.edge[0][1] + p.edge[1][1]) / 2));
    const d0 = Math.min(...ownAt.map(([e, nn]) => Math.hypot(e - front.leaf.local_e, nn - front.leaf.local_n)));
    if (d0 > d + 1) mirrored.push(h.id);
  }
  console.log(`# ${n} front doors placed; ${mirrored.length} would stand over a metre off unmirrored`);
  assert.deepEqual(far, []);
  assert.ok(n >= 60, `${n} houses have a front door to check`);
  assert.ok(mirrored.length >= 20, 'the mirror is what puts the off-centre doors right');
});

test('a house drawn mirrored or tipped is given no record', () => {
  const h = shells.houses[0];
  const pl = { local_e: 10, local_n: 20, rotation_deg: 30 };
  const m = matrixOf(pl);
  assert.ok(houseRecord(h, m));
  const mirror = m.slice(); mirror[8] = -mirror[8]; mirror[10] = -mirror[10];
  assert.equal(houseRecord(h, mirror), null);
  const tipped = m.slice(); tipped[1] = 0.5;
  assert.equal(houseRecord(h, tipped), null);
  // a record's front faces the street: the plan's -z is the kit's +u
  const rec = houseRecord(h, m), f = contextFrame(rec);
  const [e0, n0] = toWorld(f, 0, 0), [e1, n1] = toWorld(f, 0, -1);
  const th = (pl.rotation_deg * Math.PI) / 180;
  assert.ok(Math.hypot((e1 - e0) - Math.cos(th), (n1 - n0) + Math.sin(th)) < 1e-9);
});

test('a sample of houses is prepared whole on the worker\'s payload, wings walked as the house', () => {
  const kits = { period: read('interiors/furniture/period-kit.json'), dressing: read('interiors/furniture/dressing-kit.json'),
    models: read('interiors/furniture/models.json') };
  const sample = ['armour_corwith_house_1945_prairie', 'kimball_house_1801_prairie', 'rees_house_2110_prairie'];
  for (const id of sample) {
    const h = shells.houses.find((x) => x.id === id), row = doors.get(id);
    const building = houseRecord(h, matrixOf(row.placement));
    const res = prepareEntry({ building, template: null, library, kits, mansion: { shell: h, people: censusOf(inside, roster, id) } });
    assert.ok(res.ok, `${id}: ${(res.errors ?? []).join('; ')}`);
    assert.ok(res.bake.doors.length >= 1, `${id}: a street door`);
    assert.ok(res.furniture?.draws?.length > 10, `${id}: furnished`);
    // a wing standing out of the main body is the house's too (door.mjs withinShell's parts)
    for (const p of res.plan.footprint.parts ?? []) {
      const [x, z] = p.polygon.reduce((a, q) => [a[0] + q[0] / p.polygon.length, a[1] + q[1] / p.polygon.length], [0, 0]);
      assert.ok(inRing(x, z, p.polygon), `${id} ${p.id}`);
    }
  }
  // and a shell that cannot plan is refused, not entered
  const res = prepareEntry({ building: { id: 'x' }, template: null, library, mansion: { shell: { id: 'x', parts: [], openings: [], width_m: 1, depth_m: 1 } } });
  assert.equal(res.ok, false);
});
