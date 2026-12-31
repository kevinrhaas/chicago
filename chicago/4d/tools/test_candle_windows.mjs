// SPDX-License-Identifier: GPL-3.0-or-later
// T-4802. The same glass can remain resident as the clock or scene changes.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export function resolve(s,c,next) {
  return s === 'three' ? { url: '${vendor}', shortCircuit:true } : next(s,c);
}`), import.meta.url);
const THREE = await import('three');
const { createNightLights, patchNightWindows, winHash } = await import('../renderers/web/js/night-lights.js');
const { publishDaylight, gradeAt } = await import('../renderers/web/js/time-of-day.js');

// Read the shipping window tables. Stub only the outdoor sprite's canvas.
globalThis.fetch = async url => new Response(await readFile(new URL(url)));
globalThis.document = { createElement: () => ({ getContext: () => ({
  createRadialGradient: () => ({ addColorStop() {} }), fillRect() {},
}) }) };
const pane = new THREE.MeshStandardMaterial();
patchNightWindows(pane);
const hook = pane.onBeforeCompile;
patchNightWindows(pane);
assert.equal(pane.onBeforeCompile, hook);
const shader = { ...THREE.ShaderLib.standard, uniforms: {} };
pane.onBeforeCompile(shader);
const { vertexShader, fragmentShader, uniforms: u } = shader;
assert.match(vertexShader, /chiWinLocal = transformed \* length\( batchingMatrix/);
assert.match(vertexShader, /chiWinLocal = transformed;/);
assert.match(fragmentShader, /if \( uWinGlow > 0.0 \)[\s\S]*if \( chiH < uWinShare \)[\s\S]*if \(uWinCandle\)/);
assert.match(fragmentShader, /vChiWinWall - [\d.]+ \* sight/);
assert.match(fragmentShader, /1\.0 - smoothstep\(10\.0, 33\.0, length\(vViewPosition\)\)/);

const dataBase = new URL('../data', import.meta.url).href;
for (const [sceneId, building] of [[1812, 'first_fort_outer_factory'], ['1835', 'exchange_coffee_house'], ['1904', null]]) {
  const lights = await createNightLights({ dataBase, sceneId, anchor: () => ({ at: [0, 0] }) });
  assert.ok(lights.windowTable);
  publishDaylight({ grade:gradeAt(-8), sunTime:'20:40' });
  assert.equal(u.uWinCandle.value, !!building);
  assert.equal(u.uWinGlow.value, 1);
  assert.deepEqual(u.uWinColor.value.toArray(), lights.windowTable.colour_linear);
  assert.equal(u.uWinIntensity.value, lights.windowTable.intensity);
  if (building) {
    const { placement:p } = JSON.parse(await readFile(new URL(dataBase + '/sidecars/' + sceneId + '/' + building + '.json')));
    const id = winHash(p.local_e, -p.local_n);
    assert.ok(id < u.uWinShare.value, 'window is lit in the evening');
    publishDaylight({ grade:gradeAt(-20), sunTime:'01:00' });
    assert.ok(id >= u.uWinShare.value, 'the same window goes dark overnight');
  }
  publishDaylight({ grade:gradeAt(45), sunTime:'12:00' });
  assert.equal(u.uWinGlow.value, 0);
  assert.equal(u.uWinShare.value, 0);
  lights.dispose();
}
pane.dispose();
console.log('PASS early candle pools, compact wall coordinates, clock transitions and 1904 reset');
