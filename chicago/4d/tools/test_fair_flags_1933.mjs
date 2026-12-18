#!/usr/bin/env node
// Fair cloth only. GPU motion and the two detail modes are checked by the
// companion browser test. No DOM, canvas or speculative weather in this test.
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {readFile} from 'node:fs/promises';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);
const {createFairFlags}=await import('../renderers/web/js/fair-flags-1933.js');
const {furnishFair}=await import('../renderers/web/js/fair-furnishings.js');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const {setMotionChoice}=await import('../renderers/web/js/motion.js');
const {advanceGust,syncGustUniform,setTownWind}=await import('../renderers/web/js/wind-gust.js');
const doc=JSON.parse(await readFile(new URL('../data/context/1933.json',import.meta.url)));
const rows=doc.fair_furnishings.filter(([k])=>['flag','banner','avenue_flag','us_flag'].includes(k));
const sites=doc.fair_districts.flatMap(d=>d.buildings).filter(b=>
  ['bozo_1933','italian_pavilion','dairy_exhibit','fort_dearborn_1933','states_building','flying_turns_entrance','pageant_grandstand','heidelberg_1933',
   'streets_paris','foods_agriculture','oriental_village_1933','midway_games','ride_booths','lincoln_drive_booths','midway_washrooms'].includes(b.id));
const ground=()=>4;
for(const tier of ['full','light']) {
  const flags=createFairFlags(null,tier);
  furnishFair(rows,ground,null,tier,'1893',flags);
  assert.equal(flags.finish().length,0);
  const furnishings=furnishFair(rows,ground,null,tier,'1933',flags);
  await createFairDistricts([{year:'1933',buildings:sites}],ground,null,tier,flags);
  const meshes=flags.finish();
  const instances=()=>furnishings.meshes.filter(m=>m.name.startsWith('context:fair:furnishing:'))
    .reduce((n,m)=>n+m.count,0);
  const visit=(x,z)=>furnishings.update(0,{position:{x,z}});
  const [,e,n]=rows[0];
  visit(e,-n);
  const near=instances(), shown=meshes.filter(m=>m.visible).length;
  assert(near>0 && shown>0,'staffs and cloth near the camera');
  visit(1e6,1e6);
  assert.equal(instances(),0);
  assert(meshes.every(m=>!m.visible),'distant jump clears the cloth');
  visit(e,-n);
  assert.equal(instances(),near);
  assert.equal(meshes.filter(m=>m.visible).length,shown);
  let heads=0,anchors=0,italian=0;
  for(const mesh of meshes) {
    const {position,staff,cut,uv}=mesh.geometry.attributes;
    assert(position.array.every(Number.isFinite));
    let head;
    for(let i=0;i<cut.count;i++) {
      if(cut.getX(i)!==0)continue;
      const v=cut.getY(i);
      if(v===0) {
        heads++;
        head=i;
        if(uv.getX(i)>.5 && uv.getY(i)<.25) {
          assert(Math.abs(cut.getZ(i)-3.35)<.001);
          italian++;
        }
      }
      for(let j=0;j<3;j++) {
        const predicted=position.getComponent(head,j)+v*staff.getComponent(head,j);
        assert(Math.abs(position.getComponent(i,j)-predicted)<.0006,'straight fixed edge');
      }
      assert(cut.getZ(i)>0);
      assert(staff.getY(i)!==0 || Math.hypot(staff.getX(i),staff.getZ(i))>.01);
      anchors++;
    }
  }
  assert.equal(italian,2,'the Italian entrance has two free-flying ensigns');
  assert(heads>=rows.length+42 && anchors>heads*2);
  const shader={uniforms:{},vertexShader:'#include <beginnormal_vertex>\n#include <begin_vertex>'};
  meshes[0].material.onBeforeCompile(shader);
  const {uFairPhase,uGustClock,uTownWind}=shader.uniforms;
  const poles=rows.filter(r=>r[0]==='avenue_flag');
  assert.equal(poles.length,54);
  const staffRows=furnishings.footprints.filter(f=>f.id.startsWith('furnishing:'));
  assert.equal(staffRows.length,2*poles.length,'pole feet and triangular supports');
  for(let k=0;k<poles.length;k+=2) {
    const [,e,n,h,yaw]=poles[k], [,w,m,h2,yaw2]=poles[k+1];
    const projected=(x,height,angle)=>x+.38*height*Math.sin(angle*Math.PI/180);
    assert(e>w && h===h2 && Math.abs(n-m)<1);
    assert(projected(e,h,yaw)-projected(w,h2,yaw2)>2.8,'paired staffs leave central opening');
    const middle=(e+w)*.5;
    for(const foot of staffRows.slice(2*k,2*k+4)) {
      assert(foot.pts.every(([x])=>Math.abs(x-middle)>5),'clear central avenue');
    }
  }
  const cloth=meshes[0];
  assert(meshes.every(m=>m.castShadow===(tier==='full')));
  if(tier==='full') {
    const depth={uniforms:{},vertexShader:'#include <begin_vertex>'};
    cloth.customDepthMaterial.onBeforeCompile(depth);
    for(const key of ['uTownWind','uFairPhase','uGustClock'])
      assert.equal(shader.uniforms[key],depth.uniforms[key]);
    assert(depth.vertexShader.includes('transformed+=flutter'));
  }
  const tick=()=>{advanceGust(.04);syncGustUniform();flags.update(.04);};
  setMotionChoice('full');setTownWind({mps:0,fromDeg:270});tick();
  const calm=uFairPhase.value;
  setTownWind({mps:10,fromDeg:90});tick();
  assert(uFairPhase.value-calm>calm);
  assert(uTownWind.value.x<-.99);
  const held=[uFairPhase.value,uGustClock.value];
  flags.update(0);assert.deepEqual([uFairPhase.value,uGustClock.value],held);
  setMotionChoice('reduce');tick();assert.deepEqual([uFairPhase.value,uGustClock.value],held);
  setMotionChoice('full');tick();assert(uFairPhase.value>held[0]);
  console.log(tier,heads,'flags,',anchors,'fixed edge vertices');
}
