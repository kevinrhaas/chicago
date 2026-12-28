#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4684. Probe the actual geometry. The Directory's 68 ticket windows
// and 80 collection points are separate from the 48 open exits.
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {EDGES_1893} from '../renderers/web/js/edges-1893-data.js';
const three=new URL('../renderers/web/vendor/three-0.185.1/three.module.js',import.meta.url);
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${three.href}',shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const {Raycaster,Vector3}=await import('three');
const {edges1893}=await import('../renderers/web/js/edges-1893.js');
for(const detail of ['full','light']){
  const {pieces}=await edges1893(()=>0,null,detail);
  const ray=new Raycaster();
  let sales=0,cans=0,exits=0;
  for(const g of EDGES_1893.gates){
    const {mesh,record}=pieces.find(p=>p.record.id===g.id);
    const [e,n]=g.at,[a,b]=g.o;
    const point=(x,y,z)=>new Vector3(e+b*x+a*y,z,-n+a*x-b*y);
    function hit(from,to){
      const start=point(...from),end=point(...to);
      ray.set(start,end.clone().sub(start).normalize());
      ray.far=start.distanceTo(end);
      return ray.intersectObject(mesh,false)[0]?.point.y;
    }
    const top=(x,y,z,h)=>assert.ok(Math.abs(hit([x,y,z],[x,y,0])-h)<.004,
      g.id+' at '+[x,y]+' expected '+h);
    for(let i=0;i<g.booths;i++){
      const x=(i%2?1:-1)*(4.15+3*Math.floor(i/2)), y=3.3;
      top(x,y,4,3.4);
      for(const dx of [-.755,0,.755]){
        const u=x+dx;
        if(hit([u,y+1.97,1.48],[u,y+.75,1.48])!==undefined)continue;
        sales++;
        top(u-.196,y+.97,1.85,1.252); // ticket box
        top(u+.19,y+.96,1.85,1.143); // two-stub book
        top(u,y+1.16,1.85,1.114);    // ticket for handoff
        assert.equal(hit([u,y+2,1.6],[u,y+.92,1.15]),undefined,'handoff');
      }
    }
    let x=-(g.turnstiles*.8+g.exits*1.1)/2;
    for(let i=0;i<g.turnstiles;i++,x+=.8){
      top(x,0,1.6,1.188);
      assert.ok(hit([x+.28,.24,.85],[x+.046,.24,.85]),'can');
      cans++;
      if(i===g.turnstiles-1&&g.id==='gate_60th'){
        assert.match(record.note,/pass book/);
        top(x,.4,1.61,1.032);
        top(x,.54,1.61,1.041);
        top(x,.225,1.61,1.003);
      }
    }
    for(let i=0;i<g.exits;i++,x+=1.1){
      assert.equal(hit([x,0,1.6],[x,0,1.08]),undefined,'collection at exit');
      exits++;
    }
  }
  assert.deepEqual([sales,cans,exits],[68,80,48]);
  console.log(detail,sales,'sale windows,',cans,'ticket cans,',exits,'exits and one photographic pass');
}
