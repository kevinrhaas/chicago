#!/usr/bin/env node
// T-4286. Real batches, flight geometry and conditions on local visitors.
import assert from 'node:assert/strict';
import { register } from 'node:module';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/')) return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);

const THREE=await import('three');
const {TreeInstances}=await import('../renderers/web/js/tree-instances.js');
const {createPlantVisitors,driftKind,fairFlowers}=await import('../renderers/web/js/plant-visitors.js');
const {applySeasonLook}=await import('../renderers/web/js/season.js');
const {uBranchVisit}=await import('../renderers/web/js/wind-gust.js');
const {YARD_PLANTS}=await import('../renderers/web/js/front-yards.js');
const scene=new THREE.Scene();
const eye=new THREE.Vector3(0,1.4,0);
const sun={precip:'none',windMps:2,tempF:74};
const {update,mesh,dispose}=createPlantVisitors(scene,{surfaceHeight:()=>0},()=>true);
const normals=mesh.geometry.attributes.normal;
assert.equal(normals?.count,mesh.geometry.attributes.position.count,'the loader sees the final vertex layout');
const day=(date,dt=1,weather=sun,hidden=false,hour=12,detail='full')=>{
  update(dt,eye,date,hour,weather,detail,hidden);
  if(!mesh.visible) return 0;
  const g=mesh.geometry,n=g.drawRange.count;
  assert(n>0 && n<=144*3);
  for(const key of ['position','normal','color']) {
    assert(g.attributes[key].array.subarray(0,n*3).every(Number.isFinite));
  }
  return n/3;
};
assert.equal(driftKind({speciesId:'populus_deltoides'},161,.3),'down');
assert.equal(driftKind({speciesId:'acer_saccharinum'},148,.4),'key');
assert.equal(driftKind({speciesId:'acer_saccharum'},148,.4),null);
assert.equal(driftKind({speciesId:'ulmus_americana'},120,.4),'pollen');
assert.equal(driftKind({speciesId:'ulmus_americana'},286,.4),'leaf');
assert.equal(driftKind({evergreen:true},286,.4),null);
assert.equal(driftKind({dead:'snag'},286,.4),null);

const july='1904-07-15';
applySeasonLook('summer',july);
assert.equal(day(july),0);
assert(day('1835-07-15')>0);
assert.equal(mesh.geometry.attributes.normal,normals,'the first visitor fills the original normal buffer');
assert.equal(day('1835-07-15',1,sun,false,22),0);
assert.equal(day('1835-07-15',1,{...sun,windMps:9}),0);
const woodMat=new THREE.MeshStandardMaterial(), leafMat=woodMat.clone();
const planner=new TreeInstances({level:'full'});
planner.add(YARD_PLANTS.rose,1,0,0);
const rig=await planner.build({woodMat,leafMat,season:{name:'summer',date:july}});
scene.add(rig.group);
rig.update(eye);
const n=day(july);
assert(n>0);
const rest=mesh.geometry.attributes.position.array.slice();
assert.equal(day(july,0),n);
assert.deepEqual(mesh.geometry.attributes.position.array,rest);
day(july,.1);
assert.notDeepEqual(mesh.geometry.attributes.position.array,rest);
assert(day(july,1,sun,false,12,'light')<n);
assert.equal(day(july,1,sun,true),0);
assert.equal(day(july,1,{...sun,precip:'rain'}),0);
assert.equal(day(july,1,{...sun,tempF:38}),0);
rig.setBare(()=>true);
assert.equal(day(july),0);
rig.setBare(null);
rig.group.visible=false;
assert.equal(day(july),0);
rig.group.visible=true;
assert(day(july)>0);
rig.dispose();
assert.equal(day(july),0);
scene.remove(rig.group);

// A landing bends only one real branch. The impulse releases when
// motion stops or the parent planting leaves the active scene.
const wood=new TreeInstances({level:'full'});
wood.add({speciesId:'ulmus_americana',h:[9,9],form:'gallery'},0,0,0);
const forest=await wood.build({woodMat,leafMat,season:{name:'summer',date:july}});
scene.add(forest.group);
forest.update(eye);
let bent=false;
for(let i=0;i<84;i++) {
  day(july,.5);
  if(uBranchVisit.value.w>0) bent=true;
}
assert(bent);
assert.equal(day(july,1,sun,true),0);
assert.equal(uBranchVisit.value.w,0);
applySeasonLook('fall','1871-10-15');
assert(day('1871-10-15')>0);
applySeasonLook('winter','1871-01-15');
assert.equal(day('1871-01-15'),0);
forest.dispose();
scene.remove(forest.group);
woodMat.dispose();leafMat.dispose();

// A fair head is packed relative to its receptacle. A moved instance
// must move its visitor even when the local template is cached.
applySeasonLook('summer','1933-07-15');
const geo=new THREE.BufferGeometry();
geo.setAttribute('position',new THREE.Float32BufferAttribute([.125,1,0],3));
geo.setAttribute('fairPlant',new THREE.Float32BufferAttribute([3,1],2));
geo.setAttribute('garden',new THREE.Float32BufferAttribute([1,1,524928,8389120],4));
const bed=new THREE.InstancedMesh(geo,new THREE.MeshBasicMaterial(),1);
for (const x of [1,2]) {
  bed.setMatrixAt(0,new THREE.Matrix4().makeTranslation(x,0,0));
  const found=[];
  fairFlowers(bed,eye,p=>found.push(p.toArray()));
  assert.deepEqual(found,[[x,1,0]]);
}
bed.dispose(); bed.material.dispose(); geo.dispose(); dispose();
assert(!mesh.parent);
console.log('PASS attached flower visitors, seasonal drift, weather, motion and unloading');

// The July program's native handle can be released while the seasonal
// replacement is linking. A subsequent poll must leave that handle alone.
const {installDisposalSafeCompilation}=await import('../renderers/web/js/program-warm.js');
const old={program:{},isReady(){
  assert(this.program,'must not poll a released WebGL shader');
  this.program=undefined;
  return false;
}};
const renderer={compile:()=>new Set([{}]),extensions:{has:()=>true},properties:{get:()=>({currentProgram:old})}};
installDisposalSafeCompilation(renderer);
assert.equal(await renderer.compileAsync(scene,null),scene);
assert.equal(old.program,undefined);
