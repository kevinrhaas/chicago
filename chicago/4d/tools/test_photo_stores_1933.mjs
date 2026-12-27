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
const { lagoonBridge } = await import('../renderers/web/js/north-bridge-1933.js');
const read = async name => JSON.parse(await readFile(new URL('../data/'+name+'/1933.json',import.meta.url)));
const city = await read('context');
const ground = await loadHeightfield((await read('scenes')).terrain_epoch);
const world = ([e,n],h) => new THREE.Vector3(e,h,-n);
const spec=city.lagoon_bridges.find(b=>b.id==='venetian_bridge_1933');

// Test both inferred positions independently of the shop generator. Origins
// are in surveyed east/north. A seat and the corresponding objective must
// be visible from the bridge and have an unobstructed line between them.
const views=[
  [[2252.27,-3800.16], [2253.9960,-3805.8168], [2255.3495,-3805.4979]],
  [[2326.86,-3725.06], [2332.7878,-3725.0509], [2332.6465,-3726.5483]],
];
let walk;
for(const detail of ['light','full']) {
  const {mesh,deck,streets,rails}=lagoonBridge(spec,ground.sample,null,detail);
  if(walk) assert.deepEqual({deck,streets,rails},walk);
  walk={deck,streets,rails};
  for(const [eye,lens,seat] of views) {
    const at=(p,h)=>world(p,deck.y+h);
    const distance=(a,b)=>{
      const ray=new THREE.Raycaster(a,b.clone().sub(a).normalize());
      const hit=ray.intersectObject(mesh,false)[0];
      assert.ok(hit,'ray meets photo store');
      return hit.distance;
    };
    const face=at(seat,1.375), objective=at(lens,1.375);
    assert.ok(Math.abs(distance(face,objective)-face.distanceTo(objective))<.005,
      'camera faces the seat across a clear studio');
    assert.ok(Math.abs(distance(face,at(seat,0))-.646)<.005,'seat at sitting height');
    const behind=distance(face,face.clone().sub(objective).add(face));
    assert.ok(behind>.72 && behind<.92,'backdrop clear of seat');
    for(const point of [at(seat,.701),objective.lerp(face,-.062)]) {
      const p=at(eye,1.65);
      const recess=p.distanceTo(point)-distance(p,point);
      assert.ok(recess>=0 && recess<.32,'studio equipment visible through the display window');
    }
  }
  console.log(detail,'two Venetian Bridge photographic machines and seated sightlines');
  mesh.geometry.dispose();
  mesh.material.dispose();
}
