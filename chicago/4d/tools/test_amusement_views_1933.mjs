#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Sanborn sheet 3 and the Midway views in AMUSEMENT-VIEWS.md.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`
export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const {Vector3,Raycaster,PerspectiveCamera,MathUtils}=await import('three');
const {createWalker,WALK}=await import('../renderers/web/js/walker.js');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const data=JSON.parse(await readFile(new URL('../data/context/1933.json',import.meta.url)));
const sites=data.fair_districts.flatMap(d=>d.buildings);
const ids=['flying_turns_entrance','midway_funhouse','lindy_loop_1933','bozo_1933'];
const buildings=ids.map(id=>sites.find(b=>b.id===id));
const datum=1.72,GLASS=6,BULB=7;
for(const detail of ['light','full']) {
  const {pieces,footprints,decks}=await createFairDistricts([{year:'1933',buildings}],()=>datum,null,detail);
  const meshes=pieces.map(p=>p.piece), ray=new Raycaster();
  assert.deepEqual(footprints.map(fp=>fp.pts),buildings.flatMap(b=>b.parts.map(part=>part.pts)));
  const terrain={walkHeight:()=>datum,surfaceHeight:()=>datum,isWater:()=>false};
  const camera=new PerspectiveCamera(55,1.6,.1,300);
  const walker=createWalker({camera,terrain,footprints,decks});
  const idle={forward:0,strafe:0,yawDelta:0,pitchDelta:0,flying:false,clearLook(){}};
  const count=Array(4).fill(0);
  const lamps=[];
  for(const {piece,pick} of pieces) {
    const {position,normal,aFairFinish}=piece.geometry.attributes;
    assert.ok(position.array.every(Number.isFinite));
    for(let j=0;j<position.count;j+=3) {
      const k=ids.indexOf(pick(j/3).id);
      count[k]++;
      assert.ok(new Vector3().fromBufferAttribute(normal,j).length()>.99,ids[k]+' collapsed face '+j/3);
      if(k>=2 && (aFairFinish.getX(j)>>4)===BULB) {
        lamps.push([k,new Vector3().fromBufferAttribute(position,j)]);
      }
    }
  }

  function first(id) {
    const [hit]=ray.intersectObjects(meshes,false);
    assert.ok(hit,id+' missing surface');
    assert.equal(pieces.find(p=>p.piece===hit.object).pick(hit.faceIndex).id,id);
    return hit;
  }
  const views=[[2213.67,-4381.68,69.8,6],[2154.5,-4350.97,257.8,9],
    [2169.2,-4341.1,144.4,7.8],[2185.45,-4366.8,177,17]];
  for(const [i,[local_e,local_n,yaw_deg,pitch_deg]] of views.entries()) {
    walker.teleport({local_e,local_n,yaw_deg,pitch_deg});
    walker.update(.05,idle);
    const {e,n}=walker.state;
    assert.ok(Math.hypot(e-local_e,n-local_n)<.01,'camera displaced at '+ids[i]);
    camera.updateMatrixWorld();
    ray.setFromCamera({x:0,y:0},camera);
    first(ids[i]);
  }

  // Stand facing the two admission booths. Each slot is cut through the
  // window and trimmed with a raised strip on both sides.
  function front(i,start,end) {
    const [a,b]=[start,end].map(j=>buildings[i].parts[0].pts[j]);
    const origin=new Vector3((a[0]+b[0])/2,datum,-(a[1]+b[1])/2);
    const across=new Vector3(b[0]-a[0],0,a[1]-b[1]).normalize();
    const out=new Vector3(-across.z,0,across.x);
    const eye=(x,y,d=4)=>origin.clone().addScaledVector(across,x)
      .addScaledVector(out,d).add(new Vector3(0,y,0));
    function hit(x,y) {
      ray.set(eye(x,y),out.clone().negate());
      const {object,distance,faceIndex}=first(ids[i]);
      return {offset:4-distance,layer:object.geometry.attributes.aFairFinish.getX(3*faceIndex)&15};
    }
    function counter(z,stop) {
      for(const x of [-.595,.595]) {
        const pane=hit(x,1.62), slot=hit(x,1.14), edge=hit(x+.13,1.14);
        assert.equal(pane.layer,GLASS);
        assert.ok(Math.abs(pane.offset-z)<.02);
        assert.ok(slot.offset<z-.12 && slot.offset>z-.14);
        assert.ok(edge.offset>pane.offset+.02);
        const start=eye(x,0,3), target=eye(x,0,stop);
        walker.teleport({local_e:start.x,local_n:-start.z,
          yaw_deg:MathUtils.radToDeg(Math.atan2(-out.x,out.z))});
        for(let j=0;j<50;j++)walker.update(.05,{...idle,forward:1});
        const {e,n}=walker.state;
        assert.ok(Math.abs(Math.hypot(e-target.x,n+target.z)-WALK.radius)<.03,'booth clearance at '+ids[i]);
      }
    }
    return {counter,hit};
  }
  const turns=front(0,3,2), mills=front(1,1,0), end=front(0,0,3);
  turns.counter(-.68,-.57);
  mills.counter(1.1,1.19);
  for(const x of [-2.24,2.24])assert.ok(mills.hit(x,1.7).offset<-1,'recess at Duke Mills');
  assert.ok(mills.hit(0,7.6).offset>.2,'raised fan rib');
  assert.ok(end.hit(0,3.85).offset>.35,'lamp above Flying Turns eave');
  assert.ok(turns.hit(-12.96,3.85).offset>.55,'lamp above street eave');
  // Inspect a single open-sided Lindy car from just inside the rail. The
  // bow should turn inward as it descends to the seat. Probe either side.
  function ring(i) {
    const [platform,entry]=buildings[i].parts;
    const points=platform.pts.map(([e,n])=>new Vector3(e,datum,-n));
    const center=points[0].clone().lerp(points[points.length/2],.5);
    const radius=points[0].distanceTo(center);
    const across=points[0].clone().sub(points[1]).normalize();
    const out=new Vector3(-across.z,0,across.x);
    return {center,across,out,radius,h:entry.height_m};
  }
  const {center,across,out,radius,h}=ring(2);
  const t=Math.PI/10;
  const radial=out.clone().multiplyScalar(Math.cos(t)).addScaledVector(across,Math.sin(t));
  const tangent=across.clone().multiplyScalar(Math.cos(t)).addScaledVector(out,-Math.sin(t));
  function bowAt(x,y) {
    const eye=center.clone().addScaledVector(radial,radius-.58).addScaledVector(tangent,x);
    eye.y+=h+.12+y;
    ray.set(eye,radial.clone().negate());
    return first(ids[2]).distance;
  }
  for (const side of [-1,1]) {
    const upper=bowAt(side*1.29,1.35), lower=bowAt(side*.9,.39);
    assert.ok(Math.abs(upper-1.142)<.01 && Math.abs(lower-1.142)<.01,'paired curved supports');
  }
  // Check that each lamp row follows the ride. At Bozo there is one
  // pendant below each low point of the scallops. At Lindy the lamps
  // rise and fall across the arch. Exclude the hub and ramp lamps.
  for(const i of [2,3]) {
    const {center,across,out,radius,h}=ring(i);
    const cars=i===2?10:28;
    const rows=Array.from({length:cars},()=>[]);
    for(const [k,p] of lamps) {
      if(k!==i) continue;
      const v=p.clone().sub(center);
      const a=v.dot(across), b=v.dot(out);
      if(Math.abs(Math.hypot(a,b)-radius+1.7)>.25) continue;
      const angle=Math.atan2(a,b)/(2*Math.PI);
      const car=Math.floor((angle+1)*cars)%cars;
      rows[car].push(v.y-h);
    }
    for(const row of rows) {
      assert.ok(row.length>0,'missing light at '+ids[i]);
      if(i===2)assert.ok(Math.max(...row)-Math.min(...row)>.36,'lamp arch');
      else assert.ok(Math.max(...row)-Math.min(...row)<.2,'one pendant per canopy');
    }
  }
  // The photograph was taken above the Midway. Use the same camera as
  // RIDES.md, on a common flat datum, to check the three sign positions.
  const print=new PerspectiveCamera(34.56,902/596,.1,300);
  const rad=MathUtils.degToRad;
  print.position.set(2143.96,datum+15.47,4311.63);
  print.rotation.set(rad(-10.93),rad(-129.99),0,'YXZ');
  print.updateMatrixWorld();
  // The street photograph places Flying Turns above the fascia. In this
  // elevated view the name is lower, so retain the offset in the report.
  for(const [i,x,y,level] of [[0,383.5,217,5.77],[2,623,342,3.48],[3,747,248,5.09]]) {
    ray.setFromCamera({x:x/451-1,y:1-y/298},print);
    const hit=first(ids[i]);
    assert.ok(Math.abs(hit.point.y-datum-level)<.06,ids[i]+' sign at '+[x,y]);
  }
  console.log(detail,count,'triangles, four ticket openings, three sign controls and two lighted rides');
  for(const mesh of meshes) {mesh.geometry.dispose();mesh.material.dispose();}
}
