#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4364. Forestry end photograph, side bays and four open veranda walks.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const THREE=await import('three');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const city=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url)));
const {createWalker}=await import('../renderers/web/js/walker.js');
const {bearingToYaw}=await import('../renderers/web/js/terrain.js');
const site=city.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='forestry_building');
const pts=site.parts[0].pts;
const motion={forward:1,strafe:0,yawDelta:0,pitchDelta:0,flying:false,clearLook(){}};
let full=0;
for(const detail of ['full','light']) {
  const {pieces,decks,footprints}=await createFairDistricts([{year:'1893',buildings:[site]}],()=>0,null,detail);
  assert.equal(pieces.length,1);
  assert.equal(decks.length,1);
  const [{piece,pick}]=pieces;
  const count=piece.geometry.getAttribute('position').count/3;
  if(detail==='full')full=count;
  else assert.ok(count<full);
  const camera=new THREE.PerspectiveCamera(68,1.6,.1,3000);
  const terrain={surfaceHeight:()=>0,walkHeight:()=>0,isWater:()=>false};
  const walker=createWalker({camera,terrain,decks});
  walker.setContextFootprints(()=>footprints);
  const {state}=walker;
  function walk(line) {
    const [[local_e,local_n]]=line;
    walker.teleport({local_e,local_n});
    for(const [e,n] of line) {
      const distance=()=>Math.hypot(e-state.e,n-state.n);
      while(distance()>.19) {
        const before=distance();
        state.yaw=bearingToYaw(Math.atan2(e-state.e,n-state.n)*180/Math.PI);
        walker.update(.05,motion);
        assert.ok(!state.flying && distance()<before-.005,'veranda blocked at '+[state.e,state.n]);
      }
    }
    assert.ok(Math.abs(state.groundY-.08)<.005,'visitor stands on the decking');
  }
  const circuit=[];
  for(let i=0;i<4;i++) {
    const a=pts[i], b=pts[(i+1)%4], d=pts[(i+3)%4];
    const length=p=>Math.hypot(p[0]-a[0],p[1]-a[1]);
    const w=length(b), depth=length(d);
    const point=(u,t)=>a.map((v,k)=>v+(b[k]-v)*u/w+(d[k]-v)*t/depth);
    const into=new THREE.Vector3(d[0]-a[0],0,a[1]-d[1]).normalize();
    function surface(u,h) {
      const [e,n]=point(u,-2);
      const [hit]=new THREE.Raycaster(new THREE.Vector3(e,h,-n),into,0,18).intersectObject(piece);
      assert.ok(hit,'missing bay at '+[i,u,h]);
      assert.equal(pick(hit.faceIndex).id,site.id);
      return hit.distance-2;
    }
    const bays=i%2?13:33, pitch=(w-1.44)/bays;
    for(let j=0;j<bays;j++) {
      const x=.72+j*pitch, m=x+pitch/2;
      for(const offset of [-.365,0,.365])assert.ok(surface(x+offset,2)<.7,'tree bundle');
      assert.ok(surface(m-.94,5)<.9,'crossed screen');
      if(j>0&&j<bays-1)assert.ok(surface(m,2)>4.8,'recess behind the posts');
    }
    if(i%2) {
      assert.ok(surface(w/2,15)>10,'raised short gable');
      const span=w*.32/5;
      for(const k of [-1,0,1]) {
        const x=w/2+k*span, y=12.55;
        for(const dir of [-1,1])
          assert.ok(surface(x+dir*.63,y)-surface(x,y)>.085,'projecting central mullion');
        assert.ok(surface(x,y)-surface(x,11.91)>.026,'projecting frame');
      }
    }
    circuit.push(point(3,3));
    walk([point(w/2,-1),point(w/2,3)]);
  }
  circuit.push(circuit[0]);
  walk(circuit);
  walk(circuit.reverse());
  console.log(detail,count,'triangles, 92 tree bundles, four approaches, two complete veranda circuits');
  piece.geometry.dispose();
  piece.material.map?.dispose();
  piece.material.dispose();
}
