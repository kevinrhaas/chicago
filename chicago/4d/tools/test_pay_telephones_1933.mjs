#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4712. Read the 23rd Street gate from the public side of the glass.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
import {loadHeightfield} from './measure_anchors.mjs';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const {Raycaster,Vector3}=await import('three');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const doc=JSON.parse(await readFile(new URL('../data/context/1933.json',import.meta.url)));
const gate=doc.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='gate_23rd_1933');
const field=await loadHeightfield('e1933_burnham_park');
const y=Math.max(...gate.parts.flatMap(p=>p.pts.map(([e,n])=>field.sample(e,n))));
const east=2071.335,north=-3810.332, bearing=86.11*Math.PI/180;
const a=Math.sin(bearing),b=Math.cos(bearing);
const at=(x,h,d)=>new Vector3(east-b*x+a*d,y+h,-north-a*x-b*d);
// Angular agreement with the Incubators fingerpost in the model.
const azimuth=Math.atan2(east-2127.42,north+3806.50)*180/Math.PI+360;
assert.ok(Math.abs(azimuth-264)<3);
for(const detail of ['full','light']){
  const result=await createFairDistricts([{year:'1933',buildings:[gate]}],field.sample,null,detail);
  assert.equal(result.footprints.length,5);
  const meshes=result.pieces.map(r=>r.piece);
  for(const m of meshes)m.updateMatrixWorld();
  function visible(eye,target,label,tolerance=.005){
    const ray=new Raycaster(eye,target.clone().sub(eye).normalize());
    const hit=ray.intersectObjects(meshes)[0];
    assert.ok(hit&&hit.point.distanceTo(target)<tolerance,label+' off by '+hit?.point.distanceTo(target));
  }
  for (const x of [-.362,.362]) {
    const eye=at(x,1.61,.56);
    assert.ok(Math.abs(eye.y-field.sample(eye.x,-eye.z)-1.61)<.12);
    visible(eye,at(x+.016,1.425,-.523),'mouthpiece',.012);
    visible(eye,at(x-.134,1.465,-.586),'receiver',.01);
    visible(eye,at(x-.06,1.232,-.541),'coin return');
    visible(eye,at(x, .949,-.584),'writing shelf');
    for(const dx of [-.039,0,.039])
      visible(eye,at(x+dx,1.632,-.594),'coin slot');
    // The right-hand door recedes. The left and right jambs must
    // conceal the recess outside the opening.
    for(const s of [-1,1])visible(eye,at(x+s*.32,1.36,0),'jamb');
    for(const h of [.31,1.72])visible(eye,at(x-.2,h,-.721),'open doorway');
    visible(at(x,1.61,3.2),at(x,2.25,.057),'name board');
  }
  console.log(detail,'23rd Street public telephones, both receivers and both three-slot gauges visible');
}
