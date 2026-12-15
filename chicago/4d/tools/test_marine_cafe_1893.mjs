#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Marine Café on the West Fisheries approach, its landing and moored boats.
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
const {createWalker}=await import(new URL('js/walker.js',base));
const context=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url),'utf8'));
const field=await loadHeightfield(context.terrain_epoch);
const lake=field.meta.water_surface_m;
const terrain={surfaceHeight:field.sample, walkHeight:field.sample, isWater:(e,n)=>field.sample(e,n)<=lake};
const sites=context.fair_districts.flatMap(d=>d.buildings);
const {cafeFrame,hullRipples}=await import(new URL('js/marine-landing-1893.js',base));
const cafe=sites.find(b=>b.id==='marine_cafe');
assert.equal(context.date.slice(0,10),'1893-07-01');
assert.ok(cafe.source_ids.includes('arnold_marine_cafe_1893'));
const part=cafe.parts[0], at=cafeFrame(part), datum=field.sample(...part.pts[0]);
const planting=context.fair_furnishings.filter(([kind,e,n])=>
  ['deciduous','shrub'].includes(kind) && Math.hypot(e-4525.91,n+11038.08)<35);
for (const kind of ['deciduous','shrub']) {
  const rows=planting.filter(row=>row[0]===kind);
  assert.ok(rows.length>=4 && rows.every(([,e,n])=>!terrain.isWater(e,n)),kind+' on dry bank');
}
const xyz=([e,n],y)=>new T.Vector3(e,y,-n);
const down=new T.Vector3(0,-1,0);
const move={forward:1,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};
let full;
for(const detail of ['full','light']) {
  const {pieces,decks,footprints}=await createFairDistricts(
    [{year:'1893',buildings:[cafe]}],field.sample,null,detail);
  const surfaces=pieces.map(p=>p.piece);
  const ray=(pt,v=down)=>new T.Raycaster(pt,v).intersectObjects(surfaces,false)[0];
  const height=(x,z,y=40)=>ray(xyz(at(x,z),y))?.point.y-datum;
  // The high roofs are steep and distinct from the round striped turrets.
  for(const x of [10.27,27.83]) {
    assert.ok(Math.abs(height(x,6.91)-25.3)<.01,'front finial');
    assert.ok(height(x,6.91)-height(x-2,6.91)>5,'slope');
  }
  for(const x of [3.24,14.22,23.88,34.86]) {
    assert.ok(Math.abs(height(x,3.31)-19.58)<.01,'turret');
  }
  for(const x of [18,19.05,20]) {
    const eye=xyz(at(x,-6),datum+1.6);
    const door=ray(eye,xyz(at(x,4),eye.y).sub(eye).normalize());
    assert.ok(door && door.distance>9.8 && door.distance<10.1,'clear recessed doors');
  }
  for (const [id,start,end] of [['head',-11,-21],['ramp',-21,-35],['float',-35,-38]]) {
    const deck=decks.find(d=>d.id==='marine_cafe:'+id);
    assert.ok(deck);
    for(const z of [1.64,3,4.32]) for(let x=start-.025;x>end;x-=.2) {
      const p=at(x,z), hit=ray(xyz(p,datum+1));
      const y=deck.heightAt?.(...p)??deck.y;
      assert.ok(hit && Math.abs(hit.point.y-y)<.002,id+' surface '+x);
      assert.ok(y>Math.max(lake,field.sample(...p)),id+' buried '+x);
    }
  }
  for(const [x,z,h] of [[-40.18,1.7,2.77],[-50,-8,1.76]]) {
    assert.ok(terrain.isWater(...at(x,z)));
    assert.ok(Math.abs(height(x,z)+datum-lake-h)<.004,'shelter');
    assert.ok(Math.abs(height(x,z,lake+.7)+datum-lake-.16)<.01,'open boat');
  }
  const {mesh,update}=hullRipples(part,lake,detail==='light');
  const pos=mesh.geometry.attributes.position;
  const before=pos.array.slice();
  update(.5,{position:xyz(at(-36,1),lake+2)});
  assert.notDeepEqual(pos.array,before);
  for(let i=0;i<pos.count;i++) {
    assert.ok(terrain.isWater(pos.getX(i),-pos.getZ(i)));
    assert.ok(Math.abs(pos.getY(i)-lake-.024)<.001);
  }
  mesh.geometry.dispose();
  mesh.material.dispose();

  const camera=new T.PerspectiveCamera(65,1,.1,5000), [e,n]=at(-3,3);
  const walker=createWalker({camera,terrain,decks,footprints,spawn:{local_e:e,local_n:n,yaw_deg:0}});
  function walk(from,to) {
    const [x,y]=from;
    walker.teleport({local_e:x,local_n:y,yaw_deg:Math.atan2(to[0]-x,to[1]-y)*180/Math.PI});
    const s=walker.state;
    const distance=()=>Math.hypot(s.e-to[0],s.n-to[1]);
    while(distance()>.2) {
      const d=distance(), prev=s.groundY;
      walker.update(.05,move);
      assert.ok(distance()<d-.03 && Math.abs(prev-s.groundY)<.2 && !s.flying,'blocked or stepped off '+s.e+','+s.n);
    }
  }
  walk(at(-3,3),at(-36.6,3));
  walk(at(-36.6,3),at(-3,3));
  walk(at(-36.6,8.2),at(-36.6,-4.1));
  walk(at(-15.6,22.2),at(-6.3,7.1));
  walk(at(-6.3,7.1),at(4.6,-6.6));
  walk(at(19.05,-6),at(19.05,3.26));
  let triangles=0;
  for(const surface of surfaces) {
    const p=surface.geometry.attributes.position;
    assert.ok(p.array.every(Number.isFinite));
    triangles+=p.count/3;
    surface.geometry.dispose();
  }
  surfaces[0].material.dispose();
  if(detail==='full') full=triangles;
  else assert.ok(triangles<full);
  console.log('1893 Marine Café',detail,triangles,'triangles, entrance, landing walk, hulls and ripples verified');
}
