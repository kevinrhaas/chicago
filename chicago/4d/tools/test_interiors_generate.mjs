// T-4062, T-4064 and T-4065: the 1871 room library and the plan generator for the shop
// blocks. node --test tools/test_interiors_generate.mjs   (from chicago/4d)
//
// Every shop block in the 1871 town (frame_shop and commercial_2 to commercial_6) is
// planned and checked against the contract here, and the failure rate is printed: it is
// the generator's acceptance number, and the gate holds it at zero for commercial_3.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generatePlan, plans, hashSeed, flightFor } from '../interiors/lib/generate.mjs';
import { validatePlan, CEILINGS } from '../interiors/lib/plan.mjs';
import { exteriorOpenings, levels as storeyLevels, round, formOf } from '../interiors/lib/exterior.mjs';
import { anachronisms, checkList } from '../interiors/lib/anachronism.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const kit = read('data/context/1871/kit.json');
const library = read('interiors/library/rooms-1871.json');
const banned = read('interiors/anachronisms/1871.json');
const context = read('data/context/1871.json');
const buildings = context.buildings ?? context;
const template = (id) => kit.templates.find((t) => t.id === id);
const sourceIds = new Set(fs.readdirSync(path.join(ROOT, 'data/sources')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)));

test('the room library lists every kind with a recipe the generator can read', () => {
  assert.equal(library.schema, 'interior-library/1');
  assert.ok(library.serves.includes(library.year));
  for (const [kind, k] of Object.entries(library.kinds)) {
    assert.ok(k.label, `${kind}: label`);
    assert.ok(Array.isArray(k.area_m2) && k.area_m2[0] > 0 && k.area_m2[1] > k.area_m2[0], `${kind}: area_m2 range`);
    assert.ok(k.min_width_m > 0, `${kind}: min_width_m`);
    assert.ok(CEILINGS.includes(k.ceiling?.form), `${kind}: ceiling form`);
    assert.ok(Array.isArray(k.furnishing) && k.furnishing.length, `${kind}: furnishing groups`);
    assert.ok(Array.isArray(k.lamps) && k.lamps.every((l) => l.kind && l.tags?.length && l.per_m2 > 0), `${kind}: lamps`);
    assert.equal(k.grade, 'reconstructed', `${kind}: no source registered yet lifts a kind above reconstructed`);
    for (const s of k.sources) assert.ok(sourceIds.has(s), `${kind}: source ${s} resolves`);
  }
  // No lamp a kind may light is on the scene year's anachronism list.
  const tags = new Set(Object.values(library.kinds).flatMap((k) => k.lamps.flatMap((l) => l.tags)));
  assert.deepEqual(checkList(banned), []);
  for (const e of banned.items) for (const t of e.tags) assert.ok(!tags.has(t), `lamp tag ${t} is listed as an anachronism`);
});

test('a flight is drawn from legal risers and treads, steepening only when it must', () => {
  const f = flightFor(4.49, 8);
  assert.ok(f.risers * 0.2 >= 4.49 && f.tread_m === 0.26);
  const tight = flightFor(4.49, 4.6);
  assert.ok(tight && tight.run_m <= 4.6 && 4.49 / tight.risers <= 0.22);
  assert.equal(flightFor(4.49, 2), null);
});

test('the same building always gets the same plan, and another building another', () => {
  const t = template('commercial_3');
  const [a, b] = buildings.filter((x) => x.kit === 'commercial_3');
  const p1 = generatePlan(a, t, library), p2 = generatePlan(a, t, library);
  assert.ok(p1.ok && p2.ok);
  assert.deepEqual(p1.plan, p2.plan);
  assert.equal(p1.plan.seed, hashSeed(a.id));
  assert.notDeepEqual(generatePlan(b, t, library).plan.rooms, p1.plan.rooms);
});

test('storey heights match the outside, and every room kind is in the library', () => {
  const t = template('commercial_3');
  for (const b of buildings.filter((x) => x.kit === 'commercial_3').slice(0, 50)) {
    const { plan } = generatePlan(b, t, library);
    const lv = storeyLevels(t, b.eave_m).map(round);
    // a sheet's half storey (T-4113 `sheet_storeys`) is a garret in the roof, above the eave (T-4422)
    plan.levels.filter((l) => !l.roof).forEach((l, i) => {
      assert.ok(Math.abs(l.floor_m - lv[i]) < 0.002 && Math.abs(l.floor_m + l.height_m - lv[i + 1]) < 0.002, `${b.id} level ${i}`);
    });
    for (const r of plan.rooms) assert.ok(library.kinds[r.kind], `${b.id}: ${r.kind} is not a library kind`);
    assert.deepEqual(anachronisms(plan, banned), [], `${b.id}: anachronism`);
  }
});

test('every shop block of 1871 is planned, reachable, stair-safe and answers its outside', () => {
  const report = [];
  for (const t of kit.templates.filter(plans)) {
    const bs = buildings.filter((b) => b.kit === t.id);
    let ok = 0, reseeded = 0;
    const faults = new Map();
    for (const b of bs) {
      const r = generatePlan(b, t, library, { sourceIds });
      if (!r.ok) { faults.set(r.errors[0], (faults.get(r.errors[0]) ?? 0) + 1); continue; }
      ok++;
      if (r.attempts > 1) reseeded++;
      // checked once in generatePlan; checked again here against the building's own
      // openings, so a generator that skipped its check could not pass
      // (T-4113: against the form the town draws it with, a sheet's form where it has one)
      const ex = exteriorOpenings(formOf(t, b), { width_m: b.width_m, depth_m: b.depth_m, eave_m: b.eave_m, attached: b.row === 'attached' });
      const v = validatePlan(r.plan, { openings: ex.openings, sourceIds });
      assert.deepEqual(v.errors, [], `${b.id}`);
    }
    const failed = bs.length - ok;
    report.push(`${t.id}: ${ok} of ${bs.length} planned (${(100 * failed / Math.max(bs.length, 1)).toFixed(1)} % failed, ${reseeded} reseeded)`
      + [...faults].slice(0, 3).map(([e, n]) => `\n    ${n} × ${e}`).join(''));
    if (t.id === 'commercial_3') assert.equal(failed, 0, `commercial_3 plans failed:\n${[...faults].map(([e, n]) => `${n} × ${e}`).join('\n')}`);
  }
  console.log(`interior plans, 1871 shop blocks:\n  ${report.join('\n  ')}`);
});
