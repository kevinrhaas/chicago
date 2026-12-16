#!/usr/bin/env node
// T-4349. Pay windows are part of the actual facade mesh. Check the
// cashier through the raised sash, the tray and the floor under the feet.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
import {fairUshers1933 as staff} from '../renderers/web/js/fair-ushers-1933.js';
import {loadHeightfield} from './measure_anchors.mjs';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`
export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const {Raycaster,Vector3,Box3,Triangle}=await import('three');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const {fairWalks}=await import('../renderers/web/js/fair-walks.js');
const {addCyclone1933}=await import('../renderers/web/js/cyclone-1933.js');
const context=JSON.parse(await readFile(new URL('../data/context/1933.json',import.meta.url)));
const scene=JSON.parse(await readFile(new URL('../data/scenes/1933.json',import.meta.url)));
const field=await loadHeightfield(scene.terrain_epoch);
const names=['north_entrance_booths','gate_23rd_1933','entrance_31st_north','entrance_31st_south',
  'carters_mystery_show','midway_show_fronts','midway_funhouse','flying_turns_entrance',
  'sky_ride_1933','bozo_1933','lindy_loop_1933','enchanted_island'];
const buildings=context.fair_districts.flatMap(d=>d.buildings).filter(b=>names.includes(b.id));
assert.equal(buildings.length,names.length);
assert.equal(staff.length,new Set(staff.map(s=>s.id)).size);
assert.equal(staff.filter(s=>s.role==='ticket').length,18);
assert.equal(staff.filter(s=>s.role==='police').length,3);
assert.equal(staff.filter(s=>s.role==='guide').length,2);
for(const detail of ['full','light']) {
  const batch=await createFairDistricts([{year:'1933',buildings}],field.sample,null,detail);
  addCyclone1933(batch,field.sample,null,detail);
  const meshes=batch.pieces.map(({piece})=>piece);
  const stops=[...batch.services,...meshes.map(m=>m.fairService).filter(Boolean)].flatMap(l=>(l.service??l).stops);
  const paving=fairWalks(context,field.sample,null,detail);
  const ray=new Raycaster();
  for(const mesh of meshes){
    mesh.updateMatrixWorld();
    mesh.geometry.computeBoundingBox();
  }
  for(const s of staff){
    const {id,e,n,height,dy}=s;
    const y=field.sample(e,n)+dy, feet=new Vector3(e,y,-n);
    assert.ok(y>field.meta.water_surface_m,id);
    for(const p of stops)assert.ok(Math.hypot(p.e-e,p.n-n)>1.1,id+' occupies '+p.id);
    for(const p of staff)if(p!==s)assert.ok(Math.hypot(p.e-e,p.n-n)>.84,id+' overlaps '+p.id);
    const near=meshes.filter(m=>m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld).distanceToPoint(feet)<6);
    const heading=s.yaw*Math.PI/180;
    const forward=new Vector3(Math.sin(heading),0,-Math.cos(heading)),down=new Vector3(0,-1,0);
    // Local coordinates in metres. Positive reach is toward the public.
    const point=(r,h,z=0)=>new Vector3(e+z*forward.x-r*forward.z,y+h,-n+z*forward.z+r*forward.x);
    if(dy){
      ray.set(point(0,.11),down);
      const floor=ray.intersectObjects([...near,...paving])[0];
      assert.ok(floor&&Math.abs(floor.point.y-y)<.006,id+' misses floor '+(floor?.point.y-y+dy));
    }
    if(s.role==='ticket'){
      ray.set(point(0,s.counter+.1,.48),down);
      const tray=ray.intersectObjects(near)[0];
      assert.ok(tray&&Math.abs(tray.point.y-y-s.counter)<.012,id+' counter '+(tray?.point.y-y));
    }
    const depth=s.role==='ticket'?2.51:1.2;
    for(const side of [-.06,.06]){
      const eye=point(side,height-.115);
      ray.set(eye.clone().addScaledVector(forward,depth),forward.clone().negate());
      const hit=ray.intersectObjects(near)[0];
      assert.ok(!hit||hit.distance>depth,id+' obscured by '+hit?.object.name);
    }
    // Check room for the full torso. Work in the staff member's frame so
    // the clearance holds for oblique booths too.
    const body=new Box3(new Vector3(-.20,.06,-.152),new Vector3(.20,height-.14,.16));
    const tri=new Triangle(),delta=new Vector3();
    for(const m of near){
      const p=m.geometry.attributes.position;
      const read=(v,i)=>{
        delta.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).sub(feet);
        v.set(delta.z*forward.x-delta.x*forward.z,delta.y,delta.dot(forward));
      };
      for(let i=0;i<p.count;i+=3){
        read(tri.a,i);read(tri.b,i+1);read(tri.c,i+2);
        assert.ok(!body.intersectsTriangle(tri),id+' intersects '+m.name);
      }
    }
  }
  console.log(detail,staff.length,'posts, 18 open windows, counters, floors, body and boarding clearances');
}
