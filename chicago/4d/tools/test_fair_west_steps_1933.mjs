#!/usr/bin/env node
/** Walk the full seating aisles up and down and enter the Indiana porch. */
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {loadHeightfield} from './measure_anchors.mjs';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE=await import('three');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const {createWalker}=await import('../renderers/web/js/walker.js');
const doc=name=>JSON.parse(fs.readFileSync(new URL('../data/'+name+'/1933.json',import.meta.url)));
const scene=doc('scenes'), field=await loadHeightfield(scene.terrain_epoch);
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,isWater:(e,n)=>!field.contains(e,n)||field.sample(e,n)<=field.meta.water_surface_m};
const buildings=doc('context').fair_districts.flatMap(d=>d.buildings).filter(r=>
 ['pageant_grandstand','pageant_stage','pageant_stage_north','pageant_stage_south','lincoln_group_cabins','administration_1933'].includes(r.id));
const cabin=buildings.find(b=>b.id==='lincoln_group_cabins').parts[1];
const mix=(a,b,t=.5)=>a.map((v,k)=>v+t*(b[k]-v));
for(const tier of ['full','light']) {
 const {footprints,decks,pieces}=await createFairDistricts([{year:'1933',buildings}],field.sample,null,tier);
 // context.js guards 1933 steps when it combines the fair layers.
 for(const deck of decks) if(deck.kind==='step')deck.noFall=true;
 const camera=new THREE.PerspectiveCamera(50,1,.05,120);
 const walker=createWalker({camera,terrain,decks,spawn:scene.spawn});
 walker.setContextFootprints(()=>footprints);
 const move={forward:1,strafe:0,yawDelta:0,pitchDelta:0,flying:false,clearLook(){}};
 const start=(p,q)=>walker.teleport({local_e:p[0],local_n:p[1],yaw_deg:Math.atan2(q[0]-p[0],q[1]-p[1])*180/Math.PI});
 const dist=p=>Math.hypot(walker.state.e-p[0],walker.state.n-p[1]);
 for(let k=1;k<=3;k++) {
  const rows=decks.filter(r=>r.id.startsWith('pageant_grandstand:aisle:'+k+':'));
  assert.equal(rows.length,30);
  for(const {pts,y,id,kind} of rows) {
   assert.equal(kind,'step');
   const [x,n]=mix(mix(pts[0],pts[2]),mix(pts[1],pts[3]));
   const hit=new THREE.Raycaster(new THREE.Vector3(x,y+.08,-n),new THREE.Vector3(0,-1,0))
     .intersectObjects(pieces.map(p=>p.piece),false)[0];
   assert(hit && Math.abs(y-hit.point.y)<.001,id+' rendered height');
   assert(Math.abs(walker.surfaceAt(x,n)-y)<.001,id+' walk height');
  }
  // Sprint directly at both edges of each aisle and at the rear wall. The
  // collision projection should keep the capsule clear of the benches.
  for(const index of [0,1,8,17,29]) for(const side of [-1,1]){
    const [a,b,c,d]=rows[index].pts, left=mix(a,d), right=mix(b,c), center=mix(left,right);
    start(center,side===1?right:left);
    move.forward=1;move.sprint=true;
    for(let i=0;i<5;i++) walker.update(.05,move);
    assert(dist(center)<.42,'keep off seat banks at row '+index+' in aisle '+k);
  }
  const toe=mix(...rows[0].pts.slice(0,2)),end=mix(...rows.at(-1).pts.slice(2));
  const p=mix(toe,end,-.03);
  for(const sprint of [false,true]) {
   start(p,end);
   move.sprint=sprint;
   const seen=new Set();
   for(const direction of [1,-1]){
    move.forward=direction;
    for(let i=0;i<(sprint?69:150);i++){
     const old=walker.state.groundY;
     walker.update(.05,move);
     const h=walker.state.groundY;
     assert(Math.abs(h-old)<.35,'one safe step');
     if(h>field.sample(...p)+.05)seen.add(h);
     if(direction<0 && dist(p)<.35)break;
    }
    if(direction>0){
     assert(dist(end)<.52,'reach the last row of aisle '+k);
     assert(Math.abs(walker.state.groundY-rows.at(-1).y)<.001,'stay at the rear wall');
     assert.equal(seen.size,30,'tread count going up');
     seen.clear();
    } else {
     assert(dist(p)<.35,'return to grade at aisle '+k);
     assert(Math.abs(walker.state.groundY-field.sample(...p))<.001);
     assert(seen.size>=29,'tread count going down');
    }
   }
  }
 }
 const [a,b,c,d]=cabin.pts;
 for(const t of [.18,.5,.82]){
  const edge=mix(a,b,t),back=mix(d,c,t),p=mix(edge,back,-.2);
  start(p,back);move.forward=1;move.sprint=false;
  for(let i=0;i<20;i++)walker.update(.035,move);
  assert(dist(edge)>1.12&&dist(edge)<1.27,'walk under porch up to the actual wall');
  move.forward=-1;
  for(let i=0;i<15;i++)walker.update(.035,move);
  assert(dist(p)<.23,'return from porch');
 }
 const stoop=decks.find(d=>d.id==='administration_1933:stoop');
 assert(stoop,'Administration entrance has a step');
 for(const t of [.415,.5,.585]) {
  const [a,b,c,d]=stoop.pts, toe=mix(a,b,t), wall=mix(d,c,t), p=mix(toe,wall,-1);
  const [e,n]=mix(toe,wall,.25);
  const hit=new THREE.Raycaster(new THREE.Vector3(e,stoop.y+.08,-n),new THREE.Vector3(0,-1,0))
    .intersectObjects(pieces.map(p=>p.piece),false)[0];
  assert(hit && Math.abs(hit.point.y-stoop.y)<.001,'rendered Administration step');
  for(const sprint of [false,true]) {
   start(p,wall);move.forward=1;move.sprint=sprint;
   for(let i=0;i<19;i++)walker.update(.035,move);
   assert(dist(wall)>.2 && dist(wall)<.65,'stop outside the door');
   assert(Math.abs(walker.state.groundY-stoop.y)<.001,'step up onto Administration stoop');
   move.forward=-1;
   for(let i=0;i<19&&dist(p)>.22;i++)walker.update(.035,move);
   assert(dist(p)<.23,'step back down');
   assert(Math.abs(walker.state.groundY-field.sample(walker.state.e,walker.state.n))<.001);
  }
 }
 console.log(tier,'three 30-row aisles, three porch bays and three Administration doors');
}
