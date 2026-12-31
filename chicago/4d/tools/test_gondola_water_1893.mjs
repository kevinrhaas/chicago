// SPDX-License-Identifier: GPL-3.0-or-later
// T-4840. A stroke is fixed to the water, independent of subsequent steering.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/three.module.js',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  return s==='three'?{url:'${vendor}',shortCircuit:true}:next(s,c);
}`),import.meta.url);
const {fairWater1893}=await import('../renderers/web/js/fair-water-1893.js');
const doc=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url)));
const hook='outgoingLight = mix(outgoingLight, chiSky, clamp(chiF, 0.0, 0.70));';
for(const tier of ['full','light'])for(const kind of ['launch','gondola']){
  const site=doc.fair_boats.find(b=>b.kind===kind);
  const mesh={position:{x:site.e,z:-site.n},rotation:{y:0},visible:true};
  const camera={position:{...mesh.position}};
  const water={onBeforeCompile(){},customProgramCacheKey:()=>''};
  const update=fairWater1893(water,doc,[{mesh,site}],{visible:true},tier);
  const shader={fragmentShader:hook,uniforms:{}};
  water.onBeforeCompile(shader);
  const {uWakeCount,uOarDip}=shader.uniforms;
  assert.match(shader.fragmentShader,/uOarDip\[i\]/);
  assert.match(shader.fragmentShader,/palFine \* palChop/);
  const step=()=>{mesh.position.z-=.1;update(.1,camera);};
  update(.1,camera);
  assert.equal(uWakeCount.value,0,'boats at the stage do not row');
  step(); step();
  assert.equal(uWakeCount.value,1);
  const dip=uOarDip.value[0];
  if(kind==='gondola'){
    assert.ok(dip.w>0 && dip.x>site.e+site.width_m/2 && dip.y>mesh.position.z,'aft, starboard');
    const {x,y,z}=dip;
    step();
    assert.equal(dip.x,x);assert.equal(dip.y,y);assert.ok(dip.z>z);
    for(let i=0;i<28;i++)step();
    assert.ok(dip.y<y-2,'a fresh stroke lies farther along the track');
    // Visible service time, with a separate 50 ms ambient update. A
    // 1.4 m/s boat is still rowing through a slow half-second frame.
    const age=dip.z, wave=shader.uniforms.uPalTime.value;
    for(const elapsed of [.1,.5,0]){
      mesh.position.z-=1.4*elapsed;
      update(elapsed ? .05 : 0,camera,elapsed);
      assert.equal(uWakeCount.value,1);
    }
    assert.ok(Math.abs(dip.z-age-.6)<1e-8,'ring age follows the boat clock');
    assert.ok(Math.abs(shader.uniforms.uPalTime.value-wave-.1)<1e-8,'ambient motion retains its clock');
    const before=dip.z;
    mesh.position.z-=.5;
    update(.05,camera,3);
    assert.ok(Math.abs(dip.z-before-1)<1e-8,'service clock clamps long frames to one second');
  }else assert.equal(dip.w,0,'no oar on an electric launch');
  mesh.position.z+=15;
  update(.1,camera);
  assert.equal(uWakeCount.value,0,'relocating a boat clears the previous wake');
  step();step(); mesh.visible=false;
  update(.1,camera);
  assert.equal(uWakeCount.value,0);
}
console.log('PASS oar rings stay in place, renew along the track, and reset at relocation');
