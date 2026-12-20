#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Plate 58. Check the two doors separately and probe the actual mesh.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';

const base=new URL('../renderers/web/',import.meta.url);
const vendor=new URL('vendor/three-0.185.1/',base);
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/')) return {url:'${vendor}'+s.slice(6),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const T=await import('three');
const {createFairDistricts}=await import(new URL('js/fair-districts.js',base));
const {createWalker}=await import(new URL('js/walker.js',base));
const {islandCrossings}=await import(new URL('js/island-crossings-1893.js',base));
const walks=JSON.parse(await readFile(new URL('../data/traces/fairgrounds/1893/north-walks.json',import.meta.url)));
const context=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url)));
const site=context.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='merchant_tailors');
const field=await loadHeightfield(context.terrain_epoch);
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,isWater:(e,n)=>field.sample(e,n)<=field.meta.water_surface_m};
const datum=Math.max(...site.parts.flatMap(p=>p.pts.map(q=>field.sample(...q))));
const xyz=([e,n],y)=>new T.Vector3(e,y,-n);
const mid=(a,b)=>a.map((x,i)=>(x+b[i])/2);
const down=new T.Vector3(0,-1,0);
const [a,b]=site.parts[0].pts;
const h=mid(a,b), w=Math.hypot(b[0]-a[0],b[1]-a[1]);
const dx=(b[0]-a[0])/w,dn=(b[1]-a[1])/w;
const front=(x,z)=>[h[0]+x*dx-z*dn,h[1]+x*dn+z*dx];
const inward=xyz(front(0,1),0).sub(xyz(h,0)).normalize();
let full;
for(const detail of ['full','light']) {
  const {pieces,decks,footprints}=await createFairDistricts([{year:'1893',buildings:[site]}],field.sample,null,detail);
  const [{piece,pick}]=pieces;
  const vertices=piece.geometry.attributes.position;
  assert.ok(vertices.array.every(Number.isFinite));
  const triangles=vertices.count/3;
  if(detail==='full') full=triangles;
  else assert.ok(triangles<full);
  const ray=(p,y,d)=>new T.Raycaster(xyz(p,y),d).intersectObject(piece)[0];
  for(const id of ['island_illinois','island_marine_cafe']) {
    const {a,b,width}=islandCrossings.find(d=>d.id===id);
    const e=b[0]-a[0], n=b[1]-a[1];
    let nearest=Infinity;
    for(let i=0;i<vertices.count;i++) {
      const x=vertices.getX(i)-a[0], y=-vertices.getZ(i)-a[1];
      const t=Math.max(0,Math.min(1,(e*x+n*y)/(e*e+n*n)));
      nearest=Math.min(nearest,Math.hypot(x-e*t,y-n*t)-width/2);
    }
    assert.ok(nearest>10,id+' clear of both porticos');
  }
  let columns=0, blocked=false;
  for(let x=-5.5;x<5.5;x+=.06) {
    const hit=ray(front(x,-9),datum+4,inward);
    assert.equal(pick(hit.faceIndex).id,site.id);
    const near=hit.distance<8;
    if(near && !blocked) columns++;
    blocked=near;
  }
  assert.equal(columns,6,'six distinct shafts above the private landing');
  const lanes=footprints.flatMap(fp=>fp.passages??[]);
  assert.equal(lanes.length,2);
  assert.equal(decks.length,23);
  const approach=walks.features.find(path=>path.name==='Merchant Tailors approach');
  assert.equal(approach.end_at,'merchant_tailors:2');
  for(const route of [approach.line,[...approach.line].reverse()]) {
    const [[x,y],[u,v]]=route;
    const spawn={local_e:x,local_n:y,yaw_deg:Math.atan2(u-x,v-y)*180/Math.PI};
    const visitor=createWalker({camera:new T.PerspectiveCamera(),terrain,decks,footprints,spawn});
    const gap=()=>Math.hypot(visitor.state.e-u,visitor.state.n-v);
    while(gap()>.2) {
      const before=gap();
      visitor.update(.05,{forward:1,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}});
      assert.ok(gap()<before-.02,'walk to and from the west threshold');
    }
  }
  for(const lane of lanes) {
    const [a,b,c,d]=lane.pts;
    const [x,y]=mid(a,b),[u,v]=mid(c,d),len=Math.hypot(u-x,v-y);
    const de=(u-x)/len,dn=(v-y)/len;
    const spawn={local_e:x-.72*de,local_n:y-.72*dn,yaw_deg:Math.atan2(de,dn)*180/Math.PI};
    const walker=createWalker({camera:new T.PerspectiveCamera(),terrain,decks,footprints,spawn});
    const s=walker.state;
    const pos=()=>(s.e-x)*de+(s.n-y)*dn;
    const start=s.groundY;
    function walk(forward) {
      for(let j=0;j<Math.ceil((len+1.72)*20/4.47);j++) {
        const prev=s.groundY;
        walker.update(.05,{forward,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}});
        assert.ok(!s.flying && !terrain.isWater(s.e,s.n));
        assert.ok(Math.abs(prev-s.groundY)<.24,'no sudden step');
      }
    }
    walk(1);
    assert.ok(Math.abs(pos()-len+.34)<.05,'stop at the closed door');
    assert.ok(s.groundY>start+.5);
    walk(-1);
    assert.ok(pos()<-.57 && Math.abs(s.groundY-terrain.walkHeight(s.e,s.n))<.002);
  }
  for(const deck of decks) {
    const p=mid(deck.pts[0],deck.pts[2]);
    assert.ok(Math.abs(ray(p,deck.y+.4,down).distance-.4)<.002,deck.id);
  }
  console.log('1893 Merchant Tailors',detail,columns,'columns,',decks.length,'treads,',triangles,'triangles');
  piece.geometry.dispose();
  piece.material.dispose();
}
