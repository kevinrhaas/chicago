// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * womans-temple-carving.js — the Woman's Temple's carving, form by form from the Inland Architect's
 * plate of the entrance (the spandrels, the arch's three bands and their cusped hem, the pedestal
 * panels, the corbels and the roundels) and from the street views (the eighth-floor frieze).
 */
import { relief, volute, curledLeaf, flower, foliage, undergrowth } from './carved-relief.js';

export const STONE = ['#4d443b', '#b0a79d', '#d9d1c6'], DIM = ['#463e36', '#a69d92', '#cfc6ba'], TERRA = ['#4f3a31', '#a6877a', '#c9a99b'];

/** The field between the arch, the roundel, the pilaster and the belt: x from the porch's centre line, y over `y0`. */
export function spandrel({ w, h, y0, gap, round: [rx, ry, rr] }) {
  const R = relief(w, h, 130), room = (x, y) => Math.min(gap(x, y + y0), Math.hypot(x - rx, y + y0 - ry) - rr, w - x, h - y, y + 0.02);
  undergrowth(R, room, 17, { r: 0.1, n: 9000 });
  const big = [[3.33, 8.68 - y0, 0.36], [5.28, 6.68 - y0, 0.35], [5.43, 5.24 - y0, 0.33]], placed = [];
  big.forEach(([x, y, r], i) => { volute(R, x, y, r, i % 2 ? 1 : -1, 1.2 + i * 2); placed.push([x, y, r]); });
  foliage(R, room, [[0.25, 400], [0.19, 2500], [0.145, 5000], [0.1, 8000], [0.06, 9000]], { seed: 41, placed });
  return R;
}
/** A winding stem with a leaf curled in each bend: the arch's two edge bands. Runs along x. */
export function vine(h = 0.36, w = 1.04) {
  const R = relief(w, h, 230, { wrapX: true }), c = h / 2, wave = (x) => c + h * 0.3 * Math.sin(2 * Math.PI * x / (w / 2));
  undergrowth(R, () => 9, 29, { r: 0.05, wrapX: w });
  for (let i = 0; i < 4; i++) { const x = (i + 0.5) * w / 4, up = i % 2 ? 1 : -1; curledLeaf(R, x, c + up * h * 0.2, h * 0.31, -up, up > 0 ? 0.6 : 3.6); for (const k of [-1, 1]) { R.leaf(x + k * w * 0.045, c - up * h * 0.33, k > 0 ? 0.5 * -up : Math.PI + 0.5 * up, h * 0.34, h * 0.2, { bend: k * up * 0.4, top: 0.016 }); R.eye(x + k * 0.05, c + up * h * 0.44, 0.011); } }
  R.tube(Array.from({ length: 53 }, (_, i) => [i * w / 52, wave(i * w / 52)]), 0.026, 0.026, { base: 0.025, flat: 1.1 });
  return R;
}
/** The broad band: curled leaves and buds in rows, each row mirrored about the middle. Runs along x, `h` across. */
export function mirrored(h = 0.96, w = 0.84) {
  const R = relief(w, h, 200, { wrapX: true }), c = h / 2;
  undergrowth(R, () => 9, 11, { r: 0.07, wrapX: w });
  for (let i = 0; i < 2; i++) for (const k of [-1, 1]) {
    const x = (i + 0.3) * w / 2, y = (d) => c + k * d;
    R.leaf(x - 0.05, y(0.01), k * 0.35, 0.3, 0.14, { bend: k * 0.5, top: 0.05 }); R.leaf(x + 0.02, y(0.2), k * 0.9, 0.26, 0.13, { bend: k * 0.5, top: 0.048 });
    curledLeaf(R, x + 0.02, y(0.15), 0.115, k, k * 2.4); curledLeaf(R, x + (i ? 0.13 : 0.15), y(0.33), i ? 0.105 : 0.12, -k, k * 0.8);
    R.ball(x + 0.17, y(0.06), 0.052, 0.06); R.ball(x - 0.05, y(0.31), 0.045, 0.055); R.eye(x + 0.115, y(0.1), 0.016, 0.03); R.eye(x - 0.1, y(0.07), 0.018, 0.03); R.eye(x + 0.05, y(0.27), 0.014, 0.03); R.eye(x - 0.05, y(0.38), 0.013, 0.02);
    for (let q = 0; q < 5; q++) { R.ball((i + (q + 0.5) / 5) * w / 2, y(c - 0.035), 0.028, 0.024); R.eye((i + (q + 1) / 5) * w / 2, y(c - 0.035), 0.013); }
  }
  return R;
}
/** Where the bands end on the pedestal: three cusped arches, narrow, broad and narrow, on four small drops. */
export function hem(w = 1.884, h = 0.6) {
  const R = relief(w, h, 210), X = [0.04, 0.265, 0.735, 0.96].map((t) => t * w), spring = 0.24, lines = [];
  for (let i = 0; i < 3; i++) {
    const a = X[i], b = X[i + 1], lobes = i === 1 ? 5 : 3, rise = i === 1 ? 0.18 : 0.12, P = (t) => [a + (b - a) * t, spring + rise * Math.sin(Math.PI * t) ** 0.8], pts = [];
    for (let j = 0; j < lobes; j++) for (let q = 0; q <= 8; q++) { const t = (j + q / 8) / lobes, [x, y] = P(t); pts.push([x, y + 0.03 * Math.sin(Math.PI * q / 8)]); }
    lines.push(pts);
  }
  const top = (x) => { for (const l of lines) for (let i = 0; i < l.length - 1; i++) if (x >= l[i][0] && x < l[i + 1][0]) return l[i][1] + (l[i + 1][1] - l[i][1]) * (x - l[i][0]) / (l[i + 1][0] - l[i][0]); return h; };
  // leaves fill the bands above the cusps; the stone below them is smooth and flush
  const above = (x, y) => (x < X[0] || x > X[3] ? -1 : Math.min(y - top(x) - 0.02, h - y + 0.03, ...X.map((t) => Math.abs(x - t) - 0.03)));
  undergrowth(R, above, 31, { r: 0.05 }); foliage(R, above, [[0.09, 1500], [0.06, 2500], [0.035, 2500]], { seed: 19 });
  for (const [x, r] of [[0.38, 0.055], [0.62, 0.055], [0.15, 0.045], [0.85, 0.045]]) { R.ball(x * w, h - 0.1, r, 0.05); R.eye(x * w + r, h - 0.1, 0.018); }
  R.each((x, y, v) => (y < top(x) || x < X[0] || x > X[3] ? Math.max(v, 0.03 * Math.min(1, x / 0.045, (w - x) / 0.045, y / 0.03)) : v));   // the edges run out into the stone
  for (const l of lines) R.tube(l, 0.02, 0.02, { base: 0.03, flat: 1.2 });
  for (const x of X) { R.tube([[x, spring], [x, h]], 0.024, 0.024, { base: 0.025 }); R.ball(x, spring + 0.005, 0.052, 0.035, 0.03); R.ball(x, spring - 0.065, 0.044, 0.035, 0.025); R.ball(x, spring - 0.125, 0.03, 0.03, 0.025); R.ball(x, spring - 0.165, 0.016, 0.02, 0.025); R.eye(x, spring - 0.03, 0.013, 0.012); }
  return R;
}
/** The pedestal's panel: scrolls over and under a plain tablet, with a beaded edge. */
export function panel(w = 1.38, h = 1.92) {
  const R = relief(w, h, 210), m = w / 2, x0 = 0.16, x1 = w - 0.16, y0 = 0.56, y1 = 1.28, placed = [], field = (x, y) => Math.min(x - 0.02, w - x - 0.02, y > 1 ? Math.min(y - y1 - 0.03, h - y - 0.02) : Math.min(y0 - 0.03 - y, y - 0.07));
  undergrowth(R, field, 37, { r: 0.055 });
  for (const k of [-1, 1]) { volute(R, m + k * 0.42, 1.6, 0.2, k, k > 0 ? 2 : 1.1, { leaves: 6 }); placed.push([m + k * 0.42, 1.6, 0.2]); volute(R, m + k * 0.47, 0.29, 0.19, -k, k > 0 ? 4 : 5.4, { leaves: 6 }); placed.push([m + k * 0.47, 0.29, 0.19]);
    for (const [x, y, a, l, b] of [[0.05, 1.42, 1.1, 0.34, 0.14], [0.14, 1.4, 0.3, 0.3, 0.12], [0.05, 0.14, 1.0, 0.32, 0.14], [0.12, 0.44, -0.3, 0.3, 0.12]]) { R.leaf(m + k * x, y, k > 0 ? a : Math.PI - a, l, b, { bend: k * 0.5, top: 0.03 }); R.eye(m + k * (x + 0.04), y + 0.07, 0.014); } }
  for (const y of [1.68, 0.3]) { flower(R, m, y, 0.11, 0.3, 6); placed.push([m, y, 0.11]); }
  foliage(R, field, [[0.085, 900], [0.07, 900], [0.045, 1800], [0.028, 2600]], { seed: 23, placed });
  for (let i = 0; i < 9; i++) { const y = y0 + 0.04 + i * (y1 - y0 - 0.06) / 8; for (const x of [0.07, w - 0.07]) { R.ball(x, y, 0.033, 0.03); R.eye(x + (x < m ? 0.045 : -0.045), y + 0.035, 0.012); } }
  for (let i = 0; i < 7; i++) { const x = (i + 0.5) * w / 7; R.leaf(x - 0.09, 0.05, 0.1, 0.18, 0.08, { top: 0.025, vein: 0 }); }
  R.each((x, y, v) => (x > x0 && x < x1 && y > y0 && y < y1 ? 0.035 : v));
  R.tube([[x0, y0], [x0, y1 - 0.05], [x0 + 0.05, y1], [x1 - 0.05, y1], [x1, y1 - 0.05], [x1, y0], [x0, y0]], 0.016, 0.016, { base: 0.03 });
  return R;
}
/** The leafy bracket under each pilaster: two rows of leaves rolling over, with eyes between. */
export function bracket(w = 0.8, h = 0.36) {
  const R = relief(w, h, 230, { wrapX: true });
  for (let i = 0; i < 5; i++) { const x = (i + 0.5) * w / 5; for (const k of [-1, 1]) R.leaf(x, 0.16, Math.PI / 2 + k * 0.5, 0.17, 0.08, { bend: k * 0.5, top: 0.03 }); R.ball(x, 0.3, 0.05, 0.05); R.eye(x + w / 10, 0.27, 0.02, 0.03); R.eye(x + 0.035, 0.24, 0.012); }
  for (let i = 0; i < 5; i++) { const x = i * w / 5; R.leaf(x, 0.0, Math.PI / 2, 0.16, 0.13, { top: 0.045 }); R.ball(x, 0.13, 0.034, 0.05); R.eye(x + w / 10, 0.1, 0.02, 0.03); }
  return R;
}
/** One rough stone, split across its bed. */
export function roughStone(w = 1.3, h = 1.3, r = 0.63) {
  const R = relief(w, h, 120), hash = (i, j) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); }, soft = (t) => t * t * (3 - 2 * t);
  const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = soft(x - i), v = soft(y - j); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
  return R.each((x, y) => { const d = Math.hypot(x - w / 2, y - h / 2) / r; return d >= 1 ? 0 : Math.min(1, (1 - d) * 7) * (0.02 + 0.035 * noise(x * 3, y * 6 + 2 * noise(x * 2, 5)) + 0.018 * noise(x * 8, y * 17) + 0.008 * noise(x * 26, y * 34)); });
}
/** The frieze over the eighth floor, seen only from the street: scrollwork that repeats all ways. */
export function frieze(w = 2.6, h = 1.8) {
  const R = relief(w, h, 125, { wrapX: true, wrapY: true });
  undergrowth(R, () => 9, 43, { r: 0.1, wrapX: w, wrapY: h });
  foliage(R, () => 9, [[0.3, 40], [0.21, 300], [0.14, 1200], [0.09, 2400], [0.055, 4000]], { seed: 5, wrapX: w, wrapY: h });
  return R;
}
