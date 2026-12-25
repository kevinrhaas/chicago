#!/usr/bin/env node
// The 1871 smooth sweep, round 3 (Kevin, 2026-12-20: "anything that's supposed to be rounded and is
// faceted blocky, please improve the fidelity of it"): the back lots' round things. A cask bellies,
// every surface is wound and lit outward, the near-only level is near only, and past it nothing
// costs more than it did.
import assert from 'node:assert/strict';
import { register } from 'node:module';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`), import.meta.url);
const ctx = new Proxy({}, { get: () => () => ctx });
globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
const { createLots1871, REACH, CLOSE_M } = await import('../renderers/web/js/lots-1871.js');
// woodpile, pump, rain barrel, wagon, dray, buggy, carriage, handcart, barrels: triangles before the round
const BEFORE = { fine: { 4: 552, 8: 116, 9: 240, 11: 1276, 12: 1288, 13: 1288, 14: 1312, 15: 644, 19: 660 },
  light: { 4: 552, 8: 60, 9: 144, 11: 892, 12: 904, 13: 904, 14: 928, 15: 452, 19: 372 } };
const codes = Object.keys(BEFORE.fine).map(Number);
const row = ['test', 0, 0, 0, 2, 0, 0, 1000, [], codes.flatMap((k) => [k, 0, 0, 0, k === 4 ? 24 : 0]), []];
const tris = (g) => g.attributes.position.count / 3;

/** Every triangle's winding agrees with the normals its corners are lit by. */
function litOutward(g, what) {
  const p = g.attributes.position.array, n = g.attributes.normal.array;
  let area = 0;
  for (let t = 0; t < p.length; t += 9) {
    const u = [0, 1, 2].map((i) => p[t + 3 + i] - p[t + i]), v = [0, 1, 2].map((i) => p[t + 6 + i] - p[t + i]);
    const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const L = Math.hypot(...f); if (L < 1e-9) continue;
    area += L;
    for (let c = 0; c < 9; c += 3) assert.ok((f[0] * n[t + c] + f[1] * n[t + c + 1] + f[2] * n[t + c + 2]) / L > .5, `${what}: triangle ${t / 9} is lit the way it faces`);
  }
  assert.ok(area > 0, what);
}
const widest = (g, y0, y1) => { let r = 0; const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) >= y0 && p.getY(i) <= y1) r = Math.max(r, Math.hypot(p.getX(i), p.getZ(i))); return r; };

for (const detail of Object.keys(REACH)) {
  const lots = await createLots1871({ doc: { lots: [row] }, detail });
  const mesh = (level, k) => lots.group.getObjectByName(`lots-${level}-${k}`);
  const at = (x) => lots.update(0, { position: { x, z: 0 } });
  at(0);
  for (const k of codes) {
    const near = mesh('item', k), close = mesh('close', k);
    assert.ok(tris(near.geometry) <= BEFORE[detail === 'light' ? 'light' : 'fine'][k], `${detail} ${k}: ${tris(near.geometry)} triangles, no more than before`);
    litOutward(near.geometry, `${detail} item ${k}`);
    if (detail === 'light') { assert.equal(close, undefined, 'a phone on Light holds no close level'); assert.equal(near.count, 1); continue; }
    assert.equal(close.count, 1); assert.equal(near.count, 0, 'one level at a time');
    litOutward(close.geometry, `close ${k}`);
    for (const axis of ['min', 'max']) { near.geometry.computeBoundingBox(); close.geometry.computeBoundingBox();
      assert.ok(near.geometry.boundingBox[axis].distanceTo(close.geometry.boundingBox[axis]) < .05, `${k}: the same size at both levels`); }
  }
  if (process.argv.includes('--print')) for (const k of codes) console.log(detail, k, tris(mesh('item', k).geometry), mesh('close', k) ? tris(mesh('close', k).geometry) : '');
  const barrel = mesh(detail === 'light' ? 'item' : 'close', 9).geometry;
  assert.ok(widest(barrel, .3, .6) > widest(barrel, .88, 1) + .02, 'a rain barrel is wider at its bilge than at its head');
  if (detail !== 'light') {
    at(CLOSE_M[detail] + 13);        // past a redeal's step: the close level is gone
    for (const k of codes) { assert.equal(mesh('close', k).count, 0); assert.equal(mesh('item', k).count, 1); }
    lots.setDetail('light'); at(0);
    for (const k of codes) assert.equal(mesh('close', k).count, 0, 'dropped on Light');
  } else {
    lots.setDetail('full'); at(0);
    for (const k of codes) assert.equal(mesh('close', k).count, 1, 'built when a finer tier asks');
  }
}
console.log('1871 back lots: casks belly, buggy tops and coach bodies curve, the close level is near only, and nothing past it costs more.');
