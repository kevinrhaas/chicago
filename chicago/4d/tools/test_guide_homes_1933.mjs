#!/usr/bin/env node
// The eleven guide homes and the four associated displays, in each tier.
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
const {loadHeightfield}=await import(new URL('tools/measure_anchors.mjs',root));
const {createFairDistricts}=await import(new URL('renderers/web/js/fair-districts.js',root));
const sites=JSON.parse(fs.readFileSync(new URL('data/context/1933.json',root))).fair_districts.flatMap(d=>d.buildings);
const terrain=await loadHeightfield('e1933_burnham_park');
const homes=['common_brick_house','armco_ferro_house','general_houses','stransteel_house',
  'sample_residence_b','design_for_living','sample_residence_a','sample_residence_c',
  'house_of_tomorrow','florida_tropical_house','home_planning_residence'];
const others=['sample_residence_d','owens_illinois_glass','johns_manville','home_planning_hall'];
const records=[...homes,...others].map(id=>sites.find(b=>b.id===id));
assert(records.every(Boolean));
assert.equal(new Set(records.map(b=>b.label)).size,15);
for(const tier of ['light','full']) {
  const shrubs=[];
  const {pieces,footprints}=await createFairDistricts([{year:'1933',buildings:records}],
    terrain.sample,null,tier,null,shrubs);
  assert.deepEqual(footprints.map(f=>f.pts),records.flatMap(r=>r.parts.filter(p=>!p.base_m&&!p.walkable).map(p=>p.pts)));
  assert(shrubs.length>=20);
  const counts=new Map();
  for(const {piece,pick} of pieces) {
    const {position}=piece.geometry.attributes;
    assert(position.array.every(Number.isFinite));
    for(let i=0;i<position.count;i+=3) {
      const id=pick(i/3).id;
      counts.set(id,1+(counts.get(id)??0));
    }
  }
  for(const r of records) assert(counts.get(r.id)>100,r.label+' geometry');
  const [brick]=records;
  const [a,b]=brick.parts[0].pts.slice(4,6);
  const e=(a[0]+b[0])/2,n=(a[1]+b[1])/2;
  const grade=Math.max(...brick.parts[0].pts.map(p=>terrain.sample(...p)));
  const out=new THREE.Vector3(a[1]-b[1],0,a[0]-b[0]).normalize();
  // Two separate projecting balcony decks on the road face.
  for(const level of [3.14,6.28]){
    const ray=new THREE.Raycaster(new THREE.Vector3(e,grade+level+.45,-n)
      .addScaledVector(out,.66),new THREE.Vector3(0,-1,0));
    const [hit]=ray.intersectObjects(pieces.map(x=>x.piece),false);
    assert.ok(hit && Math.abs(hit.point.y-grade-level)<.002,'brick balcony '+level);
    assert.equal(pieces.find(x=>x.piece===hit.object).pick(hit.faceIndex).id,brick.id);
  }
  console.log(tier,homes.length,'homes, four associated displays and two balcony levels');
}
