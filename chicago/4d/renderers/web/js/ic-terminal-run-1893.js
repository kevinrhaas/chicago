// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * ic-terminal-run-1893.js — T-4414: the Illinois Central's trains come into the Terminal Station.
 *
 * Kevin, 2026-12-18: "Terminal Station has 35 tracks and no trains." The Report (printed p. 140)
 * has the IC's express trains brought into the Terminal Station "soon after July 1st" (the fair
 * calendar's `ic_express_terminal`, from 3 July). Eight of its twenty-six terminating tracks each
 * have a train: a coal-burning 4-4-0 and tender with six coaches in the road's dark paint (the
 * 1871 stock, train-stock-1871.js, its drivers, rods and every wheelset turning with the run).
 * Each comes in from the south edge of the scene, engine first, to the stop block, stands while
 * its people get off and on, backs out the way it came and is gone a while (fair-line-1893.js
 * `stubLine`). The eight are on eight separate leads out of the fan, so no train ever meets
 * another. Four more tracks hold a standing set of coaches. Passengers wait on the platforms of
 * the running tracks; an engineer and fireman ride each cab.
 *
 * Board from the platform (the visitor stands on the last coach's open end platform) and ride
 * out with the crew, or take the engine's throttle and hand it back.
 *
 * Reconstructed (liberty L-1893-rail-runs-4414): which tracks, the consists, the livery, the stand
 * and the interval, the passengers' places; the IC's own working of the station is not drawn.
 */
import * as THREE from 'three';
import { DRIVER_R, GAUGE_HALF, DRIVERS_Z, LOCO, locoGeometry, tenderGeometry, coachGeometry, wheelsetGeometry,
  driverGeometry, sideRodGeometry, mainRodGeometry, crossheadGeometry, locoMotion, stockMaterial } from './train-stock-1871.js';
import { stubLine, handOver } from './fair-line-1893.js';

/** The running tracks (0-based in terminal_01..35, one per lead out of the fan) and the standing ones. */
export const RUNNING = Object.freeze([1, 4, 6, 9, 12, 18, 24, 30]);
export const STANDING = Object.freeze([15, 21, 27, 33]);
/** The platform pairs (terminal-sheds-1893.js `pairs`, one-based left member). */
const PAIRS = [1, 4, 6, 9, 11, 13, 15, 18, 21, 24, 27, 30, 33];
export const COACHES = 6;
const COACH_L = 16.4, GAP = 0.6, TENDER_L = 6.8, CRUISE_M_S = 8, STAND_S = 300, AWAY_S = 300, MARGIN = 2.2;
const BODY = '#4a3326', ENGINE = '#30332f';
const WAITING = 5;
const deg = (de, dn) => ((Math.atan2(de, dn) * 180 / Math.PI) + 360) % 360;
function seeded(a, b = 0) {
  let h = (Math.imul(a + 1, 73856093) ^ Math.imul(b + 7, 19349663)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Where each vehicle's middle stands behind the train's front (m), and its half-length. */
export function consist(coaches = COACHES) {
  const list = [{ kind: 'loco', d: LOCO.length / 2, half: LOCO.length / 2 }];
  let d = LOCO.length + 0.4;
  list.push({ kind: 'tender', d: d + TENDER_L / 2, half: TENDER_L / 2 });
  d += TENDER_L + GAP;
  for (let k = 0; k < coaches; k++) { list.push({ kind: 'coach', d: d + COACH_L / 2, half: COACH_L / 2 }); d += COACH_L + GAP; }
  return { list, length: d - GAP };
}

/**
 * `lines`: doc.fair_rail.lines; `path(points)`: fair-rail-1893.js's path; `ground(e, n)`;
 * `H`: the rail's height over its tie; `running`: whether the express trains come in today.
 */
export function icTerminalRun({ lines, path, ground, H, light = false, running = true }) {
  const terminals = lines.filter((l) => /^terminal_\d+$/.test(l.id));
  const liftOf = (id) => 0.115 + (lines.findIndex((l) => l.id === id) % 5) * 0.004;
  const { list: cars, length: trainLength } = consist();
  // A track out to the scene's edge: its own points, then the lead it joins (south), reversed so s
  // runs from the edge in to the stop block.
  function route(k) {
    const own = terminals[k].points, end = own.at(-1);
    let pts = own;
    const lead = terminals.find((l) => l !== terminals[k] && l.points.length > own.length
      && l.points.some((q) => Math.hypot(q[0] - end[0], q[1] - end[1]) < 0.5));
    if (lead) {
      const j = lead.points.findIndex((q) => Math.hypot(q[0] - end[0], q[1] - end[1]) < 0.5);
      pts = own.concat(lead.points.slice(j + 1));
    }
    return path([...pts].reverse());
  }
  const material = stockMaterial(new THREE.MeshStandardMaterial({ name: '1893_ic_trains', vertexColors: true, roughness: 0.78, metalness: 0.05 }));
  const mesh = (geo, count, name, shadow = !light) => {
    const m = new THREE.InstancedMesh(geo, material, Math.max(1, count));
    m.name = 'context:fair:rail:' + name; m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    return m;
  };
  const runs = running ? RUNNING : [];
  const nTrains = runs.length, nStand = STANDING.length;
  const locoGeo = locoGeometry({ fuel: 'coal' }), tenderGeo = tenderGeometry({ fuel: 'coal' }), coachGeo = coachGeometry({ length: COACH_L });
  const locos = mesh(locoGeo, nTrains, 'ic-engines');
  const tenders = mesh(tenderGeo, nTrains, 'ic-tenders');
  const coachMesh = mesh(coachGeo, (nTrains + nStand) * COACHES, 'ic-coaches');
  const axlesOf = { loco: (locoGeo.userData.axles ?? []).map((z, i) => ({ z, r: locoGeo.userData.axleR[i] })),
    tender: tenderGeo.userData.axles.map((z, i) => ({ z, r: tenderGeo.userData.axleR[i] })),
    coach: coachGeo.userData.axles.map((z, i) => ({ z, r: coachGeo.userData.axleR[i] })) };
  const perTrain = axlesOf.loco.length + axlesOf.tender.length + COACHES * axlesOf.coach.length;
  const wheelsets = mesh(wheelsetGeometry(), nTrains * perTrain + nStand * COACHES * axlesOf.coach.length, 'ic-wheelsets');
  const drivers = mesh(driverGeometry(), nTrains * 4, 'ic-drivers');
  const sideRods = mesh(sideRodGeometry(), nTrains * 2, 'ic-side-rods', false);
  const mainRods = mesh(mainRodGeometry(), nTrains * 2, 'ic-main-rods', false);
  const crossheads = mesh(crossheadGeometry(), nTrains * 2, 'ic-crossheads', false);
  const body = new THREE.Color(BODY), engine = new THREE.Color(ENGINE);
  for (let i = 0; i < nTrains; i++) { locos.setColorAt(i, engine); tenders.setColorAt(i, engine); }
  for (let i = 0; i < (nTrains + nStand) * COACHES; i++) coachMesh.setColorAt(i, body);
  for (const m of [wheelsets, drivers, sideRods, mainRods, crossheads]) for (let i = 0; i < m.count; i++) m.setColorAt(i, engine);

  // ---- the lines ----
  const platformOf = (k) => {
    const first = PAIRS.find((f) => f - 1 === k || f === k);
    return first == null ? null : [first - 1, first];
  };
  const tracks = runs.map((k, i) => {
    const r = route(k), lift = liftOf(terminals[k].id);
    const stopS = r.length - MARGIN;
    // the visitor's place on the platform: beside the last coach's end platform
    const [a, b] = platformOf(k), A = path(terminals[a].points), B = path(terminals[b].points);
    const dBack = MARGIN + trainLength - 3;
    const pa = A.at(dBack), pb = B.at(dBack);
    const floor = ground(A.at(0).e, A.at(0).n) + 0.295;
    const pe = (pa.e + pb.e) / 2, pn = (pa.n + pb.n) / 2, me = r.at(stopS - trainLength + 3);
    const stop = { id: 'ic:terminal:' + terminals[k].id, s: stopS, end: true, dwell: STAND_S,
      name: 'Terminal Station · track ' + (k + 1) + ' · Illinois Central', e: pe, n: pn, y: floor, raised: true,
      yaw_deg: deg(me.e - pe, me.n - pn) };
    const line = stubLine({ length: r.length, stops: [stop], train: trainLength, cruise: CRUISE_M_S, accel: 0.3,
      brake: 0.5, dwell: STAND_S, away: AWAY_S, margin: MARGIN - 0.3, phase: i * 157 + 40 });
    return { k, route: r, lift, stop, line, platform: { A, B, floor } };
  });

  // ---- frames from two points on the track (+z toward the stop block) ----
  const P0 = new THREE.Vector3(), P1 = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(),
    up = new THREE.Vector3(0, 1, 0), C = new THREE.Vector3();
  function trackPoint(out, r, lift, s) {
    const back = Math.min(0, s), p = r.at(Math.max(0, Math.min(r.length, s)));
    const e = p.e + p.z * back, n = p.n + p.x * back;
    return out.set(e, ground(p.e, p.n) + lift + H, -n);
  }
  function frameAt(out, r, lift, sMid, half) {
    const span = Math.min(half - 1, 6.25);
    trackPoint(P0, r, lift, sMid + span); trackPoint(P1, r, lift, sMid - span);
    Z.subVectors(P0, P1).normalize();
    X.crossVectors(up, Z).normalize();
    Y.crossVectors(Z, X);
    C.addVectors(P0, P1).multiplyScalar(0.5);
    return out.makeBasis(X, Y, Z).setPosition(C);
  }
  const hide = new THREE.Matrix4().makeScale(0, 0, 0), m4 = new THREE.Matrix4(), l4 = new THREE.Matrix4(), r4 = new THREE.Matrix4(),
    flipY = new THREE.Matrix4().makeRotationY(Math.PI);
  const frames = tracks.map(() => cars.map(() => new THREE.Matrix4()));
  const shown = tracks.map(() => false);
  const motion = locoMotion(0);
  let nW = 0;
  function wheels(m, list, roll) {
    for (const { z, r } of list) {
      l4.makeTranslation(0, r, z);
      if (r !== 0.42) l4.multiply(r4.makeScale(1, r / 0.42, r / 0.42));
      l4.multiply(r4.makeRotationX(roll / r));
      wheelsets.setMatrixAt(nW++, m4.multiplyMatrices(m, l4));
    }
  }
  // the standing sets: buffer end at the stop block, no engine
  const standFrames = STANDING.map((k) => {
    const r = route(k), lift = liftOf(terminals[k].id), stopS = r.length - MARGIN;
    return cars.filter((c) => c.kind === 'coach').map((c) => frameAt(new THREE.Matrix4(), r, lift, stopS - (c.d - LOCO.length - TENDER_L), c.half));
  });
  function place() {
    nW = 0;
    let nC = 0;
    tracks.forEach((tr, i) => {
      const t = tr.line.trains[0];
      shown[i] = !t.gone;
      cars.forEach((c, j) => {
        const f = frames[i][j];
        if (!t.gone) frameAt(f, tr.route, tr.lift, t.s - c.d, c.half);
        const m = t.gone ? hide : f;
        if (c.kind === 'loco') locos.setMatrixAt(i, m);
        else if (c.kind === 'tender') tenders.setMatrixAt(i, m);
        else coachMesh.setMatrixAt(nC++, m);
        if (t.gone) { for (let q = 0; q < axlesOf[c.kind].length; q++) wheelsets.setMatrixAt(nW++, hide); }
        else wheels(f, axlesOf[c.kind], t.roll);
      });
      // the drivers and the motion, where the run puts them
      const lf = frames[i][0];
      locoMotion(t.roll, motion);
      motion.sides.forEach((o, q) => {
        const s = o.s, xw = s * (GAUGE_HALF + 0.03);
        DRIVERS_Z.forEach((z, w) => {
          l4.makeTranslation(xw, DRIVER_R, z);
          if (s < 0) l4.multiply(flipY);
          l4.multiply(r4.makeRotationX(s > 0 ? o.a : -o.a));
          drivers.setMatrixAt(i * 4 + q * 2 + w, t.gone ? hide : m4.multiplyMatrices(lf, l4));
        });
        l4.makeTranslation(s * LOCO.sideX, o.pinY, o.pinZR);
        sideRods.setMatrixAt(i * 2 + q, t.gone ? hide : m4.multiplyMatrices(lf, l4));
        l4.makeTranslation(s * LOCO.mainX, LOCO.cylY, o.zc).multiply(r4.makeRotationX(-o.tilt));
        mainRods.setMatrixAt(i * 2 + q, t.gone ? hide : m4.multiplyMatrices(lf, l4));
        l4.makeTranslation(s * LOCO.cylX, LOCO.cylY, o.zc);
        crossheads.setMatrixAt(i * 2 + q, t.gone ? hide : m4.multiplyMatrices(lf, l4));
      });
    });
    for (const set of standFrames) for (const f of set) { coachMesh.setMatrixAt(nC++, f); wheels(f, axlesOf.coach, 0); }
    for (const m of [locos, tenders, coachMesh, wheelsets, drivers, sideRods, mainRods, crossheads]) m.instanceMatrix.needsUpdate = true;
  }
  place();
  for (const m of [locos, tenders, coachMesh, wheelsets, drivers, sideRods, mainRods, crossheads]) if (m.instanceColor) m.instanceColor.needsUpdate = true;

  // ---- the fair transit service ----
  const ids = tracks.map((tr) => 'ic:' + terminals[tr.k].id);
  const index = (id) => ids.indexOf(id);
  const v = new THREE.Vector3();
  const worldOf = (m, x, y, z) => { v.set(x, y, z).applyMatrix4(m); return { e: v.x, n: -v.z, y: v.y }; };
  function record(i) {
    const tr = tracks[i], t = tr.line.trains[0], f = frames[i];
    const last = f[cars.length - 1], loco = f[0];
    const s = t.driven ? worldOf(loco, -0.55, LOCO.floorY, -3.9) : worldOf(last, 0, 1.25, -COACH_L / 2 + 0.45);
    const look = t.driven ? worldOf(loco, -0.55, LOCO.floorY, -2.9) : worldOf(last, 0, 1.25, -COACH_L / 2 - 0.55);
    const front = worldOf(loco, 0, 0, 0), rear = worldOf(last, 0, 0, 0);
    const way = t.dir < 0 ? deg(rear.e - front.e, rear.n - front.n) : deg(front.e - rear.e, front.n - rear.n);
    const mid = worldOf(f[Math.min(4, cars.length - 1)], 0, 0, 0);
    const at = t.at && t.v === 0 && !t.gone ? tr.stop : null;
    return { id: ids[i], name: 'Illinois Central', word: 'Illinois Central train', speed: t.v, stop: at,
      nextStop: t.dir > 0 && !t.gone ? tr.stop : null, halfWidth: 1.5, seated: false,
      e: s.e, n: s.n, y: s.y, heading: deg(look.e - s.e, look.n - s.n), travel: way, end: t.gone,
      body: { e: mid.e, n: mid.n, y: mid.y, length: trainLength }, height: 4.2 };
  }
  let current = [];
  const riding = new Set();
  const refresh = () => { place(); current = tracks.map((_, i) => record(i)).filter((r) => !r.end || riding.has(r.id)); };
  refresh();
  const service = {
    stops: tracks.map((tr) => tr.stop),
    routes: [],
    cars: () => current,
    update(dt) { for (const tr of tracks) tr.line.update(dt); refresh(); },
    waitFor(id) { const tr = tracks.find((x) => x.stop.id === id); const ok = tr ? tr.line.waitFor(id) : false; refresh(); return ok; },
    hold(id, on) { tracks[index(id)]?.line.hold(0, on); },
    riding(id, on) { if (on) riding.add(id); else riding.delete(id); },
    controls: () => ({ name: 'throttle', taken: 'You have the engine’s throttle', back: 'The engineer takes the throttle back' }),
    drive(id, on) { tracks[index(id)]?.line.drive(0, on); refresh(); },
    throttle(id, f) { tracks[index(id)]?.line.throttle(0, f); },
  };
  // T-4413's hand on the controls (transit-ride.js): take them, drive, hand them back
  service.driver = handOver(service, { seat: 'cab' });

  // ---- people: the engine crews, and passengers waiting on the running tracks' platforms ----
  const crewPool = [];
  const waiting = tracks.flatMap((tr, i) => Array.from({ length: WAITING }, (_, q) => {
    const d = MARGIN + 12 + (trainLength - 20) * seeded(i, q), a = tr.platform.A.at(d), b = tr.platform.B.at(d);
    const across = (seeded(q, i + 9) - 0.5) * 0.8;
    const e = (a.e + b.e) / 2 + (b.e - a.e) * across / 2, n = (a.n + b.n) / 2 + (b.n - a.n) * across / 2;
    // facing the track the train comes in on (a), turned a little each
    // (a figure's +z faces: world (sin y, cos y) is (e, -n))
    const yaw = Math.atan2(a.e - e, -(a.n - n)) + (seeded(i + 3, q) - 0.5) * 1.2;
    const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(e, tr.platform.floor, -n);
    return { m, i: Math.floor(seeded(q, i) * 997), e, n };
  }));
  function crews(eye, reach = Infinity) {
    let n = 0;
    tracks.forEach((tr, i) => {
      if (!shown[i]) return;
      const lf = frames[i][0], t = tr.line.trains[0];
      v.setFromMatrixPosition(lf);
      if (eye && Math.hypot(v.x - eye.e, -v.z - eye.n) > reach) return;
      for (const [x, z] of [[t.driven ? -0.1 : -0.55, t.driven ? -4.4 : -3.9], [0.55, -4.1]]) {
        const item = crewPool[n] ?? (crewPool[n] = { m: new THREE.Matrix4(), i: 3 });
        l4.makeTranslation(x, LOCO.floorY, z);
        item.m.multiplyMatrices(lf, l4);
        item.i = 3; n++;
      }
    });
    const out = crewPool.slice(0, n);
    for (const w of waiting) if (!eye || Math.hypot(w.e - eye.e, w.n - eye.n) <= reach) out.push(w);
    return out;
  }
  return {
    meshes: [locos, tenders, coachMesh, wheelsets, drivers, sideRods, mainRods, crossheads],
    service, lines: tracks.map((t) => t.line), routes: tracks.map((t) => t.route), crews, riders: () => [], frames, trainLength,
  };
}
