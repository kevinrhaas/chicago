#!/usr/bin/env node
// Lindy Loop and Bozo. Check the entrances, two flags, separate picks and
// access along both sides of the rides in the full and light 1933 walk.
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
const routes=data('traces/fairgrounds/1933/lagoon-walks').features;
const sites=data('context/1933').fair_districts.flatMap(d=>d.buildings);
const rides=['lindy_loop_1933','bozo_1933'].map(id=>sites.find(r=>r.id===id));
const mix=(a,b,t=.5)=>a.map((v,i)=>v+t*(b[i]-v));
const keys=['midway_games','midway_funhouse','flying_turns_entrance','edwards_rancho','midway_washrooms'];
const adjacent=sites.filter(r=>keys.includes(r.id)).flatMap(r=>r.parts.map(p=>({pts:p.pts,id:r.id})));
for(const tier of ['full','light']) {
  const flags=[];
  const {footprints,decks,pieces}=await createFairDistricts([{year:'1933',buildings:rides}],
    field.sample,null,tier,{fly(...args){flags.push(args)}});
  assert.equal(flags.length,2);
  assert(flags.every(f=>f[5].sheet===1));
  assert.deepEqual(footprints.map(f=>f.pts),rides.flatMap(r=>r.parts.map(p=>p.pts)));
  for(const d of decks) d.noFall=true;
  const camera=new THREE.PerspectiveCamera(50,1,.05,145);
  const walker=createWalker({camera,terrain,decks,spawn:scene.spawn});
  const walls=[...footprints,...adjacent];
  walker.setContextFootprints(()=>walls);
  const move={forward:1,strafe:0,yawDelta:0,pitchDelta:0,flying:false,clearLook(){}};
  const {state}=walker;
  const dist=p=>Math.hypot(state.e-p[0],state.n-p[1]);
  function walk(a,b) {
    walker.teleport({local_e:a[0],local_n:a[1],yaw_deg:Math.atan2(b[0]-a[0],b[1]-a[1])*180/Math.PI});
    for(let j=0;j<1000 && dist(b)>.104;j++) walker.update(.025,move);
    assert(dist(b)<.104,'obstructed route to '+b);
  }
  for(const name of ['Flying Turns and Lindy Loop bypass','Ride arcade to the fort']) {
    const {line}=routes.find(r=>r.name===name);
    line.slice(1).forEach((p,i)=>walk(line[i],p));
  }
  for(const ride of rides) {
    const entry=ride.parts[1];
    const [a,b,c,d]=entry.pts;
    const foot=mix(a,b), head=mix(d,c), lo=mix(foot,head,-.15),hi=mix(foot,head,.81);
    const ground=field.sample(...foot);
    walk(lo,hi);
    assert(Math.abs(state.groundY-(ground+entry.height_m))<.01);
    for(let j=0;j<30;j++) walker.update(.025,move);
    assert(dist(head)>.25 && dist(head)<.49,'stop at rail '+ride.id);
    walk([state.e,state.n],lo);
    assert(Math.abs(state.groundY-ground)<.01);
  }
  for(const {id,pts,y} of decks) {
    const [e,n]=mix(pts[0],pts[2]);
    const ray=new THREE.Raycaster(new THREE.Vector3(e,y+.07,-n),new THREE.Vector3(0,-1,0));
    const [hit]=ray.intersectObjects(pieces.map(p=>p.piece),false);
    assert(hit && Math.abs(hit.point.y-y)<.002,id+' drawn surface');
    assert(Math.abs(walker.surfaceAt(e,n)-y)<.002,id+' walking surface');
    assert.equal(pieces.find(p=>p.piece===hit.object).pick(hit.faceIndex).id,id.split(':')[0]);
  }
  console.log('Midway rides',tier,'both approaches and through routes clear');
}
