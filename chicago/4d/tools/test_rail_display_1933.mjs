#!/usr/bin/env node
/** Model picks and walking heights along the outdoor rail exhibition. */
import { pavingData } from '../renderers/web/js/paving-data.js';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const THREE=await import(root+'renderers/web/vendor/three-0.185.1/three.module.js');
import {register} from 'node:module';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const {createWalker}=await import(root+'renderers/web/js/walker.js');
const d=JSON.parse(fs.readFileSync(root+'data/context/1933.json'));
const {loadHeightfield}=await import(root+'tools/measure_anchors.mjs');
const scene=JSON.parse(fs.readFileSync(root+'data/scenes/1933.json'));
const f=await loadHeightfield(scene.terrain_epoch);
const {createFairDistricts}=await import(root+'renderers/web/js/fair-districts.js');
const rec=d.fair_districts.flatMap(b=>b.buildings).find(r=>r.id==='travel_rail_exhibit_1933');
assert.ok(rec);
const pose={u:2536.60,v:-5812.40,bearing:192.86,pitch:7.74,fov:33.93};
const camera=new THREE.PerspectiveCamera(pose.fov,1080/849,.1,5000);
const terrain={surfaceHeight:f.sample,walkHeight:f.sample,isWater:(e,n)=>!f.contains(e,n)||f.sample(e,n)<=f.meta.water_surface_m};
const datum=Math.max(...rec.parts.flatMap(b=>b.pts.map(([x,y])=>f.sample(x,y))));
const [e,n]=[pose.u,pose.v];

// At grazing angles the offset on paving can pull a hidden path up
// through the deck. Test the baked triangles in each platform's frame.
for (const [ix,part] of rec.parts.slice(0,2).entries()) {
 const [a,b,,corner]=part.pts, dx=b[0]-a[0], dn=b[1]-a[1], l=Math.hypot(dx,dn);
 const half=Math.hypot(corner[0]-a[0],corner[1]-a[1])/2;
 const inside=new THREE.Box3(new THREE.Vector3(.25,-.1,-half+.1),
                             new THREE.Vector3(l-.25,.1,half-.1));
 for (const walk of d.fair_walks) {
  const {finish}=walk;
  const {coords,indices}=pavingData(walk);
  const points=[];
  for (let i=0;i<coords.length;i+=2) {
   const e=coords[i]/100-(a[0]+corner[0])/2, n=coords[i+1]/100-(a[1]+corner[1])/2;
   points.push(new THREE.Vector3((e*dx+n*dn)/l,0,(n*dx-e*dn)/l));
  }
  for (let i=0;i<indices.length;i+=3) {
   const tri=new THREE.Triangle(points[indices[i]],points[indices[i+1]],points[indices[i+2]]);
   assert(!inside.intersectsTriangle(tri),finish+' under platform '+ix);
  }
 }
}

for(const tier of ['full','light']) {
 const pack=await createFairDistricts([{year:'1933',buildings:[rec]}],f.sample,null,tier);
 const {footprints,decks,pieces}=pack;
 assert.equal(footprints.length,6);
 // T-4603: the coach windows are clear panes in the fair's one glass mesh.
 assert.equal(pieces.length,2);
 assert.equal(pieces[1].piece.name,'context:fair:showroom-glass');
 assert.equal(decks.length,49);
 const {piece,pick}=pieces[0],v=piece.geometry.attributes.position;
 // T-4885. Probe the two different bell heights in NBY 2768, then
 // look across the rails at each exposed crank pin and the main rod.
 for (const [part,bellT,bellTop,driver,cross,radius] of [
   [2,1.43,4.432,6.44,4.34,.9906],[3,.401,1.78,5.24,3.83,.99]
 ]) {
   const [a,b,,c]=rec.parts[part].pts;
   const dir=new THREE.Vector3(b[0]-a[0],0,a[1]-b[1]).normalize();
   const across=new THREE.Vector3(dir.z,0,-dir.x);
   const world=(t,u,z)=>new THREE.Vector3((a[0]+c[0])/2,datum+z,-(a[1]+c[1])/2)
     .addScaledVector(dir,t).addScaledVector(across,u);
   const surface=(p,normal)=>{
     const hit=new THREE.Raycaster(p.clone().addScaledVector(normal,.035),normal.clone().negate(),0,.07)
       .intersectObject(piece,false)[0];
     assert(hit && hit.point.distanceTo(p)<.002,tier+' missing locomotive fitting '+part+' at '+p.toArray());
     assert.equal(pick(hit.faceIndex).id,rec.id);
   };
   surface(world(bellT,.03,bellTop),new THREE.Vector3(0,1,0));
   for(const s of [-1,1]){
     const t=driver+(s>0 ? .21 : -.29), z=.245+radius-(s>0 ? .29 : .21);
     const side=across.clone().multiplyScalar(s);
     surface(world(t,s*1.101,z+.04),side);
     surface(world((cross+t+2.12)/2,s*1.22,(1.04+z)/2),side);
   }
 }
 // T-4720. This small triangle fell between samples of the metre grid.
 const apronAt=(e,n)=>new THREE.Raycaster(new THREE.Vector3(e,datum+.3,-n),
   new THREE.Vector3(0,-1,0),0,.4).intersectObject(piece,false)[0];
 for(const p of [[2517.65,-5823.35],[2517.56,-5823.13],[2517.7,-5823.8]])
   assert.ok(!apronAt(...p),tier+' Burlington apron beyond the brick edge at '+p);
 for(const p of [[2525,-5825],[2522,-5833],[2523,-5834]])
   assert.ok(Math.abs(apronAt(...p)?.point.y-datum-.072)<.001,tier+' missing paving at '+p);
 // Level with the window lights, the eye goes through the near side of the
 // exhibited cars and reaches a seat, the far lining or daylight beyond.
 {
  const [a,b,,c]=rec.parts[2].pts, l=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const dx=(b[0]-a[0])/l,dn=(b[1]-a[1])/l, half=Math.hypot(c[0]-a[0],c[1]-a[1])/2;
  let through=0,shell=0;
  for (let t=60;t<150;t+=.31) {
   const from=new THREE.Vector3(a[0]+t*dx+6*dn,datum+2.6,-(a[1]+t*dn-6*dx));
   const hit=new THREE.Raycaster(from,new THREE.Vector3(-dn,0,-dx)).intersectObject(piece,false)[0];
   if (!hit || hit.distance>6.35) through++; else shell++;
  }
  assert(through>60 && shell>60,`open sashes ${through}, piers ${shell}`);
 }
 for(const attr of Object.values(piece.geometry.attributes)) assert(attr.array.every(Number.isFinite));
 for (const fp of footprints) for (const pt of fp.pts) assert(!terrain.isWater(...pt));
 for(const deck of decks) if(deck.kind==='step') deck.noFall=true;
 const walker=createWalker({camera,terrain,decks,spawn:scene.spawn});
 walker.setContextFootprints(()=>footprints);
 walker.teleport({local_e:e,local_n:n,yaw_deg:pose.bearing,pitch_deg:pose.pitch});
 assert(!terrain.isWater(e,n));
 assert(Math.abs(walker.state.e-e)<.01&&Math.abs(walker.state.n-n)<.01);
 camera.position.set(e,walker.state.eyeY,-n);
 camera.rotation.set(pose.pitch*Math.PI/180,-pose.bearing*Math.PI/180,0,'YXZ');
 camera.fov=pose.fov;camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
 for(const [x,y] of [[352,521],[936,541]]) {
  const ray=new THREE.Raycaster();
  ray.setFromCamera({x:x/540-1,y:1-y/424.5},camera);
  const hit=ray.intersectObject(piece,false)[0];
  assert(hit,'missing train');
  assert.equal(pick(hit.faceIndex).id,rec.id);
 }
 for (const {pts,y,id} of decks) {
  if (!id.includes(':inner:') && !id.includes(':outer:') && !id.includes(':burlington:')) continue;
  const [x,north]=pts.reduce(([a,b],[u,v])=>[a+u/pts.length,b+v/pts.length],[0,0]);
  const hit=new THREE.Raycaster(new THREE.Vector3(x,y+.1,-north),new THREE.Vector3(0,-1,0))
    .intersectObject(piece,false)[0];
  assert(hit && Math.abs(y-hit.point.y)<.001,id+' rendered surface');
  assert(Math.abs(walker.surfaceAt(x,north)-y)<.001,id+' walking height');
 }
 // Walk both full aisles and traverse the access stairs at both ends.
 const move={forward:1,strafe:0,yawDelta:0,pitchDelta:0,flying:false,clearLook(){}};
 // Each braced pair of posts spans 63 cm. Sprint toward both ends
 // from the clear side aisle, and cross the centre between bents.
 for (const [ix,part] of rec.parts.slice(0,2).entries()) {
  const [a,b,,d]=part.pts,dx=b[0]-a[0],dn=b[1]-a[1],l=Math.hypot(dx,dn);
  const p=(t,u)=>[(a[0]+d[0])/2+(t*dx-u*dn)/l,(a[1]+d[1])/2+(t*dn+u*dx)/l];
  for(const i of [0,10,20]) for(const side of [-1,1]) {
   const t=1+(l-2)*i/20,[local_e,local_n]=p(t,side);
   const yaw_deg=Math.atan2(dn*side,-dx*side)*180/Math.PI;
   walker.teleport({local_e,local_n,yaw_deg});
   for(let j=0;j<4;j++) walker.update(.04,{...move,sprint:true});
   const [e,n]=p(t,0);
   const gap=Math.hypot(walker.state.e-e,walker.state.n-n);
   assert(Math.abs(gap-.655)<.04,'shelter '+ix+' bent '+i+' gap '+gap);
  }
  const t=1+(l-2)/40,[local_e,local_n]=p(t,1);
  walker.teleport({local_e,local_n,yaw_deg:Math.atan2(dn,-dx)*180/Math.PI});
  for(let j=0;j<10;j++) walker.update(.04,move);
  const [e,n]=p(t,-.788);
  assert(Math.hypot(walker.state.e-e,walker.state.n-n)<.1,'clear crossing between bents');
 }
 for(const [ix,x0,u,end,high] of [[0,-1,1,169,.135],[0,-1,-1.67,169,1.36],[0,12.8,6.16,160,1.33],[1,-1,1.1,169,.135],[1,-1,-1.55,169,.135]]) {
  const [a,b,c,d]=rec.parts[ix].pts,dx=b[0]-a[0],dn=b[1]-a[1],l=Math.hypot(dx,dn);
  const p=(x)=>[(a[0]+d[0])/2+(x*dx-u*dn)/l,(a[1]+d[1])/2+(x*dn+u*dx)/l];
  const [e0,n0]=p(x0);
  walker.teleport({local_e:e0,local_n:n0,yaw_deg:Math.atan2(dx,dn)*180/Math.PI});
  let i=0,max=0;
  const dist=()=>Math.hypot(walker.state.e-e0,walker.state.n-n0);
  while(dist()<end-x0&&i++<1100) {
   const z=walker.state.groundY;
   walker.update(.05,move);
   max=Math.max(max,walker.state.groundY-datum);
   assert(Math.abs(walker.state.groundY-z)<=.16);
  }
  assert(Math.abs(walker.state.groundY-datum)<.01);
  assert(i<1100);
  assert(Math.abs(max-high)<.01);
  move.forward=-1;
  i=0;
  while (dist()>.15&&i++<1100) {
   const z=walker.state.groundY;
   walker.update(.05,move);
   assert(Math.abs(walker.state.groundY-z)<=.16);
  }
  assert(i<1100 && Math.abs(walker.state.groundY-datum)<.01);
  move.forward=1;
 }
 const [a,b,,corner]=rec.parts[7].pts;
 const l=Math.hypot(b[0]-a[0],b[1]-a[1]),dx=(b[0]-a[0])/l,dn=(b[1]-a[1])/l;
 assert(Math.abs(l-55*.3048)<.003);
 const p=(t,u)=>[(a[0]+corner[0])/2+t*dx-u*dn,(a[1]+corner[1])/2+t*dn+u*dx];
 for (const [x,y,yaw,pitch,fov,h,px,py] of [
   [2517.644,-5822.555,147.075,3.257,33.965,937,894,540],
   [2519.168,-5819.282,150.731,7.408,32.169,914,1004,649]
 ]) {
  walker.teleport({local_e:x,local_n:y,yaw_deg:yaw,pitch_deg:pitch});
  assert(Math.hypot(walker.state.e-x,walker.state.n-y)<.01);
  camera.position.set(x,walker.state.eyeY,-y);
  camera.rotation.set(pitch*Math.PI/180,-yaw*Math.PI/180,0,'YXZ');
  camera.fov=fov;camera.aspect=1200/h;camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
  const ray=new THREE.Raycaster();
  ray.setFromCamera({x:px/600-1,y:1-2*py/h},camera);
  const hit=ray.intersectObject(piece,false)[0], [e,n]=p(3.81,0);
  assert(hit && hit.point.distanceTo(new THREE.Vector3(e,datum+1.965,-n))<.26,'No. 35 plate');
  assert.equal(pick(hit.faceIndex).id,rec.id);
 }
 camera.aspect=1080/849;
 const start=(t,u)=>{
  const [local_e,local_n]=p(t,u);
  walker.teleport({local_e,local_n,yaw_deg:Math.atan2(dx,dn)*180/Math.PI});
 };
 const go=(t,u,forward,strafe)=>{
  const [x,y]=p(t,u);
  for (let i=0;i<200;i++) {
   if (Math.hypot(walker.state.e-x,walker.state.n-y)<.115) return;
   const prev=walker.state.groundY;
   walker.update(.04,{...move,forward,strafe});
   assert(Math.abs(walker.state.groundY-prev)<.16);
  }
  assert.fail('Blocked route beside No. 35 at '+t+', '+u);
 };
 start(2.8,-3.13);
 go(13,-3.13,1,0);
 assert(Math.abs(walker.state.groundY-datum-1.136)<.01);
 go(13,-2.03,0,-1);
 go(2.8,-2.03,-1,0);
 assert(Math.abs(walker.state.groundY-datum)<.01);
 start(-1,1.96);
 go(l+1,1.96,1,0);
 console.log('OK',tier,v.count/3,'triangles');
}
