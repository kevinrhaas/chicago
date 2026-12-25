// SPDX-License-Identifier: GPL-3.0-or-later
// Official Views, plates 12–13. Fourteen-foot figures on small plinths.
import * as THREE from 'three';

// T-4576: one continuous skin through a run of elliptical sections, for the staff
// figures here and the Quadriga group (they were lofts of three to eight flat sides,
// straight from station to station, so limbs read as wedges). A ring is
// [centre, u, v]: a vertex stands at centre + u cos t + v sin t. `sub` splines extra
// rings between stations (Catmull-Rom), so a limb bends as a curve and a head swells
// as an ovoid; `dome` closes each end in a low cap (0 leaves it open, as where a limb
// is buried in a body); `folds` ripples the section into that many pleats of drapery,
// deepest at the first ring (the hem) and nearly smooth at the last (the gathering).
// Vertices are shared and carry their own normals, so the piece lights as one surface.
const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _n = new THREE.Vector3();
function between(a, b, c, d, t) {
  const t2 = t * t, t3 = t2 * t;
  return b.map((v, i) => .5 * (2 * v + (c[i] - a[i]) * t + (2 * a[i] - 5 * v + 4 * c[i] - d[i]) * t2
    + (3 * v - a[i] - 3 * c[i] + d[i]) * t3));
}
export function skin(rings, n, { sub = 1, dome = .5, folds = 0, depth = 0, poles = 3 } = {}) {
  let rows = rings.map(([c, u, v]) => [...c, ...u, ...v]);
  if (sub > 1 && rows.length > 2) {
    const fine = [];
    for (let i = 0; i < rows.length - 1; i++) {
      for (let k = 0; k < sub; k++) {
        fine.push(between(rows[i - 1] ?? rows[i], rows[i], rows[i + 1], rows[i + 2] ?? rows[i + 1], k / sub));
      }
    }
    fine.push(rows.at(-1));
    rows = fine;
  }
  const body = rows.length;
  let first = 0;
  if (dome) {
    // Quarter-round steps: the ring shrinks as it moves out along the run.
    const steps = poles === 3 ? [[.8, .6], [.45, .89], [0, 1]] : [[0, 1]];
    for (const end of [0, 1]) {
      const e = end ? rows.at(-1) : rows[0], f = end ? rows.at(-2) : rows[1];
      _p.set(e[0] - f[0], e[1] - f[1], e[2] - f[2]).normalize();
      const reach = dome * Math.min(Math.hypot(e[3], e[4], e[5]), Math.hypot(e[6], e[7], e[8]));
      const caps = steps.map(([k, out]) => [e[0] + _p.x * reach * out, e[1] + _p.y * reach * out,
        e[2] + _p.z * reach * out, ...e.slice(3).map(w => w * k)]);
      if (end) rows.push(...caps);
      else first = rows.unshift(...caps.reverse()) - body;
    }
  }
  const m = rows.length, xyz = new Float32Array(m * n * 3), normal = new Float32Array(m * n * 3);
  for (let j = 0; j < m; j++) {
    // Cloth is gathered where it starts falling (the last ring) and opens toward the hem.
    const r = rows[j], hang = depth * (1 - .8 * Math.min(1, Math.max(0, (j - first) / (body - 1))));
    for (let i = 0; i < n; i++) {
      const t = 2 * Math.PI * i / n, k = folds ? 1 + hang * Math.cos(folds * t) : 1;
      const a = Math.cos(t) * k, b = Math.sin(t) * k, o = (j * n + i) * 3;
      xyz[o] = r[0] + r[3] * a + r[6] * b;
      xyz[o + 1] = r[1] + r[4] * a + r[7] * b;
      xyz[o + 2] = r[2] + r[5] * a + r[8] * b;
    }
  }
  const at = (j, i, out) => out.fromArray(xyz, (j * n + (i + n) % n) * 3);
  const flat = j => rows[j][3] === 0 && rows[j][4] === 0 && rows[j][5] === 0;
  for (let j = 0; j < m; j++) {
    const lo = Math.max(0, j - 1), hi = Math.min(m - 1, j + 1), r = rows[j];
    for (let i = 0; i < n; i++) {
      if (flat(j)) _n.set(r[0] - rows[j ? lo : hi][0], r[1] - rows[j ? lo : hi][1], r[2] - rows[j ? lo : hi][2]);
      else {
        at(j, i + 1, _p).sub(at(j, i - 1, _q));
        at(hi, i, _n).sub(at(lo, i, _q));
        _n.cross(_p);
        if (_n.dot(at(j, i, _p).sub(_q.set(r[0], r[1], r[2]))) < 0) _n.negate();
      }
      _n.normalize().toArray(normal, (j * n + i) * 3);
    }
  }
  // Wind every face to agree with its outward normal.
  const index = [];
  const face = (a, b, c) => {
    _p.fromArray(xyz, b * 3).sub(_q.fromArray(xyz, a * 3));
    _n.fromArray(xyz, c * 3).sub(_q).cross(_p);
    const out = _n.x * (normal[a * 3] + normal[b * 3] + normal[c * 3]) + _n.y * (normal[a * 3 + 1] + normal[b * 3 + 1]
      + normal[c * 3 + 1]) + _n.z * (normal[a * 3 + 2] + normal[b * 3 + 2] + normal[c * 3 + 2]);
    if (out < 0) index.push(a, b, c);
    else index.push(a, c, b);
  };
  for (let j = 0; j < m - 1; j++) {
    for (let i = 0; i < n; i++) {
      const a = j * n + i, b = j * n + (i + 1) % n;
      if (!flat(j)) face(a, b, b + n);
      if (!flat(j + 1)) face(a, b + n, a + n);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(xyz, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(m * n * 2), 2));
  geo.setIndex(index);
  return geo;
}


// A round member through two or more points, its sections turned to follow the run
// and bisecting each bend: an arm with its elbow and fist, a spoke, a rein. `flat`
// thins the section one way, for a feather or a blade.
export function limb(points, radii, n, options) {
  const front = new THREE.Vector3(), right = new THREE.Vector3(), axis = new THREE.Vector3();
  return skin(points.map((c, i) => {
    const a = points[i - 1] ?? c, b = points[i + 1] ?? c;
    axis.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    right.crossVectors(axis, Math.abs(axis.z) > .95 ? front.set(1, 0, 0) : front.set(0, 0, 1)).normalize();
    front.crossVectors(right, axis);
    return [c, right.clone().multiplyScalar(radii[i]).toArray(),
      front.clone().multiplyScalar(radii[i] * (options?.flat ?? 1)).toArray()];
  }), n, options);
}

export function addFigure(add, x, y, z, variant, light) {
  const pose = variant % 4;
  const side = [1, -1, -1, 1][pose] * (variant & 4 ? -1 : 1);
  const lean = side * (pose === 2 ? 0.16 : -0.09);
  // Level sections up each mass. Rows are height, lateral and forward offset,
  // half-width and (optionally) half-depth, in metres.
  const loft = (n, rows, options) => add(skin(rows.map(([h, a, b, r, d = r]) =>
    [[a, h, b], [r, 0, 0], [0, 0, d]]), n, options), x, y, z, 0xfff5de);

  const hip = [2.16, -lean, 0, 0.42, 0.34];
  const shoulder = [3.57, lean, 0, 0.58, 0.29];
  const neck = [3.78, lean, 0, 0.18];
  const head = [4.32, lean + side * 0.06, 0.04, 0.29, 0.34];
  const crown = [4.5072, head[1], 0, 0.16];
  const robed = pose % 2 === 0;
  if (light) {
    // T-4576: six sides where there were three; a phone still draws ~110 triangles a figure.
    loft(6, [[0, 0, 0, 0.68], hip, shoulder, neck, head, [crown[0] - .032, ...crown.slice(1)]], { dome: .2, poles: 1 });
  } else {
    add(new THREE.BoxGeometry(1.38, 0.24, 1.1), x, y + 0.12, z, 0xf1e6d0);
    // T-4576: trunk, neck and head are one turned skin (was a five-sided loft): the
    // waist draws in, the shoulders slope to the neck and the head closes as an ovoid
    // at the same 14 ft crown.
    loft(12, [[2.02, -lean, 0, 0.36, 0.3], hip, [2.72, 0, -0.05, 0.35, 0.27], [3.25, lean, 0.03, 0.52, 0.36],
      [3.52, lean, 0, 0.57, 0.3], [3.7, lean, 0, 0.22, 0.2], [3.86, lean, 0.03, 0.165, 0.175],
      [3.99, lean + side * 0.02, 0.07, 0.2, 0.25], [4.2, head[1], 0.05, 0.25, 0.29],
      [4.37, head[1], 0.03, 0.22, 0.26]], { sub: 2, dome: .62 });
    // The mantle hangs behind in six shallow folds.
    loft(12, [[0.26, -side * 0.36, -0.26, 0.28],
      [2.21, -side * 0.23, -0.28, 0.59, 0.21], [3.61, lean, -0.12, 0.56, 0.22]],
      { sub: 2, dome: .3, poles: 1, folds: 6, depth: .13 });
    // Light already folds the legs into the drapery. Two of the four poses now wear
    // the gown to the plinth, the free knee pressing it forward; the other two keep
    // the short tunic over bare legs. The clothing stays an interpretation.
    const knee = side * 0.07;
    if (robed) loft(24, [[0.25, knee / 2, 0.05, 0.53, 0.43], [1.05, knee, 0.15, 0.4, 0.36],
      [1.75, knee / 2, 0.08, 0.41, 0.34], [2.34, -lean * .7, 0, 0.4, 0.32]],
      { sub: 2, dome: .1, poles: 1, folds: 8, depth: .14 });
    else loft(18, [[1.3, 0, 0.04, 0.41, 0.33], [1.88, -lean * .4, 0.02, 0.4, 0.33],
      [2.36, -lean * .7, 0, 0.41, 0.33]], { sub: 2, dome: .1, poles: 1, folds: 6, depth: .06 });
  }

  for (const s of [-1, 1]) {
    const bent = s === side, step = bent ? 0.29 : 0.02;
    const foot = s * (bent ? 0.32 : 0.21);
    if (!light && !robed) {
      loft(8, [[0.26, foot, 0.12, 0.14, 0.3], [0.36, foot, 0.06, 0.13, 0.22], [0.52, foot, -0.04, 0.12],
        [0.87, foot, step / 2 - 0.03, 0.175], [1.27, foot, step, 0.16],
        [2.2, s * 0.16 - lean / 2, -0.01, 0.23]], { sub: 2, dome: .3, poles: 1 });
    } else if (!light) {
      // A sandalled foot shows under the hem.
      add(limb([[foot, 0.33, 0.2 + step / 2], [foot, 0.31, 0.56 + step / 2]], [0.13, 0.1], 6,
        { dome: .8, poles: 1 }).scale(1, .7, 1), x, y + .1, z, 0xfff5de);
    }
    const hand = bent
      ? [[3.56, 0.19], [2.14, 0.81], [3.7, 0.31], [2.38, 0.31]][pose]
      : [[2.12, 0.74], [2.29, -0.69], [2.06, 0.86], [3.53, 0.26]][pose];
    const arm = [[lean + s * hand[1], hand[0], 0.46]];
    if (!light || (bent === (pose % 2 === 0))) arm.push([lean + s * (pose === 1 ? 0.39 : 0.67), 2.85, 0.19]);
    arm.push([lean + s * 0.39, 3.49, 0]);
    // One round member from fist to shoulder, bending only at the elbow. An arm folded
    // back on itself is two members, so the elbow section is never sheared flat.
    const girth = arm.length === 2 ? [0.14, 0.21] : [0.13, 0.17, 0.21];
    const round = light ? { dome: .5, poles: 1 } : { dome: .85 };
    const folded = arm.length === 3 && (arm[1][0] - arm[0][0]) * (arm[2][0] - arm[1][0])
      + (arm[1][1] - arm[0][1]) * (arm[2][1] - arm[1][1]) + (arm[1][2] - arm[0][2]) * (arm[2][2] - arm[1][2]) < .12;
    for (const [i, j] of folded ? [[0, 2], [1, 3]] : [[0, 3]]) {
      add(limb(arm.slice(i, j), girth.slice(i, j), light ? 4 : 8, round), x, y, z, 0xfff5de);
    }
  }
}
