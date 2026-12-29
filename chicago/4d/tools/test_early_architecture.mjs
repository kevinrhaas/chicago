#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Keep the historic opening intact. One compact channel only on its own
// batch, in the same local frame regardless of sorting, heading or tier.
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('./horse_support_vendor_loader.mjs', import.meta.url);
const THREE = await import('three');
const { openingFinish, joineryCoordinates, patchOpening } = await import('../renderers/web/js/early-architecture.js');
const { patchNightWindows } = await import('../renderers/web/js/night-lights.js');
const { compactGeometry, compactPlan, quantizePositions, positionScale } = await import('../renderers/web/js/compact-attributes.js');

const cabin = { scene: '1812', archetype: 'log_dwelling' };
const inn = { scene: 1835, archetype: 'frame_tavern' };
for (const sidecar of [cabin, inn]) {
  assert.equal(openingFinish(sidecar, 'glass'), 'glass');
  assert.equal(openingFinish(sidecar, 'glass_panel'), null);
  assert.equal(openingFinish({ ...sidecar, scene: '1904' }, 'glass'), null);
}
assert.equal(openingFinish(cabin, 'door'), 'wood');
assert.equal(openingFinish(inn, 'trim'), 'wood');
assert.equal(openingFinish(inn, 'door'), null);
assert.equal(openingFinish({ ...inn, archetype: 'lodge_camp' }, 'trim'), null);

function face(w, h, turn = 0, index = [0, 1, 2, 0, 2, 3]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0,0,0, w,0,0, w,h,0, 0,h,0], 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g.rotateY(turn).translate(3, 2, -7);
}
for (const heading of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
  for (const [w, h, role] of [[0.62, 0.72, 'glass'], [0.85, 1.35, 'glass'], [0.09, 1.35, 'wood'], [1.12, 0.045, 'wood']]) {
    const g = face(w, h, heading, [2,3,0, 2,0,1]), orig = g.clone();
    joineryCoordinates(g, role);
    assert.deepEqual(g.index.array, orig.index.array);
    assert.deepEqual(g.attributes.position.array, orig.attributes.position.array);
    const a = g.attributes._joinery;
    assert.ok(a.normalized && a.array instanceof Uint8Array);
    const sizes = [Math.round(w * 100), Math.round(h * 100)];
    assert.deepEqual([...a.array], [0,0,...sizes, 255,0,...sizes, 255,255,...sizes, 0,255,...sizes]);
    const scale = positionScale([g]);
    compactGeometry(g, compactPlan([g]));
    quantizePositions(g, scale);
    assert.equal(g.attributes._joinery, a);
  }
}
for (const g of [face(0.9, 1.4), face(0.09, 1, 0.6), face(0.09, 1, 0, [0,1,2]),
  face(0.09, 1, 0, [0,1,2,0,2,3,0,1,3]), face(0.09, 3)]) {
  joineryCoordinates(g, 'wood');
  assert.ok(g.attributes._joinery.array.every(v => v === 0));
}
function shaderFor(role) {
  const m = new THREE.MeshStandardMaterial();
  if (role === 'glass') patchNightWindows(m);
  patchOpening(m, role);
  patchOpening(m, role);
  const s = { ...THREE.ShaderLib.standard, uniforms: {} };
  m.onBeforeCompile(s);
  assert.equal(s.vertexShader.match(/attribute vec4 _joinery/g)?.length, 1);
  assert.equal(m.transparent, false);
  assert.equal(m.map, null);
  assert.equal(m.depthWrite, true);
  return { code: s.fragmentShader, key: m.customProgramCacheKey() };
}
const glass = shaderFor('glass'), wood = shaderFor('wood');
assert.notEqual(glass.key, wood.key);
assert.equal(wood.key, shaderFor('wood').key);
assert.match(glass.code, /uWinGlow/);
assert.match(glass.code, /reflect\(-eye/);
assert.match(glass.code, /distM < 24\.0/);
assert.match(wood.code, /distM < 9\.0/);
assert.match(wood.code, /normal = normalize\(normal \+ axis/);
assert.doesNotMatch(wood.code, /uWinGlow/);
console.log('Early timber and pane profiles pass on four bearings, compact positions and the night program');
