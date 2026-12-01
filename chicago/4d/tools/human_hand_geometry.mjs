// SPDX-License-Identifier: GPL-3.0-or-later
// Actual posed skin/glove triangles, shared by the arm-action and seated-driver tests.
import * as THREE from '../renderers/web/vendor/three-0.185.1/three.core.js';

/** Triangles whose three corners' strongest skin bones satisfy pick. */
export function handTriangles(mesh, pick) {
  const g = mesh.geometry, p = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, ix = g.index;
  const points = new Array(p.count);
  for (let i = 0; i < p.count; i++) {
    let best = 0, bone = 0;
    for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) > best) { best = sw.getComponent(i, k); bone = si.getComponent(i, k); }
    if (pick(mesh.skeleton.bones[bone]?.name ?? '')) points[i] = mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
  }
  const out = [];
  for (let i = 0, n = ix?.count ?? p.count; i < n; i += 3) {
    const triangle = [0, 1, 2].map(k => points[ix ? ix.getX(i + k) : i + k]);
    if (triangle.every(Boolean)) out.push(triangle);
  }
  return out;
}

/** Strict edge/triangle crossings in either direction; shared endpoints do not count. */
export function handCrossings(A, B) {
  const ray = new THREE.Ray(), hit = new THREE.Vector3(), eps = 1e-7;
  function through(a, b) {
    const boxes = b.map(t => new THREE.Box3().setFromPoints(t));
    let count = 0;
    for (const t of a) {
      const box = new THREE.Box3().setFromPoints(t);
      for (let j = 0; j < b.length; j++) {
        if (!box.intersectsBox(boxes[j])) continue;
        for (const [p, q] of [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]]) {
          const length = p.distanceTo(q);
          if (length <= 2 * eps) continue;
          ray.set(p, q.clone().sub(p).normalize());
          if (!ray.intersectTriangle(b[j][0], b[j][1], b[j][2], false, hit)) continue;
          const distance = hit.distanceTo(p);
          if (distance > eps && distance < length - eps) { count++; break; }
        }
      }
    }
    return count;
  }
  return through(A, B) + through(B, A);
}
