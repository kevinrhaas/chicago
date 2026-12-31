#!/usr/bin/env node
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
const dataBase = new URL('../data/', import.meta.url);
const scene = JSON.parse(await readFile(new URL('scenes/1933.json', dataBase), 'utf8'));
const {createFairDistricts} = await import('../renderers/web/js/fair-districts.js');
const data = JSON.parse(await readFile(new URL('context/1933.json', dataBase), 'utf8'));
const field = await loadHeightfield(scene.terrain_epoch);
const building=data.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='north_entrance_booths');

// T-4665. The courtyard face of the second projection on the North Entrance
// range. Probe the actual opening, from visitor and attendant sides.
const [a,b]=building.parts[1].pts.slice(2);
const across=new THREE.Vector3(b[0]-a[0],0,a[1]-b[1]).normalize();
const inward=new THREE.Vector3(across.z,0,-across.x);
const down=new THREE.Vector3(0,-1,0);
const datum=Math.min(...building.parts.flatMap(p=>p.pts.map(([e,n])=>field.sample(e,n))));
const center=new THREE.Vector3(1957.1115,datum,2244.7822);
const at=(x,y,d)=>center.clone().addScaledVector(across,x).addScaledVector(inward,-d).addScaledVector(down,-y);
for (const tier of ['full','light']) {
  const layer=await createFairDistricts([{year:'1933',buildings:[building]}],field.sample,null,tier);
  const [{piece,pick}]=layer.pieces;
  function probe(origin,dir,want,what) {
    const [hit]=new THREE.Raycaster(origin,dir,0,5).intersectObject(piece,false);
    assert.ok(hit && Math.abs(hit.distance-want)<.002, tier+' '+what+' at '+hit?.distance+', expected '+want);
    assert.equal(pick(hit.faceIndex).id,building.id);
  }
  // Brass sash sides and the two boards still frame a clear service opening.
  for(const x of [-.43,0,.43]){
    probe(at(x,1.65,2.75),inward,3.9,'sightline');
    probe(at(x,1.65,-.71),down,1.632,'standing space');
  }
  probe(at(.5,1.44,1),inward,.908,'right jamb');
  probe(at(-1.39,2.58,1),inward,.59,'information board');
  probe(at(-.812,.6,1),inward,.948,'lost property sign');
  // Read the spread and the exposed edges of the three slips separately.
  for(const x of [-.443,-.247]) probe(at(x,1.56,-.04),down,.548,'reference book');
  for(let i=0;i<3;i++) probe(at(.14+.038*i,1.56,-.04),down,.573-i*.005,'receipt copy '+i);
  probe(at(0,1.56,.09),down,.59,'clear handoff');
  console.log(tier,'North Entrance information desk, reference book and three receipt copies');
}
