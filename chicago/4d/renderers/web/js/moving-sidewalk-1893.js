// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * moving-sidewalk-1893.js — T-4414: the Moving Sidewalk on the Great Landing Pier runs.
 *
 * Kevin, 2026-12-18: nothing at the fair moved. The pier's loop (landing-pier-1893.js
 * `movingSidewalk`) now carries its two platforms round: the slow outer one at three miles an
 * hour, the inner one with its linked benches at six (the site note's own figures). Riders sit
 * on the benches (fair-figures-1893.js); the visitor steps on at either end of the pier, rides
 * and steps off anywhere onto the deck beside the queue rail. It had no controls, so it is ride
 * only (the owner's rule, 2026-12-18: "Or just ride if there is a captain also").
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
 * `loop`: { q } from movingSidewalk; `frame`: { e0, n0, axis, level } (the pier's);
 * `bench(s, light)`, `slat(s)`: the moving pieces drawn in their own frame; `material`.
 * Returns { meshes, service, riders(eye, reach), crews(), update(dt) }.
 */
export function movingSidewalkRun({ loop, frame, bench, slat, material, light = false }) {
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
  }
  place();

  // ---- the ride (fair-transit-1933.js): step on at either end, step off anywhere ----
  const word = 'moving sidewalk', name = 'Moving Sidewalk';
  const stopAt = (u, id, label) => {
    const p = path.at(u), [e, n] = en(p.x + p.ox * STEP_OFF, p.z + p.oz * STEP_OFF);
    return { id, u, e, n, y: level, raised: true, name: label, yaw_deg: bearing(-p.ox, -p.oz) };
  };
  // the outbound run leaves the shore end of the loop; the return reaches it again
  const ends = [];
  for (let i = 0; i < loop.q.length; i++) if (Math.abs(loop.q[i][0] - 30) < 0.5) ends.push(i);
  const uOf = (i) => { let s = 0; for (let k = 0; k < i; k++) s += Math.hypot(loop.q[k + 1][0] - loop.q[k][0], loop.q[k + 1][1] - loop.q[k][1]); return s; };
  // both on the outbound run: by the shore, and just before it rounds the lake end
  const shoreU = uOf(ends[ends.length - 1] ?? 0) + 6, lakeU = L / 2 - 6;
  const stops = [stopAt(shoreU, 'moving-sidewalk:shore', 'Moving Sidewalk · shore end'),
    stopAt(lakeU, 'moving-sidewalk:lake', 'Moving Sidewalk · lake end')];
  let visitor = -1;
  const benchId = (k) => 'moving-sidewalk:bench:' + k;
  const benchOf = (id) => Number(String(id).split(':')[2]);
  /** The bench about to pass `u` (the one a step from the slow platform reaches). */
  const nextBench = (u) => ((Math.ceil((u - fast) / pitch) % benches) + benches) % benches;
  function seatRecord(k, stop) {
    const p = path.at(benchU(k)), b = SEATS[VISITOR_SEAT];
    const [e, n] = en(p.x + p.tx * 0.27 + p.ox * b, p.z + p.tz * 0.27 + p.oz * b);
    const [be, bn] = en(p.x + p.ox * SEATS[1], p.z + p.oz * SEATS[1]);
    const h = bearing(p.tx, p.tz);
    return { id: benchId(k), name, word, speed: 0, still: true,
      stop: stop ?? stopAt(benchU(k), 'moving-sidewalk:here', 'Moving Sidewalk'),
      nextStop: null, halfWidth: 0.85, seated: true, e, n, y: level + FLOOR, heading: h, travel: h,
      body: { e: be, n: bn, y: level + FLOOR, length: 2.4 }, height: 1.2,
      floor: { plan: 'sidewalk', e: en(p.x, p.z)[0], n: en(p.x, p.z)[1], y: level + FLOOR, heading: h } };
  }
  let current = [];
  function records() {
    current = stops.map((s) => seatRecord(nextBench(s.u), s));
    if (visitor >= 0) current.push(seatRecord(visitor));
  }
  records();
  function update(dt) {
    if (!(dt > 0)) return;
    fast = (fast + FAST_M_S * dt) % L;
    slow = (slow + SLOW_M_S * dt) % L;
    place();
    records();
  }
  const service = {
    stops,
    routes: [{ name, word, pts: Array.from({ length: 97 }, (_, i) => { const p = path.at(i * L / 96); return en(p.x, p.z); }) }],
    cars: () => current,
    update,
    waitFor() { return true; },
    hold() {},
    riding(id, on) { visitor = on ? benchOf(id) : -1; records(); },
  };

  // ---- riders: a seeded few on each bench, never in the visitor's place ----
  const pool = [], seat4 = new THREE.Matrix4(), turn = new THREE.Matrix4().makeRotationY(Math.PI / 2);
  function riders(eye, reach = Infinity) {
    let n = 0;
    for (let k = 0; k < benches; k++) {
      const p = path.at(benchU(k));
      if (eye) {
        const [e, nn] = en(p.x, p.z);
        if (Math.hypot(e - eye.e, nn - eye.n) > reach) continue;
      }
      for (let j = 0; j < SEATS.length; j++) {
        const r = seeded(k, j);
        if (r >= TAKEN || (k === visitor && j === VISITOR_SEAT)) continue;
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
  return { meshes: [seats, joints], service, riders, crews: () => [], update, path, stops };
}
