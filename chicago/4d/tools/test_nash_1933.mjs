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
assert(clear>11);
// T-4637: T-4403 set a giant umbrella and its ring of eight benches on the lawn south-east of the
// tower. Furniture is measured to the tower's own wall now, by its own size, and never at its doors.
// The umbrella's cover (8.5 m across) hangs 3 m and more overhead, so a visitor walks under its rim.
function furnitureClear(pts){
 const reach={bench:.95,umbrella:4.25,can:.4,kiosk:1.6,awning:3};
 const walls=pts.map((p,i)=>new THREE.Line3(new THREE.Vector3(...p,0),new THREE.Vector3(...pts.at(i-1),0)));
 let near=1e3;
 const free={bench:1.5,can:1.5,kiosk:1.5,awning:1.5,umbrella:1};
 for(const [kind,e,n] of plan.fair_furnishings){
  if(Math.hypot(e-E,n-N)>40)continue;
  const p=new THREE.Vector3(e,n,0),x=(e-E)*.9592877+(n-N)*.28243073,y=(n-N)*.9592877-(e-E)*.28243073;
  const wall=Math.min(...walls.map(l=>l.closestPointToPoint(p,true,new THREE.Vector3()).distanceTo(p)));
  assert(Math.hypot(e-E,n-N)>9,kind+' stands inside the tower');
  const gap=wall-(reach[kind]??3);
  near=Math.min(near,gap);
  assert(gap>=(free[kind]??1.5),`${kind} leaves ${gap.toFixed(2)} m to walk past the tower`);
  assert(!(x>7&&x<16&&Math.abs(y)<1.6+(reach[kind]??3)),kind+' stands before the doors');
 }
 return near;
}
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
 const free=furnitureClear(fp.pts);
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
 console.log('Whiting–Nash',detail,body.geometry.attributes.position.count/3,glass.geometry.attributes.position.count/3,'triangles',clear.toFixed(2),'m clear from center,',free.toFixed(2),'m to the nearest furniture');
 for(const p of [body,glass]){p.geometry.dispose();p.material.dispose()}
}
