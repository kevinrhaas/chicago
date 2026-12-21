// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * wild-west-audience-1893.js — T-4431: Buffalo Bill's grandstand holds its audience at show times.
 *
 * Kevin, 2026-12-19 ("Keep going", on T-4427's leftover "no one sits in the Wild West stands").
 * The show ran outside the fair at 63rd Street from 3 April to 31 October 1893, an afternoon and an
 * evening performance. On Sunday 7 May "more than 18,000" saw the afternoon show, begun before three,
 * and "about 2,000" the evening's (Chicago Tribune, 8 May 1893: tribune_wild_west_1893). The hours, the
 * house on other days and the evening's growth into the summer are ours (L-1893-wild-west-audience-4431).
 *
 * The audience are the fair visitors' own seated figures (fair-figures-1893.js), placed on the
 * grandstand's treads (west-grounds-1893.js wildWestSeats): every seat near the eye at the day's house,
 * fewer with distance (a far sitter is a few pixels), never more than CAP. Who sits where is seeded per
 * seat, so a sitter stays put while the eye moves.
 */
import * as THREE from 'three';
import { wildWestSeats, WILD_WEST_ORIGIN } from './west-grounds-1893.js';

export const WILD_WEST_SHOWS = Object.freeze({
  season: Object.freeze(['1893-04-03', '1893-10-31']),
  // [first seated, show begins, show ends, last gone] in minutes
  afternoon: Object.freeze([13 * 60 + 45, 14 * 60 + 30, 16 * 60 + 45, 17 * 60 + 15]),
  evening: Object.freeze([19 * 60 + 45, 20 * 60 + 30, 22 * 60 + 30, 23 * 60]),
});
export const CAP = Object.freeze({ full: 1800, balanced: 1300, light: 640 });

export const minutes = (hhmm) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm ?? '')); return m ? +m[1] * 60 + +m[2] : null; };
const HOLIDAYS = new Set(['1893-05-30', '1893-07-04', '1893-09-04', '1893-10-09']);

/** The share of the 18,000 seats taken at `hhmm` on `date`, 0 when no show is on. */
export function houseAt(hhmm, date) {
  const t = minutes(hhmm), d = String(date ?? '').slice(0, 10);
  const [from, to] = WILD_WEST_SHOWS.season;
  if (t == null || !/^1893-\d\d-\d\d$/.test(d) || d < from || d > to) return 0;
  const sunday = new Date(`${d}T12:00:00Z`).getUTCDay() === 0, holiday = HOLIDAYS.has(d) || sunday;
  for (const [name, [a, b, c, z]] of Object.entries({ afternoon: WILD_WEST_SHOWS.afternoon, evening: WILD_WEST_SHOWS.evening })) {
    if (t < a || t >= z) continue;
    // the house: the Tribune's full Sunday afternoon and thin May evening; summer evenings fuller
    const full = name === 'afternoon' ? (holiday ? 1 : .62) : (d < '1893-06-01' ? .11 : holiday ? .55 : .32);
    const fill = t < b ? (t - a) / (b - a) : t < c ? 1 : 1 - (t - c) / (z - c);
    return full * Math.max(0, Math.min(1, fill));
  }
  return 0;
}

/** The audience as a fair "run" (context.js fairRuns): riders(eye, reach) gives this frame's sitters. */
export function wildWestAudience({ ground = () => 0, detail = 'full' } = {}) {
  const seats = wildWestSeats();
  const { e: E, n: N } = WILD_WEST_ORIGIN;
  const g = ground(E, N), Y = Number.isFinite(g) ? g : 0;
  const cap = CAP[detail] ?? CAP.full;
  // a fixed number per seat: who sits there and whether it is taken at a given house
  const luck = new Float32Array(seats.length), who = new Int32Array(seats.length);
  let h = 1893;
  for (let i = 0; i < seats.length; i++) { h = Math.imul(h ^ (h >>> 13), 1274126177) + i; luck[i] = ((h >>> 8) & 0xffff) / 65536; who[i] = (h >>> 3) & 1023; }
  const mats = seats.map((s) => new THREE.Matrix4().compose(new THREE.Vector3(E + s.x, Y + s.y, -N + s.z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.yaw), new THREE.Vector3(1, 1, 1)));
  let house = 0, lastKey = '', list = [];
  return {
    seats: seats.length,
    get house() { return house; },
    /** The day and hour (main.js, each frame). */
    update(hhmm, date) { house = houseAt(hhmm, date); },
    riders(eye, reach = Infinity) {
      if (house <= 0) { lastKey = ''; return (list = []); }
      const ex = eye?.e ?? E, en = eye?.n ?? N, far = Math.hypot(ex - E, en - N);
      if (far > Math.max(reach, 200) + 120) { lastKey = ''; return (list = []); }
      const key = `${house.toFixed(2)}:${Math.round(ex / 3)}:${Math.round(en / 3)}`;
      if (key === lastKey) return list;
      lastKey = key;
      const near = [];
      for (let i = 0; i < seats.length; i++) {
        if (luck[i] >= house) continue;
        const s = seats[i], d = Math.hypot(E + s.x - ex, N - s.z - en);
        // near the eye every taken seat; farther, a thinning share (never below one in eight)
        const keep = Math.max(1 / 8, Math.min(1, (28 / Math.max(d, 1)) ** 2));
        if ((luck[i] / house) < keep) near.push({ d, i });
      }
      if (near.length > cap) { near.sort((a, b) => a.d - b.d); near.length = cap; }
      return (list = near.map(({ i }) => ({ m: mats[i], i: who[i] })));
    },
  };
}
