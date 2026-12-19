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
 // T-4414: the trains run. Every wheelset stands on a running rail of the circuit.
 const run=result.electric.run;
 const wheelsets=result.meshes.find(m=>m.name.endsWith('intramural-wheels'));
 assert.equal(result.meshes.find(m=>m.name.endsWith('intramural-train')).count,run.line.trains.length);
 let wheels=0;
 const m=new THREE.Matrix4(), p=new THREE.Vector3();
 for(let i=0;i<wheelsets.count;i++){
   wheelsets.getMatrixAt(i,m); p.setFromMatrixPosition(m);
   let best=Infinity;
   for(let u=0;u<run.track.length;u+=.25){
     const q=run.track.at(u); const d=Math.hypot(q.e-p.x,q.n+p.z);
     if(d<best)best=d;
   }
   assert.ok(best<.3,'wheelset off the track '+best);
   wheels++;
 }
 for(const m of result.meshes)assert.ok(m.geometry.attributes.position.array.every(Number.isFinite));
 console.log(detail,mileage.toFixed(1),'m,',bents.length,'line bents',stops.length,'station pairs',wheels,'wheelsets on the rails');
}
