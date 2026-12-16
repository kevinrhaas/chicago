#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// HABS IL-1062 and the 1895 corner plan. See STONY-ISLAND-MASSING.md.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE=await import('three');
const {shopFronts}=await import('../renderers/web/js/gibbs-shops-1893.js');
const {background_massing:shops}=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url)));
const up=new THREE.Vector3(0,1,0);
const ground=()=>0;
const atWalk=([e,n])=>new THREE.Vector3(e,.14,-n);
function close(a,b,message) {
  assert.ok(Math.abs(a-b)<.003,message+' expected '+b+', measured '+a);
}

// A comparison lens for Robinson's later shopfront view. These are the
// first five legible post caps and gable peaks in the 1024 × 731 scan.
// They constrain the appearance of the range, not the original camera site.
const photo=new THREE.PerspectiveCamera(24.236,1024/731,.1,200);
photo.position.set(4113.325,.707,10605.867);
photo.rotation.set(5.986*Math.PI/180,-109.412*Math.PI/180,0,'YXZ');
photo.updateMatrixWorld();
const posts=[[881,45],[641,163],[492,232],[395,280],[324,320]];
const peaks=[[752,71],[566,166],[451,230],[369,282],[310,317]];

for(const light of [false,true]) {
  const pieces=[],walls=[],decks=[];
  const material=new THREE.MeshStandardMaterial({side:THREE.DoubleSide});
  const setDistance=shopFronts(shops,ground,material,light,pieces,walls,decks);
  assert.equal(pieces.length,1);
  const [{mesh,owner}]=pieces;
  const {position,aFairObject}=mesh.geometry.attributes;
  assert.equal(aFairObject.count,position.count);
  assert.ok(position.array.every(Number.isFinite));
  assert.equal(walls.length,15);
  assert.equal(decks.length,27);
  mesh.updateMatrixWorld();

  let cases=0, maxOffset=0;
  for(let i=0;i<13;i++) {
    const {id,pts}=walls[i], a=atWalk(pts[0]), b=atWalk(pts[5]);
    const r=a.distanceTo(b)/2, origin=a.clone().lerp(b,.5);
    const along=b.clone().sub(a).normalize();
    const front=along.clone().cross(up);
    function probe(x,h,corner=false) {
      const start=origin.clone().addScaledVector(up,h);
      if(corner) start.addScaledVector(along,-r-1).addScaledVector(front,-x);
      else start.addScaledVector(along,x).addScaledVector(front,1);
      const dir=corner?along:front.clone().negate();
      const [hit]=new THREE.Raycaster(start,dir).intersectObject(mesh);
      assert.ok(hit,id+' misses at '+x+' and '+h);
      assert.equal(owner(hit.faceIndex).id,id);
      return {depth:hit.distance-1,glass:aFairObject.getX(hit.face.a)};
    }
    if(i<peaks.length) {
      for (const [x,[u,v]] of [[r-.073,posts[i]],[0,peaks[i]]]) {
        const start=origin.clone().addScaledVector(along,x).addScaledVector(front,.034).addScaledVector(up,6);
        const [hit]=new THREE.Raycaster(start,new THREE.Vector3(0,-1,0)).intersectObject(mesh);
        assert.equal(owner(hit.faceIndex).id,id);
        const screen=hit.point.project(photo);
        const offset=Math.hypot((1+screen.x)*512-u,(1-screen.y)*365.5-v);
        maxOffset=Math.max(maxOffset,offset);
        assert.ok(offset<15,id+' HABS skyline offset '+offset+' pixels');
      }
    }
    // Reach the three-foot door recess without hitting a false front.
    close(probe(0,.062).depth,.9144,id+' recess');
    assert.equal(probe(0,1.4).glass,1);
    for (const sign of [-1,1]) {
      const jamb=sign*(r-.076);
      const shaft=probe(jamb,1.23),bracket=probe(jamb,3.83);
      assert.ok(bracket.depth<shaft.depth-.133,id+' projecting bracket');
      const x=sign*(1.11+Math.min(1.3716,r-1.293)/2);
      const glass=probe(x,2.57);
      assert.equal(glass.glass,1);
      close(glass.depth,.414,id+' recessed case');
      close(probe(x,.3556).depth,-.104,id+' sill');
      // A real display sits between the street and the dark glass backing.
      const item=probe(x+(i===3?.25:0),.448); // Two separated jewellery stands at 212.
      assert.ok(item.depth>0 && item.depth<glass.depth-.08,id+' wares '+item.depth);
      cases++;
    }
    if(i===8) {
      // All four side windows stay with 202. Sample both sides of the
      // centre mullions to detect any siding left across their openings.
      for(const offset of [1.71,4.34,6.97,9.60]) {
        for(const sign of [-1,1]) {
          const x=offset+sign*.5;
          const glass=probe(x,1.92,true);
          assert.equal(glass.glass,1);
          close(glass.depth,.292,'Stony Island case');
          assert.ok(probe(x,.573,true).depth<glass.depth-.08,'corner display');
        }
        cases++;
      }
    }
  }
  const count=mesh.geometry.drawRange.count;
  setDistance(mesh.position.clone().addScaledVector(up,500));
  assert.equal(mesh.geometry.drawRange.start,count);
  setDistance(mesh.position);
  assert.deepEqual(mesh.geometry.drawRange,{start:0,count});
  console.log(light?'Light':'Full',cases,'cases, 13 recessed doors and 26 cornice brackets. Largest HABS offset',maxOffset.toFixed(1),'px');
}
