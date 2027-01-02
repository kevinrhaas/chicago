#!/usr/bin/env node
// T-4388. Inspect the instanced buildings used in the July walk.
import assert from 'node:assert/strict';
import { register } from 'node:module';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`), import.meta.url);
const ctx = new Proxy({}, { get: () => () => ctx });
globalThis.document = {createElement: () => ({getContext: () => ctx})};
const {createLots1871, REACH} = await import('../renderers/web/js/lots-1871.js');
const T = await import('three');
const codes = [1, 2, 3, 5, 6, 7, 20, 21, 22, 23];
const row = ['test', 0, 0, 0, 2, 0, 0, 1000, [], codes.flatMap(k => [k, 0, 0, 0, 0]), []];
const close = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < .001,
  message + ' (' + actual + ' versus ' + expected + ')');

for (const detail of Object.keys(REACH)) {
  const lots = await createLots1871({doc:{lots:[row]}, detail});
  const item = code => lots.group.getObjectByName('lots-item-' + code);
  const show = (x = 0) => lots.update(0, {position:{x, z:0}});
  show();
  assert.equal(lots.stats.drawCalls, codes.length);
  assert.ok(lots.stats.triangles < 1176, 'one of each costs less than the old stepped buildings');
  for (const k of codes) {
    const mesh = item(k);
    assert.equal(mesh.count, 1);
    assert.equal(mesh.material, item(1).material);
    const g = mesh.geometry;
    assert.ok(g.attributes.position.count / 3 <= 180);
    for (const key of ['position','normal','color','uv']) assert.ok(g.attributes[key].array.every(Number.isFinite));
    g.computeBoundingBox();
    close(g.boundingBox.min.y, 0, 'foot at grade');
  }
  // Probe the actual outward face, ignoring the roof overhang and trim.
  function hit(code, from, direction) {
    const ray = new T.Raycaster(new T.Vector3(...from),new T.Vector3(...direction));
    return ray.intersectObject(new T.Mesh(item(code).geometry, item(code).material))[0]?.point;
  }
  for (const [code,w,d,front,back] of [[1,1.2,1.3,2.2,1.85], [2,3,2,2.2,1.7],
      [3,2.2,1.8,1.95,1.6], [22,4.9,3.7,2.45,1.95]]) {
    for (const f of [.03,.26,.51,.76]) {
      const z = d * (f - .5), y = front + (back - front) * f - .06;
      for (const sign of [-1,1])
        close(hit(code,[sign * 5,y,z],[-sign,0,0]).x, sign*w/2, 'closed sloping wall');
    }
  }
  for (const [code,w,d,h,rise] of [[5,1.6,1.3,.95,.45],[6,3.4,2.8,2.1,1.1],[23,3,3.2,2.2,1.1]]) {
    for (const sign of [-1,1]) {
      close(hit(code,[w*.24,h+rise*.22,sign*5],[0,0,-sign]).z, sign*d/2, 'continuous gable');
      assert.ok(!hit(code,[w*.36,h+rise*.7,sign*5],[0,0,-sign]), 'nothing pokes through the roof');
    }
  }
  // T-4946. Sample the lean-to just below the roof and down onto its top.
  for (const z of [-.29,.4,1.09]) {
    const center = 1.25 + Math.tan(.2) * (z - .4), half = .025 / Math.cos(.2);
    for (const sign of [-1,1])
      close(hit(7,[1 + sign,center - half - .001,z],[-sign,0,0])?.x,1 + sign*.5,'shelter side meets roof');
    close(hit(7,[1,2,z],[0,-1,0]).y,center + half,'no wall through shelter roof');
  }
  for (const sign of [-1,1]) {
    const y = 1.25 + sign * .7 * Math.tan(.2) - .025 / Math.cos(.2);
    close(hit(7,[1,y - .001,.4 + sign*.702],[0,0,-sign])?.z,.4 + sign*.7,'shelter end meets roof');
  }
  close(hit(7,[-.6,-1,-.6],[0,1,0]).y,0,'trough stands on ground');
  close(hit(7,[0,.4,2],[0,0,-1])?.z,-1.125,'open rear to front board');
  // T-4945. Probe the gap between the bench seat and the old floating back.
  const bench = item(20).geometry.boundingBox;
  close(bench.min.x,-.7,'bench left edge');
  close(bench.max.x,.7,'bench right edge');
  close(bench.min.z,-.175,'seat front');
  close(bench.max.z,.19,'back edge');
  close(hit(20,[0,1,0],[0,-1,0]).y,.475,'seat height');
  close(hit(20,[0,.75,1],[0,0,-1]).z,.15,'back rests on the uprights');
  for (const x of [-.6,.6]) {
    for (const y of [.001,.476,.54,.599,.75])
      close(hit(20,[x,y,1],[0,0,-1])?.z,.19,'upright reaches from grade to back');
  }
  assert.ok(!hit(20,[0,.54,1],[0,0,-1]), 'clear between uprights');
  close(hit(21,[6,3.4,2],[-1,0,0]).x,3.65,'cottage gable faces along alley');
  close(hit(21,[.6,1.48,-5],[0,0,1]).z,-2.78,'divided sash');
  close(hit(2,[0,1.5,-5],[0,0,1]).z,1,'open front, solid back');
  close(hit(2,[0,.12,-5],[0,0,1]).z,-.415,'sawn end faces the yard');
  show(REACH[detail].near + 15);
  assert.equal(lots.group.getObjectByName('lots-far').count, codes.length);
  assert.equal(lots.stats.drawCalls, 1);
  lots.setFire({minute:30,catchMinute:()=>0});
  show();
  assert.equal(lots.stats.drawCalls, 0);
  lots.setFire(null);
  show();
  assert.equal(lots.stats.drawCalls, codes.length);
}
console.log('1871 yard buildings pass on Full, Balanced and Light, including profiles, fire and distance.');
