#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Visitor-scale profiles on three more state fronts. See STATE-HOUSES-ONE.md.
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
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const city=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url)));
const sites=city.fair_districts.flatMap(d=>d.buildings);

for(const detail of ['full','light']) {
  for(const [id,edge] of [['state_texas',4],['state_new_york',9],['state_pennsylvania',7]]) {
    const site=sites.find(b=>b.id===id);
    const {pieces}=await createFairDistricts([{year:'1893',buildings:[site]}],()=>0,null,detail);
    const [{piece,pick}]=pieces;
    const {position,normal}=piece.geometry.attributes;
    assert.ok(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite));
    for(let i=0;i<normal.count;i+=3)
      assert.ok(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.99,id+' degenerate face '+i/3);
    const pts=site.parts[0].pts,[e,n]=pts[edge],[a,b]=pts[edge+1];
    const right=new THREE.Vector3(a-e,0,n-b).normalize();
    const inward=new THREE.Vector3(right.z,0,-right.x);
    const down=new THREE.Vector3(0,-1,0);
    function probe(x,y,z,dir=inward) {
      const start=new THREE.Vector3((e+a)/2,y,-(n+b)/2).addScaledVector(right,x).addScaledVector(inward,z);
      const [hit]=new THREE.Raycaster(start,dir).intersectObject(piece);
      if(!hit) return Infinity;
      assert.equal(pick(hit.faceIndex).id,id);
      return dir===down?hit.point.y:z+hit.distance;
    }
    const at=(x,y)=>probe(x,y,-6);
    const top=(x,z)=>probe(x,60,z,down);
    function expect(value,target,description,tolerance=.012) {
      assert.ok(Math.abs(value-target)<tolerance,id+' '+description+' measured '+value);
    }
    if(id==='state_texas') {
      // The two roof levels in The Magic City. The opposite lantern
      // still rises to 70 ft under the flagstaff.
      expect(top(-6,12),13.71,'hipped return');
      assert.ok(top(5.94,10.26)>21.336);
      expect(at(.315,2.64),.575,'recessed door');
      expect(at(.035,5.8),-.6,'carved head',.03);
      for(const s of [-1,1]) {
        expect(at(s*1.86,1.31),-1.864,'stair cheek');
        expect(at(s*3.27,4.67),-.54,'oculus hood',.04);
      }
    } else if(id==='state_new_york') {
      expect(at(.315,3.5),11.055,'door behind vault');
      expect(at(0,9.7),10.55,'vault clearance');
      // T-4576: on Full the portrait is a turned mass, 1.5 cm fuller at this ray than
      // the four straight sections Light keeps (measured 5.8795).
      expect(at(.03,13.11),detail==='light'?5.895:5.88,'keystone portrait');
      for(const s of [-1,1]) {
        for(const x of [13,19]) {
          expect(at(s*x,9.6),5.44,'balcony cornice');
          expect(at(s*x,8.59),5.41,'projecting balcony');
          expect(at(s*x,9.18),5.551,'turned baluster');
          expect(at(s*(x+.178),9.18),6.47,'open balustrade');
        }
        expect(at(s*16.04,10.71),s<0?5.84:6.445,'niche',.09);
        expect(at(s*7.78,3.78),-.12,'terrace lion',.05);
        expect(at(s*4.89,9.21),5.99,'projecting cornice');
      }
    } else {
      expect(at(.315,2.21),7.505,'door behind portico');
      expect(at(.07,25.96),3.787,'clock centre');
      expect(at(0,35.36),7.793,'bell');
      for(const s of [-1,1]) {
        expect(at(s*1.136,12.014),1.309,'state arms',.035);
        expect(at(s*1.06,36.8),5.562,'octagonal pier');
        assert.equal(at(s*.44,36.8),Infinity,'view through both belfry arches');
      }
    }
    console.log(detail,id,position.count/3,'triangles');
    piece.geometry.dispose();
    piece.material.dispose();
  }
}
