#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4667. Check the shared crowd posts against the actual fair counters.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';
import {
  gameStations1933, gameOperatorsOpen1933, signalGameOperator1933,
} from '../renderers/web/js/game-stations-1933.js';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`
export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const T=await import('three');
const {createFairPeople1933}=await import('../renderers/web/js/fair-people-1933.js');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const doc=JSON.parse(readFileSync(new URL('../data/context/1933.json',import.meta.url)));
const games=doc.fair_districts.flatMap(d=>d.buildings).find(s=>s.id==='midway_games');
const field=await loadHeightfield('e1933_burnham_park');
const posts=gameStations1933(games);
assert.equal(posts.length,24);
assert.equal(new Set(posts.map(p=>p.id)).size,24);

let hour=12;
const people=createFairPeople1933(()=>hour,[],field.sample,{games});
const staff=people.outdoors({e:2150,n:-4404},35,100);
assert.equal(staff.length,24);
for (const [h,open] of [[3,false],[8.5,false],[8.75,true],[17,true],[23.9,true],[24,false]]) {
  hour=h;
  assert.equal(gameOperatorsOpen1933(h),open);
  assert.equal(people.outdoors({e:2150,n:-4404},35,100).length,open?24:0);
}
hour=12;
for (const p of staff) {
  assert.equal(p.task,'usher');
  assert.equal(p.role,'vendor');
  assert.ok(p.look1933 && p.asset_id);
  const gesture=p.taskSite.gesture;
  assert.equal(gesture(12),undefined);
  signalGameOperator1933(games,p.record.id);
  assert.equal(gesture(12),0);
  assert.equal(gesture(13),.5);
  assert.equal(gesture(14),undefined);
}

// The moving entrance queues and stationary game posts share one crowd source.
const {gateQueues1933}=await import('../renderers/web/js/gate-arrivals-1933.js');
let seconds=0;
const mixed=createFairPeople1933(()=>12,gateQueues1933(),field.sample,{games,now:()=>seconds});
const snapshot=()=>mixed.outdoors({e:2150,n:-4404},Infinity,Infinity);
const before=snapshot();
seconds=20;
const after=snapshot();
const positions=rows=>rows.filter(p=>p.record.line).map(p=>[p.person,p.at]);
assert.ok(positions(before).length);
assert.notDeepEqual(positions(before),positions(after));
for(const rows of [before,after]){
  assert.deepEqual(rows.filter(p=>p.site==='Midway games').map(p=>p.at),staff.map(p=>p.at));
}

for (const detail of ['full','light']) {
  const district=await createFairDistricts([{year:'1933',buildings:[games]}],field.sample,null,detail);
  const pieces=district.pieces.map(p=>p.piece);
  for (const mesh of pieces) mesh.material.side=T.DoubleSide;
  const ray=new T.Raycaster(), down=new T.Vector3(0,-1,0);
  function hit(pos,direction,range) {
    ray.set(pos,direction);
    ray.far=range;
    return ray.intersectObjects(pieces,false)[0];
  }
  for (const {id,xy} of posts) {
    const p=staff.find(o=>o.record.id===id);
    const {e,n,heading_deg}=p.at, a=heading_deg*Math.PI/180;
    const feet=new T.Vector3(e,p.floor,-n);
    const [x,y]=xy(0,2.05);
    const sight=new T.Vector3(x-e,0,n-y).normalize();
    assert.ok(sight.dot(new T.Vector3(Math.sin(a),0,-Math.cos(a)))>.999,id+' faces player');
    const floor=hit(feet.clone().addScaledVector(down,-.16),down,.18);
    assert.ok(floor && Math.abs(floor.distance-.16)<.004,id+' floor');
    for(const dx of [-.24,0,.24]) for(const dz of [-.23,0,.23]) {
      assert.ok(!hit(feet.clone().add(new T.Vector3(dx,1.95,dz)),down,1.91),id+' standing room');
    }
    for(const h of [1.45,1.56,1.7,1.8]) {
      const eye=new T.Vector3(x,field.sample(x,y)+1.65,-y);
      const dir=feet.clone().add(new T.Vector3(0,h,0)).sub(eye);
      const obstacle=hit(eye,dir.clone().normalize(),dir.length());
      assert.ok(!obstacle,id+' line of sight at '+h+' m');
    }
  }
  console.log(detail,staff.length,'game operators face their players in clear, supported positions');
}
