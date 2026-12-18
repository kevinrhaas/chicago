#!/usr/bin/env node
// T-4400. The South Side lot fabric: data sanity and both detail tiers.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';

const root=new URL('../',import.meta.url);
const web=new URL('renderers/web/',root).href;
const three=web+'vendor/three-0.185.1/three.module.js';
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three') return {url:'${three}',shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const {southFabric}=await import(web+'js/south-fabric-1933.js');
const doc=JSON.parse(readFileSync(new URL('data/context/1933.json',root)));
const fabric=doc.south_fabric;
const kit=doc.background_massing.masses.filter(m=>m.kit);
assert.ok(kit.length>1500 && fabric.alleys.length>80 && fabric.walk_rows.length>20);
assert.ok(kit.filter(m=>m.style===2).length>120,'shops on the main streets');
for (const m of kit) {
  assert.ok([0,1,2].includes(m.style) && m.height_m>3 && m.height_m<18, 'kit size '+m.e+','+m.n);
  if (m.roof) assert.ok(m.roof==='gable' && m.rise_m>0 && m.rise_m<8);
}
// No lot building on a landmark reservation.
const sites=JSON.parse(readFileSync(new URL('data/traces/century_progress_1933/south_landmark_sites.json',root))).sites;
for (const s of sites) for (const m of kit)
  assert.ok(Math.hypot(m.e-s.e,m.n-s.n)>Math.min(s.w,s.d)/2, 'on '+s.id);
const ground=()=>1;
for (const detail of ['full','light']) {
  const {pieces}=southFabric(doc,ground,null,detail);
  let tris=0;
  for (const {mesh,record} of pieces) {
    assert.equal(record.confidence,'reconstructed');
    const pos=mesh.geometry.attributes.position;
    assert.ok(pos.array.every(Number.isFinite));
    tris+=(mesh.geometry.index?.count ?? pos.count)/3*(mesh.isInstancedMesh?mesh.count:1);
    if (mesh.isInstancedMesh) assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
  }
  if (detail==='light') assert.ok(!pieces.some(p=>/porch|fences/.test(p.mesh.name)));
  console.log(detail,pieces.length,'draws',Math.round(tris),'triangles',kit.length,'lot buildings',fabric.alleys.length,'alleys');
}
