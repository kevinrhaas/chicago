#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4498. node tools/test_overhead_lamps_1893.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);

const data = new URL('../data/', import.meta.url);
const doc = JSON.parse(await readFile(new URL('context/1893.json', data)));
const scene = JSON.parse(await readFile(new URL('scenes/1893.json', data)));
const field = await loadHeightfield(scene.terrain_epoch);
const ground = (e, n) => (field.contains(e, n) ? field.sample(e, n) : 0);
const { createOverheadLamps1893, SOUTH_LINES, POLE_HEIGHT } = await import('../renderers/web/js/overhead-lamps-1893.js');
const { furnishFair } = await import('../renderers/web/js/fair-furnishings.js');
const { pavingOf, solidsOf } = await import('../renderers/web/js/fair-throng-1893.js');
const THREE = await import('three');
const paving = pavingOf(doc.fair_walks), solids = solidsOf(doc.fair_furnishings);
const water = doc.fair_basin.water_m;
assert.equal(POLE_HEIGHT, 12.192);
const positions = new Set();
for (const [e, n, de, dn, count] of SOUTH_LINES) {
  for (let i = 0; i < count; i++) {
    const x = e + i * de, y = n + i * dn;
    assert.ok(x < 5451 && y < -12270, 'southern grounds only');
    assert.ok(ground(x, y) > water + .2, 'above water');
    positions.add(x + ',' + y);
    for (let j = 0; j <= 8; j++) {
      const dx = j ? Math.sin(j * Math.PI / 4) : 0, dy = j ? Math.cos(j * Math.PI / 4) : 0;
      assert.equal(paving.at(x + dx, y + dy), 0);
      assert.equal(solids.blocks(x + dx, y + dy), false);
    }
  }
}
assert.equal(positions.size, 20);

for (const detail of ['full', 'light']) {
  const { meshes } = createOverheadLamps1893({ ground, detail });
  assert.equal(meshes.length, SOUTH_LINES.length);
  let triangles = 0;
  meshes.forEach((mesh, index) => {
    triangles += mesh.geometry.index.count / 3;
    for (const attr of Object.values(mesh.geometry.attributes)) assert.ok(attr.array.every(Number.isFinite));
    const [e, n, de, dn, count] = SOUTH_LINES[index], length = Math.hypot(de, dn);
    // A ray should meet each pole cap at forty feet, then both wires
    // midway to the next pole at their lowest point under tension.
    function height(x, y) {
      const origin = new THREE.Vector3(x, ground(x, y) + 15, -y);
      const hits = new THREE.Raycaster(origin, new THREE.Vector3(0, -1, 0), 0, 15).intersectObject(mesh);
      assert.ok(hits.length, 'missing pole or open span at ' + x + ',' + y);
      return 15 - hits[0].distance;
    }
    for (let i = 0; i < count; i++) {
      const x = e + de * i, y = n + dn * i;
      assert.ok(Math.abs(height(x + .02, y) - POLE_HEIGHT) < .002);
      if (i === count - 1) break;
      for (const side of [-1, 1]) {
        const h = height(x + de * .5 + side * dn * .74 / length, y + dn * .5 - side * de * .74 / length);
        assert.ok(h > 10 && h < POLE_HEIGHT - .6, 'wire clearance');
      }
    }
  });
  const lamps = doc.fair_furnishings.filter(([kind]) => kind === 'lantern');
  const batch = furnishFair(lamps, ground, null, detail, '1893').meshes
    .filter(m => m.name === 'context:fair:furnishing:lantern');
  assert.equal(batch.reduce((count, m) => count + m.count, 0), lamps.length);
  for (const mesh of batch) {
    const pos = mesh.geometry.attributes.position;
    assert.ok(pos.array.every(Number.isFinite));
    mesh.geometry.computeBoundingBox();
    assert.equal(mesh.geometry.boundingBox.max.y, 1);
    assert.ok(pos.count / 3 <= (detail === 'full' ? 330 : 140));
  }
  console.log(detail, positions.size, 'supply poles,', triangles, 'triangles,', lamps.length,
    'walk lamps in', batch.length, 'batches,', batch[0].geometry.attributes.position.count / 3, 'triangles each');
}
