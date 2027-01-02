// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * cairo-minaret-1893.js — the minaret of the Street in Cairo (T-4953).
 *
 * Its levels and widths are read off Official Views plate 103, at one scale from the roof line to the
 * point of the crown: a banded square base cut back to an octagon, an arched storey with balconies and
 * clustered shafts, two galleries on tiers of stalactite work, a drum of carved strapwork, an open
 * lantern of eight columns and a pear-shaped crown on a flared neck. The scale is the one that keeps
 * the tower inside its registered height. Camera and differences:
 * data/traces/fairgrounds/1893/landmark-views/street-in-cairo.json.
 */
const { sin, cos, PI, abs } = Math;

/** Heights in metres above the site's ground; radii to the corners of the octagons. */
export const MINARET = Object.freeze({
  roof: 11.17, half: 0.98, base: 12.62, shoulder: 13.42, plain: 13.98, arcade: 14.95, spring: 16.4,
  galleries: Object.freeze([
    // [foot of the stalactites, ledge, top of ledge, rail, r at the foot, r at the ledge, tiers]
    Object.freeze([16.3, 17.46, 17.76, 18.3, 1.06, 1.56, 3]),
    Object.freeze([20.6, 21.34, 21.72, 22.24, 0.95, 1.42, 3]),
    Object.freeze([23.8, 24.7, 24.96, 25.4, 0.84, 1.13, 2]),
  ]),
  drum: 0.9, crown: 28.06, top: 29.6,
});

export function drawMinaret({ face, box, lathe, light, mx, mz }) {
  const M = MINARET;
  const ivory = '#efe3c8', stone = '#dcc8a4', buff = '#cfb58c', band = '#a78b68', deep = '#6a5743', dark = '#33291f', iron = '#54402f', gilt = '#c99a45';
  const P = (t, r, y) => [mx + r * sin(t), y, mz - r * cos(t)];
  const quad = (c, t0, t1, r0, r1, y0, y1) => face(c, P(t0, r0, y0), P(t1, r0, y0), P(t1, r1, y1), P(t0, r1, y1));
  const both = (c, a, b, d, e) => { face(c, a, b, d, e); face(c, e, d, b, a); };
  const E = PI / 8;              // an octagon's corners stand half a face off its flats
  const flat = cos(E);

  // The square base: five courses, dark and light by turns, and its corners cut back to the octagon.
  const courses = 5;
  for (let i = 0; i < courses; i++) {
    const y = M.roof - 0.2 + (M.base - M.roof + 0.2) * i / courses, h = M.roof - 0.2 + (M.base - M.roof + 0.2) * (i + 1) / courses;
    box(mx - M.half, mx + M.half, mz - M.half, mz + M.half, y, h, i % 2 ? stone : band);
  }
  const oct = M.half * 0.94 / flat, H = M.half;
  for (let i = 0; i < 4; i++) {
    const a = i * PI / 2, corner = a + PI / 4, R = H * Math.SQRT2;
    // the flat of the side, leaning in a little, then the two-faced cut at the corner
    face(ivory, P(a - PI / 4, R, M.base), P(a + PI / 4, R, M.base), P(a + E, oct, M.shoulder), P(a - E, oct, M.shoulder));
    face(stone, P(corner, R, M.base), P(corner + E, oct, M.shoulder), P(corner - E, oct, M.shoulder));
  }
  const octagon = (rows) => lathe(mx, mz, rows, 8, E);
  octagon([[M.shoulder, oct], [M.shoulder + 0.05, oct + 0.05, ivory], [M.shoulder + 0.1, oct, buff],
    [M.plain - 0.04, oct, stone], [M.plain, oct + 0.05, ivory], [M.plain + 0.06, oct, buff], [M.arcade - 0.1, oct, ivory],
    [M.arcade - 0.04, oct + 0.07, stone], [M.arcade + 0.04, oct + 0.07, ivory], [M.arcade + 0.05, oct - 0.03, stone],
    [M.spring + 0.1, oct - 0.03, ivory]]);

  // A carved panel in every other face of the plain storey.
  const onFace = (k, d = 0) => (u, y, o = d) => {   // u across the face, in metres from its middle
    const t = k * PI / 4, r = oct * flat + o;
    return [mx + r * sin(t) + u * cos(t), y, mz - r * cos(t) + u * sin(t)];
  };
  const bar = (p, c, x0, y0, x1, y1, w, o) => {
    const l = Math.hypot(x1 - x0, y1 - y0), dx = (y1 - y0) / l * w / 2, dy = (x0 - x1) / l * w / 2;
    const q = [p(x0 - dx, y0 - dy, o), p(x0 + dx, y0 + dy, o), p(x1 + dx, y1 + dy, o), p(x1 - dx, y1 - dy, o)];
    const cross = (x1 - x0) * (2 * dy) - (y1 - y0) * (2 * dx);
    face(c, ...(cross > 0 ? q.reverse() : q));
  };
  for (let k = 0; k < 8; k++) {
    const p = onFace(k, 0.008), w = 0.27;
    if (!light) {
      const y0 = M.plain + 0.17, y1 = M.arcade - 0.2;
      face(band, p(-w, y0), p(w, y0), p(w, y1), p(-w, y1));
      for (const [x0, a, x1, b] of [[-w, y0, w, y0], [-w, y1, w, y1], [-w, y0, -w, y1], [w, y0, w, y1]]) bar(p, ivory, x0, a, x1, b, 0.035, 0.022);
      if (k % 2) {
        // interlaced lozenges
        const n = 3, h = (y1 - y0) / n;
        for (let j = 0; j < n; j++) for (const s of [-1, 1]) {
          bar(p, ivory, 0, y0 + h * j, s * w, y0 + h * (j + 0.5), 0.032, 0.02);
          bar(p, ivory, s * w, y0 + h * (j + 0.5), 0, y0 + h * (j + 1), 0.032, 0.02);
          bar(p, stone, s * w * 0.5, y0 + h * j, s * w * 0.5, y0 + h * (j + 1), 0.02, 0.016);
        }
      }
    }
    // The arched storey: a niche in each face, dark where a balcony stands before it.
    const open = !(k % 2), y0 = M.arcade + 0.06, top = M.spring - 0.42, r = 0.14;
    const q = onFace(k, -0.02), n = light ? 3 : 6, arc = (i, w2, o) => q(w2 * cos(PI * i / n), top + (w2 + 0.1) * sin(PI * i / n), o);
    const tint = open ? dark : buff;
    face(tint, q(-r, y0), q(r, y0), q(r, top), q(-r, top));
    for (let i = 1; i < n; i++) face(tint, arc(0, r), arc(i, r), arc(i + 1, r));
    if (!light) {
      for (const s of [-1, 1]) bar(q, ivory, s * (r + 0.025), y0, s * (r + 0.025), top, 0.05, 0.01);
      for (let i = 0; i < n; i++) face(ivory, arc(i, r, 0.01), arc(i, r + 0.055, 0.01), arc(i + 1, r + 0.055, 0.01), arc(i + 1, r, 0.01));
      // three little shafts at every corner
      const t = k * PI / 4 + E;
      for (const d of [-0.085, 0, 0.085]) {
        const [x, , z] = P(t + d / oct, oct + (d ? -0.01 : 0.035), 0);
        lathe(x, z, [[y0, 0.05], [y0 + 0.07, 0.032, stone], [M.spring - 0.16, 0.03, ivory], [M.spring - 0.06, 0.052, stone], [M.spring, 0.055, ivory]], 6);
      }
    }
    if (open) {
      // a balcony on a stepped corbel, its rail of pierced panels between four posts
      const o = 0.3, w2 = 0.3, y = M.arcade - 0.02;
      const b = (u, yy, d) => p(u, yy, d);
      for (const [lo, hi, d0, d1] of light ? [[y - 0.5, y - 0.1, 0, o]] : [[y - 0.56, y - 0.4, 0, 0.1], [y - 0.4, y - 0.25, 0.1, 0.19], [y - 0.25, y - 0.1, 0.19, 0.27]]) {
        const s0 = w2 * (0.35 + 0.65 * d0 / o), s1 = w2 * (0.35 + 0.65 * d1 / o);
        face(stone, b(-s0, lo, d0), b(s0, lo, d0), b(s1, hi, d1), b(-s1, hi, d1));
        face(buff, b(-s0, lo, 0), b(-s0, lo, d0), b(-s1, hi, d1), b(-s1, hi, 0));
        face(buff, b(s0, lo, d0), b(s0, lo, 0), b(s1, hi, 0), b(s1, hi, d1));
      }
      face(ivory, b(-w2, y - 0.1, o), b(w2, y - 0.1, o), b(w2, y, o), b(-w2, y, o));
      face(ivory, b(-w2, y - 0.1, 0), b(-w2, y - 0.1, o), b(-w2, y, o), b(-w2, y, 0));
      face(ivory, b(w2, y - 0.1, o), b(w2, y - 0.1, 0), b(w2, y, 0), b(w2, y, o));
      face(stone, b(-w2, y, o), b(w2, y, o), b(w2, y, 0), b(-w2, y, 0));
      const rail = (A, B) => {
        const at = (u, yy) => [A[0] + (B[0] - A[0]) * u, yy, A[2] + (B[2] - A[2]) * u];
        for (const [l, h] of [[0, 0.05], [0.3, 0.36]]) both(iron, at(0, y + l), at(1, y + l), at(1, y + h), at(0, y + h));
        if (light) return;
        for (let i = 0; i < 4; i++) for (const s of [0, 1]) {
          const u0 = (i + s) / 4, u1 = (i + 1 - s) / 4;
          both(iron, at(u0, y + 0.04), at(u0 + 0.05, y + 0.04), at(u1 + 0.05, y + 0.31), at(u1, y + 0.31));
        }
      };
      const c = [b(-w2, 0, 0), b(-w2, 0, o - 0.02), b(w2, 0, o - 0.02), b(w2, 0, 0)];
      for (let i = 0; i < 3; i++) rail(c[i], c[i + 1]);
      if (!light) for (const [x, , z] of c.slice(1, 3)) lathe(x, z, [[y, 0.03], [y + 0.4, 0.026, iron], [y + 0.45, 0.05, iron], [y + 0.53, 0, iron]], 5);
    }
  }

  // Stalactite work: tiers of small pointed niches, each tier standing out over the one below.
  function stalactites(y0, y1, r0, r1, tiers) {
    const n = light ? 8 : 24, sides = 8;
    // the octagon's own radius at an angle, so the cells follow its flats
    const R = (t, r) => { const a = (((t + E) % (PI / 4)) + PI / 4) % (PI / 4) - E; return r * flat / cos(a); };
    for (let k = 0; k < tiers; k++) {
      const a = k / tiers, b = (k + 1) / tiers, ya = y0 + (y1 - y0) * a, yb = y0 + (y1 - y0) * b;
      const ra = r0 + (r1 - r0) * a ** 0.85, rb = r0 + (r1 - r0) * b ** 0.85, off = k % 2 ? 0.5 : 0, drop = 0.3 * (yb - ya);
      for (let i = 0; i < n; i++) {
        const t0 = (i + off) / n * 2 * PI + E, t1 = t0 + 2 * PI / n, m = (t0 + t1) / 2;
        if (light) { quad(k % 2 ? stone : buff, t0, t1, R(t0, ra), R(t0, rb), ya, yb); continue; }
        const foot0 = P(t0, R(t0, ra) + 0.02, ya - drop), foot1 = P(t1, R(t1, ra) + 0.02, ya - drop);
        const head0 = P(t0, R(t0, rb), yb), head1 = P(t1, R(t1, rb), yb);
        const back = P(m, R(m, ra) * 0.96, ya + (yb - ya) * 0.1), tip = P(m, R(m, rb) * 0.985, yb - (yb - ya) * 0.06);
        face(deep, foot0, back, tip);
        face(band, back, foot1, tip);
        face(ivory, foot0, tip, head0);
        face(stone, tip, foot1, head1);
        face(ivory, tip, head1, head0);
      }
    }
    return sides;
  }

  for (const [foot, ledge, top, rail, r0, r1, tiers] of M.galleries) {
    stalactites(foot, ledge, r0, r1, tiers);
    octagon([[ledge - 0.01, r1 - 0.02], [ledge, r1 + 0.03, stone], [ledge + 0.09, r1 + 0.05, ivory], [top - 0.06, r1 + 0.02, stone], [top, r1 + 0.05, ivory], [top + 0.005, 0.3, buff]]);
    // the rail: two pierced panels to a side, a turned post at every joint
    const rr = r1 - 0.01;
    for (let k = 0; k < 8; k++) for (const half of [0, 1]) {
      const c0 = P(k * PI / 4 - E, rr, 0), c1 = P(k * PI / 4 + E, rr, 0);
      const at = (u, y, o = 0) => { const g = (half + u) / 2; return [c0[0] + (c1[0] - c0[0]) * g, top + y, c0[2] + (c1[2] - c0[2]) * g]; };
      const h = rail - top, strap = (u0, y0, u1, y1, w, c) => {
        const L = Math.hypot((u1 - u0) * 0.55, y1 - y0), du = (y1 - y0) / L * w / 2 / 0.55, dy = (u0 - u1) * 0.55 / L * w / 2;
        both(c, at(u0 - du, y0 - dy), at(u0 + du, y0 + dy), at(u1 + du, y1 + dy), at(u1 - du, y1 - dy));
      };
      if (light) strap(0, h / 2, 1, h / 2, h * 0.9, band);
      else {
        strap(0, 0.05, 1, 0.05, 0.08, iron); strap(0, h - 0.03, 1, h - 0.03, 0.07, iron);
        strap(0.08, 0.08, 0.08, h - 0.05, 0.05, iron); strap(0.92, 0.08, 0.92, h - 0.05, 0.05, iron);
        const cy = h / 2 + 0.01, a = (i) => [0.5 + 0.33 * cos(i * PI / 3 + PI / 6), cy + 0.17 * sin(i * PI / 3 + PI / 6)];
        // a six-pointed star in each panel
        for (let i = 0; i < 6; i++) strap(...a(i), ...a(i + 2), 0.028, buff);
        for (let i = 0; i < 6; i++) { const [u, y] = a(i); strap(u, y, 0.5 + (u - 0.5) * 1.25, cy + (y - cy) * 1.25, 0.024, buff); }
      }
      const [x, , z] = at(0, 0);
      lathe(x, z, light ? [[top, 0.045], [rail + 0.08, 0.045, iron], [rail + 0.2, 0, iron]] : [[top, 0.042], [rail, 0.036, iron], [rail + 0.06, 0.06, iron], [rail + 0.1, 0.03, iron], [rail + 0.15, 0.05, iron], [rail + 0.21, 0, iron]], light ? 3 : 6);
      if (!light && !half && r1 > 1.2) {
        // a bell on a small iron arm at each corner
        const t = k * PI / 4 - E, y = rail - 0.04;
        both(iron, P(t, rr, y), P(t, rr + 0.2, y), P(t, rr + 0.2, y + 0.03), P(t, rr, y + 0.03));
        both(iron, P(t, rr, y - 0.16), P(t, rr + 0.03, y - 0.16), P(t, rr + 0.19, y), P(t, rr + 0.15, y));
        const [bx, , bz] = P(t, rr + 0.19, 0);
        lathe(bx, bz, [[y - 0.18, 0.055], [y - 0.13, 0.045, iron], [y - 0.05, 0.03, iron], [y, 0, iron]], 6);
      }
    }
  }

  // The round drum between the galleries: carved strapwork of six-pointed stars, then plain bands.
  const d = M.drum, lo = M.galleries[0][2], hi = M.galleries[1][0], carved = lo + (hi - lo) * 0.66;
  if (light) lathe(mx, mz, [[lo, d], [carved, d, buff], [carved + 0.02, d + 0.05, stone], [carved + 0.12, d + 0.05, ivory], [hi + 0.15, d, ivory]]);
  else lathe(mx, mz, [[lo, d], [carved, d, buff], [carved + 0.02, d + 0.05, stone], [carved + 0.1, d + 0.05, ivory], [carved + 0.12, d, stone], [carved + 0.42, d, ivory],
    [carved + 0.44, d + 0.04, stone], [carved + 0.52, d + 0.04, ivory], [carved + 0.54, d, stone], [hi + 0.15, d, ivory]]);
  const star = light ? 5 : 12, cell = 2 * PI / star, rows = light ? 2 : 4, rise = (carved - lo) / rows;
  const strap = (t0, y0, t1, y1, w, c) => {
    const L = Math.hypot((t1 - t0) * d, y1 - y0), dt = (y1 - y0) / L * w / 2 / d, dy = (t0 - t1) * d / L * w / 2, r = d + 0.022;
    const q = [P(t0 - dt, r, y0 - dy), P(t0 + dt, r, y0 + dy), P(t1 + dt, r, y1 + dy), P(t1 - dt, r, y1 - dy)];
    face(c, ...((t1 - t0) * 2 * dy - (y1 - y0) * 2 * dt > 0 ? q.reverse() : q));
  };
  for (let j = 0; j < rows; j++) for (let i = 0; i < star; i++) {
    const t = (i + (j % 2) / 2) * cell, y = lo + rise * (j + 0.5), a = (k) => [t + cell * 0.5 * cos(k * PI / 3 + PI / 6), y + rise * 0.5 * sin(k * PI / 3 + PI / 6)];
    for (let k = 0; k < 6; k++) { strap(...a(k), ...a(k + 2), 0.045, ivory); if (!light) strap(...a(k), ...a(k + 1), 0.03, stone); }
  }

  // The open lantern: eight slender columns with bases and bell capitals, arched under the top gallery.
  const g1 = M.galleries[1], g2 = M.galleries[2], ring = 0.72;
  for (let k = 0; k < 8; k++) {
    const t = k * PI / 4 + E, [x, , z] = P(t, ring, 0);
    lathe(x, z, light ? [[g1[2], 0.1], [g2[0] - 0.18, 0.085, ivory], [g2[0] + 0.02, 0.12, stone]] : [[g1[2], 0.11], [g1[2] + 0.1, 0.11, stone], [g1[2] + 0.14, 0.075, ivory], [g2[0] - 0.24, 0.068, stone], [g2[0] - 0.18, 0.1, ivory], [g2[0] - 0.02, 0.12, stone], [g2[0] + 0.02, 0.12, ivory]], light ? 5 : 10);
    // the arch between two columns, pointed, with its soffit
    const n = light ? 2 : 6, a = t, b = t + PI / 4, u = (i) => a + (b - a) * (0.1 + 0.8 * i / n), y = (i) => g2[0] - 0.06 + 0.3 * sin(PI * i / n) ** 0.8;
    for (let i = 0; i < n; i++) {
      const r = (q) => ring * flat / cos(abs(q - (a + b) / 2)) + 0.07;
      const A = P(u(i), r(u(i)), y(i)), B = P(u(i + 1), r(u(i + 1)), y(i + 1));
      face(stone, A, B, P(u(i + 1), r(u(i + 1)), g2[0] + 0.36), P(u(i), r(u(i)), g2[0] + 0.36));
      const C = P(u(i), ring - 0.14, y(i)), D = P(u(i + 1), ring - 0.14, y(i + 1));
      face(deep, B, A, C, D); face(buff, D, C, P(u(i), ring - 0.14, g2[0] + 0.36), P(u(i + 1), ring - 0.14, g2[0] + 0.36));
    }
  }
  octagon([[g2[0] + 0.3, 0.02], [g2[0] + 0.301, 0.0, deep]]);

  // The crown: a flared neck, its collar, and the pear-shaped bulb drawn to a point.
  const g = (rows) => lathe(mx, mz, rows, light ? 12 : 28);
  const foot = g2[2];
  g(light ? [[foot, 0.42], [foot + 0.5, 0.31, ivory], [foot + 1.0, 0.33, stone], [foot + 1.35, 0.53, ivory], [foot + 1.48, 0.45, band]] : [[foot, 0.42], [foot + 0.12, 0.38, ivory], [foot + 0.4, 0.32, stone], [foot + 0.75, 0.3, ivory], [foot + 1.0, 0.33, stone], [foot + 1.2, 0.41, ivory],
    [foot + 1.33, 0.52, stone], [foot + 1.42, 0.54, ivory], [foot + 1.47, 0.52, stone], [foot + 1.5, 0.45, band]]);
  const b0 = foot + 1.49, rise2 = M.crown - b0, n = light ? 6 : 18, pear = [[b0, 0.44]];
  for (let i = 1; i <= n; i++) {
    const s = i / n, r = 0.685 * (s < 0.4 ? (1 - 0.37 * (1 - s / 0.4) ** 2.1) : Math.max(0.07, cos((s - 0.4) / 0.6 * PI / 2) ** 0.86));
    pear.push([b0 + rise2 * s, r, s < 0.12 ? stone : ivory]);
  }
  g(pear);
  lathe(mx, mz, light ? [[M.crown - 0.05, 0.07], [M.crown + 0.2, 0.17, iron], [M.crown + 0.42, 0.06, iron], [M.crown + 1.02, 0.03, gilt]] : [[M.crown - 0.05, 0.07], [M.crown + 0.06, 0.09, iron], [M.crown + 0.2, 0.17, iron], [M.crown + 0.34, 0.1, iron], [M.crown + 0.42, 0.05, iron], [M.crown + 0.5, 0.1, gilt],
    [M.crown + 0.6, 0.11, gilt], [M.crown + 0.7, 0.04, gilt], [M.crown + 1.02, 0.03, gilt]], light ? 5 : 12);
  // the crescent above it, open at the top
  const m = light ? 8 : 16, cy = M.top - 0.3;
  for (let i = 1; i < m - 1; i++) {
    const p = (k, in_) => { const t = -PI / 2 + PI * 0.08 + (k / m) * PI * 1.84 + PI * 0.0, w = 0.065 * sin(PI * k / m); return [mx + (0.24 - in_ * w) * sin(t - PI / 2), cy + (0.24 - in_ * w) * cos(t - PI / 2) * -1, mz]; };
    both(gilt, p(i, 0), p(i + 1, 0), p(i + 1, 1), p(i, 1));
  }
}
