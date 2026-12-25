// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {readFile} from 'node:fs/promises';
import { createFerrisRide } from '../renderers/web/js/ferris-ride-1893.js';
import { nearestFloor } from '../renderers/web/js/ride-walk.js';
import { floorsOf } from '../renderers/web/js/ride-floors.js';

// The station tests check the actual wheel and stair geometry. Use a
// recording drive here to isolate the interaction and the carried eye.
const e=3202.36,n=-11110.866;
const platforms=Array.from({length:6},(_,i)=>{
  const a=(i-2.5)*Math.PI/18;
  return {e:e+38.1*Math.sin(a),n:n+6.45,y:1.718+42.672-38.1*Math.cos(a)-2.7432};
});
const booth={e:3199,n:-11090,groundY:1.8};
function visit() {
  const state={...booth,yaw:0,pitch:0,flying:false};
  const walker={state, apply() {assert.ok([state.e,state.n,state.eyeY,state.pitch,state.yaw].every(Number.isFinite));}};
  let dock=0, last=null, releases=0;
  const drive={e,n,platforms,duration:1500,
    dock(t) { assert.ok(t>=dock && t<=1); dock=t; },
    release() { releases++; dock=0; },
    topTime(i) { return 1200+i; },
    ride(i,seconds,door) {
      assert.equal(dock,1);
      assert.ok(seconds>=0 && seconds<=this.duration);
      last={i,seconds,door};
      return {e:platforms[i].e,n,y:platforms[i].y+60*Math.sin(2*Math.PI*seconds/this.duration)**2};
    }
  };
  const options={hour:9.25,reduce:false,wheel:drive};
  const api=createFerrisRide({walker, wheel:()=>options.wheel, hour:()=>options.hour,
    eyeHeight:()=>1.65, reduce:()=>options.reduce});
  function go(p) {Object.assign(state,{e:p.e,n:p.n,groundY:p.y,eyeY:p.y+1.65});}
  return {api,options,go,state,get last(){return last;},get releases(){return releases;}};
}

// Kevin, 2026-12-25 ("walk around the vehicle like trains or the ferris wheel"): about the car as it goes round
for(const i of [0,3]) {
  const v=visit(), {api,go,state}=v;
  Object.assign(state,booth); assert.ok(api.act('pay')); go(platforms[i]); api.update(6); assert.ok(api.act('board'));
  assert.equal(api.walk({forward:1,strafe:0},.1,0),false,'not while stepping aboard');
  for(let k=0;k<60;k++) api.update(.1);
  assert.equal(api.phase,'riding');
  const box={e0:9,e1:-9,n0:9,n1:-9}, y0=state.eyeY, floor={floors:floorsOf('ferris')};
  let rose=0,jump=0,last=null,off=0;
  // out to the aisle, down it, back up it, across to the other side's window
  const legs=[[270,60],[180,60],[0,90],[180,45],[270,60]];
  for(const [way,ticks] of legs) for(let k=0;k<ticks;k++) {
    api.walk({forward:1,strafe:0,sprint:false},.1,way);
    assert.ok(api.update(.1));
    const de=state.e-platforms[i].e, dn=state.n-n;
    if(last) off=Math.max(off,nearestFloor(floor,de,dn).d);
    box.e0=Math.min(box.e0,de);box.e1=Math.max(box.e1,de);box.n0=Math.min(box.n0,dn);box.n1=Math.max(box.n1,dn);
    if(last) jump=Math.max(jump,Math.hypot(state.e-last.e,state.n-last.n));
    last={e:state.e,n:state.n}; rose=Math.max(rose,state.eyeY-y0);
  }
  assert.ok(api.walking && box.e0>-1.98 && box.e1<1.98 && box.n0>-4.11 && box.n1<4.11,'never through its glass '+JSON.stringify(box));
  assert.ok(off<.25,'round its chairs, not over them '+off);
  assert.ok(box.n1-box.n0>7 && box.e0<-1.5 && box.e1>1.5,'from end to end and to a window on either side '+JSON.stringify(box));
  assert.ok(rose>20 && jump<.2,'while it went round');
  assert.ok(api.act('finish')); for(let k=0;k<100;k++) api.update(.1);
  assert.ok(!api.active && !api.walking,'and off at the platform');
}

for(let i=0;i<6;i++) {
  const v=visit(), {api,go,state}=v;
  go(platforms[i]);
  assert.equal(api.act('board'),false);
  Object.assign(state,booth);
  assert.equal(api.prompt()?.action,'pay');
  assert.ok(api.act('pay'));
  assert.equal(api.act('pay'),false);
  assert.ok(!api.active && /Ticket/.test(api.prompt().label));
  assert.equal(api.act('board'),false);
  go(platforms[i]);
  api.update(4);
  assert.equal(api.act('board'),false);
  api.update(2);
  assert.ok(api.act('board') && api.active);
  assert.equal(v.last.door,'north');
  assert.equal(api.act('board'),false);
  api.update(1);
  assert.ok(state.n>n && state.n<platforms[i].n);
  api.update(4);
  assert.equal(v.last.door,null);
  state.yaw=.47;
  state.pitch=.21;
  api.update(25);
  assert.equal(v.last.i,i);
  assert.equal(v.last.seconds,375);
  assert.ok(Math.abs(state.eyeY-platforms[i].y-61.55)<1e-6);
  assert.ok(Math.abs(state.yaw-.47)<1e-6 && state.pitch===.21);
  api.update(0);
  assert.equal(v.last.seconds,375);
  if (i%2) {
    api.update(80);
    assert.equal(api.phase,'arrived');
    assert.ok(api.act('exit'));
  } else assert.ok(api.act('finish'));
  assert.equal(api.phase,'leaving');
  assert.equal(v.last.door,'south');
  assert.equal(v.last.seconds,1500);
  api.update(5);
  assert.ok(!api.active && api.phase==='idle');
  assert.equal(v.releases,1);
  assert.equal(state.e,platforms[i].e);
  assert.ok(Math.abs(state.n-(n-6.45))<1e-6);
  assert.ok(Math.abs(state.groundY-platforms[i].y)<1e-6);
}

{
  const v=visit(), {api,options,go,state}=v;
  options.hour=19;
  assert.equal(api.act('pay'),false);
  options.hour=12;
  state.flying=true;
  assert.equal(api.act('pay'),false);
  state.flying=false;
  assert.ok(api.act('pay'));
  go({e:e+100,n,y:1.8});
  api.update(8);
  assert.ok(!api.prompt() && v.releases===1);
  go(platforms[3]);
  api.update(6);
  assert.ok(api.act('board'));
  assert.ok(api.cancel());
  assert.ok(!api.active && state.n<n);
  assert.equal(api.cancel(),false);
}

{
  const v=visit(), {api,options,go,state}=v;
  options.reduce=true;
  assert.ok(api.act('pay'));
  go(platforms[2]);
  assert.ok(api.act('board'));
  assert.equal(v.last.seconds,1202);
  const y=state.eyeY;
  api.update(90);
  assert.equal(state.eyeY,y);
  assert.ok(api.act('finish'));
  assert.equal(api.phase,'idle');
  assert.ok(state.n<n);
}
// Repeat on the wheel's real decks, collision footprints and walker on
// a level test pad. Walk both flights, including the landing after release.
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`);
const THREE=await import('three');
const {createWalker}=await import('../renderers/web/js/walker.js');
const {createCustom}=await import('../renderers/web/js/ferris-wheel-1893.js');
const building=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url))).fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='ferris_wheel');
for(const tier of ['light','full']){
 const decks=[],footprints=[],ground=()=>1.718;
 const meshes=createCustom(building,ground,null,tier,{decks,footprints});
 const [station]=meshes;
 const w=station.userData.ferris;
 const camera=new THREE.PerspectiveCamera(65,1,.1,5000);
 const walker=createWalker({camera,terrain:{surfaceHeight:ground,walkHeight:ground,isWater:()=>false},spawn:{local_e:3199,local_n:-11090,yaw_deg:180},decks});
 walker.setContextFootprints(()=>footprints);
 const idle={forward:0,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};
 const s=walker.state;
 const api=createFerrisRide({walker,wheel:()=>w,hour:()=>9.25});
 // T-4563: follow the real menu actions from the matching booth at the
 // south exit, without going through a gate or paying from the wrong side.
 walker.teleport({local_e:3207.12,local_n:-11131,yaw_deg:31});
 assert.equal(api.prompt().action,'booth');
 assert.ok(!api.act('board') && !api.act('pay'));
 const windowAt=api.waypoint();
 assert.ok(api.act('booth'));
 assert.deepEqual([s.e,s.n],windowAt);
 assert.equal(api.prompt().action,'pay');
 assert.ok(!api.act('booth') && api.act('pay') && !api.act('pay'));
 assert.equal(api.prompt().action,'gate');
 const landing=api.waypoint();
 assert.ok(api.act('gate'));
 assert.deepEqual([s.e,s.n],landing);
 assert.ok(!api.act('board') && !api.act('gate') && !api.active);
 api.update(6);
 assert.ok(api.act('board') && api.active && !api.act('pay'));
 api.cancel();
 // The original last goal, east of the ticket seller, is also in reach.
 walker.teleport({local_e:3202,local_n:-11090,yaw_deg:180});
 assert.equal(api.prompt().action,'pay');
 walker.teleport({local_e:w.platforms[3].e,local_n:w.platforms[3].n,platformY:w.platforms[3].y});
 assert.equal(api.prompt().action,'booth');
 for(const [i,p] of w.platforms.entries()){
  walker.teleport({local_e:3199,local_n:-11090,yaw_deg:180});
  station.userData.advanceRide(110.4);
  assert.ok(api.act('pay'));
  walker.teleport({local_e:p.e,local_n:w.n+24,yaw_deg:180});
  for(let k=0;k<600 && s.n>p.n+.1;k++){
   const prev=s.n;
   walker.update(.04,{...idle,forward:1}); api.update(.04);
   assert.ok(prev>s.n,`blocked on approach ${i},${JSON.stringify(walker.enu)}`);
  }
  api.update(6);
  assert.ok(api.act('board'),`refused ${i},${JSON.stringify(walker.enu)}`);
  let height=0, sight=false;
  for(let k=0;k<570&&api.phase!=='arrived';k++){
    walker.update(.2,idle);api.update(.2);height=Math.max(height,s.eyeY);
    if (!sight && s.eyeY>81.29) {
      for(const mesh of meshes) mesh.updateMatrixWorld(true);
      for(const degrees of [-6,0,6]) {
        const b=-s.yaw+degrees*Math.PI/180;
        const ray=new THREE.Raycaster(new THREE.Vector3(s.e,s.eyeY,-s.n),
          new THREE.Vector3(Math.sin(b),-.15,-Math.cos(b)).normalize(),0,3);
        assert.equal(ray.intersectObjects(meshes,true).length,0,'clear view through passenger window');
      }
      sight=true;
    }
  }
  assert.ok(height>79 && sight);
  assert.equal(api.phase,'arrived');assert.ok(api.act('exit'));
  for(let k=0;k<50 && api.active;k++){walker.update(.1,idle);api.update(.1);}
  assert.equal(api.phase,'idle');
  assert.ok(Math.abs(s.groundY-p.y)<.001);
  for(let k=0;k<600 && s.n>w.n-22;k++){
   const prev=s.n;
   walker.update(.04,{...idle,forward:1}); api.update(.04);
   assert.ok(prev>s.n,`blocked on exit ${i},${JSON.stringify(walker.enu)}`);
  }

 }
}
console.log('1893 Ferris Wheel fare, six landings, two turns, early exit and reduced motion passed in Full and Light');
