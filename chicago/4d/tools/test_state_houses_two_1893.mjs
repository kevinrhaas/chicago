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
const { stateHousesTwo } = await import('../renderers/web/js/state-houses-two-1893.js');

const city=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url),'utf8'));
const sites=city.fair_districts.flatMap(d=>d.buildings);
const {loadHeightfield}=await import('./measure_anchors.mjs');
const field=await loadHeightfield(city.terrain_epoch);
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,
  isWater:(e,n)=>field.sample(e,n)<=field.meta.water_surface_m};
const camera={position:{copy(){}},quaternion:{setFromEuler(){}}};
const move={forward:1,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};
const expected={
  state_california:[4,2], state_florida:[1,2], state_indiana:[4,3],
  state_missouri:[1,2], state_virginia:[1,2],
};
assert.deepEqual(stateHousesTwo.map(([id])=>id).sort(),Object.keys(expected));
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
// Read the rendered surface in the local frame of a Union News edge.
// Depth increases into the house. Any nearer decoration blocks the ray.
function elevation(record,piece,pick,detail) {
  const pts=record.parts[0].pts;
  const datum=Math.max(...record.parts.flatMap(p=>p.pts.map(([e,n])=>field.sample(e,n))));
  const id=record.id;
  function front(edge) {
    const [e,n]=pts[edge], [a,b]=pts[(edge+1)%pts.length];
    const right=new THREE.Vector3(a-e,0,n-b);
    const width=right.length();
    right.normalize();
    const inside=new THREE.Vector3(right.z,0,-right.x);
    function depth(x,y,side=0) {
      const direction=side?right.clone().multiplyScalar(-side):inside;
      const start=new THREE.Vector3((e+a)/2,datum+y,-(n+b)/2)
        .addScaledVector(right,side*width/2)
        .addScaledVector(side?inside:right,x)
        .addScaledVector(direction,-4);
      const [hit]=new THREE.Raycaster(start,direction).intersectObject(piece);
      if(!hit) return Infinity;
      assert.equal(pick(hit.faceIndex).id,id);
      return hit.distance-4;
    }
    function check(x,y,z) {
      const d=depth(x,y);
      assert.ok(Math.abs(d-z)<.012,id+' edge '+edge+' at '+[x,y]+' expected '+z+' measured '+d);
    }
    return {width,depth,check};
  }
  if(id==='state_california') for(const edge of [0,6]) {
    const {width,depth,check}=front(edge);
    for(const s of [-1,1]) {
      const x=s*(width/2-3.92);
      // A clear ray exits the far wall of the same chamber. It can
      // still hit the lantern or a second tower farther north or south.
      assert.ok(depth(x,14.77)>8,'opaque lower belfry');
      assert.ok(depth(x+.63,19.05)>8,'opaque upper belfry');
      const bell=depth(3.91,19.23,s);
      assert.ok(bell>.82&&bell<1.4,'suspended bell by the wing opening');
      assert.ok(depth(3.91,15.21,s)>8,'clear view across wing belfry');
      check(x+1.15,14.77,.31);
      check(x+1,19.05,.75);
      check(x,15.81,.37);
      check(x,20.11,.81);
    }
  }
  if(id==='state_indiana') for(const edge of [0,2]) {
    const {check}=front(edge);
    for(const s of [-1,1]) {
      check(.91*s,19.27,-.72); // dormer pinnacle
      check(1.87*s,16.29,-.54); // small flanking sash
    }
    if(detail==='full') {
      for(let j=0;j<3;j++) check(0,13.19+j*.45,-.49-j*.28);
    } else check(0,13.645,-.6305);
  }
  if(id==='state_virginia') {
    const {width,depth,check}=front(2);
    const mid=(2.36+front(1).width)/2;
    for(const s of [-1,1]) {
      assert.ok(Math.abs(depth(mid,1.4,s)+.26)<.012,'projecting Palladian sill');
      assert.ok(Math.abs(depth(mid+1.31,4.15,s)+.27)<.012,'framed side sash');
      assert.ok(Math.abs(depth(mid,4.42,s)+.061)<.012,'glazed fanlight');
      check(s*(width-1.2)/3,1.74,2.299); // side door beyond two sashes
      check(s*(width-.82)/2,5.71,.16); // panel on outer post
      check(s*2.84,7.96,-.16); // rail above the porch
    }
    check(.78,1.7,2.16); // central door trim
  }
}

for(const detail of ['full','light']) for(const [id,[flights,steps]] of Object.entries(expected)) {
  const b=sites.find(s=>s.id===id);
  const layer=await createFairDistricts([{year:'1893',buildings:[b]}],field.sample,null,detail);
  assert.equal(layer.pieces.length,1,id);
  assert.deepEqual(layer.footprints.map(x=>x.pts),b.parts.filter(p=>!p.base_m&&!p.walkable).map(p=>p.pts),id);
  const [{piece,pick}]=layer.pieces;
  elevation(b,piece,pick,detail);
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
  for(const a of [position,normal,color,uv])
    assert.ok(a.array.every(Number.isFinite),id+' nonfinite');
  if(id!=='state_virginia')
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
