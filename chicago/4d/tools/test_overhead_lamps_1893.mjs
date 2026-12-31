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
  assert.equal(batch.length, detail === 'full' ? 6 : 3, 'a near and a far model for each paint on Full');
  for (const mesh of batch) {
    const pos = mesh.geometry.attributes.position;
    assert.ok(pos.array.every(Number.isFinite));
    mesh.geometry.computeBoundingBox();
    assert.equal(mesh.geometry.boundingBox.max.y, 1);
    // T-4576: on Full each batch is two models under one name: the posts within walking range
    // turned on twelve sides (532 triangles, drawn first), the rest the seven-sided 327 as before.
    const near = detail === 'full' && mesh.count > 0;
    assert.ok(pos.count / 3 <= (near ? 540 : detail === 'full' ? 330 : 140));
  }
  // T-4576: the same swap for the balustrades. A run within walking range drops its square
  // stand-ins for fifteen turned balusters, each scaled evenly (round in a run of any length);
  // beyond it the run is the model it was. Light keeps the one model.
  const runs = doc.fair_furnishings.filter(([kind]) => kind === 'balustrade');
  const fair = furnishFair(runs, ground, null, detail, '1893');
  const rails = fair.meshes.filter(m => m.name === 'context:fair:furnishing:balustrade');
  assert.equal(rails.length, detail === 'full' ? 3 : 1);
  if (detail === 'full') {
    const [near, far, turned] = rails, [, e, n] = runs[0], tris = m => m.geometry.attributes.position.count / 3;
    assert.deepEqual([tris(near), tris(far), tris(turned)], [40, 340, 128]);
    fair.update(0, { position: { x: e, z: -n } });
    assert.ok(near.count > 0 && near.count < 20 && far.count > 0, 'only the runs at hand are turned');
    assert.ok(near.count + far.count <= runs.length, 'a run is drawn once, near or far');
    assert.equal(turned.count, near.count * 15);
    const at = new THREE.Matrix4();
    turned.getMatrixAt(0, at);
    const scale = new THREE.Vector3().setFromMatrixScale(at);
    assert.ok(Math.abs(scale.x - scale.z) < 1e-5 && Math.abs(scale.x - scale.y) < 1e-5 && scale.y > 1, 'a baluster is scaled evenly');
    fair.update(0, { position: { x: e + 60, z: -n + 5000 } });
    assert.deepEqual([near.count, far.count, turned.count], [0, 0, 0], 'out of reach');
  }
  console.log(detail, positions.size, 'supply poles,', triangles, 'triangles,', lamps.length,
    'walk lamps in', batch.length, 'batches,', batch[0].geometry.attributes.position.count / 3, 'triangles each');
}
