#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import assert from 'node:assert/strict';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE=await import('three');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const city=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url),'utf8'));
const site=city.fair_districts.flatMap(d=>d.buildings).find(s=>s.id==='foreign_canada');
const [c,,a,b]=site.parts[0].pts;
// Use the affine frame of the registered southeast edge, including the skew.
function position(x,z,h) {
  const component=i=>(a[i]+b[i])/2+x*(b[i]-a[i])/20.74+z*(c[i]-b[i])/13.07;
  return new THREE.Vector3(component(0),h,-component(1));
}
function near(value,want,where) {
  assert.ok(Math.abs(value-want)<.004,where+' measured '+value+', expected '+want);
}
for(const detail of ['full','light']) {
  const layer=await createFairDistricts([{year:'1893',buildings:[site]}],()=>0,null,detail);
  const [{piece,pick}]=layer.pieces;
  assert.deepEqual(layer.footprints.map(p=>p.pts),[site.parts[0].pts]);
  assert.equal(layer.footprints[0].passages.length,4);
  const ray=new THREE.Raycaster();
  function probe(x,z,angle) {
    const s=Math.sin(angle),c=Math.cos(angle);
    return (u,y,from=1)=>{
      const point=v=>position(x+u*c-v*s,z+u*s+v*c,y);
      const start=point(from), dir=point(from+1).sub(start);
      const scale=dir.length();
      ray.set(start,dir.normalize());
      const [hit]=ray.intersectObject(piece);
      assert.ok(hit,'missed the pavilion at '+[x,z,angle,u,y]);
      assert.equal(pick(hit.faceIndex).id,site.id);
      return from+hit.distance/scale;
    };
  }
  // Official Directory p.109. Three front openings and one on each end.
  function door(face,x) {
    near(face(x-.66,2),2.35,'left jamb');
    near(face(x+.66,2),2.35,'right jamb');
    near(face(x+.21,2),2.501,'leaf behind jamb');
    near(face(x,3.17),2.507,'transom');
    near(face(x,3.42),2.31,'door hood');
  }
  const front=probe(0,0,0);
  for(const x of [-1.94,0,1.94])door(front,x);
  for(const sign of [-1,1])door(probe(sign*10.37,6.535,sign*Math.PI/2),0);
  const rear=probe(0,13.07,Math.PI);
  near(rear(0,1),2.55,'solid rear plinth');
  near(rear(0,2),2.495,'rear sash');
  // Both Flinn and the Directory show the balcony advancing over the doors.
  near(front(0,4.28,-2),-.70,'central lip');
  near(front(5,4.28,-2),-.19,'straight return');
  near(front(.71,5.01,-2),-.14,'bowed rail');
  // Test all twelve sides of the tower, including those hidden from the plaza.
  for(let j=0;j<12;j++) {
    const bay=probe(0,3.94,j*Math.PI/6);
    const pier=probe(0,3.94,(j+.5)*Math.PI/6);
    near(bay(0,9.52,-4),-2.294,'tower light');
    near(pier(0,9.52,-4),-2.497,'pilaster');
    near(bay(0,11.1,-4),-2.33,'panel field');
    near(bay(0,11.45,-4),-2.40,'panel head');
    if(detail==='full')near(bay(0,11.66,-4),-2.49,'dentil');
  }
  console.log(detail,site.id,'five doorways, four approaches, bowed balcony and twelve tower bays passed');
  piece.geometry.dispose();
  piece.material.dispose();
}
