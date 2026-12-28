// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * hall-visitors-1893.js — T-4430: people inside the five exhibition halls, seen through the doors.
 *
 * The door views (hall-interiors-1893.js: Manufactures, Electricity, Fine Arts, Machinery and the
 * Golden Door of Transportation) were drawn empty: show cases, engines, urns and a carriage with
 * nobody before them, on days the fair counted a hundred thousand and more inside its gates, most
 * of them in the halls (fair-attendance-1893.js outdoorShare: by day six in ten were indoors).
 *
 * Each view keeps a few places to stand (before a case, round an engine, at an urn) and the two
 * far openings people come through: a visitor steps out of one, walks up the aisle, stops to look,
 * turns and goes back the way they came. How many are about is the day's crowd indoors at the
 * hour (crowdAt(day, h).inside less those out of doors), each place or walker with its own turn (`turnAt`)
 * (out while it is under that share). Nobody pops: a place changes hands only while the
 * visitor is too far off to see through the door (CHANGE_M), and a walker joins or stops only
 * while through the far opening.
 *
 * Drawn as the trains' riders are (fair-figures-1893.js): the fair's own dresses posed once and
 * instanced, standing or in a frame of the walk. Reconstructed (liberty L-1893-hall-visitors-4430):
 * where they stand and walk, and how many of the crowd indoors one view shows.
 */
import { VISITOR_SHARE } from './fair-parties.js';
import * as THREE from 'three';
import { crowdAt, outdoorShare } from './fair-attendance-1893.js';
import { WALK_FRAMES, WALK_CYCLE_S } from './fair-figures-1893.js';

/** People indoors (all the halls together) at which a view is as full as it gets. */
export const FULL_INDOORS = 50000;
/** A view's people change only while the eye is at least this far from its door (m). */
export const CHANGE_M = 40;
/** Past this from the door, a view draws nobody: through a doorway they are a pixel or two (m). */
export const SEEN_M = 120;
/** Walking pace through the halls (m/s), and the walk's ground covered per baked cycle. */
export const PACE_M_S = 1.1;
/** Turning about where they stopped (s). */
export const TURN_S = 0.8;

/**
 * Where people stand in each view: [u, w, look u, look w], u to the right of the door's middle,
 * w inward from the sill (hall-interiors-1893.js's own frame). Each clear of the cases, engines,
 * urns, piers and the carriage drawn there; facing what they came to see.
 */
export const PLACES = Object.freeze({
  manufactures: [
    [-7.35, 4.6, -8.6, 4.6], [7.35, 6.9, 8.6, 6.9], [-7.35, 11.8, -8.6, 11.8], [7.35, 13.9, 8.6, 13.9],
    [-7.35, 19.2, -8.6, 19.2], [7.35, 4.6, 8.6, 4.6], [-7.35, 13.9, -8.6, 13.9], [7.35, 19.8, 8.6, 19.8],
    [2.0, 10.4, 2.6, 11.0], [2.6, 11.0, 2.0, 10.4], [-3.0, 16.0, -2.4, 16.6], [-2.4, 16.6, -3.0, 16.0],
    [0.6, 21.5, 0, 25], [-0.8, 21.8, 0, 25], [-6.9, 6.9, -8.6, 6.9], [6.9, 11.8, 8.6, 11.8],
    [3.2, 6.2, 7.8, 6.2], [-1.2, 8.0, -0.4, 8.6], [-0.4, 8.6, -1.2, 8.0], [1.0, 14.5, 0, 25], [3.4, 17.5, 8.6, 17.5],
    [-6.4, 9.5, -8.6, 11.0], [6.4, 16.0, 8.6, 17.6], [-1.8, 3.2, 0, 25], [2.4, 3.6, 0, 25], [0.2, 18.2, 0.8, 18.9], [0.8, 18.9, 0.2, 18.2],
  ],
  arts: [
    [0.85, 3.6, 1.86, 3], [-0.85, 3.6, -1.86, 3], [2.95, 2.4, 1.86, 3], [-2.95, 2.4, -1.86, 3],
    [0.8, 9.7, 1.86, 9], [-0.8, 9.7, -1.86, 9], [2.9, 8.0, 1.86, 9], [-2.9, 8.0, -1.86, 9], [0.2, 12.2, 0, 14], [0.3, 6.2, -1.86, 3], [-0.9, 12.8, 0, 14],
  ],
  machinery: [
    [-2.85, 4.7, -1.5, 4.6], [2.85, 4.3, 1.5, 4.6], [-0.6, 2.6, -0.4, 4.1], [0.9, 2.75, 0.9, 4.5],
    [1.7, 6.3, 1.2, 5.2], [-1.9, 6.3, -1.0, 5.2], [-0.2, 6.9, 0, 5.2], [2.9, 2.2, 1.5, 4.0], [-2.6, 2.3, -1.5, 4.0],
  ],
  transportation: [
    [1.35, 4.6, 2.5, 4.6], [3.4, 2.9, 3.4, 4.4], [2.4, 6.3, 3.0, 5.0], [2.6, 8.7, 2.7, 9.9],
    [1.3, 8.8, 1.8, 9.9], [4.6, 11.0, 3.4, 10.3], [-1.8, 5.2, 2.8, 4.6], [-0.6, 2.4, 2.5, 4.6], [-2.2, 8.0, 2.0, 9.9], [0.4, 6.8, 2.8, 4.6],
  ],
  electricity: [
    [0, 4.3, 1.6, 4.3], [0.05, 3.4, -1.6, 4.3], [2.95, 4.4, 1.6, 4.3], [-2.95, 4.4, -1.6, 4.3],
    [0.9, 7.2, 0.4, 8.4], [-0.9, 7.2, -0.4, 8.4], [0.1, 6.6, 0, 9], [0.4, 11.6, 0.4, 10.6], [-0.6, 11.6, -0.4, 10.6], [2.95, 2.3, 1.6, 3.2],
  ],
});
/**
 * Where a walker coming through each far opening stops, as [nearest w, furthest w]: short of
 * anything drawn in the opening's line (Fine Arts' urns, the dynamos' stands, the carriage and
 * the ship model on the right of the Golden Door). [left opening, right opening].
 */
export const STOPS = Object.freeze({
  manufactures: [[3, 18], [3, 18]],
  arts: [[10.4, 12], [10.4, 12]],
  machinery: [[7.2, 11], [7.2, 11]],
  transportation: [[2.5, 11], [11.2, 12.5]],
  electricity: [[6.3, 11], [6.3, 11]],
});
/** Walkers each opening keeps, at most. */
export const WALKERS = 2;

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}
function stream(seed) {
  let s = seed || 1;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

/** How full the views are on `day` at hour `h` (0..1): the day's crowd indoors, of FULL_INDOORS. */
export function indoorLoad(day, h) {
  const c = crowdAt(day, h);
  if (c.closed || !(c.inside > 0)) return 0;
  return VISITOR_SHARE * Math.min(1, c.inside * (1 - outdoorShare(h)) / FULL_INDOORS);
}

/**
 * Where a walker of a cycle is at `t` s: { state: 'gone'|'walk'|'stand', w, back, f, turn }.
 * Out of the opening at w0 to `stop`, `pause` s there (the last TURN_S turning about), back to
 * w0, then `gone` s through the opening. Pure.
 */
export function walkerAt(t, { w0, stop, pause, gone, phase }) {
  const walk = Math.max(0, w0 - stop) / PACE_M_S;
  const period = walk * 2 + pause + gone;
  let s = ((t + phase * period) % period + period) % period;
  const frame = (x) => Math.floor(x * WALK_FRAMES / WALK_CYCLE_S) % WALK_FRAMES;
  if (s < walk) return { state: 'walk', w: w0 - s * PACE_M_S, back: false, f: frame(s), turn: 0 };
  s -= walk;
  if (s < pause) {
    const turn = Math.max(0, Math.min(1, (s - (pause - TURN_S)) / TURN_S));
    return { state: 'stand', w: stop, back: false, f: 0, turn };
  }
  s -= pause;
  if (s < walk) return { state: 'walk', w: stop + s * PACE_M_S, back: true, f: frame(s), turn: 1 };
  return { state: 'gone', w: w0, back: true, f: 0, turn: 1 };
}

/**
 * The visitors of the door views `views` (hall-interiors-1893.js takeDoorViews()). The fair
 * figures' runs' shape (context.js placeFairFigures): `waiting(eye, reach)` those standing,
 * `walkers(eye, reach)` those walking ([{ m, i, f? }]); `setClock(day, hour)` the fair's day and
 * a function giving the hour. `light`: a phone's half of the places and one walker an opening.
 */
export function hallVisitors({ views, light = false, now = () => performance.now() / 1000 }) {
  const kept = [];
  for (const [k, v] of views.entries()) {
    const places = PLACES[v.kind], stops = STOPS[v.kind];
    if (!places || !stops) continue;
    const rl = Math.hypot(...v.right) || 1, il = Math.hypot(...v.inward) || 1;
    const right = [v.right[0] / rl, v.right[1] / rl], inward = [v.inward[0] / il, v.inward[1] / il];
    const rnd = stream(hash(`hall:${v.kind}:${k}:${Math.round(v.e)},${Math.round(v.n)}`));
    const standers = places.filter((_, j) => !light || j % 2 === 0).map(([u, w, lu, lw]) => ({ u, w, lu, lw, turnAt: rnd(), i: Math.floor(rnd() * 97), on: false }));
    const walkers = [];
    for (const [side, du] of v.doors.entries()) {
      for (let j = 0; j < (light ? 1 : WALKERS); j++) {
        const [near, far] = stops[side];
        walkers.push({ u: du + (j ? 0.38 : -0.38) * (side ? 1 : -1), w0: v.length - 0.12, stop: near + (far - near) * rnd(),
          pause: 6 + 18 * rnd(), gone: 4 + 20 * rnd(), phase: rnd(), look: (rnd() < 0.5 ? -1 : 1), turnAt: rnd(), i: Math.floor(rnd() * 97), on: false });
      }
    }
    kept.push({ ...v, right, inward, standers, walkers, set: false });
  }
  let load = 0, day = null, hourOf = null;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  function matrix(v, u, w, du, dw) {
    const e = v.e + v.right[0] * u + v.inward[0] * w, n = v.n + v.right[1] * u + v.inward[1] * w;
    const de = v.right[0] * du + v.inward[0] * dw, dn = v.right[1] * du + v.inward[1] * dw;
    q.setFromAxisAngle(up, Math.atan2(de, -dn));
    return m.compose(p.set(e, v.y, -n), q, one).clone();
  }
  function near(v, eye, reach) {
    const d = Math.hypot(eye.e - v.e, eye.n - v.n);
    // Change who is there only out of sight of the door: far off, or behind its wall.
    const behind = (eye.e - v.e) * v.inward[0] + (eye.n - v.n) * v.inward[1] > 0.5;
    if (!v.set || d >= CHANGE_M || behind) { for (const s of v.standers) s.on = s.turnAt < load; v.set = true; }
    return d <= Math.min(reach, SEEN_M) && !behind;
  }
  const api = {
    kind: 'hall-visitors',
    views: kept,
    get load() { return load; },
    setClock(d, hour) { day = d; hourOf = typeof hour === 'function' ? hour : () => hour; api.refresh(); },
    /** The share now, from the clock (each frame is cheap: crowdAt reads a table). */
    refresh() { load = day ? indoorLoad(day, hourOf?.() ?? 12) : 0; return load; },
    waiting(eye, reach) {
      api.refresh();
      const out = [];
      for (const v of kept) {
        if (!near(v, eye, reach)) continue;
        for (const s of v.standers) if (s.on) out.push({ m: matrix(v, s.u, s.w, s.lu - s.u, s.lw - s.w), i: s.i });
        const t = now();
        for (const k of v.walkers) {
          if (!k.on) continue;
          const at = walkerAt(t, k);
          if (at.state !== 'stand') continue;
          // Turned to look aside (`look`), then about to go back (turn 0..1).
          const a = k.look * (Math.PI / 2 * (1 - at.turn) + Math.PI * at.turn);
          out.push({ m: matrix(v, k.u, at.w, Math.sin(a), -Math.cos(a)), i: k.i });
        }
      }
      return out;
    },
    walkers(eye, reach) {
      const out = [], t = now();
      for (const v of kept) {
        const seen = near(v, eye, reach);
        for (const k of v.walkers) {
          const at = walkerAt(t, k);
          // Join or stop only through the far opening.
          if (at.state === 'gone') k.on = k.turnAt < load;
          if (!seen || !k.on || at.state !== 'walk') continue;
          out.push({ m: matrix(v, k.u, at.w, 0, at.back ? 1 : -1), i: k.i, f: at.f });
        }
      }
      return out;
    },
    /** Everyone a view would draw now, for the gate: { standing, walking }. */
    count() { let standing = 0, walking = 0; for (const v of kept) { standing += v.standers.filter((s) => s.on).length; walking += v.walkers.filter((k) => k.on).length; } return { standing, walking }; },
  };
  return api;
}
