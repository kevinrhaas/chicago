#!/usr/bin/env node
// T-4413 boats: the six 1893 lagoon boats (fair-boats-1893.js), each taken at the helm and each
// ridden with her boatman (fair-boats-helm-1893.js, boat-pilot.js, boat-captain.js), on the
// e1893 heightfield with the lagoon bridges and landings over the water.
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {loadHeightfield} from './measure_anchors.mjs';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/three.module.js',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:new URL('addons/'+s.slice(13),'${vendor}').href,shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const {createLandingPier}=await import('../renderers/web/js/landing-pier-1893.js');
const {fairCrossings}=await import('../renderers/web/js/fair-crossings-1893.js');
const {createFairBoatsHelm1893,FAIR_KINDS_1893,yawFor,bearingFor}=await import('../renderers/web/js/fair-boats-helm-1893.js');
const {createBoatPilot,blockedAt}=await import('../renderers/web/js/boat-pilot.js');
const field=await loadHeightfield('e1893_jackson_park');
const water=field.meta.water_surface_m;
const ground=(e,n)=>field.contains(e,n)?field.sample(e,n):5;
const terrain={surfaceHeight:ground,isWater:(e,n)=>ground(e,n)<water-.1};
let checks=0;
const ok=(v,m)=>{assert.ok(v,m);checks++;};
const pier=createLandingPier('light',null);
const crossings=fairCrossings(ground,null,'light');
const decks=[...pier.decks,...crossings.decks];
// T-4407: the study's two parked lagoon launches were taken out (the register's five run the circuit)
ok(pier.boats.length===4,'four lagoon boats');
for(const k of Object.keys(FAIR_KINDS_1893))for(const b of [0,90,213])ok(Math.abs(bearingFor(FAIR_KINDS_1893[k].bow,yawFor(FAIR_KINDS_1893[k].bow,b))-b)<1e-9,'yaw round trip');
let pilot=null;
const helm=createFairBoatsHelm1893({boats:pier.boats,terrain,water,decks:()=>decks,pilot:()=>pilot});
pilot=createBoatPilot({nav:()=>null,ground:()=>-9,standable:(e,n)=>!terrain.isWater(e,n),say:()=>{},reducedMotion:()=>true});
const cam={position:{x:0,y:0,z:0}};
const at=(e,n)=>{cam.position.x=e;cam.position.z=-n;};
const acts=()=>helm.thing.actions[helm.thing.state];
const step=(n)=>{for(let i=0;i<n;i++){pilot.update(.1);pier.update(.1);helm.update(.1,cam);}};
for(const b of helm.boats){
  // Each boat lies afloat and clear at her own place.
  const c=helm.craftOf(b);
  ok(!blockedAt(c.rules.nav(),c,b.pose.e,b.pose.n,b.pose.bearing,{ground:c.rules.ground}),`${b.id} lies aground or across a bridge`);
  at(b.pose.e+3,b.pose.n);
  helm.update(.1,cam);
  ok(acts().map(a=>a.id).join()==='pilot,ride',`${b.id}: both helm and ride offered`);
  // Ride: her boatman takes her out and brings her back.
  const ride=acts().find(a=>a.id==='ride');
  ok(ride.refuse()===null,`${b.id}: ride refused: ${ride.refuse()}`);
  const home={...b.pose};
  ride.steps[0].run(0);
  ok(pilot.captained,`${b.id}: not riding`);
  helm.update(.1,cam);
  ok(acts().some(a=>a.id==='helm'),`${b.id}: riding, the helm is not offered`);
  let far=0;
  for(let i=0;i<9000&&pilot.captainPhase!=='moored';i++){step(1);at(b.pose.e,b.pose.n);far=Math.max(far,Math.hypot(b.pose.e-home.e,b.pose.n-home.n));}
  console.log(b.id,'out',far.toFixed(0),'m',pilot.captainPhase);
  ok(far>25&&pilot.captainPhase==='moored',`${b.id}: out ${far.toFixed(0)} m, ${pilot.captainPhase}`);
  ok(Math.hypot(b.pose.e-home.e,b.pose.n-home.n)<.5,`${b.id}: not back at her place`);
  ok(Math.abs(b.mesh.position.x-b.pose.e)<1e-6&&Math.abs(-b.mesh.position.z-b.pose.n)<1e-6,'mesh follows');
  pilot.leave();
  helm.update(.1,cam);
  // At the helm: way on, and she answers.
  ok(acts()[0].refuse()===null,'helm refused');
  acts()[0].steps[0].run(0);
  ok(pilot.active&&!pilot.captained,'at the helm');
  const from={...b.pose};
  for(let i=0;i<80;i++){pilot.drive({forward:.8,strafe:.3});step(1);}
  ok(Math.hypot(b.pose.e-from.e,b.pose.n-from.n)>3||pilot.blocked,`${b.id}: does not answer the helm`);
  pilot.leave();
  // Far off, she is back at her place.
  at(b.pose.e+900,b.pose.n+900);step(2);
  ok(Math.hypot(b.pose.e-home.e,b.pose.n-home.n)<1e-6,`${b.id}: not home again`);
}
console.log(`test_fair_boats_helm_1893: ${checks} checks passed`);
