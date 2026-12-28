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
// T-4717. The shaded groups, carrying baskets and mast clearance of B29.
const THREE=await import('three');
const {furnishFair}=await import('../renderers/web/js/fair-furnishings.js');
const dataBase=new URL('../data/',import.meta.url);
const doc=JSON.parse(await readFile(new URL('context/1933.json',dataBase)));
const rows=doc.fair_furnishings.filter(([kind,e,n])=>
  e>2570&&e<2630&&n<-2800&&n>-2940&&['umbrella','table','bench','can','drinking'].includes(kind));
const of=kind=>rows.filter(r=>r[0]===kind);
assert.equal(of('table').length,37);
assert.equal(of('umbrella').length,3);
for(const detail of ['full','light']){
  const lawn=furnishFair(rows,()=>0,null,detail,'1933',null,null,null,[],doc.picnic_lunches);
  const meshes=kind=>lawn.meshes.filter(m=>m.name==='context:fair:furnishing:'+kind);
  let carriers=0;
  for(const m of meshes('table')){
    const p=m.geometry.getAttribute('position');
    const top=new THREE.Box3().setFromBufferAttribute(p).max.y;
    if(top<1.36)continue;
    assert.ok(top<=1.38);
    for(let i=0;i<m.count;i++){
      const mat=new THREE.Matrix4();
      m.getMatrixAt(i,mat);
      const {x,z}=new THREE.Vector3().setFromMatrixPosition(mat);
      assert.ok(doc.picnic_lunches.some(([e,n,side])=>Math.hypot(e-x,n+z)<.01&&side===-1));
      carriers++;
    }
  }
  assert.equal(carriers,6);
  let shades=0;
  for(const m of meshes('umbrella')){
    assert.equal(m.castShadow,detail==='full');
    const p=m.geometry.getAttribute('position');
    let rim=0;
    for(let i=0;i<p.count;i++){
      const r=Math.hypot(p.getX(i),p.getZ(i)),y=p.getY(i);
      assert.ok(r<.039||y*4.6>2.2,'clear under the frame');
      if(r>.9&&y>.58&&y<.597)rim++;
    }
    assert.ok(rim>100,'pipe around the eave');
    for(let i=0;i<m.count;i++){
      const mat=new THREE.Matrix4();
      m.getMatrixAt(i,mat);
      const {x,z}=new THREE.Vector3().setFromMatrixPosition(mat);
      assert.ok(lawn.footprints.some(f=>f.top>4&&f.pts.every(([e,n])=>Math.hypot(e-x,n+z)<.26)));
      const group=of('bench').filter(([,e,n])=>Math.hypot(e-x,n+z)<4.2);
      assert.equal(group.length,8);
      for(const [,e,n] of group){
        const ray=new THREE.Raycaster(new THREE.Vector3(e,1.5,-n),new THREE.Vector3(0,1,0));
        assert.ok(ray.intersectObject(m).some(hit=>hit.instanceId===i&&hit.distance>1.0),'canvas overhead');
      }
      shades++;
    }
  }
  assert.equal(shades,3);
  console.log(detail, 'three rings over 24 benches, six baskets on occupied tables');
}

// Exercise the real terrain and public approaches on request.
if(process.argv.includes('--scene')){
  const {createContext}=await import('../renderers/web/js/context.js');
  const {createWalker}=await import('../renderers/web/js/walker.js');
  const {bearingToYaw}=await import('../renderers/web/js/terrain.js');
  const scene=JSON.parse(await readFile(new URL('scenes/1933.json',dataBase)));
  const field=await loadHeightfield(scene.terrain_epoch);
  const terrain={surfaceHeight:field.sample,walkHeight:field.sample,
    isWater:(e,n)=>!field.contains(e,n)||field.sample(e,n)<=field.meta.water_surface_m};
  for(const detail of ['full','light']){
    const original=globalThis.fetch;
    let city;
    try{
      globalThis.fetch=async url=>new Response(await readFile(url));
      city=await createContext({sceneId:'1933',dataBase,terrain,detail});
    }finally{globalThis.fetch=original;}
    const camera=new THREE.PerspectiveCamera();
    const walker=createWalker({camera,terrain,decks:city.decks,spawn:scene.spawn});
    walker.setContextFootprints((e,n)=>city.footprintsNear(e,n).filter(f=>!f.moving));
    const move={forward:1,strafe:0,yawDelta:0,pitchDelta:0,flying:false,clearLook(){}};
    const s=walker.state;
    walker.teleport({local_e:2598.4,local_n:-2880});
    // Exit between the two west benches. The can and the drinking fountain
    // are at (2588,-2895) and (2580,-2862). Turn back without teleporting.
    const path=[[2594,-2880],[2588,-2894.14],[2582,-2880],[2580,-2863.34]];
    for(const [e,n] of [...path,...path.slice().reverse(),[2598.4,-2880]]){
      const distance=()=>Math.hypot(e-s.e,n-s.n);
      while(distance()>.19){
        const before=distance();
        s.yaw=bearingToYaw(Math.atan2(e-s.e,n-s.n)*180/Math.PI);
        walker.update(.05,move);
        assert.ok(!terrain.isWater(s.e,s.n)&&distance()<before-.005,detail+' blocked at '+s.e+', '+s.n);
      }
    }
    console.log(detail,'returned to shade via the waste can and fountain');
    city.dispose();
  }
}
