#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// The district walking test exercises the passage centers. Check the
// geometry away from the paths, picking, both booth forms and both tiers.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { midwayFronts } from '../renderers/web/js/midway-fronts-1893.js';
import { irishMidway } from '../renderers/web/js/irish-midway-1893.js';
import { showsMidway } from '../renderers/web/js/shows-midway-1893.js';
import { turkishMidway } from '../renderers/web/js/turkish-midway-1893.js';
import { villageMidway } from '../renderers/web/js/village-midway-1893.js';
import { bazaarsMidway } from '../renderers/web/js/bazaars-midway-1893.js';
import { midwayGate } from '../renderers/web/js/midway-booths-1893.js';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const {furnishFair}=await import('../renderers/web/js/fair-furnishings.js');
const read=async name=>JSON.parse(await readFile(new URL('../data/traces/fairgrounds/1893/'+name+'.json',import.meta.url)));
const {buildings}=await read('midway');
const {sites}=await read('midway-details');
const {halls}=await import('../renderers/web/js/exhibition-halls-1893.js');
const entries=[...midwayFronts,...irishMidway,...villageMidway,...showsMidway,...turkishMidway,...bazaarsMidway];
assert.equal(entries.length,13);
assert.equal(new Set(entries.map(([id])=>id)).size,13);
for(const [id,draw] of entries) assert.equal(halls.get(id),draw);
const ids=[5,11,16,20,26,30,34,37].map(n=>'midway_'+n);
const rows=sites.filter(s=>s.kind==='kiosk' && midwayGate(s.e,s.n)).map(s=>{
  assert.equal(s.ref,midwayGate(s.e,s.n)==='cottage'?11:12);
  return [s.kind,s.e,s.n,s.height,s.yaw,s.color,0,0];
});
assert.equal(rows.length,14);

// Registered quadrilaterals run counterclockwise in east, north.
function contains(pts,x,z,margin=.003) {
  return pts.every(([e,n],j)=>{
    const [u,v]=pts[(j+1)%pts.length];
    return (u-e)*(z-n)-(v-n)*(x-e)>=-margin*Math.hypot(u-e,v-n);
  });
}
const full=new Map();
for(const detail of ['full','light']) {
  let count=0;
  for(const id of ids) {
    const site=buildings.find(record=>record.id===id);
    assert.ok(site.source_ids.includes('flinn_1893_official_guide'));
    if(id!=='midway_16') assert.ok(site.source_ids.includes('official_views_columbian_1893'));
    const district=[{year:'1893',buildings:[site]}];
    const {pieces,footprints}=await createFairDistricts(district,()=>0,null,detail);
    assert.equal(pieces.length,1);
    const [{piece,pick}]=pieces;
    const {position,normal,aFairCloth}=piece.geometry.attributes;
    assert.equal(pick(0).id,id);
    assert.equal(pick(position.count/3-1).id,id);
    assert.deepEqual(footprints.map(fp=>fp.pts),site.parts.map(p=>p.pts));
    assert.ok(footprints.every(fp=>fp.walls?.length>0));
    const heights=site.parts.map(()=>-Infinity);
    for(let i=0;i<position.count;i++) {
      if(aFairCloth?.getW(i)) continue;
      const x=position.getX(i),n=-position.getZ(i),y=position.getY(i);
      // A stone apron bridges the walk compiler’s clearance at both Irish gates.
      const apron=(id==='midway_34'||id==='midway_37')&&y>.08&&y<.13;
      const index=site.parts.findIndex(part=>contains(part.pts,x,n,apron ? .67 : .003));
      assert.ok(index>=0,id+' outside its lot at '+[x,n]);
      assert.ok(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.99,id+' degenerate face');
      heights[index]=Math.max(heights[index],y);
    }
    for(const [i,h] of heights.entries()) {
      assert.ok(Math.abs(h-site.parts[i].height_m)<.01,id+' part '+i+' wrong height');
    }
    count+=position.count/3;
    if(detail==='full') full.set(id,position.count);
    else assert.ok(position.count<full.get(id),id+' missing light tier');
    piece.geometry.dispose();
    piece.material.dispose();
  }
  const booths=furnishFair(rows,()=>0,null,detail,'1893');
  const models=booths.meshes.filter(m=>m.name==='context:fair:furnishing:kiosk');
  assert.deepEqual(models.map(m=>m.count).sort((a,b)=>a-b),[2,12]);
  assert.equal(booths.footprints.length,14);
  for(const mesh of models) {
    mesh.geometry.computeBoundingBox();
    const {min,max}=mesh.geometry.boundingBox;
    assert.ok(min.x>=-.576 && max.x<=.576 && min.z>=-.426 && max.z<=.426);
    assert.ok(Math.abs(min.y)<.001 && Math.abs(max.y-1)<.001);
  }
  console.log('1893',detail,ids.length,'Midway concessions,',count,'triangles,',rows.length,'gate structures');
}
