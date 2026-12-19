#!/usr/bin/env node
// T-4413 boats: a 1933 lagoon launch and the Water Gate gondola taken at the helm
// (lagoon-helm-1933.js through boat-pilot.js), on the real heightfield, bridges and landings.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {register} from 'node:module';
import {loadHeightfield} from './measure_anchors.mjs';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/three.module.js',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:new URL('addons/'+s.slice(13),'${vendor}').href,shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const {lagoonBoats}=await import('../renderers/web/js/lagoon-boats-1933.js');
const {lagoonBridge}=await import('../renderers/web/js/north-bridge-1933.js');
const {createLagoonHelm,waterObstacles,SCIENCE_OPENING}=await import('../renderers/web/js/lagoon-helm-1933.js');
const {createBoatPilot,blockedAt}=await import('../renderers/web/js/boat-pilot.js');
const field=await loadHeightfield('e1933_burnham_park');
const water=field.meta.water_surface_m, ground=field.sample;
const terrain={surfaceHeight:ground,isWater:(e,n)=>ground(e,n)<water-.1};
const city=JSON.parse(readFileSync(new URL('../data/context/1933.json',import.meta.url)));
let checks=0;
const ok=(v,m)=>{assert.ok(v,m);checks++;};

const lagoon=lagoonBoats(ground,null,'light');
const control=lagoonBoats(ground,null,'light').fairService;   // the same timetable, never touched
const bridges=[city.north_bridge,...city.lagoon_bridges].map(b=>lagoonBridge(b,ground,null,'light'));
const decks=[...lagoon.decks,...bridges.map(b=>b.deck)];
const obstacles=waterObstacles(decks,(e,n)=>ground(e,n)<water-.1);
ok(obstacles.some(o=>o.id==='science_bridge_1933:w')&&obstacles.some(o=>o.id==='science_bridge_1933:e'),'Science Bridge cut at its launch opening');
ok(obstacles.some(o=>o.id==='north_bridge_1933'&&o.kind==='low_bridge'),'North Bridge over the water is solid');
ok(obstacles.some(o=>o.kind==='landing'),'landing floats are solid');

const said=[];
let pilot=null;
const helm=createLagoonHelm({lagoon,terrain,water,decks:()=>decks,pilot:()=>pilot});
pilot=createBoatPilot({nav:()=>null,ground:()=>-99,standable:(e,n)=>!terrain.isWater(e,n),say:t=>said.push(t),reducedMotion:()=>true});
const cam={position:{x:0,y:0,z:0}};
const at=(e,n)=>{cam.position.x=e;cam.position.z=-n;};
const line=lagoon.fairService, cars=line.cars();
const science=cars.find(c=>c.id==='lagoon_shuttle_science');
// Run the timetable till the Science launch lies at her landing.
for(let i=0;i<2000&&!(science.stop&&science.speed===0);i++){line.update(.5);control.update(.5);}
ok(science.stop,'science launch at her landing');
at(science.stop.e,science.stop.n);
helm.update(.1,cam);
ok(helm.thing.state==='here'&&Math.hypot(helm.thing.at[0]-science.e,helm.thing.at[1]-science.n)<.01,'Take the helm stands at the launch by the landing');
ok(helm.thing.actions.here[0].label==='Take the helm','its action');
ok(helm.thing.actions.here[0].refuse()===null,'nothing refuses at the landing');
helm.thing.actions.here[0].steps[0].run(0);
ok(pilot.active&&pilot.craft.id==='lagoon_shuttle_science','at her helm');
ok(pilot.craft.rules&&pilot.nav===undefined,'the craft brings her own rules');
helm.update(.1,cam);
ok(helm.thing.state==='aboard','the thing is aboard');
const boat=lagoon.boats.find(b=>b.car.id==='lagoon_shuttle_science');
ok(boat.away,'she is off her times');
// The timetable goes on without her: every other boat keeps the control's times.
const step=(dt)=>{line.update(dt);control.update(dt);pilot.update(dt);helm.update(dt,cam);};
const sameTimes=()=>cars.every((c,i)=>c===science||(Math.abs(c.e-control.cars()[i].e)<1e-6&&Math.abs(c.n-control.cars()[i].n)<1e-6));
// Steer: way on, head for the Science Bridge opening and through it, northward.
const target=[(SCIENCE_OPENING.e[0]+SCIENCE_OPENING.e[1])/2,-2905];
const pose=()=>pilot.craft.pose;
function steerTo([e,n],secs){
  for(let i=0;i<secs*10;i++){
    const p=pose(), want=(Math.atan2(e-p.e,n-p.n)*180/Math.PI+360)%360;
    const err=((want-p.bearing+540)%360)-180;
    const intent={forward:Math.hypot(e-p.e,n-p.n)>6?.7:-.2,strafe:Math.max(-1,Math.min(1,err/20))};
    pilot.drive(intent);
    step(.1);
    ok(!terrain.isWater||terrain.isWater(p.e,p.n),'afloat');
    if(Math.hypot(e-p.e,n-p.n)<5)return true;
  }
  return false;
}
{
  // Clear of the float first, straight ahead along her berth, as her own pilot does.
  const p=pose(), ahead=[p.e+Math.sin(p.bearing*Math.PI/180)*22,p.n+Math.cos(p.bearing*Math.PI/180)*22];
  ok(steerTo(ahead,60),'clear of the landing: '+pilot.blocked);
}
ok(steerTo([2176.3,-2955],160),'out from the landing to the bridge: '+pilot.blocked+' '+JSON.stringify(pose()));
ok(steerTo(target,120),'through the Science Bridge opening');
ok(pose().n>-2915,'north of the bridge');
ok(sameTimes(),'the other boats kept their times');
// The rules never let her lie anywhere that is not afloat and clear.
const craft=pilot.craft;
ok(!blockedAt(craft.rules.nav(),craft,pose().e,pose().n,pose().bearing,{ground:craft.rules.ground,hulls:craft.rules.hulls}),'she lies clear');
// A pile bent beside the opening holds her: aim at the bridge west of the opening.
const westOfOpening=blockedAt(craft.rules.nav(),craft,2160,-2930,0,{ground:craft.rules.ground});
ok(westOfOpening&&/bridge|landing|bank|shallow/.test(westOfOpening),'the bridge off the opening stops her: '+westOfOpening);
// Ashore: put down on dry ground or a deck; she lies there while the visitor is near.
helm.thing.actions.aboard[0].steps[0].run(0);
ok(!pilot.active,'ashore');
helm.update(.1,cam);
ok(helm.isAway(boat),'left where she lies');
const lies=[science.e,science.n];
for(let i=0;i<50;i++)step(.2);
ok(Math.hypot(science.e-lies[0],science.n-lies[1])<1e-6,'she lies still while the visitor is near');
// Far away, she takes up her times again.
at(3400,-6800);
for(let i=0;i<20;i++)step(.5);
ok(!helm.isAway(boat)&&!boat.away,'back on her times');
const k=cars.indexOf(science);
ok(Math.hypot(science.e-control.cars()[k].e,science.n-control.cars()[k].n)<1e-6,'at her own slot again');

// The gondola at the Water Gate, at her oar.
const gondola=cars.find(c=>c.word==='gondola');
for(let i=0;i<2000&&!(gondola.stop&&gondola.speed===0);i++){line.update(.5);}
at(gondola.stop.e,gondola.stop.n);
helm.update(.1,cam);
ok(helm.thing.name.toLowerCase().includes('gondola'),'the gondola offered');
helm.thing.actions.here[0].steps[0].run(0);
ok(pilot.craft.kind==='gondola'&&pilot.craft.helm.x<0,'at her oar on the stern deck');
for(let i=0;i<60;i++){pilot.drive({forward:.8,strafe:0});step(.1);}
ok(pilot.speed>.3,'the gondola makes way: '+pilot.speed.toFixed(2));
const g=lagoon.boats.find(b=>b.car===gondola);
ok(g.oar&&Math.abs(g.oar.rotation.y)+Math.abs(g.oar.rotation.x)>0,'her oar works');
pilot.leave();
ok(!pilot.active,'ashore from the gondola');
console.log(`test_lagoon_helm_1933: ${checks} checks passed`);
