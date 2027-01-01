#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4852. A tug's paint and wear travel with her in both previews and the fleet.
import assert from 'node:assert/strict';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export async function resolve(s, c, n) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return n(s, c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { vesselMaterial } = await import('../renderers/web/js/vessel-model.js');

function paint(seed, weathered = true) {
  const material = vesselMaterial({ seed, weathered });
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} };
  material.onBeforeCompile(shader);
  material.dispose();
  if (!weathered) {
    assert(!('uVesselWear' in shader.uniforms));
    return;
  }
  const { vertexShader, fragmentShader, uniforms } = shader;
  // A per-instance seed is still authoritative. Otherwise the material owns
  // the seed, even on a mesh drawn with an instance matrix.
  const assignments = [...vertexShader.matchAll(/\bvVesselSeed\s*=\s*([^;]+);/g)];
  assert.deepEqual(assignments.map(m => m[1].trim()), ['aVesselSeed', 'uVesselWear']);
  for (const source of [vertexShader, fragmentShader]) assert.match(source, /flat varying float vVesselSeed;/);
  assert.match(fragmentShader, /float sd = vVesselSeed;/);
  const wear = uniforms.uVesselWear.value;
  assert(wear >= 0 && wear < 1);
  return wear;
}
const first = paint(1871);
assert.equal(paint(1871), first);
assert.notEqual(paint(1842), first);
paint(1871, false);
console.log('OK: weathering and trim use a fixed material or fleet seed');
