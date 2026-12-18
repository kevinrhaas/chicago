// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * cable-run-1893.js — T-4414: downtown's cable trains run.
 *
 * Kevin, 2026-12-18: "The cable cars ... sit still too." The State Street and the Wabash and
 * Cottage Grove cable lines (downtown-transit-1893.js, Rand McNally 1893) come up from the south
 * edge of the scene, run round their loop through the business district and go back south. Their
 * trains, a grip car and its trailers drawn as before, now run on the cable at about nine miles an
 * hour, calling at the corners, a block apart (fair-line-1893.js `loopLine`, the stretch beyond the
 * scene's edge kept out of sight), every wheel turning. Riders sit on the open cars' cross benches;
 * the gripman stands at his lever.
 *
 * Board at any corner and ride with the gripman, or take the grip and hand it back.
 *
 * Reconstructed (liberty L-1893-rail-runs-4414): the number of trains, the corners they stop at,
 * the stand at each, who rides; the cable's own speed is the period's usual figure.
 */
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';
import { cableTrain, offset, turnout } from './downtown-transit-1893.js';
import { loopLine, handOver } from './fair-line-1893.js';

const CRUISE_M_S = 4.0, DWELL_S = 12, SPACING = 8.16, OUT_OF_SIGHT = 1500, EXT = 600, WHEEL_R = 0.33, TAKEN = 0.4;
const deg = (de, dn) => ((Math.atan2(de, dn) * 180 / Math.PI) + 360) % 360;
function seeded(a, b = 0, c = 0) {
  let h = (Math.imul(a + 1, 73856093) ^ Math.imul(b + 7, 19349663) ^ Math.imul(c + 3, 83492791)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** A polyline as a path, straight on past both ends: `at(s)` → { e, n, fe, fn }. */
export function polyPath(points) {
  const seg = [];
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 1e-6) continue;
    seg.push({ a, s: length, l, fe: (b[0] - a[0]) / l, fn: (b[1] - a[1]) / l });
    length += l;
  }
  function at(s) {
    let k = 0;
    if (s >= length) k = seg.length - 1;
    else if (s > 0) { let lo = 0, hi = seg.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (seg[m].s <= s) lo = m; else hi = m - 1; } k = lo; }
    const g = seg[k], d = s - g.s;
    return { e: g.a[0] + g.fe * d, n: g.a[1] + g.fn * d, fe: g.fe, fn: g.fn };
  }
  return { length, at };
}

/** The open benches of a car (cableTrain's), as [z, faces]: riders face the car's middle. */
function benchesOf(i, closed) {
  if (closed) return [];
  const zs = i ? [0.34, 1.38, 2.45] : [1.38, 2.45];
  return zs.flatMap((z) => [[z, -1], [-z, 1]]);
}

/**
 * `transit`: doc.downtown_transit; `streets`: the scene's named street rows [e0, n0, e1, n1, id, label];
 * `ground(e, n)`; `material`: the transit's own. Returns { meshes, service, riders, crews, lines }.
 */
export function cableRuns({ transit, streets = [], ground, material, full = true }) {
  const sites = (transit ?? []).filter((s) => s.kind === 'cable');
  const meshes = [], runs = [];
  const one = new THREE.Vector3(1, 1, 1);
  // the wheelset: an axle and two spoked wheels, so it is seen to turn
  const wheel = sculpture();
  for (const sign of [-1, 1]) {
    wheel.rod([sign * 0.67, 0, 0], [sign * 0.83, 0, 0], WHEEL_R, WHEEL_R, 0x3f4642, full ? 12 : 8);
    for (let k = 0; k < 3; k++) {
      const a = Math.PI * k / 3, y = 0.8 * WHEEL_R * Math.cos(a), d = 0.8 * WHEEL_R * Math.sin(a);
      wheel.rod([sign * 0.84, -y, -d], [sign * 0.84, y, d], 0.025, 0.025, 0x898b83, 4, false);
    }
  }
  wheel.rod([-0.7, 0, 0], [0.7, 0, 0], 0.05, 0.05, 0x3f4642, 6, false);
  const wheelGeo = wheel.geometry();
  for (const [li, s] of sites.entries()) {
    const state = s.id.endsWith('state_cable');
    const lift = state ? 0.111 : 0.128;
    const cars = 1 + (s.trailer_count ?? 0);
    const route = polyPath(turnout(offset(s.path, 1.76)));
    const L = route.length, trainLength = cars * SPACING;
    // one geometry per car (grip car, trailers), each centred on its own middle
    const geos = Array.from({ length: cars }, (_, i) => {
      const g = sculpture(), p1 = 10 - SPACING * i;
      cableTrain(g, s, [0, p1], [0, p1 - 20], () => 0, { footprints: [] }, 0, full, { wheels: false, only: i });
      return g.geometry();
    });
    // the corners: a stop just short of each turn and each street the line crosses
    const own = state ? 'State Street' : 'Wabash Avenue';
    const cross = (e, n) => {
      let best = null, bd = 24;
      for (const r of streets) {
        if (r[5] === own || !r[5]) continue;
        for (const [x, y] of [[r[0], r[1]], [r[2], r[3]]]) {
          const d = Math.hypot(x - e, y - n);
          if (d < bd) { bd = d; best = r[5]; }
        }
      }
      return best;
    };
    const stops = [];
    const seen = new Set();
    let u = 0;
    for (let k = 1; k < s.path.length - 1; k++) {
      u += Math.hypot(s.path[k][0] - s.path[k - 1][0], s.path[k][1] - s.path[k - 1][1]);
      const [e, n] = s.path[k], name = cross(e, n) ?? 'the loop';
      const where = u - 14;
      if (where < trainLength + 20 || where > L - 30) continue;
      const p = route.at(where), dir = ['north', 'east', 'south', 'west'][Math.round(deg(p.fe, p.fn) / 90) % 4];
      const id = s.id + ':' + k;
      const label = s.label + ' · ' + name + ' · ' + dir + 'bound';
      if (seen.has(label)) continue;
      seen.add(label);
      // the visitor waits at the curb on the car's right, beside the grip car
      const re = p.fn, rn = -p.fe;
      const sp = route.at(where - SPACING * 0.5);
      stops.push({ id, u: where + EXT, name: label, e: sp.e + re * 2.6, n: sp.n + rn * 2.6, y: ground(sp.e, sp.n) + 0.15,
        yaw_deg: deg(-re, -rn), dwell: DWELL_S });
    }
    const trains = state ? 5 : 4;
    const line = loopLine({ length: L + 2 * EXT + OUT_OF_SIGHT, stops, trains, train: trainLength, cruise: CRUISE_M_S, accel: 0.8,
      brake: 1.0, dwell: DWELL_S, gap: 40, start: li * 120 });
    line.update(2); for (let t = 0; t < 600; t++) line.update(1);
    const carMeshes = geos.map((g, i) => {
      const m = new THREE.InstancedMesh(g, material, trains);
      m.name = s.id + ':train' + (i ? ':trailer' + i : ':grip');
      m.castShadow = full; m.receiveShadow = true; m.frustumCulled = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      return m;
    });
    const wheels = new THREE.InstancedMesh(wheelGeo, material, trains * cars * 2);
    wheels.name = s.id + ':wheels'; wheels.frustumCulled = false; wheels.castShadow = full;
    wheels.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    meshes.push(...carMeshes, wheels);
    runs.push({ s, state, lift, cars, route, L, trainLength, line, carMeshes, wheels, stops,
      frames: line.trains.map(() => Array.from({ length: cars }, () => new THREE.Matrix4())), shown: line.trains.map(() => false) });
  }

  const A = new THREE.Vector3(), B = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(),
    up = new THREE.Vector3(0, 1, 0), C = new THREE.Vector3();
  const hide = new THREE.Matrix4().makeScale(0, 0, 0), l4 = new THREE.Matrix4(), r4 = new THREE.Matrix4(), m4 = new THREE.Matrix4();
  const point = (out, r, s) => { const p = r.route.at(s); return out.set(p.e, ground(p.e, p.n) + r.lift, -p.n); };
  function place(r) {
    let nW = 0;
    r.line.trains.forEach((t, i) => {
      // the head at s = u - EXT: the line runs on south, straight down State Street, EXT metres
      // past each end of its drawn track, so a train comes from and goes into the distance; out
      // of sight only beyond that
      const head = t.u - EXT, shown = head - r.trainLength < r.L + EXT;
      r.shown[i] = shown;
      for (let c = 0; c < r.cars; c++) {
        const f = r.frames[i][c];
        if (shown) {
          const mid = head - SPACING / 2 - c * SPACING;
          point(A, r, mid + 2); point(B, r, mid - 2);
          Z.subVectors(A, B).normalize(); X.crossVectors(up, Z).normalize(); Y.crossVectors(Z, X);
          C.addVectors(A, B).multiplyScalar(0.5);
          f.makeBasis(X, Y, Z).setPosition(C);
        }
        r.carMeshes[c].setMatrixAt(i, shown ? f : hide);
        for (const z of [-2, 2]) {
          l4.makeTranslation(0, WHEEL_R, z).multiply(r4.makeRotationX(t.roll / WHEEL_R));
          r.wheels.setMatrixAt(nW++, shown ? m4.multiplyMatrices(f, l4) : hide);
        }
      }
    });
    for (const m of [...r.carMeshes, r.wheels]) m.instanceMatrix.needsUpdate = true;
  }
  for (const r of runs) place(r);

  // ---- the fair transit service: one for both lines ----
  const v = new THREE.Vector3();
  const worldOf = (m, x, y, z) => { v.set(x, y, z).applyMatrix4(m); return { e: v.x, n: -v.z, y: v.y }; };
  const find = (id) => { for (const r of runs) for (const t of r.line.trains) if (r.s.id + ':' + t.i === id) return { r, t }; return null; };
  function record(r, t) {
    const f = r.frames[t.i][0];
    // riding: the grip car's front bench, the right-hand end; driving: at the grip lever
    const s = t.driven ? worldOf(f, 0, 0.77, -0.55) : worldOf(f, -0.7, 0.77, 1.38);
    const ahead = worldOf(f, 0, 0.77, 5);
    const back = t.driven ? ahead : worldOf(f, -0.7, 0.77, -3);
    const heading = deg(back.e - s.e, back.n - s.n);
    const mid = worldOf(r.frames[t.i][Math.floor(r.cars / 2)], 0, 0, 0);
    return { id: r.s.id + ':' + t.i, name: r.s.label, word: 'cable car', speed: t.v,
      stop: t.at && t.v === 0 ? t.at : null, nextStop: r.line.stops[t.next] ?? null, halfWidth: 1.3, seated: !t.driven,
      e: s.e, n: s.n, y: s.y, heading, travel: deg(ahead.e - s.e, ahead.n - s.n), end: !r.shown[t.i],
      body: { e: mid.e, n: mid.n, y: mid.y, length: r.trainLength }, height: 3.4 };
  }
  let current = [];
  const refresh = () => { current = runs.flatMap((r) => r.line.trains.filter((t) => r.shown[t.i]).map((t) => record(r, t))); };
  refresh();
  const lineOf = (stopId) => runs.find((r) => r.stops.some((s) => s.id === stopId));
  const service = {
    stops: runs.flatMap((r) => r.stops),
    routes: runs.map((r) => ({ name: r.s.label, word: 'cable car', pts: Array.from({ length: 64 }, (_, k) => { const p = r.route.at(k * r.L / 63); return [p.e, p.n]; }) })),
    cars: () => current,
    update(dt) { for (const r of runs) { r.line.update(dt); place(r); } refresh(); },
    waitFor(id) { const r = lineOf(id); const ok = r ? r.line.waitFor(id) : false; if (r) place(r); refresh(); return ok; },
    hold(id, on) { const x = find(id); if (x) x.r.line.hold(x.t.i, on); },
    riding() {},
    controls: () => ({ name: 'grip', taken: 'You have the grip lever', back: 'The gripman takes the grip back' }),
    drive(id, on) { const x = find(id); if (x) x.r.line.drive(x.t.i, on); refresh(); },
    throttle(id, f) { const x = find(id); if (x) x.r.line.throttle(x.t.i, f); },
  };
  // T-4413's hand on the controls (transit-ride.js): take them, drive, hand them back
  service.driver = handOver(service, { seat: 'platform' });

  // ---- people: riders on the open benches, a gripman at each lever ----
  const pool = [], crewPool = [];
  function riders(eye, reach = Infinity) {
    let n = 0;
    for (const [ri, r] of runs.entries()) r.line.trains.forEach((t, i) => {
      if (!r.shown[i]) return;
      for (let c = 0; c < r.cars; c++) {
        const f = r.frames[i][c];
        v.setFromMatrixPosition(f);
        if (eye && Math.hypot(v.x - eye.e, -v.z - eye.n) > reach) continue;
        const closed = r.state && c > 0;
        benchesOf(c, closed).forEach(([z, face], k) => [-0.7, 0, 0.7].forEach((x, q) => {
          if (c === 0 && z === 1.38 && x === -0.7) return; // the visitor's place
          if (seeded(ri * 31 + i, c * 16 + k, q) >= TAKEN) return;
          const item = pool[n] ?? (pool[n] = { m: new THREE.Matrix4(), i: 0 });
          l4.makeRotationY(face > 0 ? 0 : Math.PI).setPosition(x, 1.225, z - face * 0.2);
          item.m.multiplyMatrices(f, l4);
          item.i = Math.floor(seeded(q, k, c + i * 3 + ri * 11) * 997);
          n++;
        }));
      }
    });
    return pool.slice(0, n);
  }
  function crews(eye, reach = Infinity) {
    let n = 0;
    for (const r of runs) r.line.trains.forEach((t, i) => {
      if (!r.shown[i]) return;
      const f = r.frames[i][0];
      v.setFromMatrixPosition(f);
      if (eye && Math.hypot(v.x - eye.e, -v.z - eye.n) > reach) return;
      const item = crewPool[n] ?? (crewPool[n] = { m: new THREE.Matrix4(), i: 3 });
      l4.makeTranslation(t.driven ? 0.55 : 0, 0.77, -0.6);
      item.m.multiplyMatrices(f, l4);
      n++;
    });
    return crewPool.slice(0, n);
  }
  return { meshes, service, riders, crews, lines: runs.map((r) => r.line), runs };
}
