#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4673. Work from the actual gate sellers, independent of the wall indices.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
import {fairUshers1933} from '../renderers/web/js/fair-ushers-1933.js';
import {loadHeightfield} from './measure_anchors.mjs';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`
export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const {Raycaster,Vector3,DoubleSide}=await import('three');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const doc=JSON.parse(await readFile(new URL('../data/context/1933.json',import.meta.url)));
const field=await loadHeightfield('e1933_burnham_park');
const ids=['north_entrance_booths','gate_23rd_1933','entrance_31st_north','entrance_31st_south'];
const sites=doc.fair_districts.flatMap(d=>d.buildings).filter(b=>ids.includes(b.id));
const sellers=ids.map(id=>fairUshers1933.filter(p=>p.id.startsWith('post_'+id+'_cash_')));
assert.deepEqual(sellers.map(g=>g.length),[5,3,1,1]);
for(const detail of ['full','light']){
  const batch=await createFairDistricts([{year:'1933',buildings:sites}],field.sample,null,detail);
  const meshes=batch.pieces.map(b=>b.piece);
  for(const m of meshes){
    m.material.side=DoubleSide;
    m.updateMatrixWorld();
  }
  const ray=new Raycaster(), down=new Vector3(0,-1,0);
  for(const seller of sellers.flat()){
    const {id,e,n,yaw,dy,counter}=seller;
    assert.equal(seller.role,'ticket');
    assert.equal(seller.action,'sell');
    const y=field.sample(e,n)+dy+counter, theta=yaw*Math.PI/180;
    const a=Math.sin(theta),b=Math.cos(theta);
    // x right as viewed from the approach. d outward from the seller.
    const pt=(x,d,h)=>new Vector3(e+a*d-b*x,y+h,-n-b*d-a*x);
    const height=(x,d,h)=>{
      ray.set(pt(x,d,.38),down);
      const top=ray.intersectObjects(meshes)[0]?.point.y-y;
      assert.ok(Math.abs(top-h)<.005,id+' at '+[x,d]+' expected '+h+' above sill, got '+top);
    };
    // No apparatus blocks the handoff on either side of the glazing.
    for(const x of [-.21,0,.21]) for(const d of [.22,.41,.62]) height(x,d,0);
    height(-.35,.34,.092); // change box divider
    height(.325,.41,.223); // ticket machine
    height(.3,.54,.119);   // unmarked slip projecting beyond the slot
    height(.42,.4,detail==='full'?.094:.064); // strip stock
    // From the approach the price card is below the opening, not
    // covered by the projecting sill. Its face stands .056 m proud.
    const eye=pt(0,2.25,.66), board=pt(0,.464,-.34);
    ray.set(eye,board.clone().sub(eye).normalize());
    const hit=ray.intersectObjects(meshes)[0];
    assert.ok(hit && hit.point.distanceTo(board)<.014,id+' price card');
  }
  console.log(detail,'10 staffed admission windows with price cards, folded tickets, change and clear handoff');
}
