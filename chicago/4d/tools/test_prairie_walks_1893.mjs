// SPDX-License-Identifier: GPL-3.0-or-later
// T-4271. Verify the rendered walks, stoops and elm positions on the July surface.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const THREE = await import('three');
const { addPrairieWalks } = await import('../renderers/web/js/prairie-walks-1893.js');
const { createPrairieHouses } = await import('../renderers/web/js/prairie-houses-1893.js');
const doc = JSON.parse(await readFile(new URL('../data/context/1893_downtown.json',import.meta.url)));
const {sample} = await loadHeightfield(doc.terrain_epoch);
const {footprints} = createPrairieHouses(doc.prairie_houses,sample,null,'full');
const plans = footprints.map(({id,pts}) => ({
  id, box:new THREE.Box2().setFromPoints(pts.map(p=>new THREE.Vector2(...p))),
}));
const down = new THREE.Vector3(0,-1,0);
let full;
for(const detail of ['full','light']) {
  const out = { doc, group:new THREE.Group(), census:{triangles:0} };
  const meshes = [];
  addPrairieWalks(out,sample,null,meshes,detail);
  assert.equal(meshes.length,1);
  const {position,normal,_confidence} = meshes[0].geometry.attributes;
  assert.ok(position.array.every(Number.isFinite));
  assert.ok(_confidence.array.every(v=>v===1));
  assert.equal(position.count/3,out.census.triangles);
  assert.ok(out.census.triangles<40000);
  for(let i=0;i<position.count;i++) {
    const e=position.getX(i), n=-position.getZ(i);
    const h=position.getY(i)-sample(e,n);
    assert.ok(Math.abs(h-.12)<.001 || Math.abs(h+.02)<.001);
    assert.ok(normal.getY(i)>-.001, 'Downward facing paving');
    if(normal.getY(i)>.9) {
      const p = new THREE.Vector2(e,n);
      for (const {id,box} of plans) assert.ok(!box.containsPoint(p),id);
    }
  }
  // The top surface must be continuous under every trunk. The same tree
  // should occupy exactly the same place in either detail tier.
  const stems=out.treeStems();
  assert.ok(stems.length>140 && stems.length===out.census.trees);
  if(full) assert.deepEqual(stems,full);
  full=stems;
  for(const {e,n,y} of stems) {
    const p=new THREE.Vector2(e,n);
    for (const {id,box} of plans) assert.ok(box.distanceToPoint(p)>4,id);
    assert.equal(y,sample(e,n));
    const hit=new THREE.Raycaster(new THREE.Vector3(e,y+1,-n),down).intersectObjects(meshes)[0];
    assert.ok(hit && Math.abs(hit.point.y-y-.12)<.02);
    assert.ok(Math.abs(n+3229)>2.5 && Math.abs(n+3629)>2.5);
  }
  console.log(detail, doc.prairie_walks.length, 'Prairie block faces,', out.census.triangles,
    'walk triangles and', stems.length, 'stems clear of', plans.length, 'house and stoop plans');
}
