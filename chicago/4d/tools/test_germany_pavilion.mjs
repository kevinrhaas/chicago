#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { exteriorStairs } from '../renderers/web/js/fair-stairs-1893.js';
import { drawGermanyPavilion } from '../renderers/web/js/germany-pavilion-1893.js';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const { createWalker } = await import('../renderers/web/js/walker.js');

const city=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url),'utf8'));
const record=city.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='foreign_germany');
const camera={position:{copy(){}},quaternion:{setFromEuler(){}}};

for (const light of [false,true]) {
 const datum=1.718, decks=[], fp={id:'foreign_germany:1',pts:record.parts[0].pts,top:datum+15};
 const terrain={surfaceHeight:()=>datum,walkHeight:()=>datum,isWater:()=>false};
 const flights=[], pos=[];
 const check=(ok,msg)=>{ if(!ok) throw Error(msg); };
 let flags=0;
 function vertex([e,n],y,col,u=.94,v=.5,wind) {
   check(/^#[0-9a-f]{6}$/i.test(col)&&Number.isFinite(e+n+y+u+v),'invalid vertex');
   if(wind){
     const [x,z,run,span]=wind;
     check(Math.abs(x-e)<16&&Math.abs(z+n)<16&&run>=0&&run<=span+.001&&span<16,'invalid cloth');
     flags++;
   }
   pos.push([Math.fround(e),Math.fround(n),Math.fround(y)]);
 }
 function strip(a,b,y,h,col,c=b,d=a) {
   for(const [p,v] of [[a,y],[b,y],[c,h],[a,y],[c,h],[d,h]])vertex(p,v,col);
 }
 function slab([a,b,c,d],y,col) { for(const p of [a,b,c,a,c,d]) vertex(p,y,col); }
 function stair(xy,flight) {
   exteriorStairs(decks,fp,datum,xy,flight);
   const {left,right}=flight;
   flights.push([xy((left+right)/2,-19),xy((left+right)/2,flight.end)]);
 }
 function walkEdges(part,...paths) {
   check(part===record.parts[0],'wrong collision owner');
   fp.walls=[];
   for (const path of paths) for (let i=1;i<path.length;i++) fp.walls.push({a:path[i-1],b:path[i]});
 }
 drawGermanyPavilion(record,datum,datum-.16,{light,strip,slab,vertex,stair,walkEdges});
 let areaMin=Infinity;
 for(let i=0;i<pos.length;i+=3) {
   const a=pos[i],b=pos[i+1],c=pos[i+2];
   const q=(j,k)=>(b[j]-a[j])*(c[k]-a[k])-(c[j]-a[j])*(b[k]-a[k]);
   const area=.5*Math.hypot(q(1,2),q(2,0),q(0,1));
   check(area>1e-6,'collapsed face');
   areaMin=Math.min(area,areaMin);
 }
 const top=Math.max(...pos.map(p=>p[2]))-datum;
 check(Math.abs(top-49)<.001&&flights.length===3&&decks.length===21&&flags>0,'bad height, flights or flags');
 const move={forward:1,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};
 const w=createWalker({terrain,decks,camera});
 w.setContextFootprints(()=>[fp]);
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
 // Approach the square back of the entrance tower from outside the
 // narrower outline on the plan. Its rear face is at local z = 1.05.
 const e0=4826.2425,n0=-10834.4775,de=.83731824,dn=.5467158;
 const x=-20.79,z=5;
 w.teleport({local_e:e0+de*x-dn*z,local_n:n0+dn*x+de*z,
   yaw_deg:Math.atan2(dn,-de)*180/Math.PI});
 for(let i=0;i<90;i++) w.update(.02,move);
 const stop=-(w.state.e-e0)*dn+(w.state.n-n0)*de;
 check(Math.abs(stop-1.39)<.01,'rear tower wall '+stop);
 console.log({light,triangles:pos.length/3,flags,areaMin,top,runs,stop});
}
