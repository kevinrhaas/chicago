#!/usr/bin/env node
// The two iron straps are part of the front, not part of the clickable painted sign.
// Shoot through the 40 mm gap and along its top and bottom on the actual built meshes.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/three.module.js', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  return s==='three' ? {url:'${vendor}',shortCircuit:true} : next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { buildFronts } = await import('../renderers/web/js/city-fronts.js');
const { templates, fronts } = JSON.parse(readFileSync(new URL('../data/context/1871/kit.json', import.meta.url)));
const t = templates.find(t => t.id === 'commercial_3');
const shop = { t, row: {}, w: t.width_m, d: t.depth_m, h: t.eave_m, base: 0, cos: 1, sin: 0, e: 0, n: 0 };
const materials = new Map([...Object.keys(fronts.materials), 'sign0'].map(k => [k, new THREE.MeshBasicMaterial()]));
const rings = { rings: [{ points: [[0, 0]] }] };
const value = (r, k, fallback) => r[k] ?? fallback;

const placements = new Map();
for (const detail of ['full', 'balanced', 'light']) for (const at of [0, 1]) for (const id of ['a', 'b', 'c', 'd']) {
  const row = { id, ...shop };
  const sign = { kind: 'hanging', page: 0, uv: [0, 0, 1, 1], wM: 1.15, hM: .62, at };
  const build = signs => buildFronts({ rows: [row], fronts, materials, rings, detail, value,
    signs: { plans: new Map([[row.id, { signs }]]) } });
  const { meshes } = build([sign]);
  const parts = meshes.find(m => m.userData.part === 'parts');
  const board = meshes.find(m => m.userData.part === 'sign0');
  assert.deepEqual(board.userData.signRanges, [{ row, kind: 'hanging', v0: 0, v1: 7, sign }]);
  const bare = build([]).meshes;
  assert.equal(meshes.length, bare.length + 1, 'only the lettering adds a batch');
  const plain = bare.find(m => m.userData.part === 'parts');
  assert.ok(parts.geometry.index.count - plain.geometry.index.count <= 24 * 3, 'bracket and straps fit 24 triangles');
  const { min, max } = board.geometry.boundingBox;
  const hits = (mesh, x, y, z, dx, dy, dz) => new THREE.Raycaster(
    new THREE.Vector3(x, y, z), new THREE.Vector3(dx, dy, dz), 0, .06).intersectObject(mesh).length;
  // Measure the strap centres on the built parts mesh from the board's two ends.
  const p = parts.geometry.getAttribute('position');
  const edges = [];
  for (let i = 0; i < p.count; i++) {
    if (p.getX(i) === min.x && p.getY(i) === max.y && p.getZ(i) > min.z && p.getZ(i) < max.z) edges.push(p.getZ(i));
  }
  const depths = [...new Set(edges)].sort((a, b) => a - b);
  assert.equal(depths.length, 4, 'two straps seated on the top edge');
  const frac = ((depths[0] + depths[1]) / 2 - min.z) / (max.z - min.z);
  assert.ok(frac >= .189 && frac <= .231, 'straps land clear of rounded or chamfered ends');
  const pct = Math.round(frac * 100);
  if (placements.has(id)) assert.equal(placements.get(id), pct, 'same placement on every tier and end');
  placements.set(id, pct);
  for (const offset of [frac, 1 - frac]) {
    const z = min.z + (max.z - min.z) * offset;
    assert.ok(hits(parts, min.x, max.y + .02, z, 0, 1, 0), 'overhead iron');
    for (const side of [-1, 1]) {
      const see = (mesh, y, depth = z) => hits(mesh, min.x + side * .03, max.y + y, depth, -side, 0, 0);
      assert.ok(see(board, -.001), 'board below the strap');
      for (const y of [.0001, .02, .0399]) assert.ok(see(parts, y), `${detail} strap reaches both edges`);
      assert.equal(see(parts, .02, (min.z + max.z) / 2), 0, 'daylight between the two straps');
    }
  }
}
assert.ok(new Set(placements.values()).size > 1, 'shop fronts vary their hardware');
console.log('PASS 1871 hanging signs: both edges, both faces, all three tiers, unchanged pick range and parts batch');
