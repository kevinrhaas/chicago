// SPDX-License-Identifier: GPL-3.0-or-later
// T-4542. Check the four working waistcoats on their actual walking skeletons.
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
const { refineTrims, fitWaistcoatShoulders } = await import('../renderers/web/js/human-trim.js');
hooks.deregister();
const loader = await gltfLoader();
for (const id of ['settler_1812', 'mahoney_patrick_1835', 'bardwell_otis_1835', 'anonymous_working_driver_1904']) {
  for (let lod = 0; lod < 4; lod++) {
    const name = id + '.lod' + lod;
    const bytes = await readFile(new URL('assets/humans/web/' + name + '.glb', root));
    const { scene, animations } = await loader.parseAsync(geometryOnly(bytes), '');
    let vest, shirt;
    scene.traverse(m => {
      if (/_waistcoat_/.test(m.name)) vest = m;
      if (/_shirt_(0|full_sleeves)_lod/.test(m.name)) shirt = m;
    });
    const original = vest.geometry.attributes.position.count;
    const linen = shirt.geometry;
    const report = refineTrims(scene);
    const closed = /_waistcoat_0_lod/.test(vest.name);
    const buttons = report.buttoned?.find(b => b.mesh === vest.name);
    assert.equal(buttons?.buttons ?? 0, closed && lod < 2 ? 5 : 0, name + ' cloth buttons');
    const panels = vest.geometry.userData.shoulderPanels;
    assert(panels, name);
    assert.equal(shirt.geometry, linen);
    assert.equal(fitWaistcoatShoulders(vest, shirt), null, 'already fitted');
    assert.equal(fitWaistcoatShoulders(shirt, shirt), null, 'leave shirt alone');
    const { from, rows, cols } = panels;
    const { position, skinWeight } = vest.geometry.attributes;
    assert(from >= original);
    assert.equal(position.count, from + 2 * (rows + 1) * (cols + 1));
    for (let i = from; i < position.count; i++) {
      const w = new THREE.Vector4().fromBufferAttribute(skinWeight, i);
      assert(Math.abs(w.x + w.y + w.z + w.w - 1) < 1e-5, name + ' skin weights');
    }
    if (closed) {
      // The inner edge of each facing reaches the centre below the V.
      const end = from + (rows + 1) * (cols + 1);
      const a = new THREE.Vector3().fromBufferAttribute(position, from);
      const b = new THREE.Vector3().fromBufferAttribute(position, end);
      assert(a.distanceTo(b) < 0.001, name + ' closed front');
    }
    const mixer = new THREE.AnimationMixer(scene);
    const walk = animations.find(a => a.name === 'walk');
    mixer.clipAction(walk).play();
    for (const phase of [0, 0.25, 0.5, 0.75]) {
      mixer.setTime(walk.duration * phase);
      scene.updateMatrixWorld(true);
      for (const side of [0, 1]) {
        const at = (r, c) => {
          const i = from + (side * (rows + 1) + r) * (cols + 1) + c;
          const v = new THREE.Vector3().fromBufferAttribute(position, i);
          return vest.applyBoneTransform(i, v).applyMatrix4(vest.matrixWorld);
        };
        const mid = Math.floor(cols / 2), top = at(rows / 2, mid);
        assert(top.y > Math.max(at(0, mid).y, at(rows, mid).y) + 0.09, name + ' over shoulder');
        for (let r = rows / 2 - 1; r <= rows / 2 + 1; r++) {
          const width = at(r, 0).distanceTo(at(r, cols));
          assert(width > 0.055 && width < 0.16, name + ' shoulder width ' + width);
        }
      }
    }
  }
  console.log('ok', id, 'both shoulders at four levels and four walking poses');
}
