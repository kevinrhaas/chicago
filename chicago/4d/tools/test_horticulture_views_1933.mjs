#!/usr/bin/env node
// Horticulture in 1933. The entrance and the two pairs of screens.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
import {loadHeightfield} from './measure_anchors.mjs';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);
const {Raycaster,Vector3}=await import('three');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const doc=JSON.parse(await readFile(new URL('../data/context/1933.json',import.meta.url)));
const field=await loadHeightfield(doc.terrain_epoch);
const site=doc.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='horticultural_1933');
const datum=Math.max(...site.parts.flatMap(part=>part.pts.map(pt=>field.sample(...pt))));
const near=(a,b)=>assert.ok(Math.abs(a-b)<.003,a+' expected near '+b);

for(const tier of ['full','light']) {
  const plantings=[];
  const {pieces,footprints}=await createFairDistricts(
    [{year:'1933',buildings:[site]}],field.sample,null,tier,null,plantings);
  assert.deepEqual(footprints.map(f=>f.pts),site.parts.map(p=>p.pts));
  assert.equal(plantings.filter(p=>p[0]==='flowerbed').length,41);
  assert.equal(plantings.filter(p=>p[0]==='vine').length,10);
  assert.equal(pieces.length,1);
  const [{piece,pick}]=pieces;
  const finish=piece.geometry.getAttribute('aFairFinish');

  function wall(i) {
    const [,,[e,n],[x,y]]=site.parts[i].pts;
    const width=Math.hypot(e-x,n-y), dx=(e-x)/width, dn=(n-y)/width;
    // Station along the facade, then height and distance out from the
    // plane of the wall. Positive readings project toward the lagoon.
    function probe(run,height,out=6,sign=-1) {
      const origin=new Vector3(x+dx*run+dn*out,datum+height,-(y+dn*run-dx*out));
      const direction=new Vector3(sign*dn,0,sign*dx);
      const [hit]=new Raycaster(origin,direction,0,20).intersectObject(piece);
      if(!hit)return null;
      assert.equal(pick(hit.faceIndex).id,site.id);
      return {offset:out+sign*hit.distance,glass:(finish.getX(hit.face.a)&15)===6};
    }
    return {probe,width};
  }
  for(const i of [1,3]) {
    const {probe,width}=wall(i);
    const inner=width*(i===1 ? .57 : .43), outer=width*(i===1 ? .38 : .62);
    // Four footprint edges for the hall and four for each trellis base.
    const {walls}=footprints[i];
    assert.equal(walls.length,12);
    for(const {a} of walls.slice(4))assert.ok(field.sample(...a)>field.meta.water_surface_m);
    near(probe(inner,14).offset,1.77);
    near(probe(outer,14,6,1).offset,12.91);
    near(probe(outer,0,20).offset,17.25);
    // The high bank cannot leave the water-facing edge suspended.
    for(const {a} of walls.slice(8)) {
      // At each outer corner the bottom of the base is below grade.
      const xyz=piece.geometry.attributes.position;
      let lo=Infinity;
      for(let k=0;k<xyz.count;k++) {
        if(Math.hypot(a[0]-xyz.getX(k),a[1]+xyz.getZ(k))<.002)lo=Math.min(lo,xyz.getY(k));
      }
      assert.ok(lo<field.sample(...a),'ground contact under the entire end wall');
    }
    near(probe(inner,0).offset,1.88);
    assert.equal(probe(inner,16.3),null);
    assert.equal(probe(outer,16.3,6,1),null);
    // Both the canopy and the sign stand proud of the north wing.
    if(i===1) {
      near(probe(2.03,3.76).offset,1.49);
      near(probe(1.52,7.88).offset,.13);
      near(probe(1.2,7.88).offset,0);
      near(probe(inner-7.36,4.99).offset,1.04);
    }
  }

  const {probe,width}=wall(2);
  const pitch=width*.526/5;
  for(let i=0;i<5;i++) {
    const middle=width/2+pitch*(i-2);
    near(probe(middle,1.8).offset,-1.56);
    assert.ok(probe(middle-.78,1.8).glass);
    assert.ok(probe(middle,8.28).glass);
    near(probe(middle,8.28).offset,-1.725);
    near(probe(middle,4.02).offset,-1.644);
    near(probe(middle,16.9).offset,1.97);
    assert.equal(probe(middle,15),null);
  }
  console.log(tier,piece.geometry.attributes.position.count/3,'triangles, four screens, north sign and five glazed portal bays');
}
