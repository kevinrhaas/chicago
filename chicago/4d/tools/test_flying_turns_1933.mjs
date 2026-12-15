#!/usr/bin/env node
// Sanborn sheet 3. Verify Flying Turns from the drive to the lake.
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
const rides=['flying_turns_entrance','edwards_rancho','fishers_restaurant']
  .map(id=>sites.find(r=>r.id===id));
const [ride]=rides;
const [,,c,d]=ride.parts[0].pts;
const dx=c[0]-d[0],dy=c[1]-d[1],w=Math.hypot(dx,dy);
const xy=(x,z)=>[d[0]+(x*dx-z*dy)/w,d[1]+(x*dy+z*dx)/w];
const grade=r=>Math.max(...r.parts.flatMap(p=>p.pts.map(q=>field.sample(...q))));
const ground=grade(ride);
for(const tier of ['full','light']) {
  const flags=[];
  const {pieces,footprints,decks}=await createFairDistricts([{year:'1933',buildings:rides}],
    field.sample,null,tier,{fly(...args){flags.push(args)}});
  assert.equal(flags.length,2);
  assert.deepEqual(footprints.map(f=>f.pts),rides.flatMap(r=>r.parts.map(p=>p.pts)));
  assert(footprints[0].walls.length>10 && !footprints[1].walls);
  for(const {piece} of pieces)assert(piece.geometry.attributes.position.array.every(Number.isFinite));
  function below([e,n],y=20,id=ride.id) {
    const ray=new THREE.Raycaster(new THREE.Vector3(e,ground+y,-n),new THREE.Vector3(0,-1,0));
    const [hit]=ray.intersectObjects(pieces.map(p=>p.piece),false);
    assert.ok(hit,'missing surface at '+[e,n]);
    assert.equal(pieces.find(p=>p.piece===hit.object).pick(hit.faceIndex).id,id);
    return hit.point.y-ground;
  }
  const h=(x,z,y)=>below(xy(x,z),y);
  // Stack the upper and lower channels at all three mapped crossings.
  for(const [x,z,ceiling] of [[12.3,18.6,6],[12.3,29.6,5],[12,42.4,4.8]]) {
    const upper=h(x,z),lower=h(x,z,ceiling);
    assert(upper>6 && lower>3 && upper-lower>2.8,'stacked channels');
  }
  assert(h(21,28)>10 && h(21,28)<10.8,'lift crest');
  assert(h(17.5,66.6)-h(17.5,65.4)>.2,'banked floor on lakeside turn');
  assert(Math.abs(h(18.75,52,2)-.69)<.01,'boarding platform');
  assert(h(16.5,52,2)<.39 && h(21,52,2)<.6,'boarding legs');
  assert(h(1.99,24,4)>2.5 && h(3.65,24,3.2)>2.5,'return and raised walk');
  for(const r of rides.slice(1)) {
    const [a,,b]=r.parts[0].pts,mid=a.map((v,i)=>(v+b[i])/2);
    const roof=below(mid,20,r.id)+ground-grade(r);
    assert(roof>(r.id==='edwards_rancho'?6:3.5));
  }
  const walker=createWalker({camera:new THREE.PerspectiveCamera(),terrain,decks,spawn:scene.spawn});
  walker.setContextFootprints(()=>footprints);
  const {state}=walker;
  const move={forward:1,strafe:0,yawDelta:0,pitchDelta:0,flying:false,clearLook(){}};
  for(const x of [w/2-2.84,w/2+2.84]) {
    const [e,n]=xy(x,-2);
    walker.teleport({local_e:e,local_n:n,yaw_deg:Math.atan2(-dy,dx)*180/Math.PI});
    function depth() {return ((state.n-d[1])*dx-(state.e-d[0])*dy)/w;}
    for(let j=0;j<150;j++)walker.update(.025,move);
    assert(depth()>6 && depth()<6.77,'walk through ticket lane to rear rail '+depth());
    move.forward=-1;
    for(let j=0;j<150;j++)walker.update(.025,move);
    assert(depth()<-1,'exit back to Midway');
    move.forward=1;
  }
  console.log('Flying Turns',tier,'two entrances, banked course, station, return and two neighboring concessions');
}
