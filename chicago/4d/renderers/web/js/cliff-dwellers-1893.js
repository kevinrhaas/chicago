// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * cliff-dwellers-1893.js — the Cliff Dwellers' rock at the 1893 fair (T-4616).
 *
 * The record's two quadrilaterals were drawn as two flat-topped tan ashlar walls. Official Views
 * of the World's Columbian Exposition, plate 90 ("The Cliff Dwellers"), shows no building: an
 * artificial rock, a butte with a sheer fissured end several storeys high, a long ridge falling
 * away from it, ledges and strata all over it, and at its foot a low cave mouth under an
 * overhanging shelf where the visitors went in. The white hall behind the sheer end in the
 * plate is the Anthropological Building, north of the rock on our map, so the sheer end is the
 * north one and the cave is on the west side, toward the walk.
 *
 * What is from the plate: that it is a rock, the sheer end, the falling ridge, the ledges, the
 * cave mouth and its place, the two flagstaffs. What is ours (L-1893-cliff-dwellers-4616): the
 * surface itself (every ledge and cleft is drawn from a seeded noise, not surveyed), the rock's
 * colours, and how far the ridge falls, read off the one plate. The record's outline is the
 * rock's foot and its heights are the summit's; neither is changed.
 *
 * The rock is its own mesh, so that it takes the ground's photographed earth
 * (fair-photo-1893.js) and none of the halls' staff joints, sash or shingle.
 */
import * as THREE from 'three';
import { counterClockwise } from './facade-frame-1893.js';

export const CLIFF = Object.freeze({
  spacing: 1.15,                       // metres between samples round the foot
  cave: { from: 8.5, to: 16, depth: 2.7, head: 2.9 },  // along the west side from the north corner
  // (share of the way in from the foot to the spine, share of the summit's height): risers and ledges
  profile: [[0, 0], [.035, .2], [.075, .225], [.1, .42], [.15, .45], [.175, .62], [.235, .655], [.265, .8], [.35, .835], [.42, .93], [.62, .975], [1, 1]],
  lightProfile: [[0, 0], [.05, .22], [.1, .44], [.17, .64], [.27, .82], [.45, .94], [1, 1]],
});

const ROCK = ['#c8a678', '#bf9a6c', '#cfb082', '#b98f66', '#c4a074'], CLEFT = '#9c7a5a', CAVE = '#2a221c', LEDGE = '#d4b98e';

function noise(i, k, salt = 0) {
  const x = Math.sin(i * 127.1 + k * 311.7 + salt * 74.7) * 43758.5453;
  return x - Math.floor(x);
}
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** The rock's foot (the two parts' union, counter-clockwise) and its spine from the sheer end. */
export function cliffPlan(record) {
  const [a, b] = record.parts, key = (p) => p[0].toFixed(1) + ',' + p[1].toFixed(1);
  const A = counterClockwise(a.pts), B = counterClockwise(b.pts), shared = new Set(A.map(key).filter((k) => B.some((p) => key(p) === k)));
  // walk A, and at the shared edge go round B instead
  const ring = [];
  const startA = A.findIndex((p, i) => shared.has(key(p)) && !shared.has(key(A[(i + 1) % A.length])));
  for (let i = 0; i < A.length; i++) ring.push(A[(startA + i) % A.length]);
  const startB = B.findIndex((p, i) => shared.has(key(p)) && !shared.has(key(B[(i + 1) % B.length])));
  for (let i = 1; i < B.length - 1; i++) ring.push(B[(startB + i) % B.length]);
  const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  const joint = mid(...A.filter((p) => shared.has(key(p))));
  const far = (pts) => mid(...pts.filter((p) => !shared.has(key(p))));
  const spine = [far(A), joint, far(B)];
  return { ring, spine, summit: a.height_m, shoulder: b.height_m };
}

export function cliffRock(record, datum, bottom, light) {
  const plan = cliffPlan(record), C = CLIFF, { ring, spine } = plan;
  const lens = [Math.hypot(spine[1][0] - spine[0][0], spine[1][1] - spine[0][1]), Math.hypot(spine[2][0] - spine[1][0], spine[2][1] - spine[1][1])];
  const total = lens[0] + lens[1];
  // the summit's height along the spine: the butte, then the ridge falling away (plate 90)
  const crest = (s) => {
    const fall = smooth(8, lens[0], s), tail = smooth(lens[0], total, s);
    return plan.summit * (1 - .3 * fall) * (1 - .42 * tail) + .9 * Math.sin(s * .9) * (1 - tail * .5);
  };
  const nearest = (p) => {
    let best = null;
    for (let k = 0, s0 = 0; k < 2; s0 += lens[k], k++) {
      const a = spine[k], b = spine[k + 1], dx = b[0] - a[0], dy = b[1] - a[1];
      // the spine stops short of both ends, so the ends are rounded off
      const lo = k === 0 ? 5 / lens[0] : 0, hi = k === 1 ? 1 - 5.5 / lens[1] : 1;
      const t = Math.max(lo, Math.min(hi, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (lens[k] * lens[k])));
      const c = [a[0] + dx * t, a[1] + dy * t], d = Math.hypot(p[0] - c[0], p[1] - c[1]);
      if (!best || d < best.d) best = { c, d, s: s0 + t * lens[k] };
    }
    return best;
  };
  // samples round the foot; the west side is the first edge of part A (north corner to the joint)
  const samples = [];
  const step = light ? 2 * C.spacing : C.spacing;
  ring.forEach((p, e) => {
    const q = ring[(e + 1) % ring.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(2, Math.round(len / step));
    for (let i = 0; i < n; i++) {
      const t = i / n, b = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      samples.push({ b, edge: e, along: t * len, ...nearest(b) });
    }
  });
  const west = samples.reduce((best, s) => (s.b[0] < best.b[0] ? s : best), samples[0]).edge;
  const westStart = ring[west], northFirst = westStart[1] > ring[(west + 1) % ring.length][1];
  const westLen = Math.hypot(ring[(west + 1) % ring.length][0] - westStart[0], ring[(west + 1) % ring.length][1] - westStart[1]);
  const profile = light ? C.lightProfile : C.profile, foot = bottom - datum;
  const positions = [], colors = [];
  const hex = (c) => new THREE.Color(c);
  const tints = ROCK.map(hex), cleft = hex(CLEFT), cave = hex(CAVE), ledge = hex(LEDGE);
  // each sample's column of points from the foot to the spine
  const columns = samples.map((s, i) => {
    const fromNorth = s.edge === west ? (northFirst ? s.along : westLen - s.along) : -1;
    const inCave = fromNorth >= C.cave.from && fromNorth <= C.cave.to;
    const top = crest(s.s);
    // a cleft every so often: the column stands back and is darker
    const split = noise(i, 0, 3) > .86 ? 1 : 0;
    // the sheer end climbs faster than the ridge's flanks
    const lean = .62 + .75 * smooth(4, 24, s.s);
    const out = [];
    profile.forEach(([f, h], k) => {
      const last = k === profile.length - 1;
      let share = last ? 1 : Math.min(.96, f * lean + (k ? .016 * (noise(i, k, 1) - .35) + .03 * split : 0));
      // the ledges wander: each bed rises and dips along the rock, so no course runs level all round
      const bed = 1 + .1 * Math.sin(i * .19 + k * 1.7) + .06 * Math.sin(i * .47 + k * .6);
      let y = k ? top * Math.min(1, h * (last ? 1 : bed)) + (last ? 0 : .5 * (noise(i, k, 2) - .5)) : foot;
      let tint = split && !last ? cleft : k % 2 === 0 && k > 1 && !last ? ledge : tints[Math.floor(noise(Math.floor(i / 3), k, 5) * tints.length)];
      if (inCave && k < 3) {
        // the cave: its back wall stands in, its roof comes forward again to the overhanging shelf
        const inset = C.cave.depth / s.d;
        if (k === 0) { share = inset; tint = cave; }
        else if (k === 1) { share = inset; y = C.cave.head; tint = cave; }
        else { share = Math.min(share, .02); y = Math.max(C.cave.head + .35, Math.min(y, C.cave.head + 1.1)); tint = cleft; }
      }
      out.push({ p: [s.b[0] + (s.c[0] - s.b[0]) * share, s.b[1] + (s.c[1] - s.b[1]) * share], y: datum + y, tint });
    });
    return out;
  });
  const put = (v, tint) => { positions.push(v.p[0], v.y, -v.p[1]); colors.push(tint.r, tint.g, tint.b); };
  for (let i = 0; i < columns.length; i++) {
    const a = columns[i], b = columns[(i + 1) % columns.length];
    for (let k = 0; k + 1 < a.length; k++) {
      const tint = a[k + 1].tint;
      // the ring runs counter-clockwise and the columns climb inward: (a, b, b', a') faces out
      put(a[k], tint); put(b[k], tint); put(b[k + 1], tint);
      put(a[k], tint); put(b[k + 1], tint); put(a[k + 1], tint);
    }
  }
  // two flagstaffs on the summit (plate 90: one at the sheer end, one along the ridge)
  const staff = hex('#d8d2c2');
  for (const s of [3.5, lens[0] * .78]) {
    const t = s / lens[0], c = [spine[0][0] + (spine[1][0] - spine[0][0]) * t, spine[0][1] + (spine[1][1] - spine[0][1]) * t];
    const y0 = datum + crest(s) - .4, y1 = y0 + 7.4, r = .07;
    for (let k = 0; k < 3; k++) {
      const a0 = 2 * Math.PI * k / 3, a1 = 2 * Math.PI * (k + 1) / 3;
      const p0 = { p: [c[0] + r * Math.cos(a0), c[1] + r * Math.sin(a0)] }, p1 = { p: [c[0] + r * Math.cos(a1), c[1] + r * Math.sin(a1)] };
      put({ ...p0, y: y0 }, staff); put({ ...p1, y: y0 }, staff); put({ ...p1, y: y1 }, staff);
      put({ ...p0, y: y0 }, staff); put({ ...p1, y: y1 }, staff); put({ ...p0, y: y1 }, staff);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('_confidence', new THREE.Float32BufferAttribute(new Float32Array(positions.length / 3).fill(1), 1));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .96, metalness: 0 }));
  mesh.name = 'context:fair:cliff-dwellers-1893';
  mesh.castShadow = !light;
  mesh.receiveShadow = true;
  return mesh;
}

export function drawCliffDwellers(record, datum, bottom, api) {
  api.piece(cliffRock(record, datum, bottom, api.light));
}
