#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// The inlet exhibit, its slip crossing the Weather Bureau walk, and the lake bank.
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
const station=sites.find(b=>b.id==='life_saving'), tower=sites.find(b=>b.id==='lighthouse');
assert.equal(context.date.slice(0,10),'1893-07-01');
for(const item of [station,tower]) {
  for(const id of ['official_views_columbian_1893','bancroft_1893_lifesaving']) assert.ok(item.source_ids.includes(id),id);
}
const [,rear,a,b]=station.parts[0].pts;
const at=(x,z)=>[0,1].map(i=>a[i]+(b[i]-a[i])*x/22.45+(rear[i]-a[i])*z/11.91);
const [e,n]=tower.parts[1].pts.reduce(([x,z],[u,v],i,p)=>[x+u/p.length,z+v/p.length],[0,0]);
const EN=([x,z],y)=>new T.Vector3(x,y,-z);
const down=new T.Vector3(0,-1,0);
const move={forward:1,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};
let full;
for(const detail of ['full','light']) {
  const {pieces,decks,footprints}=await createFairDistricts(
    [{year:'1893',buildings:[station,tower]}],field.sample,null,detail);
  const surfaces=pieces.map(p=>p.piece);
  const ray=(point,v=down)=>new T.Raycaster(point,v).intersectObjects(surfaces,false)[0];
  const pick=hit=>pieces.find(p=>p.piece===hit.object).pick(hit.faceIndex).id;
  const slip=decks.find(d=>d.id==='life_saving:launchway');
  assert.ok(slip);
  // The shaft reaches the published approximate height, but the legs
  // leave real gaps. A square pavilion under the tower would stop this ray.
  const top=ray(EN([e,n],45));
  assert.equal(pick(top),'lighthouse');
  assert.ok(Math.abs(top.point.y-field.sample(e,n)-30.48)<.01);
  const hole=ray(EN([e-6,n+2.7],field.sample(e,n)+2),new T.Vector3(1,0,0));
  assert.ok(!hole || hole.distance>11,'open framework');
  for (const x of [6.5,10.4]) {
    // Stand on each track and look into the station at both jambs and up.
    for (const [u,y] of [[0,0],[-.65,0],[.65,0],[0,.8]]) {
      const eye=EN(at(x,-2),field.sample(...a)+1.7);
      const hit=ray(eye,EN(at(x+u,0),eye.y+y).sub(eye).normalize());
      assert.ok(hit && hit.distance>2.1 && hit.distance<5.9,'closed recess at '+x);
      assert.equal(pick(hit),'life_saving');
    }
  }
  // Compare the surface underfoot against actual triangles, including
  // the start of the grade and its last section over open water.
  for (let z=-.4;z>-47;z-=.2) {
    const q=at(8.46,z), hit=ray(EN(q,4));
    const h=slip.heightAt(...q);
    assert.ok(hit && Math.abs(hit.point.y-h)<.002,'slip mismatch '+z);
    assert.ok(h>field.sample(...q) && h>lake,'buried slip '+z);
  }
  assert.ok(terrain.isWater(...at(8.46,-46)));
  for (const [x,z] of [[3.37,-44],[13.58,-45]]) {
    assert.ok(terrain.isWater(...at(x,z)));
    const boat=ray(EN(at(x,z),lake+2));
    assert.ok(boat && boat.point.y>lake && boat.point.y<lake+.35,'open boat');
  }
  // A transverse section on the lake side must follow the terrain down
  // into wet ground. No gravel hanging above the slope.
  let wet=0, dry=0;
  for (let x=e+34;x<=e+84;x+=.2) {
    const hit=ray(EN([x,n-16],4));
    if (!hit || pick(hit)!=='lighthouse') continue;
    const gap=hit.point.y-field.sample(x,n-16);
    assert.ok(gap>-.03 && gap<.16,'facing above ground '+gap);
    if (hit.point.y>lake) dry++; else wet++;
  }
  assert.ok(wet && dry>14,'shoreline transition');
  const walker=createWalker({camera:new T.PerspectiveCamera(65,1,.1,5000),terrain,decks,footprints,
    spawn:{local_e:e,local_n:n+9,yaw_deg:0}});
  function walk(from,to) {
    const [x,y]=from;
    walker.teleport({local_e:x,local_n:y,yaw_deg:Math.atan2(to[0]-x,to[1]-y)*180/Math.PI});
    const s=walker.state;
    const distance=()=>Math.hypot(s.e-to[0],s.n-to[1]);
    while(distance()>.2) {
      const d=distance(), prev=s.groundY;
      walker.update(.05,move);
      assert.ok(distance()<d-.03 && Math.abs(prev-s.groundY)<.2 && !s.flying,'blocked or stepped off');
    }
  }
  walk(at(8.45,-1),at(8.45,-46.4));
  walk(at(8.45,-46.4),at(8.45,-1));
  walk(at(-6.1,-1.7),at(15.7,-24.6));
  walk([e-7,n+2.7],[e+7,n+2.7]);
  let triangles=0;
  for (const mesh of surfaces) {
    const attr=mesh.geometry.attributes;
    assert.ok(attr.position.array.every(Number.isFinite));
    triangles+=attr.position.count/3;
    mesh.geometry.dispose();
  }
  surfaces[0].material.dispose();
  if (detail==='full') full=triangles;
  else assert.ok(triangles<full);
  console.log('1893 North Inlet',detail,triangles,'triangles, both slip directions, Weather Bureau walk, shore and tower verified');
}
