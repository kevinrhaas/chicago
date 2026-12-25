/**
 * test_wall_close_1871.mjs — the 1871 walls close to: the photographed strip laid on them, and wear
 * that does not repeat (renderers/web/js/wall-close-1871.js).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const here = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', here).href;
registerHooks({ resolve: (s, c, next) => s === 'three' ? { url: vendor + 'three.module.js', shortCircuit: true }
  : s.startsWith('three/addons/') ? { url: vendor + 'addons/' + s.slice(13), shortCircuit: true } : next(s, c) });
const THREE = await import(vendor + 'three.module.js');
const W = await import(new URL('renderers/web/js/city-weather-1871.js', here).href);
const C = await import(new URL('renderers/web/js/wall-close-1871.js', here).href);

const compile = (opts) => {
  const m = W.weatherCity(new THREE.MeshStandardMaterial(), opts);
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  m.onBeforeCompile(shader, null);
  return { f: shader.fragmentShader, u: shader.uniforms, key: m.customProgramCacheKey() };
};

test('the facade sheet and the stone fronts wear the shared strip close to, and no texture of their own', () => {
  const a = compile({ atlas: true }), b = compile({ atlas: false, family: 'stone' });
  for (const s of [a, b]) {
    assert.match(s.f, /cwH0 = cwStrip\(/);
    assert.ok(s.u.uPhotoStrip && s.u.uPhotoOn, 'the strip is bound');
  }
  assert.equal(a.u.uPhotoStrip, b.u.uPhotoStrip, 'one strip for the whole page');
  for (const l of C.CLOSE_LAYERS) assert.ok(512 / l.tile >= 160, 'the strip has detail to give at arm\'s length');
});

test('a phone (light) gets the sharp wall without the extra relief reads', () => {
  const full = compile({ atlas: true }), light = compile({ atlas: true, bump: false });
  assert.notEqual(full.key, light.key);
  const reads = (f) => (f.match(/cwStrip\(cwWm/g) || []).length;
  assert.equal(reads(full.f), 3);
  assert.equal(reads(light.f), 1);
});

test('a front\'s own map is slid by whole courses, so it never comes round in step', () => {
  for (const family of ['brick', 'painted', 'clapboard']) {
    const { f } = compile({ atlas: false, family });
    assert.match(f, /cwMapUv = vMapUv \+ vec2\(cwSlide\(/, family);
    assert.match(f, /textureGrad\( map, cwMapUv/, family);
    assert.doesNotMatch(f, /#include <map_fragment>/, family);
  }
});

test('a building\'s chances are drawn from a snapped number, so a pane never breaks into static', () => {
  const parts = W.weatherParts(new THREE.MeshStandardMaterial());
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  parts.onBeforeCompile(shader, null);
  assert.match(shader.fragmentShader, /floor\([^\n]*2046\.0 \+ 0\.5\) \/ 2046\.0/);
  assert.match(compile({ atlas: true }).f, /cwSeed = floor\(vCwId\.x \* 4096\.0 \+ 0\.5\) \/ 4096\.0/);
});
