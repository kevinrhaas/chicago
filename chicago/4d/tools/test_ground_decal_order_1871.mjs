#!/usr/bin/env node
/**
 * The 1871 yard ground draws under the working ground, at every distance.
 *
 * The owner, 2026-12-04, 1871 by the North Division's docks: "a big square flashing ground
 * when you walk it flickers". street-surfaces-1871.js lays the business blocks' yard ground
 * over whole rectangles (YARD_GROUND); its north_river_blocks box (E 370-845, N 120-420) runs
 * down to the river over the docks' ground of landmarks.js (river_docks_1871), 3 mm under it.
 * The yard is a decal that writes no depth and is pulled harder toward the eye (DECAL_OFFSET
 * -2/-8) than the working ground (-1/-1). Drawn after the ground (order 9.5), it lost the
 * depth test near the eye and won it past some 20 m, so the line between dock and yard went
 * with the walker and the box's square flashed. The yard now draws before the working ground,
 * so the ground covers it wherever it lies, by draw order and never by the depth buffer's say:
 *
 *   order   terrain (0) < yard (DRESS_ORDER.yard) < working ground (GROUND_RENDER_ORDER)
 *           < its ways (WAYS_RENDER_ORDER) < the streets (STREET_DECAL_ORDER.streets);
 *   wired   every ground cell mesh and the ways mesh take those orders, and the yard is laid
 *           through addMesh with DRESS_ORDER.yard (no depth writes);
 *   overlap the yard boxes still meet the 1871 working ground (so the rule is not moot).
 *
 *   node tools/test_ground_decal_order_1871.mjs [--self-test]
 *
 * --self-test re-reads the sources with the yard put back at 9.5, and with the ground cells'
 * order taken out, and requires each to fail. Exit 0 pass, 1 fail, 2 drift.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const JS = (f) => readFileSync(join(ROOT, 'renderers/web/js', f), 'utf8');
const SELF_TEST = process.argv.includes('--self-test');

function num(src, re, what) {
  const m = re.exec(src);
  if (!m) { console.error(`DRIFT — ${what} not found; fix this test against the source, do NOT weaken it`); process.exit(2); }
  return Number(m[1]);
}

function check({ landmarks, surfaces, terrain }) {
  const fails = [];
  const ground = num(landmarks, /export const GROUND_RENDER_ORDER = (-?\d+(?:\.\d+)?);/, 'landmarks.js GROUND_RENDER_ORDER');
  const ways = num(landmarks, /export const WAYS_RENDER_ORDER = (-?\d+(?:\.\d+)?);/, 'landmarks.js WAYS_RENDER_ORDER');
  const yard = num(surfaces, /const DRESS_ORDER = Object\.freeze\(\{ yard: (-?\d+(?:\.\d+)?),/, 'street-surfaces-1871.js DRESS_ORDER.yard');
  const streets = num(surfaces, /export const STREET_DECAL_ORDER = Object\.freeze\(\{ streets: (-?\d+(?:\.\d+)?),/, 'street-surfaces-1871.js STREET_DECAL_ORDER.streets');
  const water = num(terrain, /water\.renderOrder = (\d+(?:\.\d+)?);/, 'terrain.js water.renderOrder');
  const terrainOrder = 0;   // the terrain's tiles and its base keep three's default
  if (!(terrainOrder < yard)) fails.push(`order: the yard (${yard}) must draw after the terrain (${terrainOrder}), or the terrain paints over it`);
  if (!(yard < ground)) fails.push(`order: the yard (${yard}) must draw before the working ground (${ground}); after it, the line between them walks with the eye`);
  if (!(ground < ways)) fails.push(`order: the ground's ways (${ways}) must draw after the ground (${ground})`);
  if (!(ways < streets)) fails.push(`order: the streets (${streets}) must draw after the ground's ways (${ways})`);
  if (!(ground < water)) fails.push(`order: the working ground (${ground}) should draw before the water (${water}), as it did at 0`);
  if (!/mesh\.name = `grounds:\$\{doc\.scene\}:\$\{key\}`;[\s\S]{0,200}?mesh\.renderOrder = GROUND_RENDER_ORDER;/.test(landmarks)) fails.push('wired: the ground cell meshes do not take GROUND_RENDER_ORDER');
  if (!/waysMesh\.renderOrder = WAYS_RENDER_ORDER;/.test(landmarks)) fails.push('wired: the ways mesh does not take WAYS_RENDER_ORDER');
  if (!/addMesh\(geometry, material, 'yard_ground', \{ order: DRESS_ORDER\.yard,/.test(surfaces)) fails.push('wired: the yard ground is not laid with DRESS_ORDER.yard');
  if (!/if \(order != null\) \{ material\.depthWrite = false;/.test(surfaces)) fails.push('wired: a dress layer with an order no longer drops its depth writes');
  return { fails, orders: { terrain: terrainOrder, yard, ground, ways, streets, water } };
}

/** Do the yard boxes still meet the 1871 working ground? (centre of each ground poly's box, coarse) */
function overlaps(surfaces) {
  const boxes = [...surfaces.matchAll(/\{ id: '([a-z_]+)', e: \[(-?\d+), (-?\d+)\], n: \[(-?\d+), (-?\d+)\],/g)]
    .map((m) => ({ id: m[1], e0: +m[2], e1: +m[3], n0: +m[4], n1: +m[5] }))
    .filter((b) => ['south_division', 'south_of_van_buren', 'north_river_blocks', 'north_east_of_state', 'west_division'].includes(b.id));
  const doc = JSON.parse(readFileSync(join(ROOT, 'data/landmarks/1871.json'), 'utf8'));
  const drawn = new Set(Object.entries(doc.ground_kinds ?? {}).filter(([, k]) => k.draw !== false).map(([k]) => k));
  const hits = {};
  for (const g of doc.grounds ?? []) for (const p of g.polys ?? []) {
    if (!drawn.has(p.kind) || !p.pts?.length) continue;
    for (const [e, n] of p.pts) {
      const b = boxes.find((x) => e > x.e0 && e < x.e1 && n > x.n0 && n < x.n1);
      if (b) { hits[b.id] = (hits[b.id] ?? 0) + 1; break; }
    }
  }
  return { boxes: boxes.length, hits };
}

const real = { landmarks: JS('landmarks.js'), surfaces: JS('street-surfaces-1871.js'), terrain: JS('terrain.js') };
if (SELF_TEST) {
  const breaks = {
    'yard back at 9.5': { ...real, surfaces: real.surfaces.replace(/(const DRESS_ORDER = Object\.freeze\(\{ yard: )-?\d+(?:\.\d+)?/, '$19.5') },
    'ground cells unordered': { ...real, landmarks: real.landmarks.replace('      mesh.renderOrder = GROUND_RENDER_ORDER;\n', '') },
  };
  let bad = 0;
  for (const [name, src] of Object.entries(breaks)) {
    if (src.surfaces === real.surfaces && src.landmarks === real.landmarks) { console.error(`DRIFT — self-test edit "${name}" changed nothing`); process.exit(2); }
    const { fails } = check(src);
    console.log(`   self-test | ${name}: ${fails.length ? `fires (${fails[0]})` : 'DID NOT FIRE'}`);
    if (!fails.length) bad++;
  }
  if (bad) { console.error(`FAIL — ${bad} self-test break(s) passed the check`); process.exit(1); }
  console.log('PASS — test_ground_decal_order_1871 self-test: every break fires');
  process.exit(0);
}
const { fails, orders } = check(real);
const ov = overlaps(real.surfaces);
console.log(`orders ${JSON.stringify(orders)}; yard boxes ${ov.boxes}, working-ground polys meeting them ${JSON.stringify(ov.hits)}`);
if (ov.boxes !== 5) fails.push(`drift: expected the five YARD_GROUND boxes (T-4627 added south_of_van_buren), read ${ov.boxes}`);
if (!Object.keys(ov.hits).length) console.log('note: no working ground meets a yard box any more; the order rule still holds');
for (const f of fails) console.log(`FAIL — ${f}`);
if (fails.length) process.exit(1);
console.log('PASS — test_ground_decal_order_1871: the yard draws under the working ground at every distance');
