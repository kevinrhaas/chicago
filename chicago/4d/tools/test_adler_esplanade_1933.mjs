#!/usr/bin/env node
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
const THREE=await import('three');
const {createWalker}=await import('../renderers/web/js/walker.js');
const {furnishFair}=await import('../renderers/web/js/fair-furnishings.js');
const {createHedges}=await import('../renderers/web/js/hedges-1933.js');
const {createFairFlowers}=await import('../renderers/web/js/fair-flowers-1933.js');
const {applyFairFinish}=await import('../renderers/web/js/fair-materials-1933.js');
const {fairStem}=await import('../renderers/web/js/fair-trees-1933.js');
const data=new URL('../data/',import.meta.url);
const doc=JSON.parse(await readFile(new URL('context/1933.json',data)));
const scene=JSON.parse(await readFile(new URL('scenes/1933.json',data)));
const field=await loadHeightfield(scene.terrain_epoch);
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,
  isWater:(e,n)=>!field.contains(e,n)||field.sample(e,n)<=field.meta.water_surface_m};
const rows=doc.fair_furnishings.filter(([,e,n])=>e>2320&&e<2499&&n>-2300&&n<-2260);
const pools=rows.filter(([k])=>k==='pool').sort((a,b)=>a[1]-b[1]);
assert.equal(pools.length,12);
const theta=-pools[0][4]*Math.PI/180;
for(let i=1;i<12;i++){
  const a=pools[i-1],b=pools[i];
  assert.ok(Math.abs(Math.hypot(a[1]-b[1],a[2]-b[2])-a[6])<.001);
}
// Cast through the permanent foliage alone. Close-up leaf cards can hide
// daylight between panels until someone takes a few steps back.
function clippedHeight(mesh,e,n) {
  const ray=new THREE.Raycaster(new THREE.Vector3(e,100,-n),new THREE.Vector3(0,-1,0));
  const hit=ray.intersectObject(mesh,false)[0];
  return hit ? hit.point.y-field.sample(e,n) : 0;
}
const move={forward:1,strafe:0,yawDelta:0,pitchDelta:0,flying:false,clearLook(){}};
for(const tier of ['light','full']){
  const fair=furnishFair(rows,field.sample,null,tier,'1933',null,
    {createHedges,createFairFlowers,applyFairFinish,fairStem});
  const water=fair.meshes.find(m=>m.name.endsWith(':pool'));
  assert.equal(water.count,12);
  // Twelve pools, and the waste cans the lawns register has since stood beside the walks.
  const cans=rows.filter(([k])=>k==='can').length;
  assert.equal(fair.footprints.length,12+cans);
  assert.equal(fair.stems.length,24);
  assert.equal(fair.meshes.find(m=>m.name.endsWith(':lamplight')).count,24);
  for(const m of fair.meshes){
    assert.ok(m.geometry.attributes.position.array.every(Number.isFinite));
    assert.ok(m.instanceMatrix.array.every(Number.isFinite));
  }
  // Each of the four clipped borders continues past eleven crossbars.
  const hedge=fair.meshes.find(m=>m.name.endsWith(':hedge'));
  assert.equal(hedge.count,48);
  const joints=rows.filter(([k,x])=>k==='hedge'&&x<pools.at(-1)[1]-1);
  assert.equal(joints.length,44);
  for (const [,e,n,h,,,w] of joints) {
    const x=e+(w/2-.005)*Math.cos(theta),y=n+(w/2-.005)*Math.sin(theta);
    assert.ok(clippedHeight(hedge,x,y)>.8*h,'gap at the Adler pool joint '+e+','+n);
  }

  // The Electrical Court has eight hedge joins around its fountain.
  // Four breaks in the planting give access to the pool.
  const border=doc.fair_furnishings.filter(([k,e,n])=>
    k==='hedge'&&Math.hypot(e-2362.945,n+3181.09)<15);
  const planting=createHedges(border,field.sample,null,tier);
  const arc=planting.meshes.find(m=>m.name.endsWith(':court'));
  assert.equal(arc.count,12);
  const height=(angle,r=14)=>clippedHeight(arc,
    2362.945+r*Math.sin(angle*Math.PI/180),-3181.09+r*Math.cos(angle*Math.PI/180));
  for (const angle of [-29,26,44,62,118,136,154,209]) {
    assert.ok(height(angle)>.5,'gap in the circular hedge at '+angle);
    assert.equal(height(angle,14.5),0,'tangent sticks out at '+angle);
  }
  for (const angle of [0,90,180,270]) for (const offset of [-5,0,5])
    assert.equal(height(angle+offset),0,'blocked approach at '+angle);

  const shader={...THREE.ShaderLib.standard,uniforms:{}};
  water.material.onBeforeCompile(shader);
  assert.match(shader.fragmentShader,/adlerFlake/);
  assert.match(shader.fragmentShader,/adlerBranch/);
  assert.ok(shader.uniforms.uFairLight&&shader.uniforms.uFountain);
  const camera=new THREE.PerspectiveCamera();
  const walker=createWalker({camera,terrain,decks:[],spawn:scene.spawn});
  walker.setContextFootprints(()=>fair.footprints);
  for(const side of [-1,1]){
    const e=2325,n=pools[0][2]+(e-pools[0][1])*Math.tan(theta)+side*6;
    walker.teleport({local_e:e,local_n:n,yaw_deg:90+pools[0][4]});
    for(let i=0;i<2200&&walker.state.e<2498;i++)walker.update(.05,move);
    assert.ok(walker.state.e>=2498,'side lane obstructed');
  }
  for(const [,e,n] of pools){
    const ray=new THREE.Raycaster(new THREE.Vector3(e,100,-n),new THREE.Vector3(0,-1,0));
    const y=ray.intersectObject(water,false)[0]?.point.y;
    assert.ok(Math.abs(y-field.sample(e,n)-.163)<.001,'water above paving and below coping');
    walker.teleport({local_e:e,local_n:n-6,yaw_deg:0});
    for(let i=0;i<100;i++)walker.update(.05,move);
    assert.ok(walker.state.n<n-3.49 && walker.state.n>n-4.2,'near edge should stop the walker');
  }
  console.log(tier,'Both Adler walks, twelve pools, four borders and Electrical Court arcs checked');
}
