// SPDX-License-Identifier: GPL-3.0-or-later
// T-4691..3. CPU tests with the repository's Three, authoring rig and shader hooks.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import fs from 'node:fs/promises';
const root = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', root);
registerHooks({ resolve(s, ctx, next) {
  if (s === 'three') return { url:new URL('three.module.js', vendor).href, shortCircuit:true };
  return next(s,ctx);
}});
const T = await import('three');
const { GLTFLoader } = await import(new URL('addons/loaders/GLTFLoader.js',vendor));
const { MeshoptDecoder } = await import(new URL('addons/libs/meshopt_decoder.module.js',vendor));
globalThis.self ??= globalThis;
const js = name => import(new URL('renderers/web/js/'+name+'.js',root));
const { createTwistTransition, createHumanLife } = await js('human-life');
globalThis.location = { search:'?momentum=1' };
const trial = await import(new URL('renderers/web/js/human-life.js?on',root));
const bytes = await fs.readFile(new URL('assets/humans/web/c4d_fixture.lod1.glb', root));
// Node needs only bones. Leave the file on disk untouched and strip
// material references in a private copy of the GLB JSON chunk.
const jsonLength=bytes.readUInt32LE(12);
const document=JSON.parse(bytes.subarray(20,20+jsonLength).toString('utf8'));
for(const m of document.meshes) for(const prim of m.primitives) delete prim.material;
const data=Buffer.from(JSON.stringify(document));
assert(data.length<=jsonLength);
bytes.fill(32,20,20+jsonLength); data.copy(bytes,20);
const rig = async (make) => {
  const {scene} = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  const actor = new T.Group();
  actor.add(scene); actor.updateMatrixWorld(true);
  const life = make({scene,id:'study'}); assert(life?.bound);
  const pelvis=scene.getObjectByName('pelvis'), rest=pelvis.quaternion.clone();
  const axis=new T.Vector3(0,1,0).applyQuaternion(pelvis.parent.getWorldQuaternion(new T.Quaternion()).invert());
  return (dt, walking, busy=false) => {
    life.unwind();
    // Apply the same hip turn to the skeleton and the gait metadata.
    pelvis.quaternion.copy(rest).premultiply(new T.Quaternion().setFromAxisAngle(axis,walking ? .095 : 0));
    life.apply(dt, { root:actor, state:walking?'walking':'standing', busy,
      gait:{ weight:+walking, speed:1.3, speedNow:walking?1.3:0, pelvisYaw:walking ? .095 : 0 } });
    actor.updateMatrixWorld(true);
    return ['spine_03','foot_l','foot_r'].map(n=>scene.getObjectByName(n).getWorldQuaternion(new T.Quaternion()));
  };
};
for (const hz of [30,60,120]) {
  const damp = createTwistTransition(), dt = 1/hz;
  assert.equal(damp(.03,dt,true,0,true),0);
  assert.equal(damp(.04,dt,true,0,true),0);
  const x = damp(0,dt,false,0,true);
  assert(x > .04 && x < .052);
  assert.equal(damp(0,0,false,0,true),x);
  for (let i=0;i<hz;i++) damp(0,dt,false,0,true);
  assert.equal(damp(0,dt,false,0,true),0);
  assert(damp(.04,dt,true,50,true)<0);
  assert.equal(damp(.04,dt,true,50,false),0);
  const before = await rig(createHumanLife), after = await rig(trial.createHumanLife);
  let peak=0, maxA=0, maxB=0, prevA=null, prevB=null;
  for (let i=0;i<hz;i++) {
    const walking = i < hz/3, busy = i > .75*hz;
    const a=before(dt,walking,busy), b=after(dt,walking,busy);
    for (const j of [1,2]) assert(a[j].angleTo(b[j])<1e-6,'foot changed');
    if (prevA && i>=hz/3 && i<hz*.7) {
      maxA=Math.max(maxA,prevA.angleTo(a[0]));
      maxB=Math.max(maxB,prevB.angleTo(b[0]));
    }
    prevA=a[0]; prevB=b[0];
    const delta=a[0].angleTo(b[0]);
    if (walking || busy) assert(delta<1e-6);
    peak=Math.max(peak,delta);
  }
  assert(maxB < maxA*.4, 'stop should reduce the largest frame-to-frame jump');
  console.log(hz+' Hz largest stop step, degrees (baseline, trial)',(maxA*180/Math.PI).toFixed(3),(maxB*180/Math.PI).toFixed(3));
  assert(peak > .001 && peak < .12);
  console.log(hz+' Hz peak chest difference (degrees)', (peak*180/Math.PI).toFixed(3));
}

const { cheapenGlass } = await js('glass');
const { reflectPrairie, bakeFronts } = await js('prairie-reflection');
const { publishDaylight } = await js('time-of-day');
const glass=cheapenGlass(new T.MeshPhysicalMaterial({transmission:1}), 'dark');
const box = new T.BoxGeometry(4, 12, 12);
const entries = new Map([
  ['glass',{material:glass,entries:[{record:{id:'glessner_house'}}]}],
  ['wall',{material:new T.MeshStandardMaterial(),entries:['brick','lime'].map((id,i)=>({
    record:{id},base:i?[.1,.2,.3]:[.4,.2,.1],factors:[1,1,1],geo:box
  }))}],
]);
const places = new Map([['brick',new T.Matrix4().makeTranslation(1418,8,3223)],['lime',new T.Matrix4().makeTranslation(1428,8,3223)]]);
assert.equal(bakeFronts(entries,new Map()),null);
const conf={enabled:false}, pane=reflectPrairie(entries,places,conf);
const shader={uniforms:{},vertexShader:'',fragmentShader:'#include <opaque_fragment>'};
glass.onBeforeCompile(shader);
assert(shader.fragmentShader.includes('uPrairieFronts'));
const map=shader.uniforms.uPrairieFronts.value;
const idx=4*(Math.floor((8+2)*2.5)*256+Math.floor((3223-3178)*2.5));
assert.deepEqual([...map.image.data.slice(idx,idx+3)],[102,51,26]);
assert.equal(map.image.data.length,98304);
assert.equal(shader.uniforms.uPrairieSun.value,1);
conf.enabled=true; assert.equal(shader.uniforms.uPrairieSun.value,0);
conf.enabled=false; publishDaylight({grade:{sunK:0,fillK:0}});
assert.equal(shader.uniforms.uPrairieSun.value,0);
let disposed=false; map.addEventListener('dispose',()=>{disposed=true;});
pane.dispose(); assert(disposed);
const { clarkPier, patchRiverWater }=await js('river-water-1871');
const doc={bridges:[{id:'clark',center:[23,30],name:'Clark Street'}],
  walk_decks:[{id:'clark',kind:'bridge',axis_endpoints:[[23,52],[23,8]]}]};
assert.equal(clarkPier(null),null);
assert.equal(clarkPier({bridges:doc.bridges}),null);
assert(clarkPier(doc).equals(new T.Vector4(23,-30,1,0)));
for(const enabled of [false,true]){
  globalThis.location.search=enabled?'?pierFlow=1':'';
  const mat=new T.MeshStandardMaterial();
  let city=null;
  const river=patchRiverWater(mat,{city:()=>city, confidence:conf});
  const sh={uniforms:{},fragmentShader:'varying vec3 vChiWorld; chiCloudRefl #include <opaque_fragment>'};
  mat.onBeforeCompile(sh); river.update(1);
  assert.equal(sh.fragmentShader.includes('chiPierSlope'),enabled);
  assert.equal(mat.customProgramCacheKey().includes('pier-flow'),enabled);
  if(!enabled) continue;
  assert.equal(sh.uniforms.uChiFlow.value,0);
  city={doc};river.update(.1);assert.equal(sh.uniforms.uChiFlow.value,1);
  river.setClouds(false);river.update(.1);assert.equal(sh.uniforms.uChiFlow.value,0);
  river.setClouds(true);conf.enabled=true;river.update(.1);assert.equal(sh.uniforms.uChiFlow.value,0);
  conf.enabled=false;city=null;river.update(.1);assert.equal(sh.uniforms.uChiFlow.value,0);
}
console.log('Street realism controls pass');
