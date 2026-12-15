#!/usr/bin/env node
// Relight actual fair geometry in each graphics tier and check its life cycle.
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
const doc=JSON.parse(await readFile(new URL('../data/context/1933.json',import.meta.url)));
const {gradeAt,publishDaylight}=await import('../renderers/web/js/time-of-day.js');
const {windowGlowFor}=await import('../renderers/web/js/night-lights.js');
const {createHallOfScience}=await import('../renderers/web/js/hall-of-science-1933.js');
const {fairSearchlights,fairSpray,fairLight,fountainPhase,stepFountain}=
  await import('../renderers/web/js/fair-lighting-1933.js');
const {applyFairFinish}=await import('../renderers/web/js/fair-materials-1933.js');
const ground=()=>4;
const rows=doc.fair_furnishings.filter(([k])=>['standard','globe','speaker'].includes(k));
const required={
  time_fortune_1933:[3,4], firestone_1933:[8,13,14], sky_ride_1933:[12],
  bozo_1933:[7], lindy_loop_1933:[7], dance_ship_1933:[],
  midway_show_fronts:[7,11], carters_mystery_show:[4,7],
  general_motors:[9,10,11], havoline_thermometer:[6,11], hall_of_religion:[10],
};
const sites=doc.fair_districts.flatMap(d=>d.buildings).filter(b=>b.id in required);
const relight=el=>publishDaylight({grade:gradeAt(el)});
assert.equal(sites.length,Object.keys(required).length);
assert.equal(fairSearchlights([],ground),null);
assert.equal(fairSpray([],ground,'light'),null);

for(const tier of ['light','full']){
  relight(60);
  const pack=await createFairDistricts([{year:'1933',buildings:sites}],ground,null,tier,createFairFlags(null,tier));
  const seen=new Map();
  function inspect(mesh,idAt){
    const attr=mesh.geometry.getAttribute('aFairFinish');
    assert.ok(attr,mesh.name);
    for(let i=0;i<attr.count;i+=3){
      const id=idAt(i/3);
      const byte=attr.getX(i);
      assert.equal(byte,attr.getX(i+1));
      assert.equal(byte,attr.getX(i+2));
      assert.ok((byte&15)<10);
      if(!seen.has(id))seen.set(id,new Set());
      seen.get(id).add(byte>>4);
    }
    const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <emissivemap_fragment>'};
    mesh.material.onBeforeCompile(shader);
    assert.equal(shader.uniforms.uFairLight,fairLight);
    assert.equal(shader.uniforms.uFountain,fountainPhase);
    assert.match(shader.fragmentShader,/totalEmissiveRadiance/);
  }
  for(const {piece,pick} of pack.pieces)inspect(piece,i=>pick(i).id);
  for(const [id,roles] of Object.entries(required))for(const role of roles)
    assert.ok(seen.get(id).has(role),id+' missing '+role+' in '+[...seen.get(id)]);
  if(tier==='full')assert.ok(seen.get('dance_ship_1933').has(7),'pendants under the Dance Ship canopy');
  const [science]=createHallOfScience(doc.fair_landmark,ground,null,tier);
  inspect(science,()=>doc.fair_landmark.id);
  assert.ok(seen.get(doc.fair_landmark.id).has(5));
  const {meshes}=furnishFair(rows,ground,null,tier,'1933');
  for(const lamp of meshes.filter(m=>m.name.startsWith('context:fair:furnishing:'))){
    const kind=lamp.name.split(':').pop();
    applyFairFinish(lamp.geometry,lamp.material,kind);
    inspect(lamp,()=>kind);
    assert.equal(seen.get(kind).has(7),kind!=='speaker');
    assert.ok(seen.get(kind).has(0),'metal must stay dark');
  }
  const pools=meshes.find(m=>m.name==='context:fair:lamplight');
  const search=fairSearchlights(sites,ground),spray=fairSpray(sites,ground,tier);
  assert.equal(pools.count,rows.filter(([kind])=>kind!=='speaker').length);
  const lamps=rows.filter(([kind,e,n,h])=>kind==='standard' && e>2320 && e<2499 &&
    n>-2290 && n<-2270 && h<2);
  assert.equal(lamps.length,24,'paired low lamps at the Adler basins');
  assert.equal(search.count,20);
  assert.equal(new Set(Array.from({length:spray.count},(_,i)=>spray.instanceMatrix.array[i*16+14])).size,7);
  for(const m of [search,pools,spray]){
    assert.ok(m.instanceMatrix.array.every(Number.isFinite));
    assert.equal(m.material.depthWrite,false);
    assert.equal(m.material.uniforms.uFairLight,fairLight);
    assert.equal(m.visible,m===spray);
    assert.doesNotThrow(()=>m.raycast());
  }
  relight(0);
  assert.ok(fairLight.value>0&&fairLight.value<1);
  assert.equal(fairLight.value,windowGlowFor(gradeAt(0)));
  assert.ok(search.visible&&pools.visible);
  relight(-18);
  assert.equal(fairLight.value,1);
  const held=fountainPhase.value;
  setMotionChoice('reduce');stepFountain(.05);
  assert.equal(fountainPhase.value,held);
  setMotionChoice('full');stepFountain(.05);
  assert.ok(fountainPhase.value>held);
  relight(60);
  assert.equal(fairLight.value,0);
  assert.ok(!search.visible&&!pools.visible);
  for(const m of new Set([...meshes,...pack.pieces.map(p=>p.piece),science,search,spray])){
    m.geometry.dispose();m.material.dispose();m.dispose?.();
  }
  relight(-18);
  assert.ok(!search.visible&&!pools.visible,'disposed effects are detached');
  console.log(tier,'1933 lighting: fixture assignments, daylight, twilight, night, motion and disposal passed');
}
