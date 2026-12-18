#!/usr/bin/env node
// T-4412: the 1893 Midway's Ice Railway and Captive Balloon stay in their
// lots, clear of every traced concession, and run as rides a visitor can
// board, ride with the crew, and take the brake or the winch of.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';

const root=new URL('../',import.meta.url);
const web=new URL('renderers/web/',root).href;
const three=web+'vendor/three-0.185.1/three.module.js';
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three') return {url:'${three}',shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const { iceRailway, captiveBalloon, ICE_RAILWAY, CAPTIVE_BALLOON }=await import(web+'js/midway-rides-1893.js');
const midway=JSON.parse(readFileSync(new URL('data/traces/fairgrounds/1893/midway.json',root)));

const inside=(e,n,pts)=>{let c=false;for(let i=0,j=pts.length-1;i<pts.length;j=i++){
  const [xi,yi]=pts[i],[xj,yj]=pts[j];
  if((yi>n)!==(yj>n) && e<(xj-xi)*(n-yi)/(yj-yi)+xi)c=!c;}return c;};
const lots=midway.buildings.flatMap(b=>b.parts.filter(p=>p.pts?.length>2).map(p=>({id:b.id,pts:p.pts})));
assert.ok(lots.length>60,'the traced Midway lots are read');

function build(fn,id,light) {
  const v=[], decks=[]; let ride;
  const api={light,decks,ground:()=>0,draw:()=>{},
    vertex:(p,y)=>v.push([p[0],p[1],y]),
    strip:(a,b,y0,y1)=>{v.push([a[0],a[1],y0],[b[0],b[1],y1]);},
    addService:(service,meshes)=>{ride={service,meshes};}};
  fn({id,parts:[]},0,api);
  return {v,decks,ride};
}
const rides={
  ice:{fn:iceRailway,id:'midway_35',box:[3115,3243.5,-11187,-11157]},
  balloon:{fn:captiveBalloon,id:'midway_8',box:[2888.5,2956.5,-11094,-11011]},
};
for(const [name,{fn,id,box}] of Object.entries(rides)) {
  const full=build(fn,id,false), light=build(fn,id,true);
  assert.ok(light.v.length<full.v.length,name+': the light tier draws less');
  for(const [e,n] of full.v){
    assert.ok(e>=box[0]&&e<=box[1]&&n>=box[2]&&n<=box[3],`${name}: ${e.toFixed(1)}, ${n.toFixed(1)} outside its lot`);
    for(const lot of lots)assert.ok(!inside(e,n,lot.pts),`${name}: ${e.toFixed(1)}, ${n.toFixed(1)} inside ${lot.id}`);
  }
  assert.ok(full.decks.length>=2,name+': a platform to board from');
  assert.equal(full.ride.service.stops.length,1);
  for(const m of full.ride.meshes)assert.ok(m.geometry.getAttribute('_confidence'),name+': confidence attribute');
  rides[name].ride=full.ride.service;
}

// The Ice Railway: two trains share the loop and never meet.
{
  const s=rides.ice.ride, cars=()=>s.cars();
  assert.equal(cars().length,2);
  let arrivals=0, fastest=0, was=cars().map(c=>!!c.stop);
  for(let i=0;i<12000;i++){
    s.update(.1);
    const [a,b]=cars();
    assert.ok(Math.hypot(a.body.e-b.body.e,a.body.n-b.body.n)>8 || Math.abs(a.body.y-b.body.y)>1.2,'the trains keep apart at '+(i/10)+' s');
    cars().forEach((c,j)=>{fastest=Math.max(fastest,c.speed);if(c.stop&&!was[j])arrivals++;was[j]=!!c.stop;});
  }
  assert.ok(arrivals>=15,'trains come in to the platform: '+arrivals);
  assert.ok(fastest>6 && fastest<12,'the descent runs fast but not wild: '+fastest.toFixed(1));
  s.waitFor('ice_railway');
  const car=cars().find(c=>c.stop);
  assert.ok(car,'a train waits at the platform');
  assert.ok(Math.hypot(car.e-s.stops[0].e,car.n-s.stops[0].n)<8,'the seat is in reach of the platform');
  s.hold(car.id,true);s.riding(car.id,true);s.hold(car.id,false);
  // The driver's place (fair-transit-1933.js line.driver, T-4413): offered, taken, driven, given back.
  const d=s.driver, offer=d.controls(car.id);
  assert.ok(offer && /brake/.test(offer.label) && /brakeman/.test(offer.gave),'the brake is offered: '+JSON.stringify(offer));
  assert.ok(d.take(car.id)!==false,'the visitor takes the brake');
  let home=false, slowed=false;
  for(let i=0;i<3000;i++){
    const r=d.drive(car.id,{throttle:car.speed>5?-1:0,steer:0},.1);
    assert.ok(r && Number.isFinite(r.speed),'the brake answers with the speed');
    if(car.speed>5)slowed=true;
    s.update(.1);
    if(i>300&&car.stop){home=true;break;}
  }
  assert.ok(home && slowed,'braked round and back to the platform');
  // Getting off from the brake between stations: the brakeman takes it at once (speed 0).
  assert.equal(d.drive(car.id,{throttle:-1,noBack:true},.1).speed,0);
  d.give(car.id);
  assert.equal(d.drive(car.id,{throttle:1},.1),null,'handed back, the keys no longer work it');
  assert.ok(ICE_RAILWAY.loop_m>255 && ICE_RAILWAY.loop_m<275,'about 875 ft of track');
}
// The Captive Balloon: up to 1,493 ft and down; the winch at the visitor's call.
{
  const s=rides.balloon.ride, car=s.cars()[0];
  let top=0, back=false;
  for(let i=0;i<9000;i++){s.update(.1);top=Math.max(top,car.body.y);if(top>400&&car.stop)back=true;}
  assert.ok(Math.abs(top-CAPTIVE_BALLOON.top_m)<1,'it rises to 1,493 ft: '+top);
  assert.ok(back,'and comes back down to its platform');
  s.waitFor('captive_balloon');
  assert.ok(car.stop && Math.hypot(car.e-s.stops[0].e,car.n-s.stops[0].n)<8);
  s.hold(car.id,true);s.riding(car.id,true);s.hold(car.id,false);
  const d=s.driver, offer=d.controls(car.id);
  assert.ok(offer && /winch/.test(offer.label) && /aeronaut/.test(offer.gave),'the winch is offered: '+JSON.stringify(offer));
  assert.ok(d.take(car.id)!==false,'the visitor takes the winch');
  for(let i=0;i<600;i++){d.drive(car.id,{throttle:1},.1);s.update(.1);}
  assert.ok(car.body.y>150,'forward winds it up: '+car.body.y.toFixed(0));
  for(let i=0;i<200;i++){d.drive(car.id,{throttle:-1},.1);s.update(.1);}
  const part=car.body.y;
  d.give(car.id);
  for(let i=0;i<3000&&!car.stop;i++)s.update(.1);
  assert.ok(part>1 && car.stop,'handed back aloft, the aeronaut brings it down to the platform');
}
console.log('midway rides 1893: Ice Railway and Captive Balloon in their lots, running, boardable and driveable');
