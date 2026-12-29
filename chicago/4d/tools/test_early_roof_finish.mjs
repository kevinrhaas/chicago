#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Exercise the actual roof attachments and shader chain on both texture tiers.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
register('./horse_support_vendor_loader.mjs', import.meta.url);
const THREE = await import('three');
const { loadRoofRelief } = await import('../renderers/web/js/roof-relief.js');

// Read the real material sheets. Stand in only for the browser image decoder
// and its drawing surface, using one opaque texel for the WebP fallback.
const assetBase = new URL('../assets/', import.meta.url);
globalThis.fetch = async url => new Response(await readFile(url));
globalThis.Image = class {
  naturalWidth = 1;
  set src(url) { this.onload(); }
};
globalThis.document = { createElement: () => ({
  getContext: () => ({
    drawImage() {},
    getImageData: () => ({ data: Uint8ClampedArray.of(152, 214, 96, 255) }),
  }),
}) };
THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture(new Image());

for (const lowSpec of [false, true]) {
  const relief = await loadRoofRelief({ assetBase, lowSpec });
  assert.equal(relief.problem, null);
  function bind(name) {
    const mat = new THREE.MeshStandardMaterial({ name });
    mat.onBeforeCompile = shader => { shader.uniforms.earlier = { value: true }; };
    assert.equal(relief.apply(mat), null);
    assert.equal(relief.apply(mat), null);
    const shader = { ...THREE.ShaderLib.standard, uniforms: {} };
    mat.onBeforeCompile(shader);
    assert.ok(shader.uniforms.earlier.value);
    return { mat, ...shader };
  }
  const a = bind('roof_shingle'), b = bind('roof_shingle'), board = bind('roof_board');
  assert.equal(a.mat.aoMap, a.mat.roughnessMap);
  assert.equal(a.mat.roughnessMap, b.mat.roughnessMap);
  assert.equal(a.mat.normalMap.anisotropy, lowSpec ? 4 : 8);
  assert.equal(a.mat.map, null);
  assert.equal(a.vertexShader, board.vertexShader);
  assert.equal(board.fragmentShader, THREE.ShaderLib.standard.fragmentShader);
  assert.equal(bind('roof_plane').mat.roughnessMap, null);
  const code = a.fragmentShader;
  assert.equal(code.match(/texture2D\s*\(/g)?.length, 1, 'reuse the tone fetch');
  assert.match(code, /texture2D\( roughnessMap, vRoughnessMapUv \)/);
  const count = Number(code.match(/course = vRoughnessMapUv\.y \* ([\d.]+)/)[1]);
  assert.equal(a.uniforms.chiRoofTileM.value / count, 0.14, 'L263 exposure');
  assert.match(code, /fwidth\( course \)/);
  assert.match(code, /length\( vViewPosition \)/);
  assert.match(code, /mix\( vec3\( 1\.0 \), finish, detail \)/);
}
console.log('PASS early roof finish, shingle exposure, shared packing, view fade and plain boards');
