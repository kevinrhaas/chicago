// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * horse-car-hand-1871.js — the visitor's hand on the reins of an 1871 horse car or omnibus.
 *
 * Kevin, 2026-12-25: "when i was riding in the horse car i could not switch to driving". A car runs
 * to its line's timetable (horse-railway-1871.js createTimetable); with the reins taken it goes as
 * far and as fast as the visitor lets it, along its own track and never off it, and its place on the
 * timetable is worked back from where it is, so the line's other cars go on being the line's other
 * cars and the driver, handed the reins back, goes on from there.
 *
 * Forward lets the pair out, back draws them in and puts the brake on; let go, they ease to a
 * stand. The crew's pace is the timetable's; the visitor's most is TOP_SCALE times it
 * (drive-speed.js) at the pair's own pull. At a horse car's line end the driver and conductor change
 * the car's ends as they always do (lineEndPlan), twice as quickly while the visitor asks to be
 * off; nothing here waits out the rest of a layover. Plain numbers, no THREE.
 */
import { TOP_SCALE, brakes } from './drive-speed.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** Metres a second each second: easing off with the reins let lie, and drawn in to a stand (up to the crew's pace). */
export const HAND = Object.freeze({ ease_m_s2: 0.4, brake_m_s2: 1.1, arrive_m: 0.12, hurry: 2, give_up_s: 6 });

/**
 * @param {object} o  `v` the crew's pace (m/s), `accel` the pair's pull (m/s²), `cusp` and `length` the
 *   loop's two ends (out 0..cusp, back cusp..length), `change_s` how long the crew's work at an end
 *   takes (0: it drives straight on, an omnibus), `stand_s` the timetable's stand there
 * @param {object} place  where the timetable has the car now (createTimetable place())
 */
export function createHand({ v: crew, accel, cusp, length, change_s = 0, stand_s = 1 }, place) {
  const top = crew * TOP_SCALE, brake = brakes(HAND.brake_m_s2, crew);
  const h = {
    s: place.s, leg: place.leg, v: place.speed ?? 0, dwell: place.dwell ? { t: place.dwell.u * place.dwell.span, end: place.dwell.end } : null,
    held: null, waited: 0, top, crew,
    /** How far ahead the way must be looked over: to a stand from here and a little more. */
    get look_m() { return brake.distance(h.v + 1.5) + 6; },
    get end() { return h.leg === 'out' ? cusp : length; },
    get over() { return h.v > crew * 1.05; },
    /** What the horse car's drawing takes for the place (createTimetable's own shape). */
    get place() {
      return { s: h.s, leg: h.leg, hold: null, speed: h.v, dwell: h.dwell ? { u: Math.min(1 - 1e-6, h.dwell.t / stand_s), end: h.dwell.end, span: stand_s } : null };
    },
    /** One frame: `throttle` -1..1; `free(look)` → { m, why, soft } the clear way ahead. Metres gone. */
    step(dt, throttle, free) {
      if (!(dt > 0)) return 0;
      h.held = null;
      const go = throttle > 0.12;
      if (h.dwell) {
        h.v = 0;
        h.dwell.t = Math.min(stand_s, h.dwell.t + dt * (go ? HAND.hurry : 1));
        const done = Math.min(change_s, stand_s);
        if (h.dwell.t < done) { if (go) h.held = 'the horses being brought round'; return 0; }
        if (!go) return 0;
        // off the way it leaves by
        h.leg = h.dwell.end === 'a' ? 'out' : 'back'; h.s = h.dwell.end === 'a' ? 0 : cusp; h.dwell = null;
      }
      const left = Math.max(0, h.end - h.s);
      const way = free ? free(h.look_m) : null;
      let room = left, why = null;
      if (way && way.m < room && !(way.soft && h.waited > HAND.give_up_s)) { room = Math.max(0, way.m); why = way.why; }
      // a team or a wagon that stands and stands in the way is not waited on for ever
      if (way?.soft && go && h.v < 0.2) h.waited += dt; else if (!way?.soft && h.waited) h.waited = Math.max(0, h.waited - dt);
      const want = go ? Math.min(top, throttle * top) : 0;
      const pull = throttle < -0.12 ? brake.at(h.v) : HAND.ease_m_s2;
      h.v = want > h.v ? Math.min(want, h.v + accel * dt) : Math.max(want, h.v - pull * dt);
      const lim = brake.speedFor(Math.max(0, room - h.v * dt));
      if (h.v > lim) { h.v = lim; if (go && why && h.v < crew * 1.3) h.held = why; }
      const gone = Math.min(room, h.v * dt);
      h.s += gone;
      if (h.end - h.s < HAND.arrive_m) {
        h.dwell = { t: 0, end: h.leg === 'out' ? 'b' : 'a' };
        h.leg = h.leg === 'out' ? 'back' : 'out'; h.s = h.leg === 'out' ? 0 : cusp; h.v = 0;
      }
      return gone;
    },
  };
  return h;
}
