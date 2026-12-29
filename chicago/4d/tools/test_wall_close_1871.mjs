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

test('the three course layouts share code, keeping their own spacing, finish and colour', () => {
  for (const bump of [true, false]) {
    const front = (family, match) => compile({ atlas: false, family, match, bump });
    const brick = front('brick', [1, 1, 1]);
    for (const [family, id, layout] of [
      ['brick', 0, [14, 0.2, 2]], ['painted', 4, [14, 0.2, 2]], ['clapboard', 1, [8, 0.047, 1]],
    ]) {
      const { key, f, u } = front(family, [0.6, 0.7, 0.8]);
      assert.equal(key, brick.key);
      assert.equal(f, brick.f);
      assert.deepEqual(u.uCwCourses.value.toArray(), layout);
      assert.equal(u.uCwFamily.value, id);
      assert.deepEqual(u.uCwMatch.value.toArray(), [0.6, 0.7, 0.8]);
    }
    assert.notEqual(brick.key, front('stone').key);
    assert.notEqual(brick.key, compile({ atlas: true, bump }).key);
  }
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

test('a named building takes the street\'s smoke on its walls, never on its glass, and adds no texture of its own', async () => {
  const S = await import(new URL('renderers/web/js/structure-wear-1871.js', here).href);
  const { grimeTexture } = await import(new URL('renderers/web/js/weathering.js', here).href);
  const wall = S.wearStructure(new THREE.MeshStandardMaterial());
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  wall.onBeforeCompile(shader, null);
  assert.match(shader.fragmentShader, /cwRunsAt\(vec2\(swPl\.x, swH\)/);
  assert.match(shader.vertexShader, /batchingMatrix \* swW/, 'the buildings are drawn in batches');
  assert.equal(shader.uniforms.uSwGrime.value, grimeTexture());
  assert.equal(shader.uniforms.uSwSoot, W.sootState.field);
  assert.match(wall.customProgramCacheKey(), /structure-wear-1871/);
  for (const glass of [new THREE.MeshStandardMaterial({ transparent: true }), new THREE.MeshPhysicalMaterial({ transmission: 1 })]) {
    const before = glass.onBeforeCompile;
    assert.equal(S.wearStructure(glass).onBeforeCompile, before);
  }
  const W0 = S.STRUCTURE_WEAR;
  assert.ok(W0.soot <= 0.3 && W0.grey <= 0.35 && W0.run <= 0.25, 'light wear: a kept building, not a ruin');
});
