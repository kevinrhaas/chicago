#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/** Verify both fair walk surfaces against the compiled centimetre polygons. */
import {pavingData} from '../renderers/web/js/paving-data.js';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { execFileSync } from 'node:child_process';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/')) return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const THREE=await import('three');
const {fairWalks,finish1933Paving}=await import('../renderers/web/js/fair-walks.js');
const {createConfidenceView}=await import('../renderers/web/js/confidence.js');
const confidence=createConfidenceView();
const ground=(e,n)=>.04*e-.018*n;

// A square ring surrounding a paved court. Neither the four interior joins
// nor the diagonals dividing the ring into triangles should gain a face.
const ring={date:'1893-07-01',fair_walks:[
  {finish:'edging',en_cm:'0 0 400 0 400 400 0 400 42 42 358 42 358 358 42 358',
   triangles:'0 1 5 0 5 4 1 2 6 1 6 5 2 3 7 2 7 6 3 0 4 3 4 7'},
  {finish:'court',en_cm:'42 42 358 42 358 358 42 358',triangles:'0 1 2 0 2 3'}
]};
const sample=fairWalks(ring,ground,confidence,'light');
const edge=sample[0].geometry;
assert.equal(edge.index.count,24+4*6);
const {position,normal,color,uv}=edge.attributes;
for (let i=8; i<position.count; i+=4) {
  const top=new THREE.Vector3().fromBufferAttribute(position,i);
  const low=new THREE.Vector3().fromBufferAttribute(position,i+1);
  const next=new THREE.Vector3().fromBufferAttribute(position,i+2);
  const out=new THREE.Vector3().fromBufferAttribute(normal,i);
  assert.ok(out.dot(top.clone().sub(new THREE.Vector3(2,0,-2)))>0);
  assert.ok(low.clone().sub(top).cross(next.sub(top)).normalize().dot(out)>.999);
  assert.ok(low.y<ground(low.x,-low.z));
  assert.ok(color.getX(i)>color.getX(i+1));
  assert.ok(Math.abs(.105/8-Math.hypot(uv.getX(i)-uv.getX(i+1),uv.getY(i)-uv.getY(i+1)))<1e-6);
}
for (const m of sample) { m.geometry.dispose(); m.material.dispose(); }

for (const year of ['1893','1933']) {
  const doc=JSON.parse(await readFile(new URL('../data/context/'+year+'.json',import.meta.url)));
  // T-4377: render the compact 1893 layers in both modes. Compare the
  // resulting vertices and faces to the original text layers below.
  let delivered=doc;
  if (year==='1893') {
    const input=JSON.stringify(doc.fair_walks);
    const packed=execFileSync('python3',['-c',`
import json, sys
from pack_paving import pack_walk
print(json.dumps([pack_walk(layer) for layer in json.load(sys.stdin)]))
`],{cwd:new URL('./',import.meta.url),input,maxBuffer:8*1024*1024});
    assert.ok(packed.length<Buffer.byteLength(input),'packed 1893 layers must save bytes');
    delivered={...doc,fair_walks:JSON.parse(packed)};
    for (const [i,layer] of delivered.fair_walks.entries()) {
      assert.deepEqual(pavingData(layer),pavingData(doc.fair_walks[i]));
    }
  }
  for (const detail of ['light','full']) {
    const walks=fairWalks(delivered,ground,confidence,detail);
    assert.equal(walks.length,doc.fair_walks.length);
    for (const [index,{geometry,material}] of walks.entries()) {
      const {finish}=doc.fair_walks[index];
      const {coords,indices:faces}=pavingData(doc.fair_walks[index]);
      const {position,normal,_confidence}=geometry.attributes;
      for (const attr of Object.values(geometry.attributes)) {
        assert.equal(attr.count,position.count);
        assert.ok(attr.array.every(Number.isFinite));
      }
      assert.ok(_confidence.array.every(v=>v===1));
      // T-4609: a layer drawn only near the eye (1933's edging, reach-1933.js nearRange) keeps
      // every triangle but orders them by place, so the triangles are compared as a set.
      assert.ok(geometry.index.array.every(v=>v<position.count));
      const triangles=list=>{const out=[];for(let i=0;i+2<list.length;i+=3)out.push(list[i]+','+list[i+1]+','+list[i+2]);return out;};
      const drawn=new Set(triangles(geometry.index.array));
      assert.ok(triangles(faces).every(t=>drawn.has(t)));
      for (let i=0; i<coords.length/2; i++) {
        const e=coords[i*2]/100,n=coords[i*2+1]/100;
        assert.equal(position.getX(i),Math.fround(e));
        assert.equal(position.getZ(i),Math.fround(-n));
        assert.equal(position.getY(i),Math.fround(ground(e,n)+.082));
        assert.equal(normal.getY(i),1);
      }
      const added=(geometry.index.count-faces.length)/6;
      if (finish==='edging') {
        assert.ok(added>0);
        assert.ok(material.vertexColors);
        assert.equal(position.count,coords.length/2+4*added);
        console.log(year,detail,added,'exposed curb segments');
      } else assert.equal(added,0);
      const shader={...THREE.ShaderLib.standard, uniforms:{}};
      material.onBeforeCompile(shader);
      // T-4417: only the brick gutter and the old stone finishes have joints.
      const jointed=['edging','court','terrace','promenade'].includes(finish);
      assert.equal('fairBond' in shader.uniforms,jointed,finish);
      const plank=year==='1893' && finish.startsWith('plank_');
      assert.equal('fairBoardAxis' in shader.uniforms,plank,finish);
      if (plank) {
        assert.deepEqual(shader.uniforms.fairBoardAxis.value.toArray(),finish==='plank_ew'?[1,0]:[0,1]);
        assert.match(shader.fragmentShader,/fwidth\(board\)/);
        assert.match(material.customProgramCacheKey(),/fair-plank-1893/);
      }
      assert.ok(shader.vertexShader.includes('_confidence'));
      geometry.dispose();
      material.dispose();
    }
  }
}

// Simulate the browser texture load to exercise both sides of the street.
// Wheel paths belong to the carriageway alone, even in the same program
// cache as a ribbon of pavement.
const ribbons=['streets','south-side-sidewalks','leif_eriksen'].map(name=>{
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(10,12).toNonIndexed(),new THREE.MeshStandardMaterial());
  mesh.name='context:fair:'+name;
  confidence.patch(mesh.material);
  return mesh;
});
const apron=fairWalks({...ring,date:'1933-07-01'},ground,confidence,'full');
const loader=THREE.TextureLoader.prototype.loadAsync;
try {
  globalThis.document={};
  globalThis.window={location:new URL('http://localhost/renderers/web/')};
  THREE.TextureLoader.prototype.loadAsync=async()=>new THREE.Texture();
  await finish1933Paving([...ribbons,...apron],'full');
} finally {
  delete globalThis.document;
  delete globalThis.window;
  THREE.TextureLoader.prototype.loadAsync=loader;
}
assert.notEqual(ribbons[0].material.customProgramCacheKey(),ribbons[1].material.customProgramCacheKey());
for (const {geometry,material,name} of ribbons) {
  const road=!name.endsWith('sidewalks');
  const shader={...THREE.ShaderLib.standard, uniforms:{}};
  material.onBeforeCompile(shader);
  assert.equal(shader.fragmentShader.includes('wornTrack'),road);
  assert.equal(shader.uniforms.fairTint.value.r>0,name.endsWith('leif_eriksen'));
  assert.equal(geometry.hasAttribute('aAcross'),road);
  if (road) assert.deepEqual([...geometry.getAttribute('aAcross').array],[-1,1,1,-1,1,-1]);
  geometry.dispose();
  material.dispose();
}

// Fold the aggregate down the lip without rotating the Midway district
// away from its registered location. The apron also softens slab joints.
for (const {geometry,material} of apron) {
  const shader={...THREE.ShaderLib.standard, uniforms:{}};
  material.onBeforeCompile(shader);
  const {vertexShader,fragmentShader,uniforms}=shader;
  assert.ok(uniforms.fairTint.value.r>0);
  assert.equal(uniforms.fairBond.value.w,.58);
  assert.ok(vertexShader.includes('fairEN=vec2(position.x,-position.z)'));
  assert.ok(fragmentShader.includes('8.*vMapUv'));
  assert.ok(fragmentShader.includes('#define FAIR_MIDWAY'));
  const wear=fragmentShader.indexOf('float apron=');
  assert.ok(wear>=0 && wear<fragmentShader.indexOf('contrast-=.45*apron'));
  assert.ok(!fragmentShader.includes('wornTrack'));
  geometry.dispose();
  material.dispose();
}
