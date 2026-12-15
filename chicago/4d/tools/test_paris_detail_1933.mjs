#!/usr/bin/env node
// Probe the built 1933 concession from its public sides in each tier.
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
const paris=data.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='streets_paris');
const field=await loadHeightfield('e1933_burnham_park');
const grade=Math.max(...paris.parts.flatMap(p=>p.pts.map(v=>field.sample(...v))));
const glass=6, metal=7;
for(const tier of ['light','full']) {
  const {pieces,footprints}=await createFairDistricts([{year:'1933',buildings:[paris]}],field.sample,null,tier);
  assert.deepEqual(footprints.map(p=>p.pts),paris.parts.map(p=>p.pts));
  const meshes=pieces.map(({piece})=>piece);
  let triangles=0;
  for(const mesh of meshes) {
    const {position,normal}=mesh.geometry.attributes;
    assert(position.array.every(Number.isFinite));
    assert(normal.array.every(Number.isFinite));
    triangles+=position.count/3;
  }
  // Surveyed end points are ordered left to right as seen from the court.
  function wall(part,left,right) {
    const pts=paris.parts[part].pts;
    const [x,n]=pts[left], [e,z]=pts[right];
    const along=new THREE.Vector3(e-x,0,n-z);
    const width=along.length();
    along.normalize();
    const out=new THREE.Vector3(-along.z,0,along.x);
    function check(u,h,expected,finish,start=.7) {
      const eye=new THREE.Vector3(x,grade+h,-n).addScaledVector(along,u).addScaledVector(out,start);
      const ray=new THREE.Raycaster(eye,out.clone().negate(),0,start+1);
      const [hit]=ray.intersectObjects(meshes,false);
      const label=tier+' part '+part+' near '+[u,h];
      assert(hit,label+' missing surface');
      assert.equal(pieces.find(p=>p.piece===hit.object).pick(hit.faceIndex).id,paris.id,label);
      const depth=start-hit.distance;
      assert(Math.abs(depth-expected)<.006,label+' depth '+depth+' expected '+expected);
      if(finish!==undefined) {
        assert.equal(hit.object.geometry.attributes.aFairFinish.getX(3*hit.faceIndex)%16,finish,label);
      }
    }
    return {width,check};
  }
  // Test all fifteen bays on the four named café fronts, including both
  // orientations of the central block. A continuous backing wall in front
  // of a counter or recessed door would intercept these rays at zero.
  for(const [part,left,right,count,firstDoorLeft,firstSill] of [
    [2,7,6,4,false,.98], [4,1,0,4,false,.98], [4,3,2,4,false,.98], [9,1,0,3,true,.63]
  ]) {
    const {width,check}=wall(part,left,right);
    const span=width/count;
    for(let k=0;k<count;k++) {
      const a=k*span,b=a+span;
      const doorLeft=k%2 ? !firstDoorLeft:firstDoorLeft;
      const door=doorLeft ? a+.46:b-1.68;
      check(door+.38,1.38,-.269,glass);
      check(door+.199,1.1,-.177,metal);
      check(door+.23,.031,.18);
      const display=doorLeft ? b-.78:a+.78;
      check(display,1.443,-.64,glass);
      check(display,1.59,-.41);
      check(display,2.12,.09);
    }
    check(span/2,firstSill-.04,.224);
    if(tier==='full') {
      // Bottles on the counter sit inside the opening. The centre
      // bottle on the table stands in front of the building line.
      const start=firstDoorLeft ? 1.92:.32;
      const bottle=start+(span-2.24)*(firstDoorLeft ? .25:.75);
      // The central bottle can sit behind a mullion on the tall fronts.
      check(bottle-.117,firstSill+.11,-.139);
      check(span/2+.115,.87,2.134,undefined,2.8);
    }
  }
  const {width,check}=wall(3,3,4);
  const mid=width/2;
  check(mid+.5,1.42,-.838,glass,3);
  check(mid+.15,1.11,-.73,metal,3);
  check(mid,.022,2.55,undefined,3);
  for(const side of [-1,1]) for(const offset of [2.95,4.13,5.31]) {
    for(const y of [.82,2.1]) check(mid+side*offset,y,.024,glass);
  }
  console.log(tier,'Paris cafés, terrace, liner and 12 original footprints verified,',triangles,'triangles');
}
