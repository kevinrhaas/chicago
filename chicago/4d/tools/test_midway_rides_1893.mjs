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
    vertex:(p,y,tint)=>v.push([p[0],p[1],y,tint]),
    strip:(a,b,y0,y1,tint,c=b,d=a)=>{v.push([a[0],a[1],y0,tint],[b[0],b[1],y0,tint],[c[0],c[1],y1,tint],[d[0],d[1],y1,tint]);},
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
  // A solid rim has a top band all the way around and clears the
  // vertical wicker. Crossed ribbons used to fight the wall in the car.
  if(name==='balloon') for(const {ride} of [full,light]){
    const g=ride.meshes.find(m=>m.name==='context:fair:captive-balloon').geometry;
    const pos=g.getAttribute('position'), normal=g.getAttribute('normal');
    let tops=0, wall=0;
    for(let i=0;i<pos.count;i+=3){
      const ys=[pos.getY(i),pos.getY(i+1),pos.getY(i+2)];
      if(Math.min(...ys)===0 && Math.max(...ys)>0) wall=Math.max(wall,...ys);
      if(ys.every(y=>Math.abs(y-1.15)<1e-5)){
        assert.ok(normal.getY(i)>.999,'every rim panel faces the rider above');
        tops++;
      }
    }
    assert.ok(Math.abs(wall-1.05)<1e-5,'wicker stops flush with the underside');
    assert.equal(tops,ride===full.ride?40:24,'two top triangles per basket side');
  }
  // T-4576: the rides are timber and iron, and the district batch chooses a photographed
  // surface by colour alone (fair-photo-1893.js fairPhotoLayer, family mixed). No tint may
  // read as brick, and the decks, skirts, fences and sheds must read as boards.
  const lin=c=>c<=.04045 ? c/12.92 : ((c+.055)/1.055)**2.4;
  const reads=hex=>{
    const [r,g,b]=[1,3,5].map(i=>lin(parseInt(hex.slice(i,i+2),16)/255));
    const lum=.2126*r+.7152*g+.0722*b;
    if(r>g*1.45 && r>b*1.7 && lum<.3)return 'brick';
    return r>g*1.08 && g>=b*.95 && lum<.26 ? 'boards' : 'other';
  };
  const tints=new Map();
  for(const [, , ,tint] of full.v)tints.set(tint,(tints.get(tint)??0)+1);
  for(const tint of tints.keys())assert.notEqual(reads(tint),'brick',`${name}: ${tint} would be drawn as brick`);
  const boards=[...tints].filter(([tint])=>reads(tint)==='boards').reduce((sum,[,k])=>sum+k,0);
  assert.ok(boards>full.v.length*.5,`${name}: most of the ride reads as sawn boards (${boards} of ${full.v.length})`);
  // The stacks are round flues: a ring of at least eight (Light) or twelve (Full) corners at the mouth.
  const [fe,fnn,fr]=name==='ice' ? [3123.6,-11173.4,.72*1.08] : [2922.5+16,-11062+12,.29*1.08];
  for(const [tier,least] of [[full,12],[light,8]]){
    const top=Math.max(...tier.v.filter(([e,n])=>Math.hypot(e-fe,n-fnn)<fr+.01).map(q=>q[2]));
    const mouth=new Set(tier.v.filter(([e,n,y])=>y===top && Math.abs(Math.hypot(e-fe,n-fnn)-fr)<1e-6)
      .map(([e,n])=>Math.round(Math.atan2(n-fnn,e-fe)*1e4)));
    assert.ok(mouth.size>=least,`${name}: a round stack, ${mouth.size} sides`);
  }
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
  // Kevin, 2026-12-25: five times the crew's pace at the top of the lever, coming to it no quicker
  let quick=0, was=car.body.y;
  for(let i=0;i<600;i++){d.drive(car.id,{throttle:1},.1);s.update(.1);const v=(car.body.y-was)/.1;was=car.body.y;quick=Math.max(quick,v);if(i===9)assert.ok(v<3,'no snatch at the start: '+v.toFixed(1));}
  assert.ok(quick>4*CAPTIVE_BALLOON.up_m_s,'the winch runs far faster than the crew work it: '+quick.toFixed(1)+' m/s');
  assert.ok(car.body.y>150,'forward winds it up: '+car.body.y.toFixed(0));
  for(let i=0;i<200;i++){d.drive(car.id,{throttle:-1},.1);s.update(.1);}
  const part=car.body.y;
  d.give(car.id);
  for(let i=0;i<3000&&!car.stop;i++)s.update(.1);
  assert.ok(part>1 && car.stop,'handed back aloft, the aeronaut brings it down to the platform');
}
// The crews and riders (T-4411/T-4412 follow-up, the owner 2026-12-18: "no drivers, brakemen or
// aeronaut are drawn"): a brakeman on each train's last sled, riders on its benches clear of the
// visitor's seat, the aeronaut and passengers inside the balloon's car clear of the visitor's place.
{
  const s=rides.ice.ride, cars=s.cars();
  s.update(.1);
  const crews=s.crews(null,0), riders=s.riders(null,0);
  assert.equal(crews.length,2,'a brakeman a train');
  assert.ok(crews.every(c=>c.kind==='seated'));
  assert.ok(riders.length>=10 && riders.length<44,'riders on the benches: '+riders.length);
  const at=x=>{const e=x.m.elements;return [e[12],e[13],-e[14]];};
  for(const r of [...crews,...riders]){
    const [e,y,n]=at(r);
    assert.ok([e,y,n].every(Number.isFinite));
    const nearest=Math.min(...cars.map(c=>Math.hypot(c.body.e-e,c.body.n-n)));
    assert.ok(nearest<6.5,'a figure rides its train: '+nearest.toFixed(1));
    for(const c of cars) assert.ok(Math.hypot(c.e-e,c.n-n,c.y-y)>.35,'the visitor\'s seat is left free');
  }
  const pts=[...crews,...riders].map(at);
  for(let i=0;i<pts.length;i++)for(let j=i+1;j<pts.length;j++)
    assert.ok(Math.hypot(pts[i][0]-pts[j][0],pts[i][2]-pts[j][2])>.3,'two figures never share a seat');
}
{
  const s=rides.balloon.ride, car=s.cars()[0];
  s.waitFor('captive_balloon'); s.update(.1);
  // T-4619: the same list carries the diners at the park restaurant's tables, seated
  // (tools/test_rides_4619.mjs has them); in the car everyone stands.
  const crews=s.crews(null,0), riders=s.riders(null,0).filter(r=>r.kind!=='seated');
  assert.equal(crews.length,1,'the aeronaut');
  assert.equal(riders.length,4,'four passengers at the rail');
  assert.ok(crews[0].kind==='standing' && riders.every(r=>r.kind==='standing'));
  for(const f of [...crews,...riders]){
    const e=f.m.elements, x=e[12], y=e[13], n=-e[14];
    assert.ok(Math.hypot(x-car.body.e,n-car.body.n)<CAPTIVE_BALLOON.car_r-.3,'inside the car: '+[x,n,car.body.e,car.body.n].map(v=>v.toFixed(2)));
    assert.ok(Math.abs(y-car.body.y)<.05,'standing on its floor');
    assert.ok(Math.hypot(x-car.e,n-car.n)>.6,'clear of the visitor\'s place');
  }
}
console.log('midway rides 1893: Ice Railway and Captive Balloon in their lots, running, boardable and driveable');
