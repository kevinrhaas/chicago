#!/usr/bin/env node
// Real non-fading instance boundaries, and colour/depth/point-shadow wind hooks.
import assert from 'node:assert/strict';
import { register } from 'node:module';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { TreeInstances } = await import('../renderers/web/js/tree-instances.js');
const { patchTreeWind } = await import('../renderers/web/js/tree-surface.js');
const woodMat = new THREE.MeshStandardMaterial(), leafMat = woodMat.clone();
try {
  for (const detail of ['balanced', 'light']) {
    const builder = new TreeInstances({ level: detail, fadeS: 0, shadowM: detail === 'light' ? 25 : 100,
      levels: { [detail]: { near: detail === 'light' ? 0 : 10, mid: 25 } }, variants: () => 1 });
    builder.add({ speciesId: 'quercus_alba', arch: 'quercus_alba', form: 'open', h: [8, 8] }, 0, 0, 0);
    const rig = await builder.build({ woodMat, leafMat });
    try {
      const boundary = detail === 'light' ? 25 : 10;
      const fine = detail === 'light' ? 'mid' : 'near';
      const coarse = detail === 'light' ? 'far' : 'mid';
      const at = x => { rig.update(new THREE.Vector3(x, 1.7, 0)); rig.settle(); };
      at(boundary - 1); assert.equal(rig.stats[fine], 1);
      const calls = rig.stats.drawCalls, templates = rig.stats.templateTriangles;
      at(-(boundary + 2)); assert.equal(rig.stats[fine], 1, `${detail}: hold finer mesh inside the dead band`);
      at(boundary + 4); assert.equal(rig.stats[coarse], 1);
      at(-(boundary + 2)); assert.equal(rig.stats[coarse], 1, `${detail}: pacing inside the band does not flicker`);
      at(boundary - 1); assert.equal(rig.stats[fine], 1);
      assert.equal(rig.stats.drawCalls, calls); assert.equal(rig.stats.templateTriangles, templates);
      assert.equal(rig.stats.fading, 0, `${detail}: no ghost instance work added`);
    } finally { rig.dispose(); }
  }
  const wind = { value: 1.3 }, flutter = { value: 1 }, shaders = [];
  for (const C of [THREE.MeshStandardMaterial, THREE.MeshDepthMaterial, THREE.MeshDistanceMaterial]) {
    const mat = new C();
    patchTreeWind(mat, wind, { leaves: flutter });
    const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader,
      fragmentShader: THREE.ShaderLib.standard.fragmentShader, uniforms: {} };
    mat.onBeforeCompile(shader);
    shaders.push(shader);
    assert.equal(shader.uniforms.uWind, wind);
    assert.equal(shader.uniforms.uChiLeafFlutter, flutter);
    mat.dispose();
  }
  for (const shader of shaders.slice(1)) assert.equal(shader.vertexShader, shaders[0].vertexShader,
    'colour, sun shadow and point shadow deform by the identical shader');
  flutter.value = 0;
  for (const shader of shaders) assert.equal(shader.uniforms.uChiLeafFlutter.value, 0,
    'Light disables the extra leaf motion on every pass through the same uniform');
} finally { woodMat.dispose(); leafMat.dispose(); }
console.log('PASS non-fading tier hysteresis with bounded batches, and identical leaf wind in colour/sun/point-shadow passes');
