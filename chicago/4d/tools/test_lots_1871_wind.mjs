#!/usr/bin/env node
// The 1871 house lots' plants (crop rows, flower rows, bushes) bend on the town's shared
// gust from a fixed foot; Light keeps the bend and drops the tip flutter; the rest of the
// lot layer (soil, fences, sheds, rigs) is never wind-patched (T-3930).
import assert from 'node:assert/strict';
import { register } from 'node:module';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);

// The layer paints its pictures on canvases at load; a do-nothing 2D context stands in.
const noop = () => ctx;
const ctx = new Proxy({}, {
  get(_, k) {
    if (k === 'canvas') return { width: 64, height: 64 };
    if (k === 'getImageData' || k === 'createImageData') return (x, y, w = 64, h = 64) => ({ width: w, height: h, data: new Uint8ClampedArray((w | 0) * (h | 0) * 4) });
    if (k === 'measureText') return () => ({ width: 1 });
    if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') return () => ({ addColorStop() {} });
    return noop;
  },
  set() { return true; },
});
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };

const THREE = await import('three');
const { createLots1871, windPlantGeometry, PLANT_TIP } = await import('../renderers/web/js/lots-1871.js');

// The per-vertex byte: the bend bit everywhere, tip freedom 0 at the foot, `tip` at the top.
const quad = windPlantGeometry(new THREE.PlaneGeometry(1, 1).translate(.5, .5, 0), 1);
const a = quad.attributes.aGardenWind, pos = quad.attributes.position;
for (let i = 0; i < pos.count; i++) {
  const v = a.getX(i), tip = Math.floor(v / 2) / 127;
  assert.equal(v % 2, 1, 'every plant vertex may bend');
  assert.ok(Math.abs(tip - pos.getY(i)) < 1 / 127, `tip follows height (${pos.getY(i)} → ${tip})`);
}
const bush = windPlantGeometry(new THREE.PlaneGeometry(1.5, 1.7).translate(0, .85, 0), PLANT_TIP.shrub);
const tops = [...Array(bush.attributes.position.count).keys()].filter(i => bush.attributes.position.getY(i) > 1.6);
for (const i of tops) assert.ok(Math.abs(Math.floor(bush.attributes.aGardenWind.getX(i) / 2) / 127 - PLANT_TIP.shrub) < 1 / 127,
  'a bush top keeps the woody (smaller) tip freedom');
assert.ok(PLANT_TIP.shrub < PLANT_TIP.crops);

const compile = (mesh) => {
  const shader = { uniforms: {}, vertexShader: '#include <uv_vertex>\n#include <beginnormal_vertex>\n#include <begin_vertex>\n', fragmentShader: '#include <color_fragment>\n' };
  mesh.material.onBeforeCompile(shader, {});
  return shader;
};
for (const detail of ['full', 'balanced', 'light']) {
  const lots = await createLots1871({ doc: { lots: [] }, detail });
  const byName = Object.fromEntries(lots.group.children.map(m => [m.name, m]));
  for (const kind of ['crops', 'flowers', 'shrub']) {
    const mesh = byName[`lots-plant-${kind}`];
    assert.ok(mesh, `${kind} mesh`);
    assert.ok(mesh.geometry.attributes.aGardenWind, `${kind} carries the wind byte`);
    const shader = compile(mesh);
    assert.match(shader.vertexShader, /attribute float aGardenWind/, `${kind} is wind-patched`);
    assert.match(shader.vertexShader, /attribute vec2 aRep/, `${kind} keeps its repeated map`);
    assert.equal(shader.uniforms.uGardenFlutter.value, detail === 'light' ? 0 : 1, `${detail}: ${kind} flutter`);
    assert.match(mesh.material.customProgramCacheKey(), /garden-wind/);
  }
  for (const m of lots.group.children) {
    if (m.name.startsWith('lots-plant-')) continue;
    assert.doesNotMatch(compile(m).vertexShader, /aGardenWind/, `${m.name} stays rigid`);
  }
  // The detail switch moves the flutter both ways, on the same shared uniform.
  const shader = compile(byName['lots-plant-crops']);
  lots.setDetail(detail === 'light' ? 'full' : 'light');
  assert.equal(shader.uniforms.uGardenFlutter.value, detail === 'light' ? 1 : 0);
}
console.log('1871 lot plants: rooted gust on crops, flowers and bushes; Light without flutter; the rest rigid — OK');
