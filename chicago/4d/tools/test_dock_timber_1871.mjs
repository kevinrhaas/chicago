#!/usr/bin/env node
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`), import.meta.url);
const ctx = new Proxy({}, { get: (_, k) => (k === 'createImageData' || k === 'getImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => ctx) });
globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
// T-4790. The upper course spans the width of a board pile, but the
// length of a cordwood rick. Verify this on rotated stock at each tier.
const { buildDockHeaps } = await import('../renderers/web/js/dock-heaps-1871.js');
const { HEAP } = await import('../renderers/web/js/heap-surfaces-1871.js');
const { ShaderLib } = await import('three');
const real = JSON.parse(readFileSync(new URL('../data/landmarks/1871.json', import.meta.url)));

for (const detail of ['full','balanced','light']) {
  for (const kind of ['lumber','cordwood']) {
    const along = [0.8,0.6], across = [-0.6,0.8];
    const pts = [[-6,-3],[6,-3],[6,3],[-6,3]].map(([x,y]) =>
      [x*along[0] + y*across[0], x*along[1] + y*across[1]]);
    const doc = { scene: '1871', grounds: [{id:'test_heaps',polys:[{kind,pts}]}] };
    const built = buildDockHeaps({doc,detail,groundH:()=>3});
    const axis = kind === 'lumber' ? across : along;
    let pairs = 0;
    for (const m of built.meshes) {
      const {aHeap,position} = m.geometry.attributes;
      assert.equal(aHeap.itemSize,2);
      const index = m.geometry.getIndex();
      for (let t=0;t<index.count;t+=3) {
        const i = index.getX(t);
        if (aHeap.getX(i) !== (kind==='lumber' ? HEAP.lumberTop : HEAP.cordTop)) continue;
        for (let h=0;h<3;h++) {
          const j = index.getX(t+h), k = index.getX(t+(h+1)%3);
          const dc = aHeap.getY(j)-aHeap.getY(k);
          const dx = position.getX(j)-position.getX(k), dn = position.getZ(k)-position.getZ(j);
          const width = dx*axis[0]+dn*axis[1];
          assert(Number.isInteger(aHeap.getY(j)) && aHeap.getY(j)>=1);
          if (!dc) assert(Math.abs(width) < .0001);
          else {
            const pitch = width/dc;
            assert(Math.abs(pitch-(kind==='lumber' ? .21 : .165)) < .025);
            pairs++;
          }
        }
      }
    }
    assert(pairs>0);
    built.dispose();
  }
  const city = buildDockHeaps({doc:real,detail,groundH:()=>3});
  let tops = 0;
  for (const mesh of city.meshes) {
    if (mesh.isLOD) continue;
    const attrs = mesh.geometry.attributes;
    for (let i=0;i<attrs.aHeap.count;i++) {
      const k = attrs.aHeap.getX(i), value = attrs.aHeap.getY(i);
      if (k===HEAP.lumberTop || k===HEAP.cordTop) {
        assert(Number.isInteger(value) && value>=1);
        tops++;
      } else if (k!==HEAP.coal && k!==HEAP.spill) assert.equal(value,0);
    }
  }
  assert(tops>0);
  const shader = {...ShaderLib.standard,uniforms:{}};
  city.meshes.find(m=>m.isMesh).material.onBeforeCompile(shader);
  assert(shader.fragmentShader.includes('fwidth(vHeap.y)'));
  assert.equal(shader.fragmentShader.includes('dFdx(heapH)'),detail!=='light');
  console.log(detail,tops,'timber top vertices on',city.census.heaps,'dock piles');
  city.dispose();
}
