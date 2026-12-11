#!/usr/bin/env node
// Independent measured pins, including actual confidence transitions; no WebGL.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { renderBudget, yearDetailLevels, YEAR_DETAIL_CEILINGS } from '../renderers/web/js/render-budget.js';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/three.module.js', import.meta.url).href;
const confidenceSource = fs.readFileSync(new URL('../renderers/web/js/confidence.js', import.meta.url), 'utf8')
  .replace("from 'three'", `from '${vendor}'`);
const { createConfidenceView } = await import('data:text/javascript;base64,' + Buffer.from(confidenceSource).toString('base64'));
// T-3605: ordinary Full 3,470,000 -> 3,495,000 (main.js, the Gifford street faces).
// T-3622: Full 3,495,000 -> 3,605,000, Balanced 2,675,000 -> 2,750,000, Light
// 1,190,000 -> 1,305,000 (main.js, the owner's answer a; West prairie re-priced).
// T-3656: owner-authorized ordinary Full 3,630,000 (measured peak plus standing margin).
const full = Object.freeze({ drawCalls: 7800, triangles: 3630000 });
const expectedGhost = { drawCalls: 8900, triangles: 3870000 };
let checks = 0;
function check(name, fn) { fn(); checks++; console.log('PASS ' + name); }
check('Full active Ghost uses independently measured draw and triangle pins', () => {
  assert.equal(Math.ceil(8469 * 1.05 / 100) * 100, 8900);
  // Retain both independently measured decisions: PR1910's stricter allowance
  // was already qualified, then concurrent T-3535 retained its defended margin.
  assert.equal(3737315 - 3675000, 62315);
  const priorBAllowance = Math.ceil((3737315 + 1678 * 3) / 25000) * 25000;
  assert.equal(priorBAllowance, 3750000);
  assert.equal(priorBAllowance - 3737315, 12685);
  assert.equal(Math.ceil((3737315 + 18059) / 5000) * 5000, 3760000);
  // T-3556: the reading with two 1835 townspeople out at their far rung, + the same margin.
  assert.equal(3737315 + 13836 + 13811, 3764962);
  assert.equal(Math.ceil((3764962 + 18059) / 5000) * 5000, 3785000);
  // T-3655: the gate's stand re-read at 3842482 (dev aadceb658) and 3847921 (PR #2150);
  // the highest + the same margin. The T-3556 allowance is kept in the arithmetic as history.
  assert.equal(Math.ceil((3847921 + 18059) / 5000) * 5000, 3870000);
  assert.equal(expectedGhost.triangles - 3847921, 22079);
  assert.deepEqual(renderBudget(full, 'full', true), expectedGhost);
});
check('the resolver does not mutate or drop other base policy fields', () => {
  const base = Object.freeze({ ...full, marker: 'preserve' });
  const selected = renderBudget(base, 'full', true);
  assert.deepEqual(base, { ...full, marker: 'preserve' });
  assert.deepEqual(selected, { ...expectedGhost, marker: 'preserve' });
  selected.drawCalls = 1;
  assert.equal(base.drawCalls, 7800);
});
check('Normal, Tint and inactive Ghost keep the original base object and limits', () => {
  for (const active of [false, undefined, null, 0, 'true']) assert.equal(renderBudget(full, 'full', active), full);
});
check('Balanced and Light preserve their exact ceilings with Ghost enabled', () => {
  for (const [detail, triangles] of [['balanced', 2750000], ['light', 1305000]]) {
    const base = Object.freeze({ drawCalls: 7800, triangles });
    assert.equal(renderBudget(base, detail, true), base);
    assert.deepEqual(base, { drawCalls: 7800, triangles });
  }
  const floor = Object.freeze({ drawCalls: 5900, triangles: 1305000 });
  assert.equal(renderBudget(floor, 'light', true), floor, 'an existing lower floor cannot be raised');
});
check('a higher inspection allowance is preserved in either dimension', () => {
  const inspection = Object.freeze({ drawCalls: 7800, triangles: 4600000 });
  assert.deepEqual(renderBudget(inspection, 'full', true), { drawCalls: 8900, triangles: 4600000 });
  const higher = Object.freeze({ drawCalls: 12000, triangles: 4600000 });
  assert.deepEqual(renderBudget(higher, 'full', true), higher);
  assert.equal(renderBudget(inspection, 'full', false), inspection);
});
check('actual confidence view enables the allowance only while Ghost is active', () => {
  const c = createConfidenceView();
  const selected = detail => renderBudget(full, detail, c.ghosting);
  assert.equal(selected('full'), full);
  c.setGrade('reconstructed', { mode: 'ghost', opacity: .4 });
  assert.equal(c.ghosting, false, 'a stored Ghost look with view off is inactive');
  assert.equal(selected('full'), full);
  c.set(true);
  assert.equal(c.ghosting, true); assert.deepEqual(selected('full'), expectedGhost);
  c.setHidden('reconstructed', true);
  assert.equal(c.ghosting, false); assert.equal(selected('full'), full);
  c.setHidden('reconstructed', false);
  assert.deepEqual(selected('full'), expectedGhost);
  c.set(false);
  assert.equal(selected('full'), full);
  c.set(true); c.setGrade('reconstructed', { mode: 'tint' });
  assert.equal(selected('full'), full);
});
check('multiple Ghost grades restore only when the last visible Ghost ends', () => {
  const c = createConfidenceView(); c.set(true);
  c.setGrade('inferred', { mode: 'ghost' }); c.setGrade('reconstructed', { mode: 'ghost' });
  assert.deepEqual(renderBudget(full, 'full', c.ghosting), expectedGhost);
  c.setHidden('inferred', true);
  assert.deepEqual(renderBudget(full, 'full', c.ghosting), expectedGhost);
  c.setHidden('reconstructed', true);
  assert.equal(renderBudget(full, 'full', c.ghosting), full);
  c.showAll(); assert.deepEqual(renderBudget(full, 'full', c.ghosting), expectedGhost);
  c.resetGrades(); assert.equal(renderBudget(full, 'full', c.ghosting), full);
});
check('detail transitions return to the original lower-tier and ordinary policies', () => {
  const c = createConfidenceView(); c.set(true); c.setGrade('inferred', { mode: 'ghost' });
  const balanced = Object.freeze({ drawCalls: 7800, triangles: 2750000 });
  assert.deepEqual(renderBudget(full, 'full', c.ghosting), expectedGhost);
  assert.equal(renderBudget(balanced, 'balanced', c.ghosting), balanced);
  assert.deepEqual(renderBudget(full, 'full', c.ghosting), expectedGhost);
  c.set(false); assert.equal(renderBudget(full, 'full', c.ghosting), full);
});
check('the actual smoke pin rejects stale, inflated and public/stat-divergent allowances', () => {
  const smoke = fs.readFileSync(new URL('./smoke_renderer.mjs', import.meta.url), 'utf8');
  const begin = smoke.indexOf('const confidenceBudgetPinned = ');
  assert.ok(begin >= 0, 'actual smoke budget predicate exists');
  const end = smoke.indexOf('\n    };', begin);
  assert.ok(end > begin, 'actual smoke budget predicate terminates');
  const predicate = new Function('return (' + smoke.slice(begin + 'const confidenceBudgetPinned = '.length, end + 6).trim().replace(/;$/, '') + ')')();
  const row = (detail, ghosting, budget, publicBudget = budget) => ({ year: '1835', detail, ghosting, budget, publicBudget });
  assert.equal(predicate(row('full', true, expectedGhost)), true);
  for (const triangles of [3675000, 3750000, 3750001, 3760001, 3785000, 3870001]) {
    assert.equal(predicate(row('full', true, { drawCalls: 8900, triangles })), false);
  }
  assert.equal(predicate(row('full', true, expectedGhost, { ...expectedGhost, triangles: 3785000 })), false);
  assert.equal(predicate(row('full', true, { ...expectedGhost, drawCalls: 8901 })), false);
  assert.equal(predicate(row('full', false, full)), true);
  for (const triangles of [3605000, 3630001]) {
    assert.equal(predicate(row('full', false, { drawCalls: 7800, triangles })), false);
  }
  assert.equal(predicate(row('full', false, full, { ...full, triangles: 3605000 })), false);
  assert.equal(predicate(row('full', false, { ...full, drawCalls: 7801 })), false);
  assert.equal(predicate(row('full', false, expectedGhost)), false);
  for (const [detail, triangles] of [['balanced', 2750000], ['light', 1305000]]) {
    assert.equal(predicate(row(detail, true, { drawCalls: 7800, triangles })), true);
    assert.equal(predicate(row(detail, true, expectedGhost)), false);
  }
});
check('T-3971: 1871 has its own Full and Balanced ceilings, priced from its own stands; Light never moves', () => {
  // Owner decision 2026-12-03: "Raise Full/Balanced, keep Light". Highest 1871 readings
  // (T-3968 business-inspect evidence, nine heads) + each tier's standing margin, to 5,000.
  assert.equal(Math.ceil((4996189 + 18059) / 5000) * 5000, 5015000);
  assert.equal(Math.ceil((4242454 + 16806) / 5000) * 5000, 4260000);
  // Raised 2026-12-11 (owner card, T-4010): 1871 grew; the Northwestern Publishing sign stand
  // read 5,593,156 at Full and 4,570,083 at Balanced. Same rule, same margins.
  assert.equal(Math.ceil((5593156 + 18059) / 5000) * 5000, 5615000);
  assert.equal(Math.ceil((4570083 + 16806) / 5000) * 5000, 4590000);
  assert.deepEqual(Object.keys(YEAR_DETAIL_CEILINGS), ['1871']);
  const table = Object.freeze({
    full: Object.freeze({ triangles: 3630000, declared: 3630000, protects: 'p-full', measured: 'm', shadowReachM: 240 }),
    balanced: Object.freeze({ triangles: 2750000, declared: 2750000, protects: 'p-bal', measured: 'm', shadowReachM: 240 }),
    light: Object.freeze({ triangles: 1305000, declared: 1305000, protects: 'p-light', measured: 'm', shadowReachM: 120 }),
  });
  for (const year of ['1812', '1835', '1904', 1835]) assert.equal(yearDetailLevels(table, year), table);
  for (const year of ['1871', 1871]) {
    const t = yearDetailLevels(table, year);
    assert.equal(t.full.triangles, 5615000); assert.equal(t.full.declared, 5615000);
    assert.equal(t.balanced.triangles, 4590000); assert.equal(t.balanced.declared, 4590000);
    assert.equal(t.light, table.light, 'Light is the phone floor: the same object, never raised');
    assert.equal(t.full.protects, 'p-full'); assert.equal(t.full.shadowReachM, 240);
    assert.match(t.full.measured, /T-3971/);
    assert.ok(t.full.declared > t.balanced.declared && t.balanced.declared > t.light.declared, 'still a ladder');
  }
  // Only raises: a table already above 1871's numbers (an inspection allowance) is kept.
  const high = { ...table, full: { ...table.full, triangles: 6000000, declared: 6000000 } };
  assert.equal(yearDetailLevels(high, '1871').full, high.full);
  assert.deepEqual(table.full.triangles, 3630000, 'the shared table is not mutated');
});
console.log(`render-budget: ${checks} policy/transition checks passed`);
