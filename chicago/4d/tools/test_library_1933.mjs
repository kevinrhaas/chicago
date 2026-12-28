#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4717. Read at a child-height table, return a book and follow the aisle back.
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
const site=city.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='enchanted_island');
const field=await loadHeightfield('e1933_burnham_park');
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,isWater:()=>false};
const datum=Math.max(...site.parts.flatMap(p=>p.pts.map(v=>field.sample(...v))));
const [,,b,a]=site.parts[12].pts;
const w=Math.hypot(b[0]-a[0],b[1]-a[1]);
const ux=(b[0]-a[0])/w,uz=(b[1]-a[1])/w;
const en=(x,z)=>[a[0]+ux*x+uz*z,a[1]+uz*x-ux*z];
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
  // The door and the low reading area are visible from a standing
  // supervisor at the desk, without looking over a tall stack.
  const m=w/2, u=w-2.72;
  top(m,-1,2.25,.082);
  top(1.81,-2.5,1.6,.412);
  top(2.18,-2.5,1.6,.672);
  top(2.68,-2.5,1.6,.686);
  top(u,-2.4,1.6,1.055);
  top(m,-4.84,2.3,1.43);
  assert.ok(!hit([u,-3.39,1.58],[2.68,-2.5,.76]),'sightline to the reading table');
  assert.ok(!hit([u,-3.39,1.58],[m,0,1.1]),'sightline to the doorway');
  assert.ok(!hit([m,2.45,1.62],[m,-4.58,.72]),'sightline from the court');
  const sign=hit([m,2,2.83],[m,0,2.83]);
  assert.ok(sign && sign.distanceTo(at(m,.9,2.83))<.05,'projecting library sign');
  for(let i=0;i<4;i++) {
    const x=m-2.1+i*1.04+.369;
    const spine=hit([x,-3.5,.75],[x,-5,.75]);
    assert.ok(spine && spine.distanceTo(at(x,-4.76,.75))<.05,'shelf '+i);
  }
  const camera={position:{copy(){}},quaternion:{setFromEuler(){}}};
  const walker=createWalker({terrain,camera,decks:layer.decks});
  walker.setContextFootprints(()=>layer.footprints);
  const route=[[m,3.2],[m,.58],[m,-1.2],[2.68,-1.2],[m,-1.2],[u,-1.2],
    [m,-1.2],[m,-3.96],[u,-3.96],[u,-3.42]];
  // A 68 cm shoulder span must clear the door posts and the furniture.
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
  for(const [x,z,goal] of [[m,-3.96,-5.2],[u,-1.2,-2.45],[2.68,-1.2,-2.5],[1.81,-1.2,-2.5]]) {
    start([x,z]);
    assert.ok(!approach(x,goal),'crossed a furnishing at '+x);
  }
  console.log(detail,'Enchanted Island, entry, child seats, table, bookcase, return desk and exit');
  for(const {piece} of layer.pieces){piece.geometry.dispose();piece.material.dispose();}
}
