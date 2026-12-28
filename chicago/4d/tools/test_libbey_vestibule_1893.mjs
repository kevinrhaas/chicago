#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4684. Enter the Libbey vestibule from the Midway and inspect both sides.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const T=await import('three');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const {createWalker}=await import('../renderers/web/js/walker.js');
const city=JSON.parse(readFileSync(new URL('../data/context/1893.json',import.meta.url)));
const site=city.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='midway_29');
const field=await loadHeightfield('e1893_jackson_park');
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,isWater:()=>false};
const datum=Math.max(...site.parts.flatMap(p=>p.pts.map(v=>field.sample(...v))));
const [nw,sw,se]=site.parts[0].pts;
const unit=p=>{
  const d=Math.hypot(p[0]-sw[0],p[1]-sw[1]);
  return p.map((v,i)=>(v-sw[i])/d);
};
const east=unit(se),north=unit(nw);
const en=(x,z)=>sw.map((v,i)=>v+(17.18+x)*east[i]+z*north[i]);
function at(x,z,y) {
  const [a,b]=en(x,z);
  return new T.Vector3(a,datum+y,-b);
}
const move={forward:1,strafe:0,flying:false,pitchDelta:0,clearLook(){}};
for(const detail of ['full','light']){
  const layer=await createFairDistricts([{year:'1893',buildings:[site]}],field.sample,null,detail);
  const [{piece}]=layer.pieces;
  assert.ok(piece.geometry.attributes.position.array.every(Number.isFinite));
  piece.material.side=T.DoubleSide;
  const ray=new T.Raycaster();
  function hit(start,end){
    const a=at(...start),b=at(...end);
    ray.set(a,b.clone().sub(a).normalize());
    ray.far=a.distanceTo(b);
    return ray.intersectObject(piece,false)[0]?.point;
  }
  function top(x,z,height,expected){
    const h=hit([x,z,height],[x,z,-.1])?.y-datum;
    assert.ok(Math.abs(h-expected)<.006,'surface at '+[x,z]+' was '+h+', expected '+expected);
  }
  top(-1.6,.9,1.7,1.088);
  top(-1.72,1.15,1.7,1.2);
  top(1.46,.98,1.7,1.237);
  for(const side of [-1,1]) {
    assert.ok(!hit([side*.65,.18,1.69],[side*1.6,1,1.28]),'handoff blocked');
    for(let row=0;row<3;row++)for(let j=0;j<6;j++) {
      const y=.91+row*.535;
      top(side*1.46,3.12+j*.62,y+.48,y+((row+j)%2?(detail==='light'?.39:.471):.154));
    }
  }
  top(0,6.88,1.55,1.133);
  assert.ok(!hit([0,5.9,1.7],[0,12.8,1.4]),'furnace view blocked');
  assert.ok(hit([0,5.9,1.7],[0,13.4,1.4]),'furnace gate missing');
  const camera={position:{copy(){}},quaternion:{setFromEuler(){}}};
  const walker=createWalker({terrain,camera,decks:layer.decks});
  walker.setContextFootprints(()=>layer.footprints);
  const route=[[0,-2],[0,0],[0,2.1],[0,6.28]];
  // A 68 cm shoulder span must clear the visible booth frames and gallery rail.
  for(let j=1;j<route.length;j++){
    const [a,b]=route[j-1],[c,d]=route[j],length=Math.hypot(c-a,d-b);
    for(let k=0;k<20;k++)for(const side of [-.34,0,.34]){
      const x=a+(c-a)*k/20-(d-b)*side/length,z=b+(d-b)*k/20+(c-a)*side/length;
      assert.ok(!hit([x,z,2.1],[x,z,.12]),'obstacle at '+[x,z]);
    }
  }
  function start(p){
    const [local_e,local_n]=en(...p);
    walker.teleport({local_e,local_n});
  }
  function approach(x,z){
    const [a,b]=en(x,z);
    for(let i=0;i<150;i++){
      const de=a-walker.state.e,dn=b-walker.state.n;
      if(Math.hypot(de,dn)<.065)return true;
      walker.update(1/60,{...move,yawDelta:-Math.atan2(de,dn)-walker.state.yaw});
      assert.ok(!walker.state.flying);
    }
    return false;
  }
  start(route[0]);
  for(const p of [...route,...route.slice().reverse()]){
    assert.ok(approach(...p),'blocked at '+p);
    if(p[1]>0)assert.ok(Math.abs(walker.state.groundY-datum-.076)<.005);
  }
  for(const x of [-.52,0,.52]) {
    start([x,5.8]);
    assert.ok(!approach(x,8.41),'entered the glassworks');
    const p=walker.state;
    const [e,n]=en(x,6.84);
    const gap=Math.hypot(p.e-e,p.n-n);
    assert.ok(gap>.3&&gap<.47,'rail clearance '+gap);
  }
  console.log(detail,'Libbey admission and souvenir handoffs, 36 glass pieces, vestibule, rail and furnace');
  piece.geometry.dispose();
  piece.material.dispose();
}
