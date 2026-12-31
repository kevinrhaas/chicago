#!/usr/bin/env node
// T-4766. Exercise both rows of the first fort and both gates of the second.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';

register('./horse_support_vendor_loader.mjs', import.meta.url);
const THREE = await import('three');
const { createFortGates, stockadePlan } = await import('../renderers/web/js/fort-gates.js');

for (const [year, ids] of [
  [1812, ['first_fort_dearborn_pickets_outer', 'first_fort_dearborn_pickets_inner']],
  [1835, ['fort_dearborn_palisade']],
]) {
  const registry = new Map(ids.map(id => [id, {
    id, sidecar: JSON.parse(readFileSync(new URL(`../data/sidecars/${year}/${id}.json`, import.meta.url))),
  }]));
  const layer = createFortGates({ registry, footprints: ids.map(id => ({ id })),
    buildings: { matrixOf: () => new THREE.Matrix4() } });
  const materials = new Set();
  let leaves = 0, triangles = 0;
  for (const gate of layer.gates) {
    const side = gate.id.split(':').at(-1);
    const plan = stockadePlan(registry.get(gate.structureId).sidecar).gates.find(g => g.side === side);
    for (const pivot of gate.outline()) {
      assert.equal(pivot.children.length, 1, 'a single mesh per moving leaf');
      const mesh = pivot.children[0];
      const { attributes: a, userData: { hardwareStart } } = mesh.geometry;
      if (plan.kind === 'wicket') {
        assert.equal(hardwareStart, undefined, 'wickets keep their own construction');
        continue;
      }
      materials.add(mesh.material);
      assert.ok(mesh.material.vertexColors);
      leaves++;
      triangles += a.position.count / 3;
      for (const attr of [a.uv, a.color, a.normal, a._confidence]) {
        assert.equal(attr.count, a.position.count);
        assert.ok(attr.array.every(Number.isFinite));
      }
      const p = a.position;
      const exterior = Math.sign(p.getZ(hardwareStart));
      const heads = new Set(), heights = new Set();
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), depth = p.getZ(i) * exterior;
        assert.ok(x >= 0 && x < plan.half, 'geometry inside the clear span');
        if (i < hardwareStart) {
          assert.equal(a._confidence.getX(i), plan.confidence);
          assert.ok(depth <= 0.03501, 'ledges and brace face inside');
          continue;
        }
        assert.equal(a._confidence.getX(i), 1, 'metalwork is reconstructed');
        assert.ok(depth >= 0.03499 && depth < 0.06, 'on the outer face within the collision half-width');
        if (x === 0) heights.add(y.toFixed(3));
        if (depth > 0.05) heads.add(x.toFixed(3));
      }
      assert.equal(heights.size, 4, 'two straps reach the hinge line');
      assert.equal(heads.size, year === 1812 ? 4 : 8, 'two edges per projecting fastener head');
    }
  }
  assert.equal(leaves, 4);
  assert.equal(materials.size, 1, 'all double gates share a material');
  assert.ok(triangles <= (year === 1812 ? 576 : 912), 'per-year geometry budget');
  layer.dispose();
  console.log(`PASS ${year}: ${leaves} grained leaves, ${triangles} triangles, one shared material`);
}
