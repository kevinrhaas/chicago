// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The Woman's Temple, southwest corner of LaSalle and Monroe (Burnham & Root, 1891-92).
 *
 * Origin: the lot corner at the intersection, the building's northeast corner; u east, v north.
 * Plan: the architects' second and ninth floor plans of July 1891 (Art Institute 1998.421.1-9)
 * at 25.1 px a metre. Heights: solved from two photographs at once (Rand McNally 1893 from the
 * northeast, L. H. Nelson 1906 from the southeast), scaled by that plan. The proposed spire and
 * its angel, shown in the publishers' woodcut, were never built and stand in no photograph.
 */
import { arc, outline, mat, M as STOCK, FAMILY as F } from '../city-kit-1893.js';
import { lay } from './carved-relief.js';
import * as carving from './womans-temple-carving.js';

// Cut stone and terra cotta: a faint wander on every face. The kit's carved family lays coursed masonry on level
// faces, which read as boards under a lintel or the crown of an arch.
const CUT = F.signpaint;
const brick = mat('#a5887b', F.pressed), terra = mat('#a6877a', CUT), terraDeep = mat('#80665b', CUT), leafGround = mat('#8b7065', CUT), terraPale = mat('#bb9f93', CUT), quoin = mat('#957a6e', CUT);
const beds = mat('#7b736a', CUT), rocks = ['#a89f95', '#9c938a', '#aea59b', '#a2998f', '#978e85'].map((c) => mat(c, F.rock)), under = mat('#756b62', F.rock), graniteCut = mat('#b6ada3', CUT), graniteDark = mat('#756b64', CUT), granitePale = mat('#a0978d', CUT);
const slate = mat('#6f7579', F.stone), tile = mat('#9f7a6d', CUT), crest = mat('#827c71', CUT), lead = mat('#5d6062', F.iron);
const common = mat('#8d7568', F.brick), sash = mat('#33261f', F.signpaint), ironwork = mat('#3a3631', F.iron), soffit = mat('#7c665b', CUT), pane = mat('#3d4140', F.signpaint);

const GLASS = STOCK.glass;

// The storeys, metres over the LaSalle sidewalk.
const Y = { belt: 4.6, cope: 10.35, s1: 18.1, band: 37.8, eave: 42.45, roof: 44.55, deck: 58.1, ridge: 60.9 };
const FLOORS = [[18.28, 20.84], [22.05, 24.58], [25.88, 28.42], [29.67, 32.27], [33.48, 36.06]]; // fourth to eighth, turret sills and heads
const LOW = [[10.5, 12.9], [13.75, 16.87]];
const MID = -27.49;                       // the entrance's centre line
const R = 3.35, C = [[-2.55, -14.68], [-2.55, -2.77], [-26.06, -2.77]];   // turrets of the north wing
const deg = (a) => a * Math.PI / 180;

/** An opening's reveal, sash and glass; on phones the reveal and the glass alone. */
let phone = false;
function dress(w, o, m, z = 0) {
  if (!phone) { w.opening({ steps: 12, ...o }, m, z); return; }   // the same points as ringOf
  const ring = outline({ ...o, steps: 4 }), d = z - (o.reveal ?? 0.22), { type = 'sash', frame } = o.sash ?? {};
  ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; w.poly([[a[0], a[1], d], [b[0], b[1], d], [b[0], b[1], z], [a[0], a[1], z]], o.jamb ?? m); });
  if (type !== 'none') w.face(ring, d, type === 'board' ? frame : GLASS);
}

export function draw(kit) {
  const { M, light } = kit; phone = light;
  const seg = light ? 4 : 14;

  /* ------------------------------------------------------------------ the plan path */
  const thin = (p) => (light ? [p[0], ...p.filter((q, i) => i && i < p.length - 1 && q[1] === Math.max(...p.map((t) => t[1]))), p[p.length - 1]] : p);   // a moulding's silhouette
  const turret = (k, from, to) => arc(C[k][0], C[k][1], R, from, to, seg);
  const A1 = [-128.3, 43], A2 = [-43, 128.3], A3 = [52.9, 127.1];
  const half = [[-9.1, -18.8], [-7.4, -17.1], ...turret(0, ...A1), ...turret(1, ...A2), ...turret(2, ...A3), [-29.44, -0.1]];
  const flip = ([u, v]) => [u, 2 * MID - v];
  const path = [...half.map(flip).reverse(), ...half];
  const W = kit.wall(path), at = W.at, n = half.length, L = W.length / 2;
  const mark = (i) => at[n + i] - L;      // distance from the centre line of the i-th point of the half path
  const tBack = mark(0), tDiag = mark(1), a1 = mark(2), b1 = mark(2 + seg), a2 = mark(3 + seg), b2 = mark(3 + 2 * seg), a3 = mark(4 + 2 * seg), b3 = mark(4 + 3 * seg), tEnd = mark(5 + 3 * seg);
  const onTurret = (k, a) => [a1, a2, a3][k] + (a - [A1, A2, A3][k][0]) / ([A1, A2, A3][k][1] - [A1, A2, A3][k][0]) * ([b1, b2, b3][k] - [a1, a2, a3][k]);
  const both = (t, f) => { f(L + t, 1); f(L - t, -1); };
  const span = (t0, t1, f) => { f(L + t0, L + t1, 1); f(L - t1, L - t0, -1); };

  /* ------------------------------------------------------------------ stepped openings */
  // An opening's outline with rounded upper corners (the two-storey frames of the second and third floors).
  const ringOf = (o) => {
    if (o.head !== 'soft') return outline({ ...o, steps: light ? 6 : o.steps ?? 12 });
    const l = o.s - o.w / 2, r = o.s + o.w / 2, t = o.y + o.h, q = o.round ?? 0.5, out = [[l, o.y], [r, o.y]], k = light ? 2 : 4;
    for (let i = 0; i <= k; i++) { const a = Math.PI / 2 * i / k; out.push([r - q + q * Math.cos(a), t - q + q * Math.sin(a)]); }
    for (let i = 0; i <= k; i++) { const a = Math.PI / 2 * (1 + i / k); out.push([l + q + q * Math.cos(a), t - q + q * Math.sin(a)]); }
    return out;
  };
  const shrink = (o, d) => ({ ...o, w: o.w - 2 * d, h: o.h - d, round: o.round ? Math.max(0.05, o.round - d * 1.45) : undefined });
  /** Moulded orders stepping into the wall; returns the innermost opening and its depth. */
  function orders(w, o, count, dw, dz, m, z = 0) {
    let was = ringOf(o), depth = z, inner = o;
    for (let k = 1; k <= count; k++) {
      inner = shrink(o, dw * k); const now = ringOf(inner), c = was.length, deep = depth - dz;
      for (let i = 1; i < c; i++) {
        const a = was[i], b = was[(i + 1) % c], p = now[i], q = now[(i + 1) % c];
        w.poly([[a[0], a[1], deep], [b[0], b[1], deep], [b[0], b[1], depth], [a[0], a[1], depth]], m);
        w.poly([[a[0], a[1], deep], [p[0], p[1], deep], [q[0], q[1], deep], [b[0], b[1], deep]], m);
      }
      was = now; depth = deep;
    }
    return { inner, depth, ring: was };
  }
  const SASH = { frame: sash, lights: [1] };
  const sillOf = (m = terra) => ({ h: 0.2, out: 0.14, over: 0.12, m });
  /** One sash window in a brick wall with a chamfered edge; on a turret the sash is flat, across the chord. */
  const win = (w, o, extra = {}) => {
    if (light) { const up = o.head ? o.w * 0.35 : 0; if (up) w.face(outline({ ...o, steps: 4 }), 0.02, pane); w.rect(o.s - o.w / 2, o.s + o.w / 2, o.y, o.y + o.h - up, 0.03, M.glass); return; }   // on phones a pane on the wall's face
    const { inner, depth } = orders(w, { ...o }, 1, extra.edge ?? 0.1, extra.edge ?? 0.1, terra);
    if (!extra.round) dress(w, { ...inner, reveal: 0.24, sash: SASH }, terra, depth);
    else {
      dress(w, { ...inner, reveal: 0.4, sash: { type: 'none' } }, terra, depth);
      const p = w.point(inner.s - inner.w / 2, 0, depth - 0.27), q = w.point(inner.s + inner.w / 2, 0, depth - 0.27), D = kit.wall([p.slice(0, 2), q.slice(0, 2)]);
      dress(D, { ...inner, s: D.length / 2, w: D.length, reveal: 0, sash: SASH }, terra);
    }
    if (extra.sill) { const { h, out, over, m } = extra.sill; w.box(o.s - o.w / 2 - over, o.s + o.w / 2 + over, o.y - h, o.y, -0.3, out, m); }
  };
  const wallWith = (w, s0, s1, y0, y1, list, m = brick, cut = !light) => { w.face([[s0, y0], [s1, y0], [s1, y1], [s0, y1]], 0, m, (cut ? list : []).map(ringOf).map((r) => r.map(([s, y]) => [s, Math.max(y, y0 + 0.002)]))); };

  /** Three lights under a round head: real window panes as high as the arch lets them go, plain glass above. */
  function lunette(w, o, g, m = sash) {
    if (!light) { dress(w, { steps: 16, ...o, reveal: 0.02, sash: { frame: m, lights: [0.62, 0.74, 0.62], bar: 0.13 } }, terra, g + 0.06); return; }
    const r = o.w / 2, sp = o.y + o.h - r, x = r * 0.36, top = (d) => sp + Math.sqrt(Math.max(0, r * r - d * d));
    w.face(outline({ ...o, steps: light ? 6 : 14 }), g, pane);
    w.rect(o.s - x + 0.07, o.s + x - 0.07, o.y + 0.05, top(x) - 0.06, g + 0.01, M.glass);
    for (const k of [-1, 1]) {
      const a = o.s + k * (x + 0.07), b = o.s + k * r * 0.86;
      w.rect(Math.min(a, b), Math.max(a, b), o.y + 0.05, top(r * 0.86) - 0.03, g + 0.01, M.glass);
      w.box(o.s + k * x - 0.07, o.s + k * x + 0.07, o.y, top(x), g, g + 0.1, m);
    }
  }

  /* ------------------------------------------------------------------ terra cotta */
  const boss = (w, s, y, r, z, m) => { for (let i = 0; i < 5; i++) { const a = 2 * Math.PI * i / 5, b = 2 * Math.PI * (i + 1) / 5; w.poly([[s + r * Math.cos(a), y + r * Math.sin(a), z], [s + r * Math.cos(b), y + r * Math.sin(b), z], [s, y, z + r * 0.8]], m); } };
  /** A curled leaf head: a lobed rim rising to a round crest, sinking to an eye with a bud in it. */
  const drilled = new Map(), shade = (m) => { if (!drilled.has(m)) { const d = m.clone ? m.clone() : m; d.color?.multiplyScalar?.(0.5); drilled.set(m, d); } return drilled.get(m); };
  const scroll = (w, s, y, r, z, m, turn = 1, a0 = 0, k = 6) => {
    k = k < 8 ? 6 : 8;
    const at = (i, e, tw, h) => { const a = a0 + turn * 2 * Math.PI * (i + tw) / k; return [s + r * e * Math.cos(a), y + r * e * Math.sin(a), z + r * h]; };
    const put = (q, n = m) => w.poly(turn > 0 ? q : q.reverse(), n);
    for (let i = 0; i < k; i++) {
      const o0 = i % 2 ? 0.93 : 1.06, o1 = i % 2 ? 1.06 : 0.93;
      put([at(i, o0, 0, 0), at(i + 1, o1, 0, 0), at(i + 1, 0.7, 0.3, 0.4), at(i, 0.7, 0.3, 0.4)]);
      put([at(i, 0.7, 0.3, 0.4), at(i + 1, 0.7, 0.3, 0.4), at(i + 1, 0.38, 0.55, 0.06), at(i, 0.38, 0.55, 0.06)], shade(m));
    }
    boss(w, s, y, r * 0.3, z + r * 0.08, m);
  };
  /** A curved leaf, ridged down its middle: root at (s, y), `a` its heading, bending by `bend`. */
  const leaf = (w, s, y, len, a, z, m, bend = 0.9) => {
    const mid = [s + len * 0.5 * Math.cos(a), y + len * 0.5 * Math.sin(a)], b = a + bend, tip = [mid[0] + len * 0.55 * Math.cos(b), mid[1] + len * 0.55 * Math.sin(b)];
    const c = a + bend / 2, q = len * 0.3, l = [mid[0] - q * Math.sin(c), mid[1] + q * Math.cos(c), z], rr = [mid[0] + q * Math.sin(c), mid[1] - q * Math.cos(c), z], top = [...mid, z + len * 0.22];
    w.poly([[s, y, z], rr, top], m); w.poly([rr, [...tip, z + len * 0.05], top], m); w.poly([[...tip, z + len * 0.05], l, top], m); w.poly([l, [s, y, z], top], m);
  };
  /** The frieze's leafwork over an area, kept out of `taken(s, y)`. */
  const friezeWork = light ? null : carving.frieze(), friezeAt = friezeWork && kit.figure(friezeWork.w, friezeWork.h, friezeWork.paint(carving.TERRA), { res: friezeWork.res });
  const foliage = (w, s0, s1, y0, y1, taken = () => false) => kit.fine(() => lay(kit, friezeWork, friezeAt, (x, y, z) => w.point(x, y, 0.014 + z), { x0: s0, x1: s1, y0, y1, step: 0.15, keep: (x, y) => !taken(x, y) }));
  /** The lozenge bands between the windows of the tall bays. */
  const lozenges = (w, s0, s1, y0, y1, z) => kit.fine(() => {
    const k = Math.round((s1 - s0) / 0.36), d = (s1 - s0) / k, t = 0.055; w.rect(s0, s1, y0, y1, z + 0.012, mat('#5e4a41', CUT));
    for (let i = 0; i < k; i++) { const a = s0 + i * d, b = a + d;
      w.poly([[a, y0, z + 0.04], [a + t, y0, z + 0.04], [b, y1, z + 0.04], [b - t, y1, z + 0.04]], terra);
      w.poly([[b - t, y0, z + 0.04], [b, y0, z + 0.04], [a + t, y1, z + 0.04], [a, y1, z + 0.04]], terra); }
  });
  const stars = (w, s0, s1, y0, y1) => kit.fine(() => { for (let y = y0 + 0.15, j = 0; y < y1 - 0.08; y += 0.26, j++) for (let s = s0 + (j % 2 ? 0.1 : 0.22); s < s1 - 0.08; s += 0.24) boss(w, s, y, 0.055, 0.012, terraDeep); });

  /* ------------------------------------------------------------------ the tall bays */
  /** A two-light arched bay five storeys high over a two-storey square-headed frame. */
  function bay(c, outer, inner) {
    const step = (outer - inner) / 6, lowTop = 17.2, rad = outer / 2, spring = 37.0 - 0.42 - rad, lights = [-1, 1].map((k) => c + k * (inner / 4 + 0.13)), w = inner / 2 - 0.3;
    const low = { s: c, w: outer, y: Y.cope, h: lowTop - Y.cope, head: 'soft', round: 0.55 }, tall = { s: c, w: outer, y: Y.s1, h: spring + rad - Y.s1, head: 'round', steps: 24 };
    const a = orders(W, low, light ? 1 : 3, light ? 3 * step : step, light ? 0.3 : 0.1, terra), z = a.depth;
    const lo = LOW.flatMap(([y, t]) => lights.map((s) => ({ s, w, y, h: Math.min(t, lowTop - (light ? 1 : 3) * (light ? 3 * step : step) - 0.06) - y })));
    W.face(a.ring, z, brick, light ? [] : lo.map(ringOf));
    lo.forEach((o) => light ? W.rect(o.s - o.w / 2, o.s + o.w / 2, o.y, o.y + o.h, z + 0.03, M.glass) : dress(W, { ...o, reveal: 0.17, sash: SASH }, terra, z));
    W.box(c - inner / 2, c + inner / 2, LOW[1][0] - 0.2, LOW[1][0], z - 0.2, z + 0.14, terra);
    const b = orders(W, tall, light ? 1 : 3, light ? 3 * step : step, light ? 0.3 : 0.1, terra);
    const hi = FLOORS.slice(0, 4).flatMap(([y, t]) => lights.map((s) => ({ s, w, y: y + 0.05, h: t - y - 0.1 })));
    const fan = { s: c, w: inner - 0.1, y: FLOORS[4][0] + 0.08, h: spring + inner / 2 - 0.05 - FLOORS[4][0] - 0.08, head: 'round', steps: 24 };
    W.face(b.ring, z, brick, (light ? [fan] : [...hi, fan]).map(ringOf));
    hi.forEach((o) => light ? W.rect(o.s - o.w / 2, o.s + o.w / 2, o.y, o.y + o.h, z + 0.03, M.glass) : dress(W, { ...o, reveal: 0.17, sash: SASH }, terra, z));
    dress(W, { ...fan, reveal: 0.17, sash: { type: 'none' } }, terra, z); lunette(W, fan, z - 0.17);
    for (let k = 1; k < 5; k++) { const y = FLOORS[k][0];
      W.box(c - inner / 2, c + inner / 2, y - 0.16, y + (k < 4 ? 0.05 : 0.08), z - 0.2, z + 0.16, terra);
      lozenges(W, c - inner / 2, c + inner / 2, y - 0.72, y - 0.2, z);
      if (!light) W.box(c - inner / 2, c + inner / 2, y - 0.82, y - 0.74, z, z + 0.07, terra); }
    // the arch's broad plain band, a small keystone and the drip ends
    W.hood({ ...tall }, { m: terraPale, w: 0.34, out: 0.16, legs: 0 }); kit.fine(() => W.hood({ ...tall, w: tall.w + 0.68, h: tall.h + 0.34 }, { m: terraPale, w: 0.14, out: 0.07 }));
    W.box(c - 0.1, c + 0.1, 36.95, 37.32, 0, 0.16, terra);
    return { ...tall, rad, spring };
  }
  const fW = 1.72;
  const bays = [[0, 4.6, 3.9], [5.56, 4.6, 3.9], [-5.56, 4.6, 3.9]];
  const north = [-8.33, -14.57, -20.76].map((u) => b2 + (-4.625 - u));   // along Monroe from the corner turret
  const east = (b1 + a2) / 2;
  const cut = (c, outer) => [{ s: c, w: outer, y: Y.cope, h: 17.2 - Y.cope, head: 'soft', round: 0.55 }, { s: c, w: outer, y: Y.s1, h: 36.58 - Y.s1, head: 'round' }];
  const arches = [];
  for (const [t, o, i] of bays) arches.push(bay(L + t, o, i));
  both(east, (s) => arches.push(bay(s, 4.98, 4.26)));
  for (const t of north) both(t, (s) => arches.push(bay(s, 5.16, 4.42)));

  /* ------------------------------------------------------------------ wall skins, second to eighth floors */
  const skinBays = (s0, s1, list) => wallWith(W, s0, s1, Y.cope, Y.band, list.flatMap(([c, o]) => cut(c, o)), brick, true);
  skinBays(L - tBack, L + tBack, bays.map(([t, o]) => [L + t, o]));
  span(b1, a2, (p, q) => skinBays(p, q, [[(p + q) / 2, 4.98]]));
  span(b2, a3, (p, q) => skinBays(p, q, north.map((t) => [p < L ? L - t : L + t, 5.16])));
  span(b3, tEnd, (p, q) => W.face([[p, Y.cope], [q, Y.cope], [q, Y.band], [p, Y.band]], 0, brick));

  // single windows, one to a floor: the angle and the side walls of the entrance court
  for (const [t, w, t0, t1] of [[(tBack + tDiag) / 2, 1.55, tBack, tDiag], [tDiag + 1.51, 1.5, tDiag, a1]]) both(t, (s, k) => {
    const list = [...LOW, ...FLOORS].map(([y, h]) => ({ s, w, y, h: h - y })); const [p, q] = k > 0 ? [L + t0, L + t1] : [L - t1, L - t0];
    wallWith(W, p, q, Y.cope, Y.band, list); list.forEach((o) => win(W, o, { sill: sillOf() }));
  });
  // the turrets: one window to each street below the string course, four round the corner above it
  const LOWER = [[0, -90], [0, 90], [90]], UPPER = [[-106.5, -65.5, -24.5, 16.5], [-16.5, 24.5, 65.5, 106.5], [69.5, 110.5]];
  const turretSpan = [[a1, b1], [a2, b2], [a3, b3]];
  [0, 1, 2].forEach((k) => span(...turretSpan[k], (p, q, side) => {
    const S = (a) => L + side * onTurret(k, a);
    const low = LOWER[k].flatMap((a) => LOW.map(([y, t]) => ({ s: S(a), w: 1.85, y, h: t - y })));
    const up = UPPER[k].flatMap((a) => FLOORS.map(([y, t]) => ({ s: S(a), w: 1.5, y, h: t - y })));
    wallWith(W, p, q, Y.cope, Y.s1, low);
    FLOORS.forEach(([y], i) => wallWith(W, p, q, i ? y - 0.3 : Y.s1, i < 4 ? FLOORS[i + 1][0] - 0.3 : Y.band, up.filter((o) => Math.abs(o.y - y) < 0.01)));
    low.forEach((o) => win(W, o, { round: true, sill: sillOf() }));
    up.forEach((o) => win(W, o, { round: true, sill: o.y > 20 ? sillOf() : undefined }));
    if (light) return;
    // the eighth floor's windows stand under blind arches, with starred piers between
    const s8 = UPPER[k].map(S).sort((x, y) => x - y), y8 = FLOORS[4][1];
    s8.forEach((s, i) => {
      const o = { s, w: 1.7, y: y8 + 0.06, h: 0.72, head: 'round', rise: 0.72 };
      W.hood({ ...o, head: 'seg' }, { m: terra, w: 0.14, out: 0.1 });
      for (let j = -3; j <= 3; j++) boss(W, s + j * 0.2, y8 + 0.26, 0.07, 0.02, terraDeep);
      for (let j = -2; j <= 2; j++) boss(W, s + j * 0.2, y8 + 0.46, 0.07, 0.02, terraDeep);
      const e0 = i ? (s8[i - 1] + s) / 2 : p, next = i < s8.length - 1 ? (s8[i + 1] + s) / 2 : q;
      if (i) stars(W, s8[i - 1] + 0.82, s - 0.82, FLOORS[4][0] + 0.1, y8);
      foliage(W, e0, next, y8 + 0.05, Y.band - 0.3, (x, y) => Math.abs(x - s) < 0.94 && y < y8 + 0.88 - 0.55 * ((x - s) / 1.0) ** 2, 0.02, 0.42);
    });
  }));
  // foliage in the spandrels of the arches, dropping to a point between them
  kit.fine(() => {
    const clear = (s, y) => arches.some((o) => Math.hypot(s - o.s, Math.max(0, y - o.spring)) < o.rad + 0.46);
    const fill = (p, q) => foliage(W, p, q, 34.0, Y.band - 0.3, clear, 0.02, 0.5);
    fill(L - tBack, L + tBack); span(b1, a2, fill); span(b2, a3, fill);
    for (const t of [tBack, tDiag]) void t;
    span(tBack, a1, (p, q) => foliage(W, p, q, 36.6, Y.band - 0.3, () => false, 0.02, 0.5));
  });
  // string courses right round
  W.moulding(0, W.length, thin([[Y.s1 - 0.32, 0], [Y.s1 - 0.22, 0.1], [Y.s1 - 0.06, 0.2], [Y.s1 + 0.06, 0.22], [Y.s1 + 0.16, 0.05], [Y.s1 + 0.17, -0.3]]), terra, { caps: false });
  W.moulding(0, W.length, thin([[Y.band - 0.3, 0], [Y.band - 0.2, 0.1], [Y.band - 0.08, 0.24], [Y.band + 0.08, 0.26], [Y.band + 0.18, 0.02]]), terra, { caps: false });

  /* ------------------------------------------------------------------ ninth floor: the small arches */
  const N9 = [38.0, 40.2], top9 = Y.eave - 0.32;
  const small = (w, list, p, q, round = false) => {
    wallWith(w, p, q, Y.band, top9, list);
    list.forEach((o) => {
      win(w, o, { round });
      kit.fine(() => { const r = { ...o, w: o.w + 0.5, h: o.h + 0.25 }; w.hood({ ...r, steps: 8 }, { m: brick, w: 0.1, out: 0.03 });
        for (let j = 0; j < 4; j++) for (const k of [-1, 1]) w.box(o.s + k * (o.w / 2 + 0.2) - 0.06, o.s + k * (o.w / 2 + 0.2) + 0.06, o.y + 0.25 + j * 0.42, o.y + 0.42 + j * 0.42, 0, 0.015, quoin); });
    });
  };
  const nine = (s, w = 1.0) => ({ s, w, y: N9[0], h: N9[1] - N9[0], head: 'round' });
  small(W, [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((k) => nine(L + k * 1.84)), L - tBack, L + tBack);
  span(tBack, tDiag, (p, q) => small(W, [{ ...nine((p + q) / 2, 1.5), head: 'seg', rise: 0.3, h: 2.0 }], p, q));
  span(tDiag, a1, (p, q, k) => small(W, [nine(L + k * (tDiag + 1.4), 1.25)], p, q));
  span(b1, a2, (p, q) => small(W, [-1, 0, 1].map((k) => nine((p + q) / 2 + k * 1.86)), p, q));
  span(b2, a3, (p, q, side) => small(W, north.flatMap((t) => [-1, 0, 1].map((k) => nine(L + side * (t + k * 1.8)))), p, q));
  span(b3, tEnd, (p, q) => W.face([[p, Y.band], [q, Y.band], [q, top9], [p, top9]], 0, brick));
  const NINE = [[-120, -90, -60, -30, 0, 30], [-30, 0, 30, 60, 90, 120], [63, 90, 117]];
  [0, 1, 2].forEach((k) => span(...turretSpan[k], (p, q, side) => small(W, NINE[k].map((a) => nine(L + side * onTurret(k, a), 0.9)), p, q, true)));

  // the corbel table and the eaves cornice
  if (!light) for (let k = Math.round(W.length / 0.66), i = 0; i < k; i++) {
    const s = (i + 0.5) * W.length / k;
    W.box(s - 0.17, s + 0.17, top9 - 0.26, top9 + 0.05, 0, 0.32, terra); W.box(s - 0.17, s + 0.06, top9 - 0.5, top9 - 0.26, 0, 0.18, terra);
  }
  W.moulding(0, W.length, thin([[top9 - 0.02, 0], [top9, 0.34], [top9 + 0.1, 0.36], [top9 + 0.17, 0.46], [Y.eave, 0.5], [Y.eave + 0.06, 0.48], [Y.eave + 0.08, -1]]), terra, { caps: false });

  /* ------------------------------------------------------------------ tenth floor: a plain wall under the eaves, and a band of windows round each turret */
  const para = (p, q) => W.face([[p, Y.eave + 0.06], [q, Y.eave + 0.06], [q, Y.roof], [p, Y.roof]], 0, brick);
  const TEN = [42.55, 44.34];
  const loft = (p, q, list, round = false) => { wallWith(W, p, q, Y.eave + 0.06, Y.roof, list, brick); list.forEach((o) => win(W, o, { round, edge: 0.05 })); };
  const ten = (s, w = 1.16) => ({ s, w, y: TEN[0], h: TEN[1] - TEN[0] });
  // evenly round each turret, thin piers between, none cut by the turret's ends
  [0, 1, 2].forEach((k) => span(...turretSpan[k], (p, q) => { const n = k === 2 ? 3 : 6, d = (q - p) / n; loft(p, q, Array.from({ length: n }, (_, i) => ten(p + (i + 0.5) * d, d - 0.34)), true); }));
  span(tDiag, a1, (p, q, k) => loft(p, q, [ten(L + k * (tDiag + 1.4), 1.3)]));
  span(b3, tEnd, (p, q) => W.face([[p, Y.eave], [q, Y.eave], [q, Y.roof], [p, Y.roof]], 0, brick));

  /* ------------------------------------------------------------------ the gabled dormers, flush with the wall below */
  const SL = 1.96;    // the roofs' pitch, rise over run
  /** At wall distance s, `lights` windows wide, running back to the main roof. */
  function dormer(s, lights, W0 = 3.55) {
    const [u0, v0] = W.point(s, 0, 0), [u1, v1] = W.point(s, 0, 1), a = Math.atan2(v1 - v0, u1 - u0) / Math.PI * 180 + 90;
    kit.at(u0, v0, a, () => {
      const h = W0 / 2, D = kit.wall([[-h, 0], [h, 0]]), c = h, gh = h - 0.28, y0 = Y.eave + 0.06, base = 48.55, apex = lights > 1 ? 51.3 : 50.6;
      const ws = lights > 1 ? [c - 0.68, c + 0.68] : [c], w = lights > 1 ? 1.12 : 1.15;
      const list = ws.flatMap((x) => [{ s: x, w, y: 43.05, h: 1.55 }, { s: x, w, y: 45.8, h: 2.1 }]);
      wallWith(D, 0, W0, y0, base, list, terra);
      list.forEach((o) => (light ? win(D, o) : dress(D, { ...o, reveal: 0.3, sash: SASH }, terra)));
      for (const y of [44.72, 45.62, 48.2]) D.box(0.2, W0 - 0.2, y, y + 0.14, 0, 0.09, terra);
      // tiled gable, its raking coping and the star finial
      D.face([[c - gh, base], [c + gh, base], [c, apex]], 0, tile);
      kit.fine(() => { for (let y = base + 0.1; y < apex - 0.4; y += 0.27) { const x = gh * (1 - (y - base) / (apex - base)) - 0.06; D.box(c - x, c + x, y, y + 0.13, 0, 0.05, tile); } });
      for (const k of [-1, 1]) {
        kit.bar([k * (gh + 0.06), -0.06, base - 0.1], [0, -0.06, apex + 0.1], 0.1, terra);
        kit.box(k * (h - 0.13), -0.05, 0.28, 0.3, y0, 48.95, terra, { top: null });
        kit.pyramid([[k * (h - 0.13) - 0.17, -0.24], [k * (h - 0.13) + 0.17, -0.24], [k * (h - 0.13) + 0.17, 0.14], [k * (h - 0.13) - 0.17, 0.14]], 48.95, 49.7, terra);
        // cheeks down to the main roof
        const deep = (y) => Math.max(0, (y - Y.roof) / SL + 0.1);
        kit.quad([k * h, 0, y0], [k * h, 0, base], [k * h, deep(base), base], [k * h, 0.3, y0], slate);
        const run = deep(apex);
        if (k > 0) kit.quad([k * (h + 0.12), 0, base - 0.1], [k * (h + 0.12), deep(base) + 0.1, base - 0.1], [0, run, apex], [0, 0, apex], slate);
        else kit.quad([k * (h + 0.12), deep(base) + 0.1, base - 0.1], [k * (h + 0.12), 0, base - 0.1], [0, 0, apex], [0, run, apex], slate);
      }
      star(0, -0.06, apex, 1.15);
    });
  }
  function star(u, v, y, h) {
    if (light) { kit.bar([u, v, y], [u, v, y + h], 0.05, lead); return; }
    kit.lathe(u, v, [[0.13, y - 0.1], [0.07, y + h * 0.3], [0.11, y + h * 0.36], [0.06, y + h * 0.42]], terra, 6);
    const c = y + h * 0.68; kit.lathe(u, v, [[0.02, c - 0.22], [0.15, c], [0.02, c + 0.22]], terra, 6);
    for (let i = 0; i < 4; i++) { const a = Math.PI / 2 * i; kit.bar([u, v, c], [u + 0.36 * Math.cos(a), v + 0.36 * Math.sin(a), c + 0.1], 0.05, terra); kit.lathe(u + 0.38 * Math.cos(a), v + 0.38 * Math.sin(a), [[0.02, c + 0.01], [0.09, c + 0.1], [0.02, c + 0.2]], terra, 5); }
    kit.bar([u, v, c], [u, v, y + h], 0.05, terra);
  }
  const holds = [];
  const put = (t, lights, W0) => { both(t, (s) => { dormer(s, lights, W0); holds.push([s, W0 / 2]); }); };
  put(5.56, 2, 3.4); dormer(L, 2, 3.4); holds.push([L, 1.7]);
  put((tBack + tDiag) / 2, 1, 1.95); put(east, 2, 3.55); north.forEach((t) => put(t, 2, 3.55));
  for (const [p, q] of [[L - tBack, L + tBack], [L + tBack, L + tDiag], [L - tDiag, L - tBack], [L + b1, L + a2], [L - a2, L - b1], [L + b2, L + a3], [L - a3, L - b2]]) {
    let s = p; for (const [c, h] of holds.filter(([c]) => c > p && c < q).sort((x, y) => x[0] - y[0])) { para(s, c - h); s = c + h; } para(s, q);
  }

  /* ------------------------------------------------------------------ the eave: the slates kick out half a metre past the wall and run in one line into each turret's own eave */
  const EAVE = 0.49, holdsAt = holds.sort((x, y) => x[0] - y[0]);
  for (const [lo, hi, t0, t1] of [[L - a1, L + a1, [0, -1, A1[0]], [0, 1, A1[0]]], [L + b1, L + a2, [0, 1, A1[1]], [1, 1, A2[0]]], [L - a2, L - b1, [1, -1, A2[0]], [0, -1, A1[1]]], [L + b2, L + a3, [1, 1, A2[1]], [2, 1, A3[0]]], [L - a3, L - b2, [2, -1, A3[0]], [1, -1, A2[1]]], [L + b3, L + tEnd, [2, 1, A3[1]], null], [L - tEnd, L - b3, null, [2, -1, A3[1]]]]) {
    let p = lo; const cuts = []; for (const [c, h] of holdsAt.filter(([c]) => c > lo && c < hi)) { cuts.push([p, c - h]); p = c + h; } cuts.push([p, hi]);
    for (const [a, b] of cuts) {
      const line = W.run(a, b, EAVE).map((q) => q.slice(0, 2));
      // from the straight into the turret's round on a curve
      const turn = (end, [k, side, from]) => {
        const into = from === [A1, A2, A3][k][0] ? 1 : -1, near = end ? line.length - 1 : 0, next = end ? near - 1 : 1, P = line[near], Q = line[next], l = Math.hypot(Q[0] - P[0], Q[1] - P[1]), d = Math.min(1.0, l * 0.75), A = [P[0] + (Q[0] - P[0]) * d / l, P[1] + (Q[1] - P[1]) * d / l];
        const g = deg(from + into * d / 3.84 / Math.PI * 180), c = [C[k][0], side > 0 ? C[k][1] : 2 * MID - C[k][1]], B = [c[0] + 3.84 * Math.cos(g), c[1] + side * 3.84 * Math.sin(g)];
        const bend = Array.from({ length: 7 }, (_, i) => { const t = i / 6; return [0, 1].map((j) => A[j] * (1 - t) ** 2 + 2 * P[j] * t * (1 - t) + B[j] * t * t); });
        if (end) line.splice(near, 1, ...bend); else line.splice(0, 1, ...bend.reverse());
      };
      if (!light) { if (b === hi && t1) turn(true, t1); if (a === lo && t0) turn(false, t0); }
      const E = kit.wall(line);
      E.moulding(0, E.length, light ? [[Y.roof + 0.02, 0], [45.02, -0.44], [45.95, -1.3]] : [[Y.roof + 0.02, 0], [Y.roof + 0.07, -0.02], [45.02, -0.44], [45.55, -1.02], [45.95, -1.3]], slate, { caps: false });
      E.moulding(0, E.length, light ? [[Y.roof - 0.08, -1], [Y.roof + 0.02, 0]] : [[Y.roof - 0.2, -1.1], [Y.roof - 0.2, -0.41], [Y.roof - 0.1, -0.35], [Y.roof - 0.1, -0.04], [Y.roof - 0.03, 0.03], [Y.roof + 0.02, 0]], light ? lead : soffit, { caps: false });
      // the ends turn up square against the gables' piers
      if (!light) for (const [s, flip] of [[0, false], [E.length, true]]) { const q = [[Y.roof - 0.1, 0], [Y.roof + 0.02, 0], [45.02, -0.44], [45.02, -0.9], [Y.roof - 0.1, -0.9]].map(([y, z]) => [s, y, z]); E.poly(flip ? q : q.reverse(), lead); }
    }
  }

  /* ------------------------------------------------------------------ roofs */
  const RIDGE = [-8.4, -20.8], AX = -8.7, W1 = -29.44, out = 0.08;
  const mirror = (f) => { f((p) => p, false); f((p) => [p[0], 2 * MID - p[1], ...p.slice(2)], true); };
  const face = (T, flipIt, pts, m) => { const q = pts.map(T); if (flipIt) q.reverse(); for (let i = 1; i < q.length - 1; i++) kit.tri(q[0], q[i], q[i + 1], m); };
  const H = (d) => (d > 8.5 ? Y.ridge : Y.roof + d * SL);       // height over the eaves line, d metres in from the wall; above the walk the roof is flatter
  mirror((T, f) => {
    const deckD = (Y.deck - Y.roof) / SL, rings = [[-out, slate], [deckD, mat('#c0b6a3', CUT)], [deckD + 0.62, mat('#565a5b', F.stone)], [8.6, null]];
    for (let i = 0; i < 3; i++) {
      const a = rings[i][0], b = rings[i + 1][0], m = rings[i][1];
      const e = (d) => -0.1 - d * 8.3 / 8.6, w = (d) => W1 + d, nn = (d) => -0.1 - d, ss = (d) => -17.3 + d;
      const ya = H(a), yb = H(b);
      const c = 2.2, yc = H(c), cutN = i ? [] : [[e(c), nn(c), yc]], cutS = i ? [] : [[e(c), ss(c), yc]], back = i ? 0 : 2.6;   // the corners stop under the turrets' bells
      face(T, f, [[w(a), nn(a), ya], [w(b), nn(b), yb], [e(b), nn(b), yb], ...cutN, [e(a) - back, nn(a), ya]], m);   // to the street
      face(T, f, [[e(a), nn(a) - back, ya], ...cutN, [e(b), nn(b), yb], [e(b), ss(b), yb], ...cutS, [e(a), ss(a) + back, ya]], m);   // east hip
      // the west arm is only thirteen metres deep: the slope is cut off above the rear court
      const cutV = -13.03, d0 = cutV + 17.3;
      if (i) face(T, f, [[w(a), ss(a), ya], [e(a), ss(a), ya], [e(b), ss(b), yb], [w(b), ss(b), yb]], m);
      else {
        face(T, f, [[-25, ss(a), ya], [e(a) - back, ss(a), ya], ...cutS, [e(b), ss(b), yb], [-25, ss(b), yb]], m);
        face(T, f, [[w(d0), cutV, H(d0)], [-25, cutV, H(d0)], [-25, ss(b), yb], [w(b), ss(b), yb]], m);
      }
      face(T, f, [[w(a), i ? ss(a) : cutV, i ? ya : ya], [i ? w(b) : w(d0), i ? ss(b) : cutV, i ? yb : H(d0)], ...(i ? [] : [[w(b), ss(b), yb]]), [w(b), nn(b), yb], [w(a), nn(a), ya]], m);   // west hip
    }
    // eaves: a boxed soffit back to the wall
    face(T, f, [[out - 0.1, out - 0.1, H(-out)], [out - 0.1, -17.3 - out, H(-out)], [-1.2, -17.3 + 1, H(-out)], [-1.2, -1.2, H(-out)]], soffit);
    face(T, f, [[W1, out - 0.1, H(-out)], [out - 0.1, out - 0.1, H(-out)], [-1.2, -1.2, H(-out)], [W1, -1.2, H(-out)]], soffit);
    // the floors within, as one dark core: no sun crosses the building from window to window
    kit.fine(() => { const q = [[-1.7, -1.7], [-28.6, -1.7], [-28.6, -12.2], [-22.7, -12.2], [-22.7, MID], [-10.6, MID], [-10.6, -15.7], [-1.7, -15.7]]; q.forEach((a, i) => { const b = q[(i + 1) % q.length]; face(T, f, [[...a, 0.2], [...b, 0.2], [...b, 42], [...a, 42]], kit.M.dark); }); });
    // walls over the rear court
    face(T, f, [[-25, -13.03, Y.roof - 0.5], [W1, -13.03, Y.roof - 0.5], [W1 + 4.27, -13.03, H(4.27)], [-25, -13.03, H(4.27)]], common);
    face(T, f, [[-25, -17.6, Y.roof - 0.5], [-25, -13.03, Y.roof - 0.5], [-25, -13.03, H(4.27)], [-25, -17.3, Y.roof]], common);
    // ridge, its studs and finials; the walk round it with a light rail
    const axis = T([0, AX])[1];
    kit.bar([RIDGE[0], axis, Y.ridge], [RIDGE[1], axis, Y.ridge], 0.14, crest);
    for (const u of RIDGE) finial(u, axis, Y.ridge - 0.1, 2.1, 1.35);
    kit.fine(() => {
      for (let i = 1; i < 10; i++) { const u = RIDGE[0] + (RIDGE[1] - RIDGE[0]) * i / 10; kit.lathe(u, axis, [[0.22, Y.ridge], [0.13, Y.ridge + 0.16], [0.22, Y.ridge + 0.28], [0.03, Y.ridge + 0.68]], crest, 6); }
      // the rail stands clear of the walk's edge on brackets that spring from the slope below
      const railing = mat('#8b887f', F.iron), ring = (q) => [[RIDGE[0] + q, axis - q], [RIDGE[0] + q, axis + q], [RIDGE[1] - q, axis + q], [RIDGE[1] - q, axis - q]], c = ring(1.88), edge = ring(1.62), y = Y.deck;
      c.forEach((p, i) => { const r = c[(i + 1) % 4], e0 = edge[i], e1 = edge[(i + 1) % 4], l = Math.hypot(r[0] - p[0], r[1] - p[1]), k = Math.max(2, Math.round(l / 1.9));
        const on = (a, b, t, h) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, y + h];
        for (const h of [0.12, 0.68]) kit.bar([...p, y + h], [...r, y + h], h < 0.2 ? 0.03 : 0.04, railing, 3);
        for (let j = 0; j < k; j++) { const t = j / k; kit.bar(on(p, r, t, 0), on(p, r, t, 0.68), 0.035, railing, 4); kit.bar(on(e0, e1, t, -0.02), on(p, r, t, 0.02), 0.045, railing, 4); kit.bar(on(e0, e1, t, -0.3), on(p, r, t, 0), 0.045, railing, 4); } });
    });
  });
  function finial(u, v, y, h, fat = 1) {
    if (light) { kit.lathe(u, v, [[0.14, y], [0.16, y + h * 0.5], [0.02, y + h]], lead, 4); return; }
    kit.lathe(u, v, [[0.16, y], [0.07, y + h * 0.18], [0.15, y + h * 0.3], [0.05, y + h * 0.38], [0.2 * fat, y + h * 0.5], [0.05, y + h * 0.62], [0.02, y + h]], lead, light ? 5 : 8);
    kit.fine(() => { for (const a of [0, 90]) { const d = deg(a), x = 0.2 * Math.cos(d), z = 0.2 * Math.sin(d); kit.bar([u - x, v - z, y + h * 0.8], [u + x, v + z, y + h * 0.8], 0.03, lead); } });
  }
  // the middle block's roof, ridged north and south between the wings
  const CR = -16.4, cr = Y.roof + (CR + 9.1) * -SL;
  for (const [T, f] of [[(p) => p, false], [(p) => [p[0], 2 * MID - p[1], p[2]], true]]) {
    face(T, f, [[-9.1 + out, MID, H(-out)], [-9.1 + out, -17.3 - out, H(-out)], [CR, -17.3 + (cr - Y.roof) / SL, cr], [CR, MID, cr]], slate);
    face(T, f, [[-24.9, MID, Y.roof - 0.02], [-23.7, MID, Y.roof], [-23.7, -13, Y.roof], [-24.9, -13, Y.roof - 0.02]], lead);   // the gutter over the rear court
    face(T, f, [[-23.7, MID, Y.roof], [CR, MID, cr], [CR, -17.3 + (cr - Y.roof) / SL, cr], [-23.7, -17.3, Y.roof]], slate);
    face(T, f, [[-9.1 + out, -18.8, H(-out)], [-7.57 + out, -17.3, H(-out)], [-9.6, -17.3 + 1, Y.roof + 1.2], [-9.6, -18.8, Y.roof + 1.2]], slate);
    face(T, f, [[-9.1 + out, -18.8 - out, H(-out)], [-9.1 + out, MID, H(-out)], [-10.2, MID, H(-out)], [-10.2, -18.8, H(-out)]], soffit);
  }
  kit.fine(() => { for (let v = -11; v > 2 * MID + 11; v -= 1.25) kit.lathe(CR, v, [[0.16, cr], [0.09, cr + 0.14], [0.17, cr + 0.26], [0.03, cr + 0.5]], crest, 6); });
  kit.bar([CR, -10.5, cr], [CR, 2 * MID + 10.5, cr], 0.13, crest);

  /** The little turret-sided dormers high on the slopes: window facing `a` degrees, sill centre at (u, v, y). */
  function eyebrow(u, v, y, a, s = 1) { kit.at(u, v, a, () => {
    const w = 0.98 * s, h = 0.9 * s, r = 0.27 * s, D = kit.wall([[-w / 2, 0], [w / 2, 0]]);
    dress(D, { s: w / 2, w, y, h, reveal: 0.12, sash: SASH }, lead, 0);
    kit.quad([-w / 2, 0, y - 0.2], [w / 2, 0, y - 0.2], [w / 2, 0, y], [-w / 2, 0, y], lead);
    const depth = 2.0 * s;
    for (const k of [-1, 1]) {
      const prof = light ? [[r, y - 0.35], [r, y + h]] : Array.from({ length: 5 }, (_, i) => [[r, y - 0.35 + i * (h + 0.35) / 5], [r * 0.9, y - 0.35 + (i + 0.93) * (h + 0.35) / 5]]).flat();
      kit.lathe(k * (w / 2 + r * 0.8), 0.12, prof, slate, light ? 4 : 7);
      kit.quad([k * (w / 2 + r), 0.1, y - 0.5], [k * (w / 2 + r), 0.1, y + h], [k * (w / 2 + r), depth, y + h], [k * (w / 2 + r), depth * 0.3, y - 0.5], slate);
    }
    // the bell-shaped hood
    const R1 = (w / 2 + 1.95 * r) * 1.26, k = light ? 6 : 12, rim = Array.from({ length: k + 1 }, (_, i) => { const t = Math.PI + Math.PI * i / k, c = Math.cos(t), q = Math.abs(Math.sin(t)); return [R1 * c, 0.5 - 0.96 * s * q ** 1.4, y + h + 0.02 + 0.1 * q]; });   // a broad flat brim, its ends drawn out to points
    const mid = rim.map(([x, z]) => [x * 0.5, 0.1 + (z - 0.1) * 0.5 + 0.3, y + h + 0.98 * s]), top = [0, 1.25 * s, y + h + 2.7 * s];
    for (let i = 0; i < k; i++) { kit.quad(rim[i], rim[i + 1], mid[i + 1], mid[i], slate); kit.tri(mid[i], mid[i + 1], top, slate); kit.tri(rim[i + 1], rim[i], [0, 0.4, y + h], lead); }
    kit.tri(rim[0], mid[0], [-R1 * 0.5, depth + 0.5, y + h + 0.5], slate); kit.tri(rim[k], [R1 * 0.5, depth + 0.5, y + h + 0.5], mid[k], slate);
    kit.quad(mid[0], top, [0, depth + 1.2, y + h + 1.75], [-R1 * 0.5, depth + 0.5, y + h + 0.5], slate); kit.quad(top, mid[k], [R1 * 0.5, depth + 0.5, y + h + 0.5], [0, depth + 1.2, y + h + 1.75], slate);
    kit.fine(() => kit.bar(top, [0, 1.25 * s, y + h + 2.82 * s], 0.025, lead));
  }); }
  const slopeAt = (y) => (y - Y.roof) / SL;
  for (const k of [1, -1]) {
    const V = (v) => (k > 0 ? v : 2 * MID - v);
    for (const u of [-8.33, -14.57, -20.76]) eyebrow(u, V(-0.1 - slopeAt(51.6) + 0.15), 51.75, k > 0 ? 180 : 0);
    for (const d of [-1.85, 1.85]) { eyebrow(-0.1 - slopeAt(51.4) * 0.965 + 0.15, V(AX + d), 51.55, 90); eyebrow(W1 + slopeAt(51.4), V(AX + d), 51.55, 270); }
    eyebrow(-9.6, V(-17.3 + slopeAt(51.4)), 51.55, k > 0 ? 0 : 180);   // the slope over the court
  }
  for (const d of [-8.3, -2.78, 2.78, 8.3]) eyebrow(-9.1 - slopeAt(49.8) + 0.1, MID + d, 50.0, 90);

  /* ------------------------------------------------------------------ the turrets' bell roofs */
  // turned work that stops at the party wall on the west
  const turned = (u, v, prof, m, segs) => { const P = (r, i) => { const a = 2 * Math.PI * i / segs; return [Math.max(-29.43, u + r * Math.cos(a)), v + r * Math.sin(a)]; };
    for (let k = 0; k < prof.length - 1; k++) for (let i = 0; i < segs; i++) { const [r0, y0] = prof[k], [r1, y1] = prof[k + 1]; kit.quad([...P(r0, i), y0], [...P(r0, i + 1), y0], [...P(r1, i + 1), y1], [...P(r1, i), y1], m); } };
  // a full cone, nearly straight from the collar down, with a short flare at the eave (traced on all six outside pictures)
  const bell = [[3.84, Y.roof + 0.02], [3.82, Y.roof + 0.07], [3.4, 45.02], [2.95, 45.58], [2.6, 46.2], [2.16, 47.13], [1.28, 48.99], [0.4, 51.1]];
  for (const k of [1, -1]) C.forEach(([u, v0], i) => {
    const v = k > 0 ? v0 : 2 * MID - v0;
    turned(u, v, light ? [0, 2, 3, 4, 5, 7].map((j) => bell[j]) : bell, slate, light ? 10 : 28);
    turned(u, v, light ? [[3.3, Y.roof - 0.1], [3.84, Y.roof + 0.02]] : [[3.3, Y.roof - 0.06], [3.66, Y.roof - 0.1], [3.8, Y.roof - 0.1], [3.87, Y.roof - 0.03], [3.84, Y.roof + 0.02]], light ? lead : soffit, light ? 10 : 28);
    if (!light) kit.lathe(u, v, [[0.3, 51.05], [0.4, 51.13], [0.38, 51.23], [0.24, 51.31], [0.09, 52.0]], lead, light ? 6 : 12);
    finial(u, v, light ? 51.05 : 51.9, light ? 2.25 : 1.4);
    const faces = i === 2 ? [k > 0 ? 180 : 0] : i === 1 ? [90, k > 0 ? 180 : 0] : [90, k > 0 ? 0 : 180];
    for (const a of faces) { const d = deg(a - 90); eyebrow(u + 2.62 * Math.cos(d), v + 2.62 * Math.sin(d), 46.35, a, 0.95); }
    // a square pinnacle on the party wall
    if (i === 2) { const pu = -28.83, pv = k > 0 ? -0.62 : 2 * MID + 0.62, a = 0.6;
      const P = kit.wall([[pu - a, pv - a], [pu + a, pv - a], [pu + a, pv + a], [pu - a, pv + a]], { closed: true }), lan = [1, 3, 5, 7].map((j) => ({ s: a * j, w: 0.28, y: 46.4, h: 1.5, head: 'round' }));
      P.skin({ y0: Y.eave, y1: 48.3 }, terra, light ? [] : lan.map((o) => ({ ...o, reveal: 0.3, sash: { type: 'board', frame: soffit } })));
      if (!light) P.cornice(0, P.length, 48.5, { h: 0.3, out: 0.16, m: terra });
      kit.lathe(pu, pv, [[0.95, 48.5], [0.55, 49.1], [0.24, 49.9], [0.1, 50.6]], tile, 4, 0.5); finial(pu, pv, 50.5, 1.1); }
  });

  /* ------------------------------------------------------------------ granite: the two lower storeys */
  base(kit, { orders, ringOf, boss, scroll, leaf, lunette, turned });
  rear(kit);
}

/** Ground and first floors in rock-faced granite, the entrance, the balustraded terrace. */
function base(kit, { orders, ringOf, boss, scroll, leaf, lunette, turned }) {
  const { light } = kit, granite = light ? rocks[0] : beds;
  const IN = -17.41, sashes = { frame: sash, lights: [1] };
  // north half: terrace wall, wing front, Monroe front. Mirrored for the south.
  const half = [[-0.01, IN], [0, IN], [0, 0], [-29.44, 0]], flip = ([u, v]) => [u, 2 * MID - v];
  const P = [...half.map(flip).reverse(), ...half], G = kit.wall(P), L = G.length / 2, a0 = G.at[4] - L;
  const E = (v) => a0 + 0.01 + (v - IN), N = (u) => a0 + 0.01 - IN - u, corner = E(0), end = N(-29.44);
  const sides = (f) => { f((t) => L + t, 1); f((t) => L - t, -1); };
  const blocks = [];       // openings, for the rock-faced stones to stop at
  const B0 = Y.belt + 0.08, TOP = Y.cope - 0.1;

  // first floor: [centre, width, kind]
  const first = [[E(-14.72), 1.85, 'flat'], [E(-8.7), 5.2, 'arch'], [E(-2.95), 1.85, 'flat'], [N(-2.95), 1.85, 'flat'], ...[-8.33, -14.57, -20.76].map((u) => [N(u), 4.7, 'arch']), [N(-26.0), 1.7, 'flat']];
  const ground = [[E(-14.5), 1.9], [E(-8.7), 5.1], [E(-2.95), 1.9], [N(-3.1), 1.9], [N(-8.33), 4.3], [N(-14.57), 4.3], [N(-20.76), 4.3]];
  const side = [8.28, 1.85];     // the windows beside the entrance, off its centre line
  const SILL = 4.95, north = (s) => Math.abs(s - L) > corner;
  sides((T, k) => {
    const holes1 = first.map(([t, w, kind]) => (kind === 'arch' ? { s: T(t), w, y: SILL, h: 8.75 - SILL, head: 'round', steps: 32 } : { s: T(t), w, y: SILL, h: 7.62 - SILL }));
    const s0 = Math.min(T(a0), T(end)), s1 = Math.max(T(a0), T(end));
    G.face([[s0, Y.belt], [s1, Y.belt], [s1, Y.cope], [s0, Y.cope]], 0, granite, holes1.map(ringOf));
    holes1.forEach((o) => {
      blocks.push(o);
      const big = o.head === 'round', st = orders(G, o, light ? 1 : big ? 3 : 1, big ? (light ? 0.24 : 0.08) : 0.06, big ? (light ? 0.3 : 0.1) : 0.1, graniteCut);
      const deep = north(o.s) ? 0.46 : 0.68;   // the glass stands nearer the face on Monroe Street
      dress(G, { ...st.inner, reveal: big ? deep : 0.26, sash: big ? { type: 'none' } : sashes }, graniteCut, st.depth); if (big) lunette(G, st.inner, st.depth - deep);
      G.poly([[o.s - o.w / 2, o.y, 0.06], [o.s + o.w / 2, o.y, 0.06], [o.s + o.w / 2, o.y + 0.28, -0.75], [o.s - o.w / 2, o.y + 0.28, -0.75]], graniteCut);
    });
    // ground floor: glass far back between battered piers, under a flat lintel
    const list = ground.map(([t, w]) => ({ s: T(t), w, y: 0.45, h: 3.28 }));
    const gs = Math.min(T(a0), T(end - 4.55)), ge = Math.max(T(a0), T(end - 4.55));
    G.face([[gs, 0], [ge, 0], [ge, Y.belt], [gs, Y.belt]], 0, granite, list.map(ringOf));
    list.forEach((o) => {
      blocks.push(o); const wide = o.w > 3;
      const back = north(o.s) ? 0.4 : 0.58, st = orders(G, o, 1, 0.08, 0.2, graniteCut);
      dress(G, { ...st.inner, reveal: back - 0.2, sash: { frame: sash, lights: wide ? [1, 1] : [1], transom: 0.78, bar: wide ? 0.26 : 0.1, panel: 0 } }, graniteCut, st.depth);
      G.box(o.s - o.w / 2, o.s + o.w / 2, 2.9, 3.06, -back, -0.1, graniteCut);
      if (wide) { G.box(o.s - 0.15, o.s + 0.15, 0.45, 3.73, -back, -0.12, graniteCut); }
      G.poly([[o.s - o.w / 2, 0.32, 0.36], [o.s + o.w / 2, 0.32, 0.36], [o.s + o.w / 2, 0.48, -back], [o.s - o.w / 2, 0.48, -back]], graniteCut);
      G.rect(o.s - o.w / 2, o.s + o.w / 2, 0, 0.32, 0.36, granitePale);
    });
    if (!light) rock(G, gs + 0.05, ge - 0.05, 3.75, 4.27, 0, 1, []);
    // the piers' feet: three rough courses standing out, a smooth stone hollowed back, rough courses again
    const edges = list.map((o) => [o.s - o.w / 2, o.s + o.w / 2]).sort((a, b) => a[0] - b[0]);
    let s = gs; const feet = []; for (const [p, q] of edges) { feet.push([s, p]); s = q; } feet.push([s, ge]);
    for (const [p, q] of feet) if (q - p > 0.1) {
      G.moulding(p, q, light ? [[0, 0.44], [0.3, 0.36], [1.85, 0.36], [2.5, 0.12], [2.82, 0]] : [[0, 0.44], [0.3, 0.44], [0.31, 0.3], [1.84, 0.3], [1.85, 0.37], [1.95, 0.355], [2.25, 0.225], [2.55, 0.105], [2.74, 0.05], [2.8, 0.045], [2.81, 0]], light ? graniteCut : mat('#c6bdb1', CUT));
      if (!light) { rock(G, p, q, 0.32, 1.84, 0.3, 3, []); rock(G, p, q, 2.83, 3.72, 0, 1, [], 1); }
    }
  });
  /** Rock-faced stones laid over a stretch of wall, clear of the openings. */
  function rock(W, p, q, y0, y1, z, rows, holes, phase = 0, lines = null, run = 1, upper = [p, q]) {
    // broad courses with a thin one laid in after every second, as the entrance photograph shows them
    const size = Array.from({ length: rows }, (_, r) => (rows > 3 && (r + phase) % 3 === 2 ? 0.5 : rows > 3 ? 1.2 : 1)), all = size.reduce((a, b) => a + b, 0);
    const beds = lines ? lines.slice() : [y0]; if (!lines) size.forEach((v) => beds.push(beds[beds.length - 1] + v * (y1 - y0) / all));
    // over a round arch the crown is turned in radial stones up to the nearest course line; the courses are cut to the curve below it
    const fans = holes.filter((o) => o.head === 'round').map((o) => {
      const R0 = o.w / 2, yc = o.y + o.h - R0, want = R0 * Math.sin(deg(60)), foot = beds.reduce((a, b) => (Math.abs(b - yc - want) < Math.abs(a - yc - want) ? b : a)) - yc, top = beds.find((b) => b > yc + R0 + 0.5) ?? y1, t0 = Math.asin(Math.min(0.97, foot / R0));
      return { o, R0, yc, t0, top, half: (y) => (y >= top - 1e-4 ? 0 : y <= yc ? R0 : y - yc <= foot + 1e-4 ? Math.sqrt(Math.max(0, R0 * R0 - (y - yc) ** 2)) + 0.03 : (y - yc) / Math.tan(t0)) };
    });
    for (const { o, R0, yc, t0, top } of fans) {
      const n = Math.round((Math.PI - 2 * t0) * (R0 + 0.3) / 0.4), pt = (r, t) => [o.s + r * Math.cos(t), yc + r * Math.sin(t)];
      for (let i = 0; i < n; i++) { const a = t0 + (Math.PI - 2 * t0) * i / n, b = t0 + (Math.PI - 2 * t0) * (i + 1) / n, c = [pt(R0 + 0.01, a), pt((top - yc) / Math.sin(a), a), pt((top - yc) / Math.sin(b), b), pt(R0 + 0.01, b)], m = [0, 1].map((j) => c.reduce((v, q) => v + q[j], 0) / 4), zt = z + 0.055 + 0.01 * (i * 5 % 4);
        const at = (e, d) => c.map((q) => [q[0] + (m[0] - q[0]) * e, q[1] + (m[1] - q[1]) * e * 0.4, d]), f = at(0.03, z + 0.03), t = at(0.16, zt), tint = rocks[(i * 7 + 2) % 5];
        for (let j = 0; j < 4; j++) { const h = (j + 1) % 4; W.poly([[...c[j], z], [...c[h], z], f[h], f[j]], tint); W.poly([f[j], f[h], t[h], t[j]], tint); }
        W.poly(t, tint); }
    }
    for (let r = 0; r < rows; r++) {
      const y = beds[r], h = beds[r + 1] - y, mid = y + h / 2; let runs = [[p, q, ...upper]];     // ends at the lower bed, then at the upper
      const cut = (s, lo, hi) => { runs = runs.flatMap(([a, b, c, d]) => [[a, Math.min(b, s - lo), c, Math.min(d, s - hi)], [Math.max(a, s + lo), b, Math.max(c, s + hi), d]].filter(([a2, b2, c2, d2]) => b2 - a2 + d2 - c2 > 0.24 && b2 > a2 && d2 > c2)); };
      for (const o of holes) {
        if (mid < o.y - 0.1) continue;
        const fan = fans.find((g) => g.o === o);
        if (fan) { if (mid < fan.top) cut(o.s, fan.half(y), mid + h < fan.top ? fan.half(y + h) : fan.half(y + h - 0.002)); } else if (mid < o.y + o.h + 0.02) cut(o.s, o.w / 2, o.w / 2);
      }
      for (const [a0, b0, a1, b1] of runs) {
        // laid out square between the means of the ends, then drawn to them
        const a = (a0 + a1) / 2, b = (b0 + b1) / 2, n = Math.max(1, Math.round((b - a) / run / (1.55 + 0.45 * ((r * 7 + phase) % 3)))), shift = (r % 2 ? 0.28 : -0.18) * (b - a) / n;
        const P = (pts, m) => W.poly(pts.map(([x, v, d]) => { const t = (v - y) / h * 2 - 1, k = Math.min(1, Math.max(0, (x - a) / Math.max(0.01, Math.min((b - a) / n, 1.4)))), g = Math.min(1, Math.max(0, (b - x) / Math.max(0.01, Math.min((b - a) / n, 1.4)))); return [x + t * ((a1 - a0) / 2 * (1 - k) + (b1 - b0) / 2 * (1 - g)), v, d]; }), m);
        for (let i = 0; i < n; i++) {
          const x0 = i ? a + i * (b - a) / n + (n > 1 ? shift : 0) : a, x1 = i < n - 1 ? a + (i + 1) * (b - a) / n + (n > 1 ? shift : 0) : b;
          // a block split off square, swelling to an off-centre ridge; no two stand out alike
          const k = (i * 13 + r * 29 + phase * 7) % 11, tint = rocks[k % 5], g = 0.008, v = Math.min(0.02, h * 0.06), L = x1 - x0, e = Math.min(0.11, h * 0.22), zs = z + 0.02, zi = z + Math.min(0.035 + 0.006 * (k * 3 % 7), h * 0.16), zt = z + Math.min(0.07 + 0.0065 * (k * 5 % 8), h * 0.28);
          const f = [[x0 + g, y + v, zs], [x1 - g, y + v, zs], [x1 - g, y + h - v, zs], [x0 + g, y + h - v, zs]], j0 = 0.4 + 0.02 * (k % 6), u = Math.min(e * 1.2, L * 0.3);
          const t = [[x0 + u * 0.8, y + e * 0.8, zi + 0.012], [x1 - u * 0.7, y + e * 0.7, zi + 0.014], [x1 - u, y + h - e, zi], [x0 + u * 0.7, y + h - e * 0.8, zi]], m0 = [x0 + L * (0.2 + 0.02 * (k % 5)), y + h * j0, zt], m1 = [x1 - L * (0.18 + 0.03 * (k % 4)), y + h * (j0 + 0.06 - 0.02 * (k % 7)), zt - 0.01 * (k % 3)];
          const c1 = [x0 + L * (0.3 + 0.02 * (k % 4)), y + e * (0.35 + 0.1 * (k * 7 % 8)), zi + 0.01], c2 = [x1 - L * (0.25 + 0.03 * (k % 3)), y + e * (0.3 + 0.1 * (k * 3 % 9)), zi + 0.012];   // the broken lower edge
          for (let j = 0; j < 4; j++) { const q = (j + 1) % 4; P([[f[j][0], f[j][1], z], [f[q][0], f[q][1], z], f[q], f[j]], tint); if (j) P([f[j], f[q], t[q], t[j]], tint); }
          P([f[0], f[1], t[1], c2, c1, t[0]], under); P([t[0], c1, m0], tint); P([c1, c2, m1, m0], tint); P([c2, t[1], m1], tint); P([t[2], t[3], m0, m1], tint); P([t[1], t[2], m1], tint); P([t[3], t[0], m0], tint);
        }
      }
    }
  }
  if (!light) sides((T, k) => {
    const s0 = Math.min(T(a0), T(end)), s1 = Math.max(T(a0), T(end)), c = T(corner);
    for (const [p, q] of s0 < c && c < s1 ? [[s0, c], [c, s1]] : [[s0, s1]]) rock(G, p, q, B0 + 0.1, TOP - 0.2, 0, 10, blocks.filter((o) => o.y > 4 && o.s > p && o.s < q), k + 2);
  });
  // belt, coping, and the bowls that carry the turrets
  sides((T) => {
    const s0 = Math.min(T(a0), T(end)), s1 = Math.max(T(a0), T(end));
    G.moulding(s0, s1, [[Y.belt - 0.3, 0], [Y.belt - 0.26, 0.07], [Y.belt - 0.16, 0.07], [Y.belt - 0.13, 0.15], [Y.belt + 0.02, 0.17], [Y.belt + 0.05, 0.1], [Y.belt + 0.12, 0.02]], graniteCut);
    G.moulding(s0, s1, [[Y.cope - 0.3, 0], [Y.cope - 0.2, 0.12], [Y.cope - 0.02, 0.2], [Y.cope + 0.1, 0.18], [Y.cope + 0.14, -0.6]], graniteCut);
  });
  for (const k of [1, -1]) C.forEach(([u, v0], i) => {
    const v = k > 0 ? v0 : 2 * MID - v0;
    const away = i === 2 ? 2.77 : 2.55, ringAt = (j) => { const t = (j + 0.3) / 5.6; return Math.hypot(away, 2.1 * Math.sqrt(1 - (1 - t) ** 2)); };
    // six rings, each standing out past the one below, drawn in to the window's head; then two rough courses
    const prof = [[away - 0.1, 7.66], ...[0, 1, 2, 3, 4, 5].flatMap((j) => [[ringAt(j) - 0.04, 7.68 + j * 0.215], [ringAt(j), 7.73 + j * 0.215], [ringAt(j), 7.84 + j * 0.215]]), [3.38, 8.98], [3.42, 9.04], [3.42, 10.1], [3.62, 10.16], [3.64, 10.42], [3.3, 10.5]];
    if (light) turned(u, v, [[away - 0.1, 7.66], [3.2, 8.5], [3.42, 9.1], [3.62, 10.16], [3.64, 10.42], [3.3, 10.5]], graniteCut, 10);
    else prof.slice(1).forEach((q, j) => turned(u, v, [prof[j], q], q[0] - prof[j][0] > 0.05 && j < 14 ? under : graniteCut, 48));   // the undersides stay sooty
    kit.fine(() => { const rb = ringAt(4); for (let a = 0; a < 360; a += 4) { const d = deg(a), x = u + (rb + 0.03) * Math.cos(d), z = v + (rb + 0.03) * Math.sin(d); if (x < -0.02 && (k > 0 ? z < -0.02 : z > 2 * MID + 0.02)) continue; if (x < -29.3) continue; kit.box(x, z, 0.1, 0.1, 8.6, 8.7, graniteCut, { deg: a }); }
      const [p, q] = [[-49, 49], [-38, 128], [50, 130]][i], T = kit.wall(k > 0 ? arc(u, v, 3.42, p, Math.min(q, 126), 12) : arc(u, v, 3.42, -Math.min(q, 126), -p, 12)); rock(T, 0, T.length, 9.06, 10.1, 0, 2, [], i); });
  });

  /* ---- the porch across the court ---- */
  const X = kit.wall([[0.02, 2 * MID - IN], [0.02, IN]]), c = X.length / 2, half2 = X.length / 2;
  // The arch, measured on both entrance pictures: its sides rise straight to 5.02 m, and the curve over them rises 0.95 m less than half its width.
  const RO = 4.66, YS = 5.02, YT = 4.42, CAP = 3.81, FACE = 4.8, LESS = 0.95, arched = (r, a) => [r * Math.cos(a), YS + (r - LESS) * Math.sin(a)];
  // the beds beside the arch: four tall courses, a thin one level with the windows' transom, and a tall one; the pedestals' joints meet them
  const COURSES = [0.41, 1.08, 1.7, 2.28, 2.86, 3.11, 3.8];
  const past = (x, y, r) => (y < YS ? Math.abs(x) - r : (Math.hypot(x / r, (y - YS) / (r - LESS)) - 1) * (r - 0.5));      // how far outside the curve of half-width r
  const wins = [-1, 1].flatMap((k) => [{ s: c + k * side[0], w: side[1], y: 5.0, h: 2.95 }, { s: c + k * side[0], w: side[1], y: 0.6, h: 3.2 }]);
  // the jambs splay from a little over the springing; cut the wall square there, behind the ring and the pedestals
  const hole = [[c - 5.06, 0.002], [c + 5.06, 0.002], [c + 5.06, CAP], [c + 5, CAP], [c + 5, 4.45], [c + RO, 4.45], ...Array.from({ length: (light ? 8 : 24) + 1 }, (_, i) => arched(RO, Math.PI * i / (light ? 8 : 24))).map(([x, y]) => [c + x, y]), [c - RO, 4.45], [c - 5, 4.45], [c - 5, CAP], [c - 5.06, CAP]];
  X.face([[0, 0], [X.length, 0], [X.length, Y.cope], [0, Y.cope]], 0, granite, [hole, ...wins.map(ringOf)]);
  wins.forEach((o) => { const st = orders(X, o, 1, 0.05, 0.1, graniteCut); 
    if (o.y > 2 || light) dress(X, { ...st.inner, reveal: 0.35, sash: { frame: sash, lights: [1], transom: o.y < 2 ? 0.75 : 0 } }, graniteCut, st.depth);
    else { // one large pane under a stone transom, a low light over it
      const q = st.inner, d = st.depth - 0.33; dress(X, { ...q, reveal: 0.35, sash: { type: 'none' } }, graniteCut, st.depth); X.box(q.s - q.w / 2, q.s + q.w / 2, 2.76, 2.93, d - 0.05, -0.04, graniteCut, { bottom: graniteCut });
      for (const [a, b] of [[q.y, 2.76], [2.93, q.y + q.h]]) dress(X, { s: q.s, w: q.w, y: a, h: b - a, reveal: 0.02, sash: { frame: sash, lights: [1], panes: '1' } }, graniteCut, d); }
    X.poly([[o.s - o.w / 2, o.y - 0.02, 0.08], [o.s + o.w / 2, o.y - 0.02, 0.08], [o.s + o.w / 2, o.y + 0.16, -0.6], [o.s - o.w / 2, o.y + 0.16, -0.6]], graniteCut); });
  const work = light ? null : { spandrel: carving.spandrel({ w: 5.82, h: 4.4, y0: 4.8, gap: (x, y) => past(x, y, RO + 0.42), round: [4.9, 8.2, 0.76] }), panel: carving.panel(), hem: carving.hem(), leaves: carving.mirrored(), vine: carving.vine(), bracket: carving.bracket(), stone: carving.roughStone() };
  const sheet = work && Object.fromEntries(Object.entries(work).map(([n, q]) => [n, kit.figure(q.w, q.h, q.paint(n === 'leaves' || n === 'vine' || n === 'stone' ? carving.DIM : carving.STONE), { res: q.res })]));
  const K = 6.2;            // the two pilasters, off the centre line
  kit.fine(() => {
    for (const k of [-1, 1]) {
      const p = k < 0 ? 0.05 : c + K + 0.4, q = k < 0 ? c - K - 0.4 : X.length - 0.05;
      const own = wins.filter((o) => o.s > p && o.s < q);
      const up = own.filter((o) => o.y > 4), low = own.filter((o) => o.y < 4), head = up[0].y + up[0].h, lintel = (o, t) => [{ s: o.s, w: o.w + 0.6, y: o.y + o.h, h: t }];
      rock(X, p, q, Y.belt + 0.2, head, 0, 7, up); rock(X, p, q, head, head + 0.52, 0, 1, lintel(up[0], 0.52)); rock(X, p, q, head + 0.52, 9.24, 0, 2, [], 1);
      const [l, e] = k < 0 ? [p, c - 4.95] : [c + 4.95, q], far = (x) => x + k * 0.14; rock(X, l, e, 0.41, 3.8, 0.03, 6, low, 1, COURSES); 
      // over the pedestal the two rough courses run right in to the carved band, cut to its slant
      const course = (y0, y1, z, out, d0, d1, holes) => (k < 0 ? rock(X, out, c - d0, y0, y1, z, 1, holes, 0, null, 1, [out, c - d1]) : rock(X, c + d0, out, y0, y1, z, 1, holes, 0, null, 1, [c + d1, out]));
      course(3.8, 4.33, 0.04, k < 0 ? l : e, 4.93, 4.7, lintel(low[0], 0.53)); course(4.33, FACE, 0.02, c + k * (K + 0.4), 4.672, RO, []);
      for (const [o, t, z] of [[up[0], 0.52, 0], [low[0], 0.53, 0.03]]) rock(X, o.s - o.w / 2 - 0.3, o.s + o.w / 2 + 0.3, o.y + o.h, o.y + o.h + t, z, 1, [], 3, null, 4);   // one great lintel stone
    }
    rock(X, 0.05, X.length - 0.05, 9.46, 10.1, 0.02, 2, [], 0, null, 2.2);
  });
  for (const [p, q] of [[0, c - K - 0.4], [c + K + 0.4, X.length]]) X.moulding(p, q, [[Y.belt - 0.3, 0], [Y.belt - 0.26, 0.07], [Y.belt - 0.16, 0.07], [Y.belt - 0.13, 0.15], [Y.belt + 0.02, 0.17], [Y.belt + 0.05, 0.1], [Y.belt + 0.12, 0.02]], graniteCut);
  X.moulding(0, X.length, [[9.29, 0], [9.33, 0.1], [9.41, 0.1], [9.45, 0]], graniteCut);
  X.moulding(0, X.length, light ? [[Y.cope - 0.25, 0], [Y.cope, 0.2], [Y.cope + 0.12, 0.18], [Y.cope + 0.16, -0.7]] : [[Y.cope - 0.25, 0], [Y.cope - 0.21, 0.07], [Y.cope - 0.13, 0.07], [Y.cope - 0.1, 0.03], [Y.cope - 0.04, 0.05], [Y.cope + 0.01, 0.2], [Y.cope + 0.11, 0.2], [Y.cope + 0.16, -0.7]], graniteCut);
  kit.fine(() => { X.rect(0, X.length, 9.2, 9.29, 0.03, graniteDark); for (let x = 0.02; x < X.length - 0.05; x += 0.085) X.poly([[x, 9.215, 0.05], [x + 0.05, 9.215, 0.05], [x + 0.065, 9.285, 0.08], [x + 0.015, 9.285, 0.08]], graniteCut); });
  // ornamented spandrels with a rough roundel each side
  for (const k of [-1, 1]) {
    const s = c + k * 4.9, y = 8.2;
    kit.at(X.point(s, 0, 0.02)[0], X.point(s, 0, 0.02)[1], 0, () => {
      const turn = (r0, r1, z0, z1, m, n = light ? 10 : 24) => { for (let i = 0; i < n; i++) { const a = 2 * Math.PI * i / n, b = 2 * Math.PI * (i + 1) / n; kit.quad([z0, r0 * Math.cos(a), y + r0 * Math.sin(a)], [z0, r0 * Math.cos(b), y + r0 * Math.sin(b)], [z1, r1 * Math.cos(b), y + r1 * Math.sin(b)], [z1, r1 * Math.cos(a), y + r1 * Math.sin(a)], m); } };
      turn(0.75, 0.73, 0, 0.1, graniteCut); turn(0.73, 0.68, 0.1, 0.12, graniteCut); turn(0.68, 0.665, 0.12, 0.05, graniteDark); turn(0.665, 0.64, 0.05, 0.085, graniteCut); turn(0.64, 0.6, 0.085, 0.085, graniteCut); turn(0.6, 0.57, 0.085, 0.01, graniteDark); if (light) turn(0.57, 0.001, 0.02, 0.05, rocks[1], 10);
    });
    kit.fine(() => {
      lay(kit, work.spandrel, sheet.spandrel, (x, yy, z) => X.point(c + k * x, yy + 4.8, 0.014 + z), { step: 0.08, flip: k < 0, keep: (x, yy) => past(x, yy + 4.8, RO + 0.34) > 0 && Math.hypot(x - 4.9, yy + 4.8 - y) > 0.62 });
      lay(kit, work.stone, sheet.stone, (x, yy, z) => X.point(s + k * (x - work.stone.w / 2), y + yy - work.stone.h / 2, 0.02 + z), { step: 0.1, flip: k < 0, keep: (x, yy) => Math.hypot(x - work.stone.w / 2, yy - work.stone.h / 2) < 0.62 });
    });
    // pilaster on its corbel
    const p = c + k * K;
    X.box(p - 0.38, p + 0.38, Y.belt - 0.1, Y.cope + 0.05, 0, 0.22, granite);
    kit.fine(() => { const T = kit.wall([[p - 0.38, 0], [p - 0.38, 0.22], [p + 0.38, 0.22], [p + 0.38, 0]].map(([a, z]) => X.point(a, 0, z).slice(0, 2)));
      for (const [a, b] of [[0, 0.22], [0.22, 0.98], [0.98, 1.2]]) { rock(T, a, b, Y.belt + 0.12, 9.25, 0, 11, []); rock(T, a, b, 9.48, 10.1, 0, 2, []); } });
    // the bracket under it: two rows of leaves drawing in to a moulded foot
    X.box(p - 0.45, p + 0.45, 4.6, 4.72, 0, 0.45, graniteCut, { bottom: graniteCut }); X.box(p - 0.33, p + 0.33, 4.2, 4.6, 0, 0.29, granite);
    for (const [h, z, a, b] of [[0.35, 0.32, 4.17, 4.24], [0.3, 0.27, 4.1, 4.17], [0.32, 0.29, 4.04, 4.1], [0.25, 0.23, 3.95, 4.04], [0.17, 0.17, 3.84, 3.95]]) X.box(p - h, p + h, a, b, 0, z, graniteCut, { bottom: graniteCut });
    kit.fine(() => {
      const wide = (q) => 0.32 + 0.1 * (q / 0.36) ** 1.4, out = (q) => 0.29 + 0.13 * (q / 0.36) ** 1.4;
      lay(kit, work.bracket, sheet.bracket, (x, q, z) => X.point(p + (x / 0.4 - 1) * (wide(q) + z * Math.abs(x / 0.4 - 1)), 4.24 + q, out(q) + z), { step: 0.04 });
      for (const q0 of [-1, 1]) lay(kit, work.bracket, sheet.bracket, (x, q, z) => X.point(p + q0 * (wide(q) + z), 4.24 + q, (x / 0.32) * out(q)), { x1: 0.32, step: 0.04, flip: q0 < 0 });
    });
    X.moulding(p - 0.42, p + 0.42, [[9.29, 0.2], [9.35, 0.32], [9.45, 0.3], [9.47, 0.2]], graniteCut); { const T = kit.wall([[p - 0.4, 0], [p - 0.4, 0.22], [p + 0.4, 0.22], [p + 0.4, 0]].map(([a, z]) => X.point(a, 0, z).slice(0, 2))); T.moulding(0, T.length, light ? [[Y.cope - 0.25, 0], [Y.cope, 0.15], [Y.cope + 0.12, 0.15], [Y.cope + 0.16, 0]] : [[Y.cope - 0.25, 0], [Y.cope - 0.21, 0.05], [Y.cope - 0.13, 0.05], [Y.cope - 0.1, 0.02], [Y.cope - 0.04, 0.04], [Y.cope + 0.01, 0.15], [Y.cope + 0.11, 0.15], [Y.cope + 0.16, 0]], graniteCut); }
    X.box(p - 0.42, p + 0.42, Y.cope + 0.12, 11.5, -0.42, 0.24, granitePale, { back: true });
    { const T = kit.wall([[p - 0.42, -0.42], [p - 0.42, 0.24], [p + 0.42, 0.24], [p + 0.42, -0.42]].map(([a, z]) => X.point(a, 0, z).slice(0, 2)), { closed: true }); T.moulding(0, T.length, light ? [[11.44, 0], [11.5, 0.13], [11.6, 0.13], [11.66, -0.42]] : [[11.4, 0], [11.42, 0.03], [11.46, 0.05], [11.5, 0.12], [11.52, 0.14], [11.6, 0.14], [11.62, 0.1], [11.67, -0.42]], graniteCut, { caps: false }); }
  }
  // the arch: a plain ring of voussoirs, a broad carved soffit drawing in, and a plain inner arch
  const NS = light ? 10 : 36, RI = 3.65, Z = [0.06, -0.1, -1.33, -2.62];
  // `a` runs 0 to pi evenly along the stone: up one side from YT, round the head, down the other
  const LEG = YS - YT, steps = [0]; for (let i = 1; i <= 400; i++) { const [p, q] = [arched(4.2, Math.PI * (i - 1) / 400), arched(4.2, Math.PI * i / 400)]; steps.push(steps[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1])); }
  const ALONG = steps[400] + 2 * LEG;
  const at = (r, a, z) => {
    const l = a / Math.PI * ALONG, side = l < LEG ? 1 : l > ALONG - LEG ? -1 : 0; let x = side * r, y = YT + Math.min(l, ALONG - l);
    if (!side) { const t = l - LEG; let i = 1; while (i < 400 && steps[i] < t) i++; [x, y] = arched(r, Math.PI * (i - 1 + (t - steps[i - 1]) / (steps[i] - steps[i - 1])) / 400); }
    const q = X.point(c + x, 0, z, 0); return [q[0], q[1], y];
  };
  const sweep = (r0, z0, r1, z1, m, n = NS, cut = 0) => { for (let i = 0; i < n; i++) { const a = Math.max(cut, Math.PI * i / n), b = Math.min(Math.PI - cut, Math.PI * (i + 1) / n); if (b <= a) continue; kit.quad(at(r0, a, z0), at(r1, a, z1), at(r1, b, z1), at(r0, b, z0), m); } };
  // the ring's smooth face ends level with the foot of the spandrel carving; rough stone carries on below it
  const END = (FACE - YT) / ALONG * Math.PI;
  sweep(RO + 0.42, Z[0], RO, Z[0], graniteCut, NS, END); sweep(RO + 0.42, 0, RO + 0.42, Z[0], graniteCut, NS, END); sweep(RO, Z[0], RO - 0.06, Z[1], graniteCut, NS, light ? 0 : END);
  sweep(RO - 0.06, Z[1], RI, Z[2], graniteCut); sweep(RI, Z[2], RI, Z[3], graniteCut);
  kit.fine(() => {
    // the soffit's carving: a winding stem in each edge band and mirrored leaves in the broad one, plain fillets between
    const dr = RI - (RO - 0.06), dz = Z[2] - Z[1], LN = Math.hypot(dr, dz), on = (x, t, d) => at(RO - 0.06 + (dr * t + d * dz) / LN, x / ALONG * Math.PI, Z[1] + (dz * t - d * dr) / LN), round = ALONG, v = work.vine, m = work.leaves;
    const x0 = 0, vh = 0.305, mh = 0.725, t1 = 0.035 + vh, t2 = LN - 0.035 - vh, mid = (t1 + t2 - mh) / 2;
    lay(kit, v, sheet.vine, (x, y, z) => on(x, 0.035 + y * vh / v.h, 0.005 + z), { x0, x1: round - x0, step: 0.075, stepY: 0.06, flip: true }); lay(kit, v, sheet.vine, (x, y, z) => on(x, LN - 0.035 - y * vh / v.h, 0.005 + z), { x0, x1: round - x0, step: 0.075, stepY: 0.06 });
    lay(kit, m, sheet.leaves, (x, y, z) => on(x, mid + y * mh / m.h, 0.005 + z), { x0, x1: round - x0, step: 0.085, flip: true });
    for (const [a, b] of [[0, 0.035], [t1, mid], [mid + mh, t2], [LN - 0.035, LN]]) for (let k = 0; k < 36; k++) { const p = x0 + (round - 2 * x0) * k / 36, q = x0 + (round - 2 * x0) * (k + 1) / 36, c2 = (a + b) / 2; for (const [e, f, g, h] of [[a, c2, 0, 0.045], [c2, b, 0.045, 0]]) kit.quad(on(p, e, g), on(p, f, h), on(q, f, h), on(q, e, g), graniteCut); }
    // the ring's joints: stones of half a metre up the sides, narrow ones of uneven width over the head
    const wide = [0.3, 0.23, 0.36, 0.27, 0.4, 0.22, 0.33, 0.26, 0.37, 0.29];
    for (const [side, from, end] of [[1, 0, ALONG / 2], [-1, 4, ALONG / 2 - 0.2]]) for (let l = 0, i = from; l < end; i++) {
      const g = l / ALONG, a = (side > 0 ? l : ALONG - l) / ALONG * Math.PI; if (l > 0.5) kit.bar(at(RO + 0.01, a, Z[0] + 0.004), at(RO + 0.41, a, Z[0] + 0.004), 0.008, graniteDark, 3);
      l += (g < 0.2 ? 0.5 : g < 0.28 ? 0.42 : wide[i % 10]) / 1.14;
    }
    // joints of the plain arch within
    for (let i = 0; i <= 17; i++) { const a = Math.PI * i / 17; kit.bar(at(RI - 0.004, a, Z[2]), at(RI - 0.004, a, Z[3]), 0.008, graniteDark, 3); }
  });
  // splayed pedestals under the springing
  // the pedestal's face sweeps out at the foot, height and distance from the wall behind, until it sits on the base course; its
  // ends are cut by the planes of the street front and of the jamb
  const FOOT = [[0.38, 0.36], [0.42, 0.335], [0.5, 0.285], [0.6, 0.238], [0.74, 0.193], [0.9, 0.155], [1.03, 0.132], [1.13, 0.12]];
  const slant = (d, [e, z]) => { const a = [5.019 - 0.7405 * d, 0.672 * d], t = z === undefined ? (a[0] - e) / 0.672 : (a[1] - z) / 0.7405; return [a[0] - 0.672 * t, a[1] - 0.7405 * t]; };   // where the face at distance d meets the jamb (offset e), or the front (depth z)
  for (const k of [-1, 1]) {
    // the pedestal's frame stands 12 cm out from this wall, and carries the foot of the soffit
    // (two walls, splay and jamb: one wall would mitre the frame back at the corner between them)
    const wallOf = (q) => kit.wall((k < 0 ? q : q.reverse()).map(([z, d]) => [0.02 + z, MID + k * d])), J = wallOf(light ? [[0.08, 4.93], [Z[2], RI]] : [[0, 5.019], [-1.411, 3.739]]), jamb = wallOf([[Z[2], RI], [-2.65, RI]]), face = J.length;
    J.rect(0, J.length, 0, CAP, 0, graniteCut); jamb.rect(0, jamb.length, 0, YT, 0, graniteCut);
    // the soffit turns down onto the pedestal's cap to meet the frame, in one surface; outside it stands the bed of the rough courses
    const on = (d, z, y) => X.point(c + k * d, y, z), put = (...q) => kit.quad(...(k < 0 ? q : q.reverse()), graniteCut), both = (q, m) => { const t = q.map(([d, z, y]) => on(d, z, y)); for (const w of [t, t.slice().reverse()]) if (t.length === 3) kit.tri(...w, m); else kit.quad(...w, m); }, turn = (q) => on(...q, YT);
    const ring = [[RO + 0.42, 0], [RO + 0.42, Z[0]], [RO, Z[0]], [RO - 0.06, Z[1]], [RI, Z[2]]], sill = [[RO + 0.42, 0], [RO + 0.42, 0.08], [4.93, 0.08], [4.9, 0.047], [RI, Z[2]]];
    if (light) X.poly([[RO + 0.42, FACE], [RO + 0.42, CAP], [4.93, CAP], [RO, YT], [RO, FACE]].map(([d, y]) => [c + k * d, y, y < 4 ? 0.08 : 0.06])[k > 0 ? 'slice' : 'reverse'](), granite);
    else {
      both([[4.93, 0.06, CAP], [5.1, 0.04, CAP], [5.1, 0.04, 4.33], [4.7, 0.04, 4.33]], granite); both([[4.7, 0.04, 4.33], [5.1, 0.02, 4.33], [5.1, 0.02, FACE], [RO, 0.03, FACE]], granite); both([[4.7, 0.04, 4.33], [RO, 0.03, FACE], [RO, 0.03, YT]], granite);
      // the turn from the rough stone to the carved band, and the underside of the ring's face
      both([[4.93, 0.06, CAP], [RO, 0.03, YT], [RO - 0.06, Z[1], YT], [4.9, 0.047, CAP]], granite); both([[RO, 0.03, YT], [RO, 0.03, FACE], [RO - 0.06, Z[1], FACE], [RO - 0.06, Z[1], YT]], granite);
      both([[RO + 0.42, 0, FACE], [RO + 0.42, Z[0], FACE], [RO, Z[0], FACE], [RO, 0, FACE]], graniteCut); both([[RO, Z[0], FACE], [RO - 0.06, Z[1], FACE], [RO, 0, FACE]], graniteCut);
    }
    for (let i = light ? 2 : 3; i < 4; i++) for (let j = 0, n = i === 3 && !light ? 6 : 1; j < n; j++) { const mix = (q, t) => [0, 1].map((e) => q[i][e] + (q[i + 1][e] - q[i][e]) * t); put(turn(mix(ring, j / n)), on(...mix(sill, j / n), CAP), on(...mix(sill, (j + 1) / n), CAP), turn(mix(ring, (j + 1) / n))); }
    for (const q of [[RO + 0.42, 0], [RO + 0.42, 0.08], [4.93, 0.08], [4.93, 0]].map(([d, z]) => on(d, z, CAP)).reduce((l, p, i, all) => (i ? l : [all, all.slice().reverse()]), 0)) kit.quad(...q, graniteCut);   // the little return under it
    /** A place on that soffit: t from front to back, e from the cap up to the arch, z out of it. */
    const last = (t, e, z) => { const q = [0, 1].map((i) => sill[3][i] + (sill[4][i] - sill[3][i]) * t), w = [0, 1].map((i) => ring[3][i] + (ring[4][i] - ring[3][i]) * t); return on(q[0] + (w[0] - q[0]) * e - 0.75 * z, q[1] + (w[1] - q[1]) * e + 0.66 * z, CAP + (YT - CAP) * e); };
    // the pedestal's edge behind the rough courses, and the swelling foot with its end in the jamb's plane
    { const q = light ? [[0, 0.12], [CAP, 0.12]] : [...FOOT, [CAP, 0.12]];
      for (let i = 0; i < q.length - 1; i++) { const [[y0, t0], [y1, t1]] = [q[i], q[i + 1]], [f0, f1, b0, b1] = [slant(t0, [0, 0.08]), slant(t1, [0, 0.08]), slant(t0, [RI]), slant(t1, [RI])];
        put(on(5.07, 0, y0), on(...f0, y0), on(...f1, y1), on(5.07, 0, y1));
        if (!light && i < q.length - 2) { put(on(...f0, y0), on(...b0, y0), on(...b1, y1), on(...f1, y1)); put(on(...b0, y0), on(RI, Z[2], y0), on(RI, Z[2], y1), on(...b1, y1)); } } }
    const s = face / 2;
    
    const [l, h] = [0, face], P = { b: 1.5, t: 3.53, w: 0.69 };
    if (light) { J.box(s - 0.62, s + 0.62, 1.3, 3.55, 0, 0.05, graniteCut); continue; }
    // the frame stands out round the panel
    for (const [a, b, y0, y1] of [[l, h, 1.12, P.b], [l, h, P.t, CAP], [l, s - P.w, P.b, P.t], [s + P.w, h, P.b, P.t]]) J.box(a, b, y0, y1, 0, 0.12, graniteCut);
    // a moulded frame, stepping in to the carved panel
    for (const [d, e, z, m] of [[0, 0.035, 0.03, graniteDark], [0.035, 0.085, 0.075, graniteCut], [0.085, 0.115, 0.02, graniteDark]]) for (const [a, b, y0, y1] of [[-P.w + d, P.w - d, P.b + d, P.b + e], [-P.w + d, P.w - d, P.t - e, P.t - d], [-P.w + d, -P.w + e, P.b + e, P.t - e], [P.w - e, P.w - d, P.b + e, P.t - e]]) J.box(s + a, s + b, y0, y1, 0, z, m);
    { const q = work.panel, kx = (2 * P.w - 0.23) / q.w, ky = (P.t - P.b - 0.23) / q.h; lay(kit, q, sheet.panel, (x, y, z) => J.point(s + (x - q.w / 2) * kx, P.b + 0.115 + y * ky, 0.006 + z), { step: 0.06 }); }
    // courses across the frame and the jamb
    for (const y of COURSES.slice(1, 6)) { for (const [a, b] of [[l, s - P.w], [s + P.w, h]]) J.rect(a, b, y, y + 0.014, 0.122, graniteDark); jamb.rect(0, jamb.length, y, y + 0.014, 0.003, graniteDark); }
    J.rect(l, h, CAP - 0.007, CAP + 0.007, 0.123, graniteDark);
    lay(kit, work.hem, sheet.hem, (x, y, z) => last(k < 0 ? x / work.hem.w : 1 - x / work.hem.w, y / work.hem.h, 0.006 + z), { step: 0.06 });
  }
  // the base course runs on round the pedestals
  for (const k of [-1, 1]) { const q = [[0.02, MID + k * 10.05], ...[slant(0.3, [0, 0]), slant(0.3, [RI + 0.05])].map(([d, z]) => [0.02 + z, MID + k * d]), [-2.62, MID + k * RI]], T = kit.wall(k < 0 ? q : q.reverse()); T.moulding(0, T.length, light ? [[0, 0.18], [0.5, 0.16], [0.54, -0.2]] : [[0, 0.16], [0.33, 0.16], [0.38, 0.12], [0.4, -0.14]], graniteCut); }
  kit.flat([[0.02, MID - 5], [0.02, MID + 5], [-1.35, MID + 3.74], [-2.6, MID + RI], [-2.6, MID - RI], [-1.35, MID - 3.74]], 0.06, graniteDark);
  // the iron and glass screen: three pairs of doors between narrow lights, two tiers of glass and the great lunette
  const D = kit.wall([[-2.62, MID - RI], [-2.62, MID + RI]]), m0 = RI, dv = [-RI, -2.68, -0.9, 0.9, 2.68, RI];
  const arcTop = (x) => YS + (RI - LESS - 0.05) * Math.sqrt(Math.max(0, 1 - (x / (RI - 0.05)) ** 2)), wood = mat('#211a16', F.signpaint), clear = (fr) => ({ type: 'plate', frame: fr });
  for (let i = 0; i < 5; i++) {
    const a = dv[i] + 0.09, b = dv[i + 1] - 0.09, door = i > 0 && i < 4, w = b - a, s = m0 + (a + b) / 2;
    if (door) for (const k of [-1, 1]) {   // a pair of doors, glass over a low panel
      const p = s + k * w / 4, h = w / 4 - 0.015;
      dress(D, { s: p, w: 2 * h - 0.22, y: 0.82, h: 1.95, reveal: 0.03, sash: clear(wood) }, wood, 0);
      for (const [x0, x1, y0, y1] of [[-h, -h + 0.11, 0.08, 2.93], [h - 0.11, h, 0.08, 2.93], [-h, h, 2.77, 2.93], [-h, h, 0.08, 0.82]]) D.box(p + x0, p + x1, y0, y1, -0.05, 0, wood);
      kit.fine(() => { D.box(p - h + 0.17, p + h - 0.17, 0.26, 0.68, 0, 0.025, wood); D.box(p - k * (h - 0.05) - 0.02, p - k * (h - 0.05) + 0.02, 1.15, 1.5, 0, 0.05, mat('#40382a', F.iron)); });
    } else { D.rect(m0 + a, m0 + b, 0.08, 0.95, -0.04, ironwork); dress(D, { s, w, y: 0.95, h: 2.0, reveal: 0.1, sash: clear(ironwork) }, ironwork, 0); kit.fine(() => { for (let x = m0 + a + 0.1; x < m0 + b; x += 0.16) D.box(x - 0.012, x + 0.012, 0.95, 2.95, -0.05, -0.02, ironwork); for (let y = 1.1; y < 2.9; y += 0.22) D.box(m0 + a, m0 + b, y - 0.012, y + 0.012, -0.05, -0.02, ironwork); }); }
    dress(D, { s, w, y: 3.07, h: 0.81, reveal: 0.08, sash: clear(ironwork) }, ironwork, 0);
    const o = { s, w: w - 0.04, y: 3.98, h: door ? 0.74 : 0.55, head: 'seg', rise: door ? 0.66 : 0.42 };
    D.face([[m0 + a, 3.96], [m0 + b, 3.96], [m0 + b, 4.86], [m0 + a, 4.86]], 0, ironwork, [ringOf(o)]); dress(D, { ...o, reveal: 0.08, sash: clear(ironwork) }, ironwork, 0);
    kit.fine(() => { for (let x = m0 + a + 0.1; x < m0 + b - 0.05; x += 0.17) boss(D, x, 4.77, 0.055, 0.0, ironwork); });
  }
  for (const y of [2.95, 3.88, 4.86]) D.box(0, D.length, y, y + 0.12, -0.05, 0.12, ironwork);
  for (const [i, x] of dv.entries()) { const t = i === 2 || i === 3 ? arcTop(x) : 4.95; D.box(m0 + x - 0.08, m0 + x + 0.08, 0, Math.min(t, 7.6), -0.08, 0.1, ironwork); if (i && i < 5) kit.lathe(D.point(m0 + x, 0, 0.12)[0], D.point(m0 + x, 0, 0.12)[1], [[0.06, 4.98], [0.17, 5.1], [0.07, 5.2], [0.09, 5.45], [0.02, 5.6]], ironwork, 8); }
  // the great lunette: its sheet runs on behind the stone, and the iron edge follows the arch
  dress(D, { s: m0, w: 8.2, y: 4.98, h: 3.1, head: 'seg', rise: 3.1, steps: 20, reveal: 0.06, sash: clear(ironwork) }, ironwork, -0.02);
  kit.fine(() => { for (let i = 0; i < 28; i++) { const [p, q] = [i, i + 1].map((j) => Math.PI * j / 28), e = (r, a) => { const [x, y] = arched(r, a); return [m0 + x, y, 0.02]; }; D.poly([e(RI - 0.09, p), e(RI + 0.01, p), e(RI + 0.01, q), e(RI - 0.09, q)], ironwork); } });
  D.sign({ text: '184', s: m0, y: 3.5, w: 0.62, h: 0.3, z: -0.06, color: '#7d786c' });
  D.sign({ text: 'METROPOLITAN', s: m0, y: 6.55, w: 1.45, h: 0.24, z: -0.08, color: '#a39c88' }); D.sign({ text: 'BANK', s: m0, y: 6.1, w: 0.95, h: 0.26, z: -0.08, color: '#a39c88' });
  D.sign({ text: 'BANK OF MONTREAL.', s: m0 - 1.79, y: 5.6, w: 1.45, h: 0.2, z: -0.08, color: '#6f6b60' });
  // the entrance hall seen through the glass: pale marble to the door heads, a beamed ceiling, the way on to the elevators
  { const marble = mat('#4a453d', CUT), plasterwork = mat('#37332b', CUT), b = -8.9, l = MID - RI, h = MID + RI, t = 7.9, e = kit.wall([[b, l], [b, h]]), m = e.length / 2;
    kit.quad([b, l, 0.07], [-2.62, l, 0.07], [-2.62, h, 0.07], [b, h, 0.07], mat('#3d3932', CUT)); kit.quad([b, l, t], [b, h, t], [-2.62, h, t], [-2.62, l, t], plasterwork);
    for (const [y0, y1, c] of [[0.07, 2.9, marble], [2.9, t, plasterwork]]) { kit.quad([b, l, y0], [b, l, y1], [-2.62, l, y1], [-2.62, l, y0], c); kit.quad([-2.62, h, y0], [-2.62, h, y1], [b, h, y1], [b, h, y0], c); }
    const way = { s: m, w: 3.4, y: 0.07, h: 4.4, head: 'round' };
    e.face([[0, 0.07], [e.length, 0.07], [e.length, t], [0, t]], 0, marble, [outline({ ...way, y: 0.08 })]); e.hood(way, { m: plasterwork, w: 0.3, out: 0.08 }); e.face(outline(way), -0.8, kit.M.dark);
    kit.fine(() => { for (let k = 1; k < 4; k++) kit.box(b + k * 1.55, MID, 0.28, 2 * RI, t - 0.35, t, plasterwork, { bottom: plasterwork }); }); }

  // the terrace over the entrance hall, its balustrade and the low skylight behind
  const Yt = Y.cope + 0.1;
  kit.flat([[-0.9, 2 * MID - IN], [-0.9, IN], [-7.5, IN], [-9.1, -18.8], [-9.1, 2 * MID + 18.8], [-7.5, 2 * MID - IN]], Yt, mat('#6f675f', F.ground));
  const stoneRail = mat('#857c72', CUT), railGround = mat('#57504a', CUT), rt = ['#8b8278', '#7f776d', '#938a80'].map((q) => mat(q, CUT));
  const rail = (p, q) => {
    X.box(p, q, Yt, Yt + 0.15, -0.34, 0.08, light ? graniteCut : railGround, { back: true }); X.box(p, q, 11.4, 11.44, -0.3, 0.03, railGround, { back: true }); X.box(p, q, 11.44, 11.52, -0.36, 0.13, stoneRail, { back: true });
    // tall stout shafts close together, beaded down the front, in a bed of leaves and with a leafy collar right under the rail
    const n = Math.max(1, Math.round((q - p) / (light ? 1.6 : 0.56)));
    for (let i = 0; i < n; i++) {
      const x = p + (i + 0.5) * (q - p) / n, [u, v] = X.point(x, 0, -0.12);
      if (light) { kit.box(u, v, 0.2, 0.2, Yt + 0.15, 11.4, graniteCut, { top: null }); continue; }
      kit.lathe(u, v, [[0.2, Yt + 0.14], [0.19, Yt + 0.22], [0.155, Yt + 0.27], [0.15, 11.17], [0.175, 11.2], [0.16, 11.24], [0.24, 11.4]], stoneRail, 9);
      for (let k = 0; k < 5; k++) { const a = Math.PI * (k / 5 - 0.4), cu = Math.cos(a), cv = Math.sin(a); kit.bar([u + 0.158 * cu, v + 0.158 * cv, Yt + 0.28], [u + 0.153 * cu, v + 0.153 * cv, 11.17], 0.024, k % 2 ? railGround : rt[2], 3); }
      for (let y = Yt + 0.34; y < 11.15; y += 0.08) boss(X, x, y, 0.026, 0.055, rt[2]);
      for (let k = -1; k <= 1; k++) scroll(X, x + k * 0.16, 11.33 - Math.abs(k) * 0.02, 0.075, 0.1 - Math.abs(k) * 0.08, rt[(i + k + 3) % 3], k < 0 ? -1 : 1, i % 5, 6);
      boss(X, x + 0.28, 11.36, 0.05, 0, rt[1]);
    }
    kit.fine(() => { for (let m = Math.round((q - p) / 0.17), i = 0; i < m; i++) { const x = p + (i + 0.5) * (q - p) / m; scroll(X, x, Yt + 0.1 + (i % 2) * 0.03, 0.095, 0.082, rt[i % 3], i % 2 ? 1 : -1, i % 5, 6); if (i % 2) leaf(X, x, Yt + 0.14, 0.15, 1.5, 0.05, rt[(i + 1) % 3], i % 4 === 1 ? 0.8 : -0.8); } });
  };
  rail(0.0, c - K - 0.42); rail(c - K + 0.42, c + K - 0.42); rail(c + K + 0.42, X.length);
  const sk = [[-8.0, MID - 5], [-3.0, MID - 5], [-3.0, MID + 5], [-8.0, MID + 5]];
  kit.prism(sk, Yt, Yt + 0.15, lead, { top: null }); kit.gable([sk[1][0], sk[1][1]].slice(), sk[2], sk[3], sk[0], Yt + 0.15, Yt + 0.62, mat('#5b686c', F.iron), { hip: 2 });
  kit.lathe(-5.5, MID, [[0.1, Yt + 0.58], [0.24, Yt + 1.0], [0.1, Yt + 1.35], [0.02, Yt + 1.7]], lead, 8);

  /* ---- the sign in the Metropolitan National Bank's window ---- */
  { const s = L + E(-8.7) + 0.15, w = 3.5, y0 = 5.62, y1 = 7.98, z = -0.89; const top = Array.from({ length: 9 }, (_, i) => [s + w / 2 - w * i / 8, y1 - 0.75 + 0.75 * Math.sin(Math.PI * i / 8)]);
    G.face([[s - w / 2, y0], [s + w / 2, y0], ...top], z, mat('#6f6d69', F.signpaint));
    G.sign({ lines: [{ text: 'METROPOLITAN', size: 0.72 }, { text: 'NATIONAL', size: 0.36 }, { text: 'BANK', size: 0.95 }, { text: 'CAPITAL TWO MILLIONS', size: 0.42 }], s, y: 6.62, w: 2.9, h: 1.85, z: z + 0.02, color: '#1f1e1c' }); }

  /* ---- Willard Hall's own door at the west end of the Monroe front ---- */
  { const s = L + N(-27.05), w0 = 4.5, x = (v) => s + v, zf = 0.42, Q = G, yS = 4.62, yA = 8.45, hg = 2.0;
    const door = { s, w: 3.3, y: 0.12, h: 4.25, head: 'round', steps: 24 };
    Q.face([[x(-w0 / 2), 0], [x(w0 / 2), 0], [x(w0 / 2), 5.1], [x(-w0 / 2), 5.1]], zf, rocks[1], [ringOf(door)]);
    // two slim raking stones stand free of the wall, with a tall dark light between them
    const tym = [[x(-1.6), 5.1], [x(1.6), 5.1], [x(0), yA - 0.35]];
    Q.face(tym, 0.2, mat('#3b3732', CUT)); 
    const rake = (k, a, b) => { const q = [[x(k * a[0]), a[1]], [x(k * b[0]), b[1]]]; return q; };
    for (const k of [-1, 1]) { const a = x(k * w0 / 2), zo = zf + 0.1;
      Q.poly(k > 0 ? [[a, 0, zf], [a, 0, 0], [a, 5.1, 0], [a, 5.1, zf]] : [[a, 0, 0], [a, 0, zf], [a, 5.1, zf], [a, 5.1, 0]], granite);
      const [o0, o1] = rake(k, [hg + 0.12, yS], [0, yA]), [i0, i1] = rake(k, [hg - 0.06, yS], [0, yA - 0.42]), f = [o0, o1, i1, i0]; if (k < 0) f.reverse();
      Q.poly(f.map((p) => [...p, zo]), graniteCut);
      for (const [p, q, flip] of [[o0, o1, k < 0], [i1, i0, k < 0]]) { const t = [[...p, zo], [...p, 0], [...q, 0], [...q, zo]]; Q.poly(flip ? t.reverse() : t, graniteCut); }
      // a round-headed post stands at the foot of each
      const [u, v] = Q.point(x(k * 2.05), 0, 0.3); kit.lathe(u, v, [[0.2, yS], [0.2, 5.95], [0.17, 6.1], [0.1, 6.2], [0.01, 6.24]], graniteCut, light ? 5 : 8);
    }
    Q.moulding(x(-w0 / 2), x(w0 / 2), [[4.98, zf], [5.02, zf + 0.06], [5.1, zf + 0.06], [5.14, 0]], graniteCut);
    kit.fine(() => { const [u, v] = Q.point(s, 0, 0.3); kit.lathe(u, v, [[0.1, yA - 0.1], [0.16, yA + 0.1], [0.08, yA + 0.22], [0.13, yA + 0.38], [0.01, yA + 0.55]], graniteCut, 7); });
    const st = orders(Q, door, light ? 1 : 3, light ? 0.3 : 0.12, light ? 0.3 : 0.1, graniteCut, zf);
    dress(Q, { ...st.inner, reveal: 0.3, sash: { type: 'door', frame: mat('#1c1613', F.signpaint), lights: [1, 1], solid: 0.5 } }, graniteCut, st.depth);
    kit.fine(() => rock(Q, x(-w0 / 2), x(w0 / 2), 0.1, 4.95, zf, 9, [{ ...door }], 2));
    { const a = Math.min(L + N(-24.89), L + end), b = Math.max(L + N(-24.89), L + end); G.face([[a, 0], [b, 0], [b, Y.belt], [a, Y.belt]], 0, granite, [ringOf({ ...door, y: 0.02, h: 4.35 })]); }
  }
  // the south end's ground floor is walled off by the strip along the alley
  G.rect(L - end, L - (end - 4.55), 0, Y.belt, 0, granite);
  strip(kit, rock);
}

/** The ten-foot strip along the alley: a low stone front set back from LaSalle, roofed up to the Temple's side. */
function strip(kit, rock) {
  const granite = kit.light ? rocks[0] : beds;
  const v0 = 2 * MID, v1 = v0 - 3.05, u1 = -4.7, u2 = -11.0;
  const S = kit.wall([[-29.44, v1], [u1, v1], [u1, v0]]), k = S.at[1];
  S.rect(k - 6.3, k, 5.0, 6.7, 0, common); S.rect(k, S.length, 0, 6.7, 0, granite);
  kit.fine(() => rock(S, k + 0.02, S.length - 0.02, 0.5, Y.belt - 0.45, 0, 9, [])); kit.fine(() => rock(S, k + 0.02, S.length - 0.02, Y.belt + 0.2, 6.5, 0, 4, []));
  S.moulding(k - 1.2, S.length, [[Y.belt - 0.4, 0], [Y.belt - 0.1, 0.14], [Y.belt + 0.06, 0.16], [Y.belt + 0.1, 0]], graniteCut); S.moulding(k - 6.3, S.length, [[6.5, 0], [6.6, 0.12], [6.75, 0.12], [6.78, -0.2]], graniteCut);
  const ws = Array.from({ length: 6 }, (_, i) => ({ s: 2.2 + i * 2.7, w: 1, y: 1.22, h: 2.08, reveal: 0.2, sash: { frame: sash }, sill: { h: 0.12, out: 0.08, m: graniteCut } })); if (kit.light) { S.rect(0, k, 0, 5.0, 0, common); ws.forEach((o) => S.rect(o.s - 0.5, o.s + 0.5, o.y, o.y + o.h, 0.01, kit.M.glass)); } else S.skin({ s0: 0, s1: k, y0: 0, y1: 5 }, common, ws);
  kit.quad([-29.44, v0, 0], [-29.44, v1, 0], [-29.44, v1, 5.0], [-29.44, v0, 5.0], common);
  kit.quad([u2, v1, 6.75], [u1, v1, 6.75], [u1, v0, 9.5], [u2, v0, 9.5], slate); kit.tri([u1, v1, 6.75], [u1, v0, 6.75], [u1, v0, 9.5], granite); kit.tri([u2, v0, 6.75], [u2, v1, 6.75], [u2, v0, 9.5], common);
  kit.quad([u2, v0, 5.0], [u2, v1, 5.0], [u2, v1, 6.75], [u2, v0, 6.75], common);
  kit.flat([[-29.44, v1], [u2, v1], [u2, v0], [-29.44, v0]], 5.0, kit.M.gravel);
}

/** West side: blank party walls on the wings, and the court the elevators look on to. No picture shows it. */
function rear(kit) {
  const { M, light } = kit, top = Y.roof;
  const h = [[-24.5, MID], [-23.7, -22.6], [-23.7, -14.7], [-25, -13.03], [-29.44, -13.03], [-29.44, 0]], flip = ([u, v]) => [u, 2 * MID - v];
  const path = [...h.slice().reverse(), ...h.slice(1).map(flip)], W = kit.wall(path), at = W.at, N = path.length;
  const rows = [5.9, 9.9, 14.0, ...FLOORS.map(([y]) => y), 38.0], list = [];
  const spot = (i, ts, w, y0 = 0) => { for (const t of ts) for (const y of rows) if (y > y0) for (const q of [i, N - 2 - i]) list.push([q, q === i ? t : 1 - t, w, y]); };
  spot(1, [0.3, 0.7], 1.25); spot(2, [0.5], 1.2); spot(3, [0.25], 1.1); spot(4, [0.3, 0.7], 1.0);
  for (let i = 0; i < N - 1; i++) {
    const s0 = at[i], s1 = at[i + 1], l = s1 - s0, ops = list.filter((o) => o[0] === i).map(([, t, w, y]) => ({ s: s0 + t * l, w, y, h: 2.1, reveal: 0.2, sash: { frame: sash, lights: [1] }, sill: { h: 0.12, out: 0.06, m: M.limestone }, head: light ? 'flat' : 'seg' }));
    if (light) { W.rect(s0, s1, 0, top, 0, common); ops.forEach((o) => W.rect(o.s - o.w / 2, o.s + o.w / 2, o.y, o.y + o.h, 0.02, M.glass)); } else W.skin({ s0, s1, y0: 0, y1: top }, common, ops);
  }
  // the smoke stack shown on the plans, carried above the ridge as the 1893 bird's-eye draws it
  const p = [[-25.2, -22.3], [-23.0, -22.3], [-22.6, -20.9], [-23.0, -19.6], [-25.2, -19.6]];
  kit.prism(p, 0, 61.0, common, { top: M.dark }); kit.prism(p.map(([u, v]) => [-24 + (u + 24) * 1.12, -20.95 + (v + 20.95) * 1.12]), 60.2, 61.2, common, { top: null, bottom: common });
}
