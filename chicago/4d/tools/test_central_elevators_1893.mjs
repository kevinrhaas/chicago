#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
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
const dataBase = new URL('../data/', import.meta.url);
const scene = JSON.parse(await readFile(new URL('scenes/1893_downtown.json', dataBase), 'utf8'));
const field = await loadHeightfield(scene.terrain_epoch);
const dry = (e, n) => field.contains(e, n) && field.sample(e, n) > field.meta.water_surface_m;
const terrain = { surfaceHeight: field.sample, walkHeight: field.sample, isWater: (e, n) => !dry(e, n) };
const doc=JSON.parse(await readFile(new URL('context/1893_downtown.json',dataBase)));
const sites=doc.central_elevators;
assert.equal(doc.date,'1893-07-01');
assert.deepEqual(sites.map(s=>[s.letter,s.w,s.d,s.h]),[['A',30.48,60.96,45.72],['B',30.48,91.44,45.72]]);
assert.ok(!sites[0].annex&&sites[1].annex>0);
assert.match(sites[0].note,/rebuilt in 1872/);
assert.match(sites[1].note,/survived the 1871 fire/);
// Slip centres and adjacent dry building axes in the registered terrain.
for(const [site,west,east] of [[sites[0],1346,1388],[sites[1],1418,1462]]) {
  assert.ok(!dry(west,site.n)&&dry(east,site.n)&&Math.abs(site.e-east)<1,site.label);
  for(const [x,y] of site.pts)assert.ok(dry(x,y),site.label+' footprint '+[x,y]);
}
for(const detail of ['full','light']) {
  const originalFetch=globalThis.fetch;
  let city;
  try {
    globalThis.fetch=async url=>new Response(await readFile(url),{headers:{'content-type':'application/json'}});
    city=await createContext({sceneId:'1893_downtown',dataBase,terrain,detail});
  } finally {globalThis.fetch=originalFetch;}
  city.group.updateMatrixWorld(true);
  let count=0;
  for(const site of sites) {
    const {e,n,h,id}=site;
    const mesh=city.group.getObjectByName('context:fair:'+id);
    assert.ok(mesh,id);
    for(const attr of Object.values(mesh.geometry.attributes))assert.ok(attr.array.every(Number.isFinite));
    assert.ok(mesh.geometry.attributes._confidence.array.every(c=>c===1));
    count+=mesh.geometry.index.count/3;
    const fp=city.footprintsNear(e,n).find(f=>f.id===id);
    assert.deepEqual(fp.pts,site.pts);
    assert.ok(Math.abs(fp.top-field.sample(e,n)-h)<.01);
    const camera=new THREE.PerspectiveCamera();
    camera.position.set(e,fp.top+5,-n);
    camera.lookAt(e,fp.top,-n);
    camera.updateMatrixWorld();
    const hit=city.pickAt(new THREE.Vector2(),camera);
    assert.equal(hit.id,id);
    assert.deepEqual(hit.record.sidecar.placement.position_sources,site.source_ids);
    assert.ok(Math.abs(hit.point.y-fp.top)<.1);
    // Check the clipped lengths of the two western leads at A and eastern lead at B.
    for(const dx of (site.letter==='A'?[-7.7,-2.4]:[8.5])) for(let t=.5;t<45;t++) {
      const point=mesh.localToWorld(new THREE.Vector3(dx,4,site.d/2+t));
      const ray=new THREE.Raycaster(point,new THREE.Vector3(0,-1,0));
      const tie=ray.intersectObject(mesh)[0];
      assert.ok(tie&&dry(point.x,-point.z));
      assert.ok(Math.abs(tie.point.y-field.sample(point.x,-point.z)-.104)<.01);
    }
  }
  console.log('Central elevators',detail,count,'triangles, slip positions, roofs, picking, collision and 135 ties passed');
  city.dispose();
}
