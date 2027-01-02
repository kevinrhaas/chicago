#!/usr/bin/env node
import assert from 'node:assert/strict';
import { register } from 'node:module';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);
const {createHedges}=await import('../renderers/web/js/hedges-1933.js');
const {fairFlowers}=await import('../renderers/web/js/fair-flowers-1893.js');

// T-4775. In units of planted height, measure the foot and the upper
// shoulder independently. The foliage must spread beyond a compact foot
// without the taller sprays extending the envelope into the walk.
function silhouette(g, budget) {
  const p=g.attributes.position;
  assert.ok((g.index?.count??p.count)/3<=budget);
  for(const attr of Object.values(g.attributes)) assert.ok(attr.array.every(Number.isFinite));
  let foot=0, crown=0, radius=0, top=0;
  for(let i=0;i<p.count;i++) {
    const r=Math.hypot(p.getX(i),p.getZ(i)), y=p.getY(i);
    assert.ok(y>=0);
    if(y===0) foot=Math.max(foot,r);
    if(y>.76) crown=Math.max(crown,r);
    radius=Math.max(radius,r);
    top=Math.max(top,y);
  }
  assert.ok(top>.94&&top<1.17&&radius<.88,JSON.stringify({top,radius}));
  assert.ok(foot>.21&&foot<.48&&crown>foot+.09,JSON.stringify({foot,crown}));
  return crown;
}

let core;
for(const light of [true,false]) {
  const near=fairFlowers('shrub',null,light,true).body;
  const far=fairFlowers('shrub',null,light,false).body;
  assert.ok(silhouette(near,light?2709:5683)>.70);
  // Full covers the far mound with short leaves (plate 57). Light keeps its budget.
  silhouette(far,light?315:700);
  // The seven rooted clumps keep their shape as the
  // camera approaches, even though the close tier folds extra blades.
  const clumpVertices=7*5*5*3;
  assert.deepEqual(near.attributes.position.array.slice(0,3*clumpVertices),
    far.attributes.position.array.slice(0,3*clumpVertices));

  const {meshes}=createHedges([['shrub',0,0,1,0,null,0,0]],()=>0,null,light?'light':'full');
  assert.equal(meshes.length,2);
  const [body,sprays]=meshes.map(m=>m.geometry);
  assert.ok(silhouette(body,240)>.55);
  assert.ok(silhouette(sprays,light?330:996)>.76);
  const p=body.attributes.position;
  if(core) assert.deepEqual(core,p.array);
  core=p.array;
  // All sixteen panels close at one leader, displaced from the trunk.
  const apex=p.count-1;
  assert.ok(p.getX(apex)>.06);
  for(let i=p.count-64;i<p.count;i+=4) for(const j of [i+2,i+3]) {
    for(let k=0;k<3;k++) assert.ok(p.getComponent(j,k)===p.getComponent(apex,k));
  }
  console.log(light?'light':'full','1893 and 1933 shrub crowns, roots and face budgets checked');
}
