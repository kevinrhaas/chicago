// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * moving-sidewalk-1893.js — T-4414: the Moving Sidewalk on the Great Landing Pier runs.
 *
 * Kevin, 2026-12-18: nothing at the fair moved. The pier's loop (landing-pier-1893.js
 * `movingSidewalk`) now carries its two platforms round: the slow outer one at three miles an
 * hour, the inner one with its linked benches at six (the site note's own figures). Riders sit
 * on the benches (fair-figures-1893.js). It had no controls, so it is ride only (the owner's
 * rule, 2026-12-18: "Or just ride if there is a captain also").
 *
 * T-4407: the visitor boards it as the fair president describes: "Persons desiring to use the
 * sidewalk stepped first upon an outer platform, which moved at half speed, and from this to the
 * inner platform, which moved at full speed" (Higinbotham's Report, p. 93). They step through an
 * opening in the queue rail onto the slow strip, standing; step across to a passing bench, by the
 * Interact row or on their feet; sit, or walk between the two; and step off from the slow strip at
 * an opening. One boarding is one fare, whatever is crossed on the way (main.js, the Pack). It
 * "was not operated until July" (p. 313), so before fair-calendar-1893.js `moving_sidewalk_runs`
 * it stands still, empty and silent, and nobody may board (`running: false`).
 *
 * The benches and the joints of both platforms are instanced in the pier's own frame and moved
 * each update; nothing in the static loop moves. Who rides, where the visitor steps on and the
 * moment the platforms began running are reconstructions (liberty L-1893-rail-runs-4414).
 */
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';

export const FAST_M_S = 6 * 0.44704, SLOW_M_S = 3 * 0.44704, BENCH_PITCH = 1.538;
/** The three places across a bench (lateral, the loop's `turn` frame) and how many are taken. */
const SEATS = [-1.22, -0.71, -0.2], VISITOR_SEAT = 2, TAKEN = 0.14;
const STEP_OFF = 2.7, FLOOR = 0.15, SEAT_TOP = 0.6;
/** Where a passenger stands on the slow strip (lateral), and how near an opening they step off (m). */
const SLOW_AT = 0.99, AT_OPENING = 1.2;
/** Taking up the strip's pace once both feet are on it, and the crossing between strips (s). */
const PACE_S = 0.7, CROSSING_S = 1.6;
/** On foot across the iron joint between the strips (lateral 0.24): past it by this much changes strip. */
const JOINT = 0.24, OVER = 0.1;
/** A hand post on the slow strip every so many joints (plate 83 shows them at intervals of a few benches). */
const POST_EVERY = 4;
const CLOSED = 'Not running yet: it carried nobody until July';
const deg = (de, dn) => ((Math.atan2(de, dn) * 180 / Math.PI) + 360) % 360;

function seeded(a, b = 0) {
  let h = (Math.imul(a + 1, 73856093) ^ Math.imul(b + 7, 19349663)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * The closed loop `q` (pier-local [x, z] points, in the way it runs) as a path: `at(u)` →
 * { x, z, tx, tz (unit way of travel), ox, oz (unit outward: the loop's `turn`) }.
 */
export function loopPath(q) {
  const seg = [], n = q.length;
  let length = 0;
  for (let i = 0; i < n; i++) {
    const a = q[i], b = q[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 1e-6) continue;
    seg.push({ a, s: length, l, tx: (b[0] - a[0]) / l, tz: (b[1] - a[1]) / l });
    length += l;
  }
  function at(u) {
    u = ((u % length) + length) % length;
    let lo = 0, hi = seg.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (seg[m].s <= u) lo = m; else hi = m - 1; }
    const g = seg[lo], d = u - g.s;
    // the loop's `turn` for a segment heading (tx, tz) is (sin yaw, -cos yaw) = (tz, -tx)
    return { x: g.a[0] + g.tx * d, z: g.a[1] + g.tz * d, tx: g.tx, tz: g.tz, ox: g.tz, oz: -g.tx };
  }
  return { length, at };
}

/**
 * `loop`: { q, openings } from movingSidewalk (`openings`: how far round each gap in the queue rail
 * is); `frame`: { e0, n0, axis, level } (the pier's); `bench(s, light)`, `slat(s)`, `post(s)`: the
 * moving pieces drawn in their own frame; `material`; `running`: false on a day before it ran.
 * Returns { meshes, service, riders(eye, reach), crews(), update(dt) }.
 */
export function movingSidewalkRun({ loop, frame, bench, slat, post = null, material, light = false, running = true }) {
  const { e0, n0, axis, level } = frame;
  const path = loopPath(loop.q);
  const L = path.length;
  const benches = Math.floor(L / BENCH_PITCH), pitch = L / benches;
  const slats = benches, slatPitch = L / slats;
  const pier = new THREE.Matrix4().compose(new THREE.Vector3(e0, level, -n0),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), axis), new THREE.Vector3(1, 1, 1));
  const cos = Math.cos(axis), sin = Math.sin(axis);
  const en = (x, z) => [e0 + cos * x + sin * z, n0 + sin * x - cos * z];
  const bearing = (tx, tz) => deg(cos * tx + sin * tz, sin * tx - cos * tz);

  function instanced(draw, count, name) {
    const s = sculpture();
    draw(s);
    const mesh = new THREE.InstancedMesh(s.geometry(), material, count);
    mesh.name = name;
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(pier);
    mesh.matrixWorldNeedsUpdate = true;
    mesh.frustumCulled = false;
    mesh.castShadow = !light;
    mesh.receiveShadow = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    return mesh;
  }
  // The pieces are drawn with x along the run and z = -outward, so the frame stays right-handed.
  const flip = (s) => ({ quad: (...a) => s.quad(...a.slice(0, 4).map(([x, y, z]) => [x, y, -z]), a[4]) });
  const seats = instanced((s) => bench(flip(s), light), benches, 'context:fair:lake:moving-sidewalk-benches');
  const joints = instanced((s) => slat(flip(s)), slats, 'context:fair:lake:moving-sidewalk-platform');
  const posts = post && instanced((s) => post(flip(s)), Math.floor(slats / POST_EVERY), 'context:fair:lake:moving-sidewalk-posts');

  let fast = 0, slow = 0;
  const m4 = new THREE.Matrix4();
  function local(m, p, along = 0) {
    // basis: x = way of travel, y = up, z = -outward; origin on the loop line, `along` ahead
    m.set(p.tx, 0, -p.ox, p.x + p.tx * along,
      0, 1, 0, 0,
      p.tz, 0, -p.oz, p.z + p.tz * along,
      0, 0, 0, 1);
    return m;
  }
  const benchU = (k) => fast + k * pitch;
  function place() {
    for (let k = 0; k < benches; k++) seats.setMatrixAt(k, local(m4, path.at(benchU(k))));
    for (let k = 0; k < slats; k++) joints.setMatrixAt(k, local(m4, path.at(slow + k * slatPitch)));
    seats.instanceMatrix.needsUpdate = joints.instanceMatrix.needsUpdate = true;
    if (!posts) return;
    for (let k = 0; k < posts.count; k++) posts.setMatrixAt(k, local(m4, path.at(slow + (k * POST_EVERY + 0.5) * slatPitch)));
    posts.instanceMatrix.needsUpdate = true;
  }
  place();

  // ---- the ride (fair-transit-1933.js): on at an opening in the rail, off at an opening ----
  const word = 'moving sidewalk', name = 'Moving Sidewalk';
  const along = (u) => ((u % L) + L) % L;
  /** The signed way from `b` on to `a` round the loop, the shorter way. */
  const gapOf = (a, b) => { const d = along(a - b); return d > L / 2 ? d - L : d; };
  const stopAt = (u, id, label) => {
    const p = path.at(u), [e, n] = en(p.x + p.ox * STEP_OFF, p.z + p.oz * STEP_OFF);
    return { id, u: along(u), e, n, y: level, raised: true, name: label, yaw_deg: bearing(-p.ox, -p.oz) };
  };
  const openings = (loop.openings ?? []).map((u, i) => stopAt(u, 'moving-sidewalk:opening:' + i, 'opening in the rail'));
  // two of them are the stops to go to: by the shore on the outbound run, and before it rounds the lake end
  const outbound = openings.filter((o) => path.at(o.u).tx > 0.99).sort((a, b) => path.at(a.u).x - path.at(b.u).x);
  const stops = [{ ...outbound[0], id: 'moving-sidewalk:shore', name: 'Moving Sidewalk · shore end' },
    { ...outbound.at(-1), id: 'moving-sidewalk:lake', name: 'Moving Sidewalk · lake end' }];
  /** The opening nearest the visitor, of those nearer this stop's end of the pier than the other's. */
  const at = new Map(stops.map((s) => [s.id, s]));
  function boardAt(stop, e, n) {
    const other = stops.find((s) => s.id !== stop.id);
    let best = null, away = Infinity;
    for (const o of openings) {
      if (Math.hypot(o.e - stop.e, o.n - stop.n) > Math.hypot(o.e - other.e, o.n - other.n)) continue;
      const d = Math.hypot(o.e - e, o.n - n);
      if (d < away) { away = d; best = o; }
    }
    if (!best) return stop;
    if (at.get(stop.id).u !== best.u) { at.set(stop.id, { ...stop, u: best.u, e: best.e, n: best.n, yaw_deg: best.yaw_deg }); records(); }
    return { e: best.e, n: best.n, from: { e: best.e, n: best.n } };
  }
  const carId = (stop) => stop.id + ':platform';

  /** The visitor aboard: { id, strip: 'slow' | 'fast', u (slow), bench (fast), still, pace, crossing, leaving }. */
  let visitor = null;
  const benchFree = (k) => seeded(k, VISITOR_SEAT) >= TAKEN;
  const benchAt = (k) => along(benchU(k) + 0.27);
  /** The free bench now nearest beside `u` (the visitor sits at the end of it by the slow strip). */
  function benchBeside(u) {
    let best = 0, away = Infinity;
    for (let k = 0; k < benches; k++) {
      const d = Math.abs(gapOf(benchAt(k), u));
      if (d < away && benchFree(k)) { away = d; best = k; }
    }
    return best;
  }
  function record(id, { strip, u, stop = null }) {
    const p = path.at(u), h = bearing(p.tx, p.tz), y = level + FLOOR, fastOne = strip === 'fast';
    const off = (d, f = 0) => en(p.x + p.tx * f + p.ox * d, p.z + p.tz * f + p.oz * d);
    const [e, n] = off(fastOne ? SEATS[VISITOR_SEAT] : SLOW_AT), [be, bn] = off(fastOne ? SEATS[1] : SLOW_AT);
    const mid = off(0, fastOne ? -0.27 : 0), aside = off(STEP_OFF);
    let next = openings[0];
    for (const o of openings) if (along(o.u - u) < along(next.u - u)) next = o;
    return { id, name, word, speed: 0, still: true, stop, nextStop: next ?? null, halfWidth: 0.72, seated: fastOne,
      e, n, y, heading: h, travel: h, aside: { e: aside[0], n: aside[1], y: level },
      body: { e: be, n: bn, y, length: 2.4 }, height: 1.2,
      floor: { plan: fastOne ? 'sidewalk' : 'sidewalk-slow', e: mid[0], n: mid[1], y, heading: h } };
  }
  /** The opening the visitor stands opposite, once they have asked to get off and have both feet on the slow strip. */
  function opposite(v) {
    if (!v.leaving || v.strip !== 'slow' || v.crossing > 0) return null;
    return openings.find((o) => Math.abs(gapOf(o.u, v.u)) < AT_OPENING) ?? null;
  }
  const uOf = (v) => (v.strip === 'fast' ? benchAt(v.bench) : v.u);
  let current = [];
  function records() {
    current = stops.map((s) => (visitor?.id === carId(s) ? record(visitor.id, { strip: visitor.strip, u: uOf(visitor),
      stop: visitor.still ? at.get(s.id) : opposite(visitor) }) : record(carId(s), { strip: 'slow', u: at.get(s.id).u, stop: s })));
  }
  records();
  /** Onto the other strip, beside where they stand; `u` where that is round the loop. */
  function change(u = uOf(visitor), seconds = CROSSING_S) {
    if (visitor.strip === 'slow') { visitor.strip = 'fast'; visitor.bench = benchBeside(u); }
    else { visitor.strip = 'slow'; visitor.u = along(u); visitor.pace = 1; }
    visitor.crossing = seconds;
    records();
    return true;
  }
  const mine = (id) => !!visitor && visitor.id === id && !visitor.still;
  function update(dt) {
    if (!running || !(dt > 0)) return;
    fast = (fast + FAST_M_S * dt) % L;
    slow = (slow + SLOW_M_S * dt) % L;
    if (visitor) {
      visitor.crossing = Math.max(0, visitor.crossing - dt);
      if (visitor.strip === 'slow' && !visitor.still) {
        const pace = Math.min(1, visitor.pace + dt / PACE_S);
        visitor.u = along(visitor.u + SLOW_M_S * dt * (visitor.pace + pace) / 2);
        visitor.pace = pace;
      }
    }
    place();
    records();
  }
  const service = {
    stops,
    openings,
    /** Why nobody may board, or null while it runs. */
    closed: () => (running ? null : CLOSED),
    boardAt,
    routes: [{ name, word, pts: Array.from({ length: 97 }, (_, i) => { const p = path.at(i * L / 96); return en(p.x, p.z); }) }],
    cars: () => current,
    update,
    waitFor() { return running; },
    /** While they step on or off through the opening, the boards under them are held to it. */
    hold(id, on) {
      if (visitor?.id !== id) return;
      if (visitor.still && !on) visitor.pace = 0;
      visitor.still = !!on;
      records();
    },
    riding(id, on) {
      const stop = stops.find((s) => carId(s) === id);
      visitor = on && stop ? { id, strip: 'slow', u: at.get(stop.id).u, bench: -1, still: true, pace: 0, crossing: 0, leaving: false } : null;
      records();
    },
    /** The step between the two strips, as an Interact row: its words now, or null. */
    across(id) {
      if (!mine(id) || visitor.crossing > 0) return null;
      return visitor.strip === 'slow' ? { label: 'Step across to a bench', said: 'On the fast platform, six miles an hour' }
        : { label: 'Step back to the slow platform', said: 'On the slow platform, three miles an hour' };
    },
    cross: (id) => mine(id) && change(),
    /**
     * On foot (ride-walk.js), `at` metres right and ahead of the floor's middle: over the joint between
     * the strips, or far enough along the slow one that its floor comes along. True when either moved it.
     */
    walkOver(id, at) {
      if (!mine(id) || !at || visitor.crossing > 0) return false;
      // r is to the right of the way it runs, which is inward: a strip's lateral place is -r
      if (visitor.strip === 'slow' ? !visitor.leaving && at.r > OVER - JOINT : at.r < -OVER - JOINT) return change(uOf(visitor) + at.f - (visitor.strip === 'fast' ? 0.27 : 0), 0.4);
      if (visitor.strip === 'slow' && Math.abs(at.f) > 1.5) { visitor.u = along(visitor.u + at.f); records(); return true; }
      return false;
    },
    /** Asked to get off (or not, after all): from a bench they cross to the slow strip first. True if they did. */
    toAlight(id, on) {
      if (!mine(id)) return false;
      visitor.leaving = !!on;
      return on && visitor.strip === 'fast' ? change() : false;
    },
  };

  // ---- riders: a seeded few on each bench; the visitor takes only a place nobody has ----
  const pool = [], seat4 = new THREE.Matrix4(), turn = new THREE.Matrix4().makeRotationY(Math.PI / 2);
  function riders(eye, reach = Infinity) {
    let n = 0;
    if (!running) return [];
    for (let k = 0; k < benches; k++) {
      const p = path.at(benchU(k));
      if (eye) {
        const [e, nn] = en(p.x, p.z);
        if (Math.hypot(e - eye.e, nn - eye.n) > reach) continue;
      }
      for (let j = 0; j < SEATS.length; j++) {
        const r = seeded(k, j);
        if (r >= TAKEN) continue;
        const item = pool[n] ?? (pool[n] = { m: new THREE.Matrix4(), i: 0 });
        // the figure's back to the bench's back, facing the way it runs (+x), on the seat top
        seat4.copy(turn).setPosition(0.05, SEAT_TOP, -SEATS[j]);
        item.m.multiplyMatrices(pier, local(m4, p)).multiply(seat4);
        item.i = Math.floor(seeded(j, k) * 4096);
        n++;
      }
    }
    return pool.slice(0, n);
  }
  return { meshes: posts ? [seats, joints, posts] : [seats, joints], running, service, riders, crews: () => [], update, path, stops };
}
