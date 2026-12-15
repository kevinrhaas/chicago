#!/usr/bin/env node
/** Prairie Avenue plans, picking and scene assets in both published detail tiers. */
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
const sceneId='1893_downtown';
const read=async path=>JSON.parse(await readFile(new URL(path+'.json', dataBase)));
const scene=await read('scenes/'+sceneId);
const field=await loadHeightfield(scene.terrain_epoch);
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,
  isWater:(e,n)=>field.sample(e,n)<=field.meta.water_surface_m};
const data=await read('context/'+sceneId);
const houses=data.prairie_houses;
const ids=new Set([...houses.map(h=>h.id),...scene.structure_ids]);
assert.equal(ids.size,62);
assert.equal(houses.length,58);
assert.equal(houses.filter(h=>h.basis==="address").length,20);
for(const h of houses.filter(h=>h.basis==="address")) {
  assert.ok(h.id.startsWith("prairie_1893_address_"));
  for(const year of [1893,1894]) assert.ok(h.source_ids.includes("chicago_blue_book_"+year));
  assert.ok(h.source_ids.some(s=>s.startsWith("sanborn_1911_")));
}
assert.equal(scene.structure_ids.length,4);
for(const id of scene.structure_ids) {
  const record=await read('sidecars/'+sceneId+'/'+id);
  assert.ok(!record.residents?.length,id);
  assert.ok(record.documented_range.from<=scene.target_date && record.documented_range.to>=scene.target_date);
}
for(const detail of ['full','light']){
  const original=globalThis.fetch;
  let city;
  try {
    globalThis.fetch=async url=>new Response(await readFile(url),{headers:{'content-type':'application/json'}});
    city=await createContext({sceneId,dataBase,terrain,detail});
  } finally {globalThis.fetch=original;}
  const meshes=city.group.children.filter(m=>m.name.startsWith('prairie-1893:'));
  assert.equal(meshes.length,houses.length);
  city.group.updateMatrixWorld(true);
  for(const h of houses) {
    const mesh=meshes.find(m=>m.name==='prairie-1893:'+h.id);
    const pos=mesh.geometry.getAttribute('position');
    assert.ok(pos.array.every(Number.isFinite),h.id);
    assert.equal(city.fairRecord(h.id).sidecar.name,h.label);
    const {footprints}=city.routeFeatures({e0:h.e-40,n0:h.n-40,e1:h.e+40,n1:h.n+40});
    assert.deepEqual(footprints.find(f=>f.id===h.id).pts,h.pts);
    for(const [i,[u,v]] of [[0,0],[h.depth,0],[h.depth,h.width],[0,h.width]].entries()) {
      const p=new THREE.Vector3(u,0,-v).applyMatrix4(mesh.matrixWorld);
      assert.ok(Math.hypot(p.x-h.pts[i][0],p.z+h.pts[i][1])<.003,h.id);
      assert.ok(!terrain.isWater(p.x,-p.z));
    }
    const eye=new THREE.Vector3(h.depth+6,2,-h.width/2).applyMatrix4(mesh.matrixWorld);
    const target=new THREE.Vector3(h.depth,5,-h.width/2).applyMatrix4(mesh.matrixWorld);
    const camera=new THREE.PerspectiveCamera(60,1,.1,80);
    camera.position.copy(eye);camera.lookAt(target);camera.updateMatrixWorld();
    assert.equal(city.pickAt({x:0,y:0},camera)?.id,h.id);
  }
  for(const a of scene.anchors.filter(a=>a.id.startsWith('prairie_'))) {
    assert.ok(field.contains(a.local_e,a.local_n) && !terrain.isWater(a.local_e,a.local_n));
    assert.ok(city.streetRows().some(r=>r.name==='Prairie Avenue'));
  }
  city.dispose();
  console.log(detail,houses.length,'pickable Prairie shells and',scene.structure_ids.length,'dated models');
}
