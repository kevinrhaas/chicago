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
const { commonwealth } = await import('../renderers/web/js/commonwealth-1893.js');
const city=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url),'utf8'));
const sites=city.fair_districts.flatMap(d=>d.buildings);
const terrain={surfaceHeight:()=>0,walkHeight:()=>0,isWater:()=>false};
const camera={position:{copy(){}},quaternion:{setFromEuler(){}}};
const move={forward:1,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};
for(const detail of ['full','light']){
 const down = new THREE.Vector3(0,-1,0);
 for(const id of commonwealth.keys()){
  const b=sites.find(s=>s.id===id);
  const layer=await createFairDistricts([{year:'1893',buildings:[b]}],()=>0,null,detail);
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
    const [surface]=new THREE.Raycaster(new THREE.Vector3(e,3,-n),down).intersectObject(piece);
    assert.ok(surface&&Math.abs(surface.point.y-deck.y)<.001,deck.id+' '+surface?.point.y+' '+deck.y);
  }
  const w=createWalker({terrain,decks:layer.decks,camera});
  w.setContextFootprints(()=>layer.footprints);
  const routes=[];
  const [fp]=layer.footprints;
  const [flights,steps]=id.endsWith('canada')?[4,5]:id.endsWith('wales')?[1,4]:[2,4];
  assert.equal(fp.passages.length,flights,id+' flights');
  assert.equal(layer.decks.filter(d=>d.kind==='step').length,steps*flights,id+' steps');
  for(const p of fp.passages) {
    const mid=([a,b],[c,d])=>[(a+c)/2,(b+d)/2];
    const [e,n]=mid(p.lane[0],p.lane[1]),[x,z]=mid(p.lane[2],p.lane[3]);
    w.teleport({local_e:e,local_n:n,yaw_deg:Math.atan2(x-e,z-n)*180/Math.PI});
    const floors=new Set();
    for(let j=0;j<160;j++) {w.update(.02,move);floors.add(w.state.groundY.toFixed(2));}
    const distance=Math.hypot(x-w.state.e,z-w.state.n);
    const route=[...floors].join(',')+' @'+distance.toFixed(2);
    routes.push(route);
    assert.ok(distance>.31&&distance<.41,route);
    assert.equal(floors.size,1+steps,id+' stair '+route);
    for(let j=0;j<130;j++) w.update(.02,{...move,forward:-1});
    assert.equal(w.state.groundY,0,id+' descent');
  }
  const {position,normal,color,uv,aFairCloth}=g.attributes;
  assert.ok(aFairCloth&&aFairCloth.array.some(s=>s!==0),id+' cloth');
  for (const a of [position,normal,color,uv]) {
    assert.ok(a.array.every(Number.isFinite),id+' nonfinite');
  }
  for(let k=0;k<position.count;k+=3) {
    const n=Math.hypot(normal.getX(k),normal.getY(k),normal.getZ(k));
    assert.ok(n>.98,id+' degenerate triangle '+k/3);
  }
  console.log(id,detail,'roof',hit.point.y.toFixed(2),'triangles',position.count/3,'stairs',routes.join(' / '));
  g.dispose(); piece.material.dispose();
 }
}
