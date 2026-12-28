#!/usr/bin/env node
// Walk-up access, the real moving bodies, outward sightlines and both
// sides of the 1933 aerial tramway. Run with node from chicago/4d.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {register} from 'node:module';
import {loadHeightfield} from './measure_anchors.mjs';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`
export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const THREE=await import('three');
const {WALK}=await import('../renderers/web/js/travel-settings.js');
const {createCustom}=await import('../renderers/web/js/sky-ride-1933.js');
const {WALK_LIFT}=await import('../renderers/web/js/fair-walks.js');
const data=f=>JSON.parse(readFileSync(new URL('../data/'+f+'.json',import.meta.url)));
const scene=data('scenes/1933'),field=await loadHeightfield(scene.terrain_epoch);
const doc=data('context/1933');
const sites=doc.fair_districts.flatMap(d=>d.buildings);
const ride=sites.find(b=>b.id==='sky_ride_1933');
const centres=ride.parts.map(({pts})=>[0,1].map(i=>pts.reduce((s,p)=>s+p[i],0)/pts.length));
const span=Math.hypot(centres[1][0]-centres[0][0],centres[1][1]-centres[0][1]);
const rad=Math.PI/180;
const near=(a,b,eps=.001)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b);
function distanceToEdge({e,n},[x,y],[u,v]) {
  const a=u-x,b=v-y,r=Math.max(0,Math.min(1,((e-x)*a+(n-y)*b)/(a*a+b*b)));
  return Math.hypot(e-x-r*a,n-y-r*b);
}
for(const tier of ['full','light']) {
  const meshes=createCustom(ride,field.sample,null,tier);
  const towers=meshes[0], service=towers.fairService;
  const rockets=meshes.filter(mesh=>mesh.name.includes(':rocket:'));
  const windows=meshes.find(mesh=>mesh.name.endsWith(':glazing'));
  const cars=service.cars(), stops=service.stops;
  assert.equal(cars.length,10);
  assert.equal(rockets.length,10);
  assert.equal(windows.count,10);
  assert.equal(new Set(cars.map(c=>c.id)).size,10);
  assert.equal(stops.length,2);
  for (const mesh of meshes) {
    for (const attribute of Object.values(mesh.geometry.attributes)) assert.ok(attribute.array.every(Number.isFinite));
    assert.ok(mesh.geometry.attributes.aFairFinish);
  }
  for (const stop of stops) {
    const {e,n}=stop;
    assert.ok(field.contains(e,n)&&field.sample(e,n)>field.meta.water_surface_m);
    near(stop.y,field.sample(e,n));
    for (const b of sites) for (const {pts} of b.parts) {
      // A clear circle around the threshold, including the tower it serves.
      let inside=false;
      pts.forEach(([x,y],i)=>{
        const [u,v]=pts[(i+1)%pts.length];
        if ((y>n)!==(v>n) && x+(n-y)*(u-x)/(v-y)>e) inside=!inside;
        assert.ok(distanceToEdge(stop,[x,y],[u,v])>1,b.id);
      });
      assert.equal(inside,false,b.id);
    }
    for(const [,x,y] of doc.fair_furnishings)assert.ok(Math.hypot(x-e,y-n)>1.5);
    assert.equal(cars.filter(c=>c.stop===stop).length,1);
  }
  // The queue's floor stands clear of the lawn it is laid on and under the walk beside it. Its top was
  // once at the lawn's own height, and on a phone the two showed through each other in patches.
  const [west,east]=centres, de=(east[0]-west[0])/span, dn=(east[1]-west[1])/span;
  towers.updateMatrixWorld(true);
  for(const [i,[x,y]] of centres.entries()) for(const u of [-7,-2.3,2.4,7]) for(const v of [3.7,6.1,8.7,11]) {
    const d=i?-1:1, e=x+d*(u*de-v*dn), n=y+d*(u*dn+v*de), ground=field.sample(e,n);
    const hit=new THREE.Raycaster(new THREE.Vector3(e,ground+.5,-n),new THREE.Vector3(0,-1,0),0,2).intersectObject(towers)[0];
    assert.ok(hit,'a floor under the canopy');
    const lift=hit.point.y-ground;
    assert.ok(lift>.04 && lift<WALK_LIFT,'the floor stands '+lift.toFixed(3)+' m over the lawn');
  }
  // Check both decks from inside the real car. A solid end plate behind
  // painted glass used to obscure the view along the ropes.
  near(service.upperDeck,2.395);
  assert.match(cars[0].name,/Brother Crawford/);
  // T-4390: the riders are people of the shared layer in seats the service names, each on a cushion
  // of their own car, facing out, clear of the visitor's reserved bench on either deck.
  for (const mesh of rockets) {
    const finish=mesh.geometry.attributes.aFairFinish;
    for(let i=0;i<finish.count;i++) assert.notEqual(finish.getX(i),9,'nobody is drawn into the coachwork');
  }
  const seated=service.seated();
  assert.equal(new Set(seated.map(s=>s.key)).size,seated.length);
  for(const [i,car] of cars.entries()) {
    const aboard=seated.filter(s=>s.key.startsWith(car.id+':'));
    assert.ok(aboard.length>=2 && aboard.length<=4,'passengers per car');
    rockets[i].updateMatrixWorld(true);
    for(const s of aboard) {
      const at=rockets[i].worldToLocal(new THREE.Vector3(s.e,s.y,-s.n)), side=Math.sign(-at.z);
      assert.ok(Math.abs(at.x)<2.9 && Math.abs(at.z)>.2 && Math.abs(at.z)<.45,'on the long seats');
      assert.ok([-5.58,-3.185].some(floor=>Math.abs(at.y-floor-.4975)<.001),'on the cushion of a deck');
      assert.ok(at.x<0 || at.z<0,'empty outboard bench');
      const out=new THREE.Vector3(Math.sin(s.heading*Math.PI/180),0,-Math.cos(s.heading*Math.PI/180)).transformDirection(rockets[i].matrixWorld.clone().invert());
      near(out.z,-side);
    }
    for(const s of aboard) for(const o of aboard) if(s!==o) assert.ok(Math.hypot(s.e-o.e,s.y-o.y,s.n-o.n)>.6,'a place each');
  }
  const cab=rockets[0];
  cab.updateMatrixWorld(true);
  const ray=(from,direction,far)=>new THREE.Raycaster(
    new THREE.Vector3(...from).applyMatrix4(cab.matrixWorld),
    new THREE.Vector3(...direction).transformDirection(cab.matrixWorld),0,far);
  for(const height of [-4.07,-2.02])for(const sign of [-1,1]) {
    const end=ray([sign*3.16,height,.28],[sign,0,0],1.2);
    assert.equal(end.intersectObject(cab).length,0,'clear end light');
    assert.ok(end.intersectObject(windows).length,'wraparound glazing');
    const side=ray([1.32,height,.82*sign],[0,0,sign],1.1);
    assert.equal(side.intersectObject(cab).length,0,'clear side light');
    assert.ok(side.intersectObject(windows).length,'side sash glass');
  }
  // The shoulder of the metal roof rolls down at each end.
  const roofAt=x=>ray([x,1,1],[0,-1,0],4).intersectObject(cab)[0];
  const centre=roofAt(2.41),edge=roofAt(3.59);
  assert.ok(centre && edge && edge.distance>centre.distance+.16);
  // Only the photographed example carries the name on its lower panels.
  const inkCount=mesh=>{
    const pos=mesh.geometry.attributes.position, colors=mesh.geometry.attributes.color;
    const ink=new THREE.Color(0x272729);
    let count=0;
    for(let j=0;j<pos.count;j++) {
      if(pos.getY(j)<-4.72 && Math.abs(pos.getZ(j))>1.56 &&
         Math.abs(ink.r-colors.getX(j))<1e-6)count++;
    }
    return count;
  };
  assert.ok(inkCount(cab)>150);
  assert.ok(rockets.slice(1).every(mesh=>inkCount(mesh)===0));
  const first=cars[0];
  assert.equal(first.stop,stops[0]);
  assert.equal(first.nextStop,stops[1]);
  service.hold(first.id,true);
  service.update(33);
  assert.equal(first.stop,stops[0]);
  service.hold(first.id,false);
  const visits=new Map(cars.map(c=>[c.id,new Set()]));
  let minFloor=Infinity, maxSpeed=0, last=null, firstDepart=null, firstArrival=null, secondArrival=null;
  const win=new THREE.Matrix4();
  for(let j=0;j<=2400;j++) {
    const time=.25*j;
    if(j)service.update(.25);
    for(const [i,car] of cars.entries()) {
      const {body,travel,speed,heading,stop,nextStop}=car;
      near((heading-travel+360)%360,90);
      assert.ok(stops.includes(nextStop));
      assert.ok(speed>=0 && speed<=2.54);
      if(stop){
        assert.equal(speed,0);
        assert.notEqual(nextStop,stop);
        visits.get(car.id).add(stop.id);
        const [e,n]=centres[stops.indexOf(stop)];
        near(Math.hypot(body.e-e,body.n-n),11.6);
        near(stop.y+200*.3048,car.y,.35);
      }
      for(let k=i+1;k<cars.length;k++)
        assert.ok(Math.hypot(body.e-cars[k].body.e,body.n-cars[k].body.n)>10);
      const mesh=rockets[i];
      near(mesh.position.x,body.e);
      near(-mesh.position.z,body.n);
      windows.getMatrixAt(i,win);
      mesh.matrix.elements.forEach((v,k)=>near(v,win.elements[k]));
      const forward=new THREE.Vector3(1,0,0).transformDirection(mesh.matrix);
      near(forward.x,Math.sin(travel*rad));
      near(-forward.z,Math.cos(travel*rad));
    }
    if(first.stop===null && firstDepart===null)firstDepart=time;
    if(first.stop===stops[1] && firstArrival===null) firstArrival=time;
    if(firstArrival && first.stop===stops[0] && secondArrival===null) secondArrival=time;
    maxSpeed=Math.max(maxSpeed,first.speed);
    minFloor=Math.min(minFloor,first.y);
    if(last) {
      const {e,n}=first.body;
      assert.ok(Math.hypot(e-last.e,n-last.n)<=.25*2.54+.0001,'no position jump on the return');
      assert.ok(Math.abs((first.heading-last.heading+540)%360-180)<3.2,'smooth heading');
    }
    last={...first.body,heading:first.heading};
    if(j%16===0) {
      rockets[0].updateMatrixWorld(true);
      for (const floor of [first.y,first.y+service.upperDeck]) {
        const eye=new THREE.Vector3(first.e,floor+WALK.eyeHeight*.75,-first.n);
        const down=new THREE.Raycaster(eye,new THREE.Vector3(0,-1,0));
        near(down.intersectObject(rockets[0])[0].point.y,floor);
        for(const pitch of [0,-10,-18]) {
          const look=new THREE.Vector3(Math.sin(first.heading*rad),Math.tan(pitch*rad),-Math.cos(first.heading*rad)).normalize();
          const sight=new THREE.Raycaster(eye,look,0,2);
          assert.equal(sight.intersectObject(rockets[0]).length,0,'unobstructed outward window');
          assert.ok(sight.intersectObject(windows).length,'matches actual glazing');
        }
      }
    }
  }
  for (const calls of visits.values()) assert.equal(calls.size,2);
  near(maxSpeed,2.54);
  near(firstDepart,24,.26);
  near(firstArrival-firstDepart,(span+21+11.6*Math.PI)/2.54+10,.5);
  near(secondArrival,2*firstArrival,.51);
  near(minFloor,(stops[0].y+stops[1].y)/2+219*.3048-5.58-1.25,.1);
  console.log(tier, '10 cars, both lifts,',firstArrival-firstDepart,'s crossing,',secondArrival,'s circuit');
  for(const mesh of meshes){mesh.geometry.dispose();mesh.material.dispose();}
}
