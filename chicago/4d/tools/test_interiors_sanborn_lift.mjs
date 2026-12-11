// T-4085: the 1868-9 Sanborn sheets lift generated interiors from reconstructed to inferred.
// node --test tools/test_interiors_sanborn_lift.mjs   (from chicago/4d)
//
// Every generated building of the 1871 town whose centre falls inside a footprint read off a
// registered sheet (data/traces/sanborn_1868_9/readings.json) is planned with the readings'
// index, and the census prints how many moved from reconstructed to inferred and why the rest
// did not. A lifted plan names the atlas, records the survey's date beside the scene's, keeps
// its rooms reconstructed and passes the contract; a building no sheet covers plans exactly as
// it did before.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generatePlan, plans as shopPlans } from '../interiors/lib/generate.mjs';
import { generateHousePlan, plans as housePlans } from '../interiors/lib/house.mjs';
import { generateWorksPlan, plans as worksPlans } from '../interiors/lib/works.mjs';
import { sanbornIndex, sanbornAgreement, SANBORN_1868_9 } from '../interiors/lib/sanborn.mjs';
import { formOf } from '../interiors/lib/exterior.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const kit = read('data/context/1871/kit.json');
const library = read('interiors/library/rooms-1871.json');
const buildings = read('data/context/1871.json').buildings;
const readings = read('data/traces/sanborn_1868_9/readings.json');
const sourceIds = new Set(fs.readdirSync(path.join(ROOT, 'data/sources')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)));
const template = (id) => kit.templates.find((t) => t.id === id);
const generatorOf = (t) => (shopPlans(t) ? generatePlan : worksPlans(t) ? generateWorksPlan : housePlans(t) ? generateHousePlan : null);
const index = sanbornIndex(readings, buildings);

test('the readings are the registered sheets\' footprints, each dated 1868-9 and inferred', () => {
  assert.ok(readings.footprints.length > 0);
  for (const r of readings.footprints) {
    assert.equal(r.grade, 'inferred', r.id);
    assert.equal(r.describes, '1868-1869', r.id);
    assert.deepEqual(r.sources, [SANBORN_1868_9], r.id);
    assert.ok([9, 10, 14].includes(r.sheet), `${r.id} is on a registered sheet`);
    assert.ok(r.storeys == null || r.storeys > 0, r.id);
    assert.ok(r.construction == null || ['brick', 'frame', 'stone'].includes(r.construction), r.id);
  }
});

test('a reading agrees only with the storeys, construction and use the town draws', () => {
  const c4 = template('commercial_4'), shop = template('frame_shop'), stable = template('stable');
  assert.equal(sanbornAgreement({ storeys: 4, construction: 'brick', use: null }, c4).agrees, true);
  assert.equal(sanbornAgreement({ storeys: 4.5, construction: 'brick', use: null }, c4).why, 'a half storey on the sheet');
  assert.equal(sanbornAgreement({ storeys: 5, construction: 'brick', use: null }, c4).why, 'more storeys on the sheet');
  assert.equal(sanbornAgreement({ storeys: 4, construction: 'frame', use: null }, c4).why, 'frame on the sheet, masonry drawn');
  assert.equal(sanbornAgreement({ storeys: 2, construction: 'brick', use: null }, shop).why, 'brick on the sheet, timber drawn');
  assert.equal(sanbornAgreement({ storeys: 4, construction: 'brick', use: 'hotel' }, c4).why, 'a use the program does not draw');
  assert.equal(sanbornAgreement({ storeys: 1, construction: 'frame', use: 'stable' }, stable).agrees, true);
  assert.equal(sanbornAgreement({ storeys: null, construction: 'brick', use: null }, c4).agrees, false);
});

test('the census: buildings the sheets move from reconstructed to inferred', () => {
  let moved = 0, failed = 0;
  const kept = new Map(), byKit = new Map();
  for (const b of buildings) {
    const reading = index.get(b.id);
    if (!reading) continue;
    const kitT = template(b.kit), generate = generatorOf(kitT);
    if (!generate) continue;
    const r = generate(b, kitT, library, { sourceIds, sanborn: index });
    if (!r.ok) { failed++; continue; }
    const agreement = sanbornAgreement(reading, formOf(kitT, b));
    if (r.plan.grade === 'inferred') {
      assert.ok(agreement.agrees, b.id);
      assert.ok(r.plan.sources.includes(SANBORN_1868_9), b.id);
      assert.equal(r.plan.evidence.describes, '1868-1869', b.id);
      assert.equal(r.plan.evidence.scene, '1871', b.id);
      assert.equal(r.plan.evidence.reading, reading.id, b.id);
      assert.ok(r.plan.rooms.every((room) => room.grade === 'reconstructed'), `${b.id}: the sheet draws no rooms`);
      moved++;
      byKit.set(b.kit, (byKit.get(b.kit) ?? 0) + 1);
    } else {
      assert.equal(r.plan.grade, 'reconstructed', b.id);
      assert.equal(agreement.agrees, false, b.id);
      kept.set(agreement.why, (kept.get(agreement.why) ?? 0) + 1);
    }
  }
  const covered = moved + failed + [...kept.values()].reduce((a, n) => a + n, 0);
  console.log(`1868-9 Sanborn lift, generated 1871 interiors (sheets 9, 10 and 14):\n`
    + `  ${covered} buildings stand inside a footprint read off a sheet\n`
    + `  ${moved} moved from reconstructed to inferred (${[...byKit].sort().map(([k, n]) => `${k} ${n}`).join(', ')})\n`
    + [...kept].sort((a, b) => b[1] - a[1]).map(([why, n]) => `  ${n} stay reconstructed: ${why}\n`).join('')
    + (failed ? `  ${failed} could not be planned\n` : ''));
  assert.ok(moved > 0, 'some building is lifted');
  assert.equal(failed, 0);
});

test('a building no sheet covers plans as it did without the readings', () => {
  const sample = buildings.filter((b) => !index.has(b.id) && generatorOf(template(b.kit))).filter((_, i) => i % 997 === 0);
  assert.ok(sample.length > 20);
  for (const b of sample) {
    const kitT = template(b.kit), generate = generatorOf(kitT);
    assert.deepEqual(generate(b, kitT, library, { sourceIds, sanborn: index }), generate(b, kitT, library, { sourceIds }), b.id);
  }
});

// T-4113 (the owner, 2026-12-08: "Match the Sanborn map"): the 1871 town draws every building a
// legible reading covers with the sheet's storeys and its brick or frame
// (generators/city_1871_emit.py lay_sanborn), so no lift is withheld for storeys or
// construction; a reading with no storey figure legible is the one reason left, and a use no
// generator plans keeps its interior reconstructed.
test('T-4113: the town draws each legible reading\'s storeys and construction', () => {
  const doc = read('data/context/1871.json');
  assert.equal(doc.sanborn_1868_9.source, SANBORN_1868_9);
  assert.equal(doc.sanborn_1868_9.grade, 'inferred');
  const why = new Map();
  let tagged = 0;
  for (const b of buildings) {
    const reading = index.get(b.id);
    if (!reading) { assert.equal(b.sanborn, undefined, `${b.id} carries a reading it does not stand in`); continue; }
    const kitT = template(b.kit);
    if (reading.storeys == null || reading.construction == null) {
      assert.equal(b.sanborn, undefined, b.id);
    } else {
      assert.equal(b.sanborn, reading.id, b.id);
      assert.equal(b.sheet_storeys, reading.storeys, b.id);
      tagged++;
    }
    const a = sanbornAgreement(reading, formOf(kitT, b));
    if (!a.agrees) why.set(a.why, (why.get(a.why) ?? 0) + 1);
  }
  assert.ok(tagged > 300);
  for (const w of why.keys()) assert.ok(['no storeys legible on the sheet', 'no construction legible on the sheet', 'a use the program does not draw'].includes(w), w);
});

test('T-4113: a sheet form is drawn only for a building its sheet reads at those storeys', () => {
  for (const b of buildings) {
    const f = formOf(template(b.kit), b);
    if (f.when?.sheet_storeys != null) assert.equal(b.sheet_storeys, f.when.sheet_storeys, b.id);
  }
  // a building without a reading never meets a sheet form, whatever its size
  for (const t of kit.templates) for (const v of t.variants ?? []) {
    if (v.when?.sheet_storeys == null) continue;
    assert.notEqual(formOf(t, { id: 'x', eave_m: 1, width_m: 1 }), v, `${t.id}.${v.variant}`);
    assert.equal(formOf(t, { id: 'x', eave_m: 99, width_m: 99, sheet_storeys: v.when.sheet_storeys }), v, `${t.id}.${v.variant}`);
    assert.equal(v.storeys + (v.half_storey ? 0.5 : 0), v.when.sheet_storeys, `${t.id}.${v.variant} draws its sheet's storeys`);
  }
});
