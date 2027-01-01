// SPDX-License-Identifier: GPL-3.0-or-later
// T-4856. Follow a single pane across hours and scene changes.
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
const dataBase = new URL('../data', import.meta.url).href;
globalThis.fetch = async url => new Response(await readFile(new URL(url)));
globalThis.document = { createElement: () => ({ getContext: () => ({
  createRadialGradient: () => ({ addColorStop() {} }), fillRect() {},
}) }) };

const pane = patchNightWindows(new THREE.MeshStandardMaterial());
const shader = { ...THREE.ShaderLib.standard, uniforms: {} };
pane.onBeforeCompile(shader);
const { fragmentShader: src, uniforms: u } = shader;
assert.match(src, /float chiF = uWinPrairie \? 0\.86 : [^;]*sin\( uWinTime/);
const room = src.slice(src.indexOf('else if (uWinPrairie)'), src.indexOf('totalEmissiveRadiance += chiLamp'));
assert.doesNotMatch(room, /uWinTime|texture\w*\(/);
assert.match(room, /nearK = 1\.0 - smoothstep\(12\.0, 42\.0, length\(vViewPosition\)\)/);
assert.match(room, /inset = 0\.68 \* eye \/ max\(0\.55, dot\(eye, normal\)\)/);
assert.match(room, /cameraPosition - \(vViewPosition \+ inset\) \* mat3\(viewMatrix\)/);
assert.match(room, /room\.y = vChiWinWall\.y - dot\(inset, viewMatrix\[1\]\.xyz\)/);
assert.match(room, /chiLamp \*= mix\(vec3\(1\.0\), light, nearK\)/);

const address = new URL(dataBase + '/sidecars/1904/kimball_house_1801_prairie.json');
const { placement } = JSON.parse(await readFile(address));
const kimball = winHash(placement.local_e, -placement.local_n);
const setTime = (sunTime, height) => publishDaylight({ sunTime, grade: gradeAt(height) });
for (const sceneId of [1904, '1812', '1835', '1904', '1933']) {
  const prairie = String(sceneId) === '1904';
  const layer = await createNightLights({
    dataBase: sceneId === '1933' ? null : dataBase, sceneId, anchor: () => ({ at: [0, 0] }),
  });
  setTime('20:40', -8);
  assert.equal(u.uWinPrairie.value, prairie);
  assert.equal(u.uWinCandle.value, sceneId === '1812' || sceneId === '1835');
  if (prairie) {
    assert.equal(layer.group.children.length, 0, 'no extra light draws on Prairie Avenue');
    assert.deepEqual(u.uWinColor.value.toArray(), layer.windowTable.colour_linear);
    assert.equal(u.uWinIntensity.value, layer.windowTable.intensity);
    assert.equal(u.uWinGlow.value, 1);
    assert.ok(kimball < u.uWinShare.value, 'Kimball lit in the evening');
    layer.update(4);
    assert.equal(u.uWinTime.value, 4);
    setTime('23:59', -20);
    assert.ok(kimball < u.uWinShare.value, 'still lit before midnight');
    setTime('00:00', -20);
    assert.ok(kimball >= u.uWinShare.value, 'dark at midnight');
    setTime('17:30', 45);
    assert.equal(u.uWinGlow.value, 0, 'bright sky overrides the evening schedule');
  } else if (sceneId === '1933') {
    assert.equal(u.uWinGlow.value, 0, 'no room light leaks into a scene without a table');
  }
  layer.dispose();
}
pane.dispose();
console.log('PASS 1904 steady room light, view-ray inset, Kimball hours and scene reset');
