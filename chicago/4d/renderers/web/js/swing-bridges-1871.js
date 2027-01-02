// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * swing-bridges-1871.js — the 1871 city's swing bridges open for the vessel the visitor steers.
 *
 * Kevin, 2026-12-04: "make sure we can pilot and drive boats in 1871". The river was crossed every
 * block or two by a centre-pivot swing bridge, and every vessel in the river passed them open: the
 * Board of Public Works' 1871 report (p. 48) calls them "all truss bridges, revolving upon a centre
 * pier, and giving a passage-way for vessels upon either side, when open". So when the visitor's
 * vessel comes up to one, its tender swings the span a quarter turn onto its protection pier, she
 * passes on either side of it, and it swings back once she is clear.
 *
 * THE DRAWN BRIDGE STAYS AS IT IS. The 22 bridges are merged into the context city's few
 * infrastructure draws (city_1871_emit.py draw_bridge), deck end to end in one strip, so the span
 * cannot be lifted out of them. Instead, while a bridge swings, the infrastructure materials leave
 * out (discard) what lies in its swing span's box above the rest piers, and a span built here from
 * the same numbers (deck, stringers, floor beams, railings, trusses, lamps: bridge_dress's forms,
 * simplified) is drawn in its place, turned about the pivot. MAX_SWINGING bridges at most at once
 * (those ahead and the one closing astern; four since 2026-12-25, for a vessel at thirty knots); otherwise nothing is drawn and the discard test is one uniform
 * compare. Built when first swung, one draw, weathered like the city's structures.
 *
 * THE RAILWAYS' BRIDGES SWING TOO (T-4117). Kevin, 2026-12-09, at the helm of the bark Fontenelle by
 * Kinzie and Kingsbury: "I ran the boat into the train ... it penetrated went through the tracks ...
 * if we run into a bridge we should stop and not penetrate, it should raise if the bridge correctly was
 * raised in the era". The river was a navigable harbour and the roads crossed it on the same centre-pivot
 * swing bridges as the streets (the Galena road's crossing at Kinzie Street shows as a swing bridge
 * in the 1857 bird's-eye view; the Board's report describes every river bridge as revolving on a
 * centre pier). So every railway deck data/railway/1871.json lays over the river (`deck` kind
 * 'bridge') swings as well: one span over each stretch of water it crosses, a double track's two
 * decks one bridge, turned on a round timber pivot pier. A railway bridge opens only when no train is
 * on it or coming (a vessel waited for the train), and closes for a train once the hull is clear.
 * Closed, its deck stops her as a street bridge's does. Which spans are pivoted where, their length
 * and pier are ours (L-1871-rail-swing-bridges-4117).
 *
 * Reconstructed play: how long a swing takes and when the tender starts it are ours
 * (L-fleet-helm-1871-3553).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { weather } from './weathering.js';
import { bridgeCurves, bowstring, bridgeLampPositions } from './bridge-curves-1871.js';

const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** Seconds for the quarter turn (the real ones took a minute or two; the visitor's tender is quick). */
export const SWING_S = 16;
/** A bridge is asked to open when the vessel is this near it (m) and coming on; it closes once she is this far off. */
const ASK_M = 110, CLEAR_M = 95;
const MAX_SWINGING = 4;
/** Kevin, 2026-12-25 (thirty knots): the tender sees a faster vessel further off, by this many seconds
 * of her way past SLOW_M_S, out to ASK_MOST_M, and swings his span up to QUICKEST times as fast for her. */
const SLOW_M_S = 4, ASK_AHEAD_S = 14, ASK_MOST_M = 340, QUICKEST = 2.5;
/** The city's merged meshes that run across a span: cut where a span is turned. */
const BRIDGE_LAYERS = new Set(['bridges', 'bridge_trusses', 'bridge_rails', 'bridge_lamps']);
/** How far under the deck the cut reaches (m). The emitter hangs the deck's edge stringers 0.6 m
 * deep (a 0.3 m beam at deck - 0.3) and its floor beams 0.51 m; a shallower cut left their bottom
 * edges across the open river as a thin grey line (Kevin, 2026-12-04). The pivot pier's top is
 * at deck - 0.75 and stays. */
const CUT_DEPTH_M = 0.64;

const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const C = {
  plank: [0.44, 0.38, 0.3].map(lin), timber: [0.34, 0.27, 0.2].map(lin), iron: [0.15, 0.17, 0.16].map(lin),
  // T-4170: horse-railway-1871.js's RAIL_DARK and RAIL_BRIGHT
  rail: [0x2c / 255, 0x28 / 255, 0x22 / 255].map(lin), head: [0x85 / 255, 0x7f / 255, 0x74 / 255].map(lin),
};

/** The bridges, as numbers: pivot, axis, span, width, deck height, its fixed approaches' ends. */
export function swingBridgeRows(doc) {
  const decks = new Map((doc?.walk_decks ?? []).filter((d) => d.kind === 'bridge').map((d) => [d.id, d]));
  const deckY = +(doc?.surface_heights_m?.bridge ?? 3.27);
  const rows = [];
  for (const b of doc?.bridges ?? []) {
    const d = decks.get(b.id);
    if (!d || !Array.isArray(d.axis_endpoints) || !Array.isArray(b.center)) continue;
    const [A, B] = d.axis_endpoints;
    const de = B[0] - A[0], dn = B[1] - A[1], L = Math.hypot(de, dn);
    if (!(L > 10)) continue;
    const ue = de / L, un = dn / L;
    const tp = (b.center[0] - A[0]) * ue + (b.center[1] - A[1]) * un;
    const span = Math.min(+b.swing_span_m || 55, 2 * Math.min(tp, L - tp) - 4);
    if (!(span > 8)) continue;
    rows.push({
      id: b.id, name: b.name, c: [b.center[0], b.center[1]], ue, un, A, B, L, tp, span,
      W: +b.width_m || 16, road: +b.roadway_m || 12, y: deckY, iron: /all-iron|iron lattice/i.test(b.form ?? ''),
      pts: d.pts, angle: 0, target: 0, mesh: null,
    });
  }
  return rows;
}

/** The longest railway swing span (m); a wider stretch of water keeps fixed approaches over it. */
export const RAIL_SPAN_MAX_M = 70;
/** A stretch of water a railway deck crosses counts from this long (m). */
const RAIL_WATER_MIN_M = 12;
/** Water: the bed this far under the datum (m). */
const RAIL_WATER_BELOW_M = -0.5;
/** No railway span opens while a train on its way to it is this near its pivot (m), and an open one closes for it. */
export const TRAIN_NEAR_M = 220;
/** A vessel waits this long (s) for trains on their way; then the span opens and they wait for her (`setGates`). */
export const TRAIN_WAIT_S = 20;
/** The deck's timber under the rails (railway-decks.js): a tie's seat and depth, the girders' depth. */
const RAIL_SEAT_M = 0.049, RAIL_TIE_M = 0.12, RAIL_GIRDER_M = 1.1;

/** One railway track's line: s → { e, n, te, tn }, and its bed heights (the deck's grade) at s. */
function railLine(t) {
  const pts = t.centreline_local_m, cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const find = (s) => {
    let lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= s) lo = mid; else hi = mid; }
    return [lo, hi, clamp((s - cum[lo]) / Math.max(cum[hi] - cum[lo], 1e-9), 0, 1)];
  };
  const bedM = Array.isArray(t.bed_m) && t.bed_m.length === pts.length ? t.bed_m : null;
  return {
    length: cum.at(-1),
    at(s) {
      const [lo, hi, f] = find(clamp(s, 0, cum.at(-1)));
      const a = pts[lo], b = pts[hi], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return { e: a[0] + (b[0] - a[0]) * f, n: a[1] + (b[1] - a[1]) * f, te: (b[0] - a[0]) / L, tn: (b[1] - a[1]) / L };
    },
    y(s) { if (!bedM) return 3.4; const [lo, hi, f] = find(clamp(s, 0, cum.at(-1))); return bedM[lo] * (1 - f) + bedM[hi] * f; },
  };
}

/**
 * Where the 1871 railways cross the river: a swing span over each stretch of water a `bridge` deck
 * spans (the bed under its line deeper than RAIL_WATER_BELOW_M for RAIL_WATER_MIN_M or more), the
 * two decks of a double track that cross together one bridge. Each row has the street rows' numbers
 * (pivot, axis, span, width, ends) and `rail`: its tracks' offsets across the deck from the pivot,
 * the deck's top, and the top of the pivot pier its girders sit on.
 * @param {object} doc  data/railway/1871.json
 * @param {(e: number, n: number) => number} bed  the bed under (e, n) (water below 0)
 */
export function railSwingRows(doc, bed) {
  const gauge = +(doc?.gauge_m ?? 1.435);
  // Every deck over the river, with its line and its middle.
  const decks = [];
  for (const t of doc?.tracks ?? []) {
    if (!(t.centreline_local_m?.length >= 2)) continue;
    let line = null;
    for (const d of t.deck ?? []) {
      if (d.kind !== 'bridge' || !(d.to_s - d.from_s > RAIL_WATER_MIN_M)) continue;
      line ??= railLine(t);
      decks.push({ t, d, line, m: line.at((d.from_s + d.to_s) / 2) });
    }
  }
  // A double track's two decks over the same water (parallel, a few metres apart): one bridge, read on
  // the first one's line with the other's offset across it.
  const used = new Set(), rows = [];
  for (const k of decks) {
    if (used.has(k)) continue;
    used.add(k);
    const right = [k.m.tn, -k.m.te];
    const mates = [k];
    for (const o of decks) {
      if (used.has(o) || Math.abs(o.m.te * k.m.te + o.m.tn * k.m.tn) < 0.95) continue;
      const de = o.m.e - k.m.e, dn = o.m.n - k.m.n;
      if (Math.abs(de * right[0] + dn * right[1]) < 12 && Math.abs(de * k.m.te + dn * k.m.tn) < 30) { mates.push(o); used.add(o); }
    }
    const offs = mates.map((o) => (o.m.e - k.m.e) * right[0] + (o.m.n - k.m.n) * right[1]);
    // The stretches of water under any of its tracks, a gap of a few metres closed.
    const { d, line } = k;
    const runs = [];
    let open = null;
    for (let s = d.from_s; s <= d.to_s + 1e-6; s += 1) {
      const p = line.at(s);
      const wet = offs.some((o) => bed(p.e + p.tn * o, p.n - p.te * o) < RAIL_WATER_BELOW_M);
      if (wet) { if (open && s - open[1] <= 4) open[1] = s; else { if (open) runs.push(open); open = [s, s]; } }
    }
    if (open) runs.push(open);
    const wet = runs.filter(([a, b]) => b - a >= RAIL_WATER_MIN_M);
    wet.forEach(([w0, w1], j) => {
      const lo = j === 0 ? d.from_s : (wet[j - 1][1] + w0) / 2;
      const hi = j === wet.length - 1 ? d.to_s : (w1 + wet[j + 1][0]) / 2;
      const sc = (w0 + w1) / 2;
      const span = Math.min(w1 - w0 + 6, RAIL_SPAN_MAX_M, 2 * Math.min(sc - lo, hi - sc) - 2);
      if (!(span > 8)) return;
      const p = line.at(sc);
      const ue = p.te, un = p.tn;
      // The pivot midway across its tracks; each track's offset to the right of it.
      const mid = (Math.max(...offs) + Math.min(...offs)) / 2;
      const ce = p.e + un * mid, cn = p.n - ue * mid;
      const offsets = offs.map((o) => o - mid);
      const back = sc - lo, ahead = hi - sc, L = back + ahead;
      const W = Math.max(...offsets) - Math.min(...offsets) + gauge + 2.8;
      const top = line.y(sc) + RAIL_SEAT_M - RAIL_TIE_M;
      const company = (doc.lines?.[k.t.line]?.company ?? k.t.company ?? '').replace(/\s*\(.*\)$/, '');
      rows.push({
        id: `rail:${mates.map((o) => o.t.id).join('+')}@${Math.round(sc)}`,
        name: /^the /i.test(company) ? `the bridge of ${company}` : `the ${company || 'railway'} bridge`,
        c: [ce, cn], ue, un, A: [ce - ue * back, cn - un * back], B: [ce + ue * ahead, cn + un * ahead], L, tp: back, span,
        W, road: W, y: top, iron: false, angle: 0, target: 0, mesh: null,
        pts: rect(ce + ue * (ahead - back) / 2, cn + un * (ahead - back) / 2, ue, un, L / 2, W / 2 + 0.4),
        rail: { tracks: mates.map((o) => o.t.id), offsets, gauge, pierTop: top - RAIL_GIRDER_M, bed: Math.min(bed(ce, cn), -1) },
        cutY: top - RAIL_GIRDER_M - 0.03,
      });
    });
  }
  return rows;
}

/**
 * T-4170 (L2, left by T-3944..T-3953: "horse-car rails across the swing-bridge decks"). The horse
 * railways' tracks that cross a street span (data/transport/horse_railways_1871.json `rails`), as
 * offsets across its deck from the pivot: a track counts where its centreline runs along the deck
 * (within 20 degrees of its axis) through the span. The span drawn turned carries their rails.
 */
export function horseTracksOver(r, doc) {
  const out = [];
  if (!r || r.rail || !Array.isArray(doc?.rails)) return out;
  const half = r.span / 2;
  for (const rail of doc.rails) {
    const pts = rail.pts ?? [];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const de = b[0] - a[0], dn = b[1] - a[1], L = Math.hypot(de, dn);
      if (!(L > 1) || Math.abs((de * r.ue + dn * r.un) / L) < Math.cos(20 * DEG)) continue;
      // where the segment passes the pivot: its offset across the deck, if the pivot lies along it
      const t = ((r.c[0] - a[0]) * de + (r.c[1] - a[1]) * dn) / (L * L);
      const along0 = (a[0] - r.c[0]) * r.ue + (a[1] - r.c[1]) * r.un, along1 = (b[0] - r.c[0]) * r.ue + (b[1] - r.c[1]) * r.un;
      if (Math.min(along0, along1) > -half + 1 || Math.max(along0, along1) < half - 1) continue;
      const pe = a[0] + de * clamp(t, 0, 1), pn = a[1] + dn * clamp(t, 0, 1);
      const across = (pe - r.c[0]) * -r.un + (pn - r.c[1]) * r.ue;
      if (Math.abs(across) < r.W / 2 && !out.some((o) => Math.abs(o - across) < 0.5)) out.push(across);
    }
  }
  return out;
}

/** T-4170: a street span not shut, as the horse cars read it (openRailSpans' boxes). */
export function openStreetSpans(rows) {
  const out = [];
  for (const r of rows) if (!r.rail && (r.angle > 0.001 || r.target > 0)) out.push({ id: r.id, c: r.c, ue: r.ue, un: r.un, half: r.span / 2 + 1, wide: r.W / 2 + 1 });
  return out;
}

/** T-4170: the railway spans not shut (swinging, open, or asked to open), as the trains read them: a box about
 *  each pivot along its deck, a metre past the span's ends and its edges. */
export function openRailSpans(rows) {
  const out = [];
  for (const r of rows) if (r.rail && (r.angle > 0.001 || r.target > 0)) out.push({ id: r.id, c: r.c, ue: r.ue, un: r.un, half: r.span / 2 + 1, wide: r.W / 2 + 1 });
  return out;
}

const rect = (ce, cn, ae, an, half, wide) => {
  const pe = -an, pn = ae;
  return [[ce - ae * half - pe * wide, cn - an * half - pn * wide], [ce + ae * half - pe * wide, cn + an * half - pn * wide],
    [ce + ae * half + pe * wide, cn + an * half + pn * wide], [ce - ae * half + pe * wide, cn - an * half + pn * wide]];
};

// Allow the floor beams and railing fittings to project past the plank edges.
function swingExclusionRadius(r) {
  return Math.max(r.span / 2 + 1, (Math.hypot(r.span / 2, r.W / 2) + 0.25) / Math.cos(Math.PI / 20));
}

/** What stops a vessel at bridge `r` as it stands: its whole deck shut, the swing's circle while it turns, its approaches and protection pier open. */
export function bridgeObstacles(r) {
  const out = [];
  const half = r.span / 2;
  if (r.angle <= 0.001 && r.target === 0) {
    out.push({ id: r.id, kind: 'swing_bridge', pts: r.pts, wait: r.waiting ? (r.rail ? 'a train is on the bridge' : 'a horse car is on the bridge') : null });
    return out;
  }
  // The fixed approaches either side of the swing span.
  const a0 = r.tp - half, a1 = r.L - (r.tp + half);
  if (a0 > 0.5) out.push({ id: `${r.id}:a`, kind: 'bridge', pts: rect(r.A[0] + r.ue * a0 / 2, r.A[1] + r.un * a0 / 2, r.ue, r.un, a0 / 2, r.W / 2) });
  if (a1 > 0.5) out.push({ id: `${r.id}:b`, kind: 'bridge', pts: rect(r.B[0] - r.ue * a1 / 2, r.B[1] - r.un * a1 / 2, r.ue, r.un, a1 / 2, r.W / 2) });
  if (r.angle >= 89.9) {
    // Open: the span lies along the river on its protection pier.
    out.push({ id: `${r.id}:pier`, kind: 'pier', pts: rect(r.c[0], r.c[1], -r.un, r.ue, half + 0.5, Math.max(6, r.W * 0.42, r.W / 2) + 0.5) });
  } else {
    // T-4780. A rotating deck sweeps its corners, not just its centreline.
    // The edge midpoints of this polygon must enclose that entire circle.
    const radius = swingExclusionRadius(r);
    const pts = [];
    for (let k = 0; k < 20; k++) { const a = (k / 20) * Math.PI * 2; pts.push([r.c[0] + Math.cos(a) * radius, r.c[1] + Math.sin(a) * radius]); }
    out.push({ id: `${r.id}:swing`, kind: 'swing_bridge_moving', pts });
  }
  return out;
}

/* ------------------------------------------------------------------ the span */

function beam(parts, a, b, t, color, h = t) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz);
  if (!(len > 1e-4)) return;
  const g = new THREE.BoxGeometry(len, h, t);
  const dir = new THREE.Vector3(dx, dy, dz).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
  g.applyQuaternion(q);
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  parts.push(painted(g, color));
}
function box(parts, c, s, color) {
  const g = new THREE.BoxGeometry(s[0], s[1], s[2]);
  g.translate(c[0], c[1], c[2]);
  parts.push(painted(g, color));
}
function painted(g, color) {
  const n = g.getAttribute('position').count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set(color, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g.index ? g.toNonIndexed() : g;
}

/** The span's round and bowed members as one painted part, a face on its own corners as the others' are. */
function curvedParts(r, half) {
  const p = [], n = [], c = [];
  bridgeCurves(r, (kind, P, N) => {
    const at = P.map(([t, o, y]) => [t, y, o]), nr = N.map(([t, o, y]) => [t, y, o]);
    const [u, v] = [1, 2].map((k) => at[k].map((x, j) => x - at[0][j]));
    const out = (u[1] * v[2] - u[2] * v[1]) * nr[0][0] + (u[2] * v[0] - u[0] * v[2]) * nr[0][1] + (u[0] * v[1] - u[1] * v[0]) * nr[0][2] > 0;
    for (const k of out ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { p.push(...at[k]); n.push(...nr[k]); c.push(...C[kind]); }
  }, { sub: 4, rod: 10, post: 14, caps: true, half });
  const g = new THREE.BufferGeometry();
  for (const [name, a] of [['position', p], ['normal', n], ['color', c]]) g.setAttribute(name, new THREE.Float32BufferAttribute(a, 3));
  return g;
}

/**
 * The swing span in its own frame: x along the deck from the pivot, z across, y up from the water
 * (three's axes, so the group turns about y at the pivot). Mirrors bridge_dress's forms.
 */
export function buildSpanGeometry(r) {
  const parts = [];
  const half = r.span / 2 - 0.1, W = r.W, Y = r.y, road = r.road;
  const P = (t, off, y) => [t, y, off];
  // The emitter's beams are sized by their half thickness (bridge_dress), so the turned span's are too: at
  // half that, a bridge thinned as it began to swing (the 1871 smooth sweep, 2026-12-24).
  const bar = (a, b, t, color, h = t) => beam(parts, a, b, 2 * t, color, 2 * h);
  // The deck and its edge stringers, the floor beams under it.
  box(parts, [0, Y - 0.06, 0], [2 * half, 0.12, W], C.plank);
  for (const s of [-1, 1]) bar(P(-half, s * (W / 2 - 0.15), Y - 0.303), P(half, s * (W / 2 - 0.15), Y - 0.303), 0.3, C.timber);
  const panels = Math.max(6, 2 * Math.round(r.span / 9));
  for (let k = 0; k <= panels; k++) { const t = -half + (2 * half * k) / panels; bar(P(t, -W / 2, Y - 0.35), P(t, W / 2, Y - 0.35), 0.16, C.timber); }
  // The footway railings, a post every 2.2 m.
  for (const s of [-1, 1]) {
    const off = s * (W / 2 - 0.1);
    bar(P(-half, off, Y + 1.1), P(half, off, Y + 1.1), 0.07, C.timber);
    bar(P(-half, off, Y + 0.58), P(half, off, Y + 0.58), 0.045, C.timber);
    const posts = Math.max(2, Math.round((2 * half) / 2.2));
    for (let k = 0; k <= posts; k++) { const t = -half + (2 * half * k) / posts; bar(P(t, off, Y), P(t, off, Y + 1.18), 0.07, C.timber); }
  }
  // The trusses: an iron lattice girder, or two timber bowstrings deepest over the pivot.
  if (r.iron) {
    const depth = 2.7, n = Math.max(8, 2 * Math.round(r.span / 3.2));
    for (const s of [-1, 1]) {
      const off = s * road / 2, a0 = -half + 2.2, a1 = half - 2.2;
      bar(P(-half, off, Y + 0.2), P(half, off, Y + 0.2), 0.12, C.iron);
      bar(P(a0, off, Y + depth), P(a1, off, Y + depth), 0.13, C.iron);
      bar(P(-half, off, Y + 0.2), P(a0, off, Y + depth), 0.13, C.iron);
      bar(P(half, off, Y + 0.2), P(a1, off, Y + depth), 0.13, C.iron);
      for (let k = 0; k < n; k++) {
        const t0 = a0 + ((a1 - a0) * k) / n, t1 = a0 + ((a1 - a0) * (k + 1)) / n;
        bar(P(t0, off, Y + 0.2), P(t1, off, Y + depth), 0.035, C.iron);
        bar(P(t1, off, Y + 0.2), P(t0, off, Y + depth), 0.035, C.iron);
      }
    }
  } else {
    const { rise, panels: n, at } = bowstring(r.span, half), arch = (t) => Y + at(t);
    for (const s of [-1, 1]) {
      const off = s * road / 2;
      bar(P(-half, off, Y + 0.2), P(half, off, Y + 0.2), 0.2, C.timber);
      for (let k = 0; k <= n; k++) {
        const t = -half + (2 * half * k) / n;
        if (k < n) {
          const t1 = -half + (2 * half * (k + 1)) / n;
          bar(P(t, off, Y + 0.3), P(t1, off, arch(t1) - 0.15), 0.07, C.timber);
          bar(P(t1, off, Y + 0.3), P(t, off, arch(t) - 0.15), 0.07, C.timber);
        }
        if (k === 0 || k === n) bar(P(t, off, Y + 0.2), P(t, off, arch(t)), 0.12, C.timber);
      }
    }
    bar(P(0, -road / 2, Y + rise - 0.15), P(0, road / 2, Y + rise - 0.15), 0.1, C.timber);
  }
  // The bowed chords, the round iron rods under them and the lamps' posts, as the shut bridge has them (bridge-curves-1871.js).
  parts.push(curvedParts(r, half));
  // T-4170: the horse railways' strap rails on the deck, as horse-railway-1871.js lays them on the street
  // (a dark iron band, its bright head), each track's two rails half its gauge and head either side
  if (r.horse?.offsets?.length) {
    const g = r.horse.half;
    for (const o of r.horse.offsets) for (const s of [-1, 1]) {
      box(parts, [0, Y + 0.008, o + s * g], [2 * half, 0.016, 0.15], C.rail);
      box(parts, [0, Y + 0.018, o + s * g], [2 * half, 0.008, 0.05], C.head);
    }
  }
  // T-4943. The same foot, lantern and cap as bridge_dress. The foot fits
  // over the last 5 cm of the round post in curvedParts.
  for (const [t, off] of bridgeLampPositions(r)) {
    box(parts, [t, Y + 3.11, off], [0.32, 0.12, 0.32], C.iron);
    box(parts, [t, Y + 3.38, off], [0.26, 0.42, 0.26], C.iron);
    box(parts, [t, Y + 3.64, off], [0.36, 0.1, 0.36], C.iron);
  }
  for (const g of parts) { g.deleteAttribute('uv'); }
  const geometry = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * A railway swing span in its own frame (as buildSpanGeometry): the deck railway-decks.js draws, two
 * deep timber girders under each track's rails, cross-ties on them every 0.6 m, and the rails as
 * railway.js lays them; a light hand rail along each edge for the bridge tender.
 */
export function buildRailSpanGeometry(r) {
  const parts = [];
  const half = r.span / 2 - 0.1, top = r.y, rl = r.rail, g = rl.gauge / 2;
  const P = (t, off, y) => [t, y, off];
  // T-4944. Put the tender's posts on the nearest ties, about 2.5 m apart.
  // Extend only the outboard ends of those ties to carry the posts.
  const ties = Math.max(2, Math.round((2 * half) / 0.6));
  const posts = Math.max(2, Math.round((2 * half) / 2.5));
  const postTies = new Set(Array.from({ length: posts + 1 }, (_, i) => Math.round(i * ties / posts)));
  const tieAt = k => -half + 0.12 + ((2 * half - 0.24) * k) / ties;
  const left = Math.min(...rl.offsets), right = Math.max(...rl.offsets), reach = g + 0.9;
  for (const o of rl.offsets) {
    // Across in the span's frame is +z to the right looking along +x: offsets are to the right.
    const z = o;
    for (const sd of [-1, 1]) {
      const zz = z + sd * (g + 0.03);
      box(parts, [0, top - RAIL_GIRDER_M / 2, zz], [2 * half, RAIL_GIRDER_M, 0.35], C.timber);
      // The rail: base on the tie's seat, 0.1 m high.
      box(parts, [0, top + RAIL_TIE_M + 0.05, z + sd * (g + 0.028)], [2 * half, 0.1, 0.06], C.iron);
    }
    for (let k = 0; k <= ties; k++) {
      const lo = z - (z === left && postTies.has(k) ? reach + 0.1 : 1.3);
      const hi = z + (z === right && postTies.has(k) ? reach + 0.1 : 1.3);
      box(parts, [tieAt(k), top + RAIL_TIE_M / 2, (lo + hi) / 2], [0.2, RAIL_TIE_M, hi - lo], C.plank);
    }
  }
  for (const z of [left - reach, right + reach]) {
    beam(parts, P(tieAt(0), z, top + 1), P(tieAt(ties), z, top + 1), 0.06, C.timber);
    for (const k of postTies) {
      const t = tieAt(k);
      beam(parts, P(t, z, top + RAIL_TIE_M), P(t, z, top + 1.05), 0.07, C.timber);
    }
  }
  for (const gg of parts) gg.deleteAttribute('uv');
  const geometry = mergeGeometries(parts, false);
  for (const gg of parts) gg.dispose();
  geometry.computeBoundingSphere();
  return geometry;
}

/** The railway spans' round timber pivot piers, in the world (always drawn: the pier stands open or shut). */
export function buildRailPierGeometry(rows) {
  const parts = [];
  for (const r of rows) {
    if (!r.rail) continue;
    const y0 = r.rail.bed - 0.5, y1 = r.rail.pierTop + 0.03;
    const R = Math.max(5, (Math.max(...r.rail.offsets) - Math.min(...r.rail.offsets)) / 2 + 3.2);
    // the 1871 smooth sweep (2026-12-20): a drum ten metres and more across, round in 40 (14 read as a polygon close by)
    const g = new THREE.CylinderGeometry(R, R * 1.04, y1 - y0, 40, 1, false);
    g.translate(r.c[0], (y0 + y1) / 2, -r.c[1]);
    parts.push(painted(g, C.timber));
  }
  if (!parts.length) return null;
  for (const gg of parts) gg.deleteAttribute('uv');
  const geometry = mergeGeometries(parts, false);
  for (const gg of parts) gg.dispose();
  geometry.computeBoundingSphere();
  return geometry;
}

/* ------------------------------------------------------------------ the cut in the drawn bridges */

const CUT_VERT_DECL = 'varying vec3 vSwP;\n';
// In the world, as project_vertex places it (an instanced or batched piece by its own matrix: the
// railway's ties and deck timbers are instances, T-4117).
const CUT_VERT = `
  vec4 swP4 = vec4(transformed, 1.0);
  #ifdef USE_BATCHING
    swP4 = batchingMatrix * swP4;
  #endif
  #ifdef USE_INSTANCING
    swP4 = instanceMatrix * swP4;
  #endif
  vSwP = (modelMatrix * swP4).xyz;
`;
const CUT_FRAG_DECL = `
uniform vec4 uSwA[${MAX_SWINGING}];
uniform vec4 uSwB[${MAX_SWINGING}];
varying vec3 vSwP;
`;
// A: (centre x, centre z, axis x, axis z) in three's world; B: (half along, half across, lowest y, on).
const CUT_FRAG = `
  for (int i = 0; i < ${MAX_SWINGING}; i++) {
    if (uSwB[i].w > 0.5) {
      vec2 d = vSwP.xz - uSwA[i].xy;
      float along = dot(d, uSwA[i].zw), across = dot(d, vec2(-uSwA[i].w, uSwA[i].z));
      if (abs(along) < uSwB[i].x && abs(across) < uSwB[i].y && vSwP.y > uSwB[i].z) discard;
    }
  }
`;

function patchCut(material, uniforms) {
  if (!material || material.userData.swingCut) return;
  material.userData.swingCut = true;
  const prior = material.onBeforeCompile;
  const priorKey = material.customProgramCacheKey;
  material.onBeforeCompile = function onBeforeCompile(shader, renderer) {
    if (typeof prior === 'function') prior.call(this, shader, renderer);
    if (!shader.vertexShader.includes('#include <project_vertex>') || !shader.fragmentShader.includes('void main() {')) return;
    shader.uniforms.uSwA = uniforms.uSwA;
    shader.uniforms.uSwB = uniforms.uSwB;
    shader.vertexShader = CUT_VERT_DECL + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>${CUT_VERT}`);
    shader.fragmentShader = CUT_FRAG_DECL + shader.fragmentShader.replace('void main() {', `void main() {${CUT_FRAG}`);
  };
  material.customProgramCacheKey = function customProgramCacheKey() {
    return `${priorKey ? priorKey.call(this) : ''}|swing-cut-v3`;
  };
  material.needsUpdate = true;
}

/**
 * T-4170 (L1, left by T-4117: "a railway span's cut deck keeps its old shadow"). The sun's shadow
 * pass draws a mesh with three's own depth material unless it carries one, so the cut never reached
 * it: the span turned away and its shadow still lay across the river. A mesh that casts a shadow and
 * has none of its own is given a depth material carrying the same cut (its map and alpha test kept,
 * so a cut-out keeps its holes).
 */
function cutShadow(o, uniforms) {
  if (!o.castShadow || Array.isArray(o.material)) return;
  if (o.customDepthMaterial) { patchCut(o.customDepthMaterial, uniforms); return; }
  const m = o.material ?? {};
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  d.name = `${m.name || o.name || 'mesh'}:swing-cut-depth`;
  if (m.alphaTest > 0) { d.alphaTest = m.alphaTest; d.map = m.map ?? null; d.alphaMap = m.alphaMap ?? null; }
  d.side = m.shadowSide ?? m.side ?? THREE.FrontSide;
  patchCut(d, uniforms);
  o.customDepthMaterial = d;
}

/**
 * @param {object} o  city () => the 1871 context city (doc, group) · rail () => { doc (data/railway/1871.json),
 *   group (railway.js's), trains (trains-1871.js's) } once they are up · bed (e, n) => the bed under (e, n) ·
 *   confidence · problems
 * @returns {{ rows, group, ask(craft, speed, dt), update(dt), obstaclesNear(e, n, r), dispose() }}
 */
export function createSwingBridges({ city = () => null, rail = () => null, horse = () => null, bed = null, confidence = null, problems = [] } = {}) {
  const group = new THREE.Group();
  group.name = 'swing-bridges-1871';
  const uniforms = {
    uSwA: { value: Array.from({ length: MAX_SWINGING }, () => new THREE.Vector4()) },
    uSwB: { value: Array.from({ length: MAX_SWINGING }, () => new THREE.Vector4()) },
  };
  let haste = 1;   // how much quicker than SWING_S the spans turn for her now
  let rows = null, patchedFor = null, material = null, railDone = false, railPatched = new WeakSet(), pierMesh = null, gatesFor = null, horseFor = null;
  const census = { bridges: 0, rail: 0, swinging: 0, opened: 0, waitedForTrain: 0 };

  /** The railway's own deck, rails and ties over the river: cut where a railway span is turned. */
  function patchRail() {
    const rl = rail?.();
    if (!rl?.group) return;
    const near = (o) => {
      const sph = o.boundingSphere ?? o.geometry?.boundingSphere;
      if (!sph) return true;
      const c = sph.center.clone().applyMatrix4(o.matrixWorld);
      return rows.some((r) => r.rail && Math.hypot(c.x - r.c[0], -c.z - r.c[1]) < sph.radius + r.L / 2 + 10);
    };
    rl.group.updateMatrixWorld?.(true);
    rl.group.traverse((o) => {
      if (!o.isMesh || railPatched.has(o)) return;
      railPatched.add(o);
      if (!near(o)) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) patchCut(m, uniforms);
      cutShadow(o, uniforms);
    });
  }
  /**
   * T-4170 (L2): the horse railways once they are up: their rails cut where a street span turns (the
   * span drawn turned carries its own), each street span told which tracks cross it, and the cars told
   * which spans are not shut, so none drives onto one.
   */
  function takeHorse() {
    const h = horse?.();
    if (!h?.group || h === horseFor || !rows) return;
    horseFor = h;
    for (const r of rows) if (!r.rail) {
      const offsets = horseTracksOver(r, h.doc);
      r.horse = offsets.length ? { offsets, half: (+(h.doc?.gauge_m ?? 1.435)) / 2 + (+(h.doc?.rail?.head_m ?? 0.05)) / 2 } : null;
    }
    h.group.traverse((o) => {
      if (!o.isMesh || !/^horse-railway:(track|horse-path|warped):/.test(o.name)) return;
      patchCut(o.material, uniforms);
    });
    h.setGates?.(() => openStreetSpans(rows ?? []));
  }
  /** A horse car on street span r (its body's middle within the span's reach of the pivot). */
  function carOn(r) {
    const h = horse?.();
    if (r.rail || !h?.obstacles) return false;
    try {
      return h.obstacles().some((o) => {
        const cs = o.print?.corners ?? o.print?.[0]?.corners;
        if (!cs?.length) return false;
        const e = cs.reduce((a, p) => a + p[0], 0) / cs.length, n = cs.reduce((a, p) => a + p[1], 0) / cs.length;
        return Math.hypot(e - r.c[0], n - r.c[1]) < r.span / 2 + 3;
      });
    } catch { return false; }
  }
  /**
   * A train on a railway span ('on'), or running toward it ('coming'); null for neither. A car standing in a
   * yard close by is neither: read as one, it kept the span shut for good (Kevin, 2026-12-25: "i got stuck
   * at the bridge").
   */
  function trainNear(r) {
    const trains = rail?.()?.trains;
    if (!r.rail || !trains?.runningNear) return null;
    let near = null;
    try {
      for (const c of trains.runningNear(r.c[0], r.c[1], 4 * TRAIN_NEAR_M)) {
        const de = c.e - r.c[0], dn = c.n - r.c[1];
        const along = Math.abs(de * r.ue + dn * r.un) - c.length / 2, across = Math.abs(-de * r.un + dn * r.ue);
        if (along < r.span / 2 + 3 && across < r.W / 2 + 2) return 'on';
        if (!(c.speed > 0.3 && c.de * de + c.dn * dn < 0)) continue;
        // a train under the visitor's hand may come five times as fast (drive-speed.js): inside what it
        // takes to stop, it has the span
        const far = Math.hypot(de, dn);
        if (c.speed > 13 && far < c.speed * 10) return 'on';
        if (far < TRAIN_NEAR_M) near = 'coming';
      }
    } catch { return null; }
    return near;
  }

  function ensure() {
    const c = city();
    if (!c?.doc) return rows ?? [];
    if (!rows) { rows = swingBridgeRows(c.doc); census.bridges = rows.length; }
    if (!railDone && bed) {
      const doc = rail?.()?.doc;
      if (doc) {
        railDone = true;
        try {
          const rr = railSwingRows(doc, bed);
          rows.push(...rr); census.rail = rr.length; census.bridges = rows.length;
          const g = buildRailPierGeometry(rr);
          if (g) {
            const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
            m.name = 'rail-swing-piers-1871';
            weather(m, 'structure');
            confidence?.patch?.(m);
            pierMesh = new THREE.Mesh(g, m);
            pierMesh.name = 'rail-swing-piers-1871';
            pierMesh.castShadow = true; pierMesh.receiveShadow = true;
            group.add(pierMesh);
          }
        } catch (err) { problems.push(`swing bridges: the railways' river crossings refused — ${err.message}`); }
      }
    }
    if (patchedFor !== c.group && c.group) {
      patchedFor = c.group;
      c.group.traverse((o) => {
        if (!o.isMesh) return;
        const layers = o.userData?.layers ?? [];
        if (!layers.some((l) => BRIDGE_LAYERS.has(l))) return;
        patchCut(o.material, uniforms);
        cutShadow(o, uniforms);
      });
    }
    return rows;
  }

  function spanMesh(r) {
    if (r.mesh) return r.mesh;
    try {
      if (!material) {
        material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
        material.name = 'swing-span-1871';
        weather(material, 'structure');
        confidence?.patch?.(material);
      }
      const mesh = new THREE.Mesh(r.rail ? buildRailSpanGeometry(r) : buildSpanGeometry(r), material);
      mesh.name = `swing-span:${r.id}`;
      mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.position.set(r.c[0], 0, -r.c[1]);
      mesh.visible = false;
      group.add(mesh);
      r.mesh = mesh;
    } catch (err) { problems.push(`swing bridges: ${r.id} span refused — ${err.message}`); r.mesh = null; }
    return r.mesh;
  }

  const out = {
    group, census, uniforms,
    get rows() { return ensure(); },
    /**
     * The vessel the visitor steers asks the bridges ahead of her to open: any within ASK_M whose deck
     * her course (or her own hull) meets, or whose pivot she is closing on. Those she is clear of close.
     */
    ask(craft, speed = 0, dt = 0) {
      const v = Math.abs(speed) || 0;
      haste = clamp(v / SLOW_M_S, 1, QUICKEST);
      const seen = clamp(ASK_M + (v - SLOW_M_S) * ASK_AHEAD_S, ASK_M, ASK_MOST_M);
      let list = ensure();
      if (!craft?.pose) { for (const r of list) r.target = 0; return; }
      const p = craft.pose, b = p.bearing * DEG, fe = Math.sin(b), fn = Math.cos(b);
      // The nearest first: no more are opened than can be drawn open at once.
      const away = (r) => Math.hypot(r.c[0] - p.e, r.c[1] - p.n);
      list = [...list].sort((x, y) => away(x) - away(y));
      let open = list.reduce((k, r) => k + (r.target > 0 || r.angle > 0.001 ? 1 : 0), 0);
      for (const r of list) {
        const de = r.c[0] - p.e, dn = r.c[1] - p.n, d = Math.hypot(de, dn);
        const ahead = de * fe + dn * fn;
        const across = Math.abs(-de * fn + dn * fe);
        // Close to it she need not head for it: a vessel lying at a shut bridge, however she has swung, is let through.
        const by = d < r.span / 2 + craft.length / 2 + 18;
        const want = by || (d < seen + craft.length / 2 && ahead > -craft.length / 2 - r.W / 2 && across < r.span / 2 + 30);
        // A railway span waits for a train on it or coming, and closes for one once she is clear of its sweep.
        let train = r.rail && (want || r.target === 90) ? trainNear(r) : null;
        if (!r.rail && want && r.target === 0 && r.angle === 0 && carOn(r)) train = 'on';
        // One only on its way is waited for a while; then it waits for her, and the span stays open till she is by.
        r.waited = !want ? 0 : r.waiting ? (r.waited ?? 0) + dt : (r.waited ?? 0);
        if (train === 'coming' && want && r.waited >= TRAIN_WAIT_S) train = null;
        if (train) {
          if (r.target === 0) { if (!r.waiting) census.waitedForTrain++; r.waiting = true; continue; }
          if (d > swingExclusionRadius(r) + craft.length / 2 + 1) { r.target = 0; r.waiting = true; }
          continue;
        }
        r.waiting = false;
        if (want) {
          if (r.target === 0) {
            if (r.angle <= 0.001 && open >= MAX_SWINGING) continue;
            census.opened++; open++; if (r.rail) patchRail();
          }
          r.target = 90;
        } else if (d > CLEAR_M + craft.length / 2) r.target = 0;
      }
    },
    update(dt) {
      const list = ensure();
      // T-4170 (L1): the trains are told which railway spans are not shut, and pull up short of them
      const trains = rail?.()?.trains;
      if (trains?.setGates && trains !== gatesFor) { gatesFor = trains; trains.setGates(() => openRailSpans(rows ?? [])); }
      takeHorse();
      let k = 0;
      for (const r of list) {
        if (r.angle !== r.target) {
          // Never back across a hull: a span closing waits while anything stands in its sweep (the caller's check).
          const step = (90 / SWING_S) * haste * clamp(dt, 0, 0.25);
          r.angle = r.target > r.angle ? Math.min(r.target, r.angle + step) : Math.max(r.target, r.angle - step);
        }
        const on = r.angle > 0.001;
        const m = on ? spanMesh(r) : r.mesh;
        if (m) {
          m.visible = on;
          // The deck's axis in three's world is (ue, -un); turn it about y by the swing.
          m.rotation.y = Math.atan2(r.un, r.ue) + r.angle * DEG;
        }
        if (on && k < MAX_SWINGING) {
          uniforms.uSwA.value[k].set(r.c[0], -r.c[1], r.ue, -r.un);
          uniforms.uSwB.value[k].set(r.span / 2 - 0.1, r.W / 2 + 0.6, r.cutY ?? r.y - CUT_DEPTH_M, 1);
          k++;
        } else if (!on && m && r.target === 0) {
          // Shut again: give the drawn bridge back and let the span go.
          group.remove(m); m.geometry.dispose(); r.mesh = null;
        }
      }
      for (let i = k; i < MAX_SWINGING; i++) uniforms.uSwB.value[i].w = 0;
      census.swinging = k;
    },
    /** Every obstacle the bridges make within `reach` of (e, n). */
    obstaclesNear(e, n, reach = 250) {
      const list = ensure(), outList = [];
      for (const r of list) if (Math.hypot(r.c[0] - e, r.c[1] - n) < reach + r.L / 2) outList.push(...bridgeObstacles(r));
      return outList;
    },
    /** Why bridge `id` stays shut for her now, or null: a train on it or coming. */
    waiting(id) { const r = (rows ?? []).find((x) => x.id === id); return r?.waiting ? (r.rail ? 'a train' : 'a horse car') : null; },
    /** Whether a span is turning or open (a closing span keeps its sweep clear of hulls). */
    swinging(id) { const r = (rows ?? []).find((x) => x.id === id); return !!r && r.angle > 0; },
    dispose() {
      for (const r of rows ?? []) if (r.mesh) { r.mesh.geometry.dispose(); r.mesh = null; }
      material?.dispose();
      if (pierMesh) { pierMesh.geometry.dispose(); pierMesh.material.dispose(); pierMesh = null; }
      for (const v of uniforms.uSwB.value) v.w = 0;
      group.clear();
    },
  };
  return out;
}
