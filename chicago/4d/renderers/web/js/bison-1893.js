// SPDX-License-Identifier: GPL-3.0-or-later
// T-4633. The Wild West's buffalo. The 1893 programme's item 17 is "the buffalo hunt"
// (data/sources/wild_west_programme_1893.json), and Hornaday's 1889 report lists the show's
// own herd: "a herd of live buffaloes of all ages. At present this herd contains eighteen
// head" (data/sources/hornaday_1889_extermination_bison.json). The body is lofted from that
// report's plate "Bull Buffalo in National Museum Group" (drawn by Ernest E. Thompson) and
// its table for the old bull: 5 ft 8 in at the shoulders to the skin and 6 ft to the top of
// the hair, 10 ft 2 in from nose to the root of the tail, the chest 3 ft 10 in deep, the
// tail's bones 15 in; the forehead's hair 16 in, the chin beard 11½ in, the fore-leg tuft
// 10½ in. The coat is his text's: Vandyke brown above, shading to black below and on the
// fore-arms, the shoulders paler, the head a dark burnt sienna, the horns black. The same
// rig as the 1871 town's cattle moves it (town-animals-1871.js). Eighteen are drawn: twelve
// in the pen and six in a yard behind the scenery, which run in the hunt. How many stood at
// Chicago in 1893, where they were kept and each animal's size are ours
// (L-1893-wild-west-company-4633, L-1893-wild-west-hunt-4633).
import * as THREE from 'three';
import { shapeGeometry, shapeRig, shapeMaterial, MODE, triangles } from './town-animals-1871.js';
import { PEN, YARD } from './wild-west-props-1893.js';

const BLACK = [.07, .055, .045, .9], DARK = [.1, .07, .05, .7], UNDER = [.08, .06, .05, .55];
const HEAD = [.17, .095, .055, .8], PALE = [.5, .4, .26, .4], HOOF = [.08, .07, .06, 1], HORN = [.06, .055, .05, 1];
const MUZZLE = [.07, .06, .055, .95], EYE = [.03, .03, .03, 1], TUFT = [.06, .045, .04, .95], MANE = [.11, .065, .04, .85];

// A ring between each pair of stations, on a smooth curve through them (Catmull-Rom), so the
// hump and the head read as round and not as a string of facets.
function smoothed(stations) {
  const out = [];
  for (let i = 0; i < stations.length; i++) {
    out.push(stations[i]);
    if (i + 1 === stations.length) break;
    const p0 = stations[Math.max(0, i - 1)], p1 = stations[i], p2 = stations[i + 1], p3 = stations[Math.min(stations.length - 1, i + 2)];
    const mid = [0, 1, 2, 3, 4, 5].map((k) => {
      const a = p0[k] ?? 0, b = p1[k] ?? 0, c = p2[k] ?? 0, d = p3[k] ?? 0, v = (-a + 9 * b + 9 * c - d) / 16;
      return k > 1 ? Math.max(Math.min(b, c) * .9, v) : v;
    });
    mid[5] = Math.min(1, Math.max(0, mid[5]));
    // The tone between two rings is the mean of theirs (a ring with none is the coat itself).
    const ta = p1[6], tb = p2[6], t = ta ?? tb;
    out.push([...mid, t ? [0, 1, 2].map((k) => ((ta ?? tb)[k] + (tb ?? ta)[k]) / 2).concat(((ta?.[3] ?? 0) + (tb?.[3] ?? 0)) / 2) : null]);
  }
  return out;
}

/** The bull, in the frame of town-animals-1871.js SHAPES: +z the nose, +y up, metres. */
const RAW = Object.freeze({
  kind: 'bison', picture: 'hornaday_1889_extermination_bison', exp: 2.1,
  // From the root of the tail forward: the low hind quarters, the back climbing to the hump
  // over the shoulders, the deep chest, the short heavy neck.
  body: [[-1.3, 1.27, .07, .09, .11], [-1.27, 1.25, .17, .17, .25], [-1.14, 1.21, .25, .25, .36], [-.82, 1.17, .29, .3, .36],
    [-.42, 1.19, .31, .33, .4], [-.02, 1.21, .33, .42, .46], [.3, 1.25, .34, .52, .56, 0, PALE], [.58, 1.25, .34, .6, .6, 0, PALE],
    [.84, 1.19, .3, .54, .54, 0, DARK], [1.02, 1.1, .26, .43, .47, 0, DARK]],
  // The head hangs low from the hump, the forehead broad and deep in hair.
  head: [[1.02, 1.1, .26, .43, .47, 0, DARK], [1.14, 1.07, .24, .33, .41, .3, HEAD], [1.27, 1.03, .23, .27, .36, .6, HEAD],
    [1.38, .98, .21, .21, .3, .9, HEAD], [1.47, .92, .17, .16, .2, 1, HEAD], [1.55, .85, .13, .115, .13, 1, HEAD],
    [1.61, .79, .1, .08, .09, 1, MUZZLE], [1.64, .75, .07, .05, .05, 1, MUZZLE]],
  legs: [ // front left, front right, hind left, hind right; the fore-arms in their long black hair
    [[.2, 1.0, .62, .15, 0, BLACK], [.2, .72, .63, .125, 0, BLACK], [.2, .5, .65, .1, .5, BLACK], [.2, .42, .65, .06, .8, DARK], [.2, .2, .65, .05, 1, DARK], [.2, .08, .66, .058, 1, HOOF], [.2, 0, .67, .062, 1, HOOF]],
    [[-.2, 1.0, .62, .15, 0, BLACK], [-.2, .72, .63, .125, 0, BLACK], [-.2, .5, .65, .1, .5, BLACK], [-.2, .42, .65, .06, .8, DARK], [-.2, .2, .65, .05, 1, DARK], [-.2, .08, .66, .058, 1, HOOF], [-.2, 0, .67, .062, 1, HOOF]],
    [[.19, 1.1, -.98, .16, 0], [.19, .8, -.92, .12, 0, UNDER], [.18, .52, -1.08, .07, .6, DARK], [.18, .22, -1.03, .052, 1, DARK], [.18, .08, -1.01, .058, 1, HOOF], [.18, 0, -1.0, .062, 1, HOOF]],
    [[-.19, 1.1, -.98, .16, 0], [-.19, .8, -.92, .12, 0, UNDER], [-.18, .52, -1.08, .07, .6, DARK], [-.18, .22, -1.03, .052, 1, DARK], [-.18, .08, -1.01, .058, 1, HOOF], [-.18, 0, -1.0, .062, 1, HOOF]],
  ],
  knees: [.5, .5, .52, .52],
  tail: [[0, 1.36, -1.3, .04, 0], [0, 1.16, -1.37, .028, .35], [0, .98, -1.38, .024, .7], [0, .82, -1.37, .05, 1, TUFT], [0, .62, -1.36, .028, 1, TUFT]],
  extras: [
    // the short black horns, out of the hair and up
    { part: 1, pts: [[.19, 1.07, 1.3, .045, 1, HORN], [.3, 1.1, 1.3, .036, 1, HORN], [.345, 1.2, 1.32, .022, 1, HORN], [.32, 1.29, 1.33, .008, 1, HORN]] },
    { part: 1, pts: [[-.19, 1.07, 1.3, .045, 1, HORN], [-.3, 1.1, 1.3, .036, 1, HORN], [-.345, 1.2, 1.32, .022, 1, HORN], [-.32, 1.29, 1.33, .008, 1, HORN]] },
    // the mop of hair on the forehead and crown
    { part: 1, pts: [[0, 1.26, 1.14, .12, .5, MANE], [0, 1.22, 1.24, .17, .8, MANE], [0, 1.17, 1.35, .17, 1, MANE], [0, 1.07, 1.45, .12, 1, MANE]] },
    // the dark mane from the poll back over the neck to the top of the hump
    { part: 0, pts: [[0, 1.44, 1.0, .13, 0, MANE], [0, 1.64, .82, .15, 0, MANE], [0, 1.73, .6, .13, 0, MANE], [0, 1.72, .34, .06, 0, MANE]] },
    // the chin beard
    { part: 1, pts: [[0, .74, 1.52, .085, 1, TUFT], [0, .6, 1.48, .07, 1, TUFT], [0, .46, 1.44, .028, 1, TUFT]] },
    // ears, small in the hair behind the horns
    { part: 1, pts: [[.2, 1.0, 1.22, .03, 1, HEAD], [.27, .985, 1.2, .04, 1, HEAD], [.31, .965, 1.18, .018, 1, HEAD]] },
    { part: 1, pts: [[-.2, 1.0, 1.22, .03, 1, HEAD], [-.27, .985, 1.2, .04, 1, HEAD], [-.31, .965, 1.18, .018, 1, HEAD]] },
    // eyes
    { part: 1, near: true, pts: [[.165, .97, 1.43, .02, 1, EYE], [.18, .965, 1.455, .017, 1, EYE]] },
    { part: 1, near: true, pts: [[-.165, .97, 1.43, .02, 1, EYE], [-.18, .965, 1.455, .017, 1, EYE]] },
  ],
  neck: [0, 1.3, .84], tailRoot: [0, 1.36, -1.3],
  gait: { cycle_m: 1.9, swing: .3, flex: .5 }, graze: { depth: .34, rate: .08 },
  lieDrop: .62, sit: null, length: 2.95,
});
export const BISON = Object.freeze({ ...RAW, body: smoothed(smoothed(RAW.body)), head: smoothed(smoothed(RAW.head)) });
/** The same bull with fewer rings, for the light level. */
export const BISON_FAR = Object.freeze({ ...RAW, body: smoothed(RAW.body), head: smoothed(RAW.head) });

/** The pen (arena metres: x east, z south) and the herd in it. `size` scales Hornaday's old bull. */
export { PEN };
const row = (x, z, yaw, size, mode = MODE.stand) => Object.freeze({ x, z, yaw, size, mode });
export const HERD = Object.freeze([
  row(89, 96, .4, 1), row(93.5, 99.5, 1.9, .8), row(96, 95.5, -.7, .78), row(99.5, 101, 2.6, .92), row(102, 96.5, .1, .76, MODE.lie),
  row(105.5, 100, -1.4, .8), row(108, 96, 2.2, .96), row(91, 105, -2.3, .78, MODE.lie), row(96.5, 106, .9, .58), row(101, 106.5, -.3, .8),
  row(106, 105.5, 1.3, .56), row(109, 103, -2.8, .82),
]);

// ---- the hunt ---------------------------------------------------------------------------
// T-4633. The programme's item 17: "BUFFALO HUNT, as it is in the Far West of North America
// —“Buffalo Bill” and Indians. The last of the only known Native Herd." A lithograph of the
// show (A. Hoen & Co., 1895; data/sources/hoen_wild_west_rough_riders_poster_1895.json)
// draws it: mounted men riding beside a running bull. No account read says how many head
// ran, by which way they came in or how long the chase lasted, so: six of Hornaday's
// eighteen wait in a yard behind the painted mountains, come out through the scenery's
// opening at a run, go twice round the arena's north half, the second time with the riders beside them, and
// go back the way they came (L-1893-wild-west-hunt-4633).
/** The yard behind the scenery's east wing (arena metres); its west side stands open. */
export { YARD };
/** The ring the chase runs on, and the moment (seconds into the riders' loop) the herd's leader passes `mark`. */
export const HUNT = Object.freeze({ x: 0, z: -24, rx: 40, rz: 28, a0: Math.PI + .6, a1: 5 * Math.PI - .6, mps: 10.5,
  mark: 262 * Math.PI / 180, at: 58.5 });
/** The six that run: how far behind the leader along the way, how far to its side, its size. */
export const RUNNERS = Object.freeze([[0, 0, .94], [2.7, 1.7, .8], [4.3, -1.5, .78], [7, .9, .84], [9.4, -1.3, .6], [12, 1.9, .8]]
  .map(([lag, side, size]) => Object.freeze({ lag, side, size })));

const ringPoint = (a, off = 0) => ({ x: HUNT.x + (HUNT.rx + off) * Math.sin(a), z: HUNT.z + (HUNT.rz + off) * Math.cos(a) });
// The way as one line of points half a metre apart: out of the yard, through the opening,
// onto the ring, round it, off it, back through the opening and round in the yard to where
// it began, so every animal ends each run where it started.
const WAY = (() => {
  const knots = [[24, -99], [14, -99.2], [5, -96.5], [-1, -88], [-7, -74], [-14, -60]];
  const first = knots.length;
  for (let a = HUNT.a0; a < HUNT.a1 + 1e-6; a += (HUNT.a1 - HUNT.a0) / 66) { const p = ringPoint(a); knots.push([p.x, p.z]); }
  const last = knots.length - 1;
  knots.push([12, -60], [3.5, -75], [.5, -88], [6, -98.5], [14, -104], [22, -105.4], [37, -105.4], [42.4, -104.5], [44.4, -102.2], [42.4, -99.9], [37, -99], [24, -99]);
  const P = [], at = (i) => knots[Math.max(0, Math.min(knots.length - 1, i))];
  for (let i = 0; i + 1 < knots.length; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], n = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / .5));
    for (let k = 0; k < n; k++) {
      const u = k / n, u2 = u * u, u3 = u2 * u;
      P.push([0, 1].map((j) => .5 * (2 * b[j] + (c[j] - a[j]) * u + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * u3)));
      if (k === 0 && i === first) P.onRing = P.length - 1;
      if (k === 0 && i === last) P.offRing = P.length - 1;
    }
  }
  P.push(knots[knots.length - 1]);
  const S = [0];
  for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const length = S[S.length - 1];
  // The leader's pace by where it is: off from a stand, a run through the arena, slowing to
  // come into the yard, a walk round to its place.
  const pace = (s) => Math.max(.25, Math.min(HUNT.mps, Math.sqrt(.36 + 4.4 * s), 2 + Math.max(0, length - s - 36) * .5, Math.sqrt(.06 + 1.4 * (length - s))));
  const T = [0];
  for (let i = 1; i < S.length; i++) T.push(T[i - 1] + (S[i] - S[i - 1]) / pace((S[i] + S[i - 1]) / 2));
  return { P, S, T, length, takes: T[T.length - 1], onRing: S[P.onRing], offRing: S[P.offRing] };
})();
// Where the leader is on the ring, by its angle (the ring's points are evenly spaced in angle).
const markS = WAY.onRing + (WAY.offRing - WAY.onRing) * (HUNT.mark - HUNT.a0) / (HUNT.a1 - HUNT.a0);
function timeAt(s) {
  let lo = 0, hi = WAY.S.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (WAY.S[m] <= s) lo = m; else hi = m; }
  return WAY.T[lo] + (WAY.T[hi] - WAY.T[lo]) * (s - WAY.S[lo]) / (WAY.S[hi] - WAY.S[lo] || 1);
}
/** When the herd starts from its yard and when the last of it stands again (seconds into the riders' loop). */
export const HUNT_FROM = HUNT.at - timeAt(markS), HUNT_UNTIL = HUNT_FROM + WAY.takes;
/** When the leader comes onto the ring and when it leaves it. */
export const RING_FROM = HUNT_FROM + timeAt(WAY.onRing), RING_UNTIL = HUNT_FROM + timeAt(WAY.offRing);
function wayAt(s) {
  if (s <= 0) return { x: WAY.P[0][0] - s, z: WAY.P[0][1], tx: -1, tz: 0 };
  s = Math.min(s, WAY.length - 1e-6);
  let lo = 0, hi = WAY.S.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (WAY.S[m] <= s) lo = m; else hi = m; }
  const u = (s - WAY.S[lo]) / (WAY.S[hi] - WAY.S[lo] || 1), a = WAY.P[lo], b = WAY.P[hi], c = WAY.P[Math.min(WAY.P.length - 1, hi + 1)], o = WAY.P[Math.max(0, lo - 1)];
  // The heading turns evenly along the piece, so an animal does not jerk at each point.
  const t0x = b[0] - o[0], t0z = b[1] - o[1], t1x = c[0] - a[0], t1z = c[1] - a[1], tx = t0x + (t1x - t0x) * u, tz = t0z + (t1z - t0z) * u, l = Math.hypot(tx, tz) || 1;
  return { x: a[0] + (b[0] - a[0]) * u, z: a[1] + (b[1] - a[1]) * u, tx: tx / l, tz: tz / l };
}
/** How far along the way the leader is `t` seconds into the riders' loop (0 before the hunt, the whole way after). */
export function leaderAt(t) {
  const u = t - HUNT_FROM;
  if (!(u > 0)) return 0;
  if (u >= WAY.takes) return WAY.length;
  let lo = 0, hi = WAY.T.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (WAY.T[m] <= u) lo = m; else hi = m; }
  return WAY.S[lo] + (WAY.S[hi] - WAY.S[lo]) * (u - WAY.T[lo]) / (WAY.T[hi] - WAY.T[lo] || 1);
}
/** Runner `k` at `t` seconds into the riders' loop: arena metres, heading (three's y turn), metres run, pace. */
export function runnerAt(k, t) {
  const r = RUNNERS[k], lead = leaderAt(t), s = lead - r.lag, p = wayAt(s);
  const moving = lead > 0 && lead < WAY.length;
  return { x: p.x + p.tz * r.side, z: p.z - p.tx * r.side, yaw: Math.atan2(p.tx, p.tz), run: Math.max(0, s + r.lag),
    mps: moving ? (leaderAt(t + .05) - leaderAt(t - .05)) / .1 : 0 };
}
// The ring by the metres run along it from where the herd comes onto it, for a rider beside
// the herd: `off` metres outside the herd's line. It goes on round past where the herd leaves.
const RING = (() => {
  const A = [], L = [0], STEP = .01;
  for (let a = HUNT.a0; a <= HUNT.a0 + 6.2 * Math.PI; a += STEP) A.push(a);
  for (let i = 1; i < A.length; i++) { const p = ringPoint(A[i - 1]), q = ringPoint(A[i]); L.push(L[i - 1] + Math.hypot(q.x - p.x, q.z - p.z)); }
  return { A, L };
})();
/** A place on the chase's ring: `m` metres round it from where the herd comes on, `off` metres outside. */
export function ringAt(m, off = 0) {
  const { A, L } = RING;
  m = Math.max(0, Math.min(L[L.length - 1] - 1e-6, m));
  let lo = 0, hi = L.length - 1;
  while (hi - lo > 1) { const k = (lo + hi) >> 1; if (L[k] <= m) lo = k; else hi = k; }
  return ringPoint(A[lo] + (A[hi] - A[lo]) * (m - L[lo]) / (L[hi] - L[lo] || 1), off);
}
/** Metres round the ring from where the herd comes on to the angle `a` (radians from the ring's south point, counted on from HUNT.a0). */
export function ringMetresTo(a) {
  const { A, L } = RING, u = Math.max(0, Math.min(A.length - 1.001, (a - HUNT.a0) / (A[1] - A[0]))), k = Math.floor(u);
  return L[k] + (L[k + 1] - L[k]) * (u - k);
}
/** How far round the ring the herd's leader is at `t` (it runs on at the hunt's pace for a rider to keep to after the herd has left). */
export function ringRun(t) {
  const off = RING_UNTIL, lead = leaderAt(Math.min(t, off)) - WAY.onRing;
  return lead + Math.max(0, t - off) * HUNT.mps;
}

// Linear: Vandyke brown, darker and warmer by the animal; the young of the year are redder.
const COATS = [[.075, .042, .022], [.06, .034, .019], [.09, .05, .026], [.068, .04, .024], [.1, .052, .024]];
const CALF = [.2, .1, .045];
// A running bison: longer strides and more knee than the town cow's walk the rig was drawn for.
const RUN = Object.freeze({ cycle_m: 2.3, swing: .52, flex: .85 });

/** The herd in its pen and the six in the yard: two instanced draws, the town cattle's rig. */
export function createBisonHerd({ detail = 'full' } = {}) {
  const level = detail === 'light' ? 'far' : 'near';
  const shared = { time: { value: 0 } };
  const S = detail === 'light' ? BISON_FAR : BISON;
  const group = new THREE.Group();
  group.name = 'Buffalo Bill’s Wild West · the buffalo herd';
  const one = new THREE.Object3D();
  const flock = (name, count, gait) => {
    const geometry = shapeGeometry(S, level, 'bison');
    const material = shapeMaterial({ S: { ...BISON, gait }, R: shapeRig(BISON, 0), kind: 'bison', pattern: [0, -1, 99, 3.2], roughness: .95 }, 'near', shared);
    const add = (attr, size) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(count * size), size);
      geometry.setAttribute(attr, a);
      return a;
    };
    const anim = add('aAnim', 4), coat = add('aCoat', 4), base = add('aBase', 3);
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.castShadow = detail !== 'light';
    mesh.receiveShadow = true;
    group.add(mesh);
    return { geometry, material, mesh, anim, coat, base };
  };
  const pen = flock('wild-west-1893:buffalo', HERD.length, BISON.gait);
  for (const [i, b] of HERD.entries()) {
    one.position.set(b.x, 0, b.z);
    one.rotation.set(0, b.yaw, 0);
    one.scale.setScalar(b.size);
    one.updateMatrix();
    pen.mesh.setMatrixAt(i, one.matrix);
    const c = b.size < .6 ? CALF : COATS[i % COATS.length];
    pen.anim.setXYZW(i, (i * .618034) % 1, b.mode, 0, 1);
    pen.coat.setXYZW(i, c[0], c[1], c[2], 0);
    pen.base.setXYZ(i, c[0], c[1], c[2]);
  }
  pen.mesh.instanceMatrix.needsUpdate = true;
  const run = flock('wild-west-1893:buffalo-hunt', RUNNERS.length, RUN);
  for (const [k, r] of RUNNERS.entries()) {
    const c = r.size < .65 ? CALF : COATS[(k + 2) % COATS.length];
    run.coat.setXYZW(k, c[0], c[1], c[2], 0);
    run.base.setXYZ(k, c[0], c[1], c[2]);
  }
  let shown = NaN;
  // The six: standing in the yard, or along the way at a moment of the riders' loop.
  function pose(loop) {
    const t = loop ?? -1;
    if (t === shown) return;
    shown = t;
    for (const [k, r] of RUNNERS.entries()) {
      const p = runnerAt(k, t), going = p.mps > .2, stride = p.run / (RUN.cycle_m * r.size), fast = Math.min(1, p.mps / HUNT.mps);
      // A run rocks the whole animal: down on the fore feet, up off the hind ones.
      one.position.set(p.x, going ? .1 * fast * Math.abs(Math.sin(stride * Math.PI)) * r.size : 0, p.z);
      one.rotation.set(going ? .09 * fast * Math.sin(stride * 2 * Math.PI) : 0, p.yaw, 0, 'YXZ');
      one.scale.setScalar(r.size);
      one.updateMatrix();
      run.mesh.setMatrixAt(k, one.matrix);
      run.anim.setXYZW(k, (k * .618034 + .31) % 1, going ? MODE.walk : MODE.stand, going ? stride % 1 : 0, 1);
    }
    run.mesh.instanceMatrix.needsUpdate = true;
    run.anim.needsUpdate = true;
  }
  pose(null);
  return {
    group, triangles: triangles(pen.geometry) * (HERD.length + RUNNERS.length),
    /** `loop`: seconds into the riders' loop while a performance is on, or null. */
    update(seconds, loop = null) { shared.time.value = seconds; pose(loop); },
    dispose() {
      group.removeFromParent();
      for (const f of [pen, run]) { f.geometry.dispose(); f.material.dispose(); f.mesh.dispose(); }
    },
  };
}
