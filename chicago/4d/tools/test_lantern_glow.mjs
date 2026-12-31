// SPDX-License-Identifier: GPL-3.0-or-later
// T-4803. Exercise the actual lamp material, including its confidence wrapper.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export function resolve(s,c,next) {
  if (s === 'three') return {url:'${vendor}three.module.js', shortCircuit:true};
  if (s.startsWith('three/addons/')) return {url:'${vendor}addons/'+s.slice(13), shortCircuit:true};
  return next(s,c);
}`), import.meta.url);
const T = await import('three');
const { createStreetFurniture } = await import('../renderers/web/js/street-furniture.js');
const { publishDaylight, gradeAt } = await import('../renderers/web/js/time-of-day.js');
const { createConfidenceView } = await import('../renderers/web/js/confidence.js');
const dataBase = new URL('../data/', import.meta.url);
globalThis.__chicago4d = { streetRealism: { lampFalloff:true } };
for (const sceneId of ['1871', '1904']) {
  const doc = JSON.parse(fs.readFileSync(new URL(`street_furniture/${sceneId}.json`, dataBase)));
  const lamp = doc.items.find(it => it.kind === 'gas_lamp');
  const { foot, top } = doc.kinds.gas_lamp.model_m.lantern_m;
  globalThis.fetch = async url => Response.json(url.pathname.endsWith('.signs.json') ? {} : { ...doc, items:[lamp] });
  const layer = await createStreetFurniture({
    dataBase, sceneId, terrain:{ surfaceHeight:() => 0 }, confidence:createConfidenceView(),
  });
  const camera = new T.PerspectiveCamera();
  camera.position.set(lamp.e, 2, 2 - lamp.n);
  layer.settle(camera);
  const near = layer.group.getObjectByName('street-furniture-lamp-glass-near');
  assert.equal(near.count, 1);
  const glass = near.material;
  assert.equal(glass, layer.group.getObjectByName('street-furniture-lamp-glass-far').material);
  assert.equal(glass.emissiveMap, null);
  const shader = { ...T.ShaderLib.standard, uniforms:{} };
  glass.onBeforeCompile(shader);
  const { x, y } = shader.uniforms.uLanternFrame.value;
  assert.ok(Math.abs((x - foot) * y - .55) < 1e-6, 'burner frame meets the gas pipe');
  assert.ok(Math.abs((top - foot) * y - 1) < 1e-6, 'falloff follows the recorded pane height');
  assert.match(shader.vertexShader, /vLantern\.xyz = \(position -/);
  assert.match(shader.vertexShader, /smoothstep\(10\., 24\., -mvPosition.z\)/);
  assert.match(shader.fragmentShader, /totalEmissiveRadiance \*= mix\(1\., .*vLantern\.w\)/);
  assert.match(shader.vertexShader, /_confidence/);
  publishDaylight({grade:gradeAt(35)});
  assert.equal(glass.emissive.r, 0);
  publishDaylight({grade:gradeAt(-12)});
  assert.ok(glass.emissive.r > glass.emissive.g && glass.emissive.g > glass.emissive.b);
  layer.setFire({minute:180, catchMinute:() => 0});
  assert.equal(layer.stats.lampsOut, 1);
  assert.equal(near.count, 0);
  layer.dispose();
}
console.log('PASS gas lanterns at the burner, confidence shading, day, night and fire');
