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
const THREE = await import('three');
const { createWalker, WALK } = await import('../renderers/web/js/walker.js');
const dataBase = new URL('../data/', import.meta.url);
const scene = JSON.parse(await readFile(new URL('scenes/1933.json', dataBase), 'utf8'));
const field = await loadHeightfield(scene.terrain_epoch);
const dry = (e, n) => field.contains(e, n) && field.sample(e, n) > field.meta.water_surface_m;
const terrain = { surfaceHeight: field.sample, walkHeight: field.sample, isWater: (e, n) => !dry(e, n) };
const move = { forward: 1, strafe: 0, yawDelta: 0, pitchDelta: 0, flying: false, clearLook() {} };
const {adopt1933}=await import('../renderers/web/js/adopt-1933.js');
const {disposeLoadedAsset,detailAssetPath}=await import('../renderers/web/js/scene-loader.js');
const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
const {MeshoptDecoder}=await import('three/addons/libs/meshopt_decoder.module.js');
const doc=JSON.parse(await readFile(new URL('context/1933.json',dataBase)));
const rows=doc.reused_structures;
assert(rows.length);
globalThis.self=globalThis;
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
// No browser texture transcode. Check actual published quantized geometry.
loader.register(parser=>({name:'KHR_texture_basisu',loadTexture:async index=>{
  const tag=parser.json.textures[index].extensions.KHR_texture_basisu;
  const image=parser.json.images[tag.source];
  assert(image.uri||Number.isInteger(image.bufferView));
  const texture=new THREE.Texture();
  texture.name=image.name??'';
  return texture;
}}));
const camera=new THREE.PerspectiveCamera(60,1,.05,500);
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function sample(rows,detail='full'){
  const plan={reused_structures:rows,reused_structure_ids:rows.map(r=>r.id)};
  const houses=adopt1933(plan,field.sample,null,detail);
  const city={group:new THREE.Group()};
  const requests=[],disposed=[];
  for(const {mesh} of houses.pieces)city.group.add(mesh);
  const loaded={loadDetailAsset(record,level){
    assert.equal(level,'light');
    return new Promise(resolve=>requests.push({resolve,record}));
  }};
  houses.visit({city,loaded,dispose(gltf){disposed.push(gltf);disposeLoadedAsset(gltf)}});
  city.group.updateMatrixWorld(true);
  function pose(e,n,h=4,dt=.05){
    camera.position.set(e,h,-n);
    city.update(dt,camera);
  }
  return {city,requests,disposed,pose,...houses};
}
function stairs(decks,meshes){
  for(const d of decks){
    const [e,n]=d.pts.reduce(([a,b],[x,y])=>[a+x/4,b+y/4],[0,0]);
    const ray=new THREE.Raycaster(new THREE.Vector3(e,d.y+.05,-n),new THREE.Vector3(0,-1,0));
    const hit=ray.intersectObjects(meshes,false)[0];
    assert(hit&&Math.abs(hit.point.y-d.y)<.01,d.id+' wrong height '+(hit?.point.y-d.y));
  }
}
for(const detail of ['light','full']){
  const h=sample(rows,detail);
  assert.equal(h.pieces.length,rows.length);
  assert.equal(h.footprints.length,rows.length);
  for(const {record} of h.pieces)assert(record.source_ids.length&&record.note&&!record.residents);
  stairs(h.decks,h.pieces.map(p=>p.mesh));
  const walker=createWalker({camera,terrain,decks:h.decks,spawn:scene.spawn});
  walker.setContextFootprints(()=>h.footprints);
  for(const row of rows){
    const [, ,x,,,,,flight]=row.front;
    if(!flight)continue;
    const [a,b,l,r,m,H,turn]=flight;
    const th=-row.rotation_deg*Math.PI/180,c=Math.cos(th),s=Math.sin(th);
    const xy=(u,v)=>[row.e+u*c-v*s,row.n+u*s+v*c];
    const v=(a+b)/2;
    const [e,n]=turn?xy(x+(turn+l)/2,a-m*r):xy(x+l+m*r,v);
    const [E,N]=turn?xy(x+(turn+l)/2,v):xy(x+Math.max(.36,l/2),v);
    walker.teleport({local_e:e,local_n:n,yaw_deg:Math.atan2(E-e,N-n)*180/Math.PI});
    const distance=Math.hypot(E-e,N-n);
    const st=walker.state;
    for(const direction of [1,-1]){
      const steps=Math.ceil(distance/.065);
      move.forward=direction;
      for(let i=0;i<steps;i++)walker.update(distance/steps/WALK.speed,move);
      const goal=direction===1?[E,N]:[e,n];
      assert(Math.hypot(st.e-goal[0],st.n-goal[1])<.07,row.id+' blocked');
      const target=direction===1&&l>=.34?H:0;
      if(l>=.34||direction<0)assert(Math.abs(st.groundY-field.sample(e,n)-target)<.01,row.id+' height');
    }
  }
  const row=rows[0];
  h.pose(0,0);
  assert(!h.requests.length);
  h.pose(row.e,row.n);
  assert(h.requests.length>0&&h.requests.length<=(detail==='light'?1:2));
  const candidate={scene:new THREE.Group()};
  h.pose(0,0);
  h.requests[0].resolve({gltf:candidate});
  await settle();
  assert(h.disposed.includes(candidate),'stale asset');
  assert(h.pieces.every(p=>p.mesh.visible));
  h.city.dispose();
  console.log(detail,rows.length,'houses',h.decks.length,'stair surfaces, walked both ways');
}
// No late attachment after teardown and no visible switch to the wrong phase.
for(const stale of [true,false]){
  const row=rows[0],h=sample([row]);
  h.pose(row.e,row.n);
  if(stale)h.city.dispose();
  const gltf={scene:new THREE.Group()};
  gltf.scene.userData={structure_id:row.id,phase_id:row.phase+'_wrong'};
  const warn=console.warn;let warnings=0;
  try{
    console.warn=()=>warnings++;
    h.requests[0].resolve({gltf});
    await settle();
  }finally{console.warn=warn}
  assert.equal(warnings,stale?0:1);
  assert.equal(h.disposed.length,1);
  assert(h.pieces[0].mesh.visible&&!gltf.scene.parent);
  h.city.dispose();
}
let triangles=0,roofs=0,tones=0,panels=0,sheets=0;
for(const row of rows){
  const s=JSON.parse(await readFile(new URL('sidecars/1904/'+row.id+'.json',dataBase)));
  assert.equal(row.asset,s.asset);assert.equal(row.phase,s.phase);
  const h=sample([row]),shell=h.pieces[0].mesh;
  h.pose(row.e,row.n);
  const [{resolve,record}]=h.requests;
  assert.equal(record.id,row.id);
  assert.equal(record.sidecar.phase,row.phase);
  assert.deepEqual(Object.keys(record.sidecar).sort(),['asset','asset_lods','id','phase']);
  const path=detailAssetPath(record,'light').replace(/^gltf\//,'web/');
  const bytes=await readFile(new URL('../assets/'+path,import.meta.url));
  const gltf=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  const original=[];
  gltf.scene.traverse(o=>{if(o.isMesh)original.push([o,o.material.name,o.material.map,o.material.normalMap])});
  resolve({gltf});await settle();
  assert(!shell.visible&&gltf.scene.parent===h.city.group,row.id);
  // Verify both street sides against the mapped polygon, independently
  // of the staircase hit checks. A north/south sign error flips the plan.
  for(const [u,v] of s.footprint.polygon){
    const p=new THREE.Vector3(u,0,-v).applyMatrix4(gltf.scene.matrixWorld);
    assert(row.pts.some(([e,n])=>Math.hypot(e-p.x,n+p.z)<.015),row.id+' flipped registration');
  }
  for(const [o,name,map,normal] of original){
    assert(!/tree|resident|person|figure/i.test(name));
    assert.equal(o.material.name,name);
    assert.equal(o.material.map,map);
    assert.equal(o.material.normalMap,normal);
    if(map)sheets++;
    if(o.material.userData.chiBrickBond)panels++;
    if(/slate|roof|sheet/.test(name))roofs++;
    if(o.geometry.attributes._tone){
      tones++;
      const {color,_tone}=o.geometry.attributes;
      assert.equal(color.count,_tone.count);
      assert(o.material.vertexColors&&Math.abs(color.getX(0)-_tone.getX(0))<.00001);
    }
    assert.equal(o.geometry.attributes._confidence.getX(0),1);
    triangles+=(o.geometry.index??o.geometry.attributes.position).count/3;
  }
  stairs(h.decks,[shell]);
  h.pose(row.e+190,row.n);
  assert(!shell.visible);
  h.pose(0,0,4,9);
  assert(shell.visible&&!gltf.scene.parent&&h.disposed.length===1,row.id+' restore');
  h.city.dispose();
}
assert(roofs>0&&tones>0&&sheets>0&&panels>0);
console.log({roofs,tones,sheets,panels});
console.log('Published GLBs',rows.length,'triangles checked',triangles);
