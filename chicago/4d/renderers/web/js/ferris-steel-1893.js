// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * ferris-steel-1893.js - the Ferris Wheel's built-up ironwork: laced struts, the two crowns, the rods,
 * the arched base girders and the bearing blocks, as the photographs of 1893 show them (T-4953).
 *
 * Read from: Official Views plate 91 (from the south-west) and plate 105 (from the west), the street
 * view from the south-west (Chicagology, `ferriswheelgroundview.jpg`), the view through the spokes
 * (Chicagology, `picturesquechicagoferriswheelspokes.jpg`) and the Scientific American engraving of
 * the cars being hung, 1 July 1893. Sizes the Tribune of 18 June 1893 gives are used as given: outer
 * crown 25 1/2 x 19 inches, inner crown 40 feet inside it, rods 2 1/2 inches, axle 32 inches by 45
 * feet, cogs 6 inches deep and 18 inches apart, tower base 40 x 50 feet.
 * Cameras and the differences left: data/traces/fairgrounds/1893/landmark-views/ferris-wheel.json.
 */
import { Vector3 } from 'three';

const FT = 0.3048;
/** The unlit inside of a laced member. */
const INSIDE = 0x2c3133;
/** The outer plates of the arched girders: by far the palest steel in the street photograph. */
const PLATE = 0xa9aea8;
const v = (x, y, z) => new Vector3(x, y, z);

/**
 * The towers' own lines, solved from plate 91 and the street view together: 40 feet over the shoes
 * along the wheel, 50 feet across it, the side toward the wheel upright. `top`: where the legs meet
 * the bearing's base plate, below the axle's middle.
 */
export const TOWER = Object.freeze({
  halfBase: 5.55, halfTop: 1.2, near: 5.16, farBase: 20.6, farTop: 6.9, axle: 140 * FT, top: 140 * FT - 1.34,
  /** The three rings of struts, as shares of the axle's height. */
  rings: Object.freeze([0.325, 0.535, 0.75]),
});
/** A point on a leg's centre line at `t` of the axle's height: `sign` the tower, `xs` -1/1, `outer` 0/1. */
export function towerPost(sign, xs, outer, t) {
  const T = TOWER, x = T.halfBase + (T.halfTop - T.halfBase) * t;
  const z = outer ? T.farBase + (T.farTop - T.farBase) * t : T.near;
  return [xs * x, T.axle * t, sign * z];
}

/** The base girder's outline at `s` (-1..1 from leg to leg): the arch's underside and the pitched top. */
export const GIRDER = Object.freeze({
  crown: 5.05, foot: 0.25, apex: 7.5, eave: 6.0,
  arch: (s) => 0.25 + 4.8 * Math.max(0, 1 - Math.abs(s) ** 2.7) ** (1 / 2.7),
  top: (s) => 7.5 - 1.5 * Math.abs(s),
  /** Stiffeners, top and bottom, as shares of the half span: the middle panel is the widest. */
  ribs: Object.freeze([[0.2, 0.165], [0.42, 0.35], [0.62, 0.52], [0.83, 0.65], [1, 0.775]]),
});

export function steelwork({ positions, normals, colors, indices, rgb, light }) {
  const A = new Vector3(), B = new Vector3(), N = new Vector3();
  function quad(tint, a, b, c, d, n = null) {
    const k = positions.length / 3;
    if (!n) n = N.crossVectors(A.subVectors(c, a), B.subVectors(d, b)).normalize();
    rgb.setHex(tint);
    for (const p of [a, b, c, d]) {
      positions.push(p.x, p.y, p.z); normals.push(n.x, n.y, n.z); colors.push(rgb.r, rgb.g, rgb.b);
    }
    indices.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const both = (tint, a, b, c, d) => { quad(tint, a, b, c, d); quad(tint, d, c, b, a); };
  /** A straight bar of `w` (along U) by `d` (along W), its four long faces; `ends` closes it. */
  function bar(tint, a, b, U, W, w, d, ends = false, inner = 0, back = tint) {
    const u = U.clone().multiplyScalar(w / 2), t = W.clone().multiplyScalar(d / 2);
    const ring = (p) => [p.clone().add(u).add(t), p.clone().sub(u).add(t), p.clone().sub(u).sub(t), p.clone().add(u).sub(t)];
    const q = ring(a), r = ring(b);
    // outward whichever way round the three directions stand
    const flip = new Vector3().crossVectors(U, W).dot(new Vector3().subVectors(b, a)) < 0;
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, c = (i === 1 && inner < 0) || (i === 3 && inner > 0) ? back : tint;
      if (flip) quad(c, q[j], q[i], r[i], r[j]); else quad(c, q[i], q[j], r[j], r[i]);
    }
    if (ends) { if (flip) { quad(tint, ...q); quad(tint, r[3], r[2], r[1], r[0]); } else { quad(tint, q[3], q[2], q[1], q[0]); quad(tint, ...r); } }
  }
  const frameOf = (a, b, U) => {
    const L = new Vector3().subVectors(b, a).normalize();
    const W = new Vector3().crossVectors(L, U).normalize();
    return { L, U: new Vector3().crossVectors(W, L).normalize(), W };
  };
  /** Flat lacing in one plane between two parallel edges, a zigzag of `count` bars. */
  function lace(tint, a, b, side, count, width, off = null) {
    const L = new Vector3().subVectors(b, a), e = L.clone().normalize().multiplyScalar(width * 0.62);
    for (let i = 0; i < count; i++) {
      const s = i % 2 ? 1 : -1;
      const p = a.clone().addScaledVector(L, i / count).addScaledVector(side, s);
      const q = a.clone().addScaledVector(L, (i + 1) / count).addScaledVector(side, -s);
      if (off) { p.add(off); q.add(off); }
      both(tint, p.clone().sub(e), p.clone().add(e), q.clone().add(e), q.clone().sub(e));
    }
  }
  /**
   * A laced strut: two web plates `w` apart along U, `d` deep, with zigzag lacing over the two open
   * faces. `pitch` is one lacing bar's run along the strut.
   */
  function laced(a, b, U, w, d, tint, { pitch = 0.75, plate = 0.05, bars = 0.075, tone = tint } = {}) {
    const f = frameOf(a, b, U), len = a.distanceTo(b);
    if (light) { bar(tint, a, b, f.U, f.W, w, d); return; }
    for (const s of [-1, 1]) {
      const o = f.U.clone().multiplyScalar(s * (w - plate) / 2);
      bar(tint, a.clone().add(o), b.clone().add(o), f.U, f.W, plate, d, false, -s, INSIDE);
    }
    const n = Math.max(2, Math.round(len / pitch)), side = f.U.clone().multiplyScalar(w / 2 - plate);
    for (const s of [-1, 1]) lace(tone, a, b, side, n, bars, f.W.clone().multiplyScalar(s * (d / 2 - 0.012)));
  }
  /** A flat lattice strut: two angle-iron chords `w` apart along U with one plane of lacing. */
  function lattice(a, b, U, w, tint, pitch = 0.42) {
    const f = frameOf(a, b, U), len = a.distanceTo(b);
    if (light) { bar(tint, a, b, f.U, f.W, w * 0.62, 0.1); return; }
    for (const s of [-1, 1]) {
      const o = f.U.clone().multiplyScalar(s * (w - 0.08) / 2);
      bar(tint, a.clone().add(o), b.clone().add(o), f.U, f.W, 0.08, 0.13);
    }
    lace(tint, a, b, f.U.clone().multiplyScalar(w / 2 - 0.05), Math.round(len / pitch), 0.05);
  }
  /** A square lattice strut: four angles and lacing on all four faces (the towers' rings). */
  function boxLattice(a, b, U, w, d, tint, pitch = 0.55) {
    const f = frameOf(a, b, U), len = a.distanceTo(b), n = Math.max(2, Math.round(len / pitch));
    if (light) { bar(tint, a, b, f.U, f.W, w * 0.8, d * 0.8); return; }
    for (const s of [-1, 1]) for (const t of [-1, 1]) {
      const o = f.U.clone().multiplyScalar(s * (w - 0.09) / 2).addScaledVector(f.W, t * (d - 0.09) / 2);
      bar(tint, a.clone().add(o), b.clone().add(o), f.U, f.W, 0.09, 0.09);
    }
    for (const s of [-1, 1]) {
      lace(tint, a, b, f.U.clone().multiplyScalar(w / 2 - 0.09), n, 0.062, f.W.clone().multiplyScalar(s * (d / 2 - 0.02)));
      lace(tint, a, b, f.W.clone().multiplyScalar(d / 2 - 0.09), n, 0.062, f.U.clone().multiplyScalar(s * (w / 2 - 0.02)));
    }
  }
  const X = v(1, 0, 0), Y = v(0, 1, 0), Z = v(0, 0, 1);
  /** A round tie rod, drawn with `sides` faces, and its sleeve nuts at the shares in `nuts`. */
  function rod(a, b, size, tint, nuts = []) {
    const L = new Vector3().subVectors(b, a).normalize();
    const f = frameOf(a, b, Math.abs(L.z) < 0.9 ? Z : Y);
    bar(tint, a, b, f.U.clone().add(f.W).normalize(), f.W.clone().sub(f.U).normalize(), size, size);
    if (light) return;
    for (const t of nuts) {
      const c = a.clone().lerp(b, t), h = 0.2;
      bar(tint, c.clone().addScaledVector(L, -h), c.clone().addScaledVector(L, h), f.U, f.W, size * 1.8, size * 1.8, true);
    }
  }

  // ---- the turning wheel -----------------------------------------------------------------------
  function wheel({ rim, inside, side, axle, cars, iron, bright, dark }) {
    const step = 2 * Math.PI / cars;
    const radial = (a) => v(Math.sin(a), Math.cos(a), 0), tangent = (a) => v(Math.cos(a), -Math.sin(a), 0);
    const at = (a, r, z) => v(Math.sin(a) * r, axle + Math.cos(a) * r, z);
    // The outer crown: a box girder 25 1/2 inches across its face and 19 deep, in lengths from one car's
    // bearing to the next, so the crown bends at each bearing (plates 91 and 105). Three sides are plate;
    // the inner one is laced. Section points (r from the crown's middle, z), swept from joint to joint.
    const D = 19 / 12 * FT / 2, W = 25.5 / 12 * FT / 2, lip = 0.085, pl = 0.03;
    const crown = (a) => { const q = ((a / step + 0.5) % 1 + 1) % 1 - 0.5; return rim * Math.cos(step / 2) / Math.cos(q * step); };
    const facing = (a) => Math.round(a / step) * step;
    const strips = light
      ? [[[D, -W], [D, W]], [[D, W], [-D, W]], [[-D, W], [-D, -W]], [[-D, -W], [D, -W]]]
      : [[[D, W], [-D, W]], [[-D, -W], [D, -W]], [[-D, W], [-D, W - lip]], [[-D, -W + lip], [-D, -W]],
        [[D, -W], [D, W]], [[-D, W - pl], [D, W - pl]], [[D, -W + pl], [-D, -W + pl]], [[D - pl, W], [D - pl, -W]]];
    const seg = cars * 2;
    for (const s of [-1, 1]) for (const [[r0, z0], [r1, z1]] of strips) {
      // one smooth band: normals turn with the circle
      const nr = z1 - z0, nz = r0 - r1, l = Math.hypot(nr, nz), k = positions.length / 3;
      rgb.setHex(!light && (Math.abs(z0) === W - pl || r0 === D - pl) ? INSIDE : iron);
      for (let i = 0; i <= seg; i++) {
        // two stations to a length, close to its ends: the bend between them is the splice
        const a = (Math.floor(i / 2) + (i % 2 ? 0.46 : -0.46)) * step, S = Math.sin(a), C = Math.cos(a), m = crown(a);
        const F = facing(a), fs = Math.sin(F), fc = Math.cos(F);
        for (const [r, z] of [[r0, z0], [r1, z1]]) {
          positions.push(S * (m + r), axle + C * (m + r), s * side + z);
          normals.push(fs * nr / l, fc * nr / l, nz / l); colors.push(rgb.r, rgb.g, rgb.b);
        }
      }
      for (let i = 0; i < seg; i++) { const q = k + 2 * i; indices.push(q, q + 1, q + 3, q, q + 3, q + 2); }
    }
    if (!light) {
      // lacing over the inner face, and the cogs of the driving chain on the outer plate
      const turns = cars * 11;
      for (const s of [-1, 1]) for (let i = 0; i < turns; i++) {
        const a0 = (i / turns) * 2 * Math.PI, a1 = ((i + 1) / turns) * 2 * Math.PI, e = i % 2 ? 1 : -1, w = W - 0.05, t = 0.0009;
        const p = (a, z) => at(a, crown(a) - D + 0.012, s * side + z);
        both(bright, p(a0 - t, e * w), p(a0 + t, e * w), p(a1 + t, -e * w), p(a1 - t, -e * w));
      }
      // the cogs run down the inner half of the plate: from outside, the plate's own edge hides them
      const teeth = cars * 14, h = 0.5 * FT;
      for (const s of [-1, 1]) for (let i = 0; i < teeth; i++) {
        const a = (i / teeth) * 2 * Math.PI, F = facing(a), R = radial(F), T = tangent(F), o = at(a, crown(a) + D - 0.004, s * (side - 0.13));
        const p = (t, r, z) => o.clone().addScaledVector(T, t).addScaledVector(R, r).add(v(0, 0, z));
        const q = [[-0.12, 0], [-0.07, h], [0.07, h], [0.12, 0]], z = 0.17;
        for (let j = 0; j < 3; j++) quad(iron, p(...q[j], -z), p(...q[j], z), p(...q[j + 1], z), p(...q[j + 1], -z));
        quad(iron, p(...q[0], z), p(...q[3], z), p(...q[2], z), p(...q[1], z));
        quad(iron, p(...q[0], -z), p(...q[1], -z), p(...q[2], -z), p(...q[3], -z));
      }
    }
    const portal = rim - 4.3, knee = 1.35;
    for (let i = 0; i < cars; i++) {
      const a = (i + 0.5) * step, b = a + step, R = radial(a), T = tangent(a);
      for (const s of [-1, 1]) {
        const z = s * side, far = -z;
        // inner crown: straight lengths from strut to strut
        laced(at(a, inside, z), at(b, inside, z), Z, 0.44, 0.38, iron, { pitch: 0.55, tone: bright });
        // one strut to each car's bearing, solid seen from the side and laced seen along the rim
        laced(at(a, inside + 0.1, z), at(a, rim - D + 0.03, z), Z, 0.4, 0.27, iron, { pitch: 0.55, bars: 0.065, tone: bright });
        if (!light) {
          bar(iron, at(a, inside - 0.34, z), at(a, inside + 0.42, z), T, Z, 0.58, 0.46, true);
          bar(iron, at(a, rim - 0.62, z), at(a, rim + 0.2, z), T, Z, 0.58, W * 2 + 0.03, true);
        }
        // paired 2 1/2 inch rods, one to each flange of this face's own hub
        for (const t of [-1, 1]) {
          rod(at(a, inside - 0.2, z + t * 0.17), at(a, 1.42, z + t * 0.27), light ? 0.085 : 0.048, iron, [0.24 + 0.16 * ((i * 7 + t) % 5) / 4, 0.56 + 0.2 * ((i * 3 + t + 1) % 4) / 3]);
        }
        // a rod to the other hub: the two sets cross in the middle plane, at the small ring
        rod(at(a, inside - 0.2, z - s * 0.14), at(a, 1.35, far + s * 0.42), light ? 0.07 : 0.036, iron, [0.3 + 0.35 * ((i * 5) % 7) / 6]);
        if (!light) {
          // panel rods in the plane of the face
          rod(at(a, portal, z), at(b, inside + 0.2, z), 0.028, iron);
          rod(at(b, portal, z), at(a, inside + 0.2, z), 0.028, iron);
        }
      }
      // between the faces: a lattice strut at each joint of the inner crown, and a lighter one below the
      // car with its two knees curving out to the struts
      lattice(at(a, inside, -side + 0.18), at(a, inside, side - 0.18), T, 0.36, iron);
      lattice(at(a, portal, -side + 0.17), at(a, portal, side - 0.17), T, 0.24, iron, 0.5);
      bar(dark, at(a, rim, -side), at(a, rim, side), T, R, 0.165, 0.165);
      if (!light) {
        for (const s of [-1, 1]) {
          const z0 = s * (side - 0.17), o = at(a, portal + 0.06, z0), steps = 6;
          const p = (r, w, t) => o.clone().addScaledVector(R, r).add(v(0, 0, -s * w)).addScaledVector(T, t);
          const arc = Array.from({ length: steps + 1 }, (_, j) => {
            const q = (j / steps) * Math.PI / 2;
            return [knee * (1 - Math.cos(q)), knee * (1 - Math.sin(q))];
          });
          for (const t of [-0.05, 0.05]) for (let j = 0; j < steps; j++) {
            const c = [p(0, 0, t), p(...arc[j], t), p(...arc[j + 1], t)];
            if ((t > 0) === (s > 0)) c.reverse();
            tri(iron, ...c, T, Math.sign(t));
          }
          for (let j = 0; j < steps; j++) both(iron, p(...arc[j], -0.08), p(...arc[j], 0.08), p(...arc[j + 1], 0.08), p(...arc[j + 1], -0.08));
        }
        rod(at(a, inside, -side + 0.2), at(b, inside, side - 0.2), 0.05, dark, [0.5]);
        rod(at(a, inside, side - 0.2), at(b, inside, -side + 0.2), 0.05, dark);
        rod(at(a, inside + 0.25, -side + 0.2), at(a, portal - 0.15, side - 0.2), 0.028, iron);
        rod(at(a, inside + 0.25, side - 0.2), at(a, portal - 0.15, -side + 0.2), 0.028, iron);
      }
      // the small ring that ties the crossing rods in the middle plane, half way out
      const r = 45.3 * FT;
      bar(dark, at(a, r, 0), at(b, r, 0), Z, radial(a + step / 2), 0.1, 0.1);
    }
    // the hubs: two bolted flanges on a boss, as the axle photograph shows before it was raised
    const disc = (r, z0, z1, tint, n = light ? 16 : 30) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 2 * Math.PI, b = ((i + 1) / n) * 2 * Math.PI;
        quad(tint, at(a, r, z1), at(a, r, z0), at(b, r, z0), at(b, r, z1));
        quad(tint, at(a, 0.4, z1), at(a, r, z1), at(b, r, z1), at(b, 0.4, z1));
        quad(tint, at(b, 0.4, z0), at(b, r, z0), at(a, r, z0), at(a, 0.4, z0));
      }
    };
    for (const s of [-1, 1]) {
      for (const t of [-1, 1]) disc(1.52, s * side + t * 0.27 - 0.045, s * side + t * 0.27 + 0.045, iron);
      disc(0.86, s * side - 0.52, s * side + 0.52, dark);
      if (!light) for (let i = 0; i < 18; i++) {
        const a = (i / 18) * 2 * Math.PI, T = tangent(a);
        bar(iron, at(a, 0.8, s * side), at(a, 1.5, s * side), T, Z, 0.07, 0.5);
        for (const t of [-1, 1]) bar(dark, at(a + 0.1, 1.3, s * side + t * 0.33), at(a + 0.1, 1.4, s * side + t * 0.33), T, Z, 0.1, 0.09, true);
      }
    }
  }
  function tri(tint, a, b, c, n, s) {
    const k = positions.length / 3, m = new Vector3().crossVectors(A.subVectors(b, a), B.subVectors(c, a));
    const out = [a, b, c];
    if (m.lengthSq() < 1e-10) return;
    if (m.dot(n) * s < 0) out.reverse();
    rgb.setHex(tint);
    for (const p of out) { positions.push(p.x, p.y, p.z); normals.push(n.x * s, n.y * s, n.z * s); colors.push(rgb.r, rgb.g, rgb.b); }
    indices.push(k, k + 1, k + 2);
  }

  // ---- the towers ------------------------------------------------------------------------------
  function tower(sign, { steel, shade, dark }) {
    const T = TOWER, P = (xs, outer, t) => v(...towerPost(sign, xs, outer, t)), top = T.top / T.axle;
    for (const xs of [-1, 1]) for (const outer of [0, 1]) {
      // the plates face along the wheel, solid in plate 105 from the west; the other two sides are laced
      laced(P(xs, outer, 0.016), P(xs, outer, top), X, 0.68, outer ? 0.66 : 0.56, steel, { pitch: 0.46, bars: 0.085, plate: 0.06, tone: steel });
    }
    const sides = [[[-1, 0], [1, 0]], [[-1, 1], [1, 1]], [[-1, 0], [-1, 1]], [[1, 0], [1, 1]]];
    for (const t of T.rings) for (const [a, b] of sides) {
      boxLattice(P(...a, t), P(...b, t), Y, 0.5, 0.36, shade, 0.4);
    }
    const levels = [0.165, ...T.rings, top - 0.01];
    for (let i = 0; i + 1 < levels.length; i++) for (const [a, b] of sides) {
      if (light && i % 2) continue;
      rod(P(...a, levels[i]), P(...b, levels[i + 1]), light ? 0.052 : 0.03, dark, [0.45]);
      rod(P(...b, levels[i]), P(...a, levels[i + 1]), light ? 0.052 : 0.03, dark, [0.45]);
    }
    for (const [a, b] of sides) girder(P(...a, 0), P(...a, 0.2), P(...b, 0), P(...b, 0.2), sign, { steel, shade, dark }, a[1] || b[1]);
    // The bearing: base plate, pedestal and the cap with its ribs.
    const zm = sign * (T.near + T.farTop) / 2, len = T.farTop - T.near + 0.5;
    const block = (y0, y1, w, d, tint) => bar(tint, v(0, y0, zm), v(0, y1, zm), X, Z, w, d, true);
    block(T.top - 0.02, T.top + 0.16, 2.75, len + 0.3, shade);
    block(T.top + 0.16, T.top + 0.52, 2.2, len - 0.1, steel);
    block(T.top + 0.52, T.axle + 0.02, 1.5, len - 0.3, shade);
    const n = light ? 8 : 14, cap = (r, z0, z1, tint) => {
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (i / n) * Math.PI, b = -Math.PI / 2 + ((i + 1) / n) * Math.PI;
        const p = (q, z, rr = r) => v(Math.sin(q) * rr, T.axle + Math.cos(q) * rr, z);
        quad(tint, p(a, z1), p(b, z1), p(b, z0), p(a, z0));
        quad(tint, p(a, z1, 0.05), p(a, z1), p(b, z1), p(b, z1, 0.05)); 
        quad(tint, p(a, z0), p(a, z0, 0.05), p(b, z0, 0.05), p(b, z0));
      }
    };
    cap(0.66, zm - len / 2 + 0.2, zm + len / 2 - 0.2, shade);
    if (!light) for (let i = 0; i < 7; i++) {
      const z = zm + (i - 3) * (len - 0.5) / 6.4;
      cap(0.76, z - 0.06, z + 0.06, steel);
    }
  }
  /** One arched plate girder between two legs: a0,a1 a point low and high on one leg, b0,b1 on the other. */
  function girder(a0, a1, b0, b1, sign, { steel, shade, dark }, fans = true) {
    const y1 = a1.y, t = (y) => (y - a0.y) / (y1 - a0.y);
    const at = (s, y, off = 0) => {
      const p = a0.clone().lerp(a1, t(y)), q = b0.clone().lerp(b1, t(y));
      const inset = 0.3 / Math.max(1, p.distanceTo(q));
      return p.lerp(q, inset + (1 - 2 * inset) * (s + 1) / 2).addScaledVector(out, off);
    };
    const out = new Vector3(0, 0, 0);
    const along = new Vector3().subVectors(b0, a0).normalize(), up = new Vector3().subVectors(at(0, 5), at(0, 0)).normalize();
    out.crossVectors(along, up).normalize();
    // outward from the tower's own middle
    const mid = v(0, 0, sign * (TOWER.near + TOWER.farBase) / 2);
    if (out.dot(new Vector3().subVectors(at(0, 0), mid)) < 0) out.negate();
    const face = (tint, pts, s) => { const q = new Vector3().crossVectors(new Vector3().subVectors(pts[1], pts[0]), new Vector3().subVectors(pts[3], pts[0])); quad(tint, ...(q.dot(out) * s < 0 ? pts.slice().reverse() : pts)); };
    const G = GIRDER, n = light ? 12 : 28, h = 0.11;
    for (let i = 0; i < n; i++) {
      const k0 = -1 + 2 * i / n, k1 = -1 + 2 * (i + 1) / n;
      // crowd the steps toward the legs, where the arch turns down
      const s0 = Math.sin(k0 * Math.PI / 2), s1 = Math.sin(k1 * Math.PI / 2);
      for (const s of [-1, 1]) face(s > 0 ? PLATE : steel, [at(s0, G.arch(s0), s * h), at(s1, G.arch(s1), s * h), at(s1, G.top(s1), s * h), at(s0, G.top(s0), s * h)], s);
      // flanges: the dark underside of the arch and the pitched top chord
      const strip = (f, w, tint) => {
        const p = [at(s0, f(s0), w), at(s0, f(s0), -w), at(s1, f(s1), -w), at(s1, f(s1), w)];
        both(tint, ...p);
      };
      strip(G.arch, 0.24, dark); strip((s) => G.arch(s) + 0.07, 0.17, shade); strip(G.top, 0.25, shade);
      if (!light) strip((s) => G.top(s) - 0.12, 0.14, shade);
    }
    if (light) return;
    const beam = (a, b, w, tint) => { const f = frameOf(a, b, out); bar(tint, a, b, f.U, f.W, w, w * 0.8); };
    const plates = (s) => {
      for (const [hi, lo] of G.ribs) for (const e of [-1, 1]) {
        const last = hi === 1, a = at(e * lo, G.arch(lo) + 0.05, s * (h + 0.03)), b = at(e * hi, G.top(hi) - 0.06, s * (h + 0.03));
        const f = frameOf(a, b, out);
        bar(shade, a, b, f.U, f.W, 0.09, last ? 0.13 : 0.1);
        // the riveted leg of the angle beside it
        const d = f.W.clone().multiplyScalar(last ? -0.16 : -0.13);
        // and its row of rivets, doubled on the last stiffener
        for (const row of s > 0 && fans ? (last ? [-0.15, -0.23] : [-0.15]) : []) {
          const m = Math.round(a.distanceTo(b) / 0.17), g = 0.03;
          for (let j = 1; j < m; j++) {
            const c = a.clone().lerp(b, j / m).addScaledVector(f.W, row).addScaledVector(out, 0.012), q = [c.clone().addScaledVector(f.W, -g), c.clone().addScaledVector(f.L, -g), c.clone().addScaledVector(f.W, g), c.clone().addScaledVector(f.L, g)];
            face(dark, q, s);
          }
        }
        bar(s > 0 ? PLATE : steel, a.clone().add(d).addScaledVector(out, -s * 0.02), b.clone().add(d).addScaledVector(out, -s * 0.02), f.U, f.W, 0.035, 0.12);
      }
      // The fan at each foot: long petals rising from the shoe to the last stiffener.
      if (!fans) return;
      for (const e of [-1, 1]) {
        // metres in from the leg, and up; each petal bends with the arch below it
        const foot = 0.6, tips = [[0.14, 5.3], [0.36, 4.95], [0.6, 4.55], [0.83, 4.13], [1.05, 3.7]], m = 9;
        for (const [tx, ty] of tips) {
          const pts = [];
          for (let i = 0; i <= 2 * m; i++) {
            const q = i / m, k = q <= 1 ? q : 2 - q, side = q <= 1 ? 1 : -1;
            const u = k < 0.7 ? k / 0.7 * 0.94 : 0.94 + 0.06 * Math.sin((k - 0.7) / 0.3 * Math.PI / 2);
            const w = 0.19 * (k < 0.7 ? u ** 2.4 : 0.862 * Math.cos((k - 0.7) / 0.3 * Math.PI / 2));
            const y = foot + (ty - foot) * u, x = Math.max(0.03, tx * u ** 3.3 + side * w);
            pts.push(at(e * Math.max(1 - x / 5.6, archAt(y) + 0.012), y, s * (h + 0.03)));
          }
          for (let i = 0; i < pts.length - 1; i++) if (pts[i].distanceTo(pts[i + 1]) > 0.02) beam(pts[i], pts[i + 1], 0.045, dark);
        }
      }
    };
    plates(1); if (fans) plates(-1);
    // the small oval plate in the middle panel
    const c = at(0, 6.15, h + 0.02), m = 14;
    for (let i = 0; i < m; i++) {
      const q = (j) => c.clone().addScaledVector(along, 0.33 * Math.cos(j / m * 2 * Math.PI)).addScaledVector(up, 0.15 * Math.sin(j / m * 2 * Math.PI));
      tri(shade, c, q(i), q(i + 1), out, 1);
    }
  }
  /** The arch's half width, as a share of the half span, at a height. */
  const archAt = (y) => Math.max(0, 1 - Math.min(1, Math.max(0, (y - 0.25) / 4.8)) ** 2.7) ** (1 / 2.7);

  return { wheel, tower, bar, rod, quad, laced, lattice };
}
