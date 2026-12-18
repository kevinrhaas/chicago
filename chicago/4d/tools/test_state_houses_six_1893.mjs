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
const { stateHousesSix } = await import('../renderers/web/js/state-houses-six-1893.js');

const city=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url),'utf8'));
const sites=city.fair_districts.flatMap(d=>d.buildings);
const {loadHeightfield}=await import('./measure_anchors.mjs');
const field=await loadHeightfield(city.terrain_epoch);
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,
  isWater:(e,n)=>field.sample(e,n)<=field.meta.water_surface_m};
const camera={position:{copy(){}},quaternion:{setFromEuler(){}}};
const move={forward:1,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};
const expected={
  state_north_dakota:[1,3], state_ohio:[1,5], state_rhode_island:[3,4],
  state_south_dakota:[1,3], state_vermont:[1,4], state_west_virginia:[1,5],
  state_wisconsin:[2,4],
};
assert.deepEqual(stateHousesSix.map(([id])=>id).sort(),Object.keys(expected));
const paving=city.fair_walks.map(row=>({
  p:row.en_cm.split(' ').map(Number), t:row.triangles.split(' ').map(Number),
}));
function paved(e,n) {
  const x=e*100,y=n*100;
  return paving.some(({p,t})=>{
    const side=(a,b)=>(p[b]-p[a])*(y-p[a+1])-(p[b+1]-p[a+1])*(x-p[a]);
    for(let j=0;j<t.length;j+=3) {
      const a=2*t[j], b=2*t[j+1], c=2*t[j+2];
      if(side(a,b)>=0&&side(b,c)>=0&&side(c,a)>=0) return true;
    }
    return false;
  });
}
const down=new THREE.Vector3(0,-1,0);
const centre=pts=>[0,1].map(k=>pts.reduce((s,p)=>s+p[k],0)/pts.length);
for(const detail of ['full','light']) for(const [id,[flights,steps]] of Object.entries(expected)) {
  const b=sites.find(s=>s.id===id);
  const layer=await createFairDistricts([{year:'1893',buildings:[b]}],field.sample,null,detail);
  assert.equal(layer.pieces.length,1,id);
  assert.deepEqual(layer.footprints.map(x=>x.pts),b.parts.filter(p=>!p.base_m&&!p.walkable).map(p=>p.pts),id);
  const [{piece,pick}]=layer.pieces;
  const g=piece.geometry;
  g.computeBoundingBox();
  const [east,north]=centre(b.parts[0].pts);
  const height=g.boundingBox.max.y-field.sample(east,north);
  assert.ok(height>=.8*Math.max(...b.parts.map(p=>p.height_m)),id+' skyline '+height);
  const ray=(e,n,y=200)=>new THREE.Raycaster(new THREE.Vector3(e,y,-n),down).intersectObject(piece)[0];
  const hit=ray(east,north);
  assert.ok(hit&&hit.point.y>field.sample(east,north)+1,id+' roof');
  assert.equal(pick(hit.faceIndex).id,id);
  const {position,normal,color,uv,aFairCloth}=g.attributes;
  if(id==='state_ohio') {
    // Work in the frame of the east front. Check the inset pane, split
    // lower sash and inset doorway behind the five walkable treads.
    const a=b.parts[0].pts[7], q=b.parts[0].pts[0];
    const w=Math.hypot(q[0]-a[0],q[1]-a[1]);
    const u=(q[0]-a[0])/w, v=(q[1]-a[1])/w;
    const depth=(x,y,z)=>{
      const position=new THREE.Vector3(a[0]+u*(x+w/2)-v*z,layer.decks[0].y-.155+y,
        -a[1]-v*(x+w/2)-u*z);
      const [hit]=new THREE.Raycaster(position,new THREE.Vector3(-v,0,-u)).intersectObject(piece);
      assert.ok(hit&&pick(hit.faceIndex).id===id,'Ohio sightline');
      return hit.distance+z;
    };
    for(const side of [-1,1]) {
      const middle=side*(w/2+7)/2;
      assert.ok(Math.abs(depth(middle,7,-.6)-.163)<.01,'upper sash');
      assert.ok(Math.abs(depth(middle,2,-.6)-.07)<.01,'mullion');
      assert.ok(Math.abs(depth(.55*side,2.4,3)-4.8)<.01,'door');
    }
  }
  for(const a of [position,normal,color,uv])
    assert.ok(a.array.every(Number.isFinite),id+' nonfinite');
  if(['state_rhode_island','state_wisconsin','state_west_virginia'].includes(id))
    assert.ok(aFairCloth&&aFairCloth.array.some(s=>s!==0),id+' cloth');
  for(let k=0;k<position.count;k+=3) {
    const n=Math.hypot(normal.getX(k),normal.getY(k),normal.getZ(k));
    assert.ok(n>.98,id+' degenerate triangle '+k/3);
  }
  for(const deck of layer.decks) {
    const surface=ray(...centre(deck.pts),deck.y+.5);
    assert.ok(surface&&Math.abs(surface.point.y-deck.y)<.001,deck.id+' tread');
  }
  const others=sites.filter(b=>b.id!==id).flatMap(b=>b.parts)
    .filter(p=>!p.base_m&&p.pts.some(([e,n])=>Math.hypot(e-east,n-north)<100))
    .map(p=>({pts:p.pts,top:field.sample(...p.pts[0])+p.height_m}));
  const w=createWalker({terrain,decks:layer.decks,camera});
  w.setContextFootprints(()=>[...layer.footprints,...others]);
  const [fp]=layer.footprints;
  assert.equal(fp.passages.length,flights,id+' flights');
  assert.equal(layer.decks.filter(d=>d.kind==='step').length,steps*flights,id+' steps');
  for(const [i,p] of fp.passages.entries()) {
    const [a,b,c,d]=p.pts,[e,n]=centre([a,b]),[x,z]=centre([c,d]);
    const length=Math.hypot(x-e,z-n), u=(x-e)/length,v=(z-n)/length;
    for(const offset of [.05,.65,1.2,1.8,2.25])
      assert.ok(paved(e-offset*u,n-offset*v),id+' '+i+' paving '+offset+' m');
    w.teleport({local_e:e-2.25*u,local_n:n-2.25*v,yaw_deg:Math.atan2(u,v)*180/Math.PI});
    const floors=new Set();
    for(let j=0;j<95;j++) {
      w.update(.02,move);
      floors.add(w.state.groundY.toFixed(2));
    }
    const distance=Math.hypot(x-w.state.e,z-w.state.n);
    assert.ok(distance>.3&&distance<.4,id+' stop '+distance);
    assert.equal(floors.size,1+steps,id+' ascent '+[...floors]);
    for(let j=0;j<95;j++) w.update(.02,{...move,forward:-1});
    assert.ok((w.state.e-e)*u+(w.state.n-n)*v<-.5,id+' clear steps');
    assert.ok(Math.abs(w.state.groundY-field.sample(w.state.e,w.state.n))<.002,id+' descent');
  }
  console.log(detail,id,position.count/3,'triangles',flights,'flights');
  g.dispose();
  piece.material.dispose();
}
