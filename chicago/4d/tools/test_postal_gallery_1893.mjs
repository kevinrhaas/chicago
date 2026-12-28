#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4716. Enter from the south and follow the aisle west to the public windows.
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
const hall=doc.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='us_government');
const field=await loadHeightfield('e1893_jackson_park');
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,isWater:()=>false};
const datum=Math.max(...hall.parts.flatMap(p=>p.pts.map(q=>field.sample(...q))));
const [a,,,d]=hall.parts[1].pts;
const u=(a[0]-d[0])/Math.hypot(a[0]-d[0],a[1]-d[1]);
const v=(a[1]-d[1])/Math.hypot(a[0]-d[0],a[1]-d[1]);
const [,,nw,sw]=hall.parts[0].pts;
const depth=Math.hypot(nw[0]-sw[0],nw[1]-sw[1]);
const en=(x,z)=>[(a[0]+d[0])/2+u*x+(nw[0]-sw[0])*z/depth,
                 (a[1]+d[1])/2+v*x+(nw[1]-sw[1])*z/depth];
const at=([x,z,y])=>new T.Vector3(en(x,z)[0],datum+y,-en(x,z)[1]);
for(const detail of ['full','light']){
  const layer=await createFairDistricts([{year:'1893',buildings:[hall]}],field.sample,null,detail);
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
  assert.ok(!hit([0,.9,2],[0,.9,6]),'ceiling crosses the transom');
  // Check front-face visibility from inside the gallery, including the
  // return toward the exit and the soffit above a visitor in the passage.
  for(const [a,b] of [
    [[-8,9,2],[-8,8.55,2]], [[2.5,10,2],[3,10,2]],
    [[-40.5,11,2],[-41.1,11,2]], [[0,5,2],[0,5,3.1]],
    [[.4,12.6,2.2],[.4,13.02,2.2]], [[-8.7,12.6,2],[-8.7,12.975,2]]
  ])assert.ok(hit(a,b),'missing interior face from '+a+' to '+b);
  // Public writing ledges, the three differently equipped windows, and
  // the sorting table and slots visible beyond the grille.
  for (const x of [-34-14/3,-34,-34+14/3]){
    top(x,13.18,1.65,1.22);
    top(x+.57,13.38,1.65,1.34);
    top(x+.1,16.11,1.65,1.14);
    assert.ok(!hit([x,12.3,1.82],[x,16.28,1.82]),'view into sorting room');
    assert.ok(hit([x,12.3,1.82],[x,17,1.82]),'empty case');
  }
  top(-34.52,13.37,1.65,1.38);
  top(-34+14/3-.64,13.24,1.65,1.24);
  for(const x of [-12.9,-17.1,-21.3,-25.5,-4.5])top(x,13.06,4,3.5);
  for(const side of [-1,1]){
    const x=-8.7+side*11*.3048/2;
    top(x-side*.045,13.06,4,2.49+9*.3048/2);
    assert.ok(!hit([x+side*.06,13.06,4],[x+side*.06,13.06,1.2]));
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
    for(let i=0;i<600;i++){
      const de=e-walker.state.e,dn=n-walker.state.n;
      if(Math.hypot(de,dn)<.065)return true;
      walker.update(1/60,{forward:1,strafe:0,flying:false,pitchDelta:0,clearLook(){},
        yawDelta:-Math.atan2(de,dn)-walker.state.yaw});
      assert.ok(!walker.state.flying);
    }
    return false;
  }
  const path=[[0,-3],[0,10.7],[-29.34,10.7],[-29.34,12.48],[-34,12.48],[-38.66,12.48]];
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
    if(p[1]>0)assert.ok(Math.abs(walker.state.groundY-datum-.14)<.003);
  }
  for(const x of [-29.34,-34,-38.66]){
    start(x,12.48);
    assert.ok(!walk(x,14),'walker passed into sorting room');
  }
  console.log('Government post office',detail,'three windows, six exhibits, staff boundary and return walk passed');
}
