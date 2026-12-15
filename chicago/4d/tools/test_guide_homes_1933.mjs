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
  assert(shrubs.length>=50);
  // Guide p. 72 shows a central walk with planting down both sides.
  const [walkA,walkB]=records[0].parts[0].pts.slice(4,6);
  const axis=new THREE.Vector2(walkB[0]-walkA[0],walkB[1]-walkA[1]).normalize();
  const rows=[[],[]];
  for (const [kind,e,n,,,,width,,base] of shrubs) {
    if (kind!=='topiary') continue;
    const p=new THREE.Vector2(e-(walkA[0]+walkB[0])/2,n-(walkA[1]+walkB[1])/2);
    if (p.length()>3.2) continue;
    const side=p.dot(axis);
    assert.ok(Math.abs(side)-width/2>1.45,'Common Brick door obstructed');
    assert.ok(Math.abs(base-terrain.sample(e,n))<.1,'detached border plant');
    rows[+(side>0)].push(Math.abs(p.cross(axis)));
  }
  for (const row of rows) {
    assert.equal(row.length,5);
    assert.ok(Math.max(...row)-Math.min(...row)>1.7);
  }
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
  // Left window probes measured from the midpoint of the entry wall.
  // Verify room, sill, door and hardware independently from the house
  // generator. Include both orientations of the Sanborn rings.
  const entryViews=[
    // house, edge, window lateral offset, sill level
    ['sample_residence_a',3,-4.755,.46],
    ['sample_residence_b',5,-1.4,.63],
    ['sample_residence_c',4,-1.476,.49],
    ['sample_residence_d',4,-5.742,.86],
    ['home_planning_residence',16,-3.111,.81],
    ['common_brick_house',4,-1.59,.48],
    ['armco_ferro_house',0,-2.352,.80],
    ['general_houses',0,-5.915,.77],
    ['design_for_living',0,-2.505,.62],
    ['stransteel_house',0,-3.508,.68],
  ];
  const meshes=pieces.map(x=>x.piece);
  for(const [id,edge,window,sill] of entryViews) {
    const pts=records.find(r=>r.id===id).parts[0].pts;
    const [u,v]=pts[edge],[x,z]=pts[(edge+1)%pts.length];
    const grade=Math.max(...pts.map(p=>terrain.sample(...p)));
    const center=new THREE.Vector3((u+x)/2,grade,-(v+z)/2);
    const along=new THREE.Vector3(u-x,0,z-v).normalize();
    if(id==='home_planning_residence')along.negate();
    const outward=new THREE.Vector3(-along.z,0,along.x);
    function probe(offset,height,finish) {
      const eye=center.clone().addScaledVector(along,offset).add(outward);
      eye.y+=height;
      const ray=new THREE.Raycaster(eye,outward.clone().negate(),0,2);
      const [hit]=ray.intersectObjects(meshes,false);
      assert.ok(hit,id+' open seam at '+[offset,height]);
      assert.equal(pieces.find(x=>x.piece===hit.object).pick(hit.faceIndex).id,id);
      if(finish!==undefined) {
        const layer=hit.object.geometry.attributes.aFairFinish.getX(hit.faceIndex*3)%16;
        assert.equal(layer,finish,id+' surface at '+[offset,height]);
      }
      return 1-hit.distance;
    }
    const timber=id==='sample_residence_c'||id==='sample_residence_d';
    const paired=id==='sample_residence_a'||id==='common_brick_house';
    assert.ok(probe(window,1.747,timber ? undefined : 6)<-.5,id+' window recess');
    assert.ok(probe(window,sill-.04)>.12,id+' projecting sill');
    assert.ok(probe(-.236,1.22,6)<-.22,id+' recessed door glass');
    assert.ok(probe(paired ? -.096 : .117,.93,7)>-.11,id+' projecting pull');
    assert.ok(probe(0,.033)>.19,id+' threshold');
    if(id==='sample_residence_a') {
      assert.ok(probe(-5.68,1.25)-probe(-5.68,1.57)>.16,'lamp ahead of dining bay glass');
      assert.ok(probe(-.236,.28,6)<-.22,'glazed French door down to the lower rail');
    }
    if(id==='design_for_living')
      assert.ok(probe(2.3,1.22)-probe(2.3,1.44)>.22,'library shelf behind the sash');
  }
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
  console.log(tier,homes.length,'homes, four associated displays, ten recessed entry fronts and two balcony levels');
}
