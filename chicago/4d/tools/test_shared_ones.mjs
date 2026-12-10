#!/usr/bin/env node
/** The owner's iPhone, 2026-12-08: 1871 over the phone's memory. Every all-reconstructed 1871
 * `_confidence` channel is a view of one shared page buffer of 1s (shared-ones.js), where each
 * mesh used to own its own copy (17.6 MB of them on a phone's arrival). This holds the helper to
 * what the renderer needs of it, and holds every 1871 builder that writes a channel of 1s to it. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const { onesAttribute, sharedOnesLength, upNormalsAttribute, sharedUpLength } = await import('../renderers/web/js/shared-ones.js');

// What a renderer and confidence.js read of it: the count, the item size, every value 1.
const a = onesAttribute(10);
const b = onesAttribute(70000);
const c = onesAttribute(3);
for (const [attr, n] of [[a, 10], [b, 70000], [c, 3]]) {
  assert.equal(attr.count, n, 'a channel counts its own vertices');
  assert.equal(attr.itemSize, 1);
  assert.equal(attr.array.length, n, 'WebGL uploads the view, so the view is exactly the channel');
  assert.ok(attr.array instanceof Float32Array, 'the float channel the shaders read (confidence.js)');
  assert.ok(attr.array.every((v) => v === 1), 'reconstructed at every vertex');
}
// The point of it: one page buffer behind them all, not a copy each.
assert.equal(b.array.buffer, c.array.buffer, 'channels share one page buffer');
assert.ok(sharedOnesLength() >= 70000);
// Positive control: a channel built the old way is a buffer of its own.
assert.notEqual(new Float32Array(3).fill(1).buffer, c.array.buffer);

// Every 1871 builder that writes a channel of 1s writes it on the shared buffer. A Float32Array
// of 1s handed to Float32BufferAttribute is COPIED by three, so it is held as text too.
const js = new URL('../renderers/web/js/', import.meta.url);
const builders = ['landmarks.js', 'city-context.js', 'city-fronts.js', 'river-front-1871.js',
  'viaduct-1871.js', 'street-surfaces-1871.js', 'sign-closeups-1871.js'];
const own = /setAttribute\(\s*'_confidence'\s*,\s*new THREE\.(Float32)?BufferAttribute\(\s*new Float32Array\([^)]*\)\.fill\(1\)/;
let sites = 0;
for (const file of builders) {
  const src = fs.readFileSync(new URL(file, js), 'utf8');
  assert.ok(!own.test(src), `${file}: a _confidence of 1s built as its own copy; use onesAttribute (shared-ones.js)`);
  sites += (src.match(/onesAttribute\(/g) ?? []).length;
}
assert.ok(own.test("g.setAttribute('_confidence', new THREE.Float32BufferAttribute(new Float32Array(n).fill(1), 1));"),
  'positive control: the old form is caught');
assert.ok(sites >= 8, `the 1871 builders write their channels of 1s through onesAttribute (${sites} sites)`);

// 2026-12-09: the grounds' up normals share one buffer too, Int8 x 4 normalized (0, 127, 0, 0).
const u1 = upNormalsAttribute(5), u2 = upNormalsAttribute(80000), u3 = upNormalsAttribute(2);
for (const [attr, n] of [[u1, 5], [u2, 80000], [u3, 2]]) {
  assert.equal(attr.count, n); assert.equal(attr.itemSize, 4); assert.equal(attr.normalized, true);
  assert.ok(attr.array instanceof Int8Array && attr.array.length === n * 4, 'the view is exactly the channel');
  for (let i = 0; i < n; i++) assert.deepEqual([attr.getX(i), attr.getY(i), attr.getZ(i)], [0, 1, 0], 'every corner faces up');
}
assert.equal(u2.array.buffer, u3.array.buffer, 'up normals share one page buffer');
assert.ok(sharedUpLength() >= 80000);
const land = fs.readFileSync(new URL('landmarks.js', js), 'utf8');
assert.ok(/setAttribute\('normal', upNormalsAttribute\(u\)\)/.test(land), 'the grounds take the shared up normals');
assert.ok(!/new Float32Array\(verts\);/.test(land), "a landmark cell's photo layer is one byte a corner, not a float");
console.log(`ok: ${sites} 1871 confidence channels of 1s and the grounds' up normals share their page buffers`);
