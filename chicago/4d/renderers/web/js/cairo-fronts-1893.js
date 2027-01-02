// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * cairo-fronts-1893.js — the house fronts inside the Street in Cairo (T-4953).
 *
 * Drawn from the view down the street in Picturesque Chicago (Chicagology,
 * `picturesquechicagostreetofcairo.jpg`) with the parade lantern slide: plaster storeys carried out
 * over the shops on dark timber, tall lattice windows, two-storey screened bays on hollow undersides,
 * tiled hoods edged with pierced boards on raking struts, plain piers between the houses, and plank
 * shutters folded back beside the shop doors. Which house stands where in each row is ours, and so
 * are the colours; the plan of 1893 shows a bent street the registered lots do not.
 * Cameras and differences: data/traces/fairgrounds/1893/landmark-views/street-in-cairo.json.
 */
const { sin, cos, PI, hypot, max, min, round } = Math;
const C = Object.freeze({
  pale: '#efe7d5', cream: '#e6d8bd', ground: '#b58f76', rose: '#b98a72', buff: '#cdb08a', timber: '#4a3127', oak: '#6d4733', lit: '#8a5f43',
  lattice: '#a0714e', void: '#241c1a', tile: '#a8553c', tile2: '#964834', fret: '#d9c6a0', stone: '#bca27e', nail: '#2f2320',
});
const CLOTH = ['#8e3f33', '#41596a', '#b58a4b', '#e7dcc2', '#5f6f4e', '#7a4a5d'];

/** Draws one house between `x0` and `x1`, its wall at `f` and its roof at `h`. Kind: jetty, kiosk, great, pier. */
export function createFronts({ face, box, panel, light, stall }) {
  /** A vertical plane through two plan points: `at(u, y, out)`, `u` in metres from the first, as the viewer reads it. */
  const plane = (a, b) => {
    const L = hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
    return { L, at: (u, y, o = 0) => [a[0] + dx * u + dz * o, y, a[1] + dz * u - dx * o] };
  };
  const rect = (p, c, u0, u1, y0, y1, o = 0) => face(c, p.at(u0, y0, o), p.at(u1, y0, o), p.at(u1, y1, o), p.at(u0, y1, o));
  const both = (c, ...q) => { face(c, ...q); face(c, ...q.slice().reverse()); };
  /** A moulding standing `d` proud of a plane: its face, top and ends. */
  const rib = (p, c, u0, u1, y0, y1, d) => {
    rect(p, c, u0, u1, y0, y1, d);
    if (light) return;
    face(c, p.at(u0, y1, d), p.at(u1, y1, d), p.at(u1, y1, 0), p.at(u0, y1, 0));
    face(C.timber, p.at(u1, y0, d), p.at(u0, y0, d), p.at(u0, y0, 0), p.at(u1, y0, 0));
    face(c, p.at(u0, y0, 0), p.at(u0, y0, d), p.at(u0, y1, d), p.at(u0, y1, 0));
    face(c, p.at(u1, y0, d), p.at(u1, y0, 0), p.at(u1, y1, 0), p.at(u1, y1, d));
  };
  /** Turned lattice: a dark opening behind crossing bars with a bead at each alternate crossing. */
  function lattice(p, u0, u1, y0, y1, o, c = C.lattice, pitch = 0.088) {
    rect(p, C.void, u0, u1, y0, y1, o);
    if (light) { rect(p, c, u0 + (u1 - u0) * 0.3, u0 + (u1 - u0) * 0.7, y0 + 0.05, y1 - 0.05, o + 0.01); return; }
    const nu = max(2, round((u1 - u0) / pitch)), ny = max(2, round((y1 - y0) / pitch)), w = 0.0125;
    for (let i = 1; i < nu; i++) { const u = u0 + (u1 - u0) * i / nu; rect(p, c, u - w, u + w, y0, y1, o + 0.014); }
    for (let j = 1; j < ny; j++) { const y = y0 + (y1 - y0) * j / ny; rect(p, c, u0, u1, y - w, y + w, o + 0.018); }
    for (let i = 1; i < nu; i++) for (let j = 1 + i % 2; j < ny; j += 2) {
      const u = u0 + (u1 - u0) * i / nu, y = y0 + (y1 - y0) * j / ny, r = 0.029;
      face(c, p.at(u - r, y, o + 0.024), p.at(u, y - r, o + 0.024), p.at(u + r, y, o + 0.024), p.at(u, y + r, o + 0.024));
    }
  }
  /** The pierced boards hung under an eave: a rail and a run of pointed pales. */
  function fringe(p, y, drop) {
    if (light) { face(C.fret, p.at(0, y - drop * 0.7, 0), p.at(p.L, y - drop * 0.7, 0), p.at(p.L, y, 0), p.at(0, y, 0)); return; }
    both(C.fret, p.at(0, y - 0.07, 0), p.at(p.L, y - 0.07, 0), p.at(p.L, y, 0), p.at(0, y, 0));
    const n = max(3, round(p.L / 0.125)), s = p.L / n;
    both(C.fret, p.at(0, y - drop * 0.72, 0), p.at(p.L, y - drop * 0.72, 0), p.at(p.L, y - drop * 0.6, 0), p.at(0, y - drop * 0.6, 0));
    for (let i = 0; i < n; i++) {
      const a = s * (i + 0.2), b = s * (i + 0.8), m = s * (i + 0.5);
      both(C.fret, p.at(a, y - drop * 0.84, 0.002), p.at(b, y - drop * 0.84, 0.002), p.at(b, y - 0.06, 0.002), p.at(a, y - 0.06, 0.002));
      both(C.fret, p.at(a, y - drop * 0.84, 0.002), p.at(m, y - drop, 0.002), p.at(b, y - drop * 0.84, 0.002));
    }
  }
  /** A square timber between two points. */
  function timber(a, b, w, c) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...d), k = w / 2;
    const X = Math.abs(d[0]) > 0.9 * l ? [0, 0, k] : [k, 0, 0], Y = [0, 1, 2].map((i) => (d[(i + 1) % 3] * X[(i + 2) % 3] - d[(i + 2) % 3] * X[(i + 1) % 3]) / l);
    const at = (q, i, j) => [q[0] + X[0] * i + Y[0] * j, q[1] + X[1] * i + Y[1] * j, q[2] + X[2] * i + Y[2] * j];
    for (const [i, j, m, n] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) side(c, at(a, i, j), at(a, m, n), at(b, m, n), at(b, i, j), [(i + m) / 2, (j + n) / 2], X, Y);
  }
  function side(c, a, b, e, f, [i, j], X, Y) {
    const n = [0, 1, 2].map((k) => X[k] * i + Y[k] * j), u = [0, 1, 2].map((k) => b[k] - a[k]), w = [0, 1, 2].map((k) => e[k] - a[k]);
    const cr = (u[1] * w[2] - u[2] * w[1]) * n[0] + (u[2] * w[0] - u[0] * w[2]) * n[1] + (u[0] * w[1] - u[1] * w[0]) * n[2];
    if (cr < 0) face(c, a, b, e, f); else face(c, f, e, b, a);      // x right, y up, z away: a left-handed frame
  }
  /** A hipped hood of tiles out from the wall, `d` deep, its lip at `y`, with pierced boards and raking struts. */
  function hood(x0, x1, f, y, d, rise, drop = 0.3, struts = 0) {
    const z = f - d, e = min(d, (x1 - x0) * 0.3), T = y + rise, t = 0.05;
    const n = light ? 1 : max(1, round((x1 - x0) / 0.36)), at = (u, top) => top ? [x0 + e + (x1 - x0 - 2 * e) * u, T, f] : [x0 + (x1 - x0) * u, y + t, z];
    for (let i = 0; i < n; i++) face(i % 2 ? C.tile : C.tile2, at(i / n, 0), at((i + 1) / n, 0), at((i + 1) / n, 1), at(i / n, 1));
    face(C.tile, [x0, y + t, f], [x0, y + t, z], [x0 + e, T, f]);
    face(C.tile2, [x1, y + t, z], [x1, y + t, f], [x1 - e, T, f]);
    face(C.timber, [x1, y, z], [x0, y, z], [x0, y, f], [x1, y, f]);
    const lip = [plane([x0, f], [x0, z]), plane([x0, z], [x1, z]), plane([x1, z], [x1, f])];
    for (const p of lip) { rect(p, C.oak, 0, p.L, y, y + t, 0.001); fringe(p, y, drop); }
    for (let i = 0; i < struts; i++) {
      const x = x0 + 0.25 + (x1 - x0 - 0.5) * i / max(1, struts - 1);
      timber([x, y - d * 1.15, f - 0.02], [x, y - 0.04, z + d * 0.16], 0.1, C.timber);
      if (!light) timber([x, y - d * 1.3, f - 0.05], [x, y - 0.02, f - 0.05], 0.1, C.timber);
    }
  }
  /** A screened bay: hollow underside, panelled apron, two tiers of lattice, a row of little squares and its hood. */
  function bay(x, f, y, W, H, out, { tiers = 2, roof = 0.26 } = {}) {
    const z = f - out, a = x - W / 2, b = x + W / 2, k = W * 0.25, low = y - min(0.95, out * 1.35);
    const n = light ? 1 : 4, c = (i) => { const t = i / n, s = t ** 1.25, g = t ** 0.9; return { h: (W / 2) * s + k * (1 - s), z: f - out * s - 0.02 * (1 - s), y: low + (y - low) * g }; };
    for (let i = 0; i < n; i++) {
      const p = c(i), q = c(i + 1), tint = i % 2 ? C.oak : C.timber;
      face(tint, [x - p.h, p.y, p.z], [x + p.h, p.y, p.z], [x + q.h, q.y, q.z], [x - q.h, q.y, q.z]);
      face(C.timber, [x - p.h, p.y, f], [x - p.h, p.y, p.z], [x - q.h, q.y, q.z], [x - q.h, q.y, f]);
      face(C.timber, [x + p.h, p.y, p.z], [x + p.h, p.y, f], [x + q.h, q.y, f], [x + q.h, q.y, q.z]);
    }
    const top = y + H, rows = tiers === 2 ? [0, 0.17, 0.5, 0.83, 1] : [0, 0.24, 0.8, 1];
    for (const [p, cols] of [[plane([a, f], [a, z]), 1], [plane([a, z], [b, z]), W > 1.3 ? 3 : 2], [plane([b, z], [b, f]), 1]]) {
      rect(p, C.oak, 0, p.L, y, top);
      for (let r = 1; r < rows.length; r++) {
        const y0 = y + H * rows[r - 1] + 0.05, y1 = y + H * rows[r] - 0.05;
        for (let i = 0; i < cols; i++) {
          const u0 = p.L * i / cols + 0.06, u1 = p.L * (i + 1) / cols - 0.06;
          if (r === 1) {
            rect(p, C.lit, u0, u1, y0, y1, 0.012);
            if (!light) rect(p, C.oak, u0 + 0.06, u1 - 0.06, y0 + 0.05, y1 - 0.05, 0.02);
          } else if (r === rows.length - 1 && tiers === 2) {
            rect(p, C.void, u0, u1, y0, y1, 0.008);
            if (!light) for (const q of [1, 2]) rib(p, C.lattice, u0 + (u1 - u0) * q / 3 - 0.02, u0 + (u1 - u0) * q / 3 + 0.02, y0, y1, 0.025);
          } else lattice(p, u0, u1, y0, y1, 0.008);
        }
        rib(p, C.lit, 0, p.L, y + H * rows[r] - 0.045, y + H * rows[r] + 0.045, 0.05);
      }
      rib(p, C.lit, 0, p.L, y - 0.03, y + 0.06, 0.06);
      for (let i = 0; i <= cols; i++) { const u = min(p.L - 0.04, max(0.04, p.L * i / cols)); rect(p, C.lit, u - 0.04, u + 0.04, y, top, 0.035); }
    }
    hood(a - 0.2, b + 0.2, f, top, out + 0.24, roof, 0.2);
  }
  /** A tall lattice window in a plaster reveal. */
  function grille(x, f, w, y0, y1, c = C.lattice) {
    const p = plane([x - w / 2, f], [x + w / 2, f]);
    lattice(p, 0, w, y0, y1, 0.012, c);
    for (const [a, b] of [[-0.05, 0], [w, w + 0.05]]) rib(p, C.oak, a, b, y0 - 0.05, y1 + 0.05, 0.05);
    rib(p, C.oak, -0.05, w + 0.05, y1, y1 + 0.06, 0.05); rib(p, C.oak, -0.08, w + 0.08, y0 - 0.08, y0, 0.08);
  }
  /** A shop door with plank shutters folded back on either side, goods on shelves inside and a low stone seat. */
  function door(x, f, w, h, k, seat = true) {
    const p = plane([x - w / 2, f], [x + w / 2, f]);
    rect(p, C.void, 0, w, 0.12, h, 0.01);
    if (!light) {
      for (let s = 0; s < 3; s++) {
        const y = 0.95 + s * 0.5;
        rect(p, C.oak, 0.1, w - 0.1, y - 0.03, y, 0.016);
        for (let i = 0, u = 0.13; u < w - 0.28; i++) {
          const d = 0.12 + 0.05 * ((i * 7 + s * 3 + k) % 4), t = 0.14 + 0.05 * ((i * 5 + s + k) % 4);
          rect(p, CLOTH[(i * 3 + s * 5 + k) % 6], u, u + d, y, y + t, 0.018); u += d + 0.03 + 0.06 * ((i + s + k) % 3);
        }
      }
      for (let i = 0; i < 2; i++) { const u = 0.1 + (w - 0.55) * ((i * 0.6 + k * 0.23) % 1); both(CLOTH[(k + i * 2) % 6], p.at(u, h - 0.95 - 0.2 * i, 0.05), p.at(u + 0.34, h - 0.95 - 0.2 * i, 0.05), p.at(u + 0.34, h - 0.06, 0.05), p.at(u, h - 0.06, 0.05)); }
    }
    for (const u of [-0.06, w]) rib(p, C.timber, u, u + 0.06, 0.12, h, 0.09);
    rib(p, C.timber, -0.5, w + 0.5, h, h + 0.17, 0.12);
    for (const s of [0, 1]) {
      const L = w * 0.48, u0 = s ? w + 0.07 : -0.07 - L, u1 = u0 + L;
      rib(p, C.oak, u0, u1, 0.2, h - 0.06, 0.07);
      if (light) continue;
      for (let i = 1; i < 4; i++) { const u = u0 + L * i / 4; rect(p, C.nail, u - 0.008, u + 0.008, 0.2, h - 0.06, 0.074); }
      for (const y of [0.5, h / 2, h - 0.4]) {
        rib(p, C.timber, u0 + 0.02, u1 - 0.02, y - 0.045, y + 0.045, 0.095);
        for (let i = 0; i < 4; i++) { const u = u0 + L * (i + 0.5) / 4; rect(p, C.fret, u - 0.014, u + 0.014, y - 0.014, y + 0.014, 0.1); }
      }
    }
    if (seat) box(x - w * 0.55, x + w * 0.55, f - 0.42, f, 0.12, 0.5, C.stone, C.buff);
  }
  /** A flat pointed arch in relief. */
  function arched(x, f, w, y0, spring, tint, trim) {
    const p = plane([x - w / 2, f], [x + w / 2, f]), n = light ? 6 : 14, r = w / 2, R = r * 1.3;
    const pt = (i, e, o) => { const t = PI * i / n, u = -cos(t) * (r + e), q = spring + sin(t) ** 0.9 * (r + e) * R / r; return p.at(r + u, q, o); };
    rect(p, tint, 0, w, y0, spring, 0.03);
    for (let i = 1; i < n; i++) face(tint, pt(0, 0, 0.03), pt(i + 1, 0, 0.03), pt(i, 0, 0.03));
    for (const u of [-0.1, w]) rib(p, trim, u, u + 0.1, y0, spring, 0.05);
    for (let i = 0; i < n; i++) face(i % 2 ? trim : C.rose, pt(i, 0, 0.05), pt(i + 1, 0, 0.05), pt(i + 1, 0.16, 0.05), pt(i, 0.16, 0.05));
    return p;
  }
  /** Courses stepping out under a storey carried over the street. */
  const corbel = (x0, x1, f, y, out, c) => { const n = light ? 1 : 4; for (let i = 0; i < n; i++) box(x0 + 0.1 * (n - 1 - i), x1 - 0.1 * (n - 1 - i), f - out * (i + 1) / n, f, y - 0.19 * (n - i), y - 0.19 * (n - 1 - i), i % 2 ? c : C.buff); };
  const spread = (x0, x1, pitch) => { const n = max(1, Math.floor((x1 - x0) / pitch)); return Array.from({ length: n }, (_, i) => x0 + (x1 - x0) * (i + 0.5) / n); };
  const shops = (x0, x1, f, k, kept) => {
    if (kept) { kept.forEach((x, i) => stall(x, f, k + i, [C.oak, C.timber][i % 2])); return; }
    spread(x0, x1, 3.3).forEach((x, i) => (i + k) % 3 === 2 ? stall(x, f, k + i, C.oak) : door(x, f, 1.25 + 0.15 * ((i + k) % 2), 2.55, k + i));
  };

  const house = {
    // The near house at the left of the view: a pale storey carried out over ochre shops.
    jetty(x0, x1, f, h, k, kept) {
      const out = 0.42, y = 3.72, F = f - out, w = x1 - x0;
      panel(x0, x1, f - 0.006, 0.12, y, C.ground);
      shops(x0, x1, f, k, kept);
      box(x0 + 0.02, x1 - 0.02, F - 0.05, f, y - 0.2, y, C.timber, C.oak);
      box(x0 + 0.04, x1 - 0.04, F, f, y, h - 0.06, C.pale);
      box(x0, x1, F - 0.1, f, h - 0.08, h + 0.1, C.cream, C.buff);
      for (const x of spread(x0, x1, 2.2)) for (const s of light ? [0] : [-0.05, 0.05]) timber([x + s, y - 0.75, f - 0.04], [x + s, y - 0.16, F + 0.03], 0.1, C.timber);
      const H = h - y, big = min(2.9, H - 1.25);
      bay(x0 + w * 0.56, F, y + 0.75, 1.75, big, 0.62);
      for (const d of [-0.5, 0.5]) grille(x0 + w * 0.2 + d, F, 0.56, y + 0.85, min(h - 0.75, y + 3.1));
      bay(x0 + w * 0.84, F, y + 0.95, 1.05, min(1.75, H - 1.7), 0.45, { tiers: 1, roof: 0.2 });
    },
    // The house beyond the pier: a tiled hood on struts over red plaster, a grille, a bay and stepped courses.
    kiosk(x0, x1, f, h, k) {
      const out = 0.4, y = 3.9, F = f - out, w = x1 - x0, m = x0 + w * 0.62;
      panel(x0, x1, f - 0.006, 0.12, 3.1, C.ground);
      shops(x0, x1, f, k);
      panel(x0, x1, f - 0.012, 3.1, 3.26, C.timber);
      corbel(x0 + 0.15, m, f, y, out, C.stone);
      box(x0 + 0.15, m, F, f, y, h - 0.06, C.cream, C.buff);
      const e = h - 1.15, tall = min(1.35, e - y - 1.9);
      panel(x0 + 0.15, m, F - 0.006, e - 1.55, e, C.rose);
      hood(x0 + 0.02, m + 0.3, F, e, min(0.98, F - 0.08), 0.42, 0.34, light ? 3 : 5);
      arched(x0 + w * 0.17, F, 0.72, e - 1.5, e - 0.72, C.void, C.oak);
      grille(x0 + w * 0.17, F, 0.72, y + 0.55, y + 0.55 + max(1, tall), C.fret);
      bay(x0 + w * 0.42, F, y + 0.6, 1.5, min(2.3, e - y - 1.0), 0.52, { roof: 0.18 });
      // the plainer half beside it, its wall back on the line of the shops
      bay(x0 + w * 0.82, f, 4.3, 1.35, min(2.4, h - 5.1), 0.7);
      grille(x0 + w * 0.68, f, 0.5, 4.6, min(h - 1, 6.2));
    },
    // The corner house at the right of the view: one tall dark building in timbered storeys under a deep eave.
    great(x0, x1, f, h, k) {
      const w = x1 - x0, e = h - 0.95, n = light ? 2 : 3, cols = [0, 0.3, 0.64, 1].map((t) => x0 + 0.1 + (w - 0.2) * t);
      for (const [a, b, c] of [[0.12, 4.6, '#7d5b49'], [4.6, 4.95, C.timber], [4.95, 6.05, '#9a7f6d'], [6.05, 6.4, C.timber], [6.4, h - 0.05, '#7a5b4b']]) panel(x0, x1, f - 0.004, a, b, c);
      for (const x of cols) box(x - 0.1, x + 0.1, f - 0.1, f, 6.4, e, C.timber);
      for (let i = 0; i < 3; i++) {
        const a = cols[i], b = cols[i + 1];
        for (let j = 1; j < n; j++) box(a + (b - a) * j / n - 0.06, a + (b - a) * j / n + 0.06, f - 0.07, f, 6.4, e, C.timber);
      }
      box(x0, x1, f - 0.14, f, 6.05, 6.4, C.timber, C.oak);
      box(x0, x1, f - 0.12, f, 4.6, 4.95, C.timber, C.oak);
      hood(x0 - 0.05, x1 + 0.05, f, e, 1.46, 0.7, 0.5, light ? 2 : 6);
      grille(x0 + w * 0.17, f, 0.8, 7.2, e - 1.3, C.oak); grille(x0 + w * 0.8, f, 0.8, 7.2, e - 1.3, C.oak);
      arched(x0 + w * 0.47, f, 2.3, 0.12, 2.5, C.void, C.stone);
      door(x0 + w * 0.17, f, 1.3, 2.5, k); door(x0 + w * 0.8, f, 1.5, 2.5, k + 1);
      stallGoods(x0 + w * 0.47, f, k);
    },
    // A plain pier of plaster, higher than its neighbours, with a slit or two and a narrow door.
    pier(x0, x1, f, h, k) {
      const F = f - 0.34, m = (x0 + x1) / 2;
      box(x0, x1, F, f, 0.12, h + 0.1, C.cream, C.buff);
      box(x0 - 0.05, x1 + 0.05, F - 0.05, f, h, h + 0.16, C.pale, C.buff);
      door(m, F, 0.8, 2.5, k, false);
      for (const y of [4.6, 7.2]) if (y + 1.1 < h) grille(m + (y > 6 ? 0.35 : -0.3), F, 0.34, y, y + 1, C.oak);
      const p = plane([m - 0.85, F], [m + 0.85, F]);
      if (!light) for (const [a, b, c, d] of [[-0.02, 1.72, 3.0, 3.08], [-0.02, 1.72, 3.82, 3.9], [-0.02, 0.06, 3.08, 3.82], [1.64, 1.72, 3.08, 3.82]]) rib(p, C.pale, a, b, c, d, 0.05);
    },
  };
  /** Brass and cloth on a stepped stand in an arched shop. */
  function stallGoods(x, f, k) {
    box(x - 0.9, x + 0.9, f - 0.5, f, 0.12, 0.72, C.oak, C.lit);
    if (light) return;
    box(x - 0.8, x + 0.8, f - 0.26, f, 0.72, 1.02, C.timber, C.lit);
    for (let i = 0; i < 8; i++) { const u = x - 0.78 + 0.2 * i, r = 0.05 + 0.015 * ((i + k) % 3); box(u, u + 2 * r, f - 0.42, f - 0.42 + 2 * r, 0.72, 0.84 + 0.05 * ((i * 3 + k) % 3), CLOTH[(i + k) % 6]); }
    for (let i = 0; i < 6; i++) { const u = x - 0.74 + 0.26 * i; box(u, u + 0.15, f - 0.19, f - 0.06, 1.02, 1.16 + 0.07 * ((i + k) % 3), ['#b58a4b', '#9c6b3a', '#c8a667'][(i + k) % 3]); }
  }
  return { ...house, hood, bay, grille, door, arched, plane, rect, rib, lattice, fringe, timber };
}
