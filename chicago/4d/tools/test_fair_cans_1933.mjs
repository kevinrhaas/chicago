#!/usr/bin/env node
// The two-sided can needs a real opening, including at the distance switch.
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {readFile} from 'node:fs/promises';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);
const THREE=await import('three');
const {furnishFair}=await import('../renderers/web/js/fair-furnishings.js');
const data=JSON.parse(await readFile(new URL('../data/context/1933.json',import.meta.url)));
const row=data.fair_furnishings.find(([kind])=>kind==='can');
const [,e,n,h]=row;
assert.equal(h,.8);

for (const detail of ['light','full']) {
  const fair=furnishFair([row],()=>0,null,detail,'1933');
  const bins=fair.meshes.filter(m=>m.name.startsWith('context:fair:furnishing:can'));
  const down=new THREE.Vector3(0,-1,0);
  for (const distance of [2,50,200,2]) {
    fair.update(0,{position:{x:e+distance,z:-n}});
    const visible=bins.filter(m=>m.visible && m.count);
    assert.equal(visible.length,distance===200?0:1);
    if (!visible.length) continue;
    const [mesh]=visible;
    assert.equal(mesh.name.endsWith(':distant'),detail==='full' && distance===50);
    const {position,normal}=mesh.geometry.attributes;
    assert.ok(position.array.every(Number.isFinite));
    for (let i=0;i<normal.count;i++) assert.ok(Math.abs(new THREE.Vector3().fromBufferAttribute(normal,i).length()-1)<1e-5);
    const top=x=>new THREE.Raycaster(new THREE.Vector3(e+x,2,-n),down).intersectObject(mesh,false)[0].point.y;
    assert.ok(top(.19)>.72 && top(.19)<=h,'turned rim at the recorded height');
    assert.ok(top(0)>.15 && top(0)<.4,'recessed below the opening');
  }
  console.log(detail,'waste cans have a recessed opening and switch without duplicating');
}
