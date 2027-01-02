#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { createContext } = await import('../renderers/web/js/context.js');
const { figureGroundHeight, deckGroundHeight } = await import('../renderers/web/js/deck-surface.js');
const { fairFooting } = await import('../renderers/web/js/fair-people-1893.js');
const { createWalker } = await import('../renderers/web/js/walker.js');
const dataBase = new URL('../data/', import.meta.url);
const scene = JSON.parse(await readFile(new URL('scenes/1893.json', dataBase), 'utf8'));
const field = await loadHeightfield(scene.terrain_epoch);
const dry = (e, n) => field.contains(e, n) && field.sample(e, n) > field.meta.water_surface_m;
const terrain = { surfaceHeight: field.sample, walkHeight: field.sample, isWater: (e, n) => !dry(e, n) };
const move = { forward: 1, strafe: 0, flying: false, yawDelta: 0, pitchDelta: 0, clearLook() {} };
const { ferrisAngle, platformLevels } = await import('../renderers/web/js/ferris-wheel-1893.js');
const overview=scene.anchors.find(a=>a.id==='ferris_wheel_from_above');
const {checkWheel}=await import('./check_ferris_wheel_1893.mjs');
const camera=new THREE.PerspectiveCamera(55,16/9,.1,1500);
const close=(x,y,label,eps=.001)=>assert.ok(Math.abs(x-y)<eps,label+' '+x+' vs '+y);

// Six one-sixth-turn loading pauses followed by a smooth full turn.
for (let i=0;i<6;i++) {
  close(ferrisAngle(i*150+130),(i+1)*Math.PI/3,'loading');
  close(ferrisAngle(i*150+149),(i+1)*Math.PI/3,'paused');
  assert.ok(ferrisAngle(i*150+100)>i*Math.PI/3);
}
close(ferrisAngle(900),2*Math.PI,'second circuit');
close(ferrisAngle(1200),3*Math.PI,'continuous');
close(ferrisAngle(1500),0,'repeat');
for (const detail of ['full','light']) {
  let city;
  const originalFetch=globalThis.fetch;
  try {
    globalThis.fetch=async url=>{
      assert.equal(url.href,new URL('context/1893.json',dataBase).href);
      return new Response(await readFile(url),{headers:{'content-type':'application/json'}});
    };
    city=await createContext({sceneId:'1893',dataBase,terrain,detail});
  } finally { globalThis.fetch=originalFetch; }
  city.group.updateMatrixWorld(true);
  const part=key=>city.group.getObjectByName('context:fair:ferris-wheel-1893'+key);
  const station=part(''),wheel=part(':rim'),cars=part(':cars'),drive=part(':drive');
  assert.ok(station.geometry.hasAttribute('aFairCloth'));
  for (const mesh of [station,wheel,cars,drive]) {
    const shader={vertexShader:THREE.ShaderLib.standard.vertexShader,
      fragmentShader:THREE.ShaderLib.standard.fragmentShader,uniforms:{}};
    mesh.material.onBeforeCompile(shader,{});
    assert.ok(shader.vertexShader.includes('#define FAIR_RIDE') && shader.uniforms.uFairFinish);
  }
  assert.equal(cars.count,36);
  assert.equal(drive.count,4);
  // The legacy accessibility check advances one full cycle. After two
  // complete turns the drive pinions retain their fractional revolution.
  checkWheel(city,scene,terrain);
  const verifyPinion=total=>{
    const m=new THREE.Matrix4();
    drive.getMatrixAt(0,m);
    close(m.elements[0],Math.cos(total*125/4.5),'pinion x');
    close(m.elements[1],Math.sin(total*125/4.5),'pinion y');
  };
  verifyPinion(4*Math.PI);
  const {x:e,y:base,z:south}=station.position;
  const origin=station.matrixWorld.clone();
  const before=wheel.rotation.z;
  city.updateRide(.25,40,false);
  assert.ok(wheel.rotation.z<before && station.matrixWorld.equals(origin));
  const matrix=new THREE.Matrix4();
  const car=i=>{
    cars.getMatrixAt(i,matrix);
    assert.equal(matrix.elements[5],1,'level cabin');
    const v=new THREE.Vector3().setFromMatrixPosition(matrix);
    v.y+=cars.position.y-base;
    return v;
  };
  const rim=125*.3048, axle=140*.3048, height=9*.3048;
  // First complete group exchange, then sample all six stopping positions.
  for (let turn=1;turn<=6;turn++) {
    city.updateRide(turn===1?129.75:130,40,false);
    verifyPinion(4*Math.PI+turn*Math.PI/3);
    city.updateRide(20,40,false);
    verifyPinion(4*Math.PI+turn*Math.PI/3);
    const lowest=[];
    for (let i=0;i<36;i++) {
      const p=car(i);
      close(Math.hypot(p.x,p.y-axle),rim,'pivot radius');
      close(p.x,rim*Math.sin((i+.5)*Math.PI/18-wheel.rotation.z),'pivot x');
      close(p.y,axle+rim*Math.cos((i+.5)*Math.PI/18-wheel.rotation.z),'pivot y');
      if (p.y-height<6) lowest.push(p);
    }
    assert.equal(lowest.length,6);
    for (const {x,floor} of platformLevels) for (const sign of [-1,1]) {
      const p=lowest.find(v=>Math.abs(v.x-sign*x)<.001);
      close(p.y-height,floor,'level doorway');
    }
  }

  // Sweep car envelopes against the stationary assembly. The two ends
  // stay inside the girders. The car bottoms clear the engine cover.
  cars.geometry.computeBoundingBox();
  const box=cars.geometry.boundingBox;
  assert.ok(box.max.z<4.30 && box.min.z>-4.30);
  assert.ok(axle-rim+box.min.y>1.42);
  // Check the static station too. Within the swept depth, any fixed
  // vertex must lie inside or outside the annulus occupied by the cars.
  const fixed=station.geometry.attributes.position;
  const margin=Math.hypot(box.max.x,Math.max(-box.min.y,box.max.y));
  for (let i=0;i<fixed.count;i++) {
    if (Math.abs(fixed.getZ(i))>box.max.z) continue;
    const x=fixed.getX(i), h=fixed.getY(i);
    if (h<=1.42+.001 || h>axle+rim+margin) continue;
    // The low shed stands outside the circle below the eastern quadrant.
    const dx=Math.max(Math.abs(x)-box.max.x,0);
    const dy=Math.max(Math.abs(h-axle)-Math.max(-box.min.y,box.max.y),0);
    assert.ok(Math.hypot(dx,dy)>rim || Math.hypot(x,h-axle)<rim-margin,
      'fixed steel in car path at '+[x,h]);
  }
  for (let i=0;i<100;i++) {
    city.updateRide(.31,40,false);
    const centers=Array.from({length:36},(_,j)=>car(j));
    for (let j=0;j<36;j++) {
      const p=centers[j], q=centers[(j+1)%36];
      assert.ok(Math.abs(p.x-q.x)>box.max.x-box.min.x ||
        Math.abs(p.y-q.y)>box.max.y-box.min.y, 'adjacent car clearance');
    }
  }

  const walker=createWalker({camera,terrain,decks:city.decks});
  walker.setContextFootprints((e,n)=>city.footprintsNear(e,n));
  const foot=walker.state;
  // Verify access from the Midway on both sides. The guards stop the
  // walker before the moving machinery. Turn around without teleporting.
  for (const side of [-1,1]) for (const sign of [-1,1]) for (const [i,level] of platformLevels.entries()) {
    const x=e+sign*level.x, z=side>0?22.6:31.95; // the south stairs come down behind the street fence
    walker.teleport({local_e:x,local_n:-south-side*z,yaw_deg:side>0?0:180});
    const offset=()=>-side*(foot.n+south);
    let climbed=0;
    for (let step=0;step<300 && offset()>6.13;step++) {
      const previous=offset(), old=foot.groundY;
      walker.update(.04,move);
      const delta=foot.groundY-old;
      assert.ok(previous-offset()>.02,'blocked at '+[side,sign,i,offset()]);
      assert.ok(Math.abs(delta)<.26,'rise '+delta+' at '+[side,sign,i,offset()]);
      if (delta>.04) climbed++;
      close(foot.e,x,'flight line',.03);
    }
    close(foot.groundY,base+level.floor,'sill');
    assert.ok(climbed>=11);
    for (let step=0;step<12;step++) walker.update(.04,move);
    assert.ok(offset()>5.24 && offset()<5.91,'landing gate');
    walker.teleport({yaw_deg:side>0?180:0});
    while (offset()<z-.12) {
      const previous=offset();
      walker.update(.04,move);
      assert.ok(offset()-previous>.02,'blocked descent');
    }
    close(foot.groundY,base,'return to promenade');
  }
  // The street photograph shows one unbroken fence with a single narrow gate. Every exit stair reaches
  // it behind the fence, the gate lets a visitor through, and the wall stops one anywhere else.
  {
    const go=(x,z,yaw,until,why)=>{
      walker.teleport({local_e:e+x,local_n:-south-z,yaw_deg:yaw});
      for (let step=0;step<1200 && !until();step++) { const a=foot.e,b=foot.n; walker.update(.04,move); assert.ok(Math.hypot(foot.e-a,foot.n-b)>.02,'blocked '+why+' at '+[foot.e-e,-south-foot.n]); }
      assert.ok(until(),why);
    };
    for (const sign of [-1,1]) go(sign*17.6-1.45*(sign>0?1:0),22.3,sign>0?270:90,()=>sign*(foot.e-e+1.45)<.05,'walk behind the fence');
    go(-1.45,22.3,180,()=>-south-foot.n>28.5,'street gate');
    for (const x of [-16,-9,-4,3,9,16]) {
      walker.teleport({local_e:e+x,local_n:-south-28,yaw_deg:0});
      for (let step=0;step<120;step++) walker.update(.04,move);
      assert.ok(-south-foot.n>24.4,'through the fence at '+x);
    }
  }
  // The existing avenue and both halves of the fork stay clear.
  const fork=JSON.parse(await readFile(new URL('traces/fairgrounds/1893/midway-fork.json',dataBase)));
  for (const {geometry} of fork) {
    const points=geometry.coordinates.filter(([x])=>Math.abs(x-e)<200);
    const [local_e,local_n]=points[0];
    walker.teleport({local_e,local_n});
    for (const [targetE,targetN] of points.slice(1)) {
      walker.teleport({yaw_deg:Math.atan2(targetE-foot.e,targetN-foot.n)*180/Math.PI});
      const gap=()=>Math.hypot(targetE-foot.e,targetN-foot.n);
      while (gap()>.15) {
        const old=gap();
        walker.update(.045,move);
        assert.ok(old-gap()>.01,'blocked fork at '+[foot.e,foot.n]);
      }
    }
  }
  // The same coordinate belongs to two levels at Woodlawn. Walk through
  // all three bays below, then come back across the street overhead.
  const root=city.group.getObjectByName('context:fair:woodlawn-viaduct-1893');
  assert.ok(root && city.fairRecord('woodlawn_viaduct_1893'));
  const de=-.02975, dn=Math.sqrt(1-de*de);
  const viaduct=(t,z=0)=>[3371.22+t*de+z*dn,-11108.85+t*dn-z*de];
  const walk=(route,upper)=>{
    const [local_e,local_n]=route[0];
    walker.teleport({local_e,local_n});
    let high=-Infinity;
    for (const [e,n] of route.slice(1)) {
      walker.teleport({yaw_deg:Math.atan2(e-foot.e,n-foot.n)*180/Math.PI});
      const gap=()=>Math.hypot(e-foot.e,n-foot.n);
      while (gap()>.13) {
        const old=gap(), h=foot.groundY;
        walker.update(.04,move);
        assert.ok(old-gap()>.018 && Math.abs(h-foot.groundY)<.135,
          'Woodlawn blocked at '+[foot.e,foot.n,h]);
        high=Math.max(high,foot.groundY);
      }
    }
    close(high,base+(upper?5.88:0),'visiting '+(upper?'street':'Midway'));
  };
  for (const t of [-8,0,8]) {
    walk([viaduct(t,-8.5),viaduct(t,8.5),viaduct(t,-8.5)],false);
    // T-4562: the generic highest deck and the crowd's pavement diverge here.
    close(deckGroundHeight(terrain,city.decks,...viaduct(t)),base+5.88,'street over the crowd');
    for (const dir of [-1,1]) for (let i=-34;i<=34;i++) {
      const [e,n]=viaduct(t,dir*i*.25);
      const paving=fairFooting(city,e,n);
      close(figureGroundHeight(terrain,city.decks,e,n,0,paving),paving??field.sample(e,n),'crowd under Woodlawn');
      close(figureGroundHeight(terrain,city.decks,e,n),field.sample(e,n),'before paving loads');
    }
  }
  walk([viaduct(-89),viaduct(97),viaduct(-89),viaduct(0)],true);
  close(foot.groundY,base+5.88,'roadway grade');
  walker.teleport({yaw_deg:90});
  for (let i=0;i<60;i++) walker.update(.05,move);
  assert.ok(foot.e>3374 && foot.e<3375 && foot.groundY>base+5.8,'upper guard');
  // The aerial stop must contain the entire sweep at both extreme aspect
  // ratios supported by the renderer, including the two tower flags.
  walker.teleport(overview);
  assert.ok(foot.flying);
  const foreground=city.group.children.filter(mesh=>!mesh.name.startsWith('context:fair:ferris-'));
  for (const [x,h] of [[0,axle+rim],[-rim,axle],[rim,axle],[0,axle],[0,axle-rim]]) {
    const v=new THREE.Vector3(e+x,base+h,south).sub(camera.position);
    const ray=new THREE.Raycaster(camera.position,v.clone().normalize(),.1,v.length()-.2);
    const blocker=ray.intersectObjects(foreground,false)[0];
    assert.ok(!blocker,'view obstructed at '+[x,h]+' by '+blocker?.object.name);
  }
  for (const [aspect,fov] of [[16/9,55],[.44,94]]) {
    camera.aspect=aspect;
    camera.fov=fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    for (let i=0;i<72;i++) for (const sign of [-1,1]) {
      const slope=i*Math.PI/36;
      const v=new THREE.Vector3(e+Math.sin(slope)*rim,base+axle+Math.cos(slope)*rim,south+sign*4.92);
      v.project(camera);
      assert.ok(Math.abs(v.x)<.96 && Math.abs(v.y)<.96 && v.z<1,'clipped rim '+v.toArray());
    }
  }
  // All six north doors and their opposite exits. At a stop there is
  // a continuous floor and an open passage to the car, and while riding
  // there is an upright view over the sill through the window openings.
  const ride=station.userData.ferris;
  const cabin=cars.getObjectByName('context:fair:ferris-wheel-1893:cabin');
  assert.equal(ride.platforms.length,6);
  assert.equal(ride.duration,1500);
  const leavesBefore=station.geometry.attributes.position.array.slice();
  const hits=(x,y,z,direction,range)=>{
    station.updateMatrixWorld();
    cars.updateMatrixWorld();
    return new THREE.Raycaster(new THREE.Vector3(x,y,z),new THREE.Vector3(...direction),0,range)
      .intersectObjects([station,cabin],false);
  };
  for (const [i,landing] of ride.platforms.entries()) {
    city.updateRide(20+i*3,40,false);
    const initial=wheel.rotation.z;
    ride.dock(0);
    close(wheel.rotation.z,initial,'begin docking');
    ride.dock(.5);
    const pending=wheel.rotation.z;
    city.updateRide(300,40,false);
    close(wheel.rotation.z,pending,'held');
    ride.dock(1);
    for (const sign of [-1,1]) {
      const floor=ride.ride(i,sign<0?0:1500,sign<0?'north':'south');
      close(floor.e,landing.e,'aligned gate');
      close(floor.y,landing.y,'sill');
      close(floor.n,-south,'car axis');
      assert.equal(cars.count,35);
      assert.equal(cabin.visible,true);
      for(const h of [.47,1.62]){
        assert.equal(hits(floor.e,floor.y+h,south+sign*6.45,[0,0,-sign],6).length,0,'clear gate');
      }
      for(const z of [4.24,4.65,5.06]){
        const floorHits=hits(floor.e,floor.y+.2,south+sign*z,[0,-1,0],.21);
        assert.ok(floorHits.length,'sill board');
        close(floorHits[0].point.y,floor.y,'sill board height',.005);
      }
      if(sign>0) continue;
      const top=ride.ride(i,ride.topTime(i));
      close(top.y,base+axle+rim-height,'high point',.002);
      assert.ok(hits(top.e,top.y+.4,south,[0,0,-1],4.3).length,'north door closed');
      for(const side of [-1,1]){
        assert.equal(hits(top.e,top.y+1.55,south,[0,0,side],4.3).length,0,'end light');
        assert.equal(hits(top.e,top.y+1.55,south,[side,0,0],2.08).length,0,'side light');
      }
      for(let second=0;second<1500;second+=17) {
        const floor=ride.ride(i,second);
        close(Math.hypot(floor.e-e,floor.y+height-base-axle),rim,'car pivot');
        close(floor.y,cars.position.y+cabin.position.y-height,'floor follows car');
      }
    }
    ride.release();
    assert.equal(cars.count,36);
    assert.equal(cabin.visible,false);
    const released=wheel.rotation.z;
    city.updateRide(2,40,false);
    assert.notEqual(wheel.rotation.z,released);
  }
  const restored=station.geometry.attributes.position.array;
  for(let i=0;i<restored.length;i++) close(restored[i],leavesBefore[i],'closed gate',.00001);
  console.log('1893 '+detail+': 36 upright cars, six loading stops, twelve stair returns, two-level Woodlawn crossing and full wheel in view');
}
