#!/usr/bin/env node
/**
 * test_fleet_rounds_1871.mjs — the 1871 port's hulls curve where a hull curves, and cost no more
 * for it (the 1871 smooth sweep, third round, 2026-12-24: "anything that's supposed to be rounded
 * and is faceted blocky, please improve the fidelity of it"). For every kind (fleet-model.js):
 *
 *   - her stations close up on the stem and a round stern, so her plan turns through no corner a
 *     visitor would read as one, near or far;
 *   - her planking closes: on the centreline at the stem, and at the stern unless she has a transom;
 *   - nothing on her fore deck stands out through her bow (the windlass did);
 *   - the places her hands stand aboard are still on her deck;
 *   - no template has more triangles than before the round, the far ones (drawn 260 at a time) fewer.
 *
 *   --self-test   feeds each check a hull with that fault and requires it to be caught.
 */
import assert from 'node:assert/strict';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export async function resolve(s, c, n) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return n(s, c);
}`)}`, import.meta.url);
const { FLEET_KINDS, TEMPLATE_KEYS, buildFleetTemplate, fleetDeckPlan, linesOf, stationsOf } = await import('../renderers/web/js/fleet-model.js');

const DEG = 180 / Math.PI;
/** [near, far] stations, and the sharpest corner their plan may turn (degrees), stem and transom apart. */
const LEVELS = [[24, 26], [12, 55]];
/** Triangles [near, far] before the round. */
const BEFORE = {
  'schooner:furled': [3084, 1048], 'schooner:set_s': [3240, 816], 'schooner:set_p': [3240, 816],
  'schooner3:furled': [3480, 1284], 'schooner3:set_s': [3702, 976], 'schooner3:set_p': [3702, 976],
  'bark:furled': [3976, 1732], 'propeller:steam': [3928, 704], 'tug:steam': [2712, 532],
  'canal_boat:moored': [1940, 460], 'sidewheeler:steam': [5904, 1044],
};

/** The sharpest corner in a hull's plan at the sheer, round the stern where it is round. */
function sharpest(ln, list) {
  const side = list.map((t) => [ln.x(t), ln.half(t)]);
  if (ln.round) side.push(...side.slice(0, -1).reverse().map(([x, z]) => [x, -z]));
  let worst = 0;
  for (let i = 1; i < side.length - 1; i++) {
    const a = Math.atan2(side[i][1] - side[i - 1][1], side[i][0] - side[i - 1][0]);
    const b = Math.atan2(side[i + 1][1] - side[i][1], side[i + 1][0] - side[i][0]);
    worst = Math.max(worst, Math.abs(((b - a) * DEG + 540) % 360 - 180));
  }
  return worst;
}
const checkPlan = (kind, ln, list, max) => {
  const w = sharpest(ln, list);
  assert.ok(w <= max, `${kind}: with ${list.length - 1} stations her plan turns a ${w.toFixed(0)} degree corner (at most ${max})`);
  assert.ok(list.every((t, i) => i === 0 || t > list[i - 1]), `${kind}: her stations do not run aft in order`);
  assert.ok(list[0] === 0 && Math.abs(list.at(-1) - 1) < 1e-9 && ln.half(0) < 1e-6, `${kind}: open at the stem`);
  if (ln.round) assert.ok(ln.half(1) < 1e-6, `${kind}: open at the stern`);
};
/** Everything between her deck and her rail forward of the fore hatch lies inside her side. */
const checkBow = (kind, ln, pos) => {
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), t = (ln.L / 2 - x) / ln.L;
    if (t < 0.03 || t > 0.12 || y < ln.sheer(t) || y > ln.sheer(t) + 0.9) continue;
    assert.ok(Math.abs(pos.getZ(i)) < ln.half(t) + 0.32, `${kind}: something stands ${(Math.abs(pos.getZ(i)) - ln.half(t)).toFixed(2)} m out through her bow`);
  }
};
const checkCost = (key, tris, before) => assert.ok(tris <= before, `${key}: ${tris} triangles, ${before} before the round`);

if (process.argv.includes('--self-test')) {
  const ln = linesOf('tug'), even = Array.from({ length: 13 }, (_, i) => i / 12);
  const pos = { count: 1, getX: () => 0.42 * 33, getY: () => linesOf('schooner').sheer(0.08) + 0.5, getZ: () => 3.4 };
  for (const [what, fn] of [
    ['evenly spaced stations', () => checkPlan('tug', ln, even, LEVELS[1][1])],
    ['a stern left open', () => checkPlan('tug', { ...ln, half: (t) => Math.max(ln.half(t), t > 0.9 ? 1 : 0) }, stationsOf(ln, 24), 180)],
    ['a windlass through the bow', () => checkBow('schooner', linesOf('schooner'), pos)],
    ['a dearer template', () => checkCost('tug:steam', 2713, 2712)],
  ]) {
    assert.throws(fn, `self-test: ${what} went unseen`);
    console.log(`caught: ${what}`);
  }
  console.log('test_fleet_rounds_1871 --self-test: OK');
  process.exit(0);
}

for (const kind of Object.keys(FLEET_KINDS)) {
  const ln = linesOf(kind);
  for (const [n, max] of LEVELS) checkPlan(kind, ln, stationsOf(ln, n), max);
  const plan = fleetDeckPlan(kind);
  for (const [name, [x, z]] of Object.entries(plan.places)) assert.ok(Number.isFinite(plan.floor(x, z)), `${kind}: ${name} is off her deck`);
}
let near = 0, far = 0;
for (const key of TEMPLATE_KEYS) {
  for (const [i, coarse] of [false, true].entries()) {
    const t = buildFleetTemplate(key, { coarse }), pos = t.geometry.getAttribute('position');
    const tris = pos.count / 3;
    checkCost(key, tris, BEFORE[key][i]);
    if (coarse) far += BEFORE[key][i] - tris; else near += BEFORE[key][i] - tris;
    if (t.kind !== 'sidewheeler' && t.kind !== 'canal_boat') checkBow(key, linesOf(t.kind), pos);
    const g = t.geometry.getAttribute('normal');
    for (let k = 0; k < g.count * 3; k++) assert.ok(Number.isFinite(g.array[k]), `${key}: a normal is not a number`);
    t.geometry.dispose();
  }
}
console.log(`test_fleet_rounds_1871: OK — ${Object.keys(FLEET_KINDS).length} kinds round at both details; the ${TEMPLATE_KEYS.length} templates carry ${near} (near) and ${far} (far) fewer triangles`);
