#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4868. Read the shipped facets, including reordered and quantized corners.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
register('./horse_support_vendor_loader.mjs', import.meta.url);
const THREE = await import('three');
const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
const { stockadeCoordinates } = await import('../renderers/web/js/wall-relief.js');
const { dequantizeGeometry } = await import('../renderers/web/js/terrain.js');
const { compactPlan, compactGeometry, packScalars, unpackScalar } =
  await import('../renderers/web/js/compact-attributes.js');

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const read = path => readFileSync(new URL('../' + path, import.meta.url));
for (const id of ['1812/kinzie_garden_1812', '1812/first_fort_dearborn_pickets_outer', '1835/fort_dearborn_palisade']) {
  const record = JSON.parse(read('data/sidecars/' + id + '.json'));
  const bytes = read('assets/web/' + record.asset.split('/').at(-1));
  const { scene } = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
  scene.updateMatrixWorld();
  let sides = 0, tips = 0;
  scene.traverse(mesh => {
    if (mesh.material?.name !== 'log') return;
    const g = dequantizeGeometry(mesh.geometry.clone()).applyMatrix4(mesh.matrixWorld);
    const { position, normal } = g.attributes;
    const grain = new Float32Array(position.count).fill(-1);
    // Distinct nonzero coordinates catch a clear or overwrite of unrelated UVs.
    const uv = new THREE.BufferAttribute(new Float32Array(position.count * 2).fill(0.75), 2);
    g.setAttribute('uv', uv);
    const before = g.clone();
    for (const [sidecar, role] of [[record, 'gate'], [record, 'deck'], [{ ...record, scene: '1904' }, 'log'],
      [{ ...record, archetype: 'log_dwelling' }, 'log'],
      [{ ...record, attributes: { wall_kind: { value: 'worm_fence' } } }, 'log']]) {
      stockadeCoordinates(g, sidecar, role, grain);
      assert.deepEqual(uv.array, before.attributes.uv.array);
      assert.ok(grain.every(x => x === -1));
    }
    stockadeCoordinates(g, record, 'log', grain);
    assert.deepEqual(g.index.array, before.index.array);
    assert.deepEqual(Object.keys(g.attributes), Object.keys(before.attributes));
    for (const [key, attr] of Object.entries(g.attributes)) {
      if (key !== 'uv') assert.deepEqual(attr.array, before.attributes[key].array);
    }
    g.setAttribute('_grain', new THREE.BufferAttribute(grain, 1));
    packScalars(g, 190);
    compactGeometry(g, compactPlan([g]));
    const edge = g.attributes.uv;
    assert.ok(edge.normalized && edge.array instanceof Uint16Array);
    for (let i = 0; i < position.count; ++i) {
      const code = unpackScalar(g.attributes._chiScalars, '_grain', i);
      if (Math.abs(normal.getY(i)) > 0.01) {
        assert.equal(code, -1);
        assert.ok(Math.abs(edge.getX(i) - 0.75) < 0.00002 && Math.abs(edge.getY(i) - 0.75) < 0.00002);
        tips++;
      } else {
        assert.equal(code, -1.01);
        assert.equal(Math.min(edge.getX(i), edge.getY(i)), 0);
        sides++;
      }
    }
    // Distances to opposite edges sum to the same width on all three
    // vertices, so the shared diagonal cannot show up as a join.
    const width = j => edge.getX(j) + edge.getY(j);
    for (let i = 0; i < g.index.count; i += 3) {
      const a = g.index.array[i], b = g.index.array[i + 1], c = g.index.array[i + 2];
      if (Math.abs(normal.getY(a)) > 0.01) continue;
      assert.ok(width(a) > 0.014 && width(a) < 0.321);
      assert.equal(width(a), width(b));
      assert.equal(width(a), width(c));
      assert.ok(Math.max(edge.getX(a), edge.getX(b), edge.getX(c)) > 0);
      assert.ok(Math.max(edge.getY(a), edge.getY(b), edge.getY(c)) > 0);
    }
  });
  assert.ok(sides > 1000 && tips > 1000, id);
  console.log(id, sides, 'upright vertices packed,', tips, 'head vertices unchanged');
}
