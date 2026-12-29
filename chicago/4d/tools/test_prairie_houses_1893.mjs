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
assert.equal(ids.size,68);
assert.equal(houses.length,64);
assert.equal(houses.filter(h=>h.basis==="address").length,20);
for(const h of houses.filter(h=>h.basis==="address")) {
  assert.ok(h.id.startsWith("prairie_1893_address_"));
  for(const year of [1893,1894]) assert.ok(h.source_ids.includes("chicago_blue_book_"+year));
  assert.ok(h.source_ids.some(s=>s.startsWith("sanborn_1911_")));
}
// Same street number does not mean a later enlargement was present in July.
const july = new Map(houses.map(h => [parseInt(h.label), h]));
assert.equal(july.size,houses.length);
assert.deepEqual(houses.filter(h => h.basis==='earlier').map(h=>parseInt(h.label)).sort(),
  [1613,1615,1702,1919,2013,2126]);
for(const [number,count] of [[1600,3],[1613,2],[1615,2],[1619,3],[1637,2],[1702,2],
  [1815,2],[1919,2],[2003,2],[2013,3],[2120,2],[2126,3]]) {
  const h = july.get(number);
  assert.equal(h.storeys.length,count,h.id);
  assert.ok(h.source_ids.includes('greeley_carlson_1891_92_volume_1'),h.id);
  assert.ok(h.door>=1 && h.door<=h.width-1,h.id);
  for(const v of h.veranda ?? []) assert.ok(Math.abs(h.door-v)>1,h.id+' post in stair');
}
for(const number of [1700,1706,2005]) assert.ok(!july.has(number));
assert.equal(july.get(1702).projections[0].kind,'tower');
// Viewed from Prairie, local v (negative z) increases toward the right.
assert.ok(july.get(1702).projections[0].points[0][0]>july.get(1702).door);
assert.ok(july.get(1815).door<july.get(1815).width/2);
assert.ok(july.get(1919).door>july.get(1919).gable_center);
assert.ok(july.get(1919).arch && july.get(1919).width<8);
assert.equal(july.get(2120).bays.length,4);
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
