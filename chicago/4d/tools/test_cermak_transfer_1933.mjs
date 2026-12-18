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
const {addCermakTransfer}=await import(web+'js/cermak-transfer-1933.js');
const {loadHeightfield}=await import(new URL('tools/measure_anchors.mjs',root));
const scene=JSON.parse(readFileSync(new URL('data/scenes/1933.json',root)));
const f=await loadHeightfield(scene.terrain_epoch);
const doc=JSON.parse(readFileSync(new URL("data/context/1933.json",root)));
const blockers=doc.background_massing.masses.filter(m=>m.e>800&&m.e<1760&&m.n<-3650&&m.n>-4050);
const trees=doc.fair_furnishings.filter(([_,e,n])=>e>800&&e<1760&&n<-3650&&n>-4050);
const road=doc.batches.find(b=>b.id==='streets').rows.filter(([e,n,x,y])=>
  Math.min(e,x)<1760&&Math.min(n,y)<-3650&&Math.max(n,y)>-4050)
  .map(([e,n,x,y])=>new THREE.Line3(new THREE.Vector3(e,n),new THREE.Vector3(x,y)));
const pos=new THREE.Vector3(),closest=new THREE.Vector3();
for(const detail of ['full','light']){
  const result={pieces:[],footprints:[]};
  const [site]=addCermakTransfer(result,f.sample,null,detail,doc);
  const [coach,wheel]=result.pieces.map(({piece})=>piece);
  const service=coach.fairService,car=service.cars()[0];
  assert.equal(site.id,car.id);
  assert.equal(service.stops.length,2);
  assert.equal(car.word,'transfer bus');
  assert.ok(service.routes[0].pts.length>150);
  for(const {piece} of result.pieces)assert.ok(piece.geometry.attributes.position.array.every(Number.isFinite));
  // The destination blind faces -Z. Its first letter (F) must
  // start on the viewer's left (+X) and the last (S) end at -X.
  const {position,color}=coach.geometry.attributes;
  const enamel=new THREE.Color(0xede2c4);
  const letters=[];
  for(let i=0;i<position.count;i++){
    if(position.getZ(i)<-4.71 && position.getY(i)>2.56 &&
        Math.abs(color.getX(i)-enamel.r)<.001 && Math.abs(color.getY(i)-enamel.g)<.001)
      letters.push(position.getX(i));
  }
  assert.ok(letters.length>30 && letters[0]>.4 && letters.at(-1)<-.4,'FREE BUS reads left to right');
  service.hold(car.id,true);
  service.update(60);
  assert.equal(car.stop.id,'crt_motor_cermak');
  service.hold(car.id,false);
  let reached=false,returned=false;
  for(let i=0;i<6500&&!returned;i++){
    service.update(.1);
    const {e,n}=car.body;
    const location=[e,n,car.travel].join(',');
    assert.ok(Math.abs(e-coach.position.x)<.01&&Math.abs(n+coach.position.z)<.01);
    assert.ok(f.sample(e,n)>f.meta.water_surface_m);
    assert.ok(car.speed>=0&&car.speed<=7.1);
    // A 5.2m longitudinal and 1.3m lateral check includes steering clearance.
    const h=car.travel*Math.PI/180,u=Math.sin(h),v=Math.cos(h);
    function touches(x,y,a,b){
      const dx=x-e,dy=y-n;
      return Math.abs(dx)<a+5.2*Math.abs(u)+1.3*Math.abs(v)
        &&Math.abs(dy)<b+5.2*Math.abs(v)+1.3*Math.abs(u)
        &&Math.abs(dx*u+dy*v)<5.2+a*Math.abs(u)+b*Math.abs(v)
        &&Math.abs(dx*v-dy*u)<1.3+a*Math.abs(v)+b*Math.abs(u);
    }
    // Half extents of each (possibly rotated, T-4400) plan in east and north.
    for(const m of blockers){
      const t=m.bearing_deg*Math.PI/180,s=Math.abs(Math.sin(t)),c=Math.abs(Math.cos(t));
      assert.ok(!touches(m.e,m.n,s*m.d/2+c*m.w/2,c*m.d/2+s*m.w/2),'building '+location);
    }
    for(const [,x,y] of trees)assert.ok(!touches(x,y,.2,.2),'tree '+location);
    for(const [x,y] of result.footprints[0].pts){
      pos.set(x,y,0);
      assert.ok(road.some(line=>line.closestPointToPoint(pos,true,closest).distanceTo(pos)<5.27)
        ||Math.hypot(x-1648,(y+3900)/.613)<29.6,'unpaved '+[x,y]);
    }
    if(car.stop){
      assert.equal(car.speed,0);
      assert.ok(!touches(car.stop.e,car.stop.n,.2,.2));
      if(car.stop.id==='crt_motor_23rd')reached=true;
      else if(reached)returned=true;
    }
  }
  assert.ok(returned&&Math.abs(wheel.rotation.x)>3000);
  console.log(detail,'Cermak to 23rd Street and return, both landings and all carriageway corners checked');
}
