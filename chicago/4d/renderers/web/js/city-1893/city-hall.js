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
const COURT_X = -16.4, COURT_V = 46.2; // the plain wall of the court, and where the stone returns end
const HC = 19.55, DS = 53.27, VM = 56.9;
const PIER = { c: [47.86, 50.81], p: [36.73, 39.74] };        // the two piers of a street-front pavilion
const BAY = [18.4, 28.21], TOWER = 11.3, PORT = [6.57, 10.24], CORNER = 51.65, ZB = -1.6, ZW = -2.1, ZE = -2, ZR = -3.2, ZP = 2.12;
const END = { o: 17.31, i: 14.19, so: 8.32, si: 6.59, pi: 3.2, z: 2.64, wall: -0.05 };
// Heights: belt, impost, first cornice, pedestal cap, capital top, second cornice, attic cornice, parapet.
const Y = { base: 1.47, belt: 4.81, imp: 10.5, c1: 12.26, ped: 14.2, cap: 25.03, c2: 27.55, a0: 33.6, c3: 35.35, par: 37.1 };

export function draw(full) {
  const kit = full.light ? plainer(full) : full;
  // Limestone both, the County's softer and paler, the City's darker and harder; soot on each.
  const county = stone('#82827d', '#a9a8a2', '#5a5955', '#74736d');
  county.foot = [mat('#7c7c79', FAMILY.carved), mat('#868683', FAMILY.carved)]; // the entrance piers stand on a darker, dressed base (1898)
  const city = stone('#82827d', '#a09f99', '#64645f', '#787771');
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
  rock: [0.97, 1.08, 1.02, 1.12, 0.94].map((k) => mat(shade(wall, k), FAMILY.carved)), ash: [0.94, 1.06, 0.99, 1.12].map((k) => mat(shade(wall, k), FAMILY.carved)),
  joint: mat(shade(wall, 0.44), FAMILY.carved), soot: mat('#3e3c37', FAMILY.carved), black: mat('#33322d', FAMILY.carved), low: mat(shade(wall, 0.9), FAMILY.carved), lowTrim: mat(shade(trim, 0.94), FAMILY.carved), pale: [1, 0.94, 1.05, 0.97].map((k) => mat(shade(trim, k), FAMILY.carved)), hex: { wall, trim },
});
const shade = (hex, k) => '#' + [1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k)).toString(16).padStart(2, '0')).join('');
const GRANITE = mat('#c2c0ba', FAMILY.carved), GRANITE2 = mat('#a9a7a1', FAMILY.carved), SASH = mat('#3f3a32', FAMILY.signpaint), COURT = mat('#978b76', FAMILY.brick), UNBUILT = mat('#6a665d', FAMILY.carved), INFILL = mat('#bdb8ac', FAMILY.carved), BRIGHT = mat('#e6e5e0', FAMILY.signpaint);
const DARK = mat('#1d1b19', FAMILY.signpaint), IRON = mat('#2b2c2e', FAMILY.iron), LEAD = mat('#5d5b56', FAMILY.iron);

/*
 * Low relief too fine to cut: each pattern is painted once in the stone's own tones, as a shadow, a
 * body and a lit edge, and laid along the band it belongs to.
 */
function figures(kit, st) {
  const { wall, trim } = st.hex, t = { deep: shade(wall, 0.56), body: shade(trim, 0.9), lit: shade(trim, 1.1) };
  const passes = (g, draw) => { g.lineCap = g.lineJoin = 'round'; for (const [c, k, d] of [[t.deep, 1.55, 0.018], [t.body, 1, 0], [t.lit, 0.42, -0.008]]) { g.fillStyle = g.strokeStyle = c; g.save(); g.translate(d, d); draw(k); g.restore(); } };
  const line = (g, pts, w) => { g.lineWidth = w; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.stroke(); };
  // a lobed leaf from (x, y), heading a
  const leaf = (g, x, y, a, l, w, k) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); const n = 3; for (const q of [1, -1]) for (let i = 0; i < n; i++) { const u = q > 0 ? i : n - 1 - i, a0 = l * (u + 0.1) / n, a1 = l * (u + 1) / n, b = w * k * Math.sin(Math.PI * (u + 0.9) / (n + 0.8)) * 0.62; if (q > 0) g.quadraticCurveTo(a0 + l * 0.1, b * 1.5, a1, b * 0.55); else g.quadraticCurveTo(a1 - l * 0.06, -b * 1.5, a0, -b * 0.45); } g.closePath(); g.fill(); g.restore(); };
  const spiral = (c, y, r, d, a0, turns) => Array.from({ length: 30 }, (_, i) => { const u = i / 29, a = a0 + d * u * turns * 2 * Math.PI, q = r * (1 - 0.78 * u); return [c + q * Math.cos(a), y + q * Math.sin(a)]; });
  /** A winding stem with a volute in every bend, leaves thrown off at the turns. */
  const rinceau = (w, h, n, ground) => kit.figure(w, h, (g) => {
    if (ground) { g.fillStyle = shade(wall, ground); g.fillRect(-1, -1, w + 2, h + 2); }
    const p = w / n;
    passes(g, (k) => {
      line(g, Array.from({ length: 24 * n + 9 }, (_, i) => { const x = (i - 4) * p / 24; return [x, h / 2 + h * 0.36 * Math.sin(Math.PI * x / p)]; }), h * 0.085 * k);
      for (let i = -1; i <= n; i++) {
        const c = (i + 0.5) * p, d = i % 2 ? 1 : -1; // the bend runs low on even units
        line(g, spiral(c, h * (0.5 - d * 0.03), Math.min(h * 0.33, p * 0.4), d, d > 0 ? Math.PI * 1.1 : Math.PI * 0.9, 1.35), h * 0.07 * k);
        g.beginPath(); g.arc(c, h * (0.5 - d * 0.03), h * 0.085 * k, 0, 7); g.fill();
        for (const [dx, a, l] of [[-0.02, -d * 1.0, 0.36], [0.14, -d * 0.3, 0.3], [-0.06, -d * 1.9, 0.34], [-0.2, -d * 2.7, 0.26]]) leaf(g, i * p + dx * p, h * (0.5 - d * 0.04), a, h * l, h * 0.17, k);
        for (const [dx, a] of [[-0.16, -2.6], [0.16, -0.5]]) leaf(g, c + p * dx, h * (0.5 + d * 0.34), -d * a, h * 0.26, h * 0.15, k);
      }
    });
  }, { res: 130 });
  return {
    band: rinceau(2.2, 0.52, 4, 0.84), frieze: rinceau(2.4, 0.6, 4, 0.94), parapet: rinceau(2.2, 0.66, 4, 0.92), head: rinceau(1.9, 0.72, 4, 0.88),
    chain: kit.figure(1.44, 0.38, (g) => { // two waves that cross, a button in every eye
      g.fillStyle = shade(wall, 0.6); g.fillRect(-1, -1, 4, 3);
      passes(g, (k) => { for (const q of [1, -1]) line(g, Array.from({ length: 60 }, (_, i) => { const x = -0.1 + i * 0.028; return [x, 0.19 + q * 0.12 * Math.sin(Math.PI * x / 0.36)]; }), 0.052 * k); for (let i = -1; i < 5; i++) { g.beginPath(); g.arc((i + 0.5) * 0.36, 0.19, 0.045 * k, 0, 7); g.fill(); } });
    }, { res: 150 }),
    // the spray on the block over each capital
    spray: kit.figure(1.9, 0.62, (g) => passes(g, (k) => {
      for (const q of [-1, 1]) {
        line(g, Array.from({ length: 20 }, (_, i) => [0.95 + q * (0.06 + i * 0.042), 0.36 + 0.13 * Math.sin(i * 0.36) ]), 0.05 * k); line(g, spiral(0.95 + q * 0.62, 0.3, 0.17, q, q > 0 ? Math.PI * 0.8 : Math.PI * 0.2, 1.3), 0.05 * k);
        for (const [x, y, a, l, w] of [[0.1, 0.34, -0.9, 0.3, 0.2], [0.26, 0.44, -0.5, 0.26, 0.2], [0.3, 0.42, 0.7, 0.2, 0.16], [0.5, 0.36, -1.2, 0.24, 0.16], [0.7, 0.42, 0.4, 0.22, 0.16], [0.78, 0.3, -0.4, 0.15, 0.14]]) leaf(g, 0.95 + q * x, y, q > 0 ? a : Math.PI - a, l, w, k);
      }
      for (const a of [-2.3, -1.95, -1.57, -1.2, -0.85]) leaf(g, 0.95, 0.5, a, 0.4, 0.15, k); g.beginPath(); g.arc(0.95, 0.46, 0.07 * k, 0, 7); g.fill();
    }), { res: 130 }),
    // scrolled leafage in the corner over an arch, left hand; `flip` lays it the other way
    // one broad lobed leaf between two curled ones, for the attic capitals; and the leaf down a keystone
    cap: kit.figure(0.5, 0.56, (g) => { g.fillStyle = shade(wall, 0.5); g.fillRect(-1, -1, 3, 3); passes(g, (k) => {
      for (const c of [-0.25, 0.25, 0.75]) { for (const [dx, a, l, w] of [[0, -1.57, 0.5, 0.24], [-0.02, -2.2, 0.3, 0.16], [0.02, -0.94, 0.3, 0.16]]) leaf(g, c + dx, 0.57, a, l, w, k); line(g, spiral(c - 0.25 + 0.07, 0.13, 0.08, 1, Math.PI * 0.5, 1.1), 0.035 * k); line(g, spiral(c - 0.25 - 0.07, 0.13, 0.08, -1, Math.PI * 0.5, 1.1), 0.035 * k); }
    }); }, { res: 200 }),
    key: kit.figure(0.56, 0.72, (g) => { g.fillStyle = shade(trim, 0.8); g.fillRect(-1, -1, 3, 3); passes(g, (k) => {
      for (const [x, y, a, l, w] of [[0.28, 0.06, 1.57, 0.62, 0.3], [0.26, 0.1, 2.2, 0.32, 0.18], [0.3, 0.1, 0.94, 0.32, 0.18], [0.26, 0.3, 2.3, 0.3, 0.16], [0.3, 0.3, 0.84, 0.3, 0.16]]) leaf(g, x, y, a, l, w, k);
    }); }, { res: 180 }),
    // an eighth of a capital's bell: two tiers of leaves with dark between
    bell: kit.figure(0.42, 1.24, (g) => { g.fillStyle = shade(wall, 0.27); g.fillRect(-1, -1, 3, 4); passes(g, (k) => {
      for (const c of [0, 0.42]) { leaf(g, c, 0.8, -1.57, 0.54, 0.3, k); leaf(g, c, 0.66, -2.3, 0.22, 0.14, k); leaf(g, c, 0.66, -0.84, 0.22, 0.14, k); line(g, spiral(c + (c ? -0.11 : 0.11), 0.14, 0.085, c ? 1 : -1, Math.PI * 0.5, 1.2), 0.03 * k); }
      leaf(g, 0.21, 1.25, -1.57, 0.5, 0.3, k); leaf(g, 0.21, 1.2, -2.2, 0.24, 0.14, k); leaf(g, 0.21, 1.2, -0.94, 0.24, 0.14, k);
    }); }, { res: 170 }),
    // a vine climbing the jamb of an arched entrance
    jamb: kit.figure(0.72, 3.4, (g) => { g.fillStyle = shade(wall, 0.72); g.fillRect(-1, -1, 4, 6); passes(g, (k) => {
      const x = (y) => 0.36 + 0.13 * Math.sin(Math.PI * y / 0.425); line(g, Array.from({ length: 90 }, (_, i) => [x(i * 0.04 - 0.08), i * 0.04 - 0.08]), 0.045 * k);
      for (let i = 0; i < 8; i++) { const y = (i + 0.5) * 0.425, d = i % 2 ? -1 : 1; line(g, spiral(0.36 - d * 0.1, y, 0.13, d, d > 0 ? 0.2 : Math.PI - 0.2, 1.1), 0.035 * k); for (const [dy, a, l] of [[-0.12, -0.5, 0.24], [0.06, 0.35, 0.22], [0.2, -0.9, 0.2]]) leaf(g, x(y + dy), y + dy, d > 0 ? a : Math.PI - a, l, 0.17, k); }
    }); }, { res: 130 }),
    corner: kit.figure(1.3, 1.9, (g) => { g.save(); g.beginPath(); g.rect(-0.1, -0.1, 1.5, 2.1); g.arc(1.3 + 1.52, 0.02 + 2.5, 2.36, 0, 7, true); g.clip('evenodd'); passes(g, (k) => {
      line(g, [[0.12, 1.85], [0.14, 1.4], [0.24, 1.0], [0.42, 0.7]], 0.06 * k); line(g, spiral(0.5, 0.42, 0.27, 1, Math.PI * 0.6, 1.4), 0.06 * k); line(g, spiral(1.02, 0.2, 0.15, -1, Math.PI * 0.9, 1.2), 0.045 * k); line(g, [[0.56, 0.16], [0.7, 0.13], [0.82, 0.18], [0.9, 0.3]], 0.045 * k);
      for (const [x, y, a, l, w] of [[0.14, 1.7, -0.7, 0.26, 0.18], [0.14, 1.5, -2.2, 0.2, 0.16], [0.18, 1.25, -0.5, 0.34, 0.2], [0.2, 1.05, -2.3, 0.24, 0.18], [0.3, 0.85, 0.1, 0.34, 0.2], [0.24, 0.72, -2.4, 0.3, 0.2], [0.72, 0.3, -0.6, 0.28, 0.18], [0.3, 0.2, -2.5, 0.28, 0.18], [0.66, 0.15, -0.5, 0.2, 0.14]]) leaf(g, x, y, a, l, w, k);
    }); g.restore(); }, { res: 130 }),
  };
}
const flip = (uv) => uv && [uv[2], uv[1], uv[0], uv[3]];

/** Mirror a run of [z, v] points about the centre line. */
const both = (pts) => [...pts.map(([z, v]) => [z, -v]).reverse(), ...pts];

/** `v0` is where the run starts on the court side: short of the unfinished panel where there is one. */
function outline(front, end, v0 = 46.2, pier = null) {
  const f = both(front).map(([z, v]) => [HC + z, v]), e = both(end);
  const south = e.map(([z, x]) => [x, -DS - z]), north = e.map(([z, x]) => [-x, DS + z]);
  const turn = pier ? [[-HC - ZB, CORNER], [-HC - ZB, pier[1]], [-HC, pier[1]], [-HC, pier[0]], [-HC - ZB, pier[0]], [-HC - ZB, v0]] : [[-HC - ZB, CORNER], [-HC - ZB, v0]]; // the City's corner pier turns onto the court
  return [...turn.map(([x, v]) => [x, -v]).reverse(), ...south, ...f, ...north, ...turn];
}

function half(kit, st, { statues, balusters }) {
  const { light, M } = kit; if (!light) st.fig = figures(kit, st);
  const F = kit.wall([[HC, -60], [HC, 60]]), S = kit.wall([[-30, -DS], [30, -DS]]), N = kit.wall([[30, DS], [-30, DS]]);
  const low = { ...st, trim: st.lowTrim }, O = kit.wall([[-HC, 60], [-HC, -60]]);
  const Q = kit.wall([[HC + ZP - 1.5, -60], [HC + ZP - 1.5, 60]]); // the line the portico's piers stand on
  const face = (W, mid) => ({ W, mid });
  const A = face(F, 60), ends = [face(S, 30), face(N, 30)];

  /* ---- the entablatures run round every break of the plan ---- */
  const main = outline(
    [[ZP, PORT[1]], [-2, PORT[1]], [-2, TOWER], [ZR, TOWER], [ZR, BAY[0]], [-1.84, BAY[0]], [-1.84, BAY[1]], [ZR, BAY[1]], [ZR, PIER.p[0]], [0, PIER.p[0]], [0, PIER.p[1]], [ZE, PIER.p[1]], [ZE, PIER.c[0]], [0, PIER.c[0]], [0, PIER.c[1]], [ZB, PIER.c[1]], [ZB, CORNER]],
    [[END.z, END.si], [0, END.si], [0, END.so], [ZE, END.so], [ZE, END.i], [0, END.i], [0, END.o], [-1.62, END.o]], statues ? 50.3 : 46.2, statues ? null : PIER.c);
  const R = kit.wall(main), L = R.length;
  R.moulding(0, L, [[Y.imp, 0], [Y.imp + 0.06, 0.16], [10.7, 0.2], [10.72, 0.24], [11.4, 0.25]], st.trim); R.moulding(0, L, [[11.4, 0.25], [11.46, 0.27], [11.62, 0.28], [11.7, 0.8]], st.dark); R.moulding(0, L, [[11.7, 0.8], [11.95, 0.86], [Y.c1, 1.0], [Y.c1 + 0.06, 0]], st.trim);
  if (light) R.moulding(0, L, [[Y.cap, 0.04], [27.3, 1.11], [Y.c2 + 0.07, 0]], st.trim);
  else {
    R.moulding(0, L, [[Y.cap, 0.02], [25.32, 0.05], [25.33, 0.1], [25.62, 0.13], [25.64, 0.22], [25.8, 0.24], [25.82, 0.02]], st.trim);
    R.moulding(0, L, [[25.82, 0.02], [26.34, 0.02]], st.wall); R.moulding(0, L, [[26.34, 0.02], [26.38, 0.1], [26.56, 0.12], [26.58, 0.26], [26.98, 0.28], [27.0, 0.9]], st.dark);
    R.moulding(0, L, [[27.0, 0.9], [27.19, 0.9], [27.19, 0.94]], st.trim);
    R.moulding(0, L, [[27.19, 0.94], [27.26, 0.95], [27.34, 1.0], [27.42, 1.1]], st.soot);
    R.moulding(0, L, [[27.42, 1.11], [Y.c2, 1.11], [Y.c2 + 0.07, 0]], st.trim);
  }
  kit.fine(() => {
    row(R, 0, L, 1.05, (s) => R.box(s - 0.17, s + 0.17, 11.46, 11.7, 0.2, 0.74, st.trim));
    R.at.slice(1).forEach((b, i) => { const a = R.at[i], l = b - a, w = Math.min(1.9, l - 0.12); if (l > 1.1 && l < 4.2) R.figure((a + b - w) / 2, (a + b + w) / 2, 25.83, 26.45, 0.125, st.fig.spray); else if (l > 12 && l < 22) for (const q of [a + 1.7, b - 1.7]) R.figure(q - 0.95, q + 0.95, 25.83, 26.45, 0.05, st.fig.spray); });
    R.at.slice(1).forEach((b, i) => { // between the piers the frieze stands as far forward as their brackets: plain blocks on the City, a vine on the County
      const a = R.at[i], l = b - a, c = (a + b) / 2, h = l > 12.5 && l < 14 ? 2.84 : l > 9 && l < 10.5 ? l / 2 - 1.25 : l > 4.5 && l < 9 ? l / 2 : 0; if (!h) return;
      R.moulding(c - h, c + h, [[Y.imp, 0.06], [Y.imp + 0.03, 0.16], [10.66, 0.2], [10.7, 0.38], [11.42, 0.45], [11.46, 0.27]], st.pale[2], { caps: false });
      if (st.cable) R.figure(c - h + 0.1, c + h - 0.1, 10.76, 11.36, 0.452, st.fig.frieze, 2.4); else { const n = Math.round(h * 2 / 1.7); for (let j = 1; j < n; j++) { const q = c - h + 2 * h * j / n; R.rect(q - 0.018, q + 0.018, 10.72, 11.4, 0.455, st.joint); } }
    });
    row(R, 0, L, 0.84, (s) => R.moulding(s - 0.16, s + 0.16, [[26.5, 0.1], [26.52, 0.36], [26.68, 0.44], [26.76, 0.72], [26.98, 0.84], [27.0, 0.2]], st.leaf));
    row(R, 0, L, 0.36, (s) => { R.rect(s - 0.11, s + 0.11, 26.38, 26.54, 0.22, st.trim); R.poly([[s - 0.11, 26.38, 0.1], [s + 0.11, 26.38, 0.1], [s + 0.11, 26.38, 0.22], [s - 0.11, 26.38, 0.22]], st.soot); });
  });
  const close = [...main.map(([x, v]) => [statues && x <= -HC - ZB + 1e-6 ? x + 0.14 : x, v]), ...courtLine(0)]; // kept behind the pale strip of the County's court side
  for (const y of [Y.c1 + 0.06, Y.c2 + 0.07]) kit.flat(close, y, LEAD);
  for (const y of [Y.imp, Y.cap]) kit.flat(close, y, st.dark, { down: true });

  /* ---- walls and windows, storey by storey ---- */
  const plain = (X, a, b, z) => { for (const k of [-1, 1]) for (const [q, zz, y0, y1] of light ? [[b, z, 0, Y.c2]] : [[b - 0.42, -2.04, 0, Y.imp], [b, z, Y.imp, Y.c2]]) X.W.rect(X.mid + Math.min(k * a, k * q), X.mid + Math.max(k * a, k * q), y0, y1, zz, st.dark); };
  const bay = (X, a, b, z, n, gap, o = {}) => {
    for (const side of o.centre ? [1] : [-1, 1]) {
      const s0 = X.mid + (o.centre ? a : Math.min(side * a, side * b)), s1 = X.mid + (o.centre ? b : Math.max(side * a, side * b)), c = (s0 + s1) / 2;
      windows(kit, st, X.W, s0 - (o.centre ? 0 : o.deep ? -0.16 : 0.3), s1 + (o.centre ? 0 : o.deep ? -0.16 : 0.3), z, Array.from({ length: n }, (_, i) => c + (i - (n - 1) / 2) * gap), o);
    }
  };
  bay(A, PIER.p[1] - 0.05, PIER.c[0] + 0.3, ZW, 3, 2.75);
  plain(A, PIER.c[0], CORNER, ZB - 0.2);
  bay(A, BAY[1] - 0.05, PIER.p[0], ZR, 3, 2.7, { curved: true });
  bay(A, BAY[0], BAY[1], -2.9, 2, 3.45, { pediments: true, deep: true });
  for (const k of [-1, 1]) { // under it a third pier between the windows, and a ledge forward over all three (1892, 1898)
    const [a, b] = [A.mid + Math.min(k * BAY[0], k * BAY[1]), A.mid + Math.max(k * BAY[0], k * BAY[1])], c = (a + b) / 2;
    if (light) F.box(c - 0.55, c + 0.55, 0, 4.4, -2.95, -1.84, st.low); else courses(kit, low, pierWall(kit, F, c - 0.58, c + 0.58, -1.84, -2.95), { base: true });
    F.moulding(a, b, [[4.35, -1.9], [4.45, -1.74], [4.72, -1.66], [Y.belt, -1.72], [Y.belt + 0.08, -2.9]], st.trim, { caps: false }); F.poly([[a, 4.35, -2.95], [b, 4.35, -2.95], [b, 4.35, -1.88], [a, 4.35, -1.88]], st.soot);
  }
  bay(A, TOWER - 0.05, BAY[0], ZR, 2, 2.65, {});
  bay(A, -TOWER, TOWER, -2, 3, 4.85, { centre: true, portico: true });
  for (const X of ends) {
    bay(X, END.so, END.i + 0.3, ZW, 2, 3, { pediments: true, shift: -0.25 });
    plain(X, END.i, HC + ZB, -1.82);
    X.W.rect(X.mid - END.so, X.mid + END.so, 0, Y.c2, -1.62, st.wall);
    grand(kit, st, X.W, [X.mid], X.mid - 2.78, X.mid + 2.78, END.wall);
  }
  // the sides of the breaks
  const jog = (X, s, z0, z1, y0 = 0, y1 = Y.c2) => { for (const k of [-1, 1]) X.W.poly([[X.mid + k * s, y0, z0], [X.mid + k * s, y0, z1], [X.mid + k * s, y1, z1], [X.mid + k * s, y1, z0]], st.wall); };
  jog(A, PIER.p[0], ZR, ZW); for (const k of [-1, 1]) { // the pavilion's side is coursed stone from the ground to the parapet
    const [a, b] = [A.mid + Math.min(k * PIER.p[0], k * (PIER.p[0] - 0.22)), A.mid + Math.max(k * PIER.p[0], k * (PIER.p[0] - 0.22))], P = pierWall(kit, F, a, b, -1.05, ZR);
    if (light) P.rect(0, P.length, 0, Y.cap, 0, st.wall); else { courses(kit, low, P); quoins(kit, st, P, Y.c1, Y.cap, { h: 1.02 }); }
  }
  jog(A, PIER.c[0] + 0.3, ZW, ZB); for (const X of ends) jog(X, END.i + 0.3, ZW, -1.62);

  /* ---- piers, pedestals and columns ---- */
  const pair2 = (k, w) => (k > 0 ? [w - 2.21, w - 0.64] : [0.64, 2.21]); // the two columns of a corner pier, the outer close to the corner
  for (const k of [-1, 1]) {
    const at = (X, a, b) => { const p = X.mid + k * a, q = X.mid + k * b; return [Math.min(p, q), Math.max(p, q)]; };
    for (const [a, b] of [PIER.c, PIER.p]) order(kit, st, F, ...at(A, a, b), 0, ZW - 0.05, a === PIER.c[0] ? pair2(k, b - a) : [0.69, 2.26], { reach: a === PIER.c[0] ? 0.48 : 0 });
    if (!statues) order(kit, st, O, ...at(A, ...PIER.c), 0, ZW - 0.05, pair2(k, PIER.c[1] - PIER.c[0]));
    order(kit, st, Q, ...at(A, ...PORT), 1.5, 0, [0.95, 2.72], { smooth: true, free: true });
    order(kit, st, Q, ...at(A, 2.0, 3.72), 1.5, 0, [0.86], { smooth: true, free: true });
    order(kit, st, F, ...at(A, 9.1, PORT[1]), -1.05, -2, [], { smooth: true, square: true }); squarePier(kit, st, F, ...at(A, 7.25, 8.4), -1.35, -2, GRANITE2);
    for (const [a, b] of [[BAY[0], BAY[0] + 1.25], [BAY[1] - 1.25, BAY[1]]]) order(kit, st, F, ...at(A, a, b), -1.84, ZR, [], statues ? { engaged: true } : { square: true });
    for (const X of ends) {
      order(kit, st, X.W, ...at(X, END.i, END.o), 0, ZW - 0.05, pair2(k, END.o - END.i), { reach: 0.4 });
      order(kit, st, X.W, ...at(X, END.si, END.so), 0, ZW - 0.05, [0.9]);
      order(kit, st, X.W, ...at(X, END.pi, END.si), END.z, -1.62, (k > 0 ? [3.83, 5.6] : [5.6, 3.83]).map((a) => (k > 0 ? a - END.pi : END.si - a)), { smooth: true });
      squarePier(kit, st, X.W, ...at(X, 2.75, 3.75), 0.85, END.wall - 0.05, GRANITE2); for (const [a, b, z] of [[3.7, 4.4, -0.05], [4.35, 5.32, -0.7], [5.3, 5.98, -1]].slice(kit.light ? 1 : 0)) squarePier(kit, st, X.W, ...at(X, a, b), z, z - 1.25, GRANITE2); // the sides step in toward the window wall, and out toward the street
      
      if (balusters) { const [a, b] = at(X, END.so, END.i); balustrade(kit, st, X.W, a, b, Y.c1, 13.95, -0.45); }
      const [a, b] = at(X, END.so, END.i); rail(kit, X.W, a, b, 0.05);
    }
    if (balusters) { const [a, b] = at(A, PIER.p[1], PIER.c[0]); balustrade(kit, st, F, a, b, Y.c1, 13.95, -0.45); }
    { const [a, b] = at(A, PIER.p[1], PIER.c[0]); rail(kit, F, a, b, 0.05); }
    // quoined corner of the pavilion, and the quoined tower beside the portico
    const t = pierWall(kit, F, ...at(A, 10.35, TOWER), -1.9, ZR);
    if (kit.light) t.rect(0, t.length, 0, Y.cap, 0, st.wall); else { courses(kit, low, t, { top: false }); t.rect(0, t.length, 9.56, Y.imp, 0, st.low); quoins(kit, st, t, Y.c1, Y.cap, { mid: 19.95 }); }
  }
  if (balusters) for (const k of [-1, 1]) { const a = A.mid + k * 19.6, b = A.mid + k * 27; pedestal(kit, st, F, Math.min(a, b), Math.max(a, b), -1.84, -2.75); }
  for (const C of corners(kit)) {
    if (kit.light) { C.rect(0, C.length, 0, Y.cap, 0, st.wall); continue; }
    quoins(kit, st, C, Y.c1, Y.cap, { mid: 19.95 }); C.rect(0, C.length, Y.imp, Y.c1, 0, st.wall);
  }
  if (!light) for (const C of corners(kit, 0.36)) strip(low, C);

  /* ---- the two entrances ---- */
  steps(kit, st, F, A.mid);
  portals(kit, st, ends);
  for (const X of ends) balustrade(kit, st, X.W, X.mid - END.pi, X.mid + END.pi, Y.c1, Y.ped, END.z - 0.45);
  for (const [a, b] of [[-PORT[0], -3.72], [-2, 2], [3.72, PORT[0]]]) balustrade(kit, st, F, A.mid + a, A.mid + b, Y.c1, Y.ped, ZP - 0.45);
  for (const k of [-1, 1]) balconyEnd(kit, st, F, A.mid + k * PORT[1], k);

  attic(kit, st, { A, ends, statues, main });
  court(kit, st, statues);
}

/** The court side of a level's outline: back from the stone return to the brick wall, and along it. */
const courtLine = (stone) => [...(stone ? [[-HC - ZB, COURT_V]] : []), [COURT_X + 0.05, COURT_V], [COURT_X + 0.05, -COURT_V], ...(stone ? [[-HC - ZB, -COURT_V]] : [])];
/** Points along a run, evenly `gap` apart. */
function row(W, s0, s1, gap, put) { const n = Math.max(1, Math.round((s1 - s0) / gap)); for (let i = 0; i < n; i++) put(s0 + (i + 0.5) * (s1 - s0) / n); }
/** The four corners of a half, each a narrow return between its two piers. */
function corners(kit, d = 0) {
  const x = HC + ZB - d, c = CORNER - d, a = 0.68 - d, b = 0.86 - d;
  return [[[x - a, -c], [x, -c], [x, b - c]], [[x, c - b], [x, c], [x - a, c]], [[-x, b - c], [-x, -c], [a - x, -c]], [[a - x, c], [-x, c], [-x, c - b]]].map((p) => kit.wall(p));
}

/** The strip in the basement's re-entrant corner: a narrow stack of small separate blocks, set back between the piers. */
function strip(st, P) {
  const L = P.length; P.rect(0, L, 0, Y.imp, -0.02, st.joint);
  const put = (a, b, m) => P.moulding(0.03, L - 0.03, [[a, -0.02], [a + 0.04, 0.05], [b - 0.04, 0.05], [b, -0.02]], m, { caps: false });
  P.moulding(0, L, [[0, 0.06], [Y.base, 0.06], [Y.base + 0.02, -0.02]], st.low, { caps: false });
  ROCK.forEach(([a, b], i) => put(a + 0.02, b - 0.04, st.rock[(i * 3 + 1) % 5])); P.moulding(0, L, [[4.35, 0], [4.45, 0.1], [4.72, 0.16], [Y.belt, 0.1], [Y.belt + 0.06, -0.02]], st.trim, { caps: false });
  COURSES.forEach(([a, b, k], i) => { if (k === 3) { put(a, (a + b) / 2 - 0.03, st.ash[1]); put((a + b) / 2 + 0.03, b, st.ash[2]); } else put(a + 0.01, b - 0.04, st.ash[(i * 3) % 4]); });
  put(9.6, 10.1, st.ash[1]); P.moulding(0, L, [[10.12, 0], [10.3, 0.12], [Y.imp, 0.14]], st.trim, { caps: false });
}
/* ---- a pier's own surface: side, front and side as one path, so courses and mouldings turn its corners ---- */
function pierWall(kit, W, s0, s1, z, zb, closed = false) { // `closed` for a pier that stands free, with a back
  const at = (s, d) => W.point(s, 0, d).slice(0, 2);
  if (closed) return kit.wall([at(s0, zb), at(s0, z), at(s1, z), at(s1, zb)], { closed: true });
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
function courses(kit, st, P, { smooth = false, top = true, base = false } = {}) {
  const L = P.length;
  P.rect(0, L, 0, base ? 4.4 : Y.imp, -0.14, st.joint);
  P.moulding(0, L, [[0, 0.1], [Y.base - 0.1, 0.1], [Y.base, 0.04], [Y.base + 0.02, -0.1]], smooth ? st.foot[0] : st.low, { caps: false });
  if (smooth) { P.moulding(0, L, [[0, 0.22], [0.62, 0.22], [0.72, 0.1]], st.foot[0], { caps: false }); course(P, 1.5, 2.9, 0.02, 0.02, st.foot, 3, 0); course(P, 2.93, 4.36, 0, 0.02, st.foot, 3, 0); }
  else ROCK.forEach(([a, b], i) => course(P, a + 0.01, b - 0.02, 0.1, 0.11, st.rock, 1.12, i % 2));
  if (base) return;
  P.moulding(0, L, [[4.35, -0.02], [4.45, 0.1], [4.72, 0.18], [Y.belt, 0.12], [Y.belt + 0.06, -0.1]], st.trim, { caps: false });
  for (const [a, b, kind] of COURSES) {
    if (kind === 2) course(P, a + 0.01, b - 0.04, 0.02, 0.08, st.ash, 1.3, a > 6 && a < 8 ? 1 : 0);
    else if (kind === 1) {
      if (st.cable) { // a thick rope: each strand rolls out of a dark groove
        P.moulding(0, L, [[a, -0.1], [a + 0.02, 0.0], [a + 0.14, 0.06], [b - 0.14, 0.06], [b - 0.02, 0.0], [b, -0.1]], st.dark, { caps: false });
        for (const [l, r] of faces(P)) row(P, l, r, 0.27, (s) => { const C = [[-0.17, a + 0.01, 0.01], [-0.06, a + 0.13, 0.1], [0.05, b - 0.14, 0.12], [0.15, b - 0.02, 0.03]], w = [0.1, 0.16, 0.16, 0.1]; for (let i = 0; i < 3; i++) { const [p, q] = [C[i], C[i + 1]]; P.poly([[s + p[0], p[1], p[2]], [s + p[0] + w[i], p[1], p[2]], [s + q[0] + w[i + 1], q[1], q[2]], [s + q[0], q[1], q[2]]], i ? st.trim : st.wall); } });
      } else P.moulding(0, L, [[a, -0.1], [a, -0.01], [a + 0.1, 0.07], [b - 0.1, 0.07], [b, -0.01], [b, -0.1]], st.trim, { caps: false });
    } else {
      P.moulding(0, L, [[a, -0.1], [a, 0.0], [a + 0.08, 0.06], [b - 0.08, 0.06], [b, 0.0], [b, -0.1]], st.trim, { caps: false });
      for (const [l, r] of faces(P)) {
        if (r - l < 0.7) continue;
        P.rect(l + 0.14, r - 0.14, a + 0.19, b - 0.19, 0.065, st.joint);
        if (!st.cable) block(P, l + 0.2, r - 0.2, a + 0.25, b - 0.25, 0.12, 0.04, st.ash[1]);
        else P.figure(l + 0.16, r - 0.16, (a + b) / 2 - 0.24, (a + b) / 2 + 0.24, 0.072, st.fig.chain, 1.44);
      }
    }
  }
  if (!top) return;
  P.rect(0, L, 9.56, 10.14, 0.0, st.wall); P.figure(0, L, 9.6, 10.12, 0.008, st.fig.band, 2.2);
  P.moulding(0, L, [[10.12, 0.0], [10.18, 0.1], [10.34, 0.14], [10.36, 0.2], [Y.imp - 0.02, 0.24], [Y.imp, 0.05]], st.trim, { caps: false });
}
/**
 * One carved leaf, eight triangles: it swells from its foot, is broad and blunt near the top, and its
 * tip rolls over toward you. `put(a, b, c)` gives the place of a point across, up and out.
 */
function frond(kit, put, w, h, out, m, lean = 0) {
  const p = (a, b, c) => put(a * w + lean * b * h, b * h, c * out), B0 = p(-0.42, 0, 0.05), B1 = p(0.42, 0, 0.05), R = p(0, 0.55, 0.5), S0 = p(-0.56, 0.62, 0.34), S1 = p(0.56, 0.62, 0.34), T0 = p(-0.36, 0.97, 0.78), T1 = p(0.36, 0.97, 0.78), D0 = p(-0.24, 0.8, 1.05), D1 = p(0.24, 0.8, 1.05);
  kit.tri(B0, B1, R, m); kit.tri(B0, R, S0, m); kit.tri(B1, S1, R, m); kit.tri(S0, R, T0, m); kit.tri(R, S1, T1, m); kit.tri(R, D1, D0, m); kit.tri(D0, D1, T1, m); kit.tri(D0, T1, T0, m);
}
/** A rolled scroll end, its flat cheeks to either side: `at(u, v, o)` is a point across, up and out. */
function scroll(kit, at, r, t, m, n = 8) {
  const ring = (u) => Array.from({ length: n }, (_, i) => at(u, r * Math.sin(2 * Math.PI * i / n), r * Math.cos(2 * Math.PI * i / n))), A = ring(-t), B = ring(t);
  for (let i = 0; i < n; i++) { const k = (i + 1) % n; kit.quad(A[i], B[i], B[k], A[k], m); if (i > 0 && i < n - 1) { kit.tri(B[0], B[k], B[i], m); kit.tri(A[0], A[i], A[k], m); } }
}
const onWall = (P, s, y, z) => (a, b, c) => P.point(s + a, y + b, z + c);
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
function order(kit, st, W, s0, s1, z, zb, cols, { smooth = false, square = false, engaged = false, lower = true, reach = 0, free = false } = {}) {
  const P = pierWall(kit, W, s0, s1, z, zb, free), L = P.length, mid = (s0 + s1) / 2, low = { ...st, trim: st.lowTrim };
  if (kit.light) {
    W.box(s0 - 0.05, s1 + 0.05, 0, Y.base, zb, z + 0.09, st.low); W.box(s0, s1, Y.base, Y.imp, zb, z, smooth ? st.smooth : st.low); W.box(s0 - 0.1, s1 + 0.1, 4.4, Y.belt, zb, z + 0.15, st.trim);
    W.box(s0, s1, Y.c1, Y.ped, zb, z + 0.04, st.trim);
    if (free) for (const [y0, y1, m] of [[0, Y.imp, st.low], [Y.c1, Y.ped, st.trim]]) W.poly([[s1, y0, zb], [s0, y0, zb], [s0, y1, zb], [s1, y1, zb]], m);
  } else {
    if (lower) courses(kit, low, P, { smooth });
    consoles(kit, st, P);
    P.moulding(0, L, [[Y.c1, 0.05], [12.72, 0.05], [12.82, -0.06], [13.72, -0.06], [13.8, 0.02], [13.9, 0.08], [13.94, 0.18], [Y.ped - 0.05, 0.22], [Y.ped, 0.16]], st.trim, { caps: false });
    for (const [a, b] of faces(P)) if (b - a > 0.55) { const k = 0.13; P.rect(a + k, b - k, 12.92, 13.64, -0.055, st.dark); P.moulding(a + k + 0.07, b - k - 0.07, [[12.99, -0.055], [13.02, -0.02], [13.54, -0.02], [13.57, -0.055]], st.trim); }
    kit.flat(offsetOpen(P, 0.16), Y.ped, st.trim);
  }
  if (square) return squarePier(kit, st, W, s0 + 0.1, s1 - 0.1, z - 0.1, zb, GRANITE);
  if (engaged) { squarePier(kit, st, W, s0 + 0.06, s1 - 0.06, z - 1.0, zb, GRANITE2); column(kit, W, mid, z - 0.68, 0.53, st); return; }
  for (const c of cols) column(kit, W, s0 + c, z - 0.66, 0.5, st);
  // the piers answering them on the wall behind
  if (smooth) return;
  const f = z - 1.3, out = s0 + s1 > W.length ? 1 : -1;
  squarePier(kit, st, W, s0 + 0.2 - (out < 0 ? reach : 0), s1 - 0.2 + (out > 0 ? reach : 0), f, zb, GRANITE2);
}
const offsetOpen = (P, by) => P.at.map((s) => P.point(s, 0, by).slice(0, 2));
/** The bracket course over a pier: broad flat blocks side by side with thin joints, leaning out under the cornice. */
function consoles(kit, st, P, caps = false) {
  P.moulding(0, P.length, [[Y.imp, 0.06], [10.64, 0.1], [10.7, 0.3], [11.28, 0.31], [11.38, 0.34], [11.5, 0.47], [11.62, 0.7], [11.7, 0.76], [11.72, 0]], st.trim, { caps });
  for (const [a, b] of faces(P)) {
    const n = Math.max(1, Math.round((b - a) / 0.62)), w = (b - a) / n;
    for (let i = 0; i < n; i++) {
      const s = a + (i + 0.5) * w; if (i) { const q = a + i * w, e = 0.022; P.rect(q - e, q + e, 10.7, 11.28, 0.314, st.joint); P.poly([[q - e, 11.28, 0.314], [q + e, 11.28, 0.314], [q + e, 11.5, 0.475], [q - e, 11.5, 0.475]], st.joint); }
      if (w > 0.4) { P.rect(s - w * 0.3, s + w * 0.3, 10.585, 10.665, 0.2, st.joint); for (const k of [-1, 1]) P.rect(s + k * w * 0.17 - 0.012, s + k * w * 0.17 + 0.012, 10.84, 11.2, 0.312, st.dark); }
    }
  }
}

/** A square granite pier in three drums with its base and a carved capital on every face you can see. */
function squarePier(kit, st, W, s0, s1, z, zb, m) {
  if (kit.light) { W.box(s0, s1, Y.ped, Y.cap, zb, z, m); W.rect(s0 - 0.12, s1 + 0.12, 23.5, Y.cap, z + 0.15, st.leaf); return; }
  const P = pierWall(kit, W, s0, s1, z, zb), L = P.length;
  P.moulding(0, L, [[Y.ped, 0.14], [14.36, 0.15], [14.4, 0.08], [14.5, 0.03], [14.6, 0.08], [14.72, 0.05], [14.76, 0]], m, { caps: false });
  P.rect(0, L, 14.76, 23.42, 0, m);
  for (const y of [17.5, 20.7]) P.rect(0, L, y, y + 0.03, 0.006, st.joint);
  P.moulding(0, L, [[23.42, 0], [23.46, 0.07], [23.56, 0.07], [23.6, 0.0]], m, { caps: false });
  P.moulding(0, L, [[23.6, 0.02], [24.72, 0.2]], st.dark, { caps: false });
  P.moulding(0, L, [[24.72, 0.14], [24.74, 0.34], [Y.cap, 0.34], [Y.cap, 0]], st.leaf, { caps: false });
  const ub = st.fig.bell, vm = ub && ub[1] + (ub[3] - ub[1]) * 0.45;
  for (const [a, b] of faces(P)) {
    const n = Math.max(1, Math.round((b - a) / 0.42)), w = (b - a) / n;
    for (let i = 0; i < n && ub; i++) for (const [y0, z0, y1, z1, v0, v1] of [[23.6, 0.05, 24.16, 0.15, ub[1], vm], [24.1, 0.1, 24.73, 0.26, vm, ub[3]]]) { const l = a + i * w, q = l + w; kit.figured([P.point(l, y0, z0), P.point(q, y0, z0), P.point(q, y1, z1), P.point(l, y1, z1)], [ub[0], v0, ub[2], v1]); }
    for (let i = 0; i < n; i++) { frond(kit, onWall(P, a + (i + 0.5) * w, 24.02, 0.12), 0.26, 0.2, 0.14, st.trim); if (i) frond(kit, onWall(P, a + i * w, 24.5, 0.16), 0.26, 0.2, 0.15, st.trim); }
    for (const [e, k] of [[a, 1], [b, -1]]) frond(kit, onWall(P, e + k * 0.08, 24.16, 0.1), 0.3, 0.54, 0.26, st.trim, k * -0.3);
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
    // the bell in two tiers of painted leaves, the lower overhanging the foot of the upper
    const ub = st.fig.bell, pt = (i, q, h) => [e + q * Math.cos(i * Math.PI / 4), n + q * Math.sin(i * Math.PI / 4), h];
    for (const [q0, h0, q1, h1, v0, v1] of [[0.88, 23.5, 1.2, 24.1, 0, 0.47], [1.02, 24.04, 1.46, 24.77, 0.43, 1]]) for (let i = 0; i < 8; i++) { const v = (k) => ub[1] + (ub[3] - ub[1]) * k; if (ub) kit.figured([pt(i, r * q0, h0), pt(i + 1, r * q0, h0), pt(i + 1, r * q1, h1), pt(i, r * q1, h1)], [ub[0], v(v0), ub[2], v(v1)]); }
    // an abacus with hollow sides, its horns out over the corner scrolls
    const ab = Array.from({ length: 16 }, (_, i) => { const a = (i + 0.5) * Math.PI / 8, q = r * (1.42 + 0.34 * Math.abs(Math.sin(2 * a)) ** 3); return [e + q * Math.cos(a), n + q * Math.sin(a)]; });
    kit.prism(ab, 24.76, Y.cap + 0.02, st.leaf, { top: null, bottom: st.soot });
    const around = (a, r0, y0) => { const c = Math.cos(a), d = Math.sin(a); return (u, v, o) => [e + c * (r0 + o) - d * u, n + d * (r0 + o) + c * u, y0 + v]; };
    for (const [k, y0, q] of [[0.5, 23.96, 1.1], [0, 24.5, 1.24]]) for (let i = 0; i < 8; i++) frond(kit, around((i + k) * Math.PI / 4, r * q, y0), 0.3, 0.24, 0.22, st.trim);
    for (let i = 0; i < 4; i++) { // corner scrolls in two curled leaves, a flower between them
      const a = Math.PI / 4 + i * Math.PI / 2; scroll(kit, around(a, r * 1.48, 24.58), 0.18, 0.1, st.trim, 10);
    }
  });
}
/** One bay's wall on all four storeys under the attic, with the windows each storey has. */
function windows(kit, st, W, s0, s1, z, at, { shift = 0, portico = false, pediments = false, curved = false, deep = false } = {}) {
  const c = (s0 + s1) / 2, mid = W === undefined ? 0 : c, sign = mid > W.length / 2 ? 1 : -1;
  const xs = at.map((s) => s + shift * sign), skin = (y0, y1, m, o) => pane(kit, W, { s0, s1, y0, y1 }, m, o, z);
  const sash = { frame: SASH };
  if (!portico) {
    skin(0, Y.belt, deep ? st.dark : st.low, xs.map((s) => ({ s, w: 1.5, y: 1.55, h: 2.55, reveal: 0.62, sash })));
    W.box(s0, s1, 0, 1.1, z, z + 0.08, st.wall);
    if (!deep) W.moulding(s0, s1, [[4.35, z], [4.45, z + 0.1], [4.72, z + 0.18], [Y.belt, z + 0.12], [Y.belt + 0.06, z]], st.trim, { caps: false });
    skin(Y.belt, Y.c1, st.low, xs.map((s) => ({ s, w: 1.5, y: 5.6, h: 4.4, head: 'seg', rise: 0.28, reveal: 0.65, sash, sill: { h: 0.2, out: 0.14, m: st.trim } })));
    kit.fine(() => xs.forEach((s) => { // the long voussoirs over the first-storey heads
      for (let k = -2; k <= 2; k++) { const t = k * 0.05, a = s + k * 0.33, y = 9.98 - 0.06 * k * k; W.poly([[a - 0.15, y, z + 0.05], [a + 0.15, y, z + 0.05], [a + 0.16 + t, 10.5, z + 0.05], [a - 0.16 + t, 10.5, z + 0.05]], k ? st.pale[(k + 4) % 4] : st.trim); }
    }));
    kit.fine(() => { const e = [s0, ...[...xs].sort((a, b) => a - b).flatMap((s) => [s - 0.8, s + 0.8]), s1]; for (let i = 0; i < e.length; i += 2) W.rect(e[i], e[i + 1], 9.99, 10.5, z + 0.03, st.pale[1]); });
    kit.fine(() => jambs(W, xs, s0, s1, 0.76, 1.5, 4.3, z, { ...st, wall: st.low }, [], 0.56));
    kit.fine(() => jambs(W, xs, s0, s1, 0.76, 5.1, 10.0, z, { ...st, wall: st.low }, [], 0.54));
  } else {
    skin(0, Y.c1, st.wall, xs.map((s) => ({ s, w: 2.5, y: 3.02, h: 6.4, head: 'round', reveal: 0.7, sash: { type: 'door', frame: M_OAK, solid: 0.3, lights: [1, 1] }, hood: { m: st.trim, w: 0.42, out: 0.12, key: 0.45 } })));
    kit.fine(() => porticoWall(W, xs, s0, s1, z, st));
  }
  // the two storeys within the order
  W.box(s0, s1, Y.c1, 12.75, z, z + 0.12, st.trim);
  if (portico) return grand(kit, st, W, xs, s0, s1, z);
  skin(Y.c1, 20.35, st.wall, xs.map((s) => ({ s, w: 1.5, y: 13.0, h: 4.12, reveal: 0.6, sash })));
  skin(20.35, Y.c2, st.wall, xs.map((s) => ({ s, w: 1.3, y: 20.62, h: 3.66, head: 'round', reveal: 0.6, sash, hood: { m: st.trim, w: 0.3, out: 0.1, key: 0.24 } })));
  W.moulding(s0, s1, [[19.85, z], [19.95, z + 0.06], [20.02, z + 0.24], [20.25, z + 0.32], [20.35, z + 0.32], [20.38, z]], st.trim, { caps: false });
  W.moulding(s0, s1, [[17.95, z], [18.05, z + 0.05], [18.1, z + 0.16], [18.3, z + 0.2], [18.32, z]], st.trim, { caps: false });
  // Counted on the 1889 and 1898 plates: a pediment on the middle window of a pavilion, a curved one
  // on the middle of the three in the recess and on the outer of the two, plain heads on the rest.
  const mid3 = xs.indexOf([...xs].sort((a, b) => a - b)[1]), far = xs.reduce((m, s, i) => (Math.abs(s - W.length / 2) > Math.abs(xs[m] - W.length / 2) ? i : m), 0), near = xs.reduce((m, s, i) => (Math.abs(s - W.length / 2) < Math.abs(xs[m] - W.length / 2) ? i : m), 0);
  const hoods = xs.map((_, i) => (pediments ? 'tri' : xs.length === 2 ? (i === far ? 'round' : null) : i === mid3 ? (curved ? 'round' : 'tri') : st.cable && !curved && i === near ? 'round' : null));
  xs.forEach((s, i) => {
    W.moulding(s - 1.02, s + 1.02, [[17.52, z], [17.86, z + 0.05], [17.96, z + 0.24], [18.14, z + 0.3], [18.3, z + 0.3], [18.32, z]], st.trim);
    if (hoods[i] === 'round') arcHood(kit, W, s, 1.24, 18.3, 0.66, z, 0.55, st.trim); else if (hoods[i]) gableHood(W, s, 1.3, 18.3, 19.1, z, deep ? 0.72 : 0.56, st.trim);
    if (hoods[i]) W.box(s - 1.24, s + 1.24, 18.18, 18.3, z, z + (deep ? 0.7 : 0.54), st.trim);
    kit.fine(() => {
      for (const k of [-1, 1]) {
        const p = s + k * 0.86; W.box(p - 0.11, p + 0.11, 12.95, 17.5, z, z + 0.1, st.trim);
        
        colonnette(kit, st, W, s + k * 0.84, z + 0.12, 0.14, 20.4, 22.98, 0.52);
      }
      // a carved panel over the head, and under a pediment a leafy bracket at each side
      W.box(s - 0.97, s + 0.97, 17.12, 17.18, z, z + 0.14, st.trim); W.rect(s - 0.95, s + 0.95, 17.18, 17.9, z + 0.05, st.wall);
      if (hoods[i]) { // a carved panel between two solid scrolled brackets
        W.figure(s - 0.74, s + 0.74, 17.19, 17.75, z + 0.058, st.fig.head);
        for (const k of [-1, 1]) { const c = s + k * 0.97; W.moulding(c - 0.15, c + 0.15, [[16.72, z + 0.1], [16.84, z + 0.19], [17.04, z + 0.2], [17.2, z + 0.16], [17.45, z + 0.22], [17.66, z + 0.33], [17.86, z + 0.35], [17.9, z]], st.trim); W.rect(c - 0.07, c + 0.07, 17.2, 17.62, z + 0.262, st.wall); }
      } else W.box(s - 0.8, s + 0.8, 17.3, 17.76, z + 0.05, z + 0.1, st.trim);
      // between the pediments and the sill of the arched window: a raised panel between small square blocks
      if (pediments) { W.rect(s - 0.6, s + 0.6, 19.2, 19.8, z + 0.008, st.dark); W.box(s - 0.54, s + 0.54, 19.26, 19.74, z, z + 0.07, st.trim); for (const k of [-1, 1]) W.box(s + k * 0.86 - 0.13, s + k * 0.86 + 0.13, 19.44, 19.82, z, z + 0.13, st.trim); }
    });
  });
  // the same over every other bay: long raised panels, divided by small square posts (1889, 1892)
  if (!pediments) kit.fine(() => {
    const S = [...xs].sort((a, b) => a - b), g = (S[1] - S[0]) / 2;
    S.forEach((s, i) => {
      const a = i ? s - g + 0.24 : s0 + 0.36, b = i < S.length - 1 ? s + g - 0.24 : s1 - 0.36;
      for (const [y0, y1] of hoods[xs.indexOf(s)] ? [[19.22, 19.78]] : [[19.1, 19.78], [18.44, 18.96]]) { W.rect(a - 0.05, b + 0.05, y0 - 0.05, y1 + 0.05, z + 0.008, st.joint); W.box(a, b, y0, y1, z, z + 0.08, st.trim); }
      if (i) { const q = s - g; W.box(q - 0.13, q + 0.13, 18.95, 19.84, z, z + 0.16, st.trim); W.rect(q - 0.065, q + 0.065, 19.56, 19.7, z + 0.165, st.dark); }
    });
  });
  kit.fine(() => { jambs(W, xs, s0, s1, 0.98, 12.9, 17.94, z, st, [], 0.53); jambs(W, xs, s0, s1, 1.06, 20.55, 24.4, z, st, [], 0.45); });
}
/**
 * The great window over an entrance (Taylor 1884, Martin 1898): a wide light between two narrow ones,
 * an entablature broken over the jambs, two scrolled brackets, one large round hood, and a pair of arched
 * windows whose colonnettes stand on the hood. `cs` are the centres.
 */
function grand(kit, st, W, cs, s0, s1, z) {
  const { light } = kit, m = st.trim, sash = { frame: SASH }, each = (f) => cs.flatMap(f);
  pane(kit, W, { s0, s1, y0: Y.c1, y1: 19.6 }, st.wall, each((c) => [{ s: c, w: 1.5, y: 13.0, h: 4.85, reveal: 0.5, sash }, ...(light ? [] : [-1, 1].map((k) => ({ s: c + k * 1.47, w: 0.36, y: 13.6, h: 3.05, reveal: 0.3, sash: { ...sash, panes: '1' } })))]), z);
  pane(kit, W, { s0, s1, y0: 19.6, y1: Y.c2 }, st.wall, each((c) => [-1, 1].map((k) => ({ s: c + k * 0.98, w: 1.1, y: 20.05, h: 3.5, head: 'round', reveal: 0.5, sash, hood: { m, w: 0.24, out: 0.1, key: 0.2 } }))), z);
  for (const c of cs) arcHood(kit, W, c, 2.25, 19.1, 0.95, z, 0.6, m);
  kit.fine(() => {
    jambs(W, cs, s0, s1, 1.72, 12.9, 17.9, z, st, [], 0.53); jambs(W, cs, s0, s1, 1.98, 20.3, 26.0, z, st, [], 0.45);
    for (const c of cs) {
      arcHood(kit, W, c, 1.9, 19.1, 0.78, z, 0.46, m);
      W.rect(c - 2.15, c + 2.15, 18.28, 18.95, z + 0.02, st.soot);
      W.moulding(c - 2.2, c + 2.2, [[18.93, z], [18.95, z + 0.46], [19.02, z + 0.5], [19.12, z + 0.6], [19.14, z]], m);
      W.moulding(c - 0.8, c + 0.8, [[17.9, z], [17.96, z + 0.08], [18.06, z + 0.16], [18.26, z + 0.2], [18.28, z]], m);
      for (const k of [-1, 1]) {
        const at = (a, b) => [c + Math.min(k * a, k * b), c + Math.max(k * a, k * b)];
        W.moulding(...at(0.78, 2.3), [[17.9, z], [17.96, z + 0.14], [18.06, z + 0.26], [18.2, z + 0.34], [18.27, z + 0.34], [18.28, z]], m);
        W.moulding(...at(1.45, 1.95), [[18.27, z], [18.3, z + 0.2], [18.45, z + 0.26], [18.7, z + 0.42], [18.94, z + 0.52], [18.95, z]], m);
        W.box(...at(0.8, 1.24), 12.95, 17.46, z, z + 0.12, m); W.box(...at(0.76, 1.28), 17.46, 17.62, z, z + 0.18, m); W.box(...at(1.2, 1.74), 16.68, 16.8, z, z + 0.1, m);
      }
      for (const [q, r] of [[0, 0.24], [-1.72, 0.2], [1.72, 0.2]]) colonnette(kit, st, W, c + q, z + 0.16, r, 20.05, 22.88, 0.72);
    }
  });
}
/** A slender shaft with a leafy capital `h` high, before the jamb of an arched window. */
function colonnette(kit, st, W, s, z, r, y0, y1, h) {
  const [e, n] = W.point(s, 0, z); kit.lathe(e, n, [[r * 1.35, y0], [r * 1.35, y0 + 0.08], [r, y0 + 0.16], [r * 0.9, y1]], st.trim, 7);
  const c = h / 0.5, P = (a, q, y) => W.point(s + q * Math.sin(a), y, z + q * Math.cos(a)), ub = st.fig.bell;
  for (let i = 0; i < 4; i++) { const a = -Math.PI / 2 + i * Math.PI / 4, b = a + Math.PI / 4; kit.figured([P(a, r * 1.05, y1), P(b, r * 1.05, y1), P(b, r * 1.75, y1 + h * 0.84), P(a, r * 1.75, y1 + h * 0.84)], ub); }
  for (const a of [-0.9, 0, 0.9]) { const C = Math.cos(a), S = Math.sin(a); frond(kit, (u, v, o) => W.point(s + S * (r * 1.3 + o) + C * u, y1 + h * 0.3 + v, z + C * (r * 1.3 + o) - S * u), 0.2 * c ** 0.5, 0.22 * c, 0.12 * c ** 0.5, st.trim); }
  W.box(s - r * 1.9, s + r * 1.9, y1 + h * 0.84, y1 + h, z - 0.2, z + r * 1.9, st.trim);
}
/** The wall behind the street portico, which no picture shows: coursed stone, with a base, jambs and an impost to each arched door. */
function porticoWall(W, xs, s0, s1, z, st) {
  const f = 3.02, sp = f + 6.4 - 1.25, e = [s0, ...[...xs].sort((a, b) => a - b).flatMap((s) => [s - 1.25, s + 1.25]), s1];
  jambs(W, xs, s0, s1, 1.69, f + 0.4, sp - 0.36, z, st, [], 0.56); jambs(W, xs, s0, s1, 1.69, sp + 0.04, 9.9, z, st, [], 0.58); jambs(W, [], s0, s1, 0, 9.93, 10.49, z, st, [], 0.56);
  for (const s of xs) for (const k of [-1, 1]) W.box(s + k * 1.46 - 0.21, s + k * 1.46 + 0.21, f, sp - 0.36, z, z + 0.12, st.trim);
  for (let i = 0; i < e.length; i += 2) { W.box(e[i], e[i + 1], f, f + 0.4, z, z + 0.17, st.trim); W.moulding(e[i], e[i + 1], [[sp - 0.36, z + 0.12], [sp - 0.3, z + 0.16], [sp - 0.12, z + 0.17], [sp - 0.08, z + 0.26], [sp, z + 0.26], [sp + 0.02, z]], st.trim); }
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
  row(W, s0, s1, 0.42, (s) => { const [e, n] = W.point(s, 0, z); kit.lathe(e, n, [[0.08, a], [0.13, a + h * 0.35], [0.06, a + h * 0.8], [0.09, a + h]], st.trim, 5); });
}
/** The short end of a street portico's balcony: curb and rail run through from pedestal to pedestal, with balusters between (1884, 1898, 1889, 1892). */
function balconyEnd(kit, st, F, s, k) {
  const ends = [F.point(s, 0, ZP - 1.48).slice(0, 2), F.point(s, 0, -1.07).slice(0, 2)], J = kit.wall(k > 0 ? ends : ends.reverse()), L = J.length, m = st.trim;
  if (kit.light) { J.moulding(0, L, [[13.72, 0.16], [Y.ped, 0.18], [Y.ped, -0.4]], m, { caps: false }); J.rect(0, L, Y.c1, 12.82, 0.05, m); return; }
  J.moulding(0, L, [[Y.c1, 0.05], [12.72, 0.05], [12.82, -0.06], [12.82, -0.4], [Y.c1, -0.4]], m, { caps: false });
  J.moulding(0, L, [[13.72, -0.4], [13.72, -0.06], [13.8, 0.02], [13.9, 0.08], [13.94, 0.18], [Y.ped - 0.05, 0.22], [Y.ped, 0.16], [Y.ped, -0.4], [13.72, -0.4]], m, { caps: false });
  row(J, 0.04, L - 0.04, 0.33, (q) => { const [e, n] = J.point(q, 0, -0.22); kit.lathe(e, n, [[0.1, 12.82], [0.06, 12.92], [0.125, 13.14], [0.06, 13.5], [0.1, 13.72]], m, 6); });
}
/** One long pedestal under both columns of a Clark Street bay, two baluster panels at its full height between them (1884, 1898). */
function pedestal(kit, st, W, a, b, z, zb) {
  if (kit.light) return W.box(a, b, Y.c1, Y.ped, zb, z + 0.04, st.trim);
  const c = (a + b) / 2, m = st.trim;
  W.moulding(a, b, [[Y.c1, z + 0.05], [12.72, z + 0.05], [12.82, z - 0.06], [12.84, z - 0.45]], m, { caps: false });
  W.moulding(a, b, [[13.7, z - 0.45], [13.72, z - 0.06], [13.8, z + 0.02], [13.9, z + 0.08], [13.94, z + 0.18], [Y.ped - 0.05, z + 0.22], [Y.ped, z + 0.16], [Y.ped, zb]], m, { caps: false });
  W.rect(a, b, 12.8, 13.75, z - 0.42, st.soot); W.poly([[b, Y.c1, zb], [a, Y.c1, zb], [a, Y.ped, zb], [b, Y.ped, zb]], m);
  for (const [s, w] of [[a + 0.28, 0.28], [c, 0.26], [b - 0.28, 0.28]]) W.box(s - w, s + w, 12.8, 13.75, z - 0.42, z - 0.05, m);
  for (const [p, q] of [[a + 0.56, c - 0.26], [c + 0.26, b - 0.56]]) row(W, p, q, 0.27, (s) => { const [e, n] = W.point(s, 0, z - 0.2); kit.lathe(e, n, [[0.085, 12.83], [0.05, 12.95], [0.105, 13.14], [0.05, 13.5], [0.085, 13.71]], st.wall, 5); });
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
    const z = 0.9, hw = END.pi, r = 1.5, spring = 7.75, deep = 0.8;
    W.skin({ s0: mid - hw, s1: mid + hw, y0: 0, y1: Y.imp }, st.wall, [{ s: mid, w: 2 * r, y: 0.02, h: spring + r, head: 'round', reveal: deep, sash: { type: 'none' }, jamb: st.dark, hood: { m: st.trim, w: 0.34, out: 0.3 } }], { z });
    kit.fine(() => { for (const [q, w, out] of [[0.34, 0.2, 0.2], [0.54, 0.24, 0.1]]) arch(W, mid, spring, r + q, w, z, out, st.lowTrim); });
    // the keystone: a scrolled bracket, a broad leaf down its face
    const key = [[spring + r - 0.12, z + 0.1], [spring + r - 0.1, z + 0.4], [spring + r, z + 0.5], [spring + r + 0.12, z + 0.5], [spring + r + 0.2, z + 0.45], [spring + r + 0.94, z + 0.6], [spring + r + 0.98, z + 0.72], [Y.imp - 0.02, z + 0.76], [Y.imp, z + 0.84], [Y.imp + 0.15, z + 0.84], [Y.imp + 0.15, z]];
    W.moulding(mid - 0.3, mid + 0.3, key, st.trim, { caps: false }); for (const k of [-0.3, 0.3]) key.slice(1).forEach(([y, d], i) => { const [y0, d0] = key[i], f = [[mid + k, y0, z], [mid + k, y0, d0], [mid + k, y, d], [mid + k, y, z]]; W.poly(k > 0 ? f.reverse() : f, st.trim); });
    kit.fine(() => { // leafage in the corners over the arch, a leafy key
      W.figure(mid - hw + 0.02, mid - hw + 1.32, 8.38, 10.28, z + 0.012, st.fig.corner); W.figure(mid + hw - 1.32, mid + hw - 0.02, 8.38, 10.28, z + 0.012, flip(st.fig.corner));
      for (const q of [-1, 1]) { const c = mid + q * 0.33; scroll(kit, (u, v, o) => W.point(c + u, spring + r + 0.06 + v, z + 0.36 + o), 0.17, 0.05, st.trim, 10); scroll(kit, (u, v, o) => W.point(c + u, Y.imp - 0.34 + v, z + 0.5 + o), 0.2, 0.05, st.trim, 10); }
      const q = st.fig.key, y0 = spring + r + 0.2; if (q) kit.figured([W.point(mid - 0.28, y0, z + 0.46), W.point(mid + 0.28, y0, z + 0.46), W.point(mid + 0.28, y0 + 0.74, z + 0.606), W.point(mid - 0.28, y0 + 0.74, z + 0.606)], q);
    });
    W.moulding(mid - hw, mid + hw, [[Y.imp - 0.2, z], [Y.imp - 0.1, z + 0.12], [Y.imp + 0.1, z + 0.16], [Y.imp + 0.12, z]], st.trim, { caps: false });
    for (const k of [-1, 1]) {
      if (kit.light) { const c = mid + k * (r + 0.6); W.box(c - 0.62, c + 0.62, 0, spring, z, z + 0.4, st.lowTrim); continue; }
      // one path round the jamb: its outer side, its face, and in through the arch to the doors
      const q = [[r + 1.12, z], [r + 1.12, z + 0.3], [r - 0.03, z + 0.3], [r - 0.03, z - deep + 0.02]].map(([a, d]) => W.point(mid + k * a, 0, d).slice(0, 2)), J = kit.wall(k > 0 ? q.reverse() : q), JL = J.length, m = st.lowTrim;
      const [f0, f1] = faces(J).find(([a, b]) => Math.abs(b - a - 1.15) < 0.01);
      J.moulding(0, JL, [[0, 0.16], [0.75, 0.16], [0.8, 0.1]], m, { caps: false }); J.rect(0, JL, 0.8, 2.55, 0.1, st.smooth); J.moulding(0, JL, [[2.55, 0.1], [2.65, 0.18], [2.8, 0.18], [2.95, 0.05], [2.96, 0]], st.trim, { caps: false });
      J.rect(0, JL, 2.96, 6.6, 0, m); J.rect(f0 + 0.14, f1 - 0.14, 3.1, 6.5, 0.006, st.joint); J.figure(f0 + 0.2, f1 - 0.2, 3.16, 6.44, 0.012, st.fig.jamb);
      J.moulding(0, JL, [[6.6, 0], [6.7, 0.1], [6.92, 0.12], [6.95, 0.03], [7.25, 0.03], [7.35, 0.14], [7.6, 0.26], [spring, 0.26], [spring + 0.01, -0.3]], st.trim, { caps: false });
    }
    const zi = z - deep, n = 9, j = kit.light ? 3 : 1;
    W.skin({ s0: mid - r - 0.3, s1: mid + r + 0.3, y0: 0, y1: Y.imp - 0.3 }, st.soot, [{ s: mid, w: 2.6, y: 1.6, h: 7.4, head: 'round', reveal: 0.12, sash: { type: 'door', frame: M_OAK, solid: 0.3, lights: [1, 1] } }], { z: zi });
    for (let i = 0; i < n; i += j) W.box(mid - r, mid + r, 0, (i + j) * 1.6 / n, zi, z + 0.72 - i * 0.15, st.smooth);
  }
}
/** A ring of an arch, from its spring. */
function arch(W, c, y, r, w, z, out, m) {
  const P = (i, q) => [c + q * Math.cos(Math.PI * i / 14), y + q * Math.sin(Math.PI * i / 14)];
  for (let i = 0; i < 14; i++) { W.poly([[...P(i, r), z + out], [...P(i, r + w), z + out], [...P(i + 1, r + w), z + out], [...P(i + 1, r), z + out]], m); W.poly([[...P(i, r + w), z], [...P(i + 1, r + w), z], [...P(i + 1, r + w), z + out], [...P(i, r + w), z + out]], m); }
}

const ROOF = Y.c3 + 0.02;
/* ---- the attic: pilasters, windows, the pediments, the parapet and the roof ---- */
function attic(kit, st, { A, ends, statues, main }) {
  const { light } = kit;
  const B = -0.35, front = [[-1.2, 9.2], [-2, 9.2], [-2, 11.3], [ZR, 11.3], [ZR, 19.3], [-2.3, 19.3], [-2.3, 28.1], [ZR, 28.1], [ZR, PIER.p[0]], [ZB, PIER.p[0]]];
  // On Clark Street the cornice breaks forward over each standing figure; on LaSalle it runs plain.
  if (statues) front.push([ZB, 37.1], [B, 37.1], [B, 39.5], [ZB, 39.5], [ZB, 47.95], [B, 47.95], [B, 50.6], [ZB, 50.6]);
  front.push([ZB, CORNER]);
  const ring = outline(front, [[0.5, 6.4], [0.2, 6.4], [0.2, 6.95], [-1.62, 6.95]]);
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
if (o.hood && (o.each || i === (xs.length - 1) / 2)) kit.fine(() => atticHood(kit, st, W, s, z, Array.isArray(o.hood) ? o.hood[i] : o.hood, o.hw));
    });
  };
  const pair = (W, s0, s1, z, zb) => { if (light) return W.box(s0, s1, top, 34.62, zb, z + 0.05, st.trim); W.box(s0, s1, top, 34.14, zb, z + 0.06, st.trim); W.box(s0 + 0.03, s1 - 0.03, 34.14, 34.62, zb, z + 0.03, st.wall); };
  const pil = (W, s, w, z, zb) => {
    if (light) return W.box(s - w / 2, s + w / 2, floor, top, zb, z + 0.05, st.trim);
    W.box(s - w / 2 - 0.05, s + w / 2 + 0.05, floor, 28.5, zb, z + 0.05, st.trim); W.box(s - w / 2, s + w / 2, 28.5, 32.85, zb, z, st.trim);
    const C = pierWall(kit, W, s - w / 2, s + w / 2, z, zb), CL = C.length;
    C.moulding(0, CL, [[32.66, 0], [32.7, 0.07], [32.8, 0.07], [32.84, 0.02], [32.86, 0.03], [33.42, 0.09], [33.43, 0.2], [top, 0.22], [top, 0]], st.trim, { caps: false });
    for (const [a, b] of faces(C)) {
      if (b - a < 0.2) continue; const n = Math.max(1, Math.round((b - a) / 0.5)), g = (b - a) / n;
      C.figure(a, b, 32.86, 33.42, 0.094, st.fig.cap, g);
      for (const [e, k] of [[a, 1], [b, -1]]) frond(kit, onWall(C, e + k * 0.1, 32.9, 0.06), 0.26, 0.52, 0.2, st.trim, k * -0.25);
    }
    // the City's are finely reeded, the County's smooth (1889 and 1884 plates)
    if (!st.cable) { const n = Math.round(w / 0.16); for (let i = 1; i < n; i++) W.rect(s - w / 2 + i * w / n - 0.022, s - w / 2 + i * w / n + 0.022, 28.75, 32.66, z + 0.004, st.dark); }
  };
  const jog = (W, s, z0, z1) => W.poly([[s, floor, z0], [s, floor, z1], [s, top, z1], [s, top, z0]], st.wall);
  for (const k of [-1, 1]) {
    const at = (c, a, b) => [c + Math.min(k * a, k * b), c + Math.max(k * a, k * b)], o = (a) => mid + k * a;
    wall(F, ...at(mid, PIER.p[0], CORNER), ZB, [41.75, 44.5, 47.25].map(o), { hood: statues ? 'round' : 'shelf', hw: 1.5 });
    wall(F, ...at(mid, 28.1, PIER.p[0]), ZR, [29.6, 32.3, 35].map(o), { hood: statues ? 'gable' : 'shelf' });
    wall(F, ...at(mid, 19.3, 28.1), -2.6, [21.95, 25.25].map(o), { hood: statues ? 'round' : 'shelf', each: true, hw: 1.26 });
    wall(F, ...at(mid, 11.3, 19.3), ZR, [13.0, 15.55, 18.1].map(o), { hood: statues ? 'gable' : 'shelf', hw: 1.3 });
    F.rect(...at(mid, 9.2, 11.3), floor, top + 0.1, -2, st.wall); quoins(kit, st, pierWall(kit, F, ...at(mid, 10.1, 11.3), -2, ZR), floor, top);
    for (const [a, z0, z1] of [[11.3, ZR, -2], [19.3, ZR, -2.6], [28.1, ZR, -2.6], [PIER.p[0], ZR, ZB], [9.2, -2, -1.2]]) jog(F, o(a), z0, z1);
    for (const a of [19.95, 27.45]) pil(F, o(a), 1.25, -2.3, -2.6);
    for (const a of statues ? [37.6, 39.0, 48.7, 50.1] : [38.2, 39.6, 49.05, 50.45]) pil(F, o(a), 0.95, statues ? -0.75 : ZB + 0.38, ZB);
    for (const a of statues ? [38.3, 49.28] : [38.25, 49.35]) group(kit, st, F, o(a), ZB, statues ? 'figure' : 'group', k);
    { const P = pierWall(kit, F, ...at(mid, PIER.p[0] - 0.14, PIER.p[0] + 0.12), ZB + 0.1, ZR); if (light) P.rect(0, P.length, floor, top, 0, st.wall); else quoins(kit, st, P, floor, top, { h: 1.02 }); }
    if (!statues) { // the same pilasters and group on the pier that turns onto the court
      const O = kit.wall([[-HC, 60], [-HC, -60]]); for (const a of [49.05, 50.45]) pil(O, o(a), 0.95, ZB + 0.38, ZB); pair(O, ...at(mid, 48.5, 51.0), ZB + 0.38, ZB); group(kit, st, O, o(49.35), ZB, 'group', k);
    }
    if (!statues) for (const [a, b] of [[37.65, 40.15], [48.5, 51.0]]) pair(F, ...at(mid, a, b), ZB + 0.38, ZB);
    for (const X of ends) {
      const e = (a) => X.mid + k * a;
      wall(X.W, ...at(X.mid, 6.95, HC + ZB), -1.62, [10.4, 13.5].map(e));
      { const p = [0.1, -1.62].map((d) => X.W.point(e(6.9), 0, d).slice(0, 2)), J = kit.wall(k > 0 ? p : p.reverse()); J.rect(0, J.length, floor, top, 0, st.wall); kit.fine(() => jambs(J, [], 0, J.length, 0, 28.2, top, 0, st)); }
      for (const a of [15.25, 16.65]) pil(X.W, e(a), 0.95, -1.24, -1.62);
      pil(X.W, e(8.1), 1.0, -1.2, -1.62); pair(X.W, ...at(X.mid, 7.5, 8.7), -1.2, -1.62);
      for (const a of [5.85, 4.0]) pil(X.W, e(a), 1.0, 0.47, 0);
      pil(X.W, e(6.62), 0.64, 0.17, -0.6); // the corner steps back once, with a narrow pilaster in the step
      pair(X.W, ...at(X.mid, 14.7, 17.2), -1.24, -1.62); group(kit, st, X.W, e(15.75), -1.62, 'group', k); group(kit, st, X.W, e(8.25), -0.45, 'group', k, 0.8);
    }
    pil(F, o(2.35), 0.8, -1.45, -1.8); pil(F, o(6.9), 0.8, -1.45, -1.8); pil(F, o(8.65), 1.1, -1.25, -1.8);
  }
  wall(F, mid - 9.2, mid + 9.2, -1.8, [-4.6, 0, 4.6].map((a) => mid + a), { hood: statues ? ['round', 'gable', 'round'] : 'shelf', each: true, hw: statues ? 1.4 : 1.84 });
  for (const { W, mid: c } of ends) wall(W, c - 6.95, c + 6.95, 0, [-2.4, 0, 2.4].map((a) => c + a), { hood: 'shelf', hw: 1.3 });
  // balustrades on the porticoes' cornices
  for (const [W, c, hw, z, zb] of [[F, mid, PORT[1], ZP, -2], ...ends.map(({ W, mid: c }) => [W, c, END.si, END.z, 0])]) {
    const g = 0.55, B = kit.wall([[c - hw - g, zb], [c - hw - g, z + g], [c + hw + g, z + g], [c + hw + g, zb]].map(([s, d]) => W.point(s, 0, d).slice(0, 2))), side = B.at[1];
    // the County's ends have balusters at the sides only: its attic stands clear in front (1884, 1898)
    if (!light) for (const [p, q] of statues && hw < 8 ? [[0, side], [B.at[2], B.length]] : [[0, B.length]]) balustrade(kit, st, B, p, q, floor, 28.72, -0.35);
    const post = (s0, s1) => { B.box(s0, s1, floor, 28.66, -0.7, 0.02, st.trim, { back: true }); if (!light && s1 - s0 > 1) { B.rect(s0 + 0.2, s1 - 0.2, floor + 0.2, 28.44, 0.026, st.dark); B.rect(s0 + 0.25, s1 - 0.25, floor + 0.25, 28.38, 0.032, st.trim); } if (!light) B.moulding(s0 - 0.07, s1 + 0.07, [[28.6, 0.02], [28.68, 0.1], [28.86, 0.12], [28.95, -0.7]], st.trim); };
    post(0, 0.7); post(side - 1.15, side); post(side, side + 1.15); post(B.at[2] - 1.15, B.at[2]); post(B.at[2], B.at[2] + 1.15); post(B.length - 0.7, B.length);
    if (hw > 8) for (const k of [-1, 1]) post(side + hw + g + k * 2.85 - 0.6, side + hw + g + k * 2.85 + 0.6);
  }
  for (const C of corners(kit)) quoins(kit, st, C, floor, top, { z: 0.14 });
  // entablature, cornice, parapet
  if (light) R.moulding(0, L, [[top, 0], [35.26, 0.68], [Y.c3 + 0.06, 0.02]], st.trim);
  else R.moulding(0, L, [[top, 0], [33.9, 0.03], [33.92, 0.08], [34.15, 0.1], [34.17, 0.02], [34.6, 0.02], [34.66, 0.16], [34.84, 0.2], [34.88, 0.5]], st.trim);
  kit.fine(() => { R.moulding(0, L, [[34.88, 0.5], [35.02, 0.5], [35.02, 0.54]], st.trim); R.moulding(0, L, [[35.02, 0.54], [35.12, 0.56], [35.26, 0.66]], st.soot); R.moulding(0, L, [[35.26, 0.68], [Y.c3, 0.68], [Y.c3 + 0.06, 0.02]], st.trim); });
  // The parapet stops at each pediment, which rises straight from the cornice (every picture).
  const face = R.at.slice(1).map((b, i) => { const a = R.at[i], [x, v] = R.point((a + b) / 2, 0, 0); return (Math.abs(v) < 0.1 && x > 0) || (Math.abs(x) < 0.1 && Math.abs(v) > 50); });
  const bare = face.map((f, i) => f || face[i - 1] || face[i + 1]), runs = [];
  bare.forEach((f, i) => { if (f) return; const last = runs[runs.length - 1]; if (last && last[1] === R.at[i]) last[1] = R.at[i + 1]; else runs.push([R.at[i], R.at[i + 1]]); });
  for (const [a, b] of runs) R.moulding(a, b, [[Y.c3 + 0.06, 0.02], [35.75, 0.06], [35.8, -0.06], [36.72, -0.06], [36.8, 0.08], [Y.par, 0.12], [Y.par, -0.45]], st.trim);
  const tail = (W, s0, s1, z) => { if (light) return W.box(s0, s1, ROOF, Y.par, z - 0.45, z + 0.05, st.trim); W.moulding(s0, s1, [[35.41, z + 0.02], [35.75, z + 0.06], [35.8, z - 0.06], [36.72, z - 0.06], [36.8, z + 0.08], [Y.par, z + 0.12], [Y.par, z - 0.45], [ROOF, z - 0.45]], st.trim); };
  for (const [W, c, a, z] of [[F, mid, 9.2, -2], ...ends.map(({ W, mid: c }) => [W, c, 6.4, 0.2])]) for (const k of [-1, 1]) { const p = k * (a > 8 ? a - 1.2 : a - 2.4), q = k * (a + 0.1); tail(W, c + Math.min(p, q), c + Math.max(p, q), z); }
  // carved foliage along the parapet, between small square posts
  kit.fine(() => {
    for (const [a, b] of runs) R.rect(a, b, 35.9, 36.6, -0.05, st.dark);
    for (const [a, b] of [R.at.slice(0, 2), R.at.slice(-2)]) { R.rect(a, b, 35.78, 36.24, 0.03, st.trim); R.rect(a, b, 36.27, 36.74, 0.03, st.trim); } // pale courses on the court
    R.at.slice(1).forEach((b, i) => { const a = R.at[i], n = Math.max(1, Math.round((b - a) / 2.7)), w = (b - a) / n; if (b - a < 0.6 || bare[i] || !i || i === R.at.length - 2) return; /* plain on the court */ for (let k = 0; k < n; k++) { R.figure(a + k * w + 0.2, a + (k + 1) * w - 0.2, 35.93, 36.58, -0.042, st.fig.parapet); R.box(a + k * w + (k ? -0.15 : 0), a + k * w + 0.15, 35.82, 36.7, -0.06, 0.03, st.trim); } R.box(b - 0.15, b, 35.82, 36.7, -0.06, 0.03, st.trim); });
  });
  const all = [...ring, ...courtLine(0)], inner = offsetRing(all, -0.45);
  kit.flat(inner, ROOF, kit.M.gravel);
  inner.forEach((a, i) => { // the back of the parapet; along the court its coping too
    if (bare[i]) return; const j = (i + 1) % inner.length, b = inner[j];
    kit.quad([...b, ROOF], [...a, ROOF], [...a, Y.par], [...b, Y.par], st.dark);
    if (i >= ring.length - 1) kit.quad([...all[i], Y.par], [...all[j], Y.par], [...b, Y.par], [...a, Y.par], st.trim);
  });
  // pediments
  pediment(kit, st, F, mid, 9.7, -1.2, 39.45); for (const { W, mid: c } of ends) pediment(kit, st, W, c, 7.15, 0.5, 38.5);
  // hipped skylights and the vent stacks of the 1906 sheet, the flagstaff behind the street pediment
  if (!statues) { // the open lantern that stands over the Washington Street end in the 1889 plate
    const [x, v] = [1.8, 47.3], q = [[x - 1, v - 1], [x + 1, v - 1], [x + 1, v + 1], [x - 1, v + 1]];
    for (const [a, b] of q) kit.box(a, b, 0.14, 0.14, ROOF, 41.0, IRON); kit.pyramid(offsetRing(q, 0.25), 41.0, 41.5, LEAD); kit.flat(offsetRing(q, 0.25), 41.0, LEAD, { down: true });
  }
  if (!light) for (const [x, v] of [[0.4, -40.5], [0.4, 38], [9, 22.5]]) {
    const r = [[x - 2.2, v - 2.5], [x + 2.2, v - 2.5], [x + 2.2, v + 2.5], [x - 2.2, v + 2.5]];
    for (const [a, b] of r) kit.box(a, b, 0.16, 0.16, ROOF, 38, IRON); kit.pyramid(offsetRing(r, 0.3), 38, 39.4, LEAD);
  }
  for (const [x, v] of [[11.5, -47], [11.5, 47], [-6, -12], [-6, 12]]) kit.box(x, v, 1.6, 2.6, ROOF, 38.3, COURT, { top: DARK });
  const staff = statues ? HC - 2 : HC - 4; kit.bar([staff, 0, ROOF], [staff, 0, 58], 0.13, mat('#d6d2c8', FAMILY.signpaint), 6);
}
/** What stands over an attic window: a round hood or a small gable, each with a spray in it, or a deep flat shelf; all on scrolled brackets. */
function atticHood(kit, st, W, s, z, kind, hw = 1.4) {
  const m = st.trim, y = 32.96;
  if (kind === 'round') { arcHood(kit, W, s, hw, y, 0.66, z, 0.46, m); arcHood(kit, W, s, hw * 0.84, y, 0.54, z, 0.36, m); W.box(s - hw, s + hw, y - 0.1, y, z, z + 0.46, m); }
  else if (kind === 'gable') { gableHood(W, s, hw, y, 33.74, z, 0.46, m); W.box(s - hw - 0.05, s + hw + 0.05, y - 0.1, y, z, z + 0.46, m); }
  else { W.rect(s - Math.max(0.86, hw - 0.4), s + Math.max(0.86, hw - 0.4), 32.5, y, z + 0.25, st.soot); W.poly([[s - hw, y - 0.004, z], [s + hw, y - 0.004, z], [s + hw, y - 0.004, z + 0.66], [s - hw, y - 0.004, z + 0.66]], st.black); W.moulding(s - hw, s + hw, [[y, z], [y, z + 0.66], [33.12, z + 0.7], [33.18, z + 0.84], [33.42, z + 0.9], [33.48, z]], GRANITE2); }
  if (kind !== 'shelf') W.figure(s - 0.5, s + 0.5, y + 0.02, y + 0.34, z + (kind === 'round' ? 0.11 : 0.125), st.fig.spray);
  for (const k of [-1, 1]) { const c = s + k * Math.min(1.14, hw - 0.17); W.moulding(c - 0.14, c + 0.14, [[31.55, z], [31.85, z + 0.13], [32.0, z + 0.17], [32.15, z + 0.14], [32.4, z + 0.18], [32.62, z + 0.36], [32.8, z + 0.44], [y, z + 0.44], [y, z]], m); }
}
/**
 * A pediment, measured on four plates: its raking cornice keeps its full depth to the very tip, so the
 * crown moulding ends 0.6 m above the level cornice. `hw` is half the width over the tips, `apex` the top.
 */
function pediment(kit, st, W, c, hw, z, apex) {
  const { light } = kit, y0 = Y.c3 + 0.06, eave = 36.0, g = (apex - eave) / hw, sunk = z - 0.3, back = z - 9;
  W.poly([[c - hw + 0.6, y0, sunk], [c + hw - 0.6, y0, sunk], [c, apex - 1.3, sunk]], st.trim); // the field lies well back in its frame
  W.poly([[c - hw, y0, z + 0.68], [c + hw, y0, z + 0.68], [c + hw, y0, sunk], [c - hw, y0, sunk]], st.trim);
  for (const k of [-1, 1]) {
    const e = c + k * hw, foot = (d, zz) => (eave - d >= y0 ? [e, eave - d, zz] : [e - k * (d - eave + y0) / g, y0, zz]);
    const strip = (d0, z0, d1, z1, m = st.trim) => { const f = [foot(d0, z0), [c, apex - d0, z0], [c, apex - d1, z1], foot(d1, z1)]; W.poly(f, m); };
    strip(0, z + 0.86, 0.1, z + 0.85); strip(0.1, z + 0.85, 0.5, z + 0.7, light ? st.trim : st.wall); if (!light) strip(0.5, z + 0.7, 0.56, z + 0.68);
    strip(0.56, z + 0.68, 0.98, z + 0.66); if (!light) strip(0.98, z + 0.66, 1.0, z + 0.3, st.soot); strip(1.0, z + 0.3, 1.24, z + 0.22, st.wall); strip(1.24, z + 0.22, 1.3, sunk, st.soot);
    if (!light) { strip(0.72, z + 0.685, 0.76, z + 0.685, st.joint); strip(1.52, sunk + 0.01, 1.58, sunk + 0.01, st.dark); }
    const side = [[e, y0, z + 0.68], [e, eave - 0.5, z + 0.7], [e, eave - 0.1, z + 0.85], [e, eave, z + 0.86], [e, eave, back], [e, y0, back]]; W.poly(k > 0 ? side : side.reverse(), st.trim);
    const roof = [[e, eave, z + 0.86], [e, eave, back], [c, apex, back], [c, apex, z + 0.86]]; W.poly(k > 0 ? roof : roof.reverse(), st.dark);
    const rear = [[e, y0 - 0.02, back], [c, y0 - 0.02, back], [c, apex, back], [e, eave, back]]; W.poly(rear, st.wall);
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
    const lo = Math.min(out(-0.7), out(1.2));
    W.figure(s + lo, s + lo + 1.9 * size, top + 0.06, top + 0.7 * size, z + b1 + 0.008, st.fig.parapet);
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
    W.rect(0, L, 0, Y.par, -0.08, kit.light ? st.wall : infill ? st.dark : st.joint);
    // the strip: from the belt to the attic windows, narrower toward the top
    const a = k > 0 ? 1.15 : L - 4.35, b = a + 3.2, lo = 5.0, hi = 30.3;
    kit.fine(() => {
      if (infill) { // the corner pier's rusticated courses run on round the side to the edge of the strip, and under it (1889, 1892)
        const low = { ...st, trim: st.lowTrim }, at = (s, d) => W.point(s, 0, d).slice(0, 2), e0 = a + 0.16, e1 = b - 0.12;
        for (const p of [[at(0, 0), at(e0, 0), at(e0, -0.11)], [at(e1, -0.11), at(e1, 0), at(L, 0)]]) { const P = kit.wall(p); courses(kit, low, P); }
        for (const [p, q] of [[0, e0], [e1, L]]) consoles(kit, st, kit.wall([at(p, 0), at(q, 0)]), true);
        const M = kit.wall([at(e0, 0), at(e1, 0)]); courses(kit, low, M, { base: true }); M.moulding(0, M.length, [[4.35, -0.02], [4.45, 0.1], [4.72, 0.18], [Y.belt, 0.12], [Y.belt + 0.06, -0.1]], st.trim, { caps: false });
      }
      const hard = (y) => !infill || y > 17.5; // the County's wall: deep courses above the ledge, smooth ashlar below it
      for (let y = infill ? 11.4 : 0.1, i = 0; y < 34.6; i++) {
        const base = y < 4.8, h = base ? 0.66 : infill ? 0.68 : y < 12.2 ? 0.52 : 0.47, t = Math.min(y + h, 34.9), m = infill ? st.pale[(i * 3 + (i >> 2)) % 4] : st.ash[(i * 3 + (i >> 2)) % 4], jag = (q) => 0.03 + 0.26 * (((i >> 1) * 7 + q * 5) % 4) / 3 + 0.07 * ((i + q) % 2);
        const runs = infill && y > lo && y < hi ? [[0, a + jag(0) - (k > 0 && y > 19 ? 0.38 : 0)], [b - jag(1) + (k < 0 && y > 19 ? 0.38 : 0), L]] : [[0, L]], e = hard(y) ? 0.06 : 0.014;
        for (const [p, q] of runs) { const n = Math.max(1, Math.round((q - p) / (infill ? 1.7 : 1.3))); for (let j = 0; j < n; j++) block(W, p + (q - p) * j / n + (j ? 0.008 : 0), p + (q - p) * (j + 1) / n - 0.008, y, t - (hard(y) ? 0.05 : 0.012), hard(y) ? 0.06 : 0.0, e, infill ? m : base ? st.rock[(i + j) % 5] : m); }
        y = t;
      }
      if (!infill) return;
      // pale at Washington Street; at Randolph dark to just under the second cornice, and as bright as the sky above it
      if (k < 0) W.rect(a - 0.45, b + 0.45, lo - 0.1, hi, -0.05, INFILL); else { W.rect(a - 0.45, b + 0.45, lo - 0.1, 26.5, -0.05, UNBUILT); W.rect(a - 0.45, b + 0.45, 26.5, hi, -0.05, BRIGHT); }
      W.moulding(a + 0.1, b - 0.02, [[hi - 0.05, -0.05], [hi, 0.12], [hi + 0.3, 0.14], [hi + 0.34, 0.24], [hi + 0.62, 0.3], [hi + 0.66, 0]], st.dark);
      // the cornices and the ledge break off on either side, every member at its own length
      const stub = (e0, e1, ...members) => members.forEach(([prof, d, m = st.trim]) => { W.moulding(0, a + e0 + d, prof, m); W.moulding(b - e1 - d * 0.7, L, prof, m); });
      stub(-0.1, -0.05, [[[11.68, 0.3], [11.7, 0.78], [11.95, 0.86]], 0.05], [[[11.95, 0.86], [Y.c1, 1.0], [Y.c1 + 0.06, 0]], -0.12]);
      stub(0.35, 0.45, [[[16.5, 0], [16.56, 0.1], [16.72, 0.14], [16.78, 0.24]], 0.12, st.wall], [[[16.78, 0.24], [16.82, 0.36], [17.1, 0.42], [17.3, 0.46], [17.36, 0]], -0.1]);
      stub(-0.25, 0.5, [[[18.2, 0], [18.26, 0.14], [18.5, 0.18], [18.56, 0.28], [18.86, 0.32], [18.92, 0]], 0]);
      stub(0.25, 0.3, [[[Y.cap, 0.02], [25.32, 0.05], [25.33, 0.1], [25.62, 0.13], [25.64, 0.22], [25.8, 0.24], [25.82, 0.02]], 0.1], [[[26.34, 0.02], [26.38, 0.1], [26.56, 0.12], [26.58, 0.26], [26.98, 0.28]], 0.18, st.wall]);
      stub(0.55, 0.45, [[[26.96, 0.2], [27.0, 0.9], [27.19, 0.94], [27.26, 0.95]], 0], [[[27.26, 0.95], [27.42, 1.1], [Y.c2, 1.11], [Y.c2 + 0.07, 0]], -0.16]);
      for (const y of [26.55]) for (const [p, q] of [[0, a - 0.1], [b + 0.1, L]]) row(W, p, q, 0.9, (s) => W.moulding(s - 0.16, s + 0.16, [[y, 0.15], [y + 0.14, 0.4], [y + 0.26, 0.7], [y + 0.4, 0.78]], st.wall));
    });
    kit.quad([xi, k * v0, 0], [x, k * v0, 0], [x, k * v0, Y.par], [xi, k * v0, Y.par], COURT);
  }
  const C = kit.wall([[xi, v0], [xi, -v0]]), xs = [];
  for (let i = 0; i < 12; i++) { const v = 4.5 + 7.5 + (i % 6) * 5.9; xs.push(v0 + (i < 6 ? v : -v)); }
  const list = [1.6, 5.9, 13.2, 20.9, 28.6].flatMap((y, i) => xs.map((s) => ({ s, w: 1.5, y, h: [2.4, 3.9, 3.9, 3.4, 3.6][i] })));
  C.rect(0, C.length, 0, Y.par, 0, COURT); list.forEach((o) => { C.rect(o.s - 0.75, o.s + 0.75, o.y, o.y + o.h, 0.02, kit.M.glass); if (!kit.light) C.box(o.s - 0.85, o.s + 0.85, o.y - 0.16, o.y, 0, 0.1, st.trim); });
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
