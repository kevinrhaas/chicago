#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Street frontage thresholds and hardware are visible only in the near cell.
// K12 finish coordinates are independent of batch colour and quantized positions.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
register('./horse_support_vendor_loader.mjs', import.meta.url);
const THREE = await import('three');
const F = await import('../renderers/web/js/city-fronts.js');
const { finishAlley, alleyRole } = await import('../renderers/web/js/alley-finish-1904.js');
const { materialKey } = await import('../renderers/web/js/batch-material.js');
const kit = JSON.parse(readFileSync(new URL('../data/context/1871/kit.json', import.meta.url)));
const value = (row, key, fallback) => row[key] ?? fallback;
const materials = new Map(Object.keys(kit.fronts.materials).map(name => [name, {}]));
const t = kit.templates.find(x => x.id === 'commercial_5');
const shop = { id: 'shop', t, row: { facade: 'brick', row: 'attached' }, wall: { awning: false },
  w: t.width_m, d: t.depth_m, h: t.eave_m, e: 0, n: 0, base: 0, cos: 1, sin: 0 };
const { x, half } = F.shopDoorOf(shop);
for (const detail of ['full', 'balanced', 'light']) {
  const { meshes } = F.buildFronts({ rows: [shop], fronts: kit.fronts, materials, detail, value,
    rings: { rings: [{ points: [[0, 0]] }] } });
  const mesh = meshes.find(m => m.userData.part === 'parts');
  const p = mesh.geometry.getAttribute('position');
  // Both the foot and the grip are in front of the paired leaf's plane.
  const hits = (height, across) => new THREE.Raycaster(
    new THREE.Vector3(across, height, -shop.d / 2 - .4), new THREE.Vector3(0, 0, 1),
    0, .4 - .085).intersectObject(mesh).length;
  for (const level of [0, 1, 2, 0]) {
    F.setFrontLevel(mesh, level);
    assert.equal(hits(.02, x) > 0, level === 0, detail + ' threshold');
    assert.equal(hits(1.08, x - half * .061) > 0, level === 0, detail + ' pull');
  }
  assert.equal(mesh.geometry.getAttribute('_confidence').count, p.count);
}

const keys = new Set();
assert.equal(alleyRole('k13_glass'), 0);
assert.equal(alleyRole('k12_slate'), 0);
for (const name of ['brick', 'rubbed_brick', 'white_sash', 'glass', 'painted_timber', 'wrought_iron']) {
  const geo = new THREE.PlaneGeometry(.9, .06);
  const old = geo.getAttribute('position').array.slice();
  const role = alleyRole('k12_' + name);
  assert.ok(role);
  const m = new THREE.MeshStandardMaterial();
  finishAlley(m, geo, role);
  const a = geo.getAttribute('_alley');
  assert.equal(a.array.byteLength, 4 * old.length / 3);
  assert.deepEqual(geo.getAttribute('position').array, old);
  if (role >= 4) {
    assert.deepEqual([...Array(a.count).keys()].map(i => [a.getY(i), a.getZ(i)]),
      [[0, 1], [1, 1], [0, 0], [1, 0]]);
  }
  keys.add(materialKey(m));
  const shader = { ...THREE.ShaderLib.standard };
  m.onBeforeCompile(shader, null);
  assert.ok(shader.vertexShader.includes('vAlleyWall *= length(batchingMatrix[0].xyz)'));
  assert.ok(shader.fragmentShader.includes('alleyFade'));
  assert.deepEqual(shader.fragmentShader.match(/sampler2D/g), THREE.ShaderLib.standard.fragmentShader.match(/sampler2D/g));
}
assert.equal(keys.size, 1, 'finish roles can share one batch');
console.log('PASS 1871 thresholds and pulls at three tiers, 1904 service buildings share one finish and retain geometry');
