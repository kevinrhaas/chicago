// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * train-stock-1871.js — the 1871 trains' rolling stock, built as solids (T-4121; first built T-3945).
 *
 * Kevin, 2026-12-09: "rebuild the 1871 Illinois Central locomotive using documented period
 * photographs and engineering drawings of American 4-4-0 steam locomotives in service by 1871 ...
 * Accurate proportions, boiler diameter, wheelbase and overall silhouette ... Functional pistons,
 * connecting rods, crankpins ... Period-correct smokestack appropriate to the fuel used ... Prioritize
 * historical fidelity, realistic geometry and mechanical authenticity over stylized simplification."
 *
 * THE ENGINE is the American type (4-4-0) of 1868, laid out to the side views of the Central
 * Pacific's Jupiter (Schenectady, 1868) and the Union Pacific's No. 119 (Rogers, 1868), the two
 * engines O'Connor rebuilt to within a quarter inch of their 1869 photographs (National Park Service,
 * "Everlasting Steam"), read with 60-inch drivers: the drivers 2.44 m apart under the boiler's back,
 * the four-wheel truck under the smokebox, the cylinders level with the axles over the truck, the
 * boiler's centre 1.92 m over the rail and 1.16 m through, the wagon top over the firebox carrying
 * the brass steam dome, the sand box on the boiler's middle, the bell in its yoke behind the stack,
 * the square oil headlamp on its bracket over the smokebox, the wooden cab over the firebox with its
 * front and side windows, the open back under the roof's overhang, the backhead and its fittings
 * seen through the openings, the slatted pilot sloped forward to its point. Its stack is for its
 * fuel: a road that burned coal (the Illinois Central had twenty-one coal-burners in use by April 1858,
 * Scientific American; the Burlington's coal is reconstructed, L-1871-locomotive-4121) has the No. 119's
 * straight stack and coal in its tender; the rest the Jupiter's balloon stack and cordwood.
 *
 * THE MOTION is drawn apart so it works: each side's two crankpins (the right side leading by a
 * quarter turn) carry the side rod; the main rod runs from the crosshead, sliding in its guides
 * behind the cylinder, to the back driver's pin; the piston rod goes in and out of the cylinder
 * with the crosshead. `locoMotion(roll)` gives every part's place for a roll of the wheels, so the
 * rods, crossheads and drivers turn together however far the train has run.
 *
 * Every part carries its finish (`aFinish`: roughness, metalness) so the brass shines, the Russia
 * iron jacket has its blue-grey lustre, the paint is varnished and the iron is dull; the wear over
 * it is weathering.js's 'rolling' (soot, cinders, faded and chipped paint, rust, road dust).
 *
 * Triangles: the engine about 14,000 (one draw per fuel, only near the eye; no engine stands in a
 * yard), a coach about 3,000, a box car about 2,000 (they stand by the hundred).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { spokedWheelGeometry } from './weathering.js';

export const DRIVER_R = 0.762;            // 60-inch drivers
export const TRUCK_R = 0.356;             // the engine truck's 28-inch wheels
export const WHEEL_R = 0.42;              // the cars' and tender's 33-inch wheels
export const GAUGE_HALF = 0.7175;
/** The 1871 smooth sweep, round 2 (2026-12-24): a hand brake's wheel (0.40 to 0.48 m across, at the head of its staff
 *  over a coach's platform, a box car's roof and the tender's deck) turned in this many sides reads round from the
 *  platform beside it; in ten (twelve on the tender) it was a plain decagon against the sky. The builders below take
 *  it as `brakeSides` and keep their old count unless told, so 1893's cars (fair-rail-1893.js, ic-terminal-run-1893.js)
 *  cost what they did; trains-1871.js asks for it. A car in full is drawn only near the eye (trains-1871.js MID_M),
 *  so the 36 triangles a wheel are spent only there. */
export const BRAKE_WHEEL_SIDES = 16;
/** The 1871 smooth sweep, round 3 (2026-12-24): how round a body is built, the builders' `round`. Unset (1893's cars) is the
 *  shape as it was. ROUND.car: the 1871 car at every tier, its roofs drawn as the arcs they are, a tender's tank turned at its
 *  back corners and its coping flared, the cordwood's ends round, all paid for by faces nobody can see. ROUND.near: the same in
 *  more chords, every turned part in more sides (`turned`), the cordwood packed: only close to the eye (trains-1871.js FINE_CAR_M). */
export const ROUND = Object.freeze({ car: 1, near: 2 });
/** The sides a turned part of radius `r` takes close to the eye; four sides are a square thing, kept. */
const turned = (seg, r) => (seg === 4 ? 4 : Math.max(seg, r > 0.5 ? 40 : r > 0.3 ? 32 : r > 0.15 ? 24 : r > 0.05 ? 16 : 10));
export const CRANK_R = 0.305;             // half the 24-inch stroke

/** The engine's layout in its frame (z forward from the middle of its 9.9 m over the drawbar and pilot). */
export const LOCO = Object.freeze({
  length: 9.9, zR: -3.69, zF: -1.25, zT: 2.35, truckHalf: 0.93,
  yB: 1.92, rB: 0.58, cylY: 0.8, cylX: 0.965, mainX: 0.965, sideX: 0.885, mainL: 3.68,
  stackZ: 2.3, stackTop: { coal: 4.55, wood: 4.46, straight: 4.55, balloon: 4.46, diamond: 4.5 }, cylZ: 2.35, domeZ: -2.45, cab: [-4.74, -3.08], floorY: 1.62,
});
export const DRIVERS_Z = Object.freeze([LOCO.zF, LOCO.zR]);
/** Where the crosshead stands at mid-stroke (z), from the main rod's length. */
const ZC0 = LOCO.zR + Math.sqrt(LOCO.mainL ** 2 - (LOCO.cylY - DRIVER_R) ** 2);

const C = (hex) => new THREE.Color(hex);
/** A finish: colour, livery (1: the road's paint times the colour), roughness, metalness. */
const F = (hex, r = 0.78, m = 0.05, l = 0) => Object.freeze({ c: C(hex), l, r, m });
export const BASE_ROUGH = 0.78;
const P = Object.freeze({
  iron: F('#24211e', 0.72, 0.35), dark: F('#171615', 0.8, 0.2), black: F('#111216', 0.7, 0.15),
  jacket: F('#5f6d77', 0.32, 0.62), brass: F('#c49a45', 0.26, 0.92), brassDull: F('#a98438', 0.4, 0.85),
  steel: F('#8e9499', 0.3, 0.9), red: F('#8c2b1b', 0.55, 0.05), redDark: F('#5e1d13', 0.6, 0.05),
  livery: F('#ffffff', 0.45, 0.04, 1), liveryShade: F('#cfcfcf', 0.5, 0.04, 1), gilt: F('#c9a55a', 0.35, 0.75),
  // T-4139: a body's painted sheathing, its boards drawn by stockMaterial (livery 2: the road's paint, in boards)
  sheath: F('#ffffff', 0.62, 0.02, 2),
  wood: F('#6b4527', 0.6, 0.02), woodVarnish: F('#7d4f2a', 0.38, 0.03), deck: F('#5a4630', 0.85, 0.02),
  roof: F('#3b3530', 0.85, 0.05), glass: F('#1b1f22', 0.08, 0.3), lamp: F('#f3e7bd', 0.15, 0.1), white: F('#e8e3d4', 0.3, 0.05),
  coal: F('#101012', 0.5, 0.04), cord: F('#6d5236', 0.92, 0.01), logEnd: F('#9c7a52', 0.9, 0.01), lumber: F('#b9935e', 0.85, 0.01),
  lumberEdge: F('#7d6240', 0.85, 0.01),
  // T-4168: the load's packs, fresh from the mill and weathered in the yard
  lumberPale: F('#c7a46e', 0.85, 0.01), lumberGrey: F('#9a8a72', 0.9, 0.01), lumberDark: F('#8f6f46', 0.87, 0.01), plush: F('#6e1f1c', 0.95, 0.0),
});
export const PALETTE = P;
/** T-4157: the stack an engine burning `fuel` carries unless its road names another: No. 119's straight stack on coal, Jupiter's balloon on wood. */
export const stackOfFuel = (fuel) => (fuel === 'coal' ? 'straight' : 'balloon');
/** T-4157: the stacks and the coach roofs a road may name (trains_1871_spec.json `stack`, `coach`). */
export const STACKS = Object.freeze(['straight', 'balloon', 'diamond']);
export const ROOFS = Object.freeze(['clerestory', 'arched']);

// ---- the builder ---------------------------------------------------------------------------

/** Solids pushed in the car's frame (x across, y up from the rail head, z forward), each with its finish;
 *  `near`: turned parts in the sides they take close to the eye. */
export function builder(near = false) {
  const parts = [], axles = [];
  const paint = (g, f) => {
    if (g.index) g = g.toNonIndexed();
    g.deleteAttribute('uv');
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const n = g.getAttribute('position').count, col = new Float32Array(n * 3), liv = new Float32Array(n), fin = new Float32Array(n * 2), conf = new Float32Array(n).fill(1);
    for (let i = 0; i < n; i++) {
      col[i * 3] = f.c.r; col[i * 3 + 1] = f.c.g; col[i * 3 + 2] = f.c.b; liv[i] = f.l; fin[i * 2] = f.r; fin[i * 2 + 1] = f.m;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aLivery', new THREE.BufferAttribute(liv, 1));
    g.setAttribute('aFinish', new THREE.BufferAttribute(fin, 2));
    g.setAttribute('_confidence', new THREE.BufferAttribute(conf, 1));
    parts.push(g);
  };
  const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), Q = new THREE.Quaternion();
  const api = {
    add(g, f) { paint(g, f); },
    /** A box from (x0,y0,z0) to (x1,y1,z1). */
    box(x0, y0, z0, x1, y1, z1, f) {
      const g = new THREE.BoxGeometry(Math.max(1e-3, Math.abs(x1 - x0)), Math.max(1e-3, Math.abs(y1 - y0)), Math.max(1e-3, Math.abs(z1 - z0)));
      g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      paint(g, f);
    },
    /** Both sides' copies of a box (x0..x1, mirrored). */
    pair(x0, y0, z0, x1, y1, z1, f) { api.box(x0, y0, z0, x1, y1, z1, f); api.box(-x1, y0, z0, -x0, y1, z1, f); },
    /** A smooth sheet over a grid of points, rows then columns, lit as the curve it is; the side a row and a column turn
     *  counter-clockwise from (row x column) faces out. */
    sheet(rows, f) {
      const g = new THREE.BufferGeometry(), c = rows[0].length, idx = [];
      g.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(2), 3));
      for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < c - 1; j++) { const a = i * c + j, b = a + c; idx.push(a, b, b + 1, a, b + 1, a + 1); }
      g.setIndex(idx); g.computeVertexNormals();
      paint(g, f);
    },
    /** A flat face over an outline (convex enough to fan from its first corner), counter-clockwise from the side that shows. */
    fan(pts, f) {
      const g = new THREE.BufferGeometry(), v = [];
      for (let i = 1; i < pts.length - 1; i++) v.push(...pts[0], ...pts[i], ...pts[i + 1]);
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
      paint(g, f);
    },
    /** A round end on each side at x and -x, centred at (y, z): a log's cut end. */
    ends(x, y, z, r, seg, f) {
      for (const s of [-1, 1]) api.fan(Array.from({ length: seg }, (_, i) => [s * x, y + r * Math.cos(i * 2 * Math.PI / seg), z + s * r * Math.sin(i * 2 * Math.PI / seg)]), f);
    },
    /** A box's four walls, its top and foot left out (they lie under the roof and on the sills). */
    walls(x0, y0, z0, x1, y1, z1, f) {
      for (const s of [-1, 1]) { const z = s > 0 ? z1 : z0, a = s > 0 ? x0 : x1, b = s > 0 ? x1 : x0; api.face([a, y0, z], [b, y0, z], [b, y1, z], [a, y1, z], f); }
      api.skin(x1, y0, z0, y1, z1, f);
    },
    /** pair() laid on a body's side: its inner face, which nobody sees, left out. */
    trim(x0, y0, z0, x1, y1, z1, f) {
      for (const s of [-1, 1]) {
        const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).toNonIndexed();
        for (const k of ['position', 'normal']) { const a = g.getAttribute(k).array, cut = s > 0 ? 18 : 0; g.setAttribute(k, new THREE.BufferAttribute(Float32Array.from([...a.slice(0, cut), ...a.slice(cut + 18)]), 3)); }
        g.translate(s * (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
        paint(g, f);
      }
    },
    /** A cylinder (or frustum rA at a .. rB at b) along `axis`, centred at (u, v) across it. */
    cyl(axis, u, v, a, b, rA, rB, f, seg = 12, open = false) {
      if (near) seg = turned(seg === 4 ? 5 : seg, Math.max(rA, rB));
      const g = new THREE.CylinderGeometry(rB, rA, Math.max(1e-3, Math.abs(b - a)), seg, 1, open);
      if (axis === 'z') { g.rotateX(Math.PI / 2); g.translate(u, v, (a + b) / 2); }
      else if (axis === 'x') { g.rotateZ(-Math.PI / 2); g.translate((a + b) / 2, u, v); }
      else g.translate(u, (a + b) / 2, v);
      paint(g, f);
    },
    /** A turned solid about `axis` through (u, v): profile [[r, h], ...] with h along the axis from h0. */
    lathe(axis, u, v, h0, profile, f, seg = 16) {
      if (near) seg = turned(seg, Math.max(...profile.map((p) => p[0])));
      const g = new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(Math.max(r, 1e-4), h)), seg);
      if (axis === 'z') { g.rotateX(Math.PI / 2); g.translate(u, v, h0); }
      else if (axis === 'x') { g.rotateZ(-Math.PI / 2); g.translate(h0, u, v); }
      else g.translate(u, h0, v);
      paint(g, f);
    },
    /** A bar of section w×h (or round, r = w/2, when h is 0) from point p to point q. */
    bar(p, q, w, h, f, sides = 6) {
      if (near) sides = turned(sides + 1, w / 2);
      tmpA.set(...p); tmpB.set(...q);
      const L = tmpA.distanceTo(tmpB);
      if (L < 1e-4) return;
      const g = h ? new THREE.BoxGeometry(w, L, h) : new THREE.CylinderGeometry(w / 2, w / 2, L, sides, 1, true);
      Q.setFromUnitVectors(Y, tmpB.clone().sub(tmpA).normalize());
      g.applyQuaternion(Q);
      g.translate((tmpA.x + tmpB.x) / 2, (tmpA.y + tmpB.y) / 2, (tmpA.z + tmpB.z) / 2);
      paint(g, f);
    },
    /** A flat four-cornered face, seen from both sides. */
    quad(p0, p1, p2, p3, f) {
      const v = [p0, p1, p2, p0, p2, p3, p0, p2, p1, p0, p3, p2].flat();
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      g.computeVertexNormals();
      paint(g, f);
    },
    /** A face seen from one side only (corners counter-clockwise from that side). */
    face(p0, p1, p2, p3, f) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([p0, p1, p2, p0, p2, p3].flat(), 3));
      g.computeVertexNormals();
      paint(g, f);
    },
    /** Both sides' outward faces at ±x over y0..y1, z0..z1: a seam, a pane or a batten that only shows its face. */
    skin(x, y0, z0, y1, z1, f) {
      api.face([x, y0, z1], [x, y0, z0], [x, y1, z0], [x, y1, z1], f);
      api.face([-x, y0, z0], [-x, y0, z1], [-x, y1, z1], [-x, y1, z0], f);
    },
    /** skin() that the middle distance keeps (its windows and doors). */
    skinMid(x, y0, z0, y1, z1, f) {
      api.face([x, y0, z1], [x, y0, z0], [x, y1, z0], [x, y1, z1], f);
      api.face([-x, y0, z0], [-x, y0, z1], [-x, y1, z1], [-x, y1, z0], f);
    },
    /** A rivet head on a face whose outward normal is `n` (a unit axis vector): a low four-sided boss. */
    rivets(points, n, f, size = 0.022) {
      const pos = [];
      const [nx, ny, nz] = n;
      // two axes across the face
      const ax = Math.abs(nx) > 0.5 ? [0, 1, 0] : [1, 0, 0];
      const bx = [ny * ax[2] - nz * ax[1], nz * ax[0] - nx * ax[2], nx * ax[1] - ny * ax[0]];
      const s = size / 2, hgt = size * 0.55;
      for (const p of points) {
        const c = [0, 1, 2].map(i => p[i] + n[i] * hgt);
        const k = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => [0, 1, 2].map(i => p[i] + ax[i] * a * s + bx[i] * b * s));
        for (let i = 0; i < 4; i++) {
          const A = k[i], B = k[(i + 1) % 4];
          // wound to face out along n
          const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], w = [c[0] - A[0], c[1] - A[1], c[2] - A[2]];
          const cr = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
          const mid = [(A[0] + B[0] + c[0]) / 3 - p[0], (A[1] + B[1] + c[1]) / 3 - p[1], (A[2] + B[2] + c[2]) / 3 - p[2]];
          if (cr[0] * mid[0] + cr[1] * mid[1] + cr[2] * mid[2] < 0) pos.push(...A, ...c, ...B); else pos.push(...A, ...B, ...c);
        }
      }
      if (!pos.length) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals();
      paint(g, f);
    },
    /** Where a wheelset turns under this car: its axle's z and its wheels' radius (drawn on its own, wheelsetGeometry). */
    axle(z, r = WHEEL_R) { axles.push({ z, r }); },
    done() {
      const g = mergeGeometries(parts, false);
      for (const p of parts) p.dispose();
      g.computeBoundingSphere();
      g.userData.axles = axles.map(a => a.z);
      g.userData.axleR = axles.map(a => a.r);
      return g;
    },
  };
  return api;
}

/** Gilt pinstripe round a rectangle on a side face at x (the face looking out along sign(x)), y0..y1 × z0..z1. */
function stripe(B, x, y0, y1, z0, z1, w = 0.018, f = P.gilt) {
  // only its face: it stands 4 mm off the panel, and its edges, which nobody sees, cost five times what it does
  const s = Math.sign(x) || 1, X = x + s * 0.004;
  const one = (a, b, c, d) => B.face([X, a, s > 0 ? d : c], [X, a, s > 0 ? c : d], [X, b, s > 0 ? c : d], [X, b, s > 0 ? d : c], f);
  one(y0, y0 + w, z0, z1); one(y1 - w, y1, z0, z1); one(y0, y1, z0, z0 + w); one(y0, y1, z1 - w, z1);
}

/**
 * A four-wheel truck at z, wheel centres ±wb: for the cars and the tender the arch-bar truck (top
 * and bottom bars, journal boxes over the axles, the bolster on its springs between the column posts);
 * for the engine (`engine`) the swing truck's frame, its equalizers and centre casting. The wheelsets
 * themselves turn on their own (wheelsetGeometry).
 */
export function truck(B, z, wb = 0.8, r = WHEEL_R, engine = false) {
  for (const dz of [-wb, wb]) B.axle(z + dz, r);
  const xo = GAUGE_HALF + 0.17;
  if (engine) {
    for (const s of [-1, 1]) {
      const x0 = s * (GAUGE_HALF + 0.11), x1 = s * (GAUGE_HALF + 0.19);
      const lo = Math.min(x0, x1), hi = Math.max(x0, x1);
      B.box(lo, r - 0.07, z - wb - 0.22, hi, r + 0.13, z + wb + 0.22, P.dark);              // the frame's side
      for (const dz of [-wb, wb]) B.box(lo - 0.01, r - 0.12, z + dz - 0.14, hi + 0.01, r + 0.16, z + dz + 0.14, P.iron);   // the boxes
      B.box(lo, r + 0.13, z - wb + 0.1, hi, r + 0.2, z + wb - 0.1, P.iron);                  // the equalizer over them
    }
    B.box(-xo, r + 0.06, z - 0.2, xo, r + 0.18, z + 0.2, P.dark);                             // the cross frame
    B.cyl('y', 0, z, r + 0.18, r + 0.3, 0.28, 0.24, P.iron, 10);                               // the centre casting
    return;
  }
  const yb = r - 0.08, yt = r + 0.2, ya = r + 0.34;
  for (const s of [-1, 1]) {
    const x0 = s * (GAUGE_HALF + 0.12), x1 = s * (GAUGE_HALF + 0.19);
    const lo = Math.min(x0, x1), hi = Math.max(x0, x1);
    // the bottom bar, and the arch bar over it rising from the boxes to the columns
    B.box(lo, yb - 0.04, z - wb - 0.18, hi, yb, z + wb + 0.18, P.iron);
    B.bar([s * (GAUGE_HALF + 0.155), yt, z - wb - 0.16], [s * (GAUGE_HALF + 0.155), ya, z - 0.34], 0.06, 0.04, P.iron);
    B.bar([s * (GAUGE_HALF + 0.155), yt, z + wb + 0.16], [s * (GAUGE_HALF + 0.155), ya, z + 0.34], 0.06, 0.04, P.iron);
    B.box(lo, ya - 0.04, z - 0.36, hi, ya, z + 0.36, P.iron);
    for (const dz of [-wb, wb]) {
      B.box(lo - 0.02, r - 0.11, z + dz - 0.13, hi + 0.02, r + 0.17, z + dz + 0.13, P.dark);   // the journal box
      B.box(lo - 0.03, r + 0.12, z + dz - 0.15, hi + 0.03, r + 0.15, z + dz + 0.15, P.dark);   // its lid
    }
    // the column posts, and the springs under the bolster's end between them
    for (const dz of [-0.3, 0.3]) B.box(lo, yb, z + dz - 0.03, hi, ya, z + dz + 0.03, P.iron);
    for (const dz of [-0.13, 0, 0.13]) B.cyl('y', s * (GAUGE_HALF + 0.155), z + dz, yb + 0.02, yb + 0.16, 0.05, 0.05, P.iron, 6);
  }
  B.box(-xo - 0.04, r + 0.12, z - 0.18, xo + 0.04, r + 0.3, z + 0.18, P.wood);                // the bolster
  B.box(-xo, yb - 0.02, z - 0.14, xo, yb + 0.06, z + 0.14, P.dark);                           // the spring plank
  // brake beams and shoes inside the wheels
  for (const s of [-1, 1]) {
    const zb = z + s * (wb - r - 0.07);
    B.box(-GAUGE_HALF - 0.05, r - 0.06, zb - 0.04, GAUGE_HALF + 0.05, r + 0.02, zb + 0.04, P.wood);
    for (const t of [-1, 1]) B.box(t * GAUGE_HALF - 0.05, r - 0.2, zb - 0.05 + s * 0.02, t * GAUGE_HALF + 0.05, r + 0.12, zb + 0.05 + s * 0.02, P.iron);
  }
}

/** A truck's wheelset, its axle on x through the origin: two spoked cast-iron wheels on their axle.
 *  `fine` (the 1871 smooth sweep, 2026-12-20): the set drawn close to the eye (trains-1871.js FINE_WHEEL_M),
 *  its tread, flange and hub turned in twice the sides so the wheel's edge reads round, not ten-sided. */
export function wheelsetGeometry({ fine = false } = {}) {
  const B = builder(), seg = fine ? 24 : 10;
  for (const s of [-1, 1]) B.add(spokedWheelGeometry(WHEEL_R, 0.12, { spokes: 6, seg, hubSides: fine ? 12 : 6 }).translate(s * GAUGE_HALF, 0, 0), P.iron);
  for (const s of [-1, 1]) B.cyl('x', 0, 0, s * (GAUGE_HALF - 0.06), s * (GAUGE_HALF - 0.04), WHEEL_R + 0.035, WHEEL_R + 0.035, P.iron, seg, true);   // the flange
  B.cyl('x', 0, 0, -GAUGE_HALF, GAUGE_HALF, 0.06, 0.06, P.iron, fine ? 10 : 6);
  return B.done();
}

/** A link-and-pin drawhead at the end s (+1 front, -1 back) of a car whose end is ze; `link` adds the link. */
export function drawhead(B, s, ze, y = 0.98, link = true) {
  B.box(-0.13, y - 0.1, ze - s * 0.32, 0.13, y + 0.1, ze - s * 0.02, P.iron);
  B.box(-0.09, y - 0.07, ze - s * 0.02 - 0.0, 0.09, y + 0.07, ze + s * 0.04, P.iron);
  B.cyl('y', 0, ze - s * 0.12, y + 0.1, y + 0.2, 0.025, 0.025, P.iron, 5);       // the pin
  if (link) {
    B.box(-0.035, y - 0.025, Math.min(ze, ze + s * 0.27), 0.035, y + 0.025, Math.max(ze, ze + s * 0.27), P.iron);
  }
}

// ---- the engine ----------------------------------------------------------------------------

/**
 * The American-type engine for `fuel` ('coal' or 'wood'), z from its drawbar (-4.95) to its pilot's
 * point (+4.9). The driving wheels, rods and crossheads are drawn on their own (driverGeometry,
 * sideRodGeometry, mainRodGeometry, crossheadGeometry) where locoMotion puts them.
 */
export function locoGeometry({ fuel = 'wood', stack = stackOfFuel(fuel), round = 0 } = {}) {
  const B = builder(round === ROUND.near);
  const { zR, zF, zT, truckHalf, yB, rB } = LOCO, L2 = LOCO.length / 2;
  const zSmokeF = 3.45, zSmokeB = 1.95, zFireF = -1.95, zCabF = LOCO.cab[1], zCabB = LOCO.cab[0], yF = LOCO.floorY;
  const rS = 0.64, rW = 0.66;                                    // the smokebox's and the wagon top's radii

  // -- the frame, running boards, deck, steps
  B.pair(0.47, 0.62, -L2 + 0.25, 0.57, 0.98, zT + 1.35, P.dark);             // bar frames
  for (const z of DRIVERS_Z) B.pair(0.46, 0.5, z - 0.22, 0.6, 1.0, z + 0.22, P.iron);    // the pedestals and axle boxes
  B.pair(0.5, 1.0, zR - 0.1, 0.58, 1.08, zF + 0.1, P.iron);                  // the equalizer between them
  B.box(-0.7, 0.8, -L2 + 0.05, 0.7, 1.12, -L2 + 0.25, P.dark);              // the back buffer beam
  drawhead(B, -1, -L2 + 0.05, 0.98, false);
  B.pair(0.7, yF - 0.05, zCabF + 0.1, 1.33, yF, zSmokeF - 0.25, P.deck);     // the running boards
  B.pair(1.31, yF - 0.07, zCabF + 0.1, 1.345, yF + 0.01, zSmokeF - 0.25, P.brass);   // their brass edging
  B.box(-1.3, yF - 0.1, -L2 + 0.15, 1.3, yF, zCabF + 0.1, P.deck);           // the cab's deck
  B.box(-0.75, yF - 0.04, -L2 - 0.12, 0.75, yF - 0.01, -L2 + 0.15, P.iron);  // the fall plate to the tender
  for (const s of [-1, 1]) {                                                 // the gangway steps
    B.box(s * 1.16 - 0.14, 0.62, zCabB - 0.18, s * 1.16 + 0.14, 0.66, zCabB + 0.08, P.iron);
    B.box(s * 1.16 - 0.14, 1.12, zCabB - 0.18, s * 1.16 + 0.14, 1.16, zCabB + 0.08, P.iron);
    B.bar([s * 1.28, 0.62, zCabB - 0.05], [s * 1.28, yF, zCabB - 0.05], 0.03, 0.03, P.iron);
    B.bar([s * 1.04, 0.62, zCabB - 0.05], [s * 1.04, yF, zCabB - 0.05], 0.03, 0.03, P.iron);
  }

  // -- the boiler: smokebox, barrel and its bands, the wagon top over the firebox
  B.cyl('z', 0, yB, zSmokeB, zSmokeF, rS, rS, P.black, 24);
  B.cyl('z', 0, yB, zSmokeF, zSmokeF + 0.05, rS - 0.03, rS - 0.03, P.black, 24);      // the front's ring
  B.cyl('z', 0, yB, zSmokeF + 0.05, zSmokeF + 0.09, rS - 0.12, rS - 0.14, P.dark, 24);   // the door
  B.cyl('z', 0, yB, zSmokeF + 0.09, zSmokeF + 0.12, 0.07, 0.05, P.brass, 10);          // its handle boss
  for (const s of [-1, 1]) B.box(s * 0.32 - 0.05, yB - 0.03, zSmokeF + 0.05, s * 0.32 + 0.05, yB + 0.03, zSmokeF + 0.1, P.iron);   // the dogs
  B.cyl('z', 0, yB, zFireF + 0.35, zSmokeB, rB, rB, P.jacket, 24);                     // the barrel's courses
  B.lathe('z', 0, yB, zFireF, [[rW, 0], [rW, 0.02], [rB, 0.35]], P.jacket, 24);       // the cone up to the wagon top
  B.cyl('z', 0, yB, zCabF - 0.27, zFireF, rW, rW, P.jacket, 24);                      // the wagon top, through the cab front
  for (const z of [zSmokeB - 0.01, 1.15, 0.2, -0.75, zFireF + 0.36, zFireF - 0.02, -2.95]) {
    const r = z < zFireF + 0.2 ? rW : rB;
    B.cyl('z', 0, yB, z - 0.035, z + 0.035, r + 0.012, r + 0.012, P.brass, 24);       // the boiler bands, brass
  }
  // the firebox's sides below the wagon top, between the frames, its back in the cab (the backhead)
  B.box(-0.56, 0.92, zCabF - 0.27, 0.56, yB - 0.2, zFireF + 0.2, P.jacket);
  B.box(-0.6, 0.86, zCabF - 0.27, 0.6, 0.95, zFireF + 0.2, P.iron);                   // the mud ring
  // the handrails along the boiler, on their stanchions
  for (const s of [-1, 1]) {
    const x = s * (rB + 0.11), y = yB + 0.3;
    B.bar([x, y, zCabF + 0.05], [x, y, zSmokeB + 0.4], 0.03, 0, P.steel, 5);
    for (const z of [zCabF + 0.15, -1.2, 0.6, zSmokeB + 0.35]) B.bar([s * (rB - 0.02), y - 0.04, z], [x, y, z], 0.022, 0, P.steel, 4);
  }

  // -- the saddle, cylinders, steam chests and steam pipes; the guides and their yoke
  B.box(-0.9, 0.62, zT - 0.55, 0.9, yB - 0.25, zT + 0.62, P.black);                   // the saddle under the smokebox
  for (const s of [-1, 1]) {
    const x = s * LOCO.cylX, y = LOCO.cylY, z0 = zT - 0.52, z1 = zT + 0.52;
    B.cyl('z', x, y, z0, z1, 0.26, 0.26, P.jacket, 16);                                // the lagged cylinder
    for (const z of [z0, z1 - 0.05]) B.cyl('z', x, y, z, z + 0.05, 0.285, 0.285, P.brass, 16);   // its brass bands
    B.cyl('z', x, y, z1, z1 + 0.06, 0.25, 0.23, P.brassDull, 16);                     // the front head
    B.cyl('z', x, y, z0 - 0.05, z0, 0.24, 0.24, P.dark, 16);                           // the back head
    B.cyl('z', x, y, z0 - 0.13, z0 - 0.05, 0.07, 0.06, P.iron, 8);                     // the gland the piston rod runs in
    const xc = s * (LOCO.cylX - 0.06);
    B.box(Math.min(xc - s * 0.2, xc + s * 0.2), y + 0.24, z0 + 0.12, Math.max(xc - s * 0.2, xc + s * 0.2), y + 0.62, z1 - 0.1, P.jacket);   // the steam chest
    B.box(Math.min(xc - s * 0.22, xc + s * 0.22), y + 0.62, z0 + 0.1, Math.max(xc - s * 0.22, xc + s * 0.22), y + 0.66, z1 - 0.08, P.brass);   // its cover
    B.bar([s * 0.5, yB - 0.25, zT + 0.25], [s * (LOCO.cylX - 0.1), y + 0.64, zT + 0.2], 0.13, 0, P.jacket, 8);   // the steam pipe
    // the guides: two bars from the back head to their yoke, and the yoke up to the running board
    const zg0 = z0 - 0.05, zg1 = -0.5, xg = s * LOCO.mainX;
    for (const dy of [-0.11, 0.11]) B.box(Math.min(xg - 0.035, xg + 0.035), y + dy - 0.03, zg1, Math.max(xg - 0.035, xg + 0.035), y + dy + 0.03, zg0, P.steel);
    B.box(Math.min(s * 0.6, s * 1.02), y + 0.14, zg1 - 0.06, Math.max(s * 0.6, s * 1.02), yF - 0.05, zg1, P.dark);
    // the cylinder cocks and their drain pipes under the cylinder
    for (const z of [z0 + 0.08, z1 - 0.08]) B.bar([x, y - 0.26, z], [x, y - 0.4, z], 0.035, 0, P.brass, 5);
  }

  // -- the stack, for the fuel
  const zS = LOCO.stackZ, yTop = yB + rS - 0.04;
  if (stack === 'straight') {
    // No. 119's: a straight iron stack on its base, a flared cap
    B.lathe('y', 0, zS, yTop, [[0.4, 0], [0.38, 0.05], [0.3, 0.14], [0.25, 0.3], [0.245, 0.34]], P.black, 18);
    B.cyl('y', 0, zS, yTop + 0.34, LOCO.stackTop.coal - 0.2, 0.245, 0.245, P.black, 18);
    B.lathe('y', 0, zS, LOCO.stackTop.coal - 0.2, [[0.245, 0], [0.27, 0.08], [0.33, 0.16], [0.345, 0.2], [0.33, 0.2], [0.22, 0.12]], P.black, 18);
    B.cyl('y', 0, zS, LOCO.stackTop.coal - 0.24, LOCO.stackTop.coal - 0.2, 0.258, 0.258, P.brass, 18);   // the band under the cap
  } else if (stack === 'diamond') {
    // T-4157: the diamond stack of the western roads' engines, its spark netting in the diamond
    B.lathe('y', 0, zS, yTop, [[0.38, 0], [0.3, 0.1], [0.22, 0.25], [0.21, 0.32]], P.black, 18);
    B.cyl('y', 0, zS, yTop + 0.32, 3.55, 0.21, 0.21, P.black, 18);
    B.lathe('y', 0, zS, 3.55, [[0.21, 0], [0.3, 0.08], [0.62, 0.42], [0.64, 0.46], [0.62, 0.5], [0.36, 0.86], [0.35, 0.95], [0.3, 0.95], [0.02, 0.95]], P.black, 20);
    B.cyl('y', 0, zS, 3.55 + 0.41, 3.55 + 0.47, 0.645, 0.645, P.brassDull, 20);
  } else {
    // Jupiter's: the balloon stack, its cone of spark netting under the cap
    B.lathe('y', 0, zS, yTop, [[0.38, 0], [0.32, 0.08], [0.25, 0.2], [0.24, 0.3]], P.black, 18);
    B.cyl('y', 0, zS, yTop + 0.3, 3.35, 0.24, 0.24, P.black, 18);
    B.lathe('y', 0, zS, 3.35, [[0.24, 0], [0.3, 0.12], [0.5, 0.42], [0.7, 0.72], [0.76, 0.82], [0.77, 0.92], [0.74, 1.0], [0.62, 1.06], [0.3, 1.11], [0.02, 1.11]], P.black, 22);
    B.cyl('y', 0, zS, 3.35 + 0.82, 3.35 + 0.9, 0.785, 0.785, P.brassDull, 22);
  }

  // -- the headlamp on its bracket over the smokebox: a square oil lamp, its reflector's glass ahead
  {
    const z0 = 2.72, z1 = 3.4, y0 = yB + rS + 0.06, y1 = y0 + 0.66, w = 0.32;
    B.box(-0.38, yB + rS - 0.08, z0 - 0.05, 0.38, y0, z1 + 0.05, P.dark);             // the bracket
    B.pair(0.08, yB + rS - 0.3, z0 + 0.1, 0.14, y0, z0 + 0.2, P.dark);
    B.box(-w, y0, z0, w, y1, z1, P.livery);                                            // the case, in the road's colour
    for (const s of [-1, 1]) {                                                         // its side panels: a gilt oval each
      stripe(B, s * (w + 0.002), y0 + 0.1, y1 - 0.1, z0 + 0.1, z1 - 0.1, 0.02);
      B.cyl('x', y0 + 0.33, (z0 + z1) / 2, s * (w + 0.002), s * (w + 0.012), 0.13, 0.13, P.gilt, 12);
      B.cyl('x', y0 + 0.33, (z0 + z1) / 2, s * (w + 0.008), s * (w + 0.016), 0.1, 0.1, P.livery, 12);
    }
    B.box(-w - 0.04, y1, z0 - 0.04, w + 0.04, y1 + 0.05, z1 + 0.04, P.brass);         // the roof's rim
    B.lathe('y', 0, (z0 + z1) / 2, y1 + 0.05, [[0.3, 0], [0.22, 0.08], [0.1, 0.12], [0.08, 0.12]], P.livery, 4);
    B.cyl('y', 0, (z0 + z1) / 2, y1 + 0.12, y1 + 0.3, 0.06, 0.05, P.dark, 8);         // the chimney
    B.lathe('y', 0, (z0 + z1) / 2, y1 + 0.3, [[0.1, 0], [0.11, 0.04], [0.02, 0.1]], P.dark, 8);
    B.box(-w + 0.03, y0 + 0.03, z1, w - 0.03, y1 - 0.03, z1 + 0.03, P.brass);          // the front's frame
    B.cyl('z', 0, y0 + 0.33, z1 + 0.02, z1 + 0.06, 0.25, 0.25, P.brass, 20);           // the reflector's rim
    B.cyl('z', 0, y0 + 0.33, z1 + 0.03, z1 + 0.065, 0.225, 0.225, P.lamp, 20);         // its glass
  }

  // -- the bell in its yoke, the sand box, the steam dome, its whistle and safety valves
  {
    const z = 1.2, y0 = yB + rB - 0.02;
    B.lathe('y', 0, z, y0 - 0.02, [[0.34, 0], [0.3, 0.06], [0.16, 0.1]], P.jacket, 16);   // the stand's saddle
    for (const s of [-1, 1]) B.bar([s * 0.16, y0 + 0.08, z], [s * 0.21, y0 + 0.62, z], 0.05, 0.05, P.brass);
    B.box(-0.24, y0 + 0.6, z - 0.04, 0.24, y0 + 0.66, z + 0.04, P.brass);                  // the yoke's top
    B.lathe('y', 0, z, y0 + 0.26, [[0.2, 0], [0.205, 0.02], [0.18, 0.06], [0.135, 0.18], [0.12, 0.3], [0.08, 0.34], [0.02, 0.35]], P.brass, 18);
    B.cyl('x', y0 + 0.58, z, -0.2, 0.2, 0.03, 0.03, P.brass, 6);                            // the pivot
    B.bar([0.14, y0 + 0.58, z], [0.3, y0 + 0.72, z - 0.05], 0.025, 0.025, P.iron);         // the rope's crank
  }
  {
    const z = -0.4, y0 = yB + rB - 0.05;
    B.lathe('y', 0, z, y0, [[0.44, 0], [0.42, 0.04], [0.34, 0.12], [0.33, 0.14]], P.livery, 20);
    B.cyl('y', 0, z, y0 + 0.14, y0 + 0.66, 0.33, 0.33, P.livery, 20);                   // the sand box, in the road's colour
    for (const y of [y0 + 0.14, y0 + 0.62]) B.cyl('y', 0, z, y, y + 0.04, 0.345, 0.345, P.brass, 20);
    B.lathe('y', 0, z, y0 + 0.66, [[0.34, 0], [0.33, 0.06], [0.27, 0.16], [0.16, 0.24], [0.08, 0.27], [0.06, 0.3], [0.08, 0.36], [0.02, 0.42]], P.brass, 20);
    for (const s of [-1, 1]) {                                                             // the sand pipes, down before the front drivers
      B.bar([s * 0.3, y0 + 0.2, z + 0.05], [s * 0.6, LOCO.floorY + 0.02, z + 0.15], 0.04, 0, P.iron, 5);
      B.bar([s * 0.6, LOCO.floorY + 0.02, z + 0.15], [s * GAUGE_HALF, 0.12, zF + DRIVER_R + 0.12], 0.04, 0, P.iron, 5);
    }
  }
  {
    const z = LOCO.domeZ, y0 = yB + rW - 0.05;
    B.lathe('y', 0, z, y0, [[0.56, 0], [0.54, 0.04], [0.46, 0.12], [0.43, 0.16]], P.brass, 24);
    B.cyl('y', 0, z, y0 + 0.16, y0 + 0.78, 0.43, 0.43, P.brass, 24);                     // the steam dome, polished brass
    B.lathe('y', 0, z, y0 + 0.78, [[0.44, 0], [0.45, 0.03], [0.42, 0.08], [0.33, 0.2], [0.18, 0.28], [0.05, 0.3]], P.brass, 24);
    // the whistle on its pipe, and the two safety valves' columns and levers
    B.cyl('y', 0.16, z + 0.12, y0 + 1.0, y0 + 1.16, 0.035, 0.035, P.brass, 8);
    B.cyl('y', 0.16, z + 0.12, y0 + 1.16, y0 + 1.42, 0.07, 0.07, P.brass, 12);
    B.lathe('y', 0.16, z + 0.12, y0 + 1.42, [[0.075, 0], [0.04, 0.05], [0.02, 0.1]], P.brass, 10);
    B.bar([0.16, y0 + 1.2, z + 0.12], [-0.35, 3.35, LOCO.cab[1] - 0.05], 0.015, 0, P.iron, 4);   // its cord to the cab
    for (const s of [-1, 1]) {
      B.cyl('y', s * 0.17, z - 0.16, y0 + 1.0, y0 + 1.22, 0.05, 0.045, P.brass, 10);
      B.bar([s * 0.17, y0 + 1.22, z - 0.16], [s * 0.2, y0 + 1.2, z - 0.85], 0.02, 0.02, P.steel);
    }
  }

  // -- the pilot: the beam across the front, the slats sloping forward to the point
  {
    const zb = 3.72, zt = 4.9;
    B.box(-1.32, 0.86, zb - 0.22, 1.32, 1.18, zb, P.red);                                // the bumper beam
    B.box(-1.3, 0.92, zb, 1.3, 0.94, zb + 0.004, P.gilt); B.box(-1.3, 1.1, zb, 1.3, 1.12, zb + 0.004, P.gilt);
    drawhead(B, 1, zb + 0.02, 1.0, false);
    const topC = [0, 1.02, zb + 0.12], tip = [0, 0.1, zt];
    for (const s of [-1, 1]) {
      const topO = [s * 1.24, 1.02, zb + 0.02], botO = [s * 1.24, 0.12, zb + 0.28];
      // the frame round its face
      B.bar(topC, topO, 0.07, 0.07, P.redDark); B.bar(tip, botO, 0.07, 0.07, P.redDark);
      B.bar(topO, botO, 0.07, 0.07, P.redDark); B.bar(topC, tip, 0.08, 0.08, P.redDark);
      const n = 9;
      for (let k = 1; k < n; k++) {
        const u = k / n;
        const a = topC.map((v, i) => v + (topO[i] - v) * u), b = tip.map((v, i) => v + (botO[i] - v) * u);
        B.bar(a, b, 0.045, 0.06, P.red);
      }
      B.bar([s * 1.0, 0.12, zb + 0.32], [s * 0.55, 0.16, zb - 0.05], 0.05, 0.05, P.iron);  // its brace back to the frame
    }
    // the front step and the hand rail on the beam
    B.box(-0.35, 1.18, zb - 0.18, 0.35, 1.21, zb + 0.08, P.iron);
    B.bar([-0.7, 1.18, zb - 0.1], [-0.7, 1.5, zb - 0.1], 0.025, 0, P.steel, 4); B.bar([0.7, 1.18, zb - 0.1], [0.7, 1.5, zb - 0.1], 0.025, 0, P.steel, 4);
    B.bar([-0.7, 1.5, zb - 0.1], [0.7, 1.5, zb - 0.1], 0.025, 0, P.steel, 4);
  }

  // -- the engine truck
  truck(B, zT, LOCO.truckHalf, TRUCK_R, true);

  // -- the cab: wooden, in the road's colour with gilt stripes, its windows framed in varnished wood,
  //    the back open under the roof's overhang; inside, the backhead, the gauges, the levers, the seats
  {
    const xo = 1.24, t = 0.05, yE = 3.32, zf = zCabF, zb = zCabB;
    const yWin0 = 2.42, yWin1 = 3.12, zW0 = zf - 0.12, zW1 = zf - 0.84, zD0 = zf - 0.96, zD1 = zb + 0.04;
    for (const s of [-1, 1]) {
      const x0 = s * (xo - t), x1 = s * xo, lo = Math.min(x0, x1), hi = Math.max(x0, x1);
      B.box(lo, yF, zb, hi, 2.28, zf, P.livery);                                       // the lower panel
      B.box(lo, yWin1, zb, hi, yE, zf, P.livery);                                      // the header over the openings
      B.box(lo, 2.28, zW0, hi, yWin1, zf, P.livery);                                   // the front post
      B.box(lo, 2.28, zD0, hi, yWin1, zW1, P.livery);                                  // the post between window and doorway
      B.box(lo, 2.28, zb, hi, yWin1, zD1, P.livery);                                   // the back post
      B.box(lo, 2.28, zW1, hi, yWin0, zW0, P.livery);                                  // under the window
      // the window: its sash in varnished wood, two lights over two, the glass
      const xs = s * (xo + 0.005);
      B.box(Math.min(xs, x1), yWin0, zW1, Math.max(xs, x1), yWin0 + 0.05, zW0, P.woodVarnish);
      B.box(Math.min(xs, x1), yWin1 - 0.05, zW1, Math.max(xs, x1), yWin1, zW0, P.woodVarnish);
      B.box(Math.min(xs, x1), yWin0, zW1, Math.max(xs, x1), yWin1, zW1 + 0.05, P.woodVarnish);
      B.box(Math.min(xs, x1), yWin0, zW0 - 0.05, Math.max(xs, x1), yWin1, zW0, P.woodVarnish);
      B.box(Math.min(xs, x1), (yWin0 + yWin1) / 2 - 0.02, zW1, Math.max(xs, x1), (yWin0 + yWin1) / 2 + 0.02, zW0, P.woodVarnish);
      B.box(Math.min(xs, x1), yWin0, (zW0 + zW1) / 2 - 0.02, Math.max(xs, x1), yWin1, (zW0 + zW1) / 2 + 0.02, P.woodVarnish);
      B.box(s * (xo - t / 2) - 0.006, yWin0 + 0.04, zW1 + 0.04, s * (xo - t / 2) + 0.006, yWin1 - 0.04, zW0 - 0.04, P.glass);
      // the doorway's varnished frame
      B.box(Math.min(xs, x1), 2.28, zD1, Math.max(xs, x1), yWin1, zD1 + 0.04, P.woodVarnish);
      B.box(Math.min(xs, x1), 2.28, zD0 - 0.04, Math.max(xs, x1), yWin1, zD0, P.woodVarnish);
      // gilt stripes on the lower panel and the posts, the arm rest
      stripe(B, s * (xo + 0.001), yF + 0.12, 2.18, zb + 0.1, zf - 0.1);
      B.box(Math.min(s * (xo - 0.06), s * (xo + 0.03)), 2.26, zD1, Math.max(s * (xo - 0.06), s * (xo + 0.03)), 2.31, zD0, P.woodVarnish);
      // the grab irons at the doorway
      B.bar([s * (xo + 0.05), 1.9, zb + 0.08], [s * (xo + 0.05), 2.9, zb + 0.08], 0.025, 0, P.steel, 4);
    }
    // the front wall, round the boiler, its two windows over it
    const yBt = yB + rW;
    B.pair(0.62, yF, zf - t, xo, yE, zf, P.livery);                                    // beside the boiler
    B.box(-0.62, yBt, zf - t, 0.62, yE, zf, P.livery);                                // over it
    B.box(-0.62, yWin1, zf - t, 0.62, yE, zf, P.livery);
    for (const s of [-1, 1]) {
      B.box(Math.min(s * 0.28, s * 0.86), yBt + 0.04, zf, Math.max(s * 0.28, s * 0.86), yWin1 - 0.04, zf + 0.006, P.glass);
      B.box(Math.min(s * 0.24, s * 0.9), yBt, zf, Math.max(s * 0.24, s * 0.9), yBt + 0.04, zf + 0.03, P.woodVarnish);
      B.box(Math.min(s * 0.24, s * 0.9), yWin1 - 0.04, zf, Math.max(s * 0.24, s * 0.9), yWin1, zf + 0.03, P.woodVarnish);
      B.box(Math.min(s * 0.24, s * 0.28), yBt, zf, Math.max(s * 0.24, s * 0.28), yWin1, zf + 0.03, P.woodVarnish);
      B.box(Math.min(s * 0.86, s * 0.9), yBt, zf, Math.max(s * 0.86, s * 0.9), yWin1, zf + 0.03, P.woodVarnish);
    }
    // the roof: an arch of boards over the cab, overhanging before and well behind, its eaves trimmed
    const zr0 = zb - 0.92, zr1 = zf + 0.16, xr = 1.42, n = round === ROUND.near ? 20 : 12;
    const arc = (dy, z) => Array.from({ length: n + 1 }, (_, k) => { const a = -1 + (2 * k) / n; return [a * xr, yE + 0.24 * (1 - a * a) + dy, z]; });
    const across = (a, b) => a.map((p, k) => [p, b[k]]);
    B.sheet(across(arc(0.05, zr1), arc(0.05, zr0)), P.roof);
    B.sheet(across(arc(0, zr0), arc(0, zr1)), P.woodVarnish);                          // its underside, varnished boards
    B.sheet(across(arc(0, zr1), arc(0.05, zr1)), P.dark); B.sheet(across(arc(0.05, zr0), arc(0, zr0)), P.dark);
    for (const s of [-1, 1]) B.quad([s * xr, yE, zr0], [s * xr, yE + 0.05, zr0], [s * xr, yE + 0.05, zr1], [s * xr, yE, zr1], P.dark);
    B.box(-0.3, yE + 0.27, zb + 0.2, 0.3, yE + 0.36, zf - 0.3, P.roof);              // the ventilator
    for (const s of [-1, 1]) B.bar([s * xo, yE, zb], [s * 1.35, yE + 0.02, zr0 + 0.05], 0.03, 0.03, P.iron);   // the roof's brackets behind

    // inside: the backhead, its fire door, the gauges and water glass, the throttle, the reverse lever, the seat boxes
    const zk = zCabF - 0.27;
    B.cyl('z', 0, yB, zk - 0.02, zk, rW, rW, P.black, 24);
    B.box(-0.56, 0.95, zk - 0.02, 0.56, yB, zk, P.black);
    B.box(-0.24, yF + 0.2, zk - 0.05, 0.24, yF + 0.56, zk - 0.02, P.iron);           // the fire door
    B.box(-0.26, yF + 0.18, zk - 0.04, 0.26, yF + 0.2, zk - 0.01, P.brass);
    B.box(-0.26, yF + 0.56, zk - 0.04, 0.26, yF + 0.58, zk - 0.01, P.brass);
    for (const [x, y, r] of [[-0.28, yB + 0.4, 0.11], [0.28, yB + 0.4, 0.09]]) {          // the steam gauge and the clock
      B.cyl('z', x, y, zk - 0.08, zk - 0.02, r, r, P.brass, 16);
      B.cyl('z', x, y, zk - 0.085, zk - 0.08, r - 0.02, r - 0.02, P.white, 16);
    }
    B.cyl('y', -0.46, zk - 0.06, yB - 0.25, yB + 0.15, 0.022, 0.022, P.glass, 6);      // the water glass
    for (const y of [yB - 0.27, yB + 0.15]) B.cyl('y', -0.46, zk - 0.06, y, y + 0.05, 0.04, 0.04, P.brass, 8);
    for (const y of [yB - 0.05, yB + 0.1, yB + 0.25]) B.cyl('z', 0.46, y, zk - 0.07, zk - 0.02, 0.03, 0.03, P.brass, 8);   // the try cocks
    B.box(-0.12, yB + 0.55, zk - 0.1, 0.12, yB + 0.62, zk, P.iron);                   // the throttle's quadrant
    B.bar([-0.04, yB + 0.6, zk - 0.08], [-0.62, yB + 0.62, zk - 0.25], 0.035, 0.03, P.steel);   // the throttle lever, to the engineer (right)
    B.bar([-0.86, yF, zf - 0.55], [-0.8, yF + 1.0, zf - 0.62], 0.045, 0.04, P.steel);   // the reverse lever
    B.box(-0.9, yF, zf - 0.7, -0.84, yF + 0.6, zf - 0.4, P.iron);                     // its quadrant
    for (const s of [-1, 1]) {
      B.box(Math.min(s * 0.62, s * 1.16), yF, zb + 0.06, Math.max(s * 0.62, s * 1.16), yF + 0.66, zb + 0.66, P.woodVarnish);   // the seat box
      B.box(Math.min(s * 0.62, s * 1.16), yF + 0.66, zb + 0.06, Math.max(s * 0.62, s * 1.16), yF + 0.72, zb + 0.66, P.plush);
      B.box(Math.min(s * (xo - t - 0.02), s * (xo - t)), yF + 0.05, zb, Math.max(s * (xo - t - 0.02), s * (xo - t)), 2.2, zf - 0.05, P.woodVarnish);   // the inner lining
    }
    B.box(-1.18, yF, zb, 1.18, yF + 0.02, zf - 0.05, P.wood);                          // the floor boards
    // the number panel under the window: a gilt-bordered board
    for (const s of [-1, 1]) stripe(B, s * (xo + 0.003), 1.86, 2.12, zW1, zW0, 0.016);
  }

  // where the turning parts go: the drivers' axles and the truck's (drawn by wheelsetGeometry)
  return B.done();
}

/** One driving wheel (to be turned about x; its crank pin on the outer side, +x, at the top when the angle is 0):
 * the iron tyre, the red centre with its sixteen spokes, the hub, the counterweight opposite the pin, the pin. */
export function driverGeometry() {
  const B = builder();
  B.add(spokedWheelGeometry(DRIVER_R, 0.14, { spokes: 0, seg: 28, rim: 0.075, hub: 0.05 }), P.iron);
  B.cyl('x', 0, 0, -0.09, -0.07, DRIVER_R + 0.03, DRIVER_R + 0.03, P.iron, 28);          // the flange, inside
  B.add(spokedWheelGeometry(DRIVER_R - 0.055, 0.1, { spokes: 0, seg: 28, rim: 0.06, hub: 0.05 }), P.red);
  B.cyl('x', 0, 0, -0.1, 0.11, 0.17, 0.17, P.red, 14);                                    // the hub
  B.cyl('x', 0, 0, 0.11, 0.13, 0.1, 0.08, P.iron, 10);                                    // the axle's end
  for (let k = 0; k < 16; k++) {
    const t = (k + 0.5) * Math.PI / 8;
    const r0 = 0.15, r1 = DRIVER_R - 0.1, w0 = 0.075, w1 = 0.05;
    const g = new THREE.BufferGeometry();
    // a tapered spoke, oval in section: a frustum along +y, turned to its place
    const sp = new THREE.CylinderGeometry(w1 / 2, w0 / 2, r1 - r0, 6, 1, true);
    sp.scale(0.8, 1, 1.2); sp.translate(0, (r0 + r1) / 2, 0); sp.rotateX(t);
    g.copy(sp);
    B.add(g, P.red);
  }
  // the counterweight: a crescent cast in between the spokes opposite the pin
  for (const sg of [-1, 1]) {
    const g = new THREE.RingGeometry(0.24, DRIVER_R - 0.1, 10, 1, -Math.PI / 2 - 0.62, 1.24);
    g.rotateY(sg * Math.PI / 2); g.translate(sg * 0.04, 0, 0);
    B.add(g, P.redDark);
  }
  // the crank boss on the hub and the pin standing out from it
  B.bar([0.1, 0, 0], [0.1, CRANK_R, 0], 0.12, 0.08, P.red);
  B.cyl('x', CRANK_R, 0, 0.08, 0.13, 0.09, 0.09, P.red, 12);
  B.cyl('x', CRANK_R, 0, 0.12, 0.27, 0.055, 0.055, P.steel, 10);
  return B.done();
}
/* driverGeometry's pin is given in (y = CRANK_R, z = 0) by cyl('x', u = y, v = z). */

/** The side rod: pin to pin (zF - zR), its bosses at each end; along +z from the back pin at the origin. */
export function sideRodGeometry() {
  const B = builder(), L = LOCO.zF - LOCO.zR;
  B.box(-0.022, -0.05, 0.05, 0.022, 0.05, L - 0.05, P.steel);
  B.box(-0.022, -0.035, 0.2, 0.022, 0.035, L - 0.2, P.steel);
  for (const z of [0, L]) B.cyl('x', 0, z, -0.03, 0.03, 0.095, 0.095, P.steel, 12);
  return B.done();
}
/** The main rod: from the crosshead's pin at the origin back along -z, mainL long, the big end at the back. */
export function mainRodGeometry() {
  const B = builder(), L = LOCO.mainL;
  B.bar([0, 0, -0.06], [0, 0, -L + 0.1], 0.04, 0.085, P.steel);
  B.cyl('x', 0, 0, -0.03, 0.03, 0.07, 0.07, P.steel, 12);
  B.box(-0.035, -0.11, -L - 0.12, 0.035, 0.11, -L + 0.12, P.steel);                       // the strap at the big end
  B.box(-0.04, -0.03, -L - 0.17, 0.04, 0.03, -L + 0.17, P.brass);                         // its brasses
  return B.done();
}
/** The crosshead (between its guides) and the piston rod forward into the cylinder; origin at its pin. */
export function crossheadGeometry() {
  const B = builder();
  B.box(-0.06, -0.08, -0.13, 0.06, 0.08, 0.15, P.steel);
  B.box(-0.045, -0.11, -0.1, 0.045, 0.11, 0.12, P.iron);                                  // the slippers
  B.cyl('x', 0, 0, -0.07, 0.07, 0.045, 0.045, P.steel, 8);
  B.cyl('z', 0, 0, 0.15, 2.0, 0.04, 0.04, P.steel, 10);                                    // the piston rod
  return B.done();
}

/**
 * Where the engine's moving parts are for a roll of the drivers (metres run, `roll / DRIVER_R` radians):
 * for each side s (+1, -1; +1 leads by a quarter turn) the wheel's angle, the crank pins' place (y, z
 * over the rail, relative to nothing: absolute in the engine's frame), the crosshead's z and the main
 * rod's tilt (radians about x, nose down positive). `out` is filled and returned.
 */
export function locoMotion(roll, out = { sides: [{}, {}] }) {
  const th = roll / DRIVER_R;
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? 1 : -1, a = th + (s > 0 ? 0 : Math.PI / 2), o = out.sides[i];
    const py = DRIVER_R + CRANK_R * Math.cos(a), dz = CRANK_R * Math.sin(a);
    const dy = LOCO.cylY - py, zc = LOCO.zR + dz + Math.sqrt(Math.max(0, LOCO.mainL ** 2 - dy * dy));
    o.s = s; o.a = a; o.pinY = py; o.pinZR = LOCO.zR + dz; o.pinZF = LOCO.zF + dz; o.zc = zc;
    o.tilt = Math.atan2(dy, zc - o.pinZR);                     // the rod falls from the crosshead to the pin by dy over its run
  }
  out.zc0 = ZC0;
  return out;
}

// ---- the tender ----------------------------------------------------------------------------

/** The tender for `fuel`, z ±3.4 (its front, +z, to the engine): the frame, the horseshoe tank with its flared coping
 *  and rivets, the coal or cordwood in the space between its legs, the water hatch, the tool boxes and the brake. */
export function tenderGeometry({ fuel = 'wood', brakeSides = 12, round = 0 } = {}) {
  const B = builder(round === ROUND.near), near = round === ROUND.near;
  const zb = -3.3, zf = 3.1, zLeg = 1.0, xo = 1.3, y0 = 1.22, y1 = 2.36;
  // the frame: wooden sills, end beams, drawheads
  B.box(-1.28, 0.88, -3.38, 1.28, y0, 3.38, P.dark);
  B.box(-1.34, 0.86, 3.2, 1.34, 1.2, 3.4, P.red);
  B.box(-1.34, 0.86, -3.4, 1.34, 1.2, -3.2, P.livery);
  drawhead(B, -1, -3.4, 0.98, true);
  B.box(-0.7, 1.2, 3.1, 0.7, 1.26, 3.45, P.deck);
  truck(B, 1.75, 0.68); truck(B, -1.75, 0.68);
  // the tank: its sides the whole length, its back, and the legs' inner walls round the fuel space
  const rc = round ? 0.2 : 0, zs0 = round ? zLeg : zb;
  if (round) {
    // the tank's shell in one sheet, turned round its two back corners (0.2 m), and the coping flared out from it all round
    const n = near ? 8 : 4, path = [[xo, zLeg, 1, 0]];
    for (const s of [1, -1]) for (let k = 0; k <= n; k++) {
      const a = (s > 0 ? k : n - k) / n * Math.PI / 2, c = Math.cos(a), d = Math.sin(a);
      path.push([s * (xo - rc + rc * c), zb + rc - rc * d, s * c, -d]);
    }
    path.push([-xo, zLeg, -1, 0]);
    B.sheet(path.map(([x, z]) => [[x, y0, z], [x, y1, z]]), P.livery);
    B.fan(path.map(([x, z]) => [x, y1 - 0.01, z]), P.dark);
    path[0][1] = path[path.length - 1][1] = zf;
    const m = near ? 5 : 2, flare = path.map(([x, z, nx, nz]) => Array.from({ length: m + 1 }, (_, j) => { const v = j / m; return [x + nx * 0.15 * v * v, y1 + 0.18 * v, z + nz * 0.05 * v * v]; }));
    B.sheet(flare, P.livery); B.sheet(flare.map((q) => q.slice().reverse()), P.livery);
  }
  for (const s of [-1, 1]) {
    B.box(Math.min(s * (xo - 0.04), s * xo), y0, zs0, Math.max(s * (xo - 0.04), s * xo), y1, zf, P.livery);
    B.box(Math.min(s * 0.62, s * 0.66), y0 + 0.3, zLeg, Math.max(s * 0.62, s * 0.66), y1, zf, P.livery);
    stripe(B, s * (xo + 0.001), y0 + 0.1, y1 - 0.12, zb + 0.15 + rc / 2, zf - 0.15, 0.02);           // the gilt panel
    stripe(B, s * (xo + 0.001), y0 + 0.17, y1 - 0.19, zb + 0.22 + rc / 2, zf - 0.22, 0.008);
    // the coping, flared out along the top
    if (!round) B.quad([s * xo, y1, zb], [s * (xo + 0.15), y1 + 0.18, zb - 0.05], [s * (xo + 0.15), y1 + 0.18, zf + 0.02], [s * xo, y1, zf], P.livery);
    // rivets: along the bottom and top seams and down the vertical seams
    const pts = [];
    for (let z = zb + 0.08 + rc; z < zf - 0.04; z += 0.15) { pts.push([s * xo, y0 + 0.04, z], [s * xo, y1 - 0.04, z]); }
    for (const zs of [-2.3, -1.15, 0, 1.15, 2.3]) for (let y = y0 + 0.16; y < y1 - 0.1; y += 0.15) pts.push([s * xo, y, zs]);
    B.rivets(pts, [s, 0, 0], P.livery);
  }
  if (!round) B.box(-xo, y0, zb, xo, y1, zb + 0.04, P.livery);                             // the back
  if (!round) B.quad([-xo, y1, zb], [xo, y1, zb], [xo + 0.15, y1 + 0.18, zb - 0.05], [-xo - 0.15, y1 + 0.18, zb - 0.05], P.livery);
  { const pts = []; for (let x = -xo + 0.1 + rc; x < xo - 0.05 - rc; x += 0.15) pts.push([x, y0 + 0.04, zb], [x, y1 - 0.04, zb]); B.rivets(pts, [0, 0, -1], P.livery); }
  // the tank's top behind the fuel, laid between the walls: laid over them, its edges lay in their tops' plane and
  // the two flickered along the rims under a chase view (Kevin 2026-12-11)
  if (!round) B.box(-xo + 0.04, y1 - 0.02, zb + 0.04, xo - 0.04, y1, zLeg - 0.04, P.dark);
  B.box(-0.66, y0 + 0.3, zLeg - 0.04, 0.66, y1, zLeg, P.livery);                          // the fuel space's back wall
  B.box(-0.62, y0 + 0.25, zLeg, 0.62, y0 + 0.3, zf, P.iron);                              // its floor
  B.box(-xo, y0, zf - 0.04, -0.62, y1, zf, P.livery); B.box(0.62, y0, zf - 0.04, xo, y1, zf, P.livery);   // the legs' front ends
  B.box(-0.62, y0, zf - 0.04, 0.62, y0 + 0.62, zf, P.livery);                              // the low front plate
  // the water hatch at the back, its lid and hinge
  B.cyl('y', 0, -2.6, y1, y1 + 0.16, 0.34, 0.34, P.dark, 16);
  B.cyl('y', 0, -2.6, y1 + 0.16, y1 + 0.2, 0.37, 0.37, P.iron, 16);
  B.box(-0.08, y1 + 0.16, -2.25, 0.08, y1 + 0.22, -2.18, P.brass);
  // the tool boxes on the legs' fronts, the brake staff and its wheel, the grab irons
  for (const s of [-1, 1]) B.box(Math.min(s * 0.7, s * 1.25), y1, 2.4, Math.max(s * 0.7, s * 1.25), y1 + 0.3, 3.05, P.liveryShade);
  B.cyl('y', 1.0, 3.2, 1.26, 2.6, 0.025, 0.025, P.iron, 5);
  B.lathe('y', 1.0, 3.2, 2.6, [[0.02, 0], [0.24, 0.02], [0.24, 0.05], [0.02, 0.06]], P.iron, brakeSides);
  for (const s of [-1, 1]) for (const z of [-3.3, 3.25]) B.bar([s * 1.35, 1.25, round && z < 0 ? -3.05 : z], [s * 1.35, 2.2, round && z < 0 ? -3.05 : z], 0.025, 0, P.steel, 4);
  // the fuel
  if (fuel === 'coal') {
    // a heap of lumps: a jittered grid over the fuel space, mounded to the middle, heaped over the legs' tops
    const nx = 8, nz = 10, x0 = -1.18, x1 = 1.18, za = zLeg + 0.02, zc = zf - 0.05;
    const h = (i, j) => {
      const u = i / nx, v = j / nz, mid = Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, v * 1.25 + 0.1));
      const n = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453, r = n - Math.floor(n);
      return y1 - 0.05 + 0.5 * mid + 0.08 * (r - 0.5);
    };
    const pt = (i, j) => [x0 + (x1 - x0) * i / nx, h(i, j), za + (zc - za) * j / nz];
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) B.face(pt(i, j), pt(i, j + 1), pt(i + 1, j + 1), pt(i + 1, j), P.coal);
    B.box(-0.62, y0 + 0.3, zLeg, 0.62, y1 - 0.06, zf - 0.05, P.coal);                      // the coal below the heap
    // lumps fallen on the front's plate
    for (let k = 0; k < 6; k++) B.box(-0.5 + k * 0.18, y0 + 0.62, zf - 0.02, -0.4 + k * 0.18, y0 + 0.7, zf + 0.06, P.coal);
  } else {
    // cordwood: split sticks stacked across the fuel space and over the legs, their ends lighter
    B.box(-1.16, y0 + 0.3, zLeg + 0.04, 1.16, y1 + 0.05, zf - 0.08, P.cord);
    for (let row = 0; row < 3; row++) for (let k = 0; k < 9; k++) {
      const z = zLeg + 0.2 + k * 0.22, y = y1 + 0.12 + row * 0.2 + (k % 2) * 0.03;
      if (z > zf - 0.15) continue;
      const half = 1.12 - row * 0.18;
      if (round) { const q = near ? 12 : 8; B.cyl('x', y, z, -half, half, 0.1, 0.1, P.cord, q, true); B.ends(half, y, z, 0.1, q, P.logEnd); continue; }
      B.cyl('x', y, z, -half, half, 0.1, 0.1, P.cord, 6);
      B.pair(half, y - 0.09, z - 0.09, half + 0.015, y + 0.09, z + 0.09, P.logEnd);
    }
  }
  return B.done();
}

// ---- the cars --------------------------------------------------------------------------------

/** Queen posts and truss rods under a car body whose sills are at y and end at ±zb. */
export function underframe(B, zb, y = 1.02) {
  const zq = zb * 0.36, yq = y - 0.46;
  for (const s of [-1, 1]) {
    const x = s * 0.6;
    for (const t of [-1, 1]) B.box(x - 0.04, yq, t * zq - 0.05, x + 0.04, y, t * zq + 0.05, P.wood);   // the queen posts
    B.bar([x, y - 0.02, -zb * 0.92], [x, yq, -zq], 0.035, 0, P.iron, 5);
    B.bar([x, yq, -zq], [x, yq, zq], 0.035, 0, P.iron, 5);
    B.bar([x, yq, zq], [x, y - 0.02, zb * 0.92], 0.035, 0, P.iron, 5);
    B.box(x - 0.03, yq - 0.04, -0.12, x + 0.03, yq + 0.04, 0.12, P.iron);                // the turnbuckle
  }
  for (const t of [-1, 1]) B.box(-0.7, yq + 0.02, t * zq - 0.05, 0.7, yq + 0.1, t * zq + 0.05, P.wood);   // the needle beams
  B.pair(0.35, y - 0.22, -zb * 0.6, 0.45, y, zb * 0.6, P.dark);                           // the centre sills
}

/** An outline's points at `z`; its strip from z0 back to z1, lit as the curve; an end closed under it down to `y`, facing sz. */
const at = (pts, z) => pts.map(([x, y]) => [x, y, z]);
const strip = (B, pts, z1, z0, f) => B.sheet(pts.map(([x, y]) => [[x, y, z1], [x, y, z0]]), f);
const lunette = (B, pts, z, y, sz, f) => {
  const o = [[(pts[0][0] + pts[pts.length - 1][0]) / 2, y], [pts[pts.length - 1][0], y], ...pts.slice().reverse(), [pts[0][0], y]];
  B.fan(at(sz > 0 ? o : [o[0], ...o.slice(1).reverse()], z), f);
};
/** The shallow arc from (-half, y) over (0, y + rise), in n chords. */
const arcOf = (half, y, rise, n) => {
  const R = (half * half + rise * rise) / (2 * rise), a = Math.asin(half / R);
  return Array.from({ length: n + 1 }, (_, i) => { const t = -a + (2 * a * i) / n; return [R * Math.sin(t), y + rise - R + R * Math.cos(t)]; });
};

/**
 * T-4157: a car's arched roof, one curve from eave to eave without a clerestory (the older and
 * plainer cars): its rise over the eaves `rise`, its ends rounded down over the platforms from zb to zp.
 */
function archRoof(B, half, y0, rise, zb, zp, f, seg = 12, m = 3) {
  const lo = (k) => arcOf(half, y0, rise * Math.sqrt(1 - 0.6 * (k / m) ** 2), seg);
  strip(B, lo(0), zb, -zb, f);
  for (const s of [-1, 1]) {
    const cols = Array.from({ length: m + 1 }, (_, k) => at(lo(k), s * (zb + (zp - zb) * k / m)));
    if (s > 0) cols.reverse();
    B.sheet(cols[0].map((_, i) => cols.map((c) => c[i])), f);
    lunette(B, lo(m), s * zp, y0, s, f);
  }
}

/**
 * The raised roof as the car shops framed it: the lower deck's boards bent from the eaves up to the clerestory's
 * foot, the clerestory's own roof a low arc, and (`hood`) its ends brought down in a curve onto the platforms' ends.
 * `n` chords to a half arc, `m` along a hood. Every height lies inside the flat decks this was drawn with before.
 */
function raisedRoof(B, { ye, zp, zb, xi, yi, yt, xt, crown, hood, n, m }) {
  const X = 1.58, half = Array.from({ length: n + 1 }, (_, k) => [X - (X - xi) * k / n, ye + 0.05 + (yi - ye - 0.05) * Math.sin(k / n * Math.PI / 2)]);
  const right = half.slice().reverse(), left = half.map(([x, y]) => [-x, y]);
  for (const h of [left, right]) strip(B, h, zp, -zp, P.roof);
  for (const s of [-1, 1]) lunette(B, [...left, ...right], s * zp, ye, s, P.roof);
  B.skin(X, ye, -zp, ye + 0.05, zp, P.roof);
  B.face([-X, ye, -zp], [X, ye, -zp], [X, ye, zp], [-X, ye, zp], P.roof);               // the soffit
  const top = arcOf(xt, yt + 0.03, crown - yt - 0.03, 2 * n), w = hood ? P.livery : P.roof;
  strip(B, top, zb, -zb, P.roof);
  B.skin(xt, yt, -zb, yt + 0.03, zb, P.roof);
  B.skin(xi, yi, -zb, yt, zb, w);
  for (const s of [-1, 1]) B.face([s * (s > 0 ? xi : xt), yt, -zb], [s * (s > 0 ? xt : xi), yt, -zb], [s * (s > 0 ? xt : xi), yt, zb], [s * (s > 0 ? xi : xt), yt, zb], P.roof);
  for (const s of [-1, 1]) {
    if (!hood) { lunette(B, top, s * zb, yi, s, P.roof); continue; }
    // the deck's height under the hood's edge, and the hood coming down to it: level where it leaves the roof and where it lands
    const f = (X - xt) / (X - xi), yd = ye + 0.05 + (yi - ye - 0.05) * Math.sin(f * Math.PI / 2), foot = arcOf(xt, yd, 0.05, 2 * n);
    const cols = Array.from({ length: m + 1 }, (_, k) => { const u = k / m, q = 0.5 + 0.5 * Math.cos(Math.PI * u ** 1.4); return top.map(([x, y], i) => [x, foot[i][1] + (y - foot[i][1]) * q, s * (zb + (zp - zb) * u)]); });
    const o = s > 0 ? cols.slice().reverse() : cols;
    B.sheet(top.map((_, i) => o.map((c) => c[i])), P.roof);
    for (const t of [0, 2 * n]) {                                                          // its cheeks, closed down to the deck
      const up = cols.map((c) => [c[t], [c[t][0], yd - 0.04, c[t][2]]]);
      B.sheet(s * (t ? 1 : -1) > 0 ? up : up.reverse(), P.roof);
      const e = t ? 1 : -1, near = s * xt, far = s * xi, z = s * zb;                       // and back to the clerestory's side
      if (e * s > 0) B.face([near, yd - 0.04, z], [far, yd - 0.04, z], [far, yt + 0.03, z], [near, yt + 0.03, z], P.roof);
      else B.face([-far, yd - 0.04, z], [-near, yd - 0.04, z], [-near, yt + 0.03, z], [-far, yt + 0.03, z], P.roof);
    }
    lunette(B, foot, s * zp, yd - 0.02, s, P.roof);
  }
}

/** A wooden coach (or a baggage car), its roof a clerestory or (T-4157) `arched`, z ±length/2 over its platforms. */
export function coachGeometry({ length = 16.4, baggage = false, roof = 'clerestory', brakeSides = 10, round = 0 } = {}) {
  const near = round === ROUND.near, B = builder(near), pair = round ? B.trim : B.pair;
  const zb = length / 2 - 0.75, zp = length / 2 - 0.05, ys = 1.02, yw = 1.28, ye = 3.36;
  B.box(-1.45, ys, -zb, 1.45, yw, zb, P.dark);                                              // the sills
  underframe(B, zb, ys);
  if (round) B.walls(-1.45, yw, -zb, 1.45, ye, zb, P.sheath);                              // the body, sheathed in boards
  else B.box(-1.45, yw, -zb, 1.45, ye, zb, P.sheath);
  // the panelled side below the windows (battens), the belt rail, the window posts and sashes
  if (!baggage) {
    const rows = Math.round((2 * zb - 1.2) / 1.15), step = (2 * zb - 1.2) / rows;
    for (let i = 0; i < rows; i++) {
      const z = -zb + 0.6 + step * (i + 0.5);
      B.skin(1.456, 2.12, z - 0.3, 2.92, z + 0.3, P.glass);
      pair(1.452, 2.92, z - 0.33, 1.49, 2.97, z + 0.33, P.woodVarnish);            // the sash's head
      pair(1.452, 2.08, z - 0.33, 1.5, 2.12, z + 0.33, P.woodVarnish);             // its sill
      B.skin(1.462, 2.52, z - 0.3, 2.54, z + 0.3, P.woodVarnish);                     // the meeting rail
      B.skin(1.46, 1.4, z - 0.36, 1.9, z - 0.34, P.liveryShade);                       // the battens below
    }
    pair(1.455, 2.0, -zb, 1.475, 2.06, zb, P.gilt);                                      // the belt rail, gilt
    pair(1.455, 1.36, -zb, 1.47, 1.4, zb, P.liveryShade);
    pair(1.455, 3.04, -zb, 1.47, 3.32, zb, P.liveryShade);                              // the letter board
  } else {
    for (const z of [-2.2, 2.2]) {
      pair(1.452, 1.4, z - 0.85, 1.48, 3.1, z + 0.85, P.liveryShade);                   // the sliding doors
      pair(1.48, 1.4, z - 0.88, 1.5, 3.12, z - 0.82, P.dark);
      pair(1.48, 1.4, z + 0.82, 1.5, 3.12, z + 0.88, P.dark);
      pair(1.48, 3.12, z - 1.0, 1.51, 3.17, z + 1.0, P.iron);                            // the door's track
    }
    for (const z of [-zb + 1.2, zb - 1.2]) pair(1.452, 2.4, z - 0.25, 1.47, 2.85, z + 0.25, P.glass);
    pair(1.455, 3.04, -zb, 1.47, 3.32, zb, P.liveryShade);
  }
  // the roof: the lower deck over the platforms, the clerestory with its deck lights, its roof, the bonnets
  if (!round || roof === 'arched') B.box(-1.58, ye, -zp, 1.58, ye + (roof === 'arched' ? 0.06 : 0.16), zp, P.roof);
  pair(1.5, ye - 0.04, -zp, 1.6, ye, zp, P.woodVarnish);                                 // the eaves' moulding
  if (roof === 'arched') {
    // T-4157: one arch over the whole car, its ends rounded down over the platforms, the stove's pipe through it
    archRoof(B, 1.58, ye + 0.06, baggage ? 0.4 : 0.52, zb, zp, P.roof, near ? 28 : baggage ? 10 : 12, near ? 6 : 3);
    if (!baggage) {
      for (const s of [-1, 1]) B.pair(0.5, ye + 0.3, s * zb - 0.4, 0.7, ye + 0.42, s * zb + 0.4, P.liveryShade);   // the ventilators
      B.cyl('y', 0.4, zb - 0.9, ye + 0.45, 4.3, 0.07, 0.07, P.black, 8);
      B.cyl('y', 0.4, zb - 0.9, 4.3, 4.38, 0.12, 0.1, P.black, 8);
    }
  } else if (!baggage) {
    if (round) raisedRoof(B, { ye, zp, zb: zb - 0.2, xi: 0.78, yi: ye + 0.2, yt: 3.96, xt: 0.9, crown: 4.08, hood: true, n: near ? 8 : 3, m: near ? 8 : 3 });
    else B.box(-0.78, ye + 0.16, -zb + 0.2, 0.78, 3.96, zb - 0.2, P.livery);
    const nl = Math.round((2 * zb - 1.0) / 0.9);
    for (let i = 0; i < nl; i++) { const z = -zb + 0.5 + (i + 0.5) * (2 * zb - 1.0) / nl; B.skin(0.79, 3.62, z - 0.3, 3.86, z + 0.3, P.glass); }
    if (!round) B.box(-0.9, 3.96, -zb, 0.9, 4.08, zb, P.roof);
    if (!round) for (const s of [-1, 1]) B.quad([-0.9, 3.96, s * zb], [0.9, 3.96, s * zb], [0.9, 3.56, s * (zp - 0.05)], [-0.9, 3.56, s * (zp - 0.05)], P.roof);
    B.cyl('y', 0.4, zb - 0.9, 4.06, 4.42, 0.07, 0.07, P.black, 8, !!round);                 // the stove's pipe
    B.cyl('y', 0.4, zb - 0.9, 4.42, 4.5, 0.12, 0.1, P.black, 8);
  } else if (round) raisedRoof(B, { ye, zp, zb, xi: 1.19, yi: ye + 0.17, yt: ye + 0.2, xt: 1.2, crown: ye + 0.32, hood: false, n: near ? 8 : 3 });
  else {
    B.box(-1.2, ye + 0.16, -zb, 1.2, ye + 0.3, zb, P.roof);
  }
  // ends, doors, platforms, railings, steps, lamps, brake staffs, drawheads
  for (const s of [-1, 1]) {
    const ze = s * zb, zo = s * zp, zlo = Math.min(ze, zo), zhi = Math.max(ze, zo);
    B.box(-0.42, yw, ze - 0.03, 0.42, 3.15, ze + 0.03, P.dark);
    if (!baggage) B.pair(0.75, 2.2, ze - 0.03, 1.15, 2.95, ze + 0.03, P.glass);
    if (round) { const z = ze + 0.035 * s; B.face([-0.3 * s, 2.3, z], [0.3 * s, 2.3, z], [0.3 * s, 2.85, z], [-0.3 * s, 2.85, z], P.glass); }
    else B.box(-0.3, 2.3, ze - 0.035 * s, 0.3, 2.85, ze + 0.035 * s, P.glass);                // the door's light
    B.box(-1.35, ys + 0.06, zlo, 1.35, ys + 0.18, zhi, P.deck);
    for (const t of [-1, 1]) {
      B.bar([t * 1.3, ys + 0.18, zo - s * 0.02], [t * 1.3, 2.2, zo - s * 0.02], 0.035, 0, P.iron, 5);   // the corner stanchions
      B.bar([t * 1.3, 2.2, zo - s * 0.02], [t * 1.3, 2.2, ze], 0.03, 0, P.iron, 5);
      B.bar([t * 1.3, 2.2, zo - s * 0.02], [t * 0.5, 2.2, zo - s * 0.02], 0.03, 0, P.iron, 5);
      B.bar([t * 1.3, 1.7, zo - s * 0.02], [t * 0.5, 1.7, zo - s * 0.02], 0.025, 0, P.iron, 4);
      B.bar([t * 0.5, ys + 0.18, zo - s * 0.02], [t * 0.5, 2.2, zo - s * 0.02], 0.03, 0, P.iron, 4);
      // the steps: two treads hung from the platform
      for (const y of [0.48, 0.78]) B.box(Math.min(t * 1.28, t * 1.5), y, zlo + (s > 0 ? 0.1 : 0.05), Math.max(t * 1.28, t * 1.5), y + 0.04, zhi - (s > 0 ? 0.05 : 0.1), P.wood);
      B.bar([t * 1.48, 0.48, zo - s * 0.55], [t * 1.48, ys + 0.1, zo - s * 0.55], 0.03, 0.03, P.iron);
      B.bar([t * 1.48, 0.48, zo - s * 0.05], [t * 1.48, ys + 0.1, zo - s * 0.05], 0.03, 0.03, P.iron);
    }
    B.cyl('y', 0.9, zo - s * 0.15, ys + 0.18, 2.55, 0.022, 0.022, P.iron, 5);              // the brake staff and its wheel
    B.lathe('y', 0.9, zo - s * 0.15, 2.55, [[0.02, 0], [0.2, 0.01], [0.2, 0.04], [0.02, 0.05]], P.iron, brakeSides);
    B.box(-1.0, 2.6, ze + s * 0.03, -0.8, 2.85, ze + s * 0.12, P.dark);                     // the lamp bracket's lamp
    drawhead(B, s, zo, 0.98, s < 0);
  }
  const tz = zb - 2.0;
  truck(B, tz, 0.8); truck(B, -tz, 0.8);
  return B.done();
}

/** A box car, z ±4.8: board sides with their posts and braces, a sliding door each side, the roof's running board
 *  on its saddles, the brake wheel, the end ladders and grab irons, the truss rods under. */
export function boxGeometry({ brakeSides = 10, round = 0 } = {}) {
  const near = round === ROUND.near, B = builder(near), pair = round ? B.trim : B.pair;
  B.box(-1.35, 1.0, -4.65, 1.35, 1.2, 4.65, P.dark);
  underframe(B, 4.6, 1.0);
  B.box(-1.35, 1.2, -4.6, 1.35, 3.38, 4.6, P.sheath);
  for (let z = -4.5; z < 4.55; z += 0.16) B.skin(1.352, 1.22, z - 0.007, 3.36, z + 0.007, P.liveryShade);   // the boards' seams
  for (let k = -3; k <= 3; k++) if (k !== 0) pair(1.352, 1.22, k * 1.3 - 0.05, 1.38, 3.35, k * 1.3 + 0.05, P.liveryShade);   // the posts
  for (const s of [-1, 1]) {                                                                // the braces, diagonals between the posts
    pair(1.355, 1.25, s * 1.4, 1.375, 1.29, s * 3.8, P.liveryShade);
    B.bar([1.365, 1.3, s * 1.35], [1.365, 3.3, s * 2.55], 0.02, 0.08, P.liveryShade);
    B.bar([-1.365, 1.3, s * 1.35], [-1.365, 3.3, s * 2.55], 0.02, 0.08, P.liveryShade);
  }
  pair(1.36, 1.3, -0.8, 1.4, 3.15, 0.8, P.liveryShade);                                  // the door
  pair(1.4, 1.3, -0.04, 1.41, 3.15, 0.04, P.dark);                                       // its batten
  pair(1.4, 3.15, -1.0, 1.45, 3.22, 1.0, P.iron);                                        // its track
  pair(1.4, 1.25, -1.0, 1.43, 1.3, 1.0, P.iron);
  if (round) {                                                                            // the roof's boards, laid over a low arc
    const arc = arcOf(1.45, 3.42, 0.065, near ? 16 : 6);
    strip(B, arc, 4.75, -4.75, P.roof); B.skin(1.45, 3.36, -4.75, 3.42, 4.75, P.roof);
    B.face([-1.45, 3.36, -4.75], [1.45, 3.36, -4.75], [1.45, 3.36, 4.75], [-1.45, 3.36, 4.75], P.roof);
    for (const s of [-1, 1]) lunette(B, arc, s * 4.75, 3.36, s, P.roof);
  } else B.box(-1.45, 3.38, -4.75, 1.45, 3.48, 4.75, P.roof);
  for (let z = -4.4; z < 4.5; z += 0.9) B.box(-0.3, 3.48, z - 0.04, 0.3, 3.52, z + 0.04, P.wood);   // the saddles
  B.box(-0.25, 3.52, -4.75, 0.25, 3.56, 4.75, P.deck);                                     // the running board
  B.cyl('y', 0, 4.55, 3.0, 3.75, 0.02, 0.02, P.iron, 4);
  B.lathe('y', 0, 4.55, 3.75, [[0.02, 0], [0.22, 0.01], [0.22, 0.04], [0.02, 0.05]], P.iron, brakeSides);
  for (const s of [-1, 1]) {
    for (let y = 1.5; y < 3.3; y += 0.38) B.bar([0.95, y, s * 4.61], [1.25, y, s * 4.61], 0.025, 0, P.iron, 4);   // the end ladder's rungs
    for (const t of [-1, 1]) B.bar([t * 1.36, 1.6, s * 4.4], [t * 1.36, 1.6, s * 3.9], 0.025, 0, P.iron, 4);     // grab irons
    drawhead(B, s, s * 4.8, 0.98, s < 0);
  }
  truck(B, 3.2, 0.75); truck(B, -3.2, 0.75);
  return B.done();
}

/** A platform car, bare, or loaded with sawn lumber or cordwood between its stakes. */
export function flatGeometry(load = null, { round = 0 } = {}) {
  const near = round === ROUND.near, B = builder(near);
  B.box(-1.35, 1.0, -4.75, 1.35, 1.18, 4.75, P.deck);
  for (let z = -4.6; z < 4.7; z += 0.3) B.box(-1.34, 1.18, z - 0.004, 1.34, 1.183, z + 0.004, P.dark);   // the deck's plank seams
  B.pair(1.3, 0.95, -4.75, 1.38, 1.2, 4.75, P.livery);                                        // the side sills, painted
  underframe(B, 4.6, 1.0);
  for (const z of [-4.2, -2.8, -1.4, 0, 1.4, 2.8, 4.2]) B.pair(1.38, 1.0, z - 0.06, 1.42, 1.16, z + 0.06, P.iron);   // the stake pockets
  for (const s of [-1, 1]) drawhead(B, s, s * 4.8, 0.98, s < 0);
  if (load === 'lumber') {
    // T-4168: courses of board packs, two abreast, each its own length, ends ragged and its own shade,
    // with the stickers' dark gaps between the courses (it was one box ruled every 0.27 m)
    const tones = [P.lumber, P.lumberPale, P.lumberDark, P.lumberGrey, P.lumber, P.lumberPale];
    const heights = [0.29, 0.25, 0.3, 0.26, 0.27];
    let y = 1.18;
    heights.forEach((h, k) => {
      for (const side of [-1, 1]) {
        const j = k * 2 + (side > 0 ? 1 : 0);
        const z0 = -4.55 + ((j * 37) % 7) * 0.045, z1 = 4.55 - ((j * 53) % 5) * 0.06;
        const inset = ((j * 29) % 3) * 0.02, x0 = side < 0 ? -1.22 + inset : 0.012, x1 = side < 0 ? -0.012 : 1.22 - inset;
        B.box(x0, y, z0, x1, y + h - 0.03, z1, tones[(j * 5 + k) % tones.length]);
      }
      for (const z of [-3.7, -1.25, 1.25, 3.7]) B.box(-1.16, y + h - 0.03, z - 0.045, 1.16, y + h, z + 0.045, P.lumberEdge);   // the stickers
      y += h;
    });
    for (const z of [-4.2, -1.4, 1.4, 4.2]) B.pair(1.24, 1.0, z - 0.05, 1.4, 2.7, z + 0.05, P.cord);
    for (const z of [-2.8, 0, 2.8]) B.box(-1.25, 2.55, z - 0.04, 1.25, 2.6, z + 0.04, P.lumberEdge);   // the binders
  } else if (load === 'cordwood') {
    B.box(-1.2, 1.18, -4.5, 1.2, 2.42, 4.5, P.cord);
    if (round) {
      // the sticks' cut ends, round, rick on rick; close to the eye as closely as they were piled
      const nr = near ? 6 : 4, nc = near ? 41 : 27, dy = 1.2 / nr, dz = 8.86 / (nc - 0.5);
      for (let k = 0; k < nr; k++) for (let j = 0; j < nc; j++) {
        const h = Math.abs(Math.sin(k * 12.99 + j * 78.23) * 43758.5) % 1, r = (near ? 0.088 : 0.124) + 0.016 * h;
        B.ends(1.202 + 0.03 * h, 1.2 + dy * (k + 0.5), -4.42 + dz * (j + (k % 2) / 2), r, near ? 8 : 6, h > 0.7 ? P.lumberDark : P.logEnd);
      }
    } else for (let k = 0; k < 4; k++) for (let j = 0; j < 9; j++) {
      const z = -4.1 + j * 1.02, y = 1.35 + k * 0.3;
      B.pair(1.2, y - 0.11, z - 0.11, 1.22, y + 0.11, z + 0.11, P.logEnd);
    }
    for (const z of [-4.5, -1.5, 1.5, 4.5]) B.pair(1.22, 1.0, z - 0.05, 1.4, 2.55, z + 0.05, P.iron);
  } else {
    for (const z of [-4.2, -1.4, 1.4, 4.2]) B.pair(1.3, 1.0, z - 0.04, 1.4, 1.55, z + 0.04, P.cord);
  }
  truck(B, 3.2, 0.75); truck(B, -3.2, 0.75);
  return B.done();
}

// ---- the middle distance ------------------------------------------------------------------------
// Past MID_M a car is these: its body, roof and ends, the windows or door as flat faces, its trucks with their
// wheels cast in (a car this far off shows no turn of a wheel), a few hundred triangles; the yards hold hundreds.

export function midTrucks(B, zt, wb) {
  for (const z of [zt, -zt]) {
    for (const s of [-1, 1]) {
      const lo = Math.min(s * (GAUGE_HALF + 0.12), s * (GAUGE_HALF + 0.19)), hi = Math.max(s * (GAUGE_HALF + 0.12), s * (GAUGE_HALF + 0.19));
      B.box(lo, WHEEL_R - 0.12, z - wb - 0.18, hi, WHEEL_R + 0.3, z + wb + 0.18, P.iron);
      for (const dz of [-wb, wb]) B.cyl('x', WHEEL_R, z + dz, s * (GAUGE_HALF - 0.06), s * (GAUGE_HALF + 0.06), WHEEL_R, WHEEL_R, P.iron, 8, true);
    }
    B.box(-GAUGE_HALF - 0.2, WHEEL_R + 0.12, z - 0.18, GAUGE_HALF + 0.2, WHEEL_R + 0.3, z + 0.18, P.wood);
  }
}

/** The coach (or baggage car) in the middle distance, its roof a clerestory or (T-4157) `arched`. */
export function coachMidGeometry({ length = 16.4, baggage = false, roof = 'clerestory' } = {}) {
  const B = builder();
  const zb = length / 2 - 0.75, zp = length / 2 - 0.05, ys = 1.02, yw = 1.28, ye = 3.36;
  B.box(-1.45, ys, -zb, 1.45, yw, zb, P.dark);
  B.box(-1.45, yw, -zb, 1.45, ye, zb, P.sheath);
  if (!baggage) {
    const rows = Math.round((2 * zb - 1.2) / 1.15), step = (2 * zb - 1.2) / rows;
    for (let i = 0; i < rows; i++) { const z = -zb + 0.6 + step * (i + 0.5); B.skinMid(1.456, 2.12, z - 0.3, 2.92, z + 0.3, P.glass); }
    B.skinMid(1.457, 2.0, -zb, 2.06, zb, P.gilt);
  } else for (const z of [-2.2, 2.2]) B.skinMid(1.456, 1.4, z - 0.85, 3.1, z + 0.85, P.liveryShade);
  B.skinMid(1.457, 3.04, -zb, 3.32, zb, P.liveryShade);
  B.box(-1.58, ye, -zp, 1.58, ye + (roof === 'arched' ? 0.06 : 0.16), zp, P.roof);
  if (roof === 'arched') archRoof(B, 1.58, ye + 0.06, baggage ? 0.4 : 0.52, zb, zp, P.roof, 5, 1);
  else if (!baggage) {
    B.box(-0.78, ye + 0.16, -zb + 0.2, 0.78, 3.96, zb - 0.2, P.livery);
    B.box(-0.9, 3.96, -zb, 0.9, 4.08, zb, P.roof);
  } else B.box(-1.2, ye + 0.16, -zb, 1.2, ye + 0.3, zb, P.roof);
  for (const s of [-1, 1]) B.box(-1.35, ys + 0.06, Math.min(s * zb, s * zp), 1.35, ys + 0.18, Math.max(s * zb, s * zp), P.deck);
  midTrucks(B, zb - 2.0, 0.8);
  return B.done();
}

/** The box car in the middle distance. */
export function boxMidGeometry() {
  const B = builder();
  B.box(-1.35, 1.0, -4.65, 1.35, 1.2, 4.65, P.dark);
  B.box(-1.35, 1.2, -4.6, 1.35, 3.38, 4.6, P.sheath);
  B.skinMid(1.36, 1.3, -0.8, 3.15, 0.8, P.liveryShade);
  B.box(-1.45, 3.38, -4.75, 1.45, 3.48, 4.75, P.roof);
  B.box(-0.25, 3.48, -4.75, 0.25, 3.54, 4.75, P.deck);
  midTrucks(B, 3.2, 0.75);
  return B.done();
}

/** The platform car in the middle distance, bare or loaded. */
export function flatMidGeometry(load = null) {
  const B = builder();
  B.box(-1.38, 0.95, -4.75, 1.38, 1.18, 4.75, P.deck);
  if (load === 'lumber') B.box(-1.22, 1.18, -4.55, 1.22, 2.55, 4.55, P.lumber);
  else if (load === 'cordwood') B.box(-1.2, 1.18, -4.5, 1.2, 2.42, 4.5, P.cord);
  if (load) for (const z of [-4.2, -1.4, 1.4, 4.2]) B.pair(1.22, 1.0, z - 0.05, 1.4, load === 'lumber' ? 2.7 : 2.55, z + 0.05, P.cord);
  midTrucks(B, 3.2, 0.75);
  return B.done();
}

/** The far engine: boiler, stack (by its kind), dome, cab and pilot, a few dozen triangles. */
export function locoFarGeometry({ fuel = 'wood', stack = stackOfFuel(fuel) } = {}) {
  const B = builder();
  B.box(-0.8, 0.45, -4.6, 0.8, 1.5, 3.7, P.dark);
  B.cyl('z', 0, LOCO.yB, -3.3, 3.45, 0.64, 0.64, P.jacket, 6);
  if (stack === 'straight') B.cyl('y', 0, LOCO.stackZ, 2.4, LOCO.stackTop.straight, 0.27, 0.32, P.black, 6);
  else if (stack === 'diamond') {
    B.cyl('y', 0, LOCO.stackZ, 2.4, 3.97, 0.23, 0.64, P.black, 6);
    B.cyl('y', 0, LOCO.stackZ, 3.97, LOCO.stackTop.diamond, 0.64, 0.33, P.black, 6);
  } else B.cyl('y', 0, LOCO.stackZ, 2.4, LOCO.stackTop.balloon, 0.25, 0.76, P.black, 6);
  B.cyl('y', 0, LOCO.domeZ, 2.4, 3.4, 0.43, 0.4, P.brass, 6);
  B.box(-1.24, LOCO.floorY, LOCO.cab[0], 1.24, 3.5, LOCO.cab[1], P.livery);
  B.box(-1.4, 3.5, LOCO.cab[0] - 0.9, 1.4, 3.6, LOCO.cab[1] + 0.15, P.roof);
  B.box(-1.2, 0.1, 3.7, 1.2, 1.0, 4.85, P.red);
  for (const z of DRIVERS_Z) B.pair(0.66, 0.05, z - 0.76, 0.8, 1.52, z + 0.76, P.red);
  return B.done();
}

/** The far car: a box from the rail to the car's height (scaled per instance). */
export function farBoxGeometry() {
  const B = builder();
  B.box(-0.5, 0, -0.5, 0.5, 1, 0.5, P.livery);
  return B.done();
}

// ---- the material ---------------------------------------------------------------------------

/**
 * Patch a MeshStandardMaterial for the stock: the road's paint per instance where aLivery is 1, and each part's own
 * finish (aFinish: roughness, metalness), any wear's roughening kept over it. Chain weathering after this.
 */
export function stockMaterial(material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aLivery;\nattribute vec2 aFinish;\nvarying vec2 vFinish;\nvarying vec4 vSheath;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = aFinish;\n'
        // T-4139: where the body is sheathed (livery 2), the board's run across the face in the car's own frame
        + 'vSheath = vec4(abs(normal.x) > 0.6 ? position.z : position.x, position.y, step(1.5, aLivery), abs(normal.y) < 0.6 ? 1.0 : 0.0);')
      .replace('#include <color_vertex>', THREE.ShaderChunk.color_vertex.replace('vColor.rgb *= instanceColor.rgb;',
        'vColor.rgb *= mix(vec3(1.0), instanceColor.rgb, min(aLivery, 1.0));'));
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFinish;\nvarying vec4 vSheath;')
      .replace('#include <color_fragment>', `#include <color_fragment>
  // T-4139 ("the passing car looks like a modern steel boxcar"): an 1871 car's body is wood, painted:
  // upright tongue-and-groove boards some 3 in wide, each its own shade of the paint, a dark groove
  // between; fading to their average where a board is under a pixel or two.
  if (vSheath.z * vSheath.w > 0.5) {
    float bt = vSheath.x / 0.078;
    float bw = fwidth(bt);
    float near = 1.0 - smoothstep(0.18, 0.45, bw);
    float bd = abs(fract(bt) - 0.5);
    float groove = smoothstep(0.5 - 0.07 - bw, 0.5 - 0.02, bd);
    float bk = fract(sin(floor(bt) * 12.9898 + 4.1) * 43758.5453);
    float grain = 0.5 + 0.5 * sin(vSheath.y * (5.0 + 9.0 * bk) + bk * 31.0 + sin(bt * 6.2832) * 0.6);
    float shade = (0.9 + 0.16 * bk + 0.05 * grain) * (1.0 - 0.5 * groove);
    diffuseColor.rgb *= mix(0.95, shade, near);
  }`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
  roughnessFactor = clamp(vFinish.x + (roughnessFactor - ${BASE_ROUGH.toFixed(3)}), 0.06, 1.0);
  metalnessFactor = vFinish.y;`);
  };
  material.customProgramCacheKey = () => 'trains1871-livery-finish-sheath';
  return material;
}
