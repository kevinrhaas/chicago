// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * ride-walk.js — on your feet aboard what you ride, while it goes.
 *
 * Kevin, 2026-12-25: "i could not walk around the car, so anything you can ride you should be able
 * to walk around the vehicle like trains or the ferris wheel or rail cars". The movement keys (or a
 * phone's stick) take the visitor off their seat and about the floor of the car they are in: down
 * its aisle, out of its end door onto the platform, round the cabin. They go along with the car as
 * it runs, turns and climbs, never through its benches or walls, and never off it (Get off does
 * that, and puts them down from where they stand).
 *
 * A room is the floor of one car, as the ride's own module gives it each frame:
 *   { e, n, heading, y, floors: [[r0, f0, r1, f1], …], seat? }
 * (e, n) the floor's own middle, `heading` the compass way its `f` runs, `y` its height, and floors
 * the rectangles the visitor's feet may be in, metres to the right (r) and ahead (f) of the middle:
 * already drawn in from the walls and the seats by a body's half width, and overlapping where one
 * leads into the next (an aisle into a doorway into a platform).
 *
 * Pure: nothing here knows THREE or the walker.
 */
const DEG = Math.PI / 180;
/** The pace aboard (m/s), hurried with Shift; how quickly the eye comes to where the feet are, and to its feet. */
export const ABOARD = Object.freeze({ walk_m_s: 1.3, fast_m_s: 2.2, ease_m_s: 3.2, rise_s: 0.7 });
/** An eye seated is this share of a standing one. */
export const SEATED = 0.75;

const within = (r, [r0, f0, r1, f1]) => r.r >= r0 - 1e-9 && r.r <= r1 + 1e-9 && r.f >= f0 - 1e-9 && r.f <= f1 + 1e-9;
export const onFloor = (room, r, f) => !!room?.floors?.some((x) => within({ r, f }, x));

/** (e, n) in the room's own frame, metres right and ahead of its middle. */
export function toRoom(room, e, n) {
  const a = room.heading * DEG, s = Math.sin(a), c = Math.cos(a), de = e - room.e, dn = n - room.n;
  return { r: de * c - dn * s, f: de * s + dn * c };
}
/** The world place of (r, f) in the room. */
export function fromRoom(room, r, f) {
  const a = room.heading * DEG, s = Math.sin(a), c = Math.cos(a);
  return { e: room.e + r * c + f * s, n: room.n - r * s + f * c };
}
/** The nearest place on the room's floor to (r, f). */
export function nearestFloor(room, r, f) {
  let best = null;
  for (const [r0, f0, r1, f1] of room.floors) {
    const x = Math.max(r0, Math.min(r1, r)), z = Math.max(f0, Math.min(f1, f)), d = Math.hypot(x - r, z - f);
    if (!best || d < best.d) best = { r: x, f: z, d };
  }
  return best;
}
/** A step (dr, df) from (r, f): whole, else slid along whatever is in the way. Short steps, so no bench is stepped through. */
export function stepAboard(room, r, f, dr, df) {
  const k = Math.max(1, Math.ceil(Math.hypot(dr, df) / 0.1));
  for (let i = 0; i < k; i++) {
    if (onFloor(room, r + dr / k, f + df / k)) { r += dr / k; f += df / k; }
    else if (Math.abs(dr) > 1e-9 && onFloor(room, r + dr / k, f)) r += dr / k;
    else if (Math.abs(df) > 1e-9 && onFloor(room, r, f + df / k)) f += df / k;
    else {
      // a doorway or the aisle a little to one side: the shoulder is turned into it
      const across = Math.abs(df) >= Math.abs(dr), slip = Math.hypot(dr, df) / k;
      const way = [0.1, -0.1, 0.2, -0.2, 0.3, -0.3, 0.4, -0.4, 0.5, -0.5].find((q) => (across ? onFloor(room, r + q, f + df / k) && onFloor(room, r + q, f)
        : onFloor(room, r + dr / k, f + q) && onFloor(room, r, f + q)));
      if (way === undefined) break;
      const go = Math.sign(way) * Math.min(Math.abs(way), slip);
      if (across) { if (onFloor(room, r + go, f)) r += go; else break; } else if (onFloor(room, r, f + go)) f += go; else break;
    }
  }
  return { r, f };
}

/** The visitor on their feet aboard one ride. */
export function createRideWalk({ instant = () => false } = {}) {
  let at = null;      // { r, f } where the feet are
  let shown = null;   // { r, f, up } where the eye has come to (`up` 0 seated .. 1 standing)
  let wasSeated = false;
  const api = {
    get walking() { return !!at; },
    get place() { return at ? { ...at } : null; },
    stop() { at = shown = null; },
    /** Stepped across from one car's floor to the next one's (a coach's platform to its neighbour's): the feet and the eye go over. */
    cross(from, to) {
      if (!at) return false;
      const over = (q) => { const w = fromRoom(from, q.r, q.f); return toRoom(to, w.e, w.n); };
      const on = nearestFloor(to, over(at).r, over(at).f);
      shown = { ...over(shown), up: shown.up }; at = { r: on.r, f: on.f };
      return true;
    },
    /**
     * The movement keys this frame. `bearing` the way the visitor looks (degrees), `seat` where the ride
     * seats them, `room` the floor there is. True while they walk (or have walked) about it.
     */
    step(intent, dt, { room, seat, bearing }) {
      if (!room?.floors?.length || !seat) { api.stop(); return false; }
      const fwd = Number.isFinite(intent?.forward) ? intent.forward : 0, side = Number.isFinite(intent?.strafe) ? intent.strafe : 0;
      const push = Math.min(1, Math.hypot(fwd, side));
      if (!at) {
        if (push < 0.15) return false;
        const from = toRoom(room, seat.e, seat.n), on = nearestFloor(room, from.r, from.f);
        at = { r: on.r, f: on.f };
        wasSeated = !!seat.seated;
        shown = { r: from.r, f: from.f, up: wasSeated ? 0 : 1 };
      } else if (!onFloor(room, at.r, at.f)) { const on = nearestFloor(room, at.r, at.f); at = { r: on.r, f: on.f }; }
      if (push >= 0.15 && dt > 0) {
        const a = (bearing - room.heading) * DEG, pace = (intent.sprint ? ABOARD.fast_m_s : ABOARD.walk_m_s) * push * dt, d = Math.hypot(fwd, side);
        const df = (fwd * Math.cos(a) - side * Math.sin(a)) / d * pace, dr = (fwd * Math.sin(a) + side * Math.cos(a)) / d * pace;
        at = stepAboard(room, at.r, at.f, dr, df);
      }
      const gap = Math.hypot(at.r - shown.r, at.f - shown.f), go = instant() ? gap : Math.min(gap, ABOARD.ease_m_s * Math.max(0, dt));
      if (gap > 1e-9) { shown.r += (at.r - shown.r) / gap * go; shown.f += (at.f - shown.f) / gap * go; }
      shown.up = instant() ? 1 : Math.min(1, shown.up + Math.max(0, dt) / ABOARD.rise_s);
      return true;
    },
    /** The seat this frame with the visitor on their feet: where the eye is, over the floor. */
    seatOf(seat, room, eyeH = 1.6) {
      if (!at || !shown || !room) return seat;
      const p = fromRoom(room, shown.r, shown.f), floor = Number.isFinite(room.y) ? room.y : seat.y;
      const from = seat.y - (wasSeated ? eyeH * (1 - SEATED) : 0), k = shown.up * shown.up * (3 - 2 * shown.up);
      return { ...seat, e: p.e, n: p.n, y: from + (floor - from) * k, seated: false, look: undefined, afoot: true };
    },
  };
  return api;
}
