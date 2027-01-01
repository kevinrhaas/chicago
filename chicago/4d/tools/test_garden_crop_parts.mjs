#!/usr/bin/env node
// T-4896. Exercise the field's tube indices and the actual crop batches through
// two approaches. A triangle count alone can include faces collapsed to a point.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { growTemplate, createGardens, VARIANTS_OF } = await import('../renderers/web/js/gardens.js');

for (const season of ['july', 'summer', 'fall']) for (const v of [0, 1]) {
  for (const lod of ['near', 'mid']) {
    const { solid, leaves } = growTemplate('corn_stand', v, lod, 1, season);
    const { position, aGardenWind } = solid.attributes;
    const used = new Set(solid.index.array);
    const hills = new Set();
    for (let i = 0; i < position.count; i++) {
      if (!aGardenWind.getX(i)) continue;
      assert.ok(used.has(i), `${season} ${lod} v${v} unreferenced stalk vertex ${i}`);
      if (position.getY(i) > 1) hills.add([Math.sign(position.getX(i)), Math.sign(position.getZ(i))].join());
    }
    assert.equal(hills.size, 4, 'stalks must rise from all four hills');
    for (let i = 0; i < solid.index.count; i += 3) {
      const [a, b, c] = solid.index.array.subarray(i, i + 3);
      assert.ok(a !== b && b !== c && a !== c, 'repeated vertex in a stand face');
    }
    solid.dispose();
    leaves?.dispose();
  }
}

// Only the paint is stubbed. The beds, instances, transforms and visibility are Three's.
globalThis.OffscreenCanvas = class {
  constructor(w, h) { this.width = w; this.height = h; }
  getContext() {
    const noop = () => {};
    return new Proxy({
      getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      createLinearGradient: () => ({ addColorStop: noop }),
      createRadialGradient: () => ({ addColorStop: noop }),
    }, { get: (obj, k) => obj[k] ?? noop });
  }
};

for (const [sceneId, id, kind] of [
  ['1812', 'forks_company_cornfield_1812', 'corn_stand'],
  ['1835', 'blk_school_section_tier_81_lot1', 'onion'],
]) {
  const doc = JSON.parse(fs.readFileSync(new URL(`../data/gardens/${sceneId}.json`, import.meta.url)));
  const garden = doc.gardens.find(g => g.id === id);
  const row = garden.plants[kind][0];
  const [e, n, , , variant] = row;
  // Isolate one real planting, preserving its frame, soil, date and distance rules.
  doc.gardens = [{ ...garden, plants: { [kind]: [row] } }];
  const original = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, json: async () => doc });
  for (const lowSpec of [false, true]) {
    const layer = await createGardens({ dataBase: new URL('../data/', import.meta.url), sceneId,
      terrain: { surfaceHeight: x => 0.05 * (x - e) }, detail: lowSpec ? 'light' : 'full', lowSpec });
    const camera = new THREE.PerspectiveCamera(45, 1, 0.01, 1000);
    const move = d => {
      camera.position.set(e + d, 1, -n);
      camera.lookAt(e, 0.12, -n);
      layer.settle(camera);
    };
    move(1);
    const solid = layer.group.getObjectByName('garden-crops:solid');
    const leaves = layer.group.getObjectByName('garden-crops:leaves');
    assert.equal(solid.instanceCount, 1, `${sceneId} must reserve a solid despite a leaf-only far model`);
    const matrix = new THREE.Matrix4();
    solid.getMatrixAt(0, matrix);
    assert.ok(Math.abs(matrix.elements[12] - e) < 0.001 && Math.abs(matrix.elements[14] + n) < 0.001);
    if (kind === 'onion') {
      const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
      for (const x of [-0.43, 0, 0.43]) {
        const root = new THREE.Vector3(x, 0, 0).applyMatrix4(matrix);
        ray.ray.origin.set(root.x, 1, root.z);
        const [hit] = ray.intersectObject(layer.group.getObjectByName('garden-beds:merged'));
        const depth = hit.point.y - root.y;
        assert.ok(depth > 0.015 && depth < 0.05, `onion must break the soil surface (depth ${depth} m)`);
      }
      assert.deepEqual(leaves.getMatrixAt(0, new THREE.Matrix4()).elements, matrix.elements);
    }
    const mid = kind === 'onion' ? 25 : 10;
    for (const [d, level] of [[1, 'near'], [mid, 'mid'], [80, 'far'], [900, 'none'], [80, 'far'], [mid, 'mid'], [1, 'near']]) {
      move(d);
      assert.equal(solid.getVisibleAt(0), level === 'near' || level === 'mid');
      assert.equal(leaves.getVisibleAt(0), level !== 'none');
      const lod = lowSpec && level === 'near' ? 'mid' : level;
      const want = lod === 'none' ? null : growTemplate(kind, lowSpec ? 0 : variant % (VARIANTS_OF[kind] ?? 3),
        lod, 1, doc.summer_stage);
      for (const [batch, part] of [[solid, 'solid'], [leaves, 'leaves']]) {
        const count = batch.getVisibleAt(0) ? batch.getGeometryRangeAt(batch.getGeometryIdAt(0)).count : 0;
        assert.equal(count, want?.[part]?.index.count ?? 0, `${sceneId} ${part} at ${d}m`);
        want?.[part]?.dispose();
      }
    }
    layer.setSeason('winter');
    assert.equal(layer.stats.plants, 0);
    layer.setSeason('summer');
    assert.ok(layer.group.getObjectByName('garden-crops:solid').getVisibleAt(0));
    layer.dispose();
  }
  globalThis.fetch = original;
}
console.log('Garden crop parts passed for 1812 and 1835, desktop and phone.');
