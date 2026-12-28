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
 * T-4407: a ship has more than one deck. A floor may name its height over `y` as a fifth number, or as
 * [h0, h1], a stair rising from its r0 side to its r1 side. The feet keep the deck they are on: they go
 * from one floor to another only where the two are within a tread (STEP_UP_M) of each other.
 *
 * Pure: nothing here knows THREE or the walker.
 */
const DEG = Math.PI / 180;
/** The pace aboard (m/s), hurried with Shift; how quickly the eye comes to where the feet are, and to its feet. */
export const ABOARD = Object.freeze({ walk_m_s: 1.3, fast_m_s: 2.2, ease_m_s: 3.2, rise_s: 0.7 });
/** An eye seated is this share of a standing one. */
export const SEATED = 0.75;

/** The rise or fall one step takes, from one floor to the next (m). */
export const STEP_UP_M = 0.36;
/** A floor's height over the room's own at `r` across it. */
const heightOf = ([r0, , r1, , h], r) => (Array.isArray(h) ? h[0] + (h[1] - h[0]) * Math.max(0, Math.min(1, (r - r0) / (r1 - r0))) : h ?? 0);
const within = (r, [r0, f0, r1, f1]) => r.r >= r0 - 1e-9 && r.r <= r1 + 1e-9 && r.f >= f0 - 1e-9 && r.f <= f1 + 1e-9;
/** The height of the floor under (r, f) that feet at `h` can stand on, the nearest to them; null where there is none. */
function under(room, r, f, h) {
  let best = null;
  for (const x of room?.floors ?? []) {
    if (!within({ r, f }, x)) continue;
    const y = heightOf(x, r);
    if (Math.abs(y - h) <= STEP_UP_M && (best === null || Math.abs(y - h) < Math.abs(best - h))) best = y;
  }
  return best;
}
export const onFloor = (room, r, f, h = 0) => under(room, r, f, h) !== null;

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
/** The nearest place on the room's floor to (r, f), on the deck nearest the height `h`. */
export function nearestFloor(room, r, f, h = 0) {
  let best = null, least = Infinity;
  for (const floor of room.floors) {
    const [r0, f0, r1, f1] = floor;
    const x = Math.max(r0, Math.min(r1, r)), z = Math.max(f0, Math.min(f1, f)), d = Math.hypot(x - r, z - f), y = heightOf(floor, x);
    // another deck is as far off as the walk to its stair: never fallen or climbed to straight
    const cost = d + 30 * Math.max(0, Math.abs(y - h) - STEP_UP_M);
    if (cost < least) { least = cost; best = { r: x, f: z, d, h: y }; }
  }
  return best;
}
const SLIPS = Array.from({ length: 19 }, (_, i) => +((i + 1) * 0.05).toFixed(2)).flatMap((q) => [q, -q]);
/** A step (dr, df) from (r, f): whole, else slid along whatever is in the way. Short steps, so no bench is stepped through. */
export function stepAboard(room, r, f, dr, df, h = 0) {
  const onFloor = (rm, a, b) => under(rm, a, b, h) !== null;
  const k = Math.max(1, Math.ceil(Math.hypot(dr, df) / 0.1)), x = dr / k, y = df / k, slip = Math.hypot(x, y);
  // a doorway or the aisle a little to one side: the shoulder is turned into it. Along the car that is as far
  // as from a platform's corner, or a window seat, to the way through.
  const along = Math.abs(y) >= Math.abs(x);
  const doorway = () => {
    const way = SLIPS.find((q) => Math.abs(q) <= (along ? 0.95 : 0.5) && (along ? onFloor(room, r + q, f + y) && onFloor(room, r + q, f)
      : onFloor(room, r + x, f + q) && onFloor(room, r, f + q)));
    if (way === undefined) return false;
    const go = Math.sign(way) * Math.min(Math.abs(way), slip);
    if (!(along ? onFloor(room, r + go, f) : onFloor(room, r, f + go))) return false;
    if (along) r += go; else f += go;
    return true;
  };
  for (let i = 0; i < k; i++) {
    h = under(room, r, f, h) ?? h;
    if (onFloor(room, r + x, f + y)) { r += x; f += y; continue; }
    // walking all but straight at a wall, the way through it comes before sliding along it
    const straight = Math.min(Math.abs(x), Math.abs(y)) < 0.35 * Math.max(Math.abs(x), Math.abs(y));
    if (straight && !onFloor(room, along ? r : r + x, along ? f + y : f) && doorway()) continue;
    if (Math.abs(x) > 1e-9 && onFloor(room, r + x, f)) r += x;
    else if (Math.abs(y) > 1e-9 && onFloor(room, r, f + y)) f += y;
    else if (straight || !doorway()) break;
  }
  return { r, f, h: under(room, r, f, h) ?? h };
}

/** The visitor on their feet aboard one ride. */
export function createRideWalk({ instant = () => false } = {}) {
  let at = null;      // { r, f, h } where the feet are
  let shown = null;   // { r, f, h, up } where the eye has come to (`up` 0 seated .. 1 standing)
  let wasSeated = false;
  const api = {
    get walking() { return !!at; },
    get place() { return at ? { ...at } : null; },
    stop() { at = shown = null; },
    /** T-4407: on their feet at (r, f, h) of the room with no step from a seat: handed a ship's wheel back, they stand
     *  beside it. With `to` { r, f } the eye walks from there to it, out of the way of the hand coming back to the wheel. */
    stand(room, { r, f, h = 0, to = null }) {
      const on = nearestFloor(room, to?.r ?? r, to?.f ?? f, h);
      at = { r: on.r, f: on.f, h: on.h }; shown = { r, f, h, up: 1 }; wasSeated = false;
      return true;
    },
    /** Stepped across from one car's floor to the next one's (a coach's platform to its neighbour's): the feet and the eye go over. */
    cross(from, to) {
      if (!at) return false;
      const over = (q) => { const w = fromRoom(from, q.r, q.f); return toRoom(to, w.e, w.n); };
      const lift = (Number.isFinite(from.y) && Number.isFinite(to.y) ? from.y - to.y : 0);
      const on = nearestFloor(to, over(at).r, over(at).f, at.h + lift);
      shown = { ...over(shown), h: shown.h + lift, up: shown.up }; at = { r: on.r, f: on.f, h: on.h };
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
        const h = Number.isFinite(seat.y) && Number.isFinite(room.y) ? seat.y - room.y : 0;
        const from = toRoom(room, seat.e, seat.n), on = nearestFloor(room, from.r, from.f, h);
        at = { r: on.r, f: on.f, h: on.h };
        wasSeated = !!seat.seated;
        shown = { r: from.r, f: from.f, h: on.h, up: wasSeated ? 0 : 1 };
      } else if (!onFloor(room, at.r, at.f, at.h)) { const on = nearestFloor(room, at.r, at.f, at.h); at = { r: on.r, f: on.f, h: on.h }; }
      if (push >= 0.15 && dt > 0) {
        const a = (bearing - room.heading) * DEG, pace = (intent.sprint ? ABOARD.fast_m_s : ABOARD.walk_m_s) * push * dt, d = Math.hypot(fwd, side);
        const df = (fwd * Math.cos(a) - side * Math.sin(a)) / d * pace, dr = (fwd * Math.sin(a) + side * Math.cos(a)) / d * pace;
        at = stepAboard(room, at.r, at.f, dr, df, at.h);
      }
      const gap = Math.hypot(at.r - shown.r, at.f - shown.f), go = instant() ? gap : Math.min(gap, ABOARD.ease_m_s * Math.max(0, dt));
      if (gap > 1e-9) { shown.r += (at.r - shown.r) / gap * go; shown.f += (at.f - shown.f) / gap * go; }
      shown.h += (at.h - shown.h) * (gap > 1e-9 ? go / gap : 1);
      shown.up = instant() ? 1 : Math.min(1, shown.up + Math.max(0, dt) / ABOARD.rise_s);
      return true;
    },
    /** The seat this frame with the visitor on their feet: where the eye is, over the floor. */
    seatOf(seat, room, eyeH = 1.6) {
      if (!at || !shown || !room) return seat;
      const p = fromRoom(room, shown.r, shown.f), floor = (Number.isFinite(room.y) ? room.y : seat.y) + shown.h;
      const from = seat.y - (wasSeated ? eyeH * (1 - SEATED) : 0), k = shown.up * shown.up * (3 - 2 * shown.up);
      return { ...seat, e: p.e, n: p.n, y: from + (floor - from) * k, seated: false, look: undefined, afoot: true };
    },
  };
  return api;
}
