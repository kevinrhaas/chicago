#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Follow each compiled walk from the avenue, climb to the door and descend.
// Include both Nebraska entrances and the gap between Utah's four gateposts.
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
const { createFairDistricts } = await import('../renderers/web/js/fair-districts.js');
const { createWalker } = await import('../renderers/web/js/walker.js');
const read = async name => JSON.parse(await readFile(new URL('../data/'+name+'.json',import.meta.url)));
const city = await read('context/1893');
const sites = city.fair_districts.flatMap(d => d.buildings);
const walks = (await read('traces/fairgrounds/1893/north-walks')).features;
const field = await loadHeightfield(city.terrain_epoch);
const terrain = { walkHeight:field.sample, surfaceHeight:field.sample,
  isWater:(e,n) => field.sample(e,n) <= field.meta.water_surface_m };
const approaches = [
  ['state_new_york','New York steps',14,2.17],
  ['state_pennsylvania','Pennsylvania steps',4,.70],
  ['state_utah','Utah Eagle Gate',6,1.02],
  ['state_texas','Texas walk',7,1.16],
  ['state_nebraska','Nebraska gate',6,1.03],
  ['state_nebraska','Nebraska east steps',6,1.03],
];
const ids = new Set(approaches.map(a => a[0]));
const active = sites.filter(s => ids.has(s.id));
const nearby = sites.filter(s => !ids.has(s.id)).flatMap(s =>
  s.parts.filter(p => !p.base_m && !p.walkable && p.pts.some(([e,n])=>e>4200 && e<4600 && n>-10620))
    .map(p => ({ id:s.id, pts:p.pts, top:p.height_m+1.718 })));
const intent = {forward:1,strafe:0,pitchDelta:0,yawDelta:0,flying:false,sprint:false,clearLook(){}};
const centre = pts => [0,1].map(i=>pts.reduce((sum,p)=>sum+p[i],0)/pts.length);
const distance = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
for(const detail of ['full','light']) {
  const { footprints, decks, pieces } = await createFairDistricts([{year:'1893',buildings:active}],field.sample,null,detail);
  const camera = new THREE.PerspectiveCamera(65,1,.1,5000);
  const walker = createWalker({terrain,camera,decks});
  walker.setContextFootprints(()=>[...footprints,...nearby]);
  const state = walker.state;
  const meshes = pieces.map(p=>p.piece);
  const ray = ([e,n],y) => new THREE.Raycaster(new THREE.Vector3(e,y,-n),new THREE.Vector3(0,-1,0))
    .intersectObjects(meshes,false)[0];
  assert.equal(active.length,ids.size);
  for(const b of active) {
    const hit = ray(centre(b.parts[0].pts),120);
    assert.ok(hit && hit.point.y>5,b.id+' missing roof');
    assert.equal(pieces.find(p=>p.piece===hit.object).pick(hit.faceIndex).id,b.id);
  }
  let metres = 0;
  for(const [id,name,count,rise] of approaches) {
    const route = walks.find(w=>w.name===name).line;
    const start = route.at(-1);
    const lanes = footprints.find(p=>p.id===id+':1').passages;
    const index = lanes.findIndex(p=>distance(centre(p.pts.slice(0,2)),start)<.025);
    assert.ok(index>=0,name+' misses the steps');
    const lane = lanes[index], door = centre(lane.pts.slice(2));
    const steps = decks.filter(d=>d.id.startsWith(id+':1:stairs:'+index+':'));
    assert.equal(steps.length,count,name);
    for(const d of steps) {
      const hit = ray(centre(d.pts),d.y+.44);
      assert.ok(hit && Math.abs(hit.point.y-d.y)<.002,d.id+' surface');
    }
    const events = new Set();
    const [e,n] = route[0], grade = field.sample(e,n);
    walker.teleport({local_e:e,local_n:n});
    function walk([x,z],tolerance=.145) {
      const remaining = ()=>Math.hypot(x-state.e,z-state.n);
      walker.teleport({yaw_deg:Math.atan2(x-state.e,z-state.n)*180/Math.PI});
      while(remaining()>tolerance) {
        const before = remaining();
        walker.update(.04,intent);
        const progress = before-remaining();
        assert.ok(progress>.003 && !state.flying && !terrain.isWater(state.e,state.n),
          name+' stopped near '+[state.e,state.n]);
        if(state.groundY>grade+.05) events.add(state.groundY);
        metres+=progress;
      }
    }
    for(const p of route.slice(1)) walk(p);
    walk(door,.37);
    assert.equal(events.size,count,name+' tread count');
    assert.ok(Math.abs(state.groundY-grade-rise)<.002,name+' landing');
    for(const p of [...route].reverse()) walk(p);
    assert.ok(Math.abs(state.groundY-grade)<.002,name+' return');
  }
  console.log('1893',detail,active.length,'state sites,',approaches.length,'walks,',decks.length,
    'steps,',metres.toFixed(1),'m round trip');
  for(const mesh of meshes) {
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
}
