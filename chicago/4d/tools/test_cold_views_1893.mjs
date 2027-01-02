#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4364, T-4953. Probe the Cold Storage House as its photographs show it, before the July 10 fire.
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
const BLOCK=7.1, PITCH=1.28, INSET=3.54; // corner blocks, their lights, and the tower over each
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
    const depth=(x,h)=>(ray(from(x,h,-2),inward)??99)-2;
    return {length,depth,from,inward};
  }
  // Twenty lights between the corner blocks of a short wall (both fire-day
  // photographs); forty-eight on a long one (counted on the drawing).
  for(let i=0;i<4;i++) {
    const {length,depth}=wall(i), count=length>60?48:20, pitch=(length-2*BLOCK)/count;
    for(let j=0;j<count;j++) {
      const x=BLOCK+(j+.5)*pitch;
      assert.ok(depth(x+.1,16)>1.8,`${i} opening ${j}`);
      assert.ok(depth(x+.5*pitch,16)<1.5,`${i} pier ${j}`);
      assert.ok(depth(x+.28,17.05)<1.5,`${i} round head ${j}`);
    }
    for(const u of [BLOCK/2,length-BLOCK/2]) {
      // Five bays on each block: blind, three open, blind.
      for(let j=-2;j<=2;j++) {
        const d=depth(u+j*PITCH+.1,16);
        if(Math.abs(j)===2) assert.ok(d<.3,`${i} blind bay`); else assert.ok(d>.8,`${i} open bay`);
      }
      assert.ok(depth(u+.3,6.55)<.12 && depth(u+.3,6.55)>.05,'glass of the oval over the door');
      assert.ok(depth(u+.95,6.43)<.05,'raised frame of the oval');
      assert.ok(Math.abs(depth(u,11)-.1)<.02,'plain wall: the slits of the drawing are not in the photographs');
      assert.ok(depth(u+.5,1)<0,'the plinth stands forward under the raised door');
      // Daylight between the columns of each corner cupola.
      assert.ok(depth(u,24)<4,'upper stage');
    }
  }
  for(const i of [1,3]) {
    const {length,depth,from,inward}=wall(i);
    for(const x of [INSET,length-INSET]) {
      assert.equal(ray(from(x,28,-1),inward,9),undefined,'sealed cupola');
      assert.ok(depth(x+.55,28)<3.4,'missing cupola shaft');
      assert.ok(depth(x,31.4)<3.4,'missing dome');
    }
  }
  // The steps of the east portal rise to a door recessed behind five orders.
  const {length,depth,from}=wall(2), down=up.clone().negate();
  for(let k=0;k<9;k++) {
    const h=1.53*(k+1)/9, z=.03-.3*(8-k)+.15;
    const distance=ray(from(length/2+.8,2.2,z),down);
    assert.ok(Math.abs(distance-(2.2-h))<.01,'east tread '+k);
  }
  assert.ok(depth(length/2+.66,2.16)>2.3,'recessed doors');
  assert.ok(depth(length/2+4.8,3)<.5,'projecting portal');
  assert.ok(depth(length/2+6.65,3.2)>1,'side arch');
  const centre=stack.pts.reduce((v,[e,n])=>v.add(new THREE.Vector3(e/4,80/4,-n/4)),new THREE.Vector3());
  assert.ok(Math.abs(80-ray(centre,down,80)-stack.height_m)<.02,'intact central stack');
  const triangles=piece.geometry.attributes.position.count/3;
  const P=piece.geometry.attributes.position; let flat=0;
  for(let i=0;i<P.count;i+=3) {
    const [a,b,c]=[0,1,2].map(k=>new THREE.Vector3().fromBufferAttribute(P,i+k));
    if(b.sub(a).cross(c.sub(a)).length()<1e-9) flat++;
  }
  assert.ok(flat<triangles*.002,flat+' faces without area');
  if(detail==='full')full=triangles;
  else assert.ok(triangles<full*.3,'Light should simplify the ornament');
  console.log(detail,triangles,'triangles, arcades, four open cupolas, east steps and intact stack; empty faces',flat);
  piece.geometry.dispose();
  piece.material.map?.dispose();
  piece.material.dispose();
}
