#!/usr/bin/env node
import { pavingData } from '../renderers/web/js/paving-data.js';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';

const root=new URL('../',import.meta.url);
const web=new URL('renderers/web/',root).href;
const three=web+'vendor/three-0.185.1/three.module.js';
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three') return {url:'${three}',shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const THREE=await import(three);
const { addFairBuses }=await import(web+'js/fair-buses-1933.js');
const {loadHeightfield}=await import(new URL('tools/measure_anchors.mjs',root));
const scene=JSON.parse(readFileSync(new URL('data/scenes/1933.json',root)));
const f=await loadHeightfield(scene.terrain_epoch);
const doc=JSON.parse(readFileSync(new URL('data/context/1933.json',root)));
const here=[...scene.anchors,scene.spawn].map(({local_e,local_n})=>[local_e,local_n]);
const platforms=doc.fair_walks.map(walk=>{
 const {coords:p,indices}=pavingData(walk);
 const pts=[];for(let i=0;i<p.length;i+=2)pts.push(new THREE.Vector3(p[i]/100,0,-p[i+1]/100));
 const tris=[];
 for(let i=0;i<indices.length;i+=3)tris.push(new THREE.Triangle(...indices.slice(i,i+3).map(j=>pts[j])));
 return tris;
}).flat();
const {circuit}=await import('../renderers/web/js/bus-service-1933.js');
const lanes=[circuit(false),circuit(true)];
const onLane=(e,n)=>lanes.some(path=>path.some(([x,z],i)=>{
 if(!i)return false;
 const [a,b]=path[i-1],u=x-a,v=z-b,t=Math.max(0,Math.min(1,((e-a)*u+(-n-b)*v)/(u*u+v*v||1)));
 return Math.hypot(e-a-u*t,-n-b-v*t)<2.2;
}));
let full;
for(const detail of ['full','light']) {
 const result={pieces:[],footprints:[]};
 const mats=[];
 const sites=addFairBuses(result,f.sample,{patch:m=>mats.push(m)},detail);
 const keys=sites.map(s=>s.id);
 assert.equal(mats.length,1);
 assert.equal(keys.length,new Set(keys).size);
 assert.equal(sites.length,result.pieces.length);
 const coaches=[],stops=[];
 let tris=0;
 for(const {piece,pick} of result.pieces) {
   const id=piece.name;
   assert.equal(id,pick().id);
   assert.ok(pick().source_ids.includes('century_of_progress_1933_official_guide'));
   assert.equal(piece.material,mats[0]);
   assert.ok(piece.castShadow && piece.receiveShadow);
   piece.updateMatrixWorld();
   const g=piece.geometry, p=g.attributes.position;
   for (const attr of ['color','normal','position','_confidence']) {
     assert.equal(g.attributes[attr].count,p.count);
     assert.ok(g.attributes[attr].array.every(Number.isFinite));
   }
   tris+=p.count/3;
   assert.equal(p.count%3,0);
   const fps=result.footprints.filter(r=>r.id.startsWith(id+':'));
   assert.ok(fps.length);
   const local=fps.map(fp=>{
     const points=fp.pts.map(([e,n])=>piece.worldToLocal(new THREE.Vector3(e,piece.position.y,-n)));
     const box=new THREE.Box3().setFromPoints(points);
     box.max.y=fp.top-piece.position.y;
     box.expandByScalar(.001);
     for(const [e,n] of fp.pts) {
       assert.ok(f.contains(e,n)&&f.sample(e,n)>f.meta.water_surface_m);
       assert.ok(Math.abs(piece.position.y-f.sample(e,n)-.082)<.01,id);
     }
     return box;
   });
   for(const [e,n] of [...here,...doc.fair_furnishings.map(r=>r.slice(1,3))]) {
     if(Math.hypot(e-piece.position.x,n+piece.position.z)>35)continue;
     const v=piece.worldToLocal(new THREE.Vector3(e,piece.position.y,-n));
     assert.ok(local.every(b=>b.distanceToPoint(v)>.5),id+' near '+[e,n]);
   }
   for(let i=0;i<p.count;i++) {
     const v=new THREE.Vector3().fromBufferAttribute(p,i);
     assert.ok(local.some(b=>b.containsPoint(v)),id+': '+v.toArray());
   }
   if(id.endsWith('_stop'))stops.push(piece);
   else if(!id.startsWith('greyhound_rail_')) {
     coaches.push(piece);
     // T-4575: on a walk's paving, or out on the auto-liners' own lane (its corners within 2.2 m of the route).
     for(const [e,n] of fps[0].pts)assert.ok(platforms.some(t=>t.containsPoint(new THREE.Vector3(e,0,-n)))||onLane(e,n),id);
   }
 }
 assert.equal(coaches.length,14);
 assert.equal(stops.length,5);
 assert.equal(new Set(coaches.map(p=>p.geometry)).size,1);
 assert.ok(coaches.some(b=>b.position.x<1920 && b.position.z<2340));
 assert.ok(coaches.some(b=>b.position.x>2000 && b.position.x<2090 && b.position.z<2310));
 assert.ok(tris<76000);   // T-4447: rounded tractor corners and finer roof rolls (was 40000); T-4575: fourteen coaches (was 46000 for eight)
 if(detail==='full')full=result.footprints;
 else assert.deepEqual(result.footprints,full);
 console.log(detail,sites.length,'picks',result.footprints.length,'collision outlines',tris,'triangles');
}
