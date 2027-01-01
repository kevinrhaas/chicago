#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4855. Both shop paths must borrow the light of the very same occupied room.
import assert from 'node:assert/strict';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export async function resolve(s,c,n) {
  if (s === 'three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if (s.startsWith('three/addons/')) return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return n(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { weatherCity, weatherParts } = await import('../renderers/web/js/city-weather-1871.js');
const { gradeAt, publishDaylight } = await import('../renderers/web/js/time-of-day.js');
const { FR } = await import('../renderers/web/js/fake-rooms-1871.js');
const { SW_FRAG, SHOW_KINDS } = await import('../renderers/web/js/shop-windows-1871.js');

assert.equal(SHOW_KINDS[6], 'crockery');
assert.equal(SHOW_KINDS[8], 'bottles');
assert.doesNotMatch(SW_FRAG, /\b(?:uniform|texture\w*|sampler\w*|uTime|uFrame)\b/);
assert.match(SW_FRAG, /spill = vec3\(0.0\)/);
assert.match(SW_FRAG, /if \(nearLamp > 0.0\)[^{]*\{[^{}]*spill = show \* uFrLamp/);
assert.match(SW_FRAG, /nearLamp = lamp \* \(1.0 - smoothstep\(/);

for (const parts of [true, false]) {
  const m = new THREE.MeshStandardMaterial();
  assert.equal(parts ? weatherParts(m) : weatherCity(m), m);
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} };
  m.onBeforeCompile(shader);
  const { fragmentShader: fs, uniforms: u } = shader;
  for (const key of ['uFrShare', 'uFrGlow', 'uFrOn', 'uFrLamp']) assert.equal(u[key], FR[key]);
  publishDaylight({ grade: gradeAt(34), sunTime: '12:00' });
  assert.equal(u.uFrGlow.value, 0);
  publishDaylight({ grade: gradeAt(-13), sunTime: '19:30' });
  assert.equal(u.uFrGlow.value, 1);
  const evening = u.uFrShare.value;
  publishDaylight({ grade: gradeAt(-13), sunTime: '23:30' });
  assert.ok(evening > u.uFrShare.value && u.uFrShare.value > 0);
  // No atlas, no lamps. The shelf catches light only for the window whose
  // existing hash was drawn, while the gaps still transmit the actual room.
  assert.match(fs, /float frLit = 0\.0;\s*if \(uFrOn > 0\.5\)/);
  assert.match(fs, /frLit = uFrGlow \* step\(frWs, uFrShare\);\s*frNight = frIn \* frLamp \* uFrLamp \* frLit;/);
  assert.match(fs, /if \(shop > 0\.5 && swKind > 0\.5\) \{\s*c = swShow\(/);
  assert.match(fs, /cwPaneContent\([^;]*cwRoom, frLit, frNight\);/);
  assert.match(fs, /night = night \* keep \+ spill;/);
  if (parts) {
    // A reflected stripe on the parts sheet must not become a black bar.
    // Doors, sash and charred fronts keep their own transmission.
    assert.match(fs, /if \(frLit > 0\.0 && cwShopP > 0\.5\) \{[^}]*transmission = max\(cwPane,/);
    assert.match(fs, /frEmit \+= frNight \* transmission \* cwChar;/);
  } else {
    assert.match(fs, /frEmit \+= frNight \* cwGlass;/);
  }
  m.dispose();
}
console.log('T-4855: shop displays follow the room clock, pane occupancy, glass and char on both paths.');
