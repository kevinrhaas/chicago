// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * fair-boarding-1893.js — T-4414: riders step off and on at the stations.
 *
 * Kevin, 2026-12-18, "Go for it", to: "riders getting on and off at each station next. Right now
 * they stay seated for the whole run." And the standing rule (2026-11-29): people never pop in or
 * out of sight. So nobody here is ever made or taken away: the people waiting on a platform are
 * the ones the last trains set down there, and a rider who gets off stays on the platform, where
 * the next train may take them on. A person keeps their dress from seat to platform to seat.
 *
 * When a train stands at a stop its gates slide open (the platform side), then at each gate (a
 * bay of cross benches) the riders who are getting off rise and step out one at a time, the one
 * nearest the gate first, so that nobody squeezes past a seated rider's knees; then those
 * waiting there step in and take the farthest seat they can reach without passing anyone. The
 * gates close and the train goes; it waits (`t.busy`, fair-line-1893.js) until they have.
 *
 * Geometry is the caller's, in the car's own frame (three's axes: +x the platform side, +z the
 * way the car leads, y up from the rail head):
 *   doors    [{ c (car), z }]: each gate, its middle along the car
 *   gate     { inside: x a rider walks to inside the gate, outside: x just out on the platform }
 *   seats    per train, [{ door, x, z (the figure's seated origin), face (±1 along z), who }]
 *            who: a person's seed, or -1 for an empty seat
 *   spots    per stop, per door, [{ x, z, who }] where people wait (the car's frame AT the stop),
 *            or null where a post or the platform's end stands at the gate
 *   frameOf(t, c), stopFrameOf(stop index, c): the car's Matrix4 now / standing at that stop
 *   keep(t, door): true for a gate whose bay is not exchanged (the visitor's own bench)
 *
 * Reconstructed (liberty L-1893-rail-runs-4414): who gets off and on, and how many.
 */
import * as THREE from 'three';

/** Walking pace aboard and on the platform (m/s), the walk clip's stride (m a cycle). */
export const WALK_M_S = 0.8, STRIDE_M = 0.72;
/** Seconds to rise from a seat or sit down, to slide a gate, to turn to face. */
export const RISE_S = 0.9, GATE_S = 1.1, TURN_RATE = 5;
/** At most this many off, and on, at one gate, one stop. */
export const MOST = 2;

function seeded(a, b = 0, c = 0) {
  let h = (Math.imul(a + 1, 73856093) ^ Math.imul(b + 7, 19349663) ^ Math.imul(c + 3, 83492791)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Where a seated rider's feet come to when they stand (car frame): in the aisle in front of the
 * seat. `reach`: how far in front of the seated origin the feet are.
 */
export const STAND_REACH = 0.37; // measured on the four fair dresses (fair-figures-1893.js feetOf): 0.35-0.38
export const standOf = (s, reach = STAND_REACH) => ({ x: s.x, z: s.z + s.face * reach });

export function createExchange({ trains, stops, doors, gate, seats, spots, frameOf, stopFrameOf, floor, seatY,
  keep = () => false, offShare = 0.35, onShare = 0.85, walkFrames = 8, riseFrames = 4 }) {
  const stopIndex = new Map(stops.map((s, k) => [s, k]));
  const state = trains.map(() => ({ stop: null, gate: 0, bays: [], visits: 0 }));
  const walkers = [];

  // The path from a seat's standing point out through its gate (car frame), as [x, z] points.
  function pathOut(s) {
    const d = doors[s.door], p = standOf(s);
    return [[p.x, p.z], [Math.max(p.x, gate.inside), d.z], [gate.outside, d.z]];
  }
  const blockedBy = (list, s) => list.some((o) => o !== s && o.door === s.door && o.x > s.x + 1e-3 && o.who >= 0);

  /** Plan the moves at gate `d` of train `t` at stop `k`. */
  function plan(t, k, d, visit) {
    const here = spots[k]?.[d];
    if (!here || keep(t, d)) return null;
    const list = seats[t.i].filter((s) => s.door === d);
    const out = [];
    // Off: nearest the gate first; a rider who stays blocks those beyond.
    let free = here.filter((p) => p.who < 0).length;
    const sorted = list.filter((s) => s.who >= 0).sort((a, b) => b.x - a.x);
    const leaving = new Set();
    for (const s of sorted) {
      if (out.length >= Math.min(MOST, free)) break;
      const nearer = list.filter((o) => o.x > s.x + 1e-3 && o.who >= 0 && !leaving.has(o));
      if (nearer.length) break;
      if (seeded(t.i * 977 + visit, d, s.x * 1000 + s.z * 10) >= offShare) continue;
      leaving.add(s);
      out.push({ kind: 'off', seat: s });
    }
    // On: those waiting, the farthest seat each can reach once the leavers are out.
    const taken = new Set(list.filter((s) => s.who >= 0 && !leaving.has(s)));
    let on = 0;
    for (const p of here) {
      if (p.who < 0 || on >= MOST) continue;
      if (seeded(k * 131 + visit, d, p.z * 100 + p.x * 10) >= onShare) continue;
      const open = list.filter((s) => !taken.has(s) && !list.some((o) => taken.has(o) && o.x > s.x + 1e-3));
      if (!open.length) break;
      const seat = open.reduce((a, b) => (b.x < a.x ? b : a));
      taken.add(seat);
      out.push({ kind: 'on', spot: p, seat });
      on++;
    }
    return out;
  }

  function begin(t) {
    const st = state[t.i];
    const k = stopIndex.get(t.at);
    st.stop = t.at; st.k = k; st.visits++; st.bays = [];
    st.gate = st.gate || 0;
    if (k == null) return;
    for (let d = 0; d < doors.length; d++) {
      const moves = plan(t, k, d, st.visits + t.i * 31 + k * 7);
      if (moves?.length) st.bays.push({ d, moves, cur: null });
    }
  }

  function startMove(t, st, bay) {
    const m = bay.moves.shift();
    const k = st.k, here = spots[k][bay.d];
    const s = m.seat;
    if (m.kind === 'off') {
      // claim a free spot now, so the next one off goes elsewhere
      const freeSpots = here.filter((p) => p.who < 0 && !p.claimed);
      const spot = freeSpots[Math.floor(seeded(t.i, s.z * 10, st.visits) * freeSpots.length)] ?? freeSpots[0];
      if (!spot) return null;
      spot.claimed = true;
      const path = [...pathOut(s), [spot.x, spot.z]];
      const w = { t, c: doors[bay.d].c, kind: 'off', who: s.who, seat: s, spot, path, phase: 'rise', clock: 0,
        dist: 0, seg: 0, at0: 0, yaw: s.face > 0 ? 0 : Math.PI, end: -Math.PI / 2, bay };
      s.who = -1;
      s.leaving = w;
      return w;
    }
    const p = m.spot;
    const path = [[p.x, p.z], ...pathOut(s).reverse()];
    const w = { t, c: doors[bay.d].c, kind: 'on', who: p.who, seat: s, spot: p, path, phase: 'walk', clock: 0,
      dist: 0, seg: 0, at0: 0, yaw: -Math.PI / 2, end: s.face > 0 ? 0 : Math.PI, bay };
    p.who = -1;
    s.coming = w;
    return w;
  }

  // Advance one walker; true when it has arrived.
  function step(w, dt) {
    w.clock += dt;
    if (w.phase === 'rise') {
      if (w.clock < RISE_S) return false;
      w.phase = 'walk'; w.clock = 0;
    }
    if (w.phase === 'walk') {
      let left = WALK_M_S * dt;
      while (left > 0 && w.seg < w.path.length - 1) {
        const [ax, az] = w.path[w.seg], [bx, bz] = w.path[w.seg + 1];
        const len = Math.hypot(bx - ax, bz - az);
        if (len - w.at0 <= left) { left -= len - w.at0; w.dist += len - w.at0; w.seg++; w.at0 = 0; continue; }
        w.at0 += left; w.dist += left; left = 0;
      }
      const [ax, az] = w.path[Math.min(w.seg, w.path.length - 2)], [bx, bz] = w.path[Math.min(w.seg + 1, w.path.length - 1)];
      const want = Math.atan2(bx - ax, bz - az);
      w.yaw += Math.max(-TURN_RATE * dt, Math.min(TURN_RATE * dt, wrap(want - w.yaw)));
      if (w.seg >= w.path.length - 1) { w.phase = 'turn'; w.clock = 0; }
      return false;
    }
    if (w.phase === 'turn') {
      const d = wrap(w.end - w.yaw);
      w.yaw += Math.max(-TURN_RATE * dt, Math.min(TURN_RATE * dt, d));
      if (Math.abs(d) > 0.02) return false;
      w.yaw = w.end;
      if (w.kind === 'off') return true;
      w.phase = 'sit'; w.clock = 0;
    }
    if (w.phase === 'sit') return w.clock >= RISE_S;
    return false;
  }

  function land(w) {
    if (w.kind === 'off') { w.spot.who = w.who; w.spot.claimed = false; w.seat.leaving = null; }
    else { w.seat.who = w.who; w.seat.coming = null; }
  }

  /** Where a walker is (car frame): { x, z, yaw }. */
  function where(w) {
    if (w.phase === 'rise' || w.phase === 'sit') {
      const p = w.kind === 'off' ? w.path[0] : w.path.at(-1);
      return { x: p[0], z: p[1], yaw: w.yaw };
    }
    const i = Math.min(w.seg, w.path.length - 1);
    const [ax, az] = w.path[i];
    if (i >= w.path.length - 1) return { x: ax, z: az, yaw: w.yaw };
    const [bx, bz] = w.path[i + 1];
    const len = Math.hypot(bx - ax, bz - az) || 1, f = Math.min(1, (w.at0 || 0) / len);
    return { x: ax + (bx - ax) * f, z: az + (bz - az) * f, yaw: w.yaw };
  }

  function update(dt) {
    dt = Math.min(Math.max(dt, 0), 0.5);
    for (const t of trains) {
      const st = state[t.i];
      const standing = t.at && t.v === 0;
      if (!standing) {
        if (st.stop) { st.stop = null; st.bays = []; }
        st.gate = Math.max(0, st.gate - dt / GATE_S);
        t.busy = st.gate > 0;
        continue;
      }
      if (st.stop !== t.at && !t.driven) begin(t);
      const working = st.bays.some((b) => b.cur || b.moves.length);
      if (working || (st.stop && !(t.dwell <= 1) && !t.driven)) st.gate = Math.min(1, st.gate + dt / GATE_S);
      else st.gate = Math.max(0, st.gate - dt / GATE_S);
      if (st.gate >= 1) {
        for (const bay of st.bays) {
          if (!bay.cur && bay.moves.length) {
            bay.cur = startMove(t, st, bay);
            if (bay.cur) walkers.push(bay.cur);
          }
        }
      }
      t.busy = working || st.gate > 0;
    }
    for (let j = walkers.length - 1; j >= 0; j--) {
      const w = walkers[j];
      if (step(w, dt)) { land(w); w.bay.cur = null; walkers.splice(j, 1); }
    }
  }

  /** Bring every exchange to its end now (before the line is run ahead in one jump). */
  function settle() {
    for (const w of walkers) { land(w); w.bay.cur = null; }
    walkers.length = 0;
    for (const t of trains) {
      const st = state[t.i];
      for (const bay of st.bays) {
        while (bay.moves.length) {
          const w = startMove(t, st, bay);
          if (w) land(w);
        }
      }
      st.bays = []; st.gate = 0; t.busy = false;
      if (t.at) st.stop = t.at; // the stop it stands at now is done with
    }
  }

  // ---- figures ----
  const l4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const up = new THREE.Vector3(0, 1, 0);
  const seatedPool = [], standPool = [], walkPool = [], risePool = [];
  const near = (m, eye, reach) => !eye || Math.hypot(m.elements[12] - eye.e, -m.elements[14] - eye.n) <= reach;
  function put(pool, n, frame, x, y, z, yaw, i) {
    const item = pool[n] ?? (pool[n] = { m: new THREE.Matrix4(), i: 0, f: 0 });
    q.setFromAxisAngle(up, yaw);
    l4.compose(pos.set(x, y, z), q, one);
    item.m.multiplyMatrices(frame, l4);
    item.i = i;
    return item;
  }
  /** Seated riders (the seated origin, facing `face`). */
  function seated(eye, reach = Infinity) {
    let n = 0;
    for (const t of trains) {
      if (!near(frameOf(t, 1), eye, reach)) continue;
      for (const s of seats[t.i]) {
        if (s.who < 0) continue;
        put(seatedPool, n++, frameOf(t, s.c ?? doors[s.door].c), s.x, seatY, s.z, s.face > 0 ? 0 : Math.PI, s.who);
      }
    }
    return seatedPool.slice(0, n);
  }
  /** Those rising from their seat or sitting down: at the seated origin, `f` the frame of it. */
  function rising(eye, reach = Infinity) {
    let n = 0;
    for (const w of walkers) {
      if (w.phase !== 'rise' && w.phase !== 'sit') continue;
      const f = frameOf(w.t, w.c);
      if (!near(f, eye, reach)) continue;
      const s = w.seat, b = Math.min(1, w.clock / RISE_S);
      const item = put(risePool, n++, f, s.x, seatY, s.z, s.face > 0 ? 0 : Math.PI, w.who);
      item.f = Math.min(riseFrames - 1, Math.floor((w.phase === 'rise' ? b : 1 - b) * riseFrames));
    }
    return risePool.slice(0, n);
  }
  /** Those standing: waiting at the platform spots, and walkers turning on the spot. */
  function standing(eye, reach = Infinity) {
    let n = 0;
    for (let k = 0; k < stops.length; k++) {
      const byDoor = spots[k];
      if (!byDoor) continue;
      if (!near(stopFrameOf(k, 1), eye, reach)) continue;
      for (let d = 0; d < doors.length; d++) for (const p of byDoor[d] ?? []) {
        if (p.who < 0) continue;
        put(standPool, n++, stopFrameOf(k, doors[d].c), p.x, floor, p.z, -Math.PI / 2, p.who);
      }
    }
    for (const w of walkers) {
      if (w.phase !== 'turn') continue;
      const f = frameOf(w.t, w.c);
      if (!near(f, eye, reach)) continue;
      const p = where(w);
      put(standPool, n++, f, p.x, floor, p.z, p.yaw, w.who);
    }
    return standPool.slice(0, n);
  }
  /** Those stepping: [{ m, i, f }], f the walk's frame from the distance walked. */
  function walking(eye, reach = Infinity) {
    let n = 0;
    for (const w of walkers) {
      if (w.phase !== 'walk') continue;
      const f = frameOf(w.t, w.c);
      if (!near(f, eye, reach)) continue;
      const p = where(w);
      const item = put(walkPool, n++, f, p.x, floor, p.z, p.yaw, w.who);
      item.f = Math.floor((w.dist / STRIDE_M) * walkFrames) % walkFrames;
    }
    return walkPool.slice(0, n);
  }
  /** Everyone, for tests: [{ who, where: 'seat'|'spot'|'walk', train?, stop? }]. */
  function census() {
    const out = [];
    trains.forEach((t) => seats[t.i].forEach((s) => { if (s.who >= 0) out.push({ who: s.who, where: 'seat', train: t.i }); }));
    spots.forEach((byDoor, k) => byDoor?.forEach((list) => list?.forEach((p) => { if (p.who >= 0) out.push({ who: p.who, where: 'spot', stop: k }); })));
    for (const w of walkers) out.push({ who: w.who, where: 'walk', train: w.t.i, kind: w.kind, phase: w.phase, at: where(w), c: w.c });
    return out;
  }
  /** A walker's place in the world: { e, n, y }. */
  const v3 = new THREE.Vector3();
  function placeOf(w) {
    const p = where(w);
    v3.set(p.x, floor, p.z).applyMatrix4(frameOf(w.t, w.c));
    return { e: v3.x, n: -v3.z, y: v3.y };
  }
  return { update, settle, seated, rising, standing, walking, census, placeOf, walkers, state, gateOf: (t) => state[t.i].gate, where };
}
