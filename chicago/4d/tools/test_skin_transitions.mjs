// SPDX-License-Identifier: GPL-3.0-or-later
// T-4798: check the actual near-level cap after the close-up pass. The outline
// texture alone missed a second alpha-to-coverage ramp in the drawn scene.
// Run check_skin_transitions.py separately on matched review captures.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { geometryOnly, gltfLoader } from './horse_walk_v2.mjs';

const root = new URL('../', import.meta.url);
const three = new URL('renderers/web/vendor/three-0.185.1/', root);
const hooks = registerHooks({ resolve(spec, ctx, next) {
  if (spec === 'three') return { url: new URL('three.module.js', three).href, shortCircuit: true };
  if (spec.startsWith('three/addons/')) return { url: new URL(spec.slice(6), three).href, shortCircuit: true };
  return next(spec, ctx);
} });
const { refineCloseup } = await import('../renderers/web/js/human-closeup.js');
const loader = await gltfLoader();
hooks.deregister();

const bytes = geometryOnly(await readFile(new URL('assets/humans/web/child_girl_1812.lod0.glb', root)));
for (const solid of [true, false]) {
  const { scene } = await loader.parseAsync(bytes.slice(0), '');
  let cap;
  scene.traverse(o => { if (o.isSkinnedMesh && /^hair($|__)/.test(o.material.name)) cap = o; });
  assert(cap, 'Isabella has a cap');
  cap.userData.chiCapSolid = solid;
  const original = cap.material;
  const result = refineCloseup(scene);
  assert(result.edges.some(e => e.mesh === cap.name && e.band > 0), 'the near cap has a strand mask');
  assert.notEqual(cap.material, original, 'a wearer owns the patched material');
  assert(cap.material.alphaTest > 0, 'the cutout is still active');
  assert.equal(cap.material.alphaToCoverage, !solid, 'only a solid root skips the second coverage ramp');
}
console.log('T-4798 near cap preserves cutouts and separates solid and textured coverage');
