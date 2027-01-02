#!/usr/bin/env node
// T-4959. No tree or shrub of the 1933 fair comes straight out of a paving slab: each one that
// stands on paving is inside a bed's soil, its coping shows above the slab, and no bed touches
// a building.
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {readFile} from 'node:fs/promises';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);
const THREE=await import('three');
const {plantingBeds1933,createPlantingBeds1933,COPING_M}=await import('../renderers/web/js/planting-beds-1933.js');
const {WALK_LIFT}=await import('../renderers/web/js/fair-walks.js');
const data=JSON.parse(await readFile(new URL('../data/context/1933.json',import.meta.url)));
const rows=data.fair_furnishings, walks=data.fair_walks;

// A slab of our own first, so the rule is seen to pick the paved plants and no others.
const slab=[{en_cm:'0 0 1000 0 1000 1000 0 1000',triangles:'0 1 2 0 2 3'}];
const plant=(kind,e,n,w=0,d=0)=>[kind,e,n,1.2,0,null,w,d];
const picked=plantingBeds1933([plant('elm',2,2),plant('elm',20,2),plant('shrub',6,6),plant('shrub',7,6),
  plant('deciduous',8,2),plant('flowerbed',8,2,2,2),plant('bench',4,4)],slab);
assert.deepEqual(picked.map(b=>b.plants.map(p=>p[0])),[['elm'],['shrub','shrub']],
  'paved plants only, neighbours together, and none that has a bed already');

const ground=(e,n)=>.01*(e-2000)+.02*Math.sin(n);
const inside=(pts,x,y)=>pts.reduce((c,[x1,y1],i)=>{
  const [x2,y2]=pts[(i+1)%pts.length];
  return (y1>y)!==(y2>y) && x<(x2-x1)*(y-y1)/(y2-y1)+x1 ? !c : c;
},false);
const walls=data.fair_districts.flatMap(d=>d.buildings).flatMap(b=>b.parts.map(p=>[b.id,p.pts]));
for (const detail of ['light','full']) {
  const {beds,meshes}=createPlantingBeds1933(rows,walks,ground,null,detail);
  const plants=beds.flatMap(b=>b.plants);
  assert.ok(plants.filter(p=>p[0]!=='shrub').length>=38,'the trees on the courts and promenades');
  assert.equal(new Set(plants).size,plants.length,'one bed to a plant');
  let triangles=0;
  for (const mesh of meshes) {
    const {position,normal}=mesh.geometry.attributes;
    triangles+=mesh.geometry.index.count/3;
    assert.ok(position.array.every(Number.isFinite) && normal.array.every(Number.isFinite));
    mesh.updateMatrixWorld();
  }
  assert.ok(triangles<(detail==='light'?6000:20000),`${detail}: ${triangles} triangles`);
  const ray=(e,n)=>new THREE.Raycaster(new THREE.Vector3(e,40,-n),new THREE.Vector3(0,-1,0)).intersectObjects(meshes,false)[0];
  for (const {e,n,c,s,w,d,plants:group} of beds) {
    const at=(u,v)=>[e+u*c-v*s,n+u*s+v*c];
    for (const [,x,y] of group) {
      const u=(x-e)*c+(y-n)*s, v=(y-n)*c-(x-e)*s;
      assert.ok(Math.abs(u)<w-COPING_M-.1 && Math.abs(v)<d-COPING_M-.1,'the stem comes up inside the coping');
      assert.ok(ray(x,y)?.point.y>ground(x,y)+WALK_LIFT,'through soil, over the slab');
    }
    for (const [u,v] of [[w-.06,0],[.06-w,0],[0,d-.06],[0,.06-d]]) {
      const [x,y]=at(u,v), hit=ray(x,y);
      const over=hit?.point.y-ground(x,y)-WALK_LIFT;
      assert.ok(over>COPING_M-.03 && over<.3,`a coping over the slab (${over})`);
    }
    for (const [u,v] of [[w,d],[w,-d],[-w,d],[-w,-d],[0,0]]) for (const [id,pts] of walls) {
      assert.ok(!inside(pts,...at(u,v)),`a bed in ${id}`);
    }
  }
  console.log(`${detail}: ${beds.length} beds for ${plants.length} plants in ${meshes.length} pieces, ${triangles} triangles`);
}
