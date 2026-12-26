// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * drive-speed.js — how fast the visitor's own hand may take a vehicle, and how it still stops.
 *
 * Kevin, 2026-12-25: "for all the things you can drive, i would like your top speed to be 5x the
 * current top speed, like the boat max can go at 6 knots and i want to be able to go all the way to
 * 30, dont change the throttle so it goes up that quickly, keep it about the same throttle".
 *
 * So everything the visitor pilots (every boat, team, saddle horse, train, streetcar, bus and car,
 * in every year) tops out at TOP_SCALE times the pace it had, and gathers way as it always did, in
 * the same metres a second each second. What drives itself keeps the pace its period gives it: a
 * captain, an engineer, a coachman or a motorman never goes faster than before (L-drive-top-speed).
 *
 * The brakes are the only thing that grows: at the old top and below they bite as they did, above
 * it harder, so a vehicle at five times the pace pulls up in about twice the time and the visitor
 * can still stop where they mean to. Plain numbers, no THREE.
 */

/** The visitor's top speed over the pace the vehicle was built with. */
export const TOP_SCALE = 5;
/** No brake pulls harder than this (m/s²), whatever the speed (a car's tyres on a dry street, about). */
export const BRAKE_CAP = 10;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const cache = new Map();

/**
 * The brake of a vehicle that holds `brake` m/s² up to `v0` (its old top) and more above it, rising to
 * TOP_SCALE times that at twice v0 (never over BRAKE_CAP, never under `brake`):
 *   at(v)         m/s² at speed v
 *   distance(v)   metres to a stand from v
 *   speedFor(m)   the fastest it may go and still stand within m metres
 */
export function brakes(brake, v0) {
  const key = `${brake}|${v0}`;
  let b = cache.get(key);
  if (b) return b;
  const most = Math.max(1, Math.min(TOP_SCALE, BRAKE_CAP / brake));
  const at = (v) => brake * clamp(1 + (TOP_SCALE - 1) * (Math.abs(v) - v0) / v0, 1, most);
  // metres to a stand, summed once in steps of v0/40 up past the new top
  const dv = v0 / 40, sums = [0];
  for (let i = 1; i <= 40 * (TOP_SCALE + 1); i++) { const m = (i - 0.5) * dv; sums.push(sums[i - 1] + (m * dv) / at(m)); }
  const top = sums.length - 1;
  const distance = (v) => {
    const s = Math.abs(v);
    if (s <= v0) return (s * s) / (2 * brake);
    const x = s / dv, i = Math.min(top - 1, Math.floor(x));
    return sums[i] + (sums[i + 1] - sums[i]) * (x - i);
  };
  const speedFor = (m) => {
    if (!(m > 0)) return 0;
    if (m === Infinity) return Infinity;
    if (m <= sums[40]) return Math.sqrt(2 * brake * m);
    if (m >= sums[top]) return top * dv;
    let lo = 40, hi = top;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (sums[mid] <= m) lo = mid; else hi = mid; }
    return (lo + (m - sums[lo]) / (sums[hi] - sums[lo])) * dv;
  };
  b = Object.freeze({ at, distance, speedFor });
  cache.set(key, b);
  return b;
}
