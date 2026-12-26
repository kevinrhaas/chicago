#!/usr/bin/env node
// T-4338. Exercise the same stop discovery, boarding, view and exit as the walk.
import { toRoom, nearestFloor } from '../renderers/web/js/ride-walk.js';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { createContext } = await import('../renderers/web/js/context.js');
const { createWalker } = await import('../renderers/web/js/walker.js');

const dataBase = new URL('../data/', import.meta.url);
const scene = JSON.parse(await readFile(new URL('scenes/1933.json', dataBase), 'utf8'));
const field = await loadHeightfield(scene.terrain_epoch);
const dry = (e,n) => field.contains(e,n) && field.sample(e,n)>field.meta.water_surface_m;
const terrain = {surfaceHeight:field.sample,walkHeight:field.sample,isWater:(e,n)=>!dry(e,n)};

const {fairTransit1933}=await import('../renderers/web/js/fair-transit-1933.js');
const {createTransitRide}=await import('../renderers/web/js/transit-ride.js');
const {createInteractions}=await import('../renderers/web/js/interact.js');
const {createDestinations}=await import('../renderers/web/js/destinations.js');
const {WALK}=await import('../renderers/web/js/travel-settings.js');
const walked={};
for(const detail of ['full','light']){
  const original=globalThis.fetch;
  let city;
  try{
    globalThis.fetch=async url=>new Response(await readFile(url));
    city=await createContext({sceneId:'1933',dataBase,terrain,detail});
  }finally{globalThis.fetch=original;}
  city.group.traverse(mesh=>{
    const pos=mesh.geometry?.attributes.position;
    if (pos) assert.ok(pos.array.every(Number.isFinite),detail+' nonfinite positions in '+mesh.name);
  });
  const camera=new THREE.PerspectiveCamera();
  const walker=createWalker({camera,terrain,decks:city.decks,spawn:scene.spawn});
  walker.setContextFootprints((e,n)=>city.footprintsNear(e,n));
  const quiet=detail==='light';
  const source=quiet ? fairTransit1933(city.fairTransit.services,()=>true) : city.fairTransit;
  const stops=source.services.flatMap(s=>s.stops);
  const ids=new Set(stops.map(s=>s.id));
  assert.equal(ids.size,stops.length);
  assert.equal([...ids].filter(id=>id.startsWith('greyhound_')).length,35);
  for (const key of ['12th','18th','22nd','26th','29th','31st','33rd','35th','39th']) {
    for (const dir of ['n','s']) assert.ok(ids.has('crt_'+key+'_'+dir+'_1933'),key+' '+dir);
  }
  for(const id of [
    'chair_flags_north','chair_flags_south','rickshaw_states_west','rickshaw_states_east',
    'enchanted_train_platform','crt_motor_cermak','crt_motor_23rd','cyclone_1933_gate',
    'ic_12th_1933','ic_18th_1933','ic_23rd_1933','sky_mainland','sky_island',
    'flying_turns_gate','lindy_loop_1933:landing','bozo_1933:landing',
    'lagoon_landing_north','lagoon_landing_federal','lagoon_landing_science',
    'lagoon_landing_enchanted','lagoon_landing_venetian','lagoon_gate',
    'greyhound_terminal','greyhound_bridge',
  ]) assert.ok(ids.has(id),id);
  assert.equal(source.map.stops.length,stops.length);
  assert.ok(source.map.lines.length>=10);
  for(const line of source.map.lines) {
    assert.ok(line.pts.length>=2 && line.pts.every(p=>p.every(Number.isFinite)),line.name);
  }
  const dots=source.movers();
  assert.ok(dots.length>=25 && dots.every(m=>[m.e,m.n,m.heading].every(Number.isFinite)));
  source.update(.5);
  if(quiet) assert.deepEqual(source.movers(),dots);
  else assert.notDeepEqual(source.movers(),dots);
  const dest=createDestinations({scene,terrain,places:source});
  const places=dest.search('',{kind:'stop',limit:1000});
  assert.equal(places.length,stops.length);
  console.log(detail,stops.map(s=>s.id).join(' '));
  let clock=0;
  const ride=createTransitRide({sources:[source],now:()=>clock,groundAt:(e,n)=>walker.surfaceAt(e,n),
    reducedMotion:()=>detail==='light'});
  const acts=createInteractions();
  acts.add(ride.thing);
  const state=walker.state;
  function tick(dt) {
    clock+=dt;
    source.update(dt);
    ride.aim(state.e,state.n);
    acts.update(dt);
    const carried=ride.hold(walker,WALK);
    assert.ok([...camera.position.toArray(),...camera.quaternion.toArray()].every(Number.isFinite));
    if(ride.aboard)assert.ok(carried);
  }
  const input={forward:0,strafe:0,yawDelta:0,pitchDelta:0,flying:false,clearLook(){}};
  const towers=places.filter(p=>p.id.startsWith('stop:1933:sky_'));
  assert.equal(towers.length,2);
  // Ride upstairs first, then reboard downstairs to check that the view resets.
  for (const [place,upper] of [...towers.map(p=>[p,true]),...places.map(p=>[p,false])]) {
    const start=stops.find(s=>'stop:1933:'+s.id===place.id);
    const resolved=dest.resolve(place);
    assert.ok(resolved);
    walker.teleport(resolved);
    assert.ok(Math.abs(state.groundY-start.y)<.2 || start.y==null,
      start.id+' floor '+state.groundY+' vs '+start.y);
    ride.aim(state.e,state.n,{onFoot:false});
    assert.equal(ride.target,null);
    if (Number.isFinite(resolved.platformY)) {
      ride.aim(state.e,state.n,{groundY:field.sample(state.e,state.n)});
      assert.equal(ride.target,null,'cannot board from street below '+place.id);
    }
    ride.aim(state.e,state.n,{groundY:state.groundY});
    assert.equal(ride.target?.id,place.id);
    const menu=ride.thing.actions.off;
    assert.deepEqual(menu.map(a=>a.id),towers.includes(place)?['board','board-upper']:['board']);
    if (towers.includes(place)) {
      assert.match(menu[0].label,/Lower deck$/);
      assert.match(menu[1].label,/Upper deck$/);
    }
    const board=acts.act(ride.thing,upper?'board-upper':'board');
    assert.ok(board.ok && ride.aboard,place.id);
    const carId=ride.aboard.id;
    for(let i=0;i<80&&ride.thing.running;i++)tick(.1);
    const seat=source.seat(carId);
    assert.equal(seat?.stop?.id,start.id);
    if (towers.includes(place)) {
      assert.match(ride.aboard.name,upper?/Upper deck$/:/Lower deck$/);
      assert.ok(Math.abs(seat.y-seat.body.y-(upper?2.395:0))<.001);
    }
    assert.ok(!ride.stepping);
    assert.equal(ride.stopInfo.button,'Get off');
    assert.equal(ride.landingStop.id,start.id);
    walker.update(.05,input);
    tick(.05);
    let moved=false;
    const first=[seat.e,seat.n,seat.y];
    for(let i=0;i<160;i++){
      tick(.5);
      const next=source.seat(carId);
      if(!next.stop && Math.hypot(first[0]-next.e,first[1]-next.n,first[2]-next.y)>1) {
        moved=true;
        assert.ok(Math.hypot(state.e-next.e,state.n-next.n)<.01);
        assert.ok(Math.abs(state.eyeY-next.y-WALK.eyeHeight*(next.seated?.75:1))<.01);
        break;
      }
    }
    assert.ok(moved,place.id+' never left');
    // Kevin, 2026-12-25 ("anything you can ride you should be able to walk around the vehicle"): on
    // their feet about it while it goes, over its own floor and never off it, and to their seat again
    if (ride.walkable) {
      const word=ride.aboard.word;
      let r0=9,r1=-9,f0=9,f1=-9,far=0,rode=0,last=null;
      for (let i=0;i<360;i++) {
        const room=source.room(carId), facing=Math.floor(i/60)%6*60;
        ride.steer({forward:1,strafe:i%60>40?.7:0,sprint:false},.1,room.heading+facing);
        tick(.1);
        const now=source.room(carId), at=toRoom(now,state.e,state.n);
        far=Math.max(far,nearestFloor(now,at.r,at.f).d);
        if (i>10) { r0=Math.min(r0,at.r);r1=Math.max(r1,at.r);f0=Math.min(f0,at.f);f1=Math.max(f1,at.f); }
        if (last) rode+=Math.hypot(now.e-last.e,now.n-last.n);
        last=now;
      }
      assert.ok(ride.walking && ride.aboard?.id===carId,word+' walking');
      assert.ok(far<.6,word+': '+far.toFixed(2)+' m off its floor');
      assert.ok(Math.hypot(r1-r0,f1-f0)>.8,word+': walked only '+Math.hypot(r1-r0,f1-f0).toFixed(2)+' m');
      walked[word]=[+(r1-r0).toFixed(1),+(f1-f0).toFixed(1),Math.round(rode)];
      assert.ok(ride.thing.actions.on.some(a=>a.id==='sit'));
      assert.ok(acts.act(ride.thing,'sit').ok);
      for(let i=0;i<30 || (ride.stepping && i<150);i++)tick(.1);
      const seat2=source.seat(carId);
      assert.ok(!ride.walking && Math.hypot(state.e-seat2.e,state.n-seat2.n)<.05,word+' seated again');
      // on to a fresh leg, so that what follows is not cut short by the next stop
      for(let i=0;i<3600 && ride.stopInfo?.button!=='Get off';i++)tick(.5);
      for(let i=0;i<3600 && ride.stopInfo?.button==='Get off';i++)tick(.5);
    }
    assert.equal(ride.cycleView(),'chase');
    tick(.1);
    for (let i=0;i<9;i++) tick(.1);
    const body=source.seat(carId).body;
    const toward=Math.atan2(body.e-state.e,body.n-state.n)*180/Math.PI;
    assert.ok(Math.abs(((walker.bearingDeg-toward+540)%360)-180)<.01,'behind '+carId);
    assert.equal(ride.cycleView(),'overhead');
    tick(.1);
    assert.equal(ride.cycleView(),'helm');
    tick(.1);
    assert.equal(ride.stopInfo.button,'Get off at next stop');
    for (const button of ['Cancel stop','Get off at next stop','Cancel stop']) {
      assert.ok(acts.act(ride.thing,'alight').ok);
      tick(.1);
      assert.equal(ride.stopInfo.button,button);
    }
    let arrival;
    for(let i=0;i<1800 && ride.aboard;i++){
      tick(.5);
      if(!ride.aboard)arrival=source.services.flatMap(s=>s.cars()).find(c=>c.id===carId)?.stop;
    }
    assert.ok(arrival,place.id+' did not arrive');
    for(let i=0;i<80 && ride.stepping;i++)tick(.1);
    tick(.05);
    assert.equal(ride.thing.state,'off');
    assert.equal(ride.aboard,null);
    assert.ok(Math.hypot(state.e-arrival.e,state.n-arrival.n)<.01,place.id+' not on landing');
    assert.ok(dry(state.e,state.n) || state.groundY>field.meta.water_surface_m,'water at '+arrival.name);
    console.log(detail, start.id,'to',arrival.id);
  }
  // Leaving immediately, or jumping to another location mid-step, must
  // release the stopped train and leave the new view alone.
  for (const interrupt of ['boarding','exiting','none']) {
    const station=places.find(p=>p.id==='stop:1933:ic_18th_1933');
    walker.teleport(dest.resolve(station));
    ride.aim(state.e,state.n);
    assert.ok(acts.act(ride.thing,'board').ok);
    tick(.05);
    if (interrupt!=='boarding') {
      for(let i=0;i<80&&ride.thing.running;i++) tick(.1);
      assert.ok(acts.act(ride.thing,'alight').ok);
    }
    if (interrupt!=='none') {
      ride.leave('travel',{land:false});
      walker.teleport(scene.spawn);
    }
    for(let i=0;i<80;i++) tick(.1);
    const end=interrupt==='none'?dest.resolve(station):scene.spawn;
    assert.ok(Math.hypot(state.e-end.local_e,state.n-end.local_n)<.01);
    assert.equal(ride.aboard,null);
    assert.equal(ride.thing.state,'off');
  }
  city.dispose();
}
console.log('walked about aboard (across, along, while it went):',JSON.stringify(walked));
