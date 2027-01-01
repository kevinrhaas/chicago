#!/usr/bin/env node
// T-4869. Test the rendered members in local metres using an actual yard of each year.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const web = new URL('../renderers/web/', import.meta.url);
const vendor = new URL('vendor/three-0.185.1/', web).href;
registerHooks({ resolve: (s, c, next) => s === 'three' ? { url: vendor + 'three.module.js', shortCircuit: true }
  : s.startsWith('three/addons/') ? { url: vendor + 'addons/' + s.slice(13), shortCircuit: true } : next(s, c) });
const { buildFronts, setFrontLevel } = await import(new URL('js/city-fronts.js', web));
const { createBackYards } = await import(new URL('js/back-yards.js', web));
const read = p => JSON.parse(readFileSync(new URL('../data/' + p + '.json', import.meta.url)));
const close = (a, b) => Math.abs(a - b) < .0001;
const kit = read('context/1871/kit');
const row = read('context/1871').buildings.find(r => r.id === 'context1871_53_09_0_01');
const front = { row, t: kit.templates.find(t => t.id === row.kit), id: row.id,
  e: 0, n: 0, base: 0, w: row.width_m, d: row.depth_m, h: row.eave_m, cos: 1, sin: 0 };
const materials = new Map(Object.keys(kit.fronts.materials).map(k => [k, {}]));
const { meshes, census } = buildFronts({ rows: [front], rings: { rings: [{ points: [[0, 0]] }] },
  value: (r, k, fallback) => r[k] ?? fallback, fronts: kit.fronts, materials });
assert.equal(census.gates, 1);
assert.equal(meshes.length, 2, 'wall and parts only');
const parts = meshes.find(m => m.userData.part === 'parts');
const { position: p, uv } = parts.geometry.attributes;
const [col, line] = kit.fronts.cells.boards;
const depth = i => -p.getZ(i) - front.d / 2 - (row.yard_m - .2);
function drawn(level) {
  setFrontLevel(parts, level);
  const { start, count } = parts.geometry.drawRange;
  return [...new Set(parts.geometry.index.array.slice(start, start + count))].filter(i => depth(i) > -.1 && Math.abs(p.getX(i)) > .65);
}
const near = drawn(0), far = drawn(2);
const heads = ids => ids.filter(i => close(p.getY(i), 1.1) && close(depth(i), .07));
const tips = ids => [...new Set(heads(ids).map(i => p.getX(i)))];
assert.ok(tips(near).length > 20);
assert.deepEqual(tips(near), tips(far), 'same picket silhouette at a distance');
for (const i of near) assert.deepEqual([Math.floor(uv.getX(i) * 4), Math.floor(uv.getY(i) * 4)], [col, line], 'picket stays on the boards atlas cell');
const rail = Math.max(...near.filter(i => close(p.getY(i), .25)).map(depth));
for (const x of tips(near)) {
  const under = near.filter(i => close(Math.abs(p.getX(i) - x), .0375) && close(p.getY(i), 1.035));
  const seat = Math.min(...under.map(depth));
  assert.ok(close(.07 - seat, .022), 'both sawn shoulders leave a solid edge');
  assert.ok(rail > seat + .001 && rail < .06, 'rail seats inside the picket without breaking through its face');
}

const lot = read('back_yards/1904').lots.find(l => l.parcel === 'prairie_1607');
const d = { ...lot.doors[0], e: 0, n: 0, facing_deg: 0 };
const doc = { lots: [{ ...lot, doors: [d], surfaces: [] }] };
let decks;
for (const detail of ['full', 'light']) {
  const yards = await createBackYards({ doc, detail, terrain: { surfaceHeight: () => 0 } });
  const fixtures = yards.group.children.filter(m => m.name.startsWith('back-yards-fixtures:'));
  assert.equal(fixtures.length, 1, 'all rails stay in the fixture mesh');
  const walls = yards.stairDecks.filter(d => d.wall);
  assert.equal(walls.length, 2);
  decks ??= walls;
  assert.deepEqual(walls, decks, 'same rail barriers on both tiers');
  const { position: q } = fixtures[0].geometry.attributes;
  const s = d.stoop.run_m - .14, tread = d.sill_m / d.stoop.risers;
  for (const side of [-1, 1]) {
    const w = side * (d.stoop.width_m / 2 - .045);
    const has = (r, y) => Array.from({ length: q.count }, (_, i) => i).some(i =>
      close(q.getY(i), y) && close(Math.abs(q.getX(i) - w), r) && close(Math.abs(q.getZ(i) + s), r));
    assert.ok(has(.045, tread), 'lower post seated on the final tread');
    assert.equal(has(.06, tread + .86 + .08 - .035), detail === 'full', 'projecting lip only in full detail');
    if (detail === 'full') assert.ok(has(.036, tread + .86 + .08), 'cap tapers within the rail barrier');
  }
  yards.dispose();
}
console.log('city rail joinery: PASS');
