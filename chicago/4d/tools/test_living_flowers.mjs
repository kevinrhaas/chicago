#!/usr/bin/env node
// Inspect the generated flower surfaces in the renderer's own units.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { blossom } from '../renderers/web/js/blossom.js';

function flower(shape, rank, spent, axis = [0,1,0]) {
  const points = [], faces = [];
  blossom(shape, [0,0,0], axis, 1, rank, (p, n, k, tissue) => {
    assert([...p,...n,k].every(Number.isFinite));
    assert(Math.abs(Math.hypot(...n) - 1) < 1e-6);
    return points.push({p,tissue}) - 1;
  }, (a,b,c) => faces.push([a,b,c]), true, spent);
  for (let i=0; i<faces.length; i+=2) {
    const [a,b,c]=faces[i];
    assert.deepEqual(faces[i+1],[c,b,a]);
    assert(new Set([a,b,c]).size===3);
    assert([a,b,c].every(idx=>points[idx]));
  }
  return points;
}
for(const shape of ['cup','umbel','head','single']) {
  for (const axis of [[1,0,0],[-1,0,0],[0,1,0],[0,0,1]]) {
    const points=flower(shape,.91,0,axis);
    assert.deepEqual(points,flower(shape,.91,0,axis));
    assert(points.some(v=>v.tissue===true),'pollen at the open flower');
    const dims=[0,1,2].map(i=>points.map(v=>v.p[i]));
    for(const row of dims) assert(Math.max(...row)-Math.min(...row)>.09);
  }
}
const radius=points=>Math.max(...points.map(({p})=>Math.hypot(p[0],p[2])));
assert(radius(flower('cup',.02,0)) < .6*radius(flower('cup',1,0)));
assert(!flower('cup',1,1).some(v=>v.tissue===true),'spent head has shed its pollen');

const vendor = new URL('../renderers/web/vendor/three-0.185.1/three.module.js',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  return s==='three'?{url:'${vendor}',shortCircuit:true}:next(s,c);
}`),import.meta.url);
const { fairFlowers }=await import('../renderers/web/js/fair-flowers-1893.js');
const { createFairFlowers }=await import('../renderers/web/js/fair-flowers-1933.js');
function inspect(g) {
  const {position,normal,fairPlant}=g.attributes;
  assert.equal(position.count,normal.count);
  assert.equal(position.count,fairPlant.count);
  for(const attr of Object.values(g.attributes)) assert(attr.array.every(Number.isFinite));
  for(let i=0;i<position.count;i+=3) {
    assert.equal(fairPlant.getX(i),fairPlant.getX(i+1));
    assert.equal(fairPlant.getX(i),fairPlant.getX(i+2));
  }
  return position.count/3;
}
for(const kind of ['flowerbed','urn','planter']) {
  const costs=[];
  for(const [light,close] of [[false,false],[true,true],[false,true]]) {
    const {body,petals}=fairFlowers(kind,null,light,close);
    costs.push(inspect(body)+(petals?inspect(petals):0));
    body.dispose(); petals?.dispose();
  }
  assert(costs[0]<costs[1] && costs[1]<costs[2]);
  console.log('1893',kind,'far, light, full',costs);
}
const costs=[];
for(const detail of ['light','full']) {
  const {meshes}=createFairFlowers([['planter',0,0,1,0,'#fec700']],()=>0,null,detail);
  const pot=meshes.find(m=>m.name.endsWith(':clay'));
  costs.push(inspect(pot.geometry));
  const colors=pot.geometry.attributes.garden;
  assert(colors.array.includes(1));
  for(const m of meshes) { m.dispose(); m.geometry.dispose(); }
  pot.material.dispose();
}
assert(costs[0]<costs[1]);
console.log('1933 planter light, full',costs);
console.log('PASS stable blossoms, seasonal tissue and intact fair plant surfaces');
