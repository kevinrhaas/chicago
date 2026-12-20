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

// Inspect the lagoon front in the same merged, front-sided district mesh
// used by the walker. Measure depth inward from each registered edge.
async function checkHorticulture(detail) {
  const site=sites.find(s=>s.id==='horticulture');
  const {pieces,footprints,decks}=await createFairDistricts(
    [{year:'1893',buildings:[site]}],field.sample,null,detail);
  assert.equal(pieces.length,1);
  assert.equal(decks.length,0);
  const [{piece,pick}]=pieces;
  finishFairSurfaces([piece]);
  const {position,aFairObject,normal}=piece.geometry.attributes;
  const vector=new T.Vector3();
  for (let i=0;i<position.count;i+=3)
    assert.ok(vector.fromBufferAttribute(normal,i).lengthSq()>.99,'collapsed Horticulture face');
  const datum=Math.max(...site.parts.flatMap(part=>part.pts.map(p=>field.sample(...p))));
  function elevation(part,side) {
    const pts=site.parts[part].pts;
    assert.deepEqual(footprints[part].pts,pts);
    const [e,n]=pts[side], [u,v]=pts[(side+1)%4];
    const L=Math.hypot(u-e,v-n), along=new T.Vector3(u-e,0,n-v).normalize();
    const inward=new T.Vector3().crossVectors(up,along);
    function hit(x,h,finish) {
      const eye=new T.Vector3(e,datum+h,-n).addScaledVector(along,x).sub(inward);
      const [ray]=new T.Raycaster(eye,inward).intersectObject(piece,false);
      assert.ok(ray,'open Horticulture facade');
      assert.equal(pick(ray.faceIndex).id,site.id);
      if (finish) assert.equal(aFairObject.getX(ray.face.a),finish,'Horticulture finish');
      return ray.distance-1;
    }
    return {L,hit};
  }
  const {L,hit}=elevation(6,3), center=L/2;
  for (const dx of [-2.516,0,2.516]) {
    const x=center+dx;
    assert.ok(Math.abs(hit(x+.323,1.72,1)-5.032)<.005,'glazed door');
    assert.ok(hit(x,1.72)<4.99,'meeting stile');
    assert.ok(hit(x+.428,3.759)<5.02,'square transom border');
    assert.ok(hit(x+.272,3.74,1)>5.02,'transom glass');
    if (detail==='full') assert.ok(hit(x+.32,1.105,2)<4.9,'bronze push bar');
  }
  assert.ok(hit(center+.44,9.84,1)>4.95,'fanlight glass');
  assert.ok(hit(center,9.84,2)<4.9,'fanlight spoke');
  for (const side of [-1,1]) {
    const pot=hit(center+side*9.081,.39);
    assert.ok(pot>0 && pot<.25,'tub contained within east facade');
    const stem=hit(center+side*9.081,1.05);
    assert.ok(stem>pot && stem<.47,'cactus above tub');
  }
  for (const part of [3,5]) {
    const {L,hit}=elevation(part,0);
    for (let i=0;i<21;i++) {
      const x=L*(i+.5)/21;
      assert.ok(hit(x,3.309)<.45,'meeting rail');
      const depth=hit(x+.429,4.563,1);
      assert.ok(depth>1 && depth<1.14,'arched exhibit recess');
      assert.ok(hit(x+.429,1.87)<.16,'projecting sill');
      // The varied pots fall either side of the central bar.
      const rows=[-.33,-.14,.14,.33].map(u=>hit(x+u,2.158));
      assert.ok(rows.some(d=>d>.68 && d<.84),'display between mullions and glass');
    }
  }
  // T-4468. Probe the built tile across the east and southeast chords.
  // Project hits onto the chord normal so the dome curvature cannot be
  // mistaken for separation of sash, tie and reflective lining.
  assert.equal(piece.material.transparent,false,'no sorting pass for the glass');
  const dome=site.parts[7].pts;
  const vec=([e,n])=>new T.Vector3(e,0,-n);
  const center3=dome.reduce((sum,p)=>sum.add(vec(p)),new T.Vector3()).divideScalar(dome.length);
  const probe=(eye,direction)=>{
    const [r]=new T.Raycaster(eye,direction).intersectObject(piece,false);
    assert.ok(r,'open roof');
    assert.equal(pick(r.faceIndex).id,'horticulture');
    return {point:r.point,kind:aFairObject.getX(r.face.a)%8};
  };
  for (const i of [0,21]) {
    const l=vec(dome[i]),r=vec(dome[i+1]);
    const axis=new T.Vector3().crossVectors(r.clone().sub(l),up).normalize();
    function depth(u) {
      const ray=l.clone().lerp(r,u).sub(center3).normalize();
      const eye=center3.clone().addScaledVector(ray,42);
      eye.y=datum+19.64;
      const {point,kind}=probe(eye,ray.negate());
      return [point.sub(center3).dot(axis),kind];
    }
    const [sash]=depth(detail==='light' ? .342 : .13);
    const [tie]=depth(.528);
    const [back,finish]=depth(.712);
    assert.equal(finish,5,'dome pane finish');
    assert.ok(sash>tie+.2 && tie>back+.08,'separate dome sash, truss and glazing');
  }
  for (const part of [3,5]) {
    const [a,b,,d]=site.parts[part].pts.map(vec);
    function top(bay) {
      const eye=a.clone().lerp(b,bay/21).addScaledVector(d.clone().sub(a),.44);
      eye.y=datum+25;
      return probe(eye,new T.Vector3(0,-1,0));
    }
    const bar=top(1.014),pane=top(1.28);
    assert.equal(pane.kind,6,'east gallery pane finish');
    assert.ok(bar.point.y>pane.point.y+.2,'gallery sash stands over the inner roof');
  }
  console.log('Horticulture',detail,position.count/3,'triangles, layered roofs, portal and east displays passed');
  piece.geometry.dispose();
  piece.material.dispose();
}

for (const detail of ['full','light']) {
  await checkHorticulture(detail);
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
