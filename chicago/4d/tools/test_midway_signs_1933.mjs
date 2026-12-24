#!/usr/bin/env node
// Measure the projected faces of real Midway sign letters in the local
// plane of each wall. This includes the backing on Wilson's pole screen.
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {readFile} from 'node:fs/promises';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);
const {drawShows}=await import('../renderers/web/js/show-fronts-1933.js');
const {drawCarter}=await import('../renderers/web/js/carter-1933.js');
const doc=JSON.parse(await readFile(new URL('../data/context/1933.json',import.meta.url)));
const buildings=doc.fair_districts.flatMap(d=>d.buildings);
const eps=1e-6;

for(const light of [false,true]) {
  function facade(id,draw) {
    const record=buildings.find(b=>b.id===id);
    const points=[];
    draw(record,0,-1,{light,strip(){},slab(){},walkEdges(){},ground(){return 0;},   // T-4575: the light strings stand on the ground
     
      vertex([x,y],z,tint){points.push([x,y,z,tint]);}});
    return function check(part,label,tint,depth,z0,z1,left,right,fromCenter=false) {
      const {pts}=record.parts[part];
      const [x,y]=pts[0],dx=pts[3][0]-x,dy=pts[3][1]-y,w=Math.hypot(dx,dy);
      if(fromCenter) {left+=w/2;right+=w/2;}
      const spans=[];
      for(let i=0;i<points.length;i+=3) {
        const tri=points.slice(i,i+3);
        if(!tri.every(([u,v,z,c])=>c===tint && z>z0 && z<z1 &&
          Math.abs(((u-x)*dy-(v-y)*dx)/w-depth)<.019)) continue;
        const xs=tri.map(([u,v])=>((u-x)*dx+(v-y)*dy)/w);
        if(Math.min(...xs)>=left-eps && Math.max(...xs)<=right+eps) {
          spans.push([Math.min(...xs),Math.max(...xs)]);
        }
      }
      const boxes=[];
      for(const [a,b] of spans.sort((a,b)=>a[0]-b[0])) {
        const prev=boxes.at(-1);
        if(!prev||a>prev[1]+eps) boxes.push([a,b]);
        else prev[1]=Math.max(prev[1],b);
      }
      const chars=[...label.matchAll(/\S/g)];
      assert.equal(boxes.length,chars.length,label+' separate letters');
      assert(Math.abs(boxes[0][0]-left)<eps && Math.abs(boxes.at(-1)[1]-right)<eps,label+' span');
      const gap=boxes[1][0]-boxes[0][1];
      for(let i=1;i<chars.length;i++) {
        const actual=boxes[i][0]-boxes[i-1][1];
        assert(chars[i].index===chars[i-1].index+1 ? Math.abs(actual-gap)<eps : actual>2*gap,label+' gap');
      }
    };
  }
  const shows=facade('midway_show_fronts',drawShows);
  for(const [name,left,right] of [['GIANT',1.77,4.04],['30 FT',4.27,6.1],['MONSTERS',6.35,10.57]]) {
    shows(1,name,'#252329',.267,4.78,6,left,right);
  }
  for(const x of [1.99,7.91]) shows(1,'ALIVE','#252329',.267,3.8,4.86,x,x+2.11);
  shows(2,'ODDITORIUM','#fff2d6',.244,3.61,4.6,9.798-5.006*.48,9.798+5.006*.48);
  shows(2,'BELIEVE IT','#fff2d6',.826,11,12.3,10.053-4.447*.48,10.053+4.447*.48);
  const carter=facade('carters_mystery_show',drawCarter);
  carter(0,'CARTER','#201f24',.083,6.3,7.22,-5.255,-1.905,true);
  carter(0,'THE GREAT','#201f24',.083,6.3,7.22,1.58,5.52,true);
}
console.log('Raised Midway lettering passes in full and light detail.');
