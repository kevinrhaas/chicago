#!/usr/bin/env node
// Check the operating train against the rendered trough, public entrance and passenger eye.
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
const {createFairDistricts}=await import(new URL('renderers/web/js/fair-districts.js',root));
const {createWalker}=await import(new URL('renderers/web/js/walker.js',root));
const data=f=>JSON.parse(fs.readFileSync(new URL('data/'+f+'.json',root)));
const scene=data('scenes/1933'),field=await loadHeightfield(scene.terrain_epoch);
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,
  isWater:(e,n)=>!field.contains(e,n)||field.sample(e,n)<=field.meta.water_surface_m};
const sites=data('context/1933').fair_districts.flatMap(d=>d.buildings);
const ride=sites.find(b=>b.id==='flying_turns_entrance');
const {fairTransit1933}=await import('../renderers/web/js/fair-transit-1933.js');
const ref=[];
for(const tier of ['full','light']){
  const {pieces,services,footprints,decks}=await createFairDistricts([{year:'1933',buildings:[ride]}],
    field.sample,null,tier);
  const [{service,meshes:[train,couplings],record}]=services;
  assert.equal(record.id,ride.id);
  assert.equal(train.count,5);
  assert.equal(couplings.count,4);
  assert(train.geometry.attributes.position.array.every(Number.isFinite));
  const line=fairTransit1933([service],()=>false);
  const [gate]=service.stops, [car]=service.cars();
  assert.equal(car.stop,gate);
  assert.equal(line.places[0].label,gate.name);
  const walker=createWalker({camera:new THREE.PerspectiveCamera(),terrain,decks,spawn:scene.spawn});
  walker.setContextFootprints(()=>footprints);
  walker.teleport({local_e:gate.e,local_n:gate.n,yaw_deg:line.places[0].yaw_deg});
  assert(Math.hypot(walker.state.e-gate.e,walker.state.n-gate.n)<.01);
  assert(!terrain.isWater(gate.e,gate.n));
  const [offer]=line.boardable(gate.e,gate.n,4);
  assert(!offer.waiting);
  const start=line.prepare(offer);
  assert(start.transfer && start.seated);
  service.update(20);
  assert.equal(car.stop,gate,'hold while boarding');
  line.hold(start.id,false);
  service.update(12);
  let peak=0, maxS=0, ascent=0, descent=0, left=0, right=0;
  const position=new THREE.Vector3(), v=position.clone(), end=position.clone();
  const matrix=new THREE.Matrix4(), hitch=matrix.clone();
  const ray=new THREE.Raycaster();
  const skin=pieces.map(p=>p.piece);
  let i=0;
  const dt=.05;
  for(;i<2000;i++){
    const {e,n,y,heading,pitch,roll}=car;
    service.update(dt);
    const pose=line.seat(start.id);
    for(const k of ['e','n','y','speed','pitch','roll','heading'])assert(Number.isFinite(pose[k]),k);
    assert(Math.hypot(pose.e-e,pose.n-n,pose.y-y)<.57,'continuous rider position');
    assert(Math.abs(pose.roll-roll)<4 && Math.abs(pose.pitch-pitch)<4,'no snap on transitions');
    assert(Math.abs((pose.heading-heading+540)%360-180)<9,'continuous yaw');
    assert(pose.speed>=0 && pose.nextStop===gate);
    train.getMatrixAt(2,matrix);
    v.set(0,.22,-.43).applyMatrix4(matrix);
    assert(v.distanceTo(position.set(pose.e,pose.y,-pose.n))<.001,'seat fixed to middle car');
    if(i%10===0){
      if(tier==='full')ref.push(v.clone());
      else assert(v.distanceTo(ref[i/10])<.001,'detail-independent train motion');
      // Measure every half second through all lower crossings, the shed
      // and the lift. The eyes must clear both track and timber trusses.
      position.y+=1.2;
      ray.set(position,v.set(0,-1,0));
      const [hit]=ray.intersectObjects(skin,false);
      assert(hit && hit.distance>1.30 && hit.distance<1.52,'ride over trough bed at '+dt*i);
      ray.set(position,v.set(0,1,0));
      const [lid]=ray.intersectObjects(skin,false);
      assert(!lid||lid.distance>.35,'head clearance at '+dt*i);
      for(let j=0;j<train.count;j++){
        train.getMatrixAt(j,matrix);
        const p=v.set(0,0,0).applyMatrix4(matrix);
        assert(train.boundingSphere.containsPoint(p),'car in culling bounds');
        if(j){
          couplings.getMatrixAt(j-1,hitch);
          assert(end.distanceTo(v.set(0,0,.5).applyMatrix4(hitch))<.001,'coupling rear');
          end.set(0,.23,-.84).applyMatrix4(matrix);
          assert(end.distanceTo(v.set(0,0,-.5).applyMatrix4(hitch))<.001,'coupling nose');
        }
        end.set(0,.23,.84).applyMatrix4(matrix);
      }
    }
    peak=Math.max(peak,pose.y-start.y);
    ascent=Math.max(ascent,pose.pitch);
    descent=Math.min(descent,pose.pitch);
    left=Math.min(left,pose.roll);
    right=Math.max(right,pose.roll);
    maxS=Math.max(maxS,pose.speed);
    if(pose.stop)break;
  }
  assert(i<2000 && i*dt>55 && peak>10);
  assert(ascent>35 && descent<-14 && left<-11 && right>11);
  assert(maxS>8 && maxS<10 && car.speed===0);
  assert(car.stop===gate && car.e===start.e && car.n===start.n && car.y===start.y);
  line.release(start.id);
  assert.equal(line.seat(start.id),null);
  service.update(29);
  const [wait]=line.boardable(gate.e,gate.n,4);
  assert(wait.waiting && !car.stop);
  assert.equal(line.prepare(wait).stop,gate,'wait for a full return');
  line.release(start.id);
  console.log(tier,'Flying Turns, 5 sleds,',((i+1)*dt).toFixed(2),'s running,',peak.toFixed(2),'m rise, both banks and exit');
}
