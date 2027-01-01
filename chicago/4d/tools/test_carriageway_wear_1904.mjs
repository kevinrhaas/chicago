#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4850. Exercise the shipped Prairie Avenue roads, clipped shoulders and bends.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
const root = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', root).href;
register('data:text/javascript,' + encodeURIComponent(`export function resolve(s,c,next) {
  if (s === 'three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if (s.startsWith('three/addons/')) return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const T = await import('three');
const { createStreetGrid } = await import('../renderers/web/js/street-grid.js');
// Read the real mapping and surface sheets. No image decoder is needed to
// check the attached vertex data and compile hooks.
globalThis.fetch = async url => {
  const body = readFileSync(new URL(url), 'utf8');
  return { ok:true, status:200, json:async () => JSON.parse(body) };
};
T.TextureLoader.prototype.loadAsync = async () => new T.Texture();
const options = { dataBase:new URL('data/', root).href, sceneId:'1904',
  terrain:{surfaceHeight:() => 0, setGroundCut() {}}, problems:[] };
const mapped = await createStreetGrid({...options, assetBase:new URL('assets/', root).href});
const flat = await createStreetGrid(options);
assert.deepEqual(options.problems, []);
assert.equal(mapped.census.triangles, flat.census.triangles);
assert.equal(mapped.group.children.length, flat.group.children.length);
let bytes = 0, margins = 0, repeated = 0;
const surfaces = new Set(), bend = new Map();
for (const [index,mesh] of mapped.group.children.entries()) {
  const old = flat.group.children[index], attr = mesh.geometry.attributes;
  assert.equal(old.name,mesh.name);
  assert.deepEqual(attr.position.array,old.geometry.attributes.position.array);
  assert.equal(old.geometry.attributes.roadMM,undefined);
  const {cls,material,spans} = mesh.userData;
  if (cls !== 'carriageway' || !['macadam','sheet_asphalt'].includes(material)) {
    assert.equal(attr.roadMM,undefined);
    continue;
  }
  surfaces.add(material);
  assert(attr.roadMM.array instanceof Int16Array);
  assert.equal(attr.roadMM.count,attr.position.count);
  bytes += attr.roadMM.array.byteLength;
  const shader = {...T.ShaderLib.standard,uniforms:{}};
  mesh.material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.uChiLimestone.value,Number(material==='macadam'));
  assert.match(mesh.material.customProgramCacheKey(),/-wear$/);
  assert.match(shader.vertexShader,/roadMM \* 0\.001/);
  assert.match(shader.fragmentShader,/roughnessFactor \*= 1.0 - chiPolish/);
  assert.match(shader.fragmentShader,/uChiSnow < 1\.0/);
  assert(shader.fragmentShader.indexOf('float chiPolish') < shader.fragmentShader.indexOf('diffuseColor.rgb = chiSeason('));
  if (attr.seam) { ++margins; continue; }
  // 18th rounds into Calumet over many skew quads. A shared cross-section
  // carries the same offsets even when the two plan normals differ.
  for (const span of spans.filter(x=>x.id==='calumet_18_20')) {
    for (let i=3*span.from; i<3*span.to; ++i) {
      const key = attr.position.getX(i)+','+attr.position.getZ(i);
      const value = attr.roadMM.getX(i);
      if (bend.has(key)) {
        assert(Math.abs(value-bend.get(key))<=1,'discontinuous wheel line at '+key);
        ++repeated;
      } else bend.set(key,value);
    }
  }
}
assert.equal(surfaces.size,2);
assert(margins>=1 && repeated>100 && bend.size>100);
assert(Math.min(...bend.values()) < -4000 && Math.max(...bend.values()) > 4000);
assert(bytes>0 && bytes<512*1024);
console.log('PASS 1904 wear', {bytes,margins,repeated});
mapped.dispose();
flat.dispose();
