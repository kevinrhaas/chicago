#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Check Spain’s two staircases, survey joins, flag and budget in isolation.
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { exteriorStairs } from '../renderers/web/js/fair-stairs-1893.js';
import { drawSpain } from '../renderers/web/js/spain-1893.js';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const {ShapeUtils,Vector2,BufferGeometry,Float32BufferAttribute}=await import('three');
const {tagFairCloth}=await import('../renderers/web/js/fair-wind-1893.js');
const { createWalker } = await import('../renderers/web/js/walker.js');

const city=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url),'utf8'));
const record=city.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='foreign_spain');
const camera={position:{copy(){}},quaternion:{setFromEuler(){}}};

for (const light of [false,true]) {
 const datum=1.718, decks=[], fps=record.parts.slice(0,2).map((p,i)=>({id:'foreign_spain:'+(i+1),pts:p.pts,top:datum+15.85}));
 const terrain={surfaceHeight:()=>datum,walkHeight:()=>datum,isWater:()=>false};
 const flights=[], pos=[], cloth=[];
 const check=(ok,msg)=>{ if(!ok) throw Error(msg); };
 let flags=0;
 function vertex([e,n],y,tint,u=.94,v=.5,wind) {
   check(/^#[0-9a-f]{6}$/i.test(tint)&&Number.isFinite(e+n+y+u+v),'invalid vertex');
   if(wind){
     const [x,z,run,span]=wind;
     check(Math.abs(x-e)<16&&Math.abs(z+n)<16&&run>=0&&run<=span+.001&&span<16,'invalid cloth');
     cloth[pos.length]=wind;
     flags++;
   }
   pos.push([Math.fround(e),Math.fround(n),Math.fround(y)]);
 }
 function strip(a,b,y,h,col,c=b,d=a) {
   for(const [p,v] of [[a,y],[b,y],[c,h],[a,y],[c,h],[d,h]])vertex(p,v,col);
 }
 function slab(pts,y,col) {for(const face of ShapeUtils.triangulateShape(pts.map(p=>new Vector2(...p)),[]))for(const i of face)vertex(pts[i],y,col);}
 function stair(xy,flight,index) {
   const fp=fps[index];
   exteriorStairs(decks,fp,datum,xy,flight);
   const {left,right}=flight;
   flights.push([xy((left+right)/2,-5),xy((left+right)/2,flight.end)]);
 }
 function walkEdges(part,...paths) {
   check(part===record.parts[0],'wrong collision owner');
   const fp=fps[0];fp.walls=[];
   for (const path of paths) for (let i=1;i<path.length;i++) fp.walls.push({a:path[i-1],b:path[i]});
 }
 drawSpain(record,datum,datum-.16,{light,strip,slab,vertex,stair,walkEdges});
 const geo=new BufferGeometry();
 geo.setAttribute('position',new Float32BufferAttribute(pos.flatMap(([e,n,y])=>[e,y,-n]),3));
 tagFairCloth(geo,cloth);
 check(geo.getAttribute('aFairCloth')?.count===pos.length,'wind not registered');
 check(pos.length/3<=(light?4000:12000),'triangle budget');
 geo.dispose();
 let areaMin=Infinity;
 for(let i=0;i<pos.length;i+=3) {
   const a=pos[i],b=pos[i+1],c=pos[i+2];
   const q=(j,k)=>(b[j]-a[j])*(c[k]-a[k])-(c[j]-a[j])*(b[k]-a[k]);
   const area=.5*Math.hypot(q(1,2),q(2,0),q(0,1));
   check(area>1e-6,'collapsed face');
   areaMin=Math.min(area,areaMin);
 }
 const top=Math.max(...pos.map(p=>p[2]))-datum;
 check(Math.abs(top-28.952)<.001&&flights.length===2&&decks.length===14&&flags>0,'bad height, flights or flags');
 const move={forward:1,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};
 const w=createWalker({terrain,decks,camera});
 w.setContextFootprints(()=>fps);
 const runs=[];
 for(const [[e,n],[e1,n1]] of flights){
   w.teleport({local_e:e,local_n:n,yaw_deg:Math.atan2(e1-e,n1-n)*180/Math.PI});
   const heights=new Set();
   for(let i=0;i<120;i++) {
     w.update(.02,move);
     heights.add((w.state.groundY-datum).toFixed(2));
   }
   const distance=Math.hypot(e1-w.state.e,n1-w.state.n);
   runs.push([e,n,distance,heights.size]);
   check(distance>.31&&distance<.41&&heights.size===8,'door or tread '+runs.at(-1));
   for(let i=0;i<85;i++) w.update(.02,{...move,forward:-1});
   check(Math.abs(w.state.groundY-datum)<.001,'failed descent');
 }

 // Two narrow gaps on the printed plan would let a walker into the
 // closed hall. Approach each from outside and check the rendered join.
 const [west,east]=record.parts.map(p=>p.pts);
 for(const [a,b] of [[east[0],west[3]],[west[2].map((x,i)=>.65*x+.35*west[3][i]),east[1]]]) {
   const e=(a[0]+b[0])/2,n=(a[1]+b[1])/2,len=Math.hypot(b[0]-a[0],b[1]-a[1]);
   const de=(a[1]-b[1])/len,dn=(b[0]-a[0])/len;
   w.teleport({local_e:e-de*2,local_n:n-dn*2,yaw_deg:Math.atan2(de,dn)*180/Math.PI});
   for(let i=0;i<65;i++)w.update(.02,move);
   check((e-w.state.e)*de+(n-w.state.n)*dn>.30,'open seam');
 }
 console.log({light,triangles:pos.length/3,flags,areaMin,top,runs});
}
