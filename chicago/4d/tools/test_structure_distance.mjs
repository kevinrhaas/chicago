#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
import {register} from 'node:module';
import assert from 'node:assert/strict';
register('./horse_support_vendor_loader.mjs', import.meta.url);
const T = await import('three');
const {weather, STRUCTURE_FADE_M} = await import('../renderers/web/js/weathering.js');
const [near, far] = STRUCTURE_FADE_M;
assert(near > 0 && far > near);
for (const preset of ['structure', 'structure1871', 'rolling', 'goods', 'street', 'heap']) {
  const m = weather(new T.MeshStandardMaterial(), preset);
  const shader = {...T.ShaderLib.standard, uniforms: {}};
  m.onBeforeCompile(shader);
  const s = shader.fragmentShader;
  assert(s.includes('vec4 wB = wxTap('));
  if (preset.startsWith('structure')) {
    const branch = s.indexOf('if (wxRange < ' + far.toFixed(1) + ')');
    assert(branch > 0 && s.includes('smoothstep(' + near.toFixed(1) + ', ' + far.toFixed(1) + ', wxRange)'));
    assert(s.indexOf('dFdx(wxFineUV)') > 0 && s.indexOf('dFdx(wxFineUV)') < branch);
    assert(s.indexOf('textureGrad(uWxGrime') > branch && !s.includes('vec4 wF = wxTap'));
    const {data} = shader.uniforms.uWxGrime.value.image;
    const mean = [0,0,0,0];
    data.forEach((v,i) => {mean[i%4] += v;});
    const fallback = /vec4 wF = vec4\(([^)]+)\)/.exec(s)[1].split(',').map(Number);
    mean.forEach((v,i) => assert(Math.abs(v*4/data.length/255 - fallback[i]) < .0001));
  } else assert(!s.includes('wxRange') && s.includes('vec4 wF = wxTap'));
  m.dispose();
}
console.log('Structure wear keeps broad grime, fades fine detail and leaves vehicles and cargo unchanged');
