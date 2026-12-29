#!/usr/bin/env node
import { stadiumLines1933 } from '../renderers/web/js/fair-lines-1933.js';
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
const burnham=JSON.parse(readFileSync(new URL('data/traces/fairgrounds/1933/burnham-walks.json',root)));
const crossings=['Illinois side walk','Stadium colonnade connection','Swedish pavilion walk',
  'Stadium transit connection','Czechoslovakian pavilion walk'];
let full;
for(const detail of ['full','light']) {
 const result={pieces:[],footprints:[]};
 const mats=[];
 const sites=addFairBuses(result,f.sample,{patch:m=>mats.push(m)},detail);
 const keys=sites.map(s=>s.id);
 assert.equal(mats.length,1);
 assert.equal(keys.length,new Set(keys).size);
 assert.equal(sites.length,result.pieces.length);
 const coaches=[],stops=[],lane=[];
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
   if(id.startsWith('greyhound_rail_') || (id.includes('stadium') && id.endsWith('_stop')))
     lane.push({piece,local});
   if(id.endsWith('_stop'))stops.push(piece);
   else if(!id.startsWith('greyhound_rail_')) {
     coaches.push(piece);
     // T-4575: on a walk's paving, or out on the auto-liners' own lane (its corners within 2.2 m of the route).
     for(const [e,n] of fps[0].pts)assert.ok(platforms.some(t=>t.containsPoint(new THREE.Vector3(e,0,-n)))||onLane(e,n),id);
   }
 }
 assert.equal(coaches.length,14);
 assert.equal(stops.length,7);
 const {stops:destinations}=coaches.find(m=>m.fairService).fairService;
 // T-4755. Check the mapped width of each crossing and follow the
 // actual queue through each gate. Test each step against the fixed
 // equipment, including the diagonal returns. Coaches have a sweep test.
 function clear(name,line,radius,boarding=false) {
   for(let i=1;i<line.length;i++) {
     const [e,n]=line[i-1],[x,y]=line[i],count=Math.ceil(Math.hypot(x-e,y-n)/.1);
     for(let j=0;j<=count;j++) {
       const p=new THREE.Vector3(e+(x-e)*j/count,0,-n-(y-n)*j/count);
       if(boarding)assert.ok(platforms.some(t=>t.containsPoint(p)),name+' missing apron '+p.toArray());
       for(const {piece,local} of lane) {
         const q=piece.worldToLocal(new THREE.Vector3(p.x,piece.position.y,p.z));
         for(const box of local)assert.ok(box.distanceToPoint(q)>radius,name+' by '+piece.name);
       }
     }
   }
 }
 for(const name of crossings) {
   const {line,width_m}=burnham.features.find(f=>f.name===name);
   clear(name,line,width_m/2);
 }
 // Each return shares a post with the long run. The rope opening
 // must stay accessible from the new apron, with the step inside.
 for(const [id,run] of [['stadium','2614_-1'],['stadium_back','2676_1']]) {
   const gate=stops.find(m=>m.name==='greyhound_'+id+'_stop');
   const rail=lane.find(r=>r.piece.name==='greyhound_rail_'+id).piece;
   const main=lane.find(r=>r.piece.name==='greyhound_rail_'+run);
   rail.geometry.computeBoundingBox();
   const end=rail.geometry.boundingBox;
   const post=rail.localToWorld(new THREE.Vector3(end.min.x,.66,0));
   assert.ok(main.local[0].containsPoint(main.piece.worldToLocal(post)),id+' shared post');
   const tip=gate.worldToLocal(rail.localToWorld(new THREE.Vector3(end.max.x-.0425,.66,0)));
   assert.ok(Math.abs(tip.z-3.46)<.01 && Math.abs(tip.x-(id==='stadium'?4.96:-6.6))<.01,id+' return');
   const {come,near,slots,leave,window}=stadiumLines1933.find(r=>r.booth===id);
   const step=destinations.find(s=>s.key===id);
   const stand=gate.localToWorld(new THREE.Vector3(-5.8,0,3.46));
   assert.ok(Math.hypot(stand.x-window[0],stand.z+window[1])<.02,id+' facing fare box');
   clear(id,[come,near,...slots.slice().reverse(),leave,[step.e,step.n]],.45,true);
 }
 // T-4685. The gate and rope belong on the side of the boarding step.
 // Check the actual service destination against the stationary queue.
 for(const gate of stops) {
   const stop=destinations.find(s=>s.id+'_stop'===gate.name);
   const local=(e,n)=>gate.worldToLocal(new THREE.Vector3(e,gate.position.y,-n));
   const step=local(stop.e,stop.n);
   const [fare,rope]=result.footprints.filter(r=>r.id.startsWith(gate.name+':'))
     .map(r=>new THREE.Box3().setFromPoints(r.pts.map(p=>local(...p))));
   assert.ok(rope.min.z>step.z+.34&&step.z>1.34+.34,gate.name+' boarding side');
   assert.ok(rope.min.x<step.x&&rope.max.x>step.x,gate.name+' roped length');
   // A clear step alone can leave the adjacent through walk blocked.
   // Sample the surveyed lines against both the fare stand and rope.
   const route={
     greyhound_terminal_stop:['burnham','Museum terminal loop'],
     greyhound_south_stop:['south','Pageant to South Entrance, inland walk']
   }[gate.name];
   if(route){
     const [area,name]=route;
     const file=new URL('data/traces/fairgrounds/1933/'+area+'-walks.json',root);
     const {line}=JSON.parse(readFileSync(file)).features.find(w=>w.name===name);
     for(let i=1;i<line.length;i++){
       const a=local(...line[i-1]),b=local(...line[i]);
       const count=Math.ceil(a.distanceTo(b)/.1);
       for(let j=0;j<=count;j++){
         const point=a.clone().lerp(b,j/count);
         assert.ok(Math.min(fare.distanceToPoint(point),rope.distanceToPoint(point))>.39,
           name+' needs shoulder clearance at '+point.toArray());
       }
     }
   }
   const opening=(fare.max.x+rope.min.x)/2;
   assert.ok(opening-fare.max.x>.6,gate.name+' queue entry');
   const down=new THREE.Raycaster();
   function top(x,z) {
     down.set(gate.localToWorld(new THREE.Vector3(x,1.8,z)),new THREE.Vector3(0,-1,0));
     const hit=down.intersectObject(gate,false)[0];
     return hit&&hit.point.y-gate.position.y;
   }
   const q=rope.getCenter(new THREE.Vector3()).z;
   assert.ok(top(-5.8,q+.203)>1.38,gate.name+' coin slot');
   for(let i=0;i<4;i++){
     const t=-3.2+i*2;
     assert.ok(top(t,q)>1.04&&Math.abs(top(t+1,q)-.918)<.004,gate.name+' sag');
   }
   for(const shoulder of [-.34,0,.34]){
     for(let z=q+1.25;z>=step.z;z-=.05)
       assert.equal(top(opening+shoulder,z),undefined,gate.name+' queue entry');
     for(let x=opening;x<=step.x;x+=.05)
       assert.equal(top(x,step.z+shoulder),undefined,gate.name+' walk to coach');
   }
 }
 assert.equal(new Set(coaches.map(p=>p.geometry)).size,1);
 assert.ok(coaches.some(b=>b.position.x<1920 && b.position.z<2340));
 assert.ok(coaches.some(b=>b.position.x>2000 && b.position.x<2090 && b.position.z<2310));
 assert.ok(tris<76000);   // T-4447: rounded tractor corners and finer roof rolls (was 40000); T-4575: fourteen coaches (was 46000 for eight)
 if(detail==='full')full=result.footprints;
 else assert.deepEqual(result.footprints,full);
 console.log(detail,sites.length,'picks',result.footprints.length,'collision outlines',tris,'triangles');
}
