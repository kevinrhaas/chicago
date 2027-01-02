#!/usr/bin/env node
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
const { WALK } = await import('../renderers/web/js/travel-settings.js');
const { createWalker } = await import('../renderers/web/js/walker.js');
const dataBase = new URL('../data/', import.meta.url);
const scene = JSON.parse(await readFile(new URL('scenes/1933.json', dataBase), 'utf8'));
const {createFairDistricts} = await import('../renderers/web/js/fair-districts.js');
const data = JSON.parse(await readFile(new URL('context/1933.json', dataBase), 'utf8'));
const field = await loadHeightfield(scene.terrain_epoch);
const terrain = {surfaceHeight:field.sample, walkHeight:field.sample,
  isWater:(e,n)=>!field.contains(e,n)||field.sample(e,n)<=field.meta.water_surface_m};
const mid = pts => pts.reduce(([e,n],[x,y])=>[e+x/pts.length,n+y/pts.length],[0,0]);
const close = (a,b,tol=.001)=>Math.abs(a-b)<tol;
const move = {forward:1,strafe:0,yawDelta:0,pitchDelta:0,flying:false,clearLook(){}};
const building=data.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='sears_roebuck');
const blend=(a,b,t)=>a.map((x,i)=>x+t*(b[i]-x));
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const unit=(p,q)=>q.map((x,i)=>(x-p[i])/dist(p,q));
const toPlane=(p,q,u)=>(q[0]-p[0])*u[0]+(q[1]-p[1])*u[1];
const offset=(p,u,t)=>p.map((x,i)=>x+u[i]*t);
for (const tier of ['full','light']) {
  const topiary=[];
  const {pieces,decks,footprints}=await createFairDistricts(
    [{year:'1933',buildings:[building]}],field.sample,null,tier,null,topiary);
  assert.deepEqual(footprints.map(f=>f.pts),building.parts.map(p=>p.pts));
  assert.ok(topiary.length>8,'southern border');
  const [{piece,pick}]=pieces;
  const {position,normal}=piece.geometry.attributes;
  assert.ok(position.array.every(Number.isFinite));
  for (let i=0;i<normal.count;i+=3) {
    assert.ok(close(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i)),1),'normal '+i/3);
  }
  // Each side of the shaft needs just one skin, even at a horizontal
  // joint. A pale backing only 26 mm behind it flickers at street distance.
  const tower=building.parts[4].pts;
  const base=building.parts[2].height_m, sill=building.parts[5].height_m-4.72-3.51;
  const datum=Math.max(...building.parts.flatMap(p=>p.pts.map(([e,n])=>field.sample(e,n))));
  for (const [i,a] of tower.entries()) {
    const b=tower[(i+1)%tower.length], [dx,dn]=unit(a,b);
    for (const t of [.09,.31,.55,.72,.9]) {
      const [e,n]=blend(a,b,t);
      for (const h of [base+2.1,base+(sill-base)*.5-.0075,sill-6.17]) {
        const ray=new THREE.Raycaster(new THREE.Vector3(e+dn,datum+h,-n+dx),
          new THREE.Vector3(-dn,0,-dx),0,1.1);
        const hits=ray.intersectObject(piece,false);
        assert.equal(hits.length,1,'tower face '+i+' at '+t+', '+h);
        const rgb=piece.geometry.attributes.color;
        const red=rgb.getX(hits[0].face.a);
        assert.equal(red<.25,t>.185 && t<.815,'tower panel or pale corner');
      }
    }
  }
  const ramp=decks.filter(d=>d.id.includes(':approach:'));
  const doors=decks.filter(d=>d.id.includes(':entry:'));
  assert.equal(ramp.length,21);
  assert.equal(doors.length,3);
  for(const d of decks)if(d.kind==='step')d.noFall=true;
  const walker=createWalker({camera:new THREE.PerspectiveCamera(),terrain,decks,spawn:scene.spawn});
  walker.setContextFootprints(()=>footprints);
  const {state}=walker;
  const here=()=>[state.e,state.n];
  const start=(p,u)=>walker.teleport({local_e:p[0],local_n:p[1],yaw_deg:Math.atan2(u[0],u[1])*180/Math.PI});
  // Sample away from the centre of each span as well as directly on it.
  // A constant midpoint height here would turn the incline into 20 steps.
  for (const {pts,y,id} of decks) {
    assert.equal(walker.surfaceAt(...mid(pts)),y,id);
    for (const x of [.13,.5,.87]) for(const z of [.07,.5,.93]) {
      const [a,b,c,d]=pts, p=blend(blend(a,b,x),blend(d,c,x),z);
      const hit=new THREE.Raycaster(new THREE.Vector3(p[0],y+.06,-p[1]),
        new THREE.Vector3(0,-1,0),0,.1).intersectObject(piece,false)[0];
      assert.ok(!terrain.isWater(...p) && hit && pick(hit.faceIndex)===building,id);
      assert.ok(close(hit.point.y,walker.surfaceAt(...p)),id+' grade');
    }
  }
  for (const door of doors) for (const sprint of [false,true]) {
    const back=mid(door.pts.slice(2)), dir=unit(mid(door.pts.slice(0,2)),back);
    start(offset(back,dir,-14),dir);
    const ground=state.groundY;
    for(const forward of [1,-1]) {
      for(let i=0;i<160;i++) {
        const previous=state.groundY;
        walker.update(.05,{...move,sprint,forward});
        const rise=(state.groundY-previous)*forward;
        assert.ok(rise>=-1e-6 && rise<(sprint ? .09 : .05),door.id+' grade');
        if (forward<0 && dist(back,here())>=14)break;
      }
      if(forward>0) {
        assert.ok(dist(back,here())<.6 && close(toPlane(here(),back,dir),WALK.radius,.02),door.id+' door stop');
        assert.equal(state.groundY,door.y);
      } else assert.ok(dist(back,here())>=14 && close(state.groundY,ground),door.id+' exit');
    }
  }
  // T-4885. A level ray under the wing should encounter each of the
  // three projecting blades and return to the recessed face between them.
  const wing=building.parts[0], a=wing.pts[3], b=wing.pts[0], [dx,dn]=unit(a,b);
  const [e,n]=blend(a,b,.29);
  for(const y of [-1.70,-1.26,-.82]) {
    for(const [level,projection] of [[y+.16,.79],[y+.38,.19]]){
      const origin=new THREE.Vector3(e+dn,datum+wing.height_m+level,-n+dx);
      const ray=new THREE.Raycaster(origin,new THREE.Vector3(-dn,0,-dx),0,.95);
      const hits=ray.intersectObject(piece,false);
      assert.equal(hits.length,1,'one eave face per ray');
      assert.ok(close(hits[0].distance,1-projection),'eave profile at '+level);
    }
  }
  // Walk along both heights of the parapet. The 1.2 m level landing
  // previously allowed a sideways exit through the end of the handrail.
  for(const d of [ramp[1],ramp[11],ramp.at(-1)]) {
    const [a,b,c,f]=d.pts;
    for(const edge of [mid([a,f]),mid([b,c])]) {
      const dir=unit(mid(d.pts),edge);
      // The narrow reveal is recessed between two solid courses on
      // each side. The coping rises with the walk, then stays level.
      const [e,n]=offset(edge,dir,-.2);
      for(const [h,depth] of [[.25,0],[.52,.03],[.65,0]]){
        const ray=new THREE.Raycaster(new THREE.Vector3(e,d.y+h,-n),
          new THREE.Vector3(dir[0],0,-dir[1]),0,.33);
        const hits=ray.intersectObject(piece,false);
        assert.equal(hits.length,1,'solid parapet at '+d.id);
        assert.ok(close(hits[0].distance,.2+depth),'inner reveal at '+d.id);
      }
      start(mid(d.pts),dir);
      for(let i=0;i<15;i++)walker.update(.05,{...move,sprint:true});
      assert.ok(close(toPlane(here(),edge,dir),WALK.radius,.025) && close(state.groundY,d.y,.01),d.id+' rail stop');
    }
  }
  console.log('1933 '+tier+' Sears passed. '+decks.length*9+' height samples, three doors, both rails.');
}
