#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4672. North approach, supervised threshold and roof enclosure (A10).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const T=await import('three');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const {createWalker}=await import('../renderers/web/js/walker.js');
const city=JSON.parse(readFileSync(new URL('../data/context/1893.json',import.meta.url)));
const {loadHeightfield}=await import('./measure_anchors.mjs');
const {facadeKit}=await import('../renderers/web/js/facade-frame-1893.js');
const field=await loadHeightfield('e1893_jackson_park');
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,isWater:()=>false};
const site=city.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='childrens');
const {pts,height_m:roof}=site.parts[0];
const datum=Math.max(...pts.map(q=>field.sample(...q)));
const walls=facadeKit({},0).frames(pts), north=walls[6];
const en=(x,d)=>north.P(north.len/2+x,d);
const at=([e,n],h)=>new T.Vector3(e,datum+h,-n);
for (const detail of ['full','light']) {
  const layer=await createFairDistricts([{year:'1893',buildings:[site]}],field.sample,null,detail);
  const [{piece,pick}]=layer.pieces;
  const ray=new T.Raycaster();
  const hit=(a,b)=>{
    ray.set(a,b.clone().sub(a).normalize());
    ray.far=a.distanceTo(b);
    return ray.intersectObject(piece,false)[0];
  };
  const top=(x,d,expected,start=roof+6)=>{
    const q=en(x,d), h=hit(at(q,start),at(q,-.1))?.point.y-datum;
    assert.ok(Math.abs(h-expected)<.015,'surface '+[x,d]+' expected '+expected+', saw '+h);
  };
  for(const s of [-1,1]){
    const through=hit(at(en(10*s,2),1.65),at(en(10*s,-5),1.65));
    assert.ok(through.distance>5.4 && through.distance<5.7,'clear arch before closed doors');
    assert.equal(pick(through.faceIndex),site);
    top(4.95*s,-2.37,roof+4.18); // paired hipped stair heads
    top(16*s,-14,roof+2.81); // shade ridge
    top(17*s,-6,roof+2.65); // aviary
    top(12*s-.02,-19.8+.11*Math.cos(9),roof+.75+.29*Math.sin(1.34*9)**2+.03);
  }
  top(10.8,-.94,1.072,2.3); // open register on the reception desk
  top(-10.8,-.94,.075,2.3); // second threshold stays clear
  top(0,-10,roof);
  for(const f of walls){
    const rail=hit(at(f.P(f.len*.67,1),roof+2.34),at(f.P(f.len*.67,-.5),roof+2.34));
    assert.ok(rail && rail.distance>1.1 && rail.distance<1.22,'wire enclosure on every return');
  }
  const camera={position:{copy(){}},quaternion:{setFromEuler(){}}};
  const walker=createWalker({terrain,decks:layer.decks,camera});
  walker.setContextFootprints(()=>layer.footprints);
  const [e,n]=en(0,18);
  walker.teleport({local_e:e,local_n:n});
  function walk(x,d) {
    const [a,b]=en(x,d);
    for(let i=0;i<400;i++){
      const de=a-walker.state.e,dn=b-walker.state.n;
      if(Math.hypot(de,dn)<.075)return true;
      walker.update(1/30,{forward:1,strafe:0,flying:false,pitchDelta:0,
        yawDelta:-Math.atan2(de,dn)-walker.state.yaw,clearLook(){}});
    }
    return false;
  }
  for(const x of [0,-10,10])assert.ok(walk(x,1.1),'north path and both approaches');
  assert.ok(!walk(10,-2),'no access to nursery or gallery');
  assert.equal(layer.decks.length,0);
  console.log(detail,'Children’s Building arrivals, register, closed gallery and enclosed roof garden OK');
  piece.geometry.dispose();piece.material.dispose();
}
