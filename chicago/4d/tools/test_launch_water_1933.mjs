// SPDX-License-Identifier: GPL-3.0-or-later
// T-4842. The lagoon launches retain the service clock and the shared wake budget.
import assert from 'node:assert/strict';
import {register} from 'node:module';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const {lagoonBoats}=await import('../renderers/web/js/lagoon-boats-1933.js');
const {setMotionChoice}=await import('../renderers/web/js/motion.js');
for(const tier of ['full','light']){
  const fleet=lagoonBoats(()=>-2,null,tier);
  const launches=fleet.boats.filter(b=>b.wake);
  assert.equal(launches.length,8);
  assert.equal(new Set(launches.map(b=>b.wake.geometry)).size,1);
  for(const b of launches)if(b.car.stop)assert.ok(!b.wake.visible);
  const pos=launches[0].wake.geometry.attributes.position;
  assert.equal(pos.count,24*3);
  const initial=pos.array.slice(), lamps=fleet.shore.streaks;
  const {uShimmer,uPixel}=lamps.material.uniforms;
  setMotionChoice('full');
  fleet.fairService.update(.17);
  assert.notDeepEqual(pos.array,initial);
  const phase=uShimmer.value;
  assert.ok(Math.abs(phase-.17*.9)<1e-8,'spray and light paths advance together');
  fleet.fairService.update(0);
  for(const height of [400,800]){
    lamps.onBeforeRender({getDrawingBufferSize:()=>({y:height})},null,{projectionMatrix:{elements:[0,0,0,0,0,2]}});
    assert.equal(uPixel.value,1/height,'pixel scale follows the view');
    assert.equal(uShimmer.value,phase,'rendering another view leaves a held photo still');
  }
  const heights=new Set();
  for(let n=0;n<35;n++){
    fleet.fairService.update(.04);
    for(let i=0;i<pos.count;i++){
      const y=pos.getY(i);
      assert.ok(Number.isFinite(y)&&y>=0&&y<.4,'spray stays near the water');
      if(y>.05)heights.add(y);
    }
  }
  assert.ok(heights.size>50);
  setMotionChoice('reduce');
  const quiet=pos.array.slice(), still=uShimmer.value;
  fleet.update(.5);
  fleet.fairService.update(.25);
  assert.deepEqual(pos.array,quiet);
  assert.equal(uShimmer.value,still,'reduced motion holds glints even on an active ride');
  const {fragmentShader}=fleet.shore.streaks.material;
  assert.match(fragmentShader,/resolved\*\(2.1\*crest/);
  assert.match(fragmentShader,/uFairLight\*uFairGain/);
}
console.log('PASS moving launch spray, fixed wake geometry budget and filtered evening glints');
