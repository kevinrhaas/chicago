#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import assert from 'node:assert/strict';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE=await import('three');
const { createWalker } = await import('../renderers/web/js/walker.js');
const { createFairDistricts } = await import('../renderers/web/js/fair-districts.js');

const city=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url),'utf8'));
const sites=city.fair_districts.flatMap(d=>d.buildings);
const { loadHeightfield } = await import('./measure_anchors.mjs');
const { fairCrossings } = await import('../renderers/web/js/fair-crossings-1893.js');
const { islandCrossings } = await import('../renderers/web/js/island-crossings-1893.js');
const bridge = islandCrossings.find(b=>b.id==='island_marine_cafe');
const field=await loadHeightfield('e1893_jackson_park');
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,isWater:(e,n)=>field.sample(e,n)<=field.meta.water_surface_m};
const camera={position:{copy(){}},quaternion:{setFromEuler(){}}};
const move={forward:1,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};
for(const detail of ['full','light']){
 const down = new THREE.Vector3(0,-1,0);
 for(const id of ['marine_cafe']){
  const b=sites.find(s=>s.id===id);
  const layer=await createFairDistricts([{year:'1893',buildings:[b]}],field.sample,null,detail);
  assert.equal(layer.pieces.length,1,id);
  assert.deepEqual(layer.footprints.map(x=>x.pts),b.parts.filter(p=>!p.base_m&&!p.walkable).map(p=>p.pts),id);
  const [{ piece,pick }]=layer.pieces;
  const g=piece.geometry;
  g.computeBoundingBox();
  const height=g.boundingBox.max.y;
  assert.ok(height>=.8*Math.max(...b.parts.map(p=>p.height_m)),id+' skyline '+height);
  const pts=b.parts[0].pts;
  const origin=new THREE.Vector3(pts.reduce((s,p)=>s+p[0],0)/pts.length,200,-pts.reduce((s,p)=>s+p[1],0)/pts.length);
  const [hit]=new THREE.Raycaster(origin,down).intersectObject(piece);
  assert.ok(hit&&hit.point.y>1,id+' roof');
  assert.equal(pick(hit.faceIndex).id,id);
  for(const deck of layer.decks){
    const e=deck.pts.reduce((s,p)=>s+p[0]/4,0);
    const n=deck.pts.reduce((s,p)=>s+p[1]/4,0);
    const [surface]=new THREE.Raycaster(new THREE.Vector3(e,deck.y+.5,-n),down).intersectObject(piece);
    assert.ok(surface&&Math.abs(surface.point.y-deck.y)<.001,deck.id+' '+surface?.point.y+' '+deck.y);
  }
  const crossing=fairCrossings(field.sample,null,detail,[bridge]);
  const decks=[...layer.decks,...crossing.decks];
  const w=createWalker({terrain,decks,camera});
  w.setContextFootprints(()=>layer.footprints.concat(crossing.footprints));
  const routes=[];
  for(const p of layer.footprints[0].passages) {
    const mid=([a,b],[c,d])=>[(a+c)/2,(b+d)/2];
    const [e,n]=mid(p.lane[0],p.lane[1]),[x,z]=mid(p.lane[2],p.lane[3]);
    w.teleport({local_e:e,local_n:n,yaw_deg:Math.atan2(x-e,z-n)*180/Math.PI});
    const floors=new Set();
    for(let j=0;j<160;j++) {w.update(.02,move);floors.add(w.state.groundY.toFixed(2));}
    const distance=Math.hypot(x-w.state.e,z-w.state.n);
    const route=[...floors].join(',')+' @'+distance.toFixed(2);
    routes.push(route);
    assert.ok(distance>.31&&distance<.41,route);
    assert.equal(floors.size,4,id+' stair '+route);
    for(let j=0;j<130;j++) w.update(.02,{...move,forward:-1});
    assert.ok(Math.abs(w.state.groundY-field.sample(w.state.e,w.state.n))<.001,id+' descent');
  }
  const {position,normal,color,uv,aFairCloth}=g.attributes;
  assert.ok(aFairCloth&&aFairCloth.array.some(s=>s!==0));
  for (const a of [position,normal,color,uv]) assert.ok(a.array.every(Number.isFinite));
  for(let i=0;i<position.count;i+=3) {
    assert.ok(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.99,'face '+i/3);
  }
  const [,A,B,C]=pts;
  function en(x,z){
    return [0,1].map(i=>A[i]+(.5+x/21.87)*(B[i]-A[i])+(11+z)/38.11*(C[i]-B[i]));
  }
  const walkTo=([e,n])=>{
    for (let k=0;k<900;k++){
      const de=e-w.state.e,dn=n-w.state.n;
      if(Math.hypot(de,dn)<.072) return;
      w.update(1/60,{...move,yawDelta:-Math.atan2(de,dn)-w.state.yaw});
      assert.ok(!w.state.flying);
    }
    throw Error('Stop before '+e+','+n+' at '+JSON.stringify([w.state.e,w.state.n]));
  };
  assert.equal(layer.footprints[0].passages.length,2);
  assert.equal(layer.decks.filter(d=>d.kind==='step').length,6);
  const start=[4470,-11009.08];
  w.teleport({local_e:start[0],local_n:start[1],yaw_deg:0});
  const waypoints=[bridge.a,bridge.b,[4512,-11028.46],en(0,-14),en(0,-7.8),
    en(4.68,-7.7),en(5.56,-7.9),en(6.45,-7.36),en(7.36,-7.36),
    en(7.36,-6.45),en(7.9,-5.56),en(7.7,-4.68),en(7.8,0),en(14,0)];
  for(const p of waypoints) walkTo(p);
  for(const p of waypoints.reverse()) walkTo(p);
  walkTo(start);
  assert.ok(Math.abs(w.state.groundY-field.sample(w.state.e,w.state.n))<.001);
  console.log(detail,position.count/3,'triangles',routes.join(' / '),'bridge to west, terrace, south, return OK');
  g.dispose(); piece.material.dispose();
 }
}
