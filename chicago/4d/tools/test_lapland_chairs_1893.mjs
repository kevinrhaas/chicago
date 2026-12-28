#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Plate 111. Inspect both rows, then walk from the opening to the gate.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
import {loadHeightfield} from './measure_anchors.mjs';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const T=await import('three');
const {createWalker}=await import('../renderers/web/js/walker.js');
const {laplandChairs}=await import('../renderers/web/js/lapland-chairs-1893.js');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const {furnishFair}=await import('../renderers/web/js/fair-furnishings.js');
const doc=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url),'utf8'));
const gate=doc.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='midway_11');
const shops=doc.fair_furnishings.filter(([kind,e,n])=>kind==='kiosk'&&Math.hypot(e-2867,n+11130)<16);
assert.equal(shops.length,1);
const {sample}=await loadHeightfield(doc.terrain_epoch);
const terrain={surfaceHeight:sample,walkHeight:sample,isWater:()=>false};
const camera=new T.PerspectiveCamera();
const controls={forward:1,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};
let full;
for(const detail of ['full','light']) {
  const {mesh,footprints}=laplandChairs(gate.parts[0],sample,null,detail);
  const {position,normal}=mesh.geometry.attributes;
  if(detail==='full')full=position.count;
  else assert.ok(position.count<full);
  // Recover the pale horizontal seats from the triangles rather than
  // counting a list of drawing instructions. The backs lie on opposite sides.
  const seats=[];
  for(let i=0;i<position.count;i+=3) {
    assert.ok(normal.getX(i)**2+normal.getY(i)**2+normal.getZ(i)**2>.99);
    if(normal.getY(i)<.99)continue;
    const e=position.getX(i),n=-position.getZ(i);
    if(Math.abs(position.getY(i)-sample(e,n)-.455)>.002)continue;
    const a=new T.Vector3().fromBufferAttribute(position,i);
    const b=new T.Vector3().fromBufferAttribute(position,i+2);
    if(a.distanceTo(b)<.6)continue;
    const center=a.lerp(b,.5);
    if(!seats.some(s=>s.distanceTo(center)<.01))seats.push(center);
  }
  const front=seats.filter(s=>s.z<11128);
  assert.equal(front.length,16);
  assert.equal(front.filter(s=>s.x>2868).length,12);
  assert.equal(seats.length-front.length,10);
  const down=new T.Vector3(0,-1,0);
  for(const s of seats) {
    const eye=s.clone().add(new T.Vector3(0,.7,0));
    const hit=new T.Raycaster(eye,down,0,1).intersectObject(mesh)[0];
    assert.ok(hit?.point.distanceTo(s)<.002,'open seat');
    // A horizontal ray should find a bowed spindle or hoop only on the back.
    const near=s.z<11128;
    const origin=s.clone().add(new T.Vector3(0,.31,0));
    const behind=new T.Vector3(0,0,near?-1:1);
    const ray=new T.Raycaster(origin,behind.clone(),0,.32);
    let bars=0;
    for(let k=-17;k<=17;k++){
      ray.ray.origin.x=s.x+k*.01;
      ray.ray.direction.copy(behind);
      if(ray.intersectObject(mesh).length)bars++;
      ray.ray.direction.negate();
      assert.equal(ray.intersectObject(mesh).length,0,'clear knee side');
    }
    assert.ok(bars>1&&bars<19,'open-backed chair');
  }
  const district=await createFairDistricts([{year:'1893',buildings:[gate]}],sample,null,detail);
  const court=furnishFair(shops,sample,null,detail,'1893');
  // The old inferred kiosk obscured the entry in the oblique view. Test
  // the actual kiosk mesh from the comparison camera, not just its center.
  camera.position.set(2874.4,sample(2874.4,-11119.2)+2.5,11119.2);
  court.update(0,camera);
  const kiosk=court.meshes.find(m=>m.name==='context:fair:furnishing:kiosk');
  assert.equal(kiosk.count,1);
  const to=new T.Vector3(2862.7,sample(2862.7,-11138)+1.65,11138).sub(camera.position);
  const sight=new T.Raycaster(camera.position,to.clone().normalize(),0,to.length());
  assert.equal(sight.intersectObject(kiosk).length,0,'kiosk obscures entry');
  const walker=createWalker({camera,terrain,footprints:[...district.footprints,...court.footprints,...footprints]});
  const route=[[2868,-11122.4],[2868,-11126.6],[2862.7,-11134],[2862.7,-11146]];
  for(const points of [route,[...route].reverse()]) {
    for(let j=1;j<points.length;j++){
      const [e,n]=points[j-1],[u,v]=points[j];
      walker.teleport({local_e:e,local_n:n,yaw_deg:Math.atan2(u-e,v-n)*180/Math.PI});
      const d=()=>Math.hypot(walker.state.e-u,walker.state.n-v);
      while(d()>.15){
        const before=d();
        walker.update(.04,controls);
        assert.ok(d()<before-.02,'blocked by seating, chain, kiosk or gate');
      }
    }
  }
  walker.teleport({local_e:2872,local_n:-11122.4,yaw_deg:180});
  for(let k=0;k<40;k++)walker.update(.04,controls);
  assert.ok(walker.state.n>-11124.5,'walked through the long row');
  console.log(detail,'26 open-backed chairs, both directions from the chain break through the gateway');
}
