#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4857. Exercise the finished hall materials on both atlas layouts and both tiers.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`), import.meta.url);
const T = await import('three');
const { createFairDistricts } = await import('../renderers/web/js/fair-districts.js');
const { patchHallGlow, hallGlowZones } = await import('../renderers/web/js/fair-lighting-1893.js');
const { finishFairSurfaces } = await import('../renderers/web/js/fair-materials-1893.js');
const { fairLight } = await import('../renderers/web/js/fair-lighting-1933.js');
const ground = () => 0;
function compile(material) {
  const shader = { ...T.ShaderLib.standard, uniforms: {} };
  material.onBeforeCompile(shader);
  return shader;
}

for (const year of ['1893', '1933']) {
  const doc = JSON.parse(await readFile(new URL('../data/context/' + year + '.json', import.meta.url)));
  const sites = doc.fair_districts.flatMap(d => d.buildings);
  for (const id of year === '1893' ? ['us_government', 'womans_building'] : ['pabst_casino_1933']) {
    const district = { year, buildings: [sites.find(b => b.id === id)] };
    for (const tier of ['full', 'light']) {
      const { pieces } = await createFairDistricts([district], ground, null, tier);
      const [{ piece }] = pieces;
      const { geometry, material } = piece;
      if (year === '1893') {
        const on = { value: 0 };
        assert.ok(patchHallGlow(material, hallGlowZones({ fair_districts: [district] }, ground), on));
        finishFairSurfaces([piece], null);
        const { fragmentShader: src, uniforms } = compile(material);
        assert.equal(uniforms.uHallOn, on);
        assert.match(src, /if \(uHallOn > 0\.\)[\s\S]*opening = vMapUv \* vec2\(textureSize\(map, 0\)\)/);
        assert.match(src, /opening.x < 224\.[\s\S]*opening.y <= 256\./);
        assert.match(src, /door = opening.x >= 112\.[\s\S]*smoothstep\(62\. - span.y, 65\. \+ span.y/);
        assert.doesNotMatch(src, /floor\(\(vHallWorld\.x \+ vHallWorld\.z/);
        assert.match(src, /clear.x \* clear.y \* reach, detail/);
        // Compare actual window, door, wall and postal UVs with the atlas
        // addressing used by the shader after the map matrix has been applied.
        const map = material.map, uv = geometry.attributes.uv, kinds = new Set();
        map.updateMatrix();
        assert.equal(map.image.width, id === 'us_government' ? 768 : 256);
        const pt = new T.Vector2();
        for (let i = 0; i < uv.count; i++) {
          pt.fromBufferAttribute(uv, i).applyMatrix3(map.matrix);
          const x = pt.x * map.image.width, y = pt.y * map.image.height;
          assert.ok(Math.abs(x - uv.getX(i) * 256) < .001 && Math.abs(y - uv.getY(i) * 256) < .001);
          kinds.add(x < 112 ? 'pane' : x < 224 ? 'door' : x < 256 ? 'wall' : 'postal');
        }
        assert.ok(kinds.has('pane') && kinds.has('wall'));
        if (id === 'us_government') assert.ok(kinds.has('postal') && kinds.has('door'));
      } else {
        const { fragmentShader: src, uniforms } = compile(material);
        const tags = geometry.attributes.aFairFinish, roles = new Set();
        for (let i = 0; i < tags.count; i += 3) roles.add(tags.getX(i) >> 4);
        assert.ok(roles.has(2) && roles.has(9), 'both floodlit wall and separate glass');
        assert.equal(uniforms.uFairLight, fairLight);
        assert.match(src, /if\(uFairLight>0\.\)[\s\S]*fixture==2\./);
        const wash = src.slice(src.indexOf('fixture==2.'), src.indexOf('fixture==3.'));
        assert.match(wash, /worldN=\(vec4\(normal,0\.\)\*viewMatrix\).xyz/);
        assert.match(wash, /cone\)\*lift\*facing/);
        assert.doesNotMatch(wash, /gl_FragCoord|uFountain|texture|cameraPosition/);
      }
      geometry.dispose();
      material.dispose();
    }
  }
}
console.log('Fair lights OK — two opening atlases, shaded panes, independent floodlit walls and glass');
