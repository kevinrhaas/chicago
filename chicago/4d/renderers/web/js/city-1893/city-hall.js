// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The City Hall and Cook County Court House, 1877-1885, James J. Egan: two halves back to back
 * on the block of Washington, Clark, Randolph and LaSalle, joined by a rotunda across a court.
 *
 * Plan: the 1906 Sanborn sheet (City Hall half) and the 1886 Robinson atlas (both halves, the
 * rotunda). Sizes: one joint camera fit of six photographs (docs/RESEARCH/worlds-fairs/1893/
 * city/CITY-HALL-COUNTY-BUILDING-1893.md). Each half is drawn once, in a frame centred on it
 * with +x toward its own street; the west half is the same drawing turned half round.
 */
import { mat, FAMILY, offsetRing } from '../city-kit-1893.js';

// Plan, metres. Depths z are measured out from the faces of the corner piers.
const HC = 19.55, DS = 53.27, VM = 56.9;
const PIER = { c: [47.86, 50.81], p: [36.73, 39.74] };        // the two piers of a street-front pavilion
const BAY = [18.4, 28.21], TOWER = 11.3, PORT = [6.57, 10.24], CORNER = 51.65, ZB = -1.6, ZW = -2.1, ZE = -2, ZR = -3.2, ZP = 2.12;
const END = { o: 17.31, i: 14.19, so: 8.32, si: 6.59, pi: 2.84, z: 2.64 };
// Heights: belt, impost, first cornice, pedestal cap, capital top, second cornice, attic cornice, parapet.
const Y = { base: 1.47, belt: 4.81, imp: 10.5, c1: 12.26, ped: 14.2, cap: 25.03, c2: 27.55, a0: 33.6, c3: 35.35, par: 37.1 };

export function draw(full) {
  const kit = full.light ? plainer(full) : full;
  // Limestone both, the County's softer and paler, the City's darker and harder; soot on each.
  const county = stone('#7f7d76', '#a19f97', '#5b5953', '#716f67');
  county.foot = [mat('#7a7770', FAMILY.carved), mat('#827f77', FAMILY.carved)]; // the entrance piers stand on a darker, dressed base (1898)
  const city = stone('#6a6963', '#827f78', '#504f49', '#5d5c55');
  kit.at(97.89 - 3.95 - HC, VM, 0, () => half(kit, { ...county, cable: true }, { statues: true, balusters: true }));
  kit.at(3.95 + HC, VM, 180, () => half(kit, city, { statues: false, balusters: false }));
  rotunda(kit, county);
}

/** At light detail every moulding is drawn from three points of its profile: foot, widest, top. */
function plainer(kit) {
  return { ...kit, wall: (...a) => {
    const W = kit.wall(...a), full = W.moulding;
    W.moulding = (s0, s1, p, m, o) => { const k = p.reduce((b, q, i) => (q[1] >= p[b][1] ? i : b), 0); if (s1 - s0 < 3.4) return W.rect(s0, s1, p[0][0], p[p.length - 1][0], p[k][1], m); const [y0, z0] = p[0], [y1, z1] = p[k]; return full(s0, s1, [p[0], [Math.max(y0 + 0.01, y1 - 0.75 * (z1 - z0) - 0.1), z0], p[k], ...(k < p.length - 1 ? [p[p.length - 1]] : [])], m, { caps: false, ...o }); };
    W.box = (s0, s1, y0, y1, z0, z1, m) => { W.rect(s0, s1, y0, y1, z1, m); if (z1 - z0 > 0.5) for (const s of [s0, s1]) W.poly(s === s0 ? [[s, y0, z0], [s, y0, z1], [s, y1, z1], [s, y1, z0]] : [[s, y0, z1], [s, y0, z0], [s, y1, z0], [s, y1, z1]], m); };
    return W;
  } };
}
const stone = (wall, trim, dark, leaf) => ({
  wall: mat(wall, FAMILY.carved), smooth: mat(shade(trim, 0.84), FAMILY.carved), trim: mat(trim, FAMILY.carved), dark: mat(dark, FAMILY.carved), leaf: mat(leaf, FAMILY.carved),
  foot: [mat(trim, FAMILY.carved), mat(shade(trim, 1.05), FAMILY.carved)],
  rock: [0.9, 1, 1.08, 0.96].map((k) => mat(shade(wall, k), FAMILY.rock)), ash: [0.92, 1.03, 0.97, 1.07].map((k) => mat(shade(wall, k), FAMILY.carved)),
  joint: mat('#262521', FAMILY.carved), soot: mat('#3e3c37', FAMILY.carved), black: mat('#33322d', FAMILY.carved), low: mat(shade(wall, 0.9), FAMILY.carved), lowTrim: mat(shade(trim, 0.94), FAMILY.carved),
});
const shade = (hex, k) => '#' + [1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k)).toString(16).padStart(2, '0')).join('');
const GRANITE = mat('#c2c0ba', FAMILY.carved), GRANITE2 = mat('#8a8881', FAMILY.carved), SASH = mat('#3f3a32', FAMILY.signpaint), COURT = mat('#978b76', FAMILY.brick), UNBUILT = mat('#6a665d', FAMILY.carved), INFILL = mat('#bdb8ac', FAMILY.carved);
const DARK = mat('#1d1b19', FAMILY.signpaint), IRON = mat('#2b2c2e', FAMILY.iron), LEAD = mat('#5d5b56', FAMILY.iron);

/** Mirror a run of [z, v] points about the centre line. */
const both = (pts) => [...pts.map(([z, v]) => [z, -v]).reverse(), ...pts];

/** `v0` is where the run starts on the court side: short of the unfinished panel where there is one. */
function outline(front, end, v0 = 46.2) {
  const f = both(front).map(([z, v]) => [HC + z, v]), e = both(end);
  const south = e.map(([z, x]) => [x, -DS - z]), north = e.map(([z, x]) => [-x, DS + z]);
  return [[-HC - ZB, -v0], [-HC - ZB, -CORNER], ...south, ...f, ...north, [-HC - ZB, CORNER], [-HC - ZB, v0]];
}

function half(kit, st, { statues, balusters }) {
  const { light, M } = kit;
  const F = kit.wall([[HC, -60], [HC, 60]]), S = kit.wall([[-30, -DS], [30, -DS]]), N = kit.wall([[30, DS], [-30, DS]]);
  const low = { ...st, trim: st.lowTrim };
  const Q = kit.wall([[HC + ZP - 1.5, -60], [HC + ZP - 1.5, 60]]); // the line the portico's piers stand on
  const face = (W, mid) => ({ W, mid });
  const A = face(F, 60), ends = [face(S, 30), face(N, 30)];

  /* ---- the entablatures run round every break of the plan ---- */
  const main = outline(
    [[ZP, PORT[1]], [-2, PORT[1]], [-2, TOWER], [ZR, TOWER], [ZR, BAY[0]], [-1.84, BAY[0]], [-1.84, BAY[1]], [ZR, BAY[1]], [ZR, PIER.p[0]], [0, PIER.p[0]], [0, PIER.p[1]], [ZE, PIER.p[1]], [ZE, PIER.c[0]], [0, PIER.c[0]], [0, PIER.c[1]], [ZB, PIER.c[1]], [ZB, CORNER]],
    [[END.z, END.si], [0, END.si], [0, END.so], [ZE, END.so], [ZE, END.i], [0, END.i], [0, END.o], [-1.62, END.o]], statues ? 50.3 : 46.2);
  const R = kit.wall(main), L = R.length;
  R.moulding(0, L, [[Y.imp, 0], [Y.imp + 0.12, 0.05], [11.35, 0.05]], st.cable ? st.soot : st.wall); R.moulding(0, L, [[11.35, 0.05], [11.45, 0.2], [11.62, 0.28], [11.7, 0.8]], st.soot); R.moulding(0, L, [[11.7, 0.8], [11.95, 0.86], [Y.c1, 1.0], [Y.c1 + 0.06, 0]], st.trim);
  if (light) R.moulding(0, L, [[Y.cap, 0.04], [27.3, 1.11], [Y.c2 + 0.07, 0]], st.trim);
  else {
    R.moulding(0, L, [[Y.cap, 0.02], [25.32, 0.05], [25.33, 0.1], [25.62, 0.13], [25.64, 0.22], [25.8, 0.24], [25.82, 0.02]], st.trim);
    R.moulding(0, L, [[25.82, 0.02], [26.34, 0.02], [26.38, 0.1], [26.56, 0.12], [26.58, 0.26], [26.98, 0.28], [27.0, 0.9]], st.dark);
    R.moulding(0, L, [[27.0, 0.9], [27.19, 0.9], [27.19, 0.94]], st.trim);
    R.moulding(0, L, [[27.19, 0.94], [27.26, 0.95], [27.34, 1.0], [27.42, 1.1]], st.soot);
    R.moulding(0, L, [[27.42, 1.11], [Y.c2, 1.11], [Y.c2 + 0.07, 0]], st.trim);
  }
  kit.fine(() => {
    row(R, 0, L, 1.05, (s) => R.box(s - 0.17, s + 0.17, 11.46, 11.7, 0.2, 0.74, st.trim));
    if (st.cable) R.at.slice(1).forEach((b, i) => { // the vine over the windows and the arched entrances
      const a = R.at[i], l = b - a, c = (a + b) / 2, h = l > 12.5 && l < 14 ? 2.6 : l > 9 && l < 10.5 ? l / 2 - 1.5 : l > 4.5 && l < 9 ? l / 2 - 0.15 : 0;
      if (h) vine(R, c - h, c + h, 10.74, 11.34, 0.03, st.trim);
    });
    row(R, 0, L, 0.84, (s) => R.moulding(s - 0.16, s + 0.16, [[26.5, 0.1], [26.52, 0.36], [26.68, 0.44], [26.76, 0.72], [26.98, 0.84], [27.0, 0.2]], st.leaf));
    row(R, 0, L, 0.36, (s) => { R.rect(s - 0.11, s + 0.11, 26.38, 26.54, 0.22, st.trim); R.poly([[s - 0.11, 26.38, 0.1], [s + 0.11, 26.38, 0.1], [s + 0.11, 26.38, 0.22], [s - 0.11, 26.38, 0.22]], st.soot); });
  });
  const close = [...main];
  for (const y of [Y.c1 + 0.06, Y.c2 + 0.07]) kit.flat(close, y, LEAD);
  for (const y of [Y.imp, Y.cap]) kit.flat(close, y, st.dark, { down: true });

  /* ---- walls and windows, storey by storey ---- */
  const plain = (X, a, b, z) => { for (const k of [-1, 1]) X.W.rect(X.mid + Math.min(k * a, k * b), X.mid + Math.max(k * a, k * b), 0, Y.c2, z, st.dark); };
  const bay = (X, a, b, z, n, gap, o = {}) => {
    for (const side of o.centre ? [1] : [-1, 1]) {
      const s0 = X.mid + (o.centre ? a : Math.min(side * a, side * b)), s1 = X.mid + (o.centre ? b : Math.max(side * a, side * b)), c = (s0 + s1) / 2;
      windows(kit, st, X.W, s0, s1, z, Array.from({ length: n }, (_, i) => c + (i - (n - 1) / 2) * gap), o);
    }
  };
  bay(A, PIER.p[1] - 0.05, PIER.c[0] + 0.3, ZW, 3, 2.75);
  plain(A, PIER.c[0], CORNER, ZB - 0.2);
  bay(A, BAY[1] - 0.05, PIER.p[0], ZR, 3, 2.7, { curved: true });
  bay(A, BAY[0], BAY[1], -2.9, 2, 3.3, { pediments: true });
  bay(A, TOWER - 0.05, BAY[0], ZR, 2, 2.65, {});
  bay(A, -TOWER, TOWER, -2, 3, 4.85, { centre: true, portico: true });
  for (const X of ends) {
    bay(X, END.so, END.i + 0.3, ZW, 2, 2.65, { pediments: true, shift: -0.15 });
    plain(X, END.i, HC + ZB, -1.82);
    bay(X, -END.so, END.so, -1.62, 3, 2.3, { centre: true, loggia: true });
  }
  // the sides of the breaks
  const jog = (X, s, z0, z1, y0 = 0, y1 = Y.c2) => { for (const k of [-1, 1]) X.W.poly([[X.mid + k * s, y0, z0], [X.mid + k * s, y0, z1], [X.mid + k * s, y1, z1], [X.mid + k * s, y1, z0]], st.wall); };
  jog(A, PIER.p[0], ZR, ZW); jog(A, PIER.c[0] + 0.3, ZW, ZB); for (const X of ends) jog(X, END.i + 0.3, ZW, -1.62);

  /* ---- piers, pedestals and columns ---- */
  for (const k of [-1, 1]) {
    const at = (X, a, b) => { const p = X.mid + k * a, q = X.mid + k * b; return [Math.min(p, q), Math.max(p, q)]; };
    for (const [a, b] of [PIER.c, PIER.p]) order(kit, st, F, ...at(A, a, b), 0, ZW - 0.05, [0.97, 2.02], { reach: a === PIER.c[0] ? 0.48 : 0 });
    order(kit, st, Q, ...at(A, ...PORT), 1.5, 0, [0.95, 2.72], { smooth: true });
    order(kit, st, Q, ...at(A, 2.0, 3.72), 1.5, 0, [0.86], { smooth: true });
    order(kit, st, F, ...at(A, 9.1, PORT[1]), -1.05, -2, [], { smooth: true, square: true });
    for (const [a, b] of [[BAY[0], BAY[0] + 1.25], [BAY[1] - 1.25, BAY[1]]]) order(kit, st, F, ...at(A, a, b), -1.84, ZR, [], statues ? { engaged: true } : { square: true });
    for (const X of ends) {
      order(kit, st, X.W, ...at(X, END.i, END.o), 0, ZW - 0.05, [1.02, 2.1], { reach: 0.4 });
      order(kit, st, X.W, ...at(X, END.si, END.so), 0, ZW - 0.05, [0.9]);
      order(kit, st, X.W, ...at(X, END.pi, END.si), END.z, -1.62, [0.95, 2.72], { smooth: true, side: true });
      if (balusters) { const [a, b] = at(X, END.so, END.i); balustrade(kit, st, X.W, a, b, Y.c1, 13.4, -0.45); }
      const [a, b] = at(X, END.so, END.i); rail(kit, X.W, a, b, 0.05);
    }
    if (balusters) { const [a, b] = at(A, PIER.p[1], PIER.c[0]); balustrade(kit, st, F, a, b, Y.c1, 13.4, -0.45); }
    { const [a, b] = at(A, PIER.p[1], PIER.c[0]); rail(kit, F, a, b, 0.05); }
    // quoined corner of the pavilion, and the quoined tower beside the portico
    const t = pierWall(kit, F, ...at(A, 10.35, TOWER), -1.9, ZR);
    if (kit.light) t.rect(0, t.length, 0, Y.cap, 0, st.wall); else { courses(kit, low, t, { top: false }); t.rect(0, t.length, 9.56, Y.imp, 0, st.low); quoins(kit, st, t, Y.c1, Y.cap, { mid: 19.95 }); }
  }
  if (balusters) for (const k of [-1, 1]) { const a = A.mid + k * 19.6, b = A.mid + k * 27; balustrade(kit, st, F, Math.min(a, b), Math.max(a, b), Y.c1, 13.15, -1.9); }
  for (const C of corners(kit)) {
    if (kit.light) { C.rect(0, C.length, 0, Y.cap, 0, st.wall); continue; }
    courses(kit, low, C); quoins(kit, st, C, Y.c1, Y.cap, { mid: 19.95 });
    for (const q of [-0.19, 0.16]) C.rect(C.at[1] + q, C.at[1] + q + 0.03, Y.base, 9.56, 0.075, st.joint); // a narrow block each side of the angle
  }

  /* ---- the two entrances ---- */
  steps(kit, st, F, A.mid);
  portals(kit, st, ends);
  for (const X of ends) balustrade(kit, st, X.W, X.mid - END.pi, X.mid + END.pi, Y.c1, Y.ped, END.z - 0.45);
  for (const [a, b] of [[-PORT[0], -3.72], [-2, 2], [3.72, PORT[0]]]) balustrade(kit, st, F, A.mid + a, A.mid + b, Y.c1, Y.ped, ZP - 0.45);

  attic(kit, st, { A, ends, statues, main });
  court(kit, st, statues);
}

/** Points along a run, evenly `gap` apart. */
function row(W, s0, s1, gap, put) { const n = Math.max(1, Math.round((s1 - s0) / gap)); for (let i = 0; i < n; i++) put(s0 + (i + 0.5) * (s1 - s0) / n); }
/** The four corners of a half, each a narrow return between its two piers. */
function corners(kit) {
  const x = HC + ZB, c = CORNER, a = 0.68, b = 0.86;
  return [[[x - a, -c], [x, -c], [x, b - c]], [[x, c - b], [x, c], [x - a, c]], [[-x, b - c], [-x, -c], [a - x, -c]], [[a - x, c], [-x, c], [-x, c - b]]].map((p) => kit.wall(p));
}

/* ---- a pier's own surface: side, front and side as one path, so courses and mouldings turn its corners ---- */
function pierWall(kit, W, s0, s1, z, zb) {
  const at = (s, d) => W.point(s, 0, d).slice(0, 2);
  return kit.wall([at(s0, zb), at(s0, z), at(s1, z), at(s1, zb)]);
}
const faces = (P) => P.at.slice(1).map((b, i) => [P.at[i], b]).filter(([a, b]) => b - a > 0.12);
/** One drafted block: its face at `z`, margins sloping back by `e`; no margin where it turns a corner. */
function block(P, l, r, y0, y1, z, e, m, el = e, er = e) {
  P.rect(l + el, r - er, y0 + e, y1 - e, z, m);
  P.poly([[l, y0, z - e], [r, y0, z - e], [r - er, y0 + e, z], [l + el, y0 + e, z]], m);
  P.poly([[l + el, y1 - e, z], [r - er, y1 - e, z], [r, y1, z - e], [l, y1, z - e]], m);
  if (el) P.poly([[l, y0, z - e], [l + el, y0 + e, z], [l + el, y1 - e, z], [l, y1, z - e]], m);
  if (er) P.poly([[r - er, y0 + e, z], [r, y0, z - e], [r, y1, z - e], [r - er, y1 - e, z]], m);
}
/** A course of blocks round every face of the path; `odd` shifts the joints. */
function course(P, y0, y1, z, e, tones, size, odd) {
  faces(P).forEach(([a, b], f) => {
    const n = Math.max(1, Math.round((b - a) / size)), cuts = Array.from({ length: n + 1 }, (_, i) => i / n);
    if (odd && n > 1) { for (let i = 1; i < n; i++) cuts[i] -= 0.5 / n; cuts.splice(n, 0, 1 - 0.5 / n); }
    for (let i = 0; i < cuts.length - 1; i++) {
      const l = a + (b - a) * cuts[i] + (i ? 0.035 : 0), r = a + (b - a) * cuts[i + 1] - (i < cuts.length - 2 ? 0.035 : 0);
      block(P, l, r, y0, y1, z, e, tones[(i * 3 + f * 2 + Math.round(y0 * 7)) % tones.length], i ? e : 0, i < cuts.length - 2 ? e : 0);
    }
  });
}
/**
 * The rusticated storeys, as the 1889 and 1884 plates show them on every face of a pier: a plinth,
 * four quarry-faced courses, the belt, then blocks, a band, blocks, a panel, blocks, a band, blocks,
 * the carved vine and the impost. The County's bands and panels are cut with cable and rings, the City's are plain.
 */
const ROCK = [[1.58, 2.24], [2.3, 2.96], [3.02, 3.68], [3.74, 4.34]];
const COURSES = [[5.0, 5.5, 2], [5.6, 6.1, 1], [6.2, 6.7, 2], [6.8, 7.74, 3], [7.84, 8.34, 2], [8.44, 8.94, 1], [9.04, 9.54, 2]];
function courses(kit, st, P, { smooth = false, top = true } = {}) {
  const L = P.length;
  P.rect(0, L, 0, Y.imp, -0.14, st.joint);
  P.moulding(0, L, [[0, 0.1], [Y.base - 0.1, 0.1], [Y.base, 0.04], [Y.base + 0.02, -0.1]], smooth ? st.foot[0] : st.low, { caps: false });
  if (smooth) { P.moulding(0, L, [[0, 0.22], [0.62, 0.22], [0.72, 0.1]], st.foot[0], { caps: false }); course(P, 1.5, 2.9, 0.02, 0.02, st.foot, 3, 0); course(P, 2.93, 4.36, 0, 0.02, st.foot, 3, 0); }
  else ROCK.forEach(([a, b], i) => course(P, a, b, 0.1, 0.13, st.rock, 1.45, i % 2));
  P.moulding(0, L, [[4.35, -0.02], [4.45, 0.1], [4.72, 0.18], [Y.belt, 0.12], [Y.belt + 0.06, -0.1]], st.trim, { caps: false });
  for (const [a, b, kind] of COURSES) {
    if (kind === 2) course(P, a + 0.01, b - 0.03, 0.0, 0.06, st.ash, 1.45, 0);
    else if (kind === 1) {
      P.moulding(0, L, [[a, -0.1], [a, -0.01], [a + 0.1, 0.07], [b - 0.1, 0.07], [b, -0.01], [b, -0.1]], st.trim, { caps: false });
      if (st.cable) for (const [l, r] of faces(P)) row(P, l, r, 0.27, (s) => P.poly([[s - 0.13, a + 0.06, 0.075], [s - 0.01, a + 0.06, 0.13], [s + 0.13, b - 0.06, 0.13], [s + 0.01, b - 0.06, 0.075]], st.wall));
    } else {
      P.moulding(0, L, [[a, -0.1], [a, 0.0], [a + 0.08, 0.06], [b - 0.08, 0.06], [b, 0.0], [b, -0.1]], st.trim, { caps: false });
      for (const [l, r] of faces(P)) {
        if (r - l < 0.7) continue;
        P.rect(l + 0.14, r - 0.14, a + 0.19, b - 0.19, 0.065, st.joint);
        if (!st.cable) block(P, l + 0.2, r - 0.2, a + 0.25, b - 0.25, 0.12, 0.04, st.ash[1]);
        else row(P, l + 0.18, r - 0.18, 0.36, (s) => boss(P, s, (a + b) / 2, 0.17, 0.065, 0.16, st.trim));
      }
    }
  }
  if (!top) return;
  P.rect(0, L, 9.56, 10.14, -0.05, st.black);
  for (const [l, r] of faces(P)) vine(P, l + 0.04, r - 0.04, 9.6, 10.12, -0.05, st.trim);
  P.moulding(0, L, [[10.12, -0.05], [10.18, 0.1], [10.34, 0.14], [10.36, 0.2], [Y.imp - 0.02, 0.24], [Y.imp, 0.05]], st.trim, { caps: false });
}
/** A carved boss: eight petals round a raised middle. */
function boss(P, s, y, r, z0, z1, m) {
  const at = (k) => [s + r * Math.cos(k * Math.PI / 4), y + r * Math.sin(k * Math.PI / 4), z0];
  for (let k = 0; k < 8; k++) P.poly([at(k), at(k + 1), [s, y, z1]], m);
}
/**
 * One carved leaf, seven triangles: it swells from its foot, is broadest near the top, and its tip
 * rolls over toward you. `put(a, b, c)` gives the place of a point across, up and out.
 */
function frond(kit, put, w, h, out, m, lean = 0) {
  const p = (a, b, c) => put(a * w + lean * b * h, b * h, c * out), B0 = p(-0.34, 0, 0.05), B1 = p(0.34, 0, 0.05), R = p(0, 0.5, 0.42), S0 = p(-0.52, 0.68, 0.3), S1 = p(0.52, 0.68, 0.3), T = p(0, 1, 0.8), D = p(0, 0.76, 1.05);
  kit.tri(B0, B1, R, m); kit.tri(B0, R, S0, m); kit.tri(B1, S1, R, m); kit.tri(S0, R, D, m); kit.tri(R, S1, D, m); kit.tri(S0, D, T, m); kit.tri(D, S1, T, m);
}
const onWall = (P, s, y, z) => (a, b, c) => P.point(s + a, y + b, z + c);
/** A running vine: scrolls that curl up and down by turns, each about a flower, with a leaf between them. */
function vine(P, s0, s1, y0, y1, z, m) {
  const h = y1 - y0, n = Math.max(1, Math.round((s1 - s0) / (h * 0.92))), p = (s1 - s0) / n, r = Math.min(h * 0.5, p * 0.56);
  for (let i = 0; i < n; i++) {
    const d = i % 2 ? -1 : 1, c = s0 + (i + 0.5) * p, y = (y0 + y1) / 2, at = (k, q, e) => { const a = (-0.35 + k * 0.27) * Math.PI; return [c + q * Math.cos(a), y + d * q * Math.sin(a), z + e]; };
    for (let k = 0; k < 6; k++) { const a = r * (1 - k * 0.06), b = r * (1 - (k + 1) * 0.06), t = [at(k, a, 0.015), at(k + 1, b, 0.015), at(k + 1, b * 0.66, 0.085), at(k, a * 0.66, 0.085)]; P.poly(d > 0 ? t : t.reverse(), m); }
    const q = (a, b, e) => [c + a * r * 0.42, y + b * r * 0.42, z + e], A = [q(-1, -0.2, 0.02), q(0.2, -1, 0.02), q(1, 0.2, 0.02), q(-0.2, 1, 0.02)], C = q(0, 0, 0.11);
    for (let k = 0; k < 4; k++) P.poly([A[k], A[(k + 1) % 4], C], m);
    if (i) { const e = c - p / 2, l = [[e - p * 0.2, y - d * h * 0.06, z + 0.02], [e + p * 0.06, y - d * h * 0.46, z + 0.03], [e + p * 0.22, y - d * h * 0.1, z + 0.02], [e + p * 0.02, y - d * h * 0.14, z + 0.1]]; for (const t of [[l[0], l[1], l[3]], [l[1], l[2], l[3]], [l[2], l[0], l[3]]]) P.poly(d > 0 ? t : t.reverse(), m); }
  }
}

/** Upper-storey coursing round a path: pairs of thin blocks with a deep joint under each pair. */
function quoins(kit, st, P, y0, y1, { z = 0.1, h = 0.92, mid = null } = {}) {
  const L = P.length;
  if (kit.light) { P.rect(0, L, y0, y1, 0.02, st.wall); return; }
  P.rect(0, L, y0, y1, z - 0.13, st.joint);
  const run = (a, b) => { const n = Math.max(1, Math.round((b - a) / h)), g = (b - a) / n; for (let i = 0; i < n; i++) for (const k of [0, 1]) { const l = a + (i + k * 0.48) * g + (k ? 0 : 0.07), t = a + (i + 0.48 + k * 0.52) * g - (k ? 0.03 : 0); P.moulding(0, L, [[l, z - 0.13], [l, z - 0.05], [l + 0.05, z], [t - 0.05, z], [t, z - 0.05], [t, z - 0.13]], st.ash[(i * 2 + k) % 4], { caps: false }); } };
  if (mid === null) return run(y0, y1);
  // half way up, a sunk panel under a little cornice breaks the blocks (1898 and 1889 plates)
  run(y0, mid - 1.35); run(mid + 0.16, y1);
  P.moulding(0, L, [[mid - 1.35, z - 0.1], [mid - 1.32, z + 0.06], [mid - 1.2, z + 0.06], [mid - 1.14, z - 0.06], [mid - 0.2, z - 0.06], [mid - 0.16, z + 0.02], [mid - 0.04, z + 0.14], [mid + 0.08, z + 0.16], [mid + 0.12, z - 0.1]], st.trim, { caps: false });
}

/**
 * One pier of the order: rusticated storeys below, a panelled pedestal, then what stands on it:
 * free columns, a square granite pier, or (the County's street pavilions) a column three-quarters
 * out of a granite pier.
 */
function order(kit, st, W, s0, s1, z, zb, cols, { smooth = false, square = false, engaged = false, side = false, lower = true, reach = 0 } = {}) {
  const P = pierWall(kit, W, s0, s1, z, zb), L = P.length, mid = (s0 + s1) / 2, low = { ...st, trim: st.lowTrim };
  if (kit.light) {
    W.box(s0 - 0.05, s1 + 0.05, 0, Y.base, zb, z + 0.09, st.low); W.box(s0, s1, Y.base, Y.imp, zb, z, smooth ? st.smooth : st.low); W.box(s0 - 0.1, s1 + 0.1, 4.4, Y.belt, zb, z + 0.15, st.trim);
    W.box(s0, s1, Y.c1, Y.ped, zb, z + 0.04, st.trim);
  } else {
    if (lower) courses(kit, low, P, { smooth });
    consoles(kit, st, P);
    P.moulding(0, L, [[Y.c1, 0.05], [12.72, 0.05], [12.82, -0.06], [13.72, -0.06], [13.8, 0.02], [13.9, 0.08], [13.94, 0.18], [Y.ped - 0.05, 0.22], [Y.ped, 0.16]], st.trim, { caps: false });
    for (const [a, b] of faces(P)) if (b - a > 0.55) { const k = 0.13; P.rect(a + k, b - k, 12.92, 13.64, -0.055, st.dark); P.moulding(a + k + 0.07, b - k - 0.07, [[12.99, -0.055], [13.02, -0.02], [13.54, -0.02], [13.57, -0.055]], st.wall); }
    kit.flat(offsetOpen(P, 0.16), Y.ped, st.trim);
  }
  if (square) return squarePier(kit, st, W, s0 + 0.1, s1 - 0.1, z - 0.1, zb, GRANITE);
  if (engaged) { squarePier(kit, st, W, s0 + 0.06, s1 - 0.06, z - 1.0, zb, GRANITE2); column(kit, W, mid, z - 0.68, 0.53, st); return; }
  for (const c of cols) column(kit, W, s0 + c, z - 0.66, 0.53, st);
  kit.fine(() => { const n = Math.max(1, Math.round((s1 - s0) / 1.5)), w = (s1 - s0 - 0.2) / n; for (let i = 0; i < n; i++) swag(kit, W, s0 + 0.1 + (i + 0.5) * w, w, 26.24, z + 0.03, st.leaf); });
  // the piers answering them on the wall behind
  if (smooth && !side) return;
  const f = side ? 0.3 : z - 1.3, out = s0 + s1 > W.length ? 1 : -1;
  if (side) for (const c of [0.5, 1.55]) { const m = mid + out * (0.5 * (s1 - s0) - c); squarePier(kit, st, W, m - 0.43, m + 0.43, f, -1.62, GRANITE2); }
  else squarePier(kit, st, W, s0 + 0.2 - (out < 0 ? reach : 0), s1 - 0.2 + (out > 0 ? reach : 0), f, zb, GRANITE2);
}
const offsetOpen = (P, by) => P.at.map((s) => P.point(s, 0, by).slice(0, 2));
/** The tall fluted brackets of the first frieze, which lean out under the cornice. */
function consoles(kit, st, P) {
  P.rect(0, P.length, Y.imp, 11.5, 0.052, st.cable ? st.soot : st.dark);
  for (const [a, b] of faces(P)) row(P, a + 0.04, b - 0.04, 0.95, (s) => {
    P.moulding(s - 0.3, s + 0.3, [[10.78, 0.05], [10.8, 0.13], [11.2, 0.15], [11.42, 0.3], [11.6, 0.62], [11.7, 0.72]], st.cable ? st.dark : st.wall);
    for (const k of [-0.13, 0.05]) P.rect(s + k, s + k + 0.08, 10.88, 11.16, 0.155, st.soot);
    P.box(s - 0.26, s + 0.26, 10.6, 10.68, 0.05, 0.13, st.trim);
  });
}
/** A hanging garland of leaves between two rosettes. */
function swag(kit, W, c, w, y, z, m) {
  const n = Math.max(5, Math.round(w / 0.22));
  for (let i = 0; i <= n; i++) { const t = 2 * i / n - 1, d = 0.34 * (1 - t * t), s = c + t * w * 0.44; for (const k of [0, 1]) frond(kit, onWall(W, s, y - d - 0.16 + k * 0.1, z), 0.24, 0.26 + 0.1 * (1 - t * t), 0.16, m, t * -0.5); }
}


/** A square granite pier in three drums with its base and a carved capital on every face you can see. */
function squarePier(kit, st, W, s0, s1, z, zb, m) {
  if (kit.light) { W.box(s0, s1, Y.ped, 23.5, zb, z, m); W.box(s0 - 0.12, s1 + 0.12, 23.5, Y.cap, zb, z + 0.15, st.leaf); return; }
  const P = pierWall(kit, W, s0, s1, z, zb), L = P.length;
  P.moulding(0, L, [[Y.ped, 0.14], [14.36, 0.15], [14.4, 0.08], [14.5, 0.03], [14.6, 0.08], [14.72, 0.05], [14.76, 0]], m, { caps: false });
  P.rect(0, L, 14.76, 23.42, 0, m);
  for (const y of [17.5, 20.7]) P.rect(0, L, y, y + 0.03, 0.006, st.joint);
  P.moulding(0, L, [[23.42, 0], [23.46, 0.07], [23.56, 0.07], [23.6, 0.0]], m, { caps: false });
  P.moulding(0, L, [[23.6, 0], [24.2, 0.03], [24.72, 0.14]], st.soot, { caps: false });
  P.moulding(0, L, [[24.72, 0.14], [24.74, 0.34], [Y.cap, 0.34], [Y.cap, 0]], st.leaf, { caps: false });
  for (const [a, b] of faces(P)) {
    const n = Math.max(2, Math.round((b - a) / 0.36)), w = (b - a) / n;
    for (const [y, h, k, out] of [[23.58, 0.62, 0, 0.26], [23.98, 0.64, 0.5, 0.34]]) for (let i = 0; i < n + (k ? 1 : 0); i++) frond(kit, onWall(P, Math.min(b - 0.02, Math.max(a + 0.02, a + (i + 0.5 - k) * w)), y, 0.01), w * 1.05, h, out, st.leaf);
    for (const [e, k] of [[a, 1], [b, -1]]) if (e > 0.01 && e < L - 0.01) for (const t of [0, 1]) frond(kit, onWall(P, e + k * 0.02, 24.28, 0.02), 0.34, 0.5, 0.52, st.leaf, k * -0.35 * t);
    row(P, a + 0.15, b - 0.15, 0.55, (s) => frond(kit, onWall(P, s, 24.4, 0.1), 0.3, 0.42, 0.28, st.trim));
  }
}

/** Corinthian column, 35 ft high, of polished Maine granite; the capital is carved limestone, gone dark. */
function column(kit, W, s, z, r, st) {
  const [e, n] = W.point(s, 0, z), y = Y.ped, segs = kit.light ? 5 : 14;
  if (!kit.light) W.box(s - r * 1.34, s + r * 1.34, y, y + 0.16, z - r * 1.34, z + r * 1.34, GRANITE);
  kit.lathe(e, n, kit.light ? [[r * 1.02, y + 0.16], [r * 0.86, 23.45], [r * 1.35, 24.74]]
    : [[r * 1.3, y + 0.16], [r * 1.34, y + 0.24], [r * 1.3, y + 0.32], [r * 1.1, y + 0.37], [r * 1.17, y + 0.48], [r * 1.03, y + 0.58], [r, y + 0.72], [r, y + 3.2], [r * 0.86, 23.34], [r * 0.95, 23.4], [r * 0.95, 23.48], [r * 0.86, 23.52]], GRANITE, segs);
  kit.fine(() => {
    for (const [h, k] of [[3.3, 0.999], [6.5, 0.958]]) kit.lathe(e, n, [[r * k + 0.004, y + h], [r * k + 0.004, y + h + 0.025]], st.joint, segs);
    kit.lathe(e, n, [[r * 0.84, 23.5], [r * 0.88, 24.2], [r * 1.05, 24.55], [r * 1.3, 24.76]], st.soot, 10);
    // an abacus with hollow sides, its horns out over the corner scrolls
    const ab = Array.from({ length: 16 }, (_, i) => { const a = (i + 0.5) * Math.PI / 8, q = r * (1.42 + 0.34 * Math.abs(Math.sin(2 * a)) ** 3); return [e + q * Math.cos(a), n + q * Math.sin(a)]; });
    kit.prism(ab, 24.76, Y.cap + 0.02, st.leaf, { top: null, bottom: st.soot });
    const around = (a, r0, y0) => { const c = Math.cos(a), d = Math.sin(a); return (u, v, o) => [e + c * (r0 + o) - d * u, n + d * (r0 + o) + c * u, y0 + v]; };
    for (const [k, y0, h, w, out] of [[0, 23.5, 0.56, 0.5, 0.24], [0.5, 23.84, 0.6, 0.5, 0.3]]) for (let i = 0; i < 8; i++) frond(kit, around((i + k) * Math.PI / 4, r * 0.84, y0), w * r * 1.75, h, out, st.leaf);
    for (let i = 0; i < 4; i++) { // corner scrolls in two curled leaves, a flower between them
      const a = Math.PI / 4 + i * Math.PI / 2; for (const q of [-0.16, 0.16]) frond(kit, around(a + q, r * 0.95, 24.2), 0.26, 0.56, 0.48, st.trim, q > 0 ? -0.2 : 0.2);
      frond(kit, around(a + Math.PI / 4, r * 1.0, 24.42), 0.3, 0.42, 0.3, st.trim);
    }
  });
}
/** One bay's wall on all four storeys under the attic, with the windows each storey has. */
function windows(kit, st, W, s0, s1, z, at, { shift = 0, portico = false, loggia = false, pediments = false, curved = false } = {}) {
  const c = (s0 + s1) / 2, mid = W === undefined ? 0 : c, sign = mid > W.length / 2 ? 1 : -1;
  const xs = at.map((s) => s + shift * sign), skin = (y0, y1, m, o) => pane(kit, W, { s0, s1, y0, y1 }, m, o, z);
  const sash = { frame: SASH };
  if (!portico && !loggia) {
    skin(0, Y.belt, st.low, xs.map((s) => ({ s, w: 1.5, y: 1.55, h: 2.55, reveal: 0.62, sash })));
    W.box(s0, s1, 0, 1.1, z, z + 0.08, st.wall);
    W.moulding(s0, s1, [[4.35, z], [4.45, z + 0.1], [4.72, z + 0.18], [Y.belt, z + 0.12], [Y.belt + 0.06, z]], st.trim, { caps: false });
    skin(Y.belt, Y.c1, st.low, xs.map((s) => ({ s, w: 1.5, y: 5.6, h: 4.4, head: 'seg', rise: 0.28, reveal: 0.65, sash, sill: { h: 0.2, out: 0.14, m: st.trim } })));
    kit.fine(() => xs.forEach((s) => { // the long voussoirs over the first-storey heads
      for (let k = -2; k <= 2; k++) { const t = k * 0.05, a = s + k * 0.33, y = 9.98 - 0.06 * k * k; W.poly([[a - 0.15, y, z + 0.05], [a + 0.15, y, z + 0.05], [a + 0.16 + t, 10.5, z + 0.05], [a - 0.16 + t, 10.5, z + 0.05]], k ? st.ash[(k + 4) % 4] : st.trim); }
    }));
    kit.fine(() => jambs(W, xs, s0, s1, 0.76, 1.5, 4.3, z, { ...st, wall: st.low }, [], 0.56));
    kit.fine(() => jambs(W, xs, s0, s1, 0.76, 5.1, 10.0, z, { ...st, wall: st.low }, [], 0.54));
  } else if (portico) {
    skin(0, Y.c1, st.wall, xs.map((s) => ({ s, w: 2.5, y: 3.02, h: 6.4, head: 'round', reveal: 0.7, sash: { type: 'door', frame: M_OAK, solid: 0.3, lights: [1, 1] }, hood: { m: st.trim, w: 0.42, out: 0.12, key: 0.45, legs: 1.2 } })));
  } else skin(0, Y.c1, st.wall, []);
  // the two storeys within the order
  W.box(s0, s1, Y.c1, 12.75, z, z + 0.12, st.trim);
  skin(Y.c1, 20.35, st.wall, xs.map((s) => ({ s, w: 1.5, y: 13.0, h: 4.12, reveal: 0.6, sash })));
  skin(20.35, Y.c2, st.wall, xs.map((s) => ({ s, w: 1.3, y: 20.62, h: 3.66, head: 'round', reveal: 0.6, sash, hood: { m: st.trim, w: 0.3, out: 0.1, key: 0.24 } })));
  W.moulding(s0, s1, [[19.85, z], [19.95, z + 0.06], [20.02, z + 0.24], [20.25, z + 0.32], [20.35, z + 0.32], [20.38, z]], st.trim, { caps: false });
  W.moulding(s0, s1, [[17.95, z], [18.05, z + 0.05], [18.1, z + 0.16], [18.3, z + 0.2], [18.32, z]], st.trim, { caps: false });
  // Counted on the 1889 and 1898 plates: a pediment on the middle window of a pavilion, a curved one
  // on the middle of the three in the recess and on the outer of the two, plain heads on the rest.
  const mid3 = xs.indexOf([...xs].sort((a, b) => a - b)[1]), far = xs.reduce((m, s, i) => (Math.abs(s - W.length / 2) > Math.abs(xs[m] - W.length / 2) ? i : m), 0), near = xs.reduce((m, s, i) => (Math.abs(s - W.length / 2) < Math.abs(xs[m] - W.length / 2) ? i : m), 0);
  const hoods = xs.map((_, i) => (portico || loggia || pediments ? 'tri' : xs.length === 2 ? (i === far ? 'round' : null) : i === mid3 ? (curved ? 'round' : 'tri') : st.cable && !curved && i === near ? 'round' : null));
  xs.forEach((s, i) => {
    W.moulding(s - 1.02, s + 1.02, [[17.52, z], [17.86, z + 0.05], [17.96, z + 0.24], [18.14, z + 0.3], [18.3, z + 0.3], [18.32, z]], st.trim);
    if (hoods[i] === 'round') arcHood(kit, W, s, 1.24, 18.3, 0.66, z, 0.34, st.trim); else if (hoods[i]) gableHood(W, s, 1.3, 18.3, 19.1, z, 0.36, st.trim);
    kit.fine(() => {
      for (const k of [-1, 1]) {
        const p = s + k * 0.86; W.box(p - 0.11, p + 0.11, 12.95, 17.5, z, z + 0.1, st.trim);
        
        const [e, n] = W.point(s + k * 0.82, 0, z + 0.1); kit.lathe(e, n, [[0.17, 20.55], [0.13, 20.68], [0.12, 22.9], [0.21, 23.38]], st.trim, 7); W.box(s + k * 0.82 - 0.22, s + k * 0.82 + 0.22, 23.38, 23.5, z, z + 0.32, st.trim);
      }
      // a carved panel over the head, and under a pediment a leafy bracket at each side
      W.box(s - 0.97, s + 0.97, 17.12, 17.18, z, z + 0.14, st.trim); W.rect(s - 0.95, s + 0.95, 17.18, 17.9, z + 0.05, st.black);
      if (hoods[i]) { vine(W, s - 0.72, s + 0.72, 17.24, 17.86, z + 0.05, st.trim); for (const k of [-1, 1]) for (const [y, h, w, o] of [[16.78, 0.62, 0.34, 0.3], [17.2, 0.62, 0.38, 0.42]]) frond(kit, onWall(W, s + k * 1.0, y, z + 0.06), w, h, o, st.trim); }
      else W.box(s - 0.8, s + 0.8, 17.3, 17.76, z + 0.05, z + 0.1, st.trim);
      // scrolled blocks carry the sill of the arched window above
      if (pediments) for (const k of [-1, 1]) W.moulding(s + k * 0.82 - 0.17, s + k * 0.82 + 0.17, [[18.95, z], [19.05, z + 0.1], [19.3, z + 0.12], [19.5, z + 0.2], [19.85, z + 0.3], [19.86, z]], st.trim);
    });
  });
  kit.fine(() => { jambs(W, xs, s0, s1, 0.98, 12.9, 17.1, z, st, [], 0.53); jambs(W, xs, s0, s1, 1.06, 20.55, 24.4, z, st, [], 0.45); });
}
function arcHood(kit, W, s, hw, y, rise, z, out, m) {
  const n = kit.light ? 3 : 10, f = (i, k) => { const a = Math.PI * (0.13 + 0.74 * i / n), R = hw / Math.cos(Math.PI * 0.13); return [s + R * k * Math.cos(a), y + (Math.sin(a) - Math.sin(Math.PI * 0.13)) * rise / (1 - Math.sin(Math.PI * 0.13)) - (1 - k) * 0.9]; };
  for (let i = 0; i < n; i++) {
    const a = f(i, 1), b = f(i + 1, 1), c = f(i, 0.8), d = f(i + 1, 0.8);
    W.poly([[...a, z + out], [...b, z + out], [d[0], Math.max(y, d[1]), z + out], [c[0], Math.max(y, c[1]), z + out]], m);
    W.poly([[...a, z], [...b, z], [...b, z + out], [...a, z + out]], m);
    W.poly([[a[0], y, z + 0.1], [...a, z + 0.1], [...b, z + 0.1], [b[0], y, z + 0.1]], m);
    W.poly([[c[0], Math.max(y, c[1]), z + out], [d[0], Math.max(y, d[1]), z + out], [d[0], Math.max(y, d[1]), z + 0.1], [c[0], Math.max(y, c[1]), z + 0.1]], m);
  }
}

const M_OAK = mat('#43332a', FAMILY.signpaint);
/** Coursed stone between the openings: each course a little lighter or darker, darkest under a ledge. */
function jambs(W, xs, s0, s1, half, y0, y1, z, st, skip = [], h = 0.54) {
  const edges = [s0, ...xs.slice().sort((a, b) => a - b).flatMap((s) => [s - half, s + half]), s1];
  for (let i = 0; i < edges.length; i += 2) {
    const a = edges[i], b = edges[i + 1]; if (b - a < 0.25) continue;
    for (let y = y0, j = 0; y < y1 - 0.3; y += h, j++) {
      const t = Math.min(y + h, y1), m = t > y1 - 0.2 ? st.dark : st.ash[(i * 3 + j * 5 + (j >> 1)) % 4];
      W.rect(a, b, t - 0.045, t, z + 0.006, st.joint);
      if (y1 < 11) W.moulding(a, b, [[y, z + 0.006], [y + 0.03, z + 0.05], [t - 0.07, z + 0.05], [t - 0.045, z + 0.006]], m, { caps: false });
      else W.rect(a, b, y, t - 0.045, z + 0.006, m);
    }
  }
}
/** Full detail cuts the wall; a phone gets the same openings as panes on it. */
function pane(kit, W, r, m, list, z) {
  if (!kit.light) return W.skin(r, m, list, { z });
  W.rect(r.s0, r.s1, r.y0, r.y1, z, m);
  for (const o of list) {
    const l = o.s - o.w / 2, q = o.s + o.w / 2, top = o.y + o.h, g = o.sash?.type === 'door' ? M_OAK : kit.M.glass;
    if (o.head === 'round') { W.rect(l, q, o.y, top - o.w / 2, z + 0.03, g); W.rect(o.s - o.w * 0.38, o.s + o.w * 0.38, top - o.w / 2, top - o.w * 0.12, z + 0.03, g); }
    else W.rect(l, q, o.y, top, z + 0.03, g);
  }
}
function gableHood(W, s, hw, y0, y1, z, out, m, back = z) {
  W.poly([[s - hw, y0, z + out * 0.25], [s + hw, y0, z + out * 0.25], [s, y1, z + out * 0.25]], m);
  for (const k of [-1, 1]) {
    const a = [s + k * (hw + 0.06), y0], b = [s, y1 + 0.06], t = 0.16;
    W.poly([[a[0], a[1], z + out], [b[0], b[1], z + out], [b[0], b[1] - t, z + out], [a[0] - k * t * 1.6, a[1], z + out]], m);
    W.poly([[a[0], a[1], back], [a[0], a[1], z + out], [b[0], b[1], z + out], [b[0], b[1], back]], m);
    W.poly([[a[0] - k * t * 1.6, a[1], z + out], [b[0], b[1] - t, z + out], [b[0], b[1] - t, z], [a[0] - k * t * 1.6, a[1], z]], m);
  }
}
function balustrade(kit, st, W, s0, s1, y0, y1, z) {
  W.box(s0, s1, y0, y0 + 0.3, z - 0.14, z + 0.14, st.trim, { back: true }); W.box(s0, s1, y1 - 0.26, y1, z - 0.18, z + 0.18, st.trim, { back: true });
  const a = y0 + 0.3, h = y1 - 0.26 - a;
  if (kit.light) return;
  row(W, s0, s1, 0.42, (s) => { const [e, n] = W.point(s, 0, z); kit.lathe(e, n, [[0.08, a], [0.13, a + h * 0.35], [0.06, a + h * 0.8]], st.trim, 5); });
}
/** The iron rail before the basement areas (Taylor 1884, the 1889 albertype). */
function rail(kit, W, s0, s1, z) {
  kit.fine(() => {
    for (const y of [0.45, 0.95]) kit.bar(W.point(s0, y, z), W.point(s1, y, z), 0.025, IRON, 5);
    row(W, s0, s1, 1.9, (s) => kit.bar(W.point(s, 0, z), W.point(s, 1.1, z), 0.05, IRON, 6));
  });
}
/** Seven steps run round the portico with rounded corners, then a straight flight goes up between its piers. */
function steps(kit, st, W, s) {
  const k = kit.light ? 7 : 1, hw = PORT[1] + 0.1, zf = ZP + 0.35, rise = 0.151;
  for (let i = 0; i < 7; i += k) {
    const o = (7 - i) * 0.39, y = (i + k) * rise, ring = [[s - hw - o, ZR]], n = kit.light ? 2 : 6, R = Math.min(2.2, o);
    for (let j = 0; j <= n; j++) { const a = Math.PI / 2 * j / n; ring.push([s - hw - o + R * (1 - Math.cos(a)), zf + o - R * (1 - Math.sin(a))]); }
    for (let j = n; j >= 0; j--) { const a = Math.PI / 2 * j / n; ring.push([s + hw + o - R * (1 - Math.cos(a)), zf + o - R * (1 - Math.sin(a))]); }
    ring.push([s + hw + o, ZR]);
    const pts = ring.map(([a, z]) => W.point(a, 0, z).slice(0, 2));
    for (let j = 0; j < pts.length - 1; j++) kit.quad([...pts[j], y - k * rise], [...pts[j + 1], y - k * rise], [...pts[j + 1], y], [...pts[j], y], st.smooth);
    kit.flat(pts, y, st.trim);
  }
  for (let i = 0; i < 13; i += kit.light ? 13 : 1) W.box(s - hw + 0.2, s + hw - 0.2, 1.05, 1.05 + (i + (kit.light ? 13 : 1)) * 0.1515, -2, zf - 0.5 - i * 0.28, st.smooth);
}
/**
 * The arched entrance between the piers on Washington and Randolph Streets: tall pedestals,
 * broad carved pilasters, an entablature and a moulded arch, set just behind the faces of the
 * piers (Taylor 1884, Martin 1898). The flight and the doors are inside the arch, where no
 * picture shows them: the doors, and the number of steps, are ours.
 */
function portals(kit, st, ends) {
  for (const { W, mid } of ends) {
    const z = 0.9, hw = END.pi, r = 1.5, spring = 7.75;
    W.skin({ s0: mid - hw, s1: mid + hw, y0: 0, y1: Y.imp }, st.wall, [{ s: mid, w: 2 * r, y: 0.02, h: spring + r, head: 'round', reveal: 1.6, sash: { type: 'none' }, jamb: st.dark, hood: { m: st.trim, w: 0.34, out: 0.3 } }], { z });
    kit.fine(() => { for (const [q, w, out] of [[0.34, 0.2, 0.2], [0.54, 0.24, 0.1]]) arch(W, mid, spring, r + q, w, z, out, st.lowTrim); });
    W.moulding(mid - 0.34, mid + 0.34, [[spring + r - 0.05, z + 0.34], [spring + r + 0.4, z + 0.5], [Y.imp - 0.1, z + 0.42], [Y.imp - 0.05, z + 0.66], [Y.imp + 0.15, z + 0.66], [Y.imp + 0.15, z]], st.trim);
    W.moulding(mid - hw, mid + hw, [[Y.imp - 0.2, z], [Y.imp - 0.1, z + 0.12], [Y.imp + 0.1, z + 0.16], [Y.imp + 0.12, z]], st.trim, { caps: false });
    for (const k of [-1, 1]) {
      const c = mid + k * (r + 0.6), b = (x, y0, y1, out, m) => W.box(c - x, c + x, y0, y1, z, z + out, m);
      if (kit.light) { b(0.62, 0, spring, 0.4, st.lowTrim); continue; }
      b(0.66, 0, 0.75, 0.5, st.lowTrim); b(0.6, 0.75, 2.55, 0.42, st.smooth);
      W.moulding(c - 0.66, c + 0.66, [[2.55, z + 0.42], [2.65, z + 0.5], [2.8, z + 0.5], [2.95, z + 0.36], [2.96, z]], st.trim);
      b(0.5, 2.95, 6.6, 0.3, st.lowTrim);
      kit.fine(() => { W.rect(c - 0.34, c + 0.34, 3.15, 6.45, z + 0.305, st.soot); for (let y = 3.2, i = 0; y < 6.2; y += 0.2, i++) frond(kit, onWall(W, c + (i % 2 ? 0.13 : -0.13), y, z + 0.3), 0.34, 0.38, 0.14, st.trim, i % 2 ? 0.25 : -0.25); });
      W.moulding(c - 0.62, c + 0.62, [[6.6, z + 0.3], [6.72, z + 0.42], [6.95, z + 0.44], [6.98, z + 0.34], [7.25, z + 0.34], [7.35, z + 0.5], [7.6, z + 0.66], [spring, z + 0.66], [spring + 0.02, z]], st.trim);
    }
    const zi = z - 1.6, n = 9, j = kit.light ? 3 : 1;
    W.skin({ s0: mid - r - 0.3, s1: mid + r + 0.3, y0: 0, y1: Y.imp - 0.3 }, st.soot, [{ s: mid, w: 2.6, y: 1.6, h: 7.4, head: 'round', reveal: 0.12, sash: { type: 'door', frame: M_OAK, solid: 0.3, lights: [1, 1] } }], { z: zi });
    for (let i = 0; i < n; i += j) W.box(mid - r, mid + r, 0, (i + j) * 1.6 / n, zi, z - 0.2 - i * 0.15, st.smooth);
  }
}
/** A ring of an arch, from its spring. */
function arch(W, c, y, r, w, z, out, m) {
  const P = (i, q) => [c + q * Math.cos(Math.PI * i / 14), y + q * Math.sin(Math.PI * i / 14)];
  for (let i = 0; i < 14; i++) { W.poly([[...P(i, r), z + out], [...P(i, r + w), z + out], [...P(i + 1, r + w), z + out], [...P(i + 1, r), z + out]], m); W.poly([[...P(i, r + w), z], [...P(i + 1, r + w), z], [...P(i + 1, r + w), z + out], [...P(i, r + w), z + out]], m); }
}

/* ---- the attic: pilasters, windows, the pediments, the parapet and the roof ---- */
function attic(kit, st, { A, ends, statues, main }) {
  const { light } = kit;
  const B = -0.35, front = [[-1.2, 9.6], [-2, 9.6], [-2, 12.1], [ZR, 12.1], [ZR, 19.3], [-2.3, 19.3], [-2.3, 27.2], [ZR, 27.2], [ZR, PIER.p[0]], [ZB, PIER.p[0]]];
  // On Clark Street the cornice breaks forward over each standing figure; on LaSalle it runs plain.
  if (statues) front.push([ZB, 37.1], [B, 37.1], [B, 39.5], [ZB, 39.5], [ZB, 47.95], [B, 47.95], [B, 50.6], [ZB, 50.6]);
  front.push([ZB, CORNER]);
  const ring = outline(front, [[0.45, 7.6], [-0.7, 7.6], [-0.7, 9], [-1.62, 9]]);
  const R = kit.wall(ring), L = R.length, { W: F, mid } = A;
  const floor = Y.c2 + 0.05, top = Y.a0;
  const win = (s) => ({ s, w: 1.55, y: 28.45, h: 3.85, reveal: 0.5, sash: { frame: SASH } });
  const wall = (W, s0, s1, z, xs, o = {}) => {
    pane(kit, W, { s0, s1, y0: floor, y1: top + 0.1 }, st.wall, xs.map(win), z);
    kit.fine(() => jambs(W, xs, s0, s1, 1.0, 28.2, 32.6, z, st));
    W.moulding(s0, s1, [[32.72, z], [32.8, z + 0.05], [32.86, z + 0.16], [33.05, z + 0.24], [33.06, z]], st.trim, { caps: false });
    xs.forEach((s, i) => {
      kit.fine(() => { for (const k of [-1, 1]) W.box(s + k * 0.88 - 0.1, s + k * 0.88 + 0.1, 28.4, 32.34, z, z + 0.08, st.trim); });
      if (!light) W.box(s - 0.98, s + 0.98, 32.34, 32.72, z, z + 0.07, st.trim);
      if (o.hoods || (o.arch && i === (xs.length - 1) / 2)) kit.fine(() => { if (st.cable && !o.hoods && !o.flat) arcHood(kit, W, s, 1.5, 33.05, 0.72, z, 0.4, st.trim); else W.moulding(s - 1.35, s + 1.35, [[32.72, z + 0.1], [32.84, z + 0.3], [33.1, z + 0.42], [33.12, z]], st.trim); for (const k of [-1, 1]) W.moulding(s + k * 1.12 - 0.13, s + k * 1.12 + 0.13, [[31.6, z], [31.8, z + 0.1], [32.5, z + 0.2], [33.05, z + 0.34], [33.05, z]], st.trim); });
    });
  };
  const pair = (W, s0, s1, z, zb) => { W.box(s0, s1, top, 34.14, zb, z + 0.06, st.trim); W.box(s0 + 0.03, s1 - 0.03, 34.14, 34.62, zb, z + 0.03, st.wall); };
  const pil = (W, s, w, z, zb) => {
    if (light) return W.box(s - w / 2, s + w / 2, floor, top, zb, z + 0.05, st.trim);
    W.box(s - w / 2 - 0.05, s + w / 2 + 0.05, floor, 28.5, zb, z + 0.05, st.trim); W.box(s - w / 2, s + w / 2, 28.5, 32.85, zb, z, st.trim);
    W.moulding(s - w / 2 - 0.03, s + w / 2 + 0.03, [[32.85, z], [32.95, z + 0.06], [33.0, z], [33.35, z + 0.1], [33.5, z + 0.16], [top, z + 0.16], [top, zb]], st.trim);
    W.rect(s - w / 2, s + w / 2, 33.0, 33.4, z + 0.03, st.soot);
    for (const [y, o, n] of [[32.96, 0.03, 4], [33.14, 0.06, 3]]) for (let i = 0; i < n; i++) frond(kit, onWall(W, s - w / 2 + (i + 0.5) * w / n, y, z + o), w / n * 1.15, 0.28, 0.1, st.leaf);
    // the City's are finely reeded, the County's smooth (1889 and 1884 plates)
    if (!st.cable) { const n = Math.round(w / 0.16); for (let i = 1; i < n; i++) W.rect(s - w / 2 + i * w / n - 0.022, s - w / 2 + i * w / n + 0.022, 28.75, 32.7, z + 0.004, st.soot); }
  };
  const jog = (W, s, z0, z1) => W.poly([[s, floor, z0], [s, floor, z1], [s, top, z1], [s, top, z0]], st.wall);
  for (const k of [-1, 1]) {
    const at = (c, a, b) => [c + Math.min(k * a, k * b), c + Math.max(k * a, k * b)], o = (a) => mid + k * a;
    wall(F, ...at(mid, PIER.p[0], CORNER), ZB, [41.15, 43.9, 46.7].map(o), { arch: true });
    wall(F, ...at(mid, 27.2, PIER.p[0]), ZR, [29.6, 32.3, 35].map(o), { arch: statues });
    wall(F, ...at(mid, 19.3, 27.2), -2.6, [21.75, 24.75].map(o), { hoods: true });
    wall(F, ...at(mid, 12.1, 19.3), ZR, [13.0, 15.55, 18.1].map(o), { arch: true });
    F.rect(...at(mid, 9.6, 12.1), floor, top + 0.1, -2, st.wall); quoins(kit, st, pierWall(kit, F, ...at(mid, 10.3, 12.1), -2, ZR), floor, top);
    for (const [a, z0, z1] of [[12.1, ZR, -2], [19.3, ZR, -2.6], [27.2, ZR, -2.6], [PIER.p[0], ZR, ZB], [9.6, -2, -1.2]]) jog(F, o(a), z0, z1);
    for (const a of [19.95, 26.55]) pil(F, o(a), 1.25, -2.3, -2.6);
    for (const a of [37.6, 39.0, 48.7, 50.1]) pil(F, o(a), 0.95, statues ? -0.75 : ZB + 0.38, ZB);
    for (const a of statues ? [38.3, 49.28] : [38.25, 49.35]) group(kit, st, F, o(a), ZB, statues ? 'figure' : 'group', k);
    if (!statues) for (const [a, b] of [[37.05, 39.55], [48.15, 50.65]]) pair(F, ...at(mid, a, b), ZB + 0.38, ZB);
    for (const X of ends) {
      const e = (a) => X.mid + k * a;
      wall(X.W, ...at(X.mid, 7.6, HC + ZB), -1.62, [10.4, 13].map(e));
      jog(X.W, e(7.6), -1.62, 0);
      for (const a of [14.9, 16.4]) pil(X.W, e(a), 0.95, -1.24, -1.62);
      pil(X.W, e(8.3), 1.0, -0.72, -1.62);
      for (const a of [7.0, 5.5]) pil(X.W, e(a), 0.95, 0.42, 0);
      pil(X.W, e(3.9), 0.8, 0.42, 0);
      pair(X.W, ...at(X.mid, 14.35, 16.95), -1.24, -1.62); group(kit, st, X.W, e(15.75), -1.62, 'group', k); group(kit, st, X.W, e(8.25), -0.45, 'group', k, 0.8);
    }
    pil(F, o(2.35), 0.8, -1.45, -1.8); pil(F, o(6.9), 0.8, -1.45, -1.8); pil(F, o(8.9), 1.1, -1.25, -1.8);
  }
  wall(F, mid - 9.6, mid + 9.6, -1.8, [-4.6, 0, 4.6].map((a) => mid + a));
  for (const { W, mid: c } of ends) wall(W, c - 7.6, c + 7.6, 0, [-2.4, 0, 2.4].map((a) => c + a), { arch: true, flat: true });
  // balustrades on the porticoes' cornices
  for (const [W, c, hw, z, zb] of [[F, mid, PORT[1], ZP, -2], ...ends.map(({ W, mid: c }) => [W, c, END.si, END.z, 0])]) {
    const g = 0.55, B = kit.wall([[c - hw - g, zb], [c - hw - g, z + g], [c + hw + g, z + g], [c + hw + g, zb]].map(([s, d]) => W.point(s, 0, d).slice(0, 2))), side = B.at[1];
    if (!light) balustrade(kit, st, B, 0, B.length, floor, 28.72, -0.35);
    const post = (s0, s1) => { B.box(s0, s1, floor, 28.66, -0.7, 0.02, st.wall, { back: true }); if (!light) B.moulding(s0 - 0.07, s1 + 0.07, [[28.6, 0.02], [28.68, 0.1], [28.86, 0.12], [28.95, -0.7]], st.trim); };
    post(0, 0.7); post(side - 1.15, side); post(side, side + 1.15); post(B.at[2] - 1.15, B.at[2]); post(B.at[2], B.at[2] + 1.15); post(B.length - 0.7, B.length);
    if (hw > 8) for (const k of [-1, 1]) post(side + hw + g + k * 2.85 - 0.6, side + hw + g + k * 2.85 + 0.6);
  }
  for (const C of corners(kit)) quoins(kit, st, C, floor, top, { z: 0.14 });
  // entablature, cornice, parapet
  if (light) R.moulding(0, L, [[top, 0], [35.26, 0.68], [Y.c3 + 0.06, 0.02]], st.trim);
  else R.moulding(0, L, [[top, 0], [33.9, 0.03], [33.92, 0.08], [34.15, 0.1], [34.17, 0.02], [34.6, 0.02], [34.66, 0.16], [34.84, 0.2], [34.88, 0.5]], st.trim);
  kit.fine(() => { R.moulding(0, L, [[34.88, 0.5], [35.02, 0.5], [35.02, 0.54]], st.trim); R.moulding(0, L, [[35.02, 0.54], [35.12, 0.56], [35.26, 0.66]], st.soot); R.moulding(0, L, [[35.26, 0.68], [Y.c3, 0.68], [Y.c3 + 0.06, 0.02]], st.trim); });
  R.moulding(0, L, [[Y.c3 + 0.06, 0.02], [35.75, 0.06], [35.8, -0.06], [36.72, -0.06], [36.8, 0.08], [Y.par, 0.12], [Y.par, -0.4]], st.trim);
  // carved foliage along the parapet, between small square posts
  kit.fine(() => {
    R.rect(0, L, 35.9, 36.6, -0.05, st.dark);
    R.at.slice(1).forEach((b, i) => { const a = R.at[i], n = Math.max(1, Math.round((b - a) / 2.7)), w = (b - a) / n; if (b - a < 0.6 || b - a > 14.5) return; for (let k = 0; k < n; k++) { vine(R, a + k * w + 0.22, a + (k + 1) * w - 0.22, 35.94, 36.56, -0.05, st.wall); R.box(a + k * w + (k ? -0.15 : 0), a + k * w + 0.15, 35.82, 36.7, -0.06, 0.03, st.trim); } R.box(b - 0.15, b, 35.82, 36.7, -0.06, 0.03, st.trim); });
  });
  const inner = offsetRing([...ring], -0.45);
  kit.flat(inner, 36.0, kit.M.gravel);
  inner.forEach((a, i) => { const b = inner[(i + 1) % inner.length]; kit.quad([...b, 36], [...a, 36], [...a, Y.par], [...b, Y.par], st.dark); });
  // pediments
  pediment(kit, st, F, mid, 9.6, -1.2); for (const { W, mid: c } of ends) pediment(kit, st, W, c, 7.6, 0.45);
  // hipped skylights and the vent stacks of the 1906 sheet, the flagstaff behind the street pediment
  if (!statues) { // the open lantern that stands over the Washington Street end in the 1889 plate
    const [x, v] = [6.5, 50.1], q = [[x - 1, v - 1], [x + 1, v - 1], [x + 1, v + 1], [x - 1, v + 1]];
    for (const [a, b] of q) kit.box(a, b, 0.14, 0.14, 36, 38.1, IRON); kit.pyramid(offsetRing(q, 0.3), 38.1, 38.85, LEAD); kit.flat(offsetRing(q, 0.3), 38.1, DARK, { down: true });
  }
  if (!light) for (const [x, v] of [[0.4, -40.5], [0.4, 38], [9, 22.5]]) {
    const r = [[x - 2.2, v - 2.5], [x + 2.2, v - 2.5], [x + 2.2, v + 2.5], [x - 2.2, v + 2.5]];
    for (const [a, b] of r) kit.box(a, b, 0.16, 0.16, 36, 38, IRON); kit.pyramid(offsetRing(r, 0.3), 38, 39.4, LEAD);
  }
  for (const [x, v] of [[11.5, -47], [11.5, 47], [-6, -12], [-6, 12]]) kit.box(x, v, 1.6, 2.6, 36, 38.3, COURT, { top: DARK });
  kit.bar([10, 0, 36], [10, 0, 58], 0.13, mat('#d6d2c8', FAMILY.signpaint), 6);
}
function pediment(kit, st, W, c, hw, z) {
  const y0 = Y.c3 + 0.02, rise = hw * 0.405, out = 0.68, apex = y0 + rise, back = z - 9;
  W.poly([[c - hw, y0, z - 0.1], [c + hw, y0, z - 0.1], [c, apex - 0.35, z - 0.1]], st.trim);
  for (const k of [-1, 1]) {
    const e = c + k * (hw + out), P = (t, d, zz) => [e + (c - e) * t, y0 + (rise + 0.28) * t - d, zz];
    const strip = (d0, z0, d1, z1) => W.poly([P(0.0 + d0 * 0.0, d0 * 0, z0), P(1, d0, z0), P(1, d1, z1), [e - k * d1 * 2.45, y0, z1]].map((p, i) => (i === 0 ? [e - k * d0 * 2.45, y0, z0] : p)), st.trim);
    strip(0, z + out, 0.32, z + out * 0.86); strip(0.32, z + out * 0.86, 0.36, z + 0.34); strip(0.36, z + 0.34, 0.78, z + 0.22); strip(0.78, z + 0.22, 0.82, z - 0.1);
    W.poly([[e, y0, z + out], [c, apex + 0.28, z + out], [c, apex + 0.28, back], [e, y0, back]], st.dark);
    W.poly([[e, y0 - 0.02, back], [c, y0 - 0.02, back], [c, apex + 0.28, back]], st.wall);
  }
}
/**
 * What stands over the second cornice. On Clark Street the photographs show a draped woman on each
 * pier; elsewhere a low group lies against a tall scroll, with a lion looking out of it. The woman and
 * the lion are not modelled: her pedestal stands bare, and the scroll keeps its bank of carved leaves.
 * `k` is the side of the front it stands on; the scroll's tall end is toward the building's corner.
 */
function group(kit, st, W, s, z, kind, k, size = 1) {
  const y = Y.c2 + 0.05, m = st.trim, P = (a, b, h) => W.point(s + a, h, z + b);
  if (kind === 'figure') {
    W.moulding(s - 1.15, s + 1.15, [[y, z + 1.95], [y + 0.3, z + 1.95], [y + 0.36, z + 1.8], [y + 0.5, z + 1.7], [y + 0.52, z]], m);
    W.moulding(s - 0.75, s + 0.75, [[y + 0.52, z + 1.72], [y + 1.0, z + 1.62], [y + 1.02, z]], m);
    return;
  }
  const w = 1.45 * size;
  W.box(s - w, s + w, y, y + 0.82, z + 0.3, z + 1.75, m); W.box(s - w - 0.07, s + w + 0.07, y + 0.82, y + 0.95, z + 0.25, z + 1.82, m);
  const top = y + 0.95, out = (a) => k * a * size;
  // the scroll: a slab that sweeps down from the corner in a hollow curve, and curls at its foot
  const edge = [[1.35, 0], [1.35, 1.8], [1.27, 1.95], [1.1, 1.93], [1.0, 1.75], [0.9, 1.48], [0.74, 1.2], [0.52, 0.97], [0.25, 0.82], [-0.1, 0.76], [-0.45, 0.8], [-0.72, 0.92], [-0.9, 0.9], [-1.0, 0.72], [-0.97, 0.5], [-0.85, 0]].map(([a, h]) => [out(a), top + h * size]);
  const b0 = 0.5, b1 = 0.95;
  for (let i = 0; i < edge.length; i++) { const p = edge[i], q = edge[(i + 1) % edge.length], r = [P(p[0], b0, p[1]), P(p[0], b1, p[1]), P(q[0], b1, q[1]), P(q[0], b0, q[1])]; kit.quad(...(k > 0 ? r.reverse() : r), m); }
  for (let i = 1; i < edge.length - 1; i++) { const foot = (p) => [p[0], top]; if (i === edge.length - 2) break; const a = edge[i], c = edge[i + 1]; const f = [P(a[0], b1, a[1]), P(foot(a)[0], b1, top), P(foot(c)[0], b1, top), P(c[0], b1, c[1])]; kit.quad(...(k > 0 ? f.reverse() : f), m); }
  kit.fine(() => { // foliage carved along its face, and a rolled end at the foot and the crest
    const lo = Math.min(out(-0.8), out(1.3)), F = { poly: (pts, mt) => W.poly(pts.map(([a, h, c]) => [s + a, h, c]), mt) };
    vine(F, lo, lo + 2.1 * size, top + 0.06, top + 0.7 * size, z + b1, st.wall);
    for (const [a, h, r] of [[-0.78, 0.7, 0.24], [1.14, 1.72, 0.22]]) {
      const ring = (q, e) => Array.from({ length: 12 }, (_, i) => P(out(a) + q * Math.cos(i * Math.PI / 6), e, top + h * size + q * Math.sin(i * Math.PI / 6)));
      const A = ring(r * size, b0 - 0.06), B = ring(r * size, b1 + 0.1), C = ring(r * 0.55 * size, b1 + 0.03), D = P(out(a), b1 + 0.13, top + h * size);
      for (let i = 0; i < 12; i++) { const k = (i + 1) % 12; kit.quad(A[k], A[i], B[i], B[k], m); kit.quad(B[i], C[i], C[k], B[k], m); kit.tri(C[i], D, C[k], m); }
    }
  });
}

/** The court side: coursed stone returns, each with the pale ragged strip where the two halves were to meet; then plain brick. */
function court(kit, st, infill) {
  const x = -HC - ZB, xi = -16.4, v0 = 46.2;
  for (const k of [-1, 1]) {
    const W = k > 0 ? kit.wall([[x, CORNER], [x, v0]]) : kit.wall([[x, -v0], [x, -CORNER]]), L = W.length;
    W.rect(0, L, 0, Y.par, -0.08, kit.light ? st.wall : st.joint);
    // the strip: from the belt to the attic windows, narrower toward the top
    const a = k > 0 ? 1.45 : L - 3.95, b = a + 2.5, lo = 5.0, hi = 30.3;
    kit.fine(() => {
      for (let y = 0.1, i = 0; y < 34.6; i++) {
        const base = y < 4.8, h = base ? 0.66 : y < 12.2 ? 0.52 : 0.47, t = Math.min(y + h, 34.9), m = st.ash[(i * 3 + (i >> 2)) % 4], jag = (q) => 0.05 + 0.32 * (((i >> 2) * 7 + q * 5) % 4) / 3 + 0.07 * ((i + q) % 2);
        const runs = infill && y > lo && y < hi ? [[0, a + jag(0)], [b - jag(1), L]] : [[0, L]];
        for (const [p, q] of runs) { const n = Math.max(1, Math.round((q - p) / 1.3)); for (let j = 0; j < n; j++) block(W, p + (q - p) * j / n + (j ? 0.015 : 0), p + (q - p) * (j + 1) / n - 0.015, y, t - 0.05, 0.05, 0.045, base ? st.rock[(i + j) % 4] : m); }
        y = t;
      }
      if (!infill) return;
      W.rect(a - 0.1, b + 0.1, lo - 0.1, hi, -0.05, k < 0 ? INFILL : UNBUILT); // pale at Washington Street, dark at Randolph
      W.box(a + 0.2, b - 0.05, hi, hi + 0.75, 0, 0.1, st.soot);
      // the cornices and the ledge break off on either side, each at its own length
      const stub = (prof, e0, e1, m) => { W.moulding(0, a + e0, prof, m); W.moulding(b - e1, L, prof, m); };
      stub([[4.35, 0], [4.5, 0.14], [Y.belt, 0.18], [Y.belt + 0.05, 0]], 1.3, 1.3, st.trim);
      stub([[10.12, 0], [10.3, 0.16], [Y.imp, 0.2], [Y.imp + 0.05, 0]], 0.0, 0.1, st.trim);
      stub([[11.35, 0.05], [11.7, 0.7], [Y.c1, 0.9], [Y.c1 + 0.06, 0]], -0.1, -0.05, st.trim);
      stub([[16.7, 0], [16.8, 0.2], [17.3, 0.3], [17.5, 0.32], [17.55, 0]], 0.3, 0.45, st.wall);
      stub([[18.2, 0], [18.25, 0.16], [18.95, 0.16], [19.0, 0]], -0.3, 0.55, st.dark);
      stub([[Y.cap, 0.05], [25.8, 0.24], [26.5, 0.16], [27.0, 0.8]], 0.25, 0.3, st.dark); stub([[27.0, 0.8], [27.45, 1.0], [Y.c2, 1.02], [Y.c2 + 0.07, 0]], 0.65, 0.5, st.trim);
    });
    kit.quad([xi, k * v0, 0], [x, k * v0, 0], [x, k * v0, Y.par], [xi, k * v0, Y.par], COURT);
  }
  const C = kit.wall([[xi, v0], [xi, -v0]]), xs = [];
  for (let i = 0; i < 12; i++) { const v = 4.5 + 7.5 + (i % 6) * 5.9; xs.push(v0 + (i < 6 ? v : -v)); }
  const list = [1.6, 5.9, 13.2, 20.9, 28.6].flatMap((y, i) => xs.map((s) => ({ s, w: 1.5, y, h: [2.4, 3.9, 3.9, 3.4, 3.6][i] })));
  C.rect(0, C.length, 0, Y.par, 0, COURT); list.forEach((o) => { C.rect(o.s - 0.75, o.s + 0.75, o.y, o.y + o.h, 0.02, kit.M.glass); if (!kit.light) C.box(o.s - 0.85, o.s + 0.85, o.y - 0.16, o.y, 0, 0.1, st.trim); });
  kit.flat([[-HC - ZB, -46.2], [xi, -46.2], [xi, 46.2], [-HC - ZB, 46.2]], 36, kit.M.gravel);
}
/** The many-storied rotunda between the halves (1886 atlas: 20.8 m across, its corners cut). */
function rotunda(kit, st) {
  const c = 97.89 / 2, w = c - (3.95 + HC + 16.4) + 0.05, W = 10.4, n = 7.15;
  const ring = [[c - w, VM - n], [c - w + 3.2, VM - W], [c + w - 3.2, VM - W], [c + w, VM - n], [c + w, VM + n], [c + w - 3.2, VM + W], [c - w + 3.2, VM + W], [c - w, VM + n]];
  const R = kit.wall(ring, { closed: true });
  const list = [];
  for (const i of [1, 5]) { const a = R.at[i], b = R.at[i + 1]; for (const y of [5.9, 13.2, 20.9]) for (const t of [0.25, 0.5, 0.75]) list.push({ s: a + (b - a) * t, w: 1.5, y, h: 3.8, head: 'round', reveal: 0.3, sash: { frame: SASH } }); }
  pane(kit, R, { y0: 0, y1: 28 }, COURT, list, 0);
  R.cornice(0, R.length, 28.2, { h: 0.7, out: 0.4, m: st.trim });
  kit.flat(ring, 28.2, LEAD);
  kit.pyramid(offsetRing(ring, -1.5), 28.2, 33.5, mat('#4d5a60', FAMILY.iron));
}
