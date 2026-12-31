// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * land-drive-1933.js — the visitor's hand on the 1933 land vehicles (T-4413 land).
 *
 * Kevin, 2026-12-18: "Make sure you can board and drive the boats everything you could board or
 * drive you should be able to do both", then "Or just ride if there is a captain also". So what
 * is ridden on land in 1933 (transit-ride.js, through fair-transit-1933.js and the South Side's
 * streetcars and cars, city-traffic-1933.js) is driven too where a driver's place exists: the
 * wheel of a Greyhound auto-liner and of the Cermak transfer coach, the motorman's controller of
 * an Illinois Central electric, a South Side Elevated local, a Surface Lines streetcar and the
 * Enchanted Island miniature train, the handle of a roller chair and the shafts of a rickshaw
 * (walked by the pusher or the puller), and a parked automobile or truck on the
 * streets. The Sky Ride's cars, the Flying Turns and the Midway's rides have no driver's place
 * aboard: they stay ride-only.
 *
 * Plain numbers only (no THREE): each service keeps its own road (a chainage `s` along its
 * line) and asks these for the next speed, the room ahead and, where the road is wider than the
 * vehicle, the way across it the wheel has taken it. The driving words are shared by every
 * vehicle so the bar reads alike. Reconstructed play, never a claim about anyone's journey
 * (liberty L-1933-land-drive-4413).
 */

import { brakes } from './drive-speed.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const DEG = Math.PI / 180;

/**
 * Paces a driven vehicle is held to (m/s, m/s²). `vmax` with the throttle open, `fast` with Shift
 * (or the stick pushed right out) where the vehicle has one; `reverse` the most it backs (0: it
 * does not), only after the brake is held a moment at a stand (`backHold` s). Both tops are five
 * times what each vehicle was first given (Kevin, 2026-12-25; drive-speed.js): `v0` is that first
 * top, up to which the brake holds as it did. The throttle is unchanged: the same `accel`.
 */
export const PACES = Object.freeze({
  // a Greyhound auto-liner on the fair's roads: the guide's buses went at a crowd's pace
  greyhound: Object.freeze({ vmax: 22.5, fast: 37.5, v0: 7.5, reverse: 1.2, accel: 0.9, brake: 2.2, coast: 0.15, backHold: 0.5 }),
  // a city motor coach on the streets
  coach: Object.freeze({ vmax: 40, fast: 55, v0: 11, reverse: 1.5, accel: 1.1, brake: 2.6, coast: 0.15, backHold: 0.5 }),
  // an automobile or a light truck on the South Side's streets
  car: Object.freeze({ vmax: 45, fast: 65, v0: 13, reverse: 2, accel: 1.6, brake: 3.2, coast: 0.25, backHold: 0.4 }),
  truck: Object.freeze({ vmax: 35, fast: 50, v0: 10, reverse: 1.6, accel: 1.1, brake: 2.6, coast: 0.2, backHold: 0.5 }),
  // a Surface Lines streetcar under its motorman's controller
  streetcar: Object.freeze({ vmax: 38, fast: 50, v0: 10, reverse: 1.2, accel: 1.0, brake: 1.6, coast: 0.08, backHold: 0.6 }),
  // an electric railway: the Illinois Central's suburban motor cars, the South Side "L"
  electric: Object.freeze({ vmax: 70, fast: 82.5, v0: 16.5, reverse: 0, accel: 0.86, brake: 1.2, coast: 0.05, backHold: 1 }),
  // the Enchanted Island's miniature train
  miniature: Object.freeze({ vmax: 11, fast: 16, v0: 3.2, reverse: 0.6, accel: 0.5, brake: 1.0, coast: 0.1, backHold: 0.5 }),
  // a roller chair pushed, a rickshaw pulled: a walk, and a run for the rickshaw
  walked: Object.freeze({ vmax: 5.5, fast: 8, v0: 1.6, reverse: 0.4, accel: 0.6, brake: 1.2, coast: 0.8, backHold: 0.4 }),
  pulled: Object.freeze({ vmax: 6.5, fast: 16, v0: 3.2, reverse: 0.4, accel: 0.7, brake: 1.4, coast: 0.8, backHold: 0.4 }),
});

/**
 * One step of the hand on the throttle and brake: `st` { speed, back } is changed in place and
 * the distance gone this step returned (negative backing). `room` (m, ahead in the way it goes)
 * is what it may run into: the speed is held to what stops it short of that (`held` set by the
 * caller). `ctl` { throttle -1..1, fast }.
 */
export function speedStep(st, ctl, pace, dt, room = Infinity, roomBack = Infinity) {
  if (!(dt > 0)) return 0;
  const t = clamp(Number.isFinite(ctl?.throttle) ? ctl.throttle : 0, -1, 1);
  const top = ctl?.fast && pace.fast ? pace.fast : pace.vmax;
  let v = Number.isFinite(st.speed) ? st.speed : 0;
  const v0 = pace.v0 ?? top, brake = brakes(pace.brake, v0).at(v);
  const coast = pace.coast * clamp(Math.abs(v) / v0, 1, 5);   // the air and the road hold it back more, the faster it goes
  if (t > 0.12) {
    st.back = 0;
    const want = top * Math.max(t, 0.35);
    if (v < 0) v = Math.min(0, v + pace.brake * dt);
    else if (v < want) v = Math.min(want, v + pace.accel * dt);
    else v = Math.max(want, v - coast * dt);
  } else if (t < -0.12) {
    if (v > 0.05) { v = Math.max(0, v - brake * dt); st.back = 0; }
    else if (v < -0.05) { v = Math.max(-pace.reverse * -t, v - pace.accel * 0.5 * dt); }
    else if (pace.reverse > 0 && !ctl?.noBack) {
      st.back = (st.back ?? 0) + dt;
      v = st.back > pace.backHold ? Math.max(-pace.reverse * -t, v - pace.accel * 0.5 * dt) : 0;
    } else v = 0;
  } else {
    st.back = 0;
    v = v > 0 ? Math.max(0, v - coast * dt) : Math.min(0, v + pace.coast * 2 * dt);
  }
  // never into what is ahead: no faster than stops it short of it
  // (above its first top, from where this step will have taken it)
  const lim = brakes(pace.brake * 0.85, v0).speedFor(room - (v > v0 ? v * dt : 0));
  const limBack = Math.sqrt(2 * pace.brake * 0.85 * Math.max(0, roomBack));
  if (v > lim) v = Math.max(lim, v - brake * 1.6 * dt);
  if (v < -limBack) v = Math.min(-limBack, v + pace.brake * 1.6 * dt);
  st.speed = v;
  st.over = v > v0 * 1.05;   // past its driver's own pace: slowed to it before it is handed back (transit-ride.js)
  let ds = v * dt;
  if (ds > room) ds = Math.max(0, room);
  if (-ds > roomBack) ds = -Math.max(0, roomBack);
  if (Math.abs(ds) < 1e-6) { ds = 0; if (Math.abs(v) < 0.02) st.speed = 0; }
  return ds;
}

/**
 * How far an electric railway's train may run on (m): `calls` the distances ahead to its stations and
 * the end of its road, nearest first. With the controller open it is the last of them, and the
 * stations go by; shut off or braked, the first it can still pull up at, so it stands at the platform.
 */
export function runTo(calls, ctl, st, pace) {
  const end = calls.length ? calls[calls.length - 1] : 0;
  if (ctl?.throttle > 0.12 || !(st.speed > 0.05)) return Math.max(0, end);
  const need = brakes(pace.brake * 0.85, pace.v0).distance(st.speed);
  return Math.max(0, calls.find((d) => d > need && d > 0.05) ?? end);
}

/** Where the wheel can take a vehicle across its road (m: + to its left), how fast it swings, and the most it slides across at speed. */
export const LANE = Object.freeze({ swing_deg: 9, swing_rate_deg_s: 18, across_m_s: 1.8 });
/**
 * One step of the wheel on a vehicle that keeps its own road but may take any part of it: `st`
 * { lat, swing } (lat m to the left of its line, swing deg its nose off the line, + left). `steer`
 * +1 right. `ds` the distance run this step. Returns 'the kerb' when the wheel would take it off
 * the road (lat held in [latMin, latMax]), else null. Let go, the nose comes straight again and the
 * vehicle holds its place across the road.
 */
export function laneStep(st, steer, ds, dt, latMin, latMax) {
  // the faster it runs, the less the wheel is turned: never across the road at more than `across_m_s`
  const v = dt > 0 ? Math.abs(ds) / dt : 0;
  const most = Math.min(LANE.swing_deg, v > 1 ? Math.asin(Math.min(1, LANE.across_m_s / v)) / DEG : 90);
  const want = -clamp(Number.isFinite(steer) ? steer : 0, -1, 1) * most;
  const rate = LANE.swing_rate_deg_s * dt;
  st.swing = (st.swing ?? 0) + clamp(want - (st.swing ?? 0), -rate, rate);
  st.lat = (st.lat ?? 0) + Math.sin(st.swing * DEG) * Math.abs(ds) * Math.sign(ds || 1);
  let held = null;
  if (st.lat > latMax) { st.lat = latMax; if (st.swing > 0) st.swing = Math.max(0, st.swing - 2 * rate); held = 'the kerb'; }
  if (st.lat < latMin) { st.lat = latMin; if (st.swing < 0) st.swing = Math.min(0, st.swing + 2 * rate); held = 'the kerb'; }
  return held;
}
/** Back onto its own line (handed back): the place across the road eases to the middle at this many m/s. */
export function laneHome(st, dt, rate = 0.6) {
  st.swing = 0;
  const d = clamp(-(st.lat ?? 0), -rate * dt, rate * dt);
  st.lat = (st.lat ?? 0) + d;
  return Math.abs(st.lat) < 1e-3;
}

/** The words of a driver's place (transit-ride.js `controls`): the action, the bar's seat word. */
export function controlWords(kind) {
  switch (kind) {
    case 'wheel': return { steers: true, label: 'Take the wheel', back: 'Hand back the wheel', seat: 'wheel', verb: 'Driving',
      said: 'You have the wheel', gave: 'The driver takes the wheel back' };
    case 'car': return { steers: true, label: 'Drive it', back: 'Park it', seat: 'wheel', verb: 'Driving',
      said: 'You have the wheel', gave: 'Parked' };
    case 'controller': return { label: 'Take the controller', back: 'Hand back the controller', seat: 'cab', verb: 'Driving',
      said: 'You have the controller', gave: 'The motorman takes the controller back' };
    case 'streetcar': return { label: 'Take the controller', back: 'Hand back the controller', seat: 'cab', verb: 'Driving',
      said: 'You have the controller', gave: 'The motorman takes the controller back' };
    case 'engine': return { label: 'Take the throttle', back: 'Hand back the throttle', seat: 'cab', verb: 'Driving',
      said: 'You have the throttle', gave: 'The engineer takes the throttle back' };
    case 'push': return { label: 'Push it yourself', back: 'Let the pusher take it', seat: 'handles', verb: 'Pushing',
      said: 'You take the handle', gave: 'The pusher takes the handle back' };
    case 'pull': return { label: 'Take the shafts', back: 'Let the puller take it', seat: 'handles', verb: 'Pulling',
      said: 'You take the shafts', gave: 'The puller takes the shafts back' };
    default: return { label: 'Take the controls', back: 'Hand back', seat: 'cab', verb: 'Driving', said: 'You have the controls', gave: 'The driver takes it on' };
  }
}

/** A place a visitor gets down at where a driven vehicle stands: beside its door (fair-transit-1933.js reads `stop`). */
export function standHere(id, e, n, name = 'Here') {
  return { id: `driven:${id}`, name, e, n };
}
