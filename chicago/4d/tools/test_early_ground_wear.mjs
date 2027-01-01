#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4848. Inspect the actual batched geometry and the material patches on
// a flat field. Neither a rut nor a path may lower the travel surface.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`));
const T = await import('three');
const { createFencedGround } = await import('../renderers/web/js/yards.js');
const { createStreets } = await import('../renderers/web/js/streets.js');
const { createConfidenceView } = await import('../renderers/web/js/confidence.js');
const data = file => JSON.parse(readFileSync(new URL('../data/' + file, import.meta.url)));
globalThis.document = { createElement: () => ({ getContext: () => ({ putImageData() {} }) }) };
globalThis.ImageData ??= class { constructor(data, width, height) { Object.assign(this, { data, width, height }); } };
const terrain = {
  grid: { cellM: 1, originE: -2000, originN: -2000 }, surfaceHeight: () => 0,
  isWater: () => false, inBounds: () => true,
};
function inspect(mesh, lift) {
  const { position, uv } = mesh.geometry.attributes;
  assert(position.count && uv.count === position.count);
  for (let i = 0; i < position.count; i++) {
    assert(Math.abs(position.getY(i) - lift) < 1e-6);
    assert(Number.isFinite(uv.getX(i)) && Number.isFinite(uv.getY(i)));
  }
  const shader = { ...T.ShaderLib.standard, uniforms: {} };
  mesh.material.onBeforeCompile(shader);
  assert.match(shader.fragmentShader, /vec3 earthRelief\(/);
  assert.match(shader.fragmentShader, /dFdx\(depth\)/);
  assert(!shader.vertexShader.includes('earthRelief'));
  return { uv, shader: shader.fragmentShader };
}
const tracks = data('enclosures/1812/worn_trails_1812.json');
const [cart, tread] = tracks.ground.trails;
assert.equal(cart.form, 'two_track');
assert.equal(tread.form, 'tread');
for (const [trail, sign] of [[cart, 1], [tread, -1], [null, 0]]) {
  const record = trail ? { ...tracks, ground: { ...tracks.ground, trails: [trail] } }
    : data('enclosures/fort_dearborn_parade_ground.json');
  const layer = await createFencedGround({ terrain, records: [record] });
  assert.equal(layer.group.children.length, 1);
  const { uv, shader } = inspect(layer.group.children[0], trail ? .026 : .022);
  assert.match(shader, /yardRelief.xy/);
  const widths = new Set();
  for (let i = 0; i < uv.count; i++) {
    assert.equal(uv.getY(i), sign);
    widths.add(uv.getX(i));
  }
  const edges = [...widths].sort((a,b) => a-b);
  if (sign === 1) {
    // Each wheel centre is midway between the two full-wear samples.
    assert.equal(edges.length, 8);
    assert(Math.abs(edges[1] + edges[2] + 2) < 1e-6 && Math.abs(edges[5] + edges[6] - 2) < 1e-6);
  } else if (sign === -1) assert.deepEqual(edges.slice(1, -1), [-1, 1]);
  else assert.deepEqual(edges, [0], 'the parade ground is no cart trail');
  layer.dispose();
}
const street = data('streets/1835.json').streets.find(r => r.id === 'south_water');
for (const detail of ['light', 'full']) {
  const confidence = detail === 'full' ? createConfidenceView() : null;
  const layer = await createStreets({ terrain, records: [street], detail, confidence });
  assert.equal(layer.group.children.length, 1);
  assert.equal(layer.records[0].track_width_m, street.track_width_m);
  const { shader } = inspect(layer.group.children[0], .022);
  assert.match(shader, /chiCutRelief.xy/);
  assert.match(shader, /chiLoad .*chiWear.*1.0 - chiWet/);
  assert.equal(shader.includes('vTrackConfidence'), !!confidence);
  layer.dispose();
}
console.log('PASS early ground wear: paired ruts, single tread, parade control, both road layouts and confidence');
