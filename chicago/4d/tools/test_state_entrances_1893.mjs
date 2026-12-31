#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4333. Measure the door fronts from both sides of the state pavilions.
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

// The Union News base outlines run counterclockwise. Positive distance
// here is towards a visitor, measured from the middle of a survey edge.
function facade(record,layer,index) {
  const [{piece,pick}]=layer.pieces;
  const p=record.parts[0].pts, [e,n]=p[index], [a,b]=p[(index+1)%p.length];
  const along=new THREE.Vector3(a-e,0,n-b).normalize();
  const outside=new THREE.Vector3(-along.z,0,along.x);
  const center=new THREE.Vector3((a+e)/2,0,-(b+n)/2);
  return (x,h,d,up=false)=>{
    const start=center.clone().addScaledVector(along,x).addScaledVector(outside,up ? .14 : 3);
    start.y=h;
    const dir=up?new THREE.Vector3(0,1,0):outside.clone().negate();
    const hit=new THREE.Raycaster(start,dir).intersectObject(piece)[0];
    const where=record.id+' face '+index+' at '+[x,h];
    assert.ok(hit,where+' missing');
    assert.equal(pick(hit.faceIndex).id,record.id,where+' picking');
    const measured=up?hit.point.y:3-hit.distance;
    assert.ok(Math.abs(measured-d)<.012,where+' expected '+d+' measured '+measured);
  };
}

for(const detail of ['full','light']) {
  const light=detail==='light';
  for(const id of ['state_california','state_indiana']) {
    const record=north.buildings.find(b=>b.id===id);
    const layer=await createFairDistricts([{year:'1893',buildings:[record]}],()=>0,null,detail);
    assert.equal(layer.pieces.length,1);
    const [{piece}]=layer.pieces;
    if(id==='state_california') {
      for(const side of [3,9]) {
        const check=facade(record,layer,side);
        for(const x of [-6.63,0,6.63]) {
          // The three bays have open returns up to the spring of
          // the vault. A vertical ray also checks its winding.
          check(x,5.77,.014);
          check(x,6.27,.29);
          check(x,4,x===0?6.08:6.07,true);
        }
        for(const s of [-1,1]) {
          check(s*6.63,1.33,.16);
          check(s*3.25,1.63,.29);
          check(s*1.12,1.63,.086);
        }
      }
      for(const side of [0,6]) {
        const check=facade(record,layer,side);
        check(.7,4.69,.18);
        if(!light) check(.191,1.38,.184);
      }
    } else {
      for(const side of [0,2]) {
        const check=facade(record,layer,side);
        // Portal tower stands 18 cm ahead of the veranda.
        check(.5,1.63,.18+.078);
        check(.12,3.5,.18+.05);
        if(!light) check(.191,1.48,.18+.184);
        // At 11 cm above the spring the arch follows the first chord.
        const inset=.11*Math.tan(Math.PI/(light?18:36));
        for(const s of [-1,1]) {
          check(s*(1.043-inset),2.73,.18+.225);
          check(s*(1.103-inset),2.73,.18+.15);
          check(s*1.29,1.26,.18+1.52+.14*1.18*(1.43-1.26)/.28);
        }
      }
    }
    const triangles=piece.geometry.attributes.position.count/3;
    // T-4576: California restated from 15,200 on Full: its seven tiled domes are turned
    // on 24 and 36 sides (they were three flat rings of 12 and 24), 15,182 to 18,098. Light is unchanged.
    assert.ok(triangles<=(light?7500:id==='state_california'?18200:15200),id+' entrance detail budget');
    console.log(detail,id,triangles,'triangles, portal depth and picking passed');
    piece.geometry.dispose();
    piece.material.dispose();
  }
}
