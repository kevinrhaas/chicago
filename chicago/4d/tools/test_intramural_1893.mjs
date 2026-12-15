#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Survey the July 1893 electric line independently of the South Side L.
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
const THREE = await import('three');
const { fairRail }=await import('../renderers/web/js/fair-rail-1893.js');
const { route,loops }=await import('../renderers/web/js/intramural-line-1893.js');
const doc=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url)));
const main=route(doc.intramural),[north,south]=loops(main,doc.intramural);
for(const [s,loop] of [[0,north],[main.length,south]]){
 const p=main.at(s);
 for(const [t,d] of [[0,-1.83],[loop.length,1.83]]){
  const q=loop.at(t);
  assert.ok(Math.hypot(q.e-p.e-p.z*d,q.n-p.n-p.x*d,q.y-p.y)<.001);
  assert.ok(Math.abs(p.x*q.x+p.z*q.z)>.999);
 }
}
const mileage=main.length+(north.length+south.length)/2;
assert.ok(Math.abs(mileage-3.11*1609.344)<100,'match the president’s mileage within the plan uncertainty');
const field=await loadHeightfield('e1893_jackson_park');
for(const detail of ['light','full']){
 const result=fairRail(doc,(e,n)=>field.sample(e,n),detail,null);
 const {lines,stops,bents}=result.electric;
 assert.equal(lines.length,3);
 const trains=result.meshes.filter(m=>m.name.includes('intramural-train'));
 assert.equal(trains.length,4);
 const centers=[1900,560,310,4060];
 let wheels=0;
 for(const [j,train] of trains.entries()){
   const s=centers[j], side=j%2?-1:1;
   const trainPos=train.geometry.getAttribute('position');
   assert.equal(train.geometry,trains[0].geometry);
   train.updateMatrixWorld();
   let tires=0;
   for(let i=0;i<trainPos.count;i++){
     const v=new THREE.Vector3().fromBufferAttribute(trainPos,i);
     if(Math.abs(v.y)>.00002||Math.abs(v.x)>.83||Math.abs(v.x)<.67)continue;
     const panel=main.at(s+side*v.z);
     v.applyMatrix4(train.matrixWorld);
     const x=(v.x-panel.e)*panel.z-(v.z+panel.n)*panel.x;
     assert.ok(Math.abs(Math.abs(x-1.83*side)-.75)<.09);
     const datum=field.sample(main.at(1900).e,main.at(1900).n);
     assert.ok(Math.abs(v.y-datum-panel.y)<.01);
     tires++;
   }
   assert.ok(tires>=32);
   wheels+=tires;
 }
 for(const m of result.meshes)assert.ok(m.geometry.attributes.position.array.every(Number.isFinite));
 console.log(detail,mileage.toFixed(1),'m,',bents.length,'line bents',stops.length,'station pairs',wheels,'wheel vertices');
}
