// SPDX-License-Identifier: GPL-3.0-or-later
// Official Views, plates 12–13. Fourteen-foot figures on small plinths.
import * as THREE from 'three';

export function addFigure(add, x, y, z, variant, light) {
  const pose = variant % 4;
  const side = [1, -1, -1, 1][pose] * (variant & 4 ? -1 : 1);
  const lean = side * (pose === 2 ? 0.16 : -0.09);
  const points = [], indices = [];
  // Contours run up each limb from its end. Rows are height, lateral and
  // forward offset, half-width and (optionally) half-depth, in metres.
  function loft(n, rows, arm = false) {
    const base = points.length / 3, last = base + n * (rows.length - 1);
    const p = new THREE.Vector3();
    for (const [row, [h, a, b, r, d = r]] of rows.entries()) {
      const right = new THREE.Vector3(1, 0, 0), front = new THREE.Vector3(0, 0, 1);
      if (arm) {
        // Turn the cross-sections along the forearm and upper arm.
        const [u, v, w] = rows[row - 1] || rows[row];
        const [i, j, k] = rows[row + 1] || rows[row];
        const axis = new THREE.Vector3(j - v, i - u, k - w).normalize();
        right.crossVectors(axis, front).normalize();
        front.crossVectors(right, axis);
      }
      const start = points.length / 3;
      for (let i = 0; i < n; i++) {
        const t = 2 * Math.PI * i / n;
        p.set(a, h, b).addScaledVector(right, r * Math.sin(t)).addScaledVector(front, d * Math.cos(t));
        points.push(p.x, p.y, p.z);
        const j = start + i, k = start + (i + 1) % n;
        if (start > base) indices.push(j - n, k - n, j, j, k - n, k);
        if (i > 0 && i < n - 1) {
          if (start === base) indices.push(base, k, j);
          if (start === last && !(light && arm)) indices.push(last, j, k);
        }
      }
    }
  }

  const hip = [2.16, -lean, 0, 0.42, 0.34];
  const shoulder = [3.57, lean, 0, 0.58, 0.29];
  const neck = [3.78, lean, 0, 0.18];
  const head = [4.32, lean + side * 0.06, 0.04, 0.29, 0.34];
  const crown = [4.5072, head[1], 0, 0.16];
  if (light) {
    loft(3, [[0, 0, 0, 0.68], hip, shoulder, neck, head, crown]);
  } else {
    add(new THREE.BoxGeometry(1.38, 0.24, 1.1), x, y + 0.12, z, 0xf1e6d0);
    loft(5, [hip, [2.72, 0, -0.05, 0.35], [3.25, lean, 0.03, 0.56, 0.38],
      shoulder, neck, [3.96, lean, 0.09, 0.2, 0.27], head, crown]);
    loft(3, [[0.23, -side * 0.36, -0.26, 0.28],
      [2.21, -side * 0.23, -0.28, 0.59, 0.21], [3.61, lean, -0.12, 0.56, 0.22]]);
  }

  for (const s of [-1, 1]) {
    const bent = s === side, step = bent ? 0.29 : 0.02;
    if (!light) {
      const foot = s * (bent ? 0.32 : 0.21);
      loft(4, [[0.23, foot, 0.1, 0.15, 0.31], [0.49, foot, -0.04, 0.125],
        [0.87, foot, step / 2, 0.18], [1.27, foot, step, 0.16],
        [2.4, s * 0.14 - lean / 2, -0.03, 0.24]]);
    }
    const hand = bent
      ? [[3.56, 0.19], [2.14, 0.81], [3.7, 0.31], [2.38, 0.31]][pose]
      : [[2.12, 0.74], [2.29, -0.69], [2.06, 0.86], [3.53, 0.26]][pose];
    const arm = [[hand[0], lean + s * hand[1], 0.46, 0.14]];
    if (!light || (bent === (pose % 2 === 0))) arm.push([2.85, lean + s * (pose === 1 ? 0.39 : 0.67), 0.19, 0.17]);
    arm.push([3.49, lean + s * 0.39, 0, 0.21]);
    loft(light ? 3 : 4, arm, true);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(points.length / 3 * 2), 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const sculpt = geo.toNonIndexed();
  sculpt.computeVertexNormals();
  const n = sculpt.getAttribute('normal'), smooth = geo.getAttribute('normal');
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i = 0; i < n.count; i++) {
    a.fromBufferAttribute(n, i);
    b.fromBufferAttribute(smooth, indices[i]);
    a.lerp(b, Math.max(0, 0.8 * a.dot(b))).normalize();
    n.setXYZ(i, a.x, a.y, a.z);
  }
  add(sculpt, x, y, z, 0xfff5de);
}
