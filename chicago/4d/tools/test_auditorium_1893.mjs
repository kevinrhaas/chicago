// SPDX-License-Identifier: GPL-3.0-or-later
// T-4262. Exercise the generated tile boundaries and actual triangle ownership.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const THREE=await import('three');
const {createContext}=await import('../renderers/web/js/context.js');
const {loadHeightfield}=await import('./measure_anchors.mjs');
const dataBase=new URL('../data/', import.meta.url);
const field=await loadHeightfield('e1893_downtown');
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,
  isWater:(e,n)=>field.sample(e,n)<=field.meta.water_surface_m};
let full;
for(const detail of ['full','light']) {
  const original=globalThis.fetch;
  let city;
  try {
    globalThis.fetch=async url=>new Response(await readFile(url),{headers:{'content-type':'application/json'}});
    city=await createContext({sceneId:'1893_downtown',dataBase,terrain,detail});
  } finally { globalThis.fetch=original; }
  for(const batch of city.doc.batches) {
    // The downtown rows share one roadway (downtown-paving-1893.js); every other batch has its own.
    const strip=city.group.children.find(m=>m.name==='context:fair:'+(/^(prairie|south|indiana)_/.test(batch.id)||!batch.map_street?batch.id:'downtown_streets'));
    assert.ok(strip.material.map.isDataTexture && strip.material.normalMap.isDataTexture);
    const {position,uv}=strip.geometry.attributes;
    assert.equal(position.count,uv.count);
    for(let i=0;i<uv.count;i++) {
      assert.equal(uv.getX(i),position.getX(i)/8);
      assert.equal(uv.getY(i),-position.getZ(i)/8);
    }
  }
  const hall=city.group.children.find(m=>m.name==='context:fair:downtown:auditorium');
  assert.ok(hall.material.map.isDataTexture);
  const attrs=hall.geometry.attributes;
  assert.ok(attrs.position.count>10000);
  for(const attr of Object.values(attrs)) {
    assert.ok(attr.array.every(Number.isFinite));
    assert.equal(attr.count,attrs.position.count);
  }
  if(detail==='full')full=attrs.position.count;
  else assert.ok(attrs.position.count<full);
  // Wabash, Congress, Michigan and the tower. Require the exterior itself
  // to intercept the ray before it reaches the underlying mass.
  for(const [e,n,y,de,dn] of [[992,-1202,8,1,0],[1065,-1234,8,0,1],
                             [1118,-1194,8,-1,0],[1068,-1234,54,0,1]]) {
    const camera=new THREE.PerspectiveCamera(65,1,.05,300);
    camera.position.set(e,field.sample(e,n)+y,-n);
    camera.lookAt(e+de,camera.position.y,-n-dn);
    camera.updateMatrixWorld();
    const ray=new THREE.Raycaster();
    ray.setFromCamera({x:0,y:0},camera);
    const hit=ray.intersectObject(hall,false)[0];
    assert.ok(hit,'missing facade at '+[e,n,y]);
    const pick=city.pickAt({x:0,y:0},camera);
    assert.equal(pick.id,'auditorium_massing_1893');
    assert.ok(Math.abs(pick.distance-hit.distance)<.001);
  }
  console.log('1893',detail,'Auditorium',attrs.position.count/3,'triangles, four sightlines');
  city.dispose();
}
