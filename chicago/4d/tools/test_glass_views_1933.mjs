#!/usr/bin/env node
// T-4364. Look up at the pavilion from the model home walk and across the shaft returns.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);
const {Raycaster,Vector3}=await import('three');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const doc=JSON.parse(await readFile(new URL('../data/context/1933.json',import.meta.url)));
const site=doc.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='owens_illinois_glass');
const [hall,shaft]=site.parts;
const floor=2.4;
const near=(got,want,label)=>assert.ok(Math.abs(got-want)<.005,label+' '+got);
for(const tier of ['light','full']) {
  const district={year:'1933',buildings:[site]};
  const {pieces,footprints}=await createFairDistricts([district],()=>floor,null,tier);
  assert.deepEqual(footprints.map(f=>f.pts),[hall.pts]);
  assert.equal(pieces.length,1);
  const [{piece,pick}]=pieces;
  const finish=piece.geometry.getAttribute('aFairFinish');
  piece.geometry.computeBoundingBox();
  near(piece.geometry.boundingBox.max.y-floor,50*.3048,'guide height');

  // Fire normal to the wall from three metres out. A gap must remain
  // above each shoulder when looking towards the higher centre.
  function probe(edge,frac,height) {
    const [e,n]=shaft.pts[edge], [x,y]=shaft.pts[(edge+1)%4];
    const de=x-e, dn=y-n;
    const dir=new Vector3(-dn,0,-de).normalize();
    const eye=new Vector3(e+frac*de,floor+height,-n-frac*dn).addScaledVector(dir,-3);
    const [hit]=new Raycaster(eye,dir,0,5).intersectObject(piece);
    if(!hit)return null;
    assert.equal(pick(hit.faceIndex).id,site.id);
    return {depth:3-hit.distance,glass:finish.getX(hit.face.a)===(15*16+6)};
  }
  const door=(frac,y)=>probe(2,frac,y);
  near(door(.5,15.14).depth,.62,'central blade');
  for(const x of [.394,.606]) {
    assert.equal(door(x,15.14),null,'clear sky above red blade');
    near(door(x,14.6).depth,.46,'red blade');
  }
  for(const x of [.24,.76]) {
    assert.equal(door(x,14.6),null,'clear sky above orange rib');
    near(door(x,13.7).depth,.39,'outer rib');
  }
  for(const edge of [1,3]) {
    assert.ok(probe(edge,.5,9.1).glass,'painted glass');
    near(probe(edge,.5,11.59).depth,.105,'raised head');
    assert.equal(probe(edge,.5,12.17).glass,false,'orange return');
    near(probe(edge,edge===1?.693:.307,9.1).depth,.105,'turn at field edge');
  }
  near(door(.5,2.78).depth,.902,'canopy line');
  near(door(.5,2.40).depth,.13,'transom surround');
  for(const y of [2.35,2.45,2.55])near(door(.5,y).depth,.16,'transom relief');
  assert.ok(door(.54,1.6).depth<-1.48,'open sightline to the nursery display');
  console.log(tier,'Glass Block Building, stepped shaft, two returns, canopy and display passed');
}
