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
 * the gripman stands at his lever. At each corner some riders step down into the street and wait
 * there, and those waiting step up (fair-boarding-1893.js: nobody is made or taken away).
 *
 * Board at any corner and ride with the gripman, or take the grip and hand it back.
 *
 * Reconstructed (liberty L-1893-rail-runs-4414): the number of trains, the corners they stop at,
 * the stand at each, who rides; the cable's own speed is the period's usual figure.
 */
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';
import { cableTrain, offset, turnout, walkAxes } from './downtown-transit-1893.js';
import { loopLine, handOver } from './fair-line-1893.js';
import { createExchange, standOf, viewOf } from './fair-boarding-1893.js';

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
  /** How far along the path the point nearest [e, n] lies. */
  function project([e, n]) {
    let best = 0, bd = Infinity;
    for (const g of seg) {
      const t = Math.max(0, Math.min(g.l, (e - g.a[0]) * g.fe + (n - g.a[1]) * g.fn));
      const d = Math.hypot(g.a[0] + g.fe * t - e, g.a[1] + g.fn * t - n);
      if (d < bd) { bd = d; best = g.s + t; }
    }
    return best;
  }
  return { length, at, project };
}

/** The open benches of a car (cableTrain's), as [z, faces]: riders face the car's middle. */
function benchesOf(i, closed) {
  if (closed) return [];
  const zs = i ? [0.34, 1.38, 2.45] : [1.38, 2.45];
  return zs.flatMap((z) => [[z, -1], [-z, 1]]);
}

/**
 * `transit`: doc.downtown_transit; `streets`: the scene's named street rows [e0, n0, e1, n1, id, label];
 * `ground(e, n)`; `material`: the transit's own. Returns { meshes, service, riders, rising, walkers,
 * waiting, crews, lines, exchanges }.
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
    const stops = [], ways = [];
    const seen = new Set();
    // (a line may name its own stops, `stops_at`: [{ at: [e, n], name, ahead, way }], the train's
    // head `ahead` metres short of the point; else a stop just short of each corner of its path)
    const marks = s.stops_at ?? [];
    let u = 0;
    for (let k = 1; k < (s.stops_at ? marks.length + 1 : s.path.length - 1); k++) {
      const mark = marks[k - 1];
      if (!mark) u += Math.hypot(s.path[k][0] - s.path[k - 1][0], s.path[k][1] - s.path[k - 1][1]);
      const [e, n] = mark ? mark.at : s.path[k], name = mark?.name ?? cross(e, n) ?? 'the loop';
      const where = (mark ? route.project(mark.at) : u) - (mark?.ahead ?? 14);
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
      ways.push(mark?.way ?? null);
    }
    const trains = s.trains ?? (state ? 5 : 4);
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
    runs.push({ s, state, lift, cars, route, L, trainLength, line, carMeshes, wheels, stops, ways,
      frames: line.trains.map(() => Array.from({ length: cars }, () => new THREE.Matrix4())), shown: line.trains.map(() => false) });
  }

  const A = new THREE.Vector3(), B = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(),
    up = new THREE.Vector3(0, 1, 0), C = new THREE.Vector3();
  const hide = new THREE.Matrix4().makeScale(0, 0, 0), l4 = new THREE.Matrix4(), r4 = new THREE.Matrix4(), m4 = new THREE.Matrix4();
  const point = (out, r, s) => { const p = r.route.at(s); return out.set(p.e, ground(p.e, p.n) + r.lift, -p.n); };
  // car `c`'s frame with the train's head at `head` (+x its left, +z the way it runs, y up from
  // the rail head)
  function carFrame(out, r, head, c) {
    const mid = head - SPACING / 2 - c * SPACING;
    point(A, r, mid + 2); point(B, r, mid - 2);
    Z.subVectors(A, B).normalize(); X.crossVectors(up, Z).normalize(); Y.crossVectors(Z, X);
    C.addVectors(A, B).multiplyScalar(0.5);
    return out.makeBasis(X, Y, Z).setPosition(C);
  }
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
        if (shown) carFrame(f, r, head, c);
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

  // ---- riders stepping down at the corners and up again (fair-boarding-1893.js) ----
  // An open car's cross benches seat three; a rider steps out along the knee space in front of
  // their bench, between the side posts, onto the running board and down to the street on the
  // curb side (the car's right, -x), and waits there beside the track for a later car; those
  // waiting step up the same way and take the seat farthest along the bench they can reach.
  // The two middle benches of a trailer face each other knee to knee: their riders stay aboard.
  const CAR_FLOOR = 0.77, BOARD_Y = 0.49, SEAT_Y = 1.225, POSTS = [1.28, 2.4, 3.48], CLEAR = 0.3;
  // where a rider stands up is between two posts already, or is moved clear of the nearer one
  const clearOfPosts = (z) => {
    for (const p of POSTS) if (Math.abs(Math.abs(z) - p) < CLEAR) return Math.sign(z) * (Math.abs(z) < p ? p - CLEAR : p + CLEAR);
    return z;
  };
  const view = viewOf(400);
  for (const [ri, r] of runs.entries()) {
    const doors = [], benches = [];
    for (let c = 0; c < r.cars; c++) {
      for (const [z, face] of benchesOf(c, r.state && c > 0)) {
        const seat = z - face * 0.2, stand = standOf({ x: 0, z: seat, face }).z;
        const door = Math.abs(z) < 0.5 ? null : doors.push({ c, z: clearOfPosts(stand) }) - 1;
        benches.push({ c, z: seat, face, door });
      }
    }
    // the visitor rides on the grip car's front bench, at its curb end
    r.visitorDoor = doors.findIndex((d) => d.c === 0 && d.z > 0 && d.z < 1.28);
    r.seats = r.line.trains.map((t, i) => benches.flatMap((b, k) => [-0.7, 0, 0.7].map((x, q) => ({
      c: b.c, door: b.door, x, z: b.z, face: b.face, visitor: b.c === 0 && b.door === r.visitorDoor && x === -0.7,
      who: seeded(ri * 31 + i, b.c * 16 + k, q) < TAKEN ? Math.floor(seeded(q, k, b.c + i * 3 + ri * 11) * 997) : -1,
    }))).filter((s) => !s.visitor));
    // the cars standing at each corner, and those waiting in the street beside them
    r.stopFrames = r.stops.map((stop) => Array.from({ length: r.cars }, (_, c) => carFrame(new THREE.Matrix4(), r, stop.u - EXT, c)));
    const spots = r.stops.map((_, k) => doors.map((d, j) => [d.z - 0.3, d.z + 0.3].map((z, q) => ({ x: -2.3, z, yaw: Math.PI / 2,
      who: seeded(ri * 17 + k, j, q + 9) < 0.4 ? Math.floor(seeded(ri * 1009 + k * 53 + j * 7 + q, 91, 13) * 997) : -1 }))));
    r.ridden = new Set();
    const street = -r.lift;
    // The way to the sidewalk: from the street beside the car, up the curb between the grip car
    // and its trailer, and a few steps along the walk either way. The sidewalks are drawn from the
    // street's axis (downtown-transit-1893.js `walkAxes`): the curb 6 m out, the walk on to the
    // street's half width, 6.5 m short of each corner; a corner without one has no way off.
    // (any cable line's walks: the State cars' Wabash leg runs by the Wabash line's)
    const axes = transit.filter((c) => c.kind === 'cable' && c.walks !== false).flatMap((c) => walkAxes(c, transit));
    const sv = new THREE.Vector3();
    const awayOf = (k) => {
      const f = r.stopFrames[k][0];
      const out = (x, z, h = 0) => { sv.set(x, 0, z).applyMatrix4(f); return { e: sv.x, n: -sv.z, y: ground(sv.x, -sv.z) + h }; };
      // a line laid without walks of its own gives each stop's way itself, or none
      if (r.s.walks === false) return r.ways[k]?.(out, ground) ?? null;
      const car = out(0, -SPACING / 2), side = out(-1, -SPACING / 2);
      const re = side.e - car.e, rn = side.n - car.n; // the curb side, a metre
      // the street's axis beside the car: how far out its curb is on that side
      let best = null;
      for (const { a, b, inset = 6.5 } of axes) {
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (l < 14) continue;
        const te = (b[0] - a[0]) / l, tn = (b[1] - a[1]) / l;
        const t = (car.e - a[0]) * te + (car.n - a[1]) * tn;
        if (t < inset + 1 || t > l - inset - 1) continue;
        const across = (car.e - a[0]) * tn - (car.n - a[1]) * te; // + to the axis's right
        if (Math.abs(across) > 3) continue;
        const towards = re * tn - rn * te; // the curb side's sense across the axis
        best = { curb: 6 - Math.sign(towards) * across, a, l, te, tn, inset };
      }
      if (!best) return null;
      const head = out(-(best.curb - 0.15), -SPACING / 2), foot = out(-(best.curb + 0.8), -SPACING / 2, 0.085);
      // only where the walk is drawn: 6.5 m short of the corners (a cross street's, short of the
      // north-south walks)
      const along = (p) => (p.e - best.a[0]) * best.te + (p.n - best.a[1]) * best.tn;
      const ends = [[-7, 1.6], [-5.5, 2.6], [6, 1.9], [7.5, 2.9], [-9, 2.2], [4.5, 2.4]].map(([a, b]) =>
        out(-(best.curb + b), -SPACING / 2 + a, 0.085)).filter((p) => along(p) > best.inset + 0.5 && along(p) < best.l - best.inset - 0.5);
      if (ends.length < 2 || along(foot) < best.inset + 0.5 || along(foot) > best.l - best.inset - 0.5) return null;
      return { head, foot, ends, laneX: -2.95 };
    };
    r.exchange = createExchange({
      trains: r.line.trains, stops: r.stops, doors, spots, seats: r.seats,
      frameOf: (t, c) => r.frames[t.i][c], stopFrameOf: (k, c) => r.stopFrames[k][c], floor: CAR_FLOOR, seatY: SEAT_Y,
      // along the knee space to the car's side, onto the running board, down to the street
      pathOut: (q, d) => {
        const p = standOf(q), path = [[p.x, p.z]];
        if (Math.abs(p.z - d.z) > 1e-3) path.push([p.x, d.z]);
        return [...path, [-1.17, d.z], [-1.75, d.z]];
      },
      // the rider nearer the curb end of the bench is in the way
      blocks: (o, q) => o.door === q.door && o.c === q.c && o.x < q.x - 1e-3,
      floorAt: (x) => {
        const a = Math.abs(x);
        if (a <= 1.0) return CAR_FLOOR;
        if (a < 1.1) return CAR_FLOOR + (BOARD_Y - CAR_FLOOR) * (a - 1.0) / 0.1;
        if (a <= 1.25) return BOARD_Y;
        if (a < 1.6) return BOARD_Y + (street - BOARD_Y) * (a - 1.25) / 0.35;
        return street;
      },
      // only a car standing where it stopped by itself (one handed back mid-block is not at the corner)
      standsAt: (t) => !!t.at && Math.abs(t.u - t.at.u) < 0.3,
      visible: (t) => r.shown[t.i],
      keep: (t, d) => d === r.visitorDoor && r.ridden.has(t),
      offShare: 0.3, onShare: 0.6,
      away: awayOf, leaveShare: 0.75, fill: 0.3, comeEvery: 8, seatCap: 0.7,
    });
    r.exchange.watch(view.seen);
  }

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
      body: { e: mid.e, n: mid.n, y: mid.y, length: r.trainLength }, height: 3.4,
      floor: t.driven ? null : { plan: 'grip', ...worldOf(f, 0, 0.77, 0), heading: deg(ahead.e - worldOf(f, 0, 0.77, 0).e, ahead.n - worldOf(f, 0, 0.77, 0).n) } };
  }
  let current = [];
  const refresh = () => { current = runs.flatMap((r) => r.line.trains.filter((t) => r.shown[t.i]).map((t) => record(r, t))); };
  refresh();
  const lineOf = (stopId) => runs.find((r) => r.stops.some((s) => s.id === stopId));
  const service = {
    stops: runs.flatMap((r) => r.stops),
    routes: runs.map((r) => ({ name: r.s.label, word: 'cable car', pts: Array.from({ length: 64 }, (_, k) => { const p = r.route.at(k * r.L / 63); return [p.e, p.n]; }) })),
    cars: () => current,
    update(dt) { for (const r of runs) { r.line.update(dt); r.exchange.update(dt); place(r); } refresh(); },
    waitFor(id) {
      const r = lineOf(id);
      if (r) r.exchange.settle();
      const ok = r ? r.line.waitFor(id) : false;
      if (r) place(r);
      refresh();
      return ok;
    },
    hold(id, on) { const x = find(id); if (x) x.r.line.hold(x.t.i, on); },
    // the visitor's own bench end is theirs while they ride: that bench is not emptied or filled
    riding(id, on) { const x = find(id); if (x) x.r.ridden[on ? 'add' : 'delete'](x.t); },
    controls: () => ({ name: 'grip', taken: 'You have the grip lever', back: 'The gripman takes the grip back' }),
    drive(id, on) { const x = find(id); if (x) x.r.line.drive(x.t.i, on); refresh(); },
    throttle(id, f) { const x = find(id); if (x) x.r.line.throttle(x.t.i, f); },
  };
  // T-4413's hand on the controls (transit-ride.js): take them, drive, hand them back
  service.driver = handOver(service, { seat: 'platform', pace: CRUISE_M_S });
  service.boarding = runs.map((r) => r.exchange); // for the shot tools and tests

  // ---- people: riders on the open benches and those stepping down and up, a gripman at each lever ----
  const gather = (what) => (eye, reach) => runs.flatMap((r) => r.exchange[what](eye, reach));
  const riders = gather('seated'), rising = gather('rising'), walkers = gather('walking'), waiting = gather('standing');
  const crewPool = [];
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
  return { meshes, service, riders, rising, walkers, waiting, crews, lines: runs.map((r) => r.line), runs,
    exchanges: runs.map((r) => r.exchange), watch: (camera) => view.look(camera) };
}
