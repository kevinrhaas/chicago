#!/usr/bin/env node
/** Check the depth of the two photographed entrances. The walking checks
 * for these buildings are in test_island_stairs_1933.mjs. */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if (s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if (s.startsWith('three/addons/')) return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const {Raycaster,Vector3}=await import('three');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const context=JSON.parse(await readFile(new URL('../data/context/1933.json',import.meta.url)));
const buildings=context.fair_districts.flatMap(d=>d.buildings);
const house=buildings.find(b=>b.id==='florida_tropical_house');
const hall=buildings.find(b=>b.id==='home_planning_hall');
const datum=2.4;
for (const tier of ['light','full']) {
  const {pieces}=await createFairDistricts([{year:'1933',buildings:[house,hall]}],()=>datum,null,tier);
  const meshes=pieces.map(p=>p.piece);
  // Measure outward from a registered wall in local metres. A negative
  // distance is inside the opening. Check picking on the actual triangles.
  function wall(building,i) {
    const p=building.parts[0].pts, [e,n]=p[i], [x,z]=p[i+1];
    const along=new Vector3(x-e,0,n-z).normalize();
    const out=new Vector3(-along.z,0,along.x);
    return (u,h,open=false)=>{
      const start=new Vector3(e,datum+h,-n).addScaledVector(along,u).addScaledVector(out,4);
      const hit=new Raycaster(start,out.clone().negate()).intersectObjects(meshes,false)[0];
      if (!hit && open) return -Infinity;
      assert.ok(hit,building.id+' missing face');
      assert.equal(pieces[meshes.indexOf(hit.object)].pick(hit.faceIndex).id,building.id);
      return 4-hit.distance;
    };
  }
  const window=wall(house,4), deck=wall(house,2);
  for (const u of [4,5.4,6.8]) {
    for (const h of [1,3,3.2,5]) assert.ok(window(u,h)<-.25,'continuous glass recess');
    assert.ok(Math.abs(window(u,5.8))<.01,'solid lintel');
  }
  assert.ok(window(4.67,3.2)>-.1,'projecting mullion');
  assert.ok(deck(1,1)<-2,'shaded portico');
  assert.ok(deck(1,3.98)>.04,'deck rail');
  assert.ok(deck(1,3.85,true)<-.5,'open below the rail');

  const face=wall(hall,1);
  const [,a,b]=hall.parts[0].pts;
  const mid=Math.hypot(b[0]-a[0],b[1]-a[1])/2;
  // Five distinct fins, with shadowed recesses between them.
  for (let j=-4;j<=4;j++) {
    const depth=face(mid+j*.56,6);
    assert.ok(j%2 ? depth<.1 : depth>1,'fin profile');
  }
  assert.ok(face(mid,3.33)>face(mid+3,3.33)+.25,'bowed canopy');
  // Each word stands proud of the dark band directly below the strokes.
  for (const [start,end] of [[-3.7,-2],[-1.65,1.65],[2,3.7]]) {
    let peaks=0;
    for (let u=start;u<end;u+=.065) {
      if (face(mid+u,3.35)-face(mid+u,3.15)>.05) peaks++;
    }
    assert.ok(peaks>5,'raised letters');
  }
  for (const u of [-2.38,0,2.38]) {
    assert.ok(face(mid+u+.105,1.55)>face(mid+u+.43,1.55)+.08,'raised door pulls');
  }
  console.log(tier,'Florida Tropical House and Home Planning Hall facade relief verified');
}
