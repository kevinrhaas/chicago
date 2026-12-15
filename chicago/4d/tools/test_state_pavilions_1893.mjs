#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// State pavilion geometry and evidence in both detail tiers.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { createFairDistricts }=await import('../renderers/web/js/fair-districts.js');
const data=new URL('../data/traces/fairgrounds/1893/north.json',import.meta.url);
const north=JSON.parse(await readFile(data,'utf8'));
const buildings=north.buildings.filter(b=>b.id.startsWith('state_'));
assert.equal(buildings.length,36);
// Survey coordinates of features seen in the photographs. Each ray
// descends onto the top of the visible feature, not a map outline.
const profiles={
  state_new_york:[[4520.37,-10563.07,30.6],[4540.03,-10562.93,30.6],[4530.2,-10563,20.71]],
  state_pennsylvania:[[4461.334,-10568,165*.3048]],
  state_missouri:[[4403.66,-10581.02,70*.3048]],
  state_california:[[4228.89,-10860.13,80*.3048]],
  state_virginia:[[4563.78,-10450.68,50*.3048]],
  state_texas:[[4379.26,-10445.08,70*.3048]],
  state_indiana:[[4311.44,-10849.37,150*.3048]],
  state_colorado:[[4250.84,-10748.04,98*.3048],[4250.92,-10759.24,98*.3048]],
};
const full=new Map();
for (const detail of ['full','light']) {
  let count=0,flights=0;
  for (const record of buildings) {
    const {id,source_ids}=record;
    assert.ok(source_ids.includes('union_news_jackson_park_1893'),id);
    assert.ok(source_ids.some(s=>['werner_1894_fair_photographs','official_views_columbian_1893'].includes(s)),id);
    const {pieces,footprints,decks}=await createFairDistricts([{year:'1893',buildings:[record]}],()=>0,null,detail);
    assert.equal(pieces.length,1);
    const [{piece,pick}]=pieces;
    const geo=piece.geometry,position=geo.getAttribute('position');
    assert.ok(position.array.every(Number.isFinite),id);
    const triangles=position.count/3;
    count+=triangles;
    assert.equal(pick(0).id,id);
    assert.equal(pick(triangles-1).id,id);
    geo.computeBoundingBox();
    const {min,max}=geo.boundingBox;
    const height=Math.max(...record.parts.map(p=>p.height_m));
    assert.ok(min.y<0 && Math.abs(max.y-height)<.075,id+' detached foundation or wrong height');
    if(id==='state_maine') {
      // The door face clears the centre of the octagonal frontage.
      const ray=new THREE.Raycaster(new THREE.Vector3(4658.94,1.85,10590),new THREE.Vector3(0,0,-1));
      const hit=ray.intersectObject(piece)[0];
      assert.ok(hit?.point.z>10582.61 && hit.point.z<10582.79);
    }
    for(const [e,n,y] of profiles[id]??[]) {
      const ray=new THREE.Raycaster(new THREE.Vector3(e,70,-n),new THREE.Vector3(0,-1,0));
      const top=ray.intersectObject(piece)[0];
      assert.ok(top && Math.abs(top.point.y-y)<.10,id+' expected '+y+' at '+[e,n]+', got '+top?.point.y);
    }
    if(detail==='full')full.set(id,triangles);
    else assert.ok(triangles<full.get(id),id);
    for(const fp of footprints)flights+=fp.passages?.length??0;
    for(const tread of decks) {
      const x=tread.pts.reduce((v,p)=>v+p[0]/4,0),z=-tread.pts.reduce((v,p)=>v+p[1]/4,0);
      const ray=new THREE.Raycaster(new THREE.Vector3(x,tread.y+.09,z),new THREE.Vector3(0,-1,0));
      assert.ok(Math.abs(ray.intersectObject(piece)[0]?.point.y-tread.y)<.005,tread.id+' misses the visible stairs');
    }
    geo.dispose();
    piece.material.dispose();
  }
  assert.equal(flights,6);
  console.log('1893',detail,buildings.length,'state and territorial buildings,',count,'triangles,',flights,'approaches');
}
