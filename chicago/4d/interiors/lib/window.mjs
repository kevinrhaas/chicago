// T-4071: a window seen from inside. What assemble.mjs draws in each opening of an outer wall
// that a window answers: the opening cut to the head the town paints (square, segmental or
// round), the sash in it with the bars the town paints (two-over-two, six-over-six, a four-light
// sash, a shop's plate glass on its mullion), the glass, a reveal lining the wall's edge, and in
// a finished room a casing round it and a stool under it; then the room's dressing (a holland
// blind let down part way, curtains drawn back on a pole), by the room kind's `windows` in the
// room library. And, for the daylight (daylight.mjs), the panes the sun comes through and the
// surfaces of the room it can fall on.
//
// The outside: exterior.mjs exteriorOpenings gives each window its `glazing` (the head, where it
// springs, the lights and whether the bar at mid-height is a meeting rail), read from the cell
// the town paints the window with; windowsOf reads them back for a plan by the bay its portal
// answers. A window whose outside is not a kit's (1812, 1835, 1904, a window between two rooms)
// keeps a plain square sash: its panes are not read yet.
//
// Frame: a wall of the plan, `p` its start, `d` the unit along it, `n` the unit into the room,
// `y0` its floor. (u, v, w): u along the wall from p, v up from the floor, w in from the wall's
// face. The plan's walls have no thickness: the town's wall is a face at w = 0 seen from the
// street, so nothing here stands at w < 0, and the sash stands in a lining SASH.lining_m deep.
//
// Pure: no three.js, no file access, no bare imports.

import { exteriorOpenings } from './exterior.mjs';

/** Sizes (m): ours, a reconstruction at the proportions of a period sash; no record gives them. */
export const SASH = {
  frame_m: 0.055,      // the sash's stiles and top rail
  bottom_m: 0.075,     // its bottom rail
  bar_m: 0.022,        // a glazing bar
  meeting_m: 0.045,    // the meeting rail of a double-hung sash
  mullion_m: 0.06,     // a shop front's iron mullion
  face_m: 0.042,       // how far in the sash's room face stands
  back_m: 0.008,       // and its outer face
  glass_m: 0.025,      // the glass, between them
  lining_m: 0.06,      // the reveal lining the wall's edge round the opening
  casing_m: 0.1,       // the casing round a finished room's window
  stool_m: [0.035, 0.13],   // the stool's thickness and its depth into the room
  apron_m: 0.1,
};
const DRESS = {
  roller_w: [0.065, 0.115], blind_w: 0.09, roller_m: 0.05, hem_m: 0.02,
  rod_w: [0.1, 0.13], rod_m: 0.035, rod_over_m: 0.12, panel_w: [0.07, 0.12], panel_m: 0.145, pleats: 5, valance_m: 0.34,
  leaf_m: 0.025, leaf_max_m: 0.24,
};
/**
 * How far beside an opening its dressing may stand: furnishing (T-4073) keeps anything taller
 * than a sill clear of a window and this much either side of it, so nothing here goes further.
 */
export const BESIDE_M = 0.28;
/** A window's head, segments of its arch. */
const ARCH_SEGMENTS = { segmental: 6, round: 8 };

const EPS = 1e-9;

// --- (u, v) polygons ---------------------------------------------------------------------

/** Keep the part of a convex polygon where a*u + b*v + c >= 0. */
export function clipUV(poly, a, b, c) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    const fp = a * p[0] + b * p[1] + c, fq = a * q[0] + b * q[1] + c;
    if (fp >= -EPS) out.push(p);
    if ((fp >= -EPS) !== (fq >= -EPS)) { const t = fp / (fp - fq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  }
  const clean = out.filter((p, i) => { const q = out[(i + out.length - 1) % out.length]; return out.length < 2 || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-9; });
  return clean.length >= 3 ? clean : [];
}
const areaUV = (poly) => { let s = 0; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; s += p[0] * q[1] - q[0] * p[1]; } return s / 2; };

/**
 * The opening's outline, counter-clockwise in (u, v): square from the sill to the spring, then
 * a circular arc through the crown (no higher than a half circle).
 */
export function outlineOf(u0, u1, v0, spring, crown, form = 'flat') {
  const rect = [[u0, v0], [u1, v0], [u1, crown], [u0, crown]];
  if (form === 'flat' || !(crown - spring > 0.005) || spring <= v0) return rect;
  const half = (u1 - u0) / 2, rise = Math.min(crown - spring, half), uc = (u0 + u1) / 2;
  const R = (half * half + rise * rise) / (2 * rise), vc = spring + rise - R, phi = Math.asin(Math.min(1, half / R));
  const K = ARCH_SEGMENTS[form] ?? 6, out = [[u0, v0], [u1, v0], [u1, spring]];
  for (let k = 1; k < K; k++) { const th = phi - (2 * phi * k) / K; out.push([uc + R * Math.sin(th), vc + R * Math.cos(th)]); }
  out.push([u0, spring]);
  return out;
}

/** A convex counter-clockwise polygon with edge i moved in by dist[i] (out where negative). */
export function insetConvex(poly, dist) {
  const n = poly.length, lines = [];
  for (let i = 0; i < n; i++) {
    const p = poly[i], q = poly[(i + 1) % n], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const t = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], m = [-t[1], t[0]];
    lines.push({ p: [p[0] + m[0] * dist[i], p[1] + m[1] * dist[i]], t });
  }
  return poly.map((_, i) => {
    const a = lines[(i + n - 1) % n], b = lines[i];
    const den = a.t[0] * b.t[1] - a.t[1] * b.t[0];
    if (Math.abs(den) < 1e-12) return b.p;
    const s = ((b.p[0] - a.p[0]) * b.t[1] - (b.p[1] - a.p[1]) * b.t[0]) / den;
    return [a.p[0] + a.t[0] * s, a.p[1] + a.t[1] * s];
  });
}

/** Where the vertical line u meets the top of a convex polygon (its highest v there). */
function topAt(poly, u) {
  let best = -Infinity;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    const lo = Math.min(p[0], q[0]), hi = Math.max(p[0], q[0]);
    if (u < lo - 1e-9 || u > hi + 1e-9) continue;
    if (Math.abs(q[0] - p[0]) < 1e-12) best = Math.max(best, p[1], q[1]);
    else best = Math.max(best, p[1] + (q[1] - p[1]) * (u - p[0]) / (q[0] - p[0]));
  }
  return best;
}

/** A small hash of a string, for the seeded choices (a blind's drop). */
function seeded(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0) / 4294967296;
}

// --- a plan's windows, as the outside draws them -------------------------------------------

/**
 * The glazing of every window of a kit-built plan, by the bay its portal answers:
 * Map(`side/floor/bay` -> glazing with the opening's own sill and head). Empty without a template.
 */
export function windowsOf(plan, template) {
  const out = new Map();
  if (!template || !plan?.footprint) return out;
  let ex;
  try { ex = exteriorOpenings(template, { ...plan.footprint, attached: !!plan.attached }); } catch { return out; }
  for (const o of ex.openings) if (o.glazing) out.set(`${o.side}/${o.floor}/${o.bay}`, { ...o.glazing, kind: o.kind, sill_m: o.sill_m, head_m: o.head_m });
  return out;
}

/** The plain sash of a window whose outside is not read: square, one light. */
export const PLAIN = { head: 'flat', lights: [1, 1], meeting: false, kind: 'plain' };

// --- drawing one window -----------------------------------------------------------------

/**
 * Draw one outside window into a room's wall. ctx:
 *   put(cls, pts3, uvs, normal3, tag)   assemble.mjs's builder
 *   p, d, n, y0                          the wall's frame (above)
 *   u0, u1, sill, head                   the opening along the wall and up it (the portal's)
 *   top                                  the room's ceiling over the opening (v)
 *   glazing                              windowsOf's entry, or PLAIN
 *   wallClass, fine                      the class the room's walls are, and whether it is a finished
 *                                        room (plaster or paper: a casing and a stool)
 *   sashClass                            the class the sash is drawn in
 *   dressing                             the room kind's `windows` ({ blind: [lo, hi], curtains }) or null
 *   curtain                              T-4581: { cloth, hem, hem_m }, the pattern layers a house's curtains
 *                                        and their hem are drawn in (cloth-patterns.mjs), or nothing
 *   seed                                 a string the window's seeded choices hang on
 *   tags                                 { sash, trim, dressing, glass, wall }
 *   clear(ua, ub, va, vb, w)             whether the box along the wall from ua to ub, va to vb up
 *                                        it and w out from it is clear of the room's furniture
 *                                        (T-4073's slots); the trim and the dressing yield to a
 *                                        piece standing or hung there, the window itself does not
 * Answers { cut: the outline to cut from the wall (u, v), panes: the glass the sun can pass, in
 * (u, v), dressed: what hangs in it, lights: the panes the bars divide the glass into, form: the
 * head, lights and meeting rail it was drawn to, with its sill, spring and crown (v) }.
 */
/** How far a finished window's stool stands over the reveal's sill (m): its top is never in the sill's plane. */
export const STOOL_PROUD_M = 0.004;

export function drawWindow(ctx) {
  const { put, p, d, n, y0, u0, u1, sill, head, top, glazing = PLAIN, wallClass, fine, sashClass, dressing, seed, tags } = ctx;
  const clear = ctx.clear ?? (() => true);
  const trimTag = tags.trim ?? tags.sash;
  // room beside the opening along the wall, before a corner or BESIDE_M
  const span = ctx.span ?? [-Infinity, Infinity];
  const room0 = Math.min(BESIDE_M, u0 - span[0]), room1 = Math.min(BESIDE_M, span[1] - u1), room = Math.min(room0, room1);
  const at = (u, v, w) => [p[0] + d[0] * u + n[0] * w, y0 + v, p[1] + d[1] * u + n[1] * w];
  const N = (nu, nv, nw) => [d[0] * nu + n[0] * nw, nv, d[1] * nu + n[1] * nw];
  const crown = head;
  const rise = glazing.spring_m !== undefined && glazing.head_m !== undefined ? Math.max(0, glazing.head_m - glazing.spring_m) : 0;
  const spring = crown - rise;
  const outline = outlineOf(u0, u1, sill, spring, crown, glazing.head);
  const under = (poly) => clipUV(poly, 0, -1, top);         // nothing above the ceiling
  // a quad or polygon in the plane w, facing the room
  // T-4529: `along` [du, dv] is the way a wooden member runs, and its grain with it (the scan's runs
  // along u): a casing's legs and a sash's stiles had theirs across them, a ladder up each side
  const face = (cls, poly, w, tag, along = null) => {
    const q = under(poly);
    if (!(q.length >= 3 && Math.abs(areaUV(q)) > 1e-8)) return;
    const L = along && Math.hypot(...along), [c, s] = L ? [along[0] / L, along[1] / L] : [1, 0];
    put(cls, q.map(([u, v]) => at(u, v, w)), L ? q.map(([u, v]) => [u * c + v * s, v * c - u * s]) : q, N(0, 0, 1), tag);
  };
  // a strip standing out of the wall along the segment a-b of a polygon, from w0 to w1, facing `m` in (u, v)
  const side = (cls, a, b, w0, w1, m, tag) => {
    if (Math.min(a[1], b[1]) >= top - 1e-6) return;
    const cut = (pt, other) => (pt[1] <= top ? pt : [pt[0] + (other[0] - pt[0]) * (pt[1] - top) / (pt[1] - other[1]), top]);
    const A = cut(a, b), Bq = cut(b, a), L = Math.hypot(Bq[0] - A[0], Bq[1] - A[1]);
    if (L < 1e-6) return;
    put(cls, [at(A[0], A[1], w0), at(Bq[0], Bq[1], w0), at(Bq[0], Bq[1], w1), at(A[0], A[1], w1)],
      [[0, w0], [L, w0], [L, w1], [0, w1]], N(m[0], m[1], 0), tag);
  };
  const inwardOf = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; };
  const runOf = (a, b) => [b[0] - a[0], b[1] - a[1]];
  const box = (cls, ua, ub, va, vb, wa, wb, faces, tag) => {
    const rect = [[ua, va], [ub, va], [ub, vb], [ua, vb]];
    if (faces.includes('f')) face(cls, rect, wb, tag, vb - va > ub - ua ? [0, 1] : null);
    if (faces.includes('b')) side(cls, [ub, va], [ua, va], wa, wb, [0, -1], tag);
    if (faces.includes('t')) side(cls, [ua, vb], [ub, vb], wa, wb, [0, 1], tag);
    if (faces.includes('l')) side(cls, [ua, vb], [ua, va], wa, wb, [-1, 0], tag);
    if (faces.includes('r')) side(cls, [ub, va], [ub, vb], wa, wb, [1, 0], tag);
  };

  // the reveal: the wall's edge round the opening, lined; in a cased window the lining is the
  // casing's wood (T-4075 critic round 1: a plaster soffit under a wooden arch read as a white seam)
  const C = Math.max(0, Math.min(SASH.casing_m, room - 0.03));
  const shop = glazing.kind === 'shop';
  const cased = fine && !shop && C > 0.02 && clear(u0 - C, u1 + C, sill, crown + C, SASH.lining_m);
  const lining = cased ? 'grained_wood' : wallClass;
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i], b = outline[(i + 1) % outline.length];
    side(lining, a, b, 0, SASH.lining_m, inwardOf(a, b), tags.sash);
  }

  // the sash: its frame, its bars, its glass
  const fr = SASH.frame_m, inner = insetConvex(outline, outline.map((_, i) => (i === 0 ? SASH.bottom_m : fr)));
  const w0 = SASH.back_m, w1 = SASH.face_m;
  for (let i = 0; i < outline.length; i++) {
    const j = (i + 1) % outline.length;
    face(sashClass, [outline[i], outline[j], inner[j], inner[i]], w1, tags.sash, runOf(outline[i], outline[j]));
    side(sashClass, inner[i], inner[j], w0, w1, inwardOf(inner[i], inner[j]), tags.sash);
  }
  const ivb = inner[0][1], iu0 = Math.max(inner[0][0], inner[inner.length - 1][0]), iu1 = Math.min(inner[1][0], inner[2][0]);
  const ivs = glazing.head === 'flat' ? Math.min(inner[2][1], inner[inner.length - 1][1]) : spring - fr;
  const [cols, rows] = glazing.lights ?? [1, 1];
  const bars = [];
  for (let k = 1; k < cols; k++) {
    const u = iu0 + (k * (iu1 - iu0)) / cols, half = (shop ? SASH.mullion_m : SASH.bar_m) / 2;
    const vt = Math.min(topAt(inner, u - half), topAt(inner, u + half));
    bars.push({ u: [u - half, u + half], v: [ivb, vt], w: w1 - 0.002, along: 'v' });
  }
  for (let k = 1; k < rows; k++) {
    const v = ivb + (k * (ivs - ivb)) / rows, meet = glazing.meeting && rows % 2 === 0 && k === rows / 2;
    const half = (meet ? SASH.meeting_m : SASH.bar_m) / 2;
    bars.push({ u: [iu0, iu1], v: [v - half, v + half], w: meet ? w1 + 0.008 : w1 - 0.004, along: 'u' });
  }
  for (const b of bars) box(sashClass, b.u[0], b.u[1], b.v[0], b.v[1], w0, b.w, b.along === 'v' ? 'flr' : 'fbt', tags.sash);
  face('glass', inner, SASH.glass_m, tags.glass);

  // the panes: the glass between the bars
  const us = [iu0 - 1, ...bars.filter((b) => b.along === 'v').map((b) => b.u).flat(), iu1 + 1];
  const vs = [ivb - 1, ...bars.filter((b) => b.along === 'u').map((b) => b.v).flat(), crown + 1];
  let panes = [];
  for (let i = 0; i + 1 < us.length; i += 2) for (let j = 0; j + 1 < vs.length; j += 2) {
    let q = inner;
    q = clipUV(q, 1, 0, -us[i]); q = q.length ? clipUV(q, -1, 0, us[i + 1]) : q;
    q = q.length ? clipUV(q, 0, 1, -vs[j]) : q; q = q.length ? clipUV(q, 0, -1, vs[j + 1]) : q;
    q = q.length ? under(q) : q;
    if (q.length >= 3 && Math.abs(areaUV(q)) > 1e-6) panes.push(q);
  }

  const lights = panes.length;
  // the finished room's casing, stool and apron
  let casingTop = crown;
  if (cased) {
    const outer = insetConvex(outline, outline.map((_, i) => (i === 0 ? 0 : -C)));
    for (let i = 1; i < outline.length; i++) {
      const j = (i + 1) % outline.length;
      face('grained_wood', [outline[i], outline[j], outer[j], outer[i]], SASH.lining_m, trimTag, runOf(outline[i], outline[j]));
      side('grained_wood', outer[j], outer[i], 0, SASH.lining_m, inwardOf(outer[j], outer[i]), trimTag);
    }
    casingTop = Math.max(...outer.map((q) => q[1]));
    const [st, sd] = SASH.stool_m;
    if (clear(u0 - C - 0.02, u1 + C + 0.02, sill - st, sill, sd)) {
      // its top a few millimetres over the reveal's sill, never in its plane (T-4075: the two flickered)
      box('grained_wood', u0 - C - 0.02, u1 + C + 0.02, sill - st, sill + STOOL_PROUD_M, 0, sd, 'ftblr', trimTag);
      const a0 = sill - st - SASH.apron_m;
      if (a0 > 0.05 && clear(u0 - C, u1 + C, a0, sill - st, 0.02)) box('grained_wood', u0 - C, u1 + C, a0, sill - st, 0, 0.02, 'fblr', trimTag);
    }
  }

  // the dressing
  const dressed = [];
  if (dressing && !shop) {
    if (Array.isArray(dressing.blind)) {
      const [lo, hi] = dressing.blind, share = lo + (hi - lo) * seeded(`blind:${seed}`);
      const rt = Math.min(spring, top) - 0.02, r0 = rt - DRESS.roller_m;
      const vb = r0 - share * Math.max(0, r0 - (sill + 0.02));
      if (r0 > sill + 0.1 && clear(u0, u1, vb - DRESS.hem_m, rt, DRESS.roller_w[1])) {
        const ua = u0 + 0.01, ub = u1 - 0.01;
        box('textile', ua, ub, r0, rt, DRESS.roller_w[0], DRESS.roller_w[1], 'fbt', tags.dressing);
        if (vb < r0 - 0.01) {
          face('textile', [[ua + 0.01, vb], [ub - 0.01, vb], [ub - 0.01, r0], [ua + 0.01, r0]], DRESS.blind_w, tags.dressing);
          box('textile', ua + 0.01, ub - 0.01, vb - DRESS.hem_m, vb, DRESS.blind_w - 0.01, DRESS.blind_w + 0.01, 'fbt', tags.dressing);
        }
        // the sun comes in under the blind, and through the head above its roller
        const below = vb - DRESS.hem_m;
        panes = panes.flatMap((q) => [clipUV(q, 0, -1, below), clipUV(q, 0, 1, -rt)].filter((x) => x.length >= 3 && Math.abs(areaUV(x)) > 1e-6));
        dressed.push({ kind: 'blind', share: Math.round(share * 1000) / 1000 });
      }
    }
    if (dressing.curtains) {
      const rod = Math.min(casingTop + DRESS.rod_over_m, top - 0.03);
      const reach = (cased ? C : 0) + 0.035, P = Math.min(DRESS.panel_m, room - reach - 0.01);
      // T-4089: a first-class room's drapes hang in over the glass and are looped back under a
      // valance; a plain room's curtain stands beside the casing
      const over = dressing.drapes ? Math.max(0, Math.min(dressing.drapes * (u1 - u0), (u1 - u0) / 2 - 0.15)) : 0;
      const sides = over ? [[u0 - reach - P, u0 + over], [u1 - over, u1 + reach + P]] : [[u0 - reach - P, u0 - reach], [u1 + reach, u1 + reach + P]];
      const rodClear = clear(u0 - reach - P - 0.01, u1 + reach + P + 0.01, rod - DRESS.rod_m, rod, DRESS.rod_w[1]);
      // to the floor, or to the sill where a piece stands beside the window
      const foot = [0.02, sill - 0.05].find((v0) => sides.every(([ua, ub]) => clear(ua, ub, v0, rod, DRESS.panel_w[1])));
      if (rod - DRESS.rod_m > sill + 0.3 && P > 0.06 && rodClear && foot !== undefined) {
        {
          box('grained_wood', u0 - reach - P - 0.01, u1 + reach + P + 0.01, rod - DRESS.rod_m, rod, DRESS.rod_w[0], DRESS.rod_w[1], 'fbtlr', tags.dressing);
          for (const [si, [ua, ub]] of sides.entries()) {
            // shaded as a soft wave, not a zigzag: the cloth leans one way at a ridge, the other in a fall
            const fold = (i) => N((i % 2 ? 8 : -8) / 17, 0, 15 / 17);
            const k = DRESS.pleats, v0 = foot, v1 = rod - DRESS.rod_m;
            for (let i = 0; i < k; i++) {
              const a = ua + ((ub - ua) * i) / k, b = ua + ((ub - ua) * (i + 1)) / k;
              const wa = DRESS.panel_w[i % 2], wb = DRESS.panel_w[(i + 1) % 2];
              const L = Math.hypot(b - a, wb - wa), nu = -(wb - wa) / L, nw = (b - a) / L;
              const quad = (a0, b0, lo, hi, pattern) => {
                const w = (u) => wa + ((wb - wa) * (u - a)) / (b - a), face = N(nu, 0, nw);
                // the fold's lean at u, between the pleat's two edges
                const lean = (u) => { const t = (u - a) / (b - a), f0 = fold(i), f1 = fold(i + 1); if (u === a) return f0; if (u === b) return f1; let m = f0.map((x, j) => x + (f1[j] - x) * t);
                  // never behind the pleat's own face (a strip cut next the far edge starts where the wave leans away)
                  for (let n = 0; n < 4; n++) {
                    const l = Math.hypot(...m); m = m.map((x) => x / l);
                    if (m[0] * face[0] + m[1] * face[1] + m[2] * face[2] >= 0.3) break;
                    m = m.map((x, j) => x + face[j] * 0.35);
                  }
                  return m; };
                put('textile', [at(a0, lo, w(a0)), at(b0, lo, w(b0)), at(b0, hi, w(b0)), at(a0, hi, w(a0))],
                  [[a0, lo], [b0, lo], [b0, hi], [a0, hi]], N(nu, 0, nw), tags.dressing, over ? dressing.drape_tint : undefined,
                  [lean(a0), lean(b0), lean(b0), lean(a0)], pattern);
              };
              // T-4581: a house's muslin, with its coloured hem along the foot and down the edge next the glass
              const cloth = !over && ctx.curtain;
              if (!cloth) { quad(a, b, v0, v1); continue; }
              const h = Math.min(cloth.hem_m, (v1 - v0) / 4), inner = si === 0 ? i === k - 1 : i === 0;
              quad(a, b, v0, v0 + h, cloth.hem);
              if (!inner) { quad(a, b, v0 + h, v1, cloth.cloth); continue; }
              if (b - a <= h + 0.002) { quad(a, b, v0 + h, v1, cloth.hem); continue; }   // a narrow pleat is all hem
              const cut = si === 0 ? Math.max(a, b - h) : Math.min(b, a + h);
              quad(si === 0 ? a : cut, si === 0 ? cut : b, v0 + h, v1, cloth.cloth);
              quad(si === 0 ? cut : a, si === 0 ? b : cut, v0 + h, v1, cloth.hem);
            }
          }
          if (over) {
            // the valance across the head, and the daylight cut where the drapes hang over the panes
            const v1 = rod - DRESS.rod_m, v0 = v1 - DRESS.valance_m;
            const ua = u0 - reach - P - 0.02, ub = u1 + reach + P + 0.02, wf = DRESS.panel_w[1] + 0.035, wk = DRESS.panel_w[1] + 0.01;
            const tint = dressing.drape_tint;
            put('textile', [at(ua, v0, wf), at(ub, v0, wf), at(ub, v1, wf), at(ua, v1, wf)], [[ua, v0], [ub, v0], [ub, v1], [ua, v1]], N(0, 0, 1), tags.dressing, tint);
            put('textile', [at(ua, v0, wk), at(ub, v0, wk), at(ub, v0, wf), at(ua, v0, wf)], [[ua, wk], [ub, wk], [ub, wf], [ua, wf]], N(0, -1, 0), tags.dressing, tint);
            put('textile', [at(ua, v1, wk), at(ub, v1, wk), at(ub, v1, wf), at(ua, v1, wf)], [[ua, wk], [ub, wk], [ub, wf], [ua, wf]], N(0, 1, 0), tags.dressing, tint);
            for (const [uu, s] of [[ua, -1], [ub, 1]]) put('textile', [at(uu, v0, wk), at(uu, v0, wf), at(uu, v1, wf), at(uu, v1, wk)], [[wk, v0], [wf, v0], [wf, v1], [wk, v1]], N(s, 0, 0), tags.dressing, tint);
            panes = panes.map((q) => clipUV(clipUV(clipUV(q, 1, 0, -(u0 + over)), -1, 0, u1 - over), 0, -1, v0))
              .filter((x) => x.length >= 3 && Math.abs(areaUV(x)) > 1e-6);
          }
          dressed.push({ kind: 'curtains', to: foot < sill - 0.1 ? 'floor' : 'sill', ...(over ? { drapes: Math.round(over * 1000) / 1000 } : {}) });
        }
      }
    }
    // inside shutters of boards, folded back against the wall either side: leaves no wider
    // than DRESS.leaf_max_m, as many as half the opening needs
    if (dressing.shutters) {
      const half = (u1 - u0) / 2, k = Math.ceil(half / DRESS.leaf_max_m - 1e-9), lw = half / k;
      const off = cased ? C + 0.01 : 0.01, top1 = Math.min(spring, top) - 0.01;
      const leaves = [[u0 - off - lw, u0 - off], [u1 + off, u1 + off + lw]];
      if (off + lw <= room && top1 > sill + 0.3 && leaves.every(([ua, ub]) => clear(ua, ub, sill + 0.01, top1, k * DRESS.leaf_m))) {
        for (const [ua, ub] of leaves) box(sashClass, ua, ub, sill + 0.01, top1, 0, k * DRESS.leaf_m, 'ftblr', tags.dressing);
        dressed.push({ kind: 'shutters', leaves: 2 * k });
      }
    }
  }
  return { cut: outline, panes, dressed, lights,
    form: { head: glazing.head ?? 'flat', lights: glazing.lights ?? [1, 1], meeting: !!glazing.meeting, spring, crown, sill } };
}
