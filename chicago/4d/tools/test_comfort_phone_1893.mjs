#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4716 A63. Enter under COMFORT and walk to the desk stand.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {register} from 'node:module';
import {loadHeightfield} from './measure_anchors.mjs';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const T=await import('three');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const {createWalker}=await import('../renderers/web/js/walker.js');
const doc=JSON.parse(readFileSync(new URL('../data/context/1893.json',import.meta.url)));
const terminal=doc.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='fair_railway_terminal');
const field=await loadHeightfield('e1893_jackson_park');
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,isWater:()=>false};
const [a,b,c,d]=terminal.parts[0].pts;
const width=Math.hypot(c[0]-d[0],c[1]-d[1]),depth=Math.hypot(c[0]-b[0],c[1]-b[1]);
const pitch=(width/2-.13-31.75)/5;
function en(x,z){
  const u=.5+(-31.75-1.5*pitch+x)/width, v=z/depth;
  return [0,1].map(i=>(c[i]*(1-u)+d[i]*u)*(1-v)+(b[i]*(1-u)+a[i]*u)*v);
}
for(const detail of ['full','light']){
  const layer=await createFairDistricts([{year:'1893',buildings:[terminal]}],field.sample,null,detail);
  const [{piece}]=layer.pieces;
  const floor=layer.decks.find(d=>d.id===terminal.id+':waiting-room').y;
  const point=([x,z,h])=>{
    const [e,n]=en(x,z);
    return new T.Vector3(e,floor+h,-n);
  };
  function distance(from,to){
    const eye=point(from),target=point(to);
    const ray=new T.Raycaster(eye,target.clone().sub(eye).normalize());
    const hit=ray.intersectObject(piece,false)[0];
    assert.ok(hit,'empty view from '+from+' towards '+to);
    return hit.point.distanceTo(target);
  }
  // The visitor sees the recessed throat through the cup from the door.
  assert.ok(distance([-.208,-.35,1.416],[-.208,3.669,1.416])<.004);
  for(const [x,z,h] of [
    [-.208,3.704,1.217], // swelling stem
    [-.292,3.722,1.318], // separate earpiece
    [-.208,3.648,1.44],  // rim of the transmitter
  ]) assert.ok(distance([x,2.7,h],[x,z,h])<.006,'missing fitting at '+[x,z,h]);
  for(const [x,z,h] of [
    [-.208,3.72,1.466],[-.147,3.714,1.155],[.17,3.69,1.156],
    [.384,3.68,1.147],[.49,3.69,1.135]
  ]) assert.ok(distance([x,z,1.8],[x,z,h])<.005,'desk top at '+[x,z,h]);
  const camera={position:{copy(){}},quaternion:{setFromEuler(){}}};
  const walker=createWalker({terrain,camera,decks:layer.decks});
  walker.setContextFootprints(()=>layer.footprints);
  function start(x,z) {
    const [local_e,local_n]=en(x,z);
    walker.teleport({local_e,local_n});
  }
  function walk(x,z) {
    const [e,n]=en(x,z);
    for(let i=0;i<200;i++){
      const de=e-walker.state.e,dn=n-walker.state.n;
      if(Math.hypot(de,dn)<.065)return true;
      walker.update(1/60,{forward:1,strafe:0,flying:false,pitchDelta:0,clearLook(){},
        yawDelta:-Math.atan2(de,dn)-walker.state.yaw});
      assert.ok(!walker.state.flying);
    }
    return false;
  }
  start(0,-2);
  assert.ok(walk(0,2.1) && walk(-.205,3.04),'approach the telephone');
  assert.ok(!walk(-.205,3.91),'walked through the shelf');
  assert.ok(walk(0,2.1) && walk(0,-2),'return through COMFORT');
  console.log(detail,'desk, mouthpiece, earpiece, stationery and public approach passed');
}
