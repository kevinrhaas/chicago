#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Hall of Religion, 1933. See RELIGION-VIEWS.md for the two photographed elevations.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
import {loadHeightfield} from './measure_anchors.mjs';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`
export function resolve(s,c,next) {
  if (s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if (s.startsWith('three/addons/')) return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const {createWalker}=await import('../renderers/web/js/walker.js');
const {WALK}=await import('../renderers/web/js/travel-settings.js');
const {Vector3,Raycaster,PerspectiveCamera}=await import('three');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const read=async file=>JSON.parse(await readFile(new URL('../data/'+file+'.json',import.meta.url)));
const field=await loadHeightfield((await read('scenes/1933')).terrain_epoch);
const doc=await read('context/1933');
const sites=doc.fair_districts.flatMap(d=>d.buildings);
const hall=sites.find(b=>b.id==='hall_of_religion');
const {facadeFrame}=await import('../renderers/web/js/exhibition-facades-1933.js');
const frame=facadeFrame(0,{});
const base=Math.max(...hall.parts.flatMap(p=>p.pts).map(p=>field.sample(...p)));
const gate=frame(hall.parts[0].pts[6],hall.parts[0].pts[5]);
const garden=frame(...hall.parts[2].pts.slice(0,2));
const tower=frame(...hall.parts[3].pts.slice(1,3));
for (const tier of ['light','full']) {
  const layer=await createFairDistricts([{year:'1933',buildings:[hall]}],field.sample,null,tier);
  const {piece}=layer.pieces[0];
  assert.equal(layer.footprints.length,4);
  const check=(face,dx,height,expected)=>{
    const x=face.w/2+dx;
    const [e,n]=face.xy(x,4), [a,b]=face.xy(x);
    const ray=new Raycaster(new Vector3(e,base+height,-n),new Vector3(a-e,0,n-b).normalize());
    const hit=ray.intersectObject(piece)[0];
    const label=tier+' at '+[dx,height];
    assert.ok(hit,label);
    const actual=4-hit.distance;
    assert.ok(Math.abs(expected-actual)<.003,label+' expected '+expected+' got '+actual);
  };
  check(gate,.37,1.47,-.81); // recessed doors
  check(gate,.67,2.11,.1); // inscription panel
  check(gate,.69,4.29,-.82); // high glazing
  check(gate,2.23,7.54,.37); // fluted pier above roof
  for (let step=0;step<6;step++) {
    const x=1.825-step*.15, z=4.33+step*.245;
    for (const side of [-1,1]) {
      check(gate,x*side,z+.09,0);
      check(gate,x*side,z-.08,-.82);
    }
  }
  check(garden,.32,1.55+1.2,tier==='light'?-.38:-.35);
  check(garden,.32,5.19,0);
  check(tower,.24,2.2,0);
  check(tower,.24,3.8,.055);
  check(tower,.24,5,.23);
  const {decks,footprints}=layer;
  const wing=frame(hall.parts[0].pts[3],hall.parts[0].pts[2]);
  const p=(u,v)=>wing.xy(wing.w-u,v);
  const dry=(e,n)=>field.sample(e,n)>field.meta.water_surface_m;
  const terrain={surfaceHeight:field.sample,walkHeight:field.sample,isWater:(e,n)=>!dry(e,n)};
  const walker=createWalker({camera:new PerspectiveCamera(),terrain,decks});
  walker.setContextFootprints(()=>footprints);
  const {state}=walker;
  const move={forward:1,strafe:0,flying:false,pitchDelta:0,clearLook(){}};
  const terrace=decks.find(d=>d.id==='hall_of_religion:garden:terrace');
  assert.equal(terrace.y,base+1.55);
  const down=new Vector3(0,-1,0);
  // Stand a probe on either side of the central handrail, directly over
  // each tread, including the intermediate landing.
  for(const flight of ['wing','tower']) {
    for(let j=0;j<9;j++) {
      const tread=decks.find(d=>d.id==='hall_of_religion:garden:'+flight+':'+j);
      assert(Math.abs(tread.y-(base+.155*(9-j)))<.001);
      for(const side of [0,1]) {
        const half=tread.pts.slice(2*side,2*side+2);
        const [e,n]=[0,1].map(k=>tread.pts.reduce((s,q)=>s+q[k]/8,0)+(half[0][k]+half[1][k])/4);
        const ray=new Raycaster(new Vector3(e,tread.y+.32,-n),down);
        assert(Math.abs(ray.intersectObject(piece)[0].point.y-tread.y)<.003,flight+' tread '+j);
      }
    }
  }
  // Test both lanes in both directions. Follow the continuous gallery
  // around the bend, without teleporting between the two stairs.
  for(const side of [-.78,.78]) for(const sprint of [false,true]) {
    const u=wing.w*.38+side,v=7.1+side;
    const path=[p(6.5,v),p(1.2,v),p(1.2,1.25),p(u,1.25),p(u,6.32)];
    if(sprint)path.reverse();
    const [local_e,local_n]=path[0];
    walker.teleport({local_e,local_n});
    for(const [e,n] of path.slice(1)) {
      let left=Math.hypot(e-state.e,n-state.n);
      while(left>.002) {
        const yawDelta=-Math.atan2(e-state.e,n-state.n)-state.yaw;
        const speed=sprint?WALK.sprintSpeed:WALK.speed;
        walker.update(Math.min(.05,left/speed),{...move,sprint,yawDelta});
        const next=Math.hypot(e-state.e,n-state.n);
        assert(next<left-.001&&!state.blocked&&dry(state.e,state.n),
          'blocked at '+[state.e,state.n]+' approaching '+[e,n]);
        left=next;
      }
      const end=path.at(-1);
      const y=e===end[0]?field.sample(e,n):terrace.y;
      assert(Math.abs(state.groundY-y)<.003,'landing at '+[e,n]);
    }
  }
  // The guard and the center rail are barriers even when a long
  // sprinting stride could otherwise skip straight across the tubing.
  function blocked(from,to) {
    walker.teleport({local_e:from[0],local_n:from[1]});
    const yaw=-Math.atan2(to[0]-from[0],to[1]-from[1]);
    for(let j=0;j<8;j++)walker.update(.05,{...move,sprint:true,yawDelta:yaw-state.yaw});
    const travel=Math.hypot(state.e-from[0],state.n-from[1]);
    assert(travel>.1&&travel<.8,'walk through railing at '+from+' distance '+travel);
  }
  blocked(p(10,1.75),p(10,3.1));
  blocked(p(3.86,6.3),p(3.86,7.8));
  blocked(p(wing.w*.38-.8,4.1),p(wing.w*.38+.9,4.1));
  const count=piece.geometry.attributes.position.count/3;
  piece.geometry.dispose();
  piece.material.dispose();
  console.log(tier,'Hall of Religion stepped arch, glazing, both terrace stairways and guards passed,',count,'triangles');
}
