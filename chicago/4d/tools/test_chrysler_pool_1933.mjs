#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// The fountain pool north of Chrysler's showroom (T-4634): its plan, water, jets and seats.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const {poolAxis,poolJets}=await import('../renderers/web/js/chrysler-pool-1933.js');
const doc=JSON.parse(await readFile(new URL('../data/context/1933.json',import.meta.url)));
const pool=doc.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='chrysler_pool_1933');
assert.ok(pool,'the pool is in the scene data');
assert.ok(pool.source_ids.includes('elmhurst_century_progress_prints_1933'));

const ring=pool.parts[0].pts, {e,n,u,l}=poolAxis;
const local=([x,y])=>[(x-e)*u[0]+(y-n)*u[1],(x-e)*l[0]+(y-n)*l[1]];
const plan=ring.map(local);
const across=at=>plan.flatMap(([a,b],i)=>{
  const [c,d]=plan[(i+1)%plan.length];
  return (a>at)!==(c>at) ? [b+(at-a)*(d-b)/(c-a)] : [];
}).sort((a,b)=>a-b);
// The coping steps out round each jet and lies evenly about the building's axis.
for (const jet of poolJets) {
  const [left,right]=across(jet);
  assert.ok(Math.abs(left+right)<.05 && Math.abs(right-left-10)<.1,'wide place at the jet '+jet);
}
for (let i=1;i<poolJets.length;i++) {
  const [left,right]=across((poolJets[i-1]+poolJets[i])/2);
  assert.ok(Math.abs(right-left-7.2)<.1,'narrow place between jets');
}

const base=4;
for (const tier of ['light','full']) {
  const layer=await createFairDistricts([{year:'1933',buildings:[pool]}],()=>base,null,tier);
  const waters=layer.services.flatMap(s=>s.meshes).filter(m=>m.name==='context:fair:chrysler-pool:water');
  assert.equal(waters.length,1,tier+' water is one mesh');
  const [water]=waters, {position,aJet}=water.geometry.attributes;
  const [x0,x1,z0,z1]=[ring.map(p=>p[0]),ring.map(p=>-p[1])].flatMap(v=>[Math.min(...v),Math.max(...v)]);
  let high=0, sheet=0;
  for (let i=0;i<position.count;i++) {
    const x=position.getX(i), y=position.getY(i)-base, z=position.getZ(i);
    assert.ok([x,y,z].every(Number.isFinite));
    assert.ok(x>=x0 && x<=x1 && z>=z0 && z<=z1,tier+' water stays inside the coping');
    if (aJet.getX(i)<.5) { sheet++; assert.ok(y>.1 && y<.36,tier+' the surface lies below the coping'); }
    else high=Math.max(high,y);
  }
  assert.ok(sheet>0 && high>3 && high<5,tier+' jets stand '+high);
  let count=position.count/3;
  for (const {piece} of layer.pieces) {
    const p=piece.geometry.attributes.position;
    assert.ok(p.array.every(Number.isFinite));
    count+=p.count/3;
  }
  assert.ok(count<(tier==='light' ? 1900 : 3000),tier+' triangles '+count);
  console.log(`${tier} ${count} triangles, four jets to ${high.toFixed(2)} m, stepped coping on the Chrysler axis`);
}
