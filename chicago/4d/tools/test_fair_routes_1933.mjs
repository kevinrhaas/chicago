#!/usr/bin/env node
import {execFileSync} from 'node:child_process';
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
// The audit numbered every feature in 9cf15bd080, including courts. Match by name
// so a later insertion cannot accidentally turn a failed walk into a different test.
const audit = JSON.parse(await readFile(new URL('fair_routes_1933.json',import.meta.url)));
const paths = [];
for (const area of ['burnham','lagoon','south']) {
  const src = new URL('traces/fairgrounds/1933/'+area+'-walks.json',dataBase);
  for (const f of JSON.parse(await readFile(src)).features) if (f.line) paths.push(f);
}
assert.equal(Object.keys(audit).length,59);
const auditIds = new Map(Object.entries(audit).map(([id,name])=>[name,id]));
assert.equal(auditIds.size,59);
for(const [name,id] of auditIds) {
  assert.equal(paths.filter(f=>f.name===name).length,1,'Expected one walk for '+id+' '+name);
}
assert.ok(paths.length>=294);
// Also follow the baked tangent arcs, since they diverge from the trace at bends.
const curves=JSON.parse(execFileSync('python3',['-c',`
import json,sys
from fair_walks import round_bends
print(json.dumps([dict(name=f['name']+' (curved)',line=round_bends(f['line'], f['width_m'], f['bend_radius_m']))
                  for f in json.load(sys.stdin) if 'bend_radius_m' in f]))
`],{cwd:new URL('.',import.meta.url),input:JSON.stringify(paths),encoding:'utf8'}));
assert.ok(curves.length>=128);
const field = await loadHeightfield(scene.terrain_epoch);
const dry = (e,n) => field.contains(e,n) && field.sample(e,n)>field.meta.water_surface_m;
const terrain = {surfaceHeight:field.sample,walkHeight:field.sample,isWater:(e,n)=>!dry(e,n)};
const {bearingToYaw}=await import('../renderers/web/js/terrain.js');
const move={forward:1,strafe:0,yawDelta:0,pitchDelta:0,flying:false,clearLook(){}};

// --light or --full tests that setting alone.
for(const detail of ['full','light'].filter(t=>process.argv.length<3||process.argv.includes('--'+t))){
  const original=globalThis.fetch;
  let city;
  try{
    globalThis.fetch=async url=>new Response(await readFile(url));
    city=await createContext({sceneId:'1933',dataBase,terrain,detail});
  }finally{globalThis.fetch=original;}
  // The join opposite Infant Incubators belongs to the drive on both tiers.
  const down=new THREE.Raycaster(new THREE.Vector3(2143,20,3819.6),new THREE.Vector3(0,-1,0));
  const surfaces=[];
  city.group.traverse(m=>{
    if(m.isMesh && (m.name==='context:fair:leif_eriksen'||m.name.startsWith('context:fair:walk:'))) surfaces.push(m);
  });
  assert.deepEqual(down.intersectObjects(surfaces,false).map(h=>h.object.name),['context:fair:leif_eriksen']);
  const camera=new THREE.PerspectiveCamera();
  const walker=createWalker({camera,terrain,decks:city.decks,spawn:scene.spawn});
  // T-4606. A Greyhound coach stops across a walk for fourteen seconds and drives on. It is
  // no part of the plan, and here its clock stands still, so the walks are tested without the
  // vehicles that move (bus-service-1933.js marks their outlines `moving`).
  walker.setContextFootprints((e,n)=>city.footprintsNear(e,n).filter(f=>!f.moving));
  const {state}=walker;
  function walk(line){
    assert.ok(line.length>=2 && line.every(p=>p.every(Number.isFinite)));
    assert.ok(dry(...line[0]));
    walker.teleport({local_e:line[0][0],local_n:line[0][1]});
    for(const [e,n] of line){
      const distance=()=>Math.hypot(e-state.e,n-state.n);
      while(distance()>.19){
        const before=distance();
        state.yaw=bearingToYaw(Math.atan2(e-state.e,n-state.n)*180/Math.PI);
        walker.update(.05,move);
        if(!dry(state.e,state.n)||distance()>before-.005) return [state.e,state.n].map(x=>x.toFixed(1)).join(',');
      }
    }
    return null;
  }
  // Furniture that has no walker footprint can still cut through a visitor.
  // Cast through the actual meshes at bench and armrest height on both the
  // mapped lines and the rounded bends. Include the Hollywood canopy piers
  // where the studio front walk passes underneath.
  city.group.updateMatrixWorld(true);
  const furniture=[],districts=[];
  city.group.traverseVisible(m=>{
    if(!m.isMesh)return;
    if(/^context:fair:furnishing:(standard|bench|planter)$/.test(m.name)) furniture.push(m);
    if(m.name.startsWith('context:fair:district:')) districts.push(m);
  });
  for(const kind of ['standard','bench','planter']) assert.ok(furniture.some(m=>m.name.endsWith(':'+kind)));
  assert.ok(districts.length);
  for(const {name,line} of [...paths,...curves]){
    const meshes=name==='Hollywood studio front walk'?[...furniture,...districts]:furniture;
    for(let i=1;i<line.length;i++){
      const [x,y]=line[i-1],[e,n]=line[i];
      const h=field.sample(x,y),delta=new THREE.Vector3(e-x,field.sample(e,n)-h,y-n);
      const length=delta.length();
      if(!length)continue;
      const ray=new THREE.Raycaster(new THREE.Vector3(x,h,-y),delta.normalize(),0,length);
      for(const lift of [.46,.86]){
        ray.ray.origin.y=h+lift;
        const hit=ray.intersectObjects(meshes,false)[0];
        if(hit)assert.fail(`${detail} ${name} crosses ${hit.object.name} at ${hit.point.x}, ${-hit.point.z}`);
      }
    }
  }
  // A visitor approaching this bend from the east used to stop against
  // the kiosk. The longer walk could drift clear before reaching the bend.
  const statesBend=[[2410.07,-2642.78],[2422.78,-2639.3],[2425.91,-2639.47]];
  assert.equal(walk(statesBend),null,detail+' Northern states entrance');
  assert.equal(walk([...statesBend].reverse()),null,detail+' Northern states return past kiosk');
  // T-4712. Approach the two street boxes and pumper caps from the
  // adjacent walk. Check the return trip and the hose outlets on each side.
  for(const [kind,e,n,,yaw] of city.doc.fair_furnishings){
    if(kind!=='street_alarm' && kind!=='hydrant')continue;
    for(const angle of kind==='hydrant'?[yaw-90,yaw,yaw+90]:[yaw]){
      const t=angle*Math.PI/180;
      const at=r=>[e+r*Math.sin(t),n+r*Math.cos(t)];
      const start=at(angle===yaw?3:1.35);
      assert.equal(walk([start,at(.72)]),null,detail+' reach '+kind);
      assert(Math.hypot(state.e-e,state.n-n)<.92);
      assert.equal(walk([[state.e,state.n],start]),null,detail+' leave '+kind);
    }
  }
  // The default gate arrival used to face the opposite bank of booths.
  // Start at the published position, approach the pay booths and return.
  const stops=JSON.parse(await readFile(new URL('goto/1933.json',dataBase))).places;
  const phone=stops.find(p=>p.id==='gate_23rd_1933');
  assert.match(phone.keywords,/public telephones/);
  assert.match(city.fairRecord(phone.id).sidecar.research_note,/pay booths.*does not show/);
  assert.ok(Math.hypot(phone.of[0]-2071.335,phone.of[1]+3810.332)<.02);
  assert.ok(Math.abs(phone.yaw_deg-266.1)<1);
  const approach=[[phone.e,phone.n],[2074.53,-3810.115],[2072.35,-3810.26]];
  assert.equal(walk(approach),null,detail+' approach public telephones');
  assert.equal(walk([[state.e,state.n],...approach.slice(0,2).reverse()]),null,detail+' leave pay booths');

  // T-4685. Follow each published drinking-water approach to within
  // arm's reach of the apron. Walk back from the actual stopping point.
  const waterStops=stops.filter(p=>p.id.startsWith('water_'));
  assert.equal(waterStops.length,5);
  for(const {id,e,n,of:[x,y]} of waterStops){
    const scale=1.32/Math.hypot(e-x,n-y);
    const target=[x+(e-x)*scale,y+(n-y)*scale];
    assert.equal(walk([[e,n],target]),null,detail+' approach '+id);
    assert.ok(Math.hypot(state.e-x,state.n-y)<1.52,id+' reach the rim');
    assert.equal(walk([[state.e,state.n],[e,n]]),null,detail+' return '+id);
  }
  // The guide's walk from the bridge. Stop at the public side of the front
  // and return counters, then rejoin the promenade and walk back to the deck.
  const coffee = 'maxwell_house_coffee_1933';
  assert.equal(city.fairRecord(coffee).sidecar.name, 'Maxwell House Coffee Shop');
  for (const [stop,target,line] of [
    [[2171.6,-3778.9],[2173.9,-3776.7],[[2194,-3797.8],[2180,-3788]]],
    [[2183.045,-3784.431],[2180.848,-3783.1],[[2194,-3797.8],[2185,-3791]]],
  ]) {
    assert.equal(walk([...line,stop]),null,detail+' coffee counter approach');
    camera.position.set(state.e,state.groundY+1.65,-state.n);
    camera.lookAt(target[0],state.groundY+1.23,-target[1]);
    camera.updateMatrixWorld();
    assert.equal(city.pickAt({x:0,y:0},camera)?.id,coffee);
    assert.equal(walk([stop,...line.slice().reverse()]),null,detail+' coffee return to bridge');
  }
  // Map 70. A visitor arriving from the Belgian Village side can walk
  // through the centre of the audience to see the stage and leave again.
  const stageAisle = [[2110.4,-3959.8],[2126,-3959.8],[2141,-3959.8]];
  assert.equal(walk(stageAisle),null,detail+' stage approach');
  camera.position.set(state.e,state.groundY+1.65,-state.n);
  camera.lookAt(2151,state.groundY+1.5,3959.8);
  camera.updateMatrixWorld();
  assert.equal(city.pickAt({x:0,y:0},camera)?.id,'ap_carnival_1933');
  assert.equal(walk([...stageAisle].reverse()),null,detail+' stage exit');
  // T-4606. From the public start, straight ahead: in through the gate and across the plaza,
  // sliding round the loudspeaker stand in the middle of the flag circle, to the far side.
  walker.teleport(scene.spawn);
  {
    let seconds=0;
    for(;state.n>-2302 && seconds<120;seconds+=.05) walker.update(.05,move);
    assert.ok(state.n<=-2302,detail+': the walk in from the start stops at '+state.e.toFixed(1)+','+state.n.toFixed(1));
  }
  // The north entrance is now the public start. Exercise the stepped
  // Time-Fortune aisle separately from the old Hall court arrival test.
  const arrival = stops.find(p => p.id === 'time_fortune_terraces_1933');
  walker.teleport({local_e:arrival.e,local_n:arrival.n,yaw_deg:arrival.yaw_deg});
  assert.ok(dry(state.e,state.n) && Math.hypot(state.e-arrival.e,state.n-arrival.n)<.01);
  const aisle=[[2030.889,-3222.838],[2030.142,-3191.847]];
  for(const [start,end] of [aisle,[...aisle].reverse()]) {
    walker.teleport({local_e:start[0], local_n:start[1]});
    const distance=()=>Math.hypot(state.e-end[0],state.n-end[1]);
    while(distance()>.2) {
      const before=distance(),y=state.groundY;
      state.yaw=bearingToYaw(Math.atan2(end[0]-state.e,end[1]-state.n)*180/Math.PI);
      walker.update(.05,move);
      assert.ok(dry(state.e,state.n) && before-distance()>.01,'blocked Time-Fortune aisle');
      assert.ok(Math.abs(y-state.groundY)<.161,'Time-Fortune step too high');
    }
  }
  // A walk can start moving before the facing-wall clearance takes effect.
  // Let both terrace stops settle even when arriving within 19 cm of the
  // endpoint and turning toward the exhibit.
  const idle={...move,forward:0};
  for(const [name,end] of [['Chrysler exhibition terrace',-1],['Travel and Transport gallery terrace',0]]){
    const [e,n]=paths.find(path=>path.name===name).line.at(end);
    for(let bearing=0;bearing<360;bearing+=45){
      const angle=bearing*Math.PI/180;
      const x=e+.19*Math.sin(angle), z=n+.19*Math.cos(angle);
      walker.teleport({local_e:x,local_n:z,yaw_deg:bearing});
      walker.update(.05,idle);
      assert.ok(Math.hypot(state.e-x,state.n-z)<.001,detail+' '+name+' shifted facing '+bearing+'°');
    }
  }
  const failed=[];
  for (const {line,name} of [...paths,...curves]){
    const id=auditIds.get(name);
    const forward=walk(line),reverse=walk([...line].reverse());
    if(!forward&&!reverse) continue;
    failed.push({id,name,forward,reverse});
  }
  assert.deepEqual(failed,[],detail+' routes blocked in the combined 1933 scene');
  console.log(detail,'verified',paths.length,'routes plus',curves.length,'curved centerlines including all 59 reported walks in both directions');
  city.dispose();
}
