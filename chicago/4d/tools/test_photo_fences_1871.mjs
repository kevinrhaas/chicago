#!/usr/bin/env node
// T-4388. Both ends of the gate stay outside the walked gap on the lot file’s own axes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`), import.meta.url);
const ctx = new Proxy({}, { get: () => () => ctx });
globalThis.document = {createElement: () => ({getContext: () => ctx})};
const T = await import('three');
const {createLots1871, REACH} = await import('../renderers/web/js/lots-1871.js');
const doc = JSON.parse(await readFile(new URL('../data/lots/1871.json', import.meta.url)));
// The picket lot moved from 0184_017_s_01 when T-4195's Clarke/Bellinger regen gave that lot a household and a board fence (2026-12-18).
const picket = 'context1871_core_0184_032_s_05', iron = 'context1871_core_0240_008_n_03';

// Isolate the paired front runs and walk from other objects in the same batch.
function entry(id) {
  const lot = doc.lots.find(row => row[0] === id);
  return [...lot.slice(0, 8), lot[8].slice(0, 10), [], lot[10].slice(0, 5)];
}
async function scene(lot, detail = 'full') {
  const layer = await createLots1871({ doc: { lots: [lot] }, detail });
  const show = (distance = 0) => layer.update(0, { position: { x: lot[1] + distance, z: -lot[2] } });
  show();
  return { layer, show, get: name => layer.group.getObjectByName('lots-' + name) };
}
function bounds(mesh, lot) {
  const rad = lot[3] * Math.PI / 180, c = Math.cos(rad), s = Math.sin(rad);
  const v = new T.Vector3(), m = new T.Matrix4(), pos = mesh.geometry.attributes.position;
  const result = [];
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, m);
    const box = new T.Box2();
    for (let j = 0; j < pos.count; j++) {
      v.fromBufferAttribute(pos, j).applyMatrix4(m);
      const e = v.x - lot[1], n = -v.z - lot[2];
      box.expandByPoint(new T.Vector2(c * e - s * n, s * e + c * n));
    }
    result.push(box);
  }
  return result;
}
const close = (a, b) => assert.ok(Math.abs(a - b) < .001, `${a} differs from ${b}`);

for (const [detail, reach] of Object.entries(REACH)) {
  test(detail + ' retains each gate opening, paths, distance handoff and fire response', async () => {
    for (const id of [picket, iron]) {
      const lot = entry(id), wood = id === picket, runs = lot[8], ground = lot[10];
      const { layer, show, get } = await scene(lot, detail);
      const fence = get(wood ? 'fence-picket' : 'fence-iron'), posts = get('far');
      const path = get(wood ? 'ground-plank' : 'ground-flag');
      assert.equal(layer.stats.drawCalls, 3);
      assert.ok(layer.stats.triangles <= (detail === 'light' ? 120 : 170));
      assert.equal(fence.count, 3, 'two runs and an inward-facing leaf');
      const pieces = bounds(fence, lot);
      for (const piece of [...pieces, ...bounds(posts, lot)]) {
        assert.ok(piece.max.x <= runs[3] / 10 + .001 || piece.min.x >= runs[6] / 10 - .001, 'clear gate');
        assert.ok(piece.max.y <= runs[2] / 10 + .151, 'behind public walk');
      }
      const [leaf] = pieces.filter(b => b.max.y - b.min.y > 1);
      close(leaf.max.y - leaf.min.y, (runs[6] - runs[3]) / 10);
      const [walk] = bounds(path, lot);
      close((walk.min.x + walk.max.x) / 2, ground[1] / 10);
      close(walk.max.x - walk.min.x, ground[3] / 10);
      close(walk.max.y - walk.min.y, ground[4] / 10);
      const rows = path.userData.rep.getY(0) * (wood ? 8 : 2);
      close(rows, Math.round(rows));
      show(reach.near + 35);
      assert.equal(fence.count, 2, 'far runs only');
      assert.equal(posts.count, wood ? 0 : 2, 'only permanent coping at distance');
      show();
      assert.equal(fence.count, 3);
      const clean = fence.instanceColor.getX(0);
      const fire = { minute: 3, catchMinute: () => 0 };
      layer.setFire(fire); show();
      assert.ok(fence.instanceColor.getX(0) < clean);
      fire.minute = 30; show();
      assert.equal(fence.count, wood ? 0 : 3);
      assert.equal(path.count, wood ? 0 : 1);
      if (wood) assert.equal(posts.count, 0);
    }
  });
}

test('the house detail ring keeps its own fence and shallow yards have no projecting leaf', async () => {
  const ring = entry(picket);
  ring[7] = 130;
  const { layer, show, get } = await scene(ring);
  assert.equal(get('fence-picket').count, 0);
  assert.equal(get('far').count, 0);
  layer.setDetail('light'); show();
  assert.equal(get('fence-picket').count, 3);
  const lot = entry(picket);
  lot[10] = [2, 0, 178, 10, 40];
  const shallow = await scene(lot);
  assert.equal(shallow.get('fence-picket').count, 2);
  assert.ok(shallow.get('far').count > 0);
  lot[10] = [];
  const clipped = await scene(lot);
  assert.equal(clipped.get('far').count, 0, 'no gateposts at a clipped run');
});

test('a wide gate has two leaves and both turn into the yard', async () => {
  const lot = entry(iron);
  lot[8][3] = -10;
  lot[8][6] = 10;
  const { get } = await scene(lot);
  const leaves = bounds(get('fence-iron'), lot).filter(b => b.max.y - b.min.y > .5);
  assert.equal(leaves.length, 2);
  for (const box of leaves) {
    close(box.max.y - box.min.y, 1);
    assert.ok(box.max.y < lot[8][2] / 10);
    assert.ok(box.max.x <= -1 || box.min.x >= 1);
  }
  lot[9] = [18, 11, lot[8][2] - 3, 0, 0];
  const tied = await scene(lot);
  assert.equal(tied.get('fence-iron').count, 2, 'no leaf through a hitching post');
});
