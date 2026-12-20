#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import assert from 'node:assert/strict';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE=await import('three');
const { createWalker } = await import('../renderers/web/js/walker.js');
const { createFairDistricts } = await import('../renderers/web/js/fair-districts.js');

const city=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url),'utf8'));
const sites=city.fair_districts.flatMap(d=>d.buildings);
const { loadHeightfield } = await import('./measure_anchors.mjs');
const b=sites.find(s=>s.id==='choral_hall');
const field=await loadHeightfield('e1893_jackson_park');
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,isWater:(e,n)=>field.sample(e,n)<=field.meta.water_surface_m};
const camera=new THREE.PerspectiveCamera();
const move={forward:1,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};
const datum=Math.max(...b.parts.flatMap(p=>p.pts.map(([e,n])=>field.sample(e,n))));
const point=(p,h)=>new THREE.Vector3(p[0],datum+h,-p[1]);
const down=new THREE.Vector3(0,-1,0);
const [a,d]=b.parts[4].pts;
const east=x=>[0,1].map(i=>(a[i]+d[i])/2+x*(d[i]-a[i])/Math.hypot(d[0]-a[0],d[1]-a[1]));
const axis=point(d,0).sub(point(a,0)).normalize();
const toward=new THREE.Vector3(axis.z,0,-axis.x);
let full;
for (const detail of ['full','light']) {
  const layer=await createFairDistricts([{year:'1893',buildings:[b]}],field.sample,null,detail);
  assert.deepEqual(layer.footprints.map(x=>x.pts),b.parts.map(p=>p.pts));
  const [{piece,pick}]=layer.pieces;
  const geo=piece.geometry;
  const {position,normal,color,uv}=geo.attributes;
  if (detail==='full') full=position.count;
  else assert.ok(position.count<full);
  for(const a of [position,normal,color,uv]) assert.ok(a.array.every(Number.isFinite));
  for(let i=0;i<position.count;i+=3) {
    assert.ok(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.99,'face '+i/3);
  }
  function cast(origin,dir) {
    const [hit]=new THREE.Raycaster(origin,dir).intersectObject(piece);
    assert.equal(hit&&pick(hit.faceIndex).id,b.id,origin.toArray().join(','));
    return hit;
  }
  // Plate 42 has five openings separated by four free shafts. The
  // cross wall must lie behind the Doric order in both detail levels.
  const front=(x,h)=>cast(point(east(x),h).addScaledVector(toward,-3),toward).distance-3;
  for (const x of [-7.44,-3.72,0,3.72,7.44]) assert.ok(front(x,7)>6.4,'foyer bay '+x);
  for (const x of [-5.58,-1.86,1.86,5.58]) assert.ok(front(x,7)<3,'free shaft '+x);
  assert.ok(front(0,13)<.1,'level entablature');
  const roof=(e,n)=>cast(point([e,n],30),down).point.y-datum;
  assert.ok(roof(4316.7,-11597.1)>24.8);
  assert.ok(roof(4330,-11597)<22);
  assert.ok(roof(4343,-11597)<16);
  for(const deck of layer.decks) {
    const center=[0,1].map(i=>deck.pts.reduce((s,p)=>s+p[i]/4,0));
    const hit=cast(point(center,deck.y-datum+.5),down);
    assert.ok(Math.abs(hit.point.y-deck.y)<.001,deck.id+' surface');
  }
  const walker=createWalker({camera,terrain,decks:layer.decks});
  walker.setContextFootprints(()=>layer.footprints);
  const s=walker.state;
  for(const [index,count,bays,pitch] of [[2,4,3,3.2],[3,4,3,3.2],[4,6,5,3.34],[5,8,5,3.72]]) {
    const steps=layer.decks.filter(x=>x.id.startsWith('choral_hall:'+index+':step:'));
    assert.equal(steps.length,count);
    const mid=([x,y],[u,v])=>[(x+u)/2,(y+v)/2];
    const [e,n]=mid(...steps[0].pts);
    const [u,v]=mid(...steps.at(-1).pts.slice(2));
    const length=Math.hypot(u-e,v-n),de=(u-e)/length,dn=(v-n)/length;
    // Use a separate approach to every door. A visitor must cross every
    // riser and reach the door behind the columns, then descend normally.
    for(let door=0;door<bays;door++) {
      const x=pitch*(door-(bays-1)/2);
      walker.teleport({local_e:e-de+x*dn,local_n:n-dn-x*de,yaw_deg:Math.atan2(de,dn)*180/Math.PI});
      const heights=new Set();
      for(let i=0;i<180;i++) {
        walker.update(1/60,move);
        assert.ok(!s.flying);
        heights.add(s.groundY.toFixed(3));
      }
      assert.ok(Math.abs(s.groundY-steps.at(-1).y)<.001,'landing '+index);
      assert.ok(Math.abs(Math.hypot(s.e-u-x*dn,s.n-v+x*de)-.34)<.1,'door '+index);
      for(const step of steps) assert.ok(heights.has(step.y.toFixed(3)),step.id);
      for(let i=0;i<180;i++) walker.update(1/60,{...move,forward:-1});
      assert.ok((s.e-e)*de+(s.n-n)*dn<-.5 && Math.abs(s.groundY-field.sample(s.e,s.n))<.002,'return '+index);
    }
  }
  console.log('Choral Hall',detail,position.count/3,'triangles, four flights and sixteen door round trips');
  geo.dispose();
  piece.material.dispose();
}
