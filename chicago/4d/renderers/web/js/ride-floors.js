// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * ride-floors.js — where a visitor may walk aboard each of the 1893 and 1933 rides (ride-walk.js).
 *
 * Kevin, 2026-12-25: "anything you can ride you should be able to walk around the vehicle like trains
 * or the ferris wheel or rail cars". Each plan is the open floor of one car as that ride's own module
 * draws it: rectangles [r0, f0, r1, f1] in metres to the right (r) and ahead (f) of the car's middle,
 * already half a body in from its benches, its walls and its rails, and overlapping where one leads
 * into the next. A ride's record names its plan and gives the car's middle that frame:
 *   floor: { plan, e, n, y, heading, length? }
 * A ride with a seat and no floor (a rolling chair, an ice sled, a saddle, a sedan) has no plan.
 */
import { CABIN, cabinChairs, cabinTaker } from './ferris-cabin-1893.js';

const mirror = (list) => list.flatMap(([a, b, c, d]) => [[a, b, c, d], [-c, b, -a, d]]);
/** Aisle, the knee room before each row of cross benches, and an end platform past a doorway at each end asked for. */
function carriage({ aisle, cabin, rows = [], reach = 0, door = 0, end = 0, wide = 0, ends = [1, -1] }) {
  const out = [[-aisle, -cabin, aisle, cabin]];
  for (const [f0, f1] of rows) out.push([-reach, f0, reach, f1]);
  for (const s of ends) {
    if (!(end > cabin)) continue;
    out.push([-door, Math.min(s * (cabin - 0.3), s * (cabin + 0.45)), door, Math.max(s * (cabin - 0.3), s * (cabin + 0.45))]);
    out.push([-wide, Math.min(s * (cabin + 0.3), s * end), wide, Math.max(s * (cabin + 0.3), s * end)]);
  }
  return out;
}
/** The Christopher Columbus's deck heights over the water (fair-boats-1893.js draws them): the promenade round
 *  her saloon and the one above it, and the two flights at her stern that join them. */
export const COLUMBUS_DECKS = Object.freeze({ lower: 4.74, upper: 7.89, stairAt: -37.1, foot: 0.6, head: 4.15 });
/**
 * T-4407: where a visitor may walk aboard her, r to starboard and f ahead of her middle, h over the water. The
 * upper promenade: a lane each side between the skylight and the lifeboats, out to the rail between the boats,
 * round abaft the skylight to the stair heads, and forward past both sides of the wheelhouse, inside the bridge
 * wings, to meet before it. The lower one: round the saloon outside its windows, and the open bow and stern.
 */
function columbusDecks() {
  const { lower, upper, stairAt, foot, head } = COLUMBUS_DECKS, up = [], low = [];
  const both = (out, r0, f0, r1, f1, h) => { out.push([r0, f0, r1, f1, h], [-r1, f0, -r0, f1, h]); };
  both(up, 2.54, -22.4, 3.2, 22.6, upper);                        // beside the skylight (its half width 2.29)
  for (const [f0, f1] of [[-13, 3], [11, 14]]) both(up, 2.54, f0, 4.85, f1, upper);   // toward the rail between the boats
  up.push([-4.85, 21.3, 4.85, 23.3, upper], [-3.2, -31.2, 3.2, -21.3, upper], [-4.5, -36.2, 4.5, -30.7, upper]);
  both(up, 2.95, 23, 3.4, 34.4, upper);                           // past the wheelhouse, inside the wheel on her wing
  both(up, 2.95, 23, 4.7, 29.2, upper);
  both(up, 2.95, 33.7, 4.6, 36.3, upper);
  up.push([-4, 36.1, 4, 36.9, upper], [-2.9, 36.1, 2.9, 37.4, upper]);   // and across before its windows
  both(up, 4.1, stairAt - 0.25, 4.4, stairAt + 0.25, upper);      // the stair heads, and out past the end of their rails
  both(up, 4.25, stairAt - 0.1, 4.5, -36, upper);
  const stairs = [[foot, stairAt - 0.25, head, stairAt + 0.25, [lower, upper]], [-head, stairAt - 0.25, -foot, stairAt + 0.25, [upper, lower]]];
  both(low, 4.9, -35.2, 5.4, 35.2, lower);                        // round her saloon, inside the posts
  low.push([-5.4, 34.6, 5.4, 39.4, lower], [-0.62, stairAt - 0.25, 0.62, stairAt + 0.25, lower], [-0.46, stairAt - 0.25, 0.46, -34.6, lower], [-5.4, -36.2, 5.4, -34.6, lower]);
  both(low, 0.45, 39.2, 4.3, 47.6, lower);                        // her bow, either side of the mast and to the winch
  both(low, 4.6, -40, 5.3, -36, lower);                           // aft past the stairs to the open stern
  low.push([-4.9, -40.4, 4.9, -38.3, lower]);
  both(low, 0.45, -47.5, 4.2, -38.3, lower);
  return [...up, ...stairs, ...low];
}
const span = (from, to, step) => Array.from({ length: Math.floor((to - from) / step + 1e-6) + 1 }, (_, i) => from + i * step);

/** The coach's rows of benches: their z, for a coach `length` long. */
export function benchRows(length = 16.4) {
  const zb = length / 2 - 0.75, rows = [];
  for (let z = -zb + 0.95; z < zb - 0.55; z += 0.95) rows.push(+z.toFixed(3));
  return rows;
}

/** The z of the coach's side windows, as trains-1871.js coachGeometry cuts them (0.6 m openings). */
export function windowRows(length = 16.4) {
  const zb = length / 2 - 0.75, n = Math.round((2 * zb - 1.2) / 1.15), step = (2 * zb - 1.2) / n;
  return Array.from({ length: n }, (_, i) => +(-zb + 0.6 + step * (i + 0.5)).toFixed(3));
}

/**
 * Kevin, 2026-12-25 ("anything you can ride you should be able to walk around the vehicle like trains"): the floor a
 * visitor may walk in a car (ride-walk.js: r to its right, f ahead), clear of the benches, the walls and the railings by
 * half a body. A coach: its aisle, the knee room before each bench up to the window, the clear floor at either end, the
 * two doorways and the two platforms. An engine: the cab's boards between the seat boxes and before the backhead.
 */
export function trainFloors(kind, length = 16.4) {
  if (kind === 'loco') return [[-0.42, -4.6, 0.42, -3.6], [-0.95, -3.95, 0.95, -3.6]];
  const zb = length / 2 - 0.75, zp = length / 2 - 0.05, rows = benchRows(length), out = [[-0.2, -(zb - 0.2), 0.2, zb - 0.2]];
  for (const z of rows) for (const s of [-1, 1]) out.push([Math.min(s * 0.15, s * 1.12), z + 0.33, Math.max(s * 0.15, s * 1.12), z + 0.5]);
  out.push([-1.12, -(zb - 0.2), 1.12, rows[0] - 0.45], [-1.12, rows.at(-1) + 0.33, 1.12, zb - 0.2]);
  for (const s of [-1, 1]) {
    const f = (a, b) => [Math.min(s * a, s * b), Math.max(s * a, s * b)], [d0, d1] = f(zb - 0.3, zb + 0.3), [p0, p1] = f(zb + 0.18, zp - 0.12);
    out.push([-0.25, d0, 0.25, d1], [-1.1, p0, 1.1, p1]);
  }
  return out;
}

/**
 * The Ferris Wheel's car (ferris-cabin-1893.js), r east and f north: the aisle between its forty chairs, across
 * at either end (short of the conductor by the north door), the sill of each window whose chairs nobody has taken,
 * and between two such chairs to it.
 */
function ferrisFloors() {
  const [r0] = CABIN.rows, aisle = r0 - CABIN.chair / 2 - 0.2, end = CABIN.length / 2 - 0.2, sill = CABIN.stand.x;
  const out = [[-aisle, -end, aisle, end], [-sill, -end, sill, -end + 0.1], [-aisle, end - 0.1, sill, end]];
  const free = cabinChairs().filter((c) => c.row === 1 && cabinTaker(c) < 0), half = CABIN.pitch / 2;
  for (const s of [-1, 1]) {
    const at = free.filter((c) => c.x * s > 0).map((c) => -c.z).sort((a, b) => a - b), last = (CABIN.per - 1) * half;
    for (const [i, f] of at.entries()) {
      const near = Math.abs(f + last) < 0.01 ? -end : f - half + 0.12, far = Math.abs(f - last) < 0.01 && s > 0 ? end : f + half - 0.12;
      out.push([Math.min(s * (sill - 0.05), s * (sill + 0.05)), near, Math.max(s * (sill - 0.05), s * (sill + 0.05)), far]);
      if (at[i + 1] - f > CABIN.pitch + 0.01 || at[i + 1] === undefined) continue;
      out.push([Math.min(0, s * (sill + 0.05)), f + half - 0.13, Math.max(0, s * (sill + 0.05)), f + half + 0.13]);
    }
  }
  return out;
}

const plans = {
  ferris: () => ferrisFloors(),
  /** The Alley L's last coach (alley-train-1893.js): the aisle and the open platforms, L metres over all. */
  alley: (L = 14) => carriage({ aisle: 0.18, cabin: L / 2 - 1.17, door: 0.28, end: L / 2 - 0.3, wide: 0.95 }),
  /** The Illinois Central's (ic-terminal-run-1893.js): the same coach as 1871's. */
  ic: (L) => trainFloors('coach', L),
  /** The Moving Sidewalk: the boards before one of its linked benches, side to side (moving-sidewalk-1893.js). */
  sidewalk: () => [[-0.55, 0.55, 1.3, 1.0]],
  /** T-4407: the whaleback Christopher Columbus's two promenades and the stairs between them (columbusDecks). */
  columbus: () => columbusDecks(),
  /** T-4407: its slow outer platform, inside the hand posts; its floor comes along under whoever walks it. */
  'sidewalk-slow': () => [[-1.35, -2.5, 0.05, 2.5]],
  /** The Intramural's open car: a bay between two cross benches, side to side. */
  intramural: (f = 0) => [[-1.05, f - 0.1, 1.05, f + 0.14]],
  /** A cable train's grip car: the floor round the grip, and the running board along either side. */
  grip: () => [[-0.85, -0.85, 0.85, 0.85], [0.85, -2.6, 1.1, 2.6], [-1.1, -2.6, -0.85, 2.6]],
  /** The captive balloon's round basket. */
  balloon: () => [[-1.2, -0.5, 1.2, 0.5], [-0.9, -0.9, 0.9, 0.9], [-0.5, -1.2, 0.5, 1.2]],
  /** An electric launch: between her two long seats, stem to stern. */
  launch: () => [[-0.26, -2.75, 0.26, 2.75]],
  /** The 1933 elevated's motor car: the aisle, the two vestibules, the knee room between its cross seats. */
  crt: () => [...carriage({ aisle: 0.15, cabin: 5.55, rows: span(-5.5, 4.5, 1).map((t) => [t * 0.932 + 0.43, t * 0.932 + 0.53]), reach: 1.05 }),
    [-0.2, 5.3, 0.2, 5.95], [-0.2, -5.95, 0.2, -5.3], [-1.1, 5.75, 1.1, 6.85], [-1.1, -6.85, 1.1, -5.75]],
  /** The Illinois Central's 1933 electric car. */
  electric: () => [[-0.22, -10.4, 0.22, 10.4], [-1.25, 9.05, 1.25, 10.4], [-1.25, -10.4, 1.25, -9.05]],
  /** The Cermak coach: the aisle and the step inside its front door. */
  coach: () => [[-0.17, -3.6, 0.17, 3.6], [-0.17, 3.2, 0.85, 3.6], [0.55, 2.8, 0.85, 3.5]],
  /** The Greyhound's open trailer: the boards before the long seat, either side. */
  greyhound: () => mirror([[0.7, -6.7, 1.05, 3.7]]),
  /** A Sky Ride rocket car: the glass sides past the benches, across at the middle. */
  rocket: () => [...mirror([[0.76, -3.05, 1.27, 3.05]]), [-1.27, -0.5, 1.27, 0.5]],
  /** A 1933 Surface Lines streetcar: its aisle and its two platforms; and a Motor Coach: its aisle (city-traffic-1933.js). */
  streetcar: () => [[-0.3, -6.1, 0.3, 6.1], [-0.85, -3.55, 0.3, -3.1], [-0.85, -6.1, 0.85, -5.2], [-0.85, 5.2, 0.85, 6.1]],
  bus: () => [[-0.22, -3.6, 0.22, 2.2], [-0.22, -1.15, 0.75, -0.85]],
};
const made = new Map();
/** The floors of a plan (built once for each length). */
export function floorsOf(plan, length) {
  const key = `${plan}|${length ?? ''}`;
  if (!made.has(key)) made.set(key, plans[plan]?.(length) ?? null);
  return made.get(key);
}
/** The room (ride-walk.js) of a ride's record, or null where it has no floor. */
export function roomOf(car) {
  const f = car?.floor, floors = f ? floorsOf(f.plan, f.length) : null;
  return floors && Number.isFinite(f.e) ? { e: f.e, n: f.n, y: f.y, heading: f.heading, floors } : null;
}
export const PLANS = Object.freeze(Object.keys(plans));
