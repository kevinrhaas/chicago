// SPDX-License-Identifier: GPL-3.0-or-later
// The 1812 neck kerchiefs and shirt collar stay over the shoulders as the arms move.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { geometryOnly, gltfLoader } from './horse_walk_v2.mjs';

const root = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', root);
const hooks = registerHooks({ resolve(s, c, next) {
  if (s === 'three') return { url: new URL('three.module.js', vendor).href, shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: new URL(s.slice(6), vendor).href, shortCircuit: true };
  return next(s, c);
} });
const THREE = await import('three');
const { refineTrims } = await import('../renderers/web/js/human-trim.js');
const { kit } = await import('../renderers/web/js/human-drape.js');
hooks.deregister();

function posed(mesh) {
  const p = mesh.geometry.attributes.position, out = new Float64Array(3 * p.count);
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    mesh.applyBoneTransform(i, v).applyMatrix4(mesh.matrixWorld).toArray(out, 3 * i);
  }
  return out;
}

// Follow each fold through the walk. Cast back from its triangle centres onto
// the garment to detect a floating fold or a hole that opens on a stride.
function coverage(over, under) {
  const p = posed(over), tri = over.geometry.index.array;
  const cast = kit.triangleGrid(posed(under), under.geometry.index.array, 0.03);
  const a = new THREE.Vector3(), b = a.clone(), c = a.clone(), n = a.clone();
  let total = 0, close = 0;
  for (let i = 0; i < tri.length; i += 3) {
    a.fromArray(p, tri[i] * 3); b.fromArray(p, tri[i + 1] * 3); c.fromArray(p, tri[i + 2] * 3);
    b.sub(a); c.sub(a);
    n.crossVectors(c, b);
    const area = n.length();
    n.normalize();
    a.addScaledVector(b, 1 / 3).addScaledVector(c, 1 / 3);
    const d = cast(a.x, a.y, a.z, n.x, n.y, n.z, 0.02);
    if (Number.isFinite(d)) close += area;
    total += area;
  }
  return close / total;
}

const loader = await gltfLoader();
for (const id of ['child_boy_1812', 'woman_working_1812', 'woman_country_1812', 'lady_1812']) {
  for (let lod = 0; lod < 4; lod++) {
    const name = id + '.lod' + lod;
    const bytes = await readFile(new URL('assets/humans/web/' + name + '.glb', root));
    const { scene, animations } = await loader.parseAsync(geometryOnly(bytes), '');
    const report = refineTrims(scene);
    assert.equal(report.shoulderCloth?.length, 1, name);
    const [piece] = report.shoulderCloth;
    const over = scene.getObjectByName(piece.mesh), under = scene.getObjectByName(piece.on);
    const { position, skinWeight } = over.geometry.attributes;
    assert.equal(piece.points, position.count);
    for (let i = 0; i < position.count; i++) {
      const w = new THREE.Vector4().fromBufferAttribute(skinWeight, i);
      assert(Math.abs(w.x + w.y + w.z + w.w - 1) < 1e-5, name + ' weights');
    }
    // A scrap of well-seated cloth would also score highly. Require the
    // outer edge to cross both shoulders and span front to back.
    const bind = kit.bindPositions(over);
    const extent = new THREE.Box3().setFromArray(bind);
    assert(extent.min.x < -0.13 && extent.max.x > 0.13, name + ' both shoulders');
    assert(extent.max.z - extent.min.z > 0.20, name + ' crosses the shoulder');
    const walk = animations.find(a => a.name === 'walk');
    const mixer = new THREE.AnimationMixer(scene);
    mixer.clipAction(walk).play();
    for (const phase of [0, 0.25, 0.5, 0.75]) {
      mixer.setTime(walk.duration * phase);
      scene.updateMatrixWorld(true);
      const ratio = coverage(over, under);
      assert(ratio > 0.95, name + ' close to garment in walk ' + phase + ': ' + ratio);
    }
  }
  console.log('ok', id, 'shoulder cloth seated on four walking poses at four levels');
}
