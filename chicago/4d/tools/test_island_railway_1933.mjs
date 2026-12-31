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
const {fairTransit1933}=await import('../renderers/web/js/fair-transit-1933.js');
const {pavingData}=await import('../renderers/web/js/paving-data.js');
const doc=data('context/1933');
const site=doc.fair_districts.flatMap(d=>d.buildings).find(r=>r.id==='enchanted_island');
const paths=[];
for(const walk of doc.fair_walks) {
  const {coords,indices}=pavingData(walk);
  const points=[];
  for(let i=0;i<coords.length;i+=2)points.push(new THREE.Vector3(coords[i]/100,0,-coords[i+1]/100));
  for(let i=0;i<indices.length;i+=3) {
    const tri=new THREE.Triangle(...indices.slice(i,i+3).map(j=>points[j]));
    if(tri.intersectsBox(new THREE.Box3(new THREE.Vector3(2345,-1,3262),new THREE.Vector3(2375,1,3292))))paths.push(tri);
  }
}
assert(paths.length);
const near=(x,y,tol=.001)=>assert(Math.abs(x-y)<tol,x+' vs '+y);
for(const tier of ['full','light']) {
  const {services,footprints,decks,pieces}=await createFairDistricts([{year:'1933',buildings:[site]}],field.sample,null,tier);
  assert.equal(services.length,1);
  for(const {piece} of pieces)assert.ok(piece.geometry.attributes.position.array.every(Number.isFinite));
  const [{service,meshes}]=services;
  const [engine,coaches,rims]=meshes;
  assert.equal(engine.count,1);
  assert.equal(coaches.count,3);
  assert.equal(rims.count,8);
  for(const mesh of meshes) {
    for(const a of Object.values(mesh.geometry.attributes))assert(a.array.every(Number.isFinite));
    const attrs=mesh.geometry.attributes;
    assert.equal(attrs.position.count,attrs.aFairFinish.count);
    assert.equal(attrs.position.count,attrs._confidence.count);
    // T-4592: the train is painted steel on timber, never the wallboard default.
    const layers=new Set();
    for(let i=0;i<attrs.aFairFinish.count;i++)layers.add(attrs.aFairFinish.array[2*i]&15);
    for(const layer of layers)assert([3,7].includes(layer),mesh.name+' carries finish '+layer);
  }
  // The oval's bed is stone ballast under timber sleepers and steel rails.
  const bed={4:0,3:0,7:0};
  for(const {piece} of pieces) {
    const {position:xyz,aFairFinish:f}=piece.geometry.attributes;
    if(!f)continue;
    for(let i=0;i<xyz.count;i+=3) {
      if(Math.hypot(xyz.getX(i)-2360,xyz.getZ(i)-3277)>13)continue;
      const layer=f.array[2*i]&15;
      if(layer in bed)bed[layer]++;
    }
  }
  assert(bed[4]>=2*(tier==='light'?96:144),'ballast '+bed[4]);
  assert(bed[3]>=8*(tier==='light'?96:144),'sleepers '+bed[3]);
  assert(bed[7]>=10*(tier==='light'?96:144),'rails '+bed[7]);
  const walker=createWalker({camera:new THREE.PerspectiveCamera(),terrain,decks,spawn:scene.spawn});
  walker.setContextFootprints(()=>footprints);
  const [stop]=service.stops;
  walker.teleport({local_e:stop.e,local_n:stop.n,yaw_deg:0});
  near(walker.state.e,stop.e); near(walker.state.n,stop.n);
  near(walker.surfaceAt(stop.e,stop.n),stop.y);
  const transit=fairTransit1933([service],()=>true);
  const [offer]=transit.boardable(stop.e,stop.n,1);
  assert(!offer.waiting&&offer.hit);
  const parked=coaches.instanceMatrix.array.slice();
  const ticket=transit.prepare(offer);
  assert.equal(ticket.id,'enchanted_train_1933');
  assert(!ticket.transfer);
  for(let i=0;i<15;i++)transit.update(1);
  assert.deepEqual(coaches.instanceMatrix.array,parked);
  transit.hold(ticket.id,false);
  const mat=new THREE.Matrix4(),p=new THREE.Vector3(),q=new THREE.Vector3();
  let distance=0,minGap=Infinity;
  for(let i=0;i<900;i++) {
    transit.update(.05);
    const car=transit.seat(ticket.id);
    coaches.getMatrixAt(1,mat);
    p.set(.236,.46,0).applyMatrix4(mat);
    near(car.e,p.x); near(car.n,-p.z); near(car.y,p.y);
    p.set(1,0,0).transformDirection(mat);
    near(car.heading,(450+Math.atan2(p.z,p.x)*180/Math.PI)%360);
    if(car.speed>0)assert(!car.stop);
    distance+=car.speed*.05;
    for(const mesh of meshes)assert(mesh.instanceMatrix.array.every(Number.isFinite));
    for(let j=0;j<8;j++) {
      rims.getMatrixAt(j,mat);
      p.setFromMatrixPosition(mat);
      near(p.y,field.sample(p.x,-p.z)+.115+.153);
      p.y=0;
      for(const path of paths)minGap=Math.min(minGap,path.closestPointToPoint(p,q).distanceTo(p));
    }
    if(distance>1&&car.stop)break;
  }
  assert(minGap>1);
  near(distance,20+12*Math.PI);
  assert.deepEqual(coaches.instanceMatrix.array,parked);
  assert.equal(transit.seat(ticket.id).stop,stop);
  transit.release(ticket.id);
  service.update(20);
  const [later]=transit.boardable(stop.e,stop.n,1);
  assert(later.waiting);
  assert.equal(transit.prepare(later).stop,stop);
  transit.release(ticket.id);
  console.log(tier,'Enchanted Island miniature railroad',distance.toFixed(2),'m lap,',minGap.toFixed(2),'m from paths');
}
