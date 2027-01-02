// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Church of the Epiphany (Episcopal), south-east corner of Ashland Boulevard and Adams Street.
 * Burling & Whitehouse, 1885, the tower finished by 1888; standing in 2026.
 *
 * Origin: the north-west corner of the tower's foot at the sidewalk; u east, v north. The front
 * faces Ashland (west). The plan is scaled off the measured first-floor plan in the National
 * Register nomination; every height is read back through the camera solved on the period engraving
 * of the church from the corner (17 plan points, mean 3 px), which puts the cross 23.4 m up, the
 * nomination's "eighty-foot bell tower". The east and south sides, which no picture shows, are
 * plain reconstructions from its text.
 */
import { mat, M, FAMILY as F, outline, offsetRing } from '../city-kit-1893.js';

const rock = (c) => mat(c, F.rock);
const BED = rock('#7c6457'), BED_LIGHT = rock('#977866');                       // the joints; on phones the whole face
const STONES = ['#997866', '#a2826f', '#8f7060', '#ab8a76', '#876a5d', '#957568', '#9d7c67', '#b49883'].map(rock);
const BANDS = ['#997867', '#9f7e6c', '#937363'].map(rock), WEDGE = ['#aa8975', '#a18270', '#b1927e', '#9b7b69', '#ad8e7a'].map((c) => mat(c, F.carved));
const RECESS = mat('#8b7163', F.rock), CUT = mat('#9f7e6c', F.carved), CUT_DARK = mat('#8b6e5f', F.carved), CAP = mat('#a78672', F.carved), SHAFT = mat('#997968', F.carved);
const SLATE = mat('#5c5e60', F.stone), COPPER = mat('#544a41', F.iron), STEP = mat('#a68a76', F.carved);
const DOOR = mat('#4a3022', F.signpaint), LOUVRE = mat('#5a4636', F.signpaint), VOID = M.dark, BRICK = mat('#8f6b53', F.brick), TAR = M.gravel, BELL = mat('#6b5a35', F.iron);

const T = { e: 4.5, n: -4.7 };                                                  // the tower's foot
const G = { e: 4.0, n0: -0.95, n1: -18.95, mid: -9.95, top: 17.0, eave: 5.9 };  // the west gable
const X = { n: -0.6, s: -19.3, e0: 11.8, e1: 30.1, mid: 20.95, top: 17.2, eave: 6.05 }; // the cross gables
const EAST = 39.7, SIDE = -1.35;
const P = { e: 3.7, n0: -21.5, n1: -29.1, mid: -25.3, top: 12.2, eave: 7.55, back: 21.6, rear: 37.9 }; // the parish house
const NAR = { e: 0.35, n: -17.1, eave: 5.85 };

/** Where the walk up to each door is: [west edge, east edge, north, south, top]. */
const STAIRS = [
  { id: 'church', e0: -1.75, e1: 0.5, n0: -6.9, n1: -12.7, top: 1.75, steps: 10 },
  { id: 'link', e0: 1.6, e1: 4.2, n0: -19.0, n1: -21.6, top: 1.75, steps: 10 },
  { id: 'tower-west', e0: -1.25, e1: 0.15, n0: -1.3, n1: -3.6, top: 1.0, steps: 6 },
];
export const DECKS = STAIRS.map(({ id, e0, e1, n0, n1, top }) => ({ id, ring: [[e0, n1], [e1, n1], [e1, n0], [e0, n0]], top, kind: 'steps', noFall: true,
  heightAt: (u) => Math.max(0.02, Math.min(top, top * (u - e0) / (e1 - 0.35 - e0))) }));
export const PARTS = [
  { ring: [[0, T.n], [T.e, T.n], [T.e, 0], [0, 0]], top: 17.3 },
  { ring: [[NAR.e, NAR.n], [G.e, NAR.n], [G.e, T.n], [NAR.e, T.n]], top: 7.5 },
  { ring: [[G.e, G.n1], [EAST, G.n1], [EAST, SIDE], [G.e, SIDE]], top: 12 },
  { ring: [[X.e0, SIDE], [X.e1, SIDE], [X.e1, X.n], [X.e0, X.n]], top: 12 },
  { ring: [[G.e, P.n0], [P.rear, P.n0], [P.rear, G.n1], [G.e, G.n1]], top: 6 },
  { ring: [[P.e, P.n1], [P.rear, P.n1], [P.rear, P.n0], [P.e, P.n0]], top: 9 },
];

const rand = (k) => { const v = Math.sin(k * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const grow = (o, by) => ({ ...o, w: o.w + 2 * by, h: o.h + by });

export function draw(kit) {
  const { light } = kit;
  const face = light ? BED_LIGHT : BED;
  const rounded = (ring, r) => ring.flatMap(([e, n], i) => {
    const a = ring[(i + ring.length - 1) % ring.length], b = ring[(i + 1) % ring.length], k = light ? 1 : 4;
    const u = [a, b].map((q) => { const l = Math.hypot(q[0] - e, q[1] - n); return [(q[0] - e) / l, (q[1] - n) / l]; }), c = [e + r * (u[0][0] + u[1][0]), n + r * (u[0][1] + u[1][1])];
    return Array.from({ length: k + 1 }, (_, j) => { const t = Math.PI / 2 * j / k; return [c[0] - r * (u[1][0] * Math.cos(t) + u[0][0] * Math.sin(t)), c[1] - r * (u[1][1] * Math.cos(t) + u[0][1] * Math.sin(t))]; });
  });
  /** s of the plan point nearest (e, n). */
  const along = (W, e, n) => {
    let best = [Infinity, 0];
    for (let i = 0; i < W.at.length - 1; i++) { const a = W.points[i], b = W.points[i + 1], l = W.at[i + 1] - W.at[i], t = Math.max(0, Math.min(l, ((e - a[0]) * (b[0] - a[0]) + (n - a[1]) * (b[1] - a[1])) / l)), d = Math.hypot(a[0] + (b[0] - a[0]) * t / l - e, a[1] + (b[1] - a[1]) * t / l - n); if (d < best[0] - 1e-9) best = [d, W.at[i] + t]; }
    return best[1];
  };

  /**
   * Broken-range ashlar: blocks of uneven length in courses of uneven height, each its own colour.
   * `lo`, `hi`: the wall's two edges at a height (a gable). Openings (with their arch rings) are left out.
   */
  function stones(W, { s0, s1, y0, y1, lo = () => s0, hi = () => s1, ops = [], z = 0.02, seed = 1, big = 1 }) {
    const outs = ops.map((o) => outline({ ...o, steps: 10 })), g = light ? 0.02 : 0.015;
    for (let y = y0, c = 0; y < y1 - 0.05; c++) {
      let h = (light ? 0.62 : 0.2 + 0.2 * rand(seed * 7 + c)) * big; if (y1 - y - h < 0.16) h = y1 - y;
      const a = y + g, b = y + h - g, l = Math.max(lo(a), lo(b)), r = Math.min(hi(a), hi(b));
      const cut = [];
      for (const pts of outs) {
        let p = Infinity, q = -Infinity; const take = (s) => { p = Math.min(p, s); q = Math.max(q, s); };
        pts.forEach((A, i) => { const B = pts[(i + 1) % pts.length]; if (A[1] >= a && A[1] <= b) take(A[0]); for (const v of [a, b]) if ((A[1] - v) * (B[1] - v) < 0) take(A[0] + (B[0] - A[0]) * (v - A[1]) / (B[1] - A[1])); });
        if (q > p) cut.push([p - g, q + g]);
      }
      cut.sort((p, q) => p[0] - q[0]); cut.push([r, r]);
      let from = l;
      for (const [p, q] of cut) {
        for (let s = from, k = 0; s < p - 0.03; k++) {
          const v = rand(seed * 31 + c * 17.3 + k * 5.1 + from); let w = (light ? 1.9 : 0.34 + 0.62 * v) * big; if (p - s - w < 0.25) w = p - s;
          if (w - 2 * g > 0.02) W.rect(s + g, Math.min(p, s + w) - g, a, b, z + (light ? 0 : 0.018 * rand(v * 91)), STONES[Math.floor(rand(v * 57 + c) * (STONES.length - (v > 0.5 ? 0.01 : 1.01)))]);
          s += w;
        }
        from = Math.max(from, q);
      }
      y += h;
    }
  }
  /** Wedge-shaped arch stones round a round head, each its own colour. */
  function arch(W, s, spring, r, w, n, { z = 0.05, legs = 0 } = {}) {
    if (light) n = Math.min(n, 7);
    for (let i = 0; i < n; i++) {
      const a = Math.PI * (i + 0.03) / n, b = Math.PI * (i + 0.97) / n, m = WEDGE[Math.floor(rand(s * 3 + i * 1.7) * 5)], q = (R, t) => [s + R * Math.cos(t), spring + R * Math.sin(t)], o = r + w * (0.94 + 0.12 * rand(i + s)), c = (a + b) / 2;
      W.poly([[...q(r, a), z], [...q(o, a), z], [...q(o, c), z], [...q(o, b), z], [...q(r, b), z], [...q(r, c), z]], m);
      if (!light) { W.poly([[...q(o, a), 0], [...q(o, b), 0], [...q(o, b), z], [...q(o, a), z]], m); W.poly([[...q(r, b), 0], [...q(r, a), 0], [...q(r, a), z], [...q(r, b), z]], m); }
    }
    if (legs) for (const d of [-1, 1]) W.box(s + d * (r + w / 2) - w / 2, s + d * (r + w / 2) + w / 2, spring - legs, spring, 0, z, BANDS[1]);
  }
  /** Small blocks standing out in alternate squares. */
  function checker(W, s0, s1, y0, y1, { lo = () => s0, hi = () => s1, w = 0.34, h = 0.235, z = 0.02, out = 0.075 } = {}) {
    const rows = Math.round((y1 - y0) / h), d = (y1 - y0) / rows;
    for (let r = 0; r < rows; r++) {
      const y = y0 + r * d, a = Math.max(lo(y), lo(y + d)), b = Math.min(hi(y), hi(y + d)), n = Math.floor((b - a) / w);
      if (n < 1 || light) { if (b > a) W.rect(a, b, y + 0.015, y + d - 0.015, z, BANDS[r % 2]); continue; }
      const k = (b - a) / n;
      for (let i = 0; i < n; i++) { const p = a + i * k; if ((i + r) % 2) W.box(p + 0.015, p + k - 0.015, y + 0.015, y + d - 0.015, 0, z + out, WEDGE[Math.floor(rand(i * 3.1 + r) * 5)]); else W.rect(p, p + k, y + 0.01, y + d - 0.01, z, RECESS); }
    }
  }
  /** The raised stones along a gable's slope, from (s0, y0) up or down to (s1, y1), and their return to the roof. */
  function coping(W, s0, y0, s1, y1, { h = 0.42, out = 0.1, back = -0.45, block = 0.62 } = {}) {
    const l = Math.hypot(s1 - s0, y1 - y0), n = light ? 1 : Math.max(1, Math.round(l / block));
    for (let i = 0; i < n; i++) {
      const q = (t) => [s0 + (s1 - s0) * t, y0 + (y1 - y0) * t], a = q(i / n + (light ? 0 : 0.012 / l)), b = q((i + 1) / n - (light ? 0 : 0.012 / l)), m = BANDS[i % 3], k = h * l / Math.abs(s1 - s0);
      const o = light ? out : out + 0.02 * (i % 2);
      W.poly([[a[0], a[1] - k, o], [b[0], b[1] - k, o], [b[0], b[1], o], [a[0], a[1], o]], m);
      W.poly([[a[0], a[1], o], [b[0], b[1], o], [b[0], b[1], back], [a[0], a[1], back]], m);
      W.poly([[b[0], b[1] - k, back], [a[0], a[1] - k, back], [a[0], a[1], back], [b[0], b[1], back]], m);
      W.poly([[a[0], a[1] - k, 0], [b[0], b[1] - k, 0], [b[0], b[1] - k, o], [a[0], a[1] - k, o]], m);
    }
    
  }
  /** The carved stone at a gable's foot: a block, its scotia and a disc of leaves. */
  function kneeler(W, s, y, w, h, out = 0.16) {
    W.box(s - w / 2, s + w / 2, y - h, y, -0.45, out, CAP); W.moulding(s - w / 2, s + w / 2, [[y - h - 0.3, 0], [y - h - 0.12, out * 0.5], [y - h, out]], CAP);
    kit.fine(() => W.figure(s - w / 2 + 0.03, s + w / 2 - 0.03, y - h + 0.03, y - 0.03, out + 0.012, scroll, w));
  }
  const cross = (e, n, y, h, m, { deg = 0, w = 0.16 } = {}) => kit.at(e, n, deg, () => {
    const a = h * 0.34, c = y + h * 0.66;
    kit.box(0, 0, w, w, y, y + h, m); kit.box(0, 0, w * 0.98, a * 2, c - w * 0.6, c + w * 0.6, m, { bottom: m });
    kit.fine(() => { for (const [q, r] of [[a, c], [-a, c]]) kit.box(0, q, w * 1.1, w * 0.9, r - w, r + w, m, { bottom: m }); kit.box(0, 0, w * 1.1, w * 2, y + h - w * 0.9, y + h, m, { bottom: m }); });
  });

  // carving and glass too fine to model
  const BR = '#a1826f', DK = '#745e51', HI = '#b49681';
  const scroll = kit.figure(0.8, 0.6, (g, w, h) => {
    g.fillStyle = BR; g.fillRect(-0.1, -0.1, w + 0.2, h + 0.2); g.lineCap = 'round';
    for (const [x, y, r] of [[0.2, 0.17, 0.13], [0.6, 0.17, 0.13], [0.2, 0.45, 0.13], [0.6, 0.45, 0.13]]) for (const [c, k, o] of [[DK, 0.07, 0.015], [HI, 0.04, 0]]) { g.strokeStyle = c; g.lineWidth = k; g.beginPath(); g.arc(x + o, y + o, r, 0.6, 5.6); g.stroke(); g.beginPath(); g.arc(x + o, y + o, r * 0.3, 0, 7); g.stroke(); }
  });
  const diaper = kit.figure(1.2, 0.5, (g, w, h) => {
    g.fillStyle = BR; g.fillRect(-0.1, -0.1, w + 0.2, h + 0.2);
    for (const [c, k, o] of [[DK, 0.07, 0.018], [HI, 0.04, 0]]) { g.strokeStyle = c; g.lineWidth = k; for (let i = -2; i < 7; i++) for (const d of [1, -1]) { g.beginPath(); g.moveTo(i * 0.3 + o, d > 0 ? o : h + o); g.lineTo(i * 0.3 + 0.3 + o, d > 0 ? h + o : o); g.stroke(); } }
  });
  const leads = (g, x0, x1, y0, y1, seed) => {
    for (let y = y0, r = 0; y < y1; y += 0.17, r++) for (let x = x0, k = 0; x < x1; x += 0.15, k++) { const v = rand(seed + r * 9.7 + k * 3.3); g.fillStyle = ['#2b3136', '#35302b', '#26313a', '#3b2b28', '#2e3a33', '#433a2a'][Math.floor(v * 6)]; g.fillRect(x + 0.006, y + 0.006, Math.min(0.139, x1 - x - 0.006), Math.min(0.159, y1 - y - 0.006)); }
  };
  const leaded = (w, h, paint) => kit.figure(w, h, (g, W, H) => { g.fillStyle = '#17181a'; g.fillRect(-0.1, -0.1, W + 0.2, H + 0.2); paint(g, W, H); }, { res: light ? 40 : 90 });
  const lancet = leaded(0.68, 1.9, (g, w, h) => leads(g, 0.05, w - 0.05, 0.05, h - 0.05, 3));
  const great = leaded(2.28, 2.75, (g, w, h) => {
    for (const [a, b] of [[0.05, 0.66], [0.78, 1.5], [1.62, 2.23]]) leads(g, a, b, 1.24, h - 0.04, a * 10);
    leads(g, 0.05, w - 0.05, 0.03, 1.08, 5);
    for (const [r, c] of [[0.52, '#1a1a1c'], [0.48, '#3a3429'], [0.4, '#1c1c1e'], [0.37, '#2b3a44'], [0.18, '#4a3b28']]) { g.fillStyle = c; g.beginPath(); g.arc(w / 2, 0.62, r, 0, 7); g.fill(); }
    g.strokeStyle = '#1a1a1c'; g.lineWidth = 0.03; for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(w / 2, 0.62); g.lineTo(w / 2 + 0.38 * Math.cos(i * Math.PI / 4), 0.62 + 0.38 * Math.sin(i * Math.PI / 4)); g.stroke(); }
  });
  const doors = kit.figure(2.25, 3.35, (g, w, h) => {
    g.fillStyle = '#2b1c14'; g.fillRect(-0.1, -0.1, w + 0.2, h + 0.2);
    leads(g, 0.08, w - 0.08, 0.05, 1.0, 9);
    g.fillStyle = '#5c3d2a'; g.fillRect(0, 1.02, w, 0.16);
    for (const x of [0.08, w / 2 + 0.015]) { const k = w / 2 - 0.095; g.fillStyle = '#5a3a28'; g.fillRect(x, 1.24, k, h); for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#4f3323' : '#573828'; g.fillRect(x + 0.03 + i * k / 6, 1.28, k / 6 - 0.03, h); } g.fillStyle = '#211a17'; for (const y of [1.5, 2.3, 3.0]) g.fillRect(x + (x < 1 ? 0 : 0.15), y, k - 0.15, 0.07); }
  }, { res: light ? 40 : 90 });

  // ---- one face of a wall: its skin, its stones, its openings' arch rings ----
  /** ops carry `ring` (arch stones' width), `fig` (what fills them) and `deep` (their reveal). */
  function dress(W, region, ops, opts = {}) {
    const all = ops.map((o) => ({ reveal: o.deep ?? 0.3, jamb: CUT, sash: { type: 'none' }, ...o }));
    W.skin(region, opts.m ?? face, all);
    if (!opts.plain) stones(W, { s0: region.s0, s1: region.s1, y0: region.y0, y1: region.y1, ...opts, ops: [...all.map((o) => (o.ring ? grow(o, o.ring * 0.96) : o)), ...(opts.skip ?? [])] });
    for (const o of all) {
      if (o.ring) { arch(W, o.s, o.y + o.h - o.w / 2, o.w / 2, o.ring, o.n ?? 13, { z: o.proud ?? 0.05 }); // the arch ring ends at the spring; the wall's own stones fill beside the jambs
        if (!light) stones(W, { s0: o.s - o.w / 2 - o.ring, s1: o.s - o.w / 2, y0: o.y, y1: o.y + o.h - o.w / 2, seed: o.s }); if (!light) stones(W, { s0: o.s + o.w / 2, s1: o.s + o.w / 2 + o.ring, y0: o.y, y1: o.y + o.h - o.w / 2, seed: o.s + 2 }); }
      if (o.fig) W.figure(o.s - o.w / 2, o.s + o.w / 2, o.y, o.y + o.h, 0.01 - (o.deep ?? 0.3), o.fig, o.w);
    }
  }
  /** The stone frame of a great arched window: a transom at the spring, two round mullions. */
  function tracery(W, s, w, y, spring, z = -0.18) {
    W.box(s - w / 2, s + w / 2, spring - 0.1, spring + 0.1, z - 0.12, z + 0.08, CUT);
    for (const d of [-w * 0.158, w * 0.158]) W.column(s + d, y, spring - 0.1, light ? 0.07 : 0.085, SHAFT, { z: z - 0.02, trim: CAP, segs: light ? 6 : 10 });
    W.box(s - w / 2 - 0.08, s + w / 2 + 0.08, y - 0.2, y, -0.3, 0.1, CUT);
  }
  /** Two squat columns under a carved block, between one arch and the next. */
  function pairOf(W, s, y0, y1, z = 0.1, gap = 0.3) {
    W.box(s - gap - 0.06, s + gap + 0.06, y0 - 0.1, y0, 0, z + 0.2, CUT);
    for (const d of [-gap / 2 - 0.03, gap / 2 + 0.03]) W.column(s + d, y0, y1, 0.115, SHAFT, { z, trim: CAP, cap: 0.3, segs: light ? 6 : 12 });
    W.box(s - gap - 0.04, s + gap + 0.04, y1, y1 + 0.16, 0, z + 0.18, CAP);
  }
  const steps = ({ e0, e1, n0, n1, top, steps: k }) => {
    for (let i = 0; i < k; i++) { const d = (e1 - 0.35 - e0) / k; kit.box((e0 + i * d + e1) / 2, (n0 + n1) / 2, e1 - e0 - i * d, n0 - n1, top * i / k, top * (i + 1) / k, STEP); }
    for (const n of [n0 + 0.17, n1 - 0.17]) kit.box((e0 - 0.2 + e1) / 2, n, e1 - e0 + 0.2, 0.34, 0, 0.42, CUT);
  };

  // ---- the tower ----
  const TR = [[0, 0], [0, T.n], [T.e, T.n], [T.e, 0]], foot = rounded(TR, 0.4), shaft = rounded(offsetRing(TR, -0.07), 0.4);
  /** The spreading foot of a wall between s0 and s1, left open at the doors. */
  const spread = (W, s0, s1, gaps = [], { top = 0.95, out = 0.24 } = {}) => {
    let a = s0; for (const [p, q] of [...gaps, [s1, s1]]) { if (p > a + 0.05) for (let i = 0, k = light ? 1 : 3; i < k; i++) W.moulding(a, p, [[top * i / k, out * (1 - i / k) + 0.03], [top * (i + 0.9) / k, out * (1 - (i + 0.7) / k) + 0.03], [top * (i + 1) / k, out * (1 - (i + 1) / k) + 0.03]], i % 2 ? BANDS[1] : BANDS[0], { caps: i === 0 }); a = Math.max(a, q); }
  };
  const course = (W, s0, s1, y, h, out, m = CUT, caps = true) => W.moulding(s0, s1, [[y, 0], [y + h * 0.15, out * 0.8], [y + h * 0.5, out], [y + h * 0.72, out], [y + h, 0]], m, { caps });
  {
    const W = kit.wall(foot, { closed: true }), L = W.length, w = along(W, 0, -2.42), no = along(W, 2.2, 0);
    const ops = [w, no].map((s) => ({ s, w: 1.9, y: 1.0, h: 3.42, head: 'round', ring: 0.62, n: 15, deep: 0.75, fig: doors }));
    dress(W, { s0: 0, s1: L, y0: 0, y1: 6 }, ops, { big: 1.25, seed: 2 });
    spread(W, 0, L, [[w - 0.95, w + 0.95], [no - 0.95, no + 0.95]].sort((a, b) => a[0] - b[0]));
    for (const s of [w, no]) { W.box(s - 1.02, s + 1.02, 3.36, 3.52, -0.7, -0.45, CUT); for (const d of [-0.52, 0.52]) W.column(s + d, 1.0, 3.36, 0.08, SHAFT, { z: -0.52, trim: CAP, segs: light ? 6 : 10 }); }
    course(W, 0, L, 5.9, 0.24, 0.12, CUT, false);
    checker(W, 0, L, 6.14, 7.2, { w: 0.42, h: 0.265 });
    W.skin({ s0: 0, s1: L, y0: 6, y1: 7.6 }, face);
    W.moulding(0, L, [[7.18, 0], [7.24, 0.14], [7.34, 0.2], [7.42, 0.2], [7.68, -0.07]], CUT, { caps: false });
  }
  {
    const W = kit.wall(shaft, { closed: true }), L = W.length, s = [along(W, 0, -2.45), along(W, 2.2, 0), along(W, T.e, -2.4), along(W, 2.2, T.n)];
    const ops = s.flatMap((c) => [...[-0.73, 0, 0.73].map((d) => ({ s: c + d, w: 0.48, y: 7.86, h: 1.42, head: 'round', ring: 0.24, n: 7, deep: 0.24, sash: { type: 'louvre', frame: LOUVRE } })), { s: c + 0.72, w: 0.26, y: 10.75, h: 1.1, deep: 0.3, sash: { type: 'board', frame: VOID } }]);
    dress(W, { s0: 0, s1: L, y0: 7.6, y1: 12.15 }, ops, { seed: 5 });
    W.skin({ s0: 0, s1: L, y0: 12.15, y1: 13.3 }, face);
    course(W, 0, L, 12.1, 0.14, 0.07, CUT, false); checker(W, 0, L, 12.24, 12.95, { w: 0.3, h: 0.24, out: 0.05 });
    kit.fine(() => { for (const [e, n] of TR) { const c = along(W, e, n); W.figure(c - 0.42, c + 0.42, 12.27, 12.93, 0.09, scroll, 0.84); } });
    W.moulding(0, L, [[12.93, 0], [12.98, 0.1], [13.1, 0.16], [13.2, 0.16], [13.36, 0]], CUT, { caps: false });
  }
  kit.flat(shaft, 13.3, TAR);
  // the open belfry: two arches to a face between clusters of banded shafts
  {
    const q = 0.1, R = offsetRing(TR, -q), B0 = 13.3, SP = 15.82, TOP = 17.12;
    R.forEach((a, i) => {
      const b = R[(i + 1) % 4], W = kit.wall([a, b]), L = W.length, c = L / 2, half = 0.5, off = 0.69;
      const holes = [-off, off].map((d) => ({ s: c + d, w: 2 * half, y: B0 + 0.2, h: SP + half - B0 - 0.2, head: 'round', reveal: 0.42, jamb: CUT, sash: { type: 'none' } }));
      W.skin({ s0: 0.55, s1: L - 0.55, y0: B0, y1: 16.42 }, CUT, holes, { z: -0.1 });
      const inner = kit.wall([b, a].map(([e, n]) => [T.e / 2 + (e - T.e / 2) * 0.76, T.n / 2 + (n - T.n / 2) * 0.76]));
      inner.skin({ y0: B0, y1: 17 }, CUT_DARK, [-off, off].map((d) => ({ s: inner.length / 2 - d, w: 2 * half, y: B0 + 0.2, h: SP + half - B0 - 0.2, head: 'round', reveal: 0.1, sash: { type: 'none' } })));
      for (const d of [-off, off]) arch(W, c + d, SP, half, 0.27, 9, { z: -0.07 });
      W.box(0.8, L - 0.8, 15.12, 15.34, -0.36, -0.04, CUT); W.box(0.7, L - 0.7, B0, B0 + 0.2, -0.3, 0.03, CUT);
      W.column(c, B0 + 0.2, 15.12, 0.13, SHAFT, { z: -0.2, trim: CAP, cap: 0.34, segs: light ? 6 : 12 }); W.box(c - 0.16, c + 0.16, 15.34, SP, -0.34, -0.05, CUT);
      for (const d of [-1.26, 1.26]) W.column(c + d, B0 + 0.2, 15.12, 0.09, SHAFT, { z: -0.12, trim: CAP, cap: 0.3, segs: light ? 6 : 10 });
      W.box(0.55, L - 0.55, 16.38, 16.48, -0.1, 0.02, CUT); W.rect(0.55, L - 0.55, 16.46, TOP, -0.05, CUT); W.figure(0.6, L - 0.6, 16.5, 16.96, -0.04, diaper, 1.2);
      kit.fine(() => { for (let k = 0, n = 15; k < n; k++) { const s = 0.6 + (L - 1.2) * (k + 0.5) / n; W.box(s - 0.06, s + 0.06, 16.98, 17.1, -0.05, 0.09, CAP); } });
    });
    TR.forEach(([e, n]) => {
      const x = e ? -1 : 1, y = n ? 1 : -1, at = (a, b) => [e + x * a, n + y * b];
      kit.box(...at(0.46, 0.46), 0.66, 0.66, B0, 16.3, CUT_DARK, { top: null });
      for (const [a, b] of light ? [[0.2, 0.2], [0.72, 0.2], [0.2, 0.72]] : [[0.19, 0.19], [0.45, 0.16], [0.71, 0.16], [0.16, 0.45], [0.16, 0.71]]) {
        const [p, r] = at(a, b), c = 0.115, bands = light ? [] : [14.05, 14.8, 15.5];
        kit.lathe(p, r, [[c * 1.5, B0], [c * 1.5, B0 + 0.1], [c, B0 + 0.2], ...bands.flatMap((v) => [[c, v - 0.09], [c * 1.45, v - 0.07], [c * 1.45, v + 0.07], [c, v + 0.09]]), [c, 16.15], [c * 1.4, 16.28]], SHAFT, light ? 5 : 9);
      }
      const ring = rounded([at(0, 0), at(0.86, 0), at(0.86, 0.86), at(0, 0.86)].sort((p, r) => Math.atan2(p[1] - at(0.43, 0.43)[1], p[0] - at(0.43, 0.43)[0]) - Math.atan2(r[1] - at(0.43, 0.43)[1], r[0] - at(0.43, 0.43)[0])), 0.16);
      kit.prism(ring, 16.28, 17.12, CAP, { bottom: CAP });
      kit.fine(() => { const W = kit.wall(ring, { closed: true }); W.figure(0, W.length, 16.4, 17.0, 0.02, scroll, 0.8); W.moulding(0, W.length, [[16.28, 0], [16.3, 0.05], [16.36, 0.05], [16.4, 0]], CUT, { caps: false }); });
    });
    kit.flat(TR, 17.05, CUT_DARK, { down: true });
    kit.lathe(T.e / 2, T.n / 2, [[0.62, 14.2], [0.56, 14.3], [0.4, 14.75], [0.33, 15.05], [0.12, 15.2], [0, 15.2]], BELL, light ? 8 : 18); kit.box(T.e / 2, T.n / 2, 0.2, 4, 15.2, 15.42, DOOR, { bottom: DOOR });
    // the roof: slate with a slight kick at the eaves, a copper cap and the cross
    const eave = rounded(offsetRing(TR, 0.42), 0.55), W = kit.wall(eave, { closed: true });
    kit.flat(eave, 17.12, CUT_DARK, { down: true }); W.moulding(0, W.length, [[17.12, 0], [17.2, 0.05], [17.34, 0.07], [17.38, 0]], COPPER, { caps: false });
    const mid = [T.e / 2, T.n / 2], ring = (k) => eave.map(([e, n]) => [mid[0] + (e - mid[0]) * k, mid[1] + (n - mid[1]) * k]);
    const R0 = [[1, 17.37], [0.86, 17.95], [0.07, 21.8]];
    for (let j = 0; j < 2; j++) { const a = ring(R0[j][0]), b = ring(R0[j + 1][0]); a.forEach((p, i) => { const k = (i + 1) % a.length; kit.quad([...p, R0[j][1]], [...a[k], R0[j][1]], [...b[k], R0[j + 1][1]], [...b[i], R0[j + 1][1]], SLATE); }); }
    kit.lathe(...mid, [[0.34, 21.55], [0.22, 21.9], [0.24, 21.98], [0.12, 22.1], [0.07, 22.3]], COPPER, light ? 6 : 10); cross(...mid, 22.2, 1.25, COPPER, { w: 0.1 });
  }

  // ---- a steep gable wall: three lights over seven, checkered head, coping ----
  function gableWall(W, c, g, { half, bottom = 0, extra = [], three = true, row = 7, pitch = 1.0, cut = 14.5, seed = 9, base = 8.36 }) {
    const sl = (g.top - g.eave) / half, lo = (y) => c - Math.min(half, (g.top - y) / sl), hi = (y) => c + Math.min(half, (g.top - y) / sl);
    const ops = [...extra];
    if (row) for (let i = 0; i < row; i++) ops.push({ s: c + (i - (row - 1) / 2) * pitch, w: 0.66, y: base, h: 1.42, head: 'round', ring: 0.3, n: 9, deep: 0.32, fig: lancet, proud: 0.045 });
    if (three) for (const d of [-1, 0, 1]) ops.push({ s: c + d * 1.0, w: 0.66, y: 10.95, h: d ? 1.85 : 2.65, head: 'round', ring: 0.3, n: 9, deep: 0.32, fig: lancet, proud: 0.045 });
    dress(W, { ring: [[c - half, bottom], [c + half, bottom], [c + half, g.eave], [c, g.top], [c - half, g.eave]], s0: c - half, s1: c + half, y0: bottom, y1: cut }, ops, { lo, hi, seed });
    if (cut < g.top) { checker(W, c - half, c + half, cut + 0.14, g.top - 0.5, { lo, hi }); W.box(lo(cut + 0.1), hi(cut + 0.1), cut, cut + 0.14, 0, 0.1, CUT); }
    coping(W, c - half - 0.1, g.eave + 0.15, c, g.top + 0.3); coping(W, c, g.top + 0.3, c + half + 0.1, g.eave + 0.15);
    kneeler(W, c - half + 0.12, g.eave + 0.12, 0.62, 0.55); kneeler(W, c + half - 0.12, g.eave + 0.12, 0.62, 0.55);
    return { lo, hi };
  }
  {
    const W = kit.wall([[G.e, 0], [G.e, G.n1]]), c = -G.mid;
    gableWall(W, c, G, { half: -G.n1 + G.mid, seed: 9 });
    W.box(c - 3.9, c + 5.2, 8.02, 8.2, 0, 0.1, CUT);
    kit.box(G.e + 0.1, G.mid, 0.5, 0.5, 17.1, 17.5, CAP); cross(G.e + 0.1, G.mid, 17.45, 1.05, CAP, { w: 0.2 });
  }
  // ---- the cross gables, north on Adams Street and south over the parish house ----
  {
    const c = X.e1 - X.mid, W = kit.wall([[X.e1, X.n], [X.e0, X.n]]), big = [-3.2, 0, 3.2].map((d) => ({ s: c + d, w: 2.05, y: 2.85, h: 3.1, head: 'round', ring: 0.5, n: 13, deep: 0.42, fig: great }));
    const low = [-4, -2.4, -0.8, 0.8, 2.4, 4].map((d) => ({ s: c + d, w: 0.62, y: 0.95, h: 1.15, deep: 0.5, sash: { type: 'plate', frame: DOOR } }));
    gableWall(W, c, X, { half: c, extra: [...big, ...low], seed: 21, cut: 14.6 });
    for (const o of big) tracery(W, o.s, o.w, o.y, o.y + o.h - o.w / 2, -0.28);
    course(W, 0.9, 2 * c - 0.9, 2.3, 0.3, 0.14); W.box(c - 3.9, c + 3.9, 8.02, 8.2, 0, 0.1, CUT);
    spread(W, 0.9, 2 * c - 0.9, low.map((o) => [o.s - o.w / 2, o.s + o.w / 2]), { top: 2.1, out: 0.34 });
    for (const e of [X.e0 + 0.1, X.e1 - 0.1]) {                                     // the round buttresses, stepped in under weathered courses
      const s = light ? 10 : 22, f = (r0, y0, r1, y1, m) => kit.lathe(e, X.n - 0.15, [[r0 * 0.9, y0], [r1 * 0.9, y1]], m, s);
      let y = 0; for (const [r, top, m] of [[1.28, 0.55, 0], [1.16, 1.1, 1], [1.05, 2.1, 2]]) { f(r, y, r - 0.02, top, BANDS[m]); f(r - 0.02, top, r - 0.11, top + 0.14, CUT); y = top + 0.12; }
      for (let i = 0; i < (light ? 1 : 6); i++) { const k = (4.85 - y) / (light ? 1 : 6); f(0.94, y + i * k + 0.012, 0.94, y + (i + 1) * k - 0.012, STONES[(i * 3 + 1) % 7]); } f(0.92, y, 0.92, 4.85, face);
      f(1.0, 4.85, 1.0, 5.05, CUT); f(1.0, 5.05, 0.82, 5.35, CUT); f(0.82, 5.35, 0.45, 6.1, CUT);
    }
    const S = kit.wall([[X.e0, X.s], [X.e1, X.s]]); gableWall(S, c, X, { half: c, bottom: 0, seed: 23, three: true, row: 7, cut: 14.6 });
    kit.box(X.mid, X.n - 0.15, 0.55, 0.5, 17.3, 17.6, CAP);
  }

  // ---- the narthex under its three gables ----
  {
    const e = NAR.e, W = kit.wall([[e, T.n + 0.05], [e, NAR.n], [G.e, NAR.n]]), at = (n) => T.n + 0.05 - n, c = [-6.35, -9.85, -13.42].map(at), SP = 3.88, v = [0, at(-8.1), at(-11.63), at(-15.2)];
    const ops = c.map((s, i) => (i === 1 ? { s, w: 2.25, y: 1.75, h: SP + 1.125 - 1.75, head: 'round', ring: 0.62, n: 17, deep: 0.62, fig: doors } : { s, w: 2.28, y: 2.38, h: SP + 1.14 - 2.38, head: 'round', ring: 0.62, n: 17, deep: 0.42, fig: great }));
    const end = at(NAR.n), side = { s: end + 1.85, w: 1.5, y: 2.5, h: 2.0, head: 'round', ring: 0.45, n: 11, deep: 0.35, fig: lancet };
    dress(W, { s0: 0, s1: W.length, y0: 0, y1: NAR.eave }, [...ops, side], { seed: 31, big: 1.1 });
    spread(W, 0, W.length, [[c[1] - 1.5, c[1] + 1.5]]); course(W, 0, c[0] - 1.15, 2.2, 0.2, 0.08); course(W, c[0] + 1.15, c[1] - 1.15, 2.2, 0.2, 0.08); course(W, c[1] + 1.15, c[2] - 1.15, 2.2, 0.2, 0.08); course(W, c[2] + 1.15, W.length, 2.2, 0.2, 0.08);
    for (const i of [0, 2]) tracery(W, c[i], 2.28, 2.38, SP); W.box(c[1] - 1.12, c[1] + 1.12, SP - 0.1, SP + 0.12, -0.6, -0.3, CUT);
    for (const s of [(c[0] + c[1]) / 2, (c[1] + c[2]) / 2]) pairOf(W, s, 2.42, SP - 0.16, 0.08);
    for (const s of [c[0] - 1.42, c[2] + 1.42]) { W.column(s, 2.42, SP - 0.16, 0.115, SHAFT, { z: 0.08, trim: CAP, cap: 0.3, segs: light ? 6 : 12 }); W.box(s - 0.2, s + 0.2, SP - 0.16, SP, 0, 0.26, CAP); }
    c.forEach((s, i) => {
      const a = Math.max(0, v[i]), b = v[i + 1], h = 1.72, top = NAR.eave + h, lo = (y) => a + (s - a) * (y - NAR.eave) / h, hi = (y) => b - (b - s) * (y - NAR.eave) / h;
      W.skin({ ring: [[a, NAR.eave], [b, NAR.eave], [s, top]] }, face); checker(W, a, b, 6.22, top - 0.28, { lo, hi, w: 0.28, h: 0.2, out: 0.05 }); stones(W, { s0: a, s1: b, y0: NAR.eave - 0.02, y1: 6.2, lo, hi, seed: 40 + i });
      coping(W, a, NAR.eave + 0.08, s, top + 0.2, { h: 0.2, out: 0.14, back: -0.25, block: 0.8 }); coping(W, s, top + 0.2, b, NAR.eave + 0.08, { h: 0.2, out: 0.14, back: -0.25, block: 0.8 });
      if (i === 1) { const [x, n] = W.point(s, 0, 0.02); cross(x + 0.1, n, top + 0.18, 0.72, CAP, { w: 0.14 }); }
      const [x, n] = W.point(s, 0), back = G.e, p0 = W.point(a, NAR.eave, -0.02), p1 = W.point(b, NAR.eave, -0.02);
      kit.quad(p0, [x + 0.02, n, top], [back, n, top], [back, p0[1], NAR.eave], SLATE); kit.quad([x + 0.02, n, top], p1, [back, p1[1], NAR.eave], [back, n, top], SLATE);
    });
    for (const s of v.slice(1)) kit.fine(() => W.box(s - 0.14, s + 0.14, NAR.eave - 0.12, NAR.eave + 0.16, 0, 0.24, CAP));
    W.cornice(v[3], W.length, NAR.eave + 0.1, { h: 0.26, out: 0.22, m: CUT });
    // the lean-to roof, hipped to the south
    const r = 8.0, E0 = NAR.eave + 0.04; kit.quad([e - 0.05, NAR.n - 0.1, E0], [e - 0.05, NAR.n + 1.5, E0 + 0.02], [G.e, NAR.n + 2.6, r], [G.e, NAR.n + 2.6, r], SLATE);
    kit.quad([e, NAR.n - 0.1, E0], [G.e, NAR.n - 0.1, E0], [G.e, NAR.n + 2.6, r], [e, NAR.n - 0.05, E0], SLATE); kit.quad([e + 0.3, T.n, E0], [G.e, T.n, r], [G.e, NAR.n + 2.6, r], [e + 0.3, NAR.n + 1.4, E0], SLATE);
  }

  // ---- the low north wall of the nave, and the chancel beyond the cross ----
  const trio = (W, s, y0 = 2.75, y1 = 4.95) => {
    for (const d of [-0.62, 0, 0.62]) W.figure(s + d - 0.27, s + d + 0.27, y0, y1, -0.24, lancet, 0.54);
    for (const d of [-0.31, 0.31]) W.column(s + d, y0, y1, 0.1, SHAFT, { z: -0.1, trim: CAP, cap: 0.28, segs: light ? 6 : 10 });
  };
  const trioHole = (s) => ({ s, w: 1.84, y: 2.75, h: 2.2, deep: 0.26 });
  const lowWall = (W, s0, s1, trios, butts, seed, { eaves = true } = {}) => {
    dress(W, { s0, s1, y0: 0, y1: G.eave - 0.3 }, trios.map(trioHole), { seed }); trios.forEach((s) => { trio(W, s); W.box(s - 1.05, s + 1.05, 4.95, 5.25, 0, 0.06, CUT); });
    course(W, s0, s1, 2.35, 0.24, 0.12); spread(W, s0, s1, [], { top: 1.1, out: 0.26 });
    for (const s of butts) { let y = 0; for (const [top, out] of [[0.9, 1.25], [2.5, 1.0], [4.5, 0.72]]) { W.box(s - 0.42, s + 0.42, y, top, 0, out, face); if (!light) { const Q = kit.wall([W.point(s - 0.42, 0, out), W.point(s + 0.42, 0, out)].map((p) => p.slice(0, 2))); stones(Q, { s0: 0, s1: 0.84, y0: y, y1: top, seed: s + y, z: 0.012 }); } W.moulding(s - 0.46, s + 0.46, [[top, out + 0.05], [top + 0.3, out - 0.25], [top + 0.3, 0]], CUT); y = top; } }
    if (eaves) { W.rect(s0, s1, G.eave - 0.3, G.eave, 0, CUT); kit.fine(() => { for (let s = s0 + 0.15; s < s1 - 0.1; s += 0.3) W.box(s - 0.07, s + 0.07, G.eave - 0.24, G.eave - 0.06, 0, 0.14, CAP); }); W.cornice(s0, s1, G.eave + 0.12, { h: 0.2, out: 0.3, m: COPPER }); }
  };
  { const W = kit.wall([[EAST, SIDE], [T.e, SIDE]]), s = (e) => EAST - e; lowWall(W, s(X.e0) + 0.05, s(T.e), [s(6.2), s(10.15)], [s(8.3)], 51); lowWall(W, 0, s(X.e1) - 0.05, [s(32.3)], [s(34.5), 0.5], 53); }
  { const W = kit.wall([[G.e, G.n1], [EAST, G.n1]]), s = (e) => e - G.e; lowWall(W, 0, s(X.e0), [s(6.9)], [], 55); lowWall(W, s(X.e1), s(EAST), [], [], 57); }
  { // the east end: sandstone at the north corner, common brick beyond it with one shallow arch
    const W = kit.wall([[EAST, G.n1], [EAST, SIDE]]), c = G.mid - G.n1, h = c, sl = (G.top - 0.3 - G.eave) / h, top = G.top - 0.3;
    W.skin({ ring: [[0, 0], [W.length, 0], [W.length, G.eave], [c, top], [0, G.eave]] }, BRICK, [{ s: c, w: 6.5, y: 2.2, h: 8, head: 'round', reveal: 0.3, sash: { type: 'board', frame: BRICK } }]);
    stones(W, { s0: W.length * 0.75, s1: W.length, y0: 0, y1: 8, seed: 60, hi: (y) => Math.min(W.length, c + (top - y) / sl) });
    coping(W, -0.1, G.eave + 0.15, c, top + 0.25, { block: 1.2 }); coping(W, c, top + 0.25, W.length + 0.1, G.eave + 0.15, { block: 1.2 });
  }

  // ---- the roofs: one long slope crossed by another at the same height, in slate ----
  const ridge = 16.55, EV = G.eave + 0.06;
  kit.gable([G.e + 0.3, G.n1 - 0.25], [EAST - 0.3, G.n1 - 0.25], [EAST - 0.3, SIDE + 0.3], [G.e + 0.3, SIDE + 0.3], EV, ridge, SLATE, { ends: null });
  kit.gable([X.e1, X.s + 0.3], [X.e1, X.n - 0.3], [X.e0, X.n - 0.3], [X.e0, X.s + 0.3], EV, ridge, SLATE, { ends: null });
  kit.fine(() => { kit.bar([G.e + 0.4, G.mid, ridge + 0.02], [EAST - 0.4, G.mid, ridge + 0.02], 0.09, COPPER, 6); kit.bar([X.mid, X.s + 0.4, ridge + 0.02], [X.mid, X.n - 0.4, ridge + 0.02], 0.09, COPPER, 6); });
  const slopeY = (n) => EV + (SIDE + 0.3 - n) * (ridge - EV) / (SIDE + 0.3 - G.mid);
  for (const side of [0, 1]) {
    const N = (n) => (side ? 2 * G.mid - n : n);
    for (const e of [6.4, 9.6]) {                                                    // triangular dormers over the nave
      const n0 = -3.6, y0 = slopeY(n0), y1 = y0 + 1.5, n1 = n0 - (y1 - y0) * (SIDE + 0.3 - G.mid) / (ridge - EV), w = 0.95, A = [e - w, N(n0), y0], B = [e + w, N(n0), y0], C = [e, N(n0), y1], D = [e, N(n1), y1];
      kit.quad(A, C, D, A, SLATE); kit.quad(B, D, C, B, SLATE); kit.tri(...(side ? [A, B, C] : [B, A, C]), DOOR);
      const z = side ? -0.02 : 0.02; kit.tri(...(side ? [[e - w * 0.68, N(n0) + z, y0 + 0.14], [e + w * 0.68, N(n0) + z, y0 + 0.14]] : [[e + w * 0.68, N(n0) + z, y0 + 0.14], [e - w * 0.68, N(n0) + z, y0 + 0.14]]), [e, N(n0) + z, y1 - 0.3], mat('#20262b', F.stone));
    }
    { // the sanctuary's shed dormer, six narrow arched lights
      const n0 = -3.2, y0 = slopeY(n0), W = side ? kit.wall([[32, N(n0)], [38, N(n0)]]) : kit.wall([[38, n0], [32, n0]]), h = 1.75, n1 = n0 - 4.2;
      W.skin({ y0, y1: y0 + h }, DOOR, Array.from({ length: 6 }, (_, i) => ({ s: 0.55 + i * 0.98, w: 0.6, y: y0 + 0.25, h: 1.3, head: 'round', reveal: 0.1, sash: { type: 'none' } }))); W.figure(0.1, 5.9, y0 + 0.2, y0 + h - 0.1, -0.09, lancet, 0.97);
      const q = [[31.8, N(n0 + 0.25), y0 + h], [38.2, N(n0 + 0.25), y0 + h], [38.2, N(n1), slopeY(n1)], [31.8, N(n1), slopeY(n1)]]; kit.quad(...(side ? q : [q[1], q[0], q[3], q[2]]), SLATE);
      for (const e of [32, 38]) kit.tri([e, N(n0), y0], [e, N(n0), y0 + h], [e, N(n1), slopeY(n1)], DOOR);
    }
  }

  // ---- the gabled link door between the church and the parish house ----
  {
    const W = kit.wall([[G.e - 0.02, G.n1 + 0.15], [G.e - 0.02, P.n0 - 0.1]]), L = W.length, c = 1.45, top = 7.55, ev = 6.15, a = 0.35, b = 2.55, lo = (y) => (y < ev ? 0 : a + (c - a) * (y - ev) / (top - ev)), hi = (y) => (y < ev ? L : b - (b - c) * (y - ev) / (top - ev));
    dress(W, { ring: [[0, 0], [L, 0], [L, ev], [b, ev], [c, top], [a, ev], [0, ev]], s0: 0, s1: L, y0: 0, y1: top - 0.4 }, [{ s: c, w: 1.5, y: 1.75, h: 3.08, head: 'round', ring: 0.5, n: 11, deep: 0.5, fig: doors }], { lo, hi, seed: 71 });
    coping(W, a - 0.05, ev + 0.08, c, top + 0.22, { h: 0.18, out: 0.13, back: -0.2, block: 0.7 }); coping(W, c, top + 0.22, b + 0.05, ev + 0.08, { h: 0.18, out: 0.13, back: -0.2, block: 0.7 }); W.box(0, L, ev - 0.02, ev + 0.14, -0.3, 0.06, CUT);
    for (const d of [-0.95, 0.95]) W.column(c + d, 2.3, 3.95, 0.1, SHAFT, { z: 0.08, trim: CAP, cap: 0.28, segs: light ? 6 : 10 });
    kit.flat([[G.e, P.n0], [P.rear, P.n0], [P.rear, G.n1], [G.e, G.n1]], ev, TAR); const pk = W.point(c, 0), s0 = W.point(a, 0), s1 = W.point(b, 0); kit.quad([s0[0], s0[1], ev], [pk[0], pk[1], top], [7, pk[1], top], [7, s0[1], ev], SLATE); kit.quad([pk[0], pk[1], top], [s1[0], s1[1], ev], [7, s1[1], ev], [7, pk[1], top], SLATE);
    kit.wall([[P.rear, P.n0], [P.rear, G.n1]]).skin({ y1: ev }, BRICK);
  }

  // ---- the parish house ----
  {
    const c = P.n0 - P.mid, half = c, W = kit.wall([[P.e, P.n0], [P.e, P.n1]]), SP = 4.0;
    const big = [-2.27, 0, 2.3].map((d) => ({ s: c + d, w: 1.44, y: 2.35, h: SP + 0.72 - 2.35, head: 'round', ring: 0.42, n: 11, deep: 0.36, fig: great })), five = [-1.88, -0.94, 0, 0.94, 1.88].map((d) => ({ s: c + d, w: 0.6, y: 6.75, h: 1.3, head: 'round', ring: 0.27, n: 9, deep: 0.28, fig: lancet })), one = { s: c, w: 0.62, y: 9.55, h: 1.25, head: 'round', ring: 0.34, n: 9, deep: 0.28, sash: { type: 'louvre', frame: LOUVRE } };
    gableWall(W, c, P, { half, extra: [...big, ...five, one], three: false, row: 0, cut: 20, seed: 81 });
    for (const o of big) tracery(W, o.s, o.w, o.y, SP, -0.24); for (const d of [-1.14, 1.16]) { W.column(c + d, 2.4, SP - 0.16, 0.12, SHAFT, { z: 0.06, trim: CAP, cap: 0.3, segs: light ? 6 : 12 }); W.box(c + d - 0.22, c + d + 0.22, SP - 0.16, SP, 0, 0.24, CAP); }
    for (const d of [-3.2, 3.24]) { W.column(c + d, 2.4, SP - 0.16, 0.11, SHAFT, { z: 0.06, trim: CAP, cap: 0.3, segs: light ? 6 : 10 }); W.box(c + d - 0.18, c + d + 0.18, SP - 0.16, SP, 0, 0.22, CAP); }
    spread(W, 0, 2 * half); course(W, 0, 2 * half, 2.1, 0.22, 0.1); W.box(c - 2.4, c + 2.4, 6.55, 6.75, 0, 0.08, CUT);
    kit.box(P.e + 0.1, P.mid, 0.46, 0.46, 12.3, 12.7, CAP); cross(P.e + 0.1, P.mid, 12.65, 0.85, CAP, { w: 0.15 });
    const N = kit.wall([[P.rear, P.n0], [P.e, P.n0]]), S = kit.wall([[P.e, P.n1], [P.rear, P.n1]]), f = P.back - P.e;
    N.skin({ y0: 6, y1: P.eave, s0: P.rear - P.back }, face); S.skin({ y1: P.eave, s1: f }, BRICK); N.skin({ y0: 6, y1: 7.2, s1: P.rear - P.back }, BRICK); S.skin({ y1: 7.2, s0: f }, BRICK);
    const E = kit.wall([[P.rear, P.n1], [P.rear, P.n0]]); E.skin({ y1: 7.2 }, BRICK, [1.6, 3.6].flatMap((s) => [1.4, 4.4].map((y) => ({ s, w: 1, y, h: 1.9, head: 'seg', sash: { frame: LOUVRE }, sill: { m: CUT } }))));
    kit.flat([[P.back, P.n1], [P.rear, P.n1], [P.rear, P.n0], [P.back, P.n0]], 7.05, TAR);
    kit.gable([P.e + 0.3, P.n1 - 0.05], [P.back, P.n1 - 0.05], [P.back, P.n0 + 0.3], [P.e + 0.3, P.n0 + 0.3], P.eave, P.top - 0.3, SLATE, { ends: null }); kit.tri([P.back, P.n1, P.eave], [P.back, P.n0, P.eave], [P.back, P.mid, P.top - 0.35], BRICK);
    // the gabled dormer on the slope toward the church
    const ng = -21.6, y0 = P.eave + 0.3, y1 = 8.95, y2 = 9.85, D = kit.wall([[8.75, ng], [7.15, ng]]); D.skin({ ring: [[0, y0 - 0.6], [1.6, y0 - 0.6], [1.6, y1], [0.8, y2], [0, y1]] }, DOOR, [{ s: 0.8, w: 0.95, y: y0 + 0.05, h: 0.9, reveal: 0.1, sash: { frame: LOUVRE, panes: '1' } }]);
    for (const e of [7.15, 8.75]) kit.quad([e, ng, y0 - 0.6], [e, ng - 1.5, y0 - 0.6], [e, ng - 1.5, y1], [e, ng, y1], DOOR); kit.quad([8.95, ng + 0.2, y1 - 0.15], [8.95, ng - 2.2, y1 - 0.15], [7.95, ng - 2.2, y2 + 0.06], [7.95, ng + 0.2, y2 + 0.06], SLATE); kit.quad([7.95, ng + 0.2, y2 + 0.06], [7.95, ng - 2.2, y2 + 0.06], [6.95, ng - 2.2, y1 - 0.15], [6.95, ng + 0.2, y1 - 0.15], SLATE);
  }
  STAIRS.forEach(steps);
}
