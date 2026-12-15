#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Exercise the real district batch, including its pick ranges and the
// published terrain. Walk the mapped gaps, checking the drawn faces too.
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
const THREE=await import('three');
const { createFairDistricts }=await import('../renderers/web/js/fair-districts.js');
const { createWalker }=await import('../renderers/web/js/walker.js');
const { yardFacades }=await import('../renderers/web/js/stock-yards-1893.js');
const read=async path=>JSON.parse(await readFile(new URL('../data/'+path,import.meta.url)));
const scene=await read('scenes/1893.json');
const field=await loadHeightfield(scene.terrain_epoch);
const terrain={ surfaceHeight:field.sample, walkHeight:field.sample,
  isWater:(e,n)=>!field.contains(e,n) || field.sample(e,n)<=field.meta.water_surface_m };
const { fair_districts }=await read('context/1893.json');
const { features }=await read('traces/fairgrounds/1893/midway-walks.json');
const paths=features.filter(f=>/^(Stock shed |Central stock shed |Eastern stock shed |Dairy barn |Small dairy barn |Stock grounds to Dairy |East stock grounds perimeter|Railway workshops |Power house west )/.test(f.name));
assert.equal(paths.length,49);
const records=fair_districts.flatMap(d=>d.buildings);
const sites=yardFacades.map(([id])=>records.find(b=>b.id===id));
sites.push(records.find(b=>b.id==='cold_storage_house'));
const parts=sites.flatMap(site=>site.parts);
assert.equal(sites.filter(s=>s.id.startsWith('stock_sheds_')).flatMap(s=>s.parts).length,78);
assert.equal(sites.find(s=>s.id==='dairy_barns').parts.length,6);
const layer=[{year:'1893',buildings:sites}];
const position=([e,n],h)=>new THREE.Vector3(e,field.sample(e,n)+h,-n);
let full;
for(const detail of ['full','light']) {
  const { pieces,footprints,decks }=await createFairDistricts(layer,field.sample,null,detail);
  assert.deepEqual(footprints.map(f=>f.pts),parts.filter(p=>!p.base_m).map(p=>p.pts));
  const meshes=pieces.map(p=>p.piece);
  const walker=createWalker({camera:new THREE.PerspectiveCamera(),terrain,spawn:scene.spawn,decks});
  walker.setContextFootprints(()=>footprints);
  let distance=0;
  for(const {line,name} of paths) {
    const [start,...rest]=line;
    walker.teleport({local_e:start[0],local_n:start[1]});
    const s=walker.state;
    let prev=start;
    for(const target of rest) {
      const [e,n]=target;
      const ray=position(target,1.65).sub(position(prev,1.65));
      const sight=new THREE.Raycaster(position(prev,1.65),ray.clone().normalize(),0,ray.length());
      assert.equal(sight.intersectObjects(meshes,false).length,0,name+' blocked by a drawn face');
      walker.teleport({yaw_deg:Math.atan2(e-s.e,n-s.n)*180/Math.PI});
      const left=()=>Math.hypot(e-s.e,n-s.n);
      // The workshop approach ends 14 cm from the power house wall.
      // The walker's collision radius is 34 cm. Stop within that radius.
      while(left()>.34) {
        const before=left();
        walker.update(.05,{forward:1,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}});
        const step=before-left();
        assert.ok(step>.01 && !s.flying && !terrain.isWater(s.e,s.n),name+' stopped at '+s.e+', '+s.n);
        distance+=step;
      }
      prev=target;
    }
  }
  // Every roof remains pickable. A row of generic windows must not pass
  // for slats: check the actual gap and rail depths on group one's wall.
  const down=new THREE.Vector3(0,-1,0);
  const cast=(origin,dir)=>new THREE.Raycaster(origin,dir).intersectObjects(meshes,false)[0];
  for(const site of sites) for(const {pts} of site.parts) {
    const center=pts.reduce(([x,z],[u,v])=>[x+u/4,z+v/4],[0,0]);
    const hit=cast(position(center,90),down);
    assert.ok(hit,site.id+' open roof');
    assert.equal(pieces.find(p=>p.piece===hit.object).pick(hit.faceIndex).id,site.id);
  }
  const [a,b]=sites.find(s=>s.id==='stock_sheds_1').parts[0].pts;
  const point=[a[0]*.83+b[0]*.17,a[1]*.83+b[1]*.17-1];
  const depth=h=>cast(position(point,h),new THREE.Vector3(0,0,-1)).distance;
  assert.ok(depth(detail==='light'?1.74:1.44)-depth(1.21)>.4,'slats must stand clear of the backing');
  // Up under the soffit at the stock sheds, and down onto all four
  // corners of Cold Storage. The central stack alone would miss these.
  const upward=new THREE.Vector3(0,1,0);
  assert.ok(cast(position([point[0],point[1]+1.3],4),upward),'open eaves');
  const cold=sites.at(-1);
  const [base,stack]=cold.parts;
  const center=stack.pts.reduce(([e,n],[x,z])=>[e+x/4,n+z/4],[0,0]);
  const summit=cast(position(center,90),down);
  assert.ok(Math.abs(summit.distance-(90-stack.height_m))<.02);
  for(const [i,[e,n]] of base.pts.entries()) {
    const [u,v]=base.pts[(i+1)%4], [x,z]=base.pts[(i+3)%4];
    const p=[e+3.5*((u-e)/Math.hypot(u-e,v-n)+(x-e)/Math.hypot(x-e,z-n)),
             n+3.5*((v-n)/Math.hypot(u-e,v-n)+(z-n)/Math.hypot(x-e,z-n))];
    assert.ok(cast(position(p,90),down).distance<90-base.height_m-10,'missing corner tower');
  }
  let faces=0;
  for(const mesh of meshes) {
    const {position,normal}=mesh.geometry.attributes;
    assert.ok(position.array.every(Number.isFinite));
    for(let i=0;i<normal.count;i+=3)
      assert.ok(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.99,'collapsed face');
    faces+=position.count/3;
    mesh.geometry.dispose();
  }
  if(detail==='full') full=faces;
  else assert.ok(faces<full*.75);
  meshes[0].material.dispose();
  console.log('1893 yards',detail,sites.length,'groups,',parts.length,'parts,',faces,'triangles,',paths.length,'walks,',distance.toFixed(1),'m');
}
