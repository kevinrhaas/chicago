#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Follow the July 1893 Congress arrival to the ticket landing, then out onto the elevated platform.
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
const scene = JSON.parse(await readFile(new URL('scenes/1893_downtown.json', dataBase), 'utf8'));
const field = await loadHeightfield(scene.terrain_epoch);
const dry = (e, n) => field.contains(e, n) && field.sample(e, n) > field.meta.water_surface_m;
const terrain = { surfaceHeight: field.sample, walkHeight: field.sample, isWater: (e, n) => !dry(e, n) };
const move = { forward: 1, strafe: 0, flying: false, yawDelta: 0, pitchDelta: 0, clearLook() {} };
const start = scene.anchors.find(a => a.id === 'congress_alley_elevated_approach');

for(const detail of ['full','light']) {
  const originalFetch = globalThis.fetch;
  let city;
  try {
    globalThis.fetch = async url => {
      assert.equal(url.href, new URL('context/1893_downtown.json', dataBase).href);
      return new Response(await readFile(url), { headers: { 'content-type': 'application/json' } });
    };
    city = await createContext({ sceneId:'1893_downtown', dataBase, terrain, detail });
  } finally {
    globalThis.fetch = originalFetch;
  }
  const {id,e,n,floor_m,platform_m} = city.doc.congress_terminal;
  assert.ok(city.fairRecord(id)?.sidecar.change_note.includes('Five cents'));
  const station=city.group.getObjectByName('1893:'+id);
  assert.ok(station && station.geometry.index.count/3 < 24000);
  const decks=city.decks.filter(d=>d.id.startsWith(id+':'));
  assert.equal(decks.filter(d=>d.kind==='step').length,36);
  assert.ok(decks.every(d=>d.noFall));
  station.updateMatrixWorld();
  // Walk surfaces coincide with the physical steps, including both right turns.
  const down = new THREE.Vector3(0,-1,0);
  for(const d of decks) {
    const [a,b]=[d.pts[0],d.pts[2]];
    const ray=new THREE.Raycaster(new THREE.Vector3((a[0]+b[0])/2,d.y+1.7,-(a[1]+b[1])/2),down);
    const hit=ray.intersectObject(station,false)[0];
    assert.ok(hit && Math.abs(hit.point.y-d.y)<.025,d.id+' missing tread');
  }
  const camera=new THREE.PerspectiveCamera(65,1,.1,5000);
  const walker=createWalker({camera,terrain,spawn:start,decks:city.decks});
  walker.setContextFootprints((x,y)=>city.footprintsNear(x,y));
  const {state}=walker;
  const points=[[11.66,-4],[11.66,8.3],[3.12,8.3],[3.12,platform_m-1]];
  for(const [x,z] of [...points,...points.slice(0,-1).reverse()]) {
    const distance=()=>Math.hypot(e+x-state.e,n-z-state.n);
    walker.teleport({yaw_deg:Math.atan2(e+x-state.e,n-z-state.n)*180/Math.PI});
    while(distance()>.16) {
      const before=distance(), y=state.groundY;
      walker.update(.04,move);
      assert.ok(!state.flying && dry(state.e,state.n));
      assert.ok(Math.abs(state.groundY-y)<.26,'abrupt change of level');
      assert.ok(before-distance()>.01,'blocked at '+[state.e-e,n-state.n,state.groundY]);
    }
    const expected = x===3.12 ? floor_m : z===8.3 ? 3.42 : 0;
    assert.ok(Math.abs(state.groundY-field.sample(e,n)-expected)<.1);
  }
  console.log(detail+' Congress Street to platform and back, '+station.geometry.index.count/3+' triangles');
}
