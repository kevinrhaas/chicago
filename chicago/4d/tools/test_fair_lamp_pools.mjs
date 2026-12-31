// SPDX-License-Identifier: GPL-3.0-or-later
// T-4804. Keep the walk posts' ground light independent of glare and of
// lights hung by the buildings or on the bridges.
import assert from 'node:assert/strict';
import {register} from 'node:module';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);
const js='../renderers/web/js/';
const {createFairIllumination1893}=await import(js+'fair-lighting-1893.js');
const {fairLampGlow}=await import(js+'fair-lighting-1933.js');
const {lampRow}=await import(js+'night-lamps-1933.js');
const {gradeAt,publishDaylight}=await import(js+'time-of-day.js');
const ground=()=>4;
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-5,`${x} vs ${y}`);
const rows=[['lantern',40,-30,6.15],['globe',52,-34,3],['standard',70,-40,5.6]];
lampRow('test')(79,-41,{y:8,halo:.5,pool:2});
for(const detail of ['full','light']){
  const arc=createFairIllumination1893({doc:{fair_furnishings:rows},ground,detail,bridgeLamps:[[32,-28,10]]});
  const a=arc.meshes.find(m=>m.name==='context:fair:arc-posts');
  const b=fairLampGlow(rows,ground,detail,null);
  for(const m of [a,b]){
    assert.equal(m.count,3);
    assert.equal(m.geometry.index.count,12,'two quads per light');
    const {vertexShader:v,fragmentShader:f}=m.material;
    assert.match(v,/instanceMatrix\[0\]\.x \/ max\(\.1, instanceMatrix\[1\]\.y\)/);
    assert.match(f,/float d2 = radiusSquared \* vFairPoolScale/);
    assert.match(f,/inversesqrt\(1\. \+ d2\)/);
    assert.match(f,/shade \* shade \* shade/);
    assert.match(f,/:\s*fairPostLight\(r\)/,'shape the footprint only');
  }
  const ai=a.instanceMatrix.array, bi=b.instanceMatrix.array;
  // The columns are radius, height and glare size, all in metres.
  near(ai[0],6.15*2.1);near(ai[5],6.15*.865);near(ai[10],.9);
  near(ai[32],.0001); // no bridge deck pool
  near(bi[16],5.6*1.08);near(bi[21],5.6*.901-.012);near(bi[26],5.6*.34);
  near(bi[32],2);near(bi[37],4); // separately hung lamp
  assert.equal(b.material.uniforms.uPostCount.value,2);
  assert.match(b.material.vertexShader,/gl_InstanceID<uPostCount \? fairPoolScale\(\) : 0\./);
  for(const elevationDeg of [22,-15,22]){
    arc.update(1,elevationDeg,'21:30','1893-07-15');
    publishDaylight({grade:gradeAt(elevationDeg),elevationDeg});
    assert.equal(a.visible,elevationDeg<0);
    assert.equal(b.visible,elevationDeg<0);
  }
  for(const m of [...arc.meshes,b]){m.geometry.dispose();m.material.dispose();m.dispose?.();}
}
console.log('PASS both tiers of arc and incandescent post light, daylight and detached lamps');
