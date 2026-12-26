// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * intramural-run-1893.js — T-4414: the Intramural Railway's trains run the loop.
 *
 * Kevin, 2026-12-18: "Looks like a train but not moving", then "the Intramural railway ... ran
 * that day, but their cars are parked and empty". The four-car electric trains now run the
 * whole circuit: south on the east track (+1.83 m), round the south balloon loop, north on the
 * west track, round the north loop, calling at all eleven stations each way, a dwell at each,
 * never nearer the train ahead than a block (fair-line-1893.js `loopLine`). Each car follows
 * the track by its two trucks, and its eight wheelsets turn with the distance run. Riders sit
 * on the cross benches (fair-figures-1893.js) and a motorman stands at the controller on the
 * leading platform.
 *
 * Board at any station (the fair transit layer, fair-transit-1933.js, offers the platform's
 * stop), ride with the motorman, or take his controller and hand it back (the owner's rule,
 * 2026-12-18: "everything you could board or drive you should be able to do both").
 *
 * The 1893 report gives the trains, their cars and the 3.11-mile double line; the number in
 * service at once (EIGHT here), the speed (about 25 mph between stations) and the 20-second
 * stops are reconstructions (liberty L-1893-rail-runs-4414).
 */
import * as THREE from 'three';
import { insideDeck } from './deck-surface.js';
import { sculpture } from './basin-mesh.js';
import { drawTrain, drawWheelset, drawGateLeaf, axlesOf, WHEEL_R, CAR_PITCH, BENCHES, SEAT_Y, SEAT_X, BAYS, BAY_STEP,
  GATE_X, GATE_TRAVEL } from './intramural-train-1893.js';
import { loopLine, handOver } from './fair-line-1893.js';
import { createExchange, viewOf } from './fair-boarding-1893.js';

export const TRAINS = 8, CARS = 4, CRUISE_M_S = 11, DWELL_S = 20;
const TRACK = 1.83, TRUCK = 4.672, FLOOR = 1.055, HALF_W = 1.3;
/** Nobody comes up or goes from a stair foot nearer than this that the visitor can see (m): past
 * it no rider is drawn at all (context.js REACH is at most 320 m). */
const SEEN_M = 400;
const ft = 0.3048;
const deg = (de, dn) => ((Math.atan2(de, dn) * 180 / Math.PI) + 360) % 360;

/** A seeded number in [0, 1) from integers. */
function seeded(a, b = 0, c = 0) {
  let h = (Math.imul(a + 1, 73856093) ^ Math.imul(b + 7, 19349663) ^ Math.imul(c + 3, 83492791)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * The circuit as one closed path: `at(u)` → { e, n, y (rail head), fe, fn (unit way of travel) }.
 * main: route(); north, south: its balloon loops (intramural-line-1893.js).
 */
export function circuit(main, north, south) {
  const Lm = main.length, Ls = south.length, Ln = north.length;
  const length = 2 * Lm + Ls + Ln;
  function at(u) {
    u = ((u % length) + length) % length;
    if (u < Lm) {
      const p = main.at(u);
      return { e: p.e + p.z * TRACK, n: p.n + p.x * TRACK, y: p.y, fe: p.x, fn: -p.z, s: u, side: 1 };
    }
    u -= Lm;
    if (u < Ls) {
      const p = south.at(Ls - u);
      return { e: p.e, n: p.n, y: p.y, fe: -p.x, fn: p.z, side: 0 };
    }
    u -= Ls;
    if (u < Lm) {
      const p = main.at(Lm - u);
      return { e: p.e - p.z * TRACK, n: p.n - p.x * TRACK, y: p.y, fe: -p.x, fn: p.z, s: Lm - u, side: -1 };
    }
    u -= Lm;
    const p = north.at(Math.min(u, Ln));
    return { e: p.e, n: p.n, y: p.y, fe: p.x, fn: -p.z, side: 0 };
  }
  /** The circuit position of chainage s on the main line, side +1 (going south) or -1 (north). */
  const onMain = (s, side) => (side > 0 ? s : Lm + Ls + (Lm - s));
  return { at, length, onMain, Lm };
}

/**
 * Build the running trains. `stations`: drawStations' list ({ site, s, start, end, point });
 * `material`: the rail's own. Returns { meshes, service, update(dt), riders(), crews() }.
 */
export function intramuralRun({ main, north, south, stations, decks, light, material, ground }) {
  const track = circuit(main, north, south);
  const trainLength = CARS * CAR_PITCH;
  // A stop each way at each station: the train centred on the platform, the head half a train on.
  const stops = [], platforms = new Map();
  for (const st of stations) {
    for (const side of [1, -1]) {
      const u = track.onMain(st.s + side * trainLength / 2, side);
      // The stop's public mark: on the platform, beside the visitor's car (the second).
      const seatS = st.s + side * (trainLength / 2 - 1.5 * CAR_PITCH);
      const p = main.at(seatS);
      const mid = 4.825;
      // Station sections measure positive offsets to the right. The
      // circuit measures its track offset to the left.
      const deck = decks.find(d => d.id === `intramural:${st.site}:platform:${-side}`);
      const stop = { id: `intramural:${st.site}:${side > 0 ? 'south' : 'north'}`, u, side,
        name: `${st.site} · Intramural ${side > 0 ? 'southbound' : 'northbound'}`,
        e: p.e + p.z * mid * side, n: p.n + p.x * mid * side, y: deck.y, raised: true,
        yaw_deg: deg(-side * p.z, -side * p.x) };
      stops.push(stop);
      platforms.set(stop, deck);
    }
  }
  const line = loopLine({ length: track.length, stops, trains: TRAINS, train: trainLength, cruise: CRUISE_M_S,
    accel: 0.65, brake: 0.85, dwell: DWELL_S, gap: 45, start: 37 });
  // Warm the line so the trains are spread through their timetable, not standing at once.
  line.update(2); for (let i = 0; i < 240; i++) line.update(2);

  // The stock: one body each kind, the wheelsets on their own (they turn).
  // The platform side's gates are drawn apart (they slide back while a train stands).
  const make = (car) => { const g = sculpture(); drawTrain(g, light, { car, wheels: false, gates: false }); return g.geometry(); };
  const wheels = sculpture(); drawWheelset(wheels, light);
  const leaf = sculpture(); drawGateLeaf(leaf, light);
  const motor = new THREE.InstancedMesh(make('motor'), material, TRAINS);
  const trailer = new THREE.InstancedMesh(make('trailer'), material, TRAINS * (CARS - 1));
  const wheelsets = new THREE.InstancedMesh(wheels.geometry(), material, TRAINS * CARS * 8);
  const gates = new THREE.InstancedMesh(leaf.geometry(), material, TRAINS * CARS * BAYS.length);
  motor.name = 'context:fair:rail:intramural-train';
  trailer.name = 'context:fair:rail:intramural-train-trailers';
  wheelsets.name = 'context:fair:rail:intramural-wheels';
  gates.name = 'context:fair:rail:intramural-gates';
  for (const m of [motor, trailer, wheelsets, gates]) {
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.castShadow = !light; m.receiveShadow = true; m.frustumCulled = false;
  }

  const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const m4 = new THREE.Matrix4(), w4 = new THREE.Matrix4(), l4 = new THREE.Matrix4(), turn = new THREE.Matrix4();
  const carFrames = []; // [train][car] -> { m: Matrix4, e, n, y, yaw }
  for (let i = 0; i < TRAINS; i++) carFrames.push(Array.from({ length: CARS }, () => ({ m: new THREE.Matrix4(), e: 0, n: 0, y: 0, yaw: 0, fe: 0, fn: 1 })));
  // Who sits where: each train's benches seeded, about three in ten seats taken, the visitor's
  // own seat (car 2, the front bench facing forward, the platform side) always left free.
  const seatsOf = [];
  const VISITOR_CAR = 1;
  const visitorBench = BENCHES.filter((b) => b.face > 0).reduce((a, b) => (b.z > a.z ? b : a));
  for (let i = 0; i < TRAINS; i++) {
    const list = [];
    for (let c = 0; c < CARS; c++) BENCHES.forEach((b, k) => SEAT_X.forEach((x, j) => {
      if (c === VISITOR_CAR && b === visitorBench && j < 2) return; // local x = -SEAT_X: the left, as seatOf
      if (seeded(i, c * 64 + k, j) < 0.3) list.push({ c, x, z: b.z, face: b.face, i: Math.floor(seeded(j, k, c + i * 7) * 997) });
    }));
    seatsOf.push(list);
  }

  /** Car `c` of a train whose head stands at circuit position `u`: its frame into `f`. */
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  function frameAt(u, c, f) {
    const uc = u - (c + 0.5) * CAR_PITCH;
    const a = track.at(uc + TRUCK), b = track.at(uc - TRUCK);
    const de = a.e - b.e, dn = a.n - b.n, len = Math.hypot(de, dn) || 1;
    f.e = (a.e + b.e) / 2; f.n = (a.n + b.n) / 2; f.y = (a.y + b.y) / 2; f.fe = de / len; f.fn = dn / len;
    // local +z leads: world forward (de, -dn) in (x, z)
    f.yaw = Math.atan2(de, -dn);
    const pitch = Math.atan2(a.y - b.y, len);
    q.setFromEuler(euler.set(-pitch, f.yaw, 0, 'YXZ'));
    f.m.compose(pos.set(f.e, f.y, -f.n), q, one);
    return f;
  }
  let exchange = null;
  function place() {
    let nT = 0, nW = 0, nG = 0;
    for (const t of line.trains) {
      const frames = carFrames[t.i];
      const open = exchange ? exchange.gateOf(t) : 0;
      for (let c = 0; c < CARS; c++) {
        const f = frameAt(t.u, c, frames[c]);
        if (c === 0) motor.setMatrixAt(t.i, f.m);
        else trailer.setMatrixAt(nT++, f.m);
        const roll = t.roll / WHEEL_R;
        for (const z of axlesOf(c === 0)) {
          turn.makeRotationX(roll);
          l4.makeTranslation(0, WHEEL_R, z).multiply(turn);
          w4.multiplyMatrices(f.m, l4);
          wheelsets.setMatrixAt(nW++, w4);
        }
        // the gates slide back toward the car's head, eased at both ends
        const slide = GATE_TRAVEL * (open * open * (3 - 2 * open));
        for (const z of BAYS) {
          l4.makeTranslation(GATE_X, 0, z + slide);
          w4.multiplyMatrices(f.m, l4);
          gates.setMatrixAt(nG++, w4);
        }
      }
    }
    motor.count = TRAINS; trailer.count = nT; wheelsets.count = nW; gates.count = nG;
    for (const m of [motor, trailer, wheelsets, gates]) m.instanceMatrix.needsUpdate = true;
  }

  // ---- the fair transit service (fair-transit-1933.js) ----
  const ids = line.trains.map((t) => 'intramural:' + t.i);
  const index = (id) => ids.indexOf(id);
  function seatOf(t) {
    const f = carFrames[t.i][t.driven ? 0 : VISITOR_CAR];
    // driving: the motorman's place on the leading platform; riding: the front bench, platform side
    const [x, z] = t.driven ? [0.18, 6.35] : [0.59, visitorBench.z + 0.05];
    const le = f.fe, ln = f.fn; // forward (e, n)
    const re = ln, rn = -le;     // the right of the way the car leads
    // car local x is to the car's left looking +z in three's frame; the world point:
    const e = f.e + le * z - re * x, n = f.n + ln * z - rn * x;
    return { e, n, y: f.y + FLOOR, heading: deg(le, ln) };
  }
  const nextOf = (t) => line.stops[t.next] ?? null;
  function record(t) {
    const s = seatOf(t), f = carFrames[t.i][1], own = carFrames[t.i][VISITOR_CAR];
    const at = t.at && t.v === 0 ? t.at : null;
    return {
      id: ids[t.i], name: 'Intramural Railway', word: 'Intramural train', speed: t.v,
      stop: at, nextStop: nextOf(t), halfWidth: HALF_W, seated: !t.driven,
      e: s.e, n: s.n, y: s.y, heading: s.heading, travel: s.heading,
      body: { e: f.e, n: f.n, y: f.y, length: trainLength }, height: 2.4,
      floor: t.driven ? null : { plan: 'intramural', length: visitorBench.z + 0.32, e: own.e, n: own.n, y: own.y + FLOOR, heading: s.heading },
    };
  }
  // ---- riders stepping off and on (fair-boarding-1893.js) ----
  const doors = [];
  for (let c = 0; c < CARS; c++) BAYS.forEach((z) => doors.push({ c, z }));
  const doorOf = (c, z) => c * BAYS.length + Math.round(z / BAY_STEP + 3);
  const visitorDoor = doorOf(VISITOR_CAR, visitorBench.z);
  const seats = seatsOf.map((list) => {
    const slots = [];
    for (let c = 0; c < CARS; c++) BENCHES.forEach((b, k) => SEAT_X.forEach((x, j) => {
      if (c === VISITOR_CAR && b === visitorBench && j < 2) return;
      const who = list.find((r) => r.c === c && r.z === b.z && r.x === x)?.i ?? -1;
      slots.push({ c, door: doorOf(c, b.z), x: -x, z: b.z - b.face * 0.19, face: b.face, who });
    }));
    return slots;
  });
  // Where people wait, by each stop and gate: in the car's frame at the stop, two either side of
  // the gate's line and one behind, on the platform's inner half. No gate where a canopy post
  // stands in its way or past the platform's end.
  const stopFrames = line.stops.map((st) => Array.from({ length: CARS }, (_, c) => frameAt(st.u, c, { m: new THREE.Matrix4() })));
  // T-4565. Leave the map pin and exit beside car two. The whole
  // curved platform can board, including the stair end at Mount Vernon.
  function boardAt(stop, e, n, groundY) {
    const deck = platforms.get(stop);
    if (!Number.isFinite(groundY) || Math.abs(groundY - deck.y) > .25 ||
        !insideDeck(e, n, deck.pts)) return null;
    // First half of the deck outline follows the track. Use the closest
    // point along that edge for Interact, even before the train arrives.
    let best = Infinity, x, y;
    for (let i = 1; i < deck.pts.length / 2; i++) {
      const [a,b] = deck.pts[i-1], [c,d] = deck.pts[i];
      const de = c-a, dn = d-b;
      const t = Math.max(0,Math.min(1,((e-a)*de+(n-b)*dn)/(de*de+dn*dn)));
      const pe = a+t*de, pn = b+t*dn, dist = Math.hypot(pe-e,pn-n);
      if (dist < best) { best = dist; x = pe; y = pn; }
    }
    // A click at the rear must hit the rear car, not an elongated
    // rectangle centred on the reserved visitor seat in the second car.
    const cars = stopFrames[line.stops.indexOf(stop)];
    const distance = f => Math.hypot(f.e-e,f.n-n);
    const f = cars.reduce((a,b) => distance(a) < distance(b) ? a : b);
    return { e:x, n:y, from:{e,n,y:groundY},
      hit:{e:f.e,n:f.n,y:f.y+FLOOR,yaw:f.yaw,width:2*HALF_W,length:CAR_PITCH,height:2.4} };
  }
  const PLATFORM = { span: 58, bays: 12 };
  const spots = line.stops.map((st, k) => {
    const station = stations.find((s) => st.id.startsWith(`intramural:${s.site}:`));
    if (!station) return null;
    const side = st.side;
    return doors.map((d, n) => {
      const sc = station.s + side * (trainLength / 2 - (d.c + 0.5) * CAR_PITCH) + side * d.z;
      if (sc < station.start + 0.9 || sc > station.start + PLATFORM.span - 0.9) return null;
      const pitch = PLATFORM.span / PLATFORM.bays;
      const post = Math.abs(((sc - station.start) % pitch + pitch) % pitch);
      if (Math.min(post, pitch - post) < 0.55) return null;
      return [[2.15, -0.55], [2.15, 0.55], [2.85, 0]].map(([x, dz], j) =>
        ({ x, z: d.z + dz, who: seeded(k * 53 + n, j, 11) < 0.3 ? Math.floor(seeded(n, k, j + 5) * 997) : -1 }));
    });
  });
  // The way down from each stop's platform: its own flight (intramural-stations-1893.js), the one
  // on the platform's side of the train whose head is on the platform's middle; and the places a
  // few metres on from its foot where one who came down stands a moment, or one coming up is first
  // met. No way down (the Administration perron's stair serves the passage, not a platform end):
  // those who get off wait on the platform for a later train.
  const awayV = new THREE.Vector3(), awayInv = new THREE.Matrix4();
  // A terminal platform with no stair of its own (Administration's far side): up its overpass,
  // over the running lines, down to the other platform, out across it to the perron and along
  // the perron to its stair.
  function overAway(k, station) {
    const fls = station?.flights ?? [];
    const perron = fls.find((fl) => fl.from);
    if (!perron) return null;
    awayInv.copy(stopFrames[k][1].m).invert();
    const loc = (p) => awayV.set(p.e, p.y, -p.n).applyMatrix4(awayInv).clone();
    const over = fls.filter((fl) => fl.id.endsWith(':overpass')).map((fl) => ({ fl, foot: loc(fl.foot) }));
    const own = over.find((o) => o.foot.x > 1.5 && o.foot.x < 5 && Math.abs(o.foot.y - FLOOR) < 0.5);
    const other = over.find((o) => o !== own);
    if (!own || !other) return null;
    const from = loc(perron.from), out = Math.sign(from.x - other.foot.x) * 0.6;
    awayV.set(other.foot.x + out, other.foot.y, other.foot.z).applyMatrix4(stopFrames[k][1].m);
    const across = { e: awayV.x, n: -awayV.z, y: awayV.y };
    const { foot } = perron;
    const de = foot.e - perron.head.e, dn = foot.n - perron.head.n, l = Math.hypot(de, dn) || 1, ue = de / l, un = dn / l;
    // (a little farther out than the other platform's own people stand)
    const ends = [[6.6, -0.9], [6.6, 0], [6.6, 0.9], [7.8, -0.45], [7.8, 0.45]].map(([a, b]) => {
      const e = foot.e + ue * a + un * b, n = foot.n + un * a - ue * b;
      return { e, n, y: ground(e, n) };
    });
    return { head: own.fl.foot, via: [own.fl.head, other.fl.head, other.fl.foot, across, perron.from, perron.head],
      foot, ends, laneX: [3.6, 3.9, 4.2, 3.3] };
  }
  function awayOf(k) {
    const st = line.stops[k];
    const station = stations.find((s) => st.id.startsWith(`intramural:${s.site}:`));
    let best = null;
    for (const fl of station?.flights ?? []) {
      // the platform's own flight, or (at the terminal) the perron's, reached across the perron
      if (!fl.id.startsWith('platform:') && !fl.from) continue;
      const at = fl.from ?? fl.head;
      awayV.set(at.e, at.y, -at.n).applyMatrix4(awayInv.copy(stopFrames[k][1].m).invert());
      if (awayV.x < 1.5 || awayV.x > 5 || Math.abs(awayV.y - FLOOR) > 0.5) continue;
      if (!best || awayV.x < best.x) best = { fl, x: awayV.x };
    }
    if (!best) return overAway(k, station);
    const { foot } = best.fl, head = best.fl.from ?? best.fl.head, via = best.fl.from ? [best.fl.head] : [];
    const de = foot.e - head.e, dn = foot.n - head.n, l = Math.hypot(de, dn) || 1, ue = de / l, un = dn / l;
    const ends = [[4.2, -0.9], [4.2, 0], [4.2, 0.9], [5.4, -0.45], [5.4, 0.45]].map(([a, b]) => {
      const e = foot.e + ue * a + un * b, n = foot.n + un * a - ue * b;
      return { e, n, y: ground(e, n) };
    });
    // along the platform behind those waiting at the gates (2.15-2.85 m out), clear of the posts
    // (on the curve at Chicago Junction a line a little farther out clears those waiting)
    return { head, via, foot, ends, laneX: [3.6, 3.9, 4.2, 3.3] };
  }
  exchange = createExchange({
    trains: line.trains, stops: line.stops, doors, seats, spots, floor: FLOOR, seatY: SEAT_Y,
    gate: { inside: 1.0, outside: 1.85 },
    frameOf: (t, c) => carFrames[t.i][c].m,
    stopFrameOf: (k, c) => stopFrames[k][c].m,
    // the visitor's own bay stays as it is, whether or not they are aboard
    keep: (t, d) => d === visitorDoor,
    // only a train standing where it stopped by itself (one handed back short of the stop is not at the platform)
    standsAt: (t) => !!t.at && Math.abs(t.u - t.at.u) < 0.3,
    // down the station's stair into the fair, and up it: the flight at this platform's end
    away: (k) => awayOf(k),
    // trains about two-thirds full in the season's afternoons (reconstructed)
    seatCap: 0.66,
  });

  let current = [];
  const service = {
    stops: line.stops,
    boardAt,
    visitorSeat() {
      const train = line.trains.find(t => t.visitor);
      return train ? current[train.i] : null;
    },
    routes: [],
    cars: () => current,
    update(dt) { line.update(dt); exchange.update(dt); place(); current = line.trains.map(record); },
    waitFor(id) { exchange.settle(); const ok = line.waitFor(id); place(); current = line.trains.map(record); return ok; },
    hold(id, on) { line.hold(index(id), on); },
    riding(id, on) { const t = line.trains[index(id)]; if (t) t.visitor = !!on; },
    controls: () => ({ name: 'controller', taken: 'You have the motorman’s controller', back: 'The motorman takes the controller back' }),
    drive(id, on) { line.drive(index(id), on); current = line.trains.map(record); },
    throttle(id, f) { line.throttle(index(id), f); },
  };
  // T-4413's hand on the controls (transit-ride.js): take them, drive, hand them back
  service.driver = handOver(service, { seat: 'cab', pace: CRUISE_M_S });
  service.boarding = exchange; // the riders stepping off and on, for the tests and the shot tools
  place();
  current = line.trains.map(record);

  /** Riders this frame: [{ m, i }], the seated origin at the back edge of the seat, facing `face`. */
  const riders = (eye, reach) => exchange.seated(eye, reach);
  /** Those waiting on the platforms and turning on the spot; and those stepping (`f`, the frame). */
  const waiting = (eye, reach) => exchange.standing(eye, reach);
  const walkers = (eye, reach) => exchange.walking(eye, reach);
  const rising = (eye, reach) => exchange.rising(eye, reach);
  const crewPool = [];
  function crews(eye, reach = Infinity) {
    let n = 0;
    for (const t of line.trains) {
      const f = carFrames[t.i][0];
      if (eye && Math.hypot(f.e - eye.e, f.n - eye.n) > reach) continue;
      const item = crewPool[n] ?? (crewPool[n] = { m: new THREE.Matrix4(), i: 3 });
      // the motorman at the controller; stepped aside while the visitor drives
      l4.makeRotationY(0);
      l4.setPosition(t.driven ? 0.72 : -0.25, FLOOR + 0.02, 6.3);
      item.m.multiplyMatrices(f.m, l4);
      item.i = 3; n++;
    }
    return crewPool.slice(0, n);
  }
  // what the visitor can see now: nobody comes up or goes from the foot of a stair in view
  const view = viewOf(SEEN_M);
  exchange.watch(view.seen);
  const watch = (camera) => view.look(camera);
  return { meshes: [motor, trailer, wheelsets, gates], service, line, track, riders, crews, waiting, walkers, rising, exchange,
    carFrames, trainLength, spots, seats, doors, visitorDoor, watch };
}
