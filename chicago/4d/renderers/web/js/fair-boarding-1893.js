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
 *   pathOut(seat, door): the way out, [[x, z], ...] from where the rider stands to just outside
 *            (default: straight across the car to the gate); blocks(o, s): is seat o in seat s's
 *            way out; floorAt(x, z): the floor under a point (a coach's floor, the platform's);
 *            toSpot(spot, door): the turns between just outside and a place to wait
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

/**
 * What the visitor can see now, for `watch`: `look(camera)` each frame; `seen({ e, n, y })` is
 * true for a person's place inside the view and nearer than `far` (m). Before any camera has been
 * given (the tests), nothing is in view.
 */
export function viewOf(far = 400) {
  const frustum = new THREE.Frustum(), m = new THREE.Matrix4(), ball = new THREE.Sphere(new THREE.Vector3(), 1.2);
  let eye = null;
  return {
    look(camera) {
      if (!camera?.projectionMatrix) return;
      camera.updateMatrixWorld?.();
      frustum.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      eye = camera.getWorldPosition?.(eye ?? new THREE.Vector3()) ?? camera.position;
    },
    seen(p) {
      if (!eye) return false;
      ball.center.set(p.e, p.y + 0.9, -p.n);
      return ball.center.distanceTo(eye) < far && frustum.intersectsSphere(ball);
    },
  };
}

export function createExchange({ trains, stops, doors, gate, seats, spots, frameOf, stopFrameOf, floor, seatY,
  keep = () => false, offShare = 0.35, onShare = 0.85, walkFrames = 8, riseFrames = 4,
  pathOut: pathOf = null, blocks = null, most = MOST, floorAt = null, toSpot = null,
  standsAt = () => true, visible = () => true, away = null, leaveShare = 0.6, fill = 0.35, comeEvery = 5, seatCap = 1 }) {
  const ground = floorAt ?? (() => floor);
  const stopIndex = new Map(stops.map((s, k) => [s, k]));
  // trains by their place in the list (a STUB line's train carries no index of its own)
  const order = new Map(trains.map((t, k) => [t, k]));
  const ix = (t) => order.get(t);
  const state = trains.map(() => ({ stop: null, gate: 0, bays: [], visits: 0 }));
  const walkers = [];

  // The path from a seat's standing point out through its gate (car frame), as [x, z] points.
  // (the caller's own, for cars whose way out is not straight across: see `pathOut`)
  function pathOut(s) {
    if (pathOf) return pathOf(s, doors[s.door]);
    const d = doors[s.door], p = standOf(s);
    return [[p.x, p.z], [Math.max(p.x, gate.inside), d.z], [gate.outside, d.z]];
  }
  // Is seat `s`'s way out past seat `o`? (default: o nearer the gate, across the car)
  const past = blocks ?? ((o, s) => o.x > s.x + 1e-3);

  /** Plan the moves at gate `d` of train `t` at stop `k`. */
  function plan(t, k, d, visit) {
    const here = spots[k]?.[d];
    if (!here || keep(t, d)) return null;
    const list = seats[ix(t)].filter((s) => s.door === d);
    const out = [];
    // Off: nearest the gate first; a rider who stays blocks those beyond.
    let free = here.filter((p) => p.who < 0).length;
    // those no one sits in the way of go first
    const sorted = list.filter((s) => s.who >= 0)
      .sort((a, b) => list.filter((o) => past(o, a)).length - list.filter((o) => past(o, b)).length);
    const leaving = new Set();
    for (const s of sorted) {
      if (out.length >= Math.min(most, free)) break;
      const nearer = list.filter((o) => past(o, s) && o.who >= 0 && !leaving.has(o));
      if (nearer.length) continue;
      if (seeded(ix(t) * 977 + visit, d, s.x * 1000 + s.z * 10) >= offShare) continue;
      leaving.add(s);
      out.push({ kind: 'off', seat: s });
    }
    // On: those waiting, the farthest seat each can reach once the leavers are out.
    const taken = new Set(list.filter((s) => s.who >= 0 && !leaving.has(s)));
    let on = 0;
    // a train as full as `seatCap` (all its seats) takes nobody more on
    const all = seats[ix(t)], full = all.filter((s) => s.who >= 0).length - out.length >= seatCap * all.length;
    for (const p of here) {
      if (full || p.who < 0 || on >= most) continue;
      if (seeded(k * 131 + visit, d, p.z * 100 + p.x * 10) >= onShare) continue;
      const open = list.filter((s) => !taken.has(s) && !list.some((o) => taken.has(o) && past(o, s)));
      if (!open.length) break;
      // the seat farthest in that they can still reach: the most seats it lies past
      const depth = (s) => list.filter((o) => past(o, s)).length;
      const seat = open.reduce((a, b) => (depth(b) > depth(a) ? b : a));
      taken.add(seat);
      out.push({ kind: 'on', spot: p, seat });
      on++;
    }
    return out;
  }

  function begin(t) {
    const st = state[ix(t)];
    const k = stopIndex.get(t.at);
    st.stop = t.at; st.k = k; st.visits++; st.bays = [];
    st.gate = st.gate || 0;
    if (k == null) return;
    for (let d = 0; d < doors.length; d++) {
      const moves = plan(t, k, d, st.visits + ix(t) * 31 + k * 7);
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
      const spot = freeSpots[Math.floor(seeded(ix(t), s.z * 10, st.visits) * freeSpots.length)] ?? freeSpots[0];
      if (!spot) return null;
      spot.claimed = true;
      const path = [...pathOut(s), ...(toSpot?.(spot, doors[bay.d]) ?? []), [spot.x, spot.z]];
      const w = { t, k, c: doors[bay.d].c, kind: 'off', who: s.who, seat: s, spot, path, phase: 'rise', clock: 0,
        dist: 0, seg: 0, at0: 0, yaw: s.face > 0 ? 0 : Math.PI, end: spot.yaw ?? -Math.PI / 2, bay };
      s.who = -1;
      s.leaving = w;
      return w;
    }
    const p = m.spot;
    const path = [[p.x, p.z], ...(toSpot?.(p, doors[bay.d]) ?? []).reverse(), ...pathOut(s).reverse()];
    const w = { t, c: doors[bay.d].c, kind: 'on', who: p.who, seat: s, spot: p, path, phase: 'walk', clock: 0,
      dist: 0, seg: 0, at0: 0, yaw: p.yaw ?? -Math.PI / 2, end: s.face > 0 ? 0 : Math.PI, bay };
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
    if (w.kind === 'off') {
      w.spot.who = w.who; w.spot.claimed = false; w.seat.leaving = null;
      // most who get off go on down into the place, if there is a way down and room at its foot
      if (away && seeded(w.who, w.k ?? 0, leaves++) < leaveShare) goDown(w.k, w.bay.d, w.spot);
    } else { w.seat.who = w.who; w.seat.coming = null; }
  }

  // ---- going down to the ground and coming up (`away`: the caller's way off each stop) ----
  // away(k) → { head, foot, ends: [{ e, n, y }] } in the world, or null: the head of the stair on
  // the platform, its foot, and the places a little beyond the foot where one who came down stands
  // until no one is looking (`watch`), and where one who comes up is first seen. Nobody appears or
  // goes while their place is in view.
  let seen = () => false, leaves = 0, comes = 0;
  const goers = [];
  const ways = stops.map((_, k) => away?.(k) ?? null);
  const lingering = ways.map((w) => (w ? w.ends.map(() => null) : null));
  const nextCome = stops.map((_, k) => (k * 1.7) % comeEvery);
  const counts = { released: 0, arrived: 0, at: stops.map(() => ({ released: 0, arrived: 0 })) };
  const v4 = new THREE.Vector3();
  function spotWorld(k, d, p) {
    v4.set(p.x, ground(p.x, p.z), p.z).applyMatrix4(stopFrameOf(k, doors[d].c));
    return { e: v4.x, n: -v4.z, y: v4.y };
  }
  // the platform's walk: from in front of the place, along the platform to the stair's head
  const inv = new THREE.Matrix4();
  // (`laneX`: the walk's line in the car's frame, behind those waiting; else the stair head's)
  // On a curve the line bends with the cars: it goes by each gate between the place and the
  // stair, in that gate's car's own frame.
  function laneOf(k, d, p) {
    const way = ways[k], head = way.head, y = ground(p.x, p.z);
    const at = (c, x, z) => { v4.set(x, y, z).applyMatrix4(stopFrameOf(k, c)); return { e: v4.x, n: -v4.z, y: v4.y }; };
    const local = (c) => v4.set(head.e, head.y, -head.n).applyMatrix4(inv.copy(stopFrameOf(k, c)).invert());
    const toHead = (q) => Math.hypot(q.e - head.e, q.n - head.n);
    const x = way.laneX ?? local(doors[d].c).x;
    const a = at(doors[d].c, x, p.z);
    // (only those between the place and the stair: a stair beside the middle of the train has
    // gates on both sides of it)
    const fromA = (q) => Math.hypot(q.e - a.e, q.n - a.n);
    const mids = doors.map((o) => ({ c: o.c, q: at(o.c, x, o.z) })).filter(({ q }) => toHead(q) < toHead(a) - 0.5 && fromA(q) < toHead(a))
      .sort((m, o) => toHead(o.q) - toHead(m.q));
    const last = mids.at(-1)?.c ?? doors[d].c;
    return [a, ...mids.map((m) => m.q), at(last, x, local(last).z)];
  }
  // A way whose walk would pass through any place where someone may wait (a sharp curve) is not
  // used: those who get off there wait on the platform as before.
  const segDist = (q, a, b) => {
    const de = b.e - a.e, dn = b.n - a.n, l2 = de * de + dn * dn || 1;
    const f = Math.max(0, Math.min(1, ((q.e - a.e) * de + (q.n - a.n) * dn) / l2));
    return Math.hypot(q.e - a.e - f * de, q.n - a.n - f * dn);
  };
  const dropped = [];
  ways.forEach((way, k) => {
    if (!way) return;
    const places = [];
    (spots[k] ?? []).forEach((list, d) => list?.forEach((p) => places.push({ d, p, w: spotWorld(k, d, p) })));
    const clear = () => places.every(({ d, p, w }) => {
      const path = [w, ...laneOf(k, d, p), way.head];
      return places.every((o) => o.p === p || path.every((a, i) => i === 0 || segDist(o.w, path[i - 1], a) >= 0.45));
    });
    // `laneX` may offer lines to try in turn: the first that clears everyone is the walk
    const lanes = Array.isArray(way.laneX) ? way.laneX : [way.laneX];
    if (!lanes.some((x) => { way.laneX = x; return clear(); })) { ways[k] = null; lingering[k] = null; dropped.push(k); }
  });
  const yawOf = (a, b) => Math.atan2(b.e - a.e, -(b.n - a.n));
  function spotYaw(k, d, p) {
    const f = stopFrameOf(k, doors[d].c), y = p.yaw ?? -Math.PI / 2;
    v4.set(Math.sin(y), 0, Math.cos(y)).transformDirection(f);
    return Math.atan2(v4.x, v4.z);
  }
  function goDown(k, d, spot) {
    const way = ways[k];
    if (!way) return;
    const j = lingering[k].findIndex((x) => x === null);
    if (j < 0) return;
    const from = spotWorld(k, d, spot);
    const path = [from, ...laneOf(k, d, spot), way.head, ...(way.via ?? []), way.foot, way.ends[j]];
    const g = { kind: 'leave', who: spot.who, k, end: j, path, seg: 0, at0: 0, dist: 0, phase: 'walk',
      yaw: spotYaw(k, d, spot), clock: 0 };
    lingering[k][j] = g;
    spot.who = -1;
    goers.push(g);
  }
  function comeUp(k) {
    const way = ways[k];
    const all = spots[k] ?? [];
    let total = 0, filled = 0;
    const free = [];
    all.forEach((list, d) => list?.forEach((p) => { total++; if (p.who >= 0 || p.claimed) filled++; else free.push([d, p]); }));
    if (!free.length || filled >= fill * total) return;
    const j = lingering[k].findIndex((x) => x === null);
    if (j < 0 || seen(way.ends[j])) return;
    const [d, p] = free[Math.floor(seeded(k, comes, 31) * free.length)];
    p.claimed = true;
    const who = Math.floor(seeded(comes++, k, 77) * 997);
    const path = [way.ends[j], way.foot, ...(way.via ?? []).slice().reverse(), way.head, ...laneOf(k, d, p).reverse(), spotWorld(k, d, p)];
    const g = { kind: 'come', who, k, d, spot: p, path, seg: 0, at0: 0, dist: 0, phase: 'walk',
      yaw: yawOf(way.ends[j], way.foot), turnTo: spotYaw(k, d, p), clock: 0 };
    goers.push(g);
    counts.arrived++; counts.at[k].arrived++;
  }
  function stepGoer(g, dt) {
    if (g.phase === 'linger') {
      if (!seen(ways[g.k].ends[g.end])) { lingering[g.k][g.end] = null; counts.released++; counts.at[g.k].released++; return true; }
      return false;
    }
    if (g.phase === 'turn') {
      const d = wrap(g.turnTo - g.yaw);
      g.yaw += Math.max(-TURN_RATE * dt, Math.min(TURN_RATE * dt, d));
      if (Math.abs(d) > 0.02) return false;
      g.spot.who = g.who; g.spot.claimed = false;
      return true;
    }
    let left = WALK_M_S * dt;
    while (left > 0 && g.seg < g.path.length - 1) {
      const a = g.path[g.seg], b = g.path[g.seg + 1];
      const len = Math.hypot(b.e - a.e, b.n - a.n, b.y - a.y);
      if (len - g.at0 <= left) { left -= len - g.at0; g.dist += len - g.at0; g.seg++; g.at0 = 0; continue; }
      g.at0 += left; g.dist += left; left = 0;
    }
    const i = Math.min(g.seg, g.path.length - 2);
    const want = yawOf(g.path[i], g.path[i + 1]);
    g.yaw += Math.max(-TURN_RATE * dt, Math.min(TURN_RATE * dt, wrap(want - g.yaw)));
    if (g.seg >= g.path.length - 1) {
      if (g.kind === 'leave') g.phase = 'linger';
      else g.phase = 'turn';
    }
    return false;
  }
  function goerAt(g) {
    const i = Math.min(g.seg, g.path.length - 1), a = g.path[i];
    if (i >= g.path.length - 1) return { e: a.e, n: a.n, y: a.y };
    const b = g.path[i + 1], len = Math.hypot(b.e - a.e, b.n - a.n, b.y - a.y) || 1, f = Math.min(1, g.at0 / len);
    return { e: a.e + (b.e - a.e) * f, n: a.n + (b.n - a.n) * f, y: a.y + (b.y - a.y) * f };
  }
  function updateGoers(dt) {
    if (!away) return;
    for (let j = goers.length - 1; j >= 0; j--) if (stepGoer(goers[j], dt)) goers.splice(j, 1);
    for (let k = 0; k < stops.length; k++) {
      if (!ways[k]) continue;
      nextCome[k] -= dt;
      if (nextCome[k] > 0) continue;
      nextCome[k] = comeEvery * (0.6 + 0.8 * seeded(k, comes, 5));
      comeUp(k);
    }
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
      const st = state[ix(t)];
      const standing = t.at && t.v === 0;
      if (!standing) {
        if (st.stop) { st.stop = null; st.bays = []; }
        st.gate = Math.max(0, st.gate - dt / GATE_S);
        t.busy = st.gate > 0;
        continue;
      }
      if (st.stop !== t.at && !t.driven && standsAt(t)) begin(t);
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
    updateGoers(dt);
  }

  /** Bring every exchange to its end now (before the line is run ahead in one jump). */
  function settle() {
    for (const w of walkers) { land(w); w.bay.cur = null; }
    walkers.length = 0;
    for (const t of trains) {
      const st = state[ix(t)];
      for (const bay of st.bays) {
        while (bay.moves.length) {
          const w = startMove(t, st, bay);
          if (w) land(w);
        }
      }
      st.bays = []; st.gate = 0; t.busy = false;
      if (t.at) st.stop = t.at; // the stop it stands at now is done with
    }
    // those on their way down come to the stair's foot, those on their way up to their place
    for (let j = goers.length - 1; j >= 0; j--) {
      const g = goers[j];
      if (g.kind === 'leave') { g.seg = g.path.length - 1; g.at0 = 0; g.phase = 'linger'; continue; }
      g.spot.who = g.who; g.spot.claimed = false;
      goers.splice(j, 1);
    }
  }

  // ---- figures ----
  const l4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const up = new THREE.Vector3(0, 1, 0), I4 = new THREE.Matrix4();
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
      if (!visible(t) || !near(frameOf(t, 0), eye, reach)) continue;
      for (const s of seats[ix(t)]) {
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
      if (!visible(w.t)) continue;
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
      if (!near(stopFrameOf(k, 0), eye, reach)) continue;
      for (let d = 0; d < doors.length; d++) for (const p of byDoor[d] ?? []) {
        if (p.who < 0) continue;
        put(standPool, n++, stopFrameOf(k, doors[d].c), p.x, ground(p.x, p.z), p.z, p.yaw ?? -Math.PI / 2, p.who);
      }
    }
    for (const g of goers) {
      if (g.phase !== 'linger' && g.phase !== 'turn') continue;
      const p = goerAt(g);
      if (eye && Math.hypot(p.e - eye.e, p.n - eye.n) > reach) continue;
      put(standPool, n++, I4, p.e, p.y, -p.n, g.yaw, g.who);
    }
    for (const w of walkers) {
      if (w.phase !== 'turn') continue;
      if (!visible(w.t)) continue;
      const f = frameOf(w.t, w.c);
      if (!near(f, eye, reach)) continue;
      const p = where(w);
      put(standPool, n++, f, p.x, ground(p.x, p.z), p.z, p.yaw, w.who);
    }
    return standPool.slice(0, n);
  }
  /** Those stepping: [{ m, i, f }], f the walk's frame from the distance walked. */
  function walking(eye, reach = Infinity) {
    let n = 0;
    for (const w of walkers) {
      if (w.phase !== 'walk') continue;
      if (!visible(w.t)) continue;
      const f = frameOf(w.t, w.c);
      if (!near(f, eye, reach)) continue;
      const p = where(w);
      const item = put(walkPool, n++, f, p.x, ground(p.x, p.z), p.z, p.yaw, w.who);
      item.f = Math.floor((w.dist / STRIDE_M) * walkFrames) % walkFrames;
    }
    for (const g of goers) {
      if (g.phase !== 'walk') continue;
      const p = goerAt(g);
      if (eye && Math.hypot(p.e - eye.e, p.n - eye.n) > reach) continue;
      const item = put(walkPool, n++, I4, p.e, p.y, -p.n, g.yaw, g.who);
      item.f = Math.floor((g.dist / STRIDE_M) * walkFrames) % walkFrames;
    }
    return walkPool.slice(0, n);
  }
  /** Everyone, for tests: [{ who, where: 'seat'|'spot'|'walk', train?, stop? }]. */
  function census() {
    const out = [];
    trains.forEach((t) => seats[ix(t)].forEach((s) => { if (s.who >= 0) out.push({ who: s.who, where: 'seat', train: ix(t) }); }));
    spots.forEach((byDoor, k) => byDoor?.forEach((list) => list?.forEach((p) => { if (p.who >= 0) out.push({ who: p.who, where: 'spot', stop: k }); })));
    for (const w of walkers) out.push({ who: w.who, where: 'walk', train: ix(w.t), kind: w.kind, phase: w.phase, at: where(w), c: w.c });
    for (const g of goers) out.push({ who: g.who, where: 'away', stop: g.k, kind: g.kind, phase: g.phase });
    return out;
  }
  /** A walker's place in the world: { e, n, y }. */
  const v3 = new THREE.Vector3();
  function placeOf(w) {
    const p = where(w);
    v3.set(p.x, ground(p.x, p.z), p.z).applyMatrix4(frameOf(w.t, w.c));
    return { e: v3.x, n: -v3.z, y: v3.y };
  }
  return { update, settle, seated, rising, standing, walking, census, placeOf, spotsAt: (k, d) => spots[k]?.[d] ?? [], walkers, state, gateOf: (t) => state[ix(t)].gate, where,
    goers, goerAt, ways, dropped, counts, spotWorld: (k, d, p) => ({ ...spotWorld(k, d, p) }),
    /** `fn({ e, n, y })`: is that place in view now (nobody comes or goes where it is) */
    watch(fn) { seen = fn ?? (() => false); } };
}
