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
  const county = stone('#8c8476', '#9c9484', '#757063');
  const city = stone('#80796d', '#8e877a', '#6a655b');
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
const stone = (wall, trim, dark) => ({ wall: mat(wall, FAMILY.carved), smooth: mat(trim, FAMILY.carved), trim: mat(trim, FAMILY.carved), dark: mat(dark, FAMILY.carved), rock: mat(wall, FAMILY.carved), joint: mat('#3b3731', FAMILY.carved), soot: mat('#5a554b', FAMILY.carved), low: mat(dark, FAMILY.carved), lowTrim: mat(wall, FAMILY.carved) });
const GRANITE = mat('#bab4a8', FAMILY.carved), SASH = mat('#4a4338', FAMILY.signpaint), BLIND = mat('#a89a78', FAMILY.cloth), COURT = mat('#978b76', FAMILY.brick), INFILL = mat('#c9c2b2', FAMILY.carved);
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
  const low = { ...st, wall: st.low, rock: st.low, trim: st.lowTrim, dark: st.soot };
  const Q = kit.wall([[HC + ZP - 1.5, -60], [HC + ZP - 1.5, 60]]); // the line the portico's piers stand on
  const face = (W, mid) => ({ W, mid });
  const A = face(F, 60), ends = [face(S, 30), face(N, 30)];

  /* ---- the entablatures run round every break of the plan ---- */
  const main = outline(
    [[ZP, PORT[1]], [-2, PORT[1]], [-2, TOWER], [ZR, TOWER], [ZR, BAY[0]], [-1.84, BAY[0]], [-1.84, BAY[1]], [ZR, BAY[1]], [ZR, PIER.p[0]], [0, PIER.p[0]], [0, PIER.p[1]], [ZE, PIER.p[1]], [ZE, PIER.c[0]], [0, PIER.c[0]], [0, PIER.c[1]], [ZB, PIER.c[1]], [ZB, CORNER]],
    [[END.z, END.si], [0, END.si], [0, END.so], [ZE, END.so], [ZE, END.i], [0, END.i], [0, END.o], [-1.62, END.o]], statues ? 50.3 : 46.2);
  const R = kit.wall(main), L = R.length;
  R.moulding(0, L, [[Y.imp, 0], [Y.imp + 0.12, 0.05], [11.35, 0.05], [11.45, 0.2], [11.62, 0.28], [11.7, 0.8], [11.95, 0.86], [Y.c1, 1.0], [Y.c1 + 0.06, 0]], st.trim);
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
    row(R, 0, L, 1.05, (s) => R.box(s - 0.3, s + 0.3, 10.72, 11.3, 0.05, 0.1, st.trim)); // the fluted blocks of the frieze
    row(R, 0, L, 0.84, (s) => R.moulding(s - 0.16, s + 0.16, [[26.5, 0.1], [26.52, 0.36], [26.68, 0.44], [26.76, 0.72], [26.98, 0.84], [27.0, 0.2]], st.trim));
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
  plain(A, PIER.c[0], CORNER, ZB);
  bay(A, BAY[1] - 0.05, PIER.p[0], ZR, 3, 2.7, { curved: true });
  bay(A, BAY[0], BAY[1], -2.1, 2, 3.5, { pediments: true });
  bay(A, TOWER - 0.05, BAY[0], ZR, 2, 2.65, {});
  bay(A, -TOWER, TOWER, -2, 3, 4.85, { centre: true, portico: true });
  for (const X of ends) {
    bay(X, END.so, END.i + 0.3, ZW, 2, 2.65, { pediments: true, shift: -0.15 });
    plain(X, END.i, HC + ZB, -1.62);
    bay(X, -END.so, END.so, -1.62, 3, 2.3, { centre: true, loggia: true });
  }
  // the sides of the breaks
  const jog = (X, s, z0, z1, y0 = 0, y1 = Y.c2) => { for (const k of [-1, 1]) X.W.poly([[X.mid + k * s, y0, z0], [X.mid + k * s, y0, z1], [X.mid + k * s, y1, z1], [X.mid + k * s, y1, z0]], st.wall); };
  jog(A, TOWER, ZR, -2); jog(A, BAY[0], ZR, -2.1); jog(A, BAY[1], ZR, -2.1); jog(A, PIER.p[0], ZR, ZW); jog(A, PIER.c[0] + 0.3, ZW, ZB); for (const X of ends) jog(X, END.i + 0.3, ZW, -1.62);

  /* ---- piers, pedestals and columns ---- */
  for (const k of [-1, 1]) {
    const at = (X, a, b) => { const p = X.mid + k * a, q = X.mid + k * b; return [Math.min(p, q), Math.max(p, q)]; };
    for (const [a, b] of [PIER.c, PIER.p]) order(kit, st, F, ...at(A, a, b), 0, ZW - 0.05, [0.97, 2.02]);
    order(kit, st, Q, ...at(A, ...PORT), 1.5, 0, [0.95, 2.72], { smooth: true });
    order(kit, st, Q, ...at(A, 2.0, 3.72), 1.5, 0, [0.86], { smooth: true });
    order(kit, st, F, ...at(A, 9.1, PORT[1]), -1.05, -2, [], { smooth: true, pilaster: 0.45 });
    for (const [a, b] of [[BAY[0], BAY[0] + 1.25], [BAY[1] - 1.25, BAY[1]]]) order(kit, st, F, ...at(A, a, b), -1.84, ZR, [], { pilaster: 1.1 });
    for (const X of ends) {
      order(kit, st, X.W, ...at(X, END.i, END.o), 0, ZW - 0.05, [1.02, 2.1]);
      order(kit, st, X.W, ...at(X, END.si, END.so), 0, ZW - 0.05, [0.9]);
      order(kit, st, X.W, ...at(X, END.pi, END.si), END.z, -1.62, [0.95, 2.72], { smooth: true, side: true });
      if (balusters) { const [a, b] = at(X, END.so, END.i); balustrade(kit, st, X.W, a, b, Y.c1, 13.4, -0.45); }
      const [a, b] = at(X, END.so, END.i); rail(kit, X.W, a, b, 0.05);
    }
    if (balusters) { const [a, b] = at(A, PIER.p[1], PIER.c[0]); balustrade(kit, st, F, a, b, Y.c1, 13.4, -0.45); }
    { const [a, b] = at(A, PIER.p[1], PIER.c[0]); rail(kit, F, a, b, 0.05); }
    // quoined corner of the pavilion, and the quoined tower beside the portico
    const t = at(A, 10.35, TOWER); courses(kit, low, F, ...t, 0, Y.imp, -1.86, ZR);
    quoins(kit, st, F, ...t, -2, [[Y.c1, Y.cap]], ZR);
  }
  if (balusters) for (const k of [-1, 1]) { const a = A.mid + k * 19.6, b = A.mid + k * 27; balustrade(kit, st, F, Math.min(a, b), Math.max(a, b), Y.c1, 13.15, -1.9); }
  for (const s of cornersOf(R, main)) quoins(kit, st, R, s - 0.6, s + 0.6, 0, [[0.1, Y.imp], [Y.c1, Y.cap]]);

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
/** Where the outline turns its four outer corners. */
function cornersOf(R, ring) { return ring.flatMap(([x, v], i) => (Math.abs(Math.abs(v) - CORNER) < 1e-6 && Math.abs(Math.abs(x) - (HC + ZB)) < 1e-6 ? [R.at[i]] : [])); }

/** Rusticated courses: two blocks, a plain band, a sunk panel at mid height (Taylor's 1884 plate). */
const COURSES = [[5.02, 5.5, 2], [5.66, 6.1, 1], [6.24, 6.68, 2], [6.82, 7.72, 3], [7.88, 8.34, 2], [8.48, 8.92, 1], [9.04, 9.5, 2]];
const ROCK = [[1.6, 2.2, 2], [2.33, 2.93, 2], [3.06, 3.66, 2], [3.78, 4.32, 2]];
function courses(kit, st, W, s0, s1, y0, y1, z, zb, { smooth = false } = {}) {
  const core = z - 0.1;
  if (!kit.light) W.box(s0 + 0.1, s1 - 0.1, y0, y1, zb, core, st.joint);
  W.box(s0 - 0.07, s1 + 0.07, 0, Y.base, zb, z + 0.09, smooth ? st.smooth : st.wall);
  W.moulding(s0 - 0.16, s1 + 0.16, [[4.35, z], [4.45, z + 0.1], [4.72, z + 0.18], [Y.belt, z + 0.12], [Y.belt + 0.06, zb]], st.trim);
  if (kit.light) { W.box(s0, s1, Y.base, 4.35, zb, z, smooth ? st.smooth : st.rock); W.box(s0, s1, Y.belt, Y.imp, zb, z, st.wall); }
  else {
    if (smooth) { W.moulding(s0 - 0.13, s1 + 0.13, [[0, z + 0.2], [0.62, z + 0.2], [0.7, z + 0.1], [0.7, zb]], st.smooth); W.moulding(s0 - 0.09, s1 + 0.09, [[1.3, z + 0.11], [1.4, z + 0.11], [Y.base + 0.02, z + 0.02], [Y.base + 0.02, zb]], st.trim); W.box(s0 - 0.01, s1 + 0.01, 2.88, 2.915, zb, z + 0.035, st.joint);
      W.box(s0, s1, Y.base, 2.9, zb, z + 0.03, st.smooth); W.box(s0 + 0.03, s1 - 0.03, 2.9, 4.35, zb, z, st.smooth); }
    else ROCK.forEach(([a, b], i) => blocks(kit, st, W, s0, s1, a, b, zb, z + 0.07, st.rock, i % 2 ? [0, 0.25, 0.75, 1] : [0, 0.5, 1], 0.1));
    for (const [a, b, kind] of COURSES) {
      if (kind === 2) blocks(kit, st, W, s0, s1, a, b, zb, z, st.wall, [0, 0.5, 1], 0.045);
      else if (kind === 1) { // a bull-nosed band: cut with a cable on the County's side, plain on the City's
        W.moulding(s0 - 0.03, s1 + 0.03, [[a, zb], [a, z - 0.02], [a + 0.1, z + 0.06], [b - 0.12, z + 0.06], [b, z - 0.02], [b, zb]], st.trim);
        if (st.cable) row(W, s0, s1, 0.24, (s) => W.poly([[s - 0.15, a + 0.05, z + 0.07], [s - 0.05, a + 0.05, z + 0.12], [s + 0.15, b - 0.05, z + 0.12], [s + 0.05, b - 0.05, z + 0.07]], st.wall));
      } else {
        W.box(s0 - 0.03, s1 + 0.03, a, b, zb, z + 0.03, st.trim);
        W.rect(s0 + 0.16, s1 - 0.16, a + 0.18, b - 0.18, z + 0.034, st.joint);
        W.box(s0 + 0.22, s1 - 0.22, a + 0.24, b - 0.24, z, z + 0.08, st.wall);
        if (st.cable) row(W, s0 + 0.24, s1 - 0.24, 0.42, (s) => { const r = 0.19, y = (a + b) / 2, P = (k, q) => [s + q * Math.cos(k * Math.PI / 4), y + q * Math.sin(k * Math.PI / 4)]; for (let k = 0; k < 8; k++) { const [p, t, u, v] = [P(k, r), P(k + 1, r), P(k + 1, r * 0.55), P(k, r * 0.55)]; W.poly([[...p, z + 0.09], [...t, z + 0.09], [...u, z + 0.14], [...v, z + 0.14]], st.trim); } });
      }
    }
  }
  // the carved scroll under the impost
  W.rect(s0, s1, 9.58, 10.12, z + (kit.light ? 0.01 : -0.03), st.dark);
  kit.fine(() => row(W, s0, s1, 0.36, (s) => {
    for (const k of [-1, 1]) { const c = s + k * 0.09, y = 9.86 + k * 0.08, P = (i, q) => [c + q * Math.cos(i * Math.PI / 3), y + q * Math.sin(i * Math.PI / 3)]; for (let i = 0; i < 5; i++) { const j = k > 0 ? i : i + 3; W.poly([[...P(j, 0.15), z - 0.02], [...P(j + 1, 0.15), z - 0.02], [...P(j + 1, 0.08), z + 0.07], [...P(j, 0.08), z + 0.07]], st.trim); } }
  }));
  W.moulding(s0 - 0.14, s1 + 0.14, [[10.12, z], [10.2, z + 0.1], [10.38, z + 0.2], [Y.imp, z + 0.2], [Y.imp + 0.01, zb]], st.trim);
}
/** A row of blocks with sloping margins, `cuts` along the face; e is how far the margins slope. */
function blocks(kit, st, W, s0, s1, y0, y1, zb, z, m, cuts, e) {
  const g = 0.03;
  for (let i = 0; i < cuts.length - 1; i++) {
    const l = s0 + (s1 - s0) * cuts[i] + (i ? g : 0), r = s0 + (s1 - s0) * cuts[i + 1] - (i < cuts.length - 2 ? g : 0), first = i === 0, last = i === cuts.length - 2;
    W.rect(l + e, r - e, y0 + e, y1 - e, z, m);
    W.poly([[l, y0, z - e], [r, y0, z - e], [r - e, y0 + e, z], [l + e, y0 + e, z]], m);
    W.poly([[l + e, y1 - e, z], [r - e, y1 - e, z], [r, y1, z - e], [l, y1, z - e]], m);
    W.poly([[l, y0, z - e], [l + e, y0 + e, z], [l + e, y1 - e, z], [l, y1, z - e]], m);
    W.poly([[r - e, y0 + e, z], [r, y0, z - e], [r, y1, z - e], [r - e, y1 - e, z]], m);
    // the block's return on the side of the pier, and its top and bottom beds
    if (first) { W.poly([[l, y0, zb], [l, y0, z - e], [l, y1, z - e], [l, y1, zb]], m); if (z - zb > 1) W.poly([[l - 0.002, y0, (z + zb) / 2 - g], [l - 0.002, y0, (z + zb) / 2 + g], [l - 0.002, y1, (z + zb) / 2 + g], [l - 0.002, y1, (z + zb) / 2 - g]], st.joint); }
    if (last) { W.poly([[r, y0, z - e], [r, y0, zb], [r, y1, zb], [r, y1, z - e]], m); if (z - zb > 1) W.poly([[r + 0.002, y0, (z + zb) / 2 + g], [r + 0.002, y0, (z + zb) / 2 - g], [r + 0.002, y1, (z + zb) / 2 - g], [r + 0.002, y1, (z + zb) / 2 + g]], st.joint); }
  }
  W.poly([[s0, y1, z - e], [s1, y1, z - e], [s1, y1, zb], [s0, y1, zb]], m); W.poly([[s0, y0, zb], [s1, y0, zb], [s1, y0, z - e], [s0, y0, z - e]], m);
}
function quoins(kit, st, W, s0, s1, z, runs, back = null) {
  for (const [y0, y1] of runs) {
    if (kit.light) { W.box(s0, s1, y0, y1, z - 0.02, z + 0.08, st.wall); continue; }
    const n = Math.round((y1 - y0) / 0.78), h = (y1 - y0) / n;
    W.box(s0 + 0.06, s1 - 0.06, y0, y1, z - 0.02, z + 0.02, st.joint);
    if (back !== null) for (let i = 0; i < n; i++) W.box(s0 - 0.05, s1 + 0.05, y0 + i * h + 0.1, y0 + (i + 1) * h - 0.1, back, z, st.trim);
    for (let i = 0; i < n; i++) W.moulding(s0, s1, [[y0 + i * h + 0.07, z], [y0 + i * h + 0.1, z + 0.14], [y0 + (i + 1) * h - 0.1, z + 0.14], [y0 + (i + 1) * h - 0.07, z]], st.trim);
  }
}

/** One pier of the order: rusticated storeys below, pedestal, then columns (or a square pilaster). */
function order(kit, st, W, s0, s1, z, zb, cols, { smooth = false, pilaster = 0, side = false } = {}) {
  courses(kit, { ...st, wall: st.low, rock: st.low, trim: st.lowTrim }, W, s0, s1, Y.base, Y.imp, z, zb, { smooth });
  const mid = (s0 + s1) / 2;
  if (kit.light) W.box(s0, s1, Y.c1, Y.ped, zb, z, st.trim);
  else { W.box(s0 - 0.04, s1 + 0.04, Y.c1, 12.75, zb, z + 0.02, st.trim); W.box(s0 + 0.06, s1 - 0.06, 12.75, 13.75, zb, z - 0.08, st.wall); }
  kit.fine(() => { W.box(s0 + 0.12, s0 + 0.32, 12.85, 13.65, z - 0.08, z - 0.04, st.trim); W.box(s1 - 0.32, s1 - 0.12, 12.85, 13.65, z - 0.08, z - 0.04, st.trim); W.box(s0 + 0.32, s1 - 0.32, 13.5, 13.65, z - 0.08, z - 0.04, st.trim); W.box(s0 + 0.32, s1 - 0.32, 12.85, 13.0, z - 0.08, z - 0.04, st.trim); });
  W.moulding(s0 - 0.12, s1 + 0.12, [[13.75, z - 0.08], [13.85, z + 0.02], [13.95, z + 0.14], [Y.ped - 0.05, z + 0.2], [Y.ped, z + 0.12], [Y.ped + 0.01, zb]], st.trim);
  if (pilaster) { shaft(kit, st, W, mid, s1 - s0 - 0.12, z - 0.06, zb); return; }
  for (const c of cols) column(kit, W, s0 + c, z - 0.66, 0.53, st);
  kit.fine(() => { const n = Math.max(1, Math.round((s1 - s0) / 1.5)), w = (s1 - s0 - 0.2) / n; for (let i = 0; i < n; i++) { const c = s0 + 0.1 + (i + 0.5) * w, f = (t) => W.point(c + t * w * 0.42, 26.22 - 0.3 * (1 - t * t), z + 0.06); for (let j = 0; j < 6; j++) kit.bar(f(-1 + j / 3), f(-1 + (j + 1) / 3), 0.07 + 0.035 * Math.sin(Math.PI * (j + 0.5) / 6), st.trim, 4); for (const q of [-1, 1]) leaf(W, c + q * w * 0.44, 25.88, 0.4, 0.2, z + 0.02, st.trim); } });
  // the pilasters answering them on the wall behind
  if (smooth && !side) return;
  const f = side ? 0.3 : z - 1.3, w = side ? 0.86 : s1 - s0 - 0.4, out = s0 + s1 > W.length ? 1 : -1;
  for (const c of side ? [mid + out * (0.5 * (s1 - s0) - 0.5), mid + out * (0.5 * (s1 - s0) - 1.55)] : [mid]) {
    W.moulding(c - w / 2 - 0.1, c + w / 2 + 0.1, [[Y.ped, f + 0.1], [14.4, f + 0.12], [14.5, f + 0.04], [14.62, f + 0.08], [14.75, f], [14.75, zb]], GRANITE);
    anta(kit, st, W, c, w, f, zb); capital(kit, st, W, c, w, f, zb);
  }
}
/** A square granite shaft in three drums. A deep one is two, the back one narrower, with a channel between. */
function anta(kit, st, W, s, w, z, zb) {
  const box = (k, y0, y1, a, b, m) => W.box(s - w / 2 + k, s + w / 2 - k, y0, y1, a, b, m);
  if (kit.light) return box(0, 14.75, 23.75, zb, z, GRANITE);
  const cut = z - zb > 1.3 ? [[z - 0.72, z, 0], [z - 0.9, z - 0.72, 0.2], [zb, z - 0.9, 0.07]] : [[zb, z, 0]];
  for (const [a, b, k] of cut) {
    box(k, 14.75, 23.75, a, b, k === 0.2 ? st.dark : GRANITE);
    if (k !== 0.2) for (const y of [17.5, 20.7]) box(k - 0.006, y, y + 0.035, a, b + 0.006, st.joint);
  }
}
function shaft(kit, st, W, s, w, z, zb) {
  W.moulding(s - w / 2 - 0.1, s + w / 2 + 0.1, [[Y.ped, z + 0.1], [14.4, z + 0.12], [14.5, z + 0.04], [14.62, z + 0.08], [14.75, z], [14.75, zb]], GRANITE);
  anta(kit, st, W, s, w, z, zb);
  capital(kit, st, W, s, w, z, zb);
}
function capital(kit, st, W, s, w, z, zb) {
  if (kit.light) return W.box(s - w / 2 - 0.1, s + w / 2 + 0.1, 23.75, Y.cap, zb, z + 0.15, st.trim);
  W.moulding(s - w / 2 - 0.02, s + w / 2 + 0.02, [[23.75, z], [23.85, z + 0.06], [23.95, z], [24.5, z + 0.08], [24.72, z + 0.2], [24.74, z + 0.28], [Y.cap, z + 0.28], [Y.cap, zb]], st.trim);
  kit.fine(() => { for (const [y, h, n] of [[23.95, 0.42, 4], [24.3, 0.44, 3]]) for (let i = 0; i < n; i++) leaf(W, s - w / 2 + (i + 0.5) * w / n, y, h, w / n * 0.8, z, st.dark); });
}
/** An acanthus leaf: a tongue that bends out at its tip. */
function leaf(W, s, y, h, w, z, m) {
  const a = w / 2;
  W.poly([[s - a, y, z + 0.03], [s + a, y, z + 0.03], [s + a * 0.9, y + h * 0.7, z + 0.12], [s - a * 0.9, y + h * 0.7, z + 0.12]], m);
  W.poly([[s - a * 0.9, y + h * 0.7, z + 0.12], [s + a * 0.9, y + h * 0.7, z + 0.12], [s + a * 0.5, y + h, z + 0.26], [s - a * 0.5, y + h, z + 0.26]], m);
  W.poly([[s - a * 0.5, y + h, z + 0.26], [s + a * 0.5, y + h, z + 0.26], [s + a * 0.3, y + h * 0.86, z + 0.28], [s - a * 0.3, y + h * 0.86, z + 0.28]], m);
}
/** Corinthian column, 35 ft high, of polished Maine granite; the capital is limestone. */
function column(kit, W, s, z, r, st) {
  const [e, n] = W.point(s, 0, z), y = Y.ped, segs = kit.light ? 5 : 14;
  if (!kit.light) W.box(s - r * 1.38, s + r * 1.38, y, y + 0.16, z - r * 1.38, z + r * 1.38, GRANITE);
  kit.lathe(e, n, kit.light ? [[r * 1.02, y + 0.16], [r * 0.86, 23.75], [r * 1.25, 24.74]]
    : [[r * 1.34, y + 0.16], [r * 1.36, y + 0.3], [r * 1.12, y + 0.37], [r * 1.18, y + 0.5], [r * 1.03, y + 0.58], [r, y + 0.72], [r, y + 3.2], [r * 0.86, 23.62], [r * 0.95, 23.7], [r * 0.86, 23.78]], GRANITE, segs);
  kit.fine(() => { for (const [h, k] of [[3.3, 0.999], [6.5, 0.958]]) kit.lathe(e, n, [[r * k + 0.005, y + h], [r * k + 0.005, y + h + 0.03]], st.joint, segs); });
  kit.fine(() => kit.lathe(e, n, [[r * 0.86, 23.78], [r * 0.9, 24.3], [r * 1.0, 24.55], [r * 1.25, 24.74]], st.dark, segs));
  if (!kit.light) W.box(s - r * 1.34, s + r * 1.34, 24.73, Y.cap + 0.02, z - r * 1.34, z + r * 1.34, st.trim);
  kit.fine(() => {
    for (const [tier, y0, h, out] of [[0, 23.82, 0.44, 0.9], [0.5, 24.12, 0.5, 0.95]]) for (let i = 0; i < 8; i++) {
      const a = (i + tier) * Math.PI / 4, c = Math.cos(a), d = Math.sin(a), w = r * 0.34;
      const q = (rad, side, h2) => [e + c * rad - d * side, n + d * rad + c * side, h2];
      const r0 = r * out, r1 = r0 + 0.07, r2 = r0 + 0.24;
      kit.quad(q(r0, -w, y0), q(r0, w, y0), q(r1, w * 0.95, y0 + h * 0.72), q(r1, -w * 0.95, y0 + h * 0.72), st.trim);
      kit.quad(q(r1, -w * 0.95, y0 + h * 0.72), q(r1, w * 0.95, y0 + h * 0.72), q(r2, w * 0.5, y0 + h), q(r2, -w * 0.5, y0 + h), st.trim);
    }
    for (let i = 0; i < 4; i++) { // the corner volutes
      const a = Math.PI / 4 + i * Math.PI / 2, c = Math.cos(a), d = Math.sin(a);
      kit.bar([e + c * r, n + d * r, 24.45], [e + c * r * 1.62, n + d * r * 1.62, 24.72], 0.07, st.trim, 4);
    }
  });
}

/** One bay's wall on all four storeys under the attic, with the windows each storey has. */
function windows(kit, st, W, s0, s1, z, at, { shift = 0, portico = false, loggia = false, pediments = false, curved = false } = {}) {
  const c = (s0 + s1) / 2, mid = W === undefined ? 0 : c, sign = mid > W.length / 2 ? 1 : -1;
  const xs = at.map((s) => s + shift * sign), skin = (y0, y1, m, o) => pane(kit, W, { s0, s1, y0, y1 }, m, o, z);
  if (!portico && !loggia) {
    skin(0, Y.belt, st.low, xs.map((s) => ({ s, w: 1.5, y: 1.55, h: 2.55, reveal: 0.62, sash: one(2.55) })));
    W.box(s0, s1, 0, 1.1, z, z + 0.08, st.wall);
    W.moulding(s0, s1, [[4.35, z], [4.45, z + 0.1], [4.72, z + 0.18], [Y.belt, z + 0.12], [Y.belt + 0.06, z]], st.trim, { caps: false });
    skin(Y.belt, Y.c1, st.low, xs.map((s) => ({ s, w: 1.5, y: 5.6, h: 4.4, head: 'seg', rise: 0.28, reveal: 0.65, sash: one(4.1), sill: { h: 0.2, out: 0.14, m: st.trim } })));
    kit.fine(() => xs.forEach((s) => { // the long voussoirs over the first-storey heads
      for (let k = -2; k <= 2; k++) W.box(s + k * 0.36 - 0.16, s + k * 0.36 + 0.16, 10.06, k ? 10.44 : 10.5, z, z + (k ? 0.05 : 0.12), st.trim);
    }));
    kit.fine(() => jambs(W, xs, s0, s1, 0.76, 1.5, 4.3, z, { ...st, wall: st.low }, [], 0.56));
    kit.fine(() => jambs(W, xs, s0, s1, 0.76, 5.1, 10.0, z, { ...st, wall: st.low }, [], 0.54));
  } else if (portico) {
    skin(0, Y.c1, st.wall, xs.map((s) => ({ s, w: 2.5, y: 3.02, h: 6.4, head: 'round', reveal: 0.7, sash: { type: 'door', frame: M_OAK, solid: 0.3, lights: [1, 1] }, hood: { m: st.trim, w: 0.42, out: 0.12, key: 0.45, legs: 1.2 } })));
  } else skin(0, Y.c1, st.wall, []);
  // the two storeys within the order
  W.box(s0, s1, Y.c1, 12.75, z, z + 0.12, st.trim);
  skin(Y.c1, 20.35, st.wall, xs.map((s) => ({ s, w: 1.5, y: 13.0, h: 4.12, reveal: 0.6, sash: one(4.12) })));
  skin(20.35, Y.c2, st.wall, xs.map((s) => ({ s, w: 1.3, y: 20.62, h: 3.66, head: 'round', reveal: 0.6, sash: one(3), hood: { m: st.trim, w: 0.3, out: 0.1, key: 0.24 } })));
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
        if (hoods[i]) W.moulding(s + k * 1.06 - 0.1, s + k * 1.06 + 0.1, [[16.7, z], [16.85, z + 0.08], [17.3, z + 0.1], [17.7, z + 0.26], [18.0, z + 0.3], [18.0, z]], st.trim);
        const [e, n] = W.point(s + k * 0.82, 0, z + 0.1); kit.lathe(e, n, [[0.17, 20.55], [0.13, 20.68], [0.12, 22.9], [0.21, 23.38]], st.trim, 7); W.box(s + k * 0.82 - 0.22, s + k * 0.82 + 0.22, 23.38, 23.5, z, z + 0.32, st.trim);
      }
      W.box(s - 0.97, s + 0.97, 17.12, 17.52, z, z + 0.1, st.trim); W.rect(s - 0.7, s + 0.7, 17.2, 17.44, z + 0.104, st.dark);
      if (hoods[i]) for (const k of [-1, 1]) W.moulding(s + k * 0.8 - 0.12, s + k * 0.8 + 0.12, [[19.3, z], [19.45, z + 0.12], [19.85, z + 0.2], [19.86, z]], st.trim); // blocks that carry the sill of the arched window above
    });
  });
  kit.fine(() => { jambs(W, xs, s0, s1, 0.98, 12.9, 17.1, z, st, [], 0.53); jambs(W, xs, s0, s1, 1.06, 20.55, 24.4, z, st, [], 0.45); });
  const rows = portico || loggia ? [] : [[1.55, 2.55, 1.5, 0.62], [5.6, 4.4, 1.5, 0.65]];
  for (const [y, h, w, reveal] of [...rows, [13, 4.12, 1.5, 0.6], [20.62, 3.66, 1.3, 0.6]]) room(kit, W, s0, s1, y - 0.3, y + h + 0.3, z, xs.map((s) => ({ s, y, h, w, reveal })));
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
/** Double-hung, one sheet over one, as the 1889 plate shows wherever a sash catches the light. */
const one = (h) => ({ type: 'plate', frame: SASH, transom: h / 2 });
/** What stands behind the clear sheets: an unlit room, and blinds drawn to different depths. */
function room(kit, W, s0, s1, y0, y1, z, list) {
  if (kit.light) return;
  W.rect(s0 + 0.05, s1 - 0.05, y0, y1, z - 1.5, DARK);
  list.forEach((o) => { const k = Math.abs(Math.round(o.s * 7 + o.y * 3)) % 5, d = [0, 0.3, 0.46, 0.18, 0.62][k] * o.h; if (d) W.rect(o.s - o.w / 2, o.s + o.w / 2, o.y + o.h - d, o.y + o.h, z - o.reveal - 0.1, BLIND); });
}
const M_OAK = mat('#43332a', FAMILY.signpaint);
/** Coursed stone between the openings: raised courses, as the photographs show on every pier of wall. */
function jambs(W, xs, s0, s1, half, y0, y1, z, st, skip = [], h = 0.54) {
  const edges = [s0, ...xs.slice().sort((a, b) => a - b).flatMap((s) => [s - half, s + half]), s1];
  for (let i = 0; i < edges.length; i += 2) {
    const a = edges[i], b = edges[i + 1]; if (b - a < 0.25) continue;
    for (let y = y0; y < y1 - 0.3; y += h) {
      const t = Math.min(y + h, y1); if (skip.some(([p, q]) => t - 0.1 > p && y < q)) continue;
      W.rect(a, b, t - 0.045, t, z + 0.006, st.joint);
      if (y1 < 11) W.moulding(a, b, [[y, z + 0.006], [y + 0.03, z + 0.05], [t - 0.07, z + 0.05], [t - 0.045, z + 0.006]], st.wall, { caps: false });
    }
  }
}
/** Full detail cuts the wall; a phone gets the same openings as panes on it. */
function pane(kit, W, r, m, list, z) {
  if (!kit.light) return W.skin(r, m, list, { z });
  W.rect(r.s0, r.s1, r.y0, r.y1, z, m);
  for (const o of list) {
    const l = o.s - o.w / 2, q = o.s + o.w / 2, top = o.y + o.h, g = o.sash?.type === 'door' ? M_OAK : kit.M.glass;
    if (o.head === 'round') W.face([[l, o.y], [q, o.y], [q, top - o.w / 2], [o.s + o.w * 0.3, top - o.w * 0.1], [o.s - o.w * 0.3, top - o.w * 0.1], [l, top - o.w / 2]], z + 0.03, g);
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
    const z = 2.0, hw = END.pi, r = 1.5, spring = 7.75;
    W.skin({ s0: mid - hw, s1: mid + hw, y0: 0, y1: Y.imp }, st.lowTrim, [{ s: mid, w: 2 * r, y: 0.02, h: spring + r, head: 'round', reveal: 2.4, sash: { type: 'none' }, hood: { m: st.trim, w: 0.34, out: 0.3 } }], { z });
    kit.fine(() => { for (const [q, w, out] of [[0.34, 0.2, 0.2], [0.54, 0.24, 0.1]]) arch(W, mid, spring, r + q, w, z, out, st.lowTrim); });
    W.moulding(mid - 0.34, mid + 0.34, [[spring + r - 0.05, z + 0.34], [spring + r + 0.4, z + 0.5], [Y.imp - 0.1, z + 0.42], [Y.imp - 0.05, z + 0.66], [Y.imp + 0.15, z + 0.66], [Y.imp + 0.15, z]], st.trim);
    W.moulding(mid - hw, mid + hw, [[Y.imp - 0.2, z], [Y.imp - 0.1, z + 0.12], [Y.imp + 0.1, z + 0.16], [Y.imp + 0.12, z]], st.trim, { caps: false });
    for (const k of [-1, 1]) {
      const c = mid + k * (r + 0.6), b = (x, y0, y1, out, m) => W.box(c - x, c + x, y0, y1, z, z + out, m);
      if (kit.light) { b(0.62, 0, spring, 0.4, st.lowTrim); continue; }
      b(0.66, 0, 0.75, 0.5, st.lowTrim); b(0.6, 0.75, 2.55, 0.42, st.smooth);
      W.moulding(c - 0.66, c + 0.66, [[2.55, z + 0.42], [2.65, z + 0.5], [2.8, z + 0.5], [2.95, z + 0.36], [2.96, z]], st.trim);
      b(0.5, 2.95, 6.6, 0.3, st.lowTrim);
      kit.fine(() => { W.rect(c - 0.34, c + 0.34, 3.15, 6.45, z + 0.305, st.soot); for (let y = 3.2; y < 6.3; y += 0.36) { leaf(W, c - 0.13, y, 0.4, 0.26, z + 0.3, st.trim); leaf(W, c + 0.13, y + 0.16, 0.4, 0.26, z + 0.3, st.trim); } });
      W.moulding(c - 0.62, c + 0.62, [[6.6, z + 0.3], [6.72, z + 0.42], [6.95, z + 0.44], [6.98, z + 0.34], [7.25, z + 0.34], [7.35, z + 0.5], [7.6, z + 0.66], [spring, z + 0.66], [spring + 0.02, z]], st.trim);
    }
    const zi = z - 2.4, n = 9, j = kit.light ? 3 : 1;
    W.skin({ s0: mid - r - 0.3, s1: mid + r + 0.3, y0: 0, y1: Y.imp - 0.3 }, st.low, [{ s: mid, w: 2.6, y: 1.6, h: 7.4, head: 'round', reveal: 0.12, sash: { type: 'door', frame: M_OAK, solid: 0.3, lights: [1, 1] } }], { z: zi });
    for (let i = 0; i < n; i += j) W.box(mid - r, mid + r, 0, (i + j) * 1.6 / n, zi, z - 0.25 - i * 0.22, st.smooth);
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
  const win = (s) => ({ s, w: 1.55, y: 28.45, h: 3.85, reveal: 0.5, sash: one(3.85) });
  const wall = (W, s0, s1, z, xs, o = {}) => {
    pane(kit, W, { s0, s1, y0: floor, y1: top + 0.1 }, st.wall, xs.map(win), z);
    kit.fine(() => jambs(W, xs, s0, s1, 1.0, 28.2, 32.6, z, st));
    W.moulding(s0, s1, [[32.72, z], [32.8, z + 0.05], [32.86, z + 0.16], [33.05, z + 0.24], [33.06, z]], st.trim, { caps: false });
    room(kit, W, s0, s1, 28.2, 32.6, z, xs.map(win));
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
    kit.fine(() => { for (let i = 0; i < 3; i++) leaf(W, s - w / 2 + (i + 0.5) * w / 3, 32.98, 0.5, w / 3.6, z, st.trim); const n = Math.round(w / 0.2); for (let i = 0; i < n; i++) W.box(s - w / 2 + (i + 0.3) * w / n, s - w / 2 + (i + 0.7) * w / n, 28.9, 32.6, z, z + 0.035, st.trim); });
  };
  const jog = (W, s, z0, z1) => W.poly([[s, floor, z0], [s, floor, z1], [s, top, z1], [s, top, z0]], st.wall);
  for (const k of [-1, 1]) {
    const at = (c, a, b) => [c + Math.min(k * a, k * b), c + Math.max(k * a, k * b)], o = (a) => mid + k * a;
    wall(F, ...at(mid, PIER.p[0], CORNER), ZB, [41.15, 43.9, 46.7].map(o), { arch: true });
    wall(F, ...at(mid, 27.2, PIER.p[0]), ZR, [29.6, 32.3, 35].map(o), { arch: statues });
    wall(F, ...at(mid, 19.3, 27.2), -2.6, [21.75, 24.75].map(o), { hoods: true });
    wall(F, ...at(mid, 12.1, 19.3), ZR, [13.0, 15.55, 18.1].map(o), { arch: true });
    F.rect(...at(mid, 9.6, 12.1), floor, top + 0.1, -2, st.wall); quoins(kit, st, F, ...at(mid, 10.3, 12.1), -2, [[floor, top]], ZR);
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
  for (const s of cornersOf(R, ring)) quoins(kit, st, R, s - 0.62, s + 0.62, 0, [[floor, top]]);
  // entablature, cornice, parapet
  if (light) R.moulding(0, L, [[top, 0], [35.26, 0.68], [Y.c3 + 0.06, 0.02]], st.trim);
  else R.moulding(0, L, [[top, 0], [33.9, 0.03], [33.92, 0.08], [34.15, 0.1], [34.17, 0.02], [34.6, 0.02], [34.66, 0.16], [34.84, 0.2], [34.88, 0.5]], st.trim);
  kit.fine(() => { R.moulding(0, L, [[34.88, 0.5], [35.02, 0.5], [35.02, 0.54]], st.trim); R.moulding(0, L, [[35.02, 0.54], [35.12, 0.56], [35.26, 0.66]], st.soot); R.moulding(0, L, [[35.26, 0.68], [Y.c3, 0.68], [Y.c3 + 0.06, 0.02]], st.trim); });
  kit.fine(() => row(R, 0, L, 0.62, (s) => R.box(s - 0.13, s + 0.13, 34.68, 34.88, 0.16, 0.46, st.trim)));
  R.moulding(0, L, [[Y.c3 + 0.06, 0.02], [35.75, 0.06], [35.8, -0.06], [36.72, -0.06], [36.8, 0.08], [Y.par, 0.12], [Y.par, -0.4]], st.trim);
  kit.fine(() => row(R, 0, L, 1.3, (s) => R.box(s - 0.42, s + 0.42, 35.95, 36.55, -0.07, -0.02, st.wall)));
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
 * The sculpture over the second cornice. On Clark Street a draped woman stood on each pier, one
 * arm bent with her cloak over it (Taylor 1884). Everywhere else a low group lay there: a tall
 * scroll against the corner, leaves, and a crouching beast looking out (the 1889 and 1892 plates).
 * They are shaped, not boxed, and are a likeness of the mass only: no close view of one is known.
 * `k` is the side of the front it stands on; the scroll's tall end is toward the building's corner.
 */
function group(kit, st, W, s, z, kind, k, size = 1) {
  const y = Y.c2 + 0.05, m = st.trim, P = (a, b, h) => W.point(s + a, h, z + b);
  if (kind === 'figure') {
    W.moulding(s - 1.15, s + 1.15, [[y, z + 1.95], [y + 0.3, z + 1.95], [y + 0.36, z + 1.8], [y + 0.5, z + 1.7], [y + 0.52, z]], m);
    W.moulding(s - 0.75, s + 0.75, [[y + 0.52, z + 1.72], [y + 1.0, z + 1.62], [y + 1.02, z]], m);
    woman(kit, m, (a, b, h) => P(a * 1.25, 1.15 + b * 1.2, h), y + 0.95, 4.15);
    return;
  }
  const w = 1.45 * size;
  W.box(s - w, s + w, y, y + 0.82, z + 0.3, z + 1.75, m); W.box(s - w - 0.07, s + w + 0.07, y + 0.82, y + 0.95, z + 0.25, z + 1.82, m);
  const top = y + 0.95, out = (a) => k * a * size;
  // the scroll: a slab with a hollow back, high at the corner
  const edge = [[1.35, 0], [1.35, 2.15], [1.2, 2.25], [1.0, 2.15], [0.82, 1.75], [0.55, 1.35], [0.2, 1.1], [-0.25, 1.0], [-0.3, 0]].map(([a, h]) => [out(a), top + h * size]);
  for (const b of kit.light ? [0.95] : [0.45, 0.95]) for (let i = 1; i < edge.length - 1; i++) kit.tri(...[edge[0], edge[i], edge[i + 1]].map(([a, h]) => P(a, b, h)), m);
  edge.forEach((p, i) => { const q = edge[(i + 1) % edge.length], r = [P(p[0], 0.45, p[1]), P(p[0], 0.95, p[1]), P(q[0], 0.95, q[1]), P(q[0], 0.45, q[1])]; kit.quad(...r, m); if (!kit.light) kit.quad(...r.slice().reverse(), m); });
  for (let i = 1; i < edge.length - 1; i++) { const t = [edge[0], edge[i], edge[i + 1]]; for (const b of kit.light ? [0.95] : [0.45, 0.95]) kit.tri(...t.slice().reverse().map(([a, h]) => P(a, b, h)), m); }
  kit.fine(() => {
    const B = (a, b, h, ra, rb, rh, n = 7, f = 0) => lump(kit, m, P, out(a), b, top + h * size, ra * size, rb * size, rh * size, n, f);
    B(0.85, 1.05, 0.55, 0.42, 0.34, 0.55, 11, 0.3); B(0.45, 1.25, 0.28, 0.3, 0.26, 0.28, 9, 0.35); // leaves
    // the beast: haunch, chest, mane, muzzle, forepaws
    B(0.02, 1.05, 0.62, 0.55, 0.42, 0.6); B(-0.5, 1.1, 0.78, 0.5, 0.42, 0.72); B(-0.86, 1.18, 1.3, 0.46, 0.46, 0.52, 13, 0.16); B(-1.02, 1.46, 1.34, 0.25, 0.26, 0.28); B(-1.08, 1.64, 1.22, 0.15, 0.16, 0.16, 6);
    for (const q of [-0.24, 0.2]) { kit.bar(P(out(-0.66 + q), 1.2, top + 0.55 * size), P(out(-0.72 + q), 1.6, top + 0.14 * size), 0.15 * size, m, 6); B(-0.72 + q, 1.62, 0.12, 0.16, 0.2, 0.13, 6); }
  });
  if (size === 1 && !kit.light) { // the small block beside it, with a rolled cushion
    const c = s + k * -2.05; W.box(c - 0.42, c + 0.42, y, y + 0.8, z + 0.35, z + 1.45, m);
    kit.bar(W.point(c, y + 1.06, z + 0.4), W.point(c, y + 1.06, z + 1.5), 0.27, m, kit.light ? 6 : 12);
  }
}
/** A rounded lump, its radii along the wall, outward and up. */
/** `rough` breaks the surface into tufts, for a mane or a bunch of leaves. */
function lump(kit, m, P, a, b, h, ra, rb, rh, n, rough = 0) {
  const J = rough ? 6 : 4, rings = []; for (let j = 0; j <= J; j++) { const t = -Math.PI / 2 + Math.PI * j / J; rings.push(Array.from({ length: n }, (_, i) => { const q = 2 * Math.PI * i / n, g = 1 + rough * (Math.abs(Math.sin(i * 12.9898 + j * 78.233)) * 2 - 1); return P(a + ra * g * Math.cos(t) * Math.cos(q), b + rb * g * Math.cos(t) * Math.sin(q), h + rh * Math.sin(t)); })); }
  loft(kit, rings, m);
}
function loft(kit, rings, m) { for (let j = 0; j < rings.length - 1; j++) { const A = rings[j], B = rings[j + 1], n = A.length; for (let i = 0; i < n; i++) { const k = (i + 1) % n; kit.quad(A[k], A[i], B[i], B[k], m); } } }
function woman(kit, m, P, y, H) {
  const n = kit.light ? 5 : 20;
  const body = [[0, 0.50, 0.42, 0.13, 0.04], [0.06, 0.47, 0.40, 0.14, 0.04], [0.16, 0.43, 0.37, 0.14, 0.03], [0.28, 0.40, 0.36, 0.13, 0.0], [0.38, 0.39, 0.36, 0.11, -0.03], [0.46, 0.40, 0.34, 0.09, -0.05], [0.54, 0.37, 0.31, 0.06, -0.04], [0.6, 0.31, 0.27, 0.05, -0.02], [0.66, 0.34, 0.29, 0.04, 0], [0.73, 0.39, 0.30, 0.03, 0.01], [0.785, 0.42, 0.25, 0.02, 0.01], [0.815, 0.34, 0.20, 0, 0.01], [0.835, 0.17, 0.15, 0, 0.01], [0.855, 0.11, 0.12, 0, 0.01], [0.87, 0.125, 0.15, 0, 0.0], [0.895, 0.16, 0.19, 0, 0.0], [0.93, 0.18, 0.20, 0, -0.01], [0.965, 0.155, 0.17, 0, -0.01], [0.99, 0.08, 0.09, 0, -0.01], [1, 0.01, 0.01, 0, -0.01]];
  loft(kit, body.map(([t, ra, rb, f, c]) => Array.from({ length: n }, (_, i) => { const a = 2 * Math.PI * i / n, g = 1 + f * Math.sin(9 * a + t * 5) - f * 0.3; return P(c + ra * g * Math.cos(a), rb * g * Math.sin(a), y + t * H); })), m);
  if (kit.light) return;
  const tube = (pts) => loft(kit, pts.map(([a, b, h, r]) => Array.from({ length: 9 }, (_, i) => { const q = 2 * Math.PI * i / 9; return P(a + r * Math.cos(q), b + r * Math.sin(q), y + h * H); })), m);
  tube([[-0.4, 0.06, 0.45, 0.02], [-0.42, 0.13, 0.46, 0.075], [-0.46, 0.1, 0.54, 0.085], [-0.49, 0.03, 0.62, 0.11], [-0.45, 0.0, 0.7, 0.13], [-0.37, 0, 0.78, 0.14], [-0.3, 0, 0.805, 0.06]]);
  tube([[0.62, 0.1, 0.16, 0.05], [0.63, 0.12, 0.2, 0.15], [0.62, 0.14, 0.34, 0.16], [0.6, 0.17, 0.5, 0.17], [0.58, 0.16, 0.59, 0.19], [0.52, 0.06, 0.66, 0.15], [0.42, 0, 0.75, 0.14], [0.32, 0, 0.805, 0.06]]);
  lump(kit, m, P, 0.5, 0.38, y + 0.61 * H, 0.2, 0.16, 0.1, 8);
  lump(kit, m, P, 0, -0.1, y + 0.935 * H, 0.19, 0.19, 0.2, 9);
}

/** The court side: stone returns with their toothed, unfinished panels, then plain brick. */
function court(kit, st, infill) {
  const x = -HC - ZB, xi = -16.4, v0 = 46.2;
  for (const k of [-1, 1]) {
    const W = k > 0 ? kit.wall([[x, CORNER], [x, v0]]) : kit.wall([[x, -v0], [x, -CORNER]]);
    W.rect(0, W.length, 0, Y.par, 0, st.wall);
    const a = k > 0 ? 1.3 : W.length - 4.05;
    if (infill) { const q = k > 0 ? a + 2.8 : 0, t = k > 0 ? W.length : a - 0.05; W.moulding(q, t, [[11.35, 0.05], [11.7, 0.8], [Y.c1, 1], [Y.c1 + 0.06, 0]], st.trim); W.moulding(q, t, [[Y.cap, 0.05], [25.8, 0.24], [26.56, 0.15], [27.0, 0.9], [27.45, 1.11], [Y.c2, 1.11], [Y.c2 + 0.07, 0]], st.trim);
      W.rect(a, a + 2.75, 5.7, 30.4, 0.03, INFILL); W.box(a - 0.2, a + 2.95, 30.4, 31.1, 0, 0.14, st.dark); }
    kit.fine(() => { for (const [p, q] of [[0, a], [a + 2.75, W.length]]) for (let y = 5, i = 0; y < 35; y += 0.72, i++) W.box(p, q, y, y + 0.58, 0, 0.07, i % 2 ? st.wall : st.trim); });
    kit.quad([xi, k * v0, 0], [x, k * v0, 0], [x, k * v0, Y.par], [xi, k * v0, Y.par], COURT);
  }
  const C = kit.wall([[xi, v0], [xi, -v0]]), xs = [];
  for (let i = 0; i < 12; i++) { const v = 4.5 + 7.5 + (i % 6) * 5.9; xs.push(v0 + (i < 6 ? v : -v)); }
  const list = [1.6, 5.9, 13.2, 20.9, 28.6].flatMap((y, i) => xs.map((s) => ({ s, w: 1.5, y, h: [2.4, 3.9, 3.9, 3.4, 3.6][i], head: 'seg', reveal: 0.3, sash: { type: 'none' }, sill: { h: 0.16, out: 0.08, m: st.trim } })));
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
