#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4283. Official Views 82 and 83. Work in pier metres, check the actual
// geometry and walk the shelters with the scene's deck and collision shapes.
import { register } from 'node:module';
import assert from 'node:assert/strict';
const web=new URL('../renderers/web/',import.meta.url);
const vendor=new URL('vendor/three-0.185.1/',web).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/')) return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const THREE=await import('three');
const {createLandingPier}=await import(new URL('js/landing-pier-1893.js',web));
const {createWalker}=await import(new URL('js/walker.js',web));
const move={forward:1,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};
for(const detail of ['light','full']) {
  const {pieces,decks,footprints}=createLandingPier(detail);
  const pier=pieces.filter(p=>p.site.id==='great_landing_pier').map(p=>p.mesh);
  const boards=pier.find(m=>m.material.map && !m.material.transparent);
  const screen=pier.find(m=>m.material.transparent);
  const shed=pieces.find(p=>p.site.id==='moving_sidewalk' && p.mesh.material.map).mesh;
  const frame=(x,y,z)=>boards.localToWorld(new THREE.Vector3(x,y,z));
  for(const {mesh} of pieces) mesh.updateMatrixWorld(true);
  assert.equal(decks.filter(d=>d.kind!=='step').length,4);
  assert.equal(decks.filter(d=>d.kind==='step').length,3);
  const corners=boards.geometry.attributes.position;
  const index=boards.geometry.index.array;
  for(let i=0;i<index.length;i++) {
    const p=new THREE.Vector3().fromBufferAttribute(corners,index[i]);
    const q=new THREE.Vector3().fromBufferAttribute(corners,index[i%3===2?i-2:i+1]);
    assert.ok(p.distanceTo(q)<17,'long deck diagonal can clip through the near plane');
  }
  const terrain={surfaceHeight:()=>0,walkHeight:()=>0,isWater:()=>true};
  const walker=createWalker({camera:new THREE.PerspectiveCamera(),terrain,decks});
  walker.setContextFootprints(()=>footprints);
  function approach(x,side,low,high) {
    const p=frame(x,0,30*side),q=frame(x,0,37*side);
    const yaw=Math.atan2(q.x-p.x,p.z-q.z)*180/Math.PI;
    walker.teleport({local_e:p.x,local_n:-p.z,yaw_deg:yaw});
    const local=()=>boards.worldToLocal(new THREE.Vector3(walker.state.e,walker.state.groundY,-walker.state.n));
    for(let i=0;i<92;i++) walker.update(.05,move);
    const v=local();
    assert.ok(v.z*side>low && v.z*side<high,'guard at '+x+', '+v.z);
    assert.ok(Math.abs(v.x-x)<.01 && Math.abs(v.y)<.001);
    walker.teleport({yaw_deg:yaw+180});
    for(let i=0;i<92 && local().z*side>30.1;i++) walker.update(.05,move);
    assert.ok(local().z*side<=30.1 && Math.abs(local().y)<.001,'back to the public lane');
  }
  // T-4664. Read the screen geometry by face. One wire panel in each
  // narrow wicket. Count inward and outward lanes separately on both shores.
  const wire=screen.geometry.attributes.position, counts=[0,0,0,0];
  for(let i=0;i<wire.count;i+=4) {
    const z=wire.getZ(i),x=(wire.getX(i)+wire.getX(i+1))/2;
    if(Math.abs(Math.abs(z)-34.16)>.01) continue;
    const center=84+26.36*Math.round((x-84)/26.36);
    assert.ok(Math.abs(x-center)>1.25 && Math.abs(x-center)<4.76,'clear central passage');
    counts[(z>0?2:0)+(x>center?1:0)]++;
  }
  assert.deepEqual(counts,[50,50,50,50]);
  const office=pieces.find(p=>p.site.id==='great_landing_pier').site;
  assert.match(office.note,/100 turnstiles.*20 turnstiles/);
  function face(x,y,side,throughWire=false) {
    const ray=new THREE.Raycaster(frame(x,y,32*side),frame(x,y,35*side).sub(frame(x,y,32*side)).normalize());
    return ray.intersectObjects(pier).find(hit=>!throughWire || hit.object!==screen).distance+32;
  }
  for(const side of [-1,1]) {
    // The brass slot stand and pivot stand behind the queue screen.
    assert.ok(Math.abs(face(84-1.26-.035-.078,1.17,side,true)-34.189)<.003);
    assert.ok(Math.abs(face(84-1.26-3.5/3+.035+.065,1.04,side,true)-34.2)<.012);
    for(let j=0;j<18;j++) {
      const x=84+j*26.36;
      approach(x,side,36.3,37);
      if([0,5,8,12,16].includes(j)) {
        const desk=x+6.84;
        approach(x+5.3,side,33.5,34.1);
        assert.ok(Math.abs(face(x+5.3,1.11,side)-34.1)<.003,'wire returns to the office jamb');
        for(const k of [-1,1]) {
          const u=desk+k*.48;
          approach(u,side,33.5,34.1);
          assert.ok(Math.abs(face(u,1.65,side)-34.67)<.003,'recessed sales window');
          assert.ok(Math.abs(face(u,1.31,side)-34.0295)<.003,'projecting transaction tray');
          assert.ok(Math.abs(face(u,1.11,side)-34.165)<.003,'no wire in front of the desk');
        }
      }
      const ray=new THREE.Raycaster(frame(x+11,1,31*side),frame(x+11,1,35*side).sub(frame(x+11,1,31*side)).normalize());
      assert.ok(Math.abs(ray.intersectObject(screen)[0].distance-3.1)<.003,'queue wire');
    }
    approach(95,side,33.5,34.1);
  }
  approach(174,-1,32.6,33.4);
  const down=new THREE.Vector3(0,-1,0);
  function height(x,z) {
    const ray=new THREE.Raycaster(frame(x,4,z),down);
    return ray.intersectObjects(pier)[0].point.y-boards.position.y;
  }
  assert.ok(Math.abs(height(172.26,-33.5)-.486)<.002,'chair');
  assert.ok(Math.abs(height(178.55,-33.5)-.486)<.002,'bench');
  // Check all four sides of one striped roof. An open hip is easy to
  // miss from below, but shows a gap between roof planes seen from above.
  for(const [u,v] of [[1,0],[0,1],[-1,0],[0,-1]]) {
    assert.ok(Math.abs(height(-23+u,-5+v)-(3.36-.86/1.53))<.002,'office roof');
  }
  for(const mesh of [boards,screen,shed]) {
    const {geometry,material}=mesh;
    assert.equal(geometry.attributes.uv.count,geometry.attributes.position.count);
    assert.ok(geometry.attributes.uv.array.every(Number.isFinite));
    assert.ok(material.map.generateMipmaps);
    let released=false;
    material.map.addEventListener('dispose',()=>released=true);
    material.dispose();
    assert.ok(released,'pier texture release');
  }
  console.log('1893',detail,'36 shelter round trips, 20 windows, 200 wickets, seating, queue barriers, striped roof and deck passed');
}
