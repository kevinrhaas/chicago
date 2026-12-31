#!/usr/bin/env node
// The 1871 smooth sweep, round 3 (Kevin, 2026-12-20: "anything that's supposed to be rounded and is
// faceted blocky, please improve the fidelity of it"): the docks' coal heaps have a fine form near
// the eye alone, the same heap as the far one, and a stand is handed its view's tiles, not the city's.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`), import.meta.url);
const ctx = new Proxy({}, { get: (_, k) => (k === 'createImageData' || k === 'getImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => ctx) });
globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
const T = await import('three');
const { buildDockHeaps } = await import('../renderers/web/js/dock-heaps-1871.js');
const doc = JSON.parse(readFileSync(new URL('../data/landmarks/1871.json', import.meta.url)));
// The far form's count is the city's heaps as data/landmarks/1871.json lists them: 47,482 and 21,194
// when this was written; T-4629 re-laid the coal and lumber of the reaper works' and the rolling
// mill's yards (the drawing code untouched), which makes them 47,568 and 21,126.
// The five heaps laid on railway tracks are gone (2026-12-25): 46,908 and 20,802.
const BEFORE = { full: 46908, balanced: 46908, light: 20802 };

for (const detail of ['full', 'balanced', 'light']) {
  const built = buildDockHeaps({ doc, groundH: () => 3, detail });
  const root = new T.Group(); root.add(...built.meshes); root.updateMatrixWorld(true);
  const lods = built.meshes.filter((m) => m.isLOD);
  if (detail === 'light') assert.equal(built.meshes.length, 1); else assert.ok(lods.length > 20);
  // the forms: outward and up, lit smooth, no NaN
  root.traverse((m) => { if (m.isMesh) for (const k of ['position', 'normal', 'aHeap']) assert.ok(m.geometry.attributes[k].array.every(Number.isFinite), m.name); });
  assert.equal(built.census.triangles, BEFORE[detail], 'past the near form the city holds what it held');
  // a near mound is the far one in finer turns: the same heap, its outline's facets a few centimetres
  for (const l of lods) {
    const [near, far] = l.levels.map((x) => x.object.geometry);
    assert.ok(near.index.count > far.index.count * 3);
    assert.ok(near.boundingBox.min.distanceTo(far.boundingBox.min) < 2.5 && near.boundingBox.max.distanceTo(far.boundingBox.max) < 2.5, `${l.name}: one heap, two forms`);
    assert.ok(Math.abs(near.boundingBox.max.y - far.boundingBox.max.y) < .25, `${l.name}: one height`);
  }
  const drawn = (e, n, yaw) => {        // what a camera standing there is handed
    const c = new T.PerspectiveCamera(62, 1.6, .1, 9000); c.position.set(e, 4.6, -n); c.rotation.y = -yaw * Math.PI / 180; c.updateMatrixWorld();
    const f = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); let k = 0;
    root.traverse((o) => { if (o.isLOD) o.update(c); });
    root.traverseVisible((o) => { if (o.isMesh && f.intersectsObject(o)) k += o.geometry.index.count / 3; });
    return k;
  };
  const views = [[571, -268], [900, 0], [972, 85], [-176, -1140]].map(([e, n]) => Math.max(...[0, 90, 180, 270].map((y) => drawn(e, n, y))));
  if (process.argv.includes('--print')) console.log(detail, JSON.stringify(built.census), 'worst way round at Court House, State, dock, South Branch:', views.join(' '));
  // the whole city's heaps were drawn at every stand: 47,482 (Full, Balanced) before this
  if (detail !== 'light') assert.ok(Math.max(...views) < 40000, `a stand draws its own tiles (${views})`);
  built.dispose();
}
console.log('1871 heaps: coal on the docks has a fine form near the eye alone, and a stand draws the tiles in its view.');
