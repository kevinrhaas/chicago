#!/usr/bin/env node
// Match the tread elevations in the 1886 master, then actually walk them in 1933.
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
const {loadHeightfield}=await import(new URL('tools/measure_anchors.mjs',root));
const {createWalker,footprintsFrom}=await import(new URL('renderers/web/js/walker.js',root));
const data=f=>JSON.parse(fs.readFileSync(new URL('data/'+f+'.json',root)));
const scene=data('scenes/1933'),field=await loadHeightfield(scene.terrain_epoch);
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,
  isWater:(e,n)=>!field.contains(e,n)||field.sample(e,n)<=field.meta.water_surface_m};
const {houseFrame}=await import('../renderers/web/js/prairie-frame-1933.js');
const id='keith_house_1808_prairie',ground=field.sample;
const frame=houseFrame(id,ground);
const {house1933}=await import('../renderers/web/js/keith-1933.js');
const core=footprintsFrom([{id,sidecar:data('sidecars/1933/'+id)}]);
assert(core.length>0);
// Read the master stone surfaces directly. A labelling or mesh change
// must not leave the walker climbing a second invisible flight.
const glb=fs.readFileSync(new URL('assets/gltf/'+id+'__as_built_1886.glb',root));
const end=20+glb.readUInt32LE(12);
const gltf=JSON.parse(glb.subarray(20,end));
function values(i) {
  const a=gltf.accessors[i],v=gltf.bufferViews[a.bufferView];
  const T={5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType];
  return new T(glb.buffer,glb.byteOffset+end+8+(a.byteOffset??0)+(v.byteOffset??0),
    a.count*(a.type==='VEC3'?3:1));
}
const levels=new Set();
for(const p of gltf.meshes.flatMap(m=>m.primitives)) {
  if(gltf.materials[p.material].name!=='stoop_stone')continue;
  const xyz=values(p.attributes.POSITION),indices=values(p.indices);
  for(let i=0;i<indices.length;i+=3) {
    const tri=[0,1,2].map(k=>indices[i+k]*3);
    const x=tri.map(v=>xyz[v]),h=tri.map(v=>xyz[v+1]),y=tri.map(v=>-xyz[v+2]);
    if(Math.max(...h)-Math.min(...h)>.0001 || Math.min(...x)<34.68 ||
        Math.max(...x)-Math.min(...x)<.27 || Math.min(...y)>5 || Math.max(...y)<6.7)continue;
    levels.add([Math.round(1e3*Math.max(...x)),Math.round(1e3*h[0])].join('/'));
  }
}
for(let i=1;i<=12;i++)assert(levels.has((38979-(i-1)*280)+'/'+Math.round(i*1000/6)));
for(const detail of ['full','light']) {
  const {footprints,decks,pieces,source_ids}=house1933({frame,ground,detail,id});
  for(const key of source_ids)assert(data('sources/'+key));
  assert.equal(pieces.length,1);
  const position=pieces[0].geometry.attributes.position;
  assert(position.array.every(Number.isFinite));
  assert(position.count/3<5000);
  assert.equal(decks.length,24);
  assert.equal(new Set(decks.map(d=>d.id)).size,24);
  for(const d of decks)for(const [e,n] of d.pts)assert(Math.abs(ground(e,n)-frame.base)<.001);
  const walker=createWalker({camera:new THREE.PerspectiveCamera(),terrain,
    footprints:core,decks,spawn:scene.spawn});
  walker.setContextFootprints(()=>footprints);
  const {state:s}=walker;
  const move={forward:1,strafe:0,yawDelta:0,pitchDelta:0,flying:false,clearLook(){}};
  const heights=new Set();
  function start(x,y) {
    const [local_e,local_n]=frame.xy(x,y);
    walker.teleport({local_e,local_n});
  }
  function walk(x,y,h) {
    const [e,n]=frame.xy(x,y);
    for(let i=0;i<520 && Math.hypot(e-s.e,n-s.n)>.029;i++) {
      s.yaw=Math.atan2(s.e-e,n-s.n);
      walker.update(.01,move);
      heights.add(Math.round((s.groundY-frame.base)*1000));
    }
    const err=Math.hypot(e-s.e,n-s.n);
    assert(err<.03,'blocked '+[x,y,err,s.e-e,s.n-n]);
    assert(Math.abs(s.groundY-frame.base-h)<.001,h+' '+(s.groundY-frame.base));
  }
  start(43,5.85);
  walk(35.6,5.85,2);
  walk(35.6,8.7,2);
  walk(35.1,8.7,2);
  walk(35.6,8.7,2);
  walk(35.6,5.85,2);
  walk(43,5.85,0);
  for(let i=1;i<=12;i++)assert(heights.has(Math.round(i*1000/6)));
  start(43,-3.49);
  walk(32.45,-3.49,1.65);
  walk(43,-3.49,0);
  start(40,-.53);
  walk(22,-.53,0);
  walk(4,-.53,0);
  walk(-.73,-.53,0);
  console.log(detail,'Keith and Wheeler, up and down, including loggia',position.count/3,'triangles');
}
