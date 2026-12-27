#!/usr/bin/env node
// T-4663. Check map 70 against the terrain, adjacent public walks and its open approaches.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { carnival }=await import('../renderers/web/js/carnival-1933.js');
const { createWalker }=await import('../renderers/web/js/walker.js');
const read=async p=>JSON.parse(await readFile(new URL('../data/'+p,import.meta.url),'utf8'));
const doc=await read('context/1933.json');
const field=await loadHeightfield(doc.terrain_epoch);
const terrain={walkHeight:field.sample,surfaceHeight:field.sample,
  isWater:(e,n)=>field.sample(e,n)<=field.meta.water_surface_m};
const routes=(await read('traces/fairgrounds/1933/lagoon-walks.json')).features;
const distance=([e,n],[x,y],[u,v])=>{
  const a=u-x,b=v-y;
  const k=Math.max(0,Math.min(1,((e-x)*a+(n-y)*b)/(a*a+b*b)));
  return Math.hypot(e-x-a*k,n-y-b*k);
};
const fountain=(await read('goto/1933.json')).places.find(p=>p.id==='water_midway_1933');
let first;
for(const detail of ['full','light']){
  const {mesh,record,footprints}=carnival(field.sample,null,detail,doc.fair_furnishings);
  assert.equal(record.id,'ap_carnival_1933');
  assert.equal(record.confidence,'reconstructed');
  if(first)assert.deepEqual(footprints,first);
  first=footprints;
  // Keep the published Go To position and its path to the bubbler clear.
  const stand=[fountain.e,fountain.n];
  for(const {pts} of footprints)for(let i=0;i<pts.length;i++){
    assert.ok(distance(stand,pts[i],pts[(i+1)%pts.length])>=1.2,'fountain arrival clearance');
    assert.ok(distance(pts[i],stand,fountain.of)>=1.2,'fountain approach clearance');
  }
  const g=mesh.geometry;
  for(const key of ['position','color','_confidence','aFairFinish']){
    const attr=g.getAttribute(key);
    assert.equal(attr.count,g.getAttribute('position').count);
    assert.ok(attr.array.every(Number.isFinite));
  }
  assert.ok(g.attributes.position.count/3<(detail==='light'?8000:14000));
  for(const {pts} of footprints)for(const p of pts)assert.ok(!terrain.isWater(...p));
  for(const name of ['Midway frontage from Paris to the rides','Concession lakeside walk',
    'Midway concession crosswalk','Streets of Paris south passage']){
    const {line,width_m}=routes.find(r=>r.name===name);
    for(let i=1;i<line.length;i++)for(const {pts} of footprints)for(const p of pts)
      assert.ok(distance(p,line[i-1],line[i])>width_m/2+.75,name);
  }
  // No ticket barrier across the audience's central aisle. Walk to the
  // stage and back. The boardwalk passes under, not through, the lanterns.
  const camera=new THREE.PerspectiveCamera();
  const walker=createWalker({camera,terrain});
  walker.setContextFootprints(()=>footprints);
  const move={forward:1,strafe:0,yawDelta:0,pitchDelta:0,flying:false,clearLook(){}};
  for(const [e,n,yaw,length] of [[2117,-3959.8,90,24],[2141,-3959.8,270,24],
     [2165,-3977,0,41],[2165,-3936,180,41]]){
    walker.teleport({local_e:e,local_n:n,yaw_deg:yaw});
    const state=walker.state;
    const travelled=()=>Math.hypot(state.e-e,state.n-n);
    for(let i=0;i<600 && travelled()<length;i++)walker.update(.05,move);
    assert.ok(travelled()>=length,detail+' approach blocked at '+[state.e,state.n]);
    assert.ok(Math.abs(yaw%180?state.n-n:state.e-e)<.05);
  }
  const y=field.sample(2141,-3959.8);
  const cast=(x,n,h,dir)=>new THREE.Raycaster(new THREE.Vector3(x,y+h,-n),
    new THREE.Vector3(...dir)).intersectObject(mesh,false)[0]?.distance;
  assert.ok(Math.abs(cast(2141,-3959.8,.7,[1,0,0])-5)<.01);
  assert.ok(cast(2141,-3959.8,1.65,[1,0,0])>10);
  assert.ok(cast(2165,-3973.45,0,[0,1,0])<.1);
  assert.ok(cast(2165,-3973.45,1.65,[0,1,0])>1);
  assert.ok(cast(2148,-3942,1.65,[0,0,-1])>6);
  console.log(detail,'A & P stage, garden aisle, boardwalk and kitchen checked');
}
