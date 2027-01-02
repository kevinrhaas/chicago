// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * horse-railway-1871.js — the 1871 city's horse railways (T-3806).
 *
 * The owner, 2026-11-27: "1871 horse railways: tracks and running horse cars on the State,
 * Madison, Randolph and North Side lines".
 *
 * data/transport/horse_railways_1871.json (tools/lay_horse_railways_1871.py) gives the track
 * centrelines of every line a source names, and the four double-track lines the cars run (State
 * Street, Randolph, Madison, Clark Street north), each a closed run with its headway from Edwards'
 * 1871 timetable.
 *
 * THE TRACK. Two flat strap rails on each centreline, flush with the paving: a dark band (the rail
 * and the stringer it is spiked to) and the bright, wheel-polished head on it. Drawn as ground
 * decals over the roadways (STREET_DECAL_ORDER), merged per CELL_M cell, one draw a cell; the
 * cells near the eye are drawn (every tier: Light keeps them).
 *
 * THE CARS. Built here from simple geometry, one shape for all, painted per company (a light body,
 * a darker dash and lower panel, the company's name on the letter board, the route on the dash):
 * a closed car of the 1860s, its two platforms and dashboards, a clerestory roof with deck lights,
 * seven windows a side, on two axles. A pair of the driven teams' horses (horse-rig.js: their
 * coats, levels and gaits) draws it at a trot, in collars and traces; the driver stands on the
 * front platform with the reins and the conductor on the back one (the people layer's own figures,
 * anonymous). Every car of a line has a place on its run at every moment (its headway apart); the
 * ones within REACH of the eye are built, nearest first, up to CAP. At each end of its run a car
 * stops at the stub, the horses are walked round to the other end, and it goes back through the
 * crossover onto the other track. A car pulls up for the visitor, a team or a rider in its way,
 * and for the car ahead.
 *
 * No car runs outside the hours of service, nor on the night of the fire from ten o'clock on
 * Sunday, nor on the Monday (the file's `hours`, with its sources).
 *
 * T-3844 (the owner, 2026-11-28: "Go ahead and fix those then"):
 * - THE TACK. Each car horse wears the driven teams' fitted harness (draft-hitch.js's collar,
 *   girth, noseband and poll strap, skinned to the same horse); on it are drawn the cheek pieces
 *   along the horse's own head, a blinker each side, the bit, the traces to the dash and two reins
 *   a horse back to the driver's left hand (human-actions setCarry). Within TACK_DETAIL_M only.
 * - THE SINGLE LINES. Every single-track section Edwards times runs its own cars as a shuttle,
 *   passing only at the turnouts the file lays where they meet; a line's cars keep one time, so
 *   while one is held all of them stand.
 * - THE HORSE PATH. Under each track a band a little wider than the gauge darkens the paving
 *   (multiplied, so it takes each street's own surface), one draw a cell: the track reads down a
 *   street on a phone where the rails are under a pixel.
 * - THE WARPED RAILS. Once a fire time is set (main.js api.fire, as a jaunt's fire stop sets it;
 *   free walk never has one) the module asks fire-map.js when each piece's street caught; from
 *   `fire_warp.after_catch_min` later its straight rail is left out of the cell's draw range and a
 *   warped one (arches, bends and twists, seeded by the piece) stands in it.
 */
import * as THREE from 'three';
import { paintedOnce } from './canvas-release.js'; // T-4036: the canvas goes once uploaded, on a phone
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadMeshoptDecoder } from './scene-loader.js';
import { acquireDraftHorse, draftHorseTextureCap } from './draft-horse-assets.js';
import { loadHorseRecipe, applyHorseAppearance } from './horse-appearance.js';
import { attachHorseLods, createHorseGait, loadGaitClip } from './horse-rig.js';
import { STREET_DECAL_ORDER, DECAL_OFFSET } from './street-surfaces-1871.js';
import { footprintOfPose } from './team-drive.js';
import { overlaps } from './transport-crossings.js';
import { createFireMap, minutesOf } from './fire-map.js';
import { weather, spokedWheelGeometry } from './weathering.js';
import { lightMaterial } from './figure-light.js';
import { cardMaterial } from './crowd.js';
import { createHand } from './horse-car-hand-1871.js'; // Kevin, 2026-12-25: the visitor drives the car
import { roundBends, mitres } from './curve-line-1871.js';

export const CELL_M = 256;
const TRACK_ORDER = STREET_DECAL_ORDER.crossings + 0.05;
/** How far from the eye a car is built, and how many at once, by detail. */
export const REACH = Object.freeze({ full: 190, balanced: 150, light: 110 });
export const CAP = Object.freeze({ full: 6, balanced: 4, light: 2 });
/** T-4141: how many hacks and private carriages are built at once (within REACH), by detail, besides the cars. */
export const HACK_CAP = Object.freeze({ full: 6, balanced: 4, light: 3 });
const TRACK_REACH = Object.freeze({ full: 700, balanced: 550, light: 380 });
/**
 * Kevin, 2026-12-11 (State Street at Marble Place: "distance trolley cars just kind of appear out of
 * no where ... you can see them pop in in the distance"): past REACH, or past the CAP nearest, a car,
 * omnibus or hack was not drawn at all, so it came into being whole at the reach's edge. Every one of
 * them out to CARD_FAR is now drawn as a card, a picture baked from its own body, paint and team
 * (traffic-cards.js does the same for the town's wagons), CARD_CAP of them at most, nearest first.
 * A card comes in by distance over the reach's last CARD_FADE (a screen-door fade, crowd.js), stands
 * in for a car until the built one is drawn (its horses load), and goes over CARD_OUT_S once it is.
 */
export const CARD_FAR = Object.freeze({ full: 820, balanced: 640, light: 440 });
export const CARD_CAP = Object.freeze({ full: 72, balanced: 56, light: 40 });
export const CARD_FADE = .22;
export const CARD_OUT_S = .5;
/** Headings a card is baked from, and a heading's picture (pixels, 2:1), by detail. */
export const CARD_YAWS = 16;
const CARD_CELL = Object.freeze({ full: [128, 64], balanced: [128, 64], light: [96, 48] });
/** The cards' picture read this many mip levels finer, and its outline kept above this alpha. */
const CARD_MIP_BIAS = -1.5, CARD_ALPHA_TEST = .3;
/** How much of a card's picture a car at `dist` m shows (1 inside, 0 past CARD_FAR), by distance alone. */
export function cardFade(dist, level = 'full') {
  const far = CARD_FAR[level] ?? CARD_FAR.full, from = far * (1 - CARD_FADE);
  return dist <= from ? 1 : dist >= far ? 0 : (far - dist) / (far - from);
}
const ACCEL_S = 4;
const HOLD_GIVE_UP_S = 25;
/** T-4935: the measures a file that runs no horse cars is read with (nothing is drawn from them). */
const NO_CAR = Object.freeze({ body_m: 4.88, platform_m: 1, width_m: 2.13, floor_m: .82, eaves_m: 2.95, roof_m: 3.35, wheel_d_m: .76, wheelbase_m: 1.9,
  windows: 7, speed_m_s: 2.35, dwell_s: 45, horses: 2, horse_ahead_m: 5.1, horse_half_spacing_m: .36 });
/** Kevin, 2026-12-09 (riding the State Street car: "frame jumpiness"): a car held by what is in its
 *  way slows to a stand over this (s) and gets away again over it, never stopping dead in a frame. */
export const BRAKE_S = 1.2;
/** A built car keeps its place among the CAP nearest this much (m) ahead of an unbuilt one, so two
 *  cars near the cap's edge do not take turns being drawn ("it would disappear and then reappear"). */
const KEEP_BIAS_M = 14;
/** Kevin, 2026-12-09 ("the wagons should move for the trains"): the way a moving car is about to take (m past its leaders' noses), which a town
 *  team keeps out of (town-transport.js obstacles) rather than the car stopping for the team. */
export const GIVE_WAY_M = 4;
/** No crewman is drawn with his body this near the eye (m across): the visitor never sees inside him. */
export const EYE_CLEAR_M = .45;
/** Where a visitor rides a horse car's platform: this far (m) across from its middle, on the other
 *  side from the crewman who stands there (the driver at 0.2 m, the conductor at 0.35 m). */
export const RIDER_X = .55;
/** Straps a car draws (instanced): each horse's traces laid along its sides, cheek pieces, bit, blinkers and reins, and the pole (an omnibus's) or the evener and swingletrees (a horse car's). */
const STRAPS = 104;
/** Within this distance (m) a car's tack follows the horse's own skin (cheeks and traces on their guides). */
const TACK_DETAIL_M = 45;
/** The driver's left hand holding the reins before him (human-actions.js setCarry: figure frame, metres
 *  from the shoulder; +x his left, +y up, +z ahead), a fist with the knuckles forward. */
const REINS_HOLD = Object.freeze({ side: 'l', wrist_from_shoulder: [0.06, -0.36, 0.34], elbow_pole: [0.75, -0.35, -0.55],
  fingers: [-0.15, -0.25, 0.95], palm: [-0.9, 0.3, 0], curl: 0.9 });
/** Where a figure's left hand grips now (human-actions.js gripFrame), or null. */
/** T-3868: inside this many metres of the eye a car's crew is drawn at the near level (the light tier's last band). */
export const CREW_NEAR_M = 25;
const handOf = actor => { try { return actor?.actions?.gripFrame?.('l')?.pos ?? null; } catch { return null; } };
const DEG = Math.PI / 180;
const yawOf = (de, dn) => Math.atan2(de, -dn);   // model forward is +z (horseYaw's convention)
/** "STATE ST. — 22D ST." as words: "State St. – 22d St." */
const titleWords = (s) => s.toLowerCase().replace(/(^|[\s(—–&-])([a-z])/g, (m, a, c) => a + c.toUpperCase()).replace(/ — /g, ' – ');
const smooth01 = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

// ---- the run -------------------------------------------------------------------------------

/** A polyline's arclength table and a sampler: at(s) → { e, n, de, dn } (unit direction). */
export function pathOf(points, closed = false) {
  const pts = closed ? [...points, points[0]] : points.slice();
  const c = [0];
  for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const length = c[c.length - 1];
  const at = (s, out = {}) => {
    s = Math.max(0, Math.min(length, s));
    // the segment holding s, by halving (many cars share one path: T-3844)
    let lo = 1, hi = pts.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (c[mid] < s) lo = mid + 1; else hi = mid; }
    const i = lo;
    const L = (c[i] - c[i - 1]) || 1e-9, f = (s - c[i - 1]) / L;
    out.e = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f;
    out.n = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f;
    out.de = (pts[i][0] - pts[i - 1][0]) / L; out.dn = (pts[i][1] - pts[i - 1][1]) / L;
    return out;
  };
  return { length, at, points: pts };
}

/** Distance along a straight run of `L` m at `v` m/s, accelerating and braking over ACCEL_S. */
export function runDistance(t, L, v) {
  const a = v / ACCEL_S, ta = ACCEL_S, da = a * ta * ta / 2;
  if (L <= 2 * da) { const T = 2 * Math.sqrt(L / a); return t < T / 2 ? a * t * t / 2 : L - a * (T - t) * (T - t) / 2; }
  const cruise = (L - 2 * da) / v, T = 2 * ta + cruise;
  if (t <= ta) return a * t * t / 2;
  if (t <= ta + cruise) return da + v * (t - ta);
  if (t >= T) return L;
  const r = T - t; return L - a * r * r / 2;
}
export const runTime = (L, v) => { const a = v / ACCEL_S, da = a * ACCEL_S * ACCEL_S / 2; return L <= 2 * da ? 2 * Math.sqrt(L / a) : 2 * ACCEL_S + (L - 2 * da) / v; };

/** Seconds a run of `L` m from rest (runDistance) takes to cover its first `d` m. */
export function timeToCover(d, L, v) {
  if (d <= 0) return 0;
  if (d >= L) return runTime(L, v);
  let lo = 0, hi = runTime(L, v);
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (runDistance(mid, L, v) < d) lo = mid; else hi = mid; }
  return hi;
}
/** T-3868: seconds kept in hand between the car leaving a stub clearing its crossover and the next one moving in. */
export const STUB_MARGIN_S = 2;
/** T-3868: the shortest stand at a stub: the team walked round the car and the men through it. */
export const STAND_MIN_S = 24;
/** A car waits this far (m) short of a stub another still stands at. */
export const STUB_CLEAR_M = 27;

/**
 * One line's timetable: car k's place at clock t (s). Returns { s, leg: 'out'|'back', dwell: null |
 * { u (0..1 through the stand), end: 'a'|'b', span (s) }, hold: null | { end }, speed }. The run is
 * out (0..cusp) then back (cusp..length); a layover at each end.
 *
 * T-3868 (the owner, 2026-11-29: "Ok fix them then"): on a double line whose stub has room for one
 * car (`service.stub`: `hold_m`, how far back from the stub's end a following car waits clear of its
 * crossover; `clear_m`, how far a leaving car has gone when it is off the crossover), a layover longer
 * than the headway allows would have the next car run into the stub while the last still stood there
 * (State Street: 67.5 s at Lake against a car a minute). There the layover is cut in two: the car
 * waits at the hold point (`hold`), runs in, and stands at the stub only as long as the next car's
 * headway leaves (`dwell`), so two cars never stand on one stub. Elsewhere it stands the whole
 * layover at the stub, as before.
 */
export function createTimetable(service, car) {
  const v = car.speed_m_s, H = service.headway_s;
  const outL = service.cusp_m[1], backL = service.length_m - outL;
  const plain = () => {
    const tOut = runTime(outL, v), tBack = runTime(backL, v);
    const count = Math.max(1, Math.ceil((2 * car.dwell_s + tOut + tBack) / H));
    return { count, D: (count * H - tOut - tBack) / 2 };
  };
  let hold = 0, tIn = 0, tOutMain = runTime(outL, v), tBackMain = runTime(backL, v);
  let { count, D } = plain(), S = D, W = 0;
  const stub = service.stub;
  if (stub && stub.hold_m > 0) {
    // would the next car run in over the crossover before this one has cleared it?
    const clear = Math.max(timeToCover(stub.clear_m, outL, v), timeToCover(stub.clear_m, backL, v));
    const lastIn = L => runTime(L, v) - timeToCover(L - stub.hold_m, L, v);   // a car's last hold_m in to a stub
    const arriving = Math.max(lastIn(outL), lastIn(backL));
    if (D + clear + STUB_MARGIN_S > H - arriving) {
      hold = stub.hold_m; tIn = runTime(hold, v);
      tOutMain = runTime(outL - hold, v); tBackMain = runTime(backL - hold, v);
      const tOut = tOutMain + tIn, tBack = tBackMain + tIn;
      count = Math.max(1, Math.ceil((2 * car.dwell_s + tOut + tBack) / H));
      D = (count * H - tOut - tBack) / 2;
      const leave = Math.max(timeToCover(stub.clear_m, outL - hold, v), timeToCover(stub.clear_m, backL - hold, v));
      S = Math.min(D, H - tIn - leave - STUB_MARGIN_S);
      W = D - S;
    }
  }
  const T = count * H;
  const run = (u, L) => { const s = runDistance(u, L, v); return { s, speed: Math.min(v, (runDistance(u + .1, L, v) - s) / .1) }; };
  return {
    period: T, count, layover: D, stand: S, wait: W, hold,
    /** The time (s into the round) the timetable has a car at `s` on `leg`, or `t` s into the stand at `dwell` ('a' | 'b'). */
    timeAt({ s, leg, dwell = null, t = 0 }) {
      const a = W + tIn, b = a + S + tOutMain + W + tIn;   // the two stands' starts
      if (dwell) return (dwell === 'a' ? a : b) + Math.max(0, Math.min(S, t));
      if (leg === 'out') return s <= outL - hold ? a + S + timeToCover(s, outL - hold, v) : b - tIn + timeToCover(s - (outL - hold), hold, v);
      const from = service.length_m - hold;
      return s <= from ? b + S + timeToCover(s - outL, backL - hold, v) : W + timeToCover(s - from, hold, v);
    },
    place(t) {
      let u = ((t % T) + T) % T, r;
      // end a: waiting back at the hold point, running in, standing at the stub
      if (u < W) return { s: service.length_m - hold, leg: 'back', dwell: null, hold: { end: 'a' }, speed: 0 };
      u -= W;
      if (u < tIn) { r = run(u, hold); return { s: service.length_m - hold + r.s, leg: 'back', dwell: null, hold: null, speed: r.speed }; }
      u -= tIn;
      if (u < S) return { s: 0, leg: 'out', dwell: { u: u / S, end: 'a', span: S }, hold: null, speed: 0 };
      u -= S;
      if (u < tOutMain) { r = run(u, outL - hold); return { s: r.s, leg: 'out', dwell: null, hold: null, speed: r.speed }; }
      u -= tOutMain;
      // end b, the same
      if (u < W) return { s: outL - hold, leg: 'out', dwell: null, hold: { end: 'b' }, speed: 0 };
      u -= W;
      if (u < tIn) { r = run(u, hold); return { s: outL - hold + r.s, leg: 'out', dwell: null, hold: null, speed: r.speed }; }
      u -= tIn;
      if (u < S) return { s: outL, leg: 'back', dwell: { u: u / S, end: 'b', span: S }, hold: null, speed: 0 };
      u -= S;
      r = run(u, backL - hold);
      return { s: outL + r.s, leg: 'back', dwell: null, hold: null, speed: r.speed };
    },
  };
}

/** Whether the cars run at `hour` on `date` (YYYY-MM-DD), by the file's `hours`. */
/** A gait clip's binding in the driven horse spec. The walk's cycle is the spec's `stride_m`
 *  (not `walk_stride_m`): loadGaitClip refuses a clip whose cycle differs from its binding. */
export function gaitBinding(spec, gait) {
  const file = spec?.[`${gait}_clip_file`];
  if (!file) return null;
  return { file, sha256: spec[`${gait}_clip_sha256`], name: spec[`${gait}_clip`], modelSha256: spec.sha256,
    cycle_m: gait === 'walk' ? spec.stride_m : spec[`${gait}_stride_m`] };
}

export function inService(hours, hour, date) {
  if (!Number.isFinite(hour)) return true;
  const [from, to] = hours?.service_hours ?? [5.5, 24];
  if (hour < from || hour >= to) return false;
  const stop = String(hours?.fire_stop ?? '');
  if (stop && date) {
    const [d, hm] = stop.split('T'); const [h, m] = (hm ?? '0:0').split(':').map(Number);
    if (date > d) return false;
    if (date === d && hour >= h + (m || 0) / 60) return false;
  }
  return true;
}

// ---- the track -----------------------------------------------------------------------------

/** A corner's bend: at most 2.4 m of the straight either side, in steps of 4 degrees, so a rail keeps
 *  within a hand's breadth of every recorded point (tools/test_curve_lines_1871.mjs). */
const TRACK_BEND = Object.freeze({ reach: 2.4, step: 4, least: 1.5 });

/** A small seeded number in [0, 1) for a string (FNV-1a, then an xorshift; fire-map.js hash01's). */
function seeded(key) {
  let h = 2166136261 >>> 0;
  for (const ch of String(key)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return () => { h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; return h / 4294967296; };
}

/**
 * The track's pieces: each rail centreline cut into lengths of at most 24 m (so a ribbon follows the
 * roadway's height and lands in its cell), each with the cell it lies in and, when `warpAt(e, n)` is
 * given, the minute after which the fire has thrown that piece's rails up (null: never).
 */
export function trackPieces(doc, { gradeOf = () => 1, warpAt = null } = {}) {
  const pieces = [];
  (doc.rails ?? []).forEach((rail, r) => {
    // 1871 smooth sweep, third round: a corner's points as one curve, its pieces mitred where they meet
    const grade = gradeOf(rail), pts = roundBends(rail.pts, TRACK_BEND), across = mitres(pts);
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), steps = Math.max(1, Math.ceil(L / 24));
      if (L < 0.02) continue;   // a doubled point draws nothing (and would break PIECE_VERTS)
      for (let k = 0; k < steps; k++) {
        const f0 = k / steps, f1 = (k + 1) / steps;
        const p = [a[0] + (b[0] - a[0]) * f0, a[1] + (b[1] - a[1]) * f0], q = [a[0] + (b[0] - a[0]) * f1, a[1] + (b[1] - a[1]) * f1];
        const me = (p[0] + q[0]) / 2, mn = (p[1] + q[1]) / 2;
        const t = warpAt ? warpAt(me, mn) : null;
        pieces.push({ key: `${r}:${i}:${k}`, p, q, grade, pm: k ? null : across[i - 1], qm: k === steps - 1 ? across[i] : null, cell: `${Math.floor(me / CELL_M)},${Math.floor(mn / CELL_M)}`,
          warpAt: Number.isFinite(t) ? t : null });
      }
    }
  });
  return pieces;
}

/**
 * The pieces laid on the ground they cross. Kevin, 2026-12-25, walking onto the Clark Street bridge:
 * "the railway fades as you walk over it here". A piece is one straight ribbon between the heights at
 * its two ends. The tracks have a recorded point at each deck's edge, and where it fell a hair short of
 * the deck the piece began at the street's height, four centimetres down, and ran under the planks to
 * its other end; far off the decals' pull toward the eye brought it
 * through them (DECAL_OFFSET), and close by it went. Each such piece is cut where the ground's height
 * turns, so its ribbons lie on the street, the plank apron and the deck in turn. A piece over an even
 * roadway is handed on as it came (and keeps its key, which seeds how the fire bends it).
 */
export function piecesOnGround(pieces, height, { step = 1, fine = 0.02, within = 0.002 } = {}) {
  const out = [];
  for (const pc of pieces) {
    const de = pc.q[0] - pc.p[0], dn = pc.q[1] - pc.p[1], L = Math.hypot(de, dn), n = Math.max(1, Math.ceil(L / step));
    const at = s => height(pc.p[0] + de * s / L, pc.p[1] + dn * s / L);
    const ss = [], ys = [];
    let last = at(0);
    ss.push(0); ys.push(last);
    for (let k = 1; k <= n; k++) {
      const s1 = L * k / n, y1 = at(s1);
      if (Math.abs(y1 - last) > within) {   // the height turns in this stretch: read it closely
        const s0 = ss[ss.length - 1], m = Math.floor((s1 - s0) / fine);
        for (let j = 1; j < m; j++) { const s = s0 + (s1 - s0) * j / m; ss.push(s); ys.push(at(s)); }
      }
      ss.push(s1); ys.push(y1); last = y1;
    }
    const cuts = [];
    const fit = (i, j) => {
      let far = within, k = -1;
      for (let m = i + 1; m < j; m++) {
        const off = Math.abs(ys[m] - ys[i] - (ys[j] - ys[i]) * (ss[m] - ss[i]) / (ss[j] - ss[i]));
        if (off > far) { far = off; k = m; }
      }
      if (k < 0) return;
      fit(i, k); cuts.push(ss[k]); fit(k, j);
    };
    fit(0, ss.length - 1);
    if (!cuts.length) { out.push(pc); continue; }
    const ends = [0, ...cuts, L], point = s => (s === 0 ? pc.p : s === L ? pc.q : [pc.p[0] + de * s / L, pc.p[1] + dn * s / L]);
    for (let k = 1; k < ends.length; k++) out.push({ ...pc, key: `${pc.key}:${k}`, p: point(ends[k - 1]), q: point(ends[k]),
      pm: k === 1 ? pc.pm : null, qm: k === ends.length - 1 ? pc.qm : null });
  }
  return out;
}

/** Push a flat ribbon from a to b, `off` right of it and `w` wide, `y` over the roadway, wound to face up;
 *  `am` and `bm` (curve-line-1871.js mitres) turn its ends to meet the ribbons before and after round a bend. */
function ribbonInto(out, a, b, off, w, y, height, color, grade, am = null, bm = null) {
  const de = b[0] - a[0], dn = b[1] - a[1], L = Math.hypot(de, dn);
  if (L < 0.01) return;
  const rx = dn / L, rn = -de / L; // right of a→b
  const p = (q, o, m) => [q[0] + (m?.[0] ?? rx) * o, q[1] + (m?.[1] ?? rn) * o];
  const a0 = p(a, off - w / 2, am), a1 = p(a, off + w / 2, am), b0 = p(b, off - w / 2, bm), b1 = p(b, off + w / 2, bm);
  const ya = height(a[0], a[1]) + y, yb = height(b[0], b[1]) + y;
  for (const [q, yy, u] of [[a0, ya, 0], [b1, yb, 1], [b0, yb, 0], [a0, ya, 0], [a1, ya, 1], [b1, yb, 1]]) {
    out.pos.push(q[0], yy, -q[1]); out.conf.push(grade);
    if (out.uv) out.uv.push(u, 0.5); else out.col.push(color.r, color.g, color.b);
  }
}

function bufferOf(pos, col, conf, normals = null, uv = null) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  else g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', normals ? new THREE.Float32BufferAttribute(normals, 3)
    : new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('_confidence', new THREE.Float32BufferAttribute(conf, 1));
  g.computeBoundingSphere();
  return g;
}

const RAIL_DARK = new THREE.Color('#2c2822'), RAIL_BRIGHT = new THREE.Color('#857f74');
/** The horse path is trodden whole over this much of its recorded width and thins to nothing at PATH_REACH
 *  of it (until 2026-12-25 it ended on a ruled line, and read as a dark film laid on a bridge's planks). */
const PATH_WHOLE = 0.72, PATH_REACH = 1.2;
/** The path where it is laid over the paving rather than multiplied (the light tier's one draw): this
 *  trodden brown, and how much of what lies under it it covers. */
const PATH_FILM = [0x40, 0x37, 0x2c], PATH_COVERS = 0.5;
const pathWidth = doc => (doc.horse_path?.width_m ?? 1.95) * PATH_REACH;

/**
 * The track in section, as one row of texels across the horse path's drawn width: the path thinning at
 * its edges and, with `rails`, each rail's dark band and bright head, whole over what lies under them.
 * `rails` texels carry an alpha (the light tier's one draw a cell); without, they multiply the paving.
 */
export function trackSection(doc, { rails = false } = {}) {
  const width = pathWidth(doc), n = rails ? 256 : 64, data = new Uint8Array(n * 4);
  const half = doc.gauge_m / 2 + doc.rail.head_m / 2, tone = doc.horse_path?.tone ?? [0.68, 0.64, 0.58];
  const byte = c => c.getHex(THREE.SRGBColorSpace), dark = byte(RAIL_DARK), bright = byte(RAIL_BRIGHT.clone().multiplyScalar(0.6));   // unmetalled, the head's own tone shows chalky
  for (let i = 0; i < n; i++) {
    const x = Math.abs((i + 0.5) / n - 0.5) * width, rail = Math.abs(x - half);
    const t = Math.min(1, Math.max(0, (width / 2 - x) / (width / 2 * (1 - PATH_WHOLE / PATH_REACH)))), trod = t * t * (3 - 2 * t);
    const iron = rail <= 0.025 ? bright : rail <= 0.075 ? dark : null;
    const texel = !rails ? tone.map(v => Math.round(255 * (1 + (v - 1) * trod))).concat(255)
      : iron === null ? [...PATH_FILM, Math.round(255 * PATH_COVERS * trod)] : [iron >> 16 & 255, iron >> 8 & 255, iron & 255, 255];
    data.set(texel, i * 4);
  }
  const map = new THREE.DataTexture(data, n, 1, THREE.RGBAFormat);
  map.name = rails ? '1871_horse_railway_section' : '1871_horse_path_section';
  map.colorSpace = THREE.SRGBColorSpace; map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true; map.needsUpdate = true;
  return map;
}
/** Vertices one piece's two rails take in a cell's geometry (a band and a head each, two triangles a ribbon). */
export const PIECE_VERTS = 24;
/** The same on the light tier (trackGeometries `merged`): one ribbon wearing trackSection. */
export const MERGED_PIECE_VERTS = 6;

/**
 * The rails as one geometry a cell: for each centreline two rails (± half the gauge plus half a
 * head), each a dark band and a bright head ribbon on it. `height(e, n)` the roadway there.
 * T-3844: the pieces the fire never reaches come first (bands, then heads), then the pieces it
 * throws up, latest first, each its bands and heads together, so `drawRange` can leave out the
 * ones the fire has already warped (`warpTimes`, latest first; `fixedVerts`).
 */
export function trackGeometries(doc, height, { gradeOf = () => 1, warpAt = null, pieces = null, merged = false } = {}) {
  const half = doc.gauge_m / 2 + doc.rail.head_m / 2;
  pieces ??= trackPieces(doc, { gradeOf, warpAt });
  const cells = new Map();
  for (const piece of pieces) {
    if (!cells.has(piece.cell)) cells.set(piece.cell, { fixed: [], warp: [] });
    cells.get(piece.cell)[piece.warpAt === null ? 'fixed' : 'warp'].push(piece);
  }
  // T-3844, `merged` (the light tier): one draw a cell, the horse path and the rails together, as one
  // ribbon a piece wearing the track's section (trackSection). Its rails cover what is under them:
  // multiplied like the path, as they were until 2026-12-25, the planks showed through the iron.
  const list = () => ({ pos: [], col: [], conf: [], uv: merged ? [] : null });
  const sectionInto = (out, pc) => ribbonInto(out, pc.p, pc.q, 0, pathWidth(doc), 0.006, height, null, pc.grade, pc.pm, pc.qm);
  const bandsInto = (out, pc) => { for (const side of [-1, 1]) ribbonInto(out, pc.p, pc.q, side * half, 0.15, 0.006, height, RAIL_DARK, pc.grade, pc.pm, pc.qm); };
  const headsInto = (out, pc) => { for (const side of [-1, 1]) ribbonInto(out, pc.p, pc.q, side * half, 0.05, 0.008, height, RAIL_BRIGHT, pc.grade, pc.pm, pc.qm); };
  const out = [];
  for (const [key, c] of cells) {
    const bands = list(), heads = list();
    for (const pc of c.fixed) if (merged) sectionInto(bands, pc); else { bandsInto(bands, pc); headsInto(heads, pc); }
    const fixedVerts = (bands.pos.length + heads.pos.length) / 3;
    c.warp.sort((x, y) => y.warpAt - x.warpAt);
    const tail = list();
    for (const pc of c.warp) if (merged) sectionInto(tail, pc); else { bandsInto(tail, pc); headsInto(tail, pc); }
    // the bands first, then the heads over them (one draw, drawn in index order without depth writes)
    const all = k => [...bands[k], ...heads[k], ...tail[k]];
    const geometry = bufferOf(all('pos'), all('col'), all('conf'), null, merged ? all('uv') : null);
    const [i, j] = key.split(',').map(Number);
    out.push({ key, geometry, centre: [(i + .5) * CELL_M, (j + .5) * CELL_M], triangles: geometry.getAttribute('position').count / 3,
      fixedVerts, pieceVerts: merged ? MERGED_PIECE_VERTS : PIECE_VERTS, warpTimes: c.warp.map(pc => pc.warpAt), warpPieces: c.warp.slice().reverse() });
  }
  return out;
}

/**
 * T-3844: the horse path, a band a little wider than the gauge down each track, as one geometry a
 * cell. It is drawn multiplied over the paving (a darkening of whatever lies under it, its texture
 * kept), so the track reads down the street at a distance where the rails are under a pixel.
 */
export function horsePathGeometries(doc, height, pieces) {
  const cells = new Map();
  for (const pc of pieces) {
    if (!cells.has(pc.cell)) cells.set(pc.cell, { pos: [], conf: [], uv: [] });
    ribbonInto(cells.get(pc.cell), pc.p, pc.q, 0, pathWidth(doc), 0.004, height, null, pc.grade, pc.pm, pc.qm);
  }
  const out = new Map();
  for (const [key, c] of cells) out.set(key, bufferOf(c.pos, null, c.conf, null, c.uv));
  return out;
}

/**
 * T-4168: the roadbed where a track runs off the drawn streets (the section's `roadbed` runs, from
 * tools/lay_horse_railways_1871.py): a band of packed earth under it, lighter down the middle where
 * the wheels and hoofs keep it bare, laid in short pieces so it follows the ground. One geometry.
 */
export function roadbedGeometry(doc, height) {
  const bed = doc.roadbed, runs = (doc.sections ?? []).flatMap(s => s.roadbed ?? []);
  if (!bed || !runs.length) return null;
  const w = bed.width_m ?? 7, tone = new THREE.Color().setRGB(...(bed.tone ?? [0.70, 0.56, 0.40]), THREE.SRGBColorSpace);
  const edge = tone.clone().multiplyScalar(0.86), crown = tone.clone().multiplyScalar(1.06);
  const out = { pos: [], col: [], conf: [] };
  for (const line of runs) {
    const run = roundBends(line, { ...TRACK_BEND, step: 8 }), across = mitres(run);
    for (let i = 1; i < run.length; i++) {
      const a = run[i - 1], b = run[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 4));
      for (let k = 0; k < n; k++) {
        const p = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n];
        const q = [a[0] + (b[0] - a[0]) * (k + 1) / n, a[1] + (b[1] - a[1]) * (k + 1) / n];
        const pm = k ? null : across[i - 1], qm = k === n - 1 ? across[i] : null;
        for (const side of [-1, 1]) ribbonInto(out, p, q, side * w * 0.36, w * 0.28, 0.03, height, edge, 1, pm, qm);
        ribbonInto(out, p, q, 0, w * 0.44, 0.032, height, crown, 1, pm, qm);
      }
    }
  }
  return bufferOf(out.pos, out.col, out.conf);
}

/**
 * T-3844: one piece's rails as the fire left them (Andreas vol. 2 p. 753: "forced up, by longitudinal
 * expansion, to the height of two feet above the ground, and the formerly straight rails bent into
 * every manner of curve"; Colbert p. 389, "like huge pot-bails"; Sheahan and Upton p. 100, "perfect
 * U's, which stood inverted on the pavement"): each rail a strap bowed up in arches and inverted U's,
 * bent from side to side and turned on its edge, pinned at the piece's ends where it meets the next;
 * under it, the charred stringer. Seeded by the piece, so it is the same at every visit. Pushes into
 * `out` ({ pos, col, conf, nor }).
 */
export function warpedPieceInto(out, pc, half, height, { lift = 0.6, thin = false } = {}) {
  const de = pc.q[0] - pc.p[0], dn = pc.q[1] - pc.p[1], L = Math.hypot(de, dn);
  if (L < 0.5) return;
  const ue = de / L, un = dn / L, re = un, rn = -ue;  // along, right
  const char = new THREE.Color('#1a1613');
  for (const side of [-1, 1]) {
    // the stringer, burnt black under where the rail lay
    const band = { pos: out.pos, col: out.col, conf: out.conf };
    const n0 = out.pos.length;
    ribbonInto(band, pc.p, pc.q, side * half, 0.17, 0.006, height, char, pc.grade, pc.pm, pc.qm);
    for (let i = n0; i < out.pos.length; i += 3) out.nor.push(0, 1, 0);
    const rnd = seeded(`${pc.key}:${side}`);
    // the arches along the piece: [start, span, height, lean]
    const arches = [];
    let u = 0.6 + rnd() * 3;
    while (u < L - 1.2) {
      const tall = rnd() < 0.3;
      const span = tall ? 1.1 + rnd() * 0.9 : 2.6 + rnd() * 3.6;
      if (u + span > L - 0.6) break;
      const h = tall ? lift * (0.55 + 0.45 * rnd()) : Math.min(span * 0.16, lift * (0.15 + 0.6 * rnd() * rnd()));
      arches.push([u, span, h, (rnd() - 0.5) * (tall ? 1.4 : 0.9)]);
      u += span + 0.8 + rnd() * 5;
    }
    const amp = 0.06 + rnd() * 0.3, wave = 5 + rnd() * 9, phase = rnd() * Math.PI * 2;
    const twist0 = (rnd() - 0.5) * 0.8;
    // where to sample: closely through the arches, sparsely between
    const us = [0];
    for (const [a0, span] of arches) {
      if (a0 - us[us.length - 1] > 2.5) for (let x = us[us.length - 1] + 2; x < a0 - 0.5; x += 2) us.push(x);
      const n = thin ? 6 : 9;
      for (let k = 0; k <= n; k++) us.push(a0 + span * k / n);
    }
    for (let x = us[us.length - 1] + 2; x < L - 0.5; x += 2) us.push(x);
    us.push(L);
    const ring = us.map(x => {
      const pin = Math.min(1, x / 1.5, (L - x) / 1.5);
      let y = 0, lat = amp * Math.sin(phase + x * Math.PI * 2 / wave) * pin, roll = twist0 * pin;
      for (const [a0, span, h, lean] of arches) {
        if (x < a0 || x > a0 + span) continue;
        const t = (x - a0) / span, rise = h * Math.pow(Math.max(0, Math.sin(Math.PI * t)), 0.7);
        y += rise * Math.cos(lean); lat += rise * Math.sin(lean);
        roll += (lean + (t - 0.5) * 0.9) * Math.sin(Math.PI * t);   // turning over through the arch, flat where it meets the street
      }
      const e = pc.p[0] + ue * x + re * (side * half + lat), n = pc.p[1] + un * x + rn * (side * half + lat);
      return { e, n, y: height(e, n) + 0.012 + y, roll };
    });
    // a strap 65 mm wide and 18 mm thick along the ring
    const hw = 0.0325, ht = 0.009;
    const iron = new THREE.Color('#40362e').multiplyScalar(0.8 + 0.35 * rnd());
    const corner = (r, du, dy, dl) => {
      // across the strap: the right (re, rn) turned by roll about the along-axis (ue, un)
      const c = Math.cos(r.roll), sN = Math.sin(r.roll);
      const ax = [re * c, sN, rn * c];      // width direction (e, y, n)
      const ay = [-re * sN, c, -rn * sN];   // thickness direction
      return [r.e + ax[0] * du + ay[0] * dy, r.y + ax[1] * du + ay[1] * dy, r.n + ax[2] * du + ay[2] * dy];
    };
    const faces = thin ? [[hw, ht, -hw, ht], [hw, -ht, hw, ht], [-hw, ht, -hw, -ht]] : [[hw, ht, -hw, ht], [hw, -ht, hw, ht], [-hw, ht, -hw, -ht], [-hw, -ht, hw, -ht]];
    for (let i = 1; i < ring.length; i++) {
      const A = ring[i - 1], B = ring[i];
      for (const [u0, y0, u1, y1] of faces) {
        const a0 = corner(A, u0, y0), a1 = corner(A, u1, y1), b0 = corner(B, u0, y0), b1 = corner(B, u1, y1);
        for (const [p0, p1, p2] of [[a0, b0, b1], [a0, b1, a1]]) {
          const v1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], v2 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
          let nx = v1[1] * v2[2] - v1[2] * v2[1], ny = v1[2] * v2[0] - v1[0] * v2[2], nz = v1[0] * v2[1] - v1[1] * v2[0];
          const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;   // (e, y, n): the world's z is -n, so the face's own normal is the negated mirror
          for (const q of [p0, p1, p2]) {
            out.pos.push(q[0], q[1], -q[2]); out.col.push(iron.r, iron.g, iron.b); out.conf.push(pc.grade); out.nor.push(-nx, -ny, nz);
          }
        }
      }
    }
  }
}

/**
 * T-3844: the team's way round the car at a stub, in the frame of the way the car will leave (z
 * along it, x to its left; the car's middle at 0): from beyond the end it came in by, facing out
 * (z = -ahead, heading -z), a half circle round to the left side, along the car and in at the
 * other end facing on (z = +ahead, heading +z). `teamRound(u)` for u in 0..1 of the walk:
 * { z, x, dz, dx } with the heading unit; `teamRound.metres` the walk.
 */
export function teamRoundPath(ahead, r = 1.15) {
  const pts = [];
  for (let k = 0; k <= 16; k++) { const t = Math.PI * k / 16; pts.push([-ahead - r * Math.sin(t), r - r * Math.cos(t)]); }
  const sIn = Math.max(-ahead + .5, ahead - 2.5);   // in to the pole over the last 2.5 m
  pts.push([sIn, 2 * r]);
  for (let k = 1; k <= 24; k++) { const t = k / 24; pts.push([sIn + (ahead - sIn) * t, r * (1 + Math.cos(Math.PI * t))]); }
  const cum = [0];
  for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
  const length = cum[cum.length - 1];
  const dirAt = k => { const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; };
  const fn = u => {
    const d = Math.min(1, Math.max(0, u)) * length;
    let k = 1; while (k < cum.length - 1 && cum[k] < d) k++;
    const f = (d - cum[k - 1]) / ((cum[k] - cum[k - 1]) || 1);
    const a = dirAt(k - 1), b = dirAt(k);
    const dz = a[0] + (b[0] - a[0]) * f, dx = a[1] + (b[1] - a[1]) * f, L = Math.hypot(dz, dx) || 1;
    return { z: pts[k - 1][0] + (pts[k][0] - pts[k - 1][0]) * f, x: pts[k - 1][1] + (pts[k][1] - pts[k - 1][1]) * f, dz: dz / L, dx: dx / L };
  };
  fn.metres = length;
  return fn;
}

/**
 * Where a horse car's driver and conductor stand on their platforms, in the car's own frame (x
 * across, z along its +z end), while `fs` (+1 or -1) is the end that leads: the driver at the front
 * dash a little to one side, the conductor on the back platform a little to the other.
 */
export function crewPlaces(car, fs) {
  const driverZ = car.body_m / 2 + car.platform_m * .48, conductorZ = -(car.body_m / 2 + car.platform_m * .5);
  return { driver: { x: .2 * fs, z: fs * driverZ }, conductor: { x: -.35 * fs, z: fs * conductorZ } };
}

/**
 * Where a visitor riding a horse car stands: on the platform at the car's `sigma` end (+1 its +z end),
 * RIDER_X across on the other half from either crewman's place there (each stands at +sigma's side of
 * its middle, crewPlaces), whichever end leads. A visitor stays on the platform they stepped onto for
 * the whole ride: at a line end the car does not turn, and nor do they (before, they were moved to the
 * new back platform halfway through the stand, six metres and a half-turn in one frame).
 */
export function riderSpot(car, sigma) {
  return { x: -RIDER_X * sigma, z: sigma * (car.body_m / 2 + car.platform_m * .5) };
}

/**
 * Kevin, 2026-12-09 at the Twenty-second Street end ("I saw inside his head while he was changing
 * over for the next stop", and "he just blends through the wall"): the driver's and conductor's walk
 * through the car at a line end, f (0..1) of the way, the car having come in with its `came` end
 * (+1 or -1) leading. Each goes from his place to the middle of his platform's end door, through the
 * door, down the car on his own side of the gangway (the two pass each other half a metre apart),
 * out of the far door and across to his new place, which is where crewPlaces puts him once the car
 * leads with its other end. Before, at the end where the car came in with its -z end leading, the
 * conductor stepped first and last onto the visitor's place on the back platform (his side was the
 * leading end's, not the end he stood on), the two men met in one body in the middle, and each went
 * through the end wall beside the door.
 */
export function crewChange(car, came, f) {
  const before = crewPlaces(car, came), after = crewPlaces(car, -came), door = car.body_m / 2;
  const walk = (a, b, lane) => {
    const z = a.z + (b.z - a.z) * f, az = Math.abs(z);
    if (az >= door) {
      const spot = Math.sign(z) === Math.sign(a.z) ? a : b;
      return { z, x: spot.x * Math.min(1, (az - door) / Math.max(.05, Math.abs(spot.z) - door)) };
    }
    return { z, x: lane * smooth01((door - az) / .6) };
  };
  return { driver: walk(before.driver, after.driver, .25 * came), conductor: walk(before.conductor, after.conductor, -.25 * came) };
}

/**
 * Kevin, 2026-12-12 ("when a horse train gets to the end of the line the horse takes themselves
 * around to the other side of the vehicle, I imagine the driver would get down and lead the horse
 * around and re-hitch"): at a stub the horses were unhitched from the end the car came in by,
 * walked round and hooked on at the other (Dunham Tavern Museum on Cleveland's horse cars, "the
 * horses would be unhitched from one end of the cars" and led round to the far end; Ottawa's first
 * horse cars, 1870, "the driver moved his horses around from the front to the back of the car").
 * The driver does it. He puts the brake on and takes the reins into his right hand, steps off his
 * platform on the near horse's side, unhooks the evener (the bar the traces pull on) from the
 * drawbar, walks up to the near horse's head and leads the pair round the car, hooks the evener on
 * at the other end, climbs back onto that platform and takes the reins in his left hand again. The
 * conductor walks through the car the other way. The pair draws by its traces on swingletrees and
 * an evener hooked to the drawbar under each dash (the car is double-ended: a pole, bolted to one
 * end, could not be changed over); unhooked, the evener hangs behind them on the traces.
 *
 * The plan is in the frame of the way the car will leave (z along it, x to its left; the car's
 * middle at 0), as teamRoundPath's is. `lineEndPlan(car)` returns { total (s), team (teamRound),
 * at(t, span) }: what the stand looks like t seconds into a stand of `span` seconds (the steps
 * close up when the stand is shorter than `total` plus a second):
 *   driver   { z, x, deck (1 on the platform, 0 on the ground), dz, dx (his facing), walking,
 *              crouch, hold: { side, from, to, f } (HOLDS keys), reinHand ('l' or 'r', or a blend
 *              { from, to, f }) }
 *   team     { u } along teamRound (0 before he leads them off, 1 once in at the other end)
 *   evener   { from, to, f }: each 'came' (hooked at the end the car came in by), 'hand', 'trail'
 *            (hanging behind the pair), 'leave' (hooked at the other end)
 *   reinsOverDash  1 while he holds them from the platform, 0 from the ground
 *   conductor  f (0..1) of his walk through the car (crewChange), and `turn` (0..1) of his turn
 *              from the way the car came to the way it will leave, once at his new place
 * Plain arithmetic, so the tests run it without three.js. Reconstructed (L-1871-horse-car-line-ends-3553).
 */
export const LINE_END = Object.freeze({ walk_m_s: 1.25, lead_m_s: 1.2, lead_x_m: .62, lead_ahead_m: 1.15, turn_s: .75,
  brake_s: .9, step_s: .9, hitch_s: 2.5, reins_s: .9, hook_y_m: .66, trail_y_m: .42 });
/** The driver's hands at a line end (human-actions.js setCarry, figure frame: +x his left, +y up, +z ahead). */
export const HOLDS = Object.freeze({
  reins: REINS_HOLD,
  hangL: Object.freeze({ side: 'l', wrist_from_shoulder: [0.19, -0.55, 0.05], elbow_pole: [0.7, -0.1, -0.7], fingers: [0.05, -1, 0.1], palm: [-1, 0, 0], curl: 0.7 }),
  hangR: Object.freeze({ side: 'r', wrist_from_shoulder: [-0.19, -0.55, 0.05], elbow_pole: [-0.7, -0.1, -0.7], fingers: [-0.05, -1, 0.1], palm: [1, 0, 0], curl: 0.7 }),
  carry: Object.freeze({ side: 'r', wrist_from_shoulder: [-0.13, -0.46, 0.2], elbow_pole: [-0.7, -0.15, -0.7], fingers: [-0.1, -0.45, 0.89], palm: [0.95, 0.2, 0], curl: 0.9 }),
  reach: Object.freeze({ side: 'r', wrist_from_shoulder: [-0.05, -0.42, 0.4], elbow_pole: [-0.75, -0.2, -0.6], fingers: [0, -0.65, 0.76], palm: [0.95, 0, 0.1], curl: 0.85 }),
  lead: Object.freeze({ side: 'r', wrist_from_shoulder: [-0.36, -0.2, 0.34], elbow_pole: [-0.6, -0.55, -0.55], fingers: [-0.35, 0.05, 0.94], palm: [0.55, 0.75, 0], curl: 0.9 }),
});
/** A hold `f` of the way from HOLDS[a] to HOLDS[b] (one side), as setCarry takes it. */
export function blendHold(a, b, f) {
  const A = HOLDS[a], B = HOLDS[b];
  if (!A || !B) return null;
  if (f <= 0 || A === B) return A;
  if (f >= 1) return B;
  const mix = (p, q, norm) => { const v = p.map((x, i) => x + (q[i] - x) * f); if (!norm) return v; const L = Math.hypot(...v) || 1; return v.map(x => x / L); };
  return { side: B.side, wrist_from_shoulder: mix(A.wrist_from_shoulder, B.wrist_from_shoulder), elbow_pole: mix(A.elbow_pole, B.elbow_pole, true),
    fingers: mix(A.fingers, B.fingers, true), palm: mix(A.palm, B.palm, true), curl: A.curl + (B.curl - A.curl) * f };
}

export function lineEndPlan(car) {
  const L = LINE_END, hw = car.width_m / 2, half = car.horse_half_spacing_m, ahead = car.horse_ahead_m;
  const Z0 = car.body_m / 2 + car.platform_m, dZ = car.body_m / 2 + car.platform_m * .48, pZ = car.body_m / 2 + car.platform_m * .5;
  const team = teamRoundPath(ahead);
  // the leader: at the near horse's head, on its left (the outside of the turn), as the pair goes
  // round; where the pair swings in to the drawbar at the far end he goes on before them, on a line of
  // his own out to stand before the near horse's head (beside the head there, he would have to walk
  // backwards as it swung towards him and across again)
  const sIn = Math.max(-ahead + .5, ahead - 2.5);
  const SIDE_A = L.lead_ahead_m, SIDE_B = half + L.lead_x_m, FRONT_A = 2.05, FRONT_B = .5;
  const sideOf = u => { const p = team(u); return { z: p.z + p.dz * SIDE_A - p.dx * SIDE_B, x: p.x + p.dx * SIDE_A + p.dz * SIDE_B, dz: p.dz, dx: p.dx }; };
  const N = 320, M = team.metres;
  let uS = 1;
  for (let k = N; k >= N / 2; k--) if (team(k / N).z < sIn - 1.6) { uS = k / N; break; }
  const A = sideOf(uS), B = { z: ahead + FRONT_A, x: FRONT_B }, AB = Math.hypot(B.z - A.z, B.x - A.x);
  const c1 = { z: A.z + A.dz * AB * .75, x: A.x + A.dx * AB * .75 }, c2 = { z: B.z - AB * .25, x: B.x };
  const bez = t => { const m = 1 - t; return { z: m * m * m * A.z + 3 * m * m * t * c1.z + 3 * m * t * t * c2.z + t * t * t * B.z, x: m * m * m * A.x + 3 * m * m * t * c1.x + 3 * m * t * t * c2.x + t * t * t * B.x }; };
  const smoothPts = Array.from({ length: N + 1 }, (_, k) => (k / N <= uS ? sideOf(k / N) : bez(1 - (1 - (k / N - uS) / (1 - uS)) ** 1.5)));
  const us = [0], ds = [0];
  // the pace: his walk, or the pair's where they go further than he does (never faster than a walk)
  for (let k = 1; k <= N; k++) { us.push(k / N); ds.push(ds[k - 1] + Math.max(Math.hypot(smoothPts[k].z - smoothPts[k - 1].z, smoothPts[k].x - smoothPts[k - 1].x), 1.15 * M / N)); }
  const leadLen = ds[N];
  const leaderAt = u => {
    const q = Math.min(N, Math.max(0, u * N)), k = Math.min(N - 1, Math.floor(q)), f = q - k;
    const a = smoothPts[k], b = smoothPts[k + 1], p = { z: a.z + (b.z - a.z) * f, x: a.x + (b.x - a.x) * f };
    const lo = smoothPts[Math.max(0, k - 3)], hi = smoothPts[Math.min(N, k + 4)];
    let dz = hi.z - lo.z, dx = hi.x - lo.x, D = Math.hypot(dz, dx);
    if (D < 1e-6) { const t = team(u); dz = t.dz; dx = t.dx; D = 1; }
    return { z: p.z, x: p.x, dz: dz / D, dx: dx / D };
  };
  const uAtLead = d => { d = Math.max(0, Math.min(leadLen, d)); let k = 1; while (k < N && ds[k] < d) k++; const f = (d - ds[k - 1]) / ((ds[k] - ds[k - 1]) || 1); return us[k - 1] + (us[k] - us[k - 1]) * f; };
  const P = (z, x) => ({ z, x });
  const at0 = { driver: P(-dZ, -.2), step: P(-pZ, -(hw - .3)), ground: P(-pZ, -(hw + .42)), corner: P(-(Z0 + .26), -(hw + .42)),
    hook: P(-(Z0 + .24), -(half + .42)), head: leaderAt(0) };
  const at1 = { driver: P(dZ, .2), step: P(pZ, hw - .3), ground: P(pZ, hw + .42), corner: P(Z0 + .26, hw + .42),
    hook: P(Z0 + .24, half + .42), head: leaderAt(1) };
  const poly = pts => {
    const cum = [0];
    for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.hypot(pts[k].z - pts[k - 1].z, pts[k].x - pts[k - 1].x));
    const len = cum[cum.length - 1];
    const pt = d => { d = Math.max(0, Math.min(len, d)); let k = 1; while (k < pts.length - 1 && cum[k] < d) k++; const f = (d - cum[k - 1]) / ((cum[k] - cum[k - 1]) || 1); return { z: pts[k - 1].z + (pts[k].z - pts[k - 1].z) * f, x: pts[k - 1].x + (pts[k].x - pts[k - 1].x) * f }; };
    return { len, at(f) {
      const d = f * len, a = pt(d - .4), b = pt(d + .4), p = pt(d), D = Math.hypot(b.z - a.z, b.x - a.x) || 1;
      return { z: p.z, x: p.x, dz: (b.z - a.z) / D, dx: (b.x - a.x) / D };
    } };
  };
  const walkS = len => Math.max(.6, len / L.walk_m_s);
  // the steps: [name, seconds, what each does]
  const toStep0 = poly([at0.driver, at0.step]), down0 = poly([at0.step, at0.ground]), toHook0 = poly([at0.ground, at0.corner, at0.hook]);
  const toHead0 = poly([at0.hook, P(-(ahead - .9), -(half + .6)), P(at0.head.z, at0.head.x)]);
  const toHook1 = poly([P(at1.head.z, at1.head.x), P(ahead + 1.1, half + .7), P(ahead - .8, half + .7), at1.hook]);
  const toStep1 = poly([at1.hook, at1.corner, at1.ground]), up1 = poly([at1.ground, at1.step]), toPlace1 = poly([at1.step, at1.driver]);
  const steps = [
    ['brake', L.brake_s], ['toStep', walkS(toStep0.len)], ['down', L.step_s], ['toHook', walkS(toHook0.len)], ['unhook', L.hitch_s],
    ['toHead', walkS(toHead0.len)], ['lead', leadLen / L.lead_m_s + .8], ['toHook2', walkS(toHook1.len)], ['hook', L.hitch_s],
    ['toStep2', walkS(toStep1.len)], ['up', L.step_s], ['toPlace', walkS(toPlace1.len)], ['reins', L.reins_s],
  ];
  const total = steps.reduce((s, x) => s + x[1], 0);
  const face = (dz, dx) => ({ dz, dx });
  const CAME = face(-1, 0), LEAVE = face(1, 0), TO_PX = face(0, 1), TO_NX = face(0, -1);
  // what each step looks like f (0..1) through it
  const still = (p, fc) => ({ z: p.z, x: p.x, dz: fc.dz, dx: fc.dx });
  const hitchHold = f => (f < .18 ? { side: 'r', from: 'carry', to: 'reach', f: smooth01(f / .18) } : f < .78 ? { side: 'r', from: 'reach', to: 'reach', f: 1 }
    : { side: 'r', from: 'reach', to: 'carry', f: smooth01((f - .78) / .2) });
  const carry = { side: 'r', from: 'carry', to: 'carry', f: 1 };
  const STEPS = {
    brake: f => ({ d: still(at0.driver, CAME), deck: 1, hold: f < .5 ? { side: 'l', from: 'reins', to: 'hangL', f: smooth01(f / .5) } : { side: 'r', from: 'hangR', to: 'carry', f: smooth01((f - .5) / .5) },
      reinHand: f < .4 ? 'l' : f > .6 ? 'r' : { from: 'l', to: 'r', f: smooth01((f - .4) / .2) }, ev: ['came', 'came', 0], team: 0, dash: 1 }),
    toStep: f => ({ d: toStep0.at(f), deck: 1, walking: true, hold: carry, ev: ['came', 'came', 0], team: 0, dash: 1 }),
    down: f => ({ d: { ...down0.at(f), ...TO_NX }, deck: 1 - smooth01(f), walking: true, hold: carry, ev: ['came', 'came', 0], team: 0, dash: 1 - smooth01(f) }),
    toHook: f => ({ d: toHook0.at(f), deck: 0, walking: true, hold: carry, ev: ['came', 'came', 0], team: 0, dash: 0 }),
    unhook: f => ({ d: still(at0.hook, TO_PX), deck: 0, crouch: f > .06 && f < .8, hold: hitchHold(f), team: 0, dash: 0,
      ev: f < .3 ? ['came', 'came', 0] : f < .52 ? ['came', 'hand', smooth01((f - .3) / .22)] : ['hand', 'trail', smooth01((f - .52) / .22)] }),
    toHead: f => ({ d: toHead0.at(f), deck: 0, walking: true, hold: f < .6 ? carry : { side: 'r', from: 'carry', to: 'lead', f: smooth01((f - .6) / .4) }, ev: ['trail', 'trail', 1], team: 0, dash: 0 }),
    lead: (f, dur) => {
      // eased off and in again over 0.6 s at each end
      const e = Math.min(.6, dur / 4) / dur, v = 1 / (1 - e);   // peak pace, as a share of the even pace
      const g = f < e ? v * f * f / (2 * e) : f > 1 - e ? 1 - v * (1 - f) * (1 - f) / (2 * e) : v * (f - e / 2);
      const u = uAtLead(g * leadLen), p = leaderAt(u);
      return { d: { z: p.z, x: p.x, dz: p.dz, dx: p.dx }, deck: 0, walking: f > .01 && f < .99, hold: { side: 'r', from: 'lead', to: 'lead', f: 1 }, ev: ['trail', 'trail', 1], team: u, dash: 0 };
    },
    toHook2: f => ({ d: toHook1.at(f), deck: 0, walking: true, hold: f < .35 ? { side: 'r', from: 'lead', to: 'carry', f: smooth01(f / .35) } : carry, ev: ['trail', 'trail', 1], team: 1, dash: 0 }),
    hook: f => ({ d: still(at1.hook, TO_NX), deck: 0, crouch: f > .06 && f < .8, hold: hitchHold(f), team: 1, dash: 0,
      ev: f < .26 ? ['trail', 'trail', 1] : f < .48 ? ['trail', 'hand', smooth01((f - .26) / .22)] : ['hand', 'leave', smooth01((f - .48) / .22)] }),
    toStep2: f => ({ d: toStep1.at(f), deck: 0, walking: true, hold: carry, ev: ['leave', 'leave', 1], team: 1, dash: 0 }),
    up: f => ({ d: { ...up1.at(f), ...TO_NX }, deck: smooth01(f), walking: true, hold: carry, ev: ['leave', 'leave', 1], team: 1, dash: smooth01(f) }),
    toPlace: f => ({ d: toPlace1.at(f), deck: 1, walking: true, hold: carry, ev: ['leave', 'leave', 1], team: 1, dash: 1 }),
    reins: f => ({ d: still(at1.driver, LEAVE), deck: 1, hold: f < .5 ? { side: 'r', from: 'carry', to: 'hangR', f: smooth01(f / .5) } : { side: 'l', from: 'hangL', to: 'reins', f: smooth01((f - .5) / .5) },
      reinHand: f < .4 ? 'r' : f > .6 ? 'l' : { from: 'r', to: 'l', f: smooth01((f - .4) / .2) }, ev: ['leave', 'leave', 1], team: 1, dash: 1 }),
  };
  const headingOf = (name, f, dur) => STEPS[name](f, dur).d;
  return {
    total, team, leadLen, steps: steps.map(([name, s]) => ({ name, s })), leaderAt,
    at(t, span = total + 1) {
      const k = Math.min(1, Math.max(.4, (span - 1) / total));   // a short stand: the steps close up
      let start = 0, i = 0;
      for (; i < steps.length - 1 && t >= start + steps[i][1] * k; i++) start += steps[i][1] * k;
      const [name, s] = steps[i], dur = s * k, f = Math.min(1, Math.max(0, (t - start) / dur));
      const r = STEPS[name](f, dur);
      // his facing turns from the last step's to where this one has him facing once he has turned,
      // never in one frame, and the one way round for the whole turn
      let { dz, dx } = r.d;
      const turnS = Math.min(L.turn_s, dur), into = (t - start) / turnS;
      if (i > 0 && into < 1) {
        const prev = headingOf(steps[i - 1][0], 1, steps[i - 1][1] * k), then = headingOf(name, Math.min(1, turnS / dur), dur), w = smooth01(Math.max(0, into));
        const a0 = Math.atan2(prev.dx, prev.dz), a1 = Math.atan2(then.dx, then.dz);
        let diff = ((((a1 - a0) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
        if (diff < -Math.PI + 1e-6) diff = Math.PI;
        // and where the step's own way bends meanwhile, it carries on from there
        const bend = ((((Math.atan2(dx, dz) - a1) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
        const a = a0 + diff * w + bend * w;
        dz = Math.cos(a); dx = Math.sin(a);
      }
      const cStart = (L.brake_s + .6) * k, cDur = 8 * k;
      const cf = smooth01((t - cStart) / cDur);
      return {
        step: name, k,
        driver: { z: r.d.z, x: r.d.x, dz, dx, deck: r.deck, walking: !!r.walking, crouch: !!r.crouch, hold: r.hold, reinHand: r.reinHand ?? 'r' },
        team: { u: r.team }, evener: { from: r.ev[0], to: r.ev[1], f: r.ev[2] }, reinsOverDash: r.dash,
        conductor: { f: cf, turn: smooth01((t - cStart - cDur) / (L.turn_s * 1.4 * k)) },
      };
    },
  };
}

// ---- the car -------------------------------------------------------------------------------

/** Kevin, 2026-12-25: the end doors of the car the visitor walks about in: half its width, and its head over the rail. */
export const CAR_DOOR = Object.freeze({ half_m: .31, top_m: 2.36 });
/** The floor of a horse car a visitor may walk (ride-walk.js floors: r to the car's right, f along its +z end), clear of
 *  its benches, its end walls and its dashes by half a body: the gangway, the two doorways, the two platforms. */
export function carFloors(car) {
  const hw = car.width_m / 2, b = car.body_m / 2, p = b + car.platform_m, out = [[-(hw - .62), -(b - .2), hw - .62, b - .2]];
  for (const s of [-1, 1]) {
    const f = (a, c) => [Math.min(s * a, s * c), Math.max(s * a, s * c)];
    const [d0, d1] = f(b - .3, b + .3), [q0, q1] = f(b + .2, p - .2);
    out.push([-.15, d0, .15, d1], [-(hw - .33), q0, hw - .33, q1]);
  }
  return out;
}
/** The car's shape (x across, y up from the rail, z forward), in the company's colours. `wheels: false`
 *  leaves the wheelsets out for a running car, which turns its own (carWheelsetGeometry). */
export function carGeometry(car, livery, gauge_m = 1.435, { wheels = true, open = false } = {}) {
  const parts = [];
  const C = k => new THREE.Color(k);
  const body = C(livery.body), panel = C(livery.panel), trim = C(livery.trim), glass = C('#1a1e21'),
    iron = C('#262422'), roof = C('#5d5a54'), wood = C('#4a3a2a'), brass = C('#8f7a45');
  const box = (w, h, d, x, y, z, color, { ry = 0 } = {}) => {
    const g = new THREE.BoxGeometry(w, h, d);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z); paint(g, color); parts.push(g);
  };
  // the 1871 smooth sweep, round 3 (2026-12-24): the roof, its hoods and the dashes are bent sheets, lit as the curves they
  // are; paid for by faces nobody sees (the panes' and deck lights' backs), so the car costs less than it did at every tier.
  // A sheet's outward side is (along its rows) x (along its columns).
  const sheet = (rows, color) => {
    const g = new THREE.BufferGeometry(), n = rows[0].length, idx = [];
    g.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(2), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(rows.length * n * 2), 2));
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = a + n; idx.push(a, b, b + 1, a, b + 1, a + 1); }
    g.setIndex(idx); g.computeVertexNormals(); paint(g, color); parts.push(g);
  };
  /** One upright face on the side s at x, h high and d long about (y, z). */
  const pane = (s, x, y, z, h, d, color) => sheet([[[x, y - h / 2, z + s * d / 2], [x, y + h / 2, z + s * d / 2]], [[x, y - h / 2, z - s * d / 2], [x, y + h / 2, z - s * d / 2]]], color);
  const cyl = (r, len, x, y, z, color, axis = 'x', seg = 14) => {
    const g = new THREE.CylinderGeometry(r, r, len, seg);
    if (axis === 'x') g.rotateZ(Math.PI / 2); else if (axis === 'z') g.rotateX(Math.PI / 2);
    g.translate(x, y, z); paint(g, color); parts.push(g);
  };
  const paint = (g, color) => {
    const n = g.getAttribute('position').count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = color.r; a[i * 3 + 1] = color.g; a[i * 3 + 2] = color.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    if (g.index) { const ng = g.toNonIndexed(); g.copy(ng); }
  };
  const Lb = car.body_m, P = car.platform_m, W = car.width_m, hw = W / 2;
  const r = car.wheel_d_m / 2, wb = car.wheelbase_m / 2, gx = gauge_m / 2;
  // running gear: the axle boxes; the wheelsets (wheels: true) for a still picture
  for (const z of [-wb, wb]) {
    if (wheels) { const g = carWheelsetGeometry(car, livery, gauge_m); g.deleteAttribute('_confidence'); g.translate(0, r, z); parts.push(g); }
    for (const x of [-gx - .1, gx + .1]) box(.1, .22, .34, x, r + .08, z, iron);
  }
  box(W - .16, .14, Lb + .1, 0, .71, 0, trim);                       // sills and floor
  // the body: lower panels, belt rail, window posts and glass, header
  const yLow = .78, yBelt = 1.46, yWin = 1.52, yHead = 2.28, yLetter = 2.34, yEave = 2.6;
  for (const s of [-1, 1]) {
    box(.05, yBelt - yLow, Lb, s * hw, (yLow + yBelt) / 2, 0, panel);
    box(.07, .05, Lb + .02, s * (hw + .01), yBelt + .025, 0, trim);
    box(.06, .12, Lb + .02, s * (hw + .005), yLow + .06, 0, trim);    // the rocker moulding
    const n = car.windows, post = .1, end = .16, ww = (Lb - 2 * end - (n - 1) * post) / n;
    box(.035, yWin - yBelt, Lb, s * (hw - .005), (yBelt + yWin) / 2, 0, body);
    for (let i = 0; i <= n; i++) {
      const z = -Lb / 2 + end + i * (ww + post) - post / 2;
      const w = i === 0 || i === n ? end + post / 2 : post;
      const zc = i === 0 ? -Lb / 2 + w / 2 : i === n ? Lb / 2 - w / 2 : z;
      box(.05, yHead - yWin, w, s * hw, (yWin + yHead) / 2, zc, body);
    }
    for (let i = 0; i < n; i++) {
      const zc = -Lb / 2 + end + i * (ww + post) + ww / 2;
      pane(s, s * (hw - .02), (yWin + yHead) / 2, zc, yHead - yWin, ww, glass);
      box(.04, .035, ww, s * (hw - .01), yWin + (yHead - yWin) * .62, zc, body);   // the sash's meeting rail
    }
    box(.05, yLetter - yHead, Lb, s * hw, (yHead + yLetter) / 2, 0, body);
    box(.05, yEave - yLetter, Lb, s * hw, (yLetter + yEave) / 2, 0, trim);       // under the letter board
    box(.09, .06, Lb + 2 * P * .92, s * (hw + .03), yEave + .03, 0, trim);       // the cornice, out over the hoods
  }
  // the ends: wall, door, two windows
  for (const s of [-1, 1]) {
    const z = s * Lb / 2;
    if (open) {
      // Kevin, 2026-12-25 ("walk around the car"): the car the visitor is in has its end doors slid back and
      // its end windows clear, so there is a way through it from platform to platform
      const D = CAR_DOOR.half_m, X = [[-hw, -.93, 0], [-.51, -D, 0], [D, .51, 0], [.93, hw, 0], [-.93, -.51, 1], [.51, .93, 1]];
      for (const [x0, x1, win] of X) {
        const w = x1 - x0, x = (x0 + x1) / 2;
        box(w, yBelt - yLow, .05, x, (yLow + yBelt) / 2, z, panel);
        if (!win) { box(w, yEave - yBelt, .05, x, (yBelt + yEave) / 2, z, body); continue; }
        box(w, yWin - yBelt, .05, x, (yBelt + yWin) / 2, z, body);
        box(w, yEave - yHead, .05, x, (yHead + yEave) / 2, z, body);
      }
      box(2 * D, yEave - CAR_DOOR.top_m, .05, 0, (CAR_DOOR.top_m + yEave) / 2, z, body);
      box(2 * D + 1.3, .05, .04, D, CAR_DOOR.top_m + .02, z - s * .05, iron);     // the rail it runs on
      const xd = 2 * D + .03, zd = z - s * .05;                                    // the door, slid along inside the end wall
      box(2 * D, .68, .025, xd, .82 + .34, zd, wood); box(2 * D, .16, .025, xd, CAR_DOOR.top_m - .1, zd, wood);
      for (const t of [-1, 1]) box(.07, .72, .025, xd + t * (D - .035), 1.84, zd, wood);
      continue;
    }
    box(W, yBelt - yLow, .05, 0, (yLow + yBelt) / 2, z, panel);
    box(W, yEave - yBelt, .05, 0, (yBelt + yEave) / 2, z, body);
    box(.62, 1.5, .02, 0, .82 + .75, z + s * .03, wood);                       // the door
    box(.5, .68, .02, 0, 1.9, z + s * .045, glass);                             // its light
    for (const x of [-.72, .72]) box(.42, yHead - yWin, .02, x, (yWin + yHead) / 2, z + s * .03, glass);
  }
  // the roof: a low arch from the eaves to the clerestory, the clerestory's deck lights, its roof
  const RL = Lb + 2 * P * .92, cx = .7, yC = 2.84, yCT = 3.08;
  const CL = Lb - .2, zr = RL / 2, z0 = CL / 2 + .02, xt = cx + .02;
  const bend = (x0, y0, x1, y1, n) => Array.from({ length: n + 1 }, (_, k) => [x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * Math.sin(k / n * Math.PI / 2)]);
  const run = (pts, za, zb, dy = 0) => pts.map(([x, y]) => [[x, y + dy, za], [x, y + dy, zb]]);
  for (const s of [-1, 1]) {
    const side = bend(s * (hw + .06), yEave + .06, s * cx, yC, 6); if (s > 0) side.reverse();   // from -x to +x
    sheet(run(side, zr, -zr, .02), roof); sheet(run(side, -zr, zr, -.02), roof);
    for (const t of [-1, 1]) sheet(side.map(([x, y]) => [[x, y - t * .02, t * zr], [x, y + t * .02, t * zr]]), roof);
    pane(s, s * (hw + .06), yEave + .06, 0, .04, RL, roof);
  }
  const top = [...bend(-xt, yCT + .02, 0, yCT + .12, 4), ...bend(xt, yCT + .02, 0, yCT + .12, 4).slice(0, -1).reverse()];
  sheet(run(top, z0, -z0), roof);
  for (const s of [-1, 1]) {
    pane(s, s * (cx + .02), (yC + yCT) / 2, 0, yCT - yC, CL, body);
    for (let i = 0; i < 8; i++) pane(s, s * (cx + .025), (yC + yCT) / 2, -CL / 2 + .3 + i * (CL - .6) / 7, .13, .34, glass);
    // the clerestory's ends sweep down to the hoods: level off its roof, level again over the platform's end
    const cols = [0, 1, 2, 3, 4, 5].map(k => {
      const u = k / 5, q = .5 + .5 * Math.cos(Math.PI * u);
      return top.map(([x, y]) => [x, yC + .02 + (y - yC - .02) * (q + (1 - q) * .25), s * (z0 + (zr - z0) * u)]);
    });
    const o = s > 0 ? cols.slice().reverse() : cols;
    sheet(top.map((_, i) => o.map(c => c[i])), roof);
    for (const t of [0, top.length - 1]) {                                      // its cheeks, down to the deck
      const cheek = cols.map(c => [[c[t][0], yC - .02, c[t][2]], c[t]]);
      sheet(s * (t ? 1 : -1) > 0 ? cheek.reverse() : cheek, roof);
    }
    const lip = cols[5].map(p => [[p[0], yC - .02, p[2]], p]);
    sheet(s > 0 ? lip : lip.reverse(), roof);
    sheet([[[-xt, yC - .02, s * Lb / 2 - .1], [-xt, yC - .02, s * zr]], [[xt, yC - .02, s * Lb / 2 - .1], [xt, yC - .02, s * zr]]].map(q => (s > 0 ? q : q.reverse())), roof);   // the hood's ceiling
  }
  box(1.42, .05, CL + .04, 0, yCT, 0, body);
  // Kevin, 2026-12-09 ("I am not sure you would see through the top of it like that, transparent
  // nothing there"): the car's ends are closed above the eaves, the end wall carried up under the
  // roof's arch to the hood, and the clerestory's end under its own roof, so nobody sees the sky
  // through a car from behind it (before, the ends were open from the eaves to the clerestory roof)
  const slab = (pts, z, color) => {
    const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: .04, bevelEnabled: false, steps: 1, curveSegments: 1 });
    g.translate(0, 0, z - .02); paint(g, color); parts.push(g);
  };
  const archPts = (x0, y0, x1, y1, steps = 6) => Array.from({ length: steps + 1 }, (_, k) => {
    const f = k / steps;
    return [x0 + (x1 - x0) * f, y0 + (y1 - y0) * Math.sin(f * Math.PI / 2)];
  });
  const side = archPts(hw, yEave + .05, cx, yC - .01);
  const yHood = yC + .09;   // up behind the hood's ceiling
  const bulkhead = [[-hw, yEave - .01], [hw, yEave - .01], ...side, [cx, yHood], [-cx, yHood], ...side.slice().reverse().map(([x, y]) => [-x, y])];
  for (const s of [-1, 1]) slab(bulkhead, s * Lb / 2, body);
  if (open) {
    // inside: a bench down each side under the windows, its back to them, the poles and straps over the
    // gangway and a lamp at each end (reconstructed: L-ride-walk)
    const L = Lb - .9, cloth = C('#6e3a2c'), slat = C('#7d5c3a'), lampGlass = C('#d9c48c');
    // the ceiling, painted as the ends are, up to the clerestory; its sides and their deck lights, and its ends
    const sky = C('#b9c8c2');
    for (const s of [-1, 1]) {
      const curve = bend(s * hw, yEave + .02, s * cx, yC - .04, 6); if (s > 0) curve.reverse();
      sheet(run(curve, -Lb / 2 + .03, Lb / 2 - .03), body);
      pane(-s, s * cx, (yC + yCT) / 2 - .02, 0, yCT - yC + .06, Lb, body);
      for (let i = 0; i < 8; i++) pane(-s, s * (cx - .006), (yC + yCT) / 2, -CL / 2 + .3 + i * (CL - .6) / 7, .13, .34, sky);
      box(2 * cx + .04, yCT - yC + .06, .04, 0, (yC + yCT) / 2, s * (CL / 2), body);
    }
    for (const s of [-1, 1]) {
      const xw = s * (hw - .03), at = d => xw - s * d;
      box(.42, .05, L, at(.21), 1.21, 0, cloth);
      box(.4, .03, L, at(.21), 1.17, 0, slat);
      box(.03, .36, L, at(.36), .97, 0, slat);
      box(.05, .3, L, at(.03), 1.32, 0, cloth);
      for (const z of [-L / 2, L / 2]) box(.44, .5, .03, at(.22), 1.05, z, slat);
      cyl(.014, L, s * .5, 2.42, 0, brass, 'z', 6);
      for (let z = -L / 2 + .35; z < L / 2; z += .55) { box(.02, .2, .035, s * .5, 2.32, z, iron); box(.02, .02, .12, s * .5, 2.21, z, iron); }
    }
    for (const z of [-L / 2 + .2, L / 2 - .2]) { cyl(.01, .2, 0, 2.95, z, brass, 'y', 6); cyl(.06, .16, 0, 2.78, z, lampGlass, 'y', 10); cyl(.075, .02, 0, 2.87, z, brass, 'y', 10); }
  }
  // the platforms: floor, dashboard, step, brake staff, the hood's posts and the end grab rails
  for (const s of [-1, 1]) {
    const z0 = s * Lb / 2, z1 = s * (Lb / 2 + P);
    box(W - .22, .08, P, 0, .68, (z0 + z1) / 2, wood);
    // the dash, one sheet bent round the platform's corners, and the rail along its top
    const xd = hw - .13, rd = .17, bent = (off) => {
      const out = [[-xd + off, z1 - s * .35]];
      for (const x of [-1, 1]) for (let k = 0; k <= 4; k++) {
        const a = (x < 0 ? k : 4 - k) / 4 * Math.PI / 2;
        out.push([x * (xd - rd + (rd - off) * Math.cos(a)), z1 + s * (.02 - rd + (rd - off) * Math.sin(a))]);
      }
      out.push([xd - off, z1 - s * .35]);
      return s > 0 ? out : out.reverse();
    };
    const dash = (pts, ya, yb, color) => sheet(pts.map(([x, z]) => [[x, ya, z], [x, yb, z]]), color);
    dash(bent(0), .72, 1.58, panel); dash(bent(.035).reverse(), .72, 1.58, panel);
    const rail = [[-.012, 1.575], [-.004, 1.612], [.039, 1.612], [.047, 1.575]].map(([off, y]) => bent(off).map(([x, z]) => [x, y, z]));
    sheet(rail[0].map((_, i) => rail.map(c => c[i])), brass);
    for (const e of [0, 11]) sheet((e ? [0, 1] : [1, 0]).map(k => [.72, 1.58].map(y => { const [x, z] = bent(k * .035)[e]; return [x, y, z]; })), panel);
    for (const x of [-1, 1]) {
      // the step: an iron tread hung on two straps under the platform's side, 0.4 m up
      box(.2, .03, .42, x * (hw - .02), .4, (z0 + z1) / 2, iron);
      for (const dz of [-.18, .18]) box(.025, .26, .03, x * (hw - .1), .53, (z0 + z1) / 2 + dz, iron);
      cyl(.018, 1.9, x * (hw - .1), .72 + .95, z0 + s * .04, brass, 'y', 8);    // the grab rail
    }
    cyl(.016, 1.05, .55, .72 + .52, z1 - s * .22, iron, 'y', 6);                // the brake staff
    cyl(.12, .025, .55, 1.27, z1 - s * .22, iron, 'y', 18);                     // its wheel
    cyl(.035, .3, 0, .62, z1 + s * .12, iron, 'z', 6);                          // the drawbar
  }
  const merged = mergeGeometries(parts.map(g => (g.index ? g.toNonIndexed() : g)), false);
  for (const g of parts) g.dispose();
  merged.setAttribute('_confidence', new THREE.BufferAttribute(new Float32Array(merged.getAttribute('position').count).fill(1), 1));
  merged.computeBoundingSphere();
  return merged;
}

/**
 * One of the car's two wheelsets on its own, its axle on x through the origin, so a running car
 * turns them as it goes (Kevin, 2026-12-06: "the chicago city railway the wheels dont rotate"):
 * the two spoked wheels (the owner, 2026-12-04), their hubs in the company's trim, and the axle.
 */
export function carWheelsetGeometry(car, livery, gauge_m = 1.435, { fine = false } = {}) {
  const parts = [], r = car.wheel_d_m / 2, gx = gauge_m / 2;
  const iron = new THREE.Color('#262422'), trim = new THREE.Color(livery.trim);
  const paint = (g, color) => {
    if (g.index) { const ng = g.toNonIndexed(); g.copy(ng); }
    if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
    const n = g.getAttribute('position').count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = color.r; a[i * 3 + 1] = color.g; a[i * 3 + 2] = color.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); parts.push(g);
  };
  for (const x of [-gx, gx]) {
    // `fine` (the 1871 smooth sweep, 2026-12-20; Full and Balanced): the tread and hub turned in twice the sides
    paint(spokedWheelGeometry(r, .07, { spokes: 8, seg: fine ? 28 : 14, hubSides: fine ? 12 : 6 }).translate(x, 0, 0), iron);
    paint(new THREE.CylinderGeometry(r * .2, r * .2, .1, fine ? 16 : 8).rotateZ(Math.PI / 2).translate(x, 0, 0), trim);
  }
  paint(new THREE.CylinderGeometry(.045, .045, gauge_m + .1, 6).rotateZ(Math.PI / 2), iron);
  const merged = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  merged.setAttribute('_confidence', new THREE.BufferAttribute(new Float32Array(merged.getAttribute('position').count).fill(1), 1));
  merged.computeBoundingSphere();
  return merged;
}

/** The car's lettering: the company on each letter board, the route on each dash. */
export function letteringGeometry(car) {
  const Lb = car.body_m, P = car.platform_m, hw = car.width_m / 2;
  const quads = [];
  const quad = (x, y, z, w, h, ry, v0, v1) => {
    const g = new THREE.PlaneGeometry(w, h);
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) > .5 ? v1 : v0);
    g.rotateY(ry); g.translate(x, y, z); quads.push(g);
  };
  for (const s of [-1, 1]) quad(s * (hw + .028), 2.47, 0, Lb - .3, .2, s * Math.PI / 2, .5, 1);
  for (const s of [-1, 1]) quad(0, 1.28, s * (Lb / 2 + P + .023), car.width_m - .5, .34, s > 0 ? 0 : Math.PI, 0, .5);
  const g = mergeGeometries(quads, false);
  for (const q of quads) q.dispose();
  g.setAttribute('_confidence', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(1), 1));
  return g;
}

/**
 * T-3898: Parmelee's omnibus (the file's `omnibus`: x across, y up from the road, z forward), in the
 * line's colours: a long closed body on four wheels, larger behind, entered by a door and step at the
 * back; five windows a side over a panel; a low arched roof with a baggage rail; the driver's box seat
 * at the front of the roof with its footboard and dash before it.
 */
export function omnibusGeometry(bus, livery, { wheels = true } = {}) {
  const parts = [];
  const C = k => new THREE.Color(k);
  const body = C(livery.body), panel = C(livery.panel), trim = C(livery.trim), glass = C('#1a1e21'),
    iron = C('#262422'), roof = C('#4f4c47'), wood = C('#4a3a2a'), brass = C('#8f7a45'), wheelC = C(livery.panel);
  const paint = (g, color) => {
    const n = g.getAttribute('position').count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = color.r; a[i * 3 + 1] = color.g; a[i * 3 + 2] = color.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    if (g.index) { const ng = g.toNonIndexed(); g.copy(ng); }
  };
  const box = (w, h, d, x, y, z, color, { rx = 0 } = {}) => {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rx) g.rotateX(rx);
    g.translate(x, y, z); paint(g, color); parts.push(g);
  };
  const cyl = (r, len, x, y, z, color, axis = 'x', seg = 14) => {
    const g = new THREE.CylinderGeometry(r, r, len, seg);
    if (axis === 'x') g.rotateZ(Math.PI / 2); else if (axis === 'z') g.rotateX(Math.PI / 2);
    g.translate(x, y, z); paint(g, color); parts.push(g);
  };
  const wheel = (d, x, z) => {
    const r = d / 2;
    const tyre = new THREE.TorusGeometry(r - .03, .035, 6, 22); tyre.rotateY(Math.PI / 2); tyre.translate(x, r, z); paint(tyre, iron); parts.push(tyre);
    cyl(r * .18, .14, x, r, z, wheelC, 'x', 10);                                  // the hub
    for (let k = 0; k < 12; k++) {                                                // the spokes
      const a = k * Math.PI / 6, g = new THREE.BoxGeometry(.035, r - .08, .03);
      g.translate(0, (r - .08) / 2, 0); g.rotateX(a); g.translate(x, r, z); paint(g, wheelC); parts.push(g);
    }
  };
  const L = bus.body_m, W = bus.width_m, hw = W / 2, y0 = bus.floor_m, yE = bus.eaves_m, yR = bus.roof_m;
  const [df, dr] = bus.wheel_d_m, zf = bus.wheelbase_m / 2 - .05, zr = -bus.wheelbase_m / 2 - .05, tx = bus.track_m / 2;
  // running gear: the axles, the wheels (the front pair under the body's front, the hind pair outside it)
  // T-3978: drawn here only for a still picture; a running omnibus turns its own (omnibusWheelGeometry)
  if (wheels) for (const x of [-tx, tx]) { wheel(dr, x, zr); wheel(df, x * .82, zf); }
  cyl(.04, bus.track_m + .1, 0, dr / 2, zr, iron, 'x', 6);
  cyl(.04, bus.track_m * .82 + .1, 0, df / 2, zf, iron, 'x', 6);
  // T-4949: seat each member on its axle and let it into the sill by 1 cm.
  const sill = y0 - .08, front = df / 2, rear = dr / 2 - .02;
  box(.9, sill - front, .5, 0, (front + sill) / 2, zf, wood);
  for (const x of [-.55, .55]) box(.07, sill - rear, 1, x, (rear + sill) / 2, zr, iron);
  box(W - .1, .1, L, 0, y0 - .04, 0, trim);                                       // the floor and sills
  // the sides: lower panel, belt, window posts and glass, letter board, eaves moulding
  const yBelt = 1.45, yHead = 2.0, n = bus.windows, end = .2, post = .09, ww = (L - 2 * end - (n - 1) * post) / n;
  for (const sx of [-1, 1]) {
    box(.05, yBelt - y0, L, sx * hw, (y0 + yBelt) / 2, 0, panel);
    box(.07, .05, L + .02, sx * (hw + .01), yBelt + .02, 0, trim);
    for (let i = 0; i <= n; i++) {
      const w = i === 0 || i === n ? end + post / 2 : post;
      const zc = i === 0 ? -L / 2 + w / 2 : i === n ? L / 2 - w / 2 : -L / 2 + end + i * (ww + post) - post / 2;
      box(.05, yHead - yBelt, w, sx * hw, (yBelt + yHead) / 2, zc, body);
    }
    for (let i = 0; i < n; i++) box(.02, yHead - yBelt - .06, ww, sx * (hw - .02), (yBelt + yHead) / 2, -L / 2 + end + i * (ww + post) + ww / 2, glass);
    box(.05, yE - yHead, L, sx * hw, (yHead + yE) / 2, 0, body);                  // the letter board
    box(.08, .05, L + .1, sx * (hw + .02), yE + .02, 0, trim);                    // the eaves moulding
  }
  // the back: the door with its light, the step below it, the grab handles; the front wall
  box(W, yE - y0, .05, 0, (y0 + yE) / 2, -L / 2, panel);
  box(.68, 1.5, .03, 0, y0 + .75, -L / 2 - .03, wood);
  box(.5, .55, .02, 0, y0 + 1.15, -L / 2 - .05, glass);
  box(.7, .04, .32, 0, .42, -L / 2 - .18, iron);                                   // the step
  for (const dx of [-.3, .3]) box(.03, .4, .03, dx, .6, -L / 2 - .05, iron);
  for (const dx of [-.42, .42]) cyl(.015, 1.3, dx, y0 + .8, -L / 2 - .06, brass, 'y', 6);
  box(W, yE - y0, .05, 0, (y0 + yE) / 2, L / 2, body);
  box(W - .3, .5, .02, 0, yHead - .25, L / 2 + .03, glass);
  // the roof, a low arch, and the baggage rail round it on posts
  for (let k = 0; k < 4; k++) {
    const f0 = k / 4, f1 = (k + 1) / 4, ax = hw * (1 - f0), bx = hw * (1 - f1);
    const ay = yE + (yR - yE) * Math.sin(f0 * Math.PI / 2), by = yE + (yR - yE) * Math.sin(f1 * Math.PI / 2);
    for (const sx of [-1, 1]) {
      const xa = sx * ax, xb = sx * bx;
      const g = new THREE.BoxGeometry(Math.hypot(xb - xa, by - ay) + .01, .04, L + .12);
      g.rotateZ(Math.atan2(by - ay, xb - xa)); g.translate((xa + xb) / 2, (ay + by) / 2, 0); paint(g, roof); parts.push(g);
    }
  }
  // Follow the first flat section of the arch at the post centre.
  const inset = .12, yRail = yR + .2;
  const foot = yE + (yR - yE) * Math.sin(Math.PI / 8) * inset / (hw / 4);
  for (const sx of [-1, 1]) {
    const x = sx * (hw - inset);
    box(.03, .03, L - .3, x, yRail, -.15, iron);
    for (let i = 0; i < 6; i++) box(.025, yRail - foot, .025, x, (foot + yRail) / 2, -L / 2 + .2 + i * (L - .7) / 5, iron);
  }
  box(W - 2 * inset, .03, .03, 0, yRail, -L / 2 + .05, iron);
  // the driver's box at the front of the roof: the seat, its back rail, the footboard and the dash
  const yBox = bus.box_m, zBox = L / 2 - .35;
  box(W - .3, yBox - yR + .05, .55, 0, (yR + yBox) / 2 - .02, zBox, body);
  box(W - .26, .06, .62, 0, yBox - .03, zBox, wood);                               // the cushion's board
  box(W - .3, .3, .04, 0, yBox + .15, zBox - .3, trim);                            // the seat's back rail
  box(W - .3, .05, .55, 0, yE - .05, L / 2 + .3, wood);                            // the footboard, out over the front
  box(W - .3, .62, .04, 0, yE + .24, L / 2 + .58, panel, { rx: -.25 });            // the dash
  for (const sx of [-1, 1]) box(.035, .6, .5, sx * (hw - .16), yE + .1, L / 2 + .3, iron);   // its irons
  const merged = mergeGeometries(parts.map(g => (g.index ? g.toNonIndexed() : g)), false);
  for (const g of parts) g.dispose();
  merged.setAttribute('_confidence', new THREE.BufferAttribute(new Float32Array(merged.getAttribute('position').count).fill(1), 1));
  merged.computeBoundingSphere();
  return merged;
}

/**
 * T-4141 (the owner's walkthrough, 2026-12-11: downtown "nearly empty of people, horses and carriages"):
 * a closed carriage, a hack or a private one (the file's `hacks`: x across, y up from the road, z forward),
 * in its paint: a coupe or clarence body on four wheels, smaller before; in each side a door with its drop
 * light between quarter lights over a panel, a rounded roof; the coach box over a boot before the body, its
 * seat, footboard and dash. Its wheels are omnibusWheelGeometry's, turned as it goes (omnibusWheelPlaces).
 */
export function hackGeometry(spec, livery) {
  const parts = [];
  const C = k => new THREE.Color(k);
  const body = C(livery.body), panel = C(livery.panel), trim = C(livery.trim), glass = C('#1a1e21'),
    iron = C('#262422'), roof = C('#2b2a28'), wood = C('#3e3124'), lamp = C('#8f7a45');
  const paint = (g, color) => {
    const n = g.getAttribute('position').count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = color.r; a[i * 3 + 1] = color.g; a[i * 3 + 2] = color.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    if (g.index) { const ng = g.toNonIndexed(); g.copy(ng); }
  };
  const box = (w, h, d, x, y, z, color, { rx = 0 } = {}) => {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rx) g.rotateX(rx);
    g.translate(x, y, z); paint(g, color); parts.push(g);
  };
  const cyl = (r, len, x, y, z, color, axis = 'x', seg = 12) => {
    const g = new THREE.CylinderGeometry(r, r, len, seg);
    if (axis === 'x') g.rotateZ(Math.PI / 2); else if (axis === 'z') g.rotateX(Math.PI / 2);
    g.translate(x, y, z); paint(g, color); parts.push(g);
  };
  const L = spec.body_m, zc = spec.body_z_m ?? 0, W = spec.width_m, hw = W / 2, y0 = spec.floor_m, yE = spec.eaves_m, yR = spec.roof_m;
  const [df, dr] = spec.wheel_d_m, zf = spec.wheelbase_m / 2 - .05, zr = -spec.wheelbase_m / 2 - .05, tx = spec.track_m / 2;
  const zB = zc - L / 2, zF = zc + L / 2;
  // running gear: the axles, the perch between them, the springs
  cyl(.035, spec.track_m + .1, 0, dr / 2, zr, iron, 'x', 6);
  cyl(.035, spec.track_m * .82 + .1, 0, df / 2, zf, iron, 'x', 6);
  box(.08, .07, zf - zr, 0, Math.min(df, dr) / 2 + .05, (zf + zr) / 2, wood);
  for (const x of [-.48, .48]) { box(.06, .1, .9, x, dr / 2 + .12, zr, iron); box(.06, .1, .7, x * .8, df / 2 + .12, zf, iron); }
  // the body: floor and sills, the lower panel, the belt, the door and quarter lights, the roof
  box(W - .08, .08, L, 0, y0 - .03, zc, trim);
  const yBelt = 1.08, yHead = yE - .12;
  for (const sx of [-1, 1]) {
    box(.05, yBelt - y0, L, sx * hw, (y0 + yBelt) / 2, zc, panel);
    box(.06, .04, L + .02, sx * (hw + .01), yBelt + .02, zc, trim);
    // the door, with its drop light, in the middle; a quarter light before and behind it
    const door = .72, q = (L - door - .24) / 2;
    box(.05, yHead - yBelt, .12, sx * hw, (yBelt + yHead) / 2, zB + .06, body);
    box(.05, yHead - yBelt, .12, sx * hw, (yBelt + yHead) / 2, zF - .06, body);
    box(.05, yHead - yBelt, .06, sx * hw, (yBelt + yHead) / 2, zB + .12 + q, body);
    box(.05, yHead - yBelt, .06, sx * hw, (yBelt + yHead) / 2, zF - .12 - q, body);
    box(.02, yHead - yBelt - .08, q - .06, sx * (hw - .02), (yBelt + yHead) / 2, zB + .12 + q / 2, glass);
    box(.02, yHead - yBelt - .08, q - .06, sx * (hw - .02), (yBelt + yHead) / 2, zF - .12 - q / 2, glass);
    box(.02, yHead - yBelt - .12, door - .2, sx * (hw - .02), (yBelt + yHead) / 2 + .02, zc, glass);
    box(.055, .04, door, sx * (hw + .005), yBelt - .2, zc, trim);                   // the door's handle rail
    box(.05, yE - yHead, L, sx * hw, (yHead + yE) / 2, zc, body);
    box(.07, .04, L + .06, sx * (hw + .015), yE + .01, zc, trim);                   // the eaves moulding
    box(.3, .05, .16, sx * (hw - .05), .42, zc, iron);                              // the step under the door
  }
  box(W, yE - y0, .05, 0, (y0 + yE) / 2, zB, body);                                // the back
  box(W, yE - y0, .05, 0, (y0 + yE) / 2, zF, body);                                // the front, its light behind the box
  box(W - .4, .32, .02, 0, yHead - .2, zF + .03, glass);
  for (let k = 0; k < 3; k++) {                                                     // the roof, a low curve
    const f0 = k / 3, f1 = (k + 1) / 3, ax = hw * (1 - f0), bx = hw * (1 - f1);
    const ay = yE + (yR - yE) * Math.sin(f0 * Math.PI / 2), by = yE + (yR - yE) * Math.sin(f1 * Math.PI / 2);
    for (const sx of [-1, 1]) {
      const xa = sx * ax, xb = sx * bx;
      const g = new THREE.BoxGeometry(Math.hypot(xb - xa, by - ay) + .01, .035, L + .08);
      g.rotateZ(Math.atan2(by - ay, xb - xa)); g.translate((xa + xb) / 2, (ay + by) / 2, zc); paint(g, roof); parts.push(g);
    }
  }
  // the coach box over the boot before the body: the boot, the seat and its cushion, the footboard and dash
  const zBox = spec.box_z_m, yBox = spec.box_m;
  box(W - .3, yBox - .95, .62, 0, (.95 + yBox) / 2 - .06, zBox, panel);
  box(W - .2, .06, .66, 0, yBox - .03, zBox, wood);
  box(W - .3, .24, .04, 0, yBox + .1, zBox - .33, trim);                            // the seat's back rail
  box(W - .36, .05, .5, 0, yBox - .55, zBox + .5, wood, { rx: -.3 });              // the footboard, sloped
  box(W - .3, .5, .04, 0, yBox - .3, spec.dash_z_m, panel, { rx: -.3 });           // the dash
  for (const sx of [-1, 1]) {
    box(.03, .55, .5, sx * (hw - .18), yBox - .55, zBox + .48, iron);               // the footboard's irons
    cyl(.06, .18, sx * (hw + .02), yE - .1, zF - .02, lamp, 'y', 8);                // the lamps at the front corners
  }
  const merged = mergeGeometries(parts.map(g => (g.index ? g.toNonIndexed() : g)), false);
  for (const g of parts) g.dispose();
  merged.setAttribute('_confidence', new THREE.BufferAttribute(new Float32Array(merged.getAttribute('position').count).fill(1), 1));
  merged.computeBoundingSphere();
  return merged;
}

/**
 * T-3978 (Kevin, 2026-12-03: "the wheels do not rotate on that"): one of the omnibus's wheels on
 * its own, its axle on x through the origin, so each can be turned as the omnibus goes: the iron
 * tyre, the hub and twelve spokes, as omnibusGeometry draws them. Its places: omnibusWheelPlaces.
 */
export function omnibusWheelGeometry(d, livery, { fine = false } = {}) {
  const parts = [], r = d / 2;
  const iron = new THREE.Color('#262422'), wheelC = new THREE.Color(livery.panel);
  const paint = (g, color) => {
    if (g.index) { const ng = g.toNonIndexed(); g.copy(ng); }
    const n = g.getAttribute('position').count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = color.r; a[i * 3 + 1] = color.g; a[i * 3 + 2] = color.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); parts.push(g);
  };
  // `fine` (the 1871 smooth sweep, 2026-12-20; Full and Balanced): the tyre round in 40 and its section in 8, not 22 by 6
  const tyre = new THREE.TorusGeometry(r - .03, .035, fine ? 8 : 6, fine ? 40 : 22); tyre.rotateY(Math.PI / 2); paint(tyre, iron);
  const hub = new THREE.CylinderGeometry(r * .18, r * .18, .14, fine ? 16 : 10); hub.rotateZ(Math.PI / 2); paint(hub, wheelC);
  for (let k = 0; k < 12; k++) {
    const g = new THREE.BoxGeometry(.035, r - .08, .03);
    g.translate(0, (r - .08) / 2, 0); g.rotateX(k * Math.PI / 6); paint(g, wheelC);
  }
  const merged = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  merged.setAttribute('_confidence', new THREE.BufferAttribute(new Float32Array(merged.getAttribute('position').count).fill(1), 1));
  merged.computeBoundingSphere();
  return merged;
}
/** Where the omnibus's four wheels turn: { x, z, r, d } in its frame (omnibusGeometry's running gear). */
export function omnibusWheelPlaces(bus) {
  const [df, dr] = bus.wheel_d_m, zf = bus.wheelbase_m / 2 - .05, zr = -bus.wheelbase_m / 2 - .05, tx = bus.track_m / 2;
  return [-tx, tx].flatMap(x => [{ x, z: zr, d: dr, r: dr / 2 }, { x: x * .82, z: zf, d: df, r: df / 2 }]);
}

/** T-3898: the omnibus's lettering: the line's name on each letter board, its run on each lower panel. */
export function omnibusLetteringGeometry(bus) {
  const L = bus.body_m, hw = bus.width_m / 2;
  const quads = [];
  const quad = (x, y, z, w, h, ry, v0, v1) => {
    const g = new THREE.PlaneGeometry(w, h);
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) > .5 ? v1 : v0);
    g.rotateY(ry); g.translate(x, y, z); quads.push(g);
  };
  for (const s of [-1, 1]) {
    quad(s * (hw + .028), (2.0 + bus.eaves_m) / 2, 0, L - .3, bus.eaves_m - 2.0 - .04, s * Math.PI / 2, .5, 1);
    quad(s * (hw + .028), 1.1, 0, L - .6, .3, s * Math.PI / 2, 0, .5);
  }
  const g = mergeGeometries(quads, false);
  for (const q of quads) q.dispose();
  g.setAttribute('_confidence', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(1), 1));
  return g;
}

function letteringTexture(company, service, px, doc = globalThis.document) {
  const canvas = doc.createElement('canvas');
  canvas.width = px; canvas.height = px / 4;
  const c = canvas.getContext('2d'), h = canvas.height;
  // top half: the letter board (company); bottom half: the dash (route)
  c.fillStyle = company.livery.trim; c.fillRect(0, 0, px, h / 2);
  c.fillStyle = company.livery.panel; c.fillRect(0, h / 2, px, h / 2);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = company.livery.letter;
  c.font = `bold ${Math.round(h * .3)}px Georgia, 'Times New Roman', serif`;
  c.fillText(company.short, px / 2, h * .26, px * .96);
  c.strokeStyle = company.livery.letter; c.lineWidth = Math.max(1, px / 512);
  c.strokeRect(px * .01, h * .04, px * .98, h * .42);
  c.font = `bold ${Math.round(h * .27)}px Georgia, 'Times New Roman', serif`;
  c.fillText(service.board, px / 2, h * .76, px * .9);
  const t = paintedOnce(new THREE.CanvasTexture(canvas));
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// ---- T-3898: the network on the maps ------------------------------------------------------

/**
 * What the maps draw of the 1871 transit network (navigation.js setTransit): every line's centre in
 * its company's map colour (`double` drawn heavier), each omnibus run dashed, Edwards' departure
 * points, and a key. Lines carry their names (the cars' route boards) for the close-up map's labels.
 */
export function transitMap(doc) {
  const companies = doc?.companies ?? {};
  const bus = doc?.omnibus ?? null;
  const colour = id => companies[id]?.map_colour ?? '#e6bb52';
  const board = new Map((doc?.services ?? []).map(sv => [sv.section, sv.board]));
  const lines = (doc?.sections ?? []).filter(s => s.centre?.length > 1).map(s => ({
    id: s.id, operator: s.operator, name: board.get(s.id) ?? s.name, colour: colour(s.operator),
    weight: s.track === 'double' ? 1.6 : 1, dash: null, pts: s.centre }));
  for (const run of bus?.runs ?? []) {
    lines.push({ id: run.id, operator: bus.operator, name: run.board, colour: bus.proprietor.map_colour ?? '#9ad2f4',
      weight: .9, dash: [4, 3], pts: [...run.loop, run.loop[0]] });
  }
  const stops = (doc?.departures ?? []).map(d => ({ id: d.id, name: d.name, at: d.at, colour: colour(d.operators?.[0]) }));
  const key = Object.entries(companies).map(([id, c]) => ({ label: c.name, colour: c.map_colour, dash: null }));
  if (bus) key.push({ label: bus.proprietor.name, colour: bus.proprietor.map_colour ?? '#9ad2f4', dash: [4, 3] });
  if (stops.length) key.push({ label: 'Cars leave here (Edwards, 1871)', colour: '#f4ebd0', stop: true });
  return { lines, stops, key };
}

// ---- the scene binding ---------------------------------------------------------------------

/**
 * Mount the horse railways. `height(e, n)` the roadway (or bridge deck) there; `humans()` the
 * people layer (createActor) or null; `hour()`/`date()` the scene clock; `blockers()` the
 * footprints a car must not drive into ({ print } lists: teams, riders); `visitor()` { e, n } or null.
 */
export async function mountHorseRailway1871({ dataBase, moduleBase = new URL('../', import.meta.url), height,
  renderer = null, humans = () => null, confidence = null, detail = () => 'full', coarse = false, problems = [],
  hour = () => null, date = () => null, hidden = () => false, visitor = () => null, blockers = () => [],
  // T-3844: the fire time in force ('YYYY-MM-DDTHH:MM', city-fire.js's clock, which a jaunt's fire
  // stop sets), or null: the city before the fire. By default read off the page's handle (main.js
  // api.fire), so the rails warp only where the city is drawn burnt.
  fireTime = () => { try { return globalThis.__chicago4d?.fire?.time?.() ?? null; } catch { return null; } },
  doc: given = null, bodies = {} }) {
  // T-4935: a scene of another year gives its own `doc`: `scene` (its horses' coats and its drivers), `wagons`
  // (kinds of road vehicle beside the `hacks`, each its own measures, `proprietors` and `runs`; `bodies`, by
  // `kind`, draws one: (spec, livery) => geometry), and `patient` (every one of them, near or far, waits
  // behind what stands in its way for as long as it stands). It may lay no track and run no horse cars.
  const doc = given ?? await (async () => {
    const r = await fetch(new URL('transport/horse_railways_1871.json', dataBase));
    if (!r.ok) throw Error(`horse railways: HTTP${r.status}`);
    return r.json();
  })();
  const group = new THREE.Group(); group.name = 'horse-railways-1871';
  const ground = (e, n) => { const y = height(e, n); return Number.isFinite(y) ? y : 3.23; };

  // the track
  // T-3844: on the light tier the horse path and the rails are one draw a cell (merged)
  const merged = coarse || detail() === 'light';
  const sectionGrade = new Map((doc.sections ?? []).map(s => [s.id, s.track_grade]));
  const gradeValue = g => (g === 'attested' ? 0 : g === 'inferred' ? .5 : 1);
  const gradeOf = rail => gradeValue(sectionGrade.get(rail.section));
  const trackMat = new THREE.MeshStandardMaterial({ name: '1871_horse_railway_track', vertexColors: true, roughness: .6, metalness: .25 });
  trackMat.depthWrite = false;
  // T-3951: pulled toward the eye as the street layers are (DECAL_OFFSET), or a ground under the
  // street came out over the rails past a walker's first 20 m ("the tracks animate as i walk up")
  for (const m of [trackMat]) { m.polygonOffset = true; m.polygonOffsetFactor = DECAL_OFFSET.factor; m.polygonOffsetUnits = DECAL_OFFSET.units; }
  confidence?.patch?.(trackMat);
  // T-3844: the horse path under each track, multiplied over the paving (unlit: it only darkens)
  const pathMat = new THREE.MeshBasicMaterial({ name: '1871_horse_railway_horse_path', map: merged ? null : trackSection(doc),
    blending: THREE.MultiplyBlending, premultipliedAlpha: true, depthWrite: false, toneMapped: false, fog: false,
    polygonOffset: true, polygonOffsetFactor: DECAL_OFFSET.factor, polygonOffsetUnits: DECAL_OFFSET.units });
  confidence?.patch?.(pathMat);
  // the light tier's one draw a cell: the path a film over the paving, the rails whole (their alpha). Drawn
  // among the street's decals, so not `transparent`; its blending is named, or three would leave it out.
  // Lambert: a sheen of sky over the whole film turned the trodden brown blue.
  const mergedMat = new THREE.MeshLambertMaterial({ name: '1871_horse_railway_track_and_path', map: merged ? trackSection(doc, { rails: true }) : null,
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: DECAL_OFFSET.factor, polygonOffsetUnits: DECAL_OFFSET.units });
  confidence?.patch?.(mergedMat);
  // T-3844: the rails the fire threw up (warpedPieceInto), built a cell at a time once the fire has passed it
  const warpMat = new THREE.MeshStandardMaterial({ name: '1871_horse_railway_warped', vertexColors: true, roughness: .78, metalness: .3,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  confidence?.patch?.(warpMat);
  const half = doc.gauge_m / 2 + doc.rail.head_m / 2;
  const meshOf = (geometry, material, name, order) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name; mesh.renderOrder = order; mesh.receiveShadow = true; mesh.frustumCulled = true;
    mesh.userData = { layer: 'infrastructure', confidence: 'mixed', liberty: doc.liberty, triangles: geometry.getAttribute('position').count / 3 };
    group.add(mesh);
    return mesh;
  };
  // T-4168: packed earth under the track where no street lies under it
  const bedGeometry = roadbedGeometry(doc, ground);
  if (bedGeometry) {
    const bedMat = new THREE.MeshStandardMaterial({ name: '1871_horse_railway_roadbed', vertexColors: true, roughness: .97, metalness: 0,
      polygonOffset: true, polygonOffsetFactor: DECAL_OFFSET.factor, polygonOffsetUnits: DECAL_OFFSET.units });
    // the rails lie on it (drawn after it, 2 cm lower): without this the earth covered its own track
    bedMat.depthWrite = false;
    confidence?.patch?.(bedMat);
    meshOf(bedGeometry, bedMat, 'horse-railway:roadbed', TRACK_ORDER - .04);
  }
  let pieces = piecesOnGround(trackPieces(doc, { gradeOf }), ground);
  const beds = merged ? new Map() : horsePathGeometries(doc, ground, pieces);
  const cells = trackGeometries(doc, ground, { pieces, merged }).map(cell => ({
    key: cell.key, centre: cell.centre, cell,
    mesh: meshOf(cell.geometry, merged ? mergedMat : trackMat, `horse-railway:track:${cell.key}`, TRACK_ORDER),
    bed: beds.has(cell.key) ? meshOf(beds.get(cell.key), pathMat, `horse-railway:horse-path:${cell.key}`, TRACK_ORDER - .02) : null,
    warped: null, warpEnds: null, shown: -1,
  }));
  // The fire's clock (fire-map.js), read once a fire time is first set (a jaunt's fire stop): then the
  // cells are cut again with the pieces it throws up last, and each piece is drawn warped from its minute.
  const fireWarp = doc.fire_warp ?? null;
  let fire = null, fireAsked = false, warpNow = null;
  const fireMinute = () => {
    const iso = fireTime();
    if (!iso) return null;
    const m = minutesOf(String(iso).slice(0, 16));
    return Number.isFinite(m) ? m : null;
  };
  const askFire = () => {
    fireAsked = true;
    (async () => {
      const r = await fetch(new URL('fire/1871.json', dataBase));
      if (!r.ok) throw Error(`fire HTTP${r.status}`);
      const map = createFireMap(await r.json());
      const after = fireWarp.after_catch_min ?? 20;
      pieces = piecesOnGround(trackPieces(doc, { gradeOf, warpAt: (e, n) => { const t = map.catchAt(e, n); return t === null ? null : t + after; } }), ground);
      const recut = new Map(trackGeometries(doc, ground, { pieces, merged }).map(c => [c.key, c]));
      for (const c of cells) {
        const next = recut.get(c.key);
        if (!next) continue;
        c.mesh.geometry.dispose(); c.mesh.geometry = next.geometry; c.cell = next; c.shown = -1;
        c.mesh.userData.triangles = next.triangles;
      }
      fire = map;
    })().catch(error => problems.push(`horse railways: the fire's clock: ${error.message}`));
  };
  const warpTier = () => (coarse || detail() === 'light' ? 'thin' : 'full');
  function warpCell(c, now) {
    const times = c.cell.warpTimes;
    let gone = 0;   // pieces already warped (times are latest first)
    if (Number.isFinite(now) && times.length) { let lo = 0, hi = times.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (times[mid] > now) lo = mid + 1; else hi = mid; } gone = times.length - lo; }
    if (gone === c.shown) return;
    c.shown = gone;
    c.mesh.geometry.setDrawRange(0, c.cell.fixedVerts + (times.length - gone) * c.cell.pieceVerts);
    if (gone > 0 && !c.warped) {
      const buf = { pos: [], col: [], conf: [], nor: [] }, ends = [];
      const thin = warpTier() === 'thin';
      for (const pc of c.cell.warpPieces) { warpedPieceInto(buf, pc, half, ground, { lift: fireWarp?.lift_max_m ?? .6, thin }); ends.push(buf.pos.length / 3); }
      c.warped = meshOf(bufferOf(buf.pos, buf.col, buf.conf, buf.nor), warpMat, `horse-railway:warped:${c.key}`, TRACK_ORDER + .01);
      c.warped.castShadow = detail() === 'full' && !coarse;
      c.warpEnds = ends;
    }
    if (c.warped) {
      c.warped.geometry.setDrawRange(0, gone > 0 ? c.warpEnds[gone - 1] : 0);
      c.warped.visible = gone > 0 && c.mesh.visible;
    }
  }

  // the cars
  const car = doc.car ?? NO_CAR, SCENE = String(doc.scene ?? '1871'), two = !coarse && detail() !== 'light';
  /** The 1871 smooth sweep (2026-12-20): a car or carriage built near on Full or Balanced turns its fine wheels (Light keeps the plain). */
  const fineWheels = () => !coarse && detail() !== 'light';
  const carGeom = carGeometry(car, { body: '#888', panel: '#666', trim: '#444' }, doc.gauge_m);
  const bodyMats = new Map(), letterMats = new Map(), lettering = letteringGeometry(car);
  const bodyMat = companyId => {
    if (!bodyMats.has(companyId)) {
      const m = new THREE.MeshStandardMaterial({ name: `horse-car:${companyId}`, vertexColors: true, roughness: .62 });
      weather(m, 'street');                // street dust and mud, faded and chipped paint, rust (weathering.js)
      confidence?.patch?.(m); lightMaterial(m); bodyMats.set(companyId, m);  // T-4030: the night's light on the car
    }
    return bodyMats.get(companyId);
  };
  // each company's paint: the shape is painted grey; the company's colours are vertex colours of its own copy
  const paintedGeom = new Map(), busWheelGeom = new Map(), carWheelGeom = new Map();
  // T-3898: Parmelee's omnibuses (the file's `omnibus`) run beside the companies' cars
  const bus = doc.omnibus ?? null;
  // T-4141: the hacks and the private carriages (the file's `hacks`), each by its proprietor's paint
  const hacks = doc.hacks ?? null;
  // T-4935: the other kinds of road vehicle (the file's `wagons`), by who drives them out
  const ownerOf = new Map((doc.wagons ?? []).flatMap(spec => Object.entries(spec.proprietors).map(([id, owner]) => [id, { spec, owner }])));
  const companyOf = service => (service.vehicle === 'omnibus' ? bus.proprietor : service.vehicle === 'hack' ? hacks.proprietors[service.operator] : ownerOf.get(service.operator)?.owner ?? doc.companies[service.operator]);
  const geomFor = companyId => {
    if (paintedGeom.has(companyId)) return paintedGeom.get(companyId);
    const g = bus && companyId === bus.operator ? omnibusGeometry(bus, bus.proprietor.livery, { wheels: false })
      : ownerOf.has(companyId) ? (bodies[ownerOf.get(companyId).spec.kind] ?? hackGeometry)(ownerOf.get(companyId).spec, ownerOf.get(companyId).owner.livery)
      : hacks?.proprietors?.[companyId] ? hackGeometry(hacks, hacks.proprietors[companyId].livery)
      : carGeometry(car, doc.companies[companyId].livery, doc.gauge_m, { wheels: false });
    paintedGeom.set(companyId, g);
    return g;
  };
  // Kevin, 2026-12-25: the car the visitor rides, its doors open and its inside drawn (one car at most)
  const openGeom = new Map();
  const openGeomFor = companyId => {
    if (!openGeom.has(companyId)) openGeom.set(companyId, carGeometry(car, doc.companies[companyId].livery, doc.gauge_m, { wheels: false, open: true }));
    return openGeom.get(companyId);
  };
  carGeom.dispose();
  const letterMat = service => {
    if (!letterMats.has(service.id)) {
      const tex = letteringTexture(companyOf(service), service, detail() === 'light' || coarse ? 256 : 512);
      const m = new THREE.MeshStandardMaterial({ name: `horse-car-lettering:${service.id}`, map: tex, roughness: .6 });
      confidence?.patch?.(m); lightMaterial(m); letterMats.set(service.id, m);
    }
    return letterMats.get(service.id);
  };
  const busLettering = bus ? omnibusLetteringGeometry(bus) : null;
  const strapGeom = new THREE.BoxGeometry(1, 1, 1);
  strapGeom.setAttribute('_confidence', new THREE.BufferAttribute(new Float32Array(strapGeom.getAttribute('position').count).fill(1), 1));
  const strapMat = new THREE.MeshStandardMaterial({ name: 'horse-car-harness', color: '#2a1d14', roughness: .7 });
  confidence?.patch?.(strapMat); lightMaterial(strapMat);
  const collarGeom = new THREE.TorusGeometry(.3, .065, 8, 18);
  collarGeom.scale(.78, 1.12, 1);
  collarGeom.setAttribute('_confidence', new THREE.BufferAttribute(new Float32Array(collarGeom.getAttribute('position').count).fill(1), 1));
  const collarMat = new THREE.MeshStandardMaterial({ name: 'horse-car-collar', color: '#3a2618', roughness: .55 });
  confidence?.patch?.(collarMat); lightMaterial(collarMat);

  const lines = (doc.services ?? []).map(service => {
    const path = pathOf(service.loop, true);
    const table = createTimetable({ ...service, length_m: path.length }, car);
    const cars = [];
    for (let k = 0; k < table.count; k++) cars.push({ id: `${service.id}:${k}`, k, delay: 0, held: 0, built: null, building: null, place: null, pose: null });
    return { service, path, table, cars, car, cusp: service.cusp_m[1], single: !!service.single, delay: 0, holding: false, held: false };
  });
  // T-3898: each omnibus run: a closed round from its hotel's door to its depot and back, driven
  // forwards all the way (it never reverses), standing at each door for its layover.
  if (bus) for (const service of bus.runs ?? []) {
    const path = pathOf(service.loop, true);
    const table = createTimetable({ ...service, length_m: path.length }, bus);
    const cars = [];
    for (let k = 0; k < table.count; k++) cars.push({ id: `${service.id}:${k}`, k, delay: 0, held: 0, built: null, building: null, place: null, pose: null });
    lines.push({ service, path, table, cars, car: bus, omnibus: true, kind: 'omnibus', cusp: service.cusp_m[1], single: false, delay: 0, holding: false, held: false });
  }
  // T-4141: each hack's or carriage's round, driven as an omnibus run is (round and round, standing a
  // while at each of its two stands), and built near the eye apart from the cars (HACK_CAP)
  if (hacks) for (const service of hacks.runs ?? []) {
    const path = pathOf(service.loop, true);
    const table = createTimetable({ ...service, length_m: path.length }, hacks);
    const cars = [];
    for (let k = 0; k < table.count; k++) cars.push({ id: `${service.id}:${k}`, k, delay: 0, held: 0, built: null, building: null, place: null, pose: null });
    lines.push({ service, path, table, cars, car: hacks, omnibus: true, road: true, kind: service.operator === 'carriage' ? 'carriage' : 'hack', cusp: service.cusp_m[1], single: false, delay: 0, holding: false, held: false });
  }
  // T-4935: and each wagon's or buggy's round, in the same way
  for (const spec of doc.wagons ?? []) for (const service of spec.runs ?? []) {
    const path = pathOf(service.loop, true);
    const table = createTimetable({ ...service, length_m: path.length }, spec);
    const cars = [];
    for (let k = 0; k < table.count; k++) cars.push({ id: `${service.id}:${k}`, k, delay: 0, held: 0, built: null, building: null, place: null, pose: null });
    lines.push({ service, path, table, cars, car: spec, omnibus: true, road: true, kind: spec.kind, word: spec.word, cusp: service.cusp_m[1], single: false, delay: 0, holding: false, held: false });
  }
  // T-4531: the vehicles standing at a stand all day (the file's `stands`: the Great Central Depot's
  // carriage way), the town's own omnibus and hacks with their pairs and drivers, held at `stand_m`
  // along their short straight. They are built, carded and kept clear of exactly as a running one at
  // its stand is; they never move.
  for (const service of doc.stands ?? []) {
    const vehicle = service.vehicle === 'omnibus' ? bus : service.vehicle === 'hack' ? hacks : null;
    if (!vehicle) continue;
    const path = pathOf(service.loop, true);
    const s = service.stand_m ?? 0;
    const table = { period: service.headway_s, count: 1, layover: service.headway_s, stand: service.headway_s, wait: 0, hold: 0,
      place: () => ({ s, leg: 'out', dwell: { u: .5, end: 'a', span: service.headway_s }, hold: null, speed: 0 }) };
    const cars = [{ id: `${service.id}:0`, k: 0, delay: 0, held: 0, built: null, building: null, place: null, pose: null }];
    lines.push({ service, path, table, cars, car: vehicle, omnibus: true, road: vehicle === hacks, standing: true,
      kind: vehicle === bus ? 'omnibus' : 'hack', cusp: service.cusp_m[1], single: false, delay: 0, holding: false, held: false });
  }
  /** Does its round bend within the next dozen metres (1), or go straight on (0)? */
  const turning = (line, pose) => { const q = line.path.at((pose.s + 12) % line.path.length, {}); return Math.abs(q.de * pose.dn - q.dn * pose.de) > .5 ? 1 : 0; };
  /** How far on along its way a driver looks (m). */
  const LOOK = doc.patient ? 4.5 : 3;
  const rank = new Map(lines.flatMap(l => l.cars).map((c, i) => [c, i]));
  /** What a road vehicle of `line` is called: 'an omnibus', 'a hack', 'a carriage' (T-4141), else 'a horse car'. */
  const wordOf = line => (line?.word ? line.word : line?.kind === 'hack' ? 'a hack' : line?.kind === 'carriage' ? 'a carriage' : line?.omnibus ? 'an omnibus' : 'a horse car');

  // horses: the driven teams' model, leased when the first car is built
  let tools = null;
  const getTools = () => (tools ??= (async () => {
    const r = await fetch(new URL('transport/driven/loops.json', dataBase));
    if (!r.ok) throw Error(`horse railways: loops HTTP${r.status}`);
    const loops = await r.json();
    const spec = loops.horse_models?.current26_walk_v2;
    if (!spec?.walk_clip_file) throw Error('horse railways: the driven horse model is missing');
    const loader = new GLTFLoader(); loader.setMeshoptDecoder(await loadMeshoptDecoder());
    const url = f => new URL(f, moduleBase).href;
    const recipe = await loadHorseRecipe(dataBase, loops.horse_appearance.recipe_file);
    const clip = g => { const b = gaitBinding(spec, g); return b ? loadGaitClip(url(b.file), b) : null; };
    const [walk, trot] = await Promise.all([clip('walk'), clip('trot')]);
    // T-3844: the driven teams' own fitted tack (draft-hitch.js's harness: collar, girth, noseband and
    // poll strap, skinned to this horse), and where its straps lie on the horse
    const hitchSpec = (loops.rows ?? []).find(r => r.hitch?.harness_file && r.hitch?.bindings_file)?.hitch ?? null;
    let tack = null;
    if (hitchSpec) {
      tack = await Promise.all([loader.loadAsync(url(hitchSpec.harness_file)), (async () => {
        const rr = await fetch(new URL(hitchSpec.bindings_file, dataBase));
        if (!rr.ok) throw Error(`hitch bindings HTTP${rr.status}`);
        return rr.json();
      })()]).then(([asset, definition]) => {
        let mesh = null; asset.scene.traverse(m => { if (m.isSkinnedMesh) mesh = m; });
        if (!mesh) throw Error('the fitted tack has no skinned strap');
        if (!mesh.geometry.getAttribute('_confidence')) mesh.geometry.setAttribute('_confidence', new THREE.Float32BufferAttribute(new Float32Array(mesh.geometry.getAttribute('position').count).fill(1), 1));
        confidence?.patch?.(mesh.material);
        return { asset, definition };
      }).catch(error => { problems.push(`horse railways: tack: ${error.message}`); return null; });
    }
    return { spec, loader, recipe, walk, trot, clip, url, tack };
  })().catch(error => { tools = null; throw error; }));

  /**
   * T-3844: bridle and collar a car horse with the driven teams' own fitted tack (draft-hitch.js
   * does the same for the 1835 and 1904 teams): the harness strap skinned to this horse's body
   * bones, and the points its cheek pieces, bit and traces run from, read off the skin each frame.
   * Null when the tack or the body does not match (the horse then keeps the plain collar).
   */
  function fitTack(h, tack) {
    if (!tack) return null;
    const { definition } = tack;
    let body = null;
    h.traverse(n => { if (n.isSkinnedMesh && !n.userData.chicagoHorseLod && n.geometry?.getAttribute('position')?.count === definition.source_body_vertex_count) body = n; });
    if (!body) return null;
    const skeleton = body.skeleton;
    if (skeleton.bones.length !== definition.joint_names.length || skeleton.bones.some((b, i) => b.name !== definition.joint_names[i])) return null;
    const copy = cloneSkinned(tack.asset.scene);
    let mesh = null; copy.traverse(n => { if (n.isSkinnedMesh) mesh = n; });
    if (!mesh || mesh.skeleton.boneInverses.some((m, i) => m.elements.some((v, j) => Math.abs(v - skeleton.boneInverses[i].elements[j]) > 1e-6))) return null;
    mesh.skeleton.dispose(); mesh.bind(skeleton, new THREE.Matrix4());
    mesh.frustumCulled = false; mesh.castShadow = body.castShadow; mesh.receiveShadow = true;
    mesh.name = `${h.name}:tack`;
    h.add(mesh);
    const v = new THREE.Vector3();
    const vertex = (m, i, out) => m.getVertexPosition(i, out).applyMatrix4(m.matrixWorld);
    const band = (name, side, out = new THREE.Vector3()) => {
      const b = definition.bands[name], index = { left: 0, top: 12, right: 24, bottom: 36 }[side];
      const a = b.first_vertex + 2 * b.segments + index;
      return vertex(mesh, a, out).add(vertex(mesh, a + b.segments, v)).multiplyScalar(.5);
    };
    const tri = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
    const guide = ref => {
      for (let k = 0; k < 3; k++) vertex(body, ref.indices[k], tri[k]);
      const at = tri[0].clone().multiplyScalar(ref.barycentric[0]).addScaledVector(tri[1], ref.barycentric[1]).addScaledVector(tri[2], ref.barycentric[2]);
      const normal = e1.subVectors(tri[1], tri[0]).cross(e2.subVectors(tri[2], tri[0])).normalize();
      const outward = new THREE.Vector3(...ref.rest_outward).transformDirection(h.matrixWorld);
      if (normal.dot(outward) < 0) normal.negate();
      return at.addScaledVector(normal, ref.normal_offset_m);
    };
    return { mesh, body, band, guide, guides: definition.surface_guides };
  }

  // T-3868: each car's crew in the 1871 town's own working dress (the lay's `crew`, one dress per car by its id).
  const crewOf = (role, c) => {
    const k = doc.crew?.[role];
    if (!k?.asset_id) return { asset_id: role === 'driver' ? 'billings_august_1904_stable_helper' : 'mahoney_patrick_1835' };
    const list = k.dress_of ?? [];
    let h = role === 'driver' ? 7 : 3;
    for (const ch of String(c?.id ?? '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return list.length ? { asset_id: k.asset_id, dress_of: list[h % list.length] } : { asset_id: k.asset_id };
  };
  // T-3868: why the crews were never drawn. On `auto` a figure picks its level by the camera's
  // distance, and until one is drawn it has no level to hold to, so a car moving through the 8, 20 and
  // 45 m bands asked for a new level at each crossing; the level it had been waiting for was let go
  // when it came (and, its last user gone, thrown away), and the next asked for from the start. On a
  // moving car the wait never ended. A vehicle's crew is drawn at one level, as the driven wagons'
  // teamsters and the riding horse's rider are (driven-assembly-loader.js, riding.js): every car's
  // driver and conductor then share their sources, loaded and worked once. Each starts at the
  // coarse level and steps to the near one inside CREW_NEAR_M (back past it and 10 m more), but
  // only once the level it last asked for is drawn, so it never gives up a level on its way.
  const crewNear = () => (detail() === 'full' && !coarse ? 1 : 2);
  const crewLevel = (actor, d) => {
    const want = actor.instance.lod;
    if (actor.lod < 0 && !actor.pending) { want.fixed = d < CREW_NEAR_M ? crewNear() : 3; return; }
    if (actor.lod !== want.fixed && actor.lod !== Math.max(want.fixed, actor.tier === 'light' ? 2 : 0)) return;
    if (want.fixed === 3 && d < CREW_NEAR_M) want.fixed = crewNear();
    else if (want.fixed !== 3 && d > CREW_NEAR_M + 10) want.fixed = 3;
  };
  const people = (role, line, c) => {
    const layer = humans();
    if (!layer?.createActor) return null;
    const instance = { id: `horse-car:${c?.id ?? line.service.id}:${role}`, contract_version: 1, display: 'shown', scene: SCENE,
      appearance: crewOf(role, c), placement: { local_e: 0, local_n: 0, heading_deg: 0, anchor: 'terrain' },
      behaviour: { state: 'standing' }, animation: { clip: 'idle', loop: true, phase: role === 'driver' ? .1 : .6 },
      lod: { policy: 'fixed', fixed: 3 }, interaction: { opens: 'none', selectable: false },
      provenance: { grade: 'reconstructed', basis: line.road ? `The driver of ${wordOf(line)} (an anonymous figure; no source names him).`
        : line.omnibus ? `The driver of one of ${companyOf(line.service).name}'s omnibuses (an anonymous figure; no source names him).`
        : `The ${role} of a ${companyOf(line.service).name} car (an anonymous figure; no source names him).`, liberty: line.omnibus ? (line.car.liberty ?? doc.liberty) : (doc.crew?.liberty ?? doc.liberty) } };
    try {
      return layer.createActor(instance, { identity: { kind: 'anonymous', personId: null, person: null, profile: null, role: null } });
    } catch (error) { problems.push(`horse railways: ${role}: ${error.message}`); return null; }
  };

  async function build(line, c) {
    const { service } = line;
    const root = new THREE.Group(); root.name = `horse-car:${c.id}`;
    const body = new THREE.Mesh(geomFor(service.operator), bodyMat(service.operator));
    // T-4141: a hack or a carriage carries no lettering
    const letters = line.road ? null : new THREE.Mesh(line.omnibus ? busLettering : lettering, letterMat(service));
    const shadows = detail() === 'full' && !coarse;
    body.castShadow = shadows; body.receiveShadow = true;
    root.add(body); if (letters) root.add(letters);
    // T-3978: the omnibus's wheels, each its own mesh so it turns as the omnibus goes (placeBuilt)
    const wheels = [];
    if (line.omnibus) for (const w of omnibusWheelPlaces(line.car)) {
      const key = `${service.operator}:${w.d.toFixed(3)}:${fineWheels() ? 'fine' : 'plain'}`;
      if (!busWheelGeom.has(key)) busWheelGeom.set(key, omnibusWheelGeometry(w.d, companyOf(service).livery, { fine: fineWheels() }));
      const m = new THREE.Mesh(busWheelGeom.get(key), bodyMat(service.operator));
      m.position.set(w.x, w.r, w.z); m.castShadow = shadows; m.receiveShadow = true;
      root.add(m); wheels.push({ mesh: m, r: w.r });
    }
    // the car's two wheelsets, each its own mesh so it turns as the car goes, which way it goes (placeBuilt)
    if (!line.omnibus) {
      const key = `${service.operator}:${fineWheels() ? 'fine' : 'plain'}`;
      if (!carWheelGeom.has(key)) carWheelGeom.set(key, carWheelsetGeometry(car, doc.companies[service.operator].livery, doc.gauge_m, { fine: fineWheels() }));
      for (const z of [-car.wheelbase_m / 2, car.wheelbase_m / 2]) {
        const m = new THREE.Mesh(carWheelGeom.get(key), bodyMat(service.operator));
        m.position.set(0, car.wheel_d_m / 2, z); m.castShadow = shadows; m.receiveShadow = true;
        root.add(m); wheels.push({ mesh: m, r: car.wheel_d_m / 2 });
      }
    }
    const straps = new THREE.InstancedMesh(strapGeom, strapMat, STRAPS);
    straps.frustumCulled = false; straps.count = 0;
    const out = { root, body, letters, straps, horses: [], leases: [], driver: null, conductor: null, coats: [], wheels, roll: 0 };
    group.add(root, straps);
    try {
      const T = await getTools();
      const levels = Object.keys(T.spec.lods ?? {}).filter(l => l === 'far' || !draftHorseTextureCap());
      const n = two && (line.car?.horses ?? 2) !== 1 ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const leases = await Promise.all([T.spec, ...levels.map(l => T.spec.lods[l])].map(s => acquireDraftHorse({ url: T.url(s.file), sha256: s.sha256,
          materialVariant: T.spec.material_variant, loader: T.loader })));
        out.leases.push(...leases);
        const h = cloneSkinned(leases[0].asset.scene);
        h.name = `horse-car-horse:${c.id}:${i}`;
        h.traverse(m => { if (m.isMesh) { m.frustumCulled = false; m.castShadow = shadows; } });
        const lods = attachHorseLods(h, Object.fromEntries(levels.map((l, j) => [l, leases[j + 1].asset])), { sourceSha256: T.spec.sha256 });
        const coat = applyHorseAppearance(h, { recipe: T.recipe, sourceSha: T.spec.sha256, scene: SCENE, row: `horse_car_${service.id}_${c.k % 9}`,
          individual: i === 0 ? 'left' : 'right', confidence });
        const bones = {}; h.traverse(b => { if (b.isBone) bones[b.name] = b; });
        h.updateMatrixWorld(true);
        const neck = bones.horse_neck ?? bones.horse_body;
        const ride = p => { if (!neck) return () => p.clone(); const local = neck.worldToLocal(h.localToWorld(p.clone())); return () => neck.localToWorld(local.clone()); };
        // T-3844: the fitted collar and bridle; without them, the plain collar of T-3806
        const tack = fitTack(h, T.tack);
        if (!tack) {
          const collar = new THREE.Mesh(collarGeom, collarMat);
          collar.position.set(0, 1.3, .78); collar.rotation.x = -.42;
          h.add(collar); h.updateMatrixWorld(true);
          if (neck) neck.attach(collar);
        }
        const hook = { 1: ride(new THREE.Vector3(.27, 1.2, .74)), [-1]: ride(new THREE.Vector3(-.27, 1.2, .74)) };
        const head = bones.horse_head;
        const bit = head ? (() => { const local = head.worldToLocal(h.localToWorld(new THREE.Vector3(0, 1.36, 1.48))); return () => head.localToWorld(local.clone()); })() : null;
        const gaitOf = (more = {}) => createHorseGait(h, { walk: T.walk, walkCycle_m: T.spec.stride_m, trot: T.trot, trotCycle_m: T.spec.trot_stride_m, rest: true, ...more });
        const gait = gaitOf();
        group.add(h);
        // T-3868: under the collar's throat, where the neck yoke hangs (without the fitted tack)
        const yoke = ride(new THREE.Vector3(0, .98, .86));
        out.horses.push({ root: h, lods, gait, gaitOf, hook, bit, tack, yoke, side: n === 2 ? (i === 0 ? -1 : 1) : 0 });
        out.coats.push(coat);
      }
    } catch (error) {
      if (error.message !== 'gone') problems.push(`horse railways: horses: ${error.message}`);
    }
    out.driver = people('driver', line, c); out.conductor = line.omnibus ? null : people('conductor', line, c);
    // T-3898: the omnibus's driver sits on his box (no conductor: the fares went up to him)
    if (line.omnibus) out.driver?.setPosture?.(line.car?.driver_posture ?? 'sit', { seconds: 0 });
    for (const p of [out.driver, out.conductor]) if (p) group.add(p.root);
    return out;
  }

  function release(b) {
    if (!b) return;
    for (const h of b.horses) {
      h.gait?.dispose(); h.lods?.dispose();
      const skeletons = new Set(); h.root.traverse(n => { if (n.isSkinnedMesh) skeletons.add(n.skeleton); });
      for (const s of skeletons) s.dispose();
      h.root.removeFromParent();
    }
    for (const coat of b.coats) coat?.dispose?.();
    for (const l of b.leases) l.release();
    for (const p of [b.driver, b.conductor]) { if (p) { p.dispose?.(); p.root?.removeFromParent(); } }
    b.root.removeFromParent(); b.straps.removeFromParent(); b.straps.dispose?.();
  }

  // ---- the cards (Kevin, 2026-12-11: CARD_FAR) ----------------------------------------------
  // One atlas row a kind (a company's cars, the omnibus, the hack, the carriage), baked when the
  // first of its kind is wanted as a card; one draw for every card. Without a renderer (a test)
  // nothing is baked and no card drawn, but which cars would be is still worked out (cardList).
  const cardKinds = new Map();         // operator -> { row, line, status, size, centre }
  for (const line of lines) if (!cardKinds.has(line.service.operator)) cardKinds.set(line.service.operator, { row: cardKinds.size, line, status: 'new', size: 1, centre: [0, 0] });
  const cards = { atlas: null, mesh: null, pos: null, cell: null, cap: 0, cellPx: null, list: [], drawn: 0, baked: 0 };
  let disposed = false;
  const cardLevel = () => (coarse || detail() === 'light' ? 'light' : detail() === 'balanced' ? 'balanced' : 'full');
  function cardsReady(level) {
    const want = CARD_CELL[level];
    if (cards.atlas && cards.cellPx === want) return true;
    if (!renderer) return false;
    dropCards();
    cards.cellPx = want;
    cards.atlas = new THREE.WebGLRenderTarget(CARD_YAWS * want[0], cardKinds.size * want[1], {
      type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    cards.atlas.texture.colorSpace = THREE.SRGBColorSpace;
    cards.atlas.texture.name = 'horse_car_cards';
    const cap = CARD_CAP.full, quad = new THREE.PlaneGeometry(1, .5).translate(0, .25, 0);
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = quad.index;
    for (const k of ['position', 'normal', 'uv']) geometry.setAttribute(k, quad.attributes[k]);
    cards.pos = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    cards.cell = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    cards.pos.setUsage(THREE.DynamicDrawUsage); cards.cell.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('iPos', cards.pos); geometry.setAttribute('iCell', cards.cell);
    geometry.instanceCount = 0;
    cards.cap = cap;
    const material = cardMaterial(cards.atlas.texture, CARD_YAWS, cardKinds.size, CARD_YAWS);
    // A car and its team fill half their card's height and a sixth of its width end on: down the
    // mip chain their outline thins below the people's alpha test and a car far off vanished. The
    // picture is read finer (a mip bias) and kept at a lower test.
    const crowdCompile = material.onBeforeCompile;
    material.onBeforeCompile = (shader, r) => {
      crowdCompile(shader, r);
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>',
        `vec4 sampledDiffuseColor = texture2D(map, vMapUv, ${CARD_MIP_BIAS.toFixed(1)}); diffuseColor *= sampledDiffuseColor;`);
    };
    const crowdKey = material.customProgramCacheKey;
    material.customProgramCacheKey = () => `${crowdKey()}|horse-car-card-v1`;
    material.alphaTest = CARD_ALPHA_TEST;
    cards.mesh = new THREE.Mesh(geometry, material);
    cards.mesh.name = 'horse_car_cards';
    cards.mesh.frustumCulled = false;
    cards.mesh.raycast = () => {};      // a picture, not a thing to aim at or board
    group.add(cards.mesh);
    for (const k of cardKinds.values()) if (k.status === 'ready') k.status = 'new';
    return true;
  }
  function dropCards() {
    if (cards.mesh) { cards.mesh.removeFromParent(); cards.mesh.geometry.dispose(); cards.mesh.material.dispose(); cards.mesh = null; }
    cards.atlas?.dispose(); cards.atlas = null; cards.cellPx = null;
  }
  /** Stand a kind's vehicle and team as a built one goes (body, paint, lettering, wheels, its horses
   *  ahead in their rest pose), and bake its CARD_YAWS headings into its row, lit flat. */
  async function bakeCard(kind) {
    const k = cardKinds.get(kind);
    k.status = 'loading';
    const line = k.line, { service } = line, vc = line.car ?? car;
    let lease = null; const coats = [], horses = [];
    try {
      const T = await getTools();
      lease = await acquireDraftHorse({ url: T.url(T.spec.file), sha256: T.spec.sha256, materialVariant: T.spec.material_variant, loader: T.loader });
      if (disposed || !cards.atlas) { k.status = 'new'; return; }
      const team = new THREE.Group();
      team.add(new THREE.Mesh(geomFor(service.operator), bodyMat(service.operator)));
      if (!line.road) team.add(new THREE.Mesh(line.omnibus ? busLettering : lettering, letterMat(service)));
      if (line.omnibus) for (const w of omnibusWheelPlaces(vc)) {
        const key = `${service.operator}:${w.d.toFixed(3)}`;
        if (!busWheelGeom.has(key)) busWheelGeom.set(key, omnibusWheelGeometry(w.d, companyOf(service).livery));
        const m = new THREE.Mesh(busWheelGeom.get(key), bodyMat(service.operator)); m.position.set(w.x, w.r, w.z); team.add(m);
      } else {
        if (!carWheelGeom.has(service.operator)) carWheelGeom.set(service.operator, carWheelsetGeometry(car, doc.companies[service.operator].livery, doc.gauge_m));
        for (const z of [-car.wheelbase_m / 2, car.wheelbase_m / 2]) { const m = new THREE.Mesh(carWheelGeom.get(service.operator), bodyMat(service.operator)); m.position.set(0, car.wheel_d_m / 2, z); team.add(m); }
      }
      // its horses on ahead of its leading end (+z), abreast, as placeBuilt draws them on the way
      const sides = two && (vc.horses ?? 2) !== 1 ? [-1, 1] : [0];
      sides.forEach((side, i) => {
        const h = cloneSkinned(lease.asset.scene);
        coats.push(applyHorseAppearance(h, { recipe: T.recipe, sourceSha: T.spec.sha256, scene: SCENE, row: `horse_car_${service.id}_0`,
          individual: i === 0 ? 'left' : 'right', confidence }));
        h.position.set(side * vc.horse_half_spacing_m, 0, vc.horse_ahead_m);
        team.add(h); horses.push(h);
      });
      team.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(team);
      const size = box.getSize(new THREE.Vector3()), centre = box.getCenter(new THREE.Vector3());
      const w = Math.max(Math.hypot(size.x, size.z), size.y * 2) + .3;
      const scene = new THREE.Scene();
      scene.add(team);
      scene.add(new THREE.AmbientLight(0xffffff, Math.PI * .85));
      const key = new THREE.DirectionalLight(0xffffff, .6); key.position.set(.3, 1, .4); scene.add(key);
      const cam = new THREE.OrthographicCamera(-w / 2, w / 2, w / 4, -w / 4, .1, 100);
      // compiled off the frame first, with the atlas bound as the bake draws (traffic-cards.js, T-3728)
      let warmed = null;
      const was = renderer.getRenderTarget();
      try { renderer.setRenderTarget(cards.atlas); warmed = renderer.compileAsync?.(scene, cam); } catch { /* the bake's draw compiles them */ }
      renderer.setRenderTarget(was);
      await warmed?.catch?.(() => {});
      if (disposed || !cards.atlas) { k.status = 'new'; return; }
      const atlas = cards.atlas, [cw, ch] = cards.cellPx;
      const prevTarget = renderer.getRenderTarget(), prevClear = renderer.getClearColor(new THREE.Color()), prevAlpha = renderer.getClearAlpha();
      renderer.setClearColor(0x000000, 0);
      for (let i = 0; i < CARD_YAWS; i++) {
        const a = i * Math.PI * 2 / CARD_YAWS;
        cam.position.set(centre.x + Math.sin(a) * 40, w / 4, centre.z + Math.cos(a) * 40);
        cam.lookAt(centre.x, w / 4, centre.z); cam.updateMatrixWorld();
        atlas.viewport.set(i * cw, k.row * ch, cw, ch); atlas.scissor.set(i * cw, k.row * ch, cw, ch); atlas.scissorTest = true;
        renderer.setRenderTarget(atlas);
        renderer.render(scene, cam);
      }
      atlas.scissorTest = false; atlas.viewport.set(0, 0, atlas.width, atlas.height); atlas.scissor.set(0, 0, atlas.width, atlas.height);
      renderer.setRenderTarget(prevTarget); renderer.setClearColor(prevClear, prevAlpha);
      k.size = w; k.centre = [centre.x, centre.z]; k.status = 'ready'; cards.baked++;
    } catch (error) {
      k.status = 'failed';
      problems.push(`horse railways: ${kind}'s card: ${error.message}`);
    } finally {
      for (const h of horses) { const sk = new Set(); h.traverse(n => { if (n.isSkinnedMesh) sk.add(n.skeleton); }); for (const x of sk) x.dispose(); h.removeFromParent(); }
      for (const coat of coats) coat?.dispose?.();
      lease?.release();
    }
  }
  /** Which cars are drawn as cards this frame, and how much of each: every one within CARD_FAR not
   *  drawn built (or still going over to its built self), nearest first, CARD_CAP at most (fading out
   *  short of the first past the cap). */
  function updateCards(dt, eye, show, level) {
    const list = cards.list; list.length = 0;
    if (show && eye) {
      for (const line of lines) for (const c of line.cars) {
        if (!c.pose) continue;
        // a built car's card goes over CARD_OUT_S; one let go is a card again at once
        c.cardOut = c.built ? Math.min(1, (c.cardOut ?? 0) + Math.max(0, dt) / CARD_OUT_S) : 0;
        if (c.cardOut >= 1) continue;
        const dist = Math.hypot(c.pose.e - eye.x, c.pose.n + eye.z), fade = cardFade(dist, level) * (1 - c.cardOut);
        if (fade > 0) list.push({ line, c, dist, fade });
      }
      list.sort((a, b) => a.dist - b.dist);
      // more than the cap: the cards fade out short of the first one past it (its distance moves
      // as the cars do, never by a jump), so the cap's edge never drops or brings in a whole card
      const cap = CARD_CAP[level];
      if (list.length > cap) {
        const edge = list[cap].dist, band = Math.max(30, edge * CARD_FADE);
        for (const x of list) x.fade *= Math.min(1, Math.max(0, (edge - x.dist) / band));
        list.length = cap;
        while (list.length && !(list[list.length - 1].fade > 0)) list.pop();
      }
    }
    cards.drawn = 0;
    if (!list.length || !cardsReady(level)) { if (cards.mesh) cards.mesh.visible = false; return; }
    let n = 0;
    cards.waiting = 0;
    for (const { line, c, fade } of list) {
      const k = cardKinds.get(line.service.operator);
      if (k.status === 'new') void bakeCard(line.service.operator);
      if (k.status !== 'ready' || n >= cards.cap) { cards.waiting++; continue; }
      const yaw = c.pose.yaw, co = Math.cos(yaw), sn = Math.sin(yaw);
      const x = c.pose.e + k.centre[0] * co + k.centre[1] * sn, z = -c.pose.n - k.centre[0] * sn + k.centre[1] * co;
      cards.pos.setXYZW(n, x, ground(x, -z), z, yaw);
      cards.cell.setXYZW(n, k.size, k.row * CARD_YAWS, fade, 1);
      n++;
    }
    cards.drawn = n;
    cards.mesh.geometry.instanceCount = n;
    cards.mesh.visible = n > 0;
    for (const a of [cards.pos, cards.cell]) { a.needsUpdate = true; a.clearUpdateRanges?.(); a.addUpdateRange?.(0, n * 4); }
  }

  const teamRound = teamRoundPath(car.horse_ahead_m);
  const lineEnd = lineEndPlan(car);
  /** T-3868: where the neck yoke hangs from a horse's collar: the fitted collar's throat, or under the plain collar. */
  const neckYokeEnd = h => (h.tack && h.tack.mesh.visible ? h.tack.band('full_collar', 'bottom') : h.yoke());
  // where a car of `line` stands at loop distance s on `leg`, and which way it faces
  // T-3844 (the owner, 2026-11-28: "I saw them totally flip"): the car is double-ended and never
  // turns. Its body keeps one end towards the far terminus all day (`bodyYaw`, the out leg's way);
  // `front` says which of its ends leads now (+1 its +z end, on the out leg; -1 on the back leg).
  // At a stub only the team goes round and the men walk through to the other platform.
  const tmp = {}, tmp2 = {}, tmpA = {}, tmpB = {};
  /**
   * Kevin, 2026-12-09 ("on the train and there was some frame jumpiness"): which way a car faces at
   * loop distance s, as the chord between its two axles on the track (the omnibus's, round its
   * loop) and within the leg it is on. A run is a polyline, and facing each piece's own way turned
   * the car, and the eye of a visitor riding it, by a piece's whole bend in one frame: on State
   * Street south of Twenty-second, 67 bends of 5 to 9 degrees each way. Across a wheelbase the car
   * turns through a bend as it rolls over it.
   */
  function chordAt(line, s, leg) {
    const { path } = line, h = (line.car ?? car).wheelbase_m / 2, L = path.length;
    let a, b;
    if (line.omnibus) {
      a = path.at((((s - h) % L) + L) % L, tmpA); b = path.at((((s + h) % L) + L) % L, tmpB);
    } else {
      const out = leg ? leg === 'out' : s < line.cusp;
      const lo = out ? 0 : line.cusp, hi = out ? line.cusp : L;
      a = path.at(Math.max(lo, Math.min(hi, s - h)), tmpA); b = path.at(Math.max(lo, Math.min(hi, s + h)), tmpB);
    }
    const de = b.e - a.e, dn = b.n - a.n, d = Math.hypot(de, dn);
    if (d > 1e-3) return { e: de / d, n: dn / d };
    const p = path.at(Math.max(0, Math.min(L, s)), tmpA);
    return { e: p.de, n: p.dn };
  }
  function poseAt(line, place) {
    const { path, cusp } = line;
    if (line.omnibus) {
      // T-3898: round and round its loop, always forwards; at a stand it faces on the way it goes
      const p = path.at(((place.s % path.length) + path.length) % path.length, tmp);
      const d = chordAt(line, place.s, null), yaw = yawOf(d.e, d.n);
      return { e: p.e, n: p.n, de: d.e, dn: d.n, yaw, bodyYaw: yaw, front: 1, s: place.s, speed: place.speed, dwell: place.dwell, leave: null, came: null };
    }
    const p = path.at(place.s, tmp);
    let de = p.de, dn = p.dn, leave = null, came = null;
    if (!place.dwell) ({ e: de, n: dn } = chordAt(line, place.s, place.leg));
    let front = place.leg === 'back' ? -1 : 1;
    if (place.dwell) {
      // at a stub the team faces the way the car leaves (after the horses are round) or came in (before)
      const leaving = place.dwell.u >= .5;
      const sLeave = place.dwell.end === 'a' ? 0 : cusp, sCame = place.dwell.end === 'a' ? path.length : cusp;
      const l = path.at(sLeave + .5, tmp2);
      leave = { e: l.de, n: l.dn };
      const c = path.at(Math.max(0, sCame - .5), tmp2);
      came = { e: c.de, n: c.dn };
      const cameFront = place.dwell.end === 'a' ? -1 : 1;
      front = leaving ? -cameFront : cameFront;
      ({ e: de, n: dn } = leaving ? leave : came);
    }
    const bodyYaw = yawOf(de * front, dn * front);
    return { e: p.e, n: p.n, de, dn, yaw: yawOf(de, dn), bodyYaw, front, s: place.s, speed: place.speed, dwell: place.dwell, leave, came };
  }
  const ENVELOPE = [-car.width_m / 2 - .05, -(car.body_m / 2 + car.platform_m) - .1, car.width_m / 2 + .05, car.horse_ahead_m + 1.4];
  const BUS_ENVELOPE = bus ? [-bus.track_m / 2 - .1, -bus.body_m / 2 - .45, bus.track_m / 2 + .1, bus.horse_ahead_m + 1.4] : ENVELOPE;
  // T-4141: a carriage's, from the back of its body (`body_z_m`) to past its horses' heads
  const HACK_ENVELOPE = hacks ? [-hacks.track_m / 2 - .1, (hacks.body_z_m ?? 0) - hacks.body_m / 2 - .2, hacks.track_m / 2 + .1, hacks.horse_ahead_m + 1.4] : ENVELOPE;
  const wagonEnvelope = new Map((doc.wagons ?? []).map(w => [w, [-w.track_m / 2 - .1, (w.body_z_m ?? 0) - w.body_m / 2 - .2, w.track_m / 2 + .1, w.horse_ahead_m + 1.4]]));
  const envelopeOf = line => (line?.car === hacks && hacks ? HACK_ENVELOPE : wagonEnvelope.get(line?.car) ?? (line?.omnibus ? BUS_ENVELOPE : ENVELOPE));
  const printOf = (pose, margin = 0, line = null) => footprintOfPose({ e: pose.e, n: pose.n, yaw: pose.yaw }, envelopeOf(line), margin);

  let clock = 0, running = true, lastHour = null, lastDate = null, frame = 0;
  const held = { why: null };

  /** Is the way ahead of car c (pose) clear? Returns the word for what holds it, or null. */
  function wayClear(line, c, pose) {
    // asked of the timetable's pace, not the pace the car has braked to (or a car pulling up would
    // find its way clear the moment it stood, get away, and pull up again)
    c.blocker = null;
    if (!pose || pose.dwell || !((pose.tableSpeed ?? pose.speed) > .05)) return null;
    const ahead = line.omnibus ? line.path.at((pose.s + LOOK) % line.path.length, tmp2) : line.path.at(Math.min(line.path.length, pose.s + LOOK), tmp2);
    const aheadPose = { e: ahead.e, n: ahead.n, yaw: yawOf(ahead.de, ahead.dn) };
    const mine = printOf(aheadPose, .2, line), now = printOf(pose, 0, line);
    if (gateList.length && onOpenSpan(mine) && !onOpenSpan(now)) return 'the open bridge';
    const v = visitor();
    if (v && Number.isFinite(v.e)) {
      // T-4935: a `patient` driver passes someone who stands clear of his wheels, or he would wait there all day
      const r = doc.patient ? .15 : .35, his = doc.patient ? printOf(aheadPose, 0, line) : mine;
      const sq = { corners: [[v.e - r, v.n - r], [v.e + r, v.n - r], [v.e + r, v.n + r], [v.e - r, v.n + r]], w: v.e - r, e: v.e + r, s: v.n - r, n: v.n + r };
      if (overlaps(his, sq) && !overlaps(now, sq)) return 'someone on the track';
    }
    let list = [];
    try { list = blockers() ?? []; } catch { list = []; }
    for (const o of list) {
      const p = o?.print ?? o;
      // Kevin, 2026-12-09: "the wagons should move for the trains". A team's footprint now, not where
      // its round takes it a second or two on (town-transport.js footprintsAhead): a team keeps out of
      // a coming car's way itself (obstacles(), GIVE_WAY_M), and the car waits only for one already
      // standing on its track. Stopping for where a team would be had each wait for the other.
      if (Array.isArray(p)) { const x = p[0]; if (x?.corners && overlaps(mine, x) && !overlaps(now, x)) return 'a team'; continue; }
      if (p?.corners && overlaps(mine, p) && !overlaps(now, p)) return o.word ?? 'a team';
    }
    // T-4170 (L5, left by T-3898): an omnibus, hack or carriage yields to a horse car where it crosses
    // the car's track: a car under way claims its track GIVE_WAY_M on past its leaders (as obstacles()
    // gives the town's teams), so the omnibus pulls up short of a coming car and goes on once it is by.
    // One already over the rails (its body in the car's way now) drives on clear of them. The cars
    // keep their times: they never wait for an omnibus, so the two never wait for each other. A car
    // standing (a State Street car at its Lake Street end stands across the crossing) is waited out
    // as a car ahead is, however long it stands; one coming is given up on like a team.
    if (line.omnibus) for (const other of lines) {
      if (other.omnibus) continue;
      const env = envelopeOf(other);
      for (const o of other.cars) {
        if (!o.built || !o.pose) continue;
        const going = !o.pose.dwell && o.pose.speed > .05;
        const p = going ? footprintOfPose({ e: o.pose.e, n: o.pose.n, yaw: o.pose.yaw }, [env[0] - .3, env[1], env[2] + .3, env[3] + GIVE_WAY_M], 0) : printOf(o.pose, 0, other);
        if (overlaps(mine, p) && !overlaps(now, p)) return going ? 'a horse car' : 'a standing horse car';
      }
    }
    // T-4141: a hack or carriage also waits for any other car, omnibus or carriage standing in its way
    // (the cars and omnibuses keep their times; it is the hackman who pulls up)
    if (line.road) for (const other of lines) {
      if (other === line && !doc.patient) continue;      // (a round that crosses itself meets its own vehicles too)
      for (const o of other.cars) {
        if (o === c) continue;
        if (!(o.built || doc.patient) || !o.pose || Math.abs(o.pose.e - pose.e) + Math.abs(o.pose.n - pose.n) > 40) continue;
        // T-4935: where two cross, the one about to turn (else the later in the list) gives way early: it keeps
        // off the ground the other is coming to
        const turns = doc.patient ? turning(line, pose) - turning(other, o.pose) : 0;
        const yields = doc.patient && (turns > 0 || (turns === 0 && rank.get(o) < rank.get(c))) && !o.pose.dwell && o.pose.speed > .05 && Math.abs(Math.sin(o.pose.yaw - pose.yaw)) > .4;
        const env = envelopeOf(other), p = yields ? footprintOfPose({ e: o.pose.e, n: o.pose.n, yaw: o.pose.yaw }, [env[0] - .3, env[1], env[2] + .3, env[3] + 8], 0) : printOf(o.pose, 0, other);
        if (overlaps(mine, p) && !overlaps(now, p)) { c.blocker = o; return wordOf(other); }
      }
    }
    return carAhead(line, c, pose);
  }
  // T-4170 (L2): a street swing span turned for a vessel (swing-bridges-1871.js) is no road: the cars,
  // omnibuses and hacks pull up short of it and wait, as long as it is open, as for the car ahead.
  let gates = null, gateList = [];
  /** Does a print's footprint reach a span not shut? */
  function onOpenSpan(print) {
    if (!gateList.length || !print?.corners) return false;
    for (const g of gateList) for (const p of print.corners) {
      const de = p[0] - g.c[0], dn = p[1] - g.c[1];
      if (Math.abs(de * g.ue + dn * g.un) < g.half && Math.abs(-de * g.un + dn * g.ue) < g.wide) return true;
    }
    return false;
  }
  /** A car of `line` at `pose` coming onto an open span (its print a few metres on reaching it, its print now not). */
  function spanAhead(line, pose) {
    if (!gateList.length || !pose || pose.dwell || !((pose.tableSpeed ?? pose.speed) > .05)) return false;
    const ahead = line.omnibus ? line.path.at((pose.s + LOOK) % line.path.length, tmp2) : line.path.at(Math.min(line.path.length, pose.s + LOOK), tmp2);
    return onOpenSpan(printOf({ e: ahead.e, n: ahead.n, yaw: yawOf(ahead.de, ahead.dn) }, .2, line)) && !onOpenSpan(printOf(pose, 0, line));
  }
  /** The loop distance the leg a car is on ends at. */
  const legEnd = (line, pose) => (pose.s < line.cusp ? line.cusp : line.path.length);
  /** Does `other` stand at the stub car c is running to, when the timetable would have had it gone? */
  const stubTaken = (line, c, other) => {
    const dw = other.pose?.dwell;
    if (!dw || c.pose?.dwell || (dw.end === 'b') !== (c.pose.s < line.cusp)) return false;
    return !!other.hand || !!c.hand || Math.abs(other.delay - c.delay) > 1;
  };
  /** Kevin, 2026-12-25: the clear way ahead of the car the visitor drives, out to `look` m: { m, why, soft }. */
  function wayAhead(line, c, look) {
    const pose = c.pose, L = line.path.length, env = envelopeOf(line);
    let m = Infinity, why = null, soft = false;
    const nearer = (d, w, s = false) => { if (d < m) { m = Math.max(0, d); why = w; soft = s; } };
    for (const other of line.cars) {
      if (other === c || !other.pose) continue;
      if (line.omnibus) { const d = ((((other.pose.s - pose.s) % L) + L) % L); if (d > 0) nearer(d - 13, 'the omnibus ahead'); continue; }
      const d = other.pose.s - pose.s;
      if (d > 0 && !other.pose.dwell && (pose.s < line.cusp) === (other.pose.s < line.cusp)) nearer(d - 16, 'the car ahead');
      if (!line.single && stubTaken(line, c, other)) nearer(legEnd(line, pose) - pose.s - STUB_CLEAR_M, 'the car ahead');
    }
    let list = [];
    try { list = blockers() ?? []; } catch { list = []; }
    const now = printOf(pose, 0, line), solid = [];
    for (const o of list) {
      const p = o?.print ?? o, x = Array.isArray(p) ? p[0] : p;
      if (x?.corners && Math.hypot(x.corners[0][0] - pose.e, x.corners[0][1] - pose.n) < look + 20 && !overlaps(now, x)) solid.push([x, o?.word ?? 'a team', true]);
    }
    for (const other of lines) {
      if (other === line || !(line.omnibus || other.omnibus)) continue;
      for (const o of other.cars) if (o.built && o.pose && Math.hypot(o.pose.e - pose.e, o.pose.n - pose.n) < look + 20) {
        const x = printOf(o.pose, 0, other);
        if (!overlaps(now, x)) solid.push([x, wordOf(other), true]);
      }
    }
    if (solid.length || gateList.length) for (let d = 1.5; d <= Math.min(look, m); d += 1.5) {
      const s = line.omnibus ? (pose.s + d) % L : Math.min(legEnd(line, pose), pose.s + d), q = line.path.at(s, tmp2);
      const mine = printOf({ e: q.e, n: q.n, yaw: yawOf(q.de, q.dn) }, .2, line);
      if (gateList.length && onOpenSpan(mine) && !onOpenSpan(now)) { nearer(d - 2.5, 'the open bridge'); break; }
      const hit = solid.find(([x]) => overlaps(mine, x));
      if (hit) { nearer(d - 2.5, hit[1], hit[2]); break; }
    }
    return { m, why, soft };
  }
  /** The car (or omnibus) of the line close ahead of car c on its track, as a word, or null. */
  function carAhead(line, c, pose) {
    if (!pose || pose.dwell || !((pose.tableSpeed ?? pose.speed) > .05)) return null;
    for (const other of line.cars) {
      if (other === c || !other.pose) continue;
      if (line.omnibus) {
        const d = (((other.pose.s - pose.s) % line.path.length) + line.path.length) % line.path.length;
        if (d > 0 && d < 16) return line.road ? 'the carriage ahead' : 'the omnibus ahead';
        continue;
      }
      const d = other.pose.s - pose.s;
      if (d > 0 && d < 22 && (pose.s < line.cusp) === (other.pose.s < line.cusp)) return 'the car ahead';
      // Kevin, 2026-12-25: nor in to a stub where a car off its time (the visitor drove it) still stands
      if (!line.single && stubTaken(line, c, other) && legEnd(line, pose) - pose.s < STUB_CLEAR_M) return 'the car ahead';
    }
    return null;
  }

  /** T-4935: does c wait on one that is not itself, round a ring of them, waiting on c? */
  function queued(c) {
    let o = c.blocker;
    for (let i = 0; o && i < 16; i++) { if (o === c) return false; o = o.why ? o.blocker : null; }
    return !!c.blocker;
  }
  /** Held by what is in its way? It waits for a team, a rider or the visitor HOLD_GIVE_UP_S at most, and for
   *  the car ahead (and, `patient`, whoever is ahead or on foot) as long as it stands. */
  function holdFor(line, c, dt) {
    const why = wayClear(line, c, c.pose);
    const behind = why === 'the car ahead' || why === 'the omnibus ahead' || why === 'the carriage ahead' || why === 'the open bridge' || why === 'a standing horse car'
      || (doc.patient && (why === 'someone on the track' || why === 'a street car' || queued(c)));
    if (why && (behind || c.held < HOLD_GIVE_UP_S)) {
      if (!behind) c.held += dt;
      c.why = why;
      return true;
    }
    if (!why) c.held = 0;
    c.why = null;
    return false;
  }

  const floorsOfCar = carFloors(car);
  const findCar = id => { for (const line of lines) for (const c of line.cars) if (`horse-car:${c.id}` === id) return { line, c }; return null; };
  /** Kevin, 2026-12-25: the pair of a car the visitor drives gets its canter and gallop (fetched the first time). */
  async function hurryGaits(c) {
    try {
      const T = await getTools(), [canter, gallop] = await (T.fast ??= Promise.all([T.clip?.('canter'), T.clip?.('gallop')]));
      if (!canter || !c.hand) return;
      for (const h of c.built?.horses ?? []) {
        if (h.fast || !h.gaitOf) continue;
        const d = h.gait.distance; h.gait.dispose();
        h.gait = h.gaitOf({ canter, canterCycle_m: T.spec.canter_stride_m, ...(gallop ? { gallop, gallopCycle_m: T.spec.gallop_stride_m } : {}), gait_m: d }); h.fast = true;
      }
    } catch (error) { problems.push(`horse railways: gaits: ${error.message}`); }
  }
  /** Where the visitor stands driving: beside the driver on the leading platform; at a line end, once the
   *  car has stood, through the car to the other one as the men go: { x, z, turn (0 the way it came .. 1 the way it leaves) }. */
  function driverSpot(pose) {
    const at = sigma => riderSpot(car, sigma), dw = pose.dwell;
    if (!dw) return { ...at(pose.front), turn: 0, front: pose.front };
    const came = dw.end === 'a' ? -1 : 1, t = dw.u * dw.span, q = smooth01((t - 3) / 8), a = at(came), b = at(-came);
    const z = a.z + (b.z - a.z) * q, aisle = smooth01((car.body_m / 2 + car.platform_m * .5 - Math.abs(z)) / (car.platform_m * .5));
    return { z, x: (q < .5 ? a.x : b.x) * (1 - aisle), turn: smooth01((t - .4) / 3), front: came };
  }

  function placeBuilt(line, c, dt, cameraPosition) {
    const b = c.built, pose = c.pose;
    const y = ground(pose.e, pose.n);
    b.root.position.set(pose.e, y, -pose.n);
    b.root.rotation.set(0, pose.bodyYaw, 0);
    b.root.updateMatrixWorld(true);
    const dist = cameraPosition ? Math.hypot(cameraPosition.x - pose.e, cameraPosition.z + pose.n) : 0;
    let step = c.lastS == null ? 0 : Math.abs(pose.s - c.lastS);
    if (step > 50) step = 0;   // round the loop's start (and a jump of the clock)
    c.lastS = pose.s;
    // T-3978: the omnibus's wheels roll the way it goes, each by its own size; a horse car's the way
    // it goes too, forwards on its +z end's leg and back on the other (`front`: it never turns)
    if (b.wheels?.length) { b.roll += step * (pose.front ?? 1); for (const w of b.wheels) w.mesh.rotation.x = (b.roll / w.r) % (2 * Math.PI); }
    // the horses: on the track ahead of the car (or, at a stub, walked round to its other end)
    const fwd = { e: Math.sin(pose.yaw), n: -Math.cos(pose.yaw) };
    const leftOf = { e: -fwd.n, n: fwd.e };   // left of the facing
    const vc = line.car ?? car, bus_ = !!line.omnibus;
    const ahead = vc.horse_ahead_m;
    let k = 0;
    const strap = (a, bpt, w = .035, t = .012) => {
      if (k >= STRAPS) return;
      const d = new THREE.Vector3().subVectors(bpt, a), L = d.length();
      if (L < .01) return;
      const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.clone().normalize());
      m.compose(a.clone().add(bpt).multiplyScalar(.5), q, new THREE.Vector3(w, t, L));
      b.straps.setMatrixAt(k++, m);
    };
    // the driver at the front dash, the conductor at the back (placed first: the reins run to his hand).
    // `feet`: where his soles stand in the world (on the street), else the platform's deck; `walking`
    // (a horse car's crew only): whether he steps as he goes
    const placeMan = (actor, z, x, way = pose.yaw, deck = .72, { feet = null, walking = null } = {}) => {
      if (!actor) return;
      const at = new THREE.Vector3(x, 0, z).applyMatrix4(b.root.matrixWorld);
      const ey = Number.isFinite(feet) ? feet : b.root.position.y + deck;
      const heading = ((way / DEG) % 360 + 360) % 360;
      const bearing = (180 - heading + 360) % 360;
      actor.standY = ey;
      actor.tow = () => ({ e: at.x, n: -at.z, heading: bearing });
      if (walking !== null && actor.setState && actor.state !== (walking ? 'walking' : 'standing')) actor.setState(walking ? 'walking' : 'standing');
      const eye = cameraPosition ?? b.root.position;
      crewLevel(actor, Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z));
      actor.update(dt, eye, dt);
      // Kevin, 2026-12-09 ("I saw inside his head while he was changing over"): a crewman whose body
      // stands about the eye is not drawn, whatever brought them together
      if (cameraPosition && actor.root && Math.hypot(at.x - eye.x, at.z - eye.z) < EYE_CLEAR_M && eye.y > ey - .2 && eye.y < ey + 2.1) actor.root.visible = false;
    };
    const fs = pose.front;
    // Kevin, 2026-12-12: at a stub the driver gets down, unhooks, leads the pair round and hooks on
    // again (lineEndPlan, in the frame of the way the car will leave; the car's own frame is that one
    // turned end for end when it came in with its other end leading)
    const dw = pose.dwell;
    const end = !bus_ && dw ? lineEnd.at(dw.u * (dw.span ?? car.dwell_s), dw.span ?? car.dwell_s) : null;
    const cameFront = dw ? (dw.end === 'a' ? -1 : 1) : 1, flip = -cameFront;
    const lf = end ? pose.leave : null, ll = lf ? { e: -lf.n, n: lf.e } : null;
    const fromLeave = (z, x) => ({ e: pose.e + lf.e * z + ll.e * x, n: pose.n + lf.n * z + ll.n * x });
    const yawLeave = (dz, dx) => yawOf(lf.e * dz + ll.e * dx, lf.n * dz + ll.n * dx);
    const yawTurn = (a, c, f) => a + ((((c - a) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI) * f;
    // the driver's hands: the reins in his left before him while he drives; at a stub as the plan says
    let holdKey = 'reins', holdSpec = REINS_HOLD;
    if (bus_) { holdKey = 'reins'; holdSpec = REINS_HOLD; }
    else if (end) { const h = end.driver.hold; holdKey = `${h.from}|${h.to}|${h.f.toFixed(3)}`; holdSpec = blendHold(h.from, h.to, h.f); }
    if (b.driver?.actions?.setCarry && b.holdKey !== holdKey) { b.driver.actions.setCarry(holdSpec); b.holdKey = holdKey; }
    if (end) {
      const d = end.driver, p = fromLeave(d.z, d.x);
      const deckY = b.root.position.y + .72, groundY = ground(p.e, p.n);
      if (b.driver?.setPosture && !!b.crouched !== d.crouch) { b.driver.setPosture(d.crouch ? 'crouch' : 'stand', { seconds: .45 }); b.crouched = d.crouch; }
      placeMan(b.driver, flip * d.z, flip * d.x, yawLeave(d.dz, d.dx), .72, { feet: groundY + (deckY - groundY) * d.deck, walking: d.walking });
      // the conductor walks through the car the other way, and turns to the way it leaves at his new place
      const w = crewChange(car, cameFront, end.conductor.f);
      const cameYaw = yawOf(pose.came.e, pose.came.n), leaveYaw = yawOf(lf.e, lf.n);
      placeMan(b.conductor, w.conductor.z, w.conductor.x, yawTurn(cameYaw, leaveYaw, end.conductor.turn), .72, { walking: end.conductor.f > .002 && end.conductor.f < .998 });
    } else if (bus_) {
      // T-3898: on the omnibus's box, a little to the right, his feet on the footboard
      placeMan(b.driver, vc.box_z_m ?? vc.body_m / 2 - .42, vc.driver_x_m ?? -.28, pose.yaw, vc.box_m);
    } else {
      if (b.crouched && b.driver?.setPosture) { b.driver.setPosture('stand', { seconds: 0 }); b.crouched = false; }
      const at = crewPlaces(car, fs);
      placeMan(b.driver, at.driver.z, at.driver.x, pose.yaw, .72, { walking: false });
      placeMan(b.conductor, at.conductor.z, at.conductor.x, pose.yaw, .72, { walking: false });
    }
    const front = bus_ ? new THREE.Vector3(0, .95, vc.dash_z_m ?? vc.body_m / 2 + .25).applyMatrix4(b.root.matrixWorld)
      : new THREE.Vector3(0, .95, fs * (car.body_m / 2 + car.platform_m + .1)).applyMatrix4(b.root.matrixWorld);
    // the horses: on the track ahead of the car, or at a stub where the driver has them
    let teamHead = null, teamAt = null;
    if (end) {
      const at = teamRound(end.team.u);
      teamAt = fromLeave(at.z, at.x);
      teamHead = { e: lf.e * at.dz + ll.e * at.dx, n: lf.n * at.dz + ll.n * at.dx };
    }
    // a horse car's evener (LINE_END): hooked under the leading dash while it runs; at a stub as the
    // driver has it: hooked where the car came in, in his hand, hanging behind the pair, hooked again
    let evener = null;
    if (!bus_ && b.horses.length) {
      const hookAt = (sign) => { const p = new THREE.Vector3(0, LINE_END.hook_y_m, sign * (car.body_m / 2 + car.platform_m + .2)).applyMatrix4(b.root.matrixWorld); return p; };
      const drawbar = (sign) => new THREE.Vector3(0, LINE_END.hook_y_m, sign * (car.body_m / 2 + car.platform_m + .1)).applyMatrix4(b.root.matrixWorld);
      if (!end) evener = { at: hookAt(fs), hook: drawbar(fs), hooked: true, left: leftOf };
      else {
        const left = { e: -teamHead.n, n: teamHead.e };
        const back = car.horse_ahead_m - (car.body_m / 2 + car.platform_m + .2);
        const trail = () => { const e = teamAt.e - teamHead.e * back, n = teamAt.n - teamHead.n * back; return new THREE.Vector3(e, ground(e, n) + LINE_END.trail_y_m, -n); };
        // in his hand, held a little in from its near end
        const inHand = () => {
          let g = null;
          try { g = b.driver?.actions?.gripFrame?.('r')?.pos?.clone() ?? null; } catch { g = null; }
          if (!g) return trail();
          const towards = Math.sign((teamAt.e - g.x) * left.e + (teamAt.n + g.z) * left.n) || 1;
          return g.add(new THREE.Vector3(left.e * towards * .3, -.04, -left.n * towards * .3));
        };
        const cameSign = cameFront, leaveSign = -cameFront;
        const where = w => (w === 'came' ? hookAt(cameSign) : w === 'leave' ? hookAt(leaveSign) : w === 'hand' ? inHand() : trail());
        const ev = end.evener, at = ev.f <= 0 ? where(ev.from) : ev.f >= 1 ? where(ev.to) : where(ev.from).lerp(where(ev.to), ev.f);
        const hookedAt = ev.f >= 1 ? ev.to : ev.f <= 0 ? ev.from : null;
        evener = { at, left, hooked: hookedAt === 'came' || hookedAt === 'leave', hook: hookedAt === 'came' ? drawbar(cameSign) : drawbar(leaveSign) };
      }
    }
    for (const h of b.horses) {
      let e, n, yaw, moved = step, speed = pose.speed;
      if (end) {
        const he = teamHead.e, hn = teamHead.n, off = h.side * car.horse_half_spacing_m;   // abreast, to the heading's left
        e = teamAt.e - hn * off; n = teamAt.n + he * off;
        yaw = yawOf(he, hn);
        moved = h.lastE == null ? 0 : Math.min(1, Math.hypot(e - h.lastE, n - h.lastN));
        speed = dt > 0 ? moved / dt : 0;
      } else {
        let q;
        // (each facing the chord of its own length of the track, as the car does: chordAt)
        if (bus_) { q = line.path.at((pose.s + ahead) % line.path.length, tmp2); ({ e: q.de, n: q.dn } = chordAt(line, pose.s + ahead, null)); }   // on along its round, standing or going
        else if (!dw) {
          // on the track ahead, following its curves; past a stub's end, straight on
          const s = pose.s + ahead, cuspAt = pose.s < line.cusp ? line.cusp : line.path.length;
          if (s <= cuspAt) { q = line.path.at(s, tmp2); ({ e: q.de, n: q.dn } = chordAt(line, s, pose.s < line.cusp ? 'out' : 'back')); }
          else q = { e: pose.e + fwd.e * ahead, n: pose.n + fwd.n * ahead, de: fwd.e, dn: fwd.n };
        } else q = { e: pose.e + fwd.e * ahead, n: pose.n + fwd.n * ahead, de: fwd.e, dn: fwd.n };
        const lx = -q.dn, ln = q.de;
        e = q.e + lx * h.side * vc.horse_half_spacing_m; n = q.n + ln * h.side * vc.horse_half_spacing_m;
        yaw = yawOf(q.de, q.dn);
        if (dw) speed = 0;
      }
      h.lastE = e; h.lastN = n;
      h.root.position.set(e, ground(e, n), -n);
      h.root.rotation.set(0, yaw, 0);
      h.gait.advance(moved, speed, dt);
      h.lods.update(dist);
      h.root.updateMatrixWorld(true);
      // T-3844: the fitted tack is drawn while the horse is near enough to see it
      const tk = h.tack, close = dist < TACK_DETAIL_M;
      if (tk) tk.mesh.visible = h.lods.level !== 'far';
      if (tk && h.lods.level !== 'far') {
        // the head: cheek pieces from the noseband up to the poll strap, blinkers at the eyes, the bit
        // across the mouth below the noseband with a ring at each side
        const under = tk.band('noseband', 'bottom'), crown = tk.band('pollstrap', 'top');
        const rings = {};
        for (const [side, key] of [['left', 'cheek_left'], ['right', 'cheek_right']]) {
          const nose = tk.band('noseband', side), poll = tk.band('pollstrap', side);
          const cheek = [nose, ...(close ? tk.guides[key].map(tk.guide) : []), poll];
          for (let i = 1; i < cheek.length; i++) strap(cheek[i - 1], cheek[i], .028, .008);
          // the blinker: a leather cup hung from the cheek piece, beside the eye
          const eye = cheek[cheek.length - 1].clone().lerp(cheek[0], .3);
          const outward = eye.clone().sub(crown.clone().lerp(under, .5)).setY(0).normalize();
          const cup = eye.clone().addScaledVector(outward, .035);
          strap(cup.clone().add(new THREE.Vector3(0, .065, 0)), cup.clone().add(new THREE.Vector3(0, -.06, 0)), .12, .012);
          rings[side] = nose.clone().lerp(under, .45).add(new THREE.Vector3(0, -.035, 0));
        }
        strap(rings.left, rings.right, .014, .014);                       // the bit
        h.bitRings = rings;
      } else h.bitRings = null;
      // traces from the collar along each side to the swingletree (a horse car's) or the dash
      const hl = evener ? evener.left : leftOf, hitch = evener ? evener.at : front;
      for (const s of [1, -1]) {
        const whip = hitch.clone().add(new THREE.Vector3(hl.e * s * .25 + hl.e * h.side * .35, 0, -(hl.n * s * .25 + hl.n * h.side * .35)));
        if (tk && tk.mesh.visible) {
          // the horse's left is +x in its own frame: the near trace is `trace_left`
          const sideName = s === 1 ? 'left' : 'right';
          const run = [tk.band('full_collar', sideName), ...(close ? tk.guides[`trace_${sideName}`].filter((_, i) => i % 3 === 0).map(tk.guide) : []), whip];
          for (let i = 1; i < run.length; i++) strap(run[i - 1], run[i]);
        } else strap(h.hook[s](), whip);
      }
      // its swingletree, across behind it
      if (evener) {
        const c = hitch.clone().add(new THREE.Vector3(hl.e * h.side * .35, 0, -hl.n * h.side * .35)), across = new THREE.Vector3(hl.e * .31, 0, -hl.n * .31);
        strap(c.clone().sub(across), c.clone().add(across), .045, .045);
      }
    }
    // a horse car's evener: the bar the two swingletrees hang from, hooked at its middle to the drawbar
    if (evener) {
      const across = new THREE.Vector3(evener.left.e * .42, 0, -evener.left.n * .42);
      strap(evener.at.clone().sub(across), evener.at.clone().add(across), .055, .055);
      if (evener.hooked) strap(evener.at, evener.hook, .03, .03);
    }
    // the reins: from each bit ring back over the dash to the driver's left hand (the right is
    // for the brake), or, without the fitted bridle, from the bit to where his hands are. At a stub
    // he has them in his right hand, and from the street they run straight from the bits to it.
    if (b.driver) {
      const gripOf = side => { try { return b.driver.actions?.gripFrame?.(side)?.pos?.clone() ?? null; } catch { return null; } };
      const rh = end ? end.driver.reinHand : 'l';
      let grip = typeof rh === 'string' ? gripOf(rh) : (() => { const a = gripOf(rh.from), c = gripOf(rh.to); return a && c ? a.lerp(c, rh.f) : a ?? c; })();
      grip ??= (bus_ ? new THREE.Vector3(-.2, vc.box_m + .55, (vc.box_z_m ?? vc.body_m / 2 - .42) + .32)
        : new THREE.Vector3(0, 1.85, fs * (car.body_m / 2 + car.platform_m * .45))).applyMatrix4(b.root.matrixWorld);
      const dashAt = end ? (() => { const z = (end.team.u < .5 ? -1 : 1) * (car.body_m / 2 + car.platform_m + .1), p = fromLeave(z, 0); return new THREE.Vector3(p.e, b.root.position.y + .95, -p.n); })() : front;
      const over = dashAt.clone().add(new THREE.Vector3(0, .9, 0)), wOver = end ? end.reinsOverDash : 1;
      for (const h of b.horses) {
        const rein = ring => { const mid = ring.clone().lerp(over, .55).lerp(ring.clone().lerp(grip, .5), 1 - wOver); strap(ring, mid, .018, .006); strap(mid, grip, .018, .006); };
        if (h.bitRings) for (const side of ['left', 'right']) rein(h.bitRings[side]);
        else if (h.bit) strap(h.bit(), grip, .02, .008);
      }
    }
    // the pole between an omnibus's or a carriage's pair. T-3868: it ends at the neck yoke, the bar
    // hung across between the bottoms of the two collars, where the pole is held up (before, it ran
    // on past the leaders' heads). A horse car has none: it is double-ended, and its pair draws on
    // the evener at whichever end leads.
    // T-4935: one horse goes between two shafts, held up at its collar
    if (bus_ && vc.shafts && b.horses.length === 1) for (const s of [1, -1]) {
      const h = b.horses[0], from = front.clone().add(new THREE.Vector3(leftOf.e * s * .3, -.1, -leftOf.n * s * .3)), to = h.hook[s]().clone().add(new THREE.Vector3(leftOf.e * s * .1, -.12, -leftOf.n * s * .1));
      strap(from, to, .045, .045);
    }
    if (bus_ && b.horses.length === 2) {
      const yokeEnds = b.horses.map(h => neckYokeEnd(h));
      const tip = yokeEnds[0].clone().lerp(yokeEnds[1], .5);
      strap(yokeEnds[0], yokeEnds[1], .05, .05);
      strap(front, tip, .07, .07);
    }
    b.straps.count = k;
    b.straps.instanceMatrix.needsUpdate = true;
  }

  function update(dt, cameraPosition, { paused = false, hidden: hide = false } = {}) {
    if (!Number.isFinite(dt) || dt < 0) dt = 0;
    const tier = detail();
    const level = coarse || tier === 'light' ? 'light' : tier === 'balanced' ? 'balanced' : 'full';
    // the track cells near the eye
    const tr = TRACK_REACH[level];
    if (cameraPosition) for (const cell of cells) {
      cell.mesh.visible = Math.hypot(cell.centre[0] - cameraPosition.x, cell.centre[1] + cameraPosition.z) < tr + CELL_M * .71;
      if (cell.bed) cell.bed.visible = cell.mesh.visible;
    }
    // T-3844: the fire's warped rails, from the minute the fire's clock has each piece's street catching
    warpNow = fireMinute();
    if (fireWarp && !fireAsked && warpNow !== null) askFire();
    for (const cell of cells) {
      if (fire && cell.mesh.visible) warpCell(cell, warpNow);
      else if (cell.warped) cell.warped.visible = false;
    }
    const h = hour(), d = date();
    lastHour = h; lastDate = d;
    running = inService(doc.hours, h, d);
    const showCars = running && !hide && !hidden();
    if (!paused) clock += dt;
    const reach = REACH[level], cap = CAP[level], hackCap = HACK_CAP[level];
    // T-4170: the street spans not shut this frame
    try { gateList = gates ? (gates() ?? []) : []; } catch { gateList = []; }
    const want = [], wantHacks = [];
    if (!paused) frame++;
    // Kevin, 2026-12-09 (BRAKE_S): a car's time slips at the rate its brake is on, which rises
    // toward 1 while it is held and falls back once its way is clear, so it slows to a stand and
    // gets away again instead of stopping dead in one frame and starting at full pace in the next
    // (and a car the visitor drove on ahead of its time falls back to it as one behind makes it up)
    const madeUp = (delay, by) => (Math.abs(delay) <= by ? 0 : delay - Math.sign(delay) * by);
    const brake = (b, on) => (paused ? b : Math.max(0, Math.min(1, b + (on ? 1 : -1) * dt / BRAKE_S)));
    for (const line of lines) {
      // T-3844: a single line's cars keep one time between them (they pass only at the turnouts the
      // timetable lays): while one is held, all of the line's cars stand, and the line makes it up
      // when none of its cars is near enough to be seen.
      // Kevin, 2026-12-25: the visitor has the reins of one of them: the timetable is put where the car
      // is (a single line's all together, so its cars still meet where they can pass)
      const driven = line.cars.find(c => c.hand) ?? null;
      if (driven) {
        const own = driven.hand, u = line.table.timeAt({ s: own.s, leg: own.leg, dwell: own.dwell?.end ?? null, t: own.dwell?.t ?? 0 });
        const off = clock + driven.k * line.service.headway_s + 30 - u, was = line.single ? line.delay : driven.delay, T = line.table.period;
        const delay = off - T * Math.round((off - was) / T);
        if (line.single) { line.delay = delay; line.brake = 0; line.holding = false; line.held = false; } else driven.delay = delay;
      } else if (line.single) {
        line.brake = brake(line.brake ?? 0, line.holding);
        line.held = line.brake > 0;
        if (!paused) line.delay += dt * line.brake;
        if (!line.holding && !line.brake && !line.cars.some(c => c.built)) line.delay = madeUp(line.delay, dt * .5);
        line.holding = false;
      }
      for (const c of line.cars) {
        if (c.hand) { c.brake = 0; c.wantHold = false; }
        else if (!line.single) {
          c.brake = brake(c.brake ?? 0, c.wantHold);
          if (!paused) c.delay += dt * c.brake;
          // a car out of sight makes up the time it lost (but never through the car ahead: below)
          // T-4935: on a `patient` road one in sight does too, by driving a little faster, or a queue
          // at the gates would keep together for the rest of the day
          if ((!c.built || doc.patient) && !c.wantHold && !c.brake) c.delay = madeUp(c.delay, dt * (c.built ? .15 : .5));
        }
        c.place = c.hand ? c.hand.place : line.table.place(clock + c.k * line.service.headway_s - (line.single ? line.delay : c.delay) + 30);
        c.pose = poseAt(line, c.place);
        c.pose.tableSpeed = c.place.speed;
        if (!c.hand) c.pose.speed *= line.single && driven ? Math.min(1, driven.hand.v / driven.hand.crew) : 1 - (line.single ? line.brake : c.brake);
        if (!showCars || !cameraPosition) continue;
        const dist = Math.hypot(c.pose.e - cameraPosition.x, c.pose.n + cameraPosition.z);
        // the car a visitor rides is always kept (seat() marks it each frame), and a built car keeps
        // its place a little past the reach and ahead of an unbuilt one (KEEP_BIAS_M)
        const ridden = c.riddenAt != null && frame - c.riddenAt <= 2;
        if (ridden || dist < reach + (c.built ? KEEP_BIAS_M : 0)) (line.road ? wantHacks : want).push({ line, c, dist, nearness: ridden ? -1 : c.built ? dist - KEEP_BIAS_M : dist });
      }
      // Kevin, 2026-12-09 ("it kept creeping up and then it would disappear and then it would
      // reappear right on top of us"): a car of a double line or an omnibus run out of sight is held
      // behind the car ahead too, as a drawn one is (wayClear). Before, only drawn cars were: a car
      // making up its time unseen ran on through the one ahead, standing or ridden, and was drawn there.
      if (!line.single) for (const c of line.cars) if (!c.built && !c.hand) c.wantHold = doc.patient && line.road ? (paused ? c.wantHold : holdFor(line, c, dt)) : !!carAhead(line, c, c.pose) || spanAhead(line, c.pose);
      // T-4170: a single line's cars stand together while one of them, drawn or not, waits for an open span
      else if (gateList.length && line.cars.some((c) => !c.built && spanAhead(line, c.pose))) line.holding = true;
    }
    want.sort((a, b) => a.nearness - b.nearness);
    wantHacks.sort((a, b) => a.nearness - b.nearness);
    const drawn = want.slice(0, cap).concat(wantHacks.slice(0, hackCap));
    const keep = new Set(drawn.map(w => w.c));
    for (const line of lines) for (const c of line.cars) {
      if (c.built && !keep.has(c)) { release(c.built); c.built = null; c.lastS = null; }
    }
    // Kevin, 2026-12-11: every car not drawn built, out to CARD_FAR, as its card (none pops in)
    try { updateCards(paused ? 0 : dt, cameraPosition, showCars, level); } catch (error) { problems.push(`horse railways: cards: ${error.message}`); }
    if (!showCars) return;
    for (const { line, c } of drawn) {
      if (!c.built && !c.building) {
        c.building = true;
        build(line, c).then(b => { c.building = null; if (keep.has(c) && running) { c.built = b; } else release(b); })
          .catch(error => { c.building = null; problems.push(`horse railways: ${error.message}`); });
        continue;
      }
      if (!c.built) continue;
      // held by what is in its way: it pulls up and stands, and its time slips. It waits for a team,
      // a rider or the visitor HOLD_GIVE_UP_S at most, and for the car ahead as long as it stands
      // (Kevin, 2026-12-09: after 25 s a car ran on through the car in front, the one he rode).
      if (!line.omnibus) {
        const g = c.riddenAt != null && frame - c.riddenAt <= 2 ? openGeomFor(line.service.operator) : geomFor(line.service.operator);
        if (c.built.body.geometry !== g) c.built.body.geometry = g;
      }
      if (!paused && !c.hand && !(line.single && line.cars.some(o => o.hand))) {
        const stop = holdFor(line, c, dt);
        if (line.single) { if (stop) line.holding = true; } else c.wantHold = stop;
      }
      try { placeBuilt(line, c, paused ? 0 : dt, cameraPosition); } catch (error) { problems.push(`horse railways: ${error.message}`); release(c.built); c.built = null; }
    }
  }

  return {
    group, doc,
    update,
    /** T-4170: fn() → the street swing spans not shut, [{ c: [e, n], ue, un, half, wide }]: no car drives onto one. */
    setGates(fn) { gates = typeof fn === 'function' ? fn : null; },
    get running() { return running; },
    /** T-4109: each built car, omnibus, hack and carriage with its horses, for the people on foot to keep out of (team-bodies.js). */
    bodies(all = false) {
      const out = [];
      for (const line of lines) for (const c of line.cars) if ((c.built || all) && c.pose) out.push({ id: `horse-car:${c.id}`, e: c.pose.e, n: c.pose.n, yaw: c.pose.yaw, env: envelopeOf(line) });
      return out;
    },
    /** Each built car, omnibus and hack for street-traces.js: its horses' roots, and its wheels where
     *  they run on the road (a horse car's run on its rails). Kept with the vehicle, one each. */
    hauled(list) {
      for (const line of lines) for (const c of line.cars) if (c.built && c.pose) {
        const b = c.built;
        list.push(b.trace ??= { id: `horse-car:${c.id}`, root: b.root, horses: b.horses, rails: !line.omnibus, hubs: (line.omnibus ? b.wheels : []).map(w => w.mesh) });
      }
    },
    /** What a team must not drive into: each built car, its horses and its platforms. */
    obstacles() {
      const out = [];
      // Kevin, 2026-12-09 ("the wagons should move for the trains"): a car under way also claims the
      // track GIVE_WAY_M on past its leaders and a little to each side, so a town team pulls up short
      // of a coming car (town-transport.js obstacleClear) instead of driving into its way; standing or
      // pulled up, it claims only itself, so a team it waits for is free to go on.
      for (const line of lines) for (const c of line.cars) if (c.built && c.pose) {
        const env = envelopeOf(line), going = !c.pose.dwell && c.pose.speed > .05;
        const print = going ? footprintOfPose({ e: c.pose.e, n: c.pose.n, yaw: c.pose.yaw }, [env[0] - .3, env[1], env[2] + .3, env[3] + GIVE_WAY_M], 0) : printOf(c.pose, 0, line);
        out.push({ id: `horse-car:${c.id}`, word: wordOf(line), print });
      }
      return out;
    },
    snapshot() {
      const built = [];
      for (const line of lines) for (const c of line.cars) if (c.built && c.pose) built.push({ id: c.id, kind: line.kind ?? 'car', e: +c.pose.e.toFixed(2), n: +c.pose.n.toFixed(2),
        yaw: +c.pose.yaw.toFixed(3), dwell: !!c.pose.dwell, stand: c.pose.dwell ? +(c.pose.dwell.u * (c.pose.dwell.span ?? 0)).toFixed(2) : null, held: c.why ?? null, horses: c.built.horses.length, people: [c.built.driver, c.built.conductor].filter(Boolean).length,
        bridled: c.built.horses.filter(h => h.tack).length, reins: !!c.built.reinsHeld,
        driver: c.built.driver ? { body: !!c.built.driver.body, lod: c.built.driver.lod ?? null, d: +(+c.built.driver.distance).toFixed(1), hand: !!handOf(c.built.driver),
          at: [+(+c.built.driver.e).toFixed(2), +(+c.built.driver.n).toFixed(2)] } : null,
        conductor: c.built.conductor ? { body: !!c.built.conductor.body, lod: c.built.conductor.lod ?? null } : null });
      return { running, hour: lastHour, date: lastDate, clock: +clock.toFixed(2), cells: cells.length, cellsShown: cells.filter(x => x.mesh.visible).length,
        fire: !!fire, minute: warpNow === null ? null : Math.round(warpNow),
        warped: cells.reduce((a, x) => a + (x.warped?.visible ? Math.max(0, x.shown) : 0), 0),
        lines: lines.map(l => ({ id: l.service.id, single: l.single, cars: l.cars.length, period_s: Math.round(l.table.period) })), built };
    },
    /**
     * T-3978: the built cars and omnibuses a visitor near (e, n) could step onto (transit-ride.js):
     * { id, kind, word, name, e, n, yaw, length, width, speed }.
     */
    boardable(e, n, r = 40) {
      const out = [];
      if (!running) return out;
      for (const line of lines) for (const c of line.cars) {
        const p = c.pose;
        if (!c.built || !p || Math.hypot(p.e - e, p.n - n) > r) continue;
        if (line.road) continue;   // T-4141: a hack or a private carriage is not boarded here
        const bus_ = !!line.omnibus, vc = line.car ?? car;
        const board = String(line.service.board ?? line.service.name ?? line.service.id);
        out.push({ id: `horse-car:${c.id}`, kind: bus_ ? 'omnibus' : 'horsecar', word: bus_ ? 'omnibus' : 'horse car',
          name: `${bus_ ? 'Omnibus' : 'Horse car'} · ${titleWords(board)}`, e: p.e, n: p.n, yaw: p.bodyYaw,
          y: c.built.root.position.y, height: bus_ ? vc.roof_m : car.roof_m,
          length: bus_ ? vc.body_m + .9 : car.body_m + 2 * car.platform_m, width: bus_ ? vc.track_m : car.width_m, speed: p.speed ?? 0 });
      }
      return out;
    },
    /**
     * T-3978: where a visitor riding car `id` stands this frame: on the horse car's platform they
     * stepped onto (`u`; without it, the back one) across from its crewman, or on the omnibus's box
     * beside its driver. { e, n, y (their feet), heading, speed, halfWidth, seated, platform, body } or null
     * when the car is no longer drawn (out of service). `body` (T-4118) is the car's middle and length, for
     * the views from behind and above (transit-ride.js).
     */
    seat(id, { u = null } = {}) {
      for (const line of lines) for (const c of line.cars) {
        if (`horse-car:${c.id}` !== id) continue;
        const b = c.built, p = c.pose;
        if (!b || !p || !running) return null;
        c.riddenAt = frame;   // the car ridden is never put away while it is (update)
        const bus_ = !!line.omnibus, vc = line.car ?? car;
        // Kevin, 2026-12-09: on the platform the visitor stepped onto (`u`, transit-ride.js boardU: how
        // far along the car's +z end they stood when they boarded), on the far side from its crewman,
        // and facing with the body, which never turns: at a line end the eye stays where it is
        // (riderSpot) instead of jumping to the other platform and turning half round
        const sigma = Number.isFinite(u) && Math.abs(u) > 1e-6 ? Math.sign(u) : -p.front;
        const spot = bus_ ? null : c.hand ? driverSpot(p) : riderSpot(car, sigma);
        const local = bus_ ? new THREE.Vector3(.3, vc.box_m - .25, vc.body_m / 2 - .42) : new THREE.Vector3(spot.x, .72, spot.z);
        const at = local.applyMatrix4(b.root.matrixWorld);
        const yaw = bus_ ? p.yaw : p.bodyYaw;
        const de = Math.sin(yaw), dn = -Math.cos(yaw);
        const heading = ((Math.atan2(de, dn) * 180 / Math.PI) + 360 + (c.hand && spot ? (spot.front < 0 ? 180 : 0) + 180 * spot.turn : 0)) % 360;
        // Kevin, 2026-12-11 ("since it goes back and forth there is no way to get the actual behind
        // view"): the way the car goes, which on a double-ended car is its body's way only on the out
        // leg; at a line end it turns with the team (the view from behind swings round after it)
        const travel = ((Math.atan2(Math.sin(p.yaw), -Math.cos(p.yaw)) * 180 / Math.PI) + 360) % 360;
        return { e: at.x, n: -at.z, y: at.y, heading, travel, speed: p.speed ?? 0, halfWidth: (bus_ ? vc.track_m : car.width_m) / 2, seated: bus_, platform: bus_ ? null : sigma,
          // T-4118: the car's middle and length, for the views from behind and above (transit-ride.js);
          // Kevin, 2026-12-11 (the Clark Street bridge in the view from behind): and the height its
          // wheels run at, the bridge deck or the street, so that view looks at the car and not at
          // the river under it
          body: { e: p.e, n: p.n, y: b.root.position.y, length: bus_ ? vc.body_m + .9 : car.body_m + 2 * car.platform_m } };
      }
      return null;
    },
    /** Kevin, 2026-12-25: the floor of the horse car the visitor rides, to walk about (ride-walk.js); an omnibus is ridden on its box. */
    room(id) {
      const f = findCar(id);
      if (!f || f.line.omnibus || !f.c.built || !f.c.pose || !running) return null;
      const p = f.c.pose, heading = ((Math.atan2(Math.sin(p.bodyYaw), -Math.cos(p.bodyYaw)) * 180 / Math.PI) + 360) % 360;
      return { e: p.e, n: p.n, heading, y: f.c.built.root.position.y + .76, floors: floorsOfCar };
    },
    /** Kevin, 2026-12-25 ("i could not switch to driving"): the reins of the car the visitor rides (transit-ride.js). */
    controls(id) {
      const f = findCar(id);
      if (!f || !f.c.built || !running || f.line.standing || f.line.road) return null;
      return { label: 'Take the reins', back: 'Hand back the reins', said: 'You have the reins', gave: 'The driver takes the reins', seat: f.line.omnibus ? 'box' : 'platform', verb: 'Driving' };
    },
    take(id) {
      const f = findCar(id);
      if (!f?.c.built || !f.c.place || f.line.cars.some(c => c.hand)) return false;
      const { line, c } = f, vc = line.car ?? car;
      const at = { ...c.place, speed: c.pose.speed };
      // waiting its turn back from a stub: it stands on the track there, and may go on
      c.hand = createHand({ v: vc.speed_m_s, accel: vc.speed_m_s / ACCEL_S, cusp: line.cusp, length: line.path.length,
        change_s: line.omnibus ? 0 : lineEnd.total + .5, stand_s: line.table.stand }, at);
      c.held = 0; c.why = null;
      hurryGaits(c);
      return true;
    },
    give(id) {
      const f = findCar(id), own = f?.c.hand;
      if (!own) return;
      f.c.hand = null;
      // the pair picks up from the pace they are at
      const b = own.dwell ? 0 : Math.max(0, Math.min(1, 1 - own.v / own.crew));
      if (f.line.single) f.line.brake = b; else f.c.brake = b;
    },
    drive(id, ctl, dt) {
      const f = findCar(id), own = f?.c.hand;
      if (!own || !f.c.pose) return null;
      const throttle = Number.isFinite(ctl?.throttle) ? Math.max(-1, Math.min(1, ctl.throttle)) : 0;
      own.step(dt, throttle, look => wayAhead(f.line, f.c, look));
      return { speed: own.v, held: own.held, over: own.over };
    },
    /** Every car's place now ({ id, omnibus, built, e, n, speed }): for a stand or a test. */
    places() {
      const out = [];
      for (const line of lines) for (const c of line.cars) if (c.pose) out.push({ id: c.id, omnibus: !!line.omnibus, kind: line.kind ?? 'car', built: !!c.built,
        e: c.pose.e, n: c.pose.n, speed: c.pose.speed ?? 0 });
      return out;
    },
    /** The cars of a line nearest (e, n): for a stand or a test. */
    nearest(e, n) {
      let best = null;
      for (const line of lines) for (const c of line.cars) if (c.pose) {
        const d = Math.hypot(c.pose.e - e, c.pose.n - n);
        if (!best || d < best.d) best = { id: c.id, d, e: c.pose.e, n: c.pose.n };
      }
      return best;
    },
    /** Jump the clock (a test or a stand): seconds. */
    setClock(t) { clock = t; },
    /** Kevin, 2026-12-11: the cars drawn as cards this frame: { id, kind, d, fade }, nearest first. */
    cardList() { return cards.list.map(({ line, c, dist, fade }) => ({ id: c.id, kind: line.kind ?? 'car', d: +dist.toFixed(1), fade: +fade.toFixed(3) })); },
    /** The cards' atlas and how many were drawn ({ drawn, baked, kinds, atlas: [w, h] | null, bytes }). */
    cardCensus() { return { drawn: cards.drawn, listed: cards.list.length, waiting: cards.waiting ?? 0, frame, baked: cards.baked, kinds: [...cardKinds.values()].map(k => k.status),
      atlas: cards.atlas ? [cards.atlas.width, cards.atlas.height] : null, bytes: cards.atlas ? Math.round(cards.atlas.width * cards.atlas.height * 4 * 4 / 3) : 0 }; },
    /** The cards' atlas read back, for a QA tool ({ width, height, pixels } RGBA, bottom row first); null before the first card. */
    cardAtlas() {
      if (!cards.atlas || !renderer) return null;
      const { width, height } = cards.atlas, pixels = new Uint8Array(width * height * 4);
      renderer.readRenderTargetPixels(cards.atlas, 0, 0, width, height, pixels);
      return { width, height, pixels };
    },
    dispose() {
      disposed = true; dropCards();
      for (const line of lines) for (const c of line.cars) { release(c.built); c.built = null; }
      for (const cell of cells) { cell.mesh.geometry.dispose(); cell.bed?.geometry.dispose(); cell.warped?.geometry.dispose(); }
      trackMat.dispose(); pathMat.dispose(); mergedMat.dispose(); pathMat.map?.dispose(); mergedMat.map?.dispose(); warpMat.dispose(); strapGeom.dispose(); strapMat.dispose(); collarGeom.dispose(); collarMat.dispose(); lettering.dispose(); busLettering?.dispose();
      for (const g of paintedGeom.values()) g.dispose();
      for (const g of openGeom.values()) g.dispose();
      for (const g of busWheelGeom.values()) g.dispose();
      for (const g of carWheelGeom.values()) g.dispose();
      for (const m of bodyMats.values()) m.dispose();
      for (const m of letterMats.values()) { m.map?.dispose(); m.dispose(); }
      tools?.then(T => { T.tack?.asset?.scene.traverse(n => { if (n.isMesh) { n.geometry.dispose(); n.material.dispose?.(); } }); }, () => {});
      group.removeFromParent();
    },
  };
}
