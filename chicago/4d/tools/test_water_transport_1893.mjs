#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Inland omnibus boats and two dry-bank approaches.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';

const base=new URL('../renderers/web/',import.meta.url);
const vendor=new URL('vendor/three-0.185.1/',base);
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if (s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if (s.startsWith('three/addons/')) return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const T=await import('three');
const {createWalker}=await import(new URL('js/walker.js',base));
const {inlandBoats}=await import(new URL('js/water-transport-1893.js',base));
const input=process.argv[2]??new URL('../data/context/1893.json',import.meta.url);
const doc=JSON.parse(await readFile(input));
const field=await loadHeightfield(doc.terrain_epoch);
const lake=field.meta.water_surface_m;
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,isWater:(e,n)=>field.sample(e,n)<=lake};
assert.equal(doc.date.slice(0,10),'1893-07-01');
const sites=doc.fair_boats;
assert.equal(sites.filter(s=>s.kind==='launch').length,5);
assert.equal(sites.filter(s=>s.kind==='gondola').length,5);
assert.equal(sites.filter(s=>s.landing).length,2);
const down=new T.Vector3(0,-1,0);
const move={forward:1,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};
for(const detail of ['full','light']) {
  const {pieces,decks,footprints}=inlandBoats(sites,lake,detail);
  const camera=new T.PerspectiveCamera(70,1,.1,3000);
  const walker=createWalker({camera,terrain,decks});
  walker.setContextFootprints(()=>footprints);
  let triangles=0;
  for(const {mesh,site,glints} of pieces) {
    const {e,n,id,landing}=site;
    assert.ok(site.source_ids.includes('flinn_1893_official_guide'));
    assert.ok(mesh.geometry.attributes._confidence.array.every(c=>c===1));
    assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
    assert.ok(terrain.isWater(e,n),id);
    const ray=(x,y,z)=>new T.Raycaster(new T.Vector3(x,y,-z),down).intersectObject(mesh)[0]?.point.y;
    const canopy=site.kind==='launch'?2.77:1.76;
    assert.ok(Math.abs(ray(e,10,n)-lake-canopy)<.01,'passenger shelter '+id);
    assert.ok(Math.abs(ray(e,lake+.7,n)-lake-.16)<.01,'inset floor '+id);
    const a=glints.mesh.geometry.attributes.position;
    triangles+=(mesh.geometry.index.count+a.count)/3;
    const original=a.array.slice();
    camera.position.set(0,1,0);
    glints.update(.25,camera);
    assert.deepEqual(a.array,original);
    camera.position.set(e,2,-n);
    glints.update(.5,camera);
    assert.notDeepEqual(a.array,original);
    for(let i=0;i<a.count;i++) {
      assert.ok(terrain.isWater(a.getX(i),-a.getZ(i)),id+' bank');
      assert.ok(a.getY(i)>lake&&a.getY(i)<lake+.03,id+' surface');
    }
    if(!landing) continue;
    const start=landing.head_e-3,stop=e-2.8;
    assert.ok(!terrain.isWater(start,n)&&terrain.isWater(stop,n));
    for(const dz of [-.62,0,.62]) {
      const z=n+dz;
      for(let x=landing.head_e+.033;x<stop;x+=.195) {
        const floor=walker.surfaceAt(x,z);
        assert.ok(floor>lake&&floor>=field.sample(x,z),'buried at '+x);
        const height=ray(x,floor+1.3,z);
        assert.ok(Math.abs(height-floor)<.004,id+' surface at '+x+' '+height+' '+floor);
      }
      walker.teleport({local_e:start,local_n:z,yaw_deg:90});
      for(const direction of [1,-1]) {
        const target=direction===1?stop:start;
        walker.teleport({yaw_deg:direction*90});
        while(direction*(target-walker.state.e)>.09) {
          const {e:prev,groundY}=walker.state;
          walker.update(.045,move);
          assert.ok(direction*(walker.state.e-prev)>.01,'blocked '+id+' '+prev);
          assert.ok(Math.abs(walker.state.groundY-groundY)<.19,'steep at '+prev);
        }
      }
    }
  }
  console.log('1893 water service',detail,triangles,'triangles, ten hulls and twelve continuous landing walks');
}
