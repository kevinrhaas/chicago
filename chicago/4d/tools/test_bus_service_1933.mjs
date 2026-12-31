#!/usr/bin/env node
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';

const root=new URL('../',import.meta.url);
const web=new URL('renderers/web/',root).href;
const three=web+'vendor/three-0.185.1/three.module.js';
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three') return {url:'${three}',shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const THREE=await import(three);
const { addFairBuses }=await import(web+'js/fair-buses-1933.js');
const {loadHeightfield}=await import(new URL('tools/measure_anchors.mjs',root));
const scene=JSON.parse(readFileSync(new URL('data/scenes/1933.json',root)));
const f=await loadHeightfield(scene.terrain_epoch);
const doc=JSON.parse(readFileSync(new URL("data/context/1933.json",root)));
const {circuit}=await import(web+'js/bus-service-1933.js');
const underBridge=([e,n])=>e>=2088&&e<=2252&&Math.abs(n+2284.932-(e-2107.463)*.01391)<6;
const dry=([e,n])=>f.contains(e,n)&&f.sample(e,n)>f.meta.water_surface_m;
const obstacles=doc.fair_districts.flatMap(d=>d.buildings.flatMap(b=>b.parts
  .filter(p=>!p.walkable&&!p.base_m).map(p=>({id:b.id,pts:p.pts}))));
obstacles.push(...doc.fair_landmark.footprints);
// Check both the 15.1 m body and the additional swing of the tractor.
// Clip every fixed wall and piece of boarding furniture to its local box.
function intersects(pts,e,n,u,v,length,width){
  const local=pts.map(([x,y])=>[(x-e)*u+(y-n)*v,(x-e)*v-(y-n)*u]);
  return local.some(([x,y],i)=>{
    const [X,Y]=local[(i+1)%local.length];
    let a=0,b=1;
    for(const [start,end,half] of [[x,X,length],[y,Y,width]]){
      if(start===end){if(Math.abs(start)>half)return false;continue;}
      const p=(-half-start)/(end-start),q=(half-start)/(end-start);
      a=Math.max(a,Math.min(p,q));b=Math.min(b,Math.max(p,q));
    }
    return a<=b;
  });
}
function checkLine(line,fixed){
  const curve=new THREE.CurvePath();
  for(let i=1;i<line.length;i++){
    curve.add(new THREE.LineCurve(new THREE.Vector2(...line[i-1]),new THREE.Vector2(...line[i])));
  }
  const length=curve.getLength();
  const point=s=>curve.getPoint(((s+length)%length)/length);
  const obs=[...fixed,...doc.fair_furnishings.map(([id,e,n])=>({id,pts:[[e,n]]}))].map(({id,pts})=>{
    const x=pts.map(p=>p[0]),y=pts.map(p=>p[1]);
    return {id,pts,e0:Math.min(...x)-20,e1:Math.max(...x)+20,n0:Math.min(...y)-20,n1:Math.max(...y)+20};
  });
  let near=[];
  for(let s=0;s<length;s+=.5){
    const {x:e,y:z}=point(s),n=-z;
    if(s%10===0)near=obs.filter(o=>o.e0<=e&&e<=o.e1&&o.n0<=n&&n<=o.n1);
    const t=point(s+3).sub(point(s-3)).normalize(),u=t.x,v=-t.y;
    for(const wall of near){
      assert.ok(!intersects(wall.pts,e,n,u,v,7.55,1.34),wall.id+' at '+s);
      assert.ok(!intersects(wall.pts,e+5.885*u,n+5.885*v,u,v,1.765,1.72),wall.id+' at tractor '+s);
    }
    for(const [x,w] of [[-7.55,1.34],[7.65,1.72]])for(const y of [-w,w]){
      const corner=[e+x*u+y*v,n+x*v-y*u];
      assert.ok(dry(corner)||underBridge(corner),'Wet corner '+corner);
    }
  }
  return length;
}
for(const detail of ['full','light']){
  const result={pieces:[],footprints:[]};
  addFairBuses(result,f.sample,null,detail,doc);
  const service=result.pieces.find(r=>r.piece.fairService).piece.fairService;
  const cars=service.cars();
  assert.equal(cars.length,14);
  assert.equal(service.stops.length,35);
  assert.equal(service.routes.length,2);
  for(const s of service.stops){
    assert.ok(dry([s.e,s.n]),s.id+' at shoreline');
    assert.equal(s.y,f.sample(s.e,s.n));
    assert.ok(Math.abs(s.y-f.sample(s.pose.e,s.pose.n))<.1,s.id+' on side slope');
  }
  if(detail==='full'){
    const fixed=[...obstacles,...result.footprints.filter(fp=>!fp.moving)];
    assert.ok(checkLine(circuit(false),fixed)>8700);
    assert.ok(checkLine(circuit(true),fixed)>4500);
  }
  const seen=new Set(), first=cars[0], start=first.stop;
  const meshes=new Map(result.pieces.map(p=>[p.piece.name,p.piece]));
  const coach=meshes.get(first.id);
  assert.ok(coach.isSkinnedMesh);
  const [,tractor,rear,near,far,axle]=coach.skeleton.bones;
  for(const angle of [-.11,0,.11]){
    coach.roll(4,angle);
    coach.updateMatrixWorld(true);
    const vertex=new THREE.Vector3();
    for(let i=0;i<coach.geometry.attributes.position.count;i++){
      coach.getVertexPosition(i,vertex);
      const {x,y,z}=vertex;
      assert.ok(x>=-7.551&&x<=7.65&&Math.abs(z)<=(x>4.12?1.72:1.34)&&y>-.001,vertex.toArray().join(','));
    }
  }
  coach.roll(0,0);
  service.hold(first.id,true);
  service.update(20);
  assert.equal(first.stop,start);
  service.hold(first.id,false);
  assert.equal(Math.abs(rear.rotation.z),0);
  let maxTurn=0;
  for(let i=0;i<1750;i++){
    service.update(1);
    maxTurn=Math.max(maxTurn,Math.abs(tractor.rotation.y));
    assert.equal(rear.rotation.z,axle.rotation.z);
    assert.equal(near.rotation.z,far.rotation.z);
    assert.ok(Math.abs(near.rotation.z*.475-rear.rotation.z*.383)<1e-6);
    const moving=result.footprints.filter(fp=>fp.moving);
    for(const car of cars){
      for(const fp of moving){
        if(fp.id===car.id+':0')continue;
        const [x,z]=fp.pts[0];
        if(Math.hypot(x-car.body.e,z-car.body.n)>25)continue;
        const a=car.travel*Math.PI/180;
        assert.ok(!intersects(fp.pts,car.body.e,car.body.n,Math.sin(a),Math.cos(a),7.55,1.34),
          car.id+' touched '+fp.id+' at '+i);
      }
      const mesh=meshes.get(car.id);
      assert.equal(mesh.position.x,car.body.e);
      assert.equal(mesh.position.z,-car.body.n);
      assert.ok(Math.abs(mesh.position.y+.6-car.y)<1e-6);
      assert.ok(car.speed>=0&&car.speed<=7.6);
      assert.equal(car.heading,(car.travel+90)%360);
      if(car.stop){
        seen.add(car.stop.id);
        assert.equal(car.speed,0);
        assert.ok(Math.abs(Math.hypot(car.e-car.stop.e,car.n-car.stop.n)-1.86)<.001);
      }
    }
  }
  assert.ok(maxTurn>.05&&maxTurn<=.11&&Math.abs(rear.rotation.z)>1000);
  assert.equal(seen.size,service.stops.length);
  console.log(detail,seen.size,'directional Greyhound stops reached by',cars.length,'coaches');
}
