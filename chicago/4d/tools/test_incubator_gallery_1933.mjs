#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4673. Follow the public side of the room and test the equipment line.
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
const city=JSON.parse(readFileSync(new URL('../data/context/1933.json',import.meta.url)));
const site=city.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='infant_incubators_1933');
const field=await loadHeightfield('e1933_burnham_park');
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,isWater:()=>false};
const datum=Math.max(...site.parts.flatMap(p=>p.pts.map(v=>field.sample(...v))));
const [e,n]=site.parts[0].pts[0];
const en=(x,z)=>[e-.6*x-.8*z,n-.8*x+.6*z];
function at(x,z,y) {
  const [a,b]=en(x,z);
  return new T.Vector3(a,datum+y,-b);
}
const move={forward:1,strafe:0,flying:false,pitchDelta:0,clearLook(){}};
for(const detail of ['full','light']){
  const layer=await createFairDistricts([{year:'1933',buildings:[site]}],field.sample,null,detail);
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
  for(const x of [.02,4.2]){
    top(x+.53,.7,1.65,1.085);
    top(x+.22,.58,1.65,1.182);
    top(x+.75,.62,1.65,1.102);
    assert.ok(!hit([x+.55,1.49,1.65],[x+.55,.15,1.17]),'ticket handoff blocked');
  }
  for(let i=0;i<7;i++){
    const x=1.25+(i+.5)*.73;
    top(x,-3.79,2.3,detail==='light'?1.69:1.712);
    const stop=hit([x,-1.91,1.63],[x,-3.9,1.28]);
    assert.ok(stop?.distanceTo(at(x,-3.56,1.34))<.105,'sight line to case '+i);
    top(x,-2.995,1.8,1.125);
  }

  const camera={position:{copy(){}},quaternion:{setFromEuler(){}}};
  const walker=createWalker({terrain,camera,decks:layer.decks});
  walker.setContextFootprints(()=>layer.footprints);
  const route=[[6.43,3.2],[6.43,1.94],[5.9,1.26],[5.9,-1.93],[1.69,-1.93],[1.69,3.1]];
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
    if(p[1]<0)assert.ok(Math.abs(walker.state.groundY-datum-.082)<.005);
  }
  for(const x of [1.69,3.7,5.9]){
    start([x,-1.93]);
    assert.ok(!approach(x,-3.87),'entered the nursery');
    const p=walker.state;
    const z=-.8*(p.e-e)+.6*(p.n-n);
    assert.ok(z> -2.69 && z< -2.55,'expected the rail to stop the walker, got '+z);
  }
  console.log(detail,'Incubators, two windows, seven cases, right door to left door and back, staff side closed');
  piece.geometry.dispose();
  piece.material.dispose();
}
