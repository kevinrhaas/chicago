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
const { loadHeightfield } = await import('./measure_anchors.mjs');

const city=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url),'utf8'));
const site=city.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='lowney_pavilion');
const {pts}=site.parts[0];
const [e,n]=[0,1].map(k=>pts.reduce((s,p)=>s+p[k],0)/pts.length);
const field=await loadHeightfield(city.terrain_epoch);
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,isWater:(x,y)=>field.sample(x,y)<=field.meta.water_surface_m};
const datum=Math.max(...pts.map(([x,y])=>field.sample(x,y)));
const move={forward:1,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};

for (const detail of ['full','light']) {
  const layer=await createFairDistricts([{year:'1893',buildings:[site]}],field.sample,null,detail);
  assert.equal(layer.pieces.length,1);
  assert.deepEqual(layer.footprints[0].pts,pts);
  assert.equal(layer.decks.length,1);
  const [{piece,pick}]=layer.pieces;
  const geometry=piece.geometry;
  geometry.computeBoundingBox();
  assert.ok(Math.abs(geometry.boundingBox.max.y-datum-site.parts[0].height_m)<.001);
  for (const key of ['position','normal','color','uv']) assert.ok(geometry.getAttribute(key).array.every(Number.isFinite));
  const {position,normal}=geometry.attributes;
  for (let i=0;i<position.count;i+=3) {
    assert.ok(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.99,'degenerate triangle '+i/3);
  }
  const step=Math.PI/10;
  // The building fills the circle on the plan: its measures in the plate 14 fit, times this.
  const size=Math.hypot(pts[0][0]-e,pts[0][1]-n)/5.32;
  function point(a,r) { return [e+r*size*Math.cos(a),n+r*size*Math.sin(a)]; }
  // At eye height every other probe looks through a gap to the shop.
  // Test the actual mesh and its picking range in both levels of detail.
  for (let i=0;i<40;i++) {
    const a=Math.PI+(i*.5-.145)*step, [x,y]=point(a,7);
    const eye=new THREE.Vector3(x,datum+1.65,-y);
    const ray=new THREE.Raycaster(eye,new THREE.Vector3(-Math.cos(a),0,Math.sin(a)));
    const [hit]=ray.intersectObject(piece);
    assert.equal(pick(hit.faceIndex).id,site.id);
    const r=7-hit.distance/size;
    assert.ok(i%2 ? r>3 && r<3.21 : r>4.90 && r<5.01,'ray '+i+' at '+r);
  }
  // Enter from outside the trace, circle the counter, then return to the
  // plaza. Approach from both sides and never reset at an intermediate bend.
  const w=createWalker({terrain,decks:layer.decks,camera:new THREE.PerspectiveCamera()});
  w.setContextFootprints(()=>layer.footprints);
  function walk(a,r) {
    const [x,y]=point(a,r);
    for (let k=0;k<450;k++) {
      const dx=x-w.state.e,dy=y-w.state.n;
      if (Math.hypot(dx,dy)<.03) return;
      w.update(1/90,{...move,yawDelta:-Math.atan2(dx,dy)-w.state.yaw});
      assert.ok(!w.state.flying&&!terrain.isWater(w.state.e,w.state.n));
    }
    assert.fail('Blocked near '+[w.state.e,w.state.n]+' aiming at '+[x,y]);
  }
  for (const dir of [-1,1]) {
    const start=(dir>0?Math.PI:0)+.355*step, [x,y]=point(start,7.91);
    w.teleport({local_e:x,local_n:y});
    for (let j=0;j<=80;j++) {
      walk(start+dir*j*step/4,3.95);
      assert.ok(Math.abs(w.state.groundY-layer.decks[0].y)<.001);
    }
    walk(start,7.91);
  }
  console.log('Lowney',detail,position.count/3,'triangles, 20 shafts and gaps, two circuits passed');
  geometry.dispose(); piece.material.dispose();
}
