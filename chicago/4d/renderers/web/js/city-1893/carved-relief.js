// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * carved-relief.js — carving for the Woman's Temple and the Montauk Block: a small height map is
 * built from stems, leaves, buds and drilled eyes, shaded once into the building's picture sheet
 * (kit.figure), and laid on a low mesh that stands out by the same heights.
 *
 * Sizes are metres, x to the right and y up from the lower left corner.
 */
const TAU = 2 * Math.PI;

/** Seeded, so every visitor gets the same building. */
export const seeded = (k) => () => { k = (k * 16807 + 11) % 2147483647; return k / 2147483647; };

/** A height map w by h metres, `res` samples to the metre. With `wrapX`/`wrapY` it repeats without a seam. */
export function relief(w, h, res, { wrapX = false, wrapY = false } = {}) {
  const pad = 5, nx = Math.round(w * res), ny = Math.round(h * res), W = nx + 2 * pad, Hh = ny + 2 * pad, H = new Float32Array(W * Hh), D = new Float32Array(W * Hh);
  const px = (x) => x * nx / w + pad - 0.5, py = (y) => y * ny / h + pad - 0.5;
  /** Visit the samples within r of (x, y), and of its repeats. */
  const visit = (x, y, rx, ry, f) => {
    for (const ox of wrapX ? [-w, 0, w] : [0]) for (const oy of wrapY ? [-h, 0, h] : [0]) {
      const i0 = Math.max(0, Math.ceil(px(x + ox - rx))), i1 = Math.min(W - 1, Math.floor(px(x + ox + rx))), j0 = Math.max(0, Math.ceil(py(y + oy - ry))), j1 = Math.min(Hh - 1, Math.floor(py(y + oy + ry)));
      for (let j = j0; j <= j1; j++) { const v = (j - pad + 0.5) * h / ny - oy; for (let i = i0; i <= i1; i++) f(j * W + i, (i - pad + 0.5) * w / nx - ox - x, v - y); }
    }
  };
  const raise = (q, z) => { if (z > H[q]) { H[q] = z; D[q] = 0; } };      // what is carved over an eye closes it
  const R = {
    w, h, res, H, D,
    /** A round bud. */
    ball(x, y, r, top = r * 0.8, base = 0) { visit(x, y, r, r, (q, a, b) => { const d = (a * a + b * b) / (r * r); if (d < 1) raise(q, base + top * Math.sqrt(1 - d)); }); return R; },
    /** A drilled eye. */
    eye(x, y, r, deep = r) { visit(x, y, r * 1.2, r * 1.2, (q, a, b) => { const d = (a * a + b * b) / (r * r); if (d < 1.4) { const k = Math.max(0, 1 - d / 1.4); H[q] = Math.max(0, H[q] - deep * 1.6 * k); D[q] = Math.max(D[q], Math.min(1, 1.6 * k)); } }); return R; },
    /** A half-round stem through the points, r0 wide at the start and r1 at the end. */
    tube(pts, r0, r1 = r0, { base = 0, flat = 0.8 } = {}) {
      const n = pts.length - 1;
      for (let i = 0; i < n; i++) {
        const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], dx = x1 - x0, dy = y1 - y0, l = dx * dx + dy * dy || 1e-9, a = r0 + (r1 - r0) * i / n, b = r0 + (r1 - r0) * (i + 1) / n, m = Math.max(a, b);
        visit((x0 + x1) / 2, (y0 + y1) / 2, Math.abs(dx) / 2 + m, Math.abs(dy) / 2 + m, (q, u, v) => {
          u += dx / 2; v += dy / 2; const t = Math.min(1, Math.max(0, (u * dx + v * dy) / l)), r = a + (b - a) * t, d = ((u - t * dx) ** 2 + (v - t * dy) ** 2) / (r * r);
          if (d < 1) raise(q, base + r * flat * Math.sqrt(1 - d));
        });
      }
      return R;
    },
    /** A swelling leaf from (x, y) along angle a, `len` long and `wide` across, bending to one side, hollowed along its middle. */
    leaf(x, y, a, len, wide, { bend = 0, top = wide * 0.45, base = 0, vein = 0.45 } = {}) {
      const c = Math.cos(a), s = Math.sin(a), m = len * (1 + Math.abs(bend)) + wide;
      visit(x, y, m, m, (q, dx, dy) => {
        const u = (dx * c + dy * s) / len, v = (-dx * s + dy * c) / len - bend * u * u; if (u <= 0 || u >= 1) return;
        const k = wide / 2 / len * Math.sin(Math.PI * Math.pow(u, 0.72)) + 1e-6, e = v / k; if (e * e >= 1) return;
        const z = base + top * Math.sqrt(1 - e * e) * (0.55 + 0.6 * u * (1.35 - u)) * (1 - vein * Math.exp(-e * e * 14) * (1 - u));
        raise(q, z);
      });
      return R;
    },
    /** Anything else: f(x, y, height so far) gives the height. */
    each(f) { visit(w / 2, h / 2, w, h, (q, a, b) => { H[q] = f(a + w / 2, b + h / 2, H[q]); }); return R; },
    /** Height at a place, for the mesh. */
    at(x, y) { const i = Math.min(W - 1, Math.max(0, Math.round(px(x)))), j = Math.min(Hh - 1, Math.max(0, Math.round(py(y)))); return H[j * W + i]; },
    /** Paint it in stone: [deep shadow, tone, light]. `steep` strengthens the relief; `deep` darkens the sunk ground. */
    paint([dark, tone, pale], { steep = 1, hollow = 1, grain = 0.05, deep = 0.3 } = {}) { return (ctx) => {
      const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), A = rgb(dark), B = rgb(tone), C = rgb(pale);
      // what lies lower than its surroundings stays dark
      const near = blur(H, W, Hh, Math.max(1, Math.round(0.02 * res))), far = blur(H, W, Hh, Math.max(2, Math.round(0.07 * res)));
      const sheet = Object.assign(document.createElement('canvas'), { width: W, height: Hh }), g = sheet.getContext('2d'), im = g.createImageData(W, Hh), L = [-0.45, 0.62, 0.64];
      for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
        const q = j * W + i, gx = (H[j * W + Math.min(W - 1, i + 1)] - H[j * W + Math.max(0, i - 1)]) * res / 2 * steep, gy = (H[Math.min(Hh - 1, j + 1) * W + i] - H[Math.max(0, j - 1) * W + i]) * res / 2 * steep, n = 1 / Math.hypot(gx, gy, 1);
        const lit = Math.max(0, (-gx * L[0] - gy * L[1] + L[2]) * n), sunk = Math.min(1, hollow * (Math.max(0, near[q] - H[q]) * 34 + Math.max(0, far[q] - H[q]) * 15)), speck = ((Math.sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1) * grain;
        const v = Math.min(1, Math.max(0, lit * 0.98 - 0.1)) * (1 - 0.85 * sunk) * (1 - 0.9 * D[q]) * (1 - deep * Math.max(0, 1 - H[q] / 0.02)) + speck, k = 4 * ((Hh - 1 - j) * W + i);
        for (let c = 0; c < 3; c++) im.data[k + c] = v < 0.52 ? A[c] + (B[c] - A[c]) * Math.max(0, v) / 0.52 : B[c] + (C[c] - B[c]) * (v - 0.52) / 0.48;
        im.data[k + 3] = 255;
      }
      g.putImageData(im, 0, 0);
      ctx.drawImage(sheet, -pad * w / nx, -pad * h / ny, W * w / nx, Hh * h / ny);
    }; },
  };
  return R;
}
function blur(src, W, H, r) {
  const pass = (a, n, m, at) => { const o = new Float32Array(a.length); for (let j = 0; j < m; j++) { let s = 0, c = 0; for (let i = 0; i <= Math.min(r, n - 1); i++) { s += a[at(i, j)]; c++; } for (let i = 0; i < n; i++) { o[at(i, j)] = s / c; if (i + r + 1 < n) { s += a[at(i + r + 1, j)]; c++; } if (i - r >= 0) { s -= a[at(i - r, j)]; c--; } } } return o; };
  return pass(pass(src, W, H, (i, j) => j * W + i), H, W, (i, j) => i * W + j);
}

const spiral = (x, y, r, a0, turns, tight = 0.66, n = 26) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, a = a0 + turns * TAU * t, e = r * (1 - tight * t); return [x + e * Math.cos(a), y + e * Math.sin(a)]; });

/** A big curling stem wound in to a closed bud, leaves with drilled eyes breaking from its back. */
export function volute(R, x, y, r, turn = 1, a0 = 0, { leaves = 7, turns = 1.15 } = {}) {
  const e = r * 0.72, S = spiral(x, y, e, a0, turn * turns);
  for (let i = 0; i < leaves; i++) { const a = a0 + turn * (0.15 + i * 0.86 * TAU / leaves), bx = x + e * 0.96 * Math.cos(a), by = y + e * 0.96 * Math.sin(a); R.leaf(bx, by, a + turn * 0.55, r * 0.5, r * 0.44, { bend: turn * 0.5, top: r * 0.18 }); if (i) R.eye(bx + r * 0.1 * Math.cos(a - turn), by + r * 0.1 * Math.sin(a - turn), r * 0.05); }
  R.tube(S, r * 0.16, r * 0.09, { flat: 1.15 });
  R.ball(x, y, r * 0.27, r * 0.27); for (let i = 0; i < 3; i++) { const a = a0 + i * TAU / 3; R.eye(x + r * 0.33 * Math.cos(a), y + r * 0.33 * Math.sin(a), r * 0.07); }
}
/** One curled leaf: a fat stalk rolling over into its head, with rounded lobes down the back and a drilled eye in each notch. */
export function curledLeaf(R, x, y, r, turn = 1, a0 = 0) {
  const P = (t, d = 1) => { const a = a0 + turn * (0.2 + 4.1 * t), e = r * (0.66 - 0.34 * t) * d; return [x + e * Math.cos(a), y + e * Math.sin(a), a]; };
  for (const [t, l, w] of [[0.02, 0.74, 0.62], [0.22, 0.84, 0.74], [0.44, 0.82, 0.74], [0.68, 0.72, 0.64]]) { const [u, v, a] = P(t, 0.8); R.leaf(u, v, a + turn * 0.35, r * l, r * w, { bend: turn * 0.35, top: r * 0.2, vein: 0.35 }); }
  R.tube(Array.from({ length: 15 }, (_, i) => P(i / 14).slice(0, 2)), r * 0.12, r * 0.2, { flat: 1.15 });
  const [u, v] = P(1); R.ball(u, v, r * 0.27, r * 0.36);
  for (const t of [0.15, 0.39, 0.63]) R.eye(...P(t, 1.32).slice(0, 2), r * 0.08); R.eye(x - r * 0.02 * Math.cos(a0), y - r * 0.02 * Math.sin(a0), r * 0.13);
}
/** A closed flower: round petals pressed about a bud, an eye in each fork. */
export function flower(R, x, y, r, a0 = 0, n = 5) {
  for (let i = 0; i < n; i++) { const a = a0 + i * TAU / n; R.leaf(x + r * 0.12 * Math.cos(a), y + r * 0.12 * Math.sin(a), a, r * 0.95, r * 0.95, { top: r * 0.26, vein: 0.5 }); }
  R.ball(x, y, r * 0.27, r * 0.42); for (let i = 0; i < n; i++) { const a = a0 + (i + 0.5) * TAU / n; R.eye(x + r * 0.5 * Math.cos(a), y + r * 0.5 * Math.sin(a), r * 0.09); }
}
/** Fill a field with curling leafwork, large forms first. `room(x, y)` is the distance left to the nearest edge. */
export function foliage(R, room, sizes, { seed = 7, wrapX = 0, wrapY = 0, placed = [], x0 = 0, x1 = R.w, y0 = 0, y1 = R.h, tight = 0.8 } = {}) {
  const rnd = seeded(seed), near = (d, p) => (p ? Math.min(Math.abs(d), p - Math.abs(d)) : Math.abs(d));
  for (const [r, tries] of sizes) for (let i = 0; i < tries; i++) {
    const x = x0 + rnd() * (x1 - x0), y = y0 + rnd() * (y1 - y0), a = rnd() * TAU, pick = rnd();
    if (room(x, y) < r * 0.9 || placed.some((p) => Math.hypot(near(x - p[0], wrapX), near(y - p[1], wrapY)) < (r + p[2]) * tight)) continue;
    placed.push([x, y, r]);
    const turn = pick > 0.5 ? 1 : -1;
    if (r > 0.25) volute(R, x, y, r, turn, a); else if (r > 0.1 && pick * 7 % 1 > 0.86) flower(R, x, y, r, a); else if (r > 0.1) curledLeaf(R, x, y, r, turn, a); else if (r > 0.055) curledLeaf(R, x, y, r * 1.1, turn, a); else { R.leaf(x - r * Math.cos(a), y - r * Math.sin(a), a, r * 2.3, r * 1.5, { bend: turn * 0.4, top: r * 0.7 }); R.eye(x + r * Math.cos(a + 1.4), y + r * Math.sin(a + 1.4), r * 0.32); }
  }
  return placed;
}

/** A low close leafage over the whole field, so no bare ground shows between the large forms carved over it. */
export function undergrowth(R, room, seed = 3, { r = 0.1, height = 0.55, wrapX = 0, wrapY = 0, n = 6000 } = {}) {
  foliage(R, room, [[r, n], [r * 0.7, n], [r * 0.5, n], [r * 0.34, n]], { seed, wrapX, wrapY, tight: 0.7 });
  return R.each((x, y, v) => v * height);
}

/**
 * Lay a relief on a surface. `P(x, y, z)` turns the relief's metres and a height into a point; `uv` is its
 * place on the sheet; `step` the mesh. Ranges beyond the relief's own size repeat it. `keep(x, y)` may leave cells out;
 * `flip` is for a surface that runs the other way round.
 */
export function lay(kit, R, uv, P, { x0 = 0, x1 = R.w, y0 = 0, y1 = R.h, step = 0.07, stepY = step, lift = 1, flip = false, keep = null } = {}) {
  if (!uv) return;
  const cuts = (a, b, p, s) => { const o = [a]; for (let k = Math.floor(a / p); k * p < b - 1e-6; k++) { const n = Math.max(1, Math.round(p / s)); for (let i = 1; i <= n; i++) { const v = k * p + i * p / n; if (v > a + 1e-4 && v < b - 1e-4) o.push(v); } } o.push(b); return o; };
  const X = cuts(x0, x1, R.w, step), Y = cuts(y0, y1, R.h, stepY);
  for (let j = 0; j < Y.length - 1; j++) for (let i = 0; i < X.length - 1; i++) {
    const a = X[i], b = X[i + 1], c = Y[j], d = Y[j + 1]; if (keep && !keep((a + b) / 2, (c + d) / 2)) continue;
    const kx = Math.floor((a + b) / 2 / R.w) * R.w, ky = Math.floor((c + d) / 2 / R.h) * R.h;
    const z = (x, y) => lift * R.at(((x % R.w) + R.w) % R.w, ((y % R.h) + R.h) % R.h), t = (x, y) => [uv[0] + (uv[2] - uv[0]) * (x - kx) / R.w, uv[1] + (uv[3] - uv[1]) * (y - ky) / R.h];
    const q = [[a, c], [b, c], [b, d], [a, d]]; if (flip) q.reverse();
    kit.figured(q.map(([x, y]) => P(x, y, z(x, y))), q.map(([x, y]) => t(x, y)));
  }
}
