#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Walk both Madison stairs and all seven courts across the avenue in both detail tiers.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { thomasHotel } = await import('../renderers/web/js/thomas-hotel-1893.js');
const { createWalker } = await import('../renderers/web/js/walker.js');

const { worldsInn } = await import('../renderers/web/js/worlds-inn-1893.js');
const { epworthHotel } = await import('../renderers/web/js/epworth-1893.js');
const {thomas:site, worlds_inn:inn, epworth} = JSON.parse(await readFile(new URL('../data/traces/fairgrounds/1893/neighborhood.json', import.meta.url)));
const {e,n,w,d} = site;
assert.equal(w,100*.3048);
assert.equal(d,150*.3048);
assert.equal(site.bearing_deg,0);
const field = await loadHeightfield('e1893_jackson_park');
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,
  isWater:(u,v)=>!field.contains(u,v)||field.sample(u,v)<=field.meta.water_surface_m};
const corners=(e,n,w,d)=>[[e+w/2,n+d/2],[e-w/2,n+d/2],[e-w/2,n-d/2],[e+w/2,n-d/2]];
const move={forward:1,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook() {}};
const modelMaterial=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide});
let fullCount;
for(const light of [false,true]) {
  const decks=[];
  const {piece:{mesh,owner},footprint}=thomasHotel(site,field.sample,modelMaterial,light,corners,decks);
  assert.equal(owner,site);
  assert.equal(footprint.pts.length,6);
  for(const [x,y] of footprint.pts) assert.ok(!terrain.isWater(x,y));
  const {geometry}=mesh, {min,max}=geometry.boundingBox;
  assert.ok(min.x>=-.001 && min.z>=-.001 && max.x<=w+.001 && max.z<=d+.001);
  assert.ok(min.y<0 && max.y>16 && max.y<18);
  const count=geometry.index.count/3;
  if(light) assert.ok(count<fullCount);
  else fullCount=count;
  for(const attr of Object.values(geometry.attributes)) assert.ok(attr.array.every(Number.isFinite));
  mesh.updateMatrixWorld();
  const y=field.sample(e,n);
  const down=(u,v,h)=>new THREE.Raycaster(new THREE.Vector3(u,h,-v),new THREE.Vector3(0,-1,0))
    .intersectObject(mesh)[0]?.point.y;
  assert.equal(down(e+12,n-14,y+18),undefined,'keep the rear court open');
  assert.ok(down(e,n+11,y+18)>y+15);
  assert.equal(footprint.passages.length,2);
  assert.equal(decks.length,10);
  for(const step of decks) {
    const [a,,b]=step.pts;
    const height=down((a[0]+b[0])/2,(a[1]+b[1])/2,step.y+.12);
    assert.ok(Math.abs(height-step.y)<.001,'rendered tread matches deck');
  }
  for(const lane of footprint.passages) {
    const camera=new THREE.PerspectiveCamera(65,1,.1,5000);
    const x=e-w/2, start={local_e:x-3,local_n:lane.centre[1],yaw_deg:90};
    const walker=createWalker({camera,terrain,spawn:start,decks});
    walker.setContextFootprints(()=>[footprint]);
    const state=walker.state;
    function walk(to) {
      const direction=Math.sign(to-state.e);
      walker.teleport({yaw_deg:direction*90});
      while((to-state.e)*direction>.11) {
        const before=state.e, h=state.groundY;
        walker.update(.032,move);
        assert.ok((state.e-before)*direction>.01,'blocked approach to '+site.label);
        assert.ok(Math.abs(state.groundY-h)<.25,'discontinuous stair');
      }
    }
    walk(x+1.52);
    assert.ok(Math.abs(state.groundY-y-.85)<.01);
    walk(start.local_e);
  }
  console.log(light?'light':'full',site.label,count,'triangles, two flights up and back');
}

assert.equal(inn.bearing_deg,0);
// T-4564. From the Captive Balloon the hidden tops of the wall blocks
// used to break through the roof. Check both faces, including slab soffits.
function singleRoof(mesh,e,n,h) {
  const target=new THREE.Vector3(e,mesh.position.y+h,-n);
  const above=target.clone().add(new THREE.Vector3(0,2,0));
  const balloon=new THREE.Vector3(2922.5,150,11069);
  for(const from of [above,balloon]) {
    const direction=target.clone().sub(from), dist=direction.length();
    const hits=new THREE.Raycaster(from,direction.normalize(),dist-1.25,dist+1.25).intersectObject(mesh);
    assert.equal(hits.length,1,mesh.name+' roof layers at '+[e,n]);
    assert.ok(Math.abs(hits[0].distance-dist)<.001,'original roof level');
    assert.ok(hits[0].face.normal.y>.99,'upward roof face');
  }
}

for(const light of [false,true]) {
  const {piece:{mesh}}=epworthHotel(epworth,field.sample,modelMaterial,light,corners);
  mesh.updateMatrixWorld();
  // The house faces west, so read the spots in its own frame, clear of the great hipped roof.
  for(const [x,z] of [[-29,-2],[-16,-2],[24,-2],[29,2]]) {
    const spot=mesh.localToWorld(new THREE.Vector3(x,0,z));
    singleRoof(mesh,spot.x,-spot.z,18.345);
  }
}

assert.equal(inn.w,300*.3048);
const south=inn.n-inn.d/2, north=inn.n+inn.d/2, range=240*.3048;
for(const light of [false,true]) {
  const {piece:{mesh,owner},footprint}=worldsInn(inn,field.sample,modelMaterial,light);
  assert.equal(owner,inn);
  assert.equal(footprint.pts.length,32);
  for(const [x,y] of footprint.pts) assert.ok(!terrain.isWater(x,y));
  mesh.updateMatrixWorld();
  const count=mesh.geometry.index.count/3;
  if(light) assert.ok(count<fullCount);
  else fullCount=count;
  for(const attr of Object.values(mesh.geometry.attributes)) assert.ok(attr.array.every(Number.isFinite));
  const wing=25*.3048;
  for(let i=0;i<8;i++) {
    const x=inn.e-inn.w/2+i*(inn.w-wing)/7+wing/2;
    for(const z of [12,36,64]) singleRoof(mesh,x,south+z,7.87);
    singleRoof(mesh,x,north-7,7.88);
  }
  const roofAt=(x,y)=>new THREE.Raycaster(new THREE.Vector3(x,footprint.top+1,-y),new THREE.Vector3(0,-1,0))
    .intersectObject(mesh)[0]?.point.y;
  for(let i=0;i<7;i++) {
    const [[x0,y0],[x1,y1]]=footprint.pts.slice(4+i*4,6+i*4), mid=(x0+x1)/2;
    assert.ok(x1-x0>2);
    assert.ok(Math.abs(y0-south-range)<.001 && y1===y0);
    assert.ok(roofAt(mid,north-2)>field.sample(mid,north-2)+7,'solid front range');
    for(let j=1;j<range;j+=5) {
      assert.equal(roofAt(mid,south+j),undefined,'courtyard open to sky');
      for(const x of [x0-2,x1+2]) assert.ok(roofAt(x,south+j)>field.sample(x,south+j)+7);
    }
    const camera=new THREE.PerspectiveCamera(65,1,.1,5000);
    const walker=createWalker({camera,terrain,spawn:{local_e:mid,local_n:south-2,yaw_deg:0}});
    walker.setContextFootprints(()=>[footprint]);
    const state=walker.state;
    for(const direction of [1,-1]) {
      walker.teleport({yaw_deg:direction===1?0:180});
      const end=direction===1?y0-.6:south-2;
      while((end-state.n)*direction>.11) {
        const before=state.n;
        walker.update(.032,move);
        assert.ok((state.n-before)*direction>.01,'blocked courtyard '+(i+1));
        assert.ok(Math.abs(state.e-mid)<.01);
      }
    }
  }
  console.log(light?'light':'full',inn.label,count,'triangles, seven courts in and out');
}
