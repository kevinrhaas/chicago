// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * alley-run-1893.js — T-4414: the Alley L's trains run into the fair over the Transportation
 * Annex.
 *
 * Kevin, 2026-12-18: "The Alley L and the Intramural railway both ran that day, but their cars
 * are parked and empty." The South Side Rapid Transit's twin tracks came in from Cottage Grove
 * (the scene's west edge) and ended over the Annex roof (Report, p. 360). Here each track has
 * its own train: a Baldwin Forney and three wooden coaches (the downtown terminal's train,
 * alley-train-1893.js), engine first into the stub, a stand at the platform while its riders
 * get off and on, then backing out the way it came and out of sight, until it comes again
 * (fair-line-1893.js `stubLine`). Every wheelset turns with the distance run.
 *
 * Board at either Annex platform and ride (the visitor stands on the last coach's open end
 * platform), or take the engine's throttle and hand it back to the engineer (the owner's rule,
 * 2026-12-18: everything boarded can be driven too, and a crewed one ridden).
 *
 * Reconstructed (liberty L-1893-rail-runs-4414): one train per track, the 90-second stand,
 * the riders, open windows and seats, the crew; the line's own timetable is not known.
 */
import * as THREE from 'three';
import { alleyTrain, alleyWheelset, ENGINE_AXLES, ENGINE_FRONT, coachAxles, coachCentre, coachSeats } from './alley-train-1893.js';
import { stubLine, handOver } from './fair-line-1893.js';

export const ALLEY_TRAIN = Object.freeze({ coaches: 3, coach_length_m: 14.02, coach_width_m: 2.64, coach_height_m: 3.81 });
const CRUISE_M_S = 10, STAND_S = 90, AWAY_S = 240, MARGIN = 4, CANOPY = 69;
const PLATFORM_X = 4.92, TAKEN = 0.35;
const deg = (de, dn) => ((Math.atan2(de, dn) * 180 / Math.PI) + 360) % 360;
function seeded(a, b = 0, c = 0) {
  let h = (Math.imul(a + 1, 73856093) ^ Math.imul(b + 7, 19349663) ^ Math.imul(c + 3, 83492791)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * `el`: fair-rail-1893.js's path of the line (s from the west edge to the stub's end);
 * `railAt(s)`: the rail head's height; `spacing(s)`: each track's offset from the line;
 * `material`: the rail's own.
 */
export function alleyRun({ el, railAt, spacing, material, light = false }) {
  const full = !light;
  const L = ALLEY_TRAIN.coach_length_m, C = ALLEY_TRAIN.coaches;
  const centres = Array.from({ length: C }, (_, j) => coachCentre(L, j));
  const trainLength = centres[C - 1] + L / 2 - ENGINE_FRONT + 0.3;
  const engineGeo = alleyTrain(ALLEY_TRAIN, full, { wheels: false, coaches: [], open: true });
  const coachGeo = alleyTrain(ALLEY_TRAIN, full, { wheels: false, engine: false, coaches: [0], open: true });
  const mesh = (geo, count, name) => {
    const m = new THREE.InstancedMesh(geo, material, count);
    m.name = 'context:fair:rail:' + name;
    m.castShadow = full; m.receiveShadow = true;
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    return m;
  };
  const TRACKS = [1, -1];
  const engines = mesh(engineGeo, TRACKS.length, 'alley-train');
  const coaches = mesh(coachGeo, TRACKS.length * C, 'alley-train-coaches');
  const wheelKinds = [
    { r: 0.55, driver: true, list: ENGINE_AXLES.filter((a) => a.driver), coach: false },
    { r: 0.37, driver: false, list: ENGINE_AXLES.filter((a) => !a.driver), coach: false },
    { r: 0.36, driver: false, list: coachAxles(L), coach: true },
  ].map((k) => ({ ...k, mesh: mesh(alleyWheelset(k.r, k.driver, full), TRACKS.length * k.list.length * (k.coach ? C : 1), 'alley-wheels') }));

  // ---- the two lines: one train each, half a round out of step ----
  const stopS = el.length - MARGIN;
  const lines = TRACKS.map((side, i) => {
    const mark = el.at(stopS - trainLength + 4);
    const off = side * PLATFORM_X;
    const stop = {
      id: 'alley:annex:' + (side > 0 ? 'south' : 'north'), s: stopS, end: true, dwell: STAND_S,
      name: 'Jackson Park terminal · Alley L, ' + (side > 0 ? 'south' : 'north') + ' platform',
      e: mark.e + mark.x * off, n: mark.n - mark.z * off, y: railAt(el.length) - 0.1318 + 0.73, raised: true,
      yaw_deg: deg(-mark.x * side, mark.z * side),
    };
    return { side, stop, line: stubLine({ length: el.length, stops: [stop], train: trainLength, cruise: CRUISE_M_S,
      accel: 0.45, brake: 0.65, dwell: STAND_S, away: AWAY_S, margin: MARGIN - 0.5, phase: i * 330 }) };
  });

  // ---- placing: each vehicle from two points on its track ----
  const A = new THREE.Vector3(), B = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(),
    Z = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3();
  const m4 = new THREE.Matrix4(), w4 = new THREE.Matrix4(), turn = new THREE.Matrix4(), hide = new THREE.Matrix4().makeScale(0, 0, 0);
  function trackPoint(out, side, s) {
    // past the west edge the line runs on straight, out of the scene
    const back = Math.min(0, s), p = el.at(Math.max(0, Math.min(el.length, s))), off = spacing(p.s) * side;
    return out.set(p.e + p.x * off + p.z * back, railAt(p.s), -(p.n - p.z * off + p.x * back));
  }
  /** The frame of a vehicle whose local z0 and z1 stand on the track: +z away from the buffer. */
  function frame(out, side, sFront, z0, z1, zOrigin = 0) {
    trackPoint(A, side, sFront - (z0 - ENGINE_FRONT));
    trackPoint(B, side, sFront - (z1 - ENGINE_FRONT));
    Z.subVectors(B, A).normalize();
    X.crossVectors(up, Z).normalize();
    Y.crossVectors(Z, X);
    P.copy(A).addScaledVector(Z, zOrigin - z0);
    return out.makeBasis(X, Y, Z).setPosition(P);
  }
  const frames = lines.map(() => ({ engine: new THREE.Matrix4(), coaches: centres.map(() => new THREE.Matrix4()), shown: false }));
  function place() {
    const n = wheelKinds.map(() => 0);
    lines.forEach(({ side, line }, i) => {
      const t = line.trains[0], f = frames[i];
      f.shown = !t.gone;
      if (t.gone) {
        engines.setMatrixAt(i, hide);
        for (let j = 0; j < C; j++) coaches.setMatrixAt(i * C + j, hide);
        wheelKinds.forEach((k, w) => { for (let q = 0; q < k.list.length * (k.coach ? C : 1); q++) k.mesh.setMatrixAt(n[w]++, hide); });
        return;
      }
      frame(f.engine, side, t.s, 2.2, 9.6);
      engines.setMatrixAt(i, f.engine);
      centres.forEach((c, j) => {
        frame(f.coaches[j], side, t.s, c - L / 2 + 2.53, c + L / 2 - 2.53, c);
        coaches.setMatrixAt(i * C + j, f.coaches[j]);
      });
      // positive roll runs toward the buffer (local -z): the wheel's top goes that way too
      wheelKinds.forEach((k, w) => {
        const spin = -t.roll / k.r;
        const bodies = k.coach ? f.coaches : [f.engine];
        for (const body of bodies) for (const a of k.list) {
          turn.makeRotationX(spin);
          w4.makeTranslation(0, k.r, a.z).multiply(turn);
          k.mesh.setMatrixAt(n[w]++, m4.multiplyMatrices(body, w4));
        }
      });
    });
    for (const m of [engines, coaches, ...wheelKinds.map((k) => k.mesh)]) m.instanceMatrix.needsUpdate = true;
  }

  // ---- the fair transit service (fair-transit-1933.js) ----
  const ids = lines.map((l) => 'alley:' + (l.side > 0 ? 'south' : 'north'));
  const index = (id) => ids.indexOf(id);
  const local = new THREE.Vector3();
  function worldOf(m, x, y, z) {
    local.set(x, y, z).applyMatrix4(m);
    return { e: local.x, n: -local.z, y: local.y };
  }
  function record(i) {
    const { line, stop } = lines[i], t = line.trains[0], f = frames[i];
    const driven = t.driven;
    // riding: standing on the last coach's open end platform, looking out over it; driving: the
    // engineer's place on the right of the cab
    const last = f.coaches[C - 1];
    const s = driven ? worldOf(f.engine, -0.6, 1.35, 7.0) : worldOf(last, 0, 0.82, L / 2 - 0.55);
    const ahead = driven ? worldOf(f.engine, -0.6, 1.35, 6.0) : worldOf(last, 0, 0.82, L / 2 + 0.45);
    const heading = deg(ahead.e - s.e, ahead.n - s.n);
    const nose = worldOf(f.engine, 0, 0, 0), tail = worldOf(last, 0, 0, L / 2);
    const way = t.dir < 0 ? deg(tail.e - nose.e, tail.n - nose.n) : deg(nose.e - tail.e, nose.n - tail.n);
    const mid = worldOf(f.coaches[0], 0, 0, 0);
    const at = t.at && t.v === 0 && !t.gone ? stop : null;
    return {
      id: ids[i], name: 'Alley L', word: 'Alley L train', speed: t.v, stop: at,
      nextStop: t.dir > 0 && !t.gone ? stop : null, halfWidth: 1.32, seated: false,
      e: s.e, n: s.n, y: s.y, heading, travel: way, end: t.gone,
      body: { e: mid.e, n: mid.n, y: mid.y, length: trainLength }, height: 3.9,
    };
  }
  let current = [];
  const refresh = () => { place(); current = lines.map((_, i) => record(i)).filter((r) => !r.end || riding.has(r.id)); };
  const riding = new Set();
  refresh();
  const service = {
    stops: lines.map((l) => l.stop),
    routes: [],
    cars: () => current,
    update(dt) { for (const l of lines) l.line.update(dt); refresh(); },
    waitFor(id) {
      const l = lines.find((x) => x.stop.id === id);
      const ok = l ? l.line.waitFor(id) : false;
      refresh();
      return ok;
    },
    hold(id, on) { lines[index(id)]?.line.hold(0, on); },
    riding(id, on) { if (on) riding.add(id); else riding.delete(id); },
    controls: () => ({ name: 'throttle', taken: 'You have the engine’s throttle', back: 'The engineer takes the throttle back' }),
    drive(id, on) { lines[index(id)]?.line.drive(0, on); refresh(); },
    throttle(id, f) { lines[index(id)]?.line.throttle(0, f); },
  };
  // T-4413's hand on the controls (transit-ride.js): take them, drive, hand them back
  service.driver = handOver(service, { seat: 'cab' });

  // ---- the people aboard: riders on the cross seats, the engineer and fireman in the cab ----
  const seats = coachSeats(L);
  const riderPool = [], crewPool = [], l4 = new THREE.Matrix4();
  function riders(eye, reach = Infinity) {
    let n = 0;
    lines.forEach((ln, i) => {
      const f = frames[i];
      if (!f.shown) return;
      f.coaches.forEach((cm, j) => {
        local.setFromMatrixPosition(cm);
        if (eye && Math.hypot(local.x - eye.e, -local.z - eye.n) > reach) return;
        seats.forEach((z, k) => [-1.05, -0.55, 0.55, 1.05].forEach((x, q) => {
          if (seeded(i * 7 + j, k, q) >= TAKEN) return;
          const item = riderPool[n] ?? (riderPool[n] = { m: new THREE.Matrix4(), i: 0 });
          // the back edge of the seat, facing the engine (-z)
          l4.makeRotationY(Math.PI).setPosition(x, 1.245, z + 0.2);
          item.m.multiplyMatrices(cm, l4);
          item.i = Math.floor(seeded(q, k, j + i * 5) * 997);
          n++;
        }));
      });
    });
    return riderPool.slice(0, n);
  }
  function crews(eye, reach = Infinity) {
    let n = 0;
    lines.forEach((ln, i) => {
      const f = frames[i];
      if (!f.shown) return;
      local.setFromMatrixPosition(f.engine);
      if (eye && Math.hypot(local.x - eye.e, -local.z - eye.n) > reach) return;
      const t = ln.line.trains[0];
      // the engineer on the right, stepped back while the visitor has the throttle; the fireman left
      for (const [x, z] of [[t.driven ? -0.15 : -0.6, t.driven ? 7.7 : 7.0], [0.6, 7.3]]) {
        const item = crewPool[n] ?? (crewPool[n] = { m: new THREE.Matrix4(), i: 3 });
        l4.makeRotationY(Math.PI).setPosition(x, 1.35, z);
        item.m.multiplyMatrices(f.engine, l4);
        item.i = 3; n++;
      }
    });
    return crewPool.slice(0, n);
  }
  return {
    meshes: [engines, coaches, ...wheelKinds.map((k) => k.mesh)],
    service, lines: lines.map((l) => l.line), riders, crews, frames, trainLength,
    platforms: lines.map(({ side }) => ({ x: side * PLATFORM_X, length: CANOPY })),
  };
}
