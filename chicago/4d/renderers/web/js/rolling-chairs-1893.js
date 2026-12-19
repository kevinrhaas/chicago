// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * rolling-chairs-1893.js — T-4415: the fair's rolling chairs, pushed round the Court of Honor.
 *
 * The Columbian Roller Chair Company let 2,200 "light-running, comfortable wicker rolling
 * chairs, each pushed by an uniformed attendant who was trained to be an efficient and courteous
 * guide" (the Report, printed pp. 93, 312-313: up to 1,400 attendants, chiefly college students,
 * in a light-blue uniform and cap; 22 stations). Flinn's Official Guide (p. 21): stations "inside
 * all the main gates; at the entrances of the great buildings and at various points throughout
 * the grounds"; 75 cents an hour with a guide to push, 40 cents without, the chairs "easily
 * pushed and may be handled by a companion without great difficulty".
 *
 * Here: chairs go round the Court of Honor on the route rolling-chairs-1893-route.js lays on the
 * paving (the Peristyle's north end, the Basin's north terrace, the Administration Building's
 * east front, Machinery Hall, the south terrace, the Peristyle's south end), out on one side of
 * the walk and back on the other, each with its attendant walking behind at the push bar and,
 * most of them, a visitor in the seat. They call at six stations. Hire one at a station and ride
 * with the attendant, or take the push bar yourself (the Guide's "handled by a companion"): the
 * movement keys push it on, and the attendant walks beside you until you hand it back.
 *
 * The visitor's ride and the push are fair-transit-1933.js's layer (kind 'fair', year '1893'),
 * the running fair-line-1893.js's `loopLine`. Seated riders are fair-figures-1893.js's; the
 * attendants are the 1904 suit body dressed in human-wear.js's `chair_1893`, baked here into
 * twelve steps of its own walk with its hands on the bar (and a thirteenth standing), so a
 * walking attendant is one instanced draw per step.
 *
 * Reconstructed (liberty L-1893-rolling-chairs): the chair's form, size and colours, the route,
 * the stations' places, how many chairs are out and who rides.
 */
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';
import { loopLine, handOver } from './fair-line-1893.js';
import { ROUTE, STATIONS } from './rolling-chairs-1893-route.js';

/** Pushing pace, the side of the walk a chair keeps, a station call. */
export const CRUISE_M_S = 1.15, SIDE_M = 1.1, DWELL_S = 8;
/** Chair geometry: the rear axle at the origin, +z the way it faces. */
export const WHEEL_R = 0.33, CASTER_R = 0.11, AXLE_X = 0.37, CASTER_X = 0.17, CASTER_Z = 0.72, BAR_Z = -0.42, BAR_Y = 1.0;
/** The attendant's soles behind the rear axle, and the whole chair's length on the line. */
export const PUSHER_Z = -0.86, LENGTH_M = 2.0;
/** The visitor's seat (the seat's back edge on the seat top), and how many chairs carry someone. */
export const SEAT = Object.freeze([0, 0.52, -0.04]), TAKEN = 0.8;
/** Pushing, how far the eye looks down (degrees) on taking the bar: the chair and its rider in view. */
export const PUSH_LOOK_DEG = -24;
/** One walk cycle covers this much ground (m), drawn in STEPS baked poses. */
export const STRIDE_M = 1.36, STEPS = 12;
export const ATTENDANT = Object.freeze({ dress: 'glessner_john_j_1904', wear: 'chair_1893' });

const deg = (de, dn) => ((Math.atan2(de, dn) * 180 / Math.PI) + 360) % 360;
function seeded(a, b = 0) {
  let h = (Math.imul(a + 1, 73856093) ^ Math.imul(b + 7, 19349663)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** The route (E/N polyline) as a path: `at(s)` → { e, n, fe, fn } with the way smoothed over ±1 m. */
export function routePath(points = ROUTE) {
  const cum = [0];
  for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const length = cum.at(-1);
  function point(s) {
    s = Math.max(0, Math.min(length, s));
    let lo = 0, hi = cum.length - 1;
    while (lo < hi - 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
    const t = (s - cum[lo]) / Math.max(1e-9, cum[hi] - cum[lo]);
    return [points[lo][0] + (points[hi][0] - points[lo][0]) * t, points[lo][1] + (points[hi][1] - points[lo][1]) * t];
  }
  function at(s) {
    const [e, n] = point(s), a = point(s - 1), b = point(s + 1);
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return { e, n, fe: (b[0] - a[0]) / l, fn: (b[1] - a[1]) / l };
  }
  return { length, at };
}

/**
 * The round: out along the route on its right (u from 0 to L), round the far end in a half
 * circle, back along it on the other side, round the near end. `at(u)` → { e, n, fe, fn } (the
 * way it goes). Its `length` is 2 L + 2 π SIDE_M.
 */
export function chairRound(path = routePath(), side = SIDE_M) {
  const L = path.length, turn = Math.PI * side, C = 2 * L + 2 * turn;
  function at(u) {
    u = ((u % C) + C) % C;
    if (u < L) { const p = path.at(u); return { e: p.e + p.fn * side, n: p.n - p.fe * side, fe: p.fe, fn: p.fn }; }
    if (u < L + turn) return bend(path.at(L), (u - L) / turn, 1);
    if (u < 2 * L + turn) { const p = path.at(2 * L + turn - u); return { e: p.e - p.fn * side, n: p.n + p.fe * side, fe: -p.fe, fn: -p.fn }; }
    return bend(path.at(0), (u - 2 * L - turn) / turn, -1);
  }
  // round an end: from its right side, over its far point, to its left (way: `w` +1 at the far end)
  function bend(p, t, w) {
    const fe = p.fe * w, fn = p.fn * w, re = fn, rn = -fe, a = Math.PI * t;
    const ce = Math.cos(a), sn = Math.sin(a);
    return { e: p.e + (re * ce + fe * sn) * side, n: p.n + (rn * ce + fn * sn) * side,
      fe: -re * sn + fe * ce, fn: -rn * sn + fn * ce };
  }
  return { length: C, L, turn, at };
}

/** The stops: each station's place on the way out and on the way back (the two ends once). */
export function chairStops(round, ground = () => 0) {
  const stops = [];
  for (const [k, st] of STATIONS.entries()) {
    const ways = k === 0 ? [['out', st.s]] : k === STATIONS.length - 1 ? [['back', round.L + round.turn]]
      : [['out', st.s], ['back', 2 * round.L + round.turn - st.s]];
    const next = (way) => STATIONS[way === 'out' ? Math.min(k + 1, STATIONS.length - 1) : Math.max(k - 1, 0)].name;
    for (const [way, u] of ways) {
      // the visitor waits at the chair's side (its right), beside the seat
      const p = round.at(u - 0.55), re = p.fn, rn = -p.fe;
      const e = p.e + re * 1.0, n = p.n + rn * 1.0;
      stops.push({ id: `rolling-chairs:${st.id}:${way}`, u, name: `Rolling chair · ${st.name}${k > 0 && k < STATIONS.length - 1 ? ' · toward ' + next(way).split(',')[0] : ''}`,
        e, n, y: ground(e, n), yaw_deg: deg(-re, -rn), dwell: DWELL_S, station: st.id });
    }
  }
  return stops;
}

/** The chair (rear axle at the origin, +z forward): wicker seat, back, arms and apron on an iron frame. */
export function chairGeometry(light = false) {
  const s = sculpture();
  const wicker = 0xc9a66b, wickerDark = 0xa57f47, plush = 0x7b2a31, iron = 0x2f2c29, grip = 0x5a3b22;
  const R = light ? 0.012 : 0.009;
  // seat, cushion and the woven apron under it
  s.box([0, 0.47, 0.2], [0.58, 0.05, 0.5], wicker);
  s.box([0, 0.515, 0.21], [0.5, 0.045, 0.45], plush);
  s.box([0, 0.33, 0.2], [0.54, 0.24, 0.46], wickerDark);
  // the rounded back: rods on an arc, banded, rolled at the top, cushioned inside
  const arc = (a, y) => [0.3 * Math.sin(a), y, -0.02 - 0.12 * Math.cos(a) - (y - 0.5) * 0.12];
  const rods = light ? 9 : 19, span = 1.25;
  for (let k = 0; k < rods; k++) {
    const a = -span + 2 * span * k / (rods - 1);
    s.rod(arc(a, 0.49), arc(a, 1.08), R, R, k % 2 ? wicker : wickerDark, 4, false);
  }
  for (const [y, r] of [[0.6, R * 1.6], [0.8, R * 1.6], [0.96, R * 1.6], [1.08, 0.022]]) {
    const segs = light ? 6 : 12;
    for (let k = 0; k < segs; k++) s.rod(arc(-span + 2 * span * k / segs, y), arc(-span + 2 * span * (k + 1) / segs, y), r, r, wicker, 5, false);
  }
  s.box([0, 0.8, -0.07], [0.46, 0.5, 0.04], plush);
  // arms and their open sides
  for (const x of [-0.3, 0.3]) {
    s.rod([x, 0.73, -0.06], [x, 0.73, 0.43], 0.024, 0.024, wicker, 6);
    s.rod([x, 0.47, 0.43], [x, 0.73, 0.43], 0.02, 0.02, wicker, 5, false);
    for (let k = 1; k <= (light ? 2 : 5); k++) {
      const z = -0.04 + 0.46 * k / (light ? 3 : 6);
      s.rod([x, 0.49, z], [x, 0.72, z], R, R, wickerDark, 4, false);
    }
  }
  // footboard on two stays, reaching out over the casters under the riders' soles (their knees
  // at 15°, fair-figures-1893.js `footboard`)
  s.box([0, 0.2275, 0.75], [0.44, 0.025, 0.36], wicker);
  for (const x of [-0.2, 0.2]) s.rod([x, 0.44, 0.44], [x, 0.23, 0.6], 0.012, 0.012, iron, 5, false);
  // the iron frame: rear axle, the reach to the casters, the caster forks
  s.rod([-AXLE_X + 0.04, WHEEL_R, 0], [AXLE_X - 0.04, WHEEL_R, 0], 0.013, 0.013, iron, 6, false);
  for (const x of [-CASTER_X, CASTER_X]) {
    s.rod([x * 1.6, WHEEL_R, 0], [x, 0.24, CASTER_Z - 0.04], 0.012, 0.012, iron, 5, false);
    s.rod([x, 0.24, CASTER_Z - 0.04], [x, CASTER_R, CASTER_Z], 0.01, 0.01, iron, 5, false);
    s.rod([x * 1.6, WHEEL_R, 0], [x * 1.4, 0.45, 0.02], 0.012, 0.012, iron, 5, false);
  }
  // the push bar behind the back
  for (const x of [-0.24, 0.24]) s.rod([x, 0.5, -0.1], [x, BAR_Y, BAR_Z + 0.02], 0.014, 0.014, iron, 6, false);
  s.rod([-0.27, BAR_Y, BAR_Z], [0.27, BAR_Y, BAR_Z], 0.019, 0.019, grip, 8);
  return s.geometry();
}

/** A spoked wheel of radius `r` turning about x, its middle at the origin. */
export function wheelGeometry(r, spokes, light = false) {
  const s = sculpture();
  const segs = light ? 12 : 20, rubber = 0x1f1d1c, steel = 0x7d7c76;
  for (let k = 0; k < segs; k++) {
    const a = 2 * Math.PI * k / segs, b = 2 * Math.PI * (k + 1) / segs;
    const p = (t, rr) => [0, rr * Math.cos(t), rr * Math.sin(t)];
    s.rod(p(a, r - 0.012), p(b, r - 0.012), 0.012, 0.012, rubber, 5, false);
    s.rod(p(a, r - 0.028), p(b, r - 0.028), 0.006, 0.006, steel, 4, false);
  }
  for (let k = 0; k < spokes; k++) {
    const a = 2 * Math.PI * k / spokes;
    s.rod([(k % 2 ? 0.02 : -0.02), 0, 0], [0, (r - 0.03) * Math.cos(a), (r - 0.03) * Math.sin(a)], 0.003, 0.003, steel, 3, false);
  }
  s.rod([-0.03, 0, 0], [0.03, 0, 0], 0.022, 0.022, 0x3a3733, 8);
  return s.geometry();
}

/**
 * `ground(e, n)` (bridges' decks included); `material` (vertex colours); `light`; `chairs` out.
 * Returns { meshes, service, riders(eye, reach), crews, attendants(eye, reach), update, round,
 * stops, line, park(on) }.
 */
export function rollingChairs({ ground = () => 0, material, light = false, chairs = 18 } = {}) {
  const path = routePath(), round = chairRound(path), C = round.length;
  const stops = chairStops(round, ground);
  const line = loopLine({ length: C, stops, trains: chairs, train: LENGTH_M, cruise: CRUISE_M_S, accel: 0.6, brake: 0.9,
    dwell: DWELL_S, gap: 2.4, start: 3 });
  // settle the round: chairs spread out, standing and going as they would after a while
  line.update(2); for (let t = 0; t < 900; t++) line.update(1);

  const body = new THREE.InstancedMesh(chairGeometry(light), material, chairs);
  const wheels = new THREE.InstancedMesh(wheelGeometry(WHEEL_R, light ? 12 : 24, light), material, chairs * 2);
  const casters = new THREE.InstancedMesh(wheelGeometry(CASTER_R, 6, light), material, chairs * 2);
  for (const [m, name] of [[body, 'chairs'], [wheels, 'wheels'], [casters, 'casters']]) {
    m.name = 'context:fair:rolling-' + name; m.frustumCulled = false; m.castShadow = !light; m.receiveShadow = true;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  const frames = line.trains.map(() => new THREE.Matrix4());
  const behind = line.trains.map(() => ({ e: 0, n: 0, y: 0, h: 0 }));
  const A = new THREE.Vector3(), B = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(),
    up = new THREE.Vector3(0, 1, 0), l4 = new THREE.Matrix4(), r4 = new THREE.Matrix4(), m4 = new THREE.Matrix4();
  const pt = (out, u) => { const p = round.at(u); return out.set(p.e, ground(p.e, p.n), -p.n); };
  function place() {
    line.trains.forEach((t, i) => {
      // the casters at the head, the rear axle CASTER_Z behind: the chair lies along that chord
      const head = t.u, rear = head - CASTER_Z;
      pt(A, head); pt(B, rear);
      Z.subVectors(A, B).normalize(); X.crossVectors(up, Z).normalize(); Y.crossVectors(Z, X);
      frames[i].makeBasis(X, Y, Z).setPosition(B);
      body.setMatrixAt(i, frames[i]);
      for (const [k, x] of [[0, -AXLE_X], [1, AXLE_X]]) {
        l4.makeTranslation(x, WHEEL_R, 0).multiply(r4.makeRotationX(t.roll / WHEEL_R));
        wheels.setMatrixAt(2 * i + k, m4.multiplyMatrices(frames[i], l4));
        l4.makeTranslation(x < 0 ? -CASTER_X : CASTER_X, CASTER_R, CASTER_Z).multiply(r4.makeRotationX(t.roll / CASTER_R));
        casters.setMatrixAt(2 * i + k, m4.multiplyMatrices(frames[i], l4));
      }
      // the attendant's soles: PUSHER_Z straight behind the axle, in line with the chair and facing
      // its way, so the hands stay on the bar in the turns as on the straight
      const b = behind[i];
      X.set(0, 0, PUSHER_Z).applyMatrix4(frames[i]);
      // (a figure faces +z; turned by h about y it faces (sin h, cos h) in x, z, and z is -n)
      b.e = X.x; b.n = -X.z; b.y = ground(b.e, b.n); b.h = Math.atan2(Z.x, Z.z);
    });
    for (const m of [body, wheels, casters]) m.instanceMatrix.needsUpdate = true;
  }
  place();

  // ---- the hire (fair-transit-1933.js): ride with the attendant, or push it yourself ----
  const v = new THREE.Vector3();
  const worldOf = (m, x, y, z) => { v.set(x, y, z).applyMatrix4(m); return { e: v.x, n: -v.z, y: v.y }; };
  const idOf = (i) => 'rolling-chair:' + i, indexOf = (id) => Number(String(id).split(':')[1]);
  let visitor = -1, parked = false;
  function record(t) {
    const f = frames[t.i];
    const seat = worldOf(f, 0, 0, 0.18), ahead = worldOf(f, 0, 0, 3), mid = worldOf(f, 0, 0, 0.2);
    const b = behind[t.i];
    const s = t.driven ? { e: b.e, n: b.n, y: b.y } : { e: seat.e, n: seat.n, y: seat.y + 0.08 };
    const heading = deg(ahead.e - s.e, ahead.n - s.n);
    return { id: idOf(t.i), name: 'Rolling chair', word: 'rolling chair', speed: t.v,
      stop: t.at && t.v === 0 ? t.at : null, nextStop: line.stops[t.next] ?? null, halfWidth: 0.45, seated: !t.driven,
      // pushing, the eye stands at the bar and looks down over the chair (transit-ride.js `look`)
      ...(t.driven ? { look: PUSH_LOOK_DEG } : {}),
      e: s.e, n: s.n, y: s.y, heading, travel: heading,
      body: { e: mid.e, n: mid.n, y: mid.y, length: 1.4 }, height: 1.15 };
  }
  let current = [];
  const refresh = () => { current = parked ? [] : line.trains.map(record); };
  refresh();
  function update(dt) {
    if (parked || !(dt > 0)) return;
    line.update(dt); place(); refresh();
  }
  const service = {
    stops,
    routes: [{ name: 'Rolling chairs · Court of Honor', word: 'rolling chair', pts: Array.from({ length: 96 }, (_, k) => { const p = path.at(k * path.length / 95); return [p.e, p.n]; }) }],
    cars: () => current,
    update,
    waitFor(id) { if (parked) return false; const ok = line.waitFor(id); place(); refresh(); return ok; },
    hold(id, on) { line.hold(indexOf(id), on); },
    riding(id, on) { visitor = on ? indexOf(id) : -1; },
    controls: () => ({ name: 'push bar', taken: 'You push the chair; the attendant walks beside you',
      back: 'The attendant takes the chair back' }),
    drive(id, on) { line.drive(indexOf(id), on); refresh(); },
    throttle(id, f) { line.throttle(indexOf(id), f); },
  };
  // The hand on the push bar, in the shape transit-ride.js drives (fair-line-1893.js handOver):
  // the visitor pushes, and hands the chair back to the attendant.
  const hand = handOver(service, { verb: 'Pushing', seat: 'handles' });
  service.driver = { ...hand, controls: (id) => {
    const c = hand.controls(id);
    return c && { ...c, label: 'Push it yourself', back: 'Let the attendant take it', nextStop: 'The attendant takes it on: off at the next station' };
  } };

  // ---- people: the seated (fair-figures-1893.js) and the attendants (attendantFigures) ----
  const pool = [], walkers = [];
  const near = (i, eye, reach) => {
    if (!eye) return true;
    v.setFromMatrixPosition(frames[i]);
    return Math.hypot(v.x - eye.e, -v.z - eye.n) <= reach;
  };
  function riders(eye, reach = Infinity) {
    let n = 0;
    if (parked) return [];
    for (const t of line.trains) {
      // the visitor's own chair carries the visitor (riding) or nobody (pushing it)
      if (t.i === visitor || seeded(t.i, 41) >= TAKEN || !near(t.i, eye, reach)) continue;
      const item = pool[n] ?? (pool[n] = { m: new THREE.Matrix4(), i: 0 });
      item.m.copy(frames[t.i]).multiply(l4.makeTranslation(...SEAT));
      item.i = Math.floor(seeded(t.i, 7) * 997);
      n++;
    }
    return pool.slice(0, n);
  }
  /** The attendants: [{ m (soles, facing +z), step (0..STEPS-1, or -1 standing), bar (hands on it) }]. */
  function attendants(eye, reach = Infinity) {
    let n = 0;
    if (parked) return [];
    for (const t of line.trains) {
      if (!near(t.i, eye, reach)) continue;
      const b = behind[t.i], item = walkers[n] ?? (walkers[n] = { m: new THREE.Matrix4(), step: -1, bar: true });
      const moving = t.v > 0.05;
      if (t.driven) {
        // pushed by the visitor: the attendant walks beside the chair, on its right
        const f = frames[t.i];
        item.m.copy(f).multiply(l4.makeTranslation(-0.75, 0, 0.1));
        item.bar = false;
      } else {
        item.m.makeRotationY(b.h).setPosition(b.e, b.y, -b.n);
        item.bar = true;
      }
      item.step = moving ? Math.floor((((t.roll / STRIDE_M) % 1) + 1) % 1 * STEPS) % STEPS : -1;
      n++;
    }
    return walkers.slice(0, n);
  }
  /**
   * For the people on foot (team-bodies.js, as a horse team is): each chair and its attendant, its
   * rear axle, its yaw (ahead is (sin yaw, -cos yaw) in E/N) and its envelope [x0, z0, x1, z1].
   */
  const bodyPool = line.trains.map((t) => ({ id: 'rolling-chair:' + t.i, e: 0, n: 0, yaw: 0, env: [-0.5, PUSHER_Z - 0.3, 0.5, CASTER_Z + 0.12] }));
  function bodies() {
    if (parked) return [];
    for (const t of line.trains) {
      const p = round.at(t.u - CASTER_Z), b = bodyPool[t.i];
      b.e = p.e; b.n = p.n; b.yaw = Math.atan2(p.fe, -p.fn);
    }
    return bodyPool;
  }
  /**
   * T-4430: the attendants and riders as people a click can find (main.js figureBoxes): each an
   * upright box at the soles (`m`, its y column the body's height), its crowd key and kind.
   */
  const pickPool = [];
  function pickables(eye, reach = 60) {
    let k = 0;
    if (parked) return [];
    const item = () => pickPool[k] ?? (pickPool[k] = { m: new THREE.Matrix4(), key: '', kind: '' });
    for (const a of attendants(eye, reach)) {
      const it = item();
      it.m.copy(a.m).multiply(l4.makeScale(1, 1.75, 1));
      it.kind = 'attendant'; it.key = `fair1893-chair-attendant-${k}`;
      k++;
    }
    for (const t of line.trains) {
      if (t.i === visitor || seeded(t.i, 41) >= TAKEN || !near(t.i, eye, reach)) continue;
      const it = item();
      // from the footboard to the top of a seated head
      it.m.copy(frames[t.i]).multiply(l4.makeTranslation(SEAT[0], SEAT[1] - 0.35, SEAT[2])).multiply(l4.makeScale(1, 1.3, 1));
      it.kind = 'rider'; it.key = `fair1893-chair-rider-${t.i}`;
      k++;
    }
    return pickPool.slice(0, k);
  }
  return {
    pickables,
    // riders sit with their feet forward on the footboard (fair-figures-1893.js `footboard`)
    meshes: [body, wheels, casters], service, riders, riderKind: 'footboard', crews: () => [], attendants, bodies, update, round, path, stops, line,
    /** T-4431: whether this is a closed day (the stations' attendants stay away too). */
    get parked() { return parked; },
    /** A closed day: the chairs stand empty at their stations and nobody is hired. */
    park(on) {
      parked = !!on;
      if (parked) {
        // in a row at each station, a chair's length apart
        line.trains.forEach((t, i) => { t.u = stops[i % stops.length].u - Math.floor(i / stops.length) * (LENGTH_M + 0.4); t.v = 0; });
        place();
      }
      refresh();
    },
  };
}

/**
 * The attendants' figures: the chair_1893 dress baked STEPS times through its walk with both
 * hands on the bar, STEPS more walking free (beside the visitor who pushes), and once standing
 * at the bar. `bake(gltf, step, bar)` is given (fair-figures-1893.js's bakeFigure with the dress
 * and the reach); `place(list)` draws attendants(eye, reach).
 */
export function attendantLayer({ parent, light = false, cap = 48 }) {
  const meshes = new Map(); // `${bar}:${step}` -> InstancedMesh
  let disposed = false;
  function add(key, baked) {
    const mesh = new THREE.InstancedMesh(baked.geometry, baked.materials, Math.round(cap / (light ? 2 : 1)));
    mesh.name = 'rolling-chair-attendants:' + key;
    mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = !light; mesh.receiveShadow = false;
    mesh.raycast = () => {};
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    parent.add(mesh);
    meshes.set(key, mesh);
  }
  return {
    add,
    get ready() { return meshes.size > 0; },
    place(list) {
      for (const m of meshes.values()) m.count = 0;
      if (disposed) return;
      for (const a of list) {
        const mesh = meshes.get(`${a.bar ? 'bar' : 'free'}:${a.step}`) ?? meshes.get(`${a.bar ? 'bar' : 'free'}:-1`) ?? meshes.get('bar:-1');
        if (!mesh || mesh.count >= mesh.instanceMatrix.count) continue;
        mesh.setMatrixAt(mesh.count++, a.m);
      }
      for (const m of meshes.values()) m.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      disposed = true;
      for (const mesh of meshes.values()) {
        mesh.removeFromParent(); mesh.geometry.dispose();
        for (const m of mesh.material) m.dispose();
      }
      meshes.clear();
    },
  };
}
