#!/usr/bin/env node
/**
 * THE SHARPEN PASS RUNS ONLY BELOW THE SHARPNESS CHOSEN, AND SETTINGS CAN TURN IT OFF (T-4038).
 *
 * renderers/web/js/sharpen.js sharpens a frame the frame governor drew at fewer pixels than
 * the visitor's Sharpness. This holds the rule that decides when (never at full scale, so a
 * still frame, a capture, a photo, the welcome and Fixed are drawn exactly as before; never
 * in a headset; never when switched off), the switch's default and its `?sharpen=` override,
 * RCAS's strength scale, and the AMD FidelityFX (MIT) credit the shader carries. No browser:
 * tools/measure_sharpen.mjs reads what it costs and what it wins back.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

const here = new URL('../', import.meta.url);
const threeURL = new URL('renderers/web/vendor/three-0.185.1/three.module.js', here).href;
const data = (src) => `data:text/javascript;base64,${Buffer.from(src).toString('base64')}`;
const source = (await fs.readFile(new URL('renderers/web/js/sharpen.js', here), 'utf8')).replace("from 'three'", `from '${threeURL}'`);
const { createSharpen, sharpenWanted, rcasAmount, SHARPEN } = await import(data(source));
const { resolveSharpen, SHARPEN_DEFAULT } = await import(new URL('renderers/web/js/graphics-settings.js', here).href);

let passed = 0;
const ok = (name, fn) => { fn(); passed += 1; console.log(`  ok  ${name}`); };

ok('off at full scale: a still frame, a capture, Fixed and the welcome are drawn as before', () => {
  assert.equal(sharpenWanted({ enabled: true, scale: 1 }), false);
  assert.equal(sharpenWanted({ enabled: true, scale: 1 - 1e-9 }), false);
});
ok('on below the Sharpness chosen: the governor floor, Fast moving and Fast still', () => {
  for (const s of [0.95, 0.67, 0.55]) assert.equal(sharpenWanted({ enabled: true, scale: s }), true, s);
});
ok('never when switched off, never in a headset, never on a bad scale', () => {
  assert.equal(sharpenWanted({ enabled: false, scale: 0.55 }), false);
  assert.equal(sharpenWanted({ enabled: true, scale: 0.55, xr: true }), false);
  assert.equal(sharpenWanted({ enabled: true, scale: NaN }), false);
});
ok('the switch: the visitor\'s choice, else the default; ?sharpen= wins over both', () => {
  assert.equal(resolveSharpen(''), SHARPEN_DEFAULT);
  assert.equal(resolveSharpen(undefined), SHARPEN_DEFAULT);
  assert.equal(resolveSharpen(false), false);
  assert.equal(resolveSharpen(true), true);
  assert.equal(resolveSharpen(true, '0'), false);
  assert.equal(resolveSharpen(false, '1'), true);
});
ok('RCAS strength in FSR\'s stops: 0 is the most, each stop halves it, none below 0', () => {
  assert.equal(rcasAmount(0), 1);
  assert.equal(rcasAmount(1), 0.5);
  assert.equal(rcasAmount(-1), 1);
  assert.ok(SHARPEN.stops >= 0 && SHARPEN.stops <= 1);
});
ok('edge smoothing is opt-in and reuses the five existing frame samples', () => {
  const renderer = { render() {} };
  const standard = createSharpen(renderer).material;
  const smooth = createSharpen(renderer, { smoothEdges: true }).material;
  assert.equal(standard.defines.SMOOTH_EDGES, undefined);
  assert.equal(smooth.defines.SMOOTH_EDGES, 1);
  assert.equal(smooth.fragmentShader, standard.fragmentShader);
  assert.equal(smooth.fragmentShader.match(/= tap\(/g)?.length, 5);
  assert.deepEqual(Object.keys(smooth.uniforms), Object.keys(standard.uniforms));
});
ok('soften a moderate diagonal but keep straight edges and ramps intact', () => {
  const shader = createSharpen({ render() {} }, { smoothEdges: true }).material.fragmentShader;
  const step = (key, v) => {
    const [, lo, hi] = shader.match(new RegExp('smoothstep\\(([\\d.]+), ([\\d.]+), ' + key + '\\)'));
    const t = Math.min(1, Math.max(0, (v - Number(lo)) / (Number(hi) - Number(lo))));
    return t * t * (3 - 2 * t);
  };
  const coverage = (b, d, e, f, h) => step('corner', Math.min(Math.abs(f - d), Math.abs(b - h)))
    * step('bend', Math.abs(0.25 * (b + d + f + h) - e));
  assert.ok(coverage(0.2, 0.2, 0.2, 0.4, 0.4) > 0.7);
  assert.equal(coverage(0.2, 0.2, 0.2, 0.2, 0.8), 0);
  assert.equal(coverage(0.2, 0.2, 0.4, 0.6, 0.6), 0);
  assert.equal(coverage(0.2, 0.2, 0.2, 0.22, 0.22), 0);
});
ok('the shader keeps RCAS\'s limiter and denoise, and the module credits AMD FidelityFX (MIT)', () => {
  assert.match(source, /RCAS_LIMIT \(0\.25 - \(1\.0 \/ 16\.0\)\)/);
  assert.match(source, /nz = -0\.5 \* nz \+ 1\.0/);
  assert.match(source, /Advanced Micro Devices/);
  assert.match(source, /MIT licence/);
});
console.log(`test_sharpen: ${passed} passed`);
