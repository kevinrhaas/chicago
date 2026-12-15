#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4333. Check actual door reveals and the access from the three stairs.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';

const base=new URL('../renderers/web/',import.meta.url);
const vendor=new URL('vendor/three-0.185.1/',base);
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if (s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if (s.startsWith('three/addons/')) return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const T=await import('three');
const {createFairDistricts}=await import(new URL('js/fair-districts.js',base));
const {finishFairSurfaces}=await import(new URL('js/fair-materials-1893.js',base));
const {createWalker}=await import(new URL('js/walker.js',base));
const context=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url),'utf8'));
const field=await loadHeightfield(context.terrain_epoch);
const lake=field.meta.water_surface_m;
const terrain={surfaceHeight:field.sample, walkHeight:field.sample, isWater:(e,n)=>field.sample(e,n)<=lake};
const sites=context.fair_districts.flatMap(d=>d.buildings);
const entries=[
  {id:'foreign_brazil',side:1,treads:9,level:1.53,spring:4.74,doors:[[0,1.152]],round:true},
  {id:'foreign_guatemala',side:1,treads:7,level:1.12,spring:4.76,doors:[[0,2.13]],round:true},
  {id:'foreign_venezuela',side:4,treads:6,level:.99,spring:5.11,doors:[[-4.18,.84],[0,1.26],[4.18,.84]]},
];
const up=new T.Vector3(0,1,0);
const move={forward:1,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};
for (const detail of ['full','light']) {
  for (const {id,side,treads,level,spring,doors,round} of entries) {
    const site=sites.find(s=>s.id===id);
    const {pieces,decks,footprints}=await createFairDistricts(
      [{year:'1893',buildings:[site]}],field.sample,null,detail);
    assert.equal(decks.length,treads,id);
    const [{piece,pick}]=pieces;
    const {normal}=piece.geometry.attributes;
    const unit=new T.Vector3();
    for(let i=0;i<normal.count;i+=3)
      assert.ok(unit.fromBufferAttribute(normal,i).lengthSq()>.99,id+' collapsed triangle');
    finishFairSurfaces([piece]);
    const pts=site.parts[0].pts;
    assert.deepEqual(footprints[0].pts,pts,id);
    const [e,n]=pts[side], [u,v]=pts[side+1];
    const datum=Math.max(...site.parts.flatMap(part=>part.pts.map(p=>field.sample(...p))));
    const center=new T.Vector3((e+u)/2,datum,-(n+v)/2);
    const along=new T.Vector3(u-e,0,n-v).normalize();
    const inward=new T.Vector3().crossVectors(up,along);
    const at=(x,z,h)=>center.clone().addScaledVector(along,x)
      .addScaledVector(inward,z).addScaledVector(up,h);
    const cast=(origin,dir,finish)=>{
      const hit=new T.Raycaster(origin,dir).intersectObject(piece,false)[0];
      assert.ok(hit,id+' missing surface');
      assert.equal(pick(hit.faceIndex).id,id);
      if(finish) assert.equal(piece.geometry.attributes.aFairObject.getX(hit.face.a),finish,id+' material');
      return hit.distance;
    };
    for (const [x,r] of doors) {
      // Inspect both returns from inside the recess. Front-sided geometry
      // matters here, particularly above the visitor and under the arch.
      const eye=at(x,.14,level+1.6);
      for (const side of [-1,1]) {
        assert.ok(Math.abs(cast(eye,along.clone().multiplyScalar(side))-r)<.004,id+' jamb');
      }
      assert.ok(Math.abs(cast(eye,up.clone().negate())-1.6)<.004,id+' threshold');
      assert.ok(Math.abs(cast(eye,up)+level+1.6-spring-(round?r:0))<.004,id+' soffit');
      const depth=cast(at(x+.22,-1,level+1.6),inward,1)-1;
      cast(at(x+.22,-1,level+.42),inward,3);
      if(detail==='full') {
        const pull=x+(r>1.4?r/2:0)+.13;
        cast(at(pull,-1,level+1.09),inward,2);
      }
      assert.ok(depth>.31 && depth<.65,id+' door depth '+depth);
      assert.ok(cast(at(x+r+.05,-1,level+1.6),inward)<.95,id+' projecting trim');
      if(round) assert.ok(cast(at(x+.17,-1,spring+.39),inward)>1.32,id+' fanlight');

      const foot=at(x,-1.8-(treads-1)*.34,0),landing=at(x,-.55,level);
      for(const [a,b] of [[foot,landing],[landing,foot]]) {
        const walker=createWalker({
          camera:new T.PerspectiveCamera(),terrain,decks,footprints,
          spawn:{local_e:a.x,local_n:-a.z,yaw_deg:Math.atan2(b.x-a.x,a.z-b.z)*180/Math.PI}
        });
        const {state}=walker;
        const distance=()=>Math.hypot(state.e-b.x,state.n+b.z);
        while(distance()>.16) {
          const before=distance(),grade=state.groundY;
          walker.update(.05,move);
          assert.ok(distance()<before-.02 && Math.abs(state.groundY-grade)<.2 && !state.flying,id);
        }
        assert.ok(Math.abs(state.groundY-(b===landing?b.y:field.sample(b.x,-b.z)))<.01,id);
      }
    }
    piece.geometry.dispose();
    piece.material.dispose();
  }
  console.log('North Pond',detail,'five recesses and five stair round trips passed');
}
