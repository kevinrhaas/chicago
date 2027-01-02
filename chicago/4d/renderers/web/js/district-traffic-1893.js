// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * district-traffic-1893.js — wagons, street cars and trains of the 1893 city districts (T-4935).
 *
 * The district's `traffic` (tools/build_district_contexts_1893.py) lays everything out in the
 * plan's own metres. This module turns it into the scene's, and runs it on what the city already had:
 *
 *   horses and wagons   horse-railway-1871.js: the driven horses, harness, reins, drivers on their
 *                       seats, wheels that roll, pictures of the far ones so that none pops in.
 *                       Its track builder also lays the street railway's rails.
 *   trains              trains-1871.js: engines, coaches and freight cars with turning wheels, rods
 *                       and smoke. It runs the electric cars of 63rd Street too, on their own wires.
 *   men at the controls humans.js figures, standing at the controller and the throttle.
 *
 * What this module adds is the street itself: the trolley wires, the crossing gates, which come
 * down before a train, and the give and take. Wagons and street cars wait at the gates, behind each
 * other, and for anyone on foot in front of them.
 *
 * Which cars ran, and what is a guess: L-1893-district-transport-4935.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { placed, carried } from './city-places-1893.js';
import { mountHorseRailway1871, crewPlaces } from './horse-railway-1871.js';
import { mountTrains1871, LOCO } from './trains-1871.js';
import { footprintOfPose } from './team-drive.js';
import { WAGON_BODIES_1893 } from './road-wagons-1893.js';
import { KINDS_1893, STOCK_1893, MOTOR, WIRE_Y } from './rail-stock-1893.js';

const DEG = Math.PI / 180, FAR_LIFT = 0.05;      // the streets past the plan (city-fabric-1893.js)
const ARM_S = 5, UP = 80 * DEG;
const CREW_M = Object.freeze({ full: 110, balanced: 80, light: 50 }), CREW_MAX = Object.freeze({ full: 6, balanced: 4, light: 3 });
const SPEEDS = Object.freeze({ city_m_s: 9, country_m_s: 9, accel_m_s2: 0.35, brake_m_s2: 0.6 });

/** Heights and places: the plan's metres to the scene's, and the top of the road under a wheel. */
export function roadFrame(D, batches, ground) {
  ground = carried(D, ground);
  const T = D.traffic, [u0, v0, u1, v1] = T.area, cos = Math.cos((D.deg ?? 0) * DEG), sin = Math.sin((D.deg ?? 0) * DEG);
  const plan = (e, n) => { const de = e - D.e, dn = n - D.n; return [de * cos + dn * sin, dn * cos - de * sin]; };
  // each street as context.js streetGeometry lays it: flat pieces up to 12.5 m long, standing on their four corners
  const streets = batches.flatMap((b) => b.rows.map(([e0, n0, e1, n1]) => {
    const L = Math.hypot(e1 - e0, n1 - n0);
    return { e0, n0, L, ue: (e1 - e0) / L, un: (n1 - n0) / L, half: b.width_m / 2, lift: b.lift_m, k: Math.max(1, Math.ceil(L / 12.5)), y: new Map() };
  }));
  const corner = (s, i, side) => {
    const key = i * 2 + side;
    if (!s.y.has(key)) { const a = s.L * i / s.k, h = side ? -s.half : s.half; s.y.set(key, ground(s.e0 + s.ue * a - s.un * h, s.n0 + s.un * a + s.ue * h) + s.lift); }
    return s.y.get(key);
  };
  /** The street's own surface there, or -Infinity off it. */
  const surface = (s, e, n) => {
    const a = (e - s.e0) * s.ue + (n - s.n0) * s.un, side = (n - s.n0) * s.ue - (e - s.e0) * s.un;
    if (a < 0 || a > s.L || Math.abs(side) > s.half) return -Infinity;
    const t = a / s.L * s.k, i = Math.min(s.k - 1, Math.floor(t)), x = t - i, z = (s.half - side) / (2 * s.half);   // z: 0 at the left curb, 1 at the right
    const lA = corner(s, i, 0), rA = corner(s, i, 1), lB = corner(s, i + 1, 0), rB = corner(s, i + 1, 1);
    return z > x ? lA + (rA - lA) * z + (rB - rA) * x : lA + (lB - lA) * x + (rB - lB) * z;
  };
  const low = (u, v) => ground(...placed(D, [u, v]));
  const inside = (u, v) => u >= u0 && u <= u1 && v >= v0 && v <= v1;
  const near = (e, n) => {
    const [u, v] = plan(e, n);
    for (const [a, b, c, d] of D.planking ?? []) if (u > a && u < c && v > b && v < d) return low((a + c) / 2, v) + 0.187;
    let y = -Infinity;
    for (const s of streets) y = Math.max(y, surface(s, e, n));
    return y === -Infinity ? ground(e, n) + 0.014 : y;
  };
  /** The road's top at (e, n): the drawn street, the boards at the crossing, or the plain road past the plan. */
  function top(e, n) {
    const [u, v] = plan(e, n);
    return inside(u, v) ? near(e, n) : ground(e, n) + FAR_LIFT;
  }
  /** The rail's head on the railroad's own bed. */
  const rail = (u, v) => low(u, v) + T.rail_lift_m;
  return { plan, top, rail, at: (p) => placed(D, p) };
}

/** A way for the trains: the plan's line in the scene, a point every `step` metres, with the rail's height at each. */
function wayIn(F, pts, height, step = 12) {
  const out = [];
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
  }
  return { pts: out.map(F.at), y: out.map((p) => height(...p)) };
}

/** Every run of the day of a service that repeats: its first at `from` minutes, one each `every_s`. */
export function runsOf(services) {
  return services.flatMap((s) => {
    const n = Math.floor((s.to_min - s.from_min) * 60 / s.every_s);
    return Array.from({ length: n }, (_, k) => ({ id: `${s.id}:${k}`, road: s.roads[k % s.roads.length], way: s.way, kind: s.kind, consist: s.consist, stops: s.stops,
      speed_m_s: s.speed_m_s, accel_m_s2: s.accel_m_s2, brake_m_s2: s.brake_m_s2, t: s.from_min + k * s.every_s / 60 }));
  });
}

function trainDoc(F, part, height, more) {
  return { liberty: part.liberty, stock: STOCK_1893, stock_kinds: part.stock_kinds, speeds: SPEEDS, roads: part.roads, routes: {}, trips: [], standing: [],
    ways: Object.fromEntries(Object.entries(part.ways ?? {}).map(([k, pts]) => [k, wayIn(F, pts, height)])),
    through: runsOf(part.through ?? []), locals: (part.locals ?? []).map((l) => ({ ...l, ...wayIn(F, l.line, height, 4) })), vanish_m: 1250, mid_far: true, ...more };
}

const painted = (g, hex) => {
  const c = new THREE.Color(hex), f = g.index ? g.toNonIndexed() : g, n = f.getAttribute('position').count;
  f.deleteAttribute('uv');
  f.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3));
  f.setAttribute('_confidence', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1));
  return f;
};
function rod(a, b, r0, r1, hex, sides = 6) {
  const p = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(p), g = new THREE.CylinderGeometry(r1, r0, d.length(), sides);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
  g.translate(p.x + d.x / 2, p.y + d.y / 2, p.z + d.z / 2);
  return painted(g, hex);
}

/** The trolley line: poles at both curbs, a span wire between each pair and a bare wire over each track. */
function wireGeometry(F, W, light) {
  const parts = [], P = (u, v, y) => { const [e, n] = F.at([u, v]); return [e, y, -n]; }, roadY = (u) => F.top(...F.at([u, W.v[0]]));
  for (const u of W.poles) {
    const y = roadY(u);
    for (const v of W.curb_v) parts.push(rod(P(u, v, y - 0.3), P(u, v, y + 7), 0.13, 0.09, '#4b4239', light ? 5 : 8));
    parts.push(rod(P(u, W.curb_v[0], y + 6.5), P(u, W.curb_v[1], y + 6.5), 0.008, 0.008, '#2b2a28', 3));
    for (const v of W.v) parts.push(rod(P(u, v, y + 6.5), P(u, v, y + WIRE_Y), 0.014, 0.014, '#2b2a28', 3));
  }
  for (const v of W.v) for (let i = 1; i < W.poles.length; i++) {
    const [a, b] = [W.poles[i - 1], W.poles[i]], n = light ? 1 : 2;
    for (let k = 0; k < n; k++) { const s = a + (b - a) * k / n, t = a + (b - a) * (k + 1) / n; parts.push(rod(P(s, v, roadY(s) + WIRE_Y), P(t, v, roadY(t) + WIRE_Y), 0.011, 0.011, '#3a3128', 3)); }
  }
  const g = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return g;
}

/** One crossing gate: a still post, and its arm with the weight behind, hung to turn about the post's head. */
function gate([u, v, arm, way], F, material, light) {
  const root = new THREE.Group(), [e, n] = F.at([u, v]), y = F.top(e, n), a = F.at([u + Math.cos(way * DEG), v + Math.sin(way * DEG)]);
  root.position.set(e, y, -n); root.rotation.y = Math.atan2(a[1] - n, a[0] - e);
  const sides = light ? 6 : 10;
  const post = mergeGeometries([rod([0, -0.3, 0], [0, 1.15, 0], 0.15, 0.13, '#d8d2c4', sides), rod([0, 0.95, -0.16], [0, 0.95, 0.16], 0.2, 0.2, '#4a443e', sides)], false);
  const k = light ? 6 : Math.round(arm / 0.6), bits = [rod([-0.9, 0, 0], [0, 0, 0], 0.05, 0.06, '#ddd7ca', 4), painted(new THREE.BoxGeometry(0.34, 0.3, 0.14).translate(-0.95, 0, 0), '#3a3632')];
  for (let i = 0; i < k; i++) bits.push(rod([arm * i / k, 0, 0], [arm * (i + 1) / k, 0, 0], 0.06 - 0.03 * i / k, 0.06 - 0.03 * (i + 1) / k, i % 2 ? '#3a3632' : '#ddd7ca', 4));
  const bar = new THREE.Mesh(mergeGeometries(bits, false), material), stand = new THREE.Mesh(post, material);
  bar.position.y = 0.95; bar.rotation.z = UP;
  for (const m of [bar, stand]) { m.castShadow = !light; m.receiveShadow = true; root.add(m); }
  return { root, bar };
}

/**
 * `district`: the context's; `batches`: its streets. `ground(e, n)` the terrain. The rest as the
 * horse railways' and the trains' own mounts take it. -> { road, rails }, each with what main.js
 * asks of the 1871 city's: update, bodies, obstacles, trainAt, bodiesNear, trackNear, heard.
 */
export async function mountDistrictTraffic({ district: D, batches, ground, dataBase, moduleBase, confidence, problems = [], coarse = false, renderer, detail = () => 'full',
  humans = () => null, hour = () => null, hidden = () => false, visitor = () => null }) {
  const T = D.traffic, F = roadFrame(D, batches, ground), group = new THREE.Group(), light = coarse || detail() === 'light';
  group.name = `traffic:${D.id}`;
  const shared = { dataBase, confidence, problems, coarse, detail, hour };
  const tracks = T.street_railway, steam = T.trains;
  let cars = null, trains = null;
  if (tracks) cars = await mountTrains1871({ ...shared, hidden, extraKinds: KINDS_1893,
    doc: trainDoc(F, tracks, (u, v) => F.top(...F.at([u, v])) + 0.012, { follow: true, vanish_m: 1000, wear: 'street' }) });
  if (steam) trains = await mountTrains1871({ ...shared, hidden, extraKinds: { stockcar: KINDS_1893.stockcar }, doc: trainDoc(F, steam, F.rail) });
  for (const t of [cars, trains]) if (t) group.add(t.group);

  // ---- the wires and the gates
  const material = new THREE.MeshStandardMaterial({ name: 'district_street_iron', vertexColors: true, roughness: 0.75, metalness: 0.1 });
  confidence?.patch?.(material);
  if (tracks?.wires) {
    const m = new THREE.Mesh(wireGeometry(F, tracks.wires, light), material);
    m.name = 'district:trolley-wires'; m.castShadow = !light; m.userData = { layer: 'infrastructure', confidence: 'reconstructed', liberty: T.liberty };
    group.add(m);
  }
  const X = T.crossing, turned = (D.deg ?? 0) * DEG;
  const strip = X && { c: F.at(X.c), ue: Math.cos(turned), un: Math.sin(turned), half: X.half, wide: X.wide };
  const bed = X && { ...strip, half: X.track_half };
  const arms = X ? X.gates.map((g) => gate(g, F, material, light)) : [];
  for (const a of arms) group.add(a.root);
  let shut = false, down = 0;

  const road = await mountHorseRailway1871({ ...shared, moduleBase, renderer, humans, hidden, visitor, height: F.top, bodies: WAGON_BODIES_1893, fireTime: () => null,
    date: () => null, blockers: () => (cars?.cars ?? []).map((c) => ({ word: 'a street car',
      print: footprintOfPose(c, [-1.15, -c.length / 2, 1.15, c.length / 2 + (c.ci === 0 && c.x.speed > 0.05 ? 7 : 0)], 0) })),
    doc: { scene: '1893', patient: true, liberty: T.liberty, crew: T.crew, hours: T.hours, services: [], companies: {}, gauge_m: 1.435, rail: { head_m: 0.065 },
      horse_path: { width_m: 1.95, tone: [0.8, 0.77, 0.72] }, sections: [{ id: 'street', track_grade: 'inferred' }],
      rails: (tracks?.rails ?? []).map((pts) => ({ section: 'street', pts: pts.map(F.at) })),
      wagons: T.wagons.map((w) => ({ ...w, runs: w.runs.map((r) => ({ ...r, loop: r.loop.map(F.at) })) })) } });
  group.add(road.group);
  road.setGates(() => (strip && (shut || down > 0.3) ? [strip] : []));

  /** What a street car stops short of: the gates while they are down, wagons on its rails, anyone on foot. */
  cars?.setGates(() => {
    const list = strip && (shut || down > 0.3) ? [bed] : [];
    for (const b of road.bodies(true)) {
      const fe = Math.sin(b.yaw), fn = -Math.cos(b.yaw), z = (b.env[1] + b.env[3]) / 2;
      list.push({ c: [b.e + fe * z, b.n + fn * z], ue: fe, un: fn, half: (b.env[3] - b.env[1]) / 2 + 0.5, wide: (b.env[2] - b.env[0]) / 2 + 1.12 });
    }
    const v = visitor();
    if (v && Number.isFinite(v.e)) list.push({ c: [v.e, v.n], ue: 1, un: 0, half: 1.7, wide: 1.7 });
    return list;
  });

  // ---- the men at the controls: one standing at each motor car's brake and one behind, one in each engine's cab
  const crew = new Map(), spots = crewPlaces(MOTOR, 1);
  const POSTS = { motor: [['motorman', spots.driver.x, 0.72, spots.driver.z, 'driver'], ['conductor', spots.conductor.x, 0.72, spots.conductor.z, 'conductor']],
    loco: [['engineer', -0.62, LOCO.floorY, LOCO.cab[0] + 0.55, 'driver']] };
  function man(key, role, dress) {
    const k = T.crew?.[dress], list = k?.dress_of ?? [];
    let h = 7; for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const appearance = { asset_id: k.asset_id, ...(list.length ? { dress_of: list[h % list.length] } : {}) };
    try {
      return humans()?.createActor?.({ id: `district:${key}`, contract_version: 1, display: 'shown', scene: '1893', appearance,
        placement: { local_e: 0, local_n: 0, heading_deg: 0, anchor: 'terrain' }, behaviour: { state: 'standing' }, animation: { clip: 'idle', loop: true, phase: (h % 10) / 10 },
        lod: { policy: 'fixed', fixed: 3 }, interaction: { opens: 'none', selectable: false },
        provenance: { grade: 'reconstructed', basis: `The ${role} (an anonymous figure; no source names him).`, liberty: T.liberty } },
      { identity: { kind: 'anonymous', personId: null, person: null, profile: null, role: null } }) ?? null;
    } catch (error) { problems.push(`district crew: ${error.message}`); return null; }
  }
  const spot = new THREE.Vector3();
  function placeCrew(dt, eye) {
    const tier = light ? 'light' : detail(), want = [];
    for (const layer of [cars, trains]) for (const c of layer?.cars ?? []) {
      const d = Math.hypot(c.e - eye.x, c.n + eye.z);
      if (POSTS[c.kind] && d < CREW_M[tier]) for (const post of POSTS[c.kind]) want.push({ d, c, post, key: `${c.x.id}:${post[0]}` });
    }
    want.sort((a, b) => a.d - b.d); want.length = Math.min(want.length, CREW_MAX[tier]);
    const keep = new Set(want.map((w) => w.key));
    for (const [key, a] of crew) if (!keep.has(key)) { a?.root?.removeFromParent(); a?.dispose?.(); crew.delete(key); }
    for (const { d, c, post: [role, x, y, z, dress], key } of want) {
      if (!crew.has(key)) { const made = man(key, role, dress); crew.set(key, made); if (made) group.add(made.root); }
      const a = crew.get(key);
      if (!a) continue;
      spot.set(c.e + Math.cos(c.yaw) * x + Math.sin(c.yaw) * z, c.y + y, -c.n - Math.sin(c.yaw) * x + Math.cos(c.yaw) * z);
      const at = { e: spot.x, n: -spot.z, heading: (540 - c.yaw / DEG) % 360 };
      // one level for a moving figure, changed only once the last one asked for is drawn (horse-railway-1871.js crewLevel)
      const wanted = d < 25 ? (tier === 'full' ? 1 : 2) : 3, lod = a.instance.lod;
      if (a.lod < 0 || a.lod === lod.fixed) lod.fixed = a.lod < 0 && a.pending ? lod.fixed : wanted;
      a.standY = spot.y; a.tow = () => at;
      a.update(dt, eye, dt);
    }
  }

  let atGate = 0;
  const rails = {
    group: new THREE.Group(), cars, trains, crew, stations: [],
    update(dt, camera, { paused = false } = {}) {
      const step = paused ? 0 : dt;
      if (strip && trains && step) {
        // asked a few times a second: a train due on the crossing inside `warn_s`, or standing just short of it
        if ((atGate -= step) <= 0) { atGate = 0.4; shut = trains.dueAt(bed, X.warn_s) || trains.cars.some((c) => c.kind === 'loco' && c.x.speed < 0.3 && Math.hypot(c.e - bed.c[0], c.n - bed.c[1]) < X.near_m); }
        down = Math.max(0, Math.min(1, down + (shut ? step : -step) / ARM_S));
        for (const a of arms) a.bar.rotation.z = UP * (1 - down * down * (3 - 2 * down));
      }
      trains?.update(dt, camera, { paused }); cars?.update(dt, camera, { paused });
      if (!hidden() && camera) placeCrew(step, camera.position);
    },
    trainAt: (...q) => !!(trains?.trainAt(...q) || cars?.trainAt(...q)),
    bodiesNear: (...q) => [...(trains?.bodiesNear(...q) ?? []), ...(cars?.bodiesNear(...q) ?? [])],
    trackNear: (...q) => !!(trains?.trackNear(...q) || cars?.trackNear(...q)),
    heard: (...q) => trains?.heard(...q) ?? { sounds: [], valves: [] },
    /** For a stand or a test: the gates and everything that runs. */
    snapshot: () => ({ shut, down: +down.toFixed(2), trains: trains?.snapshot().shown ?? [], cars: cars?.snapshot().shown ?? [] }),
  };
  return { group, road, rails, frame: F };
}
