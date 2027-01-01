#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4917. Look just above and below the walking plane at each board and
// each joint. A first-hit check alone misses a second face just below it.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
import {loadHeightfield} from './measure_anchors.mjs';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url);
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const T=await import('three');
const {inlandBoats}=await import('../renderers/web/js/water-transport-1893.js');
const {lagoonBoats}=await import('../renderers/web/js/lagoon-boats-1933.js');
const doc=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url)));
const lake=(await loadHeightfield(doc.terrain_epoch)).meta.water_surface_m;
const shore=await loadHeightfield('e1933_burnham_park');
const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0),0,.009);
let samples=0;
function sample(mesh,[x,y,z]){
  ray.ray.origin.set(x,y+.0045,z);
  const hits=ray.intersectObject(mesh,false);
  const where=mesh.name+' at '+x+','+z;
  assert.equal(hits.length,1,where+' has one exposed surface');
  const {face,point}=hits[0];
  assert.ok(face.normal.y>.95 && Math.abs(y-point.y)<.0001,where+' follows the grade');
  samples++;
  return new T.Color().fromBufferAttribute(mesh.geometry.attributes.color,face.a).getHex();
}

function course(mesh,start,end,count,site,joints=true){
  const colors=new Set();
  for(let i=0;i<count;i++){
    const at=t=>sample(mesh,site(start+(end-start)*(i+t)/count));
    colors.add(at(.35));
    if(i && joints){
      const joint=at(0);
      for(const t of [-.09,.09])assert.ok(joint<at(t),'dark joint between the two boards');
    }
  }
  assert.ok(colors.size>=5,mesh.name+' has varied boards');
}

for(const detail of ['full','light']){
  const full=detail==='full';
  const {landings,decks}=inlandBoats(doc.fair_boats,lake,detail,null);
  assert.equal(landings.length,2);
  let landingTriangles=0;
  for(const {mesh,site} of landings){
    landingTriangles+=mesh.geometry.index.count/3;
    const floor=name=>decks.find(d=>d.id===site.id+':'+name);
    const c=site.e-5.2, d=site.e-2.2;
    const ramp=floor('ramp');
    if(!site.landing.steps)course(mesh,site.landing.slope_e,c,36,x=>[x,ramp.heightAt(x),.271-site.n]);
    const y=floor('float').y;
    course(mesh,c,d,12,x=>[x,y,.271-site.n]);
    // Each long board on the full float is laid in three lengths.
    if(full)for(let i=0;i<12;i++)for(const end of [3,-3]){
      const x=c+(i+.35)*(d-c)/12;
      const z=end+(i%3-1)*1.3-.0035-site.n;
      const joint=sample(mesh,[x,y,z]);
      for(const offset of [-.02,.02])assert.ok(joint<sample(mesh,[x,y,z+offset]),'fitted board end');
    }
  }
  // Full saves geometry over the old boxes. Light has room for at most
  // 60 board quads and 57 joint quads beyond the old 6,424 triangles.
  assert.ok(landingTriangles<=(full?10364:6424+2*(60+57)));

  const {pieces,shore:banks,decks:walks}=lagoonBoats(shore.sample,null,detail,{fly(){}});
  let lagoonTriangles=0,lagoonMeshes=0,ramps=0;
  for(const piece of pieces){
    if(banks.pieces.includes(piece))continue;
    const {mesh,record:{id}}=piece;
    mesh.traverse(m=>{
      if(!m.isMesh)return;
      lagoonMeshes++;
      lagoonTriangles+=m.geometry.attributes.position.count/3;
    });
    const ramp=walks.find(d=>d.id.startsWith(id+':') && d.kind==='gangway');
    if(!ramp)continue;
    ramps++;
    const ship=id==='lagoon_byrd_1933', start=ship?-27.2:id==='lagoon_gate'?-.04:-8, end=ship?-4.28:6.4;
    const local=new T.Mesh(mesh.geometry,mesh.material);
    local.name=mesh.name;
    mesh.updateMatrixWorld();
    course(local,start,end,full?60:24,z=>{
      const x=(ship?-2:0)+.271;
      const p=mesh.localToWorld(new T.Vector3(x,0,z));
      return [x,ramp.heightAt(p.x,-p.z)-mesh.position.y,z];
    },full);
    if(!ship)course(local,-7.2,7.2,full?48:24,x=>[x,.58,8.229]);
  }
  assert.equal(ramps,7);
  assert.ok(lagoonMeshes<=(full?43:35));
  assert.ok(lagoonTriangles<=(full?39500:26000));
  console.log(detail,landingTriangles,'landing triangles in 1893,',lagoonTriangles,'lagoon triangles in 1933');
}
console.log('Landing boards and joints passed at',samples,'points on both tiers');
