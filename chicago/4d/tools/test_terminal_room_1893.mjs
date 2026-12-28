#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4711. Approach PUBLIC from the Administration forecourt. Cross to COMFORT.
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
const datum=field.sample(4614.623,-12145.27);
const pitch=7.1301;
// Datum on the forecourt edge below PUBLIC. x runs toward the central loggia.
const en=(x,z)=>[4614.62277-.39644*x-.92254*z,-12145.27002+.91806*x-.38590*z];
const at=([x,z,y])=>new T.Vector3(en(x,z)[0],datum+y,-en(x,z)[1]);
for(const detail of ['full','light']){
  const layer=await createFairDistricts([{year:'1893',buildings:[terminal]}],field.sample,null,detail);
  const [{piece}]=layer.pieces;
  assert.ok(piece.geometry.attributes.position.array.every(Number.isFinite));
  const ray=new T.Raycaster();
  function hit(from,to) {
    const a=at(from),b=at(to);
    ray.set(a,b.clone().sub(a).normalize());
    ray.far=a.distanceTo(b);
    return ray.intersectObject(piece,false)[0]?.point;
  }
  function top(x,z,y,h) {
    const v=hit([x,z,y],[x,z,0])?.y-datum;
    assert.ok(Math.abs(v-h)<.004,'surface at '+[x,z]+' was '+v+', expected '+h);
  }
  for(const seat of [0,3.56,pitch-2.18,pitch-1.12,pitch+1.12,pitch+2.18]){
    top(seat,3.6,1.5,.56);
    top(seat+.31,3.52,1.5,.865);
    assert.ok(hit([seat,3.66,1.195],[seat,4.06,1.195]),'chair bow missing');
  }
  for(const x of [0,pitch]){
    for(const dx of [-.8,.8]){
      assert.ok(hit([x+dx,0,3.32],[x+dx,1.19,3.32]),'missing diagonal on doorway head');
      assert.ok(hit([x+dx,2,4.6],[x+dx,1,4.6]),'missing transom seen from inside');
    }
  }
  top(1.58,3.84,2,1.57);
  top(1.58,3.48,1.5,.89);
  top(1.58,2.94,1.5,.63);
  for(const x of [-1.85,-1.55])top(x,2.41,1.5,1.156);
  // Check three unobstructed street views, then carry each ray into the exhibit.
  for(const [eye,target] of [
    [[.6,-1,1.68],[-1.67,2.58,1.15]],
    [[0,-1.2,1.68],[1.58,3.68,1.26]],
    [[pitch,-1.3,1.68],[pitch+1.12,3.62,.55]]
  ]){
    assert.ok(!hit(eye,target.map((n,i)=>n+(eye[i]-n)*.04)),'blocked view to '+target);
    assert.ok(hit(eye,target.map((n,i)=>n+(n-eye[i])*.04)),'empty view at '+target);
  }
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
  const path=[[0,-3],[0,2.07],[pitch,2.07],[pitch,-3]];
  for(let j=1;j<path.length;j++){
    const [a,b]=path[j-1],[c,d]=path[j],len=Math.hypot(c-a,d-b);
    for(let i=0;i<=32;i++)for(const shoulder of [-.34,0,.34]){
      const x=a+(c-a)*i/32-(d-b)*shoulder/len,z=b+(d-b)*i/32+(c-a)*shoulder/len;
      assert.ok(!hit([x,z,2.08],[x,z,.16]),'shoulder strike at '+[x,z]);
    }
  }
  start(...path[0]);
  for(const p of [...path,...path.slice().reverse()]){
    assert.ok(walk(...p),'blocked at '+p);
    if(p[1]>0)assert.ok(Math.abs(walker.state.groundY-datum-.12)<.003);
  }
  for(const [x,z] of [[-1.75,2.6],[0,3.5],[1.58,3.03],[pitch,5],[pitch/2,.7]]){
    start(x,2.04);
    assert.ok(!walk(x,z),'passed through furniture or wall at '+[x,z]);
  }
  console.log('Terminal waiting room',detail,'both doors, six seats, desk, piano and return walk passed');
}
