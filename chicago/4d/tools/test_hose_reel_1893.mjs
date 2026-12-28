#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4716. Check the first visible surfaces from the public apron in both tiers.
import { loadHeightfield } from './measure_anchors.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if (s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if (s.startsWith("three/addons/")) return {url:"${vendor}addons/"+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);
const THREE=await import('three');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const city=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url)));
const hall=city.fair_districts.flatMap(d=>d.buildings).find(site=>site.id==='machinery_hall');
const [a,b,,d]=hall.parts[0].pts;
const scene=JSON.parse(await readFile(new URL('../data/scenes/1893.json',import.meta.url)));
const field=await loadHeightfield(scene.terrain_epoch);
const datum=Math.max(...hall.parts.flatMap(p=>p.pts.map(point=>field.sample(...point))));
const axis=([e,n])=>new THREE.Vector3(e-a[0],0,a[1]-n).normalize();
const right=axis(b), inward=axis(d);
const at=(x,y,z)=>new THREE.Vector3((a[0]+b[0])/2,datum+y,-(a[1]+b[1])/2)
  .addScaledVector(right,x).addScaledVector(inward,z);
const eye=at(7.55,0,-.6);
eye.y=field.sample(eye.x,-eye.z)+1.68;

const {createWalker}=await import('../renderers/web/js/walker.js');
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,
  isWater:(e,n)=>field.sample(e,n)<=field.meta.water_surface_m};
for(const detail of ['full','light']) {
  const {pieces,footprints,decks}=await createFairDistricts([{year:'1893',buildings:[hall]}],field.sample,null,detail);
  const walker=createWalker({camera:new THREE.PerspectiveCamera(),terrain,decks});
  walker.setContextFootprints(()=>footprints);
  const start=at(7.55,0,-3.6);
  walker.teleport({local_e:start.x,local_n:-start.z});
  const p=walker.state;
  for(let step=0;step<100;step++) {
    const de=eye.x-p.e, dn=-eye.z-p.n;
    if(Math.hypot(de,dn)<.05) break;
    walker.update(.02,{forward:1,strafe:0,flying:false,pitchDelta:0,clearLook(){},
      yawDelta:-Math.atan2(de,dn)-p.yaw});
  }
  assert.ok(!p.flying && Math.hypot(eye.x-p.e,eye.z+p.n)<.05,'reach the exterior view on foot');
  const reached=new THREE.Vector3(p.e,p.eyeY,-p.n);
  const [{piece,pick}]=pieces;
  const visible=(x,y,z,label,tolerance=.009)=>{
    const aim=at(x,y,z);
    const [hit]=new THREE.Raycaster(reached,aim.clone().sub(reached).normalize()).intersectObject(piece);
    assert.ok(hit,label+' visible from court');
    assert.equal(pick(hit.faceIndex).id,hall.id);
    assert.ok(hit.point.distanceTo(aim)<tolerance,label+' hidden or moved');
  };
  for(const h of [1.90,7.02]){
    visible(-3.59,h+.017,10.43,'brass hub');
    visible(-3.545,h+.174,10.57,'wound hose');
    visible(-4.095,h+.45,10.439,'standpipe');
  }
  visible(-3.408,1.305,10.698,'nozzle',.037);
  visible(-4.095,.725,10.439,'foot of riser');
  visible(-4.095,8.56,10.439,'upper riser');
  console.log(detail,'Machinery Hall floor and gallery hose reels, nozzle and riser in view');
}
