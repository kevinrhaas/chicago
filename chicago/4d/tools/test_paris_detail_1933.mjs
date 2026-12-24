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
    function below(u,d,start,height) {
      const eye=new THREE.Vector3(x,grade+start,-n).addScaledVector(along,u).addScaledVector(out,d);
      const [hit]=new THREE.Raycaster(eye,new THREE.Vector3(0,-1,0),0,start).intersectObjects(meshes);
      const label=tier+' café terrace part '+part+' at '+[u,d];
      assert(hit && Math.abs(hit.point.y-grade-height)<.003,label+' expected height '+height);
    }
    return {width,check,below};
  }
  // Test all fifteen bays on the four named café fronts, including both
  // orientations of the central block. A continuous backing wall in front
  // of a counter or recessed door would intercept these rays at zero.
  for(const [part,left,right,count,firstDoorLeft,firstSill] of [
    [2,7,6,4,false,.98], [4,1,0,4,false,.98], [4,3,2,4,false,.98], [9,1,0,3,true,.63]
  ]) {
    const {width,check,below}=wall(part,left,right);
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
      if(k!==1) {
        // From below the parasol, look down on each built table,
        // labelled bottle, tumbler and folding chair in both tiers.
        const x=(a+b)/2;
        below(x,2.27,1.2,.76);
        below(x+.115,2.093,1.2,1.07);
        below(x+.207,1.971,1.2,tier==='light' ? .879:.858);
        for(const side of [-1,1]) below(x+side*.58,2.05,1.2,.451);
      }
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

// The plaza approach beside Paris. The former generic awning must give
// way to two solid footprints with the canopy over the diagonal entrance.
const {createFairFlags}=await import('../renderers/web/js/fair-flags-1933.js');
const site=data.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='infant_incubators_1933');
const datum=Math.max(...site.parts.flatMap(p=>p.pts.map(v=>field.sample(...v))));
const destination=JSON.parse(fs.readFileSync(new URL('data/goto/1933.json',root)));
for(const tier of ['light','full']) {
  const flags=createFairFlags(null,tier);
  const {pieces,footprints}=await createFairDistricts([{year:'1933',buildings:[site]}],field.sample,null,tier,flags);
  assert.deepEqual(footprints.map(p=>p.pts),site.parts.map(p=>p.pts));
  const meshes=pieces.map(p=>p.piece);
  const flagsInView=flags.finish();
  assert(flagsInView.length && flagsInView.every(m=>m.geometry.attributes.position.array.every(Number.isFinite)));
  const letter=new THREE.Color('#191922');
  let entrance=0,side=0,words=0;
  for(const mesh of meshes) {
    const {position:p,color}=mesh.geometry.attributes;
    assert(p.array.every(Number.isFinite));
    for(let i=0;i<p.count;i++) if(Math.abs(color.getX(i)-letter.r)<1e-6) {
      if(p.getZ(i)>3814) side++;
      else if(p.getY(i)>datum+6.1) entrance++;
      else words++;
    }
  }
  assert(entrance>100 && words>100 && side>100,'all three inscriptions');
  function probe(origin,dir) {
    const [hit]=new THREE.Raycaster(origin,dir).intersectObjects(meshes);
    assert(hit && pieces.find(p=>p.piece===hit.object).pick(hit.faceIndex).id===site.id);
    return hit;
  }
  const down=probe(new THREE.Vector3(2148.1,datum+10,3810.4),new THREE.Vector3(0,-1,0));
  assert(Math.abs(down.point.y-datum-3.4275)<.01,'canopy over the plaza');
  const across=probe(new THREE.Vector3(2140,datum+3.2,3815.42),new THREE.Vector3(1,0,0));
  assert.equal(across.object.geometry.attributes.aFairFinish.getX(3*across.faceIndex)%16,glass);
  // Read both faces from the approaches, on every level of the tall post.
  function checkBoard(e,n,bearing,heights) {
    const r=bearing*Math.PI/180;
    const normal=new THREE.Vector3(Math.cos(r),0,Math.sin(r));
    for(const h of heights) {
      const target=new THREE.Vector3(e+.55*Math.sin(r),datum+h,-n-.55*Math.cos(r));
      for(const sign of [-1,1]) {
        const hit=probe(target.clone().addScaledVector(normal,sign),normal.clone().multiplyScalar(-sign));
        assert(hit.point.distanceTo(target)<.04,'direction board missing or reversed');
      }
    }
  }
  for(const bearing of [350,264]) checkBoard(2127.42,-3806.50,bearing,[2.33,2.74,3.14,3.55]);
  checkBoard(2129.46,-3812,270,[2.2]);
  const {e,n}=destination.places.find(p=>p.id===site.id);
  const eye=new THREE.Vector3(e,field.sample(e,n)+1.65,-n);
  const target=new THREE.Vector3(2148.9,datum+5.7,3811);
  const hit=probe(eye,target.clone().sub(eye).normalize());
  assert(hit.point.distanceTo(target)<.2,'arrival looks at the high portal');
  console.log(tier,'Infant Incubators entrance, lettering, glazing and flags');
}
