#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4364. See PAGEANT-VIEWS.md. Ray-test the visitor-facing surfaces in
// the combined district mesh, including all four records and detail tiers.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const {Raycaster,Vector3}=await import('three');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const doc=JSON.parse(await readFile(new URL('../data/context/1933.json',import.meta.url)));
const records=doc.fair_districts.flatMap(d=>d.buildings);
const sites=['pageant_grandstand','pageant_stage','pageant_stage_north','pageant_stage_south']
  .map(id=>records.find(b=>b.id===id));
const [stand,stage,north,south]=sites;
const base=3;
const mix=(a,b,t)=>a.map((v,i)=>v+t*(b[i]-v));
function near(actual,expected,name) {
  assert.ok(Math.abs(actual-expected)<.003,name+' '+actual+' vs '+expected);
}
for(const detail of ['full','light']) {
  const {pieces,footprints,decks}=await createFairDistricts([{year:'1933',buildings:sites}],()=>base,null,detail);
  assert.deepEqual(footprints.map(f=>f.pts),sites.flatMap(b=>b.parts.map(p=>p.pts)));
  assert.equal(decks.length,90);
  const meshes=pieces.map(p=>p.piece);
  function depth(site,a,b,t,height,distance=1.2) {
    const [x,n]=mix(a,b,t);
    const inward=new Vector3(a[1]-b[1],0,a[0]-b[0]).normalize();
    const origin=new Vector3(x,base+height,-n).addScaledVector(inward,-distance);
    const [hit]=new Raycaster(origin,inward,0,distance+1).intersectObjects(meshes,false);
    assert.ok(hit,'missing '+site.id+' at '+height+' m');
    assert.equal(pieces.find(p=>p.piece===hit.object).pick(hit.faceIndex).id,site.id);
    return distance-hit.distance;
  }

  // Both ends have a setback between the two eaves.
  const [,,a,b]=stand.parts.at(-1).pts;
  for(const t of [.11,.89]) {
    near(depth(stand,a,b,t,2.47),.81,'lower canopy');
    near(depth(stand,a,b,t,2.8),.42,'step');
    near(depth(stand,a,b,t,3.06),.62,'upper canopy');
  }
  near(depth(stand,a,b,.47,2.38),.045,'gold band edge');
  // The last bank must not protrude through the west screen.
  for(const t of [.118,.377,.628,.873])near(depth(stand,a,b,t,6.05),0,'unbroken rear wall');

  // Sample the front of each backrest and pass a ray through each aisle.
  let previous=.43;
  for(const [tier,{pts:[p,q,r,s],height_m:h}] of stand.parts.entries()) {
    const rows=tier===3?6:8;
    for(let j=1;j<=rows;j++) {
      const top=previous+(h-previous)*j/rows;
      const u=(j-(tier===3&&j===rows ? .50 : .23))/rows;
      const l=mix(p,s,u), right=mix(q,r,u);
      for(let i=0;i<4;i++) {
        const z=depth(stand,l,right,(i+.5)/4,top+.24,.25);
        assert.ok(z<-.17&&z>-.2,'seat back in row '+j+', tier '+tier+', block '+i);
      }
      for(let i=1;i<=3;i++) {
        const [x,n]=mix(l,right,i/4);
        const ray=new Raycaster(new Vector3(x,base+top+.6,-n),new Vector3(0,-1,0),0,1.2);
        const [step]=ray.intersectObjects(meshes,false);
        assert.ok(step,'missing aisle floor');
        near(step.point.y,base+top-.42,'clear aisle');
      }
    }
    previous=h;
  }
  // The rear curb remains below the lake view, just inside the trace.
  const [p,q]=stage.parts[0].pts;
  near(depth(stage,p,q,.5,1.43),-.1,'rear curb');
  const [x,n]=mix(p,q,.5);
  const [cap]=new Raycaster(new Vector3(x-.2,base+2,-n),new Vector3(0,-1,0)).intersectObjects(meshes,false);
  near(cap.point.y,base+1.219+.41,'cap');
  for(const wing of [north,south]) {
    const pts=wing.parts[0].pts;
    near(depth(wing,pts[2],pts[3],.6,3.53),.12,'wing cornice');
    const edge=wing===north?3:1;
    near(depth(wing,pts[edge],pts[(edge+1)%4],.06,2.3),.31,'inner return');
  }
  console.log(detail,meshes.reduce((n,m)=>n+m.geometry.attributes.position.count/3,0),'triangles, 120 seat banks, 90 clear treads, apron and wings');
  for(const m of meshes)m.geometry.dispose();
  meshes[0].material.dispose();
}
