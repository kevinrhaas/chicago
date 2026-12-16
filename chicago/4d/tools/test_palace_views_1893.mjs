#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4356. Read the south gallery in the district mesh from North Pond.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const THREE=await import('three');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const city=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url)));
const site=city.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='palace_fine_arts');
const pts=site.parts[0].pts;

for(const detail of ['full','light']) {
  const layer=await createFairDistricts([{year:'1893',buildings:[site]}],()=>0,null,detail);
  const [{piece,pick}]=layer.pieces;
  function elevation(edge) {
    const [a,b]=pts[edge], [c,d]=pts[edge+1], w=Math.hypot(c-a,d-b);
    const along=new THREE.Vector3((c-a)/w,0,(b-d)/w);
    const into=new THREE.Vector3(along.z,0,-along.x);
    return (fraction,height)=>{
      const start=new THREE.Vector3(a,height,-b).addScaledVector(along,w*fraction).addScaledVector(into,-2);
      const [hit]=new THREE.Raycaster(start,into,0,10).intersectObject(piece);
      assert.ok(hit,`missing face on edge ${edge} at ${fraction}, height ${height}`);
      assert.equal(pick(hit.faceIndex).id,site.id);
      return hit.distance-2;
    };
  }
  for(const edge of [13,21]) {
    const depth=elevation(edge);
    // Plates 59 and 60. Eleven exposed shafts, twelve open bays.
    for(let i=1;i<12;i++)assert.ok(depth(i/12,4)<.8,'column '+i);
    for(let i=0;i<12;i++) {
      const at=(offset,height)=>depth((i+offset)/12,height);
      assert.ok(at(.5,4)>3.9,'bay behind shafts '+i);
      assert.ok(at(.5,1.02)<1.1 && at(.72,1.21)>3.9,'open lower rail '+i);
      assert.ok(at(.5,11.51)<.5,'paired grille divider '+i);
      for(const t of [.30,.70]) {
        assert.ok(at(t,11.51)<.5,'crossing braces '+i);
        assert.ok(at(t,11.85)>1,'recess behind grille '+i);
      }
    }
  }
  for(const edge of [10,11,23,24]) {
    const depth=elevation(edge);
    assert.ok(depth(.5,13)<.6,'corner pediment');
    for(const i of [3,5])assert.ok(depth(i/8,4)<.25,'engaged shaft');
    for(const i of [1,2,3]) {
      const x=i/4;
      assert.ok(depth(x,4)-depth(x,7.94)>.18,'raised medallion '+i);
    }
  }
  // The clerestory is visible past the low gables on the pond side.
  // Check both southern pavilion centres and the untouched north pair.
  const down=new THREE.Vector3(0,-1,0);
  for(const part of site.parts.slice(8)) {
    const centre=part.pts.reduce((p,[x,y])=>p.add(new THREE.Vector3(x,0,-y)),
      new THREE.Vector3()).divideScalar(part.pts.length);
    centre.y=30;
    const [hit]=new THREE.Raycaster(centre,down).intersectObject(piece);
    assert.ok(hit,'pavilion roof');
    const south=-centre.z<pts[6][1];
    assert.ok(south ? hit.point.y<=13.61 : hit.point.y>17.8,'corner roof profile');
  }
  console.log('1893 Palace of Fine Arts',detail,'south galleries and corner returns passed');
  piece.geometry.dispose();
  piece.material.map?.dispose();
  piece.material.dispose();
}
