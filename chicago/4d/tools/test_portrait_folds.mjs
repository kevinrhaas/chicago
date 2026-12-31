// SPDX-License-Identifier: GPL-3.0-or-later
// T-4706. node tools/test_portrait_folds.mjs. See portrait_folds_study.html
// for the actual fitted human shader on two reconstructed adult models.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const web = new URL('../renderers/web/', import.meta.url);
registerHooks({ resolve(id, context, next) {
  if (id === 'three') return { url:new URL('vendor/three-0.185.1/three.module.js',web).href, shortCircuit:true };
  return next(id,context);
}});
const T = await import('three');
const { skinCurvature, skinLightUniforms } = await import(new URL('js/skin-light.js',web));
const api = globalThis.__chicago4d = {
  device:{ ultraEligible:true, touch:false }, bootDetail:'full', detail:'full',
  renderer:{ xr:{ isPresenting:false } }, confidence:{ enabled:false }
};
const rest = new T.Matrix4();
function ring(lift, sharedIndex) {
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute([
    0,0,0, 1,0,lift, 0,1,lift, -1,0,lift, 0,-1,lift
  ],3));
  geometry.setIndex(sharedIndex ?? [0,1,2, 0,2,3, 0,3,4, 0,4,1]);
  geometry.computeVertexNormals();
  const curvature = skinCurvature(geometry,rest);
  assert.equal(curvature,skinCurvature(geometry,rest));
  return geometry;
}
const { chiFoldOn } = skinLightUniforms();
assert.equal(chiFoldOn.value,1);
for (const lift of [0,-0.5]) assert.ok(ring(lift).attributes.chiFold.array.every(v => v === 0));
const bowl = ring(0.5);
const a = bowl.attributes.chiFold;
assert.ok(a.normalized && a.array.BYTES_PER_ELEMENT === 1);
assert.ok(a.getX(0) > 0.3 && a.getX(0) <= 1);
assert.equal(ring(0.5,bowl.index).attributes.chiFold.array,a.array);
for (const [object,key,alternate] of [
  [api.device,'touch',true], [api.device,'ultraEligible',false], [api,'bootDetail','balanced'],
  [api,'detail','light'], [api.confidence,'enabled',true], [api.renderer.xr,'isPresenting',true]
]) {
  const saved = object[key];
  object[key] = alternate;
  assert.equal(chiFoldOn.value,0,key);
  object[key] = saved;
  assert.equal(chiFoldOn.value,1,key);
}
api.device.touch = true;
const phone = ring(0.5);
assert.equal(phone.attributes.chiFold,undefined);
assert.deepEqual(phone.attributes.chiCurv.array,bowl.attributes.chiCurv.array);
console.log('Portrait folds: recessed, flat and raised surfaces, shared storage, mobile and live mode controls passed.');

// T-4325: compare the fast bind-pose lengths with the original scaled
// lengths on oblique edges, including a seam twin. Shared buffers must
// keep the same stored curvature and folds for indexed and loose faces.
api.device.touch = false;
for (const indexed of [false, true]) {
  const g = new T.BufferGeometry();
  const p = [[0,0,0], [.03,.04,0], [.01,.04,.07], [0,0,0], [0,0,1e-6], [.04,.05,.09]];
  const n = [[0,0,1], [1,0,0], [0,1,0], [0,1,0], [0,0,1], [1,0,0]];
  g.setAttribute('position',new T.Float32BufferAttribute(p.flat(),3));
  g.setAttribute('normal',new T.Float32BufferAttribute(n.flat(),3));
  if (indexed) g.setIndex([0,1,2,3,4,5]);
  const k = skinCurvature(g,rest);
  const pts = p.map(x=>x.map(Math.fround)), raw = new Float32Array(6), rise = new Float32Array(6);
  for (let i=0;i<6;i++) {
    let count = 0;
    // Keep the 01, 12, 20 edge accumulation order in the float arrays.
    for (const neighbour of [[1,2],[0,2],[1,0]][i%3]) {
      const j = i-i%3+neighbour;
      const delta = pts[j].map((x,c)=>x-pts[i][c]), length = Math.hypot(...delta);
      if (length < 1e-5) continue;
      raw[i] += Math.hypot(...n[j].map((x,c)=>x-n[i][c]))/(length*1000);
      rise[i] += Math.max(0,delta[n[i].indexOf(1)]/length-0.012);
      count++;
    }
    raw[i] /= count;
    rise[i] = Math.min(1,rise[i]*6/count);
  }
  for (let i=0;i<6;i++) {
    const start = i-i%3, j = start+(i+1)%3, h = start+(i+2)%3;
    assert.equal(k.getX(i),Math.fround(.5*raw[i]+.25*Math.fround(raw[j]+raw[h])));
    assert.equal(g.attributes.chiFold.array[i],Math.round(255*(.4*rise[i]+.3*Math.fround(rise[j]+rise[h]))));
  }
}
console.log('Skin curvature and folds match scaled lengths on bind triangles and seams.');
