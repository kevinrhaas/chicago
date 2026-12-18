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
const {createContext}=await import(new URL('js/context.js',base));
const {canalCrossings}=await import(new URL('js/fair-crossings-1893.js',base));
const {islandCrossings}=await import(new URL('js/island-crossings-1893.js',base));
const crossings=[...canalCrossings,...islandCrossings];
const dataBase=new URL('../data/',import.meta.url);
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
// Use the actual world-space bounds, including the whole float and wakes.
// The enclosing circle overestimates the clearance required at oblique angles.
function envelope(mesh, ripples, float) {
  const box=new T.Box3().setFromObject(mesh,true);
  if(ripples) box.expandByObject(ripples,true);
  if(float) box.expandByObject(float,true);
  const center=box.getCenter(new T.Vector3());
  const size=box.getSize(new T.Vector3());
  return {name:mesh.name, center:center.setY(0), radius:.5*Math.hypot(size.x,size.z)+.25};
}
const en=([e,n])=>new T.Vector3(e,0,-n);
for(const detail of ['full','light']) {
  const fetch=globalThis.fetch;
  let city;
  try {
    globalThis.fetch=async url=>{
      assert.equal(url.href,new URL('context/1893.json',dataBase).href);
      return Response.json(doc);
    };
    city=await createContext({sceneId:'1893',dataBase,terrain,detail});
  } finally { globalThis.fetch=fetch; }
  city.group.updateMatrixWorld(true);
  const camera=new T.PerspectiveCamera(70,1,.1,3000);
  const walker=createWalker({camera,terrain,decks:city.decks});
  walker.setContextFootprints((e,n)=>city.footprintsNear(e,n));
  const others=city.group.children.filter(m=>/^context:fair:lake:(lagoon_|christopher_columbus)/.test(m.name));
  // T-4407: the study's two parked lagoon launches were taken out; the register's five run the circuit
  assert.equal(others.length,5,'four lagoon boats and the lake steamer');
  assert.equal(crossings.length,13); // T-4406 adds the South Inlet bridge
  // The pier study holds the other gondolas, the sailing boat and the Japanese boat in local
  // coordinates with the bow on -X. Test both drawing conventions.
  for(const boat of others) {
    function localTop(x,y,z) {
      const p=new T.Vector3(x,y,z).applyMatrix4(boat.matrixWorld);
      const hit=new T.Raycaster(p,down).intersectObject(boat)[0];
      return hit?.point.y-boat.position.y;
    }
    if(boat.name.includes('lagoon_japan')) {
      for(const side of [-1,1]) {
        assert.ok(Math.abs(localTop(.3,1,side*.61)-.505)<.01,'Japanese boat side bench');
        assert.ok(Math.abs(localTop(.3,1,0)-.18)<.01,'Japanese boat centre aisle');
        assert.ok(Math.abs(localTop(1,3,side*.51)-2.1)<.01,'striped canopy');
      }
    }
    if(/lagoon_(launch|gondola)/.test(boat.name)) {
      const launch=boat.name.includes('launch');
      assert.ok(Math.abs(localTop(0,3,0)-(launch?2.77:1.76))<.01,boat.name+' roof');
      assert.ok(Math.abs(localTop(.8,1,launch ? .59 : .36)-.5)<.01,boat.name+' seat');
      assert.ok(Math.abs(localTop(0,.7,0)-.16)<.01,boat.name+' floor');
    }
  }
  const occupied=others.map(m=>envelope(m));
  let triangles=0,minBridge=Infinity,minBoat=Infinity;
  for(const site of sites) {
    const {id,landing}=site;
    const mesh=city.group.getObjectByName('context:fair:boat:'+id);
    // T-4407: a boat in service is placed by her service (a gondola starts alongside her
    // stage, not where the pier study drew her), so measure her where her mesh lies.
    const e=mesh.position.x,n=-mesh.position.z,heading=-mesh.rotation.y*180/Math.PI;
    assert.equal(city.fairRecord(id)?.sidecar.name,site.label,id+' in Inspect');
    const glints=city.group.getObjectByName(mesh.name+':ripples');
    // T-4407: a hull is placed by its mesh; a landing's float and piles are a mesh of their own.
    const float=city.group.getObjectByName('context:fair:landing:'+id);
    assert.equal(!!float,!!landing,id+' landing mesh');
    const area=envelope(mesh,glints,float);
    for(const other of occupied) {
      const gap=area.center.distanceTo(other.center)-area.radius-other.radius;
      assert.ok(gap>5,id+' too near '+other.name);
      minBoat=Math.min(minBoat,gap);
    }
    occupied.push(area);
    for(const bridge of crossings) {
      const axis=new T.Line3(en(bridge.a),en(bridge.b));
      const foot=axis.closestPointToPoint(area.center,true,new T.Vector3());
      const gap=foot.distanceTo(area.center)-area.radius-bridge.width/2;
      assert.ok(gap>5,id+' too near '+bridge.id);
      minBridge=Math.min(minBridge,gap);
    }
    assert.ok(site.source_ids.includes('flinn_1893_official_guide'));
    assert.ok(mesh.geometry.attributes._confidence.array.every(c=>c===1));
    assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
    assert.ok(terrain.isWater(e,n),id);
    const ray=(x,y,z)=>new T.Raycaster(new T.Vector3(x,y,-z),down).intersectObjects(float?[mesh,float]:[mesh])[0]?.point.y;
    const canopy=site.kind==='launch'?2.77:1.76;
    assert.ok(Math.abs(ray(e,10,n)-lake-canopy)<.01,'passenger shelter '+id);
    assert.ok(Math.abs(ray(e,lake+.7,n)-lake-.16)<.01,'inset floor '+id);
    const angle=heading*Math.PI/180,cos=Math.cos(angle),sin=Math.sin(angle);
    const at=(x,z)=>[e+x*cos-z*sin,n-x*sin-z*cos];
    const height=(x,z,y=1.4)=>{
      const [u,v]=at(x,z);
      return ray(u,lake+y,v)-lake;
    };
    for(const side of [-1,1]) {
      assert.ok(Math.abs(height(side*(site.kind==='launch' ? .74 : .36),-.85)-.5)<.01,id+' seat');
      if(site.kind==='gondola') {
        const x=side*1.86,z=side*3.13+1.67;
        assert.ok(terrain.isWater(...at(x,z)),id+' oar beyond bank');
        assert.ok(Math.abs(height(x,z)-.1)<.02,id+' oar blade');
      }
    }
    if(site.kind==='gondola') {
      // A horizontal ray above the end of the wooden hull hits the iron prow.
      const [u,v]=at(.5,-5.45);
      const hit=new T.Raycaster(new T.Vector3(u,lake+1.84,-v),new T.Vector3(-cos,0,-sin)).intersectObject(mesh)[0];
      assert.ok(Math.abs(hit?.distance-.5)<.01,id+' prow');
    }
    const a=glints.geometry.attributes.position;
    triangles+=(mesh.geometry.index.count+a.count)/3;
    const original=a.array.slice();
    camera.position.set(0,1,0);
    city.update(.25,camera);
    assert.deepEqual(a.array,original);
    camera.position.set(e,2,-n);
    city.update(.5,camera);
    assert.notDeepEqual(a.array,original);
    const v=new T.Vector3();
    for(let i=0;i<a.count;i++) {
      v.fromBufferAttribute(a,i).applyMatrix4(glints.matrixWorld);
      assert.ok(terrain.isWater(v.x,-v.z),id+' bank');
      assert.ok(v.y>lake&&v.y<lake+.03,id+' surface');
    }
    if(!landing) continue;
    for(const z of [.38,.85,1.32]) {
      for(let x=-2.39;x< -1.33;x+=.08)
        assert.ok(Math.abs(height(x,z)-.93)<.01,id+' boarding plank');
      for(let i=0;i<3;i++)
        assert.ok(Math.abs(height(-1.175+.25*i,z)-(.93-(i+1)*.1925))<.01,id+' step '+i);
      assert.ok(Math.abs(height(0,z)-.16)<.01,id+' open aisle');
    }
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
  console.log('1893 water service',detail,triangles,'triangles, ten hulls and twelve continuous landing walks.',
    'Minimum clearance (m) to a bridge',minBridge.toFixed(1),'and to another boat',minBoat.toFixed(1));
  city.dispose();
}
