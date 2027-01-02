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

const brick = mat('#ab9085', F.carved), terra = mat('#aa8b7f', F.carved), terraDeep = mat('#7d5c50', F.carved), terraPale = mat('#bb9f93', F.carved), quoin = mat('#957a6e', F.carved);
const granite = mat('#aca39a', F.carved), rocks = ['#b4aba1', '#aaa198', '#bbb2a8', '#b0a59c', '#b6ada4'].map((c) => mat(c, F.stone)), graniteCut = mat('#b6ada3', F.carved), graniteDark = mat('#756b64', F.carved);
const slate = mat('#6f7579', F.stone), tile = mat('#9f7a6d', F.carved), crest = mat('#827c71', F.carved), lead = mat('#5d6062', F.iron);
const common = mat('#8d7568', F.brick), sash = mat('#33261f', F.signpaint), ironwork = mat('#3a3631', F.iron), soffit = mat('#4a3229', F.signpaint), pane = mat('#3d4140', F.signpaint);

const GLASS = STOCK.glass;

// The storeys, metres over the LaSalle sidewalk.
const Y = { belt: 4.6, cope: 10.35, s1: 18.1, band: 37.8, eave: 42.45, roof: 44.55, deck: 58.4, ridge: 61.4 };
const FLOORS = [[18.28, 20.84], [22.05, 24.58], [25.88, 28.42], [29.67, 32.27], [33.48, 36.06]]; // fourth to eighth, turret sills and heads
const LOW = [[10.5, 12.9], [13.75, 16.87]];
const MID = -27.49;                       // the entrance's centre line
const R = 3.35, C = [[-2.55, -14.68], [-2.55, -2.77], [-26.06, -2.77]];   // turrets of the north wing
const deg = (a) => a * Math.PI / 180;

/** An opening's reveal, sash and glass; on phones the reveal and the glass alone. */
let phone = false;
function dress(w, o, m, z = 0) {
  if (!phone) { w.opening(o, m, z); return; }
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
    if (o.head !== 'soft') return outline({ ...o, steps: light ? 6 : 12 });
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
    const { inner, depth } = orders(w, { ...o }, 1, 0.1, 0.1, terra);
    if (!extra.round) dress(w, { ...inner, reveal: 0.24, sash: SASH }, terra, depth);
    else {
      dress(w, { ...inner, reveal: 0.4, sash: { type: 'none' } }, terra, depth);
      const p = w.point(inner.s - inner.w / 2, 0, depth - 0.09), q = w.point(inner.s + inner.w / 2, 0, depth - 0.09), D = kit.wall([p.slice(0, 2), q.slice(0, 2)]);
      dress(D, { ...inner, s: D.length / 2, w: D.length, reveal: 0, sash: SASH }, terra);
    }
    if (extra.sill) { const { h, out, over, m } = extra.sill; w.box(o.s - o.w / 2 - over, o.s + o.w / 2 + over, o.y - h, o.y, -0.3, out, m); }
  };
  const wallWith = (w, s0, s1, y0, y1, list, m = brick, cut = !light) => { w.face([[s0, y0], [s1, y0], [s1, y1], [s0, y1]], 0, m, (cut ? list : []).map(ringOf).map((r) => r.map(([s, y]) => [s, Math.max(y, y0 + 0.002)]))); };

  /** Three lights under a round head: real window panes as high as the arch lets them go, plain glass above. */
  function lunette(w, o, g, m = sash) {
    const r = o.w / 2, sp = o.y + o.h - r, x = r * 0.36, top = (d) => sp + Math.sqrt(Math.max(0, r * r - d * d));
    w.face(outline({ ...o, steps: light ? 6 : 14 }), g, pane);
    w.rect(o.s - x + 0.07, o.s + x - 0.07, o.y + 0.05, top(x) - 0.06, g + 0.01, M.glass);
    for (const k of [-1, 1]) {
      const a = o.s + k * (x + 0.07), b = o.s + k * r * 0.86;
      w.rect(Math.min(a, b), Math.max(a, b), o.y + 0.05, top(r * 0.86) - 0.03, g + 0.01, M.glass);
      w.box(o.s + k * x - 0.07, o.s + k * x + 0.07, o.y, top(x), g, g + 0.1, m);
    }
    kit.fine(() => w.hood({ ...o, w: o.w - 0.14, h: o.h - 0.07, steps: 14 }, { m, w: 0.07, out: 0.08 }, g));
  }

  /* ------------------------------------------------------------------ terra cotta */
  const ring = (w, s, y, r, z, m, k = 7) => { for (let i = 0; i < k; i++) { const a = 2 * Math.PI * i / k, b = 2 * Math.PI * (i + 1) / k, q = r * 0.6; w.poly([[s + r * Math.cos(a), y + r * Math.sin(a), z], [s + r * Math.cos(b), y + r * Math.sin(b), z], [s + q * Math.cos(b), y + q * Math.sin(b), z + 0.05], [s + q * Math.cos(a), y + q * Math.sin(a), z + 0.05]], m); } };
  const boss = (w, s, y, r, z, m) => { for (let i = 0; i < 5; i++) { const a = 2 * Math.PI * i / 5, b = 2 * Math.PI * (i + 1) / 5; w.poly([[s + r * Math.cos(a), y + r * Math.sin(a), z], [s + r * Math.cos(b), y + r * Math.sin(b), z], [s, y, z + r * 0.8]], m); } };
  /** A leaf scroll: a raised ribbon winding in to a bud. */
  const scroll = (w, s, y, r, z, m, turn = 1, a0 = 0, n = 6) => {
    const at = (i, e) => { const t = i / n, a = a0 + turn * 2 * Math.PI * 1.25 * t, q = r * (1 - 0.72 * t) * e; return [s + q * Math.cos(a), y + q * Math.sin(a)]; };
    for (let i = 0; i < n; i++) {
      const a = at(i, 1), b = at(i + 1, 1), c = at(i, 0.76), d = at(i + 1, 0.76), e = at(i, 0.54), f = at(i + 1, 0.54), h = z + r * 0.34;
      const o = [[...a, z], [...b, z], [...d, h], [...c, h]], q = [[...c, h], [...d, h], [...f, z], [...e, z]];
      for (const p of [o, q]) w.poly(turn > 0 ? p : p.slice().reverse(), m);
    }
    boss(w, s, y, r * 0.26, z, m);
  };
  /** Scrolled foliage over an area, kept out of `taken(s, y)`. */
  const foliage = (w, s0, s1, y0, y1, taken = () => false, z = 0.02, step = 0.5, m = terra) => kit.fine(() => {
    const nx = Math.max(1, Math.round((s1 - s0) / step)), ny = Math.max(1, Math.round((y1 - y0) / (step * 0.9)));
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const dx = (s1 - s0) / nx, s = s0 + (i + 0.5 + (j % 2 ? 0.2 : -0.2)) * dx, y = y0 + (j + 0.5) * (y1 - y0) / ny;
      if (taken(s, y)) continue;
      w.rect(s0 + i * dx, s0 + (i + 1) * dx, y - step * 0.47, y + step * 0.47, z - 0.006, terraDeep);
      scroll(w, s, y, step * 0.52, z, m, (i + j) % 2 ? 1 : -1, (i * 2 + j * 3) % 6); boss(w, s + (j % 2 ? -0.5 : 0.5) * dx, y + step * 0.1, step * 0.16, z, m);
    }
  });
  /** The lozenge bands between the windows of the tall bays. */
  const lozenges = (w, s0, s1, y0, y1, z) => kit.fine(() => {
    const k = Math.round((s1 - s0) / 0.36), d = (s1 - s0) / k, t = 0.055; w.rect(s0, s1, y0, y1, z + 0.012, terraDeep);
    for (let i = 0; i < k; i++) { const a = s0 + i * d, b = a + d;
      w.poly([[a, y0, z + 0.04], [a + t, y0, z + 0.04], [b, y1, z + 0.04], [b - t, y1, z + 0.04]], terra);
      w.poly([[b - t, y0, z + 0.04], [b, y0, z + 0.04], [a + t, y1, z + 0.04], [a, y1, z + 0.04]], terra); }
  });
  const stars = (w, s0, s1, y0, y1) => kit.fine(() => { for (let y = y0 + 0.15, j = 0; y < y1 - 0.08; y += 0.26, j++) for (let s = s0 + (j % 2 ? 0.1 : 0.22); s < s1 - 0.08; s += 0.24) boss(w, s, y, 0.055, 0.012, terraDeep); });

  /* ------------------------------------------------------------------ the tall bays */
  /** A two-light arched bay five storeys high over a two-storey square-headed frame. */
  function bay(c, outer, inner) {
    const step = (outer - inner) / 6, lowTop = 17.2, rad = outer / 2, spring = 37.0 - 0.42 - rad, lights = [-1, 1].map((k) => c + k * (inner / 4 + 0.13)), w = inner / 2 - 0.3;
    const low = { s: c, w: outer, y: Y.cope, h: lowTop - Y.cope, head: 'soft', round: 0.55 }, tall = { s: c, w: outer, y: Y.s1, h: spring + rad - Y.s1, head: 'round' };
    const a = orders(W, low, light ? 1 : 3, light ? 3 * step : step, light ? 0.6 : 0.2, terra), z = a.depth;
    const lo = LOW.flatMap(([y, t]) => lights.map((s) => ({ s, w, y, h: Math.min(t, lowTop - (light ? 1 : 3) * (light ? 3 * step : step) - 0.06) - y })));
    W.face(a.ring, z, brick, light ? [] : lo.map(ringOf));
    lo.forEach((o) => light ? W.rect(o.s - o.w / 2, o.s + o.w / 2, o.y, o.y + o.h, z + 0.03, M.glass) : dress(W, { ...o, reveal: 0.4, sash: SASH }, terra, z));
    W.box(c - inner / 2, c + inner / 2, LOW[1][0] - 0.2, LOW[1][0], z - 0.2, z + 0.14, terra);
    const b = orders(W, tall, light ? 1 : 3, light ? 3 * step : step, light ? 0.45 : 0.15, terra);
    const hi = FLOORS.slice(0, 4).flatMap(([y, t]) => lights.map((s) => ({ s, w, y: y + 0.05, h: t - y - 0.1 })));
    const fan = { s: c, w: inner - 0.1, y: FLOORS[4][0] + 0.08, h: spring + inner / 2 - 0.05 - FLOORS[4][0] - 0.08, head: 'round' };
    W.face(b.ring, z, brick, (light ? [fan] : [...hi, fan]).map(ringOf));
    hi.forEach((o) => light ? W.rect(o.s - o.w / 2, o.s + o.w / 2, o.y, o.y + o.h, z + 0.03, M.glass) : dress(W, { ...o, reveal: 0.25, sash: SASH }, terra, z));
    dress(W, { ...fan, reveal: 0.25, sash: { type: 'none' } }, terra, z); lunette(W, fan, z - 0.23);
    for (let k = 1; k < 5; k++) { const y = FLOORS[k][0];
      W.box(c - inner / 2, c + inner / 2, y - 0.16, y + (k < 4 ? 0.05 : 0.08), z - 0.2, z + 0.16, terra);
      lozenges(W, c - inner / 2, c + inner / 2, y - 0.72, y - 0.2, z);
      if (!light) W.box(c - inner / 2, c + inner / 2, y - 0.82, y - 0.74, z, z + 0.07, terra); }
    // the arch's broad plain band, a small keystone and the drip ends
    W.hood({ ...tall, steps: 16 }, { m: terraPale, w: 0.34, out: 0.16, legs: 0 }); kit.fine(() => W.hood({ ...tall, w: tall.w + 0.68, h: tall.h + 0.34, steps: 16 }, { m: terraPale, w: 0.14, out: 0.07 }));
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
      foliage(W, e0, next, y8 + 0.05, Y.band - 0.3, (x, y) => Math.abs(x - s) < 1.0 && y < y8 + 0.95 - 0.55 * ((x - s) / 1.0) ** 2, 0.02, 0.42);
    });
  }));
  // foliage in the spandrels of the arches, dropping to a point between them
  kit.fine(() => {
    const clear = (s, y) => arches.some((o) => Math.hypot(s - o.s, Math.max(0, y - o.spring)) < o.rad + 0.62);
    const fill = (p, q) => foliage(W, p, q, 34.0, Y.band - 0.3, clear, 0.02, 0.5);
    fill(L - tBack, L + tBack); span(b1, a2, fill); span(b2, a3, fill);
    for (const t of [tBack, tDiag]) void t;
    span(tBack, a1, (p, q) => foliage(W, p, q, 36.6, Y.band - 0.3, () => false, 0.02, 0.5));
  });
  // string courses right round
  W.moulding(0, W.length, thin([[Y.s1 - 0.32, 0], [Y.s1 - 0.22, 0.1], [Y.s1 - 0.06, 0.2], [Y.s1 + 0.06, 0.22], [Y.s1 + 0.16, 0.05], [Y.s1 + 0.17, -0.3]]), terra, { caps: false });
  W.moulding(0, W.length, thin([[Y.band - 0.3, 0], [Y.band - 0.2, 0.1], [Y.band - 0.08, 0.24], [Y.band + 0.08, 0.26], [Y.band + 0.18, 0.02]]), terra, { caps: false });

  /* ------------------------------------------------------------------ ninth floor: the small arches */
  const N9 = [38.0, 40.2], top9 = Y.eave - 0.5;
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
    W.box(s - 0.17, s + 0.17, top9 - 0.28, top9 + 0.1, 0, 0.3, terra); W.box(s - 0.17, s + 0.06, top9 - 0.62, top9 - 0.28, 0, 0.17, terra);
  }
  W.moulding(0, W.length, thin([[top9 - 0.02, 0], [top9, 0.3], [top9 + 0.14, 0.33], [top9 + 0.26, 0.44], [Y.eave, 0.5], [Y.eave + 0.06, 0.48], [Y.eave + 0.08, -1]]), terra, { caps: false });

  /* ------------------------------------------------------------------ tenth floor: a plain wall under the eaves, and a band of windows round each turret */
  const para = (p, q) => W.face([[p, Y.eave + 0.06], [q, Y.eave + 0.06], [q, Y.roof], [p, Y.roof]], 0, terra);
  const TEN = [42.78, 44.24];
  const loft = (p, q, list, round = false) => { wallWith(W, p, q, Y.eave + 0.06, Y.roof, list, terra); list.forEach((o) => win(W, o, { round })); };
  const ten = (s, w = 1.16) => ({ s, w, y: TEN[0], h: TEN[1] - TEN[0] });
  [0, 1, 2].forEach((k) => span(...turretSpan[k], (p, q, side) => loft(p, q, NINE[k].map((a) => ten(L + side * onTurret(k, a))), true)));
  span(tDiag, a1, (p, q, k) => loft(p, q, [ten(L + k * (tDiag + 1.4), 1.3)]));
  span(b3, tEnd, (p, q) => W.face([[p, Y.eave], [q, Y.eave], [q, Y.roof], [p, Y.roof]], 0, brick));

  /* ------------------------------------------------------------------ the gabled dormers, flush with the wall below */
  const SL = (Y.ridge - Y.roof) / 8.6;    // the roofs' pitch, rise over run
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

  /* ------------------------------------------------------------------ roofs */
  const RIDGE = [-8.4, -20.8], AX = -8.7, W1 = -29.44, out = 0.08;
  const mirror = (f) => { f((p) => p, false); f((p) => [p[0], 2 * MID - p[1], ...p.slice(2)], true); };
  const face = (T, flipIt, pts, m) => { const q = pts.map(T); if (flipIt) q.reverse(); for (let i = 1; i < q.length - 1; i++) kit.tri(q[0], q[i], q[i + 1], m); };
  const H = (d) => Y.roof + d * SL;       // height over the eaves line, d metres in from the wall
  mirror((T, f) => {
    const deckD = (Y.deck - Y.roof) / SL, rings = [[-out, slate], [deckD, crest], [8.6, null]];
    for (let i = 0; i < 2; i++) {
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
    // walls over the rear court
    face(T, f, [[-25, -13.03, Y.roof - 0.5], [W1, -13.03, Y.roof - 0.5], [W1 + 4.27, -13.03, H(4.27)], [-25, -13.03, H(4.27)]], common);
    face(T, f, [[-25, -17.6, Y.roof - 0.5], [-25, -13.03, Y.roof - 0.5], [-25, -13.03, H(4.27)], [-25, -17.3, Y.roof]], common);
    // ridge, its studs and finials; the walk round it with a light rail
    const axis = T([0, AX])[1];
    kit.bar([RIDGE[0], axis, Y.ridge], [RIDGE[1], axis, Y.ridge], 0.14, crest);
    for (const u of RIDGE) finial(u, axis, Y.ridge - 0.1, 1.9);
    kit.fine(() => {
      for (let i = 1; i < 10; i++) { const u = RIDGE[0] + (RIDGE[1] - RIDGE[0]) * i / 10; kit.lathe(u, axis, [[0.17, Y.ridge], [0.1, Y.ridge + 0.14], [0.18, Y.ridge + 0.26], [0.03, Y.ridge + 0.5]], crest, 6); }
      const q = 1.85, c = [[RIDGE[0] + q, axis - q], [RIDGE[0] + q, axis + q], [RIDGE[1] - q, axis + q], [RIDGE[1] - q, axis - q]], y = Y.deck;
      c.forEach((p, i) => { const r = c[(i + 1) % 4], l = Math.hypot(r[0] - p[0], r[1] - p[1]), k = Math.round(l / 1.9);
        for (const h of [0.02, 0.5, 0.95]) kit.bar([...p, y + h], [...r, y + h], h < 0.1 ? 0.05 : 0.018, lead);
        for (let j = 0; j < k; j++) { const t = j / k, x = p[0] + (r[0] - p[0]) * t, z = p[1] + (r[1] - p[1]) * t; kit.bar([x, z, y - 0.3], [x, z, y + 0.95], 0.025, lead); } });
    });
  });
  function finial(u, v, y, h) {
    if (light) { kit.lathe(u, v, [[0.14, y], [0.16, y + h * 0.5], [0.02, y + h]], lead, 4); return; }
    kit.lathe(u, v, [[0.16, y], [0.07, y + h * 0.18], [0.15, y + h * 0.3], [0.05, y + h * 0.38], [0.2, y + h * 0.5], [0.05, y + h * 0.62], [0.02, y + h]], lead, light ? 5 : 8);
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
    const w = 0.98 * s, h = 1.25 * s, r = 0.27 * s, D = kit.wall([[-w / 2, 0], [w / 2, 0]]);
    dress(D, { s: w / 2, w, y, h, reveal: 0.12, sash: SASH }, lead, 0);
    kit.quad([-w / 2, 0, y - 0.2], [w / 2, 0, y - 0.2], [w / 2, 0, y], [-w / 2, 0, y], lead);
    const depth = 2.0 * s;
    for (const k of [-1, 1]) {
      const prof = light ? [[r, y - 0.35], [r, y + h]] : Array.from({ length: 5 }, (_, i) => [[r, y - 0.35 + i * (h + 0.35) / 5], [r * 0.9, y - 0.35 + (i + 0.93) * (h + 0.35) / 5]]).flat();
      kit.lathe(k * (w / 2 + r * 0.8), 0.12, prof, slate, light ? 4 : 7);
      kit.quad([k * (w / 2 + r), 0.1, y - 0.5], [k * (w / 2 + r), 0.1, y + h], [k * (w / 2 + r), depth, y + h], [k * (w / 2 + r), depth * 0.3, y - 0.5], slate);
    }
    // the bell-shaped hood
    const R1 = w / 2 + 2.35 * r, k = light ? 6 : 12, rim = Array.from({ length: k + 1 }, (_, i) => { const t = Math.PI + Math.PI * i / k; return [R1 * Math.cos(t), 0.1 + R1 * 0.72 * Math.sin(t), y + h + 0.02]; });
    const mid = rim.map(([x, z]) => [x * 0.58, 0.1 + (z - 0.1) * 0.5 + 0.3, y + h + 0.95 * s]), top = [0, 1.25 * s, y + h + 2.35 * s];
    for (let i = 0; i < k; i++) { kit.quad(rim[i], rim[i + 1], mid[i + 1], mid[i], slate); kit.tri(mid[i], mid[i + 1], top, slate); kit.tri(rim[i + 1], rim[i], [0, 0.4, y + h], soffit); }
    kit.tri([-R1, 0.1, y + h], mid[0], [-R1 * 0.5, depth + 0.5, y + h + 0.5], slate); kit.tri([R1, 0.1, y + h], [R1 * 0.5, depth + 0.5, y + h + 0.5], mid[k], slate);
    kit.quad(mid[0], top, [0, depth + 1.2, y + h + 1.75], [-R1 * 0.5, depth + 0.5, y + h + 0.5], slate); kit.quad(top, mid[k], [R1 * 0.5, depth + 0.5, y + h + 0.5], [0, depth + 1.2, y + h + 1.75], slate);
    kit.fine(() => kit.bar(top, [0, 1.25 * s, y + h + 2.6 * s], 0.025, lead));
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
  const bell = [[3.86, Y.roof - 0.02], [3.84, Y.roof + 0.08], [3.56, 45.0], [3.08, 45.7], [2.58, 46.5], [2.1, 47.4], [1.66, 48.3], [1.24, 49.3], [0.88, 50.3], [0.62, 51.2], [0.47, 51.6]];
  for (const k of [1, -1]) C.forEach(([u, v0], i) => {
    const v = k > 0 ? v0 : 2 * MID - v0;
    kit.lathe(u, v, light ? bell.filter((_, j) => j % 2 === 0) : bell, slate, light ? 10 : 28);
    kit.lathe(u, v, light ? [[3.2, Y.roof - 0.16], [3.9, Y.roof - 0.02]] : [[3.2, Y.roof - 0.16], [3.8, Y.roof - 0.16], [3.9, Y.roof - 0.02], [3.86, Y.roof]], lead, light ? 10 : 28);
    if (!light) kit.lathe(u, v, [[0.4, 51.55], [0.52, 51.66], [0.5, 51.8], [0.3, 51.9], [0.1, 52.55]], lead, light ? 6 : 12);
    finial(u, v, 52.4, 1.35);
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
  base(kit, { orders, ringOf, ring, boss, scroll, lunette });
  rear(kit);
}

/** Ground and first floors in rock-faced granite, the entrance, the balustraded terrace. */
function base(kit, { orders, ringOf, ring, boss, scroll, lunette }) {
  const { light } = kit;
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
  const SILL = 4.95;
  sides((T, k) => {
    const holes1 = first.map(([t, w, kind]) => (kind === 'arch' ? { s: T(t), w, y: SILL, h: 8.75 - SILL, head: 'round' } : { s: T(t), w, y: SILL, h: 7.62 - SILL }));
    const s0 = Math.min(T(a0), T(end)), s1 = Math.max(T(a0), T(end));
    G.face([[s0, Y.belt], [s1, Y.belt], [s1, Y.cope], [s0, Y.cope]], 0, granite, holes1.map(ringOf));
    holes1.forEach((o) => {
      blocks.push(o);
      const big = o.head === 'round', st = orders(G, o, light ? 1 : big ? 3 : 1, big ? (light ? 0.24 : 0.08) : 0.06, big ? (light ? 0.3 : 0.1) : 0.1, graniteCut);
      dress(G, { ...st.inner, reveal: big ? 0.7 : 0.55, sash: big ? { type: 'none' } : sashes }, graniteCut, st.depth); if (big) lunette(G, st.inner, st.depth - 0.66);
      G.poly([[o.s - o.w / 2, o.y, 0.06], [o.s + o.w / 2, o.y, 0.06], [o.s + o.w / 2, o.y + 0.28, -0.75], [o.s - o.w / 2, o.y + 0.28, -0.75]], graniteCut);
      if (big && !light) { // voussoirs
        const r0 = o.w / 2, yc = o.y + o.h - r0, n = 15;
        for (let i = 0; i < n; i++) { const a = Math.PI * (i + 0.04) / n, b = Math.PI * (i + 0.96) / n, r1 = r0 + (i % 2 ? 0.95 : 0.78), z = 0.1 + 0.05 * (i % 3), pt = (r, x, d) => [o.s + r * Math.cos(x), yc + r * Math.sin(x), d], m = (a + b) / 2;
          const q = [pt(r0 + 0.02, a, 0.03), pt(r1, a, 0.03), pt(r1, b, 0.03), pt(r0 + 0.02, b, 0.03)], c = pt((r0 + r1) / 2, m, z);
          for (let j = 0; j < 4; j++) G.poly([q[j], q[(j + 1) % 4], c], granite); }
      }
    });
    // ground floor: glass far back between battered piers, under a flat lintel
    const list = ground.map(([t, w]) => ({ s: T(t), w, y: 0.45, h: 3.28 }));
    const gs = Math.min(T(a0), T(end - 4.55)), ge = Math.max(T(a0), T(end - 4.55));
    G.face([[gs, 0], [ge, 0], [ge, Y.belt], [gs, Y.belt]], 0, granite, list.map(ringOf));
    list.forEach((o) => {
      blocks.push(o); const wide = o.w > 3;
      const st = orders(G, o, 1, 0.08, 0.35, graniteCut);
      dress(G, { ...st.inner, reveal: 0.45, sash: { frame: sash, lights: wide ? [1, 1] : [1], transom: 0.78, bar: wide ? 0.26 : 0.1, panel: 0 } }, graniteCut, st.depth);
      G.box(o.s - o.w / 2, o.s + o.w / 2, 2.92, 3.06, -0.7, -0.28, graniteCut);
      if (wide) { G.box(o.s - 0.15, o.s + 0.15, 0.45, 3.73, -0.72, -0.25, graniteCut); }
      G.poly([[o.s - o.w / 2, 0.3, 0.3], [o.s + o.w / 2, 0.3, 0.3], [o.s + o.w / 2, 0.5, -0.8], [o.s - o.w / 2, 0.5, -0.8]], graniteCut);
      G.rect(o.s - o.w / 2, o.s + o.w / 2, 0, 0.3, 0.3, graniteDark);
    });
    if (!light) rock(G, gs + 0.05, ge - 0.05, 3.75, 4.27, 0, 1, []);
    // the piers' feet: three rough courses standing out, a smooth stone hollowed back, rough courses again
    const edges = list.map((o) => [o.s - o.w / 2, o.s + o.w / 2]).sort((a, b) => a[0] - b[0]);
    let s = gs; const feet = []; for (const [p, q] of edges) { feet.push([s, p]); s = q; } feet.push([s, ge]);
    for (const [p, q] of feet) if (q - p > 0.1) {
      G.moulding(p, q, light ? [[0, 0.5], [0.3, 0.44], [1.75, 0.44], [2.3, 0.1], [2.8, 0]] : [[0, 0.5], [0.3, 0.5], [0.32, 0.42], [1.72, 0.42], [1.74, 0.5], [1.9, 0.44], [2.1, 0.27], [2.3, 0.15], [2.55, 0.07], [2.82, 0.04], [2.83, 0]], graniteCut);
      if (!light) { rock(G, p, q, 0.34, 1.72, 0.42, 3, []); rock(G, p, q, 2.84, 3.72, 0, 2, [], 1); }
    }
  });
  /** Rock-faced stones laid over a stretch of wall, clear of the openings. */
  function rock(W, p, q, y0, y1, z, rows, holes, phase = 0) {
    // broad courses with a thin one laid in after every second, as the entrance photograph shows them
    const size = Array.from({ length: rows }, (_, r) => (rows > 3 && (r + phase) % 3 === 2 ? 0.5 : rows > 3 ? 1.2 : 1)), all = size.reduce((a, b) => a + b, 0);
    for (let r = 0, y = y0; r < rows; y += size[r] * (y1 - y0) / all, r++) {
      const h = size[r] * (y1 - y0) / all, mid = y + h / 2; let runs = [[p, q]];
      for (const o of holes) {
        if (mid < o.y - 0.1 || mid > o.y + o.h + 0.9) continue;
        let w = o.w / 2; const sp = o.y + o.h - o.w / 2;
        if (o.head === 'round' && mid > sp - 0.3) { const d = mid - sp, rr = o.w / 2 + 0.95; if (Math.abs(d) >= rr) continue; w = Math.sqrt(rr * rr - d * d); } else if (o.head !== 'round' && mid > o.y + o.h) { if (mid > o.y + o.h + 0.02) continue; }
        runs = runs.flatMap(([a, b]) => [[a, Math.min(b, o.s - w)], [Math.max(a, o.s + w), b]].filter(([a2, b2]) => b2 - a2 > 0.12));
      }
      for (const [a, b] of runs) {
        const n = Math.max(1, Math.round((b - a) / (1.25 + 0.4 * ((r * 7 + phase) % 3)))), shift = (r % 2 ? 0.28 : -0.18) * (b - a) / n;
        for (let i = 0; i < n; i++) {
          const x0 = i ? a + i * (b - a) / n + (n > 1 ? shift : 0) : a, x1 = i < n - 1 ? a + (i + 1) * (b - a) / n + (n > 1 ? shift : 0) : b;
          const k = (i * 13 + r * 29 + phase * 7) % 11, tint = rocks[k % 5], m = Math.max(2, Math.min(4, Math.round((x1 - x0) / 0.45))), g = 0.012, d = Math.min(0.045 + 0.006 * k, h * 0.28);
          // a swelling, broken face: it overhangs its bed in shadow and falls back to the joint above
          const col = Array.from({ length: m + 1 }, (_, t) => { const x = x0 + 0.007 + (x1 - x0 - 0.014) * t / m, a = ((k * 5 + t * 7 + r * 3) % 9) / 9, b = ((k * 3 + t * 4 + r) % 7) / 7, e = t === 0 || t === m ? 0.55 : 1, sx = t === 0 || t === m ? 0 : (a - 0.5) * 0.16;
            return [[x, y + g, z], [x + sx * 0.5, y + g + 0.03 + 0.03 * b, z + d * e * (0.8 + 0.5 * a)], [x + sx, y + h * (0.45 + 0.2 * a), z + d * e * (0.75 + 0.6 * b)], [x, y + h - g, z + 0.004]]; });
          for (let t = 0; t < m; t++) for (let v = 0; v < 3; v++) { const A = col[t][v], B = col[t + 1][v], C = col[t + 1][v + 1], D = col[t][v + 1];
            if ((t + v + k) % 2) { W.poly([A, B, C], tint); W.poly([A, C, D], tint); } else { W.poly([A, B, D], tint); W.poly([B, C, D], tint); } }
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
    const prof = [[1.1, 7.75], [1.75, 7.95], [2.35, 8.25], [2.85, 8.6], [2.9, 8.66], [3.05, 8.74], [3.2, 9.0], [3.3, 9.06], [3.42, 9.1], [3.42, 9.62], [3.48, 9.66], [3.48, 10.1], [3.62, 10.16], [3.64, 10.42], [3.3, 10.5]];
    kit.lathe(u, v, light ? [[1.1, 7.75], [2.85, 8.6], [3.42, 9.1], [3.62, 10.16], [3.64, 10.42], [3.3, 10.5]] : prof, granite, light ? 10 : 32);
    kit.fine(() => { for (let a = 0; a < 360; a += 5) { const d = deg(a), x = u + 3.1 * Math.cos(d), z = v + 3.1 * Math.sin(d); if (x < -0.02 && (k > 0 ? z < -0.02 : z > 2 * MID + 0.02)) continue; kit.box(x, z, 0.12, 0.12, 8.62, 8.78, graniteCut, { deg: a }); }
      const [p, q] = [[-49, 49], [-38, 128], [50, 130]][i], T = kit.wall(k > 0 ? arc(u, v, 3.42, p, q, 12) : arc(u, v, 3.42, -q, -p, 12)); rock(T, 0, T.length, 9.12, 10.1, 0, 2, [], i); });
  });

  /* ---- the porch across the court ---- */
  const X = kit.wall([[0.02, 2 * MID - IN], [0.02, IN]]), c = X.length / 2, half2 = X.length / 2;
  const RO = 4.62, YC = 4.02, arch = { s: c, w: 2 * RO, y: 0, h: YC + RO, head: 'round' };
  const wins = [-1, 1].flatMap((k) => [{ s: c + k * side[0], w: side[1], y: 5.0, h: 2.62 }, { s: c + k * side[0], w: side[1], y: 0.6, h: 3.1 }]);
  // below the springing the jambs splay; cut the wall square there, from the pedestals' outer edge
  const hole = [[c - 4.85, 0.002], [c + 4.85, 0.002], [c + 4.85, 3.7], [c + RO, 3.7], ...outline({ ...arch, steps: light ? 8 : 24 }).slice(2, -0 || undefined), [c - RO, 3.7], [c - 4.85, 3.7]];
  X.face([[0, 0], [X.length, 0], [X.length, Y.cope], [0, Y.cope]], 0, granite, [hole, ...wins.map(ringOf)]);
  wins.forEach((o) => { const st = orders(X, o, 1, 0.05, 0.1, graniteCut); dress(X, { ...st.inner, reveal: 0.35, sash: { frame: sash, lights: [1], transom: o.y < 2 ? 0.75 : 0 } }, graniteCut, st.depth);
    X.poly([[o.s - o.w / 2, o.y - 0.02, 0.08], [o.s + o.w / 2, o.y - 0.02, 0.08], [o.s + o.w / 2, o.y + 0.16, -0.6], [o.s - o.w / 2, o.y + 0.16, -0.6]], graniteCut); });
  const K = 6.2;            // the two pilasters, off the centre line
  kit.fine(() => {
    for (const k of [-1, 1]) {
      const p = k < 0 ? 0.05 : c + K + 0.4, q = k < 0 ? c - K - 0.4 : X.length - 0.05;
      const own = wins.filter((o) => o.s > p && o.s < q);
      rock(X, p, q, Y.belt + 0.2, 9.3, 0, 9, own.filter((o) => o.y > 4)); rock(X, p, q, 0.55, 4.1, 0.03, 6, own.filter((o) => o.y < 4));
      const r = k < 0 ? [c - K - 0.4, c - 4.9] : [c + 4.9, c + K + 0.4]; rock(X, r[0], r[1], 0.55, 3.62, 0.03, 6, []);
    }
    rock(X, 0.05, X.length - 0.05, 9.47, 10.08, 0.02, 1, []);
  });
  X.moulding(0, c - 4.95, [[0, 0.22], [0.5, 0.2], [0.54, 0.02]], graniteCut); X.moulding(c + 4.95, X.length, [[0, 0.22], [0.5, 0.2], [0.54, 0.02]], graniteCut);
  for (const [p, q] of [[0, c - K - 0.4], [c + K + 0.4, X.length]]) X.moulding(p, q, [[Y.belt - 0.3, 0], [Y.belt - 0.26, 0.07], [Y.belt - 0.16, 0.07], [Y.belt - 0.13, 0.15], [Y.belt + 0.02, 0.17], [Y.belt + 0.05, 0.1], [Y.belt + 0.12, 0.02]], graniteCut);
  X.moulding(0, X.length, [[9.29, 0], [9.33, 0.1], [9.41, 0.1], [9.45, 0]], graniteCut);
  X.moulding(0, X.length, [[Y.cope - 0.25, 0], [Y.cope - 0.15, 0.12], [Y.cope, 0.2], [Y.cope + 0.12, 0.18], [Y.cope + 0.16, -0.7]], graniteCut);
  kit.fine(() => { for (let x = c - K + 0.42; x < c + K - 0.42; x += 0.12) X.poly([[x, 9.19, 0.02], [x + 0.06, 9.19, 0.02], [x + 0.12, 9.28, 0.07], [x + 0.06, 9.28, 0.07]], graniteCut); });
  // ornamented spandrels with a rough roundel each side
  for (const k of [-1, 1]) {
    const s = c + k * 4.9, y = 8.2;
    kit.at(X.point(s, 0, 0.02)[0], X.point(s, 0, 0.02)[1], 0, () => {
      const turn = (r0, r1, z0, z1, m, n = light ? 10 : 24) => { for (let i = 0; i < n; i++) { const a = 2 * Math.PI * i / n, b = 2 * Math.PI * (i + 1) / n; kit.quad([z0, r0 * Math.cos(a), y + r0 * Math.sin(a)], [z0, r0 * Math.cos(b), y + r0 * Math.sin(b)], [z1, r1 * Math.cos(b), y + r1 * Math.sin(b)], [z1, r1 * Math.cos(a), y + r1 * Math.sin(a)], m); } };
      turn(0.78, 0.74, 0, 0.13, graniteCut); turn(0.74, 0.64, 0.13, 0.11, graniteCut); turn(0.64, 0.6, 0.11, 0.05, graniteCut); turn(0.6, 0.3, 0.05, 0.12, granite); turn(0.3, 0.001, 0.12, 0.08, granite);
    });
    kit.fine(() => { for (let i = 0; i < 17; i++) for (let j = 0; j < 20; j++) {
      const x = c + k * (0.2 + i * 0.35 + (j % 2) * 0.175), yy = 4.25 + j * 0.26, d = Math.hypot(x - c, yy - YC) - RO - 0.42, e = Math.hypot(x - s, yy - y) - 0.78, q = Math.min(0.2, d, e, K - 0.4 - Math.abs(x - c), 9.27 - yy);
      if (q < 0.06) continue;
      X.rect(x - Math.min(0.175, q + 0.04), x + Math.min(0.175, q + 0.04), yy - Math.min(0.13, q + 0.02), yy + Math.min(0.13, q + 0.02), 0.012, mat('#857b72', F.carved));
      scroll(X, x, yy, q * 1.1, 0.016, graniteCut, (i + j) % 2 ? 1 : -1, (i + 2 * j) % 6, 7); boss(X, x + 0.22 * k, yy + 0.13, Math.min(0.08, q / 2), 0.01, graniteCut);
    } });
    // pilaster on its corbel
    const p = c + k * K;
    X.box(p - 0.38, p + 0.38, Y.belt - 0.1, Y.cope + 0.05, 0, 0.22, granite); kit.fine(() => rock(X, p - 0.38, p + 0.38, Y.belt + 0.1, 9.25, 0.2, 10, []));
    X.box(p - 0.4, p + 0.4, 4.2, 4.62, 0, 0.26, graniteCut); for (const [h, z, a, b] of [[0.34, 0.2, 4.12, 4.2], [0.36, 0.23, 4.06, 4.12], [0.31, 0.17, 4.0, 4.06], [0.24, 0.1, 3.86, 4.0], [0.15, 0.05, 3.76, 3.86]]) X.box(p - h, p + h, a, b, 0, z, graniteCut, { bottom: graniteCut });
    kit.fine(() => { for (let i = 0; i < 5; i++) { scroll(X, p - 0.34 + i * 0.17, 4.5, 0.11, 0.265, graniteCut, i % 2 ? 1 : -1, i, 6); boss(X, p - 0.34 + i * 0.17, 4.34, 0.07, 0.262, graniteCut); boss(X, p - 0.26 + i * 0.13, 4.25, 0.05, 0.262, graniteCut); } });
    X.moulding(p - 0.42, p + 0.42, [[9.29, 0.2], [9.35, 0.32], [9.45, 0.3], [9.47, 0.2]], graniteCut); X.moulding(p - 0.45, p + 0.45, [[Y.cope - 0.25, 0.2], [Y.cope - 0.1, 0.34], [Y.cope + 0.12, 0.34], [Y.cope + 0.14, 0]], graniteCut);
    X.box(p - 0.42, p + 0.42, Y.cope + 0.12, 11.64, -0.42, 0.24, graniteCut, { back: true });
  }
  // the arch: a plain ring of voussoirs, a broad carved soffit drawing in, and a plain inner arch
  const NS = light ? 10 : 30, RI = 3.55, Z = [0.06, -0.1, -1.55, -2.35];
  const at = (r, a, z) => { const q = X.point(c + r * Math.cos(a), 0, z, 0); return [q[0], q[1], YC + r * Math.sin(a)]; };
  const sweep = (r0, z0, r1, z1, m, n = NS) => { for (let i = 0; i < n; i++) { const a = Math.PI * i / n, b = Math.PI * (i + 1) / n; kit.quad(at(r0, a, z0), at(r1, a, z1), at(r1, b, z1), at(r0, b, z0), m); } };
  sweep(RO + 0.42, Z[0], RO, Z[0], graniteCut); sweep(RO + 0.42, 0, RO + 0.42, Z[0], graniteCut); sweep(RO, Z[0], RO - 0.06, Z[1], graniteCut);
  sweep(RO - 0.06, Z[1], RI + 0.3, Z[2] + 0.3, graniteCut); sweep(RI + 0.3, Z[2] + 0.3, RI, Z[2], graniteCut); sweep(RI, Z[2], RI, Z[3], graniteCut);
  kit.fine(() => {
    // the soffit's carving: a winding stem between two rolls at each edge, and a broad band of leaves and buds between
    const dr = RI + 0.3 - (RO - 0.06), dz = Z[2] + 0.3 - Z[1], LN = Math.hypot(dr, dz);
    const S = { poly: (ps, m) => { const q = ps.map(([a, t, d]) => at(RO - 0.06 + (dr * t + d * dz) / LN, a / 4.2, Z[1] + (dz * t - d * dr) / LN)); if (q.length === 3) kit.tri(...q, m); else kit.quad(...q, m); } };
    const end = Math.PI * 4.2, carve = mat('#857b72', F.carved);
    for (let k = 0; k < 40; k++) S.poly([[end * k / 40, 0.02, 0.006], [end * (k + 1) / 40, 0.02, 0.006], [end * (k + 1) / 40, LN - 0.02, 0.006], [end * k / 40, LN - 0.02, 0.006]], carve);
    for (const t of [0.05, 0.36, LN - 0.36, LN - 0.05]) for (let k = 0; k < 40; k++) { const a = end * k / 40, b = end * (k + 1) / 40; S.poly([[a, t - 0.035, 0], [b, t - 0.035, 0], [b, t, 0.05], [a, t, 0.05]], graniteCut); S.poly([[a, t, 0.05], [b, t, 0.05], [b, t + 0.035, 0], [a, t + 0.035, 0]], graniteCut); }
    for (let k = 0, n = 44; k < n; k++) for (const [t, q] of [[0.205, 0], [LN - 0.205, 1]]) scroll(S, end * (k + 0.5) / n, t + ((k + q) % 2 ? 0.02 : -0.02), 0.14, 0.008, graniteCut, (k + q) % 2 ? 1 : -1, k % 2 ? 1 : 4, 6);
    for (let k = 0, n = 52; k < n; k++) for (let i = 0, w = LN - 0.8, m = 4; i < m; i++) { const a = end * (k + 0.5) / n, t = 0.4 + w * (i + (k % 2 ? 0.75 : 0.25)) / m;
      if ((i + k) % 2) scroll(S, a, t, 0.125, 0.008, graniteCut, i % 2 ? 1 : -1, k % 6, 5); else { boss(S, a, t, 0.085, 0.02, graniteCut); boss(S, a + 0.07, t + 0.09, 0.05, 0.008, graniteCut); boss(S, a - 0.07, t - 0.09, 0.05, 0.008, graniteCut); } }
    for (let i = 0; i <= 29; i++) { const a = Math.PI * i / 29, p = at(RO + 0.01, a, Z[0] + 0.004), q = at(RO + 0.41, a, Z[0] + 0.004); kit.bar(p, q, 0.008, graniteDark, 3); }
  });
  // splayed pedestals under the springing
  for (const k of [-1, 1]) {
    const J = kit.wall((k < 0 ? [[0.02, MID - 4.85], [-1.85, MID - RI], [-2.65, MID - RI]] : [[-2.65, MID + RI], [-1.85, MID + RI], [0.02, MID + 4.85]]));
    J.rect(0, J.length, 0, YC, 0, graniteCut);
    const s = k < 0 ? 1.01 : J.length - 1.01;
    J.moulding(k < 0 ? 0 : 0.8, k < 0 ? J.length - 0.8 : J.length, light ? [[0, 0.22], [0.5, 0.2], [0.54, 0]] : [[0, 0.3], [0.42, 0.3], [0.5, 0.24], [0.62, 0.14], [0.8, 0.06], [1.0, 0.015], [1.12, 0]], graniteCut);
    for (const [a, b, y0, y1] of [[-0.62, 0.62, 1.15, 1.22], [-0.62, 0.62, 3.48, 3.55], [-0.62, -0.55, 1.15, 3.55], [0.55, 0.62, 1.15, 3.55]]) J.box(s + a, s + b, y0, y1, 0, 0.06, graniteCut);
    kit.fine(() => { J.rect(s - 0.55, s + 0.55, 1.22, 3.48, 0.004, mat('#857b72', F.carved)); for (const y of [1.36, 1.6, 1.82, 2.93, 3.15, 3.36]) for (let i = -2; i <= 2; i++) scroll(J, s + i * 0.21, y, 0.13, 0.006, graniteCut, i < 0 ? -1 : 1, i + 3, 6); for (let y = 2.02; y < 2.8; y += 0.2) for (const k2 of [-1, 1]) boss(J, s + k2 * 0.48, y, 0.07, 0.006, graniteCut); J.box(s - 0.4, s + 0.4, 1.95, 2.8, 0, 0.03, graniteCut); });
    J.moulding(k < 0 ? 0 : 0.8, k < 0 ? J.length - 0.8 : J.length, [[3.78, 0], [3.84, 0.07], [3.9, 0.07], [3.94, 0]], graniteCut);
  }
  kit.flat([[0.02, MID - 4.8], [0.02, MID + 4.8], [-2.6, MID + RI], [-2.6, MID - RI]], 0.06, graniteDark);
  // the iron and glass screen: three pairs of doors between narrow lights, two tiers of glass and the great lunette
  const D = kit.wall([[-2.62, MID - RI], [-2.62, MID + RI]]), m0 = RI, dv = [-3.55, -2.68, -0.9, 0.9, 2.68, 3.55];
  const lun = outline({ s: m0, w: 2 * RI - 0.06, y: 4.95, h: YC + RI - 4.98, head: 'round', rise: YC + RI - 4.98, steps: NS }); void lun;
  const arcTop = (x) => YC + Math.sqrt(Math.max(0, (RI - 0.05) ** 2 - x * x)), wood = mat('#4a3423', F.signpaint), clear = (fr) => ({ type: 'plate', frame: fr });
  for (let i = 0; i < 5; i++) {
    const a = dv[i] + 0.09, b = dv[i + 1] - 0.09, door = i > 0 && i < 4, w = b - a, s = m0 + (a + b) / 2;
    if (door) for (const k of [-1, 1]) {   // a pair of doors, glass over a low panel
      const p = s + k * w / 4, h = w / 4 - 0.015;
      dress(D, { s: p, w: 2 * h - 0.22, y: 0.82, h: 1.95, reveal: 0.03, sash: clear(wood) }, wood, 0);
      for (const [x0, x1, y0, y1] of [[-h, -h + 0.11, 0.08, 2.93], [h - 0.11, h, 0.08, 2.93], [-h, h, 2.77, 2.93], [-h, h, 0.08, 0.82]]) D.box(p + x0, p + x1, y0, y1, -0.05, 0, wood);
      kit.fine(() => { D.box(p - h + 0.17, p + h - 0.17, 0.26, 0.68, 0, 0.025, wood); D.box(p - k * (h - 0.05) - 0.02, p - k * (h - 0.05) + 0.02, 1.15, 1.5, 0, 0.06, kit.M.limestone); });
    } else { D.rect(m0 + a, m0 + b, 0.08, 0.95, -0.04, ironwork); dress(D, { s, w, y: 0.95, h: 2.0, reveal: 0.1, sash: clear(ironwork) }, ironwork, 0); kit.fine(() => { for (let x = m0 + a + 0.1; x < m0 + b; x += 0.16) D.box(x - 0.012, x + 0.012, 0.95, 2.95, -0.05, -0.02, ironwork); for (let y = 1.1; y < 2.9; y += 0.22) D.box(m0 + a, m0 + b, y - 0.012, y + 0.012, -0.05, -0.02, ironwork); }); }
    dress(D, { s, w, y: 3.07, h: 0.81, reveal: 0.08, sash: clear(ironwork) }, ironwork, 0);
    const o = { s, w: w - 0.04, y: 3.98, h: door ? 0.74 : 0.55, head: 'seg', rise: door ? 0.66 : 0.42 };
    D.face([[m0 + a, 3.96], [m0 + b, 3.96], [m0 + b, 4.86], [m0 + a, 4.86]], 0, ironwork, [ringOf(o)]); dress(D, { ...o, reveal: 0.08, sash: clear(ironwork) }, ironwork, 0);
    kit.fine(() => { for (let x = m0 + a + 0.1; x < m0 + b - 0.05; x += 0.17) boss(D, x, 4.77, 0.055, 0.0, ironwork); });
  }
  for (const y of [2.95, 3.88, 4.86]) D.box(0, D.length, y, y + 0.12, -0.05, 0.12, ironwork);
  for (const [i, x] of dv.entries()) { const t = i === 2 || i === 3 ? arcTop(x) : 4.95; D.box(m0 + x - 0.08, m0 + x + 0.08, 0, Math.min(t, 7.6), -0.08, 0.1, ironwork); if (i && i < 5) kit.lathe(D.point(m0 + x, 0, 0.12)[0], D.point(m0 + x, 0, 0.12)[1], [[0.06, 4.98], [0.17, 5.1], [0.07, 5.2], [0.09, 5.45], [0.02, 5.6]], ironwork, 8); }
  { const r = RI - 0.04, q = 4.98 - YC, rise = r - q; dress(D, { s: m0, w: 2 * Math.sqrt(r * r - q * q), y: 4.98, h: rise, head: 'seg', rise, steps: 20, reveal: 0.06, sash: clear(ironwork) }, ironwork, -0.02); }
  D.sign({ text: '184', s: m0, y: 3.5, w: 0.62, h: 0.3, z: -0.06, color: '#e7e2d3' });
  D.sign({ text: 'METROPOLITAN', s: m0, y: 6.55, w: 1.45, h: 0.24, z: -0.08, color: '#a39c88' }); D.sign({ text: 'BANK', s: m0, y: 6.1, w: 0.95, h: 0.26, z: -0.08, color: '#a39c88' });
  D.sign({ text: 'BANK OF MONTREAL.', s: m0 - 1.79, y: 5.6, w: 1.45, h: 0.2, z: -0.08, color: '#ded8c6' });
  // the entrance hall seen through the glass: pale marble to the door heads, a beamed ceiling, the way on to the elevators
  { const marble = mat('#6e685d', F.carved), plasterwork = mat('#575042', F.carved), b = -8.9, l = MID - RI, h = MID + RI, t = 7.9, e = kit.wall([[b, l], [b, h]]), m = e.length / 2;
    kit.quad([b, l, 0.07], [-2.62, l, 0.07], [-2.62, h, 0.07], [b, h, 0.07], mat('#5d564b', F.carved)); kit.quad([b, l, t], [b, h, t], [-2.62, h, t], [-2.62, l, t], plasterwork);
    for (const [y0, y1, c] of [[0.07, 2.9, marble], [2.9, t, plasterwork]]) { kit.quad([b, l, y0], [b, l, y1], [-2.62, l, y1], [-2.62, l, y0], c); kit.quad([-2.62, h, y0], [-2.62, h, y1], [b, h, y1], [b, h, y0], c); }
    const way = { s: m, w: 3.4, y: 0.07, h: 4.4, head: 'round' };
    e.face([[0, 0.07], [e.length, 0.07], [e.length, t], [0, t]], 0, marble, [outline({ ...way, y: 0.08 })]); e.hood(way, { m: plasterwork, w: 0.3, out: 0.08 }); e.face(outline(way), -0.8, kit.M.dark);
    kit.fine(() => { for (let k = 1; k < 4; k++) kit.box(b + k * 1.55, MID, 0.28, 2 * RI, t - 0.35, t, plasterwork, { bottom: plasterwork }); }); }

  // the terrace over the entrance hall, its balustrade and the low skylight behind
  const Yt = Y.cope + 0.1;
  kit.flat([[-0.9, 2 * MID - IN], [-0.9, IN], [-7.5, IN], [-9.1, -18.8], [-9.1, 2 * MID + 18.8], [-7.5, 2 * MID - IN]], Yt, mat('#6f675f', F.ground));
  const rail = (p, q) => {
    X.box(p, q, Yt, Yt + 0.18, -0.34, 0.1, graniteCut, { back: true }); X.box(p, q, 11.3, 11.52, -0.36, 0.12, graniteCut, { back: true });
    // stout fluted shafts close together, each with a leafy foot and head, over a leafy band
    const n = Math.max(1, Math.round((q - p) / (light ? 1.6 : 0.5)));
    for (let i = 0; i < n; i++) {
      const x = p + (i + 0.5) * (q - p) / n, [u, v] = X.point(x, 0, -0.12);
      if (light) { kit.box(u, v, 0.2, 0.2, Yt + 0.2, 11.3, graniteCut, { top: null }); continue; }
      kit.lathe(u, v, [[0.17, Yt + 0.18], [0.18, Yt + 0.24], [0.13, Yt + 0.3], [0.13, Yt + 0.34]], graniteCut, 8);
      kit.lathe(u, v, [[0.125, Yt + 0.34], [0.115, 10.98]], graniteCut, 12);
      kit.lathe(u, v, [[0.115, 10.98], [0.15, 11.03], [0.13, 11.07], [0.2, 11.22], [0.2, 11.3]], graniteCut, 8);
      kit.fine(() => { for (let k = 0; k < 4; k++) { const a = Math.PI * (k / 4 - 0.375), cu = Math.cos(a), cv = Math.sin(a); kit.bar([u + 0.125 * cu, v + 0.125 * cv, Yt + 0.34], [u + 0.117 * cu, v + 0.117 * cv, 10.98], 0.022, graniteCut, 3); }
        for (let k = -1; k <= 1; k++) { boss(X, x + k * 0.1, 11.17, 0.06, 0.04 - Math.abs(k) * 0.03, graniteCut); boss(X, x + k * 0.1, Yt + 0.27, 0.055, 0.02 - Math.abs(k) * 0.03, graniteCut); } boss(X, x, 11.25, 0.05, 0.08, graniteCut); });
    }
    kit.fine(() => { for (let x = p + 0.07; x < q - 0.05; x += 0.14) boss(X, x, Yt + 0.1, 0.066, 0.1, graniteCut); });
  };
  rail(0.0, c - K - 0.42); rail(c - K + 0.42, c + K - 0.42); rail(c + K + 0.42, X.length);
  const sk = [[-8.0, MID - 5], [-3.0, MID - 5], [-3.0, MID + 5], [-8.0, MID + 5]];
  kit.prism(sk, Yt, Yt + 0.35, lead, { top: null }); kit.gable([sk[1][0], sk[1][1]].slice(), sk[2], sk[3], sk[0], Yt + 0.35, Yt + 1.35, mat('#5b686c', F.iron), { hip: 2 });
  kit.lathe(-5.5, MID, [[0.1, Yt + 1.3], [0.24, Yt + 1.6], [0.1, Yt + 1.85], [0.02, Yt + 2.1]], lead, 8);

  /* ---- the sign in the Metropolitan National Bank's window ---- */
  { const s = L + E(-8.7), w = 3.7, y0 = 5.62, y1 = 8.1, z = -0.8; const top = Array.from({ length: 9 }, (_, i) => [s + w / 2 - w * i / 8, y1 - 0.9 + 0.9 * Math.sin(Math.PI * i / 8)]);
    G.face([[s - w / 2, y0], [s + w / 2, y0], ...top], z, mat('#c9c6bd', F.signpaint));
    G.sign({ lines: [{ text: 'METROPOLITAN', size: 0.62 }, { text: 'NATIONAL', size: 0.34 }, { text: 'BANK', size: 0.85 }], s, y: 6.3, w: 2.75, h: 1.5, z: z + 0.02, color: '#2a2825' }); }

  /* ---- Willard Hall's own door at the west end of the Monroe front ---- */
  { const s = L + N(-27.05), w0 = 4.6, x = (v) => s + v, zf = 0.62;
    const door = { s, w: 3.1, y: 0.12, h: 3.95, head: 'round' }, tym = [[x(-1.02), 5.62], [x(1.02), 5.62], [x(0), 7.75]];
    const Q = G; // a shallow gabled porch standing on the wall
    Q.face([[x(-w0 / 2), 0], [x(w0 / 2), 0], [x(w0 / 2), 5.1], [x(1.75), 5.1], [x(0), 8.55], [x(-1.75), 5.1], [x(-w0 / 2), 5.1]], zf, granite, [ringOf(door), tym]);
    tym.forEach((a, i) => { const b = tym[(i + 1) % 3]; Q.poly([[a[0], a[1], 0.2], [b[0], b[1], 0.2], [b[0], b[1], zf], [a[0], a[1], zf]], graniteCut); }); Q.face(tym, 0.2, pane);
    for (const k of [-1, 1]) { const a = x(k * w0 / 2);
      Q.poly(k > 0 ? [[a, 0, zf], [a, 0, 0], [a, 5.1, 0], [a, 5.1, zf]] : [[a, 0, 0], [a, 0, zf], [a, 5.1, zf], [a, 5.1, 0]], granite);
      const ra = [[x(k * 1.95), 5.05], [x(0), 8.85], [x(0), 8.3], [x(k * 1.55), 5.05]]; if (k > 0) ra.reverse();
      Q.poly(ra.slice().reverse().map(([p, q]) => [p, q, zf + 0.1]), graniteCut); Q.poly([[x(k * 1.95), 5.05, k > 0 ? 0 : zf + 0.1], [x(k * 1.95), 5.05, k > 0 ? zf + 0.1 : 0], [x(0), 8.85, k > 0 ? zf + 0.1 : 0], [x(0), 8.85, k > 0 ? 0 : zf + 0.1]].reverse(), graniteCut);
      const [u, v] = Q.point(x(k * 2.05), 0, 0.42); kit.lathe(u, v, [[0.24, 5.1], [0.24, 6.2], [0.32, 6.28], [0.3, 6.4], [0.02, 7.0]], graniteCut, light ? 5 : 8);
      Q.box(x(k * 2.05) - 0.2, x(k * 2.05) + 0.2, 0, 5.1, zf, zf + 0.14, graniteCut);
    }
    Q.moulding(x(-w0 / 2), x(w0 / 2), [[4.72, zf], [4.8, zf + 0.1], [5.0, zf + 0.16], [5.1, zf + 0.14], [5.14, 0]], graniteCut);
    const st = orders(Q, door, light ? 1 : 3, light ? 0.3 : 0.12, light ? 0.3 : 0.1, graniteCut, zf);
    dress(Q, { ...st.inner, reveal: 0.22, sash: { type: 'door', frame: mat('#3c2a1e', F.signpaint), lights: [1, 1], solid: 0.45 } }, graniteCut, st.depth);
    kit.fine(() => { for (const k of [-1, 1]) rock(Q, x(k * 2.05) - 0.2, x(k * 2.05) + 0.2, 0.3, 4.7, zf + 0.14, 9, [], k + 1); });
    G.rect(Math.min(L + N(-24.89), L + end), Math.max(L + N(-24.89), L + end), 0, Y.belt, 0, granite);
  }
  // the south end's ground floor is walled off by the strip along the alley
  G.rect(L - end, L - (end - 4.55), 0, Y.belt, 0, granite);
  strip(kit, rock);
}

/** The ten-foot strip along the alley: a low stone front set back from LaSalle, roofed up to the Temple's side. */
function strip(kit, rock) {
  const v0 = 2 * MID, v1 = v0 - 3.05, u1 = -4.7, u2 = -11.0;
  const S = kit.wall([[-29.44, v1], [u1, v1], [u1, v0]]), k = S.at[1];
  S.rect(0, k, 0, 5.0, 0, common); S.rect(k - 6.3, k, 5.0, 6.7, 0, common); S.rect(k, S.length, 0, 6.7, 0, granite);
  kit.fine(() => rock(S, k + 0.02, S.length - 0.02, 0.5, Y.belt - 0.45, 0, 9, [])); kit.fine(() => rock(S, k + 0.02, S.length - 0.02, Y.belt + 0.2, 6.5, 0, 4, []));
  S.moulding(k - 1.2, S.length, [[Y.belt - 0.4, 0], [Y.belt - 0.1, 0.14], [Y.belt + 0.06, 0.16], [Y.belt + 0.1, 0]], graniteCut); S.moulding(k - 6.3, S.length, [[6.5, 0], [6.6, 0.12], [6.75, 0.12], [6.78, -0.2]], graniteCut);
  for (let i = 0; i < 6; i++) { const s = 2.2 + i * 2.7; S.box(s - 0.55, s + 0.55, 1.1, 1.22, 0, 0.08, kit.M.limestone); S.rect(s - 0.5, s + 0.5, 1.22, 3.3, 0.01, kit.M.glass); }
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
