// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * dearborn-station.js — Dearborn (Polk Street) Station, Cyrus L. W. Eidlitz, 1885, as in July 1893.
 *
 * Frame: origin on the ground line of the Polk Street (north) front, midway along its 212 ft;
 * u east, v north, metres. Plan: the 1906 Sanborn sheet, scaled by the 212 ft front. Heights and
 * openings: measured by ray and plane on the Library of Congress glass negative det 4a24000
 * (camera solved to 4 px in 10,000; the tower ridge then lands at 166 ft, its published height).
 * The state is the one in the c. 1885 photograph and Harper's Weekly, 7 Nov 1885.
 *
 * ATTESTED by pictures: the north front whole, the east pavilion's and the near wing's Plymouth
 * Place side, the tower's north and east faces, every roof seen from the northeast, the canopy.
 * Colours follow the Detroit Publishing postcard and the c. 1910 postcard (both hand tinted). The vane
 * and the chimney on the east wing stand on Harper's engraving alone.
 * The Sanborn sheet draws the tower about 6 m east of where three photographs put it; the
 * photographs are followed.
 * INFERRED: the west (Custom House Place) side after the 1893 bird's-eye, the mail and emigrant
 * wing, the baggage building, the shed's section (from the 1976 federal survey photographs).
 * RECONSTRUCTED: every south wall, roof slopes facing away from the street, tracks and platforms.
 */
import { mat, M as K, FAMILY as F, outline, offsetRing, arc } from '../city-kit-1893.js';

const C = Object.freeze({
  brick: mat('#955a4c', F.brick), band: mat('#7a473a', F.brick), smooth: mat('#8d5447', F.carved), jamb: mat('#63392e', F.carved),
  terra: mat('#96604f', F.carved), terraDk: mat('#734537', F.carved),
  granite: mat('#8c7368', F.carved), graniteLt: mat('#998073', F.carved), graniteDk: mat('#7b645a', F.carved), ashlar: mat('#8c7368', F.stone),
  slate: mat('#7d8280', F.stone), slateLt: mat('#8a8f8c', F.stone), ridge: mat('#7a4a3d', F.carved),
  frame: mat('#3d2b22', F.signpaint), door: mat('#4a3021', F.signpaint), iron: mat('#4b4640', F.iron),
  tin: mat('#a5a89f', F.iron), gutter: mat('#5d5a53', F.iron), pipe: mat('#6b4337', F.iron),
  dial: mat('#c6c1b2', F.signpaint), deep: mat('#4a2a22', F.carved), pane: mat('#232322', F.signpaint), shade: mat('#1d1815', F.signpaint), ink: mat('#26231f', F.signpaint), stucco: mat('#8d8578', F.carved),
  timber: mat('#6d5b48', F.wood), sheet: mat('#94968f', F.iron), shedRoof: mat('#5d5f5d', F.carved),
  paving: mat('#8a8175', F.ground), rail: mat('#5a524b', F.iron), plank: mat('#8b7860', F.wood), common: mat('#925f50', F.brick),
});

// Levels, metres over the Polk Street walk.
const Y = { str2: 6.35, sill3: 10.95, spr3: 12.84, frieze: 14.4, eave: 15.42, midEave: 10.74, over: 0.52, impost: 3.7, water: 1.1 };
// Plan lines.
const E0 = 17.0, E1 = 32.31, EB = -20.24, W0 = -23.84, W1 = -32.31, WB = -14.6, MID = -0.9, BACK = -14.5;
const T = { e: -0.63, w: -6.99, n: 1.7, s: -4.66 };
const WING = { w: 17.1, in: 31.1, out: 32.37, jog: -34.28, s: -40.56 }, BAG = { w: 18.7, e: 31.15, s: -135.6 };
const MAIL = { e: -22.7, s: -56.8, eave: 6.4, ridge: 11.6 };
const SHED = { n: -15.1, w: -16.4, e: 3.2, side: 7.6, edge: 4.6, eave: 9.4, mon: 13.7, monEave: 15.5, ridge: 18.1, half: 3.3, mid: -6.6 };

const box = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]];
export const PARTS = [
  { ring: box(E0, EB, E1, 0), top: 26.1 },
  { ring: box(W0, BACK, E0, MID), top: 20 },
  { ring: box(T.w - 0.1, MID, T.e + 0.1, T.n + 0.1), top: 51.2 },
  { ring: [[-12.9, MID], [-11.7, MID], [-11.7, 0.3], [-12.9, 0.3]], top: 6.9 },
  { ring: box(W1, WB, W0, 0), top: 23.3 },
  { ring: [[WING.w, EB], [WING.w, WING.s], [WING.out, WING.s], [WING.out, WING.jog], [WING.in, WING.jog], [WING.in, EB]], top: 20 },
  { ring: box(BAG.w, BAG.s, BAG.e, WING.s), top: 10.2 },
  { ring: box(W1, MAIL.s, MAIL.e, WB), top: MAIL.ridge },
  { ring: box(W1 - 0.2, -195.1, W1 + 0.2, MAIL.s), top: 3.05 }, // the shed's street wall at its default length
];

/* ---------------------------------------------------------------- helpers */

/** Keep the part of a planar polygon between two heights. */
function between(poly, y0, y1) {
  let q = poly;
  for (const [edge, sign] of [[y0, 1], [y1, -1]]) {
    const out = [];
    q.forEach((a, i) => {
      const b = q[(i + 1) % q.length], da = (a[2] - edge) * sign, db = (b[2] - edge) * sign;
      if (da >= -1e-7) out.push(a);
      if ((da > 1e-7 && db < -1e-7) || (da < -1e-7 && db > 1e-7)) { const t = da / (da - db); out.push([0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * t)); }
    });
    q = out; if (q.length < 3) return null;
  }
  return q;
}
function sheetOf(kit, poly, m) { for (let i = 1; i < poly.length - 1; i++) kit.tri(poly[0], poly[i], poly[i + 1], m); }
/** A slate slope striped with courses of a paler slate. `poly` is counter-clockwise from outside. */
function slates(kit, poly, { first = 1.6, step = 2.6, tall = 0.85, from } = {}) {
  if (kit.light) return sheetOf(kit, poly, C.slate);
  const lo = Math.min(...poly.map((p) => p[2])), hi = Math.max(...poly.map((p) => p[2])), base = from ?? lo;
  const cuts = [lo - 1]; let y = base + first;
  while (y < hi) { cuts.push(y, y + tall); y += step; }
  cuts.push(hi + 1);
  for (let i = 0; i < cuts.length - 1; i++) { const q = between(poly, cuts[i], cuts[i + 1]); if (q) sheetOf(kit, q, i % 2 ? C.slateLt : C.slate); }
}
/** Terracotta ridge or hip: a roll with knobs at every joint. */
function crest(kit, a, b, { pitch = 0.5, r = 0.1, knob = 0.14, rise = 0.15, m = C.ridge } = {}) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), up = (p, h) => [p[0], p[1], p[2] + h];
  kit.bar(up(a, 0.03), up(b, 0.03), r, m, 4);
  kit.fine(() => {
    for (let i = 0, n = Math.max(1, Math.round(l / pitch)); i < n; i++) {
      const t = (i + 0.5) / n, e = a[0] + (b[0] - a[0]) * t, n0 = a[1] + (b[1] - a[1]) * t, y = a[2] + (b[2] - a[2]) * t + rise;
      kit.lathe(e, n0, [[0, y - 0.12], [knob, y + 0.02], [0, y + 0.14]], m, 5);
    }
  });
}
/** Ridge tiles standing as a low pierced fence (the long ridges). */
function ridgeTiles(kit, a, b, pitch = 0.56) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), at = (t, y) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + y];
  kit.bar(at(0, 0.04), at(1, 0.04), 0.13, C.ridge, 4);
  const side = [-(b[1] - a[1]) / l * 0.05, (b[0] - a[0]) / l * 0.05], off = (p, k) => [p[0] + side[0] * k, p[1] + side[1] * k, p[2]];
  for (const k of [1, -1]) { const q = [off(at(0, 0), k), off(at(1, 0), k), off(at(1, 0.36), k), off(at(0, 0.36), k)]; sheetOf(kit, k < 0 ? q : q.reverse(), C.ridge); }
  sheetOf(kit, [off(at(0, 0.36), 1), off(at(0, 0.36), -1), off(at(1, 0.36), -1), off(at(1, 0.36), 1)], C.ridge);
  kit.fine(() => { for (let i = 0, n = Math.round(l / pitch); i < n; i++) { const p = at((i + 0.5) / n, 0); kit.lathe(p[0], p[1], [[0.06, p[2] + 0.34], [0.15, p[2] + 0.48], [0, p[2] + 0.62]], C.ridge, 6); } });
}
/** The ball finial of every gable, hip and dormer. */
function finial(kit, e, n, y, k = 1) {
  kit.lathe(e, n, [[0.24, 0], [0.28, 0.18], [0.14, 0.32], [0.1, 0.5], [0.16, 0.56], [0.24, 0.68], [0.25, 0.84], [0.15, 0.96], [0.1, 1.0], [0, 1.1]].map(([r, h]) => [r * k * 0.87, y + h * k]), C.terra, kit.light ? 5 : 9);
}
/** A row of pearls: four-sided studs standing `d` proud of depth z. */
function studs(kit, W, s0, s1, y, r, pitch, z, m, d = r * 0.9) {
  kit.fine(() => {
    for (let n = Math.max(1, Math.round((s1 - s0) / pitch)), i = 0; i < n; i++) {
      const s = s0 + (i + 0.5) * (s1 - s0) / n, q = [[s - r, y - r], [s + r, y - r], [s + r, y + r], [s - r, y + r]];
      q.forEach((a, j) => { const b = q[(j + 1) % 4]; W.poly([[a[0], a[1], z], [b[0], b[1], z], [s, y, z + d]], m); });
    }
  });
}
/** A row of sunk squares, each with its raised boss. */
function sunk(kit, W, s0, s1, y, size, pitch, z) {
  kit.fine(() => {
    for (let n = Math.max(1, Math.round((s1 - s0) / pitch)), i = 0; i < n; i++) {
      const s = s0 + (i + 0.5) * (s1 - s0) / n, h = size / 2, b = size * 0.28;
      W.rect(s - h, s + h, y - h, y + h, z, C.deep); W.rect(s - b, s + b, y - b * 1.1, y + b * 0.9, z + 0.02, C.terra);
    }
  });
}
/** Beaded string course with a sloped weathering; `y` is its top. */
function beaded(kit, W, s0, s1, y, { h = 0.42, out = 0.17, pitch = 0.2 } = {}) {
  W.moulding(s0, s1, [[y - h, 0], [y - h + 0.04, out * 0.4], [y - h * 0.62, out * 0.45], [y - h * 0.58, out * 0.5], [y - h * 0.3, out * 0.5], [y - h * 0.26, out], [y - h * 0.1, out], [y, 0]], C.terra);
  studs(kit, W, s0, s1, y - h * 0.46, h * 0.13, pitch, out * 0.5, C.terra, h * 0.14);
}
/** Darker courses in the brickwork, broken by the openings. */
function bands(kit, W, s0, s1, ys, ops = [], z = 0.02, tall = 0.12) {
  for (const y of ys) {
    const gaps = ops.filter((o) => y + tall > o.y && y < o.y + o.h).map((o) => [o.s - o.w / 2 - (o.trim ?? 0.02), o.s + o.w / 2 + (o.trim ?? 0.02)]).sort((a, b) => a[0] - b[0]);
    let s = s0;
    for (const [a, b] of [...gaps, [s1, s1]]) { if (a - s > 0.03) W.rect(s, Math.min(a, s1), y, y + tall, z, C.band); s = Math.max(s, b); }
  }
}
const courses = (y0, y1) => { const out = []; for (let y = 0.23; y < y1 - 0.15; y += 0.66) if (y > y0 + 0.05) out.push(y); return out; };
/** Rock-faced ashlar: blocks of uneven projection, kept clear of `clear(s0, s1, y0, y1)` spans. */
function rock(kit, W, s0, s1, y0, y1, z, clear = () => [], tall = 0.41, long = 0.85, bold = 1) {
  const rows = Math.max(1, Math.round((y1 - y0) / tall)), h = (y1 - y0) / rows;
  kit.fine(() => {
    for (let r = 0; r < rows; r++) {
      const a = y0 + r * h, gaps = clear(a, a + h).sort((p, q) => p[0] - q[0]); let s = s0;
      for (const [g0, g1] of [...gaps, [s1, s1]]) {
        const end = Math.min(g0, s1);
        if (end - s > 0.08) {
          const rnd = (q) => Math.abs(Math.sin(q * 127.1 + r * 311.7 + s * 17.3) * 4375.5) % 1, n = Math.max(1, Math.round((end - s) / long));
          const cut = Array.from({ length: n + 1 }, (_, i) => s + (end - s) * (i + (i && i < n ? (rnd(i) - 0.5) * 0.62 : 0)) / n);
          for (let i = 0; i < n; i++) {
            const k = rnd(i + 0.37), p = cut[i], q = cut[i + 1];
            const m = [C.granite, C.graniteLt, C.graniteDk, C.granite][Math.floor(k * 3.99)], zz = z + (0.045 + 0.06 * k) * bold, c = 0.03, ch = 0.075;
            const P0 = [p + 0.01, a + 0.01], P1 = [q - 0.01, a + h - 0.01];
            // a pitched face: chamfered back to the joint on all four sides
            const o = [[P0[0], P0[1]], [P1[0], P0[1]], [P1[0], P1[1]], [P0[0], P1[1]]], f = [[P0[0] + c, P0[1] + ch * (0.5 + k)], [P1[0] - c, P0[1] + ch * (1.3 - k)], [P1[0] - c, P1[1] - ch * 0.5], [P0[0] + c, P1[1] - ch * 0.5]];
            const d = f.map((_, j) => zz + 0.06 * bold * (rnd(i + j * 0.21 + 0.1) - 0.5));
            W.poly(f.map(([x, y], j) => [x, y, d[j]]), m);
            o.forEach((u, j) => { const v = (j + 1) % 4; W.poly([[...u, z + 0.005], [...o[v], z + 0.005], [...f[v], d[v]], [...f[j], d[j]]], m); });
          }
        }
        s = Math.max(s, g1);
      }
    }
  });
}
/** Wedge stones round an arch struck from (s, y). */
function voussoirs(kit, W, s, y, r0, r1, z, m, { n = 11, from = 0, to = 180, rough = false } = {}) {
  if (kit.light && !from && to === 180) return W.hood({ s, w: 2 * r0, y: y - 1, h: 1 + r0, head: 'round' }, { m, w: r1 - r0, out: z + 0.06 });
  const c = kit.light ? 8 : n;
  for (let i = 0; i < c; i++) {
    const a0 = (from + (to - from) * i / c) * Math.PI / 180, a1 = (from + (to - from) * (i + 1) / c) * Math.PI / 180, zz = z + (kit.light ? 0.06 : 0.05 + 0.05 * (i % 2));
    const p = (r, a) => [s + r * Math.cos(a), y + r * Math.sin(a)], q = [p(r0, a0), p(r1, a0), p(r1, a1), p(r0, a1)];
    W.poly(q.map((v, j) => [...v, zz + (rough ? 0.05 * (Math.abs(Math.sin(i * 5.1 + j * 2.3)) - 0.4) : 0)]), rough ? i % 3 ? C.granite : C.graniteDk : m);
    for (const [k, l] of [[0, 1], [1, 2], [2, 3], [3, 0]]) W.poly([[...q[k], z - 0.02], [...q[l], z - 0.02], [...q[l], zz], [...q[k], zz]], m);
  }
}
/** A small colonnette, drawn simply: these stand forty metres up. */
function shaft(kit, W, s, y0, y1, r, z) {
  const [e, n] = W.point(s, 0, z); kit.lathe(e, n, [[r * 1.4, y0], [r * 1.3, y0 + r], [r, y0 + r * 1.4], [r * 0.9, y1 - r * 2], [r * 1.5, y1 - r * 0.4], [r * 1.5, y1]], C.terra, 5);
}
/** The moulded and pearled label over a round head: r is its inner radius, legs fall to the impost. */
function label(kit, W, s, spring, r, wide, { out = 0.09, legs = 0, pearls = 0, m = C.terra } = {}) {
  if (kit.light) { // the face and its outer edge only
    const p = (q, i) => [s + q * Math.cos(Math.PI * i / 6), spring + q * Math.sin(Math.PI * i / 6)], R = r + wide;
    for (let i = 0; i < 6; i++) { W.poly([[...p(r, i), out], [...p(R, i), out], [...p(R, i + 1), out], [...p(r, i + 1), out]], m); W.poly([[...p(R, i), 0], [...p(R, i + 1), 0], [...p(R, i + 1), out], [...p(R, i), out]], m); }
    if (legs) for (const k of [-1, 1]) W.rect(Math.min(s + k * r, s + k * R), Math.max(s + k * r, s + k * R), spring - legs, spring, out, m);
    return;
  }
  W.hood({ s, w: 2 * r, y: spring - 1, h: 1 + r, head: 'round', steps: 14 }, { m, w: wide, out, legs });
  if (pearls) kit.fine(() => {
    for (let i = 0; i < pearls; i++) {
      const a = Math.PI * (i + 0.5) / pearls, q = r + wide * 0.36, x = s + q * Math.cos(a), y = spring + q * Math.sin(a), d = wide * 0.27;
      const c = [[x - d, y - d], [x + d, y - d], [x + d, y + d], [x - d, y + d]];
      c.forEach((p, j) => { const b = c[(j + 1) % 4]; W.poly([[...p, out], [...b, out], [x, y, out + d]], C.terraDk); });
    }
  });
}
const sash = { frame: C.frame, lights: [1] };

/** Square-headed second-floor window with its pearled lintel and sloping brick sill. */
const flatWin = (s, w = 1.0, top = 9.03) => ({ s, w, y: 6.5, h: top - 6.5, reveal: 0.22, jamb: C.jamb, sash, trim: 0.06, second: true });
function dressSecond(kit, W, ops) {
  for (const o of ops.filter((p) => p.second)) {
    const l = o.s - o.w / 2, r = o.s + o.w / 2, top = o.y + o.h;
    W.box(l - 0.06, r + 0.06, top, top + 0.17, 0, 0.1, C.terra);
    studs(kit, W, l - 0.06, r + 0.06, top + 0.07, 0.05, 0.19, 0.1, C.terraDk, 0.05);
    W.poly([[l, o.y, 0.03], [r, o.y, 0.03], [r, o.y + 0.2, -0.22], [l, o.y + 0.2, -0.22]], C.smooth);
    W.rect(l, r, o.y - 0.12, o.y, 0.03, C.smooth);
  }
}
/** Ground-floor round-headed window of the middle range and wings. */
const roundWin = (s, w = 1.18) => ({ s, w, y: 1.15, h: 2.55 + w / 2, head: 'round', reveal: 0.25, jamb: C.jamb, sash: { frame: C.frame, lights: [1] }, trim: 0.05, ground: true });
function dressGround(kit, W, s0, s1, ops, { water = true, doors = [] } = {}) {
  const g = ops.filter((o) => o.ground).sort((a, b) => a.s - b.s);
  // rosette band at the impost, between openings
  let s = s0;
  for (const o of [...g, { s: s1, w: 0 }]) {
    const a = o.s - o.w / 2;
    if (a - s > 0.06) { W.moulding(s, a, [[3.33, 0], [3.33, 0.07], [3.63, 0.07], [3.63, 0.12], [3.72, 0.12], [3.72, 0]], C.terra, { caps: false }); studs(kit, W, s, a, 3.48, 0.1, 0.27, 0.07, C.terraDk, 0.06); }
    s = o.s + o.w / 2;
  }
  for (const o of g) label(kit, W, o.s, 3.7, o.w / 2 + 0.33, 0.2, { pearls: 12 });
  if (water) {
    // moulded granite water table, smooth course, rock-faced foot; broken where a door comes down
    let p = s0;
    for (const d of [...doors, [s1, s1]]) {
      if (d[0] - p > 0.05) {
        W.moulding(p, d[0], [[0.5, 0.06], [0.9, 0.06], [0.93, 0.13], [1.06, 0.13], [1.14, 0]], C.granite);
        W.box(p, d[0], 0, 0.5, 0, 0.1, C.granite); rock(kit, W, p, d[0], 0, 0.5, 0.1, undefined, 0.5);
      }
      p = d[1];
    }
  }
}
/** A wall with its openings. On phones, and for `plain` ones, one sheet stands for sash and glass. */
function skin(kit, W, region, m, ops, opt) {
  const flat = (o) => kit.light || o.plain;
  W.skin(region, m, ops.map((o) => (flat(o) ? { ...o, sash: { type: 'none' }, sill: kit.light ? null : o.sill } : o)), opt);
  for (const o of ops) {
    const { type = 'sash', frame = C.frame, solid = 0.42 } = o.sash ?? {}, z = (opt?.z ?? 0) - (o.reveal ?? 0.22);
    if (!flat(o) || type === 'none') continue;
    W.face(outline({ ...o, steps: 6 }), z, type === 'sash' || type === 'plate' ? K.glass : type === 'door' ? C.pane : frame);
    if (type === 'door') W.rect(o.s - o.w / 2, o.s + o.w / 2, o.y, o.y + o.h * solid, z + 0.03, frame);
  }
}
/** Brick skin in which openings stand, with its darker courses. */
function brickwork(kit, W, s0, s1, y0, y1, ops, { m = C.brick, stripe = [6.5, y1] } = {}) {
  skin(kit, W, { s0, s1, y0, y1 }, m, ops);
  if (stripe && !kit.light) bands(kit, W, s0, s1, courses(Math.max(y0, stripe[0]), stripe[1]), ops);
}
/** The third floor of a pavilion: arcaded lights, string, corbel table under the sills, cornice. */
const arcadeWin = (s, w = 0.9) => ({ s, w, y: 11.24, h: 2.26, head: 'round', reveal: 0.22, jamb: C.jamb, sash, trim: 0.3, third: true });
function dressThird(kit, W, s0, s1, ops) {
  const g = ops.filter((o) => o.third).sort((a, b) => a.s - b.s);
  let s = s0;
  for (const o of [...g, { s: s1, w: 0 }]) { const a = o.s - o.w / 2; if (a - s > 0.05) beaded(kit, W, s, a, Y.spr3, { h: 0.33, out: 0.12 }); s = o.s + o.w / 2; }
  for (const o of g) {
    label(kit, W, o.s, 13.05, 0.79, 0.19, { legs: 0.2, pearls: 15 });
    const l = o.s - o.w / 2, r = o.s + o.w / 2;
    W.poly([[l, o.y, -0.22], [l, 10.97, 0.02], [r, 10.97, 0.02], [r, o.y, -0.22]].reverse(), C.smooth);
  }
}
function pavilionTrim(kit, W, s0, s1) {
  W.moulding(s0, s1, [[10.68, 0], [10.72, 0.08], [10.8, 0.1], [10.83, 0.2], [10.92, 0.2], [11.0, 0]], C.terra);
  // corbel table: a shallow ledge on square corbels, notched between them
  W.moulding(s0, s1, [[10.34, 0], [10.36, 0.1], [10.5, 0.14], [10.56, 0]], C.smooth);
  const n = Math.max(2, Math.round((s1 - s0) / 0.66));
  if (!kit.light) for (let i = 0; i < n; i++) { const c = s0 + (i + 0.5) * (s1 - s0) / n; W.moulding(c - 0.17, c + 0.17, [[10.1, 0.02], [10.14, 0.12], [10.3, 0.15], [10.33, 0.22], [10.5, 0.22], [10.52, 0.02]], C.terra); }
  W.moulding(s0, s1, [[14.17, 0], [14.2, 0.08], [14.32, 0.08], [14.35, 0.13], [14.42, 0.13], [14.45, 0]], C.terra);
  studs(kit, W, s0, s1, 14.26, 0.055, 0.21, 0.08, C.terraDk, 0.05);
  // cornice: two rolls, a carved hollow with bosses, then the gutter
  W.moulding(s0, s1, [[14.72, 0], [14.76, 0.12], [14.84, 0.16], [14.88, 0.2], [15.0, 0.28], [15.14, 0.36], [15.2, 0.42]], C.terra);
  kit.fine(() => { for (let k = Math.round((s1 - s0) / 0.34), i = 0; i < k; i++) { const c = s0 + (i + 0.5) * (s1 - s0) / k; W.moulding(c - 0.1, c + 0.1, [[14.84, 0.2], [14.9, 0.34], [15.05, 0.47], [15.18, 0.42]], i % 2 ? C.terra : C.smooth); } });
  W.moulding(s0, s1, [[15.2, 0.42], [15.25, 0.44], [15.3, 0.5], [15.42, 0.53], [15.42, 0.46], [15.38, 0.42]], C.gutter);
}
/** Cornice of the two-storey ranges. */
function rangeCornice(kit, W, s0, s1) {
  W.moulding(s0, s1, [[10.1, 0], [10.12, 0.07], [10.22, 0.07], [10.25, 0.12], [10.3, 0.12], [10.33, 0.1], [10.38, 0.2], [10.5, 0.34], [10.56, 0.38]], C.terra);
  studs(kit, W, s0, s1, 10.17, 0.05, 0.21, 0.07, C.terraDk, 0.05);
  studs(kit, W, s0, s1, 10.42, 0.08, 0.27, 0.22, C.terraDk, 0.1);
  W.moulding(s0, s1, [[10.56, 0.38], [10.58, 0.46], [10.76, 0.52], [10.76, 0.42], [10.7, 0.38]], C.gutter);
}
const str2 = (kit, W, s0, s1) => beaded(kit, W, s0, s1, Y.str2, { h: 0.43, out: 0.2, pitch: 0.22 });

/** Gabled brick dormer: local frame faces -n, its front on n = 0, its base at y = 0. `run` is how far back the ridge goes. */
function dormer(kit, e, n, deg, y, run) {
  kit.at(e, n, deg, () => {
    const W = kit.wall([[-2, 0], [2, 0]]), c = 2;
    const win = { s: c, w: 1.0, y: 0.2, h: 1.76, head: 'round', reveal: 0.25, jamb: C.jamb, sash };
    const ring = [[c - 1.33, 0], [c + 1.33, 0], [c + 1.33, 1.1], [c + 1.72, 1.24], [c, 3.84], [c - 1.72, 1.24], [c - 1.33, 1.1]];
    skin(kit, W, { ring }, C.brick, [win]);
    W.box(c - 1.36, c + 1.36, 0, 0.3, 0, 0.04, C.brick);
    // impost band with its carved ends, flanking colonnettes, label, and the carved gable panel
    for (const k of [-1, 1]) {
      const a = c + k * 0.55, b = c + k * 1.78; W.box(Math.min(a, b), Math.max(a, b), 1.06, 1.24, 0, 0.13, C.terra);
      const p = c + k * 1.28, q = c + k * 1.76; W.moulding(Math.min(p, q), Math.max(p, q), [[0.72, 0.02], [0.86, 0.1], [1.06, 0.16], [1.06, 0]], C.terraDk);
      kit.fine(() => W.column(c + k * 0.64, 0.36, 1.08, 0.08, C.terra, { z: 0.05, segs: 6 }));
    }
    label(kit, W, c, 1.46, 0.62, 0.36, { out: 0.06, pearls: 13 });
    W.box(c - 0.86, c + 0.86, 2.42, 2.52, 0, 0.09, C.terra);
    W.poly([[c - 0.78, 2.53, 0.03], [c + 0.78, 2.53, 0.03], [c, 3.68, 0.03]], C.terraDk);
    kit.fine(() => { for (const [x, yy] of [[-0.45, 2.66], [-0.15, 2.66], [0.15, 2.66], [0.45, 2.66], [-0.25, 2.95], [0.05, 2.95], [0.25, 2.95], [-0.08, 3.25], [0.08, 3.25]]) studs(kit, W, c + x - 0.1, c + x + 0.1, yy, 0.1, 0.2, 0.03, C.terra, 0.08); });
    // cheeks, roof, verges
    for (const k of [-1, 1]) {
      const x = k * 1.33; const q = [[x, 0, 0], [x, run, 0], [x, run, 1.2], [x, 0, 1.2]]; sheetOf(kit, k > 0 ? q : q.reverse(), C.brick);
      const f = [[k * 1.86, -0.12, 1.12], [k * 1.86, run, 1.12], [0, run, 3.93], [0, -0.12, 3.93]]; sheetOf(kit, k > 0 ? f : f.reverse(), C.slate);
      kit.bar([k * 1.84, -0.06, 1.16], [0, -0.06, 3.95], 0.09, C.terra, 4);
      kit.fine(() => { for (let i = 0; i < 7; i++) { const t = (i + 0.7) / 7.6; kit.lathe(k * 1.84 * (1 - t) + k * 0.06, -0.06, [[0.03, 1.2 + 2.75 * t], [0.09, 1.3 + 2.75 * t], [0, 1.42 + 2.75 * t]], C.ridge, 5); } });
    }
    crest(kit, [0, 0, 3.93], [0, run, 3.93], { r: 0.07, knob: 0.09 });
    kit.box(0, -0.02, 0.42, 0.4, 3.72, 4.05, C.terra);
    finial(kit, 0, -0.02, 4.02, 0.78);
  }, y);
}
/** A low louvred roof ventilator on a slope that rises `k` per metre; the frame faces -n. */
function ventilator(kit, e, n, deg, y, k, w = 1.55, tall = 0.62) {
  kit.at(e, n, deg, () => {
    // the louvred front leans out under its hood, so the cheeks show as a wedge
    const h = w / 2, r = h + 0.13, d = -0.26, back = (tall + 0.05) / k;
    for (const s of [-1, 1]) { const q = [[s * h, 0, 0], [s * h, back, tall + 0.03], [s * r, d, tall]]; sheetOf(kit, s > 0 ? q : q.slice().reverse(), C.stucco); }
    kit.quad([-h, 0, 0], [h, 0, 0], [h, d, tall], [-h, d, tall], C.shade);
    kit.fine(() => { for (let i = 1; i < 5; i++) { const t = i / 5, v = d * t; kit.quad([-h + 0.08, v - 0.05, tall * t - 0.02], [h - 0.08, v - 0.05, tall * t - 0.02], [h - 0.08, v, tall * t + 0.02], [-h + 0.08, v, tall * t + 0.02], C.stucco); } });
    kit.bar([-h, -0.01, 0.03], [h, -0.01, 0.03], 0.05, C.stucco, 4);
    kit.quad([-r, d - 0.06, tall], [r, d - 0.06, tall], [r, back + 0.1, tall + 0.12], [-r, back + 0.1, tall + 0.12], C.slateLt);
    kit.quad([-r, d - 0.06, tall - 0.07], [r, d - 0.06, tall - 0.07], [r, d - 0.06, tall], [-r, d - 0.06, tall], C.stucco);
  }, y);
}
function downpipe(kit, W, s, y0, y1, z = 0.2) {
  const a = W.point(s, 0, z); kit.box(a[0], a[1], 0.14, 0.14, y0, y1, C.pipe);
  kit.box(a[0], a[1], 0.24, 0.24, y1 - 0.35, y1, C.pipe);
  kit.fine(() => { for (let y = y0 + 1; y < y1 - 1; y += 2.1) W.box(s - 0.13, s + 0.13, y, y + 0.07, 0, z + 0.09, C.pipe); });
}
/** Four slopes over a rectangle with a ridge running north, hips crested. */
function hipRoof(kit, [u0, v0, u1, v1], ridgeU, rN, rS, y0, y1) {
  const a = [u0, v0, y0], b = [u1, v0, y0], c = [u1, v1, y0], d = [u0, v1, y0], n = [ridgeU, rN, y1], s = [ridgeU, rS, y1];
  slates(kit, [b, c, n, s]); slates(kit, [c, d, n]); slates(kit, [d, a, s, n]); slates(kit, [a, b, s]);
  for (const [p, q] of [[c, n], [d, n], [a, s], [b, s]]) crest(kit, p, q, { pitch: 0.46 });
  ridgeTiles(kit, s, n);
  finial(kit, ridgeU, rN, y1 + 0.1); finial(kit, ridgeU, rS, y1 + 0.1);
}

/* ---------------------------------------------------------------- the pavilions */

/** One of the great ground-floor arches: granite voussoirs, brick label, door and fan inside. */
function greatArch(kit, W, s, deep = 0.6) {
  const o = { s, w: 2.42, y: 0.28, h: 3.99, head: 'round', steps: 12, reveal: deep, jamb: C.graniteDk, sash: { type: 'none' } };
  W.opening(o, C.granite, 0.06);
  voussoirs(kit, W, s, 3.06, 1.21, 1.8, 0.02, C.granite, { n: 11, rough: true });
  for (const k of [-1, 1]) { const a = s + k * 1.21, b = s + k * 1.8; W.box(Math.min(a, b), Math.max(a, b), 2.62, 3.08, 0, 0.1, C.granite); }
  label(kit, W, s, 3.06, 1.8, 0.25, { out: 0.14, legs: 0.44, m: C.smooth });
  // carved impost stones
  kit.fine(() => { for (const k of [-1, 1]) { const a = s + k * 1.2, b = s + k * 1.72; W.moulding(Math.min(a, b), Math.max(a, b), [[2.18, 0.1], [2.28, 0.2], [2.45, 0.22], [2.58, 0.3], [2.66, 0.26], [2.66, 0.02]], C.graniteDk); } });
  W.box(s - 1.21, s + 1.21, 0, 0.14, -deep, 0.3, C.graniteLt); W.box(s - 1.21, s + 1.21, 0.14, 0.28, -deep, 0.02, C.graniteLt);
  // oak front set back: pilasters, transom with its light, pair of glazed doors, lunette
  const z = 0.04 - deep, l = s - 1.21, r = s + 1.21;
  W.face(outline({ ...o, steps: kit.light ? 6 : 12 }), z, C.door);
  W.box(l, r, 2.95, 3.14, z, z + 0.16, C.door);
  const light = (a, b, y0, y1) => W.rect(a, b, y0, y1, z + 0.02, C.pane);
  light(l + 0.34, r - 0.34, 2.5, 2.9);
  const fan = outline({ s, w: 1.9, y: 3.2, h: 0.9, head: 'round', rise: 0.88, steps: 8 }); W.face(fan, z + 0.02, C.pane);
  for (const k of [-1, 1]) { const a = s + k * 0.42; light(a - 0.28, a + 0.28, 1.15, 2.36); W.box(a - 0.38, a + 0.38, 0.42, 1.1, z, z + 0.05, C.door); W.box(s + k * 1.0 - 0.1, s + k * 1.0 + 0.1, 0.28, 2.95, z, z + 0.14, C.door); }
  W.box(s - 0.04, s + 0.04, 0.28, 2.42, z, z + 0.07, C.door);
  kit.fine(() => { for (const a of [-0.45, 0, 0.45]) W.box(s + a - 0.03, s + a + 0.03, 2.5, 3.9, z, z + 0.05, C.door); W.box(l + 0.2, r - 0.2, 2.42, 2.5, z, z + 0.09, C.door); });
}

function eastPavilion(kit) {
  const W = kit.wall([[E1, EB], [E1, 0], [E0, 0], [E0, EB]], { closed: true });
  const e = (v) => v - EB, n = (u) => -EB + (E1 - u), eEnd = -EB, nEnd = n(E0), L = W.length;
  const archesE = [-3.65, -7.47, -11.33, -16.82].map(e), archesN = [28.6, 24.66, 20.72].map(n);
  const face = (s0, s1, list, ops) => {
    const arches = list.slice().sort((a, b) => a - b);
    const hole = arches.map((s) => outline({ s, w: 2.42, y: 2.655, h: 1.615, head: 'round', steps: kit.light ? 6 : 12 }));
    W.face([[s0, 2.65], [s1, 2.65], [s1, 6.0], [s0, 6.0]], 0, C.brick, hole);
    // granite ground storey
    let s = s0;
    for (const a of [...arches, s1 + 1.21]) { const b = Math.min(s1, a - 1.21); if (b - s > 0.01) { W.rect(s, b, 0, 2.65, 0.06, kit.light ? C.ashlar : C.granite); W.poly([[s, 2.65, 0.06], [b, 2.65, 0.06], [b, 2.65, 0], [s, 2.65, 0]], C.graniteLt); rock(kit, W, s, b, 0.5, 2.65, 0.06); W.box(s, b, 0, 0.5, 0.06, 0.16, C.graniteDk); rock(kit, W, s, b, 0, 0.48, 0.16, undefined, 0.5); } s = a + 1.21; }
    arches.forEach((a) => greatArch(kit, W, a, s0 ? 0.6 : 0.36));
    brickwork(kit, W, s0, s1, 6.0, 14.75, ops, { stripe: [6.3, 14.1] });
    dressSecond(kit, W, ops); dressThird(kit, W, s0, s1, ops);
  };
  const opsE = [...[-2.8, -4.25, -6.7, -8.13, -10.56, -11.97, -15.25, -16.6, -17.95].map((v) => flatWin(e(v))), ...[-2.72, -4.67, -6.65, -8.57, -10.46, -12.42, -15.84, -17.74].map((v) => arcadeWin(e(v)))];
  const opsN = [...[29.3, 27.85, 25.37, 23.92, 21.48, 20.04].map((u) => flatWin(n(u))), ...[-4.85, -2.91, -0.97, 0.97, 2.91, 4.85].map((d) => arcadeWin(n(24.62 - d)))];
  face(0, eEnd, archesE, opsE); face(eEnd, nEnd, archesN, opsN);
  // the sides over the middle range and the back: plain brick, a few lights to the south-west yard
  brickwork(kit, W, nEnd, nEnd - BACK, 9.5, 14.75, [], { stripe: [9.9, 14.1] });
  const sw = [1.6, 3.9].map((d) => arcadeWin(nEnd - BACK + d)); brickwork(kit, W, nEnd - BACK, L, 0, 14.75, sw, { stripe: [9.9, 14.1] });
  str2(kit, W, 0, nEnd); pavilionTrim(kit, W, 0, L);
  downpipe(kit, W, e(-14.15), 0, 14.65);
  hipRoof(kit, [E0 - Y.over, EB - Y.over, E1 + Y.over, Y.over], 24.66, -7.3, -12.7, Y.eave, 26.1);
  const slope = (26.1 - Y.eave) / (E1 + Y.over - 24.66);
  dormer(kit, 24.66, 0.22, 180, 15.62, 3.1); // north
  for (const v of [-4.9, -12.25]) dormer(kit, E1 + 0.22, v, 90, 15.62, 3.15);
  ventilator(kit, 29.35, -9.9, 90, Y.eave + slope * (E1 + Y.over - 29.35), slope, 1.7);
  return W;
}

function westPavilion(kit) {
  const W = kit.wall([[W0, WB], [W0, 0], [W1, 0], [W1, WB]], { closed: true });
  const n = (u) => -WB + (W0 - u), w = (v) => -WB + (W0 - W1) - v, s1 = -WB, s2 = n(W1), s3 = w(WB), L = W.length;
  brickwork(kit, W, 0, s1, 0, 14.75, [], { stripe: [6.3, 14.1] });
  const opsN = [roundWin(n(-27.1)), roundWin(n(-29.3)), flatWin(n(-25.8), 0.47, 8.4), flatWin(n(-26.72), 0.47, 8.4), flatWin(n(-28.8), 0.95), flatWin(n(-30.2), 0.95), ...[-25.9, -28.35, -30.75].map((u) => arcadeWin(n(u), 0.86))];
  // the street side follows the 1893 bird's-eye: five arched lights, two triplets, three arcaded lights
  const opsW = [...[-2.2, -4.0, -7.3, -10.6, -12.4].map((v) => roundWin(w(v))), ...[-2.0, -3.4, -4.8, -9.8, -11.2, -12.6].map((v) => flatWin(w(v), 0.95)), ...[-3.4, -7.3, -11.2].map((v) => arcadeWin(w(v)))];
  brickwork(kit, W, s1, s2, 0, 14.75, opsN, { stripe: [6.3, 14.1] }); brickwork(kit, W, s2, s3, 0, 14.75, opsW, { stripe: [6.3, 14.1] });
  brickwork(kit, W, s3, L, 0, 14.75, [], { stripe: [9, 14.1] });
  for (const [a, b, o] of [[s1, s2, opsN], [s2, s3, opsW]]) { dressSecond(kit, W, o); dressThird(kit, W, a, b, o); dressGround(kit, W, a, b, o); }
  dressThird(kit, W, 0, s1, []); dressGround(kit, W, s1 + MID, s1, []);
  str2(kit, W, s1 + MID, s3); pavilionTrim(kit, W, 0, L);
  downpipe(kit, W, s1 - 2.5, 10.9, 14.6);
  hipRoof(kit, [W1 - Y.over, WB - Y.over, W0 + Y.over, Y.over], -28.08, -4.4, -10.4, Y.eave, 23.2);
  const slope = (23.2 - Y.eave) / (Y.over + 4.4); ventilator(kit, -28.0, -0.75, 180, Y.eave + slope * (Y.over + 0.75), slope, 1.5);
  // chimney standing in the angle of the middle roof
  const oct = (r) => Array.from({ length: 8 }, (_, i) => [-22.95 + r * Math.cos(Math.PI * (i + 0.5) / 4), -4.35 + r * Math.sin(Math.PI * (i + 0.5) / 4)]);
  const ch = (r, y0, y1, m = C.brick) => kit.prism(oct(r), y0, y1, m);
  ch(0.47, 14.5, 17.6); ch(0.52, 17.6, 17.75, C.terra); ch(0.43, 17.75, 20.15); ch(0.5, 20.15, 20.3, C.terra); ch(0.57, 20.3, 20.5, C.terra); ch(0.48, 20.5, 21.0);
  kit.slope(oct(0.58), 21.0, 21.14, 0.04, C.terra); kit.slope(oct(0.54), 21.14, 21.4, 0.14, C.terra, { top: K.dark });
  kit.fine(() => { for (let i = 0; i < 8; i++) { const a = Math.PI * i / 4; kit.box(-22.95 + 0.4 * Math.cos(a), -4.35 + 0.4 * Math.sin(a), 0.03, 0.13, 17.95, 19.95, C.band, { deg: i * 45 }); } });
}

/* ---------------------------------------------------------------- the middle range */

function middle(kit) {
  const east = kit.wall([[E0, MID], [T.e, MID]]), west = kit.wall([[T.w, MID], [W0, MID]]);
  const a = (u) => E0 - u, b = (u) => T.w - u;
  const opsE = [...[15.68, 14.25, 11.2, 9.77, 6.74, 5.3, 2.27, 0.83].map((u) => flatWin(a(u))), ...[15.85, 14.1, 11.36, 9.6, 7.0, 5.24, 2.55, 0.79].map((u) => roundWin(a(u), 1.16))];
  const opsW = [...[-13.53, -16.73, -18.12, -21.3].map((u) => flatWin(b(u))), ...[-16.58, -18.33, -21.35].map((u) => roundWin(b(u), 1.18))];
  for (const [W, ops] of [[east, opsE], [west, opsW]]) {
    brickwork(kit, W, 0, W.length, 0, 10.4, ops, { stripe: [6.3, 9.9] });
    dressSecond(kit, W, ops); str2(kit, W, 0, W.length); rangeCornice(kit, W, 0, W.length);
  }
  dressGround(kit, east, 0, east.length, opsE); dressGround(kit, west, b(-12.9), west.length, opsW);
  downpipe(kit, east, a(8.3), 0, 10.3); downpipe(kit, east, east.length - 0.2, 0, 10.3); downpipe(kit, west, b(-12.05), 6.9, 10.3); downpipe(kit, west, b(-22.95), 0, 10.3);
  // south wall, towards the trains (reconstructed)
  const S = kit.wall([[W0, BACK], [E0, BACK]]), sops = [];
  for (let u = -20.5; u < 16; u += 4.55) sops.push({ ...roundWin(u - W0, 1.5), y: 0.02, h: 4.2, sash: { type: 'door', frame: C.door, lights: [1, 1], solid: 0.35 } }, flatWin(u - W0 - 0.72), flatWin(u - W0 + 0.72));
  brickwork(kit, S, 0, S.length, 0, 10.4, sops, { stripe: [6.9, 9.9] }); dressSecond(kit, S, sops); rangeCornice(kit, S, 0, S.length);
  // roof
  const e0 = -26.2, e1 = 20.1, f = MID + 0.5, g = BACK - 0.5, r = (f + g) / 2, y = Y.midEave - 0.02, top = 20;
  slates(kit, [[e1, f, y], [e0, f, y], [e0, r, top], [e1, r, top]], { first: 1.9, step: 3.5, tall: 1.05 });
  slates(kit, [[e0, g, y], [e1, g, y], [e1, r, top], [e0, r, top]], { first: 1.9, step: 3.5, tall: 1.05 });
  ridgeTiles(kit, [e0, r, top], [e1, r, top]);
  const k = (top - y) / (f - r);
  for (const u of [12.75, 4.1, -11.3, -19.05]) dormer(kit, u, MID + 0.28, 180, 10.95, 2.95);
  ventilator(kit, 8.55, -4.6, 180, y + k * (f + 4.6), k, 1.5); ventilator(kit, -15.5, -4.6, 180, y + k * (f + 4.6), k, 1.5);
  for (const u of [4.2, -14.4]) { kit.box(u, r, 1.3, 0.8, top - 0.3, top + 0.5, C.stucco); kit.slope(box(u - 0.72, r - 0.47, u + 0.72, r + 0.47), top + 0.5, top + 0.72, 0.3, C.stucco, { top: C.stucco }); }
}

/** Rock-faced porch in the angle west of the tower. */
function porch(kit) {
  const P = kit.wall([[T.w + 0.3, 0.3], [-12.9, 0.3], [-12.9, MID]]), s = (u) => T.w + 0.3 - u, c = s(-10.54), end = s(-12.9), L = P.length;
  const arch = { s: c, w: 2.6, y: 0.1, h: 4.54, head: 'round', reveal: 0.55, jamb: C.granite, sash: { type: 'none' } };
  skin(kit, P, { s0: 0, s1: L, y0: 0, y1: 6.55 }, kit.light ? C.ashlar : C.granite, [arch]);
  const spring = 3.34;
  rock(kit, P, 0, end, 0.5, 5.9, 0, (y0, y1) => { const y = (y0 + y1) / 2, r = 1.82, half = y < spring ? 1.31 : y < spring + r ? Math.sqrt(r * r - (y - spring) ** 2) : 0; return half ? [[c - half, c + half]] : []; });
  rock(kit, P, end, L, 0.5, 5.9, 0); rock(kit, P, 0, c - 1.3, 0, 0.5, 0.06, undefined, 0.5); rock(kit, P, c + 1.3, L, 0, 0.5, 0.06, undefined, 0.5);
  voussoirs(kit, P, c, spring, 1.3, 1.8, 0.02, C.granite, { n: 13, rough: true });
  label(kit, P, c, spring, 1.3, 0.06, { out: 0.13, m: C.graniteLt });
  for (const k of [-1, 1]) for (const y of [4.62, 4.84, 5.06]) studs(kit, P, c + k * 1.68 - 0.3, c + k * 1.68 + 0.3, y, 0.1, 0.22, 0.07, C.graniteLt, 0.07);
  beaded(kit, P, 0, L, 6.15, { h: 0.34, out: 0.18, pitch: 0.24 });
  P.box(0, L, 6.15, 6.5, -0.05, 0.06, C.graniteLt); P.box(0, L, 6.5, 6.6, -0.05, 0.12, C.graniteLt);
  for (let i = 0; i < 8; i++) { const [e, n] = P.point(s(-7.3 - i * 0.68), 0, -0.05); kit.lathe(e, n, [[0.1, 6.58], [0.22, 6.68], [0.22, 6.82], [0.12, 6.94], [0, 6.97]], C.granite, kit.light ? 5 : 7); }
  kit.box(-12.75, 0.2, 0.55, 0.45, 6.55, 7.0, C.graniteLt);
  // lean-to roof, hipped at the west behind a stone coping that rakes back to the wall
  const top = [-11.3, MID, 8.25]; sheetOf(kit, [[T.w, 0.05, 6.6], [-12.45, 0.05, 6.6], top, [T.w, MID, 8.25]], C.slate); sheetOf(kit, [[-12.45, 0.05, 6.6], [-12.45, MID, 6.6], top], C.slate);
  kit.bar([-12.5, 0.1, 6.68], [-11.3, MID, 8.3], 0.17, C.graniteLt, 4); kit.bar([-12.45, 0.06, 6.84], [-11.25, MID, 8.46], 0.09, C.granite, 4);
  // vaulted recess: side cheeks, ceiling, steps and the inner doors on the middle wall's line
  const cu = -10.5, z0 = -0.25, z1 = MID + 0.16;
  for (const k of [-1, 1]) { const u = cu + k * 1.6; kit.quad([u, k > 0 ? z1 : z0, 0], [u, k > 0 ? z0 : z1, 0], [u, k > 0 ? z0 : z1, 5.0], [u, k > 0 ? z1 : z0, 5.0], C.deep); }
  kit.flat(box(cu - 1.6, z1, cu + 1.6, z0), 5.0, C.smooth, { down: true });
  const D = kit.wall([[cu + 1.6, z1], [cu - 1.6, z1]]); skin(kit, D, { y1: 5 }, C.brick, [{ s: 1.6, w: 2.0, y: 0.3, h: 3.9, head: 'round', reveal: 0.1, sash: { type: 'door', frame: C.door, lights: [1, 1], transom: 0.5 } }]);
  kit.box(cu, 0.02, 2.3, 0.56, 0, 0.15, C.graniteLt); kit.box(cu, -0.5, 3.2, 0.72, 0, 0.3, C.graniteLt);
}

/* ---------------------------------------------------------------- the tower */

function tower(kit) {
  const ring = [[T.e, T.s], [T.e, T.n], [T.w, T.n], [T.w, T.s]], side = T.n - T.s, W = kit.wall(ring, { closed: true });
  const d = T.e - T.w, mid = [side / 2, side + d / 2, side + d + side / 2, 2 * side + 1.5 * d], L = W.length, uc = (T.e + T.w) / 2, vc = (T.n + T.s) / 2;
  const east = (v) => v - T.s, north = (u) => side + T.e - u, corners = [0, side, side + d, 2 * side + d, L];
  // granite base
  const B = kit.wall(offsetRing(ring, 0.06), { closed: true }), bs = (s) => s * B.length / L, edge = [0, side, side + d].map(bs);
  const slit = (s, y, h, w = 0.52) => ({ s, w, y, h, head: 'round', reveal: 0.26, jamb: C.graniteDk, sash: { type: 'board', frame: C.shade } });
  const bops = [slit(bs(north(-2.7)), 5.37, 1.8), slit(bs(north(-5.1)), 3.38, 1.8), slit(bs(east(0.0)), 1.4, 1.86), { s: bs(north(-2.72)), w: 1.16, y: 0.1, h: 2.74, reveal: 0.55, jamb: C.graniteDk, sash: { type: 'board', frame: C.door } }, slit(bs(mid[2]), 5.2, 1.8), slit(bs(mid[2]), 2.2, 1.8)];
  skin(kit, B, { y1: 8.5 }, kit.light ? C.ashlar : C.granite, bops);
  const near = (y0, y1) => bops.map((o) => { const y = (y0 + y1) / 2, top = o.y + o.h; return y > o.y - 0.15 && y < top + (o.head ? 0.45 : 0.4) ? [o.s - o.w / 2 - (o.head && y > top - 0.3 ? 0.26 : o.head ? 0.08 : 0.3), o.s + o.w / 2 + (o.head && y > top - 0.3 ? 0.26 : o.head ? 0.08 : 0.3)] : null; }).filter(Boolean);
  rock(kit, B, 0, B.length, 1.0, 8.5, 0, near, 0.305, 1.12, 0.6); rock(kit, B, 0, B.length, 0, 0.9, 0.1, (y0) => [[bs(north(-2.72)) - 0.75, bs(north(-2.72)) + 0.75]], 0.45, 1.1, 0.7);
  B.box(0, bs(north(-1.97)), 0, 0.9, 0, 0.1, C.granite); B.box(bs(north(-3.47)), B.length, 0, 0.9, 0, 0.1, C.granite);
  B.moulding(0, bs(north(-1.97)), [[0.88, 0.1], [0.92, 0.14], [1.0, 0.14], [1.06, 0]], C.graniteLt); B.moulding(bs(north(-3.47)), B.length, [[0.88, 0.1], [0.92, 0.14], [1.0, 0.14], [1.06, 0]], C.graniteLt);
  for (const o of bops.filter((p) => p.head)) { label(kit, B, o.s, o.y + o.h - o.w / 2, o.w / 2, 0.34, { out: 0.06, m: C.granite }); label(kit, B, o.s, o.y + o.h - o.w / 2, o.w / 2, 0.08, { out: 0.09, m: C.graniteLt }); B.box(o.s - 0.36, o.s + 0.36, o.y - 0.16, o.y, 0, 0.12, C.graniteLt); }
  { // the small Polk Street door: colonnettes, carved lintel, block over
    const s = bs(north(-2.72)); B.box(s - 0.95, s + 0.95, 3.0, 3.4, 0, 0.15, C.graniteLt); B.box(s - 0.6, s + 0.6, 2.84, 3.0, 0, 0.1, C.terra); studs(kit, B, s - 0.6, s + 0.6, 2.92, 0.06, 0.2, 0.1, C.terraDk);
    for (const k of [-1, 1]) { B.box(s + k * 0.75 - 0.17, s + k * 0.75 + 0.17, 2.55, 3.0, 0, 0.18, C.graniteDk); B.column(s + k * 0.75, 1.0, 2.58, 0.13, C.graniteLt, { z: 0.08, segs: 8 }); B.box(s + k * 0.78 - 0.17, s + k * 0.78 + 0.17, 0, 1.0, 0, 0.2, C.graniteLt); }
    B.box(s - 0.58, s + 0.58, 0, 0.1, -0.8, 0.3, C.graniteLt);
  }
  B.moulding(0, B.length, [[8.42, 0], [8.46, 0.05], [8.56, 0.07], [8.6, 0.02], [8.74, 0.02], [8.78, 0.08], [8.84, 0.08], [8.92, -0.06]], C.graniteLt);
  // shaft
  const ops = [];
  const slots = (s, ys) => ys.forEach((y) => ops.push({ s, w: 0.34, y, h: 1.34, reveal: 0.16, jamb: C.deep, sash: { type: 'board', frame: C.shade }, trim: 0.03, slit: true }));
  for (const c of mid) for (const k of [-1, 1]) slots(c + k * 1.5, [15.57, 19.57, 23.57]);
  ops.push({ s: north(-3.84), w: 1.28, y: 9.98, h: 2.9, head: 'round', reveal: 0.35, jamb: C.jamb, sash, trim: 0.5, door: true });
  for (const c of mid) for (const k of [-1, 0, 1]) ops.push({ s: c + k * 1.54, w: 0.58, y: 27.66, h: 1.94, head: 'round', reveal: 0.3, jamb: C.deep, sash: { type: 'louvre', frame: C.frame }, trim: 0.5, belfry: true });
  brickwork(kit, W, 0, L, 8.8, 31.2, ops, { stripe: [9.2, 30.4] });
  for (const o of ops.filter((p) => p.slit)) W.box(o.s - 0.2, o.s + 0.2, o.y - 0.1, o.y, 0, 0.07, C.smooth);
  { // the arched light over the base
    const o = ops.find((p) => p.door), s = o.s, y = 12.24; label(kit, W, s, y, 0.64, 0.09, { out: 0.07 });
    // brick headers standing out round the arch, every other one
    for (let i = 0; i < 19; i += 2) { const a = Math.PI * (i + 0.5) / 19, d = Math.PI / 42, q = [[0.74, a - d], [1.1, a - d], [1.1, a + d], [0.74, a + d]].map(([R, t]) => [s + R * Math.cos(t), y + R * Math.sin(t)]); W.poly(q.map((v) => [...v, 0.1]), C.smooth); kit.fine(() => q.forEach((v, j) => { const w = q[(j + 1) % 4]; W.poly([[...v, 0], [...w, 0], [...w, 0.1], [...v, 0.1]], C.smooth); })); }
    for (const k of [-1, 1]) { W.column(s + k * 0.6, 10.58, 11.72, 0.16, C.terra, { z: -0.02, segs: kit.light ? 5 : 9 }); W.box(s + k * 0.7 - 0.27, s + k * 0.7 + 0.27, 11.68, 11.95, -0.15, 0.24, C.terraDk); W.box(s + k * 0.72 - 0.3, s + k * 0.72 + 0.3, 10.3, 10.6, -0.15, 0.25, C.terra); }
    W.poly([[s - 0.74, 9.9, 0.18], [s + 0.74, 9.9, 0.18], [s + 0.64, 10.24, -0.34], [s - 0.64, 10.24, -0.34]], C.graniteLt); W.box(s - 0.74, s + 0.74, 9.67, 9.9, 0, 0.18, C.graniteLt);
  }
  for (const c of mid) { // the triple belfry lights
    for (const k of [-1, 0, 1]) {
      const s = c + k * 1.54; voussoirs(kit, W, s, 29.3, 0.31, 0.59, 0, C.terra, { n: 7 }); label(kit, W, s, 29.3, 0.59, 0.21, { out: 0.13, pearls: 12 });
      for (const j of [-1, 1]) { kit.fine(() => shaft(kit, W, s + j * 0.43, 27.72, 29.16, 0.12, 0.08)); W.box(s + j * 0.46 - 0.16, s + j * 0.46 + 0.16, 29.08, 29.32, 0, 0.2, C.terraDk); }
    }
    W.moulding(c - 2.42, c + 2.42, [[27.42, 0], [27.46, 0.12], [27.6, 0.16], [27.68, 0]], C.terra);
  }
  // sunk-square band, then the machicolated corbel table
  W.box(0, L, 30.95, 31.06, 0, 0.07, C.terra); W.box(0, L, 30.52, 30.6, 0, 0.05, C.terra);
  for (let i = 0; i < 4; i++) sunk(kit, W, corners[i] + 0.06, corners[i + 1] - 0.06, 30.78, 0.27, 0.42, 0.012);
  const G = kit.wall(offsetRing(ring, 0.45), { closed: true }), gs = side + 0.9, gd = d + 0.9, gc = [0, gs, gs + gd, 2 * gs + gd, G.length], gm = [gs / 2, gs + gd / 2, gs + gd + gs / 2, 2 * gs + 1.5 * gd];
  const pitch = 0.87, arches = [];
  for (const c of gm) for (let k = -3; k <= 3; k++) arches.push({ s: c + k * pitch, w: 0.45, y: 32.44, h: 0.42, head: 'round', reveal: 0.44, jamb: C.deep, sash: { type: 'none' } });
  W.rect(0, L, 31.2, 33.0, 0.005, C.smooth);
  for (let i = 0; i < 4; i++) {
    const c = mid[i], half = [side, d, side, d][i] / 2;
    for (let k = -4; k <= 3; k++) {
      const a = k === -4 ? c - half : c + (k + 0.5) * pitch - 0.21, b = k === 3 ? c + half : c + (k + 0.5) * pitch + 0.21;
      // ribbed brick corbels, coming forward course by course under a carved capital
      const rib = []; if (kit.light) rib.push([31.16, 0.01], [31.98, 0.38]); else for (let j = 0; j < 6; j++) rib.push([31.16 + j * 0.137, 0.01 + j * 0.064], [31.27 + j * 0.137, 0.05 + j * 0.064]);
      W.moulding(a, b, [...rib, [32.0, 0.39]], C.brick);
      W.moulding(a, b, kit.light ? [[32.0, 0.39], [32.04, 0.47], [32.46, 0.47]] : [[32.0, 0.39], [32.02, 0.46], [32.18, 0.44], [32.2, 0.48], [32.38, 0.46], [32.44, 0.5], [32.46, 0.45]], C.terra);
      sunk(kit, W, a + 0.02, b - 0.02, 32.29, 0.13, 0.19, 0.478);
    }
  }
  // clock stage
  const faces = gm.map((c) => ({ s: c, w: 3.14, y: 34.55, h: 3.22, head: 'round', reveal: 0.66, jamb: C.smooth, sash: { type: 'none' }, trim: 0.1, steps: 20 }));
  skin(kit, G, { y0: 32.44, y1: 38.2 }, C.brick, [...arches, ...faces]);
  bands(kit, G, 0, G.length, [34.9, 35.5], faces);
  kit.fine(() => arches.forEach((o) => label(kit, G, o.s, 32.63, 0.24, 0.1, { out: 0.05, m: C.smooth })));
  for (let i = 0; i < 4; i++) {
    G.moulding(gc[i], gc[i + 1], [[33.48, 0], [33.52, 0.08], [33.6, 0.1], [33.95, 0.1], [34.0, 0.18], [34.12, 0.2], [34.2, 0]], C.terra); studs(kit, G, gc[i], gc[i + 1], 33.78, 0.14, 0.36, 0.1, C.terraDk, 0.08);
    const s = gm[i], y = 36.15;
    for (const [a, b] of [[gc[i], s - 1.57], [s + 1.57, gc[i + 1]]]) { G.moulding(a, b, [[35.74, 0], [35.78, 0.1], [35.98, 0.16], [36.08, 0.18], [36.12, 0]], C.terra); studs(kit, G, a, b, 35.9, 0.08, 0.23, 0.13, C.terraDk, 0.07); }
    label(kit, G, s, 36.2, 1.57, 0.36, { out: 0.03, m: C.smooth }); label(kit, G, s, 36.2, 1.93, 0.18, { out: 0.12, pearls: 30, legs: 0.1 });
    for (const k of [-1, 1]) { if (kit.light) shaft(kit, G, s + k * 1.38, 34.3, 35.9, 0.17, -0.14); else G.column(s + k * 1.38, 34.3, 35.9, 0.17, C.terra, { z: -0.14, segs: 8 }); G.box(s + k * 1.45 - 0.28, s + k * 1.45 + 0.28, 35.8, 36.12, -0.3, 0.16, C.terraDk);
      kit.fine(() => { for (const [x, yy] of [[0, 0], [0.16, 0.16], [-0.16, 0.16], [0.16, -0.16], [-0.16, -0.16]]) studs(kit, G, s + k * 2.45 + x - 0.07, s + k * 2.45 + x + 0.07, 35.2 + yy, 0.09, 0.2, 0.004, C.terra, 0.05); }); }
    // dial
    const back = -0.64, z = -0.5, disc = (r, n = 32) => arc(s, y, r, 0, 360, n).slice(0, -1), fine = kit.light ? 16 : 36;
    G.face(outline({ ...faces[i], steps: 16 }), back, C.deep);
    studs(kit, G, s - 1.5, s + 1.5, 34.72, 0.16, 0.37, back, C.terraDk, 0.1);
    const rim = disc(1.5, fine); G.face(rim, z, C.dial); rim.forEach((a, j) => { const b = rim[(j + 1) % rim.length]; G.poly([[...a, back], [...b, back], [...b, z], [...a, z]], C.ink); });
    const ringOf = (r0, r1) => { const a = disc(r0, fine), b = disc(r1, fine); a.forEach((p, j) => { const k = (j + 1) % a.length; G.poly([[...p, z + 0.012], [...b[j], z + 0.012], [...b[k], z + 0.012], [...a[k], z + 0.012]], C.ink); }); };
    ringOf(0.9, 0.92); ringOf(1.47, 1.5);
    const stroke = (deg, r0, r1, w, off = 0, h = 0.014) => { const a = (90 - deg) * Math.PI / 180, x = Math.cos(a), yy = Math.sin(a), p = (r, t) => [s + r * x - t * yy, y + r * yy + t * x, z + h]; G.poly([p(r0, off - w / 2), p(r1, off - w / 2), p(r1, off + w / 2), p(r0, off + w / 2)], C.ink); };
    for (let k = 0; k < 12; k++) for (const o of k % 3 ? [-0.05, 0.05] : [-0.085, 0, 0.085]) stroke(k * 30, 1.0, 1.36, 0.032, o);
    stroke(305, -0.2, 0.74, 0.09, 0, 0.05); stroke(60, -0.3, 1.2, 0.05, 0, 0.065);
    // chequer of sunk squares filling the spandrels and the frieze
    kit.fine(() => { for (let r = 0; r < (i % 2 ? 7 : 6); r++) for (let c = -9; c < 9; c++) { const x = (c + 0.5) * 0.385, yy = 36.38 + r * 0.33; if (Math.hypot(x, yy - 36.2) > 2.28 && Math.abs(x) < 3.5) sunk(kit, G, s + x - 0.1, s + x + 0.1, yy, 0.25, 0.2, 0.012); } });
  }
  for (const s of gc.slice(0, 4)) { // gargoyles on the corners: a hunched neck and a knob of a head
    const p = (y, z) => G.point(s, y, z);
    const q = [[33.5, 0.0, 0.14], [33.85, 0.1, 0.17], [34.0, 0.25, 0.14], [34.05, 0.4, 0.11], [34.03, 0.5, 0.1]];
    for (let i = 0; i < 4; i++) kit.bar(p(q[i][0], q[i][1]), p(q[i + 1][0], q[i + 1][1] + 0.02), q[i][2], C.terra, 6);
    const [e, n] = p(0, 0.55); kit.lathe(e, n, [[0, 33.86], [0.13, 33.9], [0.15, 34.04], [0.1, 34.16], [0, 34.18]], C.terra, 7);
  }
  towerRoof(kit, uc, vc, side / 2 + 0.45);
}

function towerRoof(kit, uc, vc, half) {
  const y0 = 38.24, yh = 47.34, y1 = 51.2, a = 4.12, b = 3.96, k = 0.3044, hw = (y) => a - (y - y0) * k, h = hw(yh), r = 0.3, l = 1.9;
  kit.at(uc, vc, 0, () => {
    for (const t of [0, 180]) kit.at(0, 0, t, () => {
      slates(kit, [[a, -b, y0], [a, b, y0], [h, b, yh], [hw(y1) * 0 + r, l, y1], [r, -l, y1], [h, -b, yh]], { first: 200 });
      slates(kit, [[h, b, yh], [-h, b, yh], [-r, l, y1], [r, l, y1]], { first: 200 });
      // gable end, standing on the clock stage's wall; faces north (then south)
      const n = half, W = kit.wall([[half, n], [-half, n]]), c = half, top = 47.4, wide = (y) => Math.min(half, hw(y) - 0.12);
      const yk = y0 + (a - 0.12 - half) / k;
      const gw = (x, y, hh, w = 0.52) => ({ s: c + x, w, y, h: hh, head: 'round', reveal: 0.2, jamb: C.deep, sash: { type: 'board', frame: C.shade }, trim: 0.2 });
      const ops = [gw(-1.6, 39.6, 1.35), gw(0, 39.6, 1.35), gw(1.6, 39.6, 1.35), gw(-0.85, 41.8, 1.35), gw(0.85, 41.8, 1.35), gw(0, 44.0, 1.25)];
      skin(kit, W, { ring: [[0, 38.2], [2 * c, 38.2], [2 * c, yk], [c + wide(top), top], [c - wide(top), top], [0, yk]] }, C.brick, ops);
      for (const y of [40.3, 42.5, 44.7]) bands(kit, W, c - wide(y + 0.2), c + wide(y + 0.2), [y], ops);
      for (const o of ops) { label(kit, W, o.s, o.y + o.h - o.w / 2, 0.28, 0.24, { out: 0.1, pearls: 8 }); for (const j of [-1, 1]) { kit.fine(() => shaft(kit, W, o.s + j * 0.36, o.y, o.y + o.h - 0.24, 0.08, 0.06)); } W.box(o.s - 0.46, o.s + 0.46, o.y - 0.12, o.y, 0, 0.14, C.terra); }
      for (const y of [41.25, 43.55]) { W.box(c - wide(y + 0.3), c + wide(y + 0.3), y, y + 0.07, 0, 0.1, C.terra); W.box(c - wide(y + 0.3), c + wide(y + 0.3), y + 0.28, y + 0.35, 0, 0.1, C.terra); sunk(kit, W, c - wide(y + 0.3), c + wide(y + 0.3), y + 0.175, 0.2, 0.33, 0.012); }
      W.box(c - wide(39.4), c + wide(39.4), 39.2, 39.36, 0, 0.12, C.terra);
      // little arcade bracketed out under the hip
      const o3 = [-0.84, 0, 0.84].map((x) => ({ s: c + x, w: 0.62, y: 46.5, h: 0.95, head: 'round', reveal: 0.16, jamb: C.deep, sash: { type: 'board', frame: C.shade } }));
      skin(kit, W, { ring: [[c - wide(46.35), 46.35], [c + wide(46.35), 46.35], [c + wide(47.7) + 0.1, 47.7], [c - wide(47.7) - 0.1, 47.7]] }, C.terra, o3, { z: 0.4 });
      for (const o of o3) label(kit, W, o.s, 47.14, 0.31, 0.1, { out: 0.47, m: C.terraDk });
      W.box(c - wide(46.3), c + wide(46.3), 46.24, 46.38, 0, 0.5, C.terra);
      W.poly([[c - 1.62, 45.8, 0], [c + 1.62, 45.8, 0], [c + 1.58, 46.24, 0.42], [c - 1.58, 46.24, 0.42]], C.terraDk);
      kit.box(0, b - 0.08, 2 * h + 0.3, 0.3, yh - 0.12, yh + 0.1, C.terra);
      // verge boards with carved stops, hips, eaves gutter
      for (const j of [-1, 1]) {
        kit.bar([j * (a - 0.03), b - 0.03, y0], [j * (h - 0.03), b - 0.03, yh], 0.05, C.slateLt, 4);
        kit.lathe(j * a, b - 0.05, [[0, y0 - 0.2], [0.1, y0 - 0.1], [0.12, y0 + 0.02], [0, y0 + 0.14]], C.terra, 6); kit.lathe(j * h, b, [[0, yh - 0.25], [0.15, yh - 0.1], [0.16, yh + 0.12], [0, yh + 0.3]], C.terra, 6);
        kit.fine(() => { for (const y of [39.1, 41.4, 43.7, 46]) kit.lathe(j * (hw(y) - 0.2), b - 0.3, [[0.05, y - 0.25], [0.2, y - 0.05], [0.16, y + 0.1], [0.04, y + 0.2]], C.terra, 6); });
        crest(kit, [j * h, b, yh], [j * r, l, y1], { pitch: 0.42, r: 0.08 });
      }
      kit.bar([a, -b, y0 - 0.02], [a, b, y0 - 0.02], 0.08, C.gutter, 4);
      kit.fine(() => { for (let v = -b + 0.5; v < b; v += 1.0) kit.box(a + 0.05, v, 0.1, 0.06, y0 - 0.06, y0 + 0.16, C.gutter); });
      // ventilators in the slate: two, one and two, one, as the negative shows them
      for (const [v, y] of [[0.35 + 1.48, 40.3], [-3.45 + 1.48, 40.3], [-1.7 + 1.48, 43.05], [0.05 + 1.48, 45.75], [-3.75 + 1.48, 45.75], [-1.9 + 1.48, 48.3]].slice()) ventilator(kit, hw(y), v, 90, y, 1 / k, 1.5, 0.62);
    });
    // pierced cresting along the ridge
    kit.box(0, 0, 0.72, 2 * l, y1 - 0.1, y1 + 0.12, C.terra);
    for (let i = 0; i <= 6; i++) kit.box(0, -l + 0.2 + i * (2 * l - 0.4) / 6, 0.16, i % 6 ? 0.16 : 0.34, y1 + 0.1, y1 + 0.85, C.terra);
    kit.box(0, 0, 0.2, 2 * l, y1 + 0.78, y1 + 0.98, C.terra);
    kit.fine(() => { for (let i = 0; i < 6; i++) kit.lathe(0, -l + 0.2 + (i + 0.5) * (2 * l - 0.4) / 6, [[0.08, y1 + 0.96], [0.12, y1 + 1.04], [0, y1 + 1.14]], C.terra, 5); });
    kit.fine(() => { // round heads to the loops
      for (let i = 0; i < 6; i++) for (const x of [-0.07, 0.07]) for (const e of [0, 1]) { const w = (2 * l - 0.4) / 6, v = -l + 0.2 + (i + e) * w + (e ? -0.08 : 0.08), q = e ? -0.17 : 0.17; kit.tri([x, v, y1 + 0.55], [x, v + q, y1 + 0.8], [x, v, y1 + 0.8], C.terra); }
    });
    finial(kit, 0, l - 0.05, y1 + 0.66, 0.85); finial(kit, 0, -l + 0.05, y1 + 0.66, 0.85);
    // vane on the north end, after Harper's Weekly
    const v = l - 0.05, t = y1 + 1.55; kit.bar([0, v, t], [0, v, t + 5.4], 0.035, K.iron, 5);
    kit.lathe(0, v, [[0, t + 3], [0.09, t + 3.1], [0, t + 3.2]], K.iron, 6); kit.lathe(0, v, [[0, t + 5.3], [0.09, t + 5.4], [0, t + 5.5]], K.iron, 6);
    kit.bar([-0.5, v, t + 1.7], [0.5, v, t + 1.7], 0.025, K.iron); kit.bar([0, v - 0.5, t + 1.7], [0, v + 0.5, t + 1.7], 0.025, K.iron);
    kit.fine(() => { for (const [p, q] of [[[-0.75, 3.85], [-0.45, 3.65]], [[-0.45, 3.65], [0.35, 3.7]], [[0.35, 3.7], [0.8, 4.0]], [[0.8, 4.0], [0.6, 4.3]], [[-0.1, 4.25], [0.5, 4.5]], [[-0.1, 4.25], [0.3, 4.0]]]) kit.bar([p[0], v, t + p[1]], [q[0], v, t + q[1]], 0.06, K.iron); });
  });
}

/* ---------------------------------------------------------------- street canopy */

function canopy(kit) {
  const e = 32.41, w = 17.35, out = 8.45, hi = 5.9, lo = 3.79, y = (v) => hi - (hi - lo) * v / out, posts = [31.55, 27.2, 23.1, 18.85], pv = 7.35, rise = 3.5;
  // corrugated roof: one sheet, its laps drawn
  kit.quad([e, 0.05, hi], [e, out, lo], [w, out, lo], [w, 0.05, hi], C.tin);
  kit.fine(() => { for (let i = 1; i < 30; i++) { const u = e + (w - e) * i / 30; kit.bar([u, 0.1, y(0.1) + 0.005], [u, out, lo + 0.005], 0.022, C.tin, 3); } });
  kit.bar([e, out + 0.04, lo - 0.03], [w, out + 0.04, lo - 0.03], 0.075, C.tin, 6);
  for (const u of [e, w]) kit.bar([u, 0.05, hi - 0.05], [u, out, lo - 0.05], 0.06, C.gutter);
  // girders: chords with a lattice web; one each way from the posts
  const girder = (p, q) => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]), at = (t, h) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, h], y0 = 3.5, y1 = 3.5 + 0.36;
    kit.bar(at(0, y0), at(1, y0), 0.05, C.iron); kit.bar(at(0, y1), at(1, y1), 0.05, C.iron);
    kit.fine(() => { for (let i = 0, n = Math.round(l / 0.34); i < n; i++) { kit.bar(at(i / n, y0), at((i + 1) / n, y1), 0.018, C.iron, 3); kit.bar(at(i / n, y1), at((i + 1) / n, y0), 0.018, C.iron, 3); } });
  };
  // a spiral of flat bar, in the plane that P spans
  const curl = (P, cx, ch, r0, turns = 3.3) => kit.fine(() => { let a = null; const n = r0 > 0.16 ? 18 : 10; for (let k = 0; k <= n; k++) { const t = k / n * Math.PI * turns, r = r0 * (1 - k / n * 0.78), c = Math.cos(t), d = Math.sin(t), q = [P(cx + r * c, ch + r * d), P(cx + (r - 0.038) * c, ch + (r - 0.038) * d)]; if (a) kit.quad(a[0], q[0], q[1], a[1], C.iron); a = q; } });
  girder([e - 0.65, pv], [w, pv]);
  posts.forEach((u, i) => {
    kit.lathe(u, pv, [[0.2, 0], [0.2, 0.14], [0.13, 0.3], [0.12, 1.3], [0.16, 1.38], [0.17, 1.62], [0.1, 1.72], [0.085, 2.9], [0.13, 3.0], [0.13, 3.12], [0.08, 3.2], [0.08, 3.5]], C.iron, kit.light ? 6 : 8);
    if (i === 0 || i === 3) girder([u, pv], [u - (i ? 0 : 0.3), 0.06]); else kit.bar([u, pv, 3.8], [u, 0.1, 3.8], 0.06, C.iron);
    // quarter-round brackets filled with scrollwork
    const scroll = (du, dv) => {
      const P = (x, h) => [u + du * x, pv + dv * x, h], n = kit.light ? 3 : 7, R = 1.15;
      let last = P(0.09, 1.95); for (let k = 1; k <= n; k++) { const t = k / n * Math.PI / 2, q = P(0.09 + (R - 0.09) * (1 - Math.cos(t)), 1.95 + 1.55 * Math.sin(t)); kit.bar(last, q, 0.032, C.iron); last = q; }
      for (const [cx, ch, r0] of [[0.3, 3.24, 0.2], [0.62, 3.33, 0.14], [0.87, 3.4, 0.08], [0.21, 2.85, 0.13], [0.14, 2.58, 0.07], [0.47, 3.05, 0.09]]) curl(P, cx, ch, r0);
    };
    if (i > 0) scroll(1, 0); if (i < 3) scroll(-1, 0); scroll(0, -1); if (i === 0) scroll(1, 0);
  });
  // scrolled spandrel closing each end over the girder
  for (const u of [posts[0], posts[3]]) for (let v = 0.35; v < 6.9;) { const h = y(v + 0.3) - 0.1 - 3.88, r = Math.min(0.46, h / 2); if (r < 0.07) break; const P = (x, z) => [u - (u > 30 ? 0.3 * (1 - x / pv) : 0), x, z]; curl(P, v + r, 3.88 + r, r, 4.2); if (h > 2 * r + 0.25) curl(P, v + r, 3.88 + 2 * r + (h - 2 * r) / 2, (h - 2 * r) / 2); v += 2 * r + 0.03; }
  // the lamp that hung at the corner, on its curved bracket, and the spout from the gutter
  let last = [32.3, 0, 4.88]; for (const q of [[32.2, 0.55, 4.86], [32.05, 0.95, 4.65], [31.8, 1.3, 4.2], [31.55, 1.6, 3.95]]) { kit.bar(last, q, 0.025, C.iron, 4); last = q; }
  kit.bar([32.12, 0.8, 4.76], [32.12, 0.8, 4.45], 0.02, C.iron, 4); kit.lathe(32.12, 0.8, [[0, 4.02], [0.13, 4.1], [0.16, 4.24], [0.1, 4.36], [0.17, 4.38], [0.04, 4.5]], C.dial, 8);
  const q0 = posts[0] - 0.24; for (const [a, b] of [[[q0 - 0.5, out, lo - 0.1], [q0 - 0.5, out - 0.2, lo - 0.25]], [[q0 - 0.5, out - 0.2, lo - 0.25], [q0, pv, lo - 0.6]], [[q0, pv, lo - 0.6], [q0, pv, 0]]]) kit.bar(a, b, 0.05, C.iron, 5);
  for (let v = 1.5; v < 7.9; v += 1.55) kit.bar([e, v, y(v) - 0.07], [w, v, y(v) - 0.07], 0.05, C.iron);
}

/* ---------------------------------------------------------------- the Plymouth Place side */

function eastWing(kit) {
  const { w, out, jog, s } = WING, inn = WING.in;
  const W = kit.wall([[w, EB], [w, s], [out, s], [out, jog], [inn, jog], [inn, EB]]), at = W.at, P = (v) => at[2] + v - s, R = (v) => at[4] + v - jog;
  const ops = [flatWin(P(-35.9), 0.92), flatWin(P(-38.1), 0.5, 8.45), flatWin(P(-38.95), 0.5, 8.45), roundWin(P(-35.7), 1.1), { ...roundWin(P(-38.4), 1.2), y: 0.15, h: 4.15, sash: { type: 'door', frame: C.door, transom: 0.7 } },
    ...[-29.5, -28.1, -26.68].map((v) => flatWin(R(v), 0.96)), ...[-32.62, -31.8, -24.6, -23.8].map((v) => flatWin(R(v), 0.5, 8.45)), ...[-32.6, -29.57, -27.84, -24.6].map((v) => roundWin(R(v), 1.1))];
  const west = []; for (let v = -24; !kit.light && v > -39; v -= 4.6) west.push({ ...flatWin(EB - v), plain: true }, { ...roundWin(EB - v, 1.3), plain: true });
  brickwork(kit, W, 0, W.length, 0, 10.4, [...west, ...ops], { stripe: [6.3, 9.9] });
  dressSecond(kit, W, [...west, ...ops]);
  dressGround(kit, W, at[2], W.length, ops, { doors: [[P(-38.4) - 0.6, P(-38.4) + 0.6]] });
  str2(kit, W, at[2], W.length); rangeCornice(kit, W, 0, W.length);
  W.box(P(-38.4) - 0.6, P(-38.4) + 0.6, 0, 0.15, -0.3, 0.35, C.graniteLt);
  downpipe(kit, W, at[4] + 0.16, 0, 10.3);
  const y = Y.midEave - 0.02, top = 20, o = 0.5, ap = [24.45, -37.4, top], nn = [24.45, -15, top], E = inn + o, Ew = w - o, X = out + o, Sv = s - o, J = jog + o;
  const opt = { first: 1.9, step: 3.5, tall: 1.05, from: y };
  slates(kit, [[E, J, y], [E, -15, y], nn, ap], opt); slates(kit, [[X, Sv, y], [X, J, y], ap], opt); slates(kit, [[X, J, y], [E, J, y], ap], opt);
  slates(kit, [[Ew, Sv, y], [X, Sv, y], ap], opt); slates(kit, [[Ew, -15, y], [Ew, Sv, y], ap, nn], opt);
  for (const q of [[X, Sv, y], [X, J, y], [Ew, Sv, y]]) crest(kit, q, ap, { pitch: 0.5 });
  ridgeTiles(kit, ap, [24.45, -17, top]); finial(kit, ap[0], ap[1], top + 0.1);
  dormer(kit, inn + 0.22, -28.1, 90, 10.95, 3.15);
  kit.box(29.9, s + 0.75, 1.35, 1.1, 10.5, 15.6, C.brick); kit.box(29.9, s + 0.75, 1.55, 1.3, 15.6, 16.1, C.terra, { top: K.dark });
  kit.fine(() => { for (const k of [-0.35, 0, 0.35]) kit.box(29.9 + 0.69, s + 0.75 + k, 0.06, 0.14, 12.5, 15.4, C.band); });
}

/** Two-storey brick baggage building along Plymouth Place (Sanborn 1906; 445 ft front in 1893). */
function baggage(kit) {
  const { w, e, s } = BAG, n = WING.s, W = kit.wall([[w, n], [w, s], [e, s], [e, n]]), at = W.at, P = (v) => at[2] + v - s, ops = [], under = [];
  const win = (v, ww) => ops.push({ plain: true, s: P(v), w: ww, y: 6.45, h: 2.0, reveal: 0.2, jamb: C.jamb, sash, sill: { m: C.graniteLt, h: 0.12 } });
  for (const v of [-43.4, -46.9, -50.4, -53.9]) win(v, 1.25);
  for (let v = -57.2; v > s + 1.5; v -= 2.55) win(v, 0.85);
  for (let v = -44.2; v > s + 3; v -= 7.6) under.push({ s: P(v), w: 3.0, y: 0.05, h: 3.3, head: 'seg', reveal: 0.35, jamb: C.common, sash: { type: 'door', frame: C.door, lights: [1, 1], solid: 0.72 } }, { s: P(v - 3.8), w: 1.1, y: 1.3, h: 2.0, head: 'seg', reveal: 0.25, sash, sill: { m: C.graniteLt } });
  const back = []; for (let v = -45; !kit.light && v > s + 3; v -= 7.6) back.push({ plain: true, s: n - v, w: 2.6, y: 0.9, h: 2.6, head: 'seg', reveal: 0.3, sash: { type: 'door', frame: C.door, lights: [1, 1], solid: 0.8 } }, { plain: true, s: n - v + 3.8, w: 1.0, y: 1.9, h: 1.7, head: 'seg', reveal: 0.25, sash }, { plain: true, s: n - v, w: 1.0, y: 7.4, h: 1.5, reveal: 0.2, sash }, { plain: true, s: n - v + 3.8, w: 1.0, y: 7.4, h: 1.5, reveal: 0.2, sash });
  const end = []; for (let u = 21; u < 30; u += 2.9) end.push({ s: at[1] + u - w, w: 1.1, y: 6.45, h: 2.0, reveal: 0.2, sash, sill: {} }, { s: at[1] + u - w, w: 1.1, y: 1.3, h: 2.1, head: 'seg', reveal: 0.2, sash, sill: {} });
  skin(kit, W, { y1: 10.2 }, C.common, [...back, ...end, ...ops, ...under]);
  W.moulding(0, W.length, [[9.1, 0], [9.2, 0.1], [9.36, 0.1], [9.42, 0.2], [9.55, 0.22], [9.6, 0]], C.band);
  W.moulding(0, W.length, [[10.02, 0], [10.04, 0.08], [10.2, 0.08], [10.2, -0.3], [9.9, -0.3]], C.graniteLt);
  W.box(at[2], W.length, 0, 0.6, 0, 0.06, C.graniteDk);
  kit.flat([[w, n], [w, s], [e, s], [e, n]], 9.9, K.gravel);
  // plain shed awning over the wagons
  const y0 = 5.35, y1 = 4.3, o = e + 3.4; kit.quad([o, s + 1, y1], [o, n - 0.2, y1], [e, n - 0.2, y0], [e, s + 1, y0], C.tin);
  kit.box(o, (s + n + 0.8) / 2, 0.12, n - s - 1.2, y1 - 0.16, y1, C.gutter);
  for (let v = n - 1; v > s + 1; v -= 5.6) { kit.bar([e, v, 3.3], [o - 0.2, v, y1 - 0.06], 0.06, C.timber); kit.bar([e, v, y0 - 0.1], [o, v, y1 - 0.08], 0.07, C.timber); }
}

/** One and a half storeys on Custom House Place: emigrants' waiting room and the mail (inferred). */
function mailWing(kit) {
  const { e, s, eave, ridge } = MAIL, W = kit.wall([[W1, WB], [W1, s], [e, s], [e, WB]]), at = W.at, ops = [], yard = [], end = [];
  for (let v = -17.4, i = 0; v > s + 1.5; v -= 3.05, i++) ops.push(i === 6 ? { ...roundWin(WB - v, 1.5), y: 0.05, h: 4.4, sash: { type: 'door', frame: C.door, lights: [1, 1], transom: 0.7 } } : roundWin(WB - v, 1.1));
  for (let v = -18; v > s + 1.5; v -= 4.3) yard.push({ s: at[2] + v - s, w: 1.4, y: 0.05, h: 3.6, head: 'seg', reveal: 0.3, sash: { type: 'door', frame: C.door, transom: 0.6, solid: 0.4 } });
  for (const u of [-30, -27.5, -25]) end.push(roundWin(at[1] + u - W1, 1.1));
  brickwork(kit, W, 0, W.length, 0, eave, [...ops, ...end, ...yard], { stripe: [4.9, eave - 0.5] });
  dressGround(kit, W, 0, at[2], [...ops, ...end], { doors: ops.filter((o) => o.y < 1).map((o) => [o.s - 0.75, o.s + 0.75]) });
  W.moulding(0, W.length, [[eave - 0.5, 0], [eave - 0.44, 0.08], [eave - 0.3, 0.12], [eave - 0.24, 0.3], [eave - 0.1, 0.44]], C.terra); W.moulding(0, W.length, [[eave - 0.1, 0.44], [eave - 0.08, 0.54], [eave + 0.04, 0.58], [eave - 0.02, 0.44]], C.gutter);
  const o = 0.52, m = (W1 + e) / 2, a = W1 - o, b = e + o, y = eave - 0.02, S = s - o, rS = s + 5;
  slates(kit, [[a, WB, y], [a, S, y], [m, rS, ridge], [m, WB, ridge]]); slates(kit, [[a, S, y], [b, S, y], [m, rS, ridge]]); slates(kit, [[b, S, y], [b, WB, y], [m, WB, ridge], [m, rS, ridge]]);
  crest(kit, [a, S, y], [m, rS, ridge]); crest(kit, [b, S, y], [m, rS, ridge]); ridgeTiles(kit, [m, rS, ridge], [m, WB, ridge]); finial(kit, m, rS, ridge, 0.9);
  // raised lantern on the ridge, as the bird's-eye draws it
  const l0 = -47, l1 = -24, hw = 1.3, yl = ridge + 0.75, base = ridge - 1.5; const q = box(m - hw, l0, m + hw, l1);
  const Lw = kit.wall([[q[1][0], q[1][1]], [q[2][0], q[2][1]], [q[3][0], q[3][1]], [q[0][0], q[0][1]]], { closed: true }), lo = [];
  for (let i = 0; i < 10; i++) { const t = (i + 0.5) * (l1 - l0) / 10; lo.push({ s: t, w: 1.5, y: ridge - 0.5, h: 0.95, reveal: 0.08, sash: { frame: C.frame, lights: [1, 1] } }, { s: Lw.at[2] + t, w: 1.5, y: ridge - 0.5, h: 0.95, reveal: 0.08, sash: { frame: C.frame, lights: [1, 1] } }); }
  skin(kit, Lw, { y0: base, y1: yl }, C.stucco, lo);
  kit.gable([m - hw - 0.35, l0 - 0.3], [m + hw + 0.35, l0 - 0.3], [m + hw + 0.35, l1 + 0.3], [m - hw - 0.35, l1 + 0.3], yl, yl + 0.02, C.slate, { ends: null });
  const A = [[m - hw - 0.35, l0 - 0.3], [m + hw + 0.35, l0 - 0.3], [m + hw + 0.35, l1 + 0.3], [m - hw - 0.35, l1 + 0.3]];
  kit.quad([...A[1], yl], [...A[2], yl], [m, l1 + 0.3, yl + 0.85], [m, l0 - 0.3, yl + 0.85], C.slate); kit.quad([...A[3], yl], [...A[0], yl], [m, l0 - 0.3, yl + 0.85], [m, l1 + 0.3, yl + 0.85], C.slate);
  kit.tri([...A[0], yl], [...A[1], yl], [m, l0 - 0.3, yl + 0.85], C.stucco); kit.tri([...A[2], yl], [...A[3], yl], [m, l1 + 0.3, yl + 0.85], C.stucco);
}

/* ---------------------------------------------------------------- the train shed */

/**
 * The shed: a 65 ft nave on iron columns with a louvred monitor, lower aisles either side on
 * posts, hipped at both ends, open to the walk. Ten tracks. Section from the survey photographs
 * of 1976 (HAER IL-6) and the 1906 Sanborn sheet; lengths and platform places reconstructed.
 */
export function drawShed(kit, length = 180) {
  const { n, w, e, side, edge, eave, mon, monEave, ridge, half, mid } = SHED, s = n - length, bays = Math.max(2, Math.round((length - 12) / (kit.light ? 12.2 : 6.1)));
  const nv0 = n - 5.4, nv1 = s + 5.4, step = (nv0 - nv1) / bays, m = C.shedRoof, over = 0.75, ew = w - over, ee = e + over;
  const quad = (a, b, c, d) => kit.quad(a, b, c, d, m);
  // nave roof, hipped to the monitor at both ends
  const hipN = nv0 - 6.3, hipS = nv1 + 6.3, yE = eave - 0.35, f0 = nv0 + over, f1 = nv1 - over, mw = mid - half, me = mid + half;
  quad([ee, f1, yE], [ee, f0, yE], [me, hipN, mon], [me, hipS, mon]); quad([ew, f0, yE], [ew, f1, yE], [mw, hipS, mon], [mw, hipN, mon]);
  quad([ee, f0, yE], [ew, f0, yE], [mw, hipN, mon], [me, hipN, mon]); quad([ew, f1, yE], [ee, f1, yE], [me, hipS, mon], [mw, hipS, mon]);
  // louvred monitor
  const L = kit.wall([[me, hipS], [me, hipN], [mw, hipN], [mw, hipS]], { closed: true });
  for (let y = mon + 0.18; y < monEave - 0.1; y += kit.light ? 0.5 : 0.24) L.poly([[0, y - 0.08, 0.06], [L.length, y - 0.08, 0.06], [L.length, y + 0.08, -0.03], [0, y + 0.08, -0.03]], C.timber);
  L.box(0, L.length, mon - 0.05, mon + 0.08, -0.05, 0.08, C.timber); L.box(0, L.length, monEave - 0.1, monEave + 0.05, -0.05, 0.08, C.timber);
  kit.fine(() => { for (let i = 0, k = Math.round(L.length / 1.5); i < k; i++) L.box((i + 0.5) * L.length / k - 0.06, (i + 0.5) * L.length / k + 0.06, mon, monEave, -0.05, 0.08, C.timber); });
  const o = 0.8, r0 = hipN - 3.2, r1 = hipS + 3.2, me2 = me + o, mw2 = mw - o, yM = monEave - 0.1;
  quad([me2, hipS - o, yM], [me2, hipN + o, yM], [mid, r0, ridge], [mid, r1, ridge]); quad([mw2, hipN + o, yM], [mw2, hipS - o, yM], [mid, r1, ridge], [mid, r0, ridge]);
  kit.tri([me2, hipN + o, yM], [mw2, hipN + o, yM], [mid, r0, ridge], m); kit.tri([mw2, hipS - o, yM], [me2, hipS - o, yM], [mid, r1, ridge], m);
  kit.fine(() => { for (let v = r0 - 12; v > r1; v -= 24) { kit.box(mid, v, 1.5, 1.5, ridge - 0.5, ridge + 1.3, C.timber, { top: null }); kit.gable([mid - 1.05, v - 1.0], [mid + 1.05, v - 1.0], [mid + 1.05, v + 1.0], [mid - 1.05, v + 1.0], ridge + 1.15, ridge + 2.2, m, { ends: C.timber }); } });
  // aisles
  const x0 = W1 - 0.5, hw = (u) => edge + (side - edge) * (u - W1) / (w - W1), hE = (u) => side - (side - edge) * (u - e) / (BAG.w - e), cut = MAIL.s - 0.55, bagS = Math.max(s, BAG.s);
  quad([MAIL.e, n, hw(MAIL.e)], [MAIL.e, cut, hw(MAIL.e)], [w, cut, side], [w, n, side]);
  quad([x0, cut, hw(x0)], [x0, s, hw(x0)], [w, s, side], [w, cut, side]);
  quad([BAG.w, WING.s, hE(BAG.w)], [BAG.w, n, hE(BAG.w)], [e, n, side], [e, WING.s, side]); quad([BAG.w, bagS, hE(BAG.w)], [BAG.w, WING.s, hE(BAG.w)], [e, WING.s, side], [e, bagS, side]);
  if (bagS > s) quad([14.9, s, hE(14.9)], [14.9, bagS, hE(14.9)], [e, bagS, side], [e, s, side]);
  // ends of the nave: a lean-to against the head house and one over the throat
  quad([e, n, 6.2], [w, n, 6.2], [w, nv0, side], [e, nv0, side]); quad([w, s, 6.4], [e, s, 6.4], [e, nv1, side], [w, nv1, side]);
  for (const u of [w, e]) { kit.tri([u, n, 6.2], [u, nv0, side], [u, n, side], C.sheet); kit.tri([u, s, 6.4], [u, s, side], [u, nv1, side], C.sheet); } // cheeks where the lean-tos drop below the aisles
  // clerestory: corrugated dado, open lights over it
  const CL = kit.wall([[e, nv1], [e, nv0], [w, nv0], [w, nv1]], { closed: true });
  CL.box(0, CL.length, side - 0.12, side + 0.12, -0.12, 0.12, C.timber, { back: true }); CL.rect(0, CL.length, side + 0.12, side + 0.85, 0.02, C.sheet); CL.box(0, CL.length, side + 0.85, side + 0.95, -0.05, 0.06, C.timber, { back: true }); CL.box(0, CL.length, eave - 0.25, eave - 0.03, -0.1, 0.1, C.timber, { back: true });
  kit.fine(() => { for (let i = 0, k = Math.round(CL.length / 1.52); i < k; i++) CL.box((i + 0.5) * CL.length / k - 0.05, (i + 0.5) * CL.length / k + 0.05, side, eave - 0.1, -0.06, 0.08, C.timber, { back: true }); });
  const postW = -31.95, postE = 12.05;
  for (let i = 0; i <= bays; i++) {
    const v = nv0 - i * step;
    for (const [u, k] of [[w, 1], [e, -1]]) {
      // two channels laced together
      if (kit.light) kit.box(u, v, 0.36, 0.3, 0, eave - 0.1, C.iron, { top: null });
      else { for (const j of [-0.15, 0.15]) kit.box(u, v + j, 0.34, 0.07, 0, eave - 0.1, C.iron, { top: null }); for (let y = 0.3; y < side - 0.3; y += 0.62) for (const j of [-0.16, 0.16]) kit.quad([u + j, v - 0.14, y], [u + j, v + 0.14, y + 0.52], [u + j, v + 0.14, y + 0.6], [u + j, v - 0.14, y + 0.08], C.iron); }
      kit.bar([u, v, side + 0.5], [u - k * over * 1.1, v, eave - 0.4], 0.06, C.timber); kit.bar([u, v, eave - 1.7], [u + k * 1.7, v, eave - 0.05], 0.08, C.timber);
    }
    if (v < hipN + 0.1 && v > hipS - 0.1) {
      // main truss: timber rafters and tie, iron rods
      for (const k of [-1, 1]) {
        const out = mid + k * 9.8, q = mid + k * half;
        kit.bar([out, v, eave - 0.1], [q, v, mon - 0.15], 0.13, C.timber); kit.bar([q, v, eave], [q, v, monEave], 0.09, C.timber); kit.bar([mid + k * (half + 0.7), v, monEave - 0.25], [mid, v, ridge - 0.15], 0.08, C.timber);
        kit.fine(() => { kit.bar([mid + k * 6.5, v, eave], [mid + k * 6.5, v, 11.5], 0.07, C.timber); kit.bar([q, v, mon - 0.2], [mid + k * 6.5, v, eave], 0.022, C.iron, 3); kit.bar([q, v, mon - 0.2], [mid - k * half, v, eave], 0.022, C.iron, 3); });
      }
      kit.bar([w, v, eave], [e, v, eave], 0.11, C.timber); kit.bar([mw, v, mon - 0.15], [me, v, mon - 0.15], 0.1, C.timber);
    }
    // aisle trusses and posts
    if (v < cut) { kit.box(postW, v, 0.26, 0.26, 3.0, hw(postW), C.timber); kit.bar([postW, v, edge - 0.15], [w, v, side - 0.15], 0.1, C.timber); kit.bar([postW, v, edge], [w, v, edge], 0.1, C.timber); kit.fine(() => kit.bar([(postW + w) / 2, v, edge], [(postW + w) / 2, v, 6], 0.06, C.timber)); }
    else { kit.bar([MAIL.e, v, hw(MAIL.e) - 0.18], [w, v, side - 0.15], 0.1, C.timber); }
    kit.box(postE, v, 0.26, 0.26, 0, hE(postE) - 0.05, C.timber); const end = v > bagS ? BAG.w : 14.9; kit.bar([e, v, side - 0.15], [end, v, hE(end) - 0.15], 0.1, C.timber); kit.bar([e, v, 5.3], [postE, v, 5.3], 0.1, C.timber);
  }
  // street wall on Custom House Place, panelled between piers
  const SW = kit.wall([[W1, MAIL.s], [W1, s]]), SI = kit.wall([[W1 + 0.34, s], [W1 + 0.34, MAIL.s]]);
  if (-s + MAIL.s > 1) {
    skin(kit, SW, { y1: 3.05 }, C.common, []); skin(kit, SI, { y1: 3.05 }, C.common, []); kit.flat(box(W1 - 0.06, s, W1 + 0.4, MAIL.s), 3.1, C.graniteLt); SW.box(0, SW.length, 2.9, 3.1, 0, 0.08, C.graniteLt);
    for (let i = 0, k = Math.round(SW.length / 4.6); i <= k; i++) { const c = Math.min(SW.length - 0.25, Math.max(0.25, i * SW.length / k)); SW.pier(c, 0.5, 0, 2.9, 0.12, C.common); }
  }
  // tracks, platforms, concourse
  const deep = 62, tracks = [[-29.5, deep], [-25.3, deep], [-19.5, 24], [-14.3, 24], [-9.5, 24], [-5.9, 24], [-1.1, 24], [6.0, 24], [9.9, 24], [14.3, 46]];
  for (const [u, from] of tracks) {
    if (-from < s + 4) continue;
    for (const k of [-0.72, 0.72]) kit.box(u + k, (s - from) / 2, 0.08, -s - from, 0, 0.14, C.rail);
    kit.box(u, (s - from) / 2, 2.5, -s - from, -0.01, 0.045, K.gravel);
    kit.fine(() => { for (let v = -from - 0.4; v > s; v -= 1.5) kit.quad([u - 1.2, v - 0.11, 0.08], [u + 1.2, v - 0.11, 0.08], [u + 1.2, v + 0.11, 0.08], [u - 1.2, v + 0.11, 0.08], C.timber); });
    kit.box(u, -from, 2.2, 0.5, 0, 0.95, C.timber);
  }
  const plat = (u0, u1, from, y = 0.24) => kit.prism(box(u0, s + 2, u1, -from), 0, y, C.plank, { top: C.plank });
  plat(-28.15, -26.65, deep); plat(-23.9, -20.9, deep); plat(-18.1, -15.7, 24); plat(-12.95, -10.85, 24); plat(-4.55, -2.45, 24); plat(0.3, 4.6, 24); plat(7.35, 8.55, 24);
  kit.prism(box(15.75, Math.max(s + 2, BAG.s), BAG.w - 0.02, -46), 0, 0.85, C.plank, { top: C.plank });
  kit.prism([[MAIL.e, BACK - 0.05], [MAIL.e, -23.4], [WING.w, -23.4], [WING.w, BACK - 0.05]], 0, 0.06, C.paving, { top: C.paving });
}

export function draw(kit, place = {}) {
  eastPavilion(kit); westPavilion(kit); middle(kit); porch(kit); tower(kit); canopy(kit);
  eastWing(kit); baggage(kit); mailWing(kit);
  const shed = place.shed_m ?? 180; if (shed > 0) drawShed(kit, shed);
}
