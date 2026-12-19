#!/usr/bin/env node
// T-4427: the 1893 fair's small attractions (renderers/web/js/fair-attractions-1893.js): the model
// Eiffel Tower, the Royal Pavilion of Siam, the Australian squatter's hut, the Ferris Wheel's power
// house and the Rolling Chair office. Each stands on its traced plan, faces out of its front edge,
// keeps within the plan (the walker's wall) and has the size its source gives.
//   node tools/test_fair_attractions_1893.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const A = await import('../renderers/web/js/fair-attractions-1893.js');
const districts = await readFile(new URL('../renderers/web/js/fair-districts.js', import.meta.url), 'utf8');
const doc = JSON.parse(await readFile(new URL('../data/context/1893.json', import.meta.url)));

const records = [];
(function walk(o) {
  if (Array.isArray(o)) return o.forEach(walk);
  if (!o || typeof o !== 'object') return;
  if (A.ATTRACTIONS_1893.includes(o.custom) && o.parts) records.push(o);
  Object.values(o).forEach(walk);
})(doc);
const byCustom = Object.fromEntries(records.map((r) => [r.custom, r]));
assert.deepEqual(Object.keys(byCustom).sort(), [...A.ATTRACTIONS_1893].sort(), 'every attraction has one traced record');
for (const key of A.ATTRACTIONS_1893) assert.match(districts, new RegExp(`${key}: \\(\\) => import\\('./fair-attractions-1893.js'\\)`), `${key} is a specialist`);
for (const r of records) {
  assert.ok(r.sources?.length || r.source_ids?.length || r.note, `${r.id} cites`);
  assert.match(r.note, /\((?:Rand McNally Handbook|Barrett)/, `${r.id} note names its source`);
}

const flat = () => 180;
const inside = (pts, e, n) => {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ei, ni] = pts[i], [ej, nj] = pts[j];
    if ((ni > n) !== (nj > n) && e < (ej - ei) * (n - ni) / (nj - ni) + ei) hit = !hit;
  }
  return hit;
};
const near = (pts, e, n) => Math.min(...pts.map((p, i) => {
  const q = pts[(i + 1) % pts.length], dx = q[0] - p[0], dy = q[1] - p[1];
  const t = Math.max(0, Math.min(1, ((e - p[0]) * dx + (n - p[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(e - p[0] - t * dx, n - p[1] - t * dy);
}));
const report = [];
for (const detail of ['full', 'light']) {
  for (const r of records) {
    const [mesh] = A.createCustom(r, flat, null, detail);
    assert.equal(mesh.name, `context:fair:${r.id}`);
    mesh.updateMatrixWorld(true);
    const pos = mesh.geometry.getAttribute('position'), v = new THREE.Vector3();
    let top = -Infinity, out = 0, worst = 0, low = Infinity;
    const pts = r.parts[0].pts;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      const e = v.x, n = -v.z;
      top = Math.max(top, v.y - 180); low = Math.min(low, v.y - 180);
      if (!inside(pts, e, n)) { out++; worst = Math.max(worst, near(pts, e, n)); }
    }
    // Everything but a flag's fly stays inside the plan the walker meets as a wall.
    if (process.env.VERBOSE) console.log(r.id, detail, worst.toFixed(2), top.toFixed(2), low.toFixed(2));
    assert.ok(worst < .25, `${r.id} (${detail}) reaches ${worst.toFixed(2)} m out of its plan`);
    assert.ok(low > -.15, `${r.id} stands on the ground (leaning feet bed in a little)`);
    if (detail === 'full') report.push(`${r.custom} ${top.toFixed(1)} m`);
    const f = A.attractionFrame(r, flat);
    // The front faces out of the first edge.
    const [a, b] = pts, me = (a[0] + b[0]) / 2 - f.e, mn = (a[1] + b[1]) / 2 - f.n;
    const front = new THREE.Vector3(0, 0, 1).applyEuler(mesh.rotation);
    assert.ok(front.x * me + -front.z * mn > 0, `${r.id} faces its front edge`);
    if (detail === 'full') {
      if (r.custom === 'eiffel_model') assert.ok(Math.abs(top - 6.0) < .05, `Eiffel model 1/50 of 300 m (${top})`);
      if (r.custom === 'siam_pavilion') {
        assert.ok(Math.abs(f.width - 26 * .3048) < .05 && Math.abs(f.depth - 26 * .3048) < .05, 'Siam 26 ft square');
        assert.ok(top > 32 * .3048 && top < 32 * .3048 + 3, 'Siam front 32 ft, the standard above');
      }
      if (r.custom === 'ferris_power_house') assert.ok(top > 25, 'the power house stack');
    }
  }
}
// Eiffel's model scale: platforms where the 1889 tower has them.
assert.ok(Math.abs(A.eiffelHalf(0) - 1.25) < 1e-9 && Math.abs(A.eiffelHalf(1.15) - .7) < 1e-9 && Math.abs(A.eiffelHalf(2.31) - .4) < 1e-9);
console.log(`fair attractions 1893 OK: ${report.join(', ')}`);
