#!/usr/bin/env node
// Check the passenger frame on the actual moving cars and a round trip
// through the same station provider used in the walk.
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
const rides=['lindy_loop_1933','bozo_1933'].map(id=>sites.find(r=>r.id===id));
const {fairTransit1933}=await import('../renderers/web/js/fair-transit-1933.js');
const ground=field.sample;
const near=(x,y,tolerance=.001)=>assert(Math.abs(x-y)<tolerance,x+' vs '+y);
const matrix=new THREE.Matrix4();
const angleDiff=(x,y)=>((x-y+540)%360+360)%360-180;

for(const tier of ['full','light']) {
  const {services,footprints,decks}=await createFairDistricts([{year:'1933',buildings:rides}],ground,null,tier);
  assert.equal(services.length,2);
  const walker=createWalker({camera:new THREE.PerspectiveCamera(),terrain,decks,spawn:scene.spawn});
  walker.setContextFootprints(()=>footprints);
  let quiet=true;
  const transit=fairTransit1933(services.map(s=>s.service),()=>quiet);
  assert.equal(transit.places.length,2);
  for(const {service,record,meshes} of services) {
    const lindy=record.id==='lindy_loop_1933';
    const [coach,,gate]=meshes;
    assert.equal(meshes.length,3);
    assert.equal(coach.count,lindy?10:14);
    for(const mesh of meshes) {
      const a=mesh.geometry.attributes;
      assert.equal(a.position.count,a._confidence.count);
      assert.equal(a.position.count,a.aFairFinish.count);
      assert.ok(a.position.array.every(Number.isFinite));
      assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
      assert(mesh.boundingSphere.radius>=8);
    }
    assert(coach.geometry.attributes.aFairFinish.array.some((v,i)=>i%2===0 && (v>>4)===7),'hood lamps');
    const [stop]=service.stops, start=service.cars()[0];
    assert.equal(start.stop,stop);
    walker.teleport({local_e:stop.e,local_n:stop.n,yaw_deg:0});
    near(walker.state.e,stop.e); near(walker.state.n,stop.n);
    near(walker.surfaceAt(stop.e,stop.n),stop.y);
    const [offer]=transit.boardable(stop.e,stop.n,1);
    assert(!offer.waiting&&offer.hit);
    const open=gate.instanceMatrix.array.slice();
    transit.update(1); // Reduced motion on foot.
    const parked=coach.instanceMatrix.array.slice();
    const ticket=transit.prepare(offer);
    assert.equal(ticket.id,start.id);
    assert(!ticket.transfer);
    for(let i=0;i<15;i++)transit.update(1);
    assert.deepEqual(coach.instanceMatrix.array,parked,'hold through entry');
    assert.equal(transit.seat(ticket.id).stop,stop);
    transit.hold(ticket.id,false);
    let left=false, angle=0,low=Infinity,high=-Infinity,peakPitch=0,last=ticket.heading;
    for(let i=0;i<1200;i++) {
      transit.update(.05);
      const seat=transit.seat(ticket.id);
      coach.getMatrixAt(0,matrix);
      const seatPoint=new THREE.Vector3(-.465,0,.32).applyMatrix4(matrix);
      near(seat.e,seatPoint.x); near(seat.n,-seatPoint.z); near(seat.y,seatPoint.y);
      const tangent=new THREE.Vector3(1,0,0).transformDirection(matrix);
      near(angleDiff(seat.travel,Math.atan2(tangent.x,-tangent.z)*180/Math.PI),0);
      near(angleDiff(seat.heading,seat.travel),47);
      const tilt=Math.hypot(seat.pitch,seat.roll);
      near(tilt,Math.abs(Math.asin(tangent.y))*180/Math.PI);
      peakPitch=Math.max(peakPitch,tilt);
      angle+=angleDiff(seat.heading,last);
      last=seat.heading;
      low=Math.min(low,seat.y); high=Math.max(high,seat.y);
      if(seat.speed>0) {
        left=true;
        assert(!seat.stop);
        assert.notDeepEqual(gate.instanceMatrix.array,open);
        assert(transit.boardable(stop.e,stop.n,1)[0].waiting);
        assert(seat.speed<5.6);
      }
      if(left&&seat.stop)break;
    }
    assert.equal(transit.seat(ticket.id).stop,stop);
    near(angle,lindy?-1080:-720,.01);
    near(high-low,lindy?0:1.85,.02);
    if(lindy)near(peakPitch,0);
    else assert(peakPitch>9&&peakPitch<10);
    assert.deepEqual(coach.instanceMatrix.array,parked,'same coach returns');
    assert.deepEqual(gate.instanceMatrix.array,open,'gate reopened');
    transit.release(ticket.id);
    assert.equal(transit.seat(ticket.id),null);
    // Drop a long frame, then request the next run while the train moves.
    service.update(20);
    const [later]=transit.boardable(stop.e,stop.n,1);
    assert(later.waiting);
    assert.equal(transit.prepare(later).stop,stop);
    transit.release(ticket.id);
    console.log(tier,record.label,Math.round(-angle/360),'laps, landing',stop.e.toFixed(2),stop.n.toFixed(2));
  }
}
