// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The new Criminal Court Building, north-west corner of Dearborn Avenue and Michigan Street
 * (Hubbard Street today). Otto H. Matz, 1892-93; standing in 2026.
 *
 * Origin: the south-east corner, at the sidewalk; u east, v north, so the front on Michigan
 * Street runs west from 0 to -62.5 along v = 0. The plan (205 by 75 feet) is the National Register
 * nomination's and the insurance map's. Every height and every window is read back through the
 * camera solved on the architect's perspective in The Inland Architect, March 1893; a photograph of
 * the standing building, solved on its own, gives the same heights within 2 %. The rear, which no
 * picture shows, and the west side on the alley are reconstructions.
 */
import { mat, M, FAMILY as F, outline } from '../city-kit-1893.js';

const rock = (c) => mat(c, F.rock);
// buff Bedford limestone above, a bluer stone for the basement and first floor (the account of 1893)
const BUFF = { bed: rock('#7f765f'), one: rock('#b9ae95'), set: ['#b6ab92', '#bfb49b', '#aea389', '#c5baa2', '#b2a68c', '#bbb198'].map(rock) };
const BLUE = { bed: rock('#73726b'), one: rock('#a5a49c'), set: ['#a3a29a', '#acaba3', '#9a9991', '#b2b1a8', '#9f9d95', '#a8a79e'].map(rock) };
const WEDGE = ['#c2b79e', '#b9ae95', '#c8bea6', '#bdb299'].map((c) => mat(c, F.carved));
const CUT = mat('#c4baa2', F.carved), CUT_DARK = mat('#a79d86', F.carved), BLUE_CUT = mat('#b1b0a7', F.carved), TERRA = mat('#bfae8f', F.carved);
const SASH = mat('#5a4a39', F.signpaint), DOOR = mat('#4b3323', F.signpaint), BRICK = M.commonBrick, TAR = M.gravel, LEAD = mat('#6b6a66', F.iron);

const W0 = -62.5, N1 = 22.9, PAV = { l: -37.1, r: -26.6, n: -0.9, mid: -31.85, back: 13 };
const TOP = 41.35, PTOP = 46.1;
const Y = { base: 2.5, string1: 7.7, band1: 8.6, sill3: 14.9, sill4: 21.1, impost: 23.6, string4: 27.0, floor5: 27.45, sill6: 33.35, spring6: 36.3, dentil: 39.2, cornice: 39.95 };

export const PARTS = [
  { ring: [[W0, 0], [0, 0], [0, N1], [W0, N1]], top: 41 },
  { ring: [[PAV.l, PAV.n], [PAV.r, PAV.n], [PAV.r, 0], [PAV.l, 0]], top: 46 },
];

const rand = (k) => { const v = Math.sin(k * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

export function draw(kit) {
  const { light } = kit;
  /** Even courses of rock-faced blocks between the openings. */
  function stones(W, { s0, s1, y0, y1, set, ops = [], seed = 1, course = 0.41 }) {
    if (light) return;                                                           // the phone's wall keeps the shader's broken face
    const g = 0.019, outs = ops.map((o) => outline({ ...o, steps: 8 })), rows = Math.max(1, Math.round((y1 - y0) / course)), d = (y1 - y0) / rows;
    for (let c = 0; c < rows; c++) {
      const a = y0 + c * d + g, b = y0 + (c + 1) * d - g, cut = [];
      for (const pts of outs) {
        let p = Infinity, q = -Infinity; const take = (s) => { p = Math.min(p, s); q = Math.max(q, s); };
        pts.forEach((A, i) => { const B = pts[(i + 1) % pts.length]; if (A[1] >= a && A[1] <= b) take(A[0]); for (const v of [a, b]) if ((A[1] - v) * (B[1] - v) < 0) take(A[0] + (B[0] - A[0]) * (v - A[1]) / (B[1] - A[1])); });
        if (q > p) cut.push([p - g, q + g]);
      }
      cut.sort((p, q) => p[0] - q[0]); cut.push([s1, s1]);
      let from = s0;
      for (const [p, q] of cut) {
        for (let s = from, k = 0; s < p - 0.04; k++) {
          const v = rand(seed * 31 + c * 17.3 + k * 5.1 + from); let w = 0.75 + 0.95 * v; if (p - s - w < 0.4) w = p - s;
          W.rect(s + g, Math.min(p, s + w) - g, a, b, 0.02 + 0.022 * rand(v * 91), set[Math.floor(rand(v * 57 + c) * 5.99)]);
          s += w;
        }
        from = Math.max(from, q);
      }
    }
  }
  /** Wedge-shaped stones round a round head, or fanned over a low one. */
  function arch(W, s, spring, r, w, n, { z = 0.06, set = WEDGE } = {}) {
    if (light) n = Math.min(n, 5);
    for (let i = 0; i < n; i++) {
      const a = Math.PI * (i + 0.03) / n, b = Math.PI * (i + 0.97) / n, m = set[i % set.length], q = (R, t) => [s + R * Math.cos(t), spring + R * Math.sin(t), z], o = r + w * (0.94 + 0.12 * rand(i + s)), c = (a + b) / 2;
      W.poly([q(r, a), q(o, a), q(o, c), q(o, b), q(r, b), q(r, c)], m);
    }
  }
  const fan = (W, o, n = 7, h = 0.85) => {                                       // the splayed stones over a flat or cambered head
    if (light) return;
    const top = o.y + o.h, camber = o.head === 'seg' ? o.rise : 0, x = (k) => o.s + (k / n - 0.5) * o.w, up = (k) => top - camber * (2 * k / n - 1) ** 2;
    for (let k = 0; k < n; k++) { const e = (j) => x(j) + (j / n - 0.5) * 0.5; W.poly([[x(k) + 0.012, up(k), 0.055], [x(k + 1) - 0.012, up(k + 1), 0.055], [e(k + 1) - 0.012, top + h * (k % 2 ? 0.86 : 1), 0.055], [e(k) + 0.012, top + h * (k % 2 ? 0.86 : 1), 0.055]], o.set[(k * 2 + 1) % 6]); }
  };
  const string = (W, s0, s1, y, h, out, m = CUT, caps = true) => W.moulding(s0, s1, [[y, 0], [y + h * 0.12, out * 0.7], [y + h * 0.5, out], [y + h * 0.85, out], [y + h, 0]], m, { caps });
  const dentils = (W, s0, s1, y0, y1, out, pitch, m = CUT) => kit.fine(() => { const n = Math.round((s1 - s0) / pitch), p = (s1 - s0) / n; for (let i = 0; i < n; i++) W.box(s0 + (i + 0.22) * p, s0 + (i + 0.72) * p, y0, y1, 0, out, m, { back: false }); });

  // carving too fine to model
  const leafy = (base, dark, hi) => kit.figure(1.2, 0.75, (g, w, h) => {
    g.fillStyle = base; g.fillRect(-0.1, -0.1, w + 0.2, h + 0.2); g.lineCap = 'round';
    for (const [c, k, o] of [[dark, 0.075, 0.018], [hi, 0.045, 0]]) { g.strokeStyle = c; g.lineWidth = k; for (const [x, f] of [[0.3, 1], [0.9, -1]]) { g.beginPath(); g.arc(x + o, h * 0.5 + o, 0.2, f > 0 ? 0.5 : -2.6, f > 0 ? 5.4 : 2.2); g.stroke(); g.beginPath(); g.arc(x + o, h * 0.5 + o, 0.07, 0, 7); g.stroke(); g.beginPath(); g.moveTo(x - 0.28 + o, h - 0.06 + o); g.quadraticCurveTo(x + o, h * 0.25 * (2 - f) + o, x + 0.28 + o, 0.07 + o); g.stroke(); } }
  });
  const band = leafy('#aaa9a0', '#77766f', '#c1c0b7'), buffBand = leafy('#bdb299', '#857b66', '#d2c8b1');
  const relief = kit.figure(2.1, 2.4, (g, w, h) => {                             // the figure in a spandrel: a seated woman among leaves
    g.fillStyle = '#a5a49b'; g.fillRect(-0.1, -0.1, w + 0.2, h + 0.2); g.lineCap = 'round'; g.lineJoin = 'round';
    for (const [c, o, k] of [['#6f6e67', 0.03, 0.06], ['#c0bfb5', 0, 0]]) { g.strokeStyle = c; g.fillStyle = c; g.lineWidth = 0.12 + k; g.beginPath(); g.ellipse(0.62 + o, 0.5 + o, 0.15 + k / 2, 0.19 + k / 2, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(0.42 + o, 0.78 + o); g.quadraticCurveTo(0.3 + o, 1.4 + o, 0.34 + o, 2.2 + o); g.lineTo(0.95 + o, 1.75 + o); g.quadraticCurveTo(1.0 + o, 1.2 + o, 0.84 + o, 0.78 + o); g.closePath(); g.fill(); g.beginPath(); g.moveTo(0.8 + o, 0.9 + o); g.quadraticCurveTo(1.2 + o, 1.0 + o, 1.5 + o, 0.55 + o); g.stroke(); }
    g.strokeStyle = '#87867e'; g.lineWidth = 0.03; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(0.46 + i * 0.08, 0.95); g.quadraticCurveTo(0.42 + i * 0.07, 1.5, 0.42 + i * 0.09, 2.0 - i * 0.06); g.stroke(); }
    for (let i = 0; i < 7; i++) { g.strokeStyle = i % 2 ? '#b9b8ae' : '#7b7a72'; g.lineWidth = 0.05; g.beginPath(); g.arc(1.25 + 0.16 * (i % 4), 0.3 + 0.2 * Math.floor(i / 2), 0.14, 0, 5); g.stroke(); }
  });

  /** Windows by floor. `low`: [centre, width] of the lower openings, `wide` the ones with a mullion; `high`: the upper pairs. */
  const glass = (wide, transom) => ({ frame: SASH, lights: wide ? [1, 1] : [1], transom });
  function floors(W, { s0, s1, low, seed, ends = true, lowTop = Y.string4 }) {
    const col = (rows, f) => rows.map(f), J = { jamb: CUT, reveal: 0.42 }, JB = { jamb: BLUE_CUT, reveal: 0.42 };
    const A = [
      ...col(low, ([s, w]) => ({ s, w, y: 0.5, h: 1.85, set: BLUE.set, sash: { frame: SASH, panes: '1/1' }, ...JB })),
      ...col(low, ([s, w]) => ({ s, w, y: 4.0, h: 3.0, head: 'seg', rise: 0.16, set: BLUE.set, sash: { frame: SASH }, ...JB }))];
    const B = [
      ...col(low, ([s, w]) => ({ s, w, y: 9.0, h: 3.75, head: 'seg', rise: w > 1.8 ? 0.34 : 0.2, set: BUFF.set, sash: glass(w > 1.8, 0.82), ...J })),
      ...col(low, ([s, w]) => ({ s, w, y: Y.sill3, h: 4.2, set: BUFF.set, sash: glass(w > 1.8, 1.25), ...J })),
      ...col(low, ([s, w]) => ({ s, w, y: Y.sill4, h: 3.98, head: 'round', sash: glass(w > 1.8, 0.02), ...J }))];
    W.skin({ s0, s1, y0: 0, y1: 8 }, light ? BLUE.one : BLUE.bed, A);
    W.skin({ s0, s1, y0: 8, y1: lowTop }, light ? BUFF.one : BUFF.bed, B);
    const over = (o, by = 0.42) => (o.head === 'round' ? { ...o, w: o.w + 2 * by, h: o.h + by } : o);
    stones(W, { s0, s1, y0: 0.02, y1: Y.base, set: BLUE.set, ops: A, seed }); stones(W, { s0, s1, y0: Y.base + 0.12, y1: Y.string1, set: BLUE.set, ops: A, seed: seed + 1 });
    stones(W, { s0, s1, y0: Y.band1, y1: lowTop, set: BUFF.set, ops: B.map((o) => over(o)), seed: seed + 2 });
    for (const o of [...A.slice(low.length), ...B.slice(0, 2 * low.length)]) fan(W, o, o.w > 1.8 ? 9 : 7, o.y === Y.sill3 ? 0.5 : 0.8);
    for (const o of B.slice(2 * low.length)) {
      const r = o.w / 2, sp = o.y + o.h - r; arch(W, o.s, sp, r, 0.72, o.w > 1.8 ? 13 : 9);
      for (const d of [-1, 1]) stones(W, { s0: d < 0 ? o.s - r - 0.42 : o.s + r, s1: d < 0 ? o.s - r : o.s + r + 0.42, y0: o.y, y1: sp, set: BUFF.set, seed: o.s + d });
    }
    for (const [s, w] of low) { W.box(s - w / 2, s + w / 2, 3.72, 4.0, -0.3, 0.06, BLUE_CUT); }
    string(W, s0, s1, Y.base, 0.13, 0.05, BLUE_CUT, false);
    // the sill under each group runs as one course
    const groups = low.reduce((g, [s, w]) => { const l = g.at(-1); if (l && s - w / 2 - l[1] < 2.0) l[1] = s + w / 2; else g.push([s - w / 2, s + w / 2]); return g; }, []);
    for (const [a, b] of groups) for (const y of [Y.sill3, Y.sill4]) W.box(a - 0.25, b + 0.25, y - 0.3, y, -0.02, 0.22, CUT);
    // the impost moulding of the arches, stopped at each opening
    let a = s0; for (const [s, w] of [...low, [s1 + 1, 2]]) { W.box(a, Math.min(s1, s - w / 2), Y.impost - 0.1, Y.impost + 0.1, 0, 0.18, CUT); a = s + w / 2; }
    // the carved band over the first floor
    string(W, s0, s1, Y.string1, 0.3, 0.2, BLUE_CUT, ends); W.rect(s0, s1, Y.string1 + 0.28, Y.band1 - 0.18, 0.05, BLUE_CUT); W.figure(s0, s1, Y.string1 + 0.3, Y.band1 - 0.2, 0.06, band, 0.9); string(W, s0, s1, Y.band1 - 0.2, 0.3, 0.26, BLUE_CUT, ends);
  }
  /** Fifth and sixth floors: flat lights with a stone bar, then arches in pairs on a pier between. */
  function upper(W, { s0, s1, high, seed, y5 = Y.floor5, top = Y.dentil, rows = ['flat', 'round'], base = 0 }) {
    const ops = [], J = { jamb: CUT, reveal: 0.42 }, rounds = [];
    for (const [s, w] of high) {
      ops.push({ s, w, y: y5 + 0.3, h: 2.6, set: BUFF.set, sash: { frame: SASH }, ...J }, { s, w, y: y5 + 3.18, h: 1.02, set: BUFF.set, sash: { frame: SASH, panes: '1' }, ...J });
      if (rows[1] === 'round') rounds.push({ s, w, y: Y.sill6 + 0.05, h: Y.spring6 - Y.sill6 - 0.05 + w / 2, head: 'round', sash: { frame: SASH, transom: 0.02 }, ...J });
      else { ops.push({ s, w, y: 33.7, h: 3.1, sash: { frame: SASH, transom: 0.8 }, ...J }); rounds.push({ s, w, y: 38.75, h: 2.1 + w / 2, head: 'round', sash: { frame: SASH, transom: 0.02 }, ...J }); }
    }
    const all = [...ops, ...rounds];
    W.skin({ s0, s1, y0: y5, y1: top }, light ? BUFF.one : BUFF.bed, all);
    stones(W, { s0, s1, y0: y5, y1: top, set: BUFF.set, ops: all.map((o) => (o.head === 'round' ? { ...o, w: o.w + 0.9, h: o.h + 0.45 } : o)), seed });
    for (const [i, o] of rounds.entries()) {
      const r = o.w / 2, sp = o.y + o.h - r; arch(W, o.s, sp, r, 0.45, 9);
      W.hood({ ...o, w: o.w + 0.9, h: o.h + 0.45 }, { m: CUT, w: 0.1, out: 0.13 });
      const next = rounds[i + 1], gap = next ? next.s - next.w / 2 - o.s - r : 9;
      if (gap < 1.0) { const c = o.s + r + gap / 2; W.box(c - gap / 2, c + gap / 2, o.y, sp, -0.3, 0.03, CUT); W.column(c, o.y + 0.02, sp - 0.12, Math.min(0.2, gap * 0.34), CUT, { z: 0.02, trim: TERRA, cap: 0.42, segs: 10 }); W.box(c - gap / 2 - 0.06, c + gap / 2 + 0.06, sp - 0.14, sp + 0.06, -0.3, 0.2, CUT); }
      else for (const d of next ? [1] : []) W.box(o.s + r, next.s - next.w / 2, sp - 0.1, sp + 0.08, 0, 0.12, CUT);
    }
    if (rounds.length) { const f = rounds[0], l = rounds.at(-1); W.box(s0, f.s - f.w / 2, f.y + f.h - f.w / 2 - 0.1, f.y + f.h - f.w / 2 + 0.08, 0, 0.12, CUT); W.box(l.s + l.w / 2, s1, l.y + l.h - l.w / 2 - 0.1, l.y + l.h - l.w / 2 + 0.08, 0, 0.12, CUT); }
    for (const o of ops.filter((o) => o.h > 2 && o.h < 3)) W.box(o.s - o.w / 2, o.s + o.w / 2, o.y + o.h, o.y + o.h + 0.28, -0.35, 0.03, CUT);
    // sills: one for each pair
    const sill = (rowsOf) => { let a = null, b = null; const put = () => { if (a !== null) W.box(a - 0.25, b + 0.25, rowsOf[0].y - 0.26, rowsOf[0].y, -0.02, 0.18, CUT); }; for (const o of rowsOf) { if (b !== null && o.s - o.w / 2 - b < 1.0) b = o.s + o.w / 2; else { put(); a = o.s - o.w / 2; b = o.s + o.w / 2; } } put(); };
    sill(rounds); if (rows[1] !== 'round') sill(ops.filter((o) => o.y === 33.7));
  }
  /** Dentils, cornice and the plain parapet. */
  const crown = (W, s0, s1, { y = Y.dentil, top = TOP, caps = true } = {}) => {
    dentils(W, s0, s1, y + 0.1, y + 0.68, 0.34, 0.52); W.rect(s0, s1, y, y + 0.75, 0.02, CUT_DARK);
    W.moulding(s0, s1, [[y + 0.68, 0.3], [y + 0.78, 0.48], [y + 0.95, 0.55], [y + 1.02, 0.3], [y + 1.08, 0.08]], CUT, { caps });
    W.rect(s0, s1, y + 1.05, top - 0.2, 0.05, light ? BUFF.one : CUT); stones(W, { s0, s1, y0: y + 1.08, y1: top - 0.22, set: BUFF.set, seed: s0 + 5, course: 0.45 });
    W.box(s0, s1, top - 0.2, top, -0.4, 0.16, CUT);
  };
  /** A round corner shaft: a carved corbel at the foot, rough rings up, a belt at each string, a cap and a finial. */
  function tourelle(e, n, y0, y1, r, { finial = 3.1, corbel = 1.7, segs = light ? 8 : 14, belts = [] } = {}) {
    kit.lathe(e, n, [[0.06, y0 - corbel - 0.55], [0.13, y0 - corbel - 0.42], [0.1, y0 - corbel - 0.3], [r * 0.55, y0 - corbel], [r * 0.9, y0 - corbel * 0.45], [r * 1.25, y0 - 0.25], [r * 1.45, y0 - 0.12], [r * 1.45, y0 + 0.28], [r * 1.05, y0 + 0.4]], CUT, segs);
    const n0 = light ? 1 : Math.round((y1 - y0 - 0.4) / 0.41), d = (y1 - y0 - 0.4) / n0;
    for (let i = 0; i < n0; i++) { const a = y0 + 0.4 + i * d; if (light) kit.lathe(e, n, [[r, a], [r, a + d]], BUFF.one, segs); else kit.lathe(e, n, [[r * 0.93, a], [r * 1.04, a + 0.07], [r * 1.06, a + d * 0.5], [r * 1.03, a + d - 0.06], [r * 0.93, a + d]], BUFF.set[(i * 5 + 2) % 6], segs); }
    for (const y of belts) kit.lathe(e, n, [[r * 1.02, y - 0.12], [r * 1.25, y - 0.06], [r * 1.25, y + 0.1], [r * 1.02, y + 0.16]], CUT, segs);
    kit.lathe(e, n, [[r, y1 - 0.05], [r * 1.35, y1 + 0.12], [r * 1.5, y1 + 0.3], [r * 1.5, y1 + 0.5], [r * 1.1, y1 + 0.62]], CUT, segs);
    if (finial) kit.lathe(e, n, [[r * 1.1, y1 + 0.6], [r * 0.92, y1 + 0.75], [r * 0.95, y1 + finial * 0.5], [r * 0.5, y1 + finial * 0.72], [r * 0.34, y1 + finial * 0.78], [r * 0.5, y1 + finial * 0.84], [r * 0.5, y1 + finial * 0.94], [0, y1 + finial]], CUT, segs);
  }

  // ---- the front on Michigan Street: a wing each side of the pavilion ----
  const S1 = kit.wall([[W0, 0], [PAV.l, 0]]), S2 = kit.wall([[PAV.r, 0], [0, 0]]);
  const west = [-59.0, -55.05, -51.05].map((u) => [u - W0, 1.95]).concat([-46.8, -44.55, -41.7, -39.5].map((u) => [u - W0, 1.5]));
  const east = [-12.1, -7.85, -3.5].map((u) => [u - PAV.r, 2.2]).concat([-23.9, -21.65, -18.8, -16.5].map((u) => [u - PAV.r, 1.55])).sort((a, b) => a[0] - b[0]);
  const highOf = (low) => low.flatMap(([s, w]) => (w > 1.8 ? [[s - 0.92, 1.2], [s + 0.92, 1.2]] : [[s, w]]));
  floors(S1, { s0: 0, s1: S1.length, low: west, seed: 3 }); floors(S2, { s0: 0, s1: S2.length, low: east, seed: 7 });
  for (const [W, low, seed] of [[S1, west, 11], [S2, east, 13]]) { string(W, 0, W.length, Y.string4, 0.5, 0.34, CUT); upper(W, { s0: 0, s1: W.length, high: highOf(low), seed }); crown(W, 0, W.length); }

  // ---- Dearborn Avenue, and the alley, which the nomination says follows the same pattern ----
  const side = [[3.55, 1.95], [8.55, 1.95], [12.95, 1.95], [17.75, 1.45], [19.85, 1.45]];
  for (const [W, rows, seed] of [[kit.wall([[0, 0], [0, N1]]), side, 21], [kit.wall([[W0, N1], [W0, 0]]), side.map(([s, w]) => [N1 - s, w]).reverse(), 27]]) {
    const L = W.length; floors(W, { s0: 0, s1: L, low: rows, seed }); string(W, 0, L, Y.string4, 0.5, 0.34, CUT);
    upper(W, { s0: 0, s1: L, high: highOf(rows), seed }); crown(W, 0, L);
    if (seed === 21) kit.fine(() => { W.box(0.5, 2.3, 2.7, 3.6, 0, 0.05, BLUE_CUT); W.sign({ text: '', lines: ['NORTH MARKET HALL, 1851.', 'CRIMINAL COURT BUILDING, 1872.', 'TAKEN DOWN AND REBUILT, 1892.'], s: 1.4, y: 3.15, w: 1.7, h: 0.8, z: 0.056, color: '#55544e' }); });
  }

  // ---- the pavilion over the entrance ----
  {
    const P = kit.wall([[PAV.l, 0], [PAV.l, PAV.n], [PAV.r, PAV.n], [PAV.r, 0]]), a = -PAV.n, b = P.length - a, at = (u) => a + u - PAV.l, c = at(PAV.mid);
    const low = [-2.42, 0, 2.42].map((d) => [c + d, 1.38]), high = [-2.97, -0.99, 0.99, 2.97].map((d) => [c + d, 1.36]);
    // the front of the lower floors; the entrance takes the place of the basement and first floor
    const B = [...low.map(([s, w]) => ({ s, w, y: 9.55, h: 3.25, head: 'seg', rise: 0.2, set: BUFF.set, jamb: CUT, reveal: 0.42, sash: glass(false, 0.82) })), ...low.map(([s, w]) => ({ s, w, y: 15.1, h: 4.05, set: BUFF.set, jamb: CUT, reveal: 0.42, sash: glass(false, 1.1) })), ...low.map(([s, w]) => ({ s, w, y: 21.2, h: 3.75, head: 'round', jamb: CUT, reveal: 0.42, sash: glass(false, 0.02) }))];
    P.skin({ s0: 0, s1: P.length, y0: 8, y1: 27.4 }, light ? BUFF.one : BUFF.bed, B);
    for (const [s0, s1, k] of [[0, a, 31], [b, P.length, 33]]) { P.skin({ s0, s1, y0: 0, y1: 8 }, light ? BLUE.one : BLUE.bed); stones(P, { s0, s1, y0: 0, y1: 7.9, set: BLUE.set, seed: k }); stones(P, { s0, s1, y0: 8.6, y1: 46, set: BUFF.set, seed: k + 60 }); P.box(s0, s1, 7.7, 8.6, 0, 0.1, BLUE_CUT); }
    stones(P, { s0: a, s1: b, y0: Y.band1 + 0.5, y1: 26.2, set: BUFF.set, ops: B.map((o) => (o.head === 'round' ? { ...o, w: o.w + 0.84, h: o.h + 0.42 } : o)), seed: 35 });
    for (const o of B.slice(0, 6)) fan(P, o, 7, o.y > 14 ? 0.5 : 0.8);
    for (const o of B.slice(6)) { const r = o.w / 2, sp = o.y + o.h - r; arch(P, o.s, sp, r, 0.72, 9); for (const d of [-1, 1]) stones(P, { s0: d < 0 ? o.s - r - 0.42 : o.s + r, s1: d < 0 ? o.s - r : o.s + r + 0.42, y0: o.y, y1: sp, set: BUFF.set, seed: o.s + d }); }
    for (const y of [15.1, 21.2]) P.box(low[0][0] - 0.95, low[2][0] + 0.95, y - 0.3, y, -0.02, 0.16, CUT);
    { let p = 0; for (const [s, w] of [...low, [P.length + 1, 2]]) { P.box(p, Math.min(P.length, s - w / 2), Y.impost - 0.1, Y.impost + 0.1, 0, 0.14, CUT); p = s + w / 2; } }
    // the balustrade of pierced rounds on its dentilled shelf
    P.rect(0, P.length, 26.2, 27.5, 0.02, CUT_DARK); dentils(P, a, b, 26.5, 27.25, 0.5, 0.62);
    P.moulding(0, P.length, [[27.2, 0.1], [27.3, 0.62], [27.46, 0.72], [27.5, 0.72]], CUT, { caps: false });
    { const y0 = 27.5, y1 = 28.5, z0 = 0.5, z1 = 0.66, n = light ? 8 : 15, p = (b - a + 1.2) / n;
      P.box(a - 0.6, b + 0.6, y1 - 0.16, y1, z0 - 0.05, z1 + 0.06, CUT); P.box(a - 0.6, b + 0.6, y0, y0 + 0.12, z0 - 0.03, z1 + 0.03, CUT);
      const holes = Array.from({ length: n }, (_, i) => Array.from({ length: light ? 6 : 12 }, (_, k) => { const t = 2 * Math.PI * k / (light ? 6 : 12); return [a - 0.6 + (i + 0.5) * p + 0.24 * Math.cos(t), (y0 + y1) / 2 + 0.24 * Math.sin(t)]; }));
      P.face([[a - 0.6, y0 + 0.1], [b + 0.6, y0 + 0.1], [b + 0.6, y1 - 0.14], [a - 0.6, y1 - 0.14]], z1, CUT, holes);
      holes.forEach((h) => P.poly(h.map(([s, y]) => [s, y, z0 - 0.02]), CUT_DARK)); P.rect(a - 0.6, b + 0.6, y0, y1, z0 - 0.03, CUT_DARK); }
    upper(P, { s0: 0, s1: P.length, high, seed: 37, y5: 27.46, top: 43.5, rows: ['flat', 'more'] });
    for (const s of [high[0][0], high[1][0], high[2][0]]) P.column(s + 0.99, 33.72, 36.8, 0.19, CUT, { z: 0.02, trim: TERRA, cap: 0.42, segs: light ? 6 : 10 });
    string(P, a, b, 36.85, 0.3, 0.08, CUT);
    dentils(P, a, b, 43.65, 44.25, 0.36, 0.55); P.rect(0, P.length, 43.5, 44.3, 0.02, CUT_DARK); P.moulding(0, P.length, [[44.2, 0.3], [44.3, 0.48], [44.45, 0.55], [44.52, 0.3], [44.58, 0.1]], CUT, { caps: false });
    // the parapet with its round openings, and the half round over it
    const round = (s, y, r, k = light ? 8 : 16) => Array.from({ length: k }, (_, i) => [s + r * Math.cos(2 * Math.PI * i / k), y + r * Math.sin(2 * Math.PI * i / k)]), eyes = [-3.6, -1.2, 1.2, 3.6].map((d) => round(c + d, 45.3, 0.36));
    P.rect(0, a, 44.5, PTOP, 0.05, CUT); P.rect(b, P.length, 44.5, PTOP, 0.05, CUT); P.face([[a, 44.5], [b, 44.5], [b, PTOP - 0.1], [a, PTOP - 0.1]], 0.08, CUT, eyes); eyes.forEach((h) => P.poly(h.map(([s, y]) => [s, y, -0.1]), M.dark));
    P.box(0, P.length, PTOP - 0.16, PTOP, -0.4, 0.2, CUT);
    for (const d of [-2.45, 2.45]) P.box(c + d - 0.12, c + d + 0.12, 44.5, PTOP, 0.05, 0.16, CUT);
    { const R = 2.45, up = 1.75, pts = Array.from({ length: (light ? 8 : 18) + 1 }, (_, i, k = light ? 8 : 18) => [c + R * Math.cos(Math.PI * i / k), PTOP + up * Math.sin(Math.PI * i / k)]);
      P.poly(pts.map(([s, y]) => [s, y, 0.02]), TERRA); P.poly([...pts].reverse().map(([s, y]) => [s, y, -0.4]), CUT_DARK);
      for (let i = 0; i < pts.length - 1; i++) { const [p, q] = [pts[i], pts[i + 1]], k = ([s, y]) => [c + (s - c) * 0.86, PTOP + (y - PTOP) * 0.84]; P.poly([[...p, 0.14], [...q, 0.14], [...k(q), 0.14], [...k(p), 0.14]], CUT); P.poly([[...q, 0.14], [...p, 0.14], [...p, -0.4], [...q, -0.4]], CUT); P.poly([[...k(p), 0.14], [...k(q), 0.14], [...k(q), 0.02], [...k(p), 0.02]], CUT_DARK); }
      P.figure(c - 1.7, c + 1.7, PTOP + 0.08, PTOP + 1.15, 0.03, buffBand, 1.13); }
    // its side walls, back to where its roof ends, standing clear of the wings' roofs
    for (const path of [[[PAV.r, 0], [PAV.r, PAV.back]], [[PAV.l, PAV.back], [PAV.l, 0]]]) { const Q = kit.wall(path); Q.rect(0, Q.length, TOP - 1, PTOP - 0.1, 0, light ? BUFF.one : BUFF.bed); stones(Q, { s0: 0, s1: Q.length, y0: TOP - 1, y1: PTOP - 0.16, set: BUFF.set, seed: 51 }); Q.box(0, Q.length, PTOP - 0.16, PTOP, -0.3, 0.1, CUT); }
    kit.wall([[PAV.r, PAV.back], [PAV.l, PAV.back]]).rect(0, PAV.r - PAV.l, TOP - 1, PTOP, 0, BRICK);
    kit.flat([[PAV.l, PAV.n], [PAV.r, PAV.n], [PAV.r, PAV.back], [PAV.l, PAV.back]], PTOP - 0.6, TAR);
    for (const e of [PAV.l, PAV.r]) tourelle(e, PAV.n, 27.7, PTOP + 0.05, 0.48, { finial: 2.1, belts: [33.3, 38.5, 44.3] });
    // the flag
    const fe = PAV.mid, fn = 1.2; kit.lathe(fe, fn, [[0.09, PTOP - 0.6], [0.05, 61]], M.paintWhite, 6); kit.lathe(fe, fn, [[0, 60.98], [0.12, 61.1], [0, 61.25]], M.iron, 6);
    const fl = kit.figure(3.0, 1.6, (g, w, h) => { for (let i = 0; i < 13; i++) { g.fillStyle = i % 2 ? '#e9e3d4' : '#9a2f2c'; g.fillRect(-0.1, h * i / 13, w + 0.2, h / 13 + 0.01); } g.fillStyle = '#2b3556'; g.fillRect(-0.1, -0.1, w * 0.4 + 0.1, h * 7 / 13 + 0.1); g.fillStyle = '#e9e3d4'; for (let r = 0; r < 6; r++) for (let k = 0; k < (r % 2 ? 7 : 8); k++) { g.beginPath(); g.arc(0.1 + k * 0.145 + (r % 2) * 0.07, 0.09 + r * 0.135, 0.03, 0, 7); g.fill(); } });
    if (fl) { const N = light ? 4 : 8, g0 = [1.15, 2.55], pt = (t, top) => [fe + 0.08 + 1.35 * t, fn + 0.28 * Math.sin(t * 6), 59.9 - 1.5 * t * t - 0.4 * t - (top ? 0 : g0[1])]; for (let i = 0; i < N; i++) { const t0 = i / N, t1 = (i + 1) / N, u = [0, 1].map((k) => fl[0] + (fl[2] - fl[0]) * [t0, t1][k]), q = [pt(t0, 0), pt(t1, 0), pt(t1, 1), pt(t0, 1)], uv = [[u[0], fl[1]], [u[1], fl[1]], [u[1], fl[3]], [u[0], fl[3]]]; kit.figured(q, uv); kit.figured([...q].reverse(), [...uv].reverse()); } }
  }

  // ---- the entrance: one great arch on clustered columns ----
  {
    const n = PAV.n - 0.75, E0 = -36.75, E1 = -26.95, W = kit.wall([[E0, 0], [E0, n], [E1, n], [E1, 0]]), a = -n, b = W.length - a, c = (a + b) / 2, SP = 3.35, r = 2.95, o = { s: c, w: 2 * r, y: 0.15, h: SP + r - 0.15, head: 'round', steps: light ? 10 : 24, jamb: BLUE_CUT, reveal: 2.0, sash: { type: 'none' } };
    W.skin({ s0: 0, s1: W.length, y0: 0, y1: 7.75 }, light ? BLUE.one : BLUE_CUT, [o]);
    stones(W, { s0: 0, s1: a, y0: 0, y1: 7.7, set: BLUE.set, seed: 41 }); stones(W, { s0: b, s1: W.length, y0: 0, y1: 7.7, set: BLUE.set, seed: 43 });
    // orders stepping in to the door, the outer ring of long stones
    arch(W, c, SP, r + 0.3, 0.85, 23, { z: 0.16, set: [BLUE_CUT, mat('#a9a89f', F.carved), mat('#b8b7ae', F.carved)] });
    for (const [q, z, w] of [[r - 0.02, 0.24, 0.34], [r - 0.16, -0.35, 0.2], [r - 0.3, -0.85, 0.2]]) for (let i = 0, k = light ? 8 : 20; i < k; i++) { const t = [i, i + 1].map((j) => Math.PI * j / k), p = (R, v, d) => [c + R * Math.cos(v), SP + R * Math.sin(v), d]; W.poly([p(q, t[0], z), p(q + w, t[0], z), p(q + w, t[1], z), p(q, t[1], z)], BLUE_CUT); W.poly([p(q, t[1], z), p(q, t[1], z - 0.5), p(q, t[0], z - 0.5), p(q, t[0], z)], CUT_DARK); }
    for (const d of [-1, 1]) {
      for (const [k, z] of [[r + 0.98, 0.3], [r + 0.52, 0.3], [r + 0.08, 0.1], [r - 0.14, -0.45]]) W.column(c + d * k, 0.25, SP - 0.16, 0.19, BLUE_CUT, { z, trim: CUT, cap: 0.55, segs: light ? 6 : 12 });
      W.box(c + d * (r + 0.5) - 0.9, c + d * (r + 0.5) + 0.9, 0, 0.25, -0.1, 0.62, BLUE_CUT); W.box(c + d * (r + 0.55) - 0.85, c + d * (r + 0.55) + 0.85, SP - 0.16, SP + 0.12, -0.5, 0.56, BLUE_CUT);
      kit.fine(() => { const s0 = d < 0 ? a + 0.2 : c + 2.45, s1 = d < 0 ? c - 2.45 : b - 0.2; if (d < 0) W.figure(s0, s1, 5.75, 7.55, 0.02, relief, s1 - s0); else if (relief) W.figure(s0, s1, 5.75, 7.55, 0.02, [relief[2], relief[1], relief[0], relief[3]], s1 - s0); });
      // the piers at the sides, each with a small carved finial over the entablature
      const s = d < 0 ? a + 0.3 : b - 0.3; W.box(s - 0.32, s + 0.32, 0, 7.75, 0, 0.3, BLUE_CUT); W.box(s - 0.42, s + 0.42, 7.75, 9.0, -0.35, 0.5, BLUE_CUT); const [fe, fn] = W.point(s, 0, 0.1); kit.lathe(fe, fn, [[0.34, 9.0], [0.36, 9.2], [0.22, 9.45], [0.28, 9.7], [0.12, 9.95], [0, 10.05]], BLUE_CUT, light ? 6 : 10);
    }
    W.moulding(0, W.length, [[7.6, 0.02], [7.7, 0.16], [7.85, 0.2], [7.9, 0.1]], BLUE_CUT, { caps: false }); W.rect(0, W.length, 7.85, 8.5, 0.1, BLUE_CUT); W.figure(a + 0.8, b - 0.8, 7.9, 8.45, 0.11, band, 0.9); W.moulding(0, W.length, [[8.45, 0.1], [8.55, 0.36], [8.75, 0.46], [8.82, 0.46], [8.95, 0.05]], BLUE_CUT, { caps: false });
    kit.flat([[E0, n - 0.4], [E1, n - 0.4], [E1, PAV.n], [E0, PAV.n]], 8.94, LEAD);
    // the doors, set deep, under a fan of glass
    const z = n + 2.0, D = kit.wall([[E0 + a, z], [E1 + 0, z]]), m = W.point(c, 0)[0] - (E0 + a), q = r;
    const pts = [[m - q, 0.15], [m + q, 0.15], ...Array.from({ length: 15 }, (_, i) => [m + q * Math.cos(Math.PI * i / 14), SP + q * Math.sin(Math.PI * i / 14)])];
    D.poly(pts.map(([s, y]) => [s, y, 0]), DOOR);
    for (const s of [-1.62, -0.55, 0.55, 1.62]) D.rect(m + s - 0.42, m + s + 0.42, 1.1, 2.75, 0.03, M.glass);
    D.box(m - q, m + q, SP - 0.25, SP + 0.05, 0, 0.14, DOOR);
    for (let i = 0; i < 6; i++) { const t0 = Math.PI * (i + 0.07) / 6, t1 = Math.PI * (i + 0.93) / 6, p = (R, t) => [m + R * Math.cos(t), SP + 0.1 + R * Math.sin(t), 0.03]; D.poly([p(0.75, t0), p(q - 0.25, t0), p(q - 0.25, (t0 + t1) / 2), p(q - 0.25, t1), p(0.75, t1)], M.glass); }
    kit.box(PAV.mid, n + 1.0, 2 * r, 2.0, 0, 0.16, BLUE_CUT);
  }

  // ---- corner shafts, rear, roof ----
  for (const [e, n] of [[0, 0], [0, N1], [W0, 0], [W0, N1]]) tourelle(e, n, 27.2, TOP + 0.1, 0.5, { finial: 3.2, belts: [Y.spring6, Y.cornice] });
  {
    const R = kit.wall([[0, N1], [W0, N1]]), ops = [];
    for (let i = 0; i < 16; i++) { const s = 2.6 + i * 3.82; if (i === 7 || i === 8) continue; for (const [y, h] of [[3.9, 2.9], [9.3, 3.2], [15.1, 3.6], [21.2, 3.4], [27.8, 3.6], [33.5, 3.6]]) ops.push({ s, w: 1.3, y, h, head: 'seg', rise: 0.16, sash: { frame: SASH }, hood: { m: BRICK, w: 0.22, out: 0.02 }, sill: { m: CUT, h: 0.16, out: 0.08 } }); }
    R.skin({ y0: 0, y1: TOP - 0.1 }, BRICK, ops); R.box(0, R.length, TOP - 0.2, TOP, -0.4, 0.1, CUT);
  }
  kit.flat([[W0, 0], [0, 0], [0, N1], [W0, N1]], TOP - 0.9, TAR);
  for (const [p, q] of [[[0, 0], [W0, 0]], [[0, N1], [0, 0]], [[W0, N1], [0, N1]], [[W0, 0], [W0, N1]]]) { const I = kit.wall([p, q].map(([e, n]) => [Math.max(W0 + 0.4, Math.min(-0.4, e)), Math.max(0.4, Math.min(N1 - 0.4, n))])); I.rect(0, I.length, TOP - 0.9, TOP, 0, BRICK); }
  for (const [e, n, w, d, h] of [[-15, 15, 1.1, 2.6, 2.6], [-48, 15, 1.1, 2.6, 2.6], [-8, 19.5, 2.2, 2.2, 5.5]]) { kit.box(e, n, w, d, TOP - 0.9, TOP + h - 0.9, BRICK); kit.box(e, n, w + 0.2, d + 0.2, TOP + h - 0.9, TOP + h - 0.65, CUT); }
}
