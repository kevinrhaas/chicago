// SPDX-License-Identifier: GPL-3.0-or-later
// T-4404: the South Side's streets on 1 July 1933 — Chicago Surface Lines streetcars under their
// wires, automobiles and trucks going about the city, cars parked at the kerb, and the fair's own
// service vehicles on Leif Eriksen Drive. docs/RESEARCH/worlds-fairs/1933/CITY-TRAFFIC.md is the
// evidence page; the liberty is L-1933-city-traffic.
//
// What rests on evidence:
//   - which streets had streetcars: the 1933 Chicago Surface Lines map (chicagorailfan.com,
//     mapt1933) and the route histories (State, Indiana, 18th, Cermak, Cottage Grove, 26th, 31st,
//     35th), source csl_routes_1933_chicagorailfan;
//   - the cars' red and cream paint, adopted by CSL in the early 1920s (trolley_dodger_csl_cars);
//   - that "no vehicles except official ones are permitted in the Exposition enclosure"
//     (Official Guide, p. 143), so Leif Eriksen Drive inside the fair carries only service trucks
//     and a few official cars, slowly; and the Twenty-second Street line and the street car
//     terminals named on p. 142.
// What is reconstructed: every vehicle's model, colour, number and timing, the car type (a
// double-truck, two-man car of the CSL's 1908-14 classes), the stops at each corner, the
// terminals where a line leaves the modelled ground, the routing of the Indiana and Cottage
// Grove cars between their streets, the parking and the right of way at crossings.
//
// The streets are read at load from the context layer's batches (data/context/1933.json, never
// copied here), cut where a railway or a building footprint stands in the roadway, and joined
// into loops: each vehicle runs in the right-hand lane, turns at the end of its piece of street
// and comes back, keeps its distance from whatever is ahead in its lane, gives way at crossings
// (the cross street to the through street; first come at equals), and stops for the visitor and
// for the people near it. Past NEAR_M a vehicle is drawn from a plainer model of the same size
// and colour, so it never pops in or out of sight; past AWAY_M (T-4609), where it is about a
// pixel tall, it runs on undrawn.
//
// T-4589 (the owner, on a phone: the cars were "still pretty blocky"; people are never boxes):
// the driver was four boxes behind opaque glass. A near car, coupe or truck now has its windows
// cut and glazed (one transparent draw a kind, sharing the body's instances), a cabin to see
// into (bench backs, the wheel's rim), and the nearest moving ones a driver of the shared
// people layer: a 1904 suit body dealt a 1933 suit and hat (human-wear.js wornDress), seated
// and both hands closed on the wheel (fair-figures-1893.js bakeFigure, the Chrysler test
// car's grip), drawn instanced. Past the figures' reach, or before the people have loaded,
// the seat is empty behind the tinted glass. The box riders of the streetcar and the motor
// coach, which stood behind opaque panes, are gone; those two keep their dark glass.
import * as THREE from 'three';
import { smoothRuns } from './smooth-normals.js';
import { applySurface1933, surfaceCodes, CAR_TRIM, ENAMEL, SETTS, METAL, FABRIC, PLAIN } from './ground-materials-1933.js';
import { gradeStreet } from './south-access-1933.js';
import { reducedMotion } from './motion.js';
import { bicycleStep, sampleOf } from './team-drive.js';
import { PACES, speedStep, controlWords, standHere } from './land-drive-1933.js';
import { brakes } from './drive-speed.js';
import { ReachField, nearRange } from './reach-1933.js';
import { carLamps, driveLoops1933, driveHeight } from './lake-shore-drive-1933.js';
import { PARK } from './surroundings-1933.js';
import { roomOf } from './ride-floors.js';

/** Metres within which a vehicle is drawn whole, by scene detail (beyond: the plain model). */
export const NEAR_M = Object.freeze({ full: 130, balanced: 100, light: 60 });
/** T-4609: metres past which a vehicle is not drawn at all: on a phone a car there is 3 pixels
 *  long and one tall. The big ones (a streetcar, a double-deck coach) show twice as far. It keeps
 *  running all the while. */
export const AWAY_M = Object.freeze({ full: 1600, balanced: 1300, light: 900 });
const BIG = new Set(['streetcar', 'bus']);
/** Streets whose name is shared by several mapped streets: grouped by route id instead. */
const GENERIC = /South Side (avenue|cross street)|vicinity/;
/** Through streets: their traffic has the right of way over the cross streets (reconstructed). */
export const THROUGH = new Set(['South State Street', 'South Michigan Avenue', 'South Indiana Avenue',
  'South Cottage Grove Avenue', 'Cermak Road (East 22nd Street)', 'East 31st Street', 'East 35th Street',
  'South Wabash Avenue', 'South Park Avenue', 'East 26th Street', 'Roosevelt Road west of Illinois Central',
  'East 18th Street', 'Oakwood Boulevard (39th Street approach)']);
/** Streets with shops along them (more cars parked, more people on the walks). */
export const SHOPPING = new Set(['South State Street', 'East 31st Street', 'East 35th Street',
  'South Cottage Grove Avenue', 'Cermak Road (East 22nd Street)', 'East 26th Street', 'South Indiana Avenue',
  'East 18th Street', 'South Wabash Avenue', 'Roosevelt Road west of Illinois Central']);

/**
 * Chicago Surface Lines in July 1933 on the modelled streets (csl_routes_1933_chicagorailfan).
 * Each leg: a street, the way its cars run on the outward trip, and where the leg ends (the
 * next leg's street, or a named street the line ends at). Where a line leaves the modelled
 * ground (the Loop to the north, the city to the west and south) its cars turn back at the edge.
 */
const LINES = [
  { id: 'state', label: 'State', legs: [['South State Street', 's']] },
  { id: 'cottage', label: 'Cottage Grove', legs: [['South State Street', 's'], ['Cermak Road (East 22nd Street)', 'e'], ['South Cottage Grove Avenue', 's']] },
  { id: 'indiana', label: 'Indiana', legs: [['East 18th Street', 'e'], ['South Indiana Avenue', 's']] },
  { id: 'cermak', label: 'Cermak', legs: [['Cermak Road (East 22nd Street)', 'e']] },
  { id: '26th', label: '26th Street', legs: [['East 26th Street', 'e']], to: 'South Cottage Grove Avenue' },
  { id: '31st', label: '31st Street', legs: [['East 31st Street', 'e']] },
  { id: '35th', label: '35th Street', legs: [['East 35th Street', 'e']], to: 'South Cottage Grove Avenue' },
];
/**
 * T-4421. Chicago Motor Coach double-deck buses on the two boulevards the 1933 Surface Lines map
 * draws as motor coach streets (dark brown): Michigan Avenue and South Park Avenue. Each runs the
 * length of its street on the modelled ground and turns back at the edge, like the streetcars.
 */
const BUS_LINES = [
  { id: 'cmc-michigan', label: 'Michigan Avenue', legs: [['South Michigan Avenue', 's']], bus: true },
  { id: 'cmc-south-park', label: 'South Park Avenue', legs: [['South Park Avenue', 's']], bus: true },
];
const DIRS = { n: [0, 1], s: [0, -1], e: [1, 0], w: [-1, 0] };

const SOURCES = {
  street: ['usgs_jackson_park_quadrangle_1929', 'century_of_progress_1933_official_guide'],
  csl: ['csl_routes_1933_chicagorailfan', 'trolley_dodger_csl_cars', 'century_of_progress_1933_official_guide'],
  cmc: ['csl_routes_1933_chicagorailfan', 'chicagorailfan_cmc_roster', 'carter_cmc_double_deck_postcard_1920s'],
  drive: ['us_lake_survey_chicago_harbor_july_1933', 'rand_mcnally_century_progress_road_map_1933', 'century_of_progress_1933_official_guide', 'chicagology_getting_to_the_fair_1933', 'chicago_plan_commission_outer_drive_1929'],
};

/* ---------------------------------------------------------------------------------------- */
/* polylines                                                                                 */
/* ---------------------------------------------------------------------------------------- */
const hyp = Math.hypot;
function measure(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + hyp(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, cum, length: cum[cum.length - 1] };
}
function locate(line, s) {
  const { cum } = line;
  let a = 0, b = cum.length - 1;
  if (s <= 0) return [0, 0];
  if (s >= cum[b]) return [b - 1, 1];
  while (b - a > 1) { const m = (a + b) >> 1; if (cum[m] > s) b = m; else a = m; }
  return [a, (s - cum[a]) / ((cum[a + 1] - cum[a]) || 1)];
}
/** Point and unit direction (east, north) at chainage s. */
function at(line, s) {
  const [i, f] = locate(line, s);
  const p = line.pts[i], q = line.pts[i + 1] ?? p;
  const d = hyp(q[0] - p[0], q[1] - p[1]) || 1;
  return { e: p[0] + (q[0] - p[0]) * f, n: p[1] + (q[1] - p[1]) * f, u: (q[0] - p[0]) / d, v: (q[1] - p[1]) / d };
}
/** Every `step` metres along the line, from s0 to s1. */
function resample(line, s0, s1, step) {
  const out = [], k = Math.max(1, Math.ceil((s1 - s0) / step));
  for (let i = 0; i <= k; i++) { const p = at(line, s0 + (s1 - s0) * i / k); out.push([p.e, p.n]); }
  return out;
}
/** The line moved `d` metres to the right of its direction (US traffic keeps right). */
function offset(pts, d) {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const L = hyp(b[0] - a[0], b[1] - a[1]) || 1, u = (b[0] - a[0]) / L, v = (b[1] - a[1]) / L;
    return [p[0] + d * v, p[1] - d * u];
  });
}
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L));
  return hyp(px - ax - dx * t, py - ay - dy * t);
}
function crosses(ax, ay, bx, by, cx, cy, dx, dy) {
  const o = (px, py, qx, qy, rx, ry) => Math.sign((qx - px) * (ry - py) - (qy - py) * (rx - px));
  return o(ax, ay, bx, by, cx, cy) !== o(ax, ay, bx, by, dx, dy) && o(cx, cy, dx, dy, ax, ay) !== o(cx, cy, dx, dy, bx, by);
}
function lineDist(pts, e, n) {
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) best = Math.min(best, segDist(e, n, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]));
  return best;
}
function inside(pts, e, n) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > n) !== (yj > n) && e < (xj - xi) * (n - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
/**
 * T-4425: a body of `length` x 2 `half` standing on a loop at chainage s, as the simulation
 * draws it (its middle on the path, turned along the chord 1.5 m either side), and whether two
 * such bodies overlap (oriented rectangles, by separating axes, `pad` metres apart).
 */
function bodyOn(loop, s, length, half) {
  const L = loop.length, w = (x) => ((x % L) + L) % L;
  const p = at(loop, w(s)), q = at(loop, w(s + 1.5)), r = at(loop, w(s - 1.5));
  const du = q.e - r.e, dv = q.n - r.n, d = hyp(du, dv);
  return { e: p.e, n: p.n, u: d > 0.5 ? du / d : p.u, v: d > 0.5 ? dv / d : p.v, length, half };
}
function cornersOf(b, pad = 0) {
  const h = b.length / 2 + pad, w = b.half + pad;
  return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, c]) => [b.e + a * h * b.u + c * w * b.v, b.n + a * h * b.v - c * w * b.u]);
}
export function bodiesOverlap(a, b, pad = 0) {
  if (hyp(a.e - b.e, a.n - b.n) > (a.length + b.length) / 2 + 2 * pad + 3) return false;
  return cornersOverlap(cornersOf(a, pad), cornersOf(b, pad));
}
function cornersOverlap(A, B) {
  for (const P of [A, B]) for (let i = 0; i < 2; i++) {
    const ax = P[i + 1][0] - P[i][0], ay = P[i + 1][1] - P[i][1];
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const q of A) { const x = q[0] * ax + q[1] * ay; a0 = Math.min(a0, x); a1 = Math.max(a1, x); }
    for (const q of B) { const x = q[0] * ax + q[1] * ay; b0 = Math.min(b0, x); b1 = Math.max(b1, x); }
    if (a1 < b0 || b1 < a0) return false;
  }
  return true;
}
/**
 * T-4425 (Kevin, 2026-12-19, "Keep going": streetcars ran through each other at the corners and
 * the terminal crossovers): the stretches of streetcar track where a car on one track would foul
 * a car on another. At a corner the long body sweeps across the other track as it turns, at a
 * crossover one track runs into the other, where two lines cross each crosses the other's two
 * tracks, and where two lines share a street they foul where one turns off. Each such stretch is
 * a BLOCK, worked as a block signal: a car enters it only when no car is in (or has taken) a
 * stretch it fouls. Cars following one another along the same track (whatever their line) are
 * kept apart by their headway, not here. Returns [{ id, loop, s0, len, fouls: Set, holders: Set }],
 * s0 and len the stretch of the loop where a car's middle stands while its body fouls another
 * track (a block that fouls itself, a crossover's, takes one car at a time).
 */
export function trackBlocks(loops, length, half, { step = 2, pad = 0.3 } = {}) {
  const samples = [], C = 24, grid = new Map(), pairs = [];
  loops.forEach((loop, li) => {
    for (let s = 0; s < loop.length; s += step) {
      const b = bodyOn(loop, s, length, half), k = Math.floor(b.e / C) + ',' + Math.floor(b.n / C);
      const x = { li, s, b, c: cornersOf(b, pad), k: samples.length, hit: false, block: null };
      samples.push(x);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(x);
    }
  });
  const apart = (a, b) => { const L = loops[a.li].length, d = Math.abs(a.s - b.s); return Math.min(d, L - d); };
  for (const a of samples) {
    const cx = Math.floor(a.b.e / C), cy = Math.floor(a.b.n / C);
    for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gy = cy - 1; gy <= cy + 1; gy++) for (const b of grid.get(gx + ',' + gy) ?? []) {
      if (b.k <= a.k) continue;
      // Followers on one track (any line): their headway keeps them apart.
      if (a.b.u * b.b.u + a.b.v * b.b.v > 0.966) continue;
      // One car's own length of track.
      if (a.li === b.li && apart(a, b) < length + 2.5) continue;
      if (hyp(a.b.e - b.b.e, a.b.n - b.b.n) > length + 2 * pad || !cornersOverlap(a.c, b.c)) continue;
      a.hit = b.hit = true;
      pairs.push([a, b]);
    }
  }
  // Each run of fouling samples along a loop is one block.
  const out = [];
  loops.forEach((loop, li) => {
    const L = loop.length, mine = samples.filter((x) => x.li === li && x.hit);
    const runs = [];
    for (const x of mine) { const r = runs[runs.length - 1]; if (r && x.s - r.b <= 2 * step + 0.01) { r.b = x.s; r.xs.push(x); } else runs.push({ a: x.s, b: x.s, xs: [x] }); }
    if (runs.length > 1 && runs[0].a < step && runs[runs.length - 1].b > L - 2 * step) { const last = runs.pop(); runs[0].a = last.a - L; runs[0].xs.push(...last.xs); }
    for (const r of runs) {
      // (a sample is where the car's middle stands; between samples a step either way)
      const block = { id: out.length, loop, s0: (((r.a - step - 0.5) % L) + L) % L, len: r.b - r.a + 2 * step + 1, fouls: new Set(), holders: new Set() };
      for (const x of r.xs) x.block = block;
      out.push(block);
    }
  });
  for (const [a, b] of pairs) { a.block.fouls.add(b.block); b.block.fouls.add(a.block); }
  return out;
}
/** Where segment ab crosses cd: [t along ab, s along cd] or null. */
function cross(a, b, c, d) {
  const r0 = b[0] - a[0], r1 = b[1] - a[1], s0 = d[0] - c[0], s1 = d[1] - c[1];
  const den = r0 * s1 - r1 * s0;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * s1 - (c[1] - a[1]) * s0) / den, u = ((c[0] - a[0]) * r1 - (c[1] - a[1]) * r0) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [t, u] : null;
}
function hash(str) {
  let h = 2166136261;
  for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h ^= h >>> 16; h = Math.imul(h, 0x7feb352d);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
function rng(seed) {
  let s = Math.floor(seed * 4294967296) >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

/* ---------------------------------------------------------------------------------------- */
/* the street network, read from the context layer                                          */
/* ---------------------------------------------------------------------------------------- */
/**
 * The streets as drivable pieces: `{ id, name, kind: 'public'|'official', width, line }`, each a
 * centreline resampled every 4 m, cut where a railway track or a building footprint stands in
 * its lanes. `public` pieces lie west of the Illinois Central (the city); `official` is Leif
 * Eriksen Drive inside the exposition enclosure.
 */
export function streetNetwork(doc, footprints = []) {
  const at0 = Object.fromEntries(doc.fields.map((k, i) => [k, i]));
  const groups = new Map();
  for (const batch of doc.batches ?? []) {
    // (the lakefront drives have their own loops, `driveLoops1933`: they run on past the measured ground)
    if (!batch.map_street || batch.id === 'park_drives') continue;
    for (const row of batch.rows) {
      if (batch.id === 'streets' && !gradeStreet(row, at0)) continue;
      const name = row[at0.name], key = GENERIC.test(name) ? row[at0.route_id] : name;
      if (!groups.has(key)) groups.set(key, { key, name, width: batch.width_m, official: batch.id === 'leif_eriksen', segs: [] });
      groups.get(key).segs.push([[row[at0.e0], row[at0.n0]], [row[at0.e1], row[at0.n1]]]);
    }
  }
  // The railway: the Illinois Central through route and its yard tracks.
  const ic = (doc.batches ?? []).find((b) => b.id === 'illinois_central');
  const icLine = ic ? ic.rows.flatMap((r, i) => i ? [[r[at0.e1], r[at0.n1]]] : [[r[at0.e0], r[at0.n0]], [r[at0.e1], r[at0.n1]]]) : [];
  const rails = [...(doc.rail_yards?.groups ?? []).map((g) => g.line), icLine].filter((l) => l?.length > 1);
  const icAt = (n) => {
    for (let i = 1; i < icLine.length; i++) {
      const [e0, n0] = icLine[i - 1], [e1, n1] = icLine[i];
      if ((n0 - n) * (n1 - n) <= 0) return e0 + (e1 - e0) * ((n - n0) / ((n1 - n0) || 1));
    }
    return Infinity;
  };
  // Building and fair footprints, by 50 m cell, for the roadway test.
  const cells = new Map(), CELL = 50;
  const prints = footprints.filter((f) => !f.moving && f.pts?.length > 2);
  prints.forEach((f, i) => {
    const es = f.pts.map((p) => p[0]), ns = f.pts.map((p) => p[1]);
    for (let x = Math.floor(Math.min(...es) / CELL); x <= Math.floor(Math.max(...es) / CELL); x++)
      for (let y = Math.floor(Math.min(...ns) / CELL); y <= Math.floor(Math.max(...ns) / CELL); y++) {
        const k = x + ',' + y; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(i);
      }
  });
  const built = (e, n) => (cells.get(Math.floor(e / CELL) + ',' + Math.floor(n / CELL)) ?? []).some((i) => inside(prints[i].pts, e, n));
  const pieces = [];
  for (const g of groups.values()) {
    let de = 0, dn = 0;
    for (const [a, b] of g.segs) { de += Math.abs(b[0] - a[0]); dn += Math.abs(b[1] - a[1]); }
    const axis = dn >= de ? [0, -1] : [1, 0];
    const t = (p) => p[0] * axis[0] + p[1] * axis[1];
    const spans = g.segs.map(([a, b]) => [Math.min(t(a), t(b)), Math.max(t(a), t(b))]);
    const points = g.segs.flat().sort((p, q) => t(p) - t(q));
    const kept = [];
    for (const p of points) if (!kept.length || t(p) - t(kept[kept.length - 1]) > 3) kept.push(p);
    // Split where no mapped segment covers the stretch between two points (a gap in the map).
    const runs = [[kept[0]]];
    for (let i = 1; i < kept.length; i++) {
      const mid = (t(kept[i - 1]) + t(kept[i])) / 2;
      if (spans.some(([lo, hi]) => mid >= lo - 2 && mid <= hi + 2)) runs[runs.length - 1].push(kept[i]);
      else runs.push([kept[i]]);
    }
    for (const run of runs) {
      if (run.length < 2) continue;
      const line = measure(run);
      if (line.length < 50) continue;
      const pts = resample(line, 0, line.length, 4);
      const half = Math.min(g.width / 2 - 1.6, 3.2);
      // Keep a point where the roadway is clear: no track within reach, no building on the lanes.
      const clear = pts.map((p, i) => {
        if (p[0] < 806 || p[0] > 3623 || p[1] < -7138 || p[1] > -1957) return false;
        if (rails.some((r) => lineDist(r, p[0], p[1]) < 7.5)) return false;
        const q = pts[Math.min(pts.length - 1, i + 1)], o = pts[Math.max(0, i - 1)];
        const L = hyp(q[0] - o[0], q[1] - o[1]) || 1, ru = (q[1] - o[1]) / L, rv = -(q[0] - o[0]) / L;
        return ![0, half, -half].some((k) => built(p[0] + k * ru, p[1] + k * rv));
      });
      let start = null;
      for (let i = 0; i <= pts.length; i++) {
        if (i < pts.length && clear[i]) { if (start === null) start = i; continue; }
        if (start !== null && i - start >= 14) {
          const seg = pts.slice(start, i), mid = seg[seg.length >> 1];
          const official = g.official;
          if (official || mid[0] < icAt(mid[1]) - 4)
            pieces.push({ id: `${g.key}:${start}`, name: g.name, kind: official ? 'official' : 'public', width: g.width, line: measure(seg) });
        }
        start = null;
      }
    }
  }
  return { pieces, built, prints };
}

/** Where two pieces meet: [{ e, n, members: [{ piece, s }] }] (crossings and tees). */
function junctions(pieces) {
  const found = [], CELL = 20, cells = new Map();
  const add = (e, n, a, sa, b, sb) => {
    let j = found.find((x) => hyp(x.e - e, x.n - n) < 9);
    if (!j) found.push(j = { e, n, members: [] });
    for (const [piece, s] of [[a, sa], [b, sb]]) if (!j.members.some((m) => m.piece === piece)) j.members.push({ piece, s });
  };
  // Every segment of every piece, by 20 m cell.
  pieces.forEach((p, pi) => {
    const P = p.line.pts;
    for (let i = 1; i < P.length; i++) {
      const x0 = Math.floor(Math.min(P[i - 1][0], P[i][0]) / CELL), x1 = Math.floor(Math.max(P[i - 1][0], P[i][0]) / CELL);
      const y0 = Math.floor(Math.min(P[i - 1][1], P[i][1]) / CELL), y1 = Math.floor(Math.max(P[i - 1][1], P[i][1]) / CELL);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
        const k = x + ',' + y; if (!cells.has(k)) cells.set(k, []); cells.get(k).push([pi, i]);
      }
    }
  });
  const done = new Set();
  for (const list of cells.values()) for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
    const [pa, ia] = list[a], [pb, ib] = list[b];
    if (pa === pb || pieces[pa].name === pieces[pb].name) continue;
    const key = pa < pb ? `${pa}:${ia}:${pb}:${ib}` : `${pb}:${ib}:${pa}:${ia}`;
    if (done.has(key)) continue;
    done.add(key);
    const A = pieces[pa].line, B = pieces[pb].line;
    const c = cross(A.pts[ia - 1], A.pts[ia], B.pts[ib - 1], B.pts[ib]);
    if (!c) continue;
    const e = A.pts[ia - 1][0] + (A.pts[ia][0] - A.pts[ia - 1][0]) * c[0], n = A.pts[ia - 1][1] + (A.pts[ia][1] - A.pts[ia - 1][1]) * c[0];
    add(e, n, pieces[pa], A.cum[ia - 1] + (A.cum[ia] - A.cum[ia - 1]) * c[0], pieces[pb], B.cum[ib - 1] + (B.cum[ib] - B.cum[ib - 1]) * c[1]);
  }
  // A street that ends at another (a tee): its end within 9 m of the other's line.
  pieces.forEach((p, pi) => {
    for (const end of [0, p.line.length]) {
      const pt = at(p.line, end), cx = Math.floor(pt.e / CELL), cy = Math.floor(pt.n / CELL);
      const best = new Map();
      for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) for (const [qi, i] of cells.get(x + ',' + y) ?? []) {
        if (qi === pi || pieces[qi].name === p.name) continue;
        const Q = pieces[qi].line.pts, d = segDist(pt.e, pt.n, Q[i - 1][0], Q[i - 1][1], Q[i][0], Q[i][1]);
        if (d < 9 && d < (best.get(qi)?.[0] ?? Infinity)) best.set(qi, [d, pieces[qi].line.cum[i - 1]]);
      }
      for (const [qi, [, s]] of best) add(pt.e, pt.n, p, end, pieces[qi], s);
    }
  });
  return found;
}

/* ---------------------------------------------------------------------------------------- */
/* the vehicles' models                                                                      */
/* ---------------------------------------------------------------------------------------- */
// Local metres: x ahead, y to the left, z up; origin on the road at the vehicle's middle.
// `paint` 1 marks the panels the instance colour paints (a car's body, a driver's face).
const BLACK = 0x19191a, CHROME = 0xb9b6ad, GLASS = 0x27323a, SKY_GLASS = 0x3a4b55, TYRE = 0x151515, LAMP = 0xf2e4bd,
  TAIL = 0x8c1e17, GRILLE = 0x2a2a2a, WOOD = 0x7d5f40, SLAT = 0x92734f, ROOF = 0x272523,
  CSL_RED = 0x9a2b22, CSL_CREAM = 0xe4d6b4, CSL_ROOF = 0x5a534c, TRUCKS = 0x2b2826;

// T-4451: which of the model's own colours are tyre rubber, plating, glass, the cloth
// of a car's roof insert and a streetcar's canvas roof; wood and lamps keep their finish.
/** T-4589: the cabin seen through the glass: lining, mohair, the wheel's rim. */
const LINING = 0x151515, MOHAIR = 0x5c4a3a, RIM = 0x1d1b19, SILL_GLASS = 0x1b2429, HEAD_GLASS = 0x8aa0ab;
/** Where the driver sits, by kind: the foot of the seat back (x ahead, y left) and the cushion's
 *  height, in the vehicle's frame. The wheel's hub is 0.52 m ahead of it and 0.43 m above
 *  (chrysler-track-1933.js WHEEL), leaning back 0.75 rad, its rim 0.2 m. */
export const DRIVER_SEAT = Object.freeze({ sedan: [-0.16, 0.32, 0.7], coupe: [-0.16, 0.32, 0.7], truck: [0.57, 0.34, 0.94] });
/** Metres within which a moving vehicle's driver is drawn, and how many at once, by detail. */
export const DRIVERS = Object.freeze({ reach: { full: 70, balanced: 55, light: 40 }, cap: { full: 9, balanced: 6, light: 4 },
  /** and how many passengers beside them (none on Light: a woman's figure is half as heavy again). */
  riders: { full: 4, balanced: 3, light: 0 } });
const TRAFFIC_TRIM = new Map([...CAR_TRIM, [CHROME, METAL], [ROOF, FABRIC], [CSL_ROOF, FABRIC],
  [WOOD, PLAIN], [SLAT, PLAIN], [LAMP, PLAIN], [TAIL, PLAIN]]);

function builder(detail, cut = Infinity, lid = null) {
  const pos = [], col = [], paint = [], c = new THREE.Color();
  const gpos = [], gcol = [];
  let P = 0;
  const light = detail === 'light' || detail === 'far' || detail === 'distant';
  // T-4413 land: `cut` is the cutaway seen from inside: what lies wholly above it is left out,
  // and what reaches above it stops at it (a body's sides, its doors to the belt); `lid` [lo, hi]
  // leaves out the level tops between those heights (a streetcar's lower body is a closed box).
  function vert([x, y, z], hex) { pos.push(x, Math.min(z, cut), -y); c.setHex(hex); col.push(c.r, c.g, c.b); paint.push(P); }
  function tri(a, b, d, h) {
    if (a[2] >= cut && b[2] >= cut && d[2] >= cut) return;
    if (lid && a[2] === b[2] && b[2] === d[2] && a[2] >= lid[0] && a[2] <= lid[1]) return;
    vert(a, h); vert(b, h); vert(d, h);
  }
  function quad(a, b, d, e, h) { tri(a, b, d, h); tri(a, d, e, h); }
  function box(x, y, z, lx, ly, lz, h) {
    const X = [x - lx / 2, x + lx / 2], Y = [y - ly / 2, y + ly / 2], Z = [z - lz / 2, z + lz / 2];
    const p = (i, j, k) => [X[i], Y[j], Z[k]];
    quad(p(0, 0, 0), p(1, 0, 0), p(1, 1, 0), p(0, 1, 0), h); quad(p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1), h);
    quad(p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1), h); quad(p(0, 1, 0), p(1, 1, 0), p(1, 1, 1), p(0, 1, 1), h);
    quad(p(0, 0, 0), p(0, 1, 0), p(0, 1, 1), p(0, 0, 1), h); quad(p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1), h);
  }
  /** Rings of equal count joined into a skin; capped at both ends. */
  function loft(rings, h, caps = true) {
    for (let r = 1; r < rings.length; r++) {
      const a = rings[r - 1], b = rings[r];
      for (let i = 0; i < a.length; i++) { const j = (i + 1) % a.length; quad(a[i], a[j], b[j], b[i], h); }
    }
    if (caps) for (const ring of [rings[0], rings[rings.length - 1]])
      for (let i = 1; i < ring.length - 1; i++) tri(ring[0], ring[i], ring[i + 1], h);
  }
  /** A section across the vehicle at x: a box with its top corners rounded and its top crowned
   *  by `crown` (T-4447: five steps a corner on Full, two on Light, where it was three and one;
   *  T-4589: three on Light, because two turned 45 degrees a step, past the 32 the smoothing
   *  joins, and a phone showed each roof edge and hood shoulder as two flat chamfers). */
  function section(x, w, z0, z1, r, crown = 0) {
    const n = light ? 3 : 5, pts = [[x, -w, z0], [x, w, z0]];
    for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI / 2; pts.push([x, w - r + r * Math.cos(a), z1 - r + r * Math.sin(a)]); }
    pts.push([x, 0, z1 + crown]);
    for (let i = 0; i <= n; i++) { const a = Math.PI / 2 + (i / n) * Math.PI / 2; pts.push([x, -w + r + r * Math.cos(a), z1 - r + r * Math.sin(a)]); }
    return pts;
  }
  /** A profile [[x, z], ...] made smooth: Catmull-Rom points between each pair on Full; on Light
   *  (T-4589) only beside a corner that turns more than 28 degrees, which the smoothing's 32
   *  would otherwise leave as a crease across a wing. */
  function smooth(profile) {
    const turn = (i) => {
      if (i <= 0 || i >= profile.length - 1) return 0;
      const a = Math.atan2(profile[i][1] - profile[i - 1][1], profile[i][0] - profile[i - 1][0]), b = Math.atan2(profile[i + 1][1] - profile[i][1], profile[i + 1][0] - profile[i][0]);
      return Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
    };
    const out = [];
    for (let i = 0; i < profile.length; i++) {
      out.push(profile[i]);
      if (i + 1 === profile.length) break;
      if (light && turn(i) < 0.49 && turn(i + 1) < 0.49) continue;
      const p0 = profile[Math.max(i - 1, 0)], p1 = profile[i], p2 = profile[i + 1], p3 = profile[Math.min(i + 2, profile.length - 1)];
      out.push([0, 1].map((k) => (-p0[k] + 9 * p1[k] + 9 * p2[k] - p3[k]) / 16));
    }
    return out;
  }
  /** A wing over a wheel along a profile [[x, z], ...] from y0 (inner) to y1 (outer): a crowned
   *  top, its outer edge turned down in a skirt. */
  function wing(profile, y0, y1, h) {
    const m = (y0 + y1) / 2;
    loft(smooth(profile).map(([x, z]) => [[x, y0, z], [x, m, z + 0.03], [x, y1, z - 0.02], [x, y1, z - 0.13], [x, y0, z - 0.1]]), h);
  }
  /** A bullet lamp pointing along +x (or -x with `back`): its shell and its lens (T-4572: 8 and
   *  14 sides, where it was 6 and 10; `glassHex` is a tail lamp's red). */
  function lamp(x, y, z, r, back = false, glassHex = LAMP) {
    // (T-4589: a headlamp is turned in 12 sides on Light: 8 left it an octagon on a phone)
    const n = light ? (r > 0.08 ? 12 : 8) : 14, d = back ? -1 : 1;
    const prof = light ? [[-0.9, 0.55], [0, 1], [0.45, 1]] : [[-1.1, 0.25], [-0.8, 0.6], [-0.3, 0.92], [0.25, 1], [0.5, 0.95]];
    const rings = prof.map(([o, k]) => Array.from({ length: n }, (_, i) => {
      const a = i / n * Math.PI * 2; return [x + d * o * r, y + k * r * Math.sin(a), z + k * r * Math.cos(a)];
    }));
    loft(rings, CHROME, false);
    const tip = [x + d * (prof[0][0] - 0.15) * r, y, z], lens = [x + d * (prof.at(-1)[0] + 0.12) * r, y, z];
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri(tip, rings[0][j], rings[0][i], CHROME); tri(lens, rings.at(-1)[i], rings.at(-1)[j], glassHex); }
  }
  /** A cylinder whose axis runs across the vehicle (a wheel) or along it (`along`). */
  function drum(x, y, z, r, w, h, along = false, n = light ? 8 : 14) {
    const ring = (o) => Array.from({ length: n }, (_, i) => {
      const a = i / n * Math.PI * 2, s = r * Math.sin(a), q = r * Math.cos(a);
      return along ? [x + o, y + s, z + q] : [x + s, y + o, z + q];
    });
    loft([ring(-w / 2), ring(w / 2)], h);
  }
  /** A shape turned about an axle through `c`: across the vehicle, or along it (`along`), its
   *  face toward `d` (+1 / -1). `prof` is [[radius, offset toward the face, tint of the band
   *  that ends here], ...]; the middle is a cone to `tip`. `spoke` darkens every other sector
   *  of the second band (a spoked centre). */
  function turned(c, along, d, prof, n, tip, tipHex, spoke = null) {
    const at = (rad, a, off) => along ? [c[0] + d * off, c[1] + rad * Math.sin(a), c[2] + rad * Math.cos(a)]
      : [c[0] + rad * Math.sin(a), c[1] + d * off, c[2] + rad * Math.cos(a)];
    const rings = prof.map(([rad, off]) => Array.from({ length: n }, (_, i) => at(rad, i / n * Math.PI * 2, off)));
    const t = at(0, 0, tip);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      tri(t, rings[0][i], rings[0][j], tipHex);
      for (let b = 1; b < rings.length; b++)
        quad(rings[b - 1][i], rings[b - 1][j], rings[b][j], rings[b][i], b === 1 && spoke != null && i % 2 ? spoke : prof[b][2]);
    }
  }
  const DISC = 0x2c2a27, SPOKE = 0x1c1b19;
  /** A tyre's section from the rim out, `o` the face's offset: a leaning wall, the shoulder and
   *  the tread, each band turning less than the smoothing's 32 degrees from the last. */
  const tyre = (r, o, back) => light
    ? [[0.85 * r, o - 0.034, TYRE], [0.975 * r, o - 0.09, TYRE], [r, back, TYRE]]
    : [[0.66 * r, o + 0.018, DISC], [0.82 * r, o + 0.008, TYRE], [0.93 * r, o - 0.022, TYRE], [0.99 * r, o - 0.066, TYRE], [r, back, TYRE]];
  /** T-4447, T-4572: a wheel turned about its axle, its outer face toward the side it is on: a
   *  domed hub cap, the painted spoked centre, the rim and the tyre's rounded section; 14 sides
   *  on Light and 24 on Full (were 10 and 16), which the smoothing shades round. */
  function wheel(x, y, r, w = 0.15, hub = CHROME) {
    if (detail === 'far' || detail === 'distant') { drum(x, y, r, r, w, TYRE); return; }
    const k = Math.sign(y) || 1, n = light ? 14 : 24, o = w / 2;
    turned([x, y, r], false, k, [[0.3 * r, o + 0.03, hub], [0.62 * r, o + (light ? 0.02 : 0), DISC], ...tyre(r, o, -o + (light ? 0 : 0.02)),
      ...(light ? [] : [[0.92 * r, -o, TYRE]])], n, o + (light ? 0.05 : 0.06), hub, light ? 0x242321 : SPOKE);
  }
  /** T-4572: the spare on the tail: a wheel with its tyre, its face to the rear at `x`. */
  function spare(x, z, r) {
    const n = light ? 14 : 24;
    turned([x, 0, z], true, -1, [[0.26 * r, 0.03, CHROME], [0.62 * r, light ? 0.02 : 0, DISC], ...tyre(r, 0, -0.1),
      ...(light ? [] : [[0.99 * r, -0.13, TYRE], [0.9 * r, -0.16, TYRE]])], n, 0.05, CHROME, light ? null : SPOKE);
  }
  /** T-4572: a radiator shell with its head rounded and crowned, and the grille set in its
   *  face: back and front at `x0`, `x1`, half-width `w`, from `z0` up to `z1`. */
  function radiator(x0, x1, w, z0, z1, shellHex, grilleHex) {
    const r = Math.min(w * 0.34, 0.16);
    loft([section(x0, w, z0, z1, r, 0.02), section(x1, w, z0, z1, r, 0.02)], shellHex);
    const g = section(x1 + 0.008, w - 0.085, z0 + 0.05, z1 - 0.075, Math.max(r - 0.05, 0.04), 0.012);
    for (let i = 1; i < g.length - 1; i++) tri(g[0], g[i], g[i + 1], grilleHex);
  }
  /** T-4572: a pane of glass, darker at the sill and paler toward the sky at its head.
   *  `a`, `b` are the sill's ends and `d`, `e` the head's, in order round the pane. */
  function pane(a, b, d, e) {
    if (a[2] >= cut && b[2] >= cut && d[2] >= cut && e[2] >= cut) return;
    for (const [p, h] of [[a, GLASS], [b, GLASS], [d, SKY_GLASS], [a, GLASS], [d, SKY_GLASS], [e, SKY_GLASS]]) vert(p, h);
  }
  /** T-4589: a pane for the transparent draw (glassGeometry), tinted darker at the sill and
   *  paler to the sky at its head; `a`, `b` the sill's ends, `d`, `e` the head's. */
  function glaze(a, b, d, e) {
    if (a[2] >= cut && b[2] >= cut && d[2] >= cut && e[2] >= cut) return;
    for (const [p, h] of [[a, SILL_GLASS], [b, SILL_GLASS], [d, HEAD_GLASS], [a, SILL_GLASS], [d, HEAD_GLASS], [e, HEAD_GLASS]]) {
      gpos.push(p[0], Math.min(p[2], cut), -p[1]); c.setHex(h); gcol.push(c.r, c.g, c.b);
    }
  }
  /** T-4589: a flat panel with openings cut in it. `outline` and each of `holes` are [[u, v], ...]
   *  in the panel's own plane, `at(u, v)` puts a point of it on the vehicle, and the faces are
   *  turned to `out`. */
  function holed(outline, holes, at, hex, out) {
    const V = (pts) => pts.map(([u, v]) => new THREE.Vector2(u, v)), all = [...outline, ...holes.flat()].map(([u, v]) => at(u, v));
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(V(outline), holes.map(V))) {
      const [A, B, D] = [all[i], all[j], all[k]], u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], w = [D[0] - A[0], D[1] - A[1], D[2] - A[2]];
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      // (the lofts run front to back, which winds their faces inward, and the material is
      // two-sided: these are wound the same way, so that the smoothing joins them)
      if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) tri(A, B, D, hex); else tri(A, D, B, hex);
    }
  }
  /** T-4589: the upper part of a steering wheel's rim before the driver's seat `seat`
   *  (DRIVER_SEAT): a flat ring leaning back to him, what shows of it over the window's sill. */
  function rim(seat) {
    const hub = [seat[0] + 0.52, seat[1], seat[2] + 0.43], R = 0.2, tilt = 0.75, n = light ? 7 : 12;
    const at = (a, r) => [hub[0] + r * Math.sin(a) * Math.sin(tilt), hub[1] + r * Math.cos(a), hub[2] + r * Math.sin(a) * Math.cos(tilt)];
    for (let i = 0; i < n; i++) {
      const a0 = 0.1 + (Math.PI - 0.2) * i / n, a1 = 0.1 + (Math.PI - 0.2) * (i + 1) / n;
      quad(at(a0, R - 0.017), at(a1, R - 0.017), at(a1, R + 0.017), at(a0, R + 0.017), RIM);
    }
  }
  /** T-4589: the panes laid by `glaze`, for the transparent draw; null where there are none. */
  function glassGeometry() {
    if (!gpos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(gpos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(gcol, 3));
    g.setAttribute('_confidence', new THREE.Float32BufferAttribute(new Float32Array(gpos.length / 3).fill(1), 1));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
  /** T-4572: a barrel standing on its end at (x, y), its foot at z: staves bellied, the head inset. */
  function keg(x, y, z, r, h, hex) {
    const n = light ? 12 : 14, ring = (k, zz) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return [x + k * r * Math.cos(a), y + k * r * Math.sin(a), zz]; });
    const rings = light ? [ring(0.84, z), ring(1, z + h / 2), ring(0.84, z + h)] : [ring(0.84, z), ring(0.96, z + h * 0.25), ring(1, z + h / 2), ring(0.96, z + h * 0.75), ring(0.84, z + h)];
    loft(rings, hex, false);
    const top = rings.at(-1), c = [x, y, z + h - 0.02];
    for (let i = 0; i < n; i++) tri(c, top[i], top[(i + 1) % n], 0x5a3f2a);
  }
  function geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('paint', new THREE.Float32BufferAttribute(paint, 1));
    g.setAttribute('_confidence', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3).fill(1), 1));
    g.computeVertexNormals();
    smoothRuns(g, [[0, pos.length / 3, 32]]); // T-4447: bodies shade round
    surfaceCodes(g, TRAFFIC_TRIM); // T-4451: enamel, rubber, nickel, glass and cloth
    g.computeBoundingSphere();
    return g;
  }
  return { box, loft, section, wing, lamp, drum, wheel, spare, pane, glaze, holed, rim, glassGeometry, keg, radiator, quad, tri, geometry, light, detail, paint(on) { P = on ? 1 : 0; } };
}

/** A closed four-door sedan of 1928-31 (a Ford Model A Tudor's size and lines; reconstructed). */
function sedan(b, coupe = false) {
  const far = b.detail === 'far' || b.detail === 'distant';
  if (b.detail === 'distant') {
    // The light tier's far form: body and cabin over a dark chassis band, 36 triangles.
    b.paint(true); b.box(-0.1, 0, 0.9, 3.6, 1.6, 0.8, 0xffffff);
    b.box(coupe ? 0.05 : -0.45, 0, 1.5, coupe ? 1.05 : 1.95, 1.48, 0.5, 0xffffff); b.paint(false);
    b.box(-0.1, 0, 0.4, 3.9, 1.7, 0.4, BLACK);
    return;
  }
  if (far) {
    b.paint(true); b.box(-0.1, 0, 0.82, 3.5, 1.56, 0.66, 0xffffff);
    b.box(coupe ? 0.05 : -0.45, 0, 1.45, coupe ? 1.05 : 1.95, 1.48, 0.6, 0xffffff); b.paint(false);
    b.box(-0.1, 0, 0.55, 3.9, 1.8, 0.3, BLACK);
    for (const x of [1.31, -1.32]) for (const y of [-0.71, 0.71]) b.box(x, y, 0.36, 0.7, 0.16, 0.7, TYRE);
    b.box(coupe ? 0.53 : 0.55, 0, 1.45, 0.04, 1.3, 0.42, GLASS);
    return;
  }
  for (const x of [1.31, -1.32]) for (const k of [-1, 1]) b.wheel(x, k * 0.71, 0.36);
  b.box(-0.15, 0, 0.36, 3.1, 1.15, 0.14, BLACK);                // frame and splash aprons
  for (const k of [-1, 1]) b.box(-0.18, k * 0.85, 0.41, 2.05, 0.17, 0.035, BLACK); // running boards
  // Black front and rear wings sweeping down to the running boards: crowned, with a skirt.
  for (const k of [-1, 1]) {
    const y0 = k * 0.53, y1 = k * 0.93;
    b.wing([[2.0, 0.55], [1.85, 0.7], [1.62, 0.81], [1.31, 0.85], [1.05, 0.79], [0.9, 0.63], [0.76, 0.45]], y0, y1, BLACK);
    b.wing([[-0.86, 0.45], [-1.0, 0.66], [-1.15, 0.8], [-1.32, 0.86], [-1.55, 0.82], [-1.76, 0.67], [-1.92, 0.5]], y0, y1, BLACK);
  }
  b.paint(true);
  const W = 0xffffff;
  // Hood, cowl and body in one sweep from the radiator to the tail; T-4447: the hood crowned,
  // the tail rounded in plan.
  b.loft([b.section(1.62, 0.4, 0.62, 1.1, 0.12, 0.02), b.section(0.75, 0.45, 0.58, 1.14, 0.14, 0.02),
    b.section(0.55, 0.7, 0.5, 1.16, 0.08), b.section(0.4, 0.79, 0.48, 1.16, 0.06),
    b.section(coupe ? -1.4 : -1.5, 0.8, 0.48, 1.16, 0.06), b.section(-1.68, 0.77, 0.5, 1.15, 0.1),
    b.section(-1.79, 0.69, 0.54, coupe ? 1.06 : 1.12, coupe ? 0.2 : 0.14), b.section(-1.84, 0.55, 0.6, coupe ? 0.98 : 1.04, 0.18),
    b.section(-1.872, 0.38, 0.67, coupe ? 0.92 : 0.98, 0.16)], W); // T-4572: the tail's panel bowed
  // The closed cab: a crowned roof, its edges rolled and its back rounded over.
  const cab = coupe ? [[0.52, 0.73, 1.7, 0.1], [0.3, 0.76, 1.76, 0.14], [-0.42, 0.76, 1.76, 0.14], [-0.6, 0.74, 1.68, 0.18], [-0.7, 0.7, 1.56, 0.2], [-0.745, 0.6, 1.47, 0.2]]
    : [[0.52, 0.73, 1.7, 0.1], [0.3, 0.76, 1.76, 0.14], [-1.3, 0.76, 1.76, 0.14], [-1.5, 0.74, 1.71, 0.18], [-1.62, 0.68, 1.6, 0.22], [-1.665, 0.58, 1.5, 0.2]];
  // T-4589: the cab is a shell with its windows cut: no lid under it, the long band's sides
  // and the two ends panels with openings (the windscreen, the door and quarter lights, the
  // back light), each glazed in the transparent draw.
  const rings = cab.map(([x, w, z1, r]) => b.section(x, w, 1.15, z1, r, 0.03)), last = rings[0].length - 1;
  for (let r = 1; r < rings.length; r++) for (let i = 1; i <= last; i++) {
    if (r === 2 && (i === 1 || i === last)) continue;
    const A = rings[r - 1], B = rings[r], j = (i + 1) % A.length;
    b.quad(A[i], A[j], B[j], B[i], W);
  }
  const lights = coupe ? [[0.28, -0.4]] : [[0.28, -0.42], [-0.55, -1.22]];
  const xe = cab[2][0], back = cab.at(-1)[0];
  for (const k of [-1, 1]) b.holed([[0.3, 1.15], [xe, 1.15], [xe, 1.62], [0.3, 1.62]], lights.map(([x0, x1]) => [[x0, 1.23], [x1, 1.23], [x1, 1.6], [x0, 1.6]]),
    (x, z) => [x, k * 0.76, z], W, [0, k, 0]);
  b.holed(rings[0].map((p) => [p[1], p[2]]), [[[-0.64, 1.21], [0.64, 1.21], [0.64, 1.58], [-0.64, 1.58]]], (y, z) => [0.52, y, z], W, [1, 0, 0]);
  b.holed(rings.at(-1).map((p) => [p[1], p[2]]), [[[-0.3, 1.26], [0.3, 1.26], [0.3, 1.42], [-0.3, 1.42]]], (y, z) => [back, y, z], W, [-1, 0, 0]);
  b.paint(false);
  b.glaze([0.527, -0.64, 1.21], [0.527, 0.64, 1.21], [0.527, 0.64, 1.58], [0.527, -0.64, 1.58]);
  for (const k of [-1, 1]) for (const [x0, x1] of lights)
    b.glaze([x0, k * 0.764, 1.23], [x1, k * 0.764, 1.23], [x1, k * 0.764, 1.6], [x0, k * 0.764, 1.6]);
  b.glaze([back - 0.006, -0.3, 1.26], [back - 0.006, 0.3, 1.26], [back - 0.006, 0.3, 1.42], [back - 0.006, -0.3, 1.42]);
  // The cabin: a dark lining at the belt, the benches' backs and the wheel's rim over it.
  const seat = DRIVER_SEAT.sedan;
  b.quad([0.5, -0.72, 1.18], [0.5, 0.72, 1.18], [back + 0.06, 0.6, 1.18], [back + 0.06, -0.6, 1.18], LINING);
  b.box(seat[0] - 0.06, 0, 1.3, 0.12, 1.36, 0.27, MOHAIR);
  if (!coupe) b.box(-1.36, 0, 1.3, 0.12, 1.3, 0.27, MOHAIR);
  b.rim(seat);
  if (!coupe) for (const k of [-1, 1]) b.quad([0.15, k * 0.5, 1.771], [-1.2, k * 0.5, 1.771], [-1.2, 0, 1.795], [0.15, 0, 1.795], ROOF);
  for (const k of [-1, 1]) b.box(coupe ? -0.05 : -0.5, k * 0.805, 1.14, coupe ? 1.9 : 2.75, 0.02, 0.035, BLACK); // belt moulding
  // Radiator shell, grille, lamps and bumpers.
  b.radiator(1.62, 1.72, 0.4, 0.58, 1.15, CHROME, GRILLE); // T-4572: its head rounded (was a box)
  b.box(1.67, 0, 1.17, 0.06, 0.06, 0.07, CHROME);
  b.box(1.76, 0, 0.98, 0.04, 0.95, 0.03, CHROME);
  for (const k of [-1, 1]) {
    b.lamp(1.84, k * 0.46, 1.02, 0.105);
    b.lamp(-1.86, k * 0.6, 0.8, 0.052, true, TAIL); // T-4572: round, on the wing's shoulder
  }
  for (const z of [0.41, 0.49]) { b.box(2.04, 0, z, 0.05, 1.72, 0.05, CHROME); b.box(-2.02, 0, z, 0.05, 1.6, 0.05, CHROME); }
  // The spare on the tail.
  b.spare(-2.045, 0.74, 0.36);
}

/** A 1½-ton stake truck of 1929-31 (a Ford Model AA's size; reconstructed). */
function truck(b) {
  const far = b.detail === 'far' || b.detail === 'distant';
  if (b.detail === 'distant') {
    b.paint(true); b.box(1.2, 0, 1.15, 2.2, 1.6, 1.3, 0xffffff); b.paint(false);
    b.box(-1.25, 0, 1.0, 2.9, 2.0, 1.0, WOOD);
    return;
  }
  if (far) {
    b.paint(true); b.box(1.55, 0, 1.0, 1.5, 1.2, 0.7, 0xffffff); b.box(0.75, 0, 1.55, 0.95, 1.6, 1.15, 0xffffff); b.paint(false);
    b.box(-1.25, 0, 1.25, 2.9, 2.0, 0.6, WOOD);
    b.box(-0.2, 0, 0.6, 4.9, 1.6, 0.3, BLACK);
    for (const x of [1.95, -1.45]) for (const y of [-0.8, 0.8]) b.box(x, y, 0.39, 0.78, 0.3, 0.78, TYRE);
    return;
  }
  // T-4572: on Light the inner tyre of each rear pair, hidden behind the outer wheel, is a plain tyre.
  for (const k of [-1, 1]) {
    b.wheel(1.95, k * 0.72, 0.39);
    if (b.light) b.drum(-1.45, k * 0.66, 0.42, 0.42, 0.16, TYRE, false, 14); else b.wheel(-1.45, k * 0.66, 0.42, 0.16);
    b.wheel(-1.45, k * 0.86, 0.42, 0.16);
  }
  b.box(-0.25, 0, 0.66, 5.0, 0.9, 0.16, BLACK);
  for (const k of [-1, 1]) {
    b.wing([[2.55, 0.6], [2.35, 0.78], [2.1, 0.9], [1.95, 0.92], [1.7, 0.86], [1.45, 0.65], [1.3, 0.5]], k * 0.55, k * 0.95, BLACK);
    b.box(0.95, k * 0.92, 0.52, 0.75, 0.2, 0.035, BLACK);
  }
  b.paint(true);
  // T-4447: the hood crowned; the cab's corners rounded in plan and its roof crowned.
  b.loft([b.section(2.3, 0.42, 0.7, 1.2, 0.12, 0.02), b.section(1.25, 0.47, 0.66, 1.25, 0.14, 0.02)], 0xffffff);
  // T-4589: the cab's windscreen and door lights are cut and glazed, and the cab is seen into.
  {
    const rings = [[1.25, 0.72], [1.21, 0.79], [0.29, 0.8], [0.25, 0.73]].map(([x, w]) => b.section(x, w, 0.62, 2.04, 0.1)), last = rings[0].length - 1;
    for (let r = 1; r < rings.length; r++) for (let i = 0; i <= last; i++) {
      if (r === 2 && (i === 1 || i === last)) continue;
      const A = rings[r - 1], B = rings[r], j = (i + 1) % A.length;
      b.quad(A[i], A[j], B[j], B[i], 0xffffff);
    }
    for (const k of [-1, 1]) b.holed([[1.21, 0.62], [0.29, 0.62], [0.29, 1.94], [1.21, 1.94]], [[[1.1, 1.42], [0.6, 1.42], [0.6, 1.86], [1.1, 1.86]]],
      (x, z) => [x, k * (0.79 + 0.01 * (1.21 - x) / 0.92), z], 0xffffff, [0, k, 0]);
    b.holed(rings[0].map((p) => [p[1], p[2]]), [[[-0.64, 1.45], [0.64, 1.45], [0.64, 1.88], [-0.64, 1.88]]], (y, z) => [1.25, y, z], 0xffffff, [1, 0, 0]);
    const end = rings.at(-1);
    for (let i = 1; i < end.length - 1; i++) b.tri(end[0], end[i], end[i + 1], 0xffffff);
  }
  b.paint(false);
  b.loft([[1.3, 0.74], [1.24, 0.82], [0.26, 0.82], [0.2, 0.74]].map(([x, w]) => b.section(x, w, 1.98, 2.1, 0.12, 0.03)), ROOF);
  b.glaze([1.257, -0.64, 1.45], [1.257, 0.64, 1.45], [1.257, 0.64, 1.88], [1.257, -0.64, 1.88]);
  for (const k of [-1, 1]) b.glaze([1.1, k * 0.806, 1.42], [0.6, k * 0.806, 1.42], [0.6, k * 0.806, 1.86], [1.1, k * 0.806, 1.86]);
  {
    // The bench and its back, and the wheel's rim.
    const seat = DRIVER_SEAT.truck;
    b.box(seat[0] + 0.21, 0, seat[2] - 0.07, 0.46, 1.4, 0.14, MOHAIR);
    b.box(seat[0] - 0.06, 0, seat[2] + 0.26, 0.12, 1.4, 0.56, MOHAIR);
    b.rim(seat);
  }
  b.radiator(2.31, 2.41, 0.4, 0.69, 1.28, CHROME, GRILLE); // T-4572: its head rounded (was a box)
  b.box(2.46, 0, 1.1, 0.04, 0.95, 0.03, BLACK);
  for (const k of [-1, 1]) b.lamp(2.52, k * 0.46, 1.12, 0.105);
  b.box(2.72, 0, 0.5, 0.06, 1.75, 0.07, BLACK);
  // The stake bed, its boards and a load of crates and a barrel.
  b.box(-1.28, 0, 1.0, 2.95, 2.0, 0.07, WOOD);
  for (const k of [-1, 1]) {
    for (let i = 0; i <= 5; i++) b.box(-2.7 + i * 0.57, k * 0.98, 1.4, 0.07, 0.07, 0.8, WOOD);
    for (const z of [1.2, 1.45, 1.7]) b.box(-1.28, k * 0.99, z, 2.95, 0.035, 0.12, SLAT);
  }
  for (const z of [1.2, 1.45, 1.7]) { b.box(-2.75, 0, z, 0.035, 2.0, 0.12, SLAT); b.box(0.18, 0, z, 0.035, 2.0, 0.12, SLAT); }
  b.box(-0.55, 0.45, 1.3, 0.7, 0.7, 0.55, 0xa98a5e);
  if (!b.light) {
    b.box(-0.55, -0.4, 1.28, 0.6, 0.6, 0.5, 0x9c7f55);
    b.box(-1.3, 0.4, 1.25, 0.55, 0.55, 0.45, 0xb0915f);
    b.drum(-1.4, -0.35, 1.37, 0.28, 0.66, 0x6b4a30, true, 14); // a barrel lying along the bed
  }
  // T-4572: what shows from behind: barrels standing at the tail, the rear axle and its
  // differential under the bed, and a round tail lamp at the left.
  for (const [x, y] of b.light ? [[-2.3, 0.5], [-2.25, -0.45]] : [[-2.3, 0.55], [-2.28, -0.05], [-2.3, -0.62], [-1.75, -0.6]]) b.keg(x, y, 1.035, 0.27, 0.78, 0x6b4a30);
  b.drum(-1.45, 0, 0.42, 0.055, 1.3, TRUCKS, false, 8);
  b.drum(-1.45, 0, 0.42, 0.17, 0.22, TRUCKS, true, b.light ? 8 : 12);
  b.lamp(-2.76, 0.72, 0.82, 0.05, true, TAIL);
}

/**
 * A Chicago Surface Lines double-truck, two-man car (reconstructed after the 1908-14 Pullman
 * classes): red body, cream window band and letterboard, monitor roof, closed vestibules, the
 * trolley pole raised at the rear to the wire. 14.8 m over the bumpers, 2.66 m wide.
 */
function streetcar(b) {
  const far = b.detail === 'far' || b.detail === 'distant', L = 7.4;
  if (far) {
    b.box(0, 0, 1.4, 14.6, 2.66, 0.9, CSL_RED); b.box(0, 0, 2.35, 14.6, 2.66, 1.0, CSL_CREAM);
    b.box(0, 0, 3.1, 14.4, 2.5, 0.5, CSL_ROOF); b.box(0, 0, 0.55, 12, 1.8, 0.8, TRUCKS);
    for (const k of [-1, 1]) b.box(0, k * 1.335, 2.35, 12.5, 0.02, 0.75, GLASS);
    return;
  }
  // Trucks with their wheels, under the floor.
  for (const x of [-4.7, 4.7]) {
    b.box(x, 0, 0.62, 2.4, 1.9, 0.42, TRUCKS);
    for (const dx of [-0.75, 0.75]) for (const k of [-1, 1]) b.drum(x + dx, k * 0.72, 0.43, 0.42, 0.12, 0x3a3530, false, b.light ? 12 : 20);
  }
  b.box(0, 0, 0.92, 12.6, 2.4, 0.18, TRUCKS);
  // Body: lower panels, window band, letterboard; the ends narrow into the vestibules.
  const sec = (x, w, z0, z1) => [[x, -w, z0], [x, w, z0], [x, w, z1], [x, -w, z1]];
  const span = [[-L, 1.0], [-L + 0.45, 1.22], [-L + 1.2, 1.33], [L - 1.2, 1.33], [L - 0.45, 1.22], [L, 1.0]];
  b.loft(span.map(([x, w]) => sec(x, w, 1.0, 1.9)), CSL_RED);
  b.loft(span.map(([x, w]) => sec(x, w - 0.03, 1.9, 2.82)), CSL_CREAM);
  b.loft(span.map(([x, w]) => sec(x, w, 2.82, 3.1)), CSL_CREAM);
  b.loft(span.map(([x, w]) => sec(x, w + 0.02, 1.86, 1.92)), CSL_RED, false);
  // Roof and its raised monitor.
  // T-4447: the arch in finer steps, its ends hooded down over the vestibules, and the monitor's
  // ends bullnosed.
  const m = b.light ? 6 : 12;
  const arch = (x, w, rise = 0.25) => Array.from({ length: m + 1 }, (_, i) => { const a = Math.PI * i / m; return [x, -Math.cos(a) * w, 3.1 + Math.sin(a) * rise]; });
  const hood = [[-L - 0.06, 0.92, 0.07], [-L, 1.0, 0.2], ...span.slice(1, -1).map(([x, w]) => [x, w, 0.25]), [L, 1.0, 0.2], [L + 0.06, 0.92, 0.07]];
  b.loft(hood.map(([x, w, rise]) => arch(x, w + 0.04, rise)), CSL_ROOF);
  b.loft([[-L + 0.95, 0.7, 3.32], [-L + 1.25, 0.77, 3.5], [-L + 1.6, 0.78, 3.6], [L - 1.6, 0.78, 3.6], [L - 1.25, 0.77, 3.5], [L - 0.95, 0.7, 3.32]]
    .map(([x, w, z1]) => b.section(x, w, 3.25, z1, Math.min(0.1, (z1 - 3.25) * 0.8), 0.02)), CSL_ROOF);
  for (const k of [-1, 1]) b.quad([-L + 1.8, k * 0.785, 3.3], [L - 1.8, k * 0.785, 3.3], [L - 1.8, k * 0.785, 3.5], [-L + 1.8, k * 0.785, 3.5], 0x3b3833);
  // Side windows in pairs, with the sashes between them; the doors at the right front and rear.
  for (const k of [-1, 1]) {
    const y = k * 1.315;
    for (let i = 0; i < 12; i++) {
      const x0 = -5.6 + i * 0.95, x1 = x0 + 0.8;
      b.pane([x0, y, 2.0], [x1, y, 2.0], [x1, y, 2.72], [x0, y, 2.72]);
    }
    for (const x of [-6.5, 6.5]) b.quad([x - 0.45, k * 1.29, 1.05], [x + 0.45, k * 1.29, 1.05], [x + 0.45, k * 1.29, 2.75], [x - 0.45, k * 1.29, 2.75], k < 0 ? 0x2d2b28 : GLASS);
    b.box(0, k * 1.34, 1.55, 11.2, 0.02, 0.04, 0x6f1c16);
  }
  // Ends: three windows, a headlamp on the dash, a bumper and the step.
  for (const s of [-1, 1]) {
    const x = s * (L + 0.005);
    for (const y0 of [-0.85, -0.3, 0.25]) b.pane([x, y0, 2.0], [x, y0 + 0.6, 2.0], [x, y0 + 0.6, 2.72], [x, y0, 2.72]);
    b.drum(x + s * 0.04, 0, 1.7, 0.13, 0.08, LAMP, true, b.light ? 12 : 18);
    b.box(s * (L + 0.12), 0, 0.98, 0.18, 2.1, 0.2, TRUCKS);
    b.box(s * (L - 0.1), 0, 3.0, 0.1, 1.6, 0.18, 0x231f1c); // destination sign box
    b.box(s * (L - 0.04), 0, 3.0, 0.02, 1.4, 0.13, 0xf1ead2);
  }
  // (T-4589: the box riders, motorman and conductor that stood behind the opaque panes are gone.)
  // The trolley pole: raised from the rear base to the contact wire, 5.6 m over the rail.
  b.box(-5.7, 0, 3.66, 0.5, 0.36, 0.14, 0x2a2724);
  const z0 = 3.7, x0 = -5.7, z1 = 5.62, x1 = x0 - Math.sqrt(4.3 * 4.3 - (z1 - z0) ** 2);
  const n = 6;
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n, r = 0.035;
    const p0 = [x0 + (x1 - x0) * t0, 0, z0 + (z1 - z0) * t0], p1 = [x0 + (x1 - x0) * t1, 0, z0 + (z1 - z0) * t1];
    b.quad([p0[0], -r, p0[2]], [p1[0], -r, p1[2]], [p1[0], r, p1[2]], [p0[0], r, p0[2]], 0x1e1c1a);
    b.quad([p0[0], 0, p0[2] - r], [p1[0], 0, p1[2] - r], [p1[0], 0, p1[2] + r], [p0[0], 0, p0[2] + r], 0x1e1c1a);
  }
  // The forward pole, tied down along the roof.
  b.box(4.0, 0, 3.72, 3.6, 0.06, 0.06, 0x1e1c1a);
}

/**
 * T-4421. A Chicago Motor Coach double-deck bus of the Yellow Coach type the company ran from the
 * 1920s: an engine under a bonnet ahead of the driver's cab, a lower saloon, the entrance platform
 * and stair at the rear, and the upper deck closed in (the roster: the early open tops were later
 * closed, and later buses were built closed). Dark green with gold lining, after the 1920s
 * postcard; 8.8 m long, 2.3 m wide, 4.1 m high (reconstructed). `paint` is the body colour.
 */
function bus(b) {
  const far = b.detail === 'far' || b.detail === 'distant', W = 1.15, GOLD = 0xb8963f, ROOF_C = 0x6e6f69, FRAME = 0x1d1f1c;
  if (far) {
    b.paint(true); b.box(-0.4, 0, 1.55, 7.9, 2.3, 1.7, 0xffffff); b.box(-0.55, 0, 3.25, 7.6, 2.26, 1.5, 0xffffff); b.paint(false);
    b.box(3.95, 0, 1.05, 0.9, 1.3, 0.8, FRAME);
    b.box(-0.55, 0, 4.05, 7.5, 2.1, 0.12, ROOF_C);
    for (const k of [-1, 1]) { b.box(-0.4, k * 1.16, 1.95, 6.6, 0.02, 0.6, GLASS); b.box(-0.55, k * 1.14, 3.35, 6.8, 0.02, 0.6, GLASS); }
    if (b.detail === 'far') for (const [x, r] of [[3.0, 0.5], [-2.5, 0.52]]) for (const k of [-1, 1]) b.box(x, k * 0.95, r, r * 1.8, 0.3, r * 2, TYRE);
    return;
  }
  // Wheels: steered front pair, dual rear; the chassis frame.
  for (const k of [-1, 1]) { b.wheel(3.0, k * 0.92, 0.5, 0.2, GOLD); b.wheel(-2.5, k * 0.86, 0.52, 0.2, GOLD); b.wheel(-2.5, k * 1.05, 0.52, 0.18, GOLD); }
  b.box(0, 0, 0.62, 8.2, 1.3, 0.2, FRAME);
  // The bonnet and radiator ahead of the cab; black wings over the front wheels.
  b.paint(true); b.loft([b.section(4.3, 0.55, 0.7, 1.55, 0.18, 0.02), b.section(3.35, 0.62, 0.7, 1.68, 0.2, 0.02)], 0xffffff); b.paint(false);
  b.radiator(4.33, 4.43, 0.5, 0.67, 1.58, FRAME, GRILLE); // T-4572: its head rounded (was a box)
  for (const k of [-1, 1]) {
    b.box(3.0, k * 0.95, 1.12, 1.25, 0.42, 0.06, FRAME);
    b.lamp(4.47, k * 0.62, 1.45, 0.13);
  }
  b.box(4.62, 0, 0.62, 0.1, 2.0, 0.14, FRAME);
  // Lower deck: the cab and saloon, lined in gold; the rear platform is open.
  b.paint(true);
  // T-4447: the lower body (x -4.3 .. 3.3) and the upper deck overhanging the cab, their corners
  // rounded in plan and their tops in section; the roof crowned and rounded at both ends.
  const plan = (x0, x1, w, d) => [[x0, w - d], [x0 + 0.04, w - d * 0.35], [x0 + 0.12, w], [x1 - 0.12, w], [x1 - 0.04, w - d * 0.35], [x1, w - d]];
  b.loft(plan(-4.3, 3.3, W, 0.12).map(([x, w]) => b.section(x, w, 0.75, 2.35, 0.06)), 0xffffff);
  b.loft(plan(-4.545, 3.305, W - 0.02, 0.12).map(([x, w]) => b.section(x, w, 2.53, 4.03, 0.16)), 0xffffff);
  b.paint(false);
  const top = 4.03;
  b.loft(plan(-4.56, 3.3, W - 0.02, 0.14).map(([x, w]) => b.section(x, w, top - 0.04, top + 0.1, 0.12, 0.04)), ROOF_C);
  for (const k of [-1, 1]) {
    const y = k * (W + 0.005), yu = k * (W - 0.015);
    for (const z of [1.18, 2.36, 2.56, 3.98]) b.box(-0.5, y, z, 7.3, 0.012, 0.05, GOLD);
    // Saloon windows (six a side) and the upper deck's seven.
    for (let i = 0; i < 6; i++) { const x0 = -3.0 + i * 1.02; b.pane([x0, y, 1.82], [x0 + 0.86, y, 1.82], [x0 + 0.86, y, 2.28], [x0, y, 2.28]); }
    b.pane([2.35, y, 1.7], [3.2, y, 1.7], [3.2, y, 2.3], [2.35, y, 2.3]);   // the cab
    for (let i = 0; i < 7; i++) { const x0 = -4.25 + i * 1.07; b.pane([x0, yu, 3.12], [x0 + 0.9, yu, 3.12], [x0 + 0.9, yu, 3.78], [x0, yu, 3.78]); }
    if (!b.light) b.box(-0.5, y, 2.46, 6.6, 0.012, 0.14, 0xe6dcbc);   // the name panel between the decks
  }
  // The cab's windscreen; the upper deck's front windows and route board.
  b.pane([3.305, -0.95, 1.7], [3.305, 0.95, 1.7], [3.305, 0.95, 2.3], [3.305, -0.95, 2.3]);
  b.pane([3.31, -1.0, 3.05], [3.31, 1.0, 3.05], [3.31, 1.0, 3.7], [3.31, -1.0, 3.7]);
  b.box(3.31, 0, 3.86, 0.03, 1.5, 0.22, 0xece3c6);
  // The rear: open platform, its pole and the stair up to the top deck.
  b.box(-4.45, 0, 0.82, 0.5, 2.1, 0.12, 0x4a443b);
  b.box(-4.62, -0.85, 1.6, 0.05, 0.05, 1.5, CHROME);
  for (let i = 0; i < 6; i++) b.box(-4.5 + i * 0.12, 0.55 - i * 0.02, 1.0 + i * 0.32, 0.32, 0.8, 0.06, 0x4a443b);
  b.pane([-4.305, -1.0, 1.8], [-4.305, -0.1, 1.8], [-4.305, -0.1, 2.3], [-4.305, -1.0, 2.3]);
  b.lamp(-4.66, 0.95, 1.05, 0.055, true, TAIL); // T-4572
}

/** One vehicle's model by kind ('sedan', 'coupe', 'truck', 'streetcar', 'bus') and detail
 *  ('full', 'light', 'far', 'distant'), for tests and pictures. */
export function vehicleModel1933(kind, detail = 'full') {
  const b = builder(detail);
  ({ sedan: () => sedan(b), coupe: () => sedan(b, true), truck: () => truck(b), streetcar: () => streetcar(b), bus: () => bus(b) })[kind]();
  return b.geometry();
}

/** T-4589: the glass of one vehicle's model (the transparent draw), or null where it has none. */
export function vehicleGlass1933(kind, detail = 'full') {
  const b = builder(detail);
  ({ sedan: () => sedan(b), coupe: () => sedan(b, true), truck: () => truck(b), streetcar: () => streetcar(b), bus: () => bus(b) })[kind]();
  return b.glassGeometry();
}

/* ---------------------------------------------------------------------------------------- */
/* the material                                                                              */
/* ---------------------------------------------------------------------------------------- */
function vehicleMaterial(confidence, light = false) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.05, side: THREE.DoubleSide });
  // The instance colour paints only the panels marked `paint`; trim, glass and tyres keep theirs.
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = 'attribute float paint;\n' + shader.vertexShader.replace('#include <color_vertex>', `
      #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR )
        vColor = vec4( 1.0 );
      #endif
      #ifdef USE_COLOR_ALPHA
        vColor *= color;
      #elif defined( USE_COLOR )
        vColor.rgb *= color;
      #endif
      #ifdef USE_INSTANCING_COLOR
        vColor.rgb *= mix( vec3( 1.0 ), instanceColor.rgb, paint );
      #endif`);
  };
  m.customProgramCacheKey = () => 'city-traffic-1933-paint';
  confidence?.patch(m);
  // T-4451: the coats take a deep polish and the sky in them; the rest by its own colour.
  applySurface1933(m, { project: 'object', codes: true, layer: ENAMEL, light, rough: 1, relief: 1 });
  return m;
}

/** T-4589: the vehicles' glass: tinted, the cabin and its driver seen through it. */
function glassMaterial1933(confidence) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.46,
    depthWrite: false, side: THREE.DoubleSide });
  confidence?.patch(m);
  return m;
}

/* ---------------------------------------------------------------------------------------- */
/* the drivers                                                                               */
/* ---------------------------------------------------------------------------------------- */
const DRIVER_BODY = 'glessner_john_j_1904', DRIVER_CLIP_FROM = 'anonymous_working_driver_1904', DRIVER_CLIP = 'sit_drive_look_v2';
/** The drivers drawn: each a suit dealt by its key (human-menswear.js) and a complexion
 *  (human-looks.js COMPLEXION_TINT). Light draws the first two. Reconstructed. */
const DRIVER_LOOKS = Object.freeze([{ key: 'a', complexion: 'light' }, { key: 'b', complexion: 'deep_brown' }, { key: 'c', complexion: 'tan' }]);
/** The passengers beside them, in two of five cars and coupes: the 1904 lady's body in a dress
 *  and hat of 1933 (human-wear-1933.js), her hands in her lap. Full and Balanced only. */
const RIDER_BODY = 'glessner_frances_m_1904';
const RIDER_LOOKS = Object.freeze([{ key: 'p', complexion: 'light' }, { key: 'q', complexion: 'deep_brown' }]);
/** What of a seated figure shows over a door: the faces that reach above `cut` m over the seat.
 *  The legs, shoes and coat skirts go, and the materials only they used. */
export function lapUp({ geometry, materials }, cut) {
  const P = geometry.attributes.position, idx = geometry.index.array, out = [], groups = [], mats = [];
  for (const g of geometry.groups) {
    const start = out.length;
    for (let i = g.start; i < g.start + g.count; i += 3) {
      const a = idx[i], b = idx[i + 1], c = idx[i + 2];
      if (P.getY(a) < cut && P.getY(b) < cut && P.getY(c) < cut) continue;
      out.push(a, b, c);
    }
    if (out.length === start) { materials[g.materialIndex]?.dispose?.(); continue; }
    groups.push([start, out.length - start, mats.length]); mats.push(materials[g.materialIndex]);
  }
  geometry.setIndex(out); geometry.clearGroups();
  for (const [s, c, m] of groups) geometry.addGroup(s, c, m);
  return { geometry, materials: mats };
}
/**
 * T-4589: the drivers at their wheels, figures of the shared people layer posed once and drawn
 * instanced (fair-figures-1893.js bakeFigure, as the fair's ride crews are): the 1904 suit body
 * in a suit and hat of 1933 (human-wear.js wornDress, dealt by the look's key), seated, both
 * hands closed on the wheel (chrysler-track-1933.js wheelGrip). `attach(store)` (humans.js's
 * asset store) starts the bake; until then, and past `DRIVERS.reach`, nobody is drawn.
 * Each frame: `begin()`, `add(vehicle, its matrix, its distance)` for each driven one, `end()`.
 * On Full and Balanced two cars in five also carry a passenger beside the driver, a woman of
 * the same layer in a dress and hat of 1933, baked and drawn the same way.
 */
function driverFigures(group, detail) {
  const reach = DRIVERS.reach[detail] ?? DRIVERS.reach.full;
  // [0] the drivers, [1] the passengers: each its looks, its cap, its baked meshes and its seat by kind
  const sets = [
    { looks: detail === 'light' ? DRIVER_LOOKS.slice(0, 2) : DRIVER_LOOKS, cap: DRIVERS.cap[detail] ?? DRIVERS.cap.full, meshes: [], local: {}, body: DRIVER_BODY, name: 'driver' },
    { looks: RIDER_LOOKS, cap: DRIVERS.riders[detail] ?? DRIVERS.riders.full, meshes: [], local: {}, body: RIDER_BODY, name: 'passenger' },
  ];
  const queue = [], held = [];
  // A seated figure faces +z, its left +x; a vehicle runs along +x, its left -z.
  for (const [kind, [x, y, z]] of Object.entries(DRIVER_SEAT)) {
    sets[0].local[kind] = new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(x, z, -y);
    if (kind !== 'truck') sets[1].local[kind] = new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(x, z, y);
  }
  let n = 0, store = null, gone = false, asked = 0;
  async function load() {
    const [{ bakeFigure }, { wheelGrip }, { wornDress }, { dressCloth, dressLooks, dressInSeason }, { wearCut }, { dressHat }] = await Promise.all([
      import('./fair-figures-1893.js'), import('./chrysler-track-1933.js'), import('./human-wear.js'), import('./human-looks.js'),
      import('./human-menswear.js'), import('./human-hats.js')]);
    const from = await store.acquire(DRIVER_CLIP_FROM, 3, () => 0); held.push(DRIVER_CLIP_FROM);
    const clip = from?.animations?.find((c) => c.name === DRIVER_CLIP);
    if (!clip || gone) return;
    for (const set of sets) {
      if (!set.cap) continue;
      const gltf = await store.acquire(set.body, 3, () => 0); held.push(set.body);
      for (const look of set.looks) {
        if (gone) return;
        const dress = (root) => {
          const actor = { personId: `city-traffic-1933:${set.name}:${look.key}`, instance: { scene: '1933', appearance: { asset_id: set.body } } };
          // (a man's suit is dealt over a recorded dress; a woman's 1933 dress needs none)
          let worn = wornDress(set.body === DRIVER_BODY ? { asset: set.body, worn: 'grey coat and trousers' } : null, actor);
          worn = dressInSeason(worn, 'summer') ?? worn;
          dressCloth(root, worn); wearCut(root, worn);
          if (worn?.hat) dressHat(root, worn.hat, { lod: 3 });
          dressLooks(root, { complexion: { drawn: look.complexion } });
        };
        let baked;
        try { baked = lapUp(bakeFigure(gltf, clip, true, set.body === DRIVER_BODY ? { grip: wheelGrip(0), dress } : { dress }), 0.2); } catch { continue; }
        const mesh = new THREE.InstancedMesh(baked.geometry, baked.materials, set.cap);
        mesh.name = `context:fair:city-traffic:${set.name}:${look.key}`;
        mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false;
        mesh.castShadow = false; mesh.receiveShadow = false;
        mesh.raycast = () => {};
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        group.add(mesh);
        set.meshes.push(mesh);
        await new Promise((r) => setTimeout(r, 0));
      }
    }
  }
  const api = {
    attach(s) {
      if (store || gone || !s?.acquire) return;
      store = s;
      load().catch(() => {});
    },
    get ready() { return sets[0].meshes.length > 0; },
    get meshes() { return sets.flatMap((set) => set.meshes); },
    begin() {
      n = 0;
      // (context.js hands no store to this module: ask the page for the people's, now and then)
      if (!store && asked++ % 90 === 0) api.attach(globalThis.__chicago4d?.humans?.assets);
    },
    add(v, m4, d, taken = false) {
      if (d > reach || !sets[0].local[v.kind]) return;
      v.look ??= Math.abs(Math.round((v.skin ?? 0) % 997) + String(v.id).length * 7);
      // the driver; and in two cars of five somebody beside him (never beside the visitor's own wheel,
      // nor in the seat the visitor rides in: `taken`)
      for (let k = 0; k < 2; k++) {
        const set = sets[k], seat = set.local[v.kind];
        if (!seat || !set.meshes.length || (k && (taken || v.driven || (v.look * 7 + 3) % 5 > 1))) continue;
        const item = queue[n] ??= { d: 0, look: 0, set: 0, m: new THREE.Matrix4() };
        n++;
        item.d = d; item.look = v.look; item.set = k;
        item.m.multiplyMatrices(m4, seat);
      }
    },
    end() {
      const live = n ? queue.slice(0, n).sort((a, b) => a.d - b.d) : [];
      sets.forEach((set, k) => {
        for (const mesh of set.meshes) mesh.count = 0;
        let shown = 0;
        for (const item of live) {
          if (item.set !== k || shown >= set.cap) continue;
          const mesh = set.meshes[item.look % set.meshes.length];
          mesh.setMatrixAt(mesh.count++, item.m); shown++;
        }
        for (const mesh of set.meshes) { mesh.visible = mesh.count > 0; mesh.instanceMatrix.needsUpdate = true; }
      });
    },
    dispose() {
      gone = true;
      for (const set of sets) {
        for (const mesh of set.meshes) { mesh.removeFromParent(); mesh.geometry.dispose(); for (const m of mesh.material) m.dispose(); }
        set.meshes.length = 0;
      }
      for (const id of held.splice(0)) store?.release?.(id, 3);
    },
  };
  return api;
}

/* ---------------------------------------------------------------------------------------- */
/* the traffic                                                                               */
/* ---------------------------------------------------------------------------------------- */
// Period finishes (Ford's 1928-31 colours and the common black), sRGB.
const PAINTS = [0x1c1c1e, 0x1c1c1e, 0x1c1c1e, 0x23262b, 0x2f3d4f, 0x3c4a3f, 0x5b5346, 0x6f6a5a, 0x4a2c27, 0x7d7461, 0x34404a, 0x29352c];
const TRUCK_PAINTS = [0x24392b, 0x1d1d1f, 0x5a2620, 0x2f4252, 0x3f4136, 0x1d1d1f];
const SKINS = [0xc89a78, 0xa56f4c, 0x8a5a3c, 0x6b4430, 0x4f3324, 0xe0b597];

const KINDS = {
  sedan: { length: 4.1, half: 0.9, speed: 10, word: 'automobile', seat: [0.05, 0.32, 1.3] },
  coupe: { length: 4.1, half: 0.9, speed: 10.5, word: 'automobile', seat: [0.05, 0.32, 1.3] },
  truck: { length: 5.4, half: 1.02, speed: 7.5, word: 'truck', seat: [0.8, 0.34, 1.42] },
  streetcar: { length: 15.0, half: 1.34, speed: 7.6, word: 'streetcar' },
  bus: { length: 8.8, half: 1.16, speed: 7.2, word: 'motor coach', seat: [3.2, 0.5, 1.62] },
};
/** The Chicago Motor Coach Company's dark green (the 1920s postcard; the 1933 shade is a liberty). */
const CMC_GREEN = 0x2b4433;

/** Lane offsets from the centreline (m): moving traffic and parked cars. */
const LANE = 1.9, TRACK = 1.75, KERB_CAR = 4.25, OFFICIAL_LANE = 2.4;
const STOP_GAP = 2.2;

/**
 * A closed path for one piece of street: out along the right-hand lane, round at the far end,
 * back along the other lane and round again. `turn: 'loop'` turns a car in the street;
 * `turn: 'cross'` crosses a double-ended streetcar to the other track and dwells there.
 */
function loopOf(line, lane, turn) {
  const L = line.length;
  const fwd = line.pts, rev = [...line.pts].reverse();
  const out = [];
  if (turn === 'cross') {
    // Lateral offset in the outward frame: +lane, crossing to -lane over the last 24 m.
    const X = Math.min(24, L / 4);
    const lat = (s, back) => {
      if (!back) return s < L - X ? lane : lane - 2 * lane * THREE.MathUtils.smoothstep(s, L - X, L);
      return s > X ? -lane : -lane + 2 * lane * (1 - THREE.MathUtils.smoothstep(s, 0, X));
    };
    const step = 4, k = Math.ceil(L / step);
    for (let i = 0; i <= k; i++) { const s = L * i / k, p = at(line, s); const d = lat(s, false); out.push([p.e + d * p.v, p.n - d * p.u]); }
    const half = out.length;
    for (let i = k; i >= 0; i--) { const s = L * i / k, p = at(line, s); const d = lat(s, true); out.push([p.e + d * p.v, p.n - d * p.u]); }
    const m = measure(out);
    return { ...m, turnS: [m.cum[half - 1], m.length] };
  }
  const a = offset(fwd, lane), r = offset(rev, lane);
  const arc = (from, to, centre) => {
    const pts = [], a0 = Math.atan2(from[1] - centre[1], from[0] - centre[0]);
    let a1 = Math.atan2(to[1] - centre[1], to[0] - centre[0]);
    // Turn left (counter-clockwise) through the half circle.
    while (a1 <= a0) a1 += Math.PI * 2;
    for (let i = 1; i < 8; i++) { const t = a0 + (a1 - a0) * i / 8; pts.push([centre[0] + lane * Math.cos(t), centre[1] + lane * Math.sin(t)]); }
    return pts;
  };
  out.push(...a, ...arc(a[a.length - 1], r[0], fwd[fwd.length - 1]), ...r, ...arc(r[r.length - 1], a[0], fwd[0]));
  out.push(a[0]);
  const m = measure(out);
  return { ...m, turnS: [] };
}

/** Where on a loop the piece's chainage s falls, outward and back (for the crossings). */
function loopStations(loop, line, s) {
  const p = at(line, s);
  const found = [];
  let best = [Infinity, 0], best2 = [Infinity, 0];
  // Search the loop for the two nearest passes (one each way).
  for (let i = 0; i < loop.pts.length; i++) {
    const q = loop.pts[i], d = hyp(q[0] - p.e, q[1] - p.n);
    const j = Math.min(loop.pts.length - 1, i + 1), dir = (loop.pts[j][0] - q[0]) * p.u + (loop.pts[j][1] - q[1]) * p.v;
    if (dir >= 0 && d < best[0]) best = [d, loop.cum[i]];
    if (dir < 0 && d < best2[0]) best2 = [d, loop.cum[i]];
  }
  if (best[0] < 6) found.push(best[1]);
  if (best2[0] < 6) found.push(best2[1]);
  return found;
}

/** Build one streetcar line's centreline from its legs (csl LINES). */
function lineFromLegs(spec, pieces) {
  const named = (name) => pieces.filter((p) => p.name === name && p.kind === 'public');
  let pts = null;
  for (const [name, dir] of spec.legs) {
    const cands = named(name);
    if (!cands.length) return null;
    const [du, dv] = DIRS[dir];
    const orient = (p) => { const a = p.line.pts[0], b = p.line.pts[p.line.pts.length - 1]; return (b[0] - a[0]) * du + (b[1] - a[1]) * dv >= 0 ? p.line.pts : [...p.line.pts].reverse(); };
    if (!pts) { pts = orient(cands.reduce((x, y) => (y.line.length > x.line.length ? y : x))); continue; }
    // Join at the meeting point: the leg piece that comes nearest the line so far.
    let best = null;
    for (const c of cands) {
      const o = orient(c);
      for (let i = 0; i < pts.length; i++) for (let j = 0; j < o.length; j += 2) {
        const d = hyp(pts[i][0] - o[j][0], pts[i][1] - o[j][1]);
        if (!best || d < best.d) best = { d, i, j, o };
      }
    }
    if (!best || best.d > 10) return null;
    const head = pts.slice(0, Math.max(1, best.i - 3)), tail = best.o.slice(best.j + 3);
    if (tail.length < 4) return null;
    const A = head[head.length - 1], B = tail[0], X = pts[best.i];
    const fillet = [];
    for (let k = 1; k < 8; k++) { const t = k / 8; fillet.push([(1 - t) ** 2 * A[0] + 2 * (1 - t) * t * X[0] + t * t * B[0], (1 - t) ** 2 * A[1] + 2 * (1 - t) * t * X[1] + t * t * B[1]]); }
    pts = [...head, ...fillet, ...tail];
  }
  if (spec.to) {
    const stop = named(spec.to);
    let cut = null;
    for (let i = 0; i < pts.length && cut === null; i++) for (const p of stop) if (lineDist(p.line.pts, pts[i][0], pts[i][1]) < 4) { cut = i; break; }
    if (cut !== null) pts = pts.slice(0, Math.max(2, cut - 2));
  }
  const line = measure(pts);
  return line.length > 120 ? measure(resample(line, 0, line.length, 4)) : null;
}

/**
 * @param {object} doc the 1933 context document (batches, rail_yards)
 * @param {(e:number,n:number)=>number} ground the ground's height
 * @param {object} confidence the confidence patcher
 * @param {string} detail 'full' | 'balanced' | 'light'
 * @param {object[]} footprints the context layer's building and fair footprints
 */
export function cityTraffic1933(doc, ground, confidence, detail = 'full', footprints = [], { reduce = reducedMotion } = {}) {
  const net = streetNetwork(doc, footprints);
  // T-4610: and the public lakefront drives, where the scene has them: the Inner Drive round the fair and the East Drive.
  const drives = (doc.batches ?? []).some((b) => b.id === 'park_drives') ? driveLoops1933(PARK.columbus.line) : [];
  const drivePieces = drives.map((d) => ({ id: `drive:${d.id}`, name: d.street, kind: 'drive', width: 13.6, line: measure(d.line), loop: measure(d.pts) }));
  const pieces = [...net.pieces, ...drivePieces];
  const roadHeight = drives.length ? driveHeight(ground) : null;
  const publicPieces = pieces.filter((p) => p.kind === 'public');
  const joins = junctions(publicPieces);
  const random = rng(0.4404);
  const group = new THREE.Group();
  group.name = 'context:fair:city-traffic-1933';
  const material = vehicleMaterial(confidence, detail === 'light');
  const glassMaterial = glassMaterial1933(confidence);
  const tier = detail === 'light' ? 'light' : 'full';
  const near = NEAR_M[detail] ?? NEAR_M.full, away = AWAY_M[detail] ?? AWAY_M.full;

  // ---- the streetcar lines and their loops
  const lines = [];
  for (const spec of LINES) {
    const line = lineFromLegs(spec, publicPieces);
    if (line) lines.push({ spec, line, loop: loopOf(line, TRACK, 'cross') });
  }
  // T-4421: the motor coaches run like the cars on their line, in the traffic lane, and cross to
  // the other lane to turn back at the edge of the modelled city.
  for (const spec of BUS_LINES) {
    const line = lineFromLegs(spec, publicPieces);
    if (line) lines.push({ spec, line, loop: loopOf(line, LANE, 'cross'), bus: true });
  }
  // ---- the auto loops: every public piece, and Leif Eriksen's for the official vehicles
  // A street that ends at a crossing (a tee) turns round 16 m short of it, clear of the other street.
  const atJoin = (q) => joins.some((j) => hyp(j.e - q[0], j.n - q[1]) < 16);
  const autoLoops = pieces.map((p) => {
    let line = p.line;
    if (p.kind === 'drive') return null;   // below, after the turning cars
    if (p.kind === 'public') {
      // ...and further where another street runs close by (an acute corner), so the turn is clear of it.
      const others = publicPieces.filter((o) => o !== p);
      const trim = (from) => {
        const end = at(line, from ? line.length : 0);
        if (!atJoin([end.e, end.n])) return 0;
        for (let t = 16; t < 60; t += 4) {
          const q = at(line, from ? line.length - t : t);
          if (others.every((o) => lineDist(o.line.pts, q.e, q.n) > 10)) return t;
        }
        return 60;
      };
      const a = trim(false), b = trim(true);
      if (a || b) line = line.length - a - b > 30 ? measure(resample(line, a, line.length - b, 4)) : null;
    }
    return line && { piece: p, line, loop: loopOf(line, p.kind === 'official' ? OFFICIAL_LANE : LANE, 'loop') };
  }).filter(Boolean);

  // ---- crossings on each loop: [{ s, j (junction), through }]
  const junctionState = joins.map((j, i) => ({ ...j, id: i, holders: new Set() }));
  // Where a streetcar line turns from one street into another, its long body sweeps the corner:
  // every street's stop line there stands well back.
  for (const l of lines) for (const j of junctionState) {
    if (lineDist(l.line.pts, j.e, j.n) > 8) continue;
    let bs = 0, bd = Infinity;
    for (let i = 0; i < l.line.pts.length; i++) { const q = l.line.pts[i], dd = hyp(q[0] - j.e, q[1] - j.n); if (dd < bd) { bd = dd; bs = l.line.cum[i]; } }
    const a = at(l.line, Math.max(0, bs - 20)), b = at(l.line, Math.min(l.line.length, bs + 20));
    if (a.u * b.u + a.v * b.v < 0.85) j.turnBox = 16;
  }
  // T-4421: cars that turn the corner. At about a third of the crossings of two public streets,
  // one car runs a route along the longer arm of one street, turns into the longer arm of the
  // other and turns round at the far end of each (a right turn one way, a left turn back). It is
  // an auto loop like the others, so it gives way, stops for people and holds the crossing alone
  // while it turns (its station there is a turn). Every street's stop line there stands back.
  const turnRandom = rng(0.4421);
  const nearestS = (line, e, n) => {
    let bs = 0, bd = Infinity;
    for (let i = 0; i < line.pts.length; i++) { const q = line.pts[i], dd = hyp(q[0] - e, q[1] - n); if (dd < bd) { bd = dd; bs = line.cum[i]; } }
    return bs;
  };
  const endTrim = (p, from) => {
    // As the auto loops: a street that ends at a crossing turns round short of it, clear of others.
    const end = at(p.line, from ? p.line.length : 0);
    if (!atJoin([end.e, end.n])) return 0;
    const others = publicPieces.filter((o) => o !== p);
    for (let t = 16; t < 60; t += 4) {
      const q = at(p.line, from ? p.line.length - t : t);
      if (others.every((o) => lineDist(o.line.pts, q.e, q.n) > 10)) return t;
    }
    return 60;
  };
  for (const j of junctionState) {
    const two = j.members.filter((m) => m.piece.kind === 'public');
    if (two.length < 2 || turnRandom() > 0.36) continue;
    const [ma, mb] = turnRandom() < 0.5 ? [two[0], two[1]] : [two[1], two[0]];
    // The longer arm of each street at this crossing; the arm in (a) and the arm out (b).
    const arm = (m) => {
      const L = m.piece.line.length, toEnd = m.piece.line.length - m.s;
      return toEnd >= m.s ? { s0: m.s, s1: L - endTrim(m.piece, true), out: true, len: toEnd } : { s0: m.s, s1: endTrim(m.piece, false), out: false, len: m.s };
    };
    const A = arm(ma), B = arm(mb), CUT = 12;
    if (Math.abs(A.s1 - A.s0) < CUT + 40 || Math.abs(B.s1 - B.s0) < CUT + 40) continue;
    // In along a, toward the crossing; out along b, away from it.
    const inPts = A.out ? resample(ma.piece.line, A.s0 + CUT, A.s1, 4).reverse() : resample(ma.piece.line, A.s1, A.s0 - CUT, 4);
    const outPts = B.out ? resample(mb.piece.line, B.s0 + CUT, B.s1, 4) : resample(mb.piece.line, B.s1, B.s0 - CUT, 4).reverse();
    const P = inPts[inPts.length - 1], Q = outPts[0], X = [j.e, j.n];
    const du = [X[0] - P[0], X[1] - P[1]], dv = [Q[0] - X[0], Q[1] - X[1]];
    const cos = (du[0] * dv[0] + du[1] * dv[1]) / ((hyp(...du) * hyp(...dv)) || 1);
    if (cos > 0.7 || cos < -0.7) continue;   // nearly straight on, or a hairpin: no turn here
    const fillet = [];
    for (let k = 1; k < 8; k++) { const t = k / 8; fillet.push([(1 - t) ** 2 * P[0] + 2 * (1 - t) * t * X[0] + t * t * Q[0], (1 - t) ** 2 * P[1] + 2 * (1 - t) * t * X[1] + t * t * Q[1]]); }
    const line0 = measure([...inPts, ...fillet, ...outPts]);
    const line = measure(resample(line0, 0, line0.length, 4));
    // The turn's path must keep off every other street's crossing it does not run through.
    j.turnBox = Math.max(j.turnBox ?? 7, 12);
    autoLoops.push({ piece: { kind: 'public', name: ma.piece.name, line }, route: { j, names: [ma.piece.name, mb.piece.name], turnS: nearestS(line, j.e, j.n) },
      line, loop: loopOf(line, LANE, 'loop') });
  }
  for (const p of drivePieces) autoLoops.push({ piece: p, line: p.line, loop: { ...p.loop, turnS: [] } });
  function stationsFor(loop, members) {
    const out = [];
    for (const j of junctionState) {
      const mine = members(j);
      if (!mine) continue;
      // The stop line stands back from the crossing's middle further the sharper the angle the
      // streets cross at, so a waiting vehicle is clear of the other street.
      const d = at(mine.line, mine.s);
      let sin = 1;
      for (const m of j.members) {
        const q = at(m.piece.line, m.s), c = Math.abs(d.u * q.v - d.v * q.u);
        if (c > 0.12) sin = Math.min(sin, c);   // T-4421: down to ~7°, so a shallow crossing (Cottage Grove over Prairie) holds its whole length
      }
      // (T-4421: a very shallow crossing, Cottage Grove over Prairie, keeps its lanes within reach
      // of each other for some 30 m: its stop lines stand back that far)
      const box = Math.max(sin < 0.35 ? Math.min(36, 9 / sin) : Math.min(24, 7 / sin), j.turnBox ?? 7);
      for (const s of loopStations(loop, mine.line, mine.s)) {
        // A turn: the path leaves the crossing on another heading than it came in on.
        const a = at(loop, (s - 18 + loop.length) % loop.length), b = at(loop, (s + 18) % loop.length);
        out.push({ s, j, through: mine.through, box, turn: a.u * b.u + a.v * b.v < 0.9 });
      }
    }
    return out.sort((a, b) => a.s - b.s);
  }
  for (const a of autoLoops) {
    if (a.route) {
      // Every crossing within 6 m of the route (8 m at its own corner): it gives way at the corner,
      // and goes on at the others as the street it is on there does.
      const r = a.route;
      a.stations = stationsFor(a.loop, (j) => {
        const d = lineDist(a.line.pts, j.e, j.n);
        if (d > (j === r.j ? 8 : 6)) return null;
        const s = j === r.j ? r.turnS : nearestS(a.line, j.e, j.n);
        return { line: a.line, s, through: j !== r.j && THROUGH.has(r.names[s < r.turnS ? 0 : 1]) };
      });
      continue;
    }
    a.stations = a.piece.kind === 'public'
      ? stationsFor(a.loop, (j) => { const m = j.members.find((x) => x.piece === a.piece); return m ? { line: a.piece.line, s: m.s, through: THROUGH.has(a.piece.name) } : null; }) : [];
  }
  for (const l of lines) {
    // A crossing is on the line where the line passes within 6 m of it; streetcars hold the right of way.
    l.stations = stationsFor(l.loop, (j) => {
      if (lineDist(l.line.pts, j.e, j.n) > 6) return null;
      let bs = 0, bd = Infinity;
      for (let i = 0; i < l.line.pts.length; i++) { const q = l.line.pts[i], dd = hyp(q[0] - j.e, q[1] - j.n); if (dd < bd) { bd = dd; bs = l.line.cum[i]; } }
      return { line: l.line, s: bs, through: true };
    });
  }

  // ---- the vehicles
  const vehicles = [];
  const placed = [];
  const clearAt = (e, n, r) => placed.every((p) => hyp(p[0] - e, p[1] - n) > r);
  function addVehicle(kind, loop, s, extra) {
    const p = at(loop, s);
    if (!clearAt(p.e, p.n, kind === 'streetcar' ? 18 : kind === 'bus' ? 13 : 9)) return null;
    placed.push([p.e, p.n]);
    const k = KINDS[kind];
    const v = { drawn: { e: p.e, n: p.n, u: p.u, v: p.v }, kind, loop, s, speed: 0, wait: 0, granted: null, pass: -1, e: p.e, n: p.n, u: p.u, v: p.v,
      length: k.length, half: k.half, cruise: k.speed * (0.9 + 0.2 * random()), moving: true, holds: new Set(), ...extra };
    v.id = `${kind}:${vehicles.length}`;
    vehicles.push(v);
    return v;
  }
  // Streetcars: one about every 420 m of track, each way (a few minutes' headway).
  for (const l of lines) {
    if (l.bus) {
      // Motor coaches: one about every 700 m of route, each way.
      const count = Math.max(2, Math.round(l.loop.length / 700));
      for (let i = 0; i < count; i++) addVehicle('bus', l.loop, (i + random() * 0.4) * l.loop.length / count,
        { line: l, stations: l.stations, label: l.spec.label, paint: CMC_GREEN, street: l.spec.legs[0][0],
          skin: SKINS[Math.floor(random() * SKINS.length)] });
      continue;
    }
    const count = Math.max(2, Math.round(l.loop.length / 420));
    for (let i = 0; i < count; i++) addVehicle('streetcar', l.loop, (i + random() * 0.4) * l.loop.length / count,
      { line: l, stations: l.stations, label: l.spec.label, paint: 0xffffff, street: `line:${l.spec.id}` });
  }
  // Automobiles and trucks: one every ~125 m of loop on through streets, ~250 m on the others
  // (T-4437: was 190 and 380; the streets by the fair read almost empty).
  for (const a of autoLoops) {
    if (a.piece.kind === 'drive') continue;
    const official = a.piece.kind === 'official';
    const per = official ? 260 : THROUGH.has(a.piece.name) ? 125 : 250;
    const count = a.route ? 1 : Math.max(official ? 1 : 0, Math.round(a.loop.length / per));
    for (let i = 0; i < count; i++) {
      const r = random();
      const kind = official ? (r < 0.6 ? 'truck' : 'sedan') : r < 0.16 ? 'truck' : r < 0.36 ? 'coupe' : 'sedan';
      // (a turning route's one car tries further along its loop until it finds a clear place)
      let v = null;
      for (let k = 0; k < (a.route ? 8 : 1) && !v; k++) v = addVehicle(kind, a.loop, (((i + random() * 0.5) / Math.max(1, count) + k / 8) % 1) * a.loop.length,
        { stations: a.stations, official, street: a.piece.name, turns: !!a.route,
          paint: kind === 'truck' ? TRUCK_PAINTS[Math.floor(random() * TRUCK_PAINTS.length)] : PAINTS[Math.floor(random() * PAINTS.length)],
          skin: SKINS[Math.floor(random() * SKINS.length)] });
      if (v && official) v.cruise = 4.2 + random();
    }
  }
  // Parked cars at the kerb: never within 12 m of a crossing or the end of the street.
  for (const p of publicPieces) {
    const shop = SHOPPING.has(p.name), stations = joins.flatMap((j) => j.members.filter((m) => m.piece === p).map((m) => m.s));
    const chance = shop ? 0.38 : THROUGH.has(p.name) ? 0.24 : 0.15;   // T-4437: was .26, .16, .1
    for (const side of [-1, 1]) for (let s = 14; s < p.line.length - 14; s += 6.2) {
      if (stations.some((x) => Math.abs(x - s) < 12)) continue;
      if (random() > chance) continue;
      const q = at(p.line, s), d = side * KERB_CAR;
      const kind = random() < 0.12 ? 'truck' : random() < 0.3 ? 'coupe' : 'sedan';
      // Parked with the traffic: facing the way that side's lane runs.
      vehicles.push({ drawn: {}, id: `parked:${vehicles.length}`, kind, parked: true, moving: false, e: q.e + d * q.v, n: q.n - d * q.u,
        u: side > 0 ? q.u : -q.u, v: side > 0 ? q.v : -q.v, length: KINDS[kind].length, half: KINDS[kind].half, street: p.name,
        paint: kind === 'truck' ? TRUCK_PAINTS[Math.floor(random() * TRUCK_PAINTS.length)] : PAINTS[Math.floor(random() * PAINTS.length)] });
      s += KINDS[kind].length;
    }
  }
  // T-4610: private cars on the lakefront drives, one about every 95 m of lane; no trucks (the
  // park boards kept commercial traffic off their boulevards) and none parked.
  for (const a of autoLoops) {
    if (a.piece.kind !== 'drive') continue;
    const count = Math.round(a.loop.length / 95);
    for (let i = 0; i < count; i++) {
      const v = addVehicle(random() < 0.3 ? 'coupe' : 'sedan', a.loop, (i + random() * 0.6) * a.loop.length / count,
        { stations: a.stations, street: a.piece.name, paint: PAINTS[Math.floor(random() * PAINTS.length)], skin: SKINS[Math.floor(random() * SKINS.length)], drive: true });
      if (v) v.cruise *= 1.15;
    }
  }
  // ...and never where any moving path (a turn, another street's lane) comes within reach.
  const laneSegs = new Map(), LANE_CELL = 10;   // T-4413 land: kept, to ask where a car is left
  {
    const segs = laneSegs, C = LANE_CELL;
    for (const [loop, w, swing] of [...lines.map((l) => [l.loop, 1.34, l.bus ? 1.6 : 2.2]), ...autoLoops.map((a) => [a.loop, 1.02, 1.5])]) {
      const P = loop.pts, dir = (i) => { const a = P[Math.max(0, Math.min(P.length - 2, i - 1))], b = P[Math.max(1, Math.min(P.length - 1, i))], L = hyp(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; };
      for (let i = 1; i < P.length; i++) {
        const a = P[i - 1], b = P[i], k = Math.floor((a[0] + b[0]) / 2 / C) + ',' + Math.floor((a[1] + b[1]) / 2 / C);
        if (!segs.has(k)) segs.set(k, []);
        // T-4421: where the path bends (a corner, a turn round, a crossover), a long body swings
        // out past it: the kerb is kept clear further.
        const d0 = dir(i - 2), d1 = dir(i + 2), bend = d0[0] * d1[0] + d0[1] * d1[1] < 0.985;
        segs.get(k).push([a[0], a[1], b[0], b[1], bend ? w + swing : w]);
      }
    }
    const stops = lines.flatMap((l) => l.stations.map((x) => {
      const len = l.bus ? KINDS.bus.length : KINDS.streetcar.length, p = at(l.loop, ((x.s - x.box - len / 2) % l.loop.length + l.loop.length) % l.loop.length);
      return [p.e, p.n, len / 2 + 3];
    }));
    for (let i = vehicles.length - 1; i >= 0; i--) {
      const v = vehicles[i];
      if (!v.parked) continue;
      const cx = Math.floor(v.e / C), cy = Math.floor(v.n / C), h = v.length / 2;
      const x0 = v.e - h * v.u, y0 = v.n - h * v.v, x1 = v.e + h * v.u, y1 = v.n + h * v.v;
      let hit = false;
      for (let gx = cx - 1; gx <= cx + 1 && !hit; gx++) for (let gy = cy - 1; gy <= cy + 1 && !hit; gy++) for (const [ax, ay, bx, by, w] of segs.get(gx + ',' + gy) ?? []) {
        const g = crosses(ax, ay, bx, by, x0, y0, x1, y1) ? 0 : Math.min(segDist(x0, y0, ax, ay, bx, by), segDist(x1, y1, ax, ay, bx, by), segDist(ax, ay, x0, y0, x1, y1), segDist(bx, by, x0, y0, x1, y1));
        if (g < v.half + w + 0.1) { hit = true; break; }
      }
      // T-4421: nor at a car stop, beside where a streetcar or motor coach stands for its riders
      if (!hit) hit = stops.some(([e, n, r]) => Math.abs(e - v.e) < r && Math.abs(n - v.n) < r && hyp(e - v.e, n - v.n) < r);
      if (hit) vehicles.splice(i, 1);
    }
  }
  // T-4425: and never where a streetcar's or a motor coach's body passes, measured as the body
  // swings on its path (the overhang at a corner or a crossover), not from the path's line alone.
  {
    const C = 20, cells = new Map(), shape = new Map();
    vehicles.forEach((v, i) => {
      if (!v.parked) return;
      const k = Math.floor(v.e / C) + ',' + Math.floor(v.n / C);
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(i); shape.set(i, cornersOf(v, 0.15));
    });
    const gone = new Set();
    for (const l of lines) {
      const k = l.bus ? KINDS.bus : KINDS.streetcar;
      for (let s = 0; s < l.loop.length; s += 1.5) {
        const b = bodyOn(l.loop, s, k.length, k.half), cx = Math.floor(b.e / C), cy = Math.floor(b.n / C);
        let mine = null;
        for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gy = cy - 1; gy <= cy + 1; gy++) for (const i of cells.get(gx + ',' + gy) ?? []) {
          const o = vehicles[i];
          if (gone.has(i) || hyp(o.e - b.e, o.n - b.n) > (b.length + o.length) / 2 + 1) continue;
          if (cornersOverlap(mine ??= cornersOf(b, 0.15), shape.get(i))) gone.add(i);
        }
      }
    }
    for (const i of [...gone].sort((a, b) => b - a)) vehicles.splice(i, 1);
  }
  const movers = vehicles.filter((v) => !v.parked);
  // T-4425: the streetcar blocks (trackBlocks): a car takes a block before its body enters it and
  // gives it up when its body is clear; until the block is free it stands short of it.
  const blocks = trackBlocks(lines.filter((l) => !l.bus).map((l) => l.loop), KINDS.streetcar.length, KINDS.streetcar.half);
  for (const l of lines) l.claims = l.bus ? [] : blocks.filter((b) => b.loop === l.loop).map((b) => ({ s0: b.s0, len: b.len, block: b }));
  for (const v of movers) v.claims = v.line?.claims ?? [];

  // ---- the meshes: per kind a near (whole) and a far (plain) instanced mesh
  const kinds = ['sedan', 'coupe', 'truck', 'streetcar', 'bus'];
  const make = { sedan: (b) => sedan(b), coupe: (b) => sedan(b, true), truck, streetcar, bus };
  const meshes = {};
  const capOf = (kind) => vehicles.filter((v) => v.kind === kind).length;
  const big = new THREE.Sphere(new THREE.Vector3(2200, 0, 4500), 4500);
  for (const kind of kinds) {
    const cap = Math.max(1, capOf(kind));
    meshes[kind] = {};
    for (const lod of ['near', 'far']) {
      const b = builder(lod === 'far' ? (tier === 'light' ? 'distant' : 'far') : tier);
      make[kind](b);
      const mesh = new THREE.InstancedMesh(b.geometry(), material, cap);
      mesh.name = `context:fair:city-traffic:${kind}:${lod}`;
      mesh.frustumCulled = false;
      mesh.boundingSphere = big;
      mesh.castShadow = lod === 'near';
      mesh.receiveShadow = true;
      mesh.count = 0;
      if (kind !== 'streetcar') mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
      mesh.owners = [];
      group.add(mesh);
      meshes[kind][lod] = mesh;
      // T-4589: the near model's glass, one transparent draw a kind, on the body's own instances.
      const panes = lod === 'near' ? b.glassGeometry() : null;
      if (panes) {
        const glass = new THREE.InstancedMesh(panes, glassMaterial, cap);
        glass.instanceMatrix = mesh.instanceMatrix;
        glass.name = `${mesh.name}:glass`;
        glass.frustumCulled = false; glass.boundingSphere = big; glass.count = 0; glass.renderOrder = 2;
        glass.raycast = () => {};
        group.add(glass);
        mesh.glass = glass;
      }
    }
  }
  // T-4413 land: the one the visitor sits in, seen from inside: cut away at the belt (the window
  // sill of a streetcar), so the eye looks out over the hood or the dash, not into its roof
  const CUT = { sedan: 1.17, coupe: 1.17, truck: 1.42, streetcar: 2.0, bus: 1.8 }, LID = { streetcar: [1.8, 1.95] };
  const cutaway = {};
  for (const kind of kinds) {
    const b = builder(tier, CUT[kind], LID[kind]); make[kind](b);
    const mesh = new THREE.InstancedMesh(b.geometry(), material, 1);
    mesh.name = `context:fair:city-traffic:${kind}:cutaway`; mesh.frustumCulled = false; mesh.boundingSphere = big; mesh.count = 0;
    if (kind !== 'streetcar') mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3), 3);
    mesh.owners = [];
    group.add(mesh);
    cutaway[kind] = mesh;
  }
  // T-4589: the drivers, figures of the shared people layer (driverFigures).
  const figures = driverFigures(group, detail);
  const lamps = carLamps(confidence); // T-4638: head and tail lamps after dark (lake-shore-drive-1933.js)
  group.add(lamps.mesh);

  // ---- the wires, poles and rails of the streetcar lines
  const furniture = overhead(lines.filter((l) => !l.bus), ground, confidence, tier, joins);
  for (const m of furniture.meshes) group.add(m);

  // ---- the simulation
  const CELL = 40;
  let grid = new Map();
  const cellKey = (e, n) => Math.floor(e / CELL) + ',' + Math.floor(n / CELL);
  function rebuildGrid() {
    grid = new Map();
    for (const v of movers) { const k = cellKey(v.e, v.n); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(v); }
    // T-4413 land: a car the visitor drives, or left in the roadway, is in everyone's way
    for (const v of loose) { const k = cellKey(v.e, v.n); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(v); }
  }
  const ahead = (loop, s, t) => ((t - s) % loop.length + loop.length) % loop.length;
  const atw = (loop, s) => at(loop, ((s % loop.length) + loop.length) % loop.length);
  let blockers = () => [];
  let stand = [];
  let simT = 0;
  const WAIT_TURN_S = 8;
  const GIVE_UP_S = 5;
  // ---- turning places: the end of every loop (a U-turn, or a streetcar's crossover). Only one
  // loop's vehicles at a time are in a turning place, so nothing turns through anything else.
  const zones = [];
  function zoneAt(e, n, r) {
    let z = zones.find((q) => hyp(q.e - e, q.n - n) < 22);
    if (!z) { z = { e, n, r, users: new Set() }; zones.push(z); }
    z.r = Math.max(z.r, r);
    return z;
  }
  for (const l of lines) {
    const X = Math.min(24, l.line.length / 4), P = l.line.pts;
    l.zones = [zoneAt(P[0][0], P[0][1], X + 8), zoneAt(P[P.length - 1][0], P[P.length - 1][1], X + 8)];
  }
  for (const a of autoLoops) {
    if (a.piece.kind === 'drive') continue;   // its turns are its own, off every other street
    const P = a.line.pts;
    for (const q of [P[0], P[P.length - 1]]) zoneAt(q[0], q[1], 13);
  }
  function passesOf(loop) {
    // Each stretch of the loop inside a turning place: { zone, s0, s1 } (s1 may run past the loop's end).
    const out = [];
    const xs = loop.pts.map((q) => q[0]), ns = loop.pts.map((q) => q[1]);
    const box = [Math.min(...xs), Math.min(...ns), Math.max(...xs), Math.max(...ns)];
    for (const z of zones) {
      if (z.e < box[0] - z.r || z.e > box[2] + z.r || z.n < box[1] - z.r || z.n > box[3] + z.r) continue;
      const runs = [];
      let run = null;
      for (let i = 0; i < loop.pts.length; i++) {
        const inZ = hyp(loop.pts[i][0] - z.e, loop.pts[i][1] - z.n) < z.r;
        if (inZ && !run) run = [loop.cum[Math.max(0, i - 1)], loop.cum[i]];
        if (inZ) run[1] = loop.cum[Math.min(loop.pts.length - 1, i + 1)];
        if (!inZ && run) { runs.push(run); run = null; }
      }
      if (run) runs.push(run);
      if (runs.length > 1 && runs[0][0] <= 0.01 && runs[runs.length - 1][1] >= loop.length - 0.01) {
        const last = runs.pop(); runs[0] = [last[0], runs[0][1] + loop.length];
      }
      for (const [s0, s1] of runs) out.push({ zone: z, s0, s1 });
    }
    return out;
  }
  for (const l of lines) l.passes = passesOf(l.loop);
  for (const a of autoLoops) a.passes = passesOf(a.loop);
  for (const v of movers) v.passes = v.line ? v.line.passes : autoLoops.find((a) => a.loop === v.loop).passes;
  const inside = (v, p) => ahead(v.loop, p.s0, v.s) < p.s1 - p.s0;
  let zonesReady = false;
  function freeAhead(v) {
    // Room in the lane ahead: the nearest vehicle going the same way, one coming head-on in this
    // lane (at a turn), or a person, in the lane.
    let free = 60;
    v.by = null;
    const cx = Math.floor(v.e / CELL), cy = Math.floor(v.n / CELL);
    for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) for (const o of grid.get(x + ',' + y) ?? []) {
      if (o === v) continue;
      if (o.loop === v.loop) {
        // The same path: measure along it, so the bends and turns count right.
        const gap = ahead(v.loop, v.s, o.s);
        if (gap < 60 && gap - v.length / 2 - o.length / 2 - STOP_GAP < free) { free = gap - v.length / 2 - o.length / 2 - STOP_GAP; v.by = o; }
        continue;
      }
      const de = o.e - v.e, dn = o.n - v.n, z = de * v.u + dn * v.v;
      if (o.loose) {
        // T-4413 land: the car the visitor drives (or left in the roadway) stands anywhere, at any
        // angle: what counts is where this one's nose would first touch its body, swept along this
        // one's own path. Abreast of it, or close by its flank, it is no one in front (taken for
        // one in front, a car pulled out beside a truck held the truck, the truck the car, and the
        // crossing the truck held, the streetcars, for ever).
        if (z <= -(v.length + o.length) / 2 - 1 || z > 60) continue;
        const t = noseContact(v, o, Math.min(50, Math.max(0, z + o.length / 2 + o.half + 1)));
        if (t !== null && t - STOP_GAP < free) { free = t - STOP_GAP; v.by = o; }
        continue;
      }
      if (z <= 0 || z > 60) continue;
      // The other's body (a capsule) against the road this one will sweep, along its own path.
      const h = v.length / 2, k = o.length / 2, reach = v.half + o.half + 0.25;
      const cx0 = o.e - k * o.u, cy0 = o.n - k * o.v, cx1 = o.e + k * o.u, cy1 = o.n + k * o.v;
      let contact = Infinity;
      const P = v.path;
      for (let i = 1; i < P.length; i++) {
        const [ax, ay, ta] = P[i - 1], [bx, by] = P[i];
        const g = crosses(ax, ay, bx, by, cx0, cy0, cx1, cy1) ? 0 : Math.min(segDist(cx0, cy0, ax, ay, bx, by), segDist(cx1, cy1, ax, ay, bx, by),
          segDist(ax, ay, cx0, cy0, cx1, cy1), segDist(bx, by, cx0, cy0, cx1, cy1));
        if (g < reach) { contact = ta; break; }
      }
      if (contact === Infinity) continue;
      const dot = o.u * v.u + o.v * v.v, was = free;
      if (dot >= 0.35) free = Math.min(free, z - h - k - STOP_GAP);
      else if (dot <= -0.35) { if (!v.turning) free = Math.min(free, z - h - k - 4); }
      else free = Math.min(free, contact - h - 1);   // across the way: stop short of where it stands
      if (free < was) v.by = o;
    }
    const rx = v.v, ry = -v.u;   // across the lane
    for (const b of stand) {
      const de = b.e - v.e, dn = b.n - v.n, z = de * v.u + dn * v.v, lat = de * rx + dn * ry;
      // (T-4413 land: not someone riding in it)
      if (z < v.length / 2 - 0.3 || z > 30 || Math.abs(lat) > v.half + 0.7) continue;
      free = Math.min(free, z - v.length / 2 - 1.6);
    }
    return free;
  }
  /** T-4413 land: how far v's nose goes along its path before it touches body `o` (null: not within
   *  `reach` metres): the sliver just ahead of its nose, swept forward half a metre at a time. */
  function noseContact(v, o, reach) {
    const h = v.length / 2;
    for (let t = 0; t <= reach; t += 0.5) {
      const b = bodyOn(v.loop, v.s + h + t - 0.25, 0.5, v.half + 0.1);
      if (bodiesOverlap(b, o)) return t;
    }
    return null;
  }
  /** T-4413 land: v, held short by the visitor's car, gives up the crossings (and the streetcar
   *  blocks and turning places taken with them) that it has not yet come into: the cross traffic,
   *  the streetcars above all, is not kept waiting on a vehicle that waits on the visitor. It takes
   *  them again, by the ordinary rules, when the way is clear. */
  function giveUp(v) {
    const notYet = (x) => { const d = ahead(v.loop, v.s, x.s); return d < v.loop.length / 2 && d - x.box - v.length / 2 >= 0; };
    for (const j of new Set([...v.holds].map((x) => x.j))) {
      const mine = [...v.holds].filter((x) => x.j === j);
      if (!mine.every(notYet)) continue;
      for (const x of mine) v.holds.delete(x);
      j.holders.delete(v);
      if (v.uturn === j) v.uturn = null;
    }
    for (const p of v.passes ?? []) {
      const d = ahead(v.loop, v.s, p.s0);
      if (p.zone.users.has(v) && !inside(v, p) && d < v.loop.length / 2 && d - v.length / 2 - 1 >= 0) p.zone.users.delete(v);
    }
    for (const [b, k] of [...(v.blocks ?? [])]) if (k !== 2) { b.holders.delete(v); v.blocks.delete(b); }
  }
  function junctionLimit(v, free) {
    // The next crossings: give way, or hold them while passing through.
    const st = v.stations;
    if (!st?.length) return free;
    let limit = free;
    for (const x of st) {
      const d = ahead(v.loop, v.s, x.s);
      if (d > 45 + x.box) continue;
      if (v.holds.has(x)) continue;
      // Coming back through a crossing it is turning in: it still holds it.
      if ([...v.holds].some((h) => h.j === x.j)) { v.holds.add(x); continue; }
      const line = d - x.box - v.length / 2;   // the stop line, to the vehicle's middle
      if (line < -0.5) continue;              // already over the line
      // A streetcar stops on the near side of each crossing for its riders.
      if ((v.kind === 'streetcar' || v.kind === 'bus') && v.served !== x) {
        if (line < 0.6 && v.speed < 0.3) { v.served = x; v.wait = (v.kind === 'bus' ? 4 : 6) + 10 * hash(v.id + x.s); }
        limit = Math.min(limit, Math.max(0, line));
        continue;
      }
      // Anyone crossing the other way already holds it (and is still at it).
      // Anyone turning round in it has it to themselves.
      const yieldTo = mustYield(v, x) || waitedFor(v, x);
      const brake = (v.speed * v.speed) / (2 * 2.6) + 1;
      // (T-4421: and only with nothing between it and the line: a car queued behind a bus that
      // waits at the same crossing must not take the crossing from it)
      if (!yieldTo && line <= brake + 1 && free >= line - 0.5) {
        // T-4425: never into a crossing it cannot clear. The crossings its body is in before it is
        // clear of this one (two streets a car's length apart: Prairie, 24th and Cottage Grove),
        // and the streetcar blocks, are taken with this one, or it waits at this one's line.
        const clearAt = d + x.box + v.length / 2 + 1;
        const chain = st.filter((y) => y !== x && y.j !== x.j && !v.holds.has(y) && ahead(v.loop, v.s, y.s) < v.loop.length / 2
          && ahead(v.loop, v.s, y.s) - y.box - v.length / 2 < clearAt + 8);
        const bl = blocksWithin(v, clearAt);
        // T-4425: nor to stand in it at the end of its line (Cermak's cars at State, Cottage
        // Grove's at Oakwood): a car that would stand at its terminal, or wait for the turning
        // place there, inside the crossing does it at the crossing's line instead.
        const tz = turnWithin(v, clearAt);
        if (tz?.stand && line < 0.6 && v.speed < 0.3) { v.turned = tz.zone; v.wait = 12 + 12 * hash(v.id + tz.crossing.s0); }
        if (bl && !tz && roomPast(v, free, clearAt) && !chain.some((y) => mustYield(v, y))) {
          take(v, bl, 1);
          for (const y of [x, ...chain]) { v.holds.add(y); y.j.holders.add(v); y.j.queue?.delete(v); if (y.turn || uturnHere(v, y)) v.uturn = y.j; }
          continue;
        }
      }
      // T-4425: standing at the line, it is in the crossing's queue (waitedFor).
      if (line < 1.5 && v.speed < 0.3 && !x.j.queue?.has(v)) (x.j.queue ??= new Map()).set(v, simT);
      limit = Math.min(limit, Math.max(0, line));
    }
    return limit;
  }
  /** T-4425: whether there is room for v's body past a crossing it would clear `clearAt` metres on:
   *  what stands still ahead of it in its lane leaves it that much room (or the most a look ahead
   *  sees). A queue standing at the crossing's own line (a streetcar's line stands further back
   *  than a car's) is in the way: what waits there for the crossing must not be shut out by a
   *  vehicle behind it that takes the crossing over its head. */
  const roomPast = (v, free, clearAt) => !(v.by && v.by.speed < 0.5) || free >= Math.min(clearAt, 55);
  /** T-4425: a turning place v would come to within `reach` metres that it cannot go into yet:
   *  its line's terminal, where it has still to stand (`stand`), or one another loop's vehicle is
   *  turning in. Null when there is none. */
  function turnWithin(v, reach) {
    for (const p of v.passes ?? []) {
      const z = p.zone;
      if (z.users.has(v)) continue;
      const d = ahead(v.loop, v.s, p.s0);
      if (d - v.length / 2 - 1 > reach || d > v.loop.length / 2) continue;
      if (v.line?.zones.includes(z) && v.turned !== z) return { stand: true, zone: z, crossing: p };
      if (![...z.users].every((o) => o.loop === v.loop)) return { zone: z, crossing: p };
    }
    return null;
  }
  /** T-4425 (the long holds at State and Cermak: a crossing held by one stream after another and
   *  never free for the other street): first come, first served. A vehicle that has stood at the
   *  line of a crossing more than WAIT_TURN_S has it before anyone coming on another heading who
   *  came later; one on its own street, either way, goes with it. */
  function waitedFor(v, x) {
    const q = x.j.queue;
    if (!q?.size) return false;
    const mine = q.get(v) ?? Infinity;
    for (const [o, t] of q) {
      if (o === v) continue;
      if (o.loop && (hyp(o.e - x.j.e, o.n - x.j.n) > 80 || o.holds.size && [...o.holds].some((h) => h.j === x.j))) { q.delete(o); continue; }
      if (sameRoad(o, v)) continue;
      // (not to one that is held by a streetcar block, perhaps one v is on: it could not go)
      if (o.claims?.length && !blocksWithin(o, 40)) continue;
      // (T-4413 land: nor to one the visitor's car stands in front of: it could not go either)
      if (o.by?.loose) continue;
      if (simT - t > WAIT_TURN_S && (t < mine || (t === mine && o.id < v.id))) return true;
    }
    return false;
  }
  /** Whether v must wait at crossing x: another holds it the other way, or x is on a cross street
   *  and traffic is coming on the through street. */
  function mustYield(v, x) {
    if (blocked(v, x)) return true;
    if (x.through) return false;
    // A cross street gives way to traffic coming on the through street.
    const cx = Math.floor(x.j.e / CELL), cy = Math.floor(x.j.n / CELL);
    for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gy = cy - 1; gy <= cy + 1; gy++) for (const o of grid.get(gx + ',' + gy) ?? []) {
      if (o === v || !o.stations || sameRoad(o, v) || o.speed < 0.4) continue;
      if (hyp(o.e - x.j.e, o.n - x.j.n) > 36) continue;
      if (o.stations.some((y) => y.j === x.j && y.through && ahead(o.loop, o.s, y.s) < 34)) return true;
    }
    return false;
  }
  // Two vehicles share a crossing only if they run straight along the same street through it
  // (either way), or follow one another on the same path. One turning (a streetcar turning the
  // corner, a car turning round) has it to itself.
  const sameRoad = (o, v) => Math.abs(o.u * v.u + o.v * v.v) > 0.985;   // T-4421: not two streets crossing at 15°
  const blocked = (v, x) => [...x.j.holders].some((o) => o !== v && o.loop !== v.loop &&
    (o.uturn === x.j || x.turn || uturnHere(v, x) || !sameRoad(o, v)));
  function uturnHere(v, x) {
    // The loop comes back through this crossing within 40 m: the street ends here and turns round.
    return v.stations.some((y) => y !== x && y.j === x.j && ahead(v.loop, x.s, y.s) < 40);
  }
  function release(v) {
    for (const x of v.holds) {
      const past = ahead(v.loop, x.s, v.s);
      if (!(past > x.box + v.length / 2 + 1 && past < v.loop.length / 2)) continue;
      if (v.stations.some((y) => y !== x && y.j === x.j && ahead(v.loop, v.s, y.s) < 40 && ahead(v.loop, x.s, y.s) < 40)) continue;
      v.holds.delete(x);
      if (![...v.holds].some((h) => h.j === x.j)) { x.j.holders.delete(v); if (v.uturn === x.j) v.uturn = null; }
    }
  }
  function terminals(v, free) {
    // Turning places: wait outside until no other loop's vehicle is in it; a streetcar first stands
    // a while at the end of its line.
    if (!zonesReady) {
      zonesReady = true;
      for (const o of movers) for (const p of o.passes) if (inside(o, p) && [...p.zone.users].every((q) => q.loop === o.loop)) p.zone.users.add(o);
    }
    v.turning = false;
    for (const p of v.passes) {
      const z = p.zone;
      if (z.users.has(v)) {
        if (inside(v, p)) { v.turning = true; continue; }
        const past = ahead(v.loop, p.s1, v.s);
        if (past > v.length / 2 + 1 && past < v.loop.length / 2) z.users.delete(v);
        else v.turning = true;
        continue;
      }
      const d = ahead(v.loop, v.s, p.s0);
      if (d > 45) continue;
      const line = d - v.length / 2 - 1;
      if (line < -2) continue;
      if (v.line?.zones.includes(z) && v.turned !== z) {
        if (line < 0.6 && v.speed < 0.3) { v.turned = z; v.wait = 12 + 12 * hash(v.id + p.s0); }
        free = Math.min(free, Math.max(0, line));
        continue;
      }
      let clear = [...z.users].every((o) => o.loop === v.loop);
      if (clear && line <= (v.speed * v.speed) / 5.2 + 2) {
        // The crossings in or just past the turning place are taken with it, or not at all.
        const far = ahead(v.loop, v.s, p.s1) + 10;
        const with_ = (v.stations ?? []).filter((x) => ahead(v.loop, v.s, x.s) - x.box - v.length <= far && ahead(v.loop, v.s, x.s) < v.loop.length / 2 && !v.holds.has(x));
        // T-4425: nor over the heads of what waits in its lane for those crossings
        const past = Math.max(0, ...with_.map((x) => ahead(v.loop, v.s, x.s) + x.box + v.length / 2 + 1));
        if (with_.some((x) => blocked(v, x)) || (with_.length && !roomPast(v, free, past))) clear = false;
        else {
          for (const x of with_) { v.holds.add(x); x.j.holders.add(v); if (x.turn || uturnHere(v, x)) v.uturn = x.j; }
          z.users.add(v); v.turning = true; continue;
        }
      }
      free = Math.min(free, Math.max(0, line));
    }
    return free;
  }
  // T-4425: the streetcar blocks (trackBlocks). A claim is the stretch of a car's own loop over
  // which its middle puts its body in the block.
  const freeFor = (v, b) => [...b.fouls].every((f) => [...f.holders].every((o) => o === v));
  /** The blocks a car's body is in now are its own (taken even if another car is in one: the
   *  start, a car moved on out of sight, the car the visitor drives); the ones it is clear of are
   *  given up. */
  // v.blocks: block -> 0 taken ahead of it (given up again if it is held short of the block by
  // anything else), 1 taken with a crossing it holds (kept: it must not wait in the crossing for
  // a block), 2 its body is on the block.
  function occupy(v) {
    if (!v.claims?.length) return;
    const was = v.blocks ??= new Map(), now = new Set();
    for (const c of v.claims) {
      const x = ahead(v.loop, c.s0, v.s);
      if (x >= c.len) continue;
      now.add(c.block);
      if (was.has(c.block)) was.set(c.block, 2);
      else if (x > 0.25) { c.block.holders.add(v); was.set(c.block, 2); }
    }
    for (const [b, k] of [...was]) {
      if (now.has(b)) continue;
      if (k === 2 || !v.claims.some((c) => c.block === b && ahead(v.loop, v.s, c.s0) < 60)) { b.holders.delete(v); was.delete(b); }
    }
  }
  /** The blocks a car would be on before it has gone `reach` metres: [blocks], or null if any is
   *  fouled by another car. */
  function blocksWithin(v, reach) {
    const out = new Set();
    for (const c of v.claims ?? []) {
      if (v.blocks?.has(c.block)) continue;
      const d = ahead(v.loop, v.s, c.s0);
      if (d > reach || d > v.loop.length / 2) continue;
      if (!freeFor(v, c.block)) return null;
      out.add(c.block);
    }
    return [...out];
  }
  const take = (v, list, k) => { v.blocks ??= new Map(); for (const b of list) { b.holders.add(v); v.blocks.set(b, Math.max(k, v.blocks.get(b) ?? 0)); } };
  /** The blocks ahead (after the crossings and the turning places have had their say: `free`). */
  function signals(v, free) {
    occupy(v);
    const other = free;
    for (const c of v.claims ?? []) {
      const d = ahead(v.loop, v.s, c.s0);
      if (d > 45 || d > v.loop.length / 2) continue;
      const k = v.blocks?.get(c.block);
      // Taken ahead, and held short of it now by something else: given up until it moves on.
      if (k === 0) { if (other < d - 0.2 && d > 0.25) { c.block.holders.delete(v); v.blocks.delete(c.block); } continue; }
      if (k !== undefined) continue;
      if (d > (v.speed * v.speed) / 5.2 + 3 || other < d - 0.2) continue;
      // Every block it is on before its body is clear of this one: taken together, or none.
      const list = blocksWithin(v, d + c.len);
      if (list) { take(v, list, 0); continue; }
      free = Math.min(free, Math.max(0, d - 0.5));
    }
    return free;
  }
  function step(dt) {
    simT += dt;
    rebuildGrid();
    stand = blockers() ?? [];
    for (const v of movers) {
      // The road each will sweep: from its tail to 20 m past its nose, every 3 m, with the offset.
      const h = v.length / 2, P = v.path ?? (v.path = []);
      let i = 0;
      for (let t = -h; t <= h + 20 + 0.01; t += 3, i++) { const q = atw(v.loop, v.s + t); (P[i] ??= [0, 0, 0]); P[i][0] = q.e; P[i][1] = q.n; P[i][2] = t; }
      P.length = i;
    }
    for (const v of movers) {
      // T-4413 land: the streetcar the visitor drives goes by their hand; one being boarded waits
      if (v.driven) { v.stuck = 0; occupy(v); continue; }
      if (v.boarding) { v.speed = 0; v.stuck = 0; continue; }
      if (v.wait > 0) { v.wait -= dt; v.speed = 0; v.stuck = 0; continue; }
      // T-4425: the streetcar blocks after the crossings and turning places have had their say
      const free = signals(v, junctionLimit(v, terminals(v, freeAhead(v))));
      const a = atw(v.loop, v.s + 6), b = atw(v.loop, v.s);
      const curve = Math.abs(Math.atan2(a.u * b.v - a.v * b.u, a.u * b.u + a.v * b.v));
      const target = Math.min(v.cruise, Math.sqrt(Math.max(0, 2 * 2.6 * Math.max(0, free))), curve > 0.15 ? 2.6 : curve > 0.05 ? 5 : v.cruise);
      v.speed = target < v.speed ? Math.max(target, v.speed - 4 * dt) : Math.min(target, v.speed + 1.4 * dt);
      const run = Math.max(0, Math.min(v.speed * dt, Math.max(0, free)));
      if (run <= 0) v.speed = Math.min(v.speed, 0.2);
      v.stuck = run < 0.01 ? (v.stuck ?? 0) + dt : 0;
      // T-4413 land: held short by the visitor's car, it lets go of what it has not reached yet
      if (v.stuck > GIVE_UP_S && v.by?.loose) giveUp(v);
      v.s = (v.s + run) % v.loop.length;
      if (v.served && ahead(v.loop, v.served.s, v.s) > 10 && ahead(v.loop, v.served.s, v.s) < v.loop.length / 2) v.served = null;
      release(v);
      const p = atw(v.loop, v.s), q = atw(v.loop, v.s + 1.5), r = atw(v.loop, v.s - 1.5);
      const du = q.e - r.e, dv = q.n - r.n, L = hyp(du, dv);
      v.e = p.e; v.n = p.n;
      if (L > 0.5) { v.u = du / L; v.v = dv / L; }
    }
  }

  // ---- drawing
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), s4 = new THREE.Vector3(1, 1, 1), p4 = new THREE.Vector3(), yAxis = new THREE.Vector3(0, 1, 0);
  const col = new THREE.Color(), eye = new THREE.Vector3(), seat = new THREE.Vector3();
  const heightOf = (v, e, n) => {
    if (v.yAt && hyp(v.yAt[0] - e, v.yAt[1] - n) < 1.5) return v.y;
    v.yAt = [e, n]; v.y = v.drive ? roadHeight(e, n) : ground(e, n) + 0.06; return v.y;
  };
  // Parked vehicles are laid into the front of each instanced mesh only when the eye has moved
  // a few metres (their level of detail can change); the moving ones follow them every frame,
  // drawn between their last two simulation steps.
  const layoutAt = new THREE.Vector3(Infinity, 0, 0);
  const parkedCount = new Map();
  const parked = vehicles.filter((v) => v.parked);
  function place(v, e, n, u, w) {
    const d = hyp(e - eye.x, n + eye.z);
    const lod = d < near + (v.lod === 'near' ? 6 : 0) ? 'near' : 'far';
    v.lod = lod; v.drawn.e = e; v.drawn.n = n; v.drawn.u = u; v.drawn.v = w;
    // T-4609: past this a car is a pixel tall: not drawn (the whole city's were, from anywhere).
    if (d > (BIG.has(v.kind) ? 2 * away : away)) return lod;
    const mesh = meshes[v.kind][lod], i = mesh.count++;
    mesh.owners[i] = v;
    p4.set(e, heightOf(v, e, n), -n);
    q4.setFromAxisAngle(yAxis, Math.atan2(w, u));
    m4.compose(p4, q4, s4);
    mesh.setMatrixAt(i, m4);
    if (mesh.instanceColor) mesh.setColorAt(i, v.col ??= new THREE.Color().setHex(v.paint));
    return lod;
  }
  /** T-4413 land: the vehicle the visitor is in: cut away while the eye is inside its body. */
  function placeRidden(v, e, n, u, w) {
    const de = eye.x - e, dn = -eye.z - n, along = de * u + dn * w, across = de * w - dn * u;
    if (Math.abs(along) > v.length / 2 + 0.2 || Math.abs(across) > v.half + 0.2) return place(v, e, n, u, w);
    const mesh = cutaway[v.kind];
    mesh.count = 1; mesh.owners[0] = v;
    p4.set(e, heightOf(v, e, n), -n);
    q4.setFromAxisAngle(yAxis, Math.atan2(w, u));
    m4.compose(p4, q4, s4);
    mesh.setMatrixAt(0, m4);
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) { mesh.setColorAt(0, v.col ??= new THREE.Color().setHex(v.paint)); mesh.instanceColor.needsUpdate = true; }
    return 'cut';
  }
  function draw(camera, alpha = 1) {
    camera?.getWorldPosition?.(eye);
    const relayout = eye.distanceTo(layoutAt) > 4;
    for (const kind of kinds) for (const lod of ['near', 'far']) {
      const mesh = meshes[kind][lod];
      if (relayout) { mesh.count = 0; mesh.owners.length = 0; }
      else { mesh.count = parkedCount.get(mesh); mesh.owners.length = mesh.count; }
    }
    if (relayout) {
      layoutAt.copy(eye);
      for (const v of parked) if (!v.loose && v.id !== ridingId) place(v, v.e, v.n, v.u, v.v);
      for (const kind of kinds) for (const lod of ['near', 'far']) parkedCount.set(meshes[kind][lod], meshes[kind][lod].count);
    }
    figures.begin(); lamps.begin();
    for (const kind of kinds) cutaway[kind].count = 0;
    const ridden = ridingId == null ? null : byId.get(ridingId); // T-4413 land
    if (ridden?.parked && !ridden.loose) placeRidden(ridden, ridden.e, ridden.n, ridden.u, ridden.v);
    for (const v of loose) {
      // T-4413 land: the visitor's own hands on the wheel, seen from behind or above
      const lod = v === ridden ? placeRidden(v, v.e, v.n, v.u, v.v) : place(v, v.e, v.n, v.u, v.v);
      if (v.driven) lamps.add(v.kind, m4);
      if (lod !== 'far' && v.driven && DRIVER_SEAT[v.kind]) {
        const k = DRIVER_SEAT[v.kind];
        seat.set(k[0] + 0.2, k[2] + 0.75, -k[1]).applyMatrix4(m4);
        // (never round the eye itself: at the wheel the visitor is the driver)
        if (seat.distanceTo(eye) > 1.2) figures.add(v, m4, hyp(v.e - eye.x, v.n + eye.z));
      }
    }
    for (const v of movers) {
      const e = v.pe + (v.e - v.pe) * alpha, n = v.pn + (v.n - v.pn) * alpha;
      let u = v.pu + (v.u - v.pu) * alpha, w = v.pv + (v.v - v.pv) * alpha;
      const L = hyp(u, w) || 1; u /= L; w /= L;
      const lod = v === ridden ? placeRidden(v, e, n, u, w) : place(v, e, n, u, w); // T-4413 land
      if (hyp(e - eye.x, n + eye.z) < 520) lamps.add(v.kind, m4);
      if (lod !== 'far') figures.add(v, m4, hyp(e - eye.x, n + eye.z), v === ridden);
    }
    figures.end(); lamps.end();
    for (const kind of kinds) for (const lod of ['near', 'far']) {
      const mesh = meshes[kind][lod], from = relayout ? 0 : parkedCount.get(mesh);
      for (const [attr, size] of [[mesh.instanceMatrix, 16], [mesh.instanceColor, 3]]) {
        if (!attr) continue;
        // T-4447: three clears the ranges itself once it has uploaded them. Clearing them here
        // threw away a relayout's whole range whenever a second draw came before the upload, so
        // the parked cars kept the slots of an older layout: far boxes beside the eye, near
        // models far off. Ranges now gather until they are uploaded (folded into one if many).
        if (mesh.count > from) attr.addUpdateRange(from * size, (mesh.count - from) * size);
        if (attr.updateRanges.length > 8) { attr.clearUpdateRanges(); attr.addUpdateRange(0, mesh.count * size); }
        attr.needsUpdate = true;
      }
    }
    for (const kind of kinds) {
      const { glass, count } = meshes[kind].near;
      if (glass) { glass.count = count; glass.visible = count > 0; }
    }
  }

  // ---- what a click opens
  const notes = {
    streetcar: (v) => ({ id: 'csl_streetcar_1933', label: `Chicago Surface Lines streetcar · ${v.label}`, confidence: 'reconstructed', source_ids: SOURCES.csl,
      note: `The 1933 Surface Lines map shows streetcars on ${v.label === 'Cottage Grove' ? 'State Street, Cermak Road and Cottage Grove Avenue' : v.label === 'Indiana' ? '18th Street and Indiana Avenue' : v.label}. The Surface Lines painted its cars red and cream from the early 1920s. The car follows the double-truck, two-man cars of 1908–14. Its details, the number of cars, the stops at each corner and the turning points at the edge of the modelled city are liberties.` }),
    bus: (v) => ({ id: 'cmc_motor_coach_1933', label: `Chicago Motor Coach double-deck bus · ${v.label}`, confidence: 'reconstructed', source_ids: SOURCES.cmc,
      note: `The 1933 Surface Lines map marks ${v.label} as a Chicago Motor Coach route. The company ran double-deck buses built by Yellow Coach; its first had open tops and later ones were closed in. The dark green and gold follow a 1920s postcard of its buses. The model, the number of buses, their stops at each corner and the turning points at the edge of the modelled city are liberties.` }),
    official: () => ({ id: 'fair_service_vehicle_1933', label: 'Exposition service vehicle · Leif Eriksen Drive', confidence: 'reconstructed', source_ids: ['century_of_progress_1933_official_guide'],
      note: 'The Official Guide (p. 143) admits no vehicles to the grounds except official ones. These trucks and cars stand for the fair’s own service traffic on the drive. Their makes, colours, number and loads are liberties.' }),
    drive: (v) => ({ id: 'lakefront_drive_traffic_1933', label: `Private ${KINDS[v.kind].word} · ${v.street}`, confidence: 'reconstructed', source_ids: SOURCES.drive,
      note: 'No private cars were allowed inside the fair, so motorists passed it on the Inner Drive, outside the fence, and met Leif Eriksen Drive again beyond the South Entrance. In Grant Park they had the Outer Drive too, and could set passengers down before the Field Museum. The two 1933 maps show the way; how many cars, their makes, colours and speed are liberties.' }),
    auto: (v) => ({ id: v.parked ? 'parked_automobile_1933' : 'south_side_traffic_1933', label: `${v.parked ? 'Parked ' : ''}${KINDS[v.kind].word} · ${v.street ?? 'South Side street'}`, confidence: 'reconstructed', source_ids: SOURCES.street,
      note: 'Cars and trucks of 1928–31 on the South Side’s streets in July 1933. The Official Guide (p. 143) tells motorists to park outside the grounds, west of the Illinois Central. The vehicles’ makes, colours, numbers, parking and right of way are liberties.' }),
  };
  const pickTargets = [];
  for (const kind of kinds) for (const lod of ['near', 'far']) {
    const mesh = meshes[kind][lod];
    pickTargets.push({ mesh, pick: (_face, i) => { const v = mesh.owners[i]; return !v ? null : v.kind === 'streetcar' ? notes.streetcar(v) : v.kind === 'bus' ? notes.bus(v) : v.official ? notes.official(v) : v.drive ? notes.drive(v) : notes.auto(v); } });
  }

  // A knot that no rule untangles (rare: three streets at one corner) is cleared out of sight:
  // a vehicle stuck two minutes, far from the eye or behind it, moves on along its own street to
  // a clear stretch.
  const look = new THREE.Vector3();
  let unjamClock = 0;
  function unjam(camera) {
    camera?.getWorldDirection?.(look);
    // T-4413 land: a car the visitor left in the roadway goes back to its own place at the kerb
    // once nobody is looking (never while they drive it or stand by it)
    for (const v of [...loose]) {
      if (v.driven || !v.home) continue;
      const de = v.e - eye.x, dn = v.n + eye.z, d = hyp(de, dn);
      if (d < 60 || (d < 420 && (de * look.x - dn * look.z) / d > -0.1)) continue;
      Object.assign(v, v.home); v.home = null; v.loose = false; loose.delete(v);
      layoutAt.set(Infinity, 0, 0);
    }
    for (const v of movers) {
      if (v.driven || v.id === ridingId) continue;
      if (!(v.stuck > 120)) continue;
      const de = v.e - eye.x, dn = v.n + eye.z, d = hyp(de, dn);
      const facing = d > 0 && (de * look.x - dn * look.z) / d > -0.1;
      if (d < 420 && facing) continue;
      for (let t = 60; t < v.loop.length; t += 20) {
        const s = (v.s + t) % v.loop.length, p = at(v.loop, s);
        const pe = p.e - eye.x, pn = p.n + eye.z, pd = hyp(pe, pn);
        if (pd < 420 && pd > 0 && (pe * look.x - pn * look.z) / pd > -0.1) continue;
        if (movers.some((o) => o !== v && hyp(o.e - p.e, o.n - p.n) < 30)) continue;
        if (v.stations?.some((x) => Math.abs(ahead(v.loop, s, x.s)) < 40 || ahead(v.loop, x.s, s) < 20)) continue;
        if (v.passes.some((q) => ahead(v.loop, q.s0, s) < q.s1 - q.s0 + 20 || ahead(v.loop, s, q.s0) < 30)) continue;
        if (v.claims?.some((c) => ahead(v.loop, c.s0, s) < c.len + 20 || ahead(v.loop, s, c.s0) < 30)) continue;   // T-4425
        for (const b of v.blocks?.keys() ?? []) b.holders.delete(v);
        v.blocks?.clear();
        for (const x of v.holds) x.j.holders.delete(v);
        v.holds.clear(); v.uturn = null;
        for (const q of v.passes) q.zone.users.delete(v);
        v.s = s; v.e = p.e; v.n = p.n; v.u = p.u; v.v = p.v; v.speed = 0; v.stuck = 0; v.served = null;
        break;
      }
    }
  }

  /* -------------------------------------------------------------------------------------- */
  /* T-4413 land: boarded, ridden and driven                                                 */
  /* -------------------------------------------------------------------------------------- */
  // Kevin, 2026-12-18: "everything you could board or drive you should be able to do both", "Or
  // just ride if there is a captain also". A streetcar standing at a corner is boarded and ridden
  // (its motorman drives; off at a corner it stops at), and its controller can be taken: along
  // its line, under the hand, the traffic at its crossings waiting for it. A parked automobile or
  // truck is got into and driven on the streets: its wheels on the roadway, never through a
  // building, a person or another vehicle, and what comes up behind it waits. A car or truck
  // going about the streets can be ridden beside its driver when it stands (at a crossing); its
  // driver keeps the wheel. Transit-ride.js does the boarding walk, the seat, the views and the
  // bar (fair-transit-1933.js's shape: `kind: 'fair'`, `stop` where a rider may step down).
  const loose = new Set();      // cars out of their parked layout: driven, or left in the roadway
  let ridingId = null;
  const byId = new Map(vehicles.map((v) => [v.id, v]));
  const shortName = (name) => String(name ?? '').replace(/^(South|East|West|North) /, '').replace(/ \(.*\)$/, '')
    .replace(/ (Street|Avenue|Road|Boulevard|approach)$/, '').replace(/ west of Illinois Central$/, '');
  const cornerName = (j) => [...new Set(j.members.map((m) => shortName(m.piece.name)))].slice(0, 2).join(' & ') || 'the corner';
  const yawOf = (v) => Math.atan2(v.u, -v.v);
  const headingOf = (v) => (Math.atan2(v.u, v.v) * 180 / Math.PI + 360) % 360;
  // Seats in the vehicle's frame: x ahead, y to its left, and the cushion's height over the road.
  const SEATS = { driver: { sedan: [0.05, 0.32, 0.36], coupe: [0.05, 0.32, 0.36], truck: [0.8, 0.34, 0.47], streetcar: [7.0, -0.35, 1.05], bus: [3.2, 0.5, 1.15] },
    rider: { sedan: [0.05, -0.32, 0.36], coupe: [0.05, -0.32, 0.36], truck: [0.8, -0.34, 0.47], streetcar: [-3.3, -0.85, 1.0], bus: [-1.0, -0.72, 1.2] } };
  const toWorld = (v, x, y) => [v.e + x * v.u - y * v.v, v.n + x * v.v + y * v.u];
  const wordOf = (v) => (v.kind === 'streetcar' ? 'streetcar' : KINDS[v.kind].word);
  const nameOf = (v) => (v.kind === 'streetcar' ? `Surface Lines streetcar · ${v.label}` : v.kind === 'bus' ? `Chicago Motor Coach · ${v.label}`
    : `${v.parked ? 'Parked ' : ''}${KINDS[v.kind].word} · ${shortName(v.street) || 'South Side'}`);
  const standingAt = (v) => (v.kind === 'streetcar' || v.kind === 'bus' ? v.wait > 0 && v.speed < 0.3 : v.speed < 0.3);
  /** Who may be boarded from where the visitor stands: a streetcar standing at a corner, a parked
   *  car, a car standing at a crossing. In transit-ride.js's shape (yaw: forward = (sin, -cos)). */
  function rBoardable(e, n, reach) {
    const out = [];
    for (const v of vehicles) {
      const dd = Math.abs(v.e - e) + Math.abs(v.n - n);
      if (dd > reach + 16 || hyp(v.e - e, v.n - n) > reach + v.length / 2) continue;
      if (v.official || v.driven) continue;
      if (!v.parked && !standingAt(v)) continue;
      out.push({ id: v.id, kind: 'fair', word: wordOf(v), name: nameOf(v), e: v.e, n: v.n, y: heightOf(v, v.e, v.n),
        yaw: yawOf(v), length: v.length, width: 2 * v.half, height: v.kind === 'streetcar' ? 3.6 : v.kind === 'bus' ? 4.15 : v.kind === 'truck' ? 2.2 : 1.8, speed: v.speed ?? 0 });
    }
    return out;
  }
  /** The stop a rider steps down at: the corner it stands at, or beside its kerb-side door. */
  function stopOf(v) {
    if (!(v.driven ? Math.abs(v.drive.speed) < 0.05 : v.parked || standingAt(v))) return null;
    const door = v.kind === 'streetcar' ? toWorld(v, v.driven ? 6.4 : -3.3, -(v.half + 1.0)) : v.kind === 'bus' ? toWorld(v, -4.2, -(v.half + 0.9)) : toWorld(v, 0, -(v.half + 0.9));
    const corner = (v.kind === 'streetcar' || v.kind === 'bus') && !v.driven && v.served ? cornerName(v.served.j) : null;
    return standHere(v.id, door[0], door[1], corner ?? 'Here');
  }
  function nextCorner(v) {
    if (!v.stations?.length) return null;
    let best = null, d = Infinity;
    for (const x of v.stations) { const a = ahead(v.loop, v.s, x.s); if (a > 6 && a < d) { d = a; best = x; } }
    return best ? { id: `corner:${best.j.id}`, name: cornerName(best.j) } : null;
  }
  function rSeat(id) {
    const v = byId.get(id);
    if (!v) return null;
    const where = v.driven || v.parked ? 'driver' : 'rider';
    const [x, y, up] = SEATS[where][v.kind];
    const [e, n] = toWorld(v, x, y), g = heightOf(v, v.e, v.n);
    const heading = headingOf(v);
    return { e, n, y: g + up, heading, travel: heading, speed: v.driven ? Math.abs(v.drive.speed) : v.speed ?? 0,
      seated: v.kind !== 'streetcar' || where === 'rider', halfWidth: v.half,
      body: { e: v.e, n: v.n, y: g, length: v.length }, stop: stopOf(v), nextStop: v.kind === 'streetcar' || v.kind === 'bus' ? nextCorner(v) : null };
  }
  /** Kevin, 2026-12-25: the floor of the streetcar or the bus a visitor rides, to walk about (ride-walk.js). */
  function rRoom(id) {
    const v = byId.get(id);
    if (!v || v.driven || v.parked || (v.kind !== 'streetcar' && v.kind !== 'bus')) return null;
    return roomOf({ floor: { plan: v.kind, e: v.e, n: v.n, y: heightOf(v, v.e, v.n) + (v.kind === 'bus' ? 0.85 : 0.9), heading: headingOf(v) } });
  }
  function rPrepare(car) {
    const v = byId.get(car.id);
    if (!v) return null;
    if (!v.parked) v.boarding = true;
    ridingId = v.id; layoutAt.set(Infinity, 0, 0);
    return { ...car, transfer: false };
  }
  function rRelease(id) {
    const v = byId.get(id);
    if (!v) return;
    if (v.driven) rGive(id);
    v.boarding = false;
    if (ridingId === id) { ridingId = null; layoutAt.set(Infinity, 0, 0); }
  }

  // ---- the roadway: every street piece's carriageway, by 20 m cell (a car's wheels stay on it)
  const ROAD_CELL = 20, roadCells = new Map();
  for (const p of pieces) {
    const half = p.width / 2 + 0.2, P = p.line.pts;   // the carriageway band (context batches' width_m), wheels to the kerb
    for (let i = 1; i < P.length; i++) {
      const [ax, ay] = P[i - 1], [bx, by] = P[i];
      for (let x = Math.floor((Math.min(ax, bx) - half) / ROAD_CELL); x <= Math.floor((Math.max(ax, bx) + half) / ROAD_CELL); x++)
        for (let y = Math.floor((Math.min(ay, by) - half) / ROAD_CELL); y <= Math.floor((Math.max(ay, by) + half) / ROAD_CELL); y++) {
          const k = x + ',' + y; if (!roadCells.has(k)) roadCells.set(k, []); roadCells.get(k).push([ax, ay, bx, by, half]);
        }
    }
  }
  const onRoad = (e, n) => (roadCells.get(Math.floor(e / ROAD_CELL) + ',' + Math.floor(n / ROAD_CELL)) ?? [])
    .some(([ax, ay, bx, by, h]) => segDist(e, n, ax, ay, bx, by) < h);
  /** Every corner of a car at (e, n) facing (u, w), with `pad` m round it, on the roadway and in no building. */
  function roadClear(v, e, n, u, w, pad = 0.05) {
    const h = v.length / 2 + pad, b = v.half + pad;
    for (const [x, y] of [[h, b], [h, -b], [-h, b], [-h, -b], [h, 0], [0, b], [0, -b]]) {
      const pe = e + x * u - y * w, pn = n + x * w + y * u;
      if (!onRoad(pe, pn) || net.built(pe, pn)) return false;
    }
    return true;
  }
  /** Room (m) the car at (e, n) facing (u, w) has before it runs into a person or a vehicle, ahead (dir 1) or behind (-1). */
  function roomFor(v, dir) {
    let room = Infinity, why = null;
    const fu = v.u * dir, fv = v.v * dir, h = v.length / 2;
    // as far off as it takes to pull up from the pace it is at (Kevin, 2026-12-25: five times the old top)
    const far = 40 + 1.3 * stopping(v);
    const test = (pe, pn, r, what) => {
      const de = pe - v.e, dn = pn - v.n, z = de * fu + dn * fv;
      if (z <= 0 || z > far) return;
      if (Math.abs(de * fv - dn * fu) > v.half + r + 0.3) return;
      const free = z - h - r - 0.6;
      if (free < room) { room = free; why = what; }
    };
    for (const b of stand) {
      // the visitor riding in it is no one in its way
      const de = b.e - v.e, dn = b.n - v.n;
      if (Math.abs(de * v.u + dn * v.v) < h && Math.abs(de * v.v - dn * v.u) < v.half + 0.2) continue;
      test(b.e, b.n, 0.35, 'someone in the way');
    }
    for (const o of cellsAhead(grid, CELL, v.e, v.n, fu, fv, far)) {
      if (o === v) continue;
      for (const k of [-0.4, 0, 0.4]) test(o.e + k * o.length * o.u, o.n + k * o.length * o.v, o.half, o.kind === 'streetcar' ? 'a streetcar' : 'a car');
    }
    for (const o of cellsAhead(parkedCells, 40, v.e, v.n, fu, fv, far)) {
      if (o === v || o.loose) continue;
      for (const k of [-0.4, 0, 0.4]) test(o.e + k * o.length * o.u, o.n + k * o.length * o.v, o.half, 'a parked car');
    }
    return { room, why };
  }
  const parkedCells = new Map();
  for (const v of vehicles) if (v.parked) { const k = Math.floor(v.e / 40) + ',' + Math.floor(v.n / 40); if (!parkedCells.has(k)) parkedCells.set(k, []); parkedCells.get(k).push(v); }
  /** What stands in the cells of `map` (`size` m) about (e, n) and on along (u, w) for `far` m. */
  function cellsAhead(map, size, e, n, u, w, far) {
    const seen = new Set(), out = [];
    for (let d = 0; ; d = Math.min(d + size, far)) {
      const cx = Math.floor((e + d * u) / size), cy = Math.floor((n + d * w) / size);
      for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) {
        const k = x + ',' + y;
        if (seen.has(k)) continue;
        seen.add(k);
        for (const o of map.get(k) ?? []) out.push(o);
      }
      if (d >= far) return out;
    }
  }
  const paceOf = (v) => (v.kind === 'streetcar' ? PACES.streetcar : v.kind === 'truck' ? PACES.truck : PACES.car);
  /** Metres to a stand from the pace the visitor has it at. */
  const stopping = (v) => { const p = paceOf(v); return brakes(p.brake, p.v0).distance(v.drive?.speed ?? 0); };
  /** A streetcar under the visitor's hand takes the crossings it comes to (the cross traffic waits) or waits for whoever holds one. */
  function crossingRoom(v, room) {
    const need = stopping(v);
    for (const x of v.stations ?? []) {
      const d = ahead(v.loop, v.s, x.s);
      if (d > 45 + 1.4 * need + x.box || v.holds.has(x)) continue;
      const line = d - x.box - v.length / 2;
      if (line < -0.5) continue;
      if (blocked(v, x)) { if (line < room) room = Math.max(0, line); continue; }
      if (line <= 1.25 * need + 3) { v.holds.add(x); x.j.holders.add(v); }
    }
    return room;
  }
  const STEER_MAX = 32 * Math.PI / 180, WHEELBASE = { sedan: 2.63, coupe: 2.63, truck: 3.4 };
  const OFF_KERB = [0.05, -0.05, 0.15, -0.15, 0.4, -0.4];   // the wheel, turned just enough to come off a kerb
  function rControls(id) {
    const v = byId.get(id);
    if (!v || v.official) return null;
    if (v.kind === 'streetcar') return controlWords('streetcar');
    return v.parked ? controlWords('car') : null;   // a moving car's driver keeps his wheel
  }
  function rTake(id) {
    const v = byId.get(id);
    if (!rControls(id)) return false;
    v.drive = { speed: 0, back: 0, steer: 0 };
    v.driven = true; v.boarding = false; v.wait = 0;
    if (v.parked) {
      v.home ??= { e: v.e, n: v.n, u: v.u, v: v.v };
      v.loose = true; loose.add(v);
      layoutAt.set(Infinity, 0, 0);   // out of the parked layout, drawn where it goes
    }
    return true;
  }
  function rGive(id) {
    const v = byId.get(id);
    if (!v?.driven) return;
    v.driven = false;
    if (v.kind === 'streetcar') {
      // the motorman takes it on from here: its next corner, its line
      v.speed = Math.max(0, v.drive.speed); v.served = null; v.wait = 0;
      v.pe = v.e; v.pn = v.n; v.pu = v.u; v.pv = v.v;
    } else if (v.home) {
      // left at a kerb clear of every lane, it stays; left in the roadway, it goes back to its own
      // place at the kerb once nobody is looking (unjam), and meanwhile the traffic waits for it
      if (!inLane(v)) { v.home = null; v.loose = false; loose.delete(v); layoutAt.set(Infinity, 0, 0); }
    }
    v.speed = v.kind === 'streetcar' ? v.speed : 0;
    v.drive = null;
  }
  function inLane(v) {
    const cx = Math.floor(v.e / LANE_CELL), cy = Math.floor(v.n / LANE_CELL), h = v.length / 2;
    const x0 = v.e - h * v.u, y0 = v.n - h * v.v, x1 = v.e + h * v.u, y1 = v.n + h * v.v;
    for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gy = cy - 1; gy <= cy + 1; gy++) for (const [ax, ay, bx, by, w] of laneSegs.get(gx + ',' + gy) ?? []) {
      const g = crosses(ax, ay, bx, by, x0, y0, x1, y1) ? 0 : Math.min(segDist(x0, y0, ax, ay, bx, by), segDist(x1, y1, ax, ay, bx, by), segDist(ax, ay, x0, y0, x1, y1), segDist(bx, by, x0, y0, x1, y1));
      if (g < v.half + w + 0.1) return true;
    }
    return false;
  }
  /** The car's plan at (e, n) facing (u, w), clear by `pad` of every vehicle in `list` (as rows of discs along each). */
  function clearOf(v, e, n, u, w, list, pad = 0.15) {
    for (const o of list) {
      const away = v.length / 2 + o.length / 2 + v.half + o.half;
      if (Math.abs(o.e - e) + Math.abs(o.n - n) > 1.5 * away) continue;
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
        const x = a / 2 * (v.length / 2 - v.half), y = b / 2 * (o.length / 2 - o.half);
        if (hyp(o.e + y * o.u - e - x * u, o.n + y * o.v - n - x * w) < v.half + o.half + pad) return false;
      }
    }
    return true;
  }
  /**
   * Kevin, 2026-12-25 ("is there something wyou can add to help avoid getting stuck like this"): held
   * at a stand by a parked car or a kerb with the throttle open, the car is worked out of it: back a
   * little if it must, out round what holds it and straight again. The legs [{ steer, ds }] of the
   * shortest such way that is clear all along, or null.
   */
  function wayOut(v) {
    const wb = WHEELBASE[v.kind] ?? 2.63, ra = wb / 2, step = 0.4;
    const about = [...cellsAhead(grid, CELL, v.e, v.n, v.u, v.v, 20), ...cellsAhead(parkedCells, 40, v.e, v.n, v.u, v.v, 20)].filter((o) => o !== v);
    const start = sampleOf(v.e - ra * v.u, v.n - ra * v.v, yawOf(v), 0);
    const run = (from, steer, metres) => {
      let s = from;
      for (let k = Math.ceil(Math.abs(metres) / step); k > 0; k--) {
        s = bicycleStep(s, steer, Math.sign(metres) * step, wb);
        const u = s.forwardE, w = s.forwardN, e = s.e + ra * u, n = s.n + ra * w;
        if (!roadClear(v, e, n, u, w) || !clearOf(v, e, n, u, w, about)) return null;
      }
      return s;
    };
    let best = null;
    for (const back of [0, 1.2, 2.4, 4, 6]) for (const bs of back ? [0, 0.4, -0.4] : [0]) {
      const a = back ? run(start, bs, -back) : start;
      if (!a) continue;
      for (const f of [0.3, -0.3, 0.52, -0.52]) for (const m of [3.2, 4.8, 6.4]) {
        const cost = 2 * back + m;
        if (best && cost >= best.cost) continue;
        const b = run(a, f, m), c = b && run(b, -f, m), d = c && run(c, 0, 4);
        if (d) best = { cost, legs: [...(back ? [{ steer: bs, ds: -back }] : []), { steer: f, ds: m }, { steer: -f, ds: m }] };
      }
    }
    return best?.legs ?? null;
  }
  function rDrive(id, ctl, dt) {
    const v = byId.get(id);
    if (!v?.driven) return null;
    const d = v.drive;
    if (!(dt > 0)) return { speed: d.speed, held: null };
    stand = blockers() ?? [];
    const ahead1 = roomFor(v, 1), behind = roomFor(v, -1);
    let held = null;
    if (v.kind === 'streetcar') {
      const room = crossingRoom(v, ahead1.room);
      const ds = speedStep(d, ctl, PACES.streetcar, dt, room, behind.room);
      if (ctl?.throttle > 0.12 && room < 1) held = room < ahead1.room ? 'the crossing' : ahead1.why;
      v.s = ((v.s + ds) % v.loop.length + v.loop.length) % v.loop.length;
      release(v);
      const p = atw(v.loop, v.s), q = atw(v.loop, v.s + 1.5), r = atw(v.loop, v.s - 1.5), L = hyp(q.e - r.e, q.n - r.n);
      v.e = p.e; v.n = p.n; if (L > 0.5) { v.u = (q.e - r.e) / L; v.v = (q.n - r.n) / L; }
      v.speed = Math.abs(d.speed);
    } else {
      const pace = paceOf(v);
      const wb = WHEELBASE[v.kind] ?? 2.63;
      // held at a stand with the throttle open: after a second and a half it is worked out of there
      const open = ctl?.throttle > 0.12;
      if (!open) { d.legs = null; d.stuck = 0; }
      else if (!d.legs) {
        d.stuck = Math.abs(d.speed) < 0.15 && (d.kerb || ahead1.room < 1) && !/someone/.test(ahead1.why ?? '') ? (d.stuck ?? 0) + dt : 0;
        if (d.stuck > 1.5) { d.stuck = 0; d.legs = wayOut(v); }
      }
      if (d.legs) {
        const leg = d.legs[0], go = Math.sign(leg.ds) * Math.min(Math.abs(leg.ds), 1.6 * dt);
        const s = bicycleStep(sampleOf(v.e - wb / 2 * v.u, v.n - wb / 2 * v.v, yawOf(v), 0), leg.steer, go, wb);
        const u = s.forwardE, w = s.forwardN, e = s.e + wb / 2 * u, n = s.n + wb / 2 * w;
        const about = [...cellsAhead(grid, CELL, v.e, v.n, v.u, v.v, 0)].filter((o) => o !== v);
        const people = stand.some((b) => hyp(b.e - e, b.n - n) < v.length / 2 + 0.6 && hyp(b.e - v.e, b.n - v.n) > v.half + 0.2 && Math.sign((b.e - v.e) * v.u + (b.n - v.n) * v.v) === Math.sign(go));
        if (!people && roadClear(v, e, n, u, w) && clearOf(v, e, n, u, w, about, 0.1)) {
          v.e = e; v.n = n; v.u = u; v.v = w; v.yAt = null; d.steer = leg.steer; d.speed = go / dt; leg.ds -= go;
          if (Math.abs(leg.ds) < 1e-6) { d.legs.shift(); if (!d.legs.length) d.legs = null; }
          v.speed = Math.abs(d.speed); v.pe = v.e; v.pn = v.n; v.pu = v.u; v.pv = v.v;
          return { speed: d.speed, held: null };
        }
        d.legs = null; d.speed = 0;
      }
      const ds = speedStep(d, ctl, pace, dt, ahead1.room, behind.room);
      if (ctl?.throttle > 0.12 && ahead1.room < 1) held = ahead1.why;
      if (ctl?.throttle < -0.12 && d.speed <= 0 && behind.room < 1) held = behind.why;
      // the wheel: eased toward its lock, less of it the faster the car goes
      // (past 13 m/s, what turns it no harder than it did there)
      const pull = Math.abs(d.speed);
      const lock = Math.min(STEER_MAX * (1 - 0.6 * Math.min(1, pull / 13)), pull > 13 ? Math.atan(wb * 14.6 / (pull * pull)) : STEER_MAX);
      const want = -Math.max(-1, Math.min(1, ctl?.steer ?? 0)) * lock, rate = 1.6 * dt;
      d.steer += Math.max(-rate, Math.min(rate, want - d.steer));
      // a metre at a time, however fast it goes, so the kerb is met where it is
      d.kerb = false;
      for (let k = 0, steps = Math.ceil(Math.abs(ds)); k < steps; k++) {
        // the rear axle (1.32 m behind the middle) on the bicycle model of team-drive.js
        const ra = wb / 2;
        const rear = sampleOf(v.e - ra * v.u, v.n - ra * v.v, yawOf(v), 0);
        // steered into the kerb, the car runs on along it (straight, else turned off it, as little as
        // clears it, and slowed by the rub of it): never stuck
        let moved = false;
        for (const steer of d.steer ? [d.steer, 0, -d.steer, ...OFF_KERB] : [0, ...OFF_KERB]) {
          const nx = bicycleStep(rear, steer, ds / steps, wb);
          const u = nx.forwardE, w = nx.forwardN, e = nx.e + ra * u, n = nx.n + ra * w;
          if (roadClear(v, e, n, u, w)) { v.e = e; v.n = n; v.u = u; v.v = w; v.yAt = null; moved = true; if (OFF_KERB.includes(steer)) d.speed -= Math.sign(d.speed) * Math.min(Math.abs(d.speed), 6 * dt / steps); break; }
        }
        if (!moved) { d.speed = 0; d.kerb = true; held = 'the kerb'; break; }
      }
      v.speed = Math.abs(d.speed);
    }
    v.pe = v.e; v.pn = v.n; v.pu = v.u; v.pv = v.v;
    return { speed: d.speed, held, over: d.over };
  }
  const ride = { boardable: rBoardable, seat: rSeat, room: rRoom, prepare: rPrepare, release: rRelease, controls: rControls, take: rTake, give: rGive, drive: rDrive,
    hold(id, on) { const v = byId.get(id); if (v && !v.parked && !v.driven) v.boarding = !!on; } };

  const STEP = 0.2;
  let acc = 0;
  const keep = () => { for (const v of movers) { v.pe = v.e; v.pn = v.n; v.pu = v.u; v.pv = v.v; } };
  let started = false;
  return {
    group,
    pickTargets,
    network: net,
    joins,
    lines: lines.map((l) => ({ id: l.spec.id, label: l.spec.label, pts: l.line.pts, length: l.line.length })),
    census: () => ({ streetcars: movers.filter((v) => v.kind === 'streetcar').length, buses: movers.filter((v) => v.kind === 'bus').length, turning: autoLoops.filter((a) => a.route).length, moving: movers.length,
      parked: vehicles.length - movers.length, lines: lines.length, pieces: pieces.length, triangles: furniture.triangles }),
    vehicles,
    /** T-4589: the drivers' figures: `attach(store)` (humans.js's asset store), `ready`, `meshes`. */
    figures,
    /** T-4425: the streetcar blocks (trackBlocks), each { id, loop, s0, len, fouls, holders }. */
    blocks,
    /** T-4413 land: board, ride and drive (a transit-ride.js source). */
    ride,
    /** People and the visitor the vehicles stop for: `() => [{ e, n }]`. */
    setBlockers(fn) { blockers = typeof fn === 'function' ? fn : () => []; },
    /** For team-bodies.js: each moving vehicle as its pose and envelope (x left, z ahead). */
    bodies() {
      // Only the near ones: people further off are cards, and do not step about.
      return [...movers, ...loose].filter((v) => v.lod === 'near').map((v) => ({ id: `city-traffic:${v.id}`, e: v.e, n: v.n, yaw: Math.PI - Math.atan2(v.u, v.v), env: [-v.half, -v.length / 2, v.half, v.length / 2] }));
    },
    update(dt, camera) {
      if (!started) { started = true; for (let i = 0; i < 20; i++) step(0.5); keep(); }
      if (Number.isFinite(dt) && dt > 0 && !reduce()) {
        // A fixed 0.2 s step (five a second); the picture moves smoothly between steps.
        acc += Math.min(dt, 0.5);
        while (acc >= STEP) { keep(); step(STEP); acc -= STEP; }
        unjamClock += dt;
      }
      draw(camera, acc / STEP);
      if (unjamClock > 2) { unjamClock = 0; unjam(camera); }
    },
    dispose() {
      group.traverse((o) => { if (o.isMesh || o.isLineSegments) o.geometry?.dispose(); });
      figures.dispose();
      material.dispose(); glassMaterial.dispose(); furniture.dispose();
    },
  };
}

/* ---------------------------------------------------------------------------------------- */
/* overhead wire, span wires, poles and rails                                                */
/* ---------------------------------------------------------------------------------------- */
function overhead(lines, ground, confidence, tier, joins = []) {
  const wire = [], rails = [], railCol = [], railUv = [], poles = [];
  const c = new THREE.Color();
  const WIRE_H = 5.62, SPAN_H = 6.15, POLE_OFF = 5.45;   // the poles at the kerb edge of the walk
  const seen = [];
  for (const l of lines) {
    // Both tracks' contact wires follow the cars' own paths (outward and back halves of the loop).
    const pts = l.loop.pts;
    for (let i = 1; i < pts.length; i++) {
      const [e0, n0] = pts[i - 1], [e1, n1] = pts[i];
      if (hyp(e1 - e0, n1 - n0) > 8) continue;
      wire.push(e0, ground(e0, n0) + WIRE_H, -n0, e1, ground(e1, n1) + WIRE_H, -n1);
    }
    // Rails, two to a track, and the stone-paved strip they lie in; span wires and poles.
    const line = l.line;
    for (let s = 0; s < line.length; s += 4) {
      const p = at(line, s), q = at(line, Math.min(line.length, s + 4));
      for (const track of [-TRACK, TRACK]) for (const r of [-0.7175, 0.7175, 9]) {
        if (r === 9) {
          // Paving between and beside the rails.
          const w = 1.3, a = track - w, b = track + w;
          const P = (pt, k) => [pt.e + k * pt.v, pt.n - k * pt.u];
          const quad = [P(p, a), P(p, b), P(q, b), P(q, a)];
          const along = [s, s, s + 4, s + 4], across = [a, b, b, a];
          for (const i of [0, 1, 2, 0, 2, 3]) { const [e, n] = quad[i]; rails.push(e, ground(e, n) + 0.058, -n); c.setHex(0x7a7466); railCol.push(c.r, c.g, c.b); railUv.push(along[i], across[i]); }
          continue;
        }
        const k = track + r, w = 0.045;
        const quad = [[p.e + (k - w) * p.v, p.n - (k - w) * p.u], [p.e + (k + w) * p.v, p.n - (k + w) * p.u], [q.e + (k + w) * q.v, q.n - (k + w) * q.u], [q.e + (k - w) * q.v, q.n - (k - w) * q.u]];
        const along = [s, s, s + 4, s + 4], across = [k - w, k + w, k + w, k - w];
        for (const i of [0, 1, 2, 0, 2, 3]) { const [e, n] = quad[i]; rails.push(e, ground(e, n) + 0.068, -n); c.setHex(0x8d8a84); railCol.push(c.r, c.g, c.b); railUv.push(along[i], across[i]); }
      }
      if (s % 36 < 4 && s > 6 && s < line.length - 6) {
        if (seen.some((x) => hyp(x[0] - p.e, x[1] - p.n) < 14)) continue;
        // Never in a crossing: the poles stand along the blocks.
        if (joins.some((j) => hyp(j.e - p.e, j.n - p.n) < 16)) continue;
        seen.push([p.e, p.n]);
        const L = [p.e - POLE_OFF * p.v, p.n + POLE_OFF * p.u], R = [p.e + POLE_OFF * p.v, p.n - POLE_OFF * p.u];
        const hL = ground(...L) + SPAN_H, hR = ground(...R) + SPAN_H;
        wire.push(L[0], hL, -L[1], R[0], hR, -R[1]);
        poles.push(L, R);
      }
    }
  }
  const meshes = [];
  const wg = new THREE.BufferGeometry();
  wg.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
  const wm = new THREE.LineBasicMaterial({ color: 0x24221f });
  const wires = new THREE.LineSegments(wg, wm);
  wires.name = 'context:fair:csl-overhead-wire';
  wires.frustumCulled = false;
  meshes.push(wires);
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.Float32BufferAttribute(rails, 3));
  rg.setAttribute('color', new THREE.Float32BufferAttribute(railCol, 3));
  rg.setAttribute('uv', new THREE.Float32BufferAttribute(railUv, 2)); // metres along and across the track
  rg.setAttribute('_confidence', new THREE.Float32BufferAttribute(new Float32Array(rails.length / 3).fill(1), 1));
  rg.computeVertexNormals();
  // T-4451: granite blocks between and beside the rails, the rail heads bright steel.
  surfaceCodes(rg, new Map([[0x8d8a84, METAL]]), SETTS);
  const rm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.1, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  confidence?.patch(rm);
  applySurface1933(rm, { project: 'uv', codes: true, layer: SETTS, light: tier === 'light', rough: .8, relief: 1 });
  const railMesh = new THREE.Mesh(rg, rm);
  railMesh.name = 'context:fair:csl-rails';
  railMesh.receiveShadow = true;
  // T-4609: rails 9 cm wide and the 2.6 m strip they lie in, drawn for the streets near the eye.
  nearRange(railMesh, tier === 'light' ? 350 : 600, { perAltitude: 6 });
  meshes.push(railMesh);
  const pg = new THREE.CylinderGeometry(0.08, 0.12, 7.3, tier === 'light' ? 6 : 10).translate(0, 3.65, 0);
  pg.setAttribute('_confidence', new THREE.Float32BufferAttribute(new Float32Array(pg.getAttribute('position').count).fill(1), 1));
  const pm = new THREE.MeshStandardMaterial({ color: 0x2c312c, roughness: 0.7, metalness: 0.2 });
  confidence?.patch(pm);
  // T-4609: a pole is 24 cm wide at the foot: only the ones near the eye, in the sun's pass too.
  const field = new ReachField('context:fair:csl-poles:reach');
  const stand = new Float32Array(poles.length * 16), m = new THREE.Matrix4();
  poles.forEach(([e, n], i) => m.makeTranslation(e, ground(e, n), -n).toArray(stand, i * 16));
  const poleMesh = field.add(pg, pm, stand, null, poles.map(() => tier === 'light' ? 380 : 620));
  poleMesh.name = 'context:fair:csl-poles';
  poleMesh.castShadow = true;
  railMesh.add(field);   // it packs the poles before they are drawn
  meshes.push(poleMesh);
  return { meshes, triangles: rails.length / 9 + poles.length * 20,
    dispose() { wg.dispose(); wm.dispose(); rg.dispose(); rm.dispose(); pg.dispose(); pm.dispose(); } };
}
