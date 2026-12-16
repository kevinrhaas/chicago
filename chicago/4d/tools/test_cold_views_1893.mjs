#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4364. Probe the Cold Storage House before the July 10 fire.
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
const site=city.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='cold_storage_house');
const [house,stack]=site.parts;
const up=new THREE.Vector3(0,1,0);
let full;
for(const detail of ['full','light']) {
  const {pieces}=await createFairDistricts([{year:'1893',buildings:[site]}],()=>0,null,detail);
  const [{piece,pick}]=pieces;
  function ray(origin,dir,range=12) {
    const [hit]=new THREE.Raycaster(origin,dir,0,range).intersectObject(piece);
    if(hit)assert.equal(pick(hit.faceIndex).id,site.id);
    return hit?.distance;
  }
  function wall(i) {
    const [a,b,c]=[i,i+1,i+3].map(k=>{
      const [e,n]=house.pts[k%4];
      return new THREE.Vector3(e,0,-n);
    });
    const length=b.distanceTo(a);
    const along=b.sub(a).normalize(), inward=c.sub(a).normalize();
    const from=(x,h,z)=>a.clone().addScaledVector(along,x).addScaledVector(inward,z).addScaledVector(up,h);
    const depth=(x,h)=>ray(from(x,h,-2),inward)-2;
    return {length,depth,from,inward};
  }
  for(const i of [1,3]) {
    const {length,depth,from,inward}=wall(i);
    // Twenty lights between the shoulder piers. At mid-height each
    // glazed opening is roughly 44% of a bay wide in the short-wall photo.
    const pitch=(length-14)/20;
    for(let j=0;j<20;j++) {
      const x=7+(j+.5)*pitch;
      for(const s of [-1,1]) {
        assert.ok(depth(x+s*.19*pitch,17)>1.3,'opening '+j);
        assert.ok(depth(x+s*.25*pitch,17)<.86,'pier '+j);
        assert.ok(depth(x+s*.19*pitch,17.95)<.86,'curved head '+j);
      }
      assert.ok(depth(x,17.95)>1.3,'crown '+j);
    }
    for(const x of [3.5,length-3.5]) {
      assert.ok(depth(x+.3,6.24)<.07,'oval over door');
      assert.ok(depth(x+.3,7.2)>.1,'wall above grille');
      assert.ok(depth(x,11)>.1,'omit vertical slots seen only in drawing');
      // The gap between the upper columns is open to the sky even
      // in Light. Stop the ray before it can reach the central stack.
      assert.equal(ray(from(x+.58,29,-1),inward,9),undefined,'sealed cupola');
      assert.ok(depth(x,29)<3,'missing cupola shaft');
      assert.ok(depth(x,31)<3,'missing dome');
    }
  }
  // Projecting hoods over the recessed groups on both faces of
  // each corner, with the pier faces forward of the dark openings.
  for(let i=0;i<4;i++) {
    const {length,depth}=wall(i);
    for(const m of [3.5,length-3.5]) {
      for(const j of [-1,0,1]) {
        assert.ok(depth(m+j*1.26,17)>.33,'recessed light');
        assert.ok(depth(m+j*1.26,18)<.02,'hood');
      }
      for(const j of [-1.5,-.5,.5,1.5]) assert.ok(depth(m+j*1.26,17)<.07,'pier');
    }
  }
  const {length,depth,from}=wall(2);
  for(let i=0;i<4;i++) {
    const down=up.clone().negate();
    const distance=ray(from(length/2+.8,1.1,.12+i*.23),down);
    assert.ok(Math.abs(distance-(1.1-.17*(i+1)))<.01,'east tread '+i);
  }
  assert.ok(depth(length/2+.66,2.16)>0.94,'recessed doors');
  assert.ok(depth(length/2+4.04,3)<.46,'projecting portal');
  const centre=stack.pts.reduce((v,[e,n])=>v.add(new THREE.Vector3(e/4,80/4,-n/4)),new THREE.Vector3());
  assert.ok(Math.abs(80-ray(centre,up.clone().negate(),80)-stack.height_m)<.02,'intact central stack');
  const triangles=piece.geometry.attributes.position.count/3;
  if(detail==='full')full=triangles;
  else assert.ok(triangles<full,'Light should simplify the ornament');
  console.log(detail,triangles,'triangles, short arcades, four open cupolas, east steps and intact stack');
  piece.geometry.dispose();
  piece.material.map?.dispose();
  piece.material.dispose();
}
