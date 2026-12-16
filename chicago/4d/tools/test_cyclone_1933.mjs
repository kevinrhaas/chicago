#!/usr/bin/env node
// Check the complete Cyclone circuit, station access and trestle clearances.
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
const {createWalker}=await import(new URL('renderers/web/js/walker.js',root));
const data=f=>JSON.parse(fs.readFileSync(new URL('data/'+f+'.json',root)));
const scene=data('scenes/1933'),field=await loadHeightfield(scene.terrain_epoch);
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,
  isWater:(e,n)=>!field.contains(e,n)||field.sample(e,n)<=field.meta.water_surface_m};
const {fairTransit1933}=await import('../renderers/web/js/fair-transit-1933.js');
const {addCyclone1933}=await import('../renderers/web/js/cyclone-1933.js');
const context=data('context/1933');
const walks=data('traces/fairgrounds/1933/lagoon-walks').features;
const photos=data('traces/fairgrounds/1933/photos');
const buildings=context.fair_districts.flatMap(d=>d.buildings).flatMap(b=>b.parts);
const local=([e,n])=>new THREE.Vector2(e,n);
const edges=walks.filter(w=>w.line).flatMap(w=>w.line.slice(1).map((p,i)=>{
  const a=local(w.line[i]),b=local(p);
  return {a,b,w,bounds:new THREE.Box2().setFromPoints([a,b]).expandByScalar(w.width_m/2+1)};
}));
const gap=(p,{a,b,w})=>{
  const v=b.clone().sub(a);
  const u=THREE.MathUtils.clamp(p.clone().sub(a).dot(v)/v.lengthSq(),0,1);
  return p.distanceTo(v.multiplyScalar(u).add(a))-w.width_m/2;
};
const reference=[];
for(const tier of ['full','light']){
  const result={pieces:[],services:[],footprints:[]};
  const [site]=addCyclone1933(result,field.sample,null,tier);
  const {footprints}=result;
  const [{piece,pick}]=result.pieces;
  const [{service,meshes:[train,links],record}]=result.services;
  assert.equal(site,record);
  assert.equal(pick(),record);
  assert.equal(train.count,5);
  assert.equal(links.count,4);
  piece.updateMatrixWorld();
  const box=new THREE.Box3().setFromObject(piece);
  const bounds=new THREE.Box2(local([box.min.x,-box.max.z]),local([box.max.x,-box.min.z]));
  const near=edges.filter(edge=>edge.bounds.intersectsBox(bounds));
  for(const {pts} of buildings)assert(!new THREE.Box2().setFromPoints(pts.map(local)).intersectsBox(bounds),'district conflict');
  for(const {spot} of photos)if(spot?.frame==='scene')assert(!bounds.containsPoint(local([spot.u,spot.v])),'photo conflict');
  let margin=Infinity;
  for(const {pts} of footprints)for(const point of pts){
    assert(!terrain.isWater(...point),'pier on water');
    for(const edge of near)margin=Math.min(margin,gap(local(point),edge));
  }

  assert(margin>.25,'piers and low track clear all public walks');
  const [gate]=service.stops,[car]=service.cars();
  const line=fairTransit1933([service],()=>false);
  const walker=createWalker({camera:new THREE.PerspectiveCamera(),terrain,decks:result.decks,spawn:scene.spawn});
  walker.setContextFootprints(()=>footprints);
  walker.teleport({local_e:gate.e,local_n:gate.n,yaw_deg:line.places[0].yaw_deg});
  assert(Math.hypot(walker.state.e-gate.e,walker.state.n-gate.n)<.01);
  const move={forward:1,strafe:0,yawDelta:0,pitchDelta:0,flying:false,clearLook(){}};
  const startFloor=walker.surfaceAt(gate.e,gate.n);
  for(const rise of [.1813,.3627,.544]){
    for(let i=0;i<25 && walker.state.groundY<startFloor+rise-.01;i++)walker.update(.025,move);
    assert(Math.abs(walker.state.groundY-startFloor-rise)<.01,'walk up onto the loading platform');
  }
  move.forward=-1;
  for(let i=0;i<32;i++)walker.update(.025,move);
  assert(Math.abs(walker.state.groundY-startFloor)<.01,'walk down to the Midway');
  const [offer]=line.boardable(gate.e,gate.n,4);
  const start=line.prepare(offer);
  assert(start.seated && !start.transfer);
  service.update(32);
  assert.equal(car.stop,gate);
  line.hold(car.id,false);
  service.update(12);
  // Index triangles for direct head clearance tests through stacked turns.
  const pos=piece.geometry.attributes.position, bins=new Map();
  assert(pos.array.every(Number.isFinite));
  const index=(x,z)=>Math.floor(x)*10000+Math.floor(z);
  for(let i=0;i<pos.count;i+=3){
    const [a,b,c]=[0,1,2].map(j=>new THREE.Vector3().fromBufferAttribute(pos,i+j).applyMatrix4(piece.matrixWorld));
    const tri=new THREE.Triangle(a,b,c);
    const {min,max}=new THREE.Box3().setFromPoints([a,b,c]).expandByScalar(.34);
    for(let x=Math.floor(min.x);x<=max.x;x++)for(let z=Math.floor(min.z);z<=max.z;z++){
      const key=index(x,z);
      if(!bins.has(key))bins.set(key,[]);
      bins.get(key).push(tri);
    }
  }
  const frame=new THREE.Matrix4(),v=new THREE.Vector3(),q=v.clone();
  let sideGap=Infinity;
  let peak=0,ms=0,bank=0,climb=0,fall=0,minEye=Infinity,i;
  for(i=0;i<2400;i++){
    const {e,n,y,heading}=car;
    service.update(.05);
    const pose=line.seat(car.id);
    assert(Math.hypot(pose.e-e,pose.n-n,pose.y-y)<.95,'continuous car position');
    assert(Math.abs((pose.heading-heading+540)%360-180)<12,'continuous heading');
    assert(pose.nextStop===gate);
    train.getMatrixAt(2,frame);
    v.set(-.27,.35,-.43).applyMatrix4(frame);
    assert(v.distanceTo(q.set(pose.e,pose.y,-pose.n))<.001);
    if(tier==='full')reference.push(v.clone());
    else assert(reference[i].distanceTo(v)<.001);
    v.y+=1.2;
    for(const tri of bins.get(index(v.x,v.z))??[])minEye=Math.min(minEye,v.distanceTo(tri.closestPointToPoint(v,q)));
    for(const x of [-.68,.68])for(const y of [.41,.78])for(const z of [-.93,0,.93]){
      v.set(x,y,z).applyMatrix4(frame);
      for(const tri of bins.get(index(v.x,v.z))??[]){
        const d=v.distanceTo(tri.closestPointToPoint(v,q));
        sideGap=Math.min(sideGap,d);
      }
    }
    for(let j=0;j<5;j++){
      train.getMatrixAt(j,frame);
      assert(train.boundingSphere.containsPoint(v.setFromMatrixPosition(frame)));
    }
    peak=Math.max(peak,pose.y-start.y);
    ms=Math.max(ms,pose.speed);
    bank=Math.max(bank,Math.abs(pose.roll));
    climb=Math.max(climb,pose.pitch);
    fall=Math.min(fall,pose.pitch);
    if(pose.stop)break;
  }
  assert(sideGap>.10,'body clears both platform and posts');

  assert(i<2400 && i>700 && ms>10 && peak>17.5 && bank>15 && climb>22 && fall<-30);
  assert(minEye>.32);
  assert(car.stop===gate && car.e===start.e && car.n===start.n && car.speed===0);
  line.release(car.id);
  service.update(20);
  const [waiting]=line.boardable(gate.e,gate.n,4);
  assert(waiting.waiting && !car.stop);
  assert.equal(line.prepare(waiting).stop,gate);
  line.release(car.id);
  console.log(tier,'Cyclone, 5 cars,',((i+1)*.05).toFixed(2),'s running,',peak.toFixed(2),
    'm rise, public walks clear by',margin.toFixed(2),'m, tested both stair directions');
}
