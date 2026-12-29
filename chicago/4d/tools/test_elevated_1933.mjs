import {register} from 'node:module';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const root=new URL('../',import.meta.url), web=new URL('renderers/web/',root);
const vendor=new URL('vendor/three-0.185.1/three.module.js',web).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}',shortCircuit:true};
  if(s.startsWith('three/addons/')) return {url:new URL(s.slice(6),'${vendor}').href,shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const THREE=await import(vendor);
const {buildElevated1933}=await import(new URL('js/elevated-1933.js',web));
const {loadHeightfield}=await import(new URL('tools/measure_anchors.mjs',root));
const field=await loadHeightfield('e1933_burnham_park');
const {createConfidenceView}=await import(new URL('js/confidence.js',web));
const {createWalker}=await import(new URL('js/walker.js',web));
const scene=JSON.parse(fs.readFileSync(new URL('data/scenes/1933.json',root)));
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,
  isWater:(e,n)=>!field.contains(e,n)||field.sample(e,n)<=field.meta.water_surface_m};
const camera=new THREE.PerspectiveCamera(62,16/9,.1,3000);
const move={forward:1,strafe:0,yawDelta:0,pitchDelta:0,flying:false,clearLook(){}};

for(const detail of ['full','light']){
  const meshes=buildElevated1933(field.sample,createConfidenceView(),detail);
  const line=meshes[0].fairService,{decks,footprints,stops}=line;
  const walker=createWalker({terrain,camera,decks,spawn:scene.spawn});
  // Use the same local-candidate contract as the context spatial index.
  const local=new Map();
  walker.setContextFootprints((e,n)=>{
    const k=Math.floor(n/64);
    if(!local.has(k))local.set(k,footprints.filter(f=>f.pts.some(([,y])=>Math.abs(y-k*64)<96)));
    return local.get(k);
  });
  assert.equal(line.cars().length,2);
  assert.equal(stops.length,18);
  assert.equal(new Set(stops.map(s=>s.id)).size,18);
  for(const mesh of meshes){
    const a=mesh.geometry.attributes;
    assert.ok(a.position.array.every(Number.isFinite));
    assert.equal(a.position.count,a._confidence.count);
    assert.equal(a.position.count,a.aFairFinish.count);
  }
  assert.equal(line.routes[0].word,'elevated train');
  assert.ok(line.routes[0].pts.length>165);
  for(const [e,n] of line.routes[0].pts)assert(!terrain.isWater(e,n));
  const state=walker.state;
  function walk(e,n,y,min=1){
    const levels=new Set();
    for(let tick=0;tick<2000&&Math.hypot(e-state.e,n-state.n)>.022;tick++){
      state.yaw=Math.atan2(state.e-e,n-state.n);
      walker.update(.01,move);
      levels.add(Math.round(state.groundY*100));
    }
    assert(Math.hypot(e-state.e,n-state.n)<.022,[e,n,state.e,state.n,state.groundY]);
    assert(Math.abs(state.groundY-y)<.025,[e,n,state.groundY,y]);
    assert(levels.size>=min);
  }
  for(const stop of stops){
    assert(line.waitFor(stop.id));
    const car=line.cars().find(c=>c.stop===stop);
    assert.equal(car.speed,0);
    assert.equal(car.y,stop.y);
    assert(Math.hypot(stop.e-car.e,stop.n-car.n)<1.6);
    line.hold(car.id,true);
    line.update(350);
    assert.equal(line.cars().find(c=>c.id===car.id).stop,stop);
    line.hold(car.id,false);
    const stairs=decks.filter(d=>d.id.startsWith(stop.id)&&d.kind==='step');
    assert.equal(stairs.length,50);
    const stairE=stairs[0].pts.reduce((a,p)=>a+p[0]/4,0);
    const streetN=Math.round(stairs[0].pts[0][1])+10;
    const grade=field.sample(stairE,streetN);
    // Walk across beneath the viaduct. Climb from the sidewalk, change
    // levels at the mezzanine, board, return to the ground and try Go To.
    const side=Math.sign(stairE-stop.e),axis=stairE-side*9;
    walker.teleport({local_e:axis-12,local_n:streetN,platformY:grade});
    walk(axis+12,streetN,grade);
    // Traverse the south sidewalk beneath the stair landings in both directions.
    walker.teleport({local_e:axis-12*side,local_n:streetN-6.2,platformY:grade});
    walk(axis+12*side,streetN-6.2,grade);
    walker.teleport({local_e:stairE,local_n:streetN-6,platformY:grade});
    walk(stairE,streetN-30,stop.y,50);
    walk(stop.e,streetN-30,stop.y);
    walk(stop.e,stop.n,stop.y);
    walk(stop.e,streetN-30,stop.y);
    walk(stairE,streetN-30,stop.y);
    walk(stairE,streetN-6,grade,50);
    walker.teleport({local_e:stop.e,local_n:stop.n,platformY:stop.y});
    assert(Math.abs(state.groundY-stop.y)<.01);
    walker.teleport({local_e:stop.e,local_n:stop.n,platformY:grade});
    assert(Math.abs(state.groundY-grade)<.01);
  }
  line.waitFor(stops[0].id);
  const motors=meshes.filter(m=>m.name.endsWith('crt-motor'));
  let last=null;
  const history=[];
  for(let tick=0;tick<6000;tick++){
    const cars=line.cars();
    const [a,b]=cars;
    if(a.stop&&history.at(-1)!==a.stop.id)history.push(a.stop.id);
    if(history.length===19)break;
    if(Math.abs(a.n-b.n)<31)assert(Math.abs(a.e-b.e)>4.7);
    for(const [i,car] of cars.entries()){
      assert(!terrain.isWater(car.e,car.n));
      assert(car.nextStop);
      if(car.stop)assert.equal(car.speed,0);
      if(last){
        assert(Math.hypot(last[i].e-car.e,last[i].n-car.n)<4.3,'continuous motion');
        assert(Math.abs(last[i].speed-car.speed)<.24);
      }
      const p=motors[i].worldToLocal(new THREE.Vector3(car.e,car.y,-car.n));
      assert(Math.abs(p.y-1.09)<.01);
      assert(Math.abs(p.z-6.258)<.01);
      assert(Math.abs(p.x)<.849);
      if(car.stop)assert(Math.abs(Math.abs(p.x)-.848)<.01);
    }
    last=cars;
    line.update(.25);
  }
  assert.equal(history.length,19);
  assert.equal(new Set(history).size,18);
  assert.equal(history[0],history.at(-1));
  console.log(detail,'South Side Elevated · 18 stairways and platform calls · two moving consists');
}
