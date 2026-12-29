// SPDX-License-Identifier: GPL-3.0-or-later
// node tools/test_glasshouse_finish.mjs
import assert from 'node:assert/strict';
import { register } from 'node:module';

register('./horse_support_vendor_loader.mjs', import.meta.url);
const THREE = await import('three');
const { finishGlasshouseGeometry, patchGlasshouse } = await import('../renderers/web/js/glasshouse-finish.js');
const { captureHooks } = await import('../renderers/web/js/batch-material.js');
const { createConfidenceView } = await import('../renderers/web/js/confidence.js');
const kit = { archetype: 'k13_conservatories' };
const pane = new THREE.MeshStandardMaterial({ transparent: true, opacity: .22, roughness: .04 });
const solid = new THREE.MeshStandardMaterial();

// A light with no UVs and shuffled triangle order, as in
// the derivative. Its frame has narrow vertical faces.
function face(width = .375) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 2, 0, 0, 3.25, 0, width, 3.25, 0, width, 2, 0,
  ], 3));
  g.setIndex([2, 3, 0, 1, 2, 0]);
  g.computeVertexNormals();
  return g;
}
for (const [sidecar, role, material] of [
  [{}, 'k13_glass', pane], [kit, 'glass', pane], [kit, 'k13_glass', solid],
  [kit, 'k13_glass_sky', solid], [kit, 'k13_sash', solid], [{}, 'k13_frame', solid],
  [kit, 'k13_glass', new THREE.MeshPhysicalMaterial({ transparent: true, transmission: .8 })],
  [kit, 'k13_glass', new THREE.MeshStandardMaterial({ transparent: true, side: THREE.DoubleSide })],
]) {
  const g = face();
  assert.equal(finishGlasshouseGeometry(sidecar, role, material, g), false);
  assert.deepEqual(Object.keys(g.attributes), ['position', 'normal']);
}
const g = face(), original = g.clone();
assert.equal(finishGlasshouseGeometry(kit, 'k13_glass', pane, g), true);
assert.deepEqual(g.index.array, original.index.array);
for (const attr of ['position', 'normal']) assert.deepEqual(g.attributes[attr].array, original.attributes[attr].array);
assert.equal(g.attributes._k13.normalized, true);
assert.deepEqual([...g.attributes._k13.array], [255,0,15,50, 255,255,15,50, 0,255,15,50, 0,0,15,50]);
assert.ok(!g.hasAttribute('_tone'));
// Sloping, rotated and flat roof faces keep the same physical margins.
for (const pitch of [.64, Math.PI / 2]) {
  const roof = face().rotateX(pitch);
  if (pitch < 1) roof.rotateY(.8);
  roof.translate(-6, 1, 4);
  assert.ok(finishGlasshouseGeometry(kit, 'k13_glass', pane, roof));
  const cells = roof.getAttribute('_k13').array;
  for (let i = 0; i < 4; i++) assert.deepEqual([...cells.slice(4*i+2,4*i+4)], [15, 50]);
}
for (const role of ['k13_frame', 'k13_brick', 'k13_foliage']) {
  const geo = face(.05);
  assert.equal(finishGlasshouseGeometry(kit, role, solid, geo), false);
  const values = geo.getAttribute('_tone').array;
  assert.ok(values.every(v => 0 < v && v <= 1));
  if (role === 'k13_frame') assert.ok(values[0] > values[3]);
  else assert.ok(values[0] < values[1]);
  assert.ok(!geo.hasAttribute('_k13'));
  values.fill(.75);
  finishGlasshouseGeometry(kit, role, solid, geo);
  assert.ok(values.every(v => v === .75) && geo.attributes._tone.array === values);
}
const m = pane.clone();
patchGlasshouse(m);
assert.equal(m.side, THREE.FrontSide);
assert.equal(m.opacity, .22);
assert.ok(m.transparent && !m.transmission);
assert.notEqual(m.customProgramCacheKey(), pane.customProgramCacheKey());
assert.deepEqual(captureHooks(pane), ['three-default']);
assert.notEqual(captureHooks(m)[0], 'opaque-hooks');
createConfidenceView({}).patch(m);
const shader = { ...THREE.ShaderLib.standard, uniforms: {} };
m.onBeforeCompile(shader);
assert.match(shader.vertexShader, /attribute vec4 _k13;/);
assert.match(shader.fragmentShader, /reflect\(-view, normal\)/);
assert.match(shader.fragmentShader, /#define CHICAGO_GHOST_ALPHA/);
assert.equal(shader.fragmentShader.split('#include <opaque_fragment>').length, 2);
console.log('K13 pane, frame, shade, isolation and confidence checks passed');
