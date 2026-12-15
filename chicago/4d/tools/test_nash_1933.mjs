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
const THREE = await import('three');
const { addNash1933 } = await import('../renderers/web/js/nash-1933.js');
const dataBase = new URL('../data/', import.meta.url);
const plan=JSON.parse(await readFile(new URL('context/1933.json',dataBase)));
const field=await loadHeightfield(plan.terrain_epoch);
const E=2600.359,N=-5901.308,base=field.sample(E,N);
const paths=JSON.parse(await readFile(new URL('traces/fairgrounds/1933/south-walks.json',dataBase)));
const center=new THREE.Vector2(E,N);
const segment=(a,b)=>new THREE.Line3(new THREE.Vector3(...a,0),new THREE.Vector3(...b,0));
function clearance(a,b){
 const c=new THREE.Vector3(E,N,0);
 return segment(a,b).closestPointToPoint(c,true,new THREE.Vector3()).distanceTo(c);
}
let clear=1e3;
for(const p of paths.features)if(p.line)for(let i=1;i<p.line.length;i++)
  clear=Math.min(clear,clearance(p.line[i-1],p.line[i])-p.width_m/2);
for(const d of plan.fair_districts)for(const b of d.buildings)for(const p of b.parts)
  for(const [i,pt] of p.pts.entries()) clear=Math.min(clear,clearance(pt,p.pts.at(i-1)));
for(const b of plan.batches)for(const r of b.rows)
  clear=Math.min(clear,clearance(r.slice(0,2),r.slice(2,4))-b.width_m/2);
for(const [,e,n] of plan.fair_furnishings)
  clear=Math.min(clear,center.distanceTo(new THREE.Vector2(e,n))-3);
assert(clear>11);
let outline;
for(const detail of ['full','light']){
 const result={pieces:[],footprints:[],buildings:0}, flags=[];
 const record=addNash1933(result,field.sample,null,detail,{fly(...args){flags.push(args)}});
 assert.equal(result.buildings,1);assert.equal(flags.length,2);
 assert.equal(result.footprints.length,1);
 const fp=result.footprints[0];
 assert.equal(fp.id,record.id);assert.equal(fp.pts.length,12);
 assert.equal(fp.top,base+24.384);
 if(outline)assert.deepEqual(outline,fp.pts);
 outline=fp.pts;
 const [body,glass]=result.pieces.map(p=>p.piece);
 for(const {piece,pick} of result.pieces){
   assert.equal(pick(),record);
   const g=piece.geometry;
   const p=g.attributes.position;
   for(const attr of Object.values(g.attributes)){
     assert.equal(attr.count,p.count);
     assert(attr.array.every(Number.isFinite));
   }
   for(let j=0;j<p.count;j++)
     assert(Math.hypot(p.getX(j)-E,p.getZ(j)+N)<9);
   g.computeBoundingBox();
 }
 assert(glass.material.transparent&&!glass.material.depthWrite);
 assert(Math.abs(body.geometry.boundingBox.max.y-fp.top)<.08);
 const code=body.geometry.attributes.aFairFinish;
 const kinds=new Set();
 let letters=0;
 for(let j=0;j<code.count;j++) {
   const kind=code.getX(j)>>4;
   kinds.add(kind);
   if(kind===6)letters++;
 }
 for(const k of [2,3,4,6])assert(kinds.has(k));
 assert(letters>500);
 const ray=new THREE.Raycaster();
 const dir=new THREE.Vector3(-.9592877,0,.28243073);
 for(let i=0;i<8;i++){
   const h=i?4.16+2.64*(i-1):.425;
   const eye=new THREE.Vector3(E,base+h+.64,-N).addScaledVector(dir,-15);
   ray.set(eye,dir);
   assert(ray.intersectObject(glass).length);
   const rows=ray.intersectObject(body).map(hit=>hit.distance-15);
   assert(rows.some(d=>d<-1&&d>-2.45)&&rows.some(d=>d>1&&d<2.45));
 }
 console.log('Whiting–Nash',detail,body.geometry.attributes.position.count/3,glass.geometry.attributes.position.count/3,'triangles',clear.toFixed(2),'m clear from center');
 for(const p of [body,glass]){p.geometry.dispose();p.material.dispose()}
}
