#!/usr/bin/env node
// T-4663. Check the coffee shop against the actual mainland route and shore.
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
const {coffeeShop}=await import('../renderers/web/js/coffee-shop-1933.js');
const read=async p=>JSON.parse(await readFile(new URL('../data/'+p,import.meta.url),'utf8'));
const doc=await read('context/1933.json');
const field=await loadHeightfield(doc.terrain_epoch);
const lagoon=await read('traces/fairgrounds/1933/lagoon-walks.json');
const line=name=>lagoon.features.find(f=>f.name===name).line;
const walk=line('Diorama and restaurant walk');
const bridge=doc.lagoon_bridges.find(b=>b.id==='venetian_bridge_1933');
const end=bridge.ends_m[0];
const sites=doc.fair_districts.flatMap(d=>d.buildings);
const side=([e,n])=>{
  const [a,b]=line('Venetian Bridge mainland landing walk').at(-2);
  return (n-end[1])*(a-end[0])-(e-end[0])*(b-end[1]);
};
assert.deepEqual(end,walk.at(-1));
// The liner entrance runs along edge 3 of part 3 in the Paris renderer.
const ship=sites.find(s=>s.id==='streets_paris').parts[3].pts;
assert.ok([ship[3],ship[4]].every(p=>side(p)>0));
assert.ok(sites.find(s=>s.id==='lagoon_lunch_room').parts[0].pts.every(p=>p[1]>-3745));
let first;
for(const detail of ['full','light']){
  const {mesh,record,footprint}=coffeeShop(field.sample,null,detail);
  const {position,color,aFairFinish,_confidence}=mesh.geometry.attributes;
  assert.equal(record.confidence,'reconstructed');
  assert.equal(footprint.id,record.id);
  assert.ok(footprint.pts.every(p=>side(p)<0),'right of a visitor leaving the bridge');
  for(const attr of [position,color,aFairFinish,_confidence]){
    assert.equal(attr.count,position.count);
    assert.ok(attr.array.every(Number.isFinite));
  }
  const triangles=position.count/3;
  assert.ok(triangles<(detail==='light'?4000:11000));
  if(first)assert.deepEqual(footprint,first);
  first=footprint;
  const [a,b]=walk.slice(-3), dx=b[0]-a[0], dy=b[1]-a[1];
  for(const [e,n] of footprint.pts){
    assert.ok(field.sample(e,n)>field.meta.water_surface_m,'shop is ashore');
    const offset=(dx*(n-a[1])-dy*(e-a[0]))/Math.hypot(dx,dy);
    assert.ok(offset>3,'clear the full six metre walk');
  }
  // Two views at eye level. Keep both selling bays open to the counters.
  for(const [e,n,tx,tn] of [[2170.956,-3778.243,2173.282,-3776.046],[2183.045,-3784.431,2180.848,-3782.105]]){
    const eye=new THREE.Vector3(e,field.sample(e,n)+1.67,-n);
    const dir=new THREE.Vector3(tx-e,0,n-tn).normalize();
    const hits=h=>new THREE.Raycaster(eye.clone().setY(eye.y-h),dir).intersectObject(mesh,false);
    const low=hits(.92),high=hits(0);
    assert.ok(low.length && high.length && high[0].distance>low[0].distance+.35,'open serving hatch');
  }
  console.log(detail,triangles,'coffee shop triangles, dry and clear of the walk');
}
