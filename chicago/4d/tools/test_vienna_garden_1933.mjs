#!/usr/bin/env node
// Official Guide p. 134, upper picture. Walk the terrace and test table, shade and clearances.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {register} from 'node:module';

const root=new URL('../',import.meta.url);
const vendor=new URL('renderers/web/vendor/three-0.185.1/',root).href;
register('data:text/javascript,'+encodeURIComponent(`
export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const THREE=await import('three');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const {loadHeightfield}=await import('./measure_anchors.mjs');
const data=JSON.parse(fs.readFileSync(new URL('data/context/1933.json',root)));
const {furnishFair}=await import('../renderers/web/js/fair-furnishings.js');
const {createWalker}=await import('../renderers/web/js/walker.js');
const {facadeFrame}=await import('../renderers/web/js/exhibition-facades-1933.js');
const scene=JSON.parse(fs.readFileSync(new URL('data/scenes/1933.json',root)));
const field=await loadHeightfield(scene.terrain_epoch);
const ground=field.sample;
const site=data.fair_districts.flatMap(d=>d.buildings).find(r=>r.id==='vienna_garden_cafe');
const p=site.parts[0].pts, {xy}=facadeFrame(0,{})(p[8],p[7]);
const floor=ground(...p[8]);
const shade=data.fair_furnishings.filter(([k,e,n])=>k==='parasol'&&Math.hypot(e-2273,n+4718)<1);
assert.equal(shade.length,1);
for(const tier of ['light','full']) {
  const {pieces,footprints,decks}=await createFairDistricts([{year:'1933',buildings:[site]}],ground,null,tier);
  const {meshes}=furnishFair(shade,ground,null,tier,'1933');
  const solids=[...pieces.map(p=>p.piece),...meshes.filter(m=>m.isInstancedMesh)];
  for(const m of solids)m.material.side=THREE.DoubleSide;
  const ray=new THREE.Raycaster(),down=new THREE.Vector3(0,-1,0);
  function under(x,z,y){
    const [e,n]=xy(x,z);
    ray.set(new THREE.Vector3(e,floor+y,-n),down);
    const hit=ray.intersectObjects(solids,false)[0];
    return hit?.point.y-floor;
  }
  function at(x,z,y,h){
    const found=under(x,z,y);
    assert.ok(Math.abs(found-h)<.004,[tier,x,z,y,h,found].join(' '));
  }
  at(2.23,.112,2.1,1.095);
  at(23,-3.3,12,site.parts[0].height_m);
  at(28.55,-2.28,12,10.953);
  // A guest can look into the bar. A generic façade would seal it.
  const [barE,barN]=xy(2.4,1.33), [backE,backN]=xy(2.4,-1.2);
  const eye=new THREE.Vector3(barE,floor+1.65,-barN);
  const direction=new THREE.Vector3(backE,eye.y,-backN).sub(eye);
  ray.set(eye,direction.normalize());
  const hit=ray.intersectObjects(solids,false)[0];
  assert.ok(hit && Math.abs(hit.distance-2.53)<.01,'visible back wall behind the bar');
  for(const [x,z] of [[2.15,2.85],[5.5,2.85],[10.7,2.85],[13.68,2.85],[16.66,2.79]]){
    at(x,z-.23,1.8,.845);
    for(const side of [-1,1]){
      at(x+side*.79,z,1.96,.538);
      const roof=under(x+side*.79,z,3.1);
      assert(roof>2.1&&roof<2.8,'shaded seat '+[x,z,side,roof]);
    }
  }
  const walker=createWalker({camera:new THREE.PerspectiveCamera(),terrain:{
    surfaceHeight:ground,walkHeight:ground,isWater:()=>false},decks,spawn:scene.spawn});
  walker.setContextFootprints(()=>footprints);
  const move={forward:1,strafe:0,yawDelta:0,pitchDelta:0,flying:false,clearLook(){}};
  const lanes=[[[7.9,10.9],[7.9,1.58]], [[.2,1.58],[19.8,1.58]], [[.2,5.5],[19.8,5.5]]];
  for(const lane of lanes)for(const reverse of [false,true]){
    const [[e,n],[u,v]]=(reverse?[...lane].reverse():lane).map(p=>xy(...p));
    walker.teleport({local_e:e,local_n:n,yaw_deg:Math.atan2(u-e,v-n)*180/Math.PI});
    const distance=()=>Math.hypot(u-walker.state.e,v-walker.state.n);
    for(let i=0;i<410&&distance()>.09;i++)walker.update(.02,move);
    assert.ok(distance()<.09,'walk unobstructed '+lane+' '+reverse);
  }
  // Approach a chair from the service aisle. The walker's capsule stops
  // at the outside of the first table group, short of the seat.
  const [e,n]=xy(2.94,1.4), [a,b]=xy(2.94,2.85);
  walker.teleport({local_e:e,local_n:n,yaw_deg:Math.atan2(a-e,b-n)*180/Math.PI});
  for(let i=0;i<45;i++)walker.update(.02,move);
  const gap=Math.hypot(walker.state.e-a,walker.state.n-b);
  assert.ok(gap>.44 && gap<1,'chair holds the walker outside the table');
  console.log(tier,'Vienna Garden, five shaded tables and ten seats, terrace and service walks in both directions');
}
