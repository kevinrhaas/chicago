// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * fair-line-1893.js — T-4414: trains that run, stop, wait and keep their distance.
 *
 * Kevin, 2026-12-18: "Nothing moves. Terminal Station has 35 tracks and no trains. The Alley L
 * and the Intramural railway both ran that day, but their cars are parked and empty." And his
 * rule for every year: "everything you could board or drive you should be able to do both"; where
 * there is a crew, ride with the crew or take the controls, and hand them back.
 *
 * Two plain kinds of running, both pure (no THREE, no DOM), both stepped by `update(dt)`:
 *
 *   LOOP   a closed circuit (the Intramural's double track and its two balloon loops). Each
 *          train runs to the next stop, stands its dwell, goes on; it never closes on the
 *          train ahead nearer than `gap` (a block, as the line's signals kept them), so a train
 *          that waits, or one the visitor drives slowly, holds the ones behind it.
 *   STUB   one track ending at a buffer (the Alley L's two terminal tracks, each of Terminal
 *          Station's terminating tracks). A train comes in from beyond the scene's drawn track,
 *          calls at its stops, stands at the buffer, backs out the way it came and is gone a
 *          while before it comes in again. One train a track, so no train meets another.
 *
 * A train's `cars()` record is what fair-transit-1893.js hands the visitor's ride (transit-ride.js):
 * where the visitor's seat is, the way the train heads and goes, its speed, the stop it stands
 * at. The visitor may take the controls of a train (`drive`): then `throttle(id, f)` is the
 * movement keys (f > 0 opens, f < 0 brakes, held from a stand reverses a STUB train), it still
 * stops short of a buffer, the end of the drawn line and the train ahead, and `drive(id, false)`
 * hands it back to its crew, who take it on to the next stop.
 *
 * Kevin, 2026-12-25: a driven train's top is five times its crew's pace, gathered at the same rate
 * and with a brake that bites harder above that pace (drive-speed.js); a crew never runs faster.
 *
 * A train standing at a stop also waits while `t.busy` (riders still stepping off and on and its
 * gates not yet shut, fair-boarding-1893.js), and a driven one will not start till then.
 *
 * Reconstructed throughout (liberty L-1893-rail-runs-4414): speeds, dwells and headways follow
 * the period's reports in outline only.
 */

import { TOP_SCALE, brakes } from './drive-speed.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** A train this near its stop and this slow is standing at it (m, m/s). */
export const AT_STOP_M = 0.6, STAND_M_S = 0.05;
/** A driven train counts as at a stop when it stands this near the stop's mark (m). */
export const DRIVEN_STOP_M = 9;

/** The speed that still stops within `d` metres at `brake` m/s². */
const stopping = (d, brake) => Math.sqrt(2 * brake * Math.max(0, d));
/** The same for a train the visitor has: `b` its brakes, `v` its speed, `dt` the step it is about to run. */
const pullUp = (d, b, v, v0, dt) => b.speedFor(d - (v > v0 ? v * dt : 0));

/**
 * LOOP. `length` of the circuit; `stops` [{ id, u, dwell? }] by circuit position (where the head
 * stands); `trains` count, spread evenly; `train` its length (m).
 */
export function loopLine({ length, stops, trains = 4, train = 57, cruise = 10, accel = 0.7, brake = 0.9, dwell = 20,
  gap = 30, start = 0 }) {
  const order = [...stops].sort((a, b) => a.u - b.u);
  const hand = brakes(brake, cruise), eased = brakes(brake * 0.85, cruise);
  const ahead = (from, to) => ((to - from) % length + length) % length;
  const list = [];
  for (let i = 0; i < trains; i++) {
    const u = ((start + i * length / trains) % length + length) % length;
    list.push({ i, u, v: 0, dwell: 0, at: null, held: false, busy: false, driven: false, throttle: 0, roll: 0,
      next: order.findIndex((s) => s.u > u + AT_STOP_M) });
    if (list[i].next < 0) list[i].next = 0;
  }
  function leaderGap(t) {
    let best = Infinity;
    for (const o of list) if (o !== t) best = Math.min(best, ahead(t.u, o.u) - train);
    return best;
  }
  function depart(t) {
    t.at = null; t.dwell = 0;
    t.next = (t.next + 1) % order.length;
  }
  function step(t, dt) {
    if (t.at && !t.driven) {
      if (!t.held) t.dwell -= dt;
      if (t.dwell > 0 || t.held || t.busy) { t.v = 0; return; }
      depart(t);
    }
    const room = leaderGap(t) - gap;
    let want;
    if (t.driven) {
      want = t.throttle > 0 && !t.busy ? cruise * TOP_SCALE * t.throttle : 0;
      if (t.throttle < 0) want = 0;
      if (t.at && t.v > STAND_M_S) { t.left = t.at; t.at = null; }
    } else {
      const stop = order[t.next];
      const d = ahead(t.u, stop.u);
      want = Math.min(cruise, stopping(d, brake * 0.85));
      if (d <= Math.max(AT_STOP_M, t.v * dt + 0.05) && t.v < 2.5) {
        t.u = stop.u; t.v = 0; t.at = stop; t.dwell = stop.dwell ?? dwell;
        return;
      }
    }
    want = Math.min(want, pullUp(room, eased, t.v, cruise, dt));
    const rate = want > t.v ? accel : hand.at(t.v) * (t.driven && t.throttle < 0 ? 1.2 : 1);
    t.v = t.v + clamp(want - t.v, -rate * dt, rate * dt);
    if (t.v < 0.02 && want <= 0) t.v = 0;
    const du = t.v * dt;
    t.u = (t.u + du) % length; t.roll += du;
    if (t.driven && t.v <= STAND_M_S) {
      // A driver who pulls up at a platform lets people on and off there.
      const near = order.find((s) => Math.min(ahead(t.u, s.u), ahead(s.u, t.u)) < DRIVEN_STOP_M);
      t.at = near ?? null;
    }
  }
  return {
    kind: 'loop', length, stops: order, trains: list, train,
    update(dt) {
      if (!(dt > 0)) return;
      for (let left = Math.min(dt, 2); left > 1e-6; left -= 0.2) {
        const h = Math.min(0.2, left);
        for (const t of list) step(t, h);
      }
    },
    hold(i, on) { const t = list[i]; if (t) t.held = !!on; },
    drive(i, on) {
      const t = list[i];
      if (!t) return;
      t.driven = !!on; t.throttle = 0;
      if (!on) {
        // The motorman takes it on to the next stop ahead (or stands where the visitor stopped it
        // if that was a stop).
        // (the first it can still pull up at, from the pace it was left at)
        const clear = Math.max(AT_STOP_M, eased.distance(t.v));
        t.next = order.reduce((b, s, k) => (ahead(t.u, s.u) > clear && (b < 0 || ahead(t.u, s.u) < ahead(t.u, order[b].u)) ? k : b), -1);
        if (t.next < 0) t.next = 0;
        if (t.at && t.v <= STAND_M_S) { t.next = order.indexOf(t.at); t.dwell = 6; }
      }
    },
    throttle(i, f) { const t = list[i]; if (t?.driven) t.throttle = clamp(f, -1, 1); },
    /** Stand a train at `stop` id now (the "Wait and board" of one line). */
    waitFor(id) {
      for (let k = 0; k < 3600; k++) {
        if (list.some((t) => t.at?.id === id && t.v === 0 && !t.driven)) return true;
        this.update(1);
      }
      return false;
    },
  };
}

/**
 * STUB. A track from s = 0 (the far end, beyond which the train is out of the scene) to s = length
 * (the buffer). `stops` [{ id, s, dwell?, end? }] by where the BUFFER end of the train stands
 * coming in (the end stop is the buffer's own, `end: true`); going out the train calls at the same
 * stops with its leading (s - train) end at the stop's mark less the train. `away` seconds out of
 * sight between trips; `phase` seconds into the first.
 */
export function stubLine({ length, stops, train = 60, cruise = 9, accel = 0.5, brake = 0.7, dwell = 30, away = 300,
  phase = 0, margin = 2 }) {
  const order = [...stops].sort((a, b) => a.s - b.s);
  const hand = brakes(brake, cruise), eased = brakes(brake * 0.85, cruise);
  // s: the buffer-side end of the train; the train covers [s - train, s].
  const t = { s: -1, dir: 0, v: 0, dwell: 0, at: null, left: null, held: false, busy: false, driven: false, throttle: 0, away: 0, roll: 0, gone: true };
  const cycleGuess = () => 2 * (length / cruise + 30) + order.reduce((a, s) => a + (s.dwell ?? dwell), 0) + away;
  function enter() { t.gone = false; t.dir = 1; t.s = 0; t.v = cruise * 0.8; t.at = null; t.dwell = 0; t.left = null; }
  // the next stop ahead, never the one just left; a stop a little behind still counts, so a
  // train that crept past its mark in a sub-step still stands at it
  function nextStop() {
    if (t.dir > 0) return order.find((s) => s !== t.left && s.s > t.s - AT_STOP_M) ?? null;
    // going out, the train's buffer-side end stops at the stop's out mark
    for (let k = order.length - 1; k >= 0; k--) {
      const o = order[k];
      if (o.end || o === t.left) continue;
      const mark = o.out ?? o.s;
      if (mark < t.s + AT_STOP_M) return { ...o, s: mark, of: o };
    }
    return null;
  }
  function step(dt) {
    if (t.gone) {
      if (t.held || t.driven) return;
      t.away -= dt;
      if (t.away <= 0) enter();
      return;
    }
    if (t.at && !t.driven) {
      if (!t.held) t.dwell -= dt;
      if (t.dwell > 0 || t.held || t.busy) { t.v = 0; return; }
      const wasEnd = t.at.end;
      t.left = t.at;
      t.at = null;
      if (wasEnd) t.dir = -1;
      t.v = 0;
    }
    let want, limit;
    // never past the buffer, never past the end of the drawn track while someone drives
    const toBuffer = length - margin - t.s, toEdge = t.s - train - 0;
    if (t.driven) {
      // the throttle's sign is the way to go: + toward the buffer (engine first), - backing out.
      // Against the way it rolls it brakes; from a stand it reverses.
      const way = Math.sign(t.throttle);
      if (way && way !== t.dir && t.v <= STAND_M_S) t.dir = way;
      want = way && way === t.dir && !t.busy ? cruise * TOP_SCALE * Math.abs(t.throttle) : 0;
      limit = pullUp(t.dir > 0 ? toBuffer : toEdge, eased, t.v, cruise, dt);
      if (t.at && t.v > STAND_M_S) { t.left = t.at; t.at = null; }
    } else {
      const stop = nextStop();
      if (stop) {
        const d = t.dir > 0 ? stop.s - t.s : t.s - stop.s;
        limit = stopping(d, brake * 0.85);
        if (d <= Math.max(AT_STOP_M, t.v * dt + 0.05) && t.v < 2.5) {
          t.s = stop.s; t.v = 0; t.at = stop.of ?? stop; t.dwell = (stop.of ?? stop).dwell ?? dwell;
          return;
        }
      } else limit = Infinity;
      want = cruise;
    }
    want = Math.min(want, limit);
    const rate = want > t.v ? accel : hand.at(t.v);
    t.v = t.v + clamp(want - t.v, -rate * dt, rate * dt);
    if (t.v < 0.02 && want <= 0) t.v = 0;
    // roll signed: positive toward the buffer, so a train backing out turns its wheels back
    let go = t.v * dt;
    if (t.driven && go > Math.max(0, t.dir > 0 ? toBuffer : toEdge)) { go = Math.max(0, t.dir > 0 ? toBuffer : toEdge); t.v = 0; }
    t.s += t.dir * go; t.roll += t.dir * go;
    if (t.driven && t.v <= STAND_M_S) {
      const near = order.find((o) => Math.abs((t.dir > 0 ? o.s : (o.out ?? o.s)) - t.s) < DRIVEN_STOP_M);
      t.at = near ?? null;
    }
    if (!t.driven && t.dir < 0 && t.s < 0) { t.gone = true; t.away = away; t.v = 0; t.dir = 0; }
  }
  // Start the clock `phase` seconds into a trip: run it on from out of sight.
  t.away = 0.01;
  const warm = ((phase % cycleGuess()) + cycleGuess()) % cycleGuess();
  for (let left = warm; left > 0; left -= 1) step(Math.min(1, left));
  return {
    kind: 'stub', length, stops: order, train, trains: [t],
    update(dt) {
      if (!(dt > 0)) return;
      for (let left = Math.min(dt, 2); left > 1e-6; left -= 0.2) step(Math.min(0.2, left));
    },
    hold(i, on) { if (!i) t.held = !!on; },
    drive(i, on) {
      if (i) return;
      t.driven = !!on; t.throttle = 0;
      if (!on && t.at && t.v <= STAND_M_S) t.dwell = Math.max(t.dwell, 6);
    },
    throttle(i, f) { if (!i && t.driven) t.throttle = clamp(f, -1, 1); },
    waitFor(id) {
      for (let k = 0; k < 7200; k++) {
        if (!t.gone && t.at?.id === id && t.v === 0) return true;
        step(0.5);
      }
      return false;
    },
  };
}

/**
 * The hand on the controls for a 1893 service, in the shape transit-ride.js drives (T-4413's
 * `line.driver`): `service.controls(id)` names them ({ name, taken, back }); take and give hand
 * them over and back (`service.drive(id, on)`); each frame the forward key is the throttle
 * (`service.throttle(id, f)`: its sign the way to go, back brakes, held from a stand reverses
 * where the line can, never while pulling up to get off). `pace` the crew's own (m/s): past it the
 * train is slowed before it is handed back.
 */
export function handOver(service, { verb = 'Driving', seat = 'cab', pace = Infinity } = {}) {
  return {
    controls(id) {
      const c = service.controls?.(id);
      return c ? { label: 'Take the ' + c.name, back: 'Hand back the ' + c.name, said: c.taken, gave: c.back, seat, verb } : null;
    },
    take(id) { service.drive(id, true); return true; },
    give(id) { service.drive(id, false); },
    drive(id, ctl) {
      let f = Number.isFinite(ctl?.throttle) ? Math.max(-1, Math.min(1, ctl.throttle)) : 0;
      if (Math.abs(f) < 0.15 || (f < 0 && ctl?.noBack)) f = 0; // no throttle: it brakes to a stand
      service.throttle(id, f);
      const car = service.cars().find((c) => c.id === id);
      return { speed: car?.speed ?? 0, held: null, over: (car?.speed ?? 0) > pace * 1.05 };
    },
  };
}
