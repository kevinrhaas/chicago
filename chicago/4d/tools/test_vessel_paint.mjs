#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4852. A tug's paint and wear travel with her in both previews and the fleet.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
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
  const sources = [...vertexShader.matchAll(/\bwearSeed\s*=\s*([^;]+);/g)];
  assert.deepEqual(sources.map(m => m[1].trim()), ['aVesselSeed', 'uVesselWear']);
  for (const source of [vertexShader, fragmentShader]) {
    assert.match(source, /^varying highp float vVesselSeed;$/m);
  }
  assert.ok(vertexShader.includes('vVesselSeed = min(262143.0, floor(wearSeed * 262144.0 + 0.5));'));
  assert.ok(fragmentShader.includes('highp float sd = floor(vVesselSeed + 0.5) * (1.0 / 262144.0);'));
  const wear = uniforms.uVesselWear.value;
  assert(wear >= 0 && wear < 1);
  return wear;
}
const first = paint(1871);
assert.equal(paint(1871), first);
assert.notEqual(paint(1842), first);
paint(1871, false);

// Model the shader's fixed point round trip. All three corners carry
// the same code. Perspective divides may still differ by a few ULPs.
const f = Math.fround, scale = 2 ** 18;
const encode = seed => Math.min(scale - 1, Math.floor(f(f(seed) * scale + 0.5)));
const decode = code => Math.floor(f(code + 0.5)) / scale;
function check(seed) {
  const code = encode(seed), restored = decode(code);
  assert.ok(restored >= 0 && restored < 1);
  assert.ok(Math.abs(restored - seed) <= 1 / scale);
  for (const delta of [-0.25, 0.25]) assert.equal(decode(f(code + delta)), restored);
  // A strongly foreshortened triangle. Accumulate numerator and
  // denominator separately at float precision, as in a smooth varying.
  const weights = [f(0.23 / 0.2), f(0.64 / 9), f(0.13 / 90)];
  const sum = v => weights.reduce((a, w) => f(a + f(w * v)), 0);
  assert.equal(decode(f(sum(code) / sum(1))), restored);
  return restored;
}
assert.equal(check(0), 0);
assert.equal(check(1), 1 - 1 / scale);
assert.equal(check(1 - 2 ** -24), 1 - 1 / scale);
assert.equal(check(0.5 / scale), 1 / scale);
check(first);

// Use the layer's actual wear seeds, including the boats under way.
const { createVessels } = await import('../renderers/web/js/vessels.js');
const doc = JSON.parse(await readFile(new URL('../data/boats/vessels_1871.json', import.meta.url)));
const original = globalThis.fetch, problems = [];
const terrain = { groundHeight: () => -3, surfaceHeight: () => 0, isWater: () => true };
let layer;
try {
  globalThis.fetch = async () => ({ ok: true, json: async () => doc });
  layer = await createVessels({ dataBase: new URL('../data/', import.meta.url), sceneId: '1871', lowMem: true, terrain, problems });
} finally {
  globalThis.fetch = original;
}
assert.deepEqual(problems, []);
assert.ok(layer.vessels.length && layer.vessels.length === doc.vessels.length);
function phase(seed, factor) {
  const n = f(seed * f(factor));
  return n - Math.floor(n);
}
for (const { id, seed } of layer.vessels) {
  const before = f(seed), after = check(before);
  for (const [k, cuts] of [[13.7, [0.24, 0.42, 0.58, 0.7, 0.88]], [5.31, [0.45, 0.7, 0.88]]]) {
    const colour = s => cuts.findIndex(cut => phase(s, k) < f(cut));
    assert.equal(colour(after), colour(before), id);
  }
  assert.ok(0.65 * Math.abs(phase(after, 7.13) - phase(before, 7.13)) < 0.00001, id);
}
layer.dispose();
console.log('OK: stable vessel paint and wear for the material and all', doc.vessels.length, 'fleet seeds');
