#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4356. Inspect the actual Golden Door mesh at the two side approaches.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const THREE=await import('three');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const city=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url)));
const hall=city.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='transportation_building');
const [a,b,c,d]=hall.parts[0].pts.map(([e,n])=>new THREE.Vector3(e,0,-n));
const centre=c.clone().lerp(d,.5),along=d.clone().sub(c).normalize(),inward=b.clone().sub(c).normalize();
const down=new THREE.Vector3(0,-1,0);
function at(x,y,z) {
  return centre.clone().addScaledVector(along,x).addScaledVector(inward,z).setY(y);
}
function near(actual,expected,name) {
  assert.ok(Math.abs(actual-expected)<.013,`${name} expected ${expected} m, got ${actual}`);
}

for(const detail of ['full','light']) {
  const layer=await createFairDistricts([{year:'1893',buildings:[hall]}],()=>0,null,detail);
  const [{piece,pick}]=layer.pieces;
  assert.deepEqual(layer.footprints.map(p=>p.pts),[hall.parts[0].pts]);
  function cast(origin,dir) {
    const [hit]=new THREE.Raycaster(origin,dir,0,14).intersectObject(piece);
    assert.ok(hit,`${detail} missed from ${origin.toArray()}`);
    assert.equal(pick(hit.faceIndex).id,hall.id);
    return hit;
  }
  const depth=(x,y)=>cast(at(x,y,-1),inward).distance-1;
  for(const s of [-1,1]) {
    // Werner shows a diagonal fascia and three visible open arches.
    // Two probes above the reliefs should track a 45 degree return.
    assert.ok(depth(s*19.1,5.5)<.3,'projecting balcony');
    near(depth(s*21.04,6.19)-depth(s*20.54,6.19),.5,'diagonal');
    assert.ok(depth(s*18.44,7.1)>3.7,'recess behind centre opening');
    assert.ok(depth(s*18.44,8.46)<1.6,'arch crown');
    for(const u of [17.76,19.12]) assert.ok(depth(s*u,7.1)<1.45,'front column');
    for(const u of [17.17,19.71]) assert.ok(depth(s*u,7.1)>2.3,'corner opening');
    // From above, every exposed tread rises to the first bay sill.
    for(let i=0;i<16;i++) {
      const hit=cast(at(27.45*s,5,1.26+i*.315),down);
      near(hit.point.y,3.11*(i+1)/16,'tread '+i);
      assert.ok(hit.face.normal.y>.999,'upward tread');
    }
    near(cast(at(27.45*s,5,6.6),down).point.y,3.11,'landing');
  }
  near(cast(at(-24,2,1.8),down).point.y,.48,'south bench seat');
  assert.ok(depth(24,.47)>2,'no assumed north bench');
  console.log('Golden Door',detail,'both balconies and approaches,',piece.geometry.attributes.position.count/3,'triangles');
  piece.geometry.dispose();
  piece.material.map?.dispose();
  piece.material.dispose();
}
