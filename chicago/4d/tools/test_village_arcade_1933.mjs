#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import assert from 'node:assert/strict';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE=await import('three');
const { createFairDistricts } = await import('../renderers/web/js/fair-districts.js');
const read=async path=>JSON.parse(await readFile(new URL('../data/'+path,import.meta.url)));
const doc=await read('context/1933.json');
const site=doc.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='oriental_village_1933');
for(const tier of ['light','full']) {
  const layer=await createFairDistricts([{year:'1933',buildings:[site]}],()=>0,null,tier);
  assert.deepEqual(layer.footprints.map(f=>f.pts),site.parts.map(p=>p.pts));
  const [{piece,pick}]=layer.pieces;
  let stalls=0;
  // Edges in these three parts run clockwise. Stand in front of every
  // opening to check the counter, hanging cloth, arch and solid jamb.
  for(const [part,edge,bays,doors] of [[10,2,10,[1,8]],[11,4,3,[1]],[15,0,17,[1,9,14]]]) {
    const pts=site.parts[part].pts;
    const [e,n]=pts[edge+1], [x,z]=pts[edge];
    const across=new THREE.Vector3(x-e,0,n-z);
    const step=across.length()/bays;
    across.normalize();
    const out=new THREE.Vector3(-across.z,0,across.x);
    function distance(offset,height) {
      const eye=new THREE.Vector3(e,height,-n).addScaledVector(across,offset).addScaledVector(out,1);
      const ray=new THREE.Raycaster(eye,out.clone().negate(),0,2);
      const [hit]=ray.intersectObject(piece);
      assert.ok(hit,'open shell at '+[part,offset,height]);
      assert.equal(pick(hit.faceIndex).id,site.id);
      return hit.distance;
    }
    for(let j=0;j<bays;j++) {
      if(doors.includes(j)) continue;
      const centre=step*(j+.5);
      if(part===15 && j===0) {
        assert.ok(distance(centre,1.55)<1,'tower end must be closed');
        continue;
      }
      assert.ok(distance(centre,.81)<.9);
      assert.ok(distance(centre-.19,1.55)>1.4);
      assert.ok(distance(centre,part===15?2.63:3.18)>1.9);
      assert.ok(distance(centre+step*.4,1.55)<1.01);
      stalls++;
    }
  }
  assert.equal(stalls,23);
  console.log(tier,stalls,'covered market stalls on three street fronts');
}
