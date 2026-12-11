#!/usr/bin/env node
// T-4117: the 1871 street tree's box (street-trees.js createTreeBoxes). Every walk tree stands in a
// low plank box cut in the walk, drawn near the eye as one instanced mesh: 26 triangles a box, its
// faces outward and its earth up; dealt from the nearest walk trees within the tier's reach and
// count; turned square to its file; none for a yard tree; none where the fire has been through.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { treeBoxGeometry, createTreeBoxes } = await import('../renderers/web/js/street-trees.js');
const { decodeOuter } = await import('../renderers/web/js/street-canopy.js');

// The box: 26 triangles, the boards' tops and the earth facing up, the faces outward from the frame.
const g = treeBoxGeometry();
const P = g.attributes.position.array;
assert.equal(P.length / 9, 26, 'a box is 26 triangles');
let up = 0, side = 0;
for (let t = 0; t < P.length / 9; t++) {
  const a = new THREE.Vector3().fromArray(P, t * 9), b = new THREE.Vector3().fromArray(P, t * 9 + 3), c = new THREE.Vector3().fromArray(P, t * 9 + 6);
  const n = new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
  const cen = a.clone().add(b).add(c).divideScalar(3);
  if (Math.abs(n.y) > 0.9) { assert.ok(n.y > 0, `triangle ${t} faces down`); up++; continue; }
  side++;
  const r = Math.max(Math.abs(cen.x), Math.abs(cen.z));
  const out = n.x * cen.x + n.z * cen.z > 0;
  assert.equal(out, r > 0.43, `triangle ${t}: an outer face looks out, an inner face in`);
}
assert.equal(up, 10, 'four board tops and the earth face up');
assert.equal(side, 16);
const box = new THREE.Box3().setFromBufferAttribute(g.attributes.position);
assert.ok(Math.abs(box.max.x - 0.45) < 1e-6 && box.min.y === 0 && box.max.y < 0.2, 'about three feet square and a low frame');

// A walk of 30 trees along e (9.1 m apart) and a yard tree; the eye at the walk's start.
const core = Array.from({ length: 30 }, (_, i) => ({ id: `t${i}`, e: i * 9.1, n: 5, y_m: 3.38, scale: 0.8 }));
const grove = [{ id: 'g', e: 1, n: 1, scale: 1 }];     // a ground's tree: no y_m, no box
const outer = [{ e: 0, n: -20, y: 3.38, yard: true }];
const boxes = createTreeBoxes([...core, ...grove], outer);
boxes.setDetail('full');
boxes.update(new THREE.Vector3(0, 5, -5));
assert.equal(boxes.stats.total, 30, 'a box for every walk tree, none for the yard tree or the grove');
assert.equal(boxes.stats.boxes, 10, 'the boxes within the full reach (90 m) are drawn');
assert.equal(boxes.stats.triangles, 260);
const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
boxes.mesh.getMatrixAt(0, m); m.decompose(p, q, s);
assert.ok(Math.abs(p.y - 3.38) < 1e-6 && Math.abs(p.z + 5) < 1e-6, 'a box stands on the walk at its tree');

// A diagonal file: the box turns square to it.
const diag = Array.from({ length: 6 }, (_, i) => ({ e: i * 6.4, n: i * 6.4, y_m: 3.38 }));
const db = createTreeBoxes(diag, []);
db.update(new THREE.Vector3(0, 5, 0));
db.mesh.getMatrixAt(0, m); m.decompose(p, q, s);
const yaw = new THREE.Euler().setFromQuaternion(q, 'YXZ').y;
assert.ok(Math.abs(Math.abs(yaw) - Math.PI / 4) < 0.01, `a diagonal walk's box is turned a half quarter (${yaw})`);

// The phone's tier: fewer and nearer.
boxes.setDetail('light');
assert.equal(boxes.stats.boxes, 5, 'the light tier draws within 40 m');
boxes.setDetail('full');
// The fire: a box it has been through is gone with its tree.
boxes.setBurnt((e) => e < 30);
assert.equal(boxes.stats.boxes, 6, 'no box where the fire has been');
boxes.setBurnt(null);
assert.equal(boxes.stats.boxes, 10);
boxes.dispose();

// The committed 1871 planting: every core tree on a walk and every outer street tree has its box.
const doc = JSON.parse(readFileSync(new URL('../data/street_trees/1871.json', import.meta.url)));
const rows = decodeOuter(doc.outer_trees);
const all = createTreeBoxes(doc.trees, rows);
assert.equal(all.stats.total, doc.trees.length + rows.filter((r) => !r.yard).length);
// Downtown, at State and Madison's south: at most the tier's count, each 26 triangles.
const t0 = doc.trees[Math.floor(doc.trees.length / 2)];
for (const [d, k] of [['full', 240], ['balanced', 160], ['light', 64]]) {
  all.setDetail(d);
  all.update(new THREE.Vector3(t0.e, 5, -t0.n));
  assert.ok(all.stats.boxes > 0 && all.stats.boxes <= k && all.stats.triangles === all.stats.boxes * 26, `${d}: ${all.stats.boxes} boxes`);
  console.log(`   ${d}: ${all.stats.boxes} boxes, ${all.stats.triangles} triangles, 1 draw call`);
}
all.dispose();
console.log(`STREET TREE BOXES T-4117 PASS — ${doc.trees.length + rows.filter((r) => !r.yard).length} walk trees boxed; 26 triangles a box`);
