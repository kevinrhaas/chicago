#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// A33. From the kitchen pass to the two sides of the end table and back.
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
const cafe=city.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='marine_cafe');
const [,a,b,c]=cafe.parts[0].pts;
const en=(x,z)=>a.map((v,i)=>v+(.5+x/21.87)*(b[i]-v)+(z+11)/38.11*(c[i]-b[i]));
function at(x,z,h) {
  const [e,n]=en(x,z);
  return new T.Vector3(e,h,-n);
}
const flat=()=>0;
const terrain={surfaceHeight:flat,walkHeight:flat,isWater:()=>false};
const camera={position:{copy(){}},quaternion:{setFromEuler(){}}};
const move={forward:1,strafe:0,flying:false,pitchDelta:0,clearLook(){}};
for(const detail of ['full','light']){
  const layer=await createFairDistricts([{year:'1893',buildings:[cafe]}],flat,null,detail);
  const [{piece}]=layer.pieces;
  piece.material.side=T.DoubleSide;
  const ray=new T.Raycaster();
  function hit(x,z,y,target) {
    const start=at(x,z,y),end=at(...target);
    ray.set(start,end.clone().sub(start).normalize());
    ray.far=start.distanceTo(end);
    return ray.intersectObject(piece,false)[0];
  }
  function top(x,z,y,expected) {
    const h=hit(x,z,y,[x,z,0])?.point.y;
    assert.ok(Math.abs(h-expected)<.006,'surface at '+[x,z]+' was '+h+', expected '+expected);
  }
  // Covered dish, hollow return box, place settings and the canopy's
  // dipped middle. Check both sides of the pass reach into the kitchen.
  top(8.47,6.87,2,1.67);
  top(9.45,6.88,2,1.46);
  top(9.45,6.71,2,1.64);
  for(const s of [-1,1]) top(8.87,4.51+s*.292,2,1.248);
  top(8.96,-8.87,5,4.21);
  top(8.96,-10.69,4,2.636);
  top(10.72,-10.69,4,2.83);
  for(const x of [8.47,9.47]) {
    assert.ok(!hit(x,6.12,1.86,[x,8.97,1.86]),'blocked opening');
    top(x,7.86,2.4,.48);
    top(x,8.6,2.4,1.41);
  }
  const w=createWalker({terrain,decks:layer.decks,camera});
  w.setContextFootprints(()=>layer.footprints);
  const route=[[8.47,6.11],[7.94,5.39],[7.94,4.51],[7.94,3.15],
    [9.8,3.15],[9.8,4.51],[9.8,5.39],[9.47,6.11]];
  // Walk edges need not follow every inch of a chair or column. Sample
  // the actual mesh across a 56 cm carrying width as a second check.
  for(let i=1;i<route.length;i++) {
    const [a,b]=route[i-1], [c,d]=route[i];
    const len=Math.hypot(c-a,d-b), steps=Math.ceil(len/.18);
    for(let k=0;k<=steps;k++) for(const offset of [-.28,0,.28]) {
      const x=a+(c-a)*k/steps-(d-b)*offset/len;
      const z=b+(d-b)*k/steps+(c-a)*offset/len;
      top(x,z,2.32,.48);
    }
  }
  const [e,n]=en(...route[0]);
  w.teleport({local_e:e,local_n:n});
  for(const [x,z] of route.concat(route.slice().reverse())) {
    const [a,b]=en(x,z);
    for(let i=0;i<80;i++){
      const de=a-w.state.e,dn=b-w.state.n;
      if(Math.hypot(de,dn)<.065) break;
      w.update(1/60,{...move,yawDelta:-Math.atan2(de,dn)-w.state.yaw});
      assert.ok(!w.state.flying&&Math.abs(w.state.groundY-.48)<.002,'left the terrace');
    }
    assert.ok(Math.hypot(a-w.state.e,b-w.state.n)<.065,'blocked near '+[x,z]);
  }
  console.log(detail,'Marine Café kitchen pass, two place settings, return and shade OK');
  piece.geometry.dispose();piece.material.dispose();
}
