#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Plate 107. A customer approaching from the court can see into one
// serving recess without stepping through the counter or closing the gate.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { createFairDistricts } = await import('../renderers/web/js/fair-districts.js');
const { createWalker } = await import('../renderers/web/js/walker.js');
const doc=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url),'utf8'));
const site=doc.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='midway_7');
const terrain={walkHeight:()=>1.718,surfaceHeight:()=>1.718,isWater:()=>false};
const move={forward:1,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};
for(const detail of ['full','light']){
  const layer=await createFairDistricts([{year:'1893',buildings:[site]}],
    terrain.surfaceHeight,null,detail);
  const [{piece,pick}]=layer.pieces;
  function sight(x,h,min,max){
    const start=new THREE.Vector3(x,1.718+h,11147);
    const [hit]=new THREE.Raycaster(start,new THREE.Vector3(0,0,-1)).intersectObject(piece);
    assert.ok(hit && hit.distance>min && hit.distance<max,
      'first surface at '+[x,h]+' is '+hit?.distance);
    assert.equal(pick(hit.faceIndex).id,site.id);
  }
  for(const x of [3027.94,3028.33,3028.6]){
    sight(x,.51,4,4.11); // folded-down panel
    sight(x,.93,3.97,4); // lip
    sight(x,1.56,5.44,5.49); // open to the back of the recess
    sight(x,2.74,3.68,3.73); // price valance
  }
  sight(3029.34,1.49,4.1,4.16); // separate bilingual bill
  const walker=createWalker({camera:new THREE.PerspectiveCamera(),terrain});
  walker.setContextFootprints(()=>site.parts.map(p=>({pts:p.pts,top:p.height_m+1.718,id:site.id})));
  for(const e of [3023.61,3028.33]){
    walker.teleport({local_e:e,local_n:-11147.1,yaw_deg:0});
    for(let i=0;i<90;i++) walker.update(.04,move);
    const {n}=walker.state;
    if(e<3024) assert.ok(n>-11139,'gate closed at '+n);
    else assert.ok(n<-11142.82 && n>-11145.6,'counter approach ends at '+n);
  }
  piece.geometry.dispose();
  piece.material.dispose();
  console.log('Old Vienna',detail,'open hatch, board, valance, pick, counter stop and gate verified');
}
