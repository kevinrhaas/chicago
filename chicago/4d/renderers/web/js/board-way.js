// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * board-way.js — the eye's own way on and off anything ridden: up the step, over the rail, into
 * the saddle, onto the cage, and down again (T-3553).
 *
 * Kevin, 2026-12-11: "everywhere there is a get on and get off the machine or thing, horse wagon,
 * carriage train, trolley boats, all of them should have a boarding and deboarding animation not
 * just flash jump and you are driving". The teams' box and cab (board-climb.js, the drawn climb),
 * the trains (train-ride-1871.js) and the 1812 crossing boats (crossings.js) already walked the eye
 * aboard; the horse cars and the omnibuses (transit-ride.js), the saddle horses (riding.js), every
 * helm (boat-pilot.js: the 1812 paddles, the 1835 vessels, the 1871 fleet) and the Lake Tunnel's
 * cages and car (tunnels-1871.js) cut straight to the seat. They all take this one way now.
 *
 * A way is a list of NODES walked in order by the eye at a walking pace, climbing slower:
 *
 *   { e, n, y }                 a place in the world (y the eye's height)
 *   { r, f, y }                 a place on the vehicle, in its frame (r metres to its right, f ahead,
 *                               y the FEET over the frame's own height: a step, a platform, a deck)
 *   { r, f, eye }               the same, with the eye's height over the frame's given outright
 *   { r, f, ground: true }      beside the vehicle, on the ground there (`ground(e, n)`; `y` is the
 *                               feet's height if the ground cannot be read)
 *   'seat'                      the seat's own eye this frame (place's `seatEye`)
 *
 * The frame `{ e, n, y, bearing }` is the vehicle's (or its seat's) place: read again every frame
 * while it `follow`s (getting on a car that is still rolling, the eye keeps pace with it), or held
 * where it was (getting off: the car may go on without them). Each node faces the way the eye
 * came to it, the last the way it sits (`endBearing`) or stands (the landing's `bearing`); the
 * eye looks down a little at each step and levels by the end; on the flat it bobs with the stride.
 *
 * Nothing here knows THREE or the walker beyond its state, so the tests run it as plain numbers.
 * A reconstructed motion (docs/LIBERTIES.md L-board-way-3553), never a claim about anyone's journey.
 */
import { reducedMotion as motionReduced } from './motion.js';

const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const turn = (a, b) => ((b - a + 540) % 360) - 180;
const wrap = (b) => ((b % 360) + 360) % 360;

/** The pace of the way: walking (m/s), climbing (m/s up or down), its shortest and longest (s),
 *  the stride's bob (m) and length (m), and how far down the eye looks at a step (deg). */
export const WAY = Object.freeze({ walk_m_s: 1.35, climb_m_s: 0.62, min_s: 0.8, max_s: 4.2, bob_m: 0.025, stride_m: 0.75, look_down_deg: 13, turn_deg_s: 160 });
/** One tread of a step or a ladder (m): a rise higher than this takes another. */
export const TREAD_M = 0.42;

/** A frame point (r right, f ahead) in the world. Bearing 0 is north, so right is east. */
export function fromFrame(fr, r, f) {
  const b = (fr?.bearing ?? 0) * DEG, fe = Math.sin(b), fn = Math.cos(b);
  return { e: fr.e + fe * f + fn * r, n: fr.n + fn * f - fe * r };
}
/** A world point in the frame: { r, f }. */
export function toFrame(fr, e, n) {
  const b = (fr?.bearing ?? 0) * DEG, fe = Math.sin(b), fn = Math.cos(b);
  const de = e - fr.e, dn = n - fr.n;
  return { r: de * fn - dn * fe, f: de * fe + dn * fn };
}

/**
 * The way up from the ground beside a vehicle onto its floor, in the frame of the place the
 * eye ends (the seat or the platform: its r = 0): the ground a stride out from the flank, a
 * tread for every TREAD_M of the rise on the flank, then in over the floor. `centreR` is the
 * vehicle's middle line in that frame, `halfWidth` its half width, `side` +1 its right, -1 its
 * left, `rise` the floor over the ground there (m), `f` where along it the step is.
 */
export function sideKeys({ centreR = 0, halfWidth = 1, side = 1, rise = 0.6, f = 0, out = 0.6, inset = 0.3 } = {}) {
  const k = side >= 0 ? 1 : -1, flank = centreR + k * halfWidth;
  const keys = [{ r: flank + k * out, f, ground: true, y: -rise }];
  const treads = rise > 0.12 ? Math.max(1, Math.ceil(rise / TREAD_M)) - 1 : 0;
  for (let i = 1; i <= treads; i++) keys.push({ r: flank + k * 0.12, f, y: -rise + (rise * i) / (treads + 1) });
  if (rise > 0.12) keys.push({ r: flank - k * Math.min(inset, halfWidth * 0.5), f, y: 0 });
  return keys;
}

/** Into a saddle from the near (left, side -1) side: by the shoulder, a foot in the iron, over the
 *  horse's back, down into the seat (`seatEye`: the eye's height in the saddle over the ground). */
export function saddleKeys({ side = -1, seatEye = 2.0, stirrup = 0.55, out = 0.85 } = {}) {
  const k = side >= 0 ? 1 : -1;
  return [
    { r: k * out, f: 0.15, ground: true, y: 0 },
    { r: k * 0.55, f: 0.05, y: stirrup },
    { r: k * 0.12, f: 0, eye: seatEye + 0.14 },
  ];
}

/** Over the side of a hull from where the visitor stands: to her side at their own height, over
 *  the rail, down onto her deck (`deckEye`: the eye standing on deck, over the frame's water). */
export function hullKeys({ side = 1, beam = 3, f = 0, fromEye = 1.8, deckEye = 1.8 } = {}) {
  const k = side >= 0 ? 1 : -1, half = Math.max(0.3, beam / 2);
  const over = Math.max(fromEye, deckEye) + 0.18;
  return [
    { r: k * (half + 0.55), f, eye: fromEye },
    { r: k * (half - 0.05), f, eye: over },
    { r: k * Math.max(0, half - 0.6), f, eye: deckEye },
  ];
}

/**
 * One rider's way on or off. `now()` in seconds, `reducedMotion()` true (Settings › Look › Motion
 * when not given): no way, the ride cuts as it always did. Returns { active, begin(o), place(frame, seatEye), cancel() }:
 *
 *   begin({ nodes, from, frame, seatEye, endBearing, follow, ground, eyeH }) → true if a way started
 *     from      { e, n, y, bearing, pitch } the eye where it is now (pitch in radians)
 *     frame     the vehicle's frame now; seatEye { e, n, y } the seat's eye now ('seat' nodes)
 *     endBearing the bearing at the way's end (a world node's own `bearing` wins)
 *     endPitch  the pitch at the way's end, radians (T-4430: pushing a rolling chair, down over it; else level)
 *   place(frame, seatEye) → { e, n, y, bearing, pitch, t, done } the eye this frame
 */
export function createBoardWay({ now = () => (globalThis.performance?.now?.() ?? Date.now()) / 1000,
  reducedMotion = motionReduced, pace = WAY } = {}) {
  let way = null;

  /** A node in the world for this frame. */
  function at(w, node, frame, seatEye) {
    if (node === 'seat') return { e: seatEye.e, n: seatEye.n, y: seatEye.y };
    if (Number.isFinite(node.e)) return { e: node.e, n: node.n, y: node.y };
    const p = fromFrame(frame, node.r ?? 0, node.f ?? 0);
    let y;
    if (Number.isFinite(node.eye)) y = frame.y + node.eye;
    else if (node.ground) {
      const g = w.ground(p.e, p.n);
      y = (Number.isFinite(g) ? g : frame.y + (node.y ?? 0)) + w.eyeH;
    } else y = frame.y + (node.y ?? 0) + w.eyeH;
    return { e: p.e, n: p.n, y };
  }
  const cost = (a, b) => Math.hypot(b.e - a.e, b.n - a.n) / pace.walk_m_s + Math.abs(b.y - a.y) / pace.climb_m_s;

  const out = {
    get active() { return !!way; },
    /** Whether a way would be walked now (false under reduced motion). */
    get moves() { try { return !reducedMotion(); } catch { return true; } },
    /** 'on' or 'off' while a way runs, else null. */
    get dir() { return way?.dir ?? null; },
    begin({ dir = 'on', nodes = [], from = null, frame = null, seatEye = null, endBearing = null, follow = dir === 'on',
      ground = () => NaN, eyeH = 1.6, endPitch = 0 } = {}) {
      way = null;
      if (reducedMotion() || !from || ![from.e, from.n, from.y].every(Number.isFinite)) return false;
      const fr0 = frame ? { ...frame } : { e: from.e, n: from.n, y: from.y - eyeH, bearing: 0 };
      const w = { dir, follow: !!follow && !!frame, frame: fr0, ground, eyeH, t0: now(), seatEye0: seatEye };
      const seat0 = seatEye ?? { e: from.e, n: from.n, y: from.y };
      // The start is where the eye is, kept in the vehicle's frame while it follows.
      const start = w.follow ? { ...toFrame(fr0, from.e, from.n), eye: from.y - fr0.y } : { e: from.e, n: from.n, y: from.y };
      w.nodes = [start, ...nodes];
      const pts = w.nodes.map((nd) => at(w, nd, fr0, seat0));
      // Each node faces the way the eye came to it (kept relative to the frame, so it turns with
      // the vehicle); the first is the eye's own bearing, the last the seat's or the landing's.
      const rel = (b) => (w.follow ? wrap(b - (fr0.bearing ?? 0)) : wrap(b));
      w.bearings = pts.map(() => null);
      w.bearings[0] = rel(Number.isFinite(from.bearing) ? from.bearing : 0);
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        if (Math.hypot(b.e - a.e, b.n - a.n) > 0.08) w.bearings[i] = rel(Math.atan2(b.e - a.e, b.n - a.n) / DEG);
        else w.bearings[i] = w.bearings[i - 1];
      }
      const last = w.nodes.at(-1);
      const endB = Number.isFinite(last?.bearing) ? last.bearing : endBearing;
      if (Number.isFinite(endB)) w.bearings[w.bearings.length - 1] = rel(endB);
      // A leg takes as long as its walk or its turn, whichever is longer: getting down, the visitor
      // turns round to face the vehicle at the last step, never in a frame.
      w.costs = pts.slice(1).map((b, i) => Math.max(1e-3, cost(pts[i], b), Math.abs(turn(w.bearings[i], w.bearings[i + 1])) / (pace.turn_deg_s || WAY.turn_deg_s)));
      const total = w.costs.reduce((a, b) => a + b, 0);
      w.total = total;
      w.seconds = clamp(total, pace.min_s, pace.max_s);
      w.pitch0 = Number.isFinite(from.pitch) ? from.pitch : 0;
      w.pitch1 = Number.isFinite(endPitch) ? endPitch : 0;
      if (pts.length < 2) return false;
      way = w;
      return true;
    },
    place(frame, seatEye) {
      const w = way;
      if (!w) return null;
      const fr = w.follow && frame ? frame : w.frame;
      const seat = seatEye ?? w.seatEye0 ?? null;
      const tRaw = clamp((now() - w.t0) / w.seconds, 0, 1);
      const u = smooth(tRaw);
      let s = u * w.total, i = 0;
      while (i < w.costs.length - 1 && s > w.costs[i]) { s -= w.costs[i]; i++; }
      const k = clamp(s / w.costs[i], 0, 1);
      const a = at(w, w.nodes[i], fr, seat ?? fr), b = at(w, w.nodes[i + 1], fr, seat ?? fr);
      const e = a.e + (b.e - a.e) * k, n = a.n + (b.n - a.n) * k;
      let y = a.y + (b.y - a.y) * k;
      const flat = Math.hypot(b.e - a.e, b.n - a.n), rise = b.y - a.y;
      // A stride's bob on the flat, the eye down at a step.
      if (Math.abs(rise) < 0.08 && flat > 0.3) y -= pace.bob_m * (1 - Math.cos(2 * Math.PI * (flat * k) / pace.stride_m)) / 2;
      const dip = Math.abs(rise) > 0.12 ? -pace.look_down_deg * DEG * Math.sin(Math.PI * k) : 0;
      const base = w.follow ? (fr.bearing ?? 0) : 0;
      const ba = w.bearings[i], bb = w.bearings[i + 1];
      const bearing = wrap(base + ba + turn(ba, bb) * smooth(k));
      const pitch = w.pitch0 * (1 - u) + w.pitch1 * u + dip;
      const done = tRaw >= 1;
      if (done) way = null;
      return { e, n, y, bearing, pitch, t: tRaw, done };
    },
    cancel() { way = null; },
  };
  return out;
}

/** The compass bearing from (e0, n0) toward (e1, n1): getting down, the visitor ends facing what they got off. */
export const bearingTo = (e0, n0, e1, n1) => wrap(Math.atan2(e1 - e0, n1 - n0) / DEG);

/** The walker's eye put where a way says (and the walker told). Always true. */
export function eyeTo(walker, p, eyeH = 1.6) {
  const s = walker.state;
  s.e = p.e; s.n = p.n; s.eyeY = p.y; s.groundY = p.y - eyeH;
  s.yaw = -p.bearing * DEG;
  s.pitch = p.pitch;
  s.altitude = 0; s.stepEase = 0; s.bob = 0;
  walker.apply();
  return true;
}
/** The walker's eye as a way's start: { e, n, y, bearing, pitch }. */
export const eyeOf = (walker) => {
  const s = walker?.state;
  if (!s) return null;
  return { e: s.e, n: s.n, y: s.eyeY, bearing: walker.bearingDeg ?? wrap(-s.yaw / DEG), pitch: s.pitch ?? 0 };
};
