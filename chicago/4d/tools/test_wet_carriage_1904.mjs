// SPDX-License-Identifier: GPL-3.0-or-later
// T-4841. Drive the real contact contract and weather uniforms through a wet and a dry street.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
const three = new URL('../renderers/web/vendor/three-0.185.1/three.module.js',import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s,c,next) {
  return s==='three' ? {url:'${three}',shortCircuit:true} : next(s,c);
}`),import.meta.url);
const T = await import('three');
const { createWetCarriage, wheelInPool } = await import('../renderers/web/js/wet-carriage-1904.js');
const { WALK_V2_CONTACTS } = await import('../renderers/web/js/hoof-contact-events.js');
const { WET_UNIFORMS } = await import('../renderers/web/js/rain-wet.js');
const water = WET_UNIFORMS.chiWetP.value;
const cfg = JSON.parse(readFileSync(new URL('../data/transport/driven/loops.json',import.meta.url)));
const row = cfg.rows.find(r => r.scene === '1904'), model = cfg.horse_models[row.horse_model];
assert(wheelInPool(-4,-21,1));
assert(!wheelInPool(-4,-21,0));
assert(!wheelInPool(0,0,1));

for (const coarse of [false,true]) {
  const group = new T.Group(), root = new T.Group(), eye = new T.Vector3(-1,1,-21);
  root.position.set(-4,0,-23);
  ['rear_left','rear_right','front_left','front_right'].forEach((side,i) => {
    const w = new T.Group(); w.name = 'vehicle_wheel_' + side;
    w.position.set(i%2 ? -.67 : .67,row.wheel_radii_m[i],i<2 ? -1.15 : 1.15); root.add(w);
  });
  let distance = 0, moving = true, ground = 0, speed = row.speed_m_s;
  const actor = { id:row.id, visible:true, assembly:{root}, get audioState(){
    const feet = WALK_V2_CONTACTS.contacts.map(({foot}) => [foot,{x:-3.4,y:.08,z:root.position.z+3.08}]);
    return { moving,speed,anchors:{hoof:{epoch:'trip',horses:[{id:'horse',
      distanceM:distance,strideM:model.stride_m,modelSha256:model.sha256,
      clipSha256:model.walk_clip_sha256,hooves:Object.fromEntries(feet)}]}} };
  } };
  const wet = createWetCarriage({group,coarse,heightAt:(e,n) => {
    assert(e < 0 && n > 0,'sample ground in ENU'); return ground;
  }});
  function drive(frames) {
    for (let k = 0; k < frames; k++) {
      if (moving) { distance += .05*speed; root.position.z += .05*speed; }
      wet.update(.05,eye,[actor]);
    }
  }
  water.set(0,0,0,0); drive(5);
  assert.equal(group.children.length,0,'no allocation on a dry street');
  water.set(1,0,0,0); drive(1);
  assert.equal(group.children.length,0,'no print on first sighting');
  drive(6);
  const [mesh] = group.children, g = mesh.geometry, a = g.attributes.centre;
  const live = () => Array.from({length:g.instanceCount},(_,i) => a.getW(i));
  assert.equal(a.count,coarse ? 70 : 156);
  assert(mesh.visible && live().every(v => v < 0),'wet film prints without spray');
  const z = a.getZ(0);
  drive(2); assert.equal(a.getZ(0),z,'a shoe impression stays at contact');
  water.y = 1; drive(6);
  assert(live().some((v,i) => v > 0 && a.getY(i) > .02),'airborne spray over standing water');
  assert.equal(group.children.length,1,'one shared batch');
  const held = a.array.slice();
  wet.update(.05,eye,[actor],{paused:true}); assert.deepEqual(a.array,held);
  moving = false; drive(8);
  assert(mesh.visible && live().every(v => v < 0),'water lands before prints fade');
  drive(36); assert(!mesh.visible);
  moving = true; ground = null; drive(8); assert(!mesh.visible,'no invented pavement');
  ground = 0; drive(6); assert(mesh.visible);
  water.x = 0; drive(1); assert(!mesh.visible && !g.instanceCount,'dry clears all effects');
  water.set(1,0,0,0); speed = 2.1; drive(9); assert(!mesh.visible,'walk phases excluded at the trot');
  speed = row.speed_m_s;
  for (const options of [{hidden:true},{reducedMotion:true},{}]) {
    drive(7); assert(mesh.visible);
    wet.update(Object.keys(options).length ? .05 : .3,eye,[actor],options);
    assert(!mesh.visible && !g.instanceCount,'no stale contacts after a discontinuity');
  }
  wet.dispose(); drive(6); assert.equal(group.children.length,0);
}
console.log('PASS T-4841 1904 wet carriage. Wheel pools, gait contacts, tier caps, stop, dry and disposal.');
