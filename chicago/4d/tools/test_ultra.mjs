#!/usr/bin/env node
/**
 * ULTRA IS OFFERED ON COMPUTERS ONLY, NEVER PICKED BY ITSELF, AND DRAWN ONLY AT FULL (T-4174).
 *
 * renderers/web/js/ultra.js adds ambient occlusion, reflections on water and a finer sun shadow
 * map on top of Full, where a visitor picks Ultra under Settings › Graphics › Scene detail. This
 * holds the rules that keep it from reaching anyone who did not ask: who is offered it (not a
 * phone, a headset or a memory-saving device), that a stored choice is the only way in (Auto
 * never writes one, `?ultra=` wins for a harness), that it is drawn only at Full and never in a
 * headset, that the water's mark is off unless Ultra is drawing, and that the shaders carry the
 * credits for the methods they follow. No browser: tools/ultra_shots.mjs draws Full and Ultra
 * from the same stand, and with `--dev origin/dev` shows Full unchanged pixel for pixel.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

const here = new URL('../', import.meta.url);
const threeURL = new URL('renderers/web/vendor/three-0.185.1/three.module.js', here).href;
const data = (src) => `data:text/javascript;base64,${Buffer.from(src).toString('base64')}`;
const raw = await fs.readFile(new URL('renderers/web/js/ultra.js', here), 'utf8');
const { ultraEligible, resolveUltra, ultraWanted, ULTRA, ULTRA_WATER } = await import(data(raw.replace("from 'three'", `from '${threeURL}'`)));
const { useAuto } = await import(new URL('renderers/web/js/settings-app.js', here).href).catch(() => ({}));
const terrain = await fs.readFile(new URL('renderers/web/js/terrain.js', here), 'utf8');
const hud = await fs.readFile(new URL('renderers/web/js/hud.js', here), 'utf8');
const settingsApp = await fs.readFile(new URL('renderers/web/js/settings-app.js', here), 'utf8');
const cloudSave = await fs.readFile(new URL('renderers/web/js/cloud-save.js', here), 'utf8');

let passed = 0;
const ok = (name, fn) => { fn(); passed += 1; console.log(`  ok  ${name}`); };

ok('offered on a computer; never on a phone, a headset or a memory-saving device', () => {
  assert.equal(ultraEligible({}), true);
  assert.equal(ultraEligible({ coarse: true }), false);
  assert.equal(ultraEligible({ headset: true }), false);
  assert.equal(ultraEligible({ lowMem: true }), false);
  assert.equal(ultraEligible({ weak: true }), false, 'a weak or integrated-graphics computer (Bill\'s UHD 630 class) is not offered Ultra');
});
ok('only the visitor\'s own stored pick turns it on; never by default; ?ultra= wins for a harness', () => {
  for (const v of [undefined, null, '', false, 'true', 1]) assert.equal(resolveUltra(v, null, true), false, String(v));
  assert.equal(resolveUltra(true, null, true), true);
  assert.equal(resolveUltra(true, null, false), false, 'a device not offered it keeps it off');
  assert.equal(resolveUltra(false, '1', false), true);
  assert.equal(resolveUltra(true, '0', true), false);
});
ok('drawn only at Full, never at Balanced or Light, never in a headset session', () => {
  assert.equal(ultraWanted({ on: true, detail: 'full' }), true);
  for (const d of ['balanced', 'light', undefined]) assert.equal(ultraWanted({ on: true, detail: d }), false, d);
  assert.equal(ultraWanted({ on: true, detail: 'full', xr: true }), false);
  assert.equal(ultraWanted({ on: false, detail: 'full' }), false);
});
ok('the water writes its mark only while Ultra draws (every other frame keeps its alpha)', () => {
  assert.equal(ULTRA_WATER.value, 0);
  assert.match(terrain, /shader\.uniforms\.uChiUltraWater = ULTRA_WATER;/);
  assert.match(terrain, /gl_FragColor\.a = mix\(gl_FragColor\.a, 0\.25 \* chiUltraW, uChiUltraWater\);/);
});
ok('Auto clears Ultra, and Ultra stays on the device (not carried to another by cloud save)', () => {
  if (useAuto) { const s = { detail: 'full', ultra: true }; useAuto(s); assert.equal(s.ultra, false); }
  assert.match(settingsApp, /settings\.ultra = false;/);
  assert.match(settingsApp, /onSetting\?\.\('ultra', false\)/);
  assert.match(cloudSave, /DEVICE_FIELDS = Object\.freeze\(\[[^\]]*'ultra'/);
});
ok('the choice is stored as Full detail plus ultra, and offered only where the device allows', () => {
  assert.match(hud, /settings\.detail = ultra \? 'full' : detail\.value;/);
  assert.match(hud, /if \(device\?\.ultraEligible && /);
});
ok('the numbers are sane: a finer map than Full, the river weaker than the lake', () => {
  assert.ok(ULTRA.shadowMapScale > 1 && ULTRA.shadowMapScale <= 2);
  assert.ok(ULTRA.riverWeight > 0 && ULTRA.riverWeight < 1);
  assert.ok(ULTRA.aoSamples >= 8 && ULTRA.aoSamples <= 32);
});
ok('the shaders credit the methods they follow', () => {
  assert.match(raw, /McGuire et al\./);
  assert.match(raw, /Jimenez et al\./);
});
console.log(`test_ultra: ${passed} passed`);
