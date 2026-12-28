#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4711, A60. Add --scene to walk with all context footprints and test picking.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
import {loadHeightfield} from './measure_anchors.mjs';
import {LAUNCH_CIRCUIT_1893} from '../renderers/web/js/launch-circuit-1893-route.js';
import {GONDOLA_LOOPS_1893} from '../renderers/web/js/gondola-loops-1893-route.js';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url);
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const T=await import('three');
const {medicalLanding}=await import('../renderers/web/js/medical-landing-1893.js');
const {createFairBoatsHelm1893}=await import('../renderers/web/js/fair-boats-helm-1893.js');
const {createWalker}=await import('../renderers/web/js/walker.js');
const dataBase=new URL('../data/',import.meta.url);
const doc=JSON.parse(await readFile(new URL('context/1893.json',dataBase)));
const field=await loadHeightfield(doc.terrain_epoch), water=field.meta.water_surface_m;
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,isWater:(e,n)=>field.sample(e,n)<=water};
const a=23.5*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
const en=(x,z)=>[4384+c*x-s*z,-11637-s*x-c*z];
const at=(x,y,z)=>{const [e,n]=en(x,z);return new T.Vector3(e,water+y,-n);};

// Circumscribe the entire new landing. Keep every boat track well clear
// of the deck even after allowing for a turn of a 14.8 m launch.
for(const {route} of [LAUNCH_CIRCUIT_1893,...GONDOLA_LOOPS_1893]) {
  const point=([e,n])=>new T.Vector3(e,water,-n), middle=at(16.25,0,0);
  for(let i=1;i<route.length;i++) {
    const line=new T.Line3(point(route[i-1]),point(route[i]));
    assert.ok(line.closestPointToPoint(middle,true,new T.Vector3()).distanceTo(middle)>25);
  }
}
for(const detail of ['full','light']){
  const {mesh,site,decks,footprints}=medicalLanding(water,detail);
  assert.equal(site.confidence,'reconstructed');
  assert.ok(site.source_ids.includes('official_directory_columbian_1893'));
  mesh.updateMatrixWorld();
  assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
  const helm=createFairBoatsHelm1893({decks:()=>decks,terrain,water});
  const bars=helm.rules.nav().obstacles.map(o=>o.id);
  for(const id of ['ramp','float'])assert.ok(bars.includes(site.id+':'+id));
  function top(x,z) {
    const ray=new T.Raycaster(at(x,4,z),new T.Vector3(0,-1,0));
    return ray.intersectObject(mesh)[0]?.point.y-water;
  }
  const low=.72;
  for(const z of [-.85,0,.85]) {
    for(let j=1;j<325;j++) {
      const x=j/10,deck=top(x,z);
      const target=x<17?1.58:x>=28?low:1.58-.86*(x-17)/11;
      assert.ok(Math.abs(deck-target)<.006,'transfer lane '+[x,z,deck,target]);
      assert.ok(deck+water>field.sample(...en(x,z)),'exposed terrain');
    }
  }
  for(const z of [-2.47,2.47])assert.ok(terrain.isWater(...en(28,z)));
  assert.ok(top(30.15,-1.599)<top(30.15,-1.315)-.04,'slung litter');
  assert.ok(top(30.15,-1.599)>low+.24 && top(29.03,-1.883)>low+.31,'canvas and handle');
  assert.ok(top(30.15,1.59)>low+.50 && top(29.786,1.59)>low+1,'seat and back');
  for(const side of [-1,1]){
    assert.ok(top(29.99,1.59+side*.337)>low+.64,'chair wheel');
    assert.ok(top(13.5,side*1.948)>2.6,'rounded quay cap');
    assert.ok(top(32.41,side*1.72)>low+.22,'mooring cleat');
  }
  let city;
  if(process.argv.includes('--scene')){
    const {createContext}=await import('../renderers/web/js/context.js');
    const old=globalThis.fetch;
    try {
      globalThis.fetch=async url=>new Response(await readFile(url));
      city=await createContext({sceneId:'1893',dataBase,terrain,detail});
    }finally{globalThis.fetch=old;}
    city.group.updateMatrixWorld(true);
    const eye=new T.PerspectiveCamera(50,1,.1,100);
    eye.position.copy(at(29,low+1.65,0));
    eye.lookAt(at(30.15,low+.25,-1.599));
    eye.updateMatrixWorld();
    assert.equal(city.pickAt(null,eye)?.id,site.id);
  }
  const walker=createWalker({camera:new T.PerspectiveCamera(),terrain,decks:city?.decks??decks});
  walker.setContextFootprints((e,n)=>city?city.footprintsNear(e,n):footprints);
  function walk(x,z) { return reach(...en(x,z)); }
  function reach(e,n) {
    const p=walker.state;
    for(let i=0;i<650;i++){
      const de=e-p.e,dn=n-p.n;
      if(Math.hypot(de,dn)<.115)return true;
      walker.update(.05,{forward:1,strafe:0,flying:false,pitchDelta:0,clearLook(){},
        yawDelta:-Math.atan2(de,dn)-p.yaw});
      assert.ok(!p.flying);
    }
    return false;
  }
  const [local_e,local_n]=en(-4,0);
  walker.teleport({local_e,local_n});
  assert.ok(walk(31.9,0),'reach working face');
  assert.ok(Math.abs(walker.state.groundY-low-water)<.005);
  for(const side of [-1,1]){
    assert.ok(walk(30.15,0));
    assert.ok(!walk(30.15,1.59*side),'equipment blocks passage');
  }
  assert.ok(walk(30.15,0) && walk(-4,0),'return to plaza');
  if(city){
    // Continue from the approach around the south side of Choral Hall.
    // The east service walk reaches the building. Its receiving door is unknown.
    const {features}=JSON.parse(await readFile(new URL('traces/fairgrounds/1893/north-walks.json',dataBase)));
    const walkByName=name=>features.find(f=>f.name===name).line;
    const east=walkByName('Service east entrance');
    const line=[...walkByName('Choral Hall lagoon walk').slice(5,-1),east[1],[4272.69,-11603]];
    for(const p of [...line,...line.slice().reverse(),en(-4,0)])assert.ok(reach(...p),'blocked hospital transfer at '+p);
  }
  console.log('Medical landing',detail,'chair, litter, dry return and free channel');
}
