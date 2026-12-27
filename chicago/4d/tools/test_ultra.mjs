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

const closeRaw = await fs.readFile(new URL('renderers/web/js/prairie-light.js', here), 'utf8');
const { streetLightingFor, lightContext, closeSun, CLOSE_TEXEL_M, prairieLighting, stableTreeShadows } =
  await import(data(closeRaw.replace("from 'three'", `from '${threeURL}'`)));
const THREE = await import(threeURL);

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
ok('each scene rolls back independently, including downtown and the fair in 1893', () => {
  const enabled = ['1812', '1835', '1871', '1893', '1893_downtown', '1904', '1933'];
  const mode = (scene, query = '', eligible = true) => streetLightingFor(scene, new URLSearchParams(query), eligible);
  for (const scene of enabled) {
    assert.equal(mode(scene), 'combined');
    assert.equal(mode(scene, 'prairieLight=shadows'), 'shadows');
    assert.equal(mode(scene, 'prairieLight=0'), 'original');
    assert.equal(mode(scene, 'ultra=1', false), 'original');
    for (const off of enabled) {
      assert.equal(mode(scene, 'prairieLightOff=' + off), scene === off ? 'original' : 'combined');
    }
  }
  for (const scene of ['1880', '1893_future', '', 'constructor']) {
    assert.equal(mode(scene, 'ultra=1&prairieLight=1'), 'original');
  }
});
ok('context receivers keep prior hooks, exclude transparent glass and wrap shared materials once', () => {
  const group = new THREE.Group();
  const solid = new THREE.MeshStandardMaterial();
  const glass = new THREE.MeshPhysicalMaterial({ transmission: 0.8 });
  const clear = new THREE.MeshStandardMaterial({ transparent: true });
  const plain = new THREE.MeshBasicMaterial();
  const materials = [solid, glass, clear, plain];
  const prior = function (shader) { assert.equal(this, solid); shader.uniforms.prior = true; };
  solid.onBeforeCompile = prior;
  solid.customProgramCacheKey = () => 'night';
  for (const material of [materials, solid]) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), material);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  lightContext(group);
  const hook = solid.onBeforeCompile;
  lightContext(group);
  assert.equal(hook, solid.onBeforeCompile);
  assert.equal(solid.customProgramCacheKey(), 'night|close');
  for (const m of [glass, clear, plain]) assert.equal(m.onBeforeCompile, THREE.Material.prototype.onBeforeCompile);
  for (const count of [1, 2]) {
    const original = THREE.ShaderLib.standard.fragmentShader;
    const shader = { numDirLightShadows: count, fragmentShader: original, uniforms: {} };
    solid.onBeforeCompile(shader);
    assert.equal(shader.uniforms.prior, true);
    if (count === 1) assert.equal(shader.fragmentShader, original);
    else assert.match(shader.fragmentShader, /mix\(shade, fine, closeWeight\)/);
  }
});
ok('the close sun supplies depth alone and covers 48 metres at 2048 pixels', () => {
  const light = closeSun({ bias: -0.00008, normalBias: 0.009 });
  const { shadow } = light;
  assert.equal(light.intensity, 0);
  assert.equal(light.castShadow, true);
  assert.equal(shadow.intensity, 0);
  assert.equal(shadow.normalBias, 0.009);
  assert.equal(shadow.bias, -0.00008);
  assert.deepEqual(shadow.mapSize.toArray(), [2048, 2048]);
  for (const span of [shadow.camera.right - shadow.camera.left, shadow.camera.top - shadow.camera.bottom]) {
    assert.equal(span, 48);
    assert.equal(span / shadow.mapSize.x, CLOSE_TEXEL_M);
  }
  light.dispose();
});
ok('only the two-map program blends receiver shadows and tags solid panes', () => {
  const original = THREE.ShaderLib.standard.fragmentShader;
  const pane = new THREE.MeshStandardMaterial();
  pane.userData.nightWindows = true;
  for (const numDirLightShadows of [0, 1, 2]) {
    const shader = { numDirLightShadows, fragmentShader: original };
    prairieLighting(shader, pane);
    if (numDirLightShadows !== 2) assert.equal(shader.fragmentShader, original);
    else {
      assert.match(shader.fragmentShader, /mix\(shade, fine, closeWeight\)/);
      assert.match(shader.fragmentShader, /gl_FragColor.a = 0.5;/);
    }
  }
  for (const m of [new THREE.MeshStandardMaterial(), Object.assign(pane, { transparent: true })]) {
    const shader = { numDirLightShadows: 2, fragmentShader: original };
    prairieLighting(shader, m);
    assert.doesNotMatch(shader.fragmentShader, /gl_FragColor.a = 0.5;/);
  }
});
ok('both sun passes keep a stable tree through a dissolve and restore the view on exit', () => {
  let enabled = true;
  const ids = { near: { wood: 6, leaves: 9 }, mid: { wood: 4, leaves: 7 }, close: { wood: 5, leaves: 8 } };
  const stem = { v: { ids: { shade: ids } } };
  const batch = id => ({
    geometry: [id, id+1, 99],
    setGeometryIdAt(i, g) { this.geometry[i] = g; },
    onBeforeShadow(fail) { if (fail) throw Error('interrupted'); return this.geometry.slice(); },
  });
  const shade = { wood: batch(5), leaves: batch(8) };
  const close = stableTreeShadows(shade, () => enabled);
  for (const i of [0, 1]) close.add({ s: stem, wood: i, leaves: i, visibleLevel: i ? 'near' : 'close' });
  for (const part of ['wood', 'leaves']) {
    const b = shade[part], view = b.geometry.slice();
    for (let i = 0; i < 2; i++) {
      assert.deepEqual(b.onBeforeShadow(), [ids.mid[part], ids.mid[part], 99]);
      assert.deepEqual(b.geometry, view);
    }
    assert.throws(() => b.onBeforeShadow(true), /interrupted/);
    assert.deepEqual(b.geometry, view);
    enabled = false;
    assert.deepEqual(b.onBeforeShadow(), view);
    enabled = true;
  }
  close.clear();
  assert.deepEqual(shade.wood.onBeforeShadow(), [5, 6, 99]);
});
ok('indirect weighting preserves water, opaque hits and the glass tag', () => {
  const wall = new THREE.MeshStandardMaterial();
  const shader = { numDirLightShadows: 2, uniforms: {}, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  prairieLighting(shader, wall);
  assert.equal(shader.uniforms.uChiIndirectMask.value, false);
  assert.match(shader.fragmentShader, /245.0 \+ 10.0 \* share/);
  assert.match(shader.fragmentShader, /reflectedLight.indirectDiffuse \+ reflectedLight.indirectSpecular/);
  for (let weight = 0; weight <= 1; weight += 0.01) {
    const a = Math.round(245 + weight * 10) / 255;
    assert(a > 0.95 && Math.abs((a * 255 - 245) / 10 - weight) < 0.05001);
  }
});
ok('contact and capture studies stay off until requested and allocate no extra targets', () => {
  assert.match(raw, /uContact: \{ value: 0 \}/);
  assert.match(raw, /uCinema: \{ value: false \}/);
  assert.match(raw, /smoothstep\(6.0, 14.0, -P.z\)/);
  assert.equal((raw.match(/new THREE.WebGLRenderTarget\(/g) ?? []).length, 3);
});
console.log(`test_ultra: ${passed} passed`);
