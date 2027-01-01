#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4851. Exercise the actual fair walk shader chains at both detail levels.
import assert from 'node:assert/strict';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/')) return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`), import.meta.url);
const THREE = await import('three');
const { fairWalks, finish1933Paving } = await import('../renderers/web/js/fair-walks.js');
const { createConfidenceView } = await import('../renderers/web/js/confidence.js');
const { applySurface1933, CONCRETE } = await import('../renderers/web/js/ground-materials-1933.js');
const confidence = createConfidenceView();

function tiles(year, finishes, detail) {
  const fair_walks = finishes.map(finish => ({ finish, triangles:'0 1 2 0 2 3',
    en_cm:'0 0 800 0 800 800 0 800' }));
  return fairWalks({date:year+'-07-01', fair_walks}, () => 0, confidence, detail);
}
function compile(m) {
  const shader = {...THREE.ShaderLib.standard, uniforms:{}};
  m.onBeforeCompile(shader);
  return shader;
}

for (const detail of ['light', 'full']) {
  const light = detail === 'light';
  const early = tiles(1893,['macadam','asphalt','gravel','worn','plank_ew'],detail);
  for (const {material:m, name} of early) {
    const {fragmentShader:s, uniforms} = compile(m);
    assert.equal(m.map.image.width, light ? 128 : 256);
    assert.equal(m.normalMap.image.width, m.map.image.width);
    assert(!uniforms.fairBond);
    if (name.endsWith('plank_ew')) {
      assert(uniforms.fairBoardAxis);
      assert(!s.includes('fairScuff'));
    } else {
      assert.match(s,/fairWear = fairBusy .*smoothstep.*fairStepPx/);
      assert.match(s,/fairScuff = amount/);
      assert.equal(s.includes('fairChipSlope = relief'), !light);
      assert.equal(s.includes('vec3(fairChipSlope.x'), !light);
      if (!light) assert.match(s,/relief = exposed .*smoothstep.*fairStep/);
    }
  }

  const late = tiles(1933,['court','promenade','terrace','path'],detail);
  const loader = THREE.TextureLoader.prototype.loadAsync;
  try {
    globalThis.document = {};
    globalThis.window = { location:new URL('http://localhost/renderers/web/') };
    THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
    await finish1933Paving(late,detail);
  } finally {
    delete globalThis.document;
    delete globalThis.window;
    THREE.TextureLoader.prototype.loadAsync = loader;
  }
  for (const {material:m, name} of late) {
    const {fragmentShader:s, uniforms} = compile(m);
    const cement = !name.endsWith('path');
    assert.equal(s.includes('#define FAIR_TOOLED_CEMENT'), cement);
    if (!cement) continue;
    // Suppress the second, unrotated grid only where the surveyed walk
    // already supplies a bond. Preserve the separate terrace spacing.
    assert.deepEqual(uniforms.fairBond.value.toArray().slice(0,3),
      name.endsWith('terrace') ? [1,1,.5] : [2,2,0]);
    assert.match(s,/#ifndef FAIR_TOOLED_CEMENT\s+vec2 s33Flag/);
    assert.match(s,/s33Hash\(floor\(paver\)/);
    assert.match(s,/edgeM=dist\*fairBond.xy/);
    assert(s.indexOf('vec2 paver=') < s.indexOf('float toolWidth='));
    assert.equal(s.includes('#define S33_LIGHT'), light);
  }
  const sidewalk = applySurface1933(new THREE.MeshStandardMaterial(), {layer:CONCRETE, light, wear:true});
  const {fragmentShader:s} = compile(sidewalk);
  assert(s.includes('vec2 s33Flag') && !s.includes('#define FAIR_TOOLED_CEMENT'));
  sidewalk.dispose();
  for (const {geometry,material} of [...early, ...late]) {
    assert.equal(geometry.index.count, 6);
    assert.equal(geometry.attributes.position.count, 4);
    assert.equal(geometry.attributes.uv.count, 4);
    geometry.dispose();
    material.dispose();
  }
  console.log(detail, '1893 scuffs and aggregate, 1933 single cement bond and separate sidewalk grid passed');
}
