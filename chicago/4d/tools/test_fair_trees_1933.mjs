#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);
const THREE=await import('three');
const {createContext}=await import('../renderers/web/js/context.js');
const {createStreetTrees}=await import('../renderers/web/js/street-trees.js');
const dataBase=new URL('../data/',import.meta.url), sceneId='1933';
const terrain={surfaceHeight:()=>2,walkHeight:()=>2,isWater:()=>false};
globalThis.window={location:new URL('https://fixture.invalid/1933/')};
globalThis.createImageBitmap=async()=>({width:4,height:4,close(){}});
globalThis.fetch=async url=>String(url).startsWith('file:') && String(url).endsWith('.json')
  ? new Response(fs.readFileSync(url)) : new Response(new Uint8Array([1]));
for (const detail of ['full','light']) {
  const problems=[], opts={dataBase,sceneId,terrain,detail,problems};
  const city=await createContext(opts);
  const rows=city.doc.fair_furnishings.filter(r=>['elm','deciduous','poplar','conifer','cypress'].includes(r[0]));
  const stems=city.treeStems();
  assert.equal(stems.length,rows.length);
  for (const [i,[kind,e,n,h]] of rows.entries()) {
    const t=stems[i];
    assert.deepEqual([t.fairKind,t.e,t.n],[kind,e,n]);
    assert.ok(Math.abs(t.y+t.h-2-h)<1e-6);
    assert.equal(t.y>2,kind==='cypress');
  }
  const tubs=city.group.getObjectByName('context:fair:tree-tub');
  assert.equal(tubs.count,stems.filter(t=>t.fairKind==='cypress').length);
  const trees=await createStreetTrees({...opts,contextTrees:()=>stems});
  assert.deepEqual(problems,[]);
  const camera=new THREE.PerspectiveCamera();
  for(const [e,n] of [[2044.85,-3009],[1965,-2364],[1180,-6008]]) {
    camera.position.set(e,3.65,-n);
    trees.update(.016,camera);trees.settle();trees.update(.016,camera);
    const g=trees.stats.grown;
    assert.equal(g.stems,rows.length);
    assert.equal(g.archetypes,5);
    assert.ok(g.variants<=9 && g.drawCalls<=4); // T-4608: enough evergreens now for a second habit
    assert.ok(trees.stats.triangles>0);
  }
  // Look east from the first Adler pool. The maples fork below the hedge.
  // Their distant wood must reach the crown even after pruning fine twigs.
  camera.position.set(2327,3.65,2281.1);
  trees.update(.016,camera);trees.settle();trees.update(.016,camera);
  const wood=trees.group.getObjectByName('street-trees-far-wood');
  const matrix=new THREE.Matrix4(), box=new THREE.Box3(), variants=new Set();
  for(let i=0;i<wood.instanceCount;i++){
    if(!wood.getVisibleAt(i)) continue;
    wood.getMatrixAt(i,matrix);
    const [x,,z]=matrix.elements.slice(12,15);
    if(x<2370 || x>2440 || Math.abs(z-2281)>17) continue;
    const id=wood.getGeometryIdAt(i);
    wood.getBoundingBoxAt(id,box).applyMatrix4(matrix);
    assert.ok(box.max.y>4, `Adler maple at ${x}, ${z} stops ${box.max.y-2} m above grade`);
    variants.add(id);
  }
  assert.ok(variants.size>0,'expected distant maple wood along the pools');
  console.log(detail,stems.length,'grown trees',tubs.count,'tubs',trees.stats.grown.templateTriangles,'template triangles');
  trees.dispose();city.dispose();
}
