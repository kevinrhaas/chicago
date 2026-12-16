#!/usr/bin/env node
// Walk-up refreshment counters and waiters. Check the rendered openings in both tiers.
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
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const {loadHeightfield}=await import('./measure_anchors.mjs');
const data=JSON.parse(fs.readFileSync(new URL('data/context/1933.json',root)));
const {fairVendors1933:posts}=await import('../renderers/web/js/fair-vendors-1933.js');
const {furnishFair}=await import('../renderers/web/js/fair-furnishings.js');
const {fairWalks}=await import('../renderers/web/js/fair-walks.js');
const field=await loadHeightfield('e1933_burnham_park');
const ids=['edwards_rancho','fishers_restaurant','ride_booths','lincoln_drive_booths',
  'blue_ribbon_restaurant','carlsons_restaurant','vienna_garden_cafe','streets_paris'];
const buildings=data.fair_districts.flatMap(d=>d.buildings).filter(b=>ids.includes(b.id));
const furniture=data.fair_furnishings.filter(([type])=>['kiosk','awning','lido','lido_floor','lido_wall'].includes(type));
assert.equal(buildings.length,ids.length);
assert.equal(posts.length,71);
assert.equal(new Set(posts.map(p=>p.id)).size,posts.length);
const count=role=>posts.filter(p=>p.role===role).length;
assert.deepEqual(['vendor','waiter','visitor'].map(count),[45,9,17]);
for(const detail of ['light','full']) {
  const {pieces}=await createFairDistricts([{year:'1933',buildings}],field.sample,null,detail);
  const {meshes}=furnishFair(furniture,field.sample,null,detail,'1933');
  const walks=fairWalks(data,field.sample,null,detail);
  const solids=[...pieces.map(p=>p.piece),...meshes.filter(m=>m.isInstancedMesh&&m.name!=='context:fair:contact')];
  for(const m of solids)m.material.side=THREE.DoubleSide;
  const ray=new THREE.Raycaster(),down=new THREE.Vector3(0,-1,0);
  function hit(origin,direction,range,list=solids){
    ray.set(origin,direction);
    ray.far=range;
    return ray.intersectObjects(list,false)[0];
  }
  for (const p of posts) {
    const yaw=p.yaw*Math.PI/180;
    const forward=new THREE.Vector3(Math.sin(yaw),0,-Math.cos(yaw));
    const right=new THREE.Vector3(-forward.z,0,forward.x);
    const base=field.sample(p.e,p.n);
    const at=(height,ahead=0,side=0)=>new THREE.Vector3(p.e,base+p.dy+height,-p.n)
      .addScaledVector(forward,ahead).addScaledVector(right,side);
    // Check both the floor and standing space. A closed stand or a
    // horizontal shelf through the waist would intercept a vertical ray.
    const floor=hit(at(.21),down,.28,[...solids,...walks])?.point.y ?? base;
    assert(Math.abs(floor-base-p.dy)<.005,p.id+' feet '+[floor,base+p.dy]);
    for(const [ahead,side] of [[0,0],[.18,.13],[.18,-.13],[-.15,.18],[-.15,-.18]]) {
      const clash=hit(at(1.88,ahead,side),down,1.76);
      assert(!clash,p.id+' standing room '+[ahead,side,clash?.point.y,clash?.object.name]);
    }
    if(p.role==='vendor') {
      assert(!hit(at(1.47),forward,1.15),p.id+' line of sight through hatch');
    }
    if(p.role==='vendor'||p.action==='wipe'){
      const surface=hit(at(p.counter+.16,.46),down,.19);
      assert(surface && Math.abs(surface.distance-.16)<.005,p.id+' worktop '+surface?.distance);
    }
    for(const q of posts)if(p!==q)assert(Math.hypot(p.e-q.e,p.n-q.n)>1,p.id+' beside '+q.id);
    if(p.action==='sell'){
      const q=posts.find(q=>q.id===p.id+'_buyer');
      assert(q,p.id+' buyer');
      const v=new THREE.Vector3(q.e-p.e,0,p.n-q.n);
      assert(v.length()<1.6 && v.normalize().dot(forward)>.97,p.id+' faces buyer');
    }
  }
  console.log(detail,'71 concession posts clear at grade, on paving and on both Lido terraces');
}
