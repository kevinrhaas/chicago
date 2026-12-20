#!/usr/bin/env node
// T-4380. Test the rendered shapes on the existing 1871 planting footprints.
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
const wabash = doc.lots.find(r => r[0] === 'context1871_wabash_0209_022'); // 089 until the 1871 leftovers (T-4192..T-4196) re-laid its household: a plank walk, no beds
assert.ok(wabash);
const m = new T.Matrix4(), v = new T.Vector3();
for (const [detail,reach] of Object.entries(REACH)) {
  // Keep a real pair of beds, and exercise all four shrub variants and a hedge.
  const row = [...wabash];
  row[8] = [8, -46, 150, 46, 150];
  row[9] = [0,1,2,3].flatMap(i => [16, i*20-30, 91, 0, i]);
  const layer = await createLots1871({doc:{lots:[row]}, detail, season:'summer'});
  const get = name => layer.group.getObjectByName('lots-' + name);
  const bed = get('ground-bed'), blooms = get('plant-flowers'), shrub = get('plant-shrub');
  const hedge = get('hedge-near');
  const show = (distance=0) => layer.update(0,{position:{x:row[1]+distance,z:-row[2]}});
  show();
  assert.equal(bed.count,2);
  assert.equal(blooms.count,18);
  assert.equal(shrub.count,4);
  assert.equal(hedge.count,1);
  assert.equal(shrub.geometry.index.count/3,6);
  assert.ok(layer.stats.drawCalls<=5);
  const heights = new Set();
  for(let i=0;i<4;i++){
    shrub.getMatrixAt(i,m);
    heights.add(m.elements[5]);
    assert.equal(shrub.userData.rep.getX(i),i%2?-.5:.5);
  }
  assert.equal(heights.size,4);
  const forms = shrub.instanceMatrix.array.slice(0,64);
  for(let i=0;i<bed.count;i++){
    const worldToBed = new T.Matrix4();
    bed.getMatrixAt(i,worldToBed);
    worldToBed.invert();
    for(let j=0;j<9;j++){
      blooms.getMatrixAt(i*9+j,m);
      assert.ok(j<6?m.elements[5]<=.501:m.elements[5]>=.549);
      const p = blooms.geometry.attributes.position;
      for(let k=0;k<p.count;k++){
        v.fromBufferAttribute(p,k).applyMatrix4(m).applyMatrix4(worldToBed);
        assert.ok(Math.hypot(v.x,v.z)<.49,'clump inside the oval edge');
        if(p.getY(k)===0)assert.ok(Math.abs(v.y)<.0001,'fixed foot on the soil');
      }
    }
  }
  const leaves=shrub.material.map, green=hedge.material.map;
  layer.setSeason('winter');show();
  assert.notEqual(shrub.material.map,leaves);
  assert.notEqual(hedge.material.map,green);
  assert.equal(blooms.count,0);
  assert.equal(bed.count,2);
  show(reach.plants+15);
  assert.equal(shrub.count,4);
  assert.equal(get('far').count,0,'no green winter boxes');
  assert.deepEqual(shrub.instanceMatrix.array.slice(0,64),forms);
  for(const season of ['spring','fall','summer']){
    layer.setSeason(season);show();
    assert.equal(blooms.count,18);
    assert.deepEqual(shrub.instanceMatrix.array.slice(0,64),forms);
  }
  assert.equal(shrub.material.map,leaves);
  assert.equal(hedge.material.map,green);
  layer.setFire({minute:30,catchMinute:()=>0});show();
  assert.equal(shrub.count+hedge.count+blooms.count,0);
  assert.equal(bed.count,2);
  layer.setFire(null);show();
  assert.equal(shrub.count,4);
  show(reach.far+50);
  assert.equal(layer.stats.drawCalls,0);
}
console.log('1871 plantings pass on Full, Balanced and Light, including winter, distance and fire.');
