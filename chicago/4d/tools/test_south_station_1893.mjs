#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Exercise the front arch and the Twelfth Street baggage court from both sides.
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
const start = scene.anchors.find(a => a.id === 'central_station_approach');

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
  const site = city.doc.south_station;
  const { id, e, n } = site;
  assert.ok(city.fairRecord(id)?.sidecar.change_note.includes('April 17, 1893'));
  assert.deepEqual(site.path[0], city.doc.downtown_transit.find(s=>s.id==='downtown_1893_ic').path.at(-1));
  for(let i=1;i<site.path.length;i++) {
    const [x,z] = site.path[i-1], [endX,endZ] = site.path[i];
    for(let j=0;j<=200;j++) for(const shift of [-4,4]) {
      assert.ok(dry(x+shift+(endX-x)*j/200,z+(endZ-z)*j/200),'lakefront rail over water');
    }
  }

  const station = city.group.getObjectByName('1893:'+id);
  const glazing = city.group.getObjectByName('1893:'+id+':glazing');
  const through = city.group.getObjectByName(id+':through');
  assert.ok(glazing.material.transparent);
  let triangles=0;
  for(const piece of [station,glazing,through]) {
    const geo=piece.geometry;
    assert.ok(geo.getAttribute('position').array.every(Number.isFinite));
    assert.ok(geo.getAttribute('_confidence').array.every(c=>c===1));
    triangles+=geo.index.count/3;
  }
  station.updateMatrixWorld();
  const y0=field.sample(e,n);
  function checkHeight(x,z,y,expected,direction=-1) {
    const origin=new THREE.Vector3(e+x,y0+y,z-n);
    const ray=new THREE.Raycaster(origin,new THREE.Vector3(0,direction,0));
    const hit=ray.intersectObject(station,false)[0];
    assert.ok(hit && Math.abs(hit.point.y-y0-expected)<.05,'missing geometry at '+[x,z,expected]);
  }
  checkHeight(-12.39,4.9,80,225*.3048);
  checkHeight(-24,5,1.6,9.1,1);
  assert.equal(site.tracks,8);
  for(let j=0;j<site.tracks;j++) {
    const center=-6.35+(j+.5)*site.shed_width_m/site.tracks;
    for(const offset of [-.752,.752])checkHeight(center+offset,150,1,.19);
  }

  const camera=new THREE.PerspectiveCamera(65,1,.1,5000);
  const walker=createWalker({camera,terrain,spawn:start,decks:city.decks});
  walker.setContextFootprints((x,y)=>city.footprintsNear(x,y));
  const {state}=walker;
  function walk(x,z) {
    const distance=()=>Math.hypot(x-state.e,z-state.n);
    walker.teleport({yaw_deg:Math.atan2(x-state.e,z-state.n)*180/Math.PI});
    while(distance()>.16) {
      const before=distance(), y=state.groundY;
      walker.update(.04,move);
      assert.ok(!state.flying && dry(state.e,state.n));
      assert.ok(Math.abs(state.groundY-y)<.26,'abrupt change of level');
      assert.ok(before-distance()>.01,'blocked at '+[state.e,state.n,state.groundY]);
    }
  }
  walk(e-24,n-9);
  walk(start.local_e,start.local_n);
  walk(1204,-2048);
  walk(1204,-2146);
  walk(1240,-2146);
  const decks=city.decks.filter(d=>d.id.startsWith(id+':'));
  assert.equal(decks.filter(d=>d.kind==='step').length,3*34);
  for(const d of decks) {
    const [a,,b]=d.pts;
    const h=d.y-y0;
    checkHeight((a[0]+b[0])/2-e,n-(a[1]+b[1])/2,h+.12,h);
  }
  const balcony=decks.find(d=>d.kind==='balcony');
  const platforms=decks.filter(d=>d.kind==='platform');
  assert.equal(platforms.length,4);
  // Enter all three flights from the baggage court and walk the shared balcony.
  for(let j=0;j<3;j++) {
    const center=k=>(platforms[k].pts[0][0]+platforms[k].pts[1][0])/2;
    walk(center(j),-2146);
    walk(center(j),n-56);
    assert.ok(Math.abs(state.groundY-balcony.y)<.01);
    walk(center((j+1)%3),n-56);
    walk(center((j+1)%3),-2146);
    assert.ok(Math.abs(state.groundY-platforms[j].y)<.01);
  }
  walk(1215,-2146);
  console.log(detail+' Lake Park Place arch, Twelfth baggage court, three stairways, eight tracks and tower OK, '+triangles+' triangles');
}
