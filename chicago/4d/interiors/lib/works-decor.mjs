// T-4093. The machinery of the Water Works' engine room and the Galena elevator, and the O'Leary
// barn's ladder to the loft, drawn into their rooms' own batches. Coordinates are works-1871.mjs's.
//
// Engines: Andreas (vol. 2, p. 69) names four in 1871 (two of the old works', Quintard's of 1867
// and a fourth from Pittsburgh) and says nothing of their form; they are drawn as the vertical
// walking-beam pumping engines of the period (a cylinder, the beam on an entablature carried by
// columns, a flywheel, the pump rods going down to the pumps below the floor). Elevator: the legs
// (wooden trunks divided in two), the forty-bushel measures under the garners and the spouts are
// Trollope's (1862); posts, hoppers and their places are reconstructed. L-1871-fire-places-interiors-4093;
// the joints, the fitted flywheels, the forty-bushel measures and the floors held off the walk are
// L-1871-works-equipment-4093b (T-4093 follow-up, 2026-12-24).

const TAU = 2 * Math.PI;
// T-4093 review: the engines' iron a dark painted green, near black (it read pastel at 74, 96, 78,
// and still mint at 38, 52, 42 under the gallery's daylight); bright steel read white at 236, so the
// turned rods are a dull oiled grey (T-4093 follow-up, 2026-12-24: 118 still read white)
const GREEN = [18, 27, 21], BLACK = [22, 22, 24], STEEL = [64, 66, 72], RED = [96, 40, 32];
const STONE = [198, 188, 170], PINE = [255, 255, 255], DARK_PINE = [150, 132, 112], STRAW = [236, 206, 128];
const PAPER = [250, 246, 232], SOOT = [70, 62, 56];
// T-4091: brass is the pale plaster tinted (the batches carry no 'brass' class; those faces were dropped)
const BRASS = [214, 174, 96];

import { finishOfPaint } from './finish.mjs';

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };

/** The wooden classes, and the widest face (m) that is one member rather than boarding. */
const WOODEN = new Set(['grained_wood', 'pine_boards']), MEMBER_M = 0.5;
// T-4895. Keep the assembly worker independent of the furniture kit. As in models.mjs
// board(), centre a narrow member inside one of the thirteen pine boards per two metres.
const BOARD_M = 2 / 13, BOARD_PHASE = 0.556;
/** Start of a timber face in the scan (metres), keyed by its position in the plan. */
export function timberStart([x, y, z], width) {
  const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + 1.37) * 43758.5453;
  const pick = h - Math.floor(h), joint = (Math.floor(pick * 13) + BOARD_PHASE) * BOARD_M;
  return [2 * pick, joint + (width <= BOARD_M - 0.012 ? (BOARD_M - width) / 2 : 0.006)];
}

// A bar's first edge crosses its narrow face. Run the scan's grain (u) down
// the length instead. A broad face of boarding keeps its authored direction.
function timberUV(pts, uv) {
  const u = uv.map(p => p[0]), v = uv.map(p => p[1]);
  const w = Math.max(...u) - Math.min(...u), h = Math.max(...v) - Math.min(...v);
  const turn = w < MEMBER_M && h > w + 1e-6;
  const centre = [0, 1, 2].map(i => pts.reduce((sum, p) => sum + p[i], 0) / pts.length);
  const [a, b] = timberStart(centre, turn ? w : h);
  const across = b - Math.min(...(turn ? u : v));
  return uv.map(([s, t]) => turn ? [a + t, across + s] : [a + s, across + t]);
}

// One strip around a turned piece, measured along each facet, and a single
// plane across each end. Restarting at each triangle pinwheeled the end grain.
function turnedTimber(centre, r, height, n) {
  const step = 2 * r * Math.sin(Math.PI / n), hoop = Math.abs(height) < 0.5 * r;
  const [a, b] = timberStart(centre, hoop ? Math.abs(height) : n * step);
  const side = (i, y) => hoop ? [a + i * step, b + y] : [a + y, b + i * step];
  const rim = t => [a + r * Math.cos(t), b + r * Math.sin(t)];
  return {
    strip: i => [side(i, 0), side(i + 1, 0), side(i + 1, height), side(i, height)],
    cap: (t0, t1) => [[a, b], rim(t0), rim(t1)],
  };
}

/** Shapes drawn into one room's batches. An authored UV layout takes precedence
 * over the painter's metre projection and optional timber grain. */
export function painter(B, room, tags, { timber = false, finish = finishOfPaint } = {}) {
  /** `round` (a unit normal a point) shades the facet as the curve it is a side of. */
  const face = (cls, tint, pts, n = null, round = null, texUV = null, pattern = 0) => {
    const [a, b, c] = pts;
    const u = unit(sub(b, a)), normal = unit(cross(u, sub(c, a))), v = unit(cross(normal, u));
    const response = finish(cls, tint);
    let uv = texUV ?? pts.map((p) => [dot(sub(p, a), u), dot(sub(p, a), v)]);
    if (timber && !texUV && !response && WOODEN.has(cls)) uv = timberUV(pts, uv);
    const nn = n ? (dot(normal, n) < 0 ? normal.map((t) => -t) : normal) : normal;
    // A4 (finish.mjs): painted iron, and the brass drawn as tinted plaster, answer the eye as metal
    B.poly(cls, room.level, pts, uv, nn, tags.trim, tint, pattern, response, round);
  };
  /** An axis-aligned box; `bottom` draws its underside too. */
  const box = (cls, tint, x0, y0, z0, x1, y1, z1, bottom = false) => {
    const P = (x, y, z) => [x, y, z];
    face(cls, tint, [P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)], [0, 1, 0]);
    if (bottom) face(cls, tint, [P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1)], [0, -1, 0]);
    // T-4529: a side starts along its length: an upright wooden member (a stile, a post, a casing)
    // has its grain up it, not across it; a wide face (a bin's boarding) keeps its boards level
    const side = (a, b, c, d, n) => {
      const w = Math.hypot(b[0] - a[0], b[2] - a[2]), up = WOODEN.has(cls) && w < MEMBER_M && Math.abs(d[1] - a[1]) > w;
      face(cls, tint, up ? [a, d, c, b] : [a, b, c, d], n);
    };
    side(P(x0, y0, z0), P(x1, y0, z0), P(x1, y1, z0), P(x0, y1, z0), [0, 0, -1]);
    side(P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1), [0, 0, 1]);
    side(P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0), [-1, 0, 0]);
    side(P(x1, y0, z0), P(x1, y0, z1), P(x1, y1, z1), P(x1, y1, z0), [1, 0, 0]);
  };
  /** An upright timber: a box whose side faces run their grain up the post, not across it. */
  const post = (cls, tint, x0, y0, z0, x1, y1, z1) => {
    const P = (x, y, z) => [x, y, z];
    face(cls, tint, [P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)], [0, 1, 0]);
    face(cls, tint, [P(x0, y0, z0), P(x0, y1, z0), P(x1, y1, z0), P(x1, y0, z0)], [0, 0, -1]);
    face(cls, tint, [P(x0, y0, z1), P(x0, y1, z1), P(x1, y1, z1), P(x1, y0, z1)], [0, 0, 1]);
    face(cls, tint, [P(x0, y0, z0), P(x0, y1, z0), P(x0, y1, z1), P(x0, y0, z1)], [-1, 0, 0]);
    face(cls, tint, [P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), P(x1, y0, z1)], [1, 0, 0]);
  };
  /**
   * A cylinder along x, y or z; `c` is its centre across the axis, a0..a1 along it. Its sides
   * shade round (each corner takes the shaft's own normal there: the 1871 smooth sweep,
   * 2026-12-24); its caps stay flat, so the rim keeps its edge. `flat`: a prism, for a thing that is one (an octagonal font).
   */
  const cyl = (cls, tint, axis, c, r, a0, a1, n = 14, caps = true, flat = false) => {
    const at = (t, a, rr = r) => {
      const p = c[0] + rr * Math.cos(t), q = c[1] + rr * Math.sin(t);
      return axis === 'y' ? [p, a, q] : axis === 'x' ? [a, p, q] : [p, q, a];
    };
    const out = (t) => { const p = Math.cos(t), q = Math.sin(t); return axis === 'y' ? [p, 0, q] : axis === 'x' ? [0, p, q] : [p, q, 0]; };
    const ax = axis === 'y' ? [0, 1, 0] : axis === 'x' ? [1, 0, 0] : [0, 0, 1];
    const wood = timber && WOODEN.has(cls) && !finish(cls, tint)
      ? turnedTimber(at(0, (a0 + a1) / 2, 0), r, a1 - a0, n) : null;
    for (let i = 0; i < n; i++) {
      const t0 = TAU * i / n, t1 = TAU * (i + 1) / n, tm = (t0 + t1) / 2;
      const mid = at(tm, (a0 + a1) / 2), axisPt = axis === 'y' ? [c[0], (a0 + a1) / 2, c[1]] : axis === 'x' ? [(a0 + a1) / 2, c[0], c[1]] : [c[0], c[1], (a0 + a1) / 2];
      face(cls, tint, [at(t0, a0), at(t1, a0), at(t1, a1), at(t0, a1)], sub(mid, axisPt), flat ? null : [out(t0), out(t1), out(t1), out(t0)], wood?.strip(i));
      if (caps) {
        const e0 = axis === 'y' ? [c[0], a1, c[1]] : axis === 'x' ? [a1, c[0], c[1]] : [c[0], c[1], a1];
        const e1 = axis === 'y' ? [c[0], a0, c[1]] : axis === 'x' ? [a0, c[0], c[1]] : [c[0], c[1], a0];
        face(cls, tint, [e0, at(t0, a1), at(t1, a1)], ax, null, wood?.cap(t0, t1));
        face(cls, tint, [e1, at(t1, a0), at(t0, a0)], ax.map((v) => -v), null, wood?.cap(t1, t0));
      }
    }
  };
  /** A bar of square section w from p to q (any direction). */
  const bar = (cls, tint, p, q, w) => {
    const d = unit(sub(q, p)), up = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const s = unit(cross(d, up)).map((v) => v * w / 2), t = unit(cross(s, d)).map((v) => v * w / 2);
    const corner = (o, a, b) => [o[0] + a * s[0] + b * t[0], o[1] + a * s[1] + b * t[1], o[2] + a * s[2] + b * t[2]];
    for (const [a0, b0, a1, b1] of [[1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1], [-1, 1, 1, 1]]) {
      const n = [(a0 + a1) / 2 * s[0] + (b0 + b1) / 2 * t[0], (a0 + a1) / 2 * s[1] + (b0 + b1) / 2 * t[1], (a0 + a1) / 2 * s[2] + (b0 + b1) / 2 * t[2]];
      face(cls, tint, [corner(p, a0, b0), corner(p, a1, b1), corner(q, a1, b1), corner(q, a0, b0)], n);
    }
  };
  /**
   * A bar of square section w bent along the points `pts` (a vault's rib, a lamp's ring): one
   * section at each point, shared by the lengths that meet there, so it neither gaps nor shades in
   * straight lengths. `closed` joins its end to its start. Eight triangles a length, as `bar`.
   */
  const bend = (cls, tint, pts, w, closed = false) => {
    const n = pts.length, at = (k) => pts[closed ? (k + n) % n : Math.max(0, Math.min(n - 1, k))];
    const ends = pts.map((p, k) => {
      const d = unit(sub(at(k + 1), at(k - 1))), s = unit(cross(d, Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0])), t = cross(s, d);
      return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b], i) => ({ p: p.map((v, c) => v + (a * s[c] + b * t[c]) * w / 2), n: [s, t.map((v) => -v), s.map((v) => -v), t][i] }));
    });
    for (let k = 0; k + (closed ? 0 : 1) < n; k++) for (let i = 0; i < 4; i++) {
      const A = ends[k], Z = ends[(k + 1) % n], j = (i + 1) % 4;
      face(cls, tint, [A[i].p, A[j].p, Z[j].p, Z[i].p], A[i].n, [A[i].n, A[i].n, Z[i].n, Z[i].n]);
    }
  };
  /**
   * A small turned thing (a door knob): `prof` is [radius, distance out] pairs, `place(u, v, o)`
   * puts u across, v up and o out in the room.
   */
  const knob = (cls, tint, place, prof, n = 8) => {
    const o = place(0, 0, 0), dir = (u, v, w) => unit(sub(place(u, v, w), o));
    for (let k = 1; k < prof.length; k++) {
      const [r0, o0] = prof[k - 1], [r1, o1] = prof[k], N = (t) => dir((o1 - o0) * Math.cos(t), (o1 - o0) * Math.sin(t), r0 - r1);
      for (let i = 0; i < n; i++) {
        const a = TAU * i / n, b = TAU * (i + 1) / n, P = (t, r, d) => place(r * Math.cos(t), r * Math.sin(t), d);
        const tip = r1 < 1e-6, m = N((a + b) / 2);
        face(cls, tint, [P(a, r0, o0), P(b, r0, o0), P(b, r1, o1), P(a, r1, o1)].slice(0, tip ? 3 : 4), m, tip ? [N(a), N(b), m] : [N(a), N(b), N(b), N(a)]);
      }
    }
  };
  /** A downward hopper: a square top of half-width a at y1 narrowing to half-width b at y0. */
  const hopper = (cls, tint, x, z, a, b, y0, y1) => {
    const T = [[x - a, y1, z - a], [x + a, y1, z - a], [x + a, y1, z + a], [x - a, y1, z + a]];
    const Bt = [[x - b, y0, z - b], [x + b, y0, z - b], [x + b, y0, z + b], [x - b, y0, z + b]];
    const outs = [[0, -1, -1], [1, -1, 0], [0, -1, 1], [-1, -1, 0]];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; face(cls, tint, [T[i], T[j], Bt[j], Bt[i]], outs[i]); }
  };
  return { face, box, post, cyl, bar, bend, knob, hopper };
}

/**
 * An engine's measures in the engine room (T-4093 follow-up): the flywheel and the beam held inside
 * the room's back wall (the Pittsburgh engine's wheel stood 1.5 m into the back aisle), and the floor
 * it takes, bed, rail, wheel and pedestal, which the plan holds off the walk (works-1871.mjs).
 */
export function engineMeasures(e, polygon) {
  const s = e.scale, zBack = Math.max(...polygon.map((p) => p[1]));
  const Rf = 1.7 * s;
  const half = Math.min(3.9 * s, zBack - e.z - 0.5 - Rf + 0.6 * s);
  const fz = e.z + half - 0.6 * s, fx = e.x + 1.55 * s, rx = 1.9 * s + 0.05;
  return { s, half, Rf, fz, fx, rx, x0: e.x - rx - 0.1, x1: fx + 0.8, z0: e.z - half - 0.55, z1: Math.max(e.z + half + 0.55, fz + Rf + 0.1) };
}

export function drawWorksDecor(B, plan, room, tags) {
  const y = plan.levels[room.level].floor_m;
  const timber = () => painter(B, room, tags, { timber: true });
  if (room.kind === 'engine_room' && room.id === 'engine_room' && plan.engines) {
    const D = timber();
    for (const e of plan.engines) beamEngine(D, e, y, engineMeasures(e, room.polygon));
    galleryRail(D, plan, room, y);
  } else if (room.kind === 'elevator_floor' && plan.legs) workingFloor(timber(), plan, room, y);
  else if (room.kind === 'scale_floor' && plan.legs) scaleFloor(timber(), plan, room, y);
  else if (room.kind === 'garner_floor' && plan.legs) garnerFloor(timber(), plan, room, y);
  else if (room.kind === 'stable_floor' && plan.loft) barnLoft(timber(), plan, room, y);
}

/** A walking-beam pumping engine, its beam along z, at e.x, e.z, `scale` of the Quintard engine. */
function beamEngine(D, e, y, M) {
  const { s, half, Rf, fz, fx } = M, x = e.x, z = e.z;
  const H = y + 5.9 * s;                     // the beam's centre, about the gallery's rail
  // a bolt or nut head: a small square boss standing on a face (T-4093 follow-up: iron joints read as built)
  const nut = (px, py, pz, r = 0.045, h = 0.05) => D.box('cast_iron', BLACK, px - r, py, pz - r, px + r, py + h, pz + r);
  // the bedplate and its stone foundation, the foundation bolts' nuts along both edges of the plate
  D.box('lime_plaster', STONE, x - 1.9 * s, y, z - half - 0.5, x + 1.9 * s, y + 0.38, z + half + 0.5);
  D.box('cast_iron', BLACK, x - 1.5 * s, y + 0.38, z - half - 0.2, x + 1.5 * s, y + 0.52, z + half + 0.2);
  D.box('cast_iron', BLACK, x - 1.56 * s, y + 0.38, z - half - 0.26, x + 1.56 * s, y + 0.42, z + half + 0.26);   // the plate's flange
  const nb = Math.max(3, Math.round((2 * half + 0.4) / 0.8));
  for (let k = 0; k <= nb; k++) {
    const zz = z - half - 0.1 + (2 * half + 0.2) * k / nb;
    for (const sx of [-1, 1]) nut(x + sx * (1.5 * s - 0.1), y + 0.52, zz);
  }
  // the steam cylinder at the back end, lagged in wood and banded in brass, its cast flanges top and
  // foot and the valve chest on its side (after the type: no drawing of these engines is known)
  const cz = z - half + 0.9 * s, R = 0.82 * s, top = y + 0.52 + 3.0 * s;
  D.cyl('grained_wood', null, 'y', [x, cz], R, y + 0.52, top, 28, false);
  for (const b of [0.25, 0.5, 0.75]) { const yb = y + 0.52 + 3.0 * s * b; D.cyl('lime_plaster', BRASS, 'y', [x, cz], R + 0.02, yb - 0.04, yb + 0.04, 28, false); }
  D.cyl('cast_iron', GREEN, 'y', [x, cz], R + 0.12, y + 0.52, y + 0.68, 28, true);
  D.cyl('cast_iron', GREEN, 'y', [x, cz], R + 0.12, top - 0.05, top + 0.22, 28, true);
  for (let k = 0; k < 12; k++) {
    const t = TAU * k / 12, bx = x + (R + 0.07) * Math.cos(t), bz = cz + (R + 0.07) * Math.sin(t);
    nut(bx, top + 0.22, bz, 0.035, 0.04); nut(bx, y + 0.68, bz, 0.035, 0.04);
  }
  D.box('cast_iron', GREEN, x + R - 0.05, y + 0.52 + 1.1 * s, cz - 0.24 * s, x + R + 0.26 * s, y + 0.52 + 2.0 * s, cz + 0.24 * s);
  D.box('cast_iron', GREEN, x + R + 0.26 * s, y + 0.52 + 1.05 * s, cz - 0.28 * s, x + R + 0.3 * s, y + 0.52 + 2.05 * s, cz + 0.28 * s);   // its bolted cover
  D.cyl('cast_iron', STEEL, 'y', [x, cz], 0.12 * s, top + 0.22, H - 0.5 * s, 8, false);   // the piston rod
  D.box('cast_iron', STEEL, x - 0.22 * s, H - 0.62 * s, cz - 0.14 * s, x + 0.22 * s, H - 0.38 * s, cz + 0.14 * s);   // its crosshead
  // the entablature on four columns, each on a square base plate bolted to the bed, a neck ring
  // under its capital, the capital bolted up into the entablature
  for (const dx of [-1.15, 1.15]) for (const dz of [-0.95, 0.95]) {
    const px = x + dx * s, pz = z + dz * s, a = 0.34 * s;
    D.box('cast_iron', GREEN, px - a, y + 0.52, pz - a, px + a, y + 0.6, pz + a);
    for (const [ox, oz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) nut(px + ox * (a - 0.07), y + 0.6, pz + oz * (a - 0.07), 0.035, 0.04);
    D.cyl('cast_iron', GREEN, 'y', [px, pz], 0.26 * s, y + 0.6, y + 0.9, 10, true);
    D.cyl('cast_iron', GREEN, 'y', [px, pz], 0.19 * s, y + 0.9, y + 0.98, 10, true);
    D.cyl('cast_iron', GREEN, 'y', [px, pz], 0.15 * s, y + 0.98, H - 1.1 * s, 10, false);
    D.cyl('cast_iron', GREEN, 'y', [px, pz], 0.19 * s, H - 1.2 * s, H - 1.12 * s, 10, true);
    D.cyl('lime_plaster', BRASS, 'y', [px, pz], 0.2 * s, H - 1.12 * s, H - 0.95 * s, 10, true);
  }
  D.box('cast_iron', GREEN, x - 1.45 * s, H - 0.95 * s, z - 1.25 * s, x + 1.45 * s, H - 0.62 * s, z + 1.25 * s, true);
  D.box('cast_iron', GREEN, x - 1.5 * s, H - 0.99 * s, z - 1.3 * s, x + 1.5 * s, H - 0.93 * s, z + 1.3 * s, true);   // its cornice
  // the beam's main bearings: two plummer blocks on the entablature, their caps held by two bolts
  for (const bx of [-0.62, 0.62]) {
    const px = x + bx * s;
    D.box('cast_iron', BLACK, px - 0.16 * s, H - 0.62 * s, z - 0.32 * s, px + 0.16 * s, H - 0.12 * s, z + 0.32 * s);
    for (const oz of [-0.24, 0.24]) nut(px, H - 0.12 * s, z + oz * s, 0.04, 0.06);
  }
  D.cyl('cast_iron', STEEL, 'x', [H, z], 0.17 * s, x - 1.0 * s, x + 1.0 * s, 10, true);
  // the beam: two lozenge plates with a flange round them, rocked level, a boss at its centre on
  // the gudgeon and the pins at its ends and at the pump rods
  const depth = 1.15 * s, tip = 0.3 * s;
  for (const side of [-1, 1]) {
    const px = x + side * 0.24 * s;
    const pts = [[z - half, H - tip / 2], [z - half * 0.35, H - depth / 2], [z + half * 0.35, H - depth / 2], [z + half, H - tip / 2], [z + half, H + tip / 2], [z + half * 0.35, H + depth / 2], [z - half * 0.35, H + depth / 2], [z - half, H + tip / 2]];
    D.face('cast_iron', GREEN, pts.map(([zz, yy]) => [px, yy, zz]), [side, 0, 0]);
    D.face('cast_iron', GREEN, pts.map(([zz, yy]) => [px - side * 0.05, yy, zz]).reverse(), [-side, 0, 0]);
    for (let i = 0; i < pts.length; i++) {
      const [za, ya] = pts[i], [zb, yb] = pts[(i + 1) % pts.length];
      const n = [0, zb - za, -(yb - ya)];
      D.face('cast_iron', RED, [[px - side * 0.05, ya, za], [px + side * 0.04, ya, za], [px + side * 0.04, yb, zb], [px - side * 0.05, yb, zb]], n);
    }
  }
  D.cyl('cast_iron', GREEN, 'x', [H, z], 0.34 * s, x - 0.34 * s, x + 0.34 * s, 12, true);
  for (const pz of [z - half + 0.15, z - 1.7 * s, z + 1.7 * s, z + half - 0.15]) D.cyl('cast_iron', STEEL, 'x', [H, pz], 0.09 * s, x - 0.36 * s, x + 0.36 * s, 8, true);
  // the pump rods, down through the floor to the pumps in the space below it, each through a
  // stuffing box on a bolted cover
  for (const dz of [-1.7, 1.7]) {
    const pz = z + dz * s;
    D.cyl('cast_iron', STEEL, 'y', [x, pz], 0.09 * s, y + 0.52, H - 0.1 * s, 8, false);
    D.box('cast_iron', BLACK, x - 0.4 * s, y + 0.52, pz - 0.4 * s, x + 0.4 * s, y + 0.82, pz + 0.4 * s);
    D.cyl('cast_iron', GREEN, 'y', [x, pz], 0.2 * s, y + 0.82, y + 1.1, 10, true);
    for (const [ox, oz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) nut(x + ox * 0.3 * s, y + 0.82, pz + oz * 0.3 * s, 0.035, 0.05);
  }
  // the flywheel beside the front end, the connecting rod from the beam's end to its crank
  const fy = y + 0.52 + Rf + 0.25;
  const N = 40;   // a rim metres across: 28 sides stood a centimetre off its circle
  for (let i = 0; i < N; i++) {
    const t0 = TAU * i / N, t1 = TAU * (i + 1) / N, tm = (t0 + t1) / 2;
    const P = (t, r, dx) => [fx + dx, fy + r * Math.sin(t), fz + r * Math.cos(t)];
    const out = [0, Math.sin(tm), Math.cos(tm)], turn = (q) => [t0, t1, t1, t0].map((t) => [0, q * Math.sin(t), q * Math.cos(t)]);
    D.face('cast_iron', BLACK, [P(t0, Rf, -0.16), P(t1, Rf, -0.16), P(t1, Rf, 0.16), P(t0, Rf, 0.16)], out, turn(1));
    D.face('cast_iron', BLACK, [P(t0, Rf - 0.28 * s, -0.16), P(t1, Rf - 0.28 * s, -0.16), P(t1, Rf - 0.28 * s, 0.16), P(t0, Rf - 0.28 * s, 0.16)], out.map((v) => -v), turn(-1));
    for (const dx of [-0.16, 0.16]) D.face('cast_iron', GREEN, [P(t0, Rf - 0.28 * s, dx), P(t1, Rf - 0.28 * s, dx), P(t1, Rf, dx), P(t0, Rf, dx)], [Math.sign(dx), 0, 0]);
  }
  for (let k = 0; k < 8; k++) {
    const t = TAU * k / 8;
    D.bar('cast_iron', GREEN, [fx, fy + 0.3 * Math.sin(t), fz + 0.3 * Math.cos(t)], [fx, fy + (Rf - 0.25 * s) * Math.sin(t), fz + (Rf - 0.25 * s) * Math.cos(t)], 0.13 * s);
  }
  D.cyl('cast_iron', GREEN, 'x', [fy, fz], 0.38 * s, fx - 0.22, fx + 0.22, 12, true);
  D.cyl('cast_iron', STEEL, 'x', [fy, fz], 0.14 * s, x - 0.4 * s, fx + 0.3, 10, true);
  // the shaft's pedestal bearings, each on a foot bolted down, and the crank
  for (const bx of [x - 0.2 * s, fx + 0.5]) {
    D.box('cast_iron', GREEN, bx - 0.36, y + 0.52, fz - 0.45, bx + 0.36, y + 0.6, fz + 0.45);
    for (const oz of [-0.35, 0.35]) nut(bx, y + 0.6, fz + oz, 0.04, 0.05);
    D.box('cast_iron', GREEN, bx - 0.25, y + 0.6, fz - 0.3, bx + 0.25, fy - 0.1, fz + 0.3);
    D.box('cast_iron', BLACK, bx - 0.27, fy - 0.1, fz - 0.32, bx + 0.27, fy + 0.18, fz + 0.32);
  }
  const crank = [x, fy + 0.9 * s, fz];
  D.bar('cast_iron', STEEL, [x, fy, fz], crank, 0.22 * s);
  D.bar('cast_iron', STEEL, crank, [x, H, z + half - 0.15], 0.2 * s);
  D.box('cast_iron', BLACK, x - 0.17 * s, crank[1] - 0.17 * s, fz - 0.17 * s, x + 0.17 * s, crank[1] + 0.17 * s, fz + 0.17 * s);   // the rod's strap end
  // a railing round the engine's bed
  const rx = M.rx, r0 = z - half - 0.45, r1 = z + half + 0.45, ry = y + 0.38 + 0.95;
  for (const [p, q] of [[[x - rx, ry, r0], [x + rx, ry, r0]], [[x - rx, ry, r1], [x + rx, ry, r1]], [[x - rx, ry, r0], [x - rx, ry, r1]]]) D.bar('lime_plaster', BRASS, p, q, 0.05);
  for (let k = 0; k <= 6; k++) {
    const zz = r0 + (r1 - r0) * k / 6;
    D.bar('cast_iron', BLACK, [x - rx, y + 0.38, zz], [x - rx, ry, zz], 0.04);
  }
}

const insidePoly = ([x, z], poly) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
};

/**
 * The gallery's edge over the engine room: its floor carried out past the arcade wall on cast-iron
 * consoles, the nosing showing the floor's thickness, and an open iron railing on it (T-4093 review:
 * it stood as a solid parapet; the follow-up: the brackets hung under the fascia as loose stubs).
 */
function galleryRail(D, plan, room, y) {
  const top = plan.levels[1].floor_m;
  const OUT = 0.3, T = 0.26;   // the nosing's reach past the wall and the floor's depth (joists and boards)
  for (const p of plan.portals ?? []) {
    if (p.kind !== 'void' || !p.rooms.includes(room.id)) continue;
    const [[x0, z0], [x1, z1]] = p.edge, len = Math.hypot(x1 - x0, z1 - z0);
    const ux = (x1 - x0) / len, uz = (z1 - z0) / len;
    let nx = -uz, nz = ux;   // out from the wall into the engine room
    if (!insidePoly([(x0 + x1) / 2 + nx * 0.4, (z0 + z1) / 2 + nz * 0.4], room.polygon)) { nx = -nx; nz = -nz; }
    const at = (t, o) => [x0 + (x1 - x0) * t + nx * o, z0 + (z1 - z0) * t + nz * o];
    const f = top + p.sill_m;
    // the nosing: the boards' edge over a moulded iron fascia, its underside to the wall
    const [a0, b0] = at(0, 0), [a1, b1] = at(1, 0), [c0, d0] = at(0, OUT), [c1, d1] = at(1, OUT);
    D.face('pine_boards', DARK_PINE, [[a0, f + 0.005, b0], [a1, f + 0.005, b1], [c1, f + 0.005, d1], [c0, f + 0.005, d0]], [0, 1, 0]);
    D.face('cast_iron', GREEN, [[a0, f - T, b0], [a1, f - T, b1], [c1, f - T, d1], [c0, f - T, d0]], [0, -1, 0]);
    D.face('cast_iron', GREEN, [[c0, f - T, d0], [c1, f - T, d1], [c1, f + 0.005, d1], [c0, f + 0.005, d0]], [nx, 0, nz]);
    const ry = f + 1.0, P = (t, yy, o = OUT - 0.08) => { const [px, pz] = at(t, o); return [px, yy, pz]; };
    D.bar('cast_iron', GREEN, P(0, f - T + 0.04, OUT + 0.02), P(1, f - T + 0.04, OUT + 0.02), 0.07);   // the fascia's bead
    // an open iron railing on the nosing: a wooden handrail a metre up on a flat iron top rail, a
    // bottom rail, square balusters at a hand's span, a standard every few metres on a bolted shoe
    D.bar('grained_wood', null, P(0, ry + 0.04), P(1, ry + 0.04), 0.075);
    D.bar('cast_iron', BLACK, P(0, ry - 0.01), P(1, ry - 0.01), 0.05);
    D.bar('cast_iron', BLACK, P(0, f + 0.1), P(1, f + 0.1), 0.05);
    const m = Math.max(1, Math.round(len / 0.16));
    for (let k = 1; k < m; k++) D.bar('cast_iron', BLACK, P(k / m, f + 0.1), P(k / m, ry - 0.01), 0.022);
    const n = Math.max(1, Math.round(len / 2.2));
    for (let k = 0; k <= n; k++) {
      const t = k / n, [sx, sz] = at(t, OUT - 0.08);
      D.bar('cast_iron', GREEN, [sx, f, sz], [sx, ry + 0.02, sz], 0.07);
      D.box('cast_iron', GREEN, sx - 0.08, f, sz - 0.08, sx + 0.08, f + 0.05, sz + 0.08);
      // the console under it: a web from the wall out to the nosing, a flange round its edges, and a
      // plate bolted to the wall at its foot
      const W = 0.035, wall = at(t, 0), tip = at(t, OUT - 0.02), foot = f - T - 0.62;
      for (const side of [-1, 1]) {
        const o = [ux * side * W, uz * side * W];
        const pts = [[wall[0] + o[0], f - T, wall[1] + o[1]], [tip[0] + o[0], f - T, tip[1] + o[1]], [wall[0] + o[0], foot, wall[1] + o[1]]];
        D.face('cast_iron', GREEN, side > 0 ? pts : pts.slice().reverse(), [ux * side, 0, uz * side]);
      }
      D.bar('cast_iron', GREEN, [tip[0], f - T - 0.02, tip[1]], [wall[0] + nx * 0.03, foot, wall[1] + nz * 0.03], 0.06);
      const [px, pz] = at(t, 0.012);
      const hx = Math.abs(ux) * 0.11 + Math.abs(nx) * 0.012, hz = Math.abs(uz) * 0.11 + Math.abs(nz) * 0.012;
      D.box('cast_iron', BLACK, px - hx, foot - 0.06, pz - hz, px + hx, f - T, pz + hz);
      for (const yy of [foot + 0.02, f - T - 0.12]) for (const side of [-1, 1]) {
        const bx = px + ux * side * 0.075 + nx * 0.02, bz = pz + uz * side * 0.075 + nz * 0.02;
        D.box('cast_iron', BLACK, bx - 0.025, yy, bz - 0.025, bx + 0.025, yy + 0.05, bz + 0.025);
      }
    }
  }
}

/** The posts under the bins on the working floor, a bay of 12 feet each way, clear of the stair's foot. */
export function binPosts(room, stairs) {
  const xs = room.polygon.map((p) => p[0]), zs = room.polygon.map((p) => p[1]);
  const [X0, F, X1, Bk] = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
  const near = (stairs ?? []).filter((s) => s.from.room === room.id).map((s) => {
    const sx = s.polygon.map((p) => p[0]), sz = s.polygon.map((p) => p[1]);
    return [Math.min(...sx) - 0.8, Math.min(...sz) - 0.8, Math.max(...sx) + 0.8, Math.max(...sz) + 0.8];
  });
  const clear = (x, z) => !near.some(([a, b, c, d]) => x > a && x < c && z > b && z < d);
  const BAY = 3.66, cols = [], rows = [];
  for (let x = X0 + BAY; x < X1 - 0.5; x += BAY) cols.push(x);
  for (let z = F + 4.6; z < Bk - 2.2; z += BAY) rows.push(z);
  const posts = [];
  for (const x of cols) for (const z of rows) if (clear(x, z)) posts.push([x, z]);
  return { X0, F, X1, Bk, BAY, cols, rows, clear, posts };
}

/** The working floor: posts under the bins, the bins' hoppers, the legs' boots and the spouts. */
function workingFloor(D, plan, room, y) {
  const { F, Bk, BAY, cols, rows, clear, posts } = binPosts(room, plan.stairs);
  const H = y + room.ceiling.height_m;
  // a post of 13 inches square on an iron shoe, its bolster under the bin's girder, two bolts
  // through post and bolster, an iron strap down each side (T-4093 follow-up: grain up the post)
  for (const [x, z] of posts) {
    D.post('pine_boards', DARK_PINE, x - 0.16, y, z - 0.16, x + 0.16, H - 0.32, z + 0.16);
    D.box('cast_iron', BLACK, x - 0.2, y, z - 0.2, x + 0.2, y + 0.06, z + 0.2);
    D.box('pine_boards', DARK_PINE, x - 0.2, H - 0.32, z - 0.55, x + 0.2, H, z + 0.55, true);
    for (const sz of [-1, 1]) D.box('cast_iron', BLACK, x - 0.17, H - 0.75, z + sz * 0.165 - 0.005, x + 0.17, H - 0.05, z + sz * 0.165 + 0.005);
    for (const by of [H - 0.62, H - 0.2]) for (const sz of [-1, 1]) D.box('cast_iron', BLACK, x - 0.03, by, z + sz * 0.17, x + 0.03, by + 0.06, z + sz * 0.2);
  }
  // each bin's hopper bottom and its spout's slide between the posts
  for (let i = 0; i + 1 < cols.length; i++) for (let j = 0; j + 1 < rows.length; j++) {
    const cx = (cols[i] + cols[i + 1]) / 2, cz = (rows[j] + rows[j + 1]) / 2;
    if (!clear(cx, cz)) continue;
    D.hopper('pine_boards', PINE, cx, cz, BAY / 2 - 0.2, 0.28, H - 1.0, H);
    D.box('pine_boards', DARK_PINE, cx - 0.16, H - 1.45, cz - 0.16, cx + 0.16, H - 1.0, cz + 0.16, true);
    D.box('cast_iron', BLACK, cx - 0.22, H - 1.2, cz - 0.2, cx + 0.22, H - 1.12, cz + 0.2, true);
  }
  // the legs: the boot, the trunk divided in two, the receiving sink by the car door
  for (const L of plan.legs) {
    D.box('pine_boards', DARK_PINE, L.x - 0.75, y, L.z - 0.55, L.x + 0.75, y + 1.15, L.z + 0.55);
    for (const side of [-1, 1]) D.post('pine_boards', PINE, L.x + side * 0.03 + (side < 0 ? -0.44 : 0), y + 1.15, L.z - 0.26, L.x + side * 0.03 + (side < 0 ? 0 : 0.44), H, L.z + 0.26);
    // the trunk's corner irons and the boot's bolted door, where the buckets were got at
    for (let k = 1; k <= 2; k++) { const by = y + 1.15 + (H - y - 1.15) * k / 3; D.box('cast_iron', BLACK, L.x - 0.49, by, L.z - 0.28, L.x + 0.49, by + 0.06, L.z + 0.28); }
    D.box('pine_boards', PINE, L.x - 0.35, y + 0.3, L.z + 0.55, L.x + 0.35, y + 0.95, L.z + 0.58);
    for (const bx of [-0.3, 0.3]) for (const by of [0.36, 0.86]) D.box('cast_iron', BLACK, L.x + bx - 0.025, y + by, L.z + 0.58, L.x + bx + 0.025, y + by + 0.05, L.z + 0.61);
    D.box('cast_iron', SOOT, L.x - 1.0, y + 0.004, F + 0.35, L.x + 1.0, y + 0.012, L.z - 0.7);
    for (let k = 0; k <= 8; k++) { const gx = L.x - 1.0 + 2.0 * k / 8; D.box('cast_iron', BLACK, gx - 0.025, y + 0.012, F + 0.35, gx + 0.025, y + 0.03, L.z - 0.7); }
    D.hopper('pine_boards', DARK_PINE, L.x, L.z - 0.2, 0.55, 0.2, y + 0.6, y + 1.15);
  }
  // the shipping spouts slanting out of the river doors
  for (const x of plan.river_doors ?? []) D.bar('pine_boards', DARK_PINE, [x, H - 0.25, Bk - 3.0], [x, y + 1.3, Bk + 0.1], 0.34);
}

/** Where a scale floor's measure stands under its leg's garner, and the floor it and its beam take. */
export function measureAt(L) {
  const sz = L.z + 2.3;
  return { sz, x0: L.x - 1.42, x1: L.x + 1.2, z0: L.z - 0.45, z1: sz + 1.25 };   // the porter stands clear of it at the beam
}

/**
 * Trollope's measures: under each leg's garner a hopper scale holding forty bushels (T-4093 follow-up:
 * the measure was drawn at three times that, 4.5 cubic metres; forty bushels are 1.41), hung in a
 * frame of ten-inch posts on sills, iron-strapped and bolted at its joints, its beam on an iron
 * pillar before the porter's eye with the figures marked on a board behind it.
 */
function scaleFloor(D, plan, room, y) {
  const H = y + room.ceiling.height_m;
  const nut = (px, py, pz, r = 0.03, h = 0.04) => D.box('cast_iron', BLACK, px - r, py, pz - r, px + r, py + h, pz + r);
  for (const L of plan.legs.filter((l) => l.head)) {
    // the leg passes up through the floor
    for (const side of [-1, 1]) D.post('pine_boards', PINE, L.x + (side < 0 ? -0.47 : 0.03), y, L.z - 0.26, L.x + (side < 0 ? -0.03 : 0.47), H, L.z + 0.26);
    const { sz } = measureAt(L);
    // the garner's hopper and its slide over the measure
    D.box('pine_boards', DARK_PINE, L.x - 1.0, H - 0.5, sz - 1.0, L.x + 1.0, H, sz + 1.0, true);
    D.hopper('pine_boards', PINE, L.x, sz, 0.95, 0.2, H - 1.2, H - 0.5);
    D.box('cast_iron', BLACK, L.x - 0.26, H - 1.3, sz - 0.24, L.x + 0.26, H - 1.2, sz + 0.24, true);
    // the frame: sills on the floor, four posts, girts at the top, knee braces, all bolted through
    const A = 0.95, top = y + 2.3;
    for (const dz of [-A, A]) D.box('pine_boards', DARK_PINE, L.x - A - 0.15, y, sz + dz - 0.15, L.x + A + 0.15, y + 0.25, sz + dz + 0.15);
    for (const dx of [-A, A]) for (const dz of [-A, A]) {
      const px = L.x + dx, pz = sz + dz;
      D.post('pine_boards', DARK_PINE, px - 0.125, y + 0.25, pz - 0.125, px + 0.125, top, pz + 0.125);
      // an iron strap over the post's foot onto the sill, and one over its head onto the girt
      for (const [y0, y1] of [[y + 0.05, y + 0.6], [top - 0.5, top + 0.02]]) {
        D.box('cast_iron', BLACK, px - 0.135, y0, pz - 0.05, px + 0.135, y1, pz + 0.05);
        nut(px - 0.14, (y0 + y1) / 2, pz, 0.025, 0.05); nut(px + 0.14 - 0.0, (y0 + y1) / 2, pz, 0.025, 0.05);
      }
    }
    for (const dz of [-A, A]) D.box('pine_boards', DARK_PINE, L.x - A - 0.125, top, sz + dz - 0.125, L.x + A + 0.125, top + 0.25, sz + dz + 0.125);
    for (const dx of [-A, A]) D.box('pine_boards', DARK_PINE, L.x + dx - 0.1, top + 0.03, sz - A + 0.125, L.x + dx + 0.1, top + 0.22, sz + A - 0.125);
    for (const dx of [-A, A]) for (const dz of [-1, 1]) D.bar('pine_boards', DARK_PINE, [L.x + dx, top - 0.55, sz + dz * (A - 0.12)], [L.x + dx, top - 0.02, sz + dz * (A - 0.62)], 0.12);
    // the levers: two iron-bound bearers across the frame, the measure on knife-edges on them
    for (const dx of [-0.55, 0.55]) {
      D.box('pine_boards', DARK_PINE, L.x + dx - 0.1, y + 1.05, sz - A + 0.125, L.x + dx + 0.1, y + 1.27, sz + A - 0.125);
      for (const dz of [-0.45, 0.45]) D.box('cast_iron', BLACK, L.x + dx - 0.12, y + 1.27, sz + dz - 0.06, L.x + dx + 0.12, y + 1.33, sz + dz + 0.06);
    }
    // the measure: a box 1.25 m square and 0.72 deep on a hopper bottom of 0.5 m (41 bushels),
    // two iron bands round it, the gate under its spout worked by the porter's cord
    const m = 0.625, mb = y + 1.33, mt = mb + 0.72;
    D.post('pine_boards', PINE, L.x - m, mb, sz - m, L.x + m, mt, sz + m);
    for (const by of [mb + 0.1, mt - 0.14]) D.box('cast_iron', BLACK, L.x - m - 0.012, by, sz - m - 0.012, L.x + m + 0.012, by + 0.05, sz + m + 0.012);
    D.hopper('pine_boards', PINE, L.x, sz, m, 0.15, mb - 0.5, mb);
    D.box('cast_iron', BLACK, L.x - 0.18, mb - 0.58, sz - 0.18, L.x + 0.18, mb - 0.5, sz + 0.18, true);
    D.bar('pine_boards', DARK_PINE, [L.x, mb - 0.58, sz + 0.1], [L.x + 1.0, y + 0.02, sz + 1.15], 0.22);
    // the garner's spout down into the measure
    D.bar('pine_boards', DARK_PINE, [L.x, H - 1.3, sz], [L.x, mt + 0.12, sz], 0.26);
    // the beam on its iron pillar, bolted to the sill, its poise and the counterpoise hanger, the
    // figures marked on a board before the porter's eye
    const bx = L.x - 1.3, bz = sz - 1.19;
    D.box('cast_iron', BLACK, bx - 0.14, y, bz - 0.14, bx + 0.14, y + 0.05, bz + 0.14);
    for (const [ox, oz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) nut(bx + ox * 0.1, y + 0.05, bz + oz * 0.1);
    D.box('cast_iron', GREEN, bx - 0.07, y + 0.05, bz - 0.07, bx + 0.07, y + 1.45, bz + 0.07);
    D.box('cast_iron', GREEN, bx - 0.1, y + 1.45, bz - 0.1, bx + 0.1, y + 1.5, bz + 0.1);
    D.bar('cast_iron', STEEL, [bx, y + 1.52, bz - 0.15], [bx, y + 1.52, sz + 0.9], 0.05);
    D.box('lime_plaster', BRASS, bx - 0.07, y + 1.45, sz - 0.2, bx + 0.07, y + 1.59, sz - 0.05);
    D.bar('cast_iron', BLACK, [bx, y + 1.5, bz - 0.15], [bx, y + 0.9, bz - 0.15], 0.02);
    for (let k = 0; k < 3; k++) D.cyl('cast_iron', BLACK, 'y', [bx, bz - 0.15], 0.07, y + 0.75 + k * 0.05, y + 0.79 + k * 0.05, 10, true);
    D.bar('cast_iron', BLACK, [bx, y + 1.52, sz + 0.9], [L.x - m, y + 1.52, sz + 0.5], 0.03);   // the link to the levers
    D.box('pine_boards', PAPER, bx - 0.03, y + 1.62, sz - 1.1, bx + 0.02, y + 2.12, sz + 0.6);
    for (let k = 0; k < 8; k++) { const zz = sz - 1.0 + k * 0.2; D.box('cast_iron', BLACK, bx - 0.04, y + 1.68, zz, bx - 0.03, y + 2.06, zz + 0.02); }
    // the porter's cord to the slide, and to the measure's gate
    D.bar('textile', [220, 200, 160], [L.x - 0.3, H - 1.25, sz - 0.24], [bx + 0.2, y + 1.7, sz - 1.0], 0.015);
    D.bar('textile', [220, 200, 160], [L.x - 0.2, mb - 0.55, sz - 0.1], [bx + 0.2, y + 1.65, sz - 0.9], 0.015);
    // the boards worn and grimed with grain dust where the porter stands at the beam
    const worn = [[bx - 0.25, y + 0.004, bz - 0.35], [bx + 0.6, y + 0.004, bz - 0.35], [bx + 0.6, y + 0.004, sz + 1.0], [bx - 0.25, y + 0.004, sz + 1.0]];
    D.face('pine_boards', [196, 184, 160], worn, [0, 1, 0], null, worn.map(([x, , z]) => [x, z]));
  }
}

/** The legs' heads at the top of the cupola, their belts from the drive shaft, the garners. */
function garnerFloor(D, plan, room, y) {
  const zs = room.polygon.map((p) => p[1]), CZ0 = Math.min(...zs);
  for (const L of plan.legs.filter((l) => l.head)) {
    for (const side of [-1, 1]) D.post('pine_boards', PINE, L.x + (side < 0 ? -0.47 : 0.03), y, L.z - 0.26, L.x + (side < 0 ? -0.03 : 0.47), y + 1.5, L.z + 0.26);
    D.box('pine_boards', DARK_PINE, L.x - 0.62, y + 1.5, L.z - 0.42, L.x + 0.62, y + 2.0, L.z + 0.42);
    D.cyl('pine_boards', DARK_PINE, 'x', [y + 2.0, L.z], 0.42, L.x - 0.62, L.x + 0.62, 12, true);
    D.cyl('cast_iron', STEEL, 'x', [y + 2.0, L.z], 0.06, L.x - 0.9, L.x + 0.9, 8, true);
    D.cyl('cast_iron', BLACK, 'x', [y + 2.0, L.z], 0.36, L.x + 0.7, L.x + 0.88, 14, true);
    // the belt up to the drive shaft along the front wall
    D.bar('textile', [120, 92, 64], [L.x + 0.79, y + 2.36, L.z], [L.x + 0.79, y + 2.56, CZ0 + 0.6], 0.1);
    D.bar('textile', [120, 92, 64], [L.x + 0.79, y + 1.64, L.z], [L.x + 0.79, y + 2.3, CZ0 + 0.6], 0.1);
    // the garner over the measure below, and the head's spout into it
    const gz = L.z + 2.3;
    D.box('pine_boards', DARK_PINE, L.x - 1.0, y, gz - 1.0, L.x + 1.0, y + 2.1, gz + 1.0);
    D.bar('pine_boards', PINE, [L.x, y + 2.2, L.z + 0.4], [L.x, y + 2.12, gz - 0.6], 0.24);
  }
}

/** The barn's ladder up to the hay loft, and the hay hanging through its hatch. */
function barnLoft(D, plan, room, y) {
  const [lx, , lz] = plan.loft.ladder, H = y + room.ceiling.height_m;
  for (const dz of [-0.22, 0.22]) D.bar('pine_boards', DARK_PINE, [lx + 0.25, y, lz + dz], [lx, H + 0.1, lz + dz], 0.06);
  for (let k = 1; k <= 7; k++) {
    const t = k / 8, x = lx + 0.25 * (1 - t), yy = y + (H - y + 0.1) * t;
    D.bar('pine_boards', DARK_PINE, [x, yy, lz - 0.22], [x, yy, lz + 0.22], 0.035);
  }
  const hx = plan.loft.hatch.map((p) => p[0]), hz = plan.loft.hatch.map((p) => p[1]);
  const [a, b, c, d] = [Math.min(...hx), Math.min(...hz), Math.max(...hx), Math.max(...hz)];
  for (let k = 0; k < 7; k++) {
    const x = a + (c - a) * ((k * 0.37) % 1), z = b + (d - b) * ((k * 0.61) % 1), drop = 0.12 + 0.1 * ((k * 0.53) % 1);
    D.face('pine_boards', STRAW, [[x - 0.12, H - 0.01, z], [x + 0.14, H - 0.01, z + 0.05], [x + 0.02, H - drop, z + 0.02]], [0, 0, 1]);
    D.face('pine_boards', STRAW, [[x, H - 0.01, z - 0.12], [x + 0.04, H - 0.01, z + 0.14], [x + 0.01, H - drop, z]], [1, 0, 0]);
  }
}
