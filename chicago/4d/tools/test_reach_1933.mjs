#!/usr/bin/env node
// T-4609. reach-1933.js: every piece in reach is drawn, once, with its own place and colour;
// nothing outside it is; and a strip's draw range covers everything near the eye.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';

const web = new URL('../renderers/web/', import.meta.url).href;
const three = web + 'vendor/three-0.185.1/three.module.js';
register('data:text/javascript,' + encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three') return {url:'${three}',shortCircuit:true};
  return next(s,c);
}`), import.meta.url);
const T = await import(three);
const { ReachField, nearRange, STEP_M, REACH_CAP_M, reachOf } = await import(web + 'js/reach-1933.js');
const eyeAt = (x, y, z) => { const c = new T.PerspectiveCamera(); c.position.set(x, y, z); c.updateMatrixWorld(); return c; };
const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();

// --- ReachField against a plain search, from eyes on the ground, in the air and far away.
const N = 4000, m = new Float32Array(N * 16), c = new Float32Array(N * 3), r = [], M = new T.Matrix4();
for (let i = 0; i < N; i++) {
  M.makeTranslation(900 + rnd() * 800, rnd() * 12, 2600 + rnd() * 4200).toArray(m, i * 16);
  c.set([i, i * 2, i * 3], i * 3);
  r.push(100 + rnd() * 800);
}
const field = new ReachField('test'), mesh = field.add(new T.BoxGeometry(), new T.MeshBasicMaterial(), m, c, r);
let most = 0, none = 0;
for (let k = 0; k < 60; k++) {
  const eye = k % 6 === 5 ? [3500, 2, 4000 + k * 10] : [700 + rnd() * 1500, k % 3 ? 2 : 250, 2200 + rnd() * 5000];
  field.update(eyeAt(...eye));
  const want = [];
  for (let i = 0; i < N; i++) if (Math.hypot(m[i * 16 + 12] - eye[0], m[i * 16 + 13] - eye[1], m[i * 16 + 14] - eye[2]) < r[i] + STEP_M) want.push(i);
  const got = [];
  for (let j = 0; j < mesh.count; j++) {
    const i = Math.round(mesh.instanceColor.array[j * 3]);
    got.push(i);
    assert.equal(mesh.instanceMatrix.array[j * 16 + 14], m[i * 16 + 14], 'a piece keeps its own place');
  }
  assert.deepEqual(got.sort((a, b) => a - b), want, 'the pieces drawn are the pieces in reach');
  assert.ok(mesh.count <= mesh.instanceMatrix.count, 'the buffer holds them');
  most = Math.max(most, mesh.count); if (!mesh.count) none++;
}
assert.ok(most > 300 && none >= 8, 'crowded and empty stands both tried');
// Within a step of the last packing nothing is repacked, and nothing in reach is missing.
field.update(eyeAt(1300, 2, 4000));
const version = mesh.instanceMatrix.version;
field.update(eyeAt(1300 + STEP_M * .9, 2, 4000));
assert.equal(mesh.instanceMatrix.version, version);
const drawn = new Set(Array.from({ length: mesh.count }, (_, j) => Math.round(mesh.instanceColor.array[j * 3])));
for (let i = 0; i < N; i++) if (Math.hypot(m[i * 16 + 12] - 1300 - STEP_M * .9, m[i * 16 + 13] - 2, m[i * 16 + 14] - 4000) < r[i]) assert.ok(drawn.has(i));
assert.ok(reachOf(1, 1, true) < reachOf(1, 1, false) && reachOf(100, 100, true) === REACH_CAP_M.light);

// --- nearRange: the same triangles, sorted; every one near the eye inside the range.
for (const indexed of [false, true]) {
  const p = [], tint = [];
  for (let t = 0; t < 3000; t++) {
    const x = rnd() * 600, z = rnd() * 4000;
    for (const [dx, dz] of [[0, 0], [4, 0], [0, 4]]) { p.push(x + dx, 0, z + dz); tint.push(t); }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('tint', new T.Float32BufferAttribute(tint, 1));
  if (indexed) g.setIndex(Array.from({ length: p.length / 3 }, (_, i) => i));
  const strip = nearRange(new T.Mesh(g, new T.MeshBasicMaterial()), 300, { shadow: 100, perAltitude: 6 });
  strip.updateMatrixWorld();
  const at = (j) => g.index ? g.index.getX(j) : j, P = g.attributes.position, V = g.attributes.tint;
  const all = new Set();
  for (let j = 0; j < 9000; j += 3) { all.add(V.getX(at(j))); assert.equal(V.getX(at(j)), V.getX(at(j + 2)), 'triangles stay whole'); assert.equal(Math.fround(p[V.getX(at(j)) * 9 + 2]), P.getZ(at(j)), 'and in place'); }
  assert.equal(all.size, 3000, 'no triangle lost');
  const check = (limit) => {
    const { start, count } = g.drawRange;
    return (eye) => { for (let j = 0; j < 9000; j++) if (Math.hypot(P.getX(at(j)) - eye[0], P.getZ(at(j)) - eye[2]) < limit) assert.ok(j >= start && j < start + count); };
  };
  for (const eye of [[300, 1.7, 2000], [1000, 1.7, 100], [300, 1.7, 3990]]) {
    strip.onBeforeRender(null, null, eyeAt(...eye)); check(300)(eye);
    if (eye[0] === 300) assert.ok(g.drawRange.count > 0 && g.drawRange.count < 9000 * .25, 'a fraction of the strip');
    else assert.equal(g.drawRange.count, 0, 'nothing from 300 m off its edge');
    strip.onBeforeShadow(null, strip, eyeAt(...eye)); check(100)(eye);
    strip.onAfterShadow(); assert.equal(g.drawRange.count, Infinity);
  }
  strip.onBeforeRender(null, null, eyeAt(300, 700, 2000)); assert.equal(g.drawRange.count, 9000, 'the whole strip from the air');
}

// --- In the city: from the default arrival the phone draws no step, fence, lamp or shed.
const { southFabric } = await import(web + 'js/south-fabric-1933.js');
const doc = JSON.parse(readFileSync(new URL('../data/context/1933.json', import.meta.url)));
const { pieces } = southFabric(doc, () => 4, null, 'light');
const driver = pieces.flatMap((q) => q.mesh.children).find((o) => o instanceof ReachField);
assert.ok(driver && driver.parent === pieces[0].mesh, 'the field is packed before its meshes are drawn');
const tris = (from) => {
  const camera = eyeAt(...from); driver.update(camera);
  let n = 0;
  for (const { mesh: q } of pieces) {
    if (!q.isInstancedMesh && q.userData.nearRange) q.onBeforeRender(null, null, camera);
    const g = q.geometry, count = (g.index ?? g.attributes.position).count;
    n += Math.min(count, g.drawRange.count) / 3 * (q.isInstancedMesh ? q.count : 1);
  }
  return Math.round(n);
};
const spawn = tris([1968.5, 6, 2212]), street = tris([1290, 6, 3400]);
assert.ok(spawn < 60000, `the South Side from the arrival: ${spawn} triangles`);
console.log(`reach 1933 OK: the South Side's lots cost ${spawn} triangles from the arrival, ${street} from an Indiana Avenue walk`);
