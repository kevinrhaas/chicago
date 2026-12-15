#!/usr/bin/env node
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {loadHeightfield} from './measure_anchors.mjs';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/three.module.js',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}',shortCircuit:true};if(s.startsWith('three/addons/'))return {url:new URL('addons/'+s.slice(13),'${vendor}').href,shortCircuit:true};return next(s,c);
}`),import.meta.url);
const T=await import('three');
import {readFile} from 'node:fs/promises';
const {house1933,visitGlessner1933}=await import('../renderers/web/js/glessner-1933.js');
const {houseFrame}=await import('../renderers/web/js/prairie-frame-1933.js');
const {detailAssetUrl,disposeLoadedAsset}=await import('../renderers/web/js/scene-loader.js');
const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
const {MeshoptDecoder}=await import('three/addons/libs/meshopt_decoder.module.js');
const id='glessner_house';
const sidecar=JSON.parse(await readFile(new URL('../data/sidecars/1933/glessner_house.json',import.meta.url)));
const field=await loadHeightfield('e1933_burnham_park');
const frame=houseFrame(id,(e,n)=>field.sample(e,n));
const transform=new T.Matrix4().makeRotationY(frame.theta).setPosition(...frame.at(0,0,0));
for(const detail of ['full','light']){
  const {pieces:[mesh]}=house1933({frame,detail});
  const g=mesh.geometry;
  assert(g.attributes.position.array.every(Number.isFinite));
  const inverse=transform.clone().invert(),v=new T.Vector3();
  for(let i=0;i<g.attributes.position.count;i++){
    v.fromBufferAttribute(g.attributes.position,i).applyMatrix4(inverse);
    assert(v.x<=56.61&&-v.z<=25.95&&v.y>=0&&v.y<=.2);
  }
  g.dispose();mesh.material.dispose();
}
globalThis.self=globalThis;
// Parse the actual meshes including quantization. Texture transcoding uses a
// browser worker, so provide an empty texture for each sheet in this CPU test.
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(()=>({name:'KHR_texture_basisu',loadTexture:async()=>new T.Texture()}));
const bytes=await readFile(new URL('../assets/web/glessner_house__as_built_1887.light.glb',import.meta.url));
const gltf=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
const camera=new T.PerspectiveCamera(60,1,.05,500);
function pose(u){
  camera.position.set(...frame.at(u,12,3));
  camera.lookAt(...frame.at(48,12,3));
  camera.updateMatrixWorld(true);
}
function sample(load,options={}){
  const batch=new T.BatchedMesh(2,8,12,new T.MeshBasicMaterial());
  const handle=batch.addGeometry(new T.PlaneGeometry());
  batch.addInstance(handle);batch.addInstance(handle);
  batch.userData.batchIndex=[id,'neighbor'];
  const buildings={group:new T.Group(),matrixOf:()=>transform,batches:[batch]};
  let requests=0,disposals=0,updates=0,release=0,nearHit=null;
  const loaded={registry:new Map([[id,{id,sidecar,version:options.version}]]),
    loadDetailAsset:async(record,profile)=>{
      requests++;assert.equal(profile,'light');
      const url=detailAssetUrl(record,profile,{sourceAssetLayout:true,assetBase:'https://test.example/assets/'});
      assert.equal(url.pathname,'/assets/web/glessner_house__as_built_1887.light.glb');
      return await load();
    }};
  const city={update(){updates++},dispose(){release++},pickAt(){return nearHit}};
  visitGlessner1933({loaded,buildings,city,dispose(g){disposals++;disposeLoadedAsset(g)},...options});
  return {batch,city,group:buildings.group,front(hit){nearHit=hit},
    counts(){return [requests,disposals,updates,release]}};
}
const done=()=>new Promise(resolve=>setImmediate(resolve));
const sample1=sample(()=>({gltf})),{city,batch,group}=sample1;
pose(500);
city.update(.1,camera);
assert.deepEqual(sample1.counts(),[0,0,1,0]);
pose(70);
city.update(.1,camera);city.update(.1,camera);
assert(batch.getVisibleAt(0));
await done();
assert.deepEqual(sample1.counts(),[1,0,3,0]);
assert.equal(group.children[0]===gltf.scene,true);
assert(!batch.getVisibleAt(0)&&batch.getVisibleAt(1));
let triangles=0,granite=0,panes=0,roof=0,materials=0;
gltf.scene.traverse(o=>{
  if(!o.isMesh)return;
  triangles+=o.geometry.index.count/3;
  materials++;
  if(o.material.userData.glessnerStone)granite++;
  if(o.material.userData.roofFilter)roof++;
  if(o.material.name==='glass'){
    panes+=o.geometry.attributes._pane.count;
    assert(o.material.userData.nightWindows);
    assert.equal(o.geometry.attributes._paneWin.count,panes);
  }
});
assert.equal(granite,5);assert.equal(roof,3);assert(panes>0);
assert.equal(triangles,198309);assert.equal(materials,31);
const hit=city.pickAt(new T.Vector2(),camera);
assert.equal(hit?.id,id);assert.equal(hit.record.sidecar.target_date,'1933-07-01');
assert(hit.distance>15&&hit.distance<30);
sample1.front({id:'nearer',distance:2});
assert.equal(city.pickAt(new T.Vector2(),camera).id,'nearer');
pose(410);
city.update(11,camera);assert(!batch.getVisibleAt(0));
city.update(2,camera);assert(batch.getVisibleAt(0)&&batch.getVisibleAt(1));
assert.equal(group.children.length,0);
city.dispose();assert.deepEqual(sample1.counts(),[1,1,5,1]);
for(const options of [{version:{label:'pre-v4'}},{lowMem:true,renderer:{extensions:{has:()=>false}}}]){
  const alt=sample(()=>null,options);
  pose(70);alt.city.update(1,camera);
  assert.deepEqual(alt.counts(),[0,0,1,0]);assert(alt.batch.getVisibleAt(0));
}
for(const early of ['teleport','dispose','textures']){
  const alt=sample(()=>({gltf:{scene:new T.Group()},texturesLost:['granite']}));
  pose(70);alt.city.update(.1,camera);
  if(early==='dispose')alt.city.dispose();
  if(early==='teleport'){pose(500);alt.city.update(.1,camera)}
  await done();
  assert.equal(alt.counts()[1],1);assert(alt.batch.getVisibleAt(0));
  assert.equal(alt.group.children.length,0);
}
console.log('Glessner 1933', {triangles,materials,granite,roof,panes});
