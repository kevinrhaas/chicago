#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Walk out on the fixed pier and return along the opposite flank.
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
const scene = JSON.parse(await readFile(new URL('scenes/1893.json', dataBase), 'utf8'));
const field = await loadHeightfield(scene.terrain_epoch);
const dry = (e, n) => field.contains(e, n) && field.sample(e, n) > field.meta.water_surface_m;
const terrain = { surfaceHeight: field.sample, walkHeight: field.sample, isWater: (e, n) => !dry(e, n) };
const move = { forward: 1, strafe: 0, flying: false, yawDelta: 0, pitchDelta: 0, clearLook() {} };
const spawn=scene.anchors.find(a=>a.id==='great_landing_pier_approach');
assert.ok(dry(spawn.local_e,spawn.local_n));
for(const detail of ['full','light']) {
  const fetch=globalThis.fetch;
  let city;
  try {
    globalThis.fetch=async url=>new Response(await readFile(url));
    city=await createContext({sceneId:'1893',dataBase,terrain,detail});
  } finally { globalThis.fetch=fetch; }
  const spec=city.doc.landing_pier, L=spec.length_ft*.3048, H=spec.width_ft*.1524;
  assert.equal(L,2300*.3048);
  assert.equal(H,125*.3048);
  assert.deepEqual(spec.sidewalk_service,{earliest_month:'1893-07',first_day:null});
  const a=spec.bearing*Math.PI/180,s=Math.sin(a),c=Math.cos(a);
  const at=(x,z)=>[spec.e+x*s+z*c,spec.n+x*c-z*s];
  const deck=city.decks.find(d=>d.id===spec.id);
  for(const p of deck.pts) assert.ok(field.contains(...p));
  const body=city.group.getObjectByName('context:fair:'+spec.id);
  const ship=city.group.getObjectByName('context:fair:'+spec.vessel.id);
  city.group.updateMatrixWorld(true);
  ship.geometry.computeBoundingBox();
  const {min,max}=ship.geometry.boundingBox;
  // The mooring lines extend beyond the hull, so measure the waterline.
  const position=ship.geometry.getAttribute('position');
  const waterline=new THREE.Box3();
  for(let i=0;i<position.count;i++) {
    const point=new THREE.Vector3().fromBufferAttribute(position,i);
    if (point.y+deck.y<field.meta.water_surface_m+.45)waterline.expandByPoint(point);
  }
  const size=waterline.getSize(new THREE.Vector3());
  assert.ok(Math.abs(size.x-362*.3048)<.001);
  assert.ok(Math.abs(size.z-42*.3048)<.001);
  assert.ok(min.y+deck.y<field.meta.water_surface_m && max.y>20);
  assert.ok(max.z < -H+.5,'only the mooring lines should reach the rail');
  const camera=new THREE.PerspectiveCamera(65,1,.1,3000);
  for (const [x,z,item] of [[350,28,spec],[spec.vessel.berth_m,-H-7.65,spec.vessel]]) {
    const [e,n]=at(x,z);
    camera.position.set(e,50,-n);
    camera.rotation.set(-Math.PI/2,0,0);
    camera.updateMatrixWorld();
    const pick=city.pickAt({x:0,y:0},camera);
    assert.equal(pick?.id,item.id);
    assert.deepEqual(city.fairRecord(item.id),pick.record);
    assert.deepEqual(pick.record.sidecar.placement.position_sources,item.source_ids);
  }
  const walker=createWalker({camera,terrain,decks:city.decks,spawn});
  walker.setContextFootprints((e,n)=>city.footprintsNear(e,n));
  const {state}=walker;
  let distance=0;
  for(const [x,z] of [[24,-28],[L-9,-28],[L-9,28],[24,28],[24,-28],[-5,-28.15]]) {
    const [e,n]=at(x,z);
    const gap=()=>Math.hypot(e-state.e,n-state.n);
    walker.teleport({yaw_deg:Math.atan2(e-state.e,n-state.n)*180/Math.PI});
    while(gap()>.18) {
      const before=gap();
      walker.update(.05,move);
      assert.ok(before-gap()>.01,'stuck on route toward '+[x,z]+' at '+[state.e,state.n]);
      assert.ok(!state.flying && state.groundY>field.meta.water_surface_m);
      if(!dry(state.e,state.n))assert.equal(state.groundY,deck.y);
      distance+=before-gap();
    }
  }
  assert.ok(distance>1480 && dry(state.e,state.n));
  // Probe the planks, two turnaround roofs, and both edge rails.
  const ray=(x,z)=>{
    const [e,n]=at(x,z);
    return new THREE.Raycaster(new THREE.Vector3(e,10,-n),new THREE.Vector3(0,-1,0))
      .intersectObject(body)[0]?.point.y-deck.y;
  };
  for(const x of [20,350,L-9]) for(const z of [-28,28])assert.ok(Math.abs(ray(x,z))<.005);
  for(const x of [spec.landward_loop_m-15.5,L-42+15.5]) assert.ok(ray(x,0)>3.6);
  for (const side of [-1,1]) {
    assert.ok(ray(40,side*(H-.25))>1.1);
    const [local_e, local_n]=at(40,side*(H-2));
    walker.teleport({local_e,local_n,yaw_deg:spec.bearing+90*side});
    for(let i=0;i<36;i++)walker.update(.05,move);
    const offset=(state.e-spec.e)*c-(state.n-spec.n)*s;
    assert.ok(offset*side<H-.25 && offset*side>H-1);
  }
  console.log('1893',detail,'Great Landing Pier',distance.toFixed(1),'m round trip');
}
