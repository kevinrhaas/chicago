// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * trains-1871.js — the 1871 city's steam railways' trains (T-3945).
 *
 * The owner, 2026-12-01: "the train lines seem not great and there are not trains ... make 1871
 * perfect".
 *
 * data/transport/trains_1871.json (tools/lay_trains_1871.py) gives each road's way out of its
 * depot and its way in (from the stop at the shed's buffer to beyond the terrain's edge, with the
 * rail head's height), its trains on a reconstructed timetable (the trains Appletons' guide of
 * February 1869 times, and accommodation trains between them), the cars standing on the yard
 * tracks, and the plain track laid where a way is carried on past the drawn railway.
 *
 * THE STOCK. Built here from simple solids, one shape per kind, painted per road: the
 * American-type (4-4-0) wood-burning locomotive (balloon stack, oil headlamp on the smokebox,
 * cowcatcher pilot, brass domes and boiler bands, planished-iron jacket, red driving wheels, a
 * wooden cab) and its tender with a load of cordwood; the wooden clerestory coach with open
 * platforms; the baggage car; the box car; the platform car, bare or loaded with sawn lumber or
 * cordwood. Each kind is one instanced draw near the eye and the far ones are one draw of boxes
 * (the locomotives a draw of their own), so the whole railway costs about a dozen draws: Intel UHD
 * and phones keep them, and Light draws them nearer to coarse. The driving wheels turn, as their
 * own instanced draw; the stack smokes (one draw of billboards). The road's name is on the coach's
 * letter board and its initials on the tender and the freight cars (one draw, a canvas atlas).
 *
 * THE RUNNING. A train has a place at every moment of its trip: an outgoing train stands made
 * up at its platform, leaves at its time, runs at the city's pace to the city limits and faster
 * beyond them, and is gone past the edge of the terrain; an incoming one comes in from past the
 * edge and stands at the platform. No train appears or vanishes where it can be seen: a train
 * shows itself only where the eye cannot see it (beyond the frustum or more than VANISH_M off;
 * the page's first frame and a jump of the clock excepted) and an incoming train that has stood
 * its time waits to be drawn away until the eye is elsewhere. A train is solid to the walker
 * (bodiesNear, discs along each car).
 *
 * THE FIRE. When a fire time is set (a jaunt's fire stop: main.js api.fire), a depot the fire's
 * clock reaches sends no train out and takes none in from `fire.close_before_catch_min` before it
 * catches; trains already on the road run on out. Depots it never reaches keep running.
 *
 * THE VISITOR ABOARD (T-3945 ride; the owner, 2026-12-01: "I need to be able to board and ride or
 * drive any of the trains"). train-ride-1871.js works the visitor's side; this file keeps the train.
 * Each trip runs on its own clock, `lag` seconds behind the day's, which runs at `rate` (0..1): a
 * train waved down, asked to stop, boarding the visitor, at the end of the line on the map with the
 * visitor aboard, or with the visitor's train in its way, eases its rate to nought at its brake and
 * back to one at its pull, so it pulls up and moves off as it would and its time-table simply runs
 * late. The visitor's train is never drawn away under them; trains coming up behind it, or at it
 * while it stands or is driven, pull up short of it, and a train appearing waits clear of it. A train
 * the visitor drives (`take`) leaves its time-table: they move its head (`move`) inside its way's
 * limits, short of whatever stands in its path (`ahead`), and handing it back (`handBack`) puts it
 * on its time-table where that time-table has it at its head, eased in over three seconds. The car
 * the visitor sits in is not drawn from outside while the eye is inside it (`setInside`).
 */
import * as THREE from 'three';
import { paintedOnce } from './canvas-release.js'; // T-4036: the canvas goes once uploaded, on a phone
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createFireMap, minutesOf } from './fire-map.js';
import { weather } from './weathering.js';
import { townWindScene } from './wind-gust.js';
import { LANG } from './strings/index.js';
import { tripWordsEs } from './train-words-es.js'; // T-4170: the trains named in Spanish
import { prepareStaticTemplate } from './upload-release.js';
import { DRIVER_R, GAUGE_HALF, CRANK_R, DRIVERS_Z, LOCO, locoGeometry, driverGeometry, tenderGeometry, coachGeometry, boxGeometry,
  flatGeometry, locoFarGeometry, farBoxGeometry, wheelsetGeometry, sideRodGeometry, mainRodGeometry, crossheadGeometry,
  locoMotion, stockMaterial, coachMidGeometry, boxMidGeometry, flatMidGeometry, stackOfFuel, STACKS, ROOFS, BRAKE_WHEEL_SIDES, ROUND } from './train-stock-1871.js';

/** How near the eye a car is drawn in full (else as its far box), its wheels turn, it smokes and is lettered. */
export const NEAR_M = Object.freeze({ full: 340, balanced: 250, light: 160 });
/** T-4121: within this a standing car is drawn in its full detail; out to NEAR_M in its middle-distance shape
 *  (train-stock-1871.js *MidGeometry, its wheels cast in: it never rolls). A moving train is drawn in full, its wheels
 *  turning, out to NEAR_M (Kevin 2026-12-06, every wheel turns with its vehicle). */
export const MID_M = Object.freeze({ full: 90, balanced: 65, light: 45 });
export const WHEEL_M = Object.freeze({ full: 220, balanced: 160, light: 100 });
export const SMOKE_M = Object.freeze({ full: 700, balanced: 450, light: 260 });
export const LETTER_M = Object.freeze({ full: 240, balanced: 170, light: 110 });
/** The 1871 smooth sweep (2026-12-20): within this of the eye an axle's wheelset is the fine one (train-stock-1871.js
 *  wheelsetGeometry `fine`: 24-sided tread and flange, not 10), so a wheel close by reads round. Light keeps the plain set. */
export const FINE_WHEEL_M = Object.freeze({ full: 40, balanced: 28, light: 0 });
/** The most fine wheelsets drawn at once (the axles within FINE_WHEEL_M of the eye; past it the plain set is drawn). */
const FINE_WHEEL_CAP = 96;
/** The 1871 smooth sweep, round 3 (2026-12-24): within this of a car's side the car is drawn from its near shape (the
 *  builders' ROUND.near: its roof's arcs, tank, boiler and pipes in more chords and sides), at most FINE_CAR_CAP of a
 *  kind at once; past either, its usual one. Light (phones) never draws it. */
export const FINE_CAR_M = Object.freeze({ full: 20, balanced: 14, light: 0 });
export const FINE_CAR_CAP = 6;
/** Past this a train may appear or be drawn away even inside the frustum (smaller than a pixel or two in the haze). */
export const VANISH_M = 2600;
/** T-4141: half a car's width (m), with its steps and eaves: the body people keep off (trainAt), as the walker's discs (bodiesNear, 1.42 m). */
export const CAR_HALF_W = 1.45;
const STEP_M = 4;
const DAY = 86400;

const C = (hex) => new THREE.Color(hex);
const WHITE = C('#ffffff');

// ---- geometry: the stock, built in train-stock-1871.js (T-4121) ------------------------------
export { DRIVER_R, DRIVERS_Z, LOCO, locoGeometry, driverGeometry, tenderGeometry, coachGeometry, boxGeometry, flatGeometry,
  locoFarGeometry, wheelsetGeometry, sideRodGeometry, mainRodGeometry, crossheadGeometry, locoMotion, coachMidGeometry, boxMidGeometry, flatMidGeometry,
  BRAKE_WHEEL_SIDES };
/** Which fuel a road's engines burn (the spec's `fuel`, a road's own or its parent's): the Illinois Central's and the Burlington's coal, the rest wood (L-1871-locomotive-4121). */
export const fuelOfRoad = (road, roads = []) => road?.fuel ?? roads.find(r => r.id === road?.road)?.fuel ?? 'wood';
/**
 * T-4157 (the owner, 2026-12-11: the lines "would have slightly different cars on them engines etc"):
 * a road's engines' stack and its coaches' roof (the spec's `stack`, `coach`, its own or its parent's),
 * else the stack its fuel gives and the clerestory (L-1871-depot-trains-4157).
 */
export const stackOfRoad = (road, roads = []) => {
  const st = road?.stack ?? roads.find(r => r.id === road?.road)?.stack;
  return STACKS.includes(st) ? st : stackOfFuel(fuelOfRoad(road, roads));
};
export const roofOfRoad = (road, roads = []) => {
  const rf = road?.coach ?? roads.find(r => r.id === road?.road)?.coach;
  return ROOFS.includes(rf) ? rf : 'clerestory';
};

/** T-4157: the map's name for a road: its own name without "Railroad"/"Railway". */
export const shortRoadName = (road) => String(road?.map_name ?? road?.name ?? road?.id ?? '').replace(/\s+(Railroad|Railway|Rail Road)\b/, '').trim();

/**
 * T-4157 (the owner, 2026-12-11: "we should add that to the map also the main lines"): the steam
 * roads for the minimap and the Map (navigation.js setTransit): each road's line along the way its
 * trains run out of its depot, in its colour (`map_colour`), a way two or three roads share in each
 * of their colours by turns; the freight roads' lines thinner in their parent's; each depot a stop;
 * and the key, a road a row. -> { lines, stops, key }.
 */
export function railMap(doc) {
  const roads = doc?.roads ?? [], ways = doc?.ways ?? {}, routes = doc?.routes ?? {};
  const byId = new Map(roads.map((r) => [r.id, r]));
  const colourOf = (r) => r?.map_colour ?? byId.get(r?.road)?.map_colour ?? '#d8d0c0';
  const groups = new Map();        // way id -> { pts, roads, freight }
  for (const r of roads) {
    const w = routes[r.id]?.out?.way, pts = ways[w]?.pts;
    if (!w || !(pts?.length > 1)) continue;
    let g = groups.get(w);
    if (!g) groups.set(w, g = { pts, roads: [], freight: !r.station });
    g.roads.push(r);
    if (r.station) g.freight = false;
  }
  const lines = [];
  for (const [w, g] of groups) {
    const shown = g.freight ? g.roads.slice(0, 1) : g.roads.filter((r) => r.station);
    const k = shown.length, dash = k > 1 ? [5, 5 * (k - 1)] : null;
    const name = g.freight ? `${shortRoadName(byId.get(shown[0].road) ?? shown[0])} freight line`
      : shown.map((r) => shortRoadName(r)).join(' · ');
    shown.forEach((r, i) => lines.push({ id: `rail:${w}:${r.id}`, operator: r.id, name: i === 0 ? name : null, colour: colourOf(r),
      weight: g.freight ? 0.9 : 1.5, dash, dashOffset: dash ? -5 * i : 0, edge: i === 0, pts: g.pts }));
  }
  const stops = (doc?.stations ?? []).filter((st) => Number.isFinite(st.e) && Number.isFinite(st.n)).map((st) => {
    const first = roads.find((r) => r.station === st.id);
    return { id: `depot:${st.id}`, name: st.name, at: [st.e, st.n], colour: colourOf(first), shape: 'square' };
  });
  const key = roads.filter((r) => r.station && groups.has(routes[r.id]?.out?.way))
    .map((r) => ({ label: shortRoadName(r), colour: colourOf(r), dash: null }));
  if (stops.length) key.push({ label: 'Railway passenger depot', colour: '#f4ebd0', stop: true, shape: 'square' });
  return { lines, stops, key };
}

// ---- the run ---------------------------------------------------------------------------------

/** A way's sampler: at(s) → { e, n, y, de, dn }; beyond either end it runs straight on. */
export function wayOf(route) {
  const pts = route.pts, ys = route.y, n = pts.length;
  const cum = new Float64Array(n);
  for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const length = cum[n - 1];
  const at = (s, out = {}) => {
    let i;
    if (s <= 0) i = 1;
    else if (s >= length) i = n - 1;
    else { let lo = 1, hi = n - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < s) lo = m + 1; else hi = m; } i = lo; }
    const L = (cum[i] - cum[i - 1]) || 1e-9, f = (s - cum[i - 1]) / L;
    const a = pts[i - 1], b = pts[i];
    out.de = (b[0] - a[0]) / L; out.dn = (b[1] - a[1]) / L;
    out.e = a[0] + (b[0] - a[0]) * f; out.n = a[1] + (b[1] - a[1]) * f;
    const fy = Math.min(1, Math.max(0, f));
    out.y = ys[i - 1] + (ys[i] - ys[i - 1]) * fy;
    return out;
  };
  return { length, at, route };
}

/**
 * A run's time-distance table: from s0 (at rest when `fromRest`, else at the limit) to s1 (at rest
 * when `toRest`), the limit `vmax(s)`, accelerating at `accel` and braking at `brake`.
 * Returns { T, sAt(t), speedAt(t) }.
 */
export function runTable(s0, s1, vmax, { accel, brake, fromRest = true, toRest = false, step = STEP_M }) {
  const dir = Math.sign(s1 - s0) || 1, N = Math.max(1, Math.ceil(Math.abs(s1 - s0) / step));
  const ds = Math.abs(s1 - s0) / N;
  const v = new Float32Array(N + 1), t = new Float32Array(N + 1);
  for (let i = 0; i <= N; i++) v[i] = vmax(s0 + dir * ds * i);
  if (fromRest) v[0] = 0;
  for (let i = 1; i <= N; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] * v[i - 1] + 2 * accel * ds));
  if (toRest) v[N] = 0;
  for (let i = N - 1; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] * v[i + 1] + 2 * brake * ds));
  for (let i = 1; i <= N; i++) t[i] = t[i - 1] + 2 * ds / Math.max(0.05, v[i - 1] + v[i]);
  const T = t[N];
  const index = (tt) => { let lo = 0, hi = N; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (t[m] <= tt) lo = m; else hi = m - 1; } return lo; };
  return {
    T,
    sAt(tt) {
      if (tt <= 0) return s0;
      if (tt >= T) return s1;
      const i = index(tt), j = Math.min(N, i + 1);
      const f = (tt - t[i]) / ((t[j] - t[i]) || 1);
      return s0 + dir * ds * (i + f);
    },
    speedAt(tt) {
      if (tt <= 0 || tt >= T) return tt <= 0 ? v[0] : v[N];
      const i = index(tt), j = Math.min(N, i + 1), f = (tt - t[i]) / ((t[j] - t[i]) || 1);
      return v[i] + (v[j] - v[i]) * f;
    },
  };
}

/** The consist's cars from the head back: [{ kind, length, u (head to the car's front) }] and the whole length. */
export function consistOf(kinds, stock) {
  let u = 0; const cars = [];
  for (const kind of kinds) { const length = stock[kind]?.length_m ?? 10; cars.push({ kind, length, u }); u += length; }
  return { cars, length: u };
}

/** T-4157: "4:30 p.m." from minutes past midnight. */
export function clockWordsOf(min) {
  if (!Number.isFinite(min)) return '';
  const m = Math.round(min) % 1440, h = Math.floor(m / 60), mm = m % 60;
  return `${((h + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${h < 12 ? 'a.m.' : 'p.m.'}`;
}

/** Seconds from `a` to `b` on the day's clock, in [-DAY/2, DAY/2). */
export const daySpan = (a, b) => ((((b - a) % DAY) + DAY + DAY / 2) % DAY) - DAY / 2;

// ---- the lettering -------------------------------------------------------------------------

/** One atlas: a row per road; columns: the coach's letter board, the tender, the freight car. */
function letteringAtlas(roads, doc = globalThis.document) {
  const COLS = 3, cw = 512, ch = 64;
  const canvas = doc.createElement('canvas');
  canvas.width = COLS * cw; canvas.height = roads.length * ch;
  const c = canvas.getContext('2d');
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  roads.forEach((r, row) => {
    const y = row * ch + ch / 2;
    c.fillStyle = r.ink ?? '#e2bd62';
    c.font = `bold ${Math.round(ch * 0.62)}px Georgia, 'Times New Roman', serif`;
    c.fillText(r.board, cw / 2, y + 2, cw * 0.96);
    c.fillStyle = '#e2bd62';
    c.font = `bold ${Math.round(ch * 0.66)}px Georgia, 'Times New Roman', serif`;
    c.fillText(r.initials, cw + cw / 2, y + 2, cw * 0.9);
    c.fillStyle = '#ece4cf';
    c.font = `bold ${Math.round(ch * 0.58)}px Georgia, 'Times New Roman', serif`;
    c.fillText(r.initials, 2 * cw + cw / 2, y + 2, cw * 0.9);
  });
  const t = paintedOnce(new THREE.CanvasTexture(canvas));
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return { texture: t, cols: COLS, rows: roads.length };
}

/** Where a kind's lettering goes: [column, width, height, y, x (the side's face), z]. */
const LETTERING = {
  coach: [0, 11.5, 0.3, 3.18, 1.475, 0], baggage: [0, 9.6, 0.3, 3.18, 1.475, 0],
  tender: [1, 4.6, 0.55, 1.8, 1.305, 0], box: [2, 3.2, 0.42, 2.75, 1.395, 2.5],
};

// ---- the scene binding ---------------------------------------------------------------------

/**
 * Mount the 1871 trains. `hour()`/`date()` the scene clock; `hidden()` true while the layer is
 * not to be drawn; `fireTime()` the fire time in force or null.
 *
 * T-4935: a smaller scene of another year gives its own `doc` (district-traffic-1893.js). Beside the
 * fields above it may hold: `stock_kinds`, the only kinds built; `through`, trains that run by on a
 * way of `ways` from end to end, standing at their `stops`; `vanish_m`; `follow`, a train keeps
 * behind one held ahead of it on its way; `mid_far`, cars past NEAR_M keep their middle-distance
 * shape; `wear`, another preset of weathering.js. `extraKinds` adds kinds of car: { kind: { near(round), mid(), letters: [LETTERING row, …] } }.
 */
export async function mountTrains1871({ dataBase, confidence = null, detail = () => 'full', coarse = false, problems = [],
  hour = () => null, hidden = () => false,
  fireTime = () => { try { return globalThis.__chicago4d?.fire?.time?.() ?? null; } catch { return null; } },
  doc: given = null, document: dom = globalThis.document, trackLaid = false, extraKinds = {} }) {
  const doc = given ?? await (async () => {
    const r = await fetch(new URL('transport/trains_1871.json', dataBase));
    if (!r.ok) throw Error(`trains: HTTP${r.status}`);
    return r.json();
  })();
  const group = new THREE.Group(); group.name = 'trains-1871';
  const stock = doc.stock;
  const roadsList = doc.roads;
  const roadIndex = new Map(roadsList.map((r, i) => [r.id, i]));
  const liveryOf = (roadId, part) => C(roadsList[roadIndex.get(roadId) ?? 0].livery[part]);

  // materials: one for every body (vertex colours, the road's paint per instance where aLivery is 1)
  const bodyMat = stockMaterial(new THREE.MeshStandardMaterial({ name: '1871_trains_body', vertexColors: true, roughness: 0.78, metalness: 0.05 }));
  // soot, cinders, road dust, faded and chipped paint, rust (weathering.js); T-4168: each car its own (aWxSeed)
  weather(bodyMat, doc.wear ?? 'rolling', { seeded: true });
  confidence?.patch?.(bodyMat);
  const shared = [bodyMat];
  const fuelOf = new Map(roadsList.map(r => [r.id, fuelOfRoad(r, roadsList)]));
  const stackOf = new Map(roadsList.map(r => [r.id, stackOfRoad(r, roadsList)]));
  const roofOf = new Map(roadsList.map(r => [r.id, roofOfRoad(r, roadsList)]));
  /**
   * The mesh a car of `kind` on road `roadId` is drawn by: the engine by its road's stack, the tender by
   * its fuel, a coach or baggage car by its roof (T-4157).
   */
  const meshKind = (kind, roadId) => (kind === 'loco' ? `loco_${stackOf.get(roadId) ?? 'balloon'}`
    : kind === 'tender' ? `tender_${fuelOf.get(roadId) ?? 'wood'}`
      : (kind === 'coach' || kind === 'baggage') && roofOf.get(roadId) === 'arched' ? `${kind}_arched` : kind);
  const stacksUsed = [...new Set(stackOf.values())], arched = [...roofOf.values()].includes('arched');

  // the meshes: each kind near (the engine and tender once per fuel), the far boxes, the far engines, the drivers, the motion
  const brakeSides = BRAKE_WHEEL_SIDES;   // the 1871 smooth sweep, round 2: the hand brakes' wheels read round up close
  // round 3: every car's roof, tank and load built round (ROUND.car), and again finer for the few beside the eye (ROUND.near)
  const shapes = (round) => ({ ...Object.fromEntries(stacksUsed.map(st => [`loco_${st}`, () => locoGeometry({ stack: st, round })])),
    tender_coal: () => tenderGeometry({ fuel: 'coal', round, brakeSides }), tender_wood: () => tenderGeometry({ fuel: 'wood', round, brakeSides }),
    coach: () => coachGeometry({ length: stock.coach.length_m, round, brakeSides }),
    baggage: () => coachGeometry({ length: stock.baggage.length_m, baggage: true, round, brakeSides }), box: () => boxGeometry({ round, brakeSides }), flat: () => flatGeometry(null, { round }),
    flat_lumber: () => flatGeometry('lumber', { round }), flat_cordwood: () => flatGeometry('cordwood', { round }),
    // T-4157: the arched-roof cars, for the roads that ran them
    ...(arched ? { coach_arched: () => coachGeometry({ length: stock.coach.length_m, roof: 'arched', round, brakeSides }),
      baggage_arched: () => coachGeometry({ length: stock.baggage.length_m, baggage: true, roof: 'arched', round, brakeSides }) } : {}),
    ...Object.fromEntries(Object.entries(extraKinds).map(([k, x]) => [k, () => x.near(round)])) });
  const built = (k) => !doc.stock_kinds || doc.stock_kinds.includes(k.replace(/_.*$/, ''));
  const kinds = Object.fromEntries(Object.entries(shapes(ROUND.car)).filter(([k]) => built(k)).map(([k, f]) => [k, f()]));
  const midShapes = { coach: () => coachMidGeometry({ length: stock.coach.length_m }),
    baggage: () => coachMidGeometry({ length: stock.baggage.length_m, baggage: true }), box: () => boxMidGeometry(), flat: () => flatMidGeometry(),
    flat_lumber: () => flatMidGeometry('lumber'), flat_cordwood: () => flatMidGeometry('cordwood') };
  if (arched) {
    midShapes.coach_arched = () => coachMidGeometry({ length: stock.coach.length_m, roof: 'arched' });
    midShapes.baggage_arched = () => coachMidGeometry({ length: stock.baggage.length_m, baggage: true, roof: 'arched' });
  }
  for (const [k, x] of Object.entries(extraKinds)) if (x.mid) midShapes[k] = x.mid;
  const midKinds = Object.fromEntries(Object.entries(midShapes).filter(([k]) => built(k)).map(([k, f]) => [k, f()]));
  const baseKind = (k) => k.replace(/_(coal|wood|straight|balloon|diamond|arched)$/, '');
  const counts = {};
  for (const c of doc.standing) counts[c.kind] = (counts[c.kind] ?? 0) + 1;
  const MOVING_MAX = 40;
  const consistMax = {};
  for (const x of [...doc.trips, ...(doc.locals ?? []), ...(doc.through ?? [])]) for (const k of x.consist) consistMax[k] = Math.max(consistMax[k] ?? 0, x.consist.filter(y => y === k).length);
  const meshes = {};
  const instanced = (geometry, capacity, name, shadow = true, seeded = false) => {
    // Boarding and collision checks use car poses. Motion and weather change the instances,
    // so the stock's vertices stay fixed from the first upload to disposal.
    if (coarse) prepareStaticTemplate(geometry);
    // T-4168: a car body's mesh carries each instance's wear seed (weathering.js aWxSeed), set by put()
    if (seeded) geometry.setAttribute('aWxSeed', new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, capacity)), 1).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.InstancedMesh(geometry, bodyMat, Math.max(1, capacity));
    m.name = name; m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = true; m.count = 0;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.setColorAt(0, WHITE); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    m.userData = { layer: 'vehicles', confidence: 'reconstructed', liberty: doc.liberty };
    group.add(m);
    return m;
  };
  let farCap = doc.standing.length;
  for (const [k, g] of Object.entries(kinds)) {
    const b = baseKind(k), cap = (counts[b] ?? 0) + MOVING_MAX * (consistMax[b] ?? 0);
    meshes[k] = instanced(g, cap, `trains:${k}`, true, true);
    if (b === k) farCap += MOVING_MAX * (consistMax[k] ?? 0);
  }
  farCap += MOVING_MAX;   // the tenders
  // the near shapes: each built the first time a car of its kind comes that close
  const fineShapes = shapes(ROUND.near), fineMeshes = {};
  const fineMesh = (k) => (fineMeshes[k] ??= instanced(fineShapes[k](), Math.min(FINE_CAR_CAP, meshes[k].instanceMatrix.count), `trains:${k}-fine`, true, true));
  const midMeshes = {};
  // the standing cars by their mesh (a road's arched cars on their own), so each middle-distance mesh holds its own
  const midCounts = {};
  for (const c of doc.standing) { const mk = meshKind(c.kind, c.road); midCounts[mk] = (midCounts[mk] ?? 0) + 1; }
  for (const [k, g] of Object.entries(midKinds)) midMeshes[k] = instanced(g, (midCounts[k] ?? 0) + (doc.mid_far ? MOVING_MAX * (consistMax[baseKind(k)] ?? 0) : 0), `trains:${k}-mid`, true, true);
  const farBox = instanced(farBoxGeometry(), farCap, 'trains:far', false);
  const locoFar = Object.fromEntries(stacksUsed.map(st => [st, instanced(locoFarGeometry({ stack: st }), MOVING_MAX, `trains:loco-far_${st}`, false)]));
  const drivers = instanced(driverGeometry(), MOVING_MAX * 4, 'trains:drivers');
  // the motion, each side of each engine near: the side rod on its pins, the main rod, the crosshead and piston rod
  const sideRods = instanced(sideRodGeometry(), MOVING_MAX * 2, 'trains:side-rods');
  const mainRods = instanced(mainRodGeometry(), MOVING_MAX * 2, 'trains:main-rods');
  const crossheads = instanced(crossheadGeometry(), MOVING_MAX * 2, 'trains:crossheads');
  // every truck's wheelsets, turning with their car wherever the car is drawn near (all tiers); each axle its wheels' radius
  const AXLES = Object.fromEntries(Object.entries(kinds).map(([k, g]) => [k, (g.userData.axles ?? []).map((z, i) => ({ z, r: g.userData.axleR?.[i] ?? 0.42 }))]));
  let axleCap = 0;
  for (const [k, m] of Object.entries(meshes)) axleCap += m.instanceMatrix.count * AXLES[k].length;
  const wheelsets = instanced(wheelsetGeometry(), axleCap, 'trains:wheelsets');
  const wheelsetsFine = instanced(wheelsetGeometry({ fine: true }), Math.min(axleCap, FINE_WHEEL_CAP), 'trains:wheelsets-fine');

  // the lettering: one instanced quad per car side, its cell picked per instance
  const atlas = dom ? letteringAtlas(roadsList, dom) : null;
  let letters = null, letterCell = null;
  if (atlas) {
    const plane = new THREE.PlaneGeometry(1, 1);
    plane.setAttribute('_confidence', new THREE.BufferAttribute(new Float32Array(plane.getAttribute('position').count).fill(1), 1));
    const cap = 2 * (doc.standing.length + MOVING_MAX * 8) + 6 * MOVING_MAX * (Object.keys(extraKinds).length ? 1 : 0);
    letterCell = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2);
    letterCell.setUsage(THREE.DynamicDrawUsage);
    plane.setAttribute('aCell', letterCell);
    const letterMat = new THREE.MeshStandardMaterial({ name: '1871_trains_lettering', map: atlas.texture, alphaTest: 0.45, roughness: 0.5, metalness: 0.3,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    letterMat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 aCell;')
        .replace('#include <uv_vertex>', `#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv = vec2((vMapUv.x + aCell.x) / ${atlas.cols}.0, (vMapUv.y + ${atlas.rows - 1}.0 - aCell.y) / ${atlas.rows}.0);\n#endif`);
    };
    letterMat.customProgramCacheKey = () => 'trains1871-lettering';
    confidence?.patch?.(letterMat);
    shared.push(letterMat);
    letters = new THREE.InstancedMesh(plane, letterMat, cap);
    letters.name = 'trains:lettering'; letters.frustumCulled = false; letters.count = 0;
    letters.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(letters);
  }

  // the smoke and steam: billboards let go from each locomotive near the eye; coal smoke dark, wood smoke grey, steam white
  // T-4146: a running engine lets go a puff about every 1/16 s (a plume, not a string of balls), each living a few seconds
  const PUFF_RING = 120, smokeCap = 6 * PUFF_RING;
  const puffTex = (() => {
    if (!dom) return null;
    const cv = dom.createElement('canvas'); cv.width = cv.height = 64;
    const c = cv.getContext('2d'), g = c.createRadialGradient(32, 32, 2, 32, 32, 31);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    const t = paintedOnce(new THREE.CanvasTexture(cv)); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const smokeGeom = new THREE.PlaneGeometry(1, 1);
  const puffAlpha = new THREE.InstancedBufferAttribute(new Float32Array(smokeCap), 1);
  puffAlpha.setUsage(THREE.DynamicDrawUsage);
  smokeGeom.setAttribute('aAlpha', puffAlpha);
  const smokeMat = new THREE.MeshBasicMaterial({ name: '1871_trains_smoke', map: puffTex, transparent: true, depthWrite: false, color: WHITE });
  smokeMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float aAlpha;\nvarying float vAlpha;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlpha = aAlpha;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAlpha;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vAlpha;');
  };
  smokeMat.customProgramCacheKey = () => 'trains1871-smoke';
  shared.push(smokeMat);
  const smoke = new THREE.InstancedMesh(smokeGeom, smokeMat, smokeCap);
  smoke.name = 'trains:smoke'; smoke.frustumCulled = false; smoke.count = 0; smoke.renderOrder = 2;
  smoke.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  smoke.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(smokeCap * 3).fill(1), 3);
  smoke.instanceColor.setUsage(THREE.DynamicDrawUsage);
  group.add(smoke);

  // the country track: where a way is carried on past the drawn railway, plain ballast, ties and rails
  const countryMesh = (() => {
    const lines = [...(doc.country ?? []).map(pts => ({ pts, y: doc.rail_top_m }))];
    for (const l of doc.locals ?? []) for (const c of l.country ?? []) if (c.drawn_by !== 'viaduct' || trackLaid) lines.push({ pts: c.pts, y: c.y });
    if (!lines.length) return null;
    const pos = [], col = [], conf = [];
    const ribbon = (a, b, off, w, y, color, along = null) => {
      const de = b[0] - a[0], dn = b[1] - a[1], L = Math.hypot(de, dn);
      if (L < 0.01) return;
      const rx = dn / L, rn = -de / L;
      const P = (q, o) => [q[0] + rx * o, q[1] + rn * o];
      const a0 = P(a, off - w / 2), a1 = P(a, off + w / 2), b0 = P(b, off - w / 2), b1 = P(b, off + w / 2);
      for (const q of [a0, b1, b0, a0, a1, b1]) { pos.push(q[0], y, -q[1]); col.push(color.r, color.g, color.b); conf.push(1); }
    };
    const ballast = C('#6c655b'), tie = C('#4a3d30'), rail = C('#3a3530');
    for (const { pts: line, y: top } of lines) {
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1], b = line[i];
        ribbon(a, b, 0, 3.4, top - 0.2, ballast);
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.floor(L / 0.75);
        for (let k = 0; k < n; k++) {
          const f0 = (k + 0.5) / n - 0.1 / L, f1 = (k + 0.5) / n + 0.1 / L;
          const p = [a[0] + (b[0] - a[0]) * f0, a[1] + (b[1] - a[1]) * f0], q = [a[0] + (b[0] - a[0]) * f1, a[1] + (b[1] - a[1]) * f1];
          ribbon(p, q, 0, 2.6, top - 0.13, tie);
        }
        for (const s of [-1, 1]) ribbon(a, b, s * GAUGE_HALF, 0.07, top, rail);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setAttribute('_confidence', new THREE.Float32BufferAttribute(conf, 1));
    g.computeBoundingSphere();
    const m = new THREE.MeshStandardMaterial({ name: '1871_trains_country_track', vertexColors: true, roughness: 0.95, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    confidence?.patch?.(m);
    shared.push(m);
    const mesh = new THREE.Mesh(g, m);
    mesh.name = 'trains:country-track'; mesh.receiveShadow = true;
    mesh.userData = { layer: 'infrastructure', confidence: 'reconstructed', liberty: doc.liberty };
    group.add(mesh);
    return mesh;
  })();

  // ---- the ways, the trips ----
  const sp = doc.speeds, ways = new Map();
  for (const [rid, r] of Object.entries(doc.routes)) for (const d of ['out', 'in']) {
    const w = wayOf(r[d].pts ? r[d] : { ...r[d], ...doc.ways?.[r[d].way] });
    w.key = `${rid}:${d}`; w.road = rid; w.dir = d; w.shed = r[d].shed_track;
    w.stop = r[d].stop_s ?? 4; w.cityEnd = r[d].city_end_s ?? w.length; w.portal = Boolean(r[d].portal);
    ways.set(w.key, w);
  }
  const tables = new Map();
  const vmaxOf = (w) => (s) => (s < w.cityEnd ? sp.city_m_s : sp.country_m_s);
  function tableFor(w, dir, L) {
    const key = `${w.key}:${dir}:${L.toFixed(1)}`;
    let t = tables.get(key);
    if (t) return t;
    // a way that ends at a portal (the drawn track stops short of the city's edge): the train stops
    // there, whole on the track, and comes and goes only out of the eye's sight
    t = dir === 'out'
      ? runTable(w.stop + L, w.portal ? w.length - 2 : w.length + L + 10, vmaxOf(w), { accel: sp.accel_m_s2, brake: sp.brake_m_s2, fromRest: true, toRest: w.portal })
      : runTable(w.portal ? w.length - L - 2 : w.length + 5, w.stop, vmaxOf(w), { accel: sp.accel_m_s2, brake: sp.brake_m_s2, fromRest: w.portal, toRest: true });
    tables.set(key, t);
    return t;
  }
  const preS = (doc.dwell?.out_made_up_min ?? 25) * 60, standS = (doc.dwell?.in_stand_min ?? 12) * 60;
  const trips = doc.trips.map((x) => {
    const w = ways.get(`${x.road}:${x.dir}`);
    if (!w) return null;
    const cons = consistOf(x.consist, stock);
    const table = tableFor(w, x.dir, cons.length);
    const t0 = x.t * 60;
    // the trip's span on the day's clock: [start, end] seconds relative to t0
    const span = x.dir === 'out' ? [-preS, table.T] : [-table.T, standS];
    return { ...x, way: w, cons, table, t0, span, state: 'idle', head: null, speed: 0, roll: 0, smokeAt: 0, station: doc.routes[x.road]?.[x.dir],
      lag: 0, rate: 1, vs: 0, motion: 0, flag: 0, stopAsked: false, boarding: false, driven: false, blend: null };
  }).filter(Boolean);

  // the switching engines: each works its beat back and forth all day, never coming or going
  for (const l of doc.locals ?? []) {
    const w = wayOf(l);
    w.key = `local:${l.id}`; w.road = l.road; w.dir = 'out'; w.shed = `local:${l.id}`; w.stop = 0; w.cityEnd = w.length;
    const cons = consistOf(l.consist, stock);
    const table = runTable(l.a_s, l.b_s, () => l.speed_m_s, { accel: sp.accel_m_s2, brake: sp.brake_m_s2, fromRest: true, toRest: true });
    const period = 2 * (table.T + l.dwell_s);
    trips.push({ id: l.id, road: l.road, dir: 'out', kind: 'local', local: l, way: w, cons, table, period, t0: 0, span: [-DAY, DAY],
      state: 'shown', head: l.a_s, speed: 0, roll: 0, smokeAt: 0,
      lag: 0, rate: 1, vs: 0, motion: 0, flag: 0, stopAsked: false, boarding: false, driven: false, blend: null });
  }
  // T-4935: the trains that run by, from one end of their way to the other, standing where they stop
  for (const x of doc.through ?? []) {
    if (!ways.has(`through:${x.way}`)) {
      const w = wayOf(doc.ways[x.way]);
      w.key = `through:${x.way}`; w.road = x.road; w.dir = 'out'; w.shed = w.key; w.stop = 0; w.cityEnd = w.length; w.portal = false;
      ways.set(w.key, w);
    }
    const w = ways.get(`through:${x.way}`), cons = consistOf(x.consist, stock);
    const key = JSON.stringify([x.way, x.stops ?? [], x.speed_m_s, x.accel_m_s2]);
    if (!tables.has(key)) tables.set(key, throughTable(w, x));
    const table = tables.get(key);
    trips.push({ ...x, dir: 'out', way: w, cons, table, t0: x.t * 60, span: [0, table.T], state: 'idle', head: null, speed: 0, roll: 0, smokeAt: 0,
      lag: 0, rate: 1, vs: 0, motion: 0, flag: 0, stopAsked: false, boarding: false, driven: false, blend: null });
  }
  /** A through train's run: at speed from its way's start, to a stand at each stop, and on past its end. */
  function throughTable(w, x) {
    const legs = [], run = { accel: x.accel_m_s2 ?? sp.accel_m_s2, brake: x.brake_m_s2 ?? sp.brake_m_s2 }, v = () => x.speed_m_s;
    let s = 0, T = 0;
    for (const q of [...(x.stops ?? []), { s: w.length, dwell_s: 0 }]) {
      const end = q.s >= w.length, r = runTable(s, q.s, v, { ...run, fromRest: s > 0, toRest: !end });
      legs.push({ t: T, r, end: T + r.T }); T += r.T + (q.dwell_s ?? 0); s = q.s;
    }
    const at = (tt) => { let k = 0; while (k < legs.length - 1 && tt >= legs[k + 1].t) k++; return legs[k]; };
    return { T, sAt: (tt) => { const l = at(tt); return l.r.sAt(tt - l.t); }, speedAt: (tt) => { const l = at(tt); return tt > l.end ? 0 : l.r.speedAt(tt - l.t); } };
  }
  const tripById = new Map(trips.map(x => [x.id, x]));
  // T-4157: the depots' platforms by the way their trains stand on
  const platformOfWay = new Map();
  for (const st of doc.stations ?? []) for (const pf of st.platforms ?? []) platformOfWay.set(pf.way, { station: st.id, platform: pf });
  /** The point of platform `pf` beside s along its way (its points are evenly spread from s0 to s1), or null off its ends. */
  function platformAt(pf, s) {
    const pts = pf.pts, n = pts.length;
    if (!(n > 1) || s < pf.s0 - 0.01 || s > pf.s1 + 0.01) return null;
    const f = ((s - pf.s0) / Math.max(1e-6, pf.s1 - pf.s0)) * (n - 1), i = Math.min(n - 2, Math.max(0, Math.floor(f))), k = f - i;
    return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k];
  }
  /** T-4157: where a passenger trip runs to or from (its road's `bound`: a through train's far end, else the nearer town), or null. */
  function boundOf(x) {
    if (!x || x.local || x.kind === 'freight') return null;
    const b = roadsList[roadIndex.get(x.road) ?? 0]?.bound ?? {};
    return (x.kind === 'express' || x.kind === 'mail' ? b.through : b.near ?? b.through) ?? null;
  }
  /** T-4157: a trip in words: "the 4:30 p.m. Michigan Central express for Detroit", "the Rock Island mail in from Davenport at 6:10 a.m.". */
  function serviceWords(x) {
    const road = roadsList[roadIndex.get(x.road) ?? 0];
    const name = roadName(road);
    if (LANG === 'es') return tripWordsEs({ dir: x.dir, kind: x.kind, t: x.t, road: x.kind === 'freight' && /freight/i.test(name) ? '' : name, bound: boundOf(x), local: !!x.local });
    if (x.local) return x.local.name ?? `the ${name} switching engine`;
    const hhmm = clockWordsOf(x.t);
    if (x.kind === 'freight') return x.dir === 'out' ? `the ${hhmm} ${name} freight` : `the ${name} freight in at ${hhmm}`;
    const far = boundOf(x);
    const kind = x.kind === 'suburban' ? 'suburban train' : x.kind === 'accommodation' ? 'accommodation' : x.kind;
    return x.dir === 'out' ? `the ${hhmm} ${name} ${kind}${far ? ` for ${far}` : ''}` : `the ${name} ${kind}${far ? ` from ${far}` : ''}, in at ${hhmm}`;
  }
  /** A switching engine's head at clock c (seconds): stand, run out, stand, run back. */
  function localHead(x, c) {
    const l = x.local, T = x.table.T, dw = l.dwell_s;
    const u = (((c + l.phase_s) % x.period) + x.period) % x.period;
    if (u < dw) return l.a_s;
    if (u < dw + T) return x.table.sAt(u - dw);
    if (u < 2 * dw + T) return l.b_s;
    return l.a_s + l.b_s - x.table.sAt(u - 2 * dw - T);
  }

  // the fire: the depots it reaches close; read once a fire time is first set
  const stationOfRoad = new Map(roadsList.map(r => [r.id, r.station]));
  let fire = null, fireAsked = false;
  const closedAt = new Map();   // station id -> fire minute it closes
  const askFire = () => {
    fireAsked = true;
    (async () => {
      const r = await fetch(new URL('fire/1871.json', dataBase));
      if (!r.ok) throw Error(`fire HTTP${r.status}`);
      fire = createFireMap(await r.json());
      for (const st of doc.stations ?? []) {
        const m = fire.catchAt(st.e, st.n);
        if (m !== null && Number.isFinite(m)) closedAt.set(st.id, m - (doc.fire?.close_before_catch_min ?? 45));
      }
    })().catch(error => problems.push(`trains: the fire's clock: ${error.message}`));
  };
  const fireMinute = () => { const iso = fireTime(); if (!iso) return null; const m = minutesOf(String(iso).slice(0, 16)); return Number.isFinite(m) ? m : null; };
  const depotClosed = (roadId) => {
    const m = fireMinute();
    if (m === null) return false;
    if (!fireAsked) askFire();
    const at = closedAt.get(stationOfRoad.get(roadId));
    return at !== undefined && m >= at;
  };

  // ---- standing cars: their matrices once ----
  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(1, 1, 1), tmpP = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const standing = doc.standing.map((c) => {
    const de = c.yaw_to[0] - c.yaw_from[0], dn = c.yaw_to[1] - c.yaw_from[1];
    const yaw = Math.atan2(de, -dn);
    const m = new THREE.Matrix4().compose(new THREE.Vector3(c.e, c.y, -c.n), new THREE.Quaternion().setFromAxisAngle(UP, yaw), new THREE.Vector3(1, 1, 1));
    return { ...c, yaw, m, color: liveryOf(c.road, c.kind === 'coach' || c.kind === 'baggage' ? 'coach' : 'freight'), length: stock[c.kind].length_m };
  });
  // the walker's grid over the standing cars
  const GRID = 64, grid = new Map();
  standing.forEach((c, i) => { const k = `${Math.floor(c.e / GRID)},${Math.floor(c.n / GRID)}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });

  // ---- per frame ----
  let clock = null, lastHour = null, init = true, hide = false;
  const frustum = new THREE.Frustum(), projScreen = new THREE.Matrix4(), sphere = new THREE.Sphere();
  const camPos = new THREE.Vector3();
  const tmpA = {}, tmpB = {};
  const movingCars = [];   // this frame's moving cars, for the walker

  /** Can the eye not see a train whose cars span head s0..s1 on way w? */
  function unseen(w, sA, sB) {
    const a = w.at(sA, tmpA), b = w.at(sB, tmpB);
    const cx = (a.e + b.e) / 2, cn = (a.n + b.n) / 2;
    const r = Math.hypot(a.e - b.e, a.n - b.n) / 2 + 8;
    const d = Math.hypot(cx - camPos.x, cn + camPos.z);
    if (d - r > (doc.vanish_m ?? VANISH_M)) return true;
    sphere.center.set(cx, a.y + 2, -cn); sphere.radius = r + 6;
    return !frustum.intersectsSphere(sphere);
  }
  /** The cars' span on its way: [lo, hi] of s. */
  const spanOf = (x, head) => (x.dir === 'out' ? [head - x.cons.length, head] : [head, head + x.cons.length]);
  /** Is the stretch [lo, hi] of shed track `shed` clear of every shown train? */
  function clear(shed, lo, hi, self) {
    for (const o of trips) {
      if (o === self || o.state !== 'shown' || o.way.shed !== shed || o.head === null) continue;
      const [a, b] = spanOf(o, o.head);
      if (a < hi + 12 && b > lo - 12) return false;
    }
    return true;
  }

  function advance(x, dt) {
    // T-3945 ride: a train under the visitor's hand on the throttle is moved by `move`, not the clock
    if (x.driven) return;
    if (x.local) {
      // the fire: a switching engine whose depot has closed stands where it is
      const closed = depotClosed(x.road) && x.head !== null;
      if (!closed) pace(x, dt, clock - x.lag);
      const head = closed ? x.head : localHead(x, clock - x.lag);
      moveTo(x, blended(x, head, dt), dt); x.state = 'shown';
      return;
    }
    const rel = daySpan(x.t0, clock);
    const inWindow = rel >= x.span[0] && rel < x.span[1];
    if (x.state === 'done') { if (!inWindow && rel < x.span[0] - 120) x.state = 'idle'; return; }
    if (x.state === 'idle') {
      if (!inWindow) return;
      if (depotClosed(x.road) && rel < 0) return;    // the fire: no train made up or sent in
      const head = headAt(x, rel);
      const [lo, hi] = spanOf(x, head);
      if (!init && !unseen(x.way, lo, hi)) return;
      // T-3945 ride: nor where the visitor's train stands or runs
      if (!clear(x.way.shed, lo, hi, x) || nearVisitor(x, lo, hi)) { if (init) x.state = 'done'; return; }
      x.state = 'shown'; x.head = head; x.roll = 0; x.lag = 0; x.rate = 1; x.vs = 0; x.motion = 0;
      return;
    }
    // shown: on its own clock, `lag` behind the day's (T-3945 ride)
    pace(x, dt, rel - x.lag);
    const relL = rel - x.lag;
    let head = headAt(x, relL);
    if (x.dir === 'in') {
      // stop behind a train still standing on the platform
      for (const o of trips) {
        if (o === x || o.state !== 'shown' || o.way.shed !== x.way.shed || o.head === null) continue;
        const [, ohi] = spanOf(o, o.head);
        const [olo] = spanOf(o, o.head);
        if (olo < x.head && head < ohi + 14) head = Math.max(head, ohi + 14);
      }
      if (x !== vtrip && relL >= standS && unseen(x.way, ...spanOf(x, head))) { retire(x); return; }
    } else if (x !== vtrip && relL >= x.span[1] && (!x.way.portal || unseen(x.way, ...spanOf(x, head)))) { retire(x); return; }
    moveTo(x, blended(x, head, dt), dt);
  }
  /** A trip gone from the scene: its own clock back to the day's. */
  function retire(x) {
    x.state = 'done'; x.head = null;
    x.lag = 0; x.rate = 1; x.vs = 0; x.motion = 0; x.flag = 0; x.stopAsked = false; x.boarding = false; x.blend = null;
  }
  /** Its head to `head` this frame: its speed along its way (`vs`, signed), which way it goes (`motion`: +1 the way its
   *  engine faces, -1 backing, 0 standing) and its wheels' turn. */
  function moveTo(x, head, dt) {
    const d = x.head === null ? 0 : head - x.head, sg = x.dir === 'out' ? 1 : -1;
    x.vs = dt > 0 ? d / dt : 0;
    x.speed = Math.abs(x.vs);
    x.motion = Math.abs(d) > 1e-5 ? Math.sign(d) * sg : 0;
    x.roll += d * sg;
    x.head = head;
  }
  function headAt(x, rel) {
    if (x.local) return localHead(x, x.t0 + rel);
    if (x.dir === 'out') return rel < 0 ? x.way.stop + x.cons.length : x.table.sAt(rel);
    return rel < 0 ? x.table.sAt(rel + x.table.T) : x.way.stop;
  }

  // ---- T-3945 ride: the visitor's train, and the trains about it ----
  let vtrip = null;          // the trip the visitor is aboard or boarding, or null
  let inside = null;         // { trip, car } | { standing }: the car the eye is inside, not drawn from outside
  /** How far short of another train, a car standing or the end of its line a train pulls up (m). */
  const GAP_M = 14;
  const FREE_STEP = 3, CG = 32;
  const carGrid = new Map();   // last frame's moving cars by 32 m cell
  const cellKey = (i, j) => `${i},${j}`;
  const tmpF = {}, tmpG = {};
  /** Its head's limits with the visitor aboard: from the buffer stop at the depot to short of the city's edge. */
  function bounds(x) {
    const L = x.cons.length, w = x.way;
    if (x.local) return [L + 2, w.length - 2];
    if (x.dir === 'out') return [w.stop + L, w.cityEnd - 15];
    return [w.stop, w.cityEnd - L - 15];
  }
  /** Is a car in the way of a train at (pe, pn) going (me, mn)? `who` 'visitor': only the visitor's train counts;
   *  'others': every other train and car. A train coming the other way is passed (as the time-table runs them),
   *  except where the visitor drives one of the two. */
  function hits(c, pe, pn, me, mn, strict) {
    const dx = pe - c.e, dy = pn - c.n, fe = Math.sin(c.yaw), fn = -Math.cos(c.yaw);
    if (Math.abs(dx * fn - dy * fe) > 2.4 || Math.abs(dx * fe + dy * fn) > c.length / 2 + 1) return false;
    if (strict || !c.x || !c.x.motion) return true;
    return (fe * me + fn * mn) * c.x.motion > -0.3;
  }
  function blockedAt(pe, pn, x, who, me, mn, strict) {
    const gi = Math.floor(pe / CG), gj = Math.floor(pn / CG);
    for (let a = gi - 1; a <= gi + 1; a++) for (let b = gj - 1; b <= gj + 1; b++) {
      for (const c of carGrid.get(cellKey(a, b)) ?? []) {
        if (c.x === x || (who === 'visitor' && c.x !== vtrip)) continue;
        if (hits(c, pe, pn, me, mn, strict)) return true;
      }
    }
    if (who !== 'others') return false;
    const si = Math.floor(pe / GRID), sj = Math.floor(pn / GRID);
    for (let a = si - 1; a <= si + 1; a++) for (let b = sj - 1; b <= sj + 1; b++) {
      for (const i of grid.get(`${a},${b}`) ?? []) if (hits(standing[i], pe, pn, me, mn, true)) return true;
    }
    return false;
  }
  /**
   * Metres clear along x's way from its leading end going `dirS` (+1 up its way, -1 down it), up to `maxM`:
   * { m, why } (why: 'train', 'end' — the end of the line on the map — 'buffer', or null when clear).
   */
  function freeAhead(x, head, dirS, maxM, who) {
    const [lo, hi] = spanOf(x, head);
    const front = dirS > 0 ? hi : lo, w = x.way;
    const f = w.at(front, tmpF), me = f.de * dirS, mn = f.dn * dirS;
    const strict = who === 'visitor' ? !!vtrip?.driven : x.driven;
    let lim = maxM, why = null;
    if (who === 'others') {
      // the end of the line on the map ahead of it; and, driven, the buffer stop behind (a time-table stops there itself)
      const [b0, b1] = bounds(x), room = dirS > 0 ? b1 - head : head - b0;
      const end = dirS * (x.dir === 'out' ? 1 : -1) > 0 ? 'end' : 'buffer';
      if (room < lim && (end === 'end' || x.driven)) { lim = Math.max(0, room); why = end; }
    }
    // T-4170: and, driven, a swing span open ahead (`bridge`)
    if (who === 'others' && gateList.length) {
      const g = gateAhead(x, head, dirS, lim);
      if (g < lim) { lim = Math.max(0, g - GAP_M); why = 'bridge'; }
    }
    for (let s = FREE_STEP; s <= lim; s += FREE_STEP) {
      const p = w.at(front + dirS * s, tmpG);
      if (blockedAt(p.e, p.n, x, who, me, mn, strict)) return { m: s - FREE_STEP, why: 'train' };
    }
    return { m: lim, why };
  }
  // ---- T-4170 (L1, left by T-4117): the railways' swing spans --------------------------------------
  // A span swung open for a vessel (swing-bridges-1871.js) is no road: every train, the visitor's
  // too, pulls up GAP_M short of it at its brake and goes on once it has swung shut. The bridges
  // tell the trains which spans are not shut (`setGates`), as boxes: { c: [e, n], ue, un, half, wide }.
  let gates = null, gateList = [];
  /** Metres along x's way from its leading end going `dirS` to the first span not shut, out to `maxM`, or Infinity. */
  function gateAhead(x, head, dirS, maxM) {
    if (!gateList.length) return Infinity;
    const [lo, hi] = spanOf(x, head);
    const front = dirS > 0 ? hi : lo, w = x.way;
    let past = null;
    for (let s = 0; s <= maxM; s += FREE_STEP) {
      const p = w.at(front + dirS * s, tmpG);
      for (const g of gateList) {
        if (past?.has(g)) continue;
        const de = p.e - g.c[0], dn = p.n - g.c[1];
        if (Math.abs(de * g.ue + dn * g.un) < g.half && Math.abs(-de * g.un + dn * g.ue) < g.wide) {
          if (doc.follow && s === 0) { (past ??= new Set()).add(g); continue; }   // T-4935: already on it, it goes on clear
          return s;
        }
      }
    }
    return Infinity;
  }
  /** Would a train whose cars span lo..hi of its way stand on or close to the visitor's train? */
  function nearVisitor(x, lo, hi) {
    if (!vtrip || vtrip === x) return false;
    for (let s = lo - 40; s <= hi + 40; s += FREE_STEP) {
      const p = x.way.at(s, tmpG);
      if (blockedAt(p.e, p.n, x, 'visitor', 0, 0, true)) return true;
    }
    return false;
  }
  /**
   * How fast its own clock runs: it eases to nought at its brake (waved down, asked to stop, the visitor
   * boarding, the visitor's train in its way, or the end of the line on the map with the visitor aboard)
   * and back to one at its pull. While it is below one the train's time-table runs late (`lag`).
   */
  function pace(x, dt, relL) {
    if (!(vtrip || x.flag > 0 || x.stopAsked || x.boarding || x.rate < 1 || gateList.length || doc.follow) || !(dt > 0) || x.head === null) return;
    const h0 = headAt(x, relL), h1 = headAt(x, relL + 1);
    const vT = Math.abs(h1 - h0), dirS = Math.sign(h1 - h0);
    let want = 1;
    if (x.boarding || x.stopAsked || x.flag > 0) want = 0;
    // T-4170: a swing span open ahead: it pulls up short of it (the cheap test first: a span near at all)
    else if (dirS !== 0 && gateList.length) {
      const v = vT * x.rate, need = v * v / (2 * sp.brake_m_s2) + GAP_M;
      const p = x.way.at(x.head, tmpF);
      if (gateList.some((g) => Math.hypot(g.c[0] - p.e, g.c[1] - p.n) < need + g.half + x.cons.length + 20)
        && gateAhead(x, x.head, dirS, need + 6) < need) want = 0;
    }
    // T-4935: a car held ahead on its own way holds the next one behind it
    if (want === 1 && dirS > 0 && doc.follow) {
      const v = vT * x.rate, need = v * v / (2 * sp.brake_m_s2) + 4;
      if (trips.some((o) => o !== x && o.way === x.way && o.state === 'shown' && o.head !== null && o.head > x.head && o.head - o.cons.length - x.head < need)) want = 0;
    }
    if (want === 1 && dirS !== 0 && vtrip) {
      const v = vT * x.rate, need = v * v / (2 * sp.brake_m_s2) + GAP_M;
      // a train far from the visitor's goes on unasked (the cheap test first)
      const vc = vtrip.head === null ? null : vtrip.way.at(vtrip.head, tmpF);
      const p = x.way.at(x.head, tmpG);
      if (x === vtrip || (vc && Math.hypot(vc.e - p.e, vc.n - p.n) < need + vtrip.cons.length + x.cons.length + 60)) {
        const free = freeAhead(x, x.head, dirS, need + 6, x === vtrip ? 'others' : 'visitor');
        if (free.m < (free.why === 'end' ? need - GAP_M + 2 : need)) want = 0;
      }
    }
    if (x.flag > 0 && x.rate < 0.02) x.flag = Math.max(0, x.flag - dt);   // it waits its while for the visitor, then goes on
    const k = dt * (want < x.rate ? sp.brake_m_s2 : sp.accel_m_s2) / Math.max(0.3, vT);
    x.rate = want < x.rate ? Math.max(want, x.rate - k) : Math.min(want, x.rate + k);
    x.lag += dt * (1 - x.rate);
  }
  /** Handed back: three seconds from where the visitor left it (going on at their speed) onto its time-table. */
  function blended(x, head, dt) {
    const b = x.blend;
    if (!b) return head;
    b.t += Math.max(0, dt);
    const u = Math.min(1, b.t / 3), k = u * u * (3 - 2 * u), free = b.h0 + b.v0 * b.t * (1 - u / 2);
    if (u >= 1) x.blend = null;
    return free + (head - free) * k;
  }
  /** Its own clock set where its time-table has its head nearest where the visitor left it. */
  function rejoin(x) {
    const h = x.head;
    if (x.local) {
      let best = clock, bd = Infinity;
      for (let c = clock - x.period; c <= clock; c += 1) { const d = Math.abs(localHead(x, c) - h) + 1e-4 * (clock - c); if (d < bd) { bd = d; best = c; } }
      for (let c = best - 1; c <= best + 1; c += 0.05) { const d = Math.abs(localHead(x, c) - h) + 1e-4 * (clock - c); if (d < bd) { bd = d; best = c; } }
      x.lag = clock - best;
    } else {
      const rel = daySpan(x.t0, clock);
      const [lo, hi] = x.dir === 'out' ? [x.span[0], x.table.T] : [-x.table.T, standS];
      let best = rel, bd = Infinity;
      const at = (r) => Math.abs(headAt(x, r) - h) + 1e-4 * Math.abs(r - rel);
      for (let r = lo; r <= hi; r += 1) { const d = at(r); if (d < bd) { bd = d; best = r; } }
      for (let r = best - 1; r <= best + 1; r += 0.05) { const d = at(r); if (d < bd) { bd = d; best = r; } }
      x.lag = rel - best;
    }
    x.blend = { t: 0, h0: h, v0: Math.max(-14, Math.min(14, x.vs)) };
    x.rate = 1;
  }
  /** Car `ci` of trip x where its head is now: { e, n, y, yaw, length, kind }. */
  function tripCar(x, ci, out) {
    const sgn = x.dir === 'out' ? 1 : -1, car = x.cons.cars[ci];
    const front = x.head - sgn * car.u, rear = front - sgn * car.length, inset = car.length * 0.22;
    carPose(x.way, front - sgn * inset, rear + sgn * inset, out);
    out.length = car.length; out.kind = car.kind;
    return out;
  }
  // the tracks the trains run on, by 16 m cell, for a visitor put down beside the line (never on it)
  let trackCells = null;
  function tracksIndex() {
    trackCells = new Map();
    const add = (a, b) => {
      const i0 = Math.floor(Math.min(a[0], b[0]) / 16), i1 = Math.floor(Math.max(a[0], b[0]) / 16);
      const j0 = Math.floor(Math.min(a[1], b[1]) / 16), j1 = Math.floor(Math.max(a[1], b[1]) / 16);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = cellKey(i, j); if (!trackCells.has(k)) trackCells.set(k, []); trackCells.get(k).push([a, b]); }
    };
    const lines = [...new Set([...ways.values()].map(w => w.route.pts)), ...(doc.locals ?? []).map(l => l.pts)];
    for (const pts of lines) for (let i = 1; i < pts.length; i++) add(pts[i - 1], pts[i]);
  }
  function trackNear(e, n, r) {
    if (!trackCells) tracksIndex();
    for (let i = Math.floor((e - r) / 16); i <= Math.floor((e + r) / 16); i++) for (let j = Math.floor((n - r) / 16); j <= Math.floor((n + r) / 16); j++) {
      for (const [a, b] of trackCells.get(cellKey(i, j)) ?? []) {
        const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
        const t = L2 ? Math.max(0, Math.min(1, ((e - a[0]) * dx + (n - a[1]) * dy) / L2)) : 0;
        if (Math.hypot(e - a[0] - t * dx, n - a[1] - t * dy) < r) return true;
      }
    }
    return false;
  }

  // one car's pose from its two truck points on the way
  const pa = {}, pb = {};
  function carPose(w, sFront, sRear, out) {
    w.at(sFront, pa); w.at(sRear, pb);
    out.e = (pa.e + pb.e) / 2; out.n = (pa.n + pb.n) / 2; out.y = (pa.y + pb.y) / 2;
    out.yaw = Math.atan2(pa.e - pb.e, -(pa.n - pb.n));
    return out;
  }

  const cursor = {};
  const pose = {};
  function put(mesh, m, color, seed = 0) {
    const i = cursor[mesh.name] ?? 0;
    if (i >= mesh.instanceMatrix.count) return -1;
    mesh.setMatrixAt(i, m);
    if (color) mesh.setColorAt(i, color);
    mesh.geometry.attributes.aWxSeed?.setX(i, seed);
    cursor[mesh.name] = i + 1;
    return i;
  }
  const lettM = new THREE.Matrix4(), lettL = new THREE.Matrix4(), rotR = new THREE.Matrix4().makeRotationY(Math.PI / 2), rotL = new THREE.Matrix4().makeRotationY(-Math.PI / 2);
  function letter(kind, roadId, m) {
    if (extraKinds[kind]?.letters && letters) { for (const spec of extraKinds[kind].letters) letterOn(spec, roadId, m); return; }
    const spec = LETTERING[kind];
    if (!spec || !letters) return;
    letterOn(spec, roadId, m);
  }
  function letterOn(spec, roadId, m) {
    const row = roadIndex.get(roadId) ?? 0;
    for (const s of [1, -1]) {
      const i = cursor[letters.name] ?? 0;
      if (i >= letters.instanceMatrix.count) return;
      lettL.makeScale(spec[1], spec[2], 1).premultiply(s > 0 ? rotR : rotL);
      lettL.setPosition(s * spec[4], spec[3], spec[5] * s);
      lettM.multiplyMatrices(m, lettL);
      letters.setMatrixAt(i, lettM);
      letterCell.setXY(i, spec[0], row);
      cursor[letters.name] = i + 1;
    }
  }
  const farM = new THREE.Matrix4(), farS = new THREE.Matrix4(), dM = new THREE.Matrix4(), dL = new THREE.Matrix4(), dR = new THREE.Matrix4();
  const cam = { x: 0, z: 0 };
  const motion = locoMotion(0), WHEELSET_R = 0.42, flipY = new THREE.Matrix4().makeRotationY(Math.PI);
  // T-4168: a car's wear seed, steady for the car: a standing car's by its place in the yard, a train's by the trip and its place in it
  const tripSeed = new WeakMap();
  let tripSeeds = 0;
  const seedOfTrip = (x) => { if (!tripSeed.has(x)) tripSeed.set(x, 1000 + 37 * ++tripSeeds); return tripSeed.get(x); };
  /** Whether the eye is within `r` of the car standing at `m`, `length` long: its distance to the car's middle line. */
  const besideEye = (m, length, r) => {
    const q = m.elements, dx = cam.x - q[12], dz = cam.z - q[14];
    if (!r || Math.hypot(dx, dz) > r + length / 2) return false;
    const along = Math.max(-length / 2, Math.min(length / 2, dx * q[8] + dz * q[10]));
    return Math.hypot(dx - along * q[8], dz - along * q[10]) < r;
  };
  function drawCar(kind, roadId, m, e, n, color, tier, roll = null, loco = false, seed = 0) {
    const d = Math.hypot(e - cam.x, n + cam.z);
    if (d < NEAR_M[tier]) {
      const mk = meshKind(kind, roadId);
      // a standing car (no roll) past MID_M is its middle-distance shape; a moving one keeps its turning wheels to NEAR_M
      if (roll === null && d >= MID_M[tier] && midMeshes[mk]) {
        put(midMeshes[mk], m, color, seed);
        if (d < LETTER_M[tier]) letter(kind, roadId, m);
        return;
      }
      if (!besideEye(m, stock[kind]?.length_m ?? 10, FINE_CAR_M[tier]) || put(fineMesh(mk), m, color, seed) < 0) put(meshes[mk], m, color, seed);
      roll ??= 0;
      for (const { z, r } of AXLES[mk]) {
        // the wheelset is drawn at 0.42 m; an engine truck's smaller wheels are the same set scaled about its axle
        dL.makeTranslation(0, r, z);
        if (r !== WHEELSET_R) dL.multiply(farS.makeScale(1, r / WHEELSET_R, r / WHEELSET_R));
        dL.multiply(dR.makeRotationX(roll / r));
        dM.multiplyMatrices(m, dL);
        // close by, the fine set (FINE_WHEEL_M), each axle by its own distance; the plain one past it or when they are all out
        const fine = FINE_WHEEL_M[tier] > 0 && Math.hypot(dM.elements[12] - cam.x, dM.elements[14] - cam.z) < FINE_WHEEL_M[tier];
        if (!fine || put(wheelsetsFine, dM, null) < 0) put(wheelsets, dM, null);
      }
      if (d < LETTER_M[tier]) letter(kind === 'loco' ? null : kind === 'tender' ? 'tender' : kind, roadId, m);
      // T-4923: only the far body includes its own drivers. Keep the large
      // wheels on the near one even after the finer moving gear drops out.
      if (loco) {
        // the drivers, each side's rods and crosshead, where the roll puts them (locoMotion: the right side leads a quarter)
        locoMotion(roll, motion);
        for (const o of motion.sides) {
          const s = o.s, xw = s * (GAUGE_HALF + 0.03);
          for (const z of DRIVERS_Z) {
            dL.makeTranslation(xw, DRIVER_R, z);
            if (s < 0) dL.multiply(flipY);
            dL.multiply(dR.makeRotationX(s > 0 ? o.a : -o.a));
            dM.multiplyMatrices(m, dL);
            put(drivers, dM, null);
          }
          if (d >= WHEEL_M[tier]) continue;
          dL.makeTranslation(s * LOCO.sideX, o.pinY, o.pinZR);
          put(sideRods, dM.multiplyMatrices(m, dL), null);
          dL.makeTranslation(s * LOCO.mainX, LOCO.cylY, o.zc).multiply(dR.makeRotationX(-o.tilt));
          put(mainRods, dM.multiplyMatrices(m, dL), null);
          dL.makeTranslation(s * LOCO.cylX, LOCO.cylY, o.zc);
          put(crossheads, dM.multiplyMatrices(m, dL), null);
        }
      }
    } else if (doc.mid_far && !loco && midMeshes[meshKind(kind, roadId)] && d < 4 * NEAR_M[tier]) {
      put(midMeshes[meshKind(kind, roadId)], m, color, seed);
    } else if (loco) {
      put(locoFar[stackOf.get(roadId) ?? 'balloon'], m, color);
    } else {
      const st = stock[kind];
      farS.makeScale(st.width_m, st.height_m - 0.55, st.length_m - 0.4).setPosition(0, 0.55, 0);
      farM.multiplyMatrices(m, farS);
      put(farBox, farM, color);
    }
  }
  // the smoke and steam: each engine near the eye keeps its own puffs where they were let go, in the world, and they rise,
  // spread and drift on the wind; the stack beats four times a turn of the drivers, harder the faster and the harder it works
  const smokeM = new THREE.Matrix4(), smokeQ = new THREE.Quaternion(), smokeP = new THREE.Vector3(), smokeSc = new THREE.Vector3();
  // T-4486: keep the plume's slow horizontal drift, with the direction of the town's wind.
  const driftMps = Math.hypot(1.1, 0.6);
  const SMOKE_COLOR = { coal: C('#4a4541'), wood: C('#857e74'), steam: C('#f1f0ec') };   // T-4146: wood a shade deeper
  const BEAT_M = (2 * Math.PI * DRIVER_R) / 4;
  const rings = new Map();             // trip -> { puffs: [], beat, lastRoll, blow, cock }
  let smokeT = 0;
  // T-4121: what is heard of the engines (city-audio.js, `heard()`): each exhaust beat and each jet of the
  // cylinder cocks where it is thrown out, a whistle as an engine starts away from a stand, and the
  // standing engines whose safety valves are lifting. Wall-clock stamped, so the sound keeps their rhythm.
  const sounds = [], valves = [];
  let soundId = 0;
  function heardAt(kind, p, work = 1) {
    const now = performance.now();
    sounds.push({ id: ++soundId, kind, x: p.x, y: p.y, z: p.z, work, t: now });
    while (sounds.length && (sounds.length > 48 || now - sounds[0].t > 2000)) sounds.shift();
  }
  const pv = new THREE.Vector3(), pvLast = new THREE.Vector3();
  // T-4146: the smoke clock at the END of the frame being drawn (smokeT moves on after the engines are read), so a puff
  // let go this frame is as young as it should be however long the frame was, never aged by the whole of a long one
  let frameEnd = 0;
  function emit(R, kind, p, o) {
    if (R.puffs.length >= PUFF_RING) R.puffs.shift();
    R.puffs.push({ x: p.x, y: p.y, z: p.z, driftAge: 0, t: frameEnd - (o.age0 ?? 0), kind, life: o.life, v: o.v ?? 0, size: o.size ?? 0.6, grow: o.grow ?? 3,
      vx: o.vx ?? 0, vz: o.vz ?? 0, a: o.a ?? 0.7, k: o.k ?? 1.6, buoy: o.buoy ?? 0.45 });
  }
  // T-4146: the plume. The stack's exhaust leaves it as a continuous column (PLUME_HZ puffs a second, set down along the
  // stack's path through the frame and aged to match, so a fast train or a slow frame leaves no gaps), carrying most of
  // the engine's own speed off the stack and losing it to the air within a second or two, so the column bends back
  // from the stack and streams out behind with the train's speed and the wind. Thrown up a metre or two, it rises
  // slowly after, widens and thins out over its life; each exhaust beat (four a turn of the drivers) thickens it.
  // Before, a beat threw one small puff up at 4-9 m/s that only faded in after leaving the stack: the stack showed
  // nothing and a few dark balls hung metres over the train (T-4146).
  const PLUME_HZ = 16, CARRY = 0.85;
  // how thick each fuel's column is: wood smoke is paler, so it is let go thicker to read against the sky as a plume
  const PLUME_DENSITY = { coal: 1, wood: 2.2 };
  // the column's width as it leaves the stack: the straight stack's cap, the balloon's netting, the diamond's cone
  const PLUME_MOUTH = { straight: 0.42, balloon: 0.8, diamond: 0.65 };
  /** Engine x's puffs this frame: its loco's matrix m, its fuel; the beats from how far its wheels turned. */
  function exhaust(x, m, fuel, dt) {   // (the visitor may drive one at five times an engineer's pace: drive-speed.js)
    let R = rings.get(x);
    // the road's own stack (T-4157: straight, balloon or diamond), else the one its fuel burns
    const stack = stackOf.get(x.road) ?? stackOfFuel(fuel);
    pv.set(0, (LOCO.stackTop[stack] ?? LOCO.stackTop[fuel]) + 0.05, LOCO.stackZ).applyMatrix4(m);
    // an engine come near the eye starts its plume from the next frame: the first has no path through the frame to lay it on
    if (!R) { rings.set(x, { puffs: [], beat: 0, lastRoll: x.roll, blow: 0, side: 0, still: 0, due: 0, last: pv.clone() }); return; }
    const dRoll = Math.abs(x.roll - R.lastRoll); R.lastRoll = x.roll;
    pvLast.copy(R.last); R.last.copy(pv);
    if (!(dt > 0)) return;
    frameEnd = smokeT + dt;
    const v = x.speed ?? 0, working = Math.min(1, 0.35 + v / 8);
    // the stack's own velocity this frame (a jump of more than 20 m past what its speed takes it is a re-placing, not motion)
    const jumped = pv.distanceTo(pvLast) > 20 + v * dt;
    const svx = jumped ? 0 : (pv.x - pvLast.x) / dt, svz = jumped ? 0 : (pv.z - pvLast.z) / dt;
    // T-4121: an engine that has stood a while whistles once as it starts away
    if (v >= 0.05) {
      if (R.still > 8) heardAt('whistle', new THREE.Vector3(0, LOCO.yB + 1.55, LOCO.domeZ + 0.55).applyMatrix4(m));
      R.still = 0;
    }
    let beats = 0;
    if (dRoll > 0 && dRoll < 20) {
      // past a dozen beats a second they run together to the ear: no more are thrown out than that
      R.beat += dRoll / Math.max(BEAT_M, v / 12);
      while (R.beat >= 1 && beats < 4) {
        R.beat -= 1; beats++;
        heardAt('chuff', pv, working);
        if (v < 3.2) {
          // starting away: the cylinder cocks open, a jet of steam out to each side at each beat
          R.side = 1 - R.side;
          const s = R.side ? 1 : -1;
          const q = new THREE.Vector3(s * (LOCO.cylX + 0.1), 0.42, LOCO.cylZ).applyMatrix4(m);
          const out = new THREE.Vector3(s, 0, 0.35).transformDirection(m).multiplyScalar(3.2);
          emit(R, 'steam', q, { life: 1.3, v: 0.4, size: 0.35, grow: 2.2, vx: out.x + svx * CARRY, vz: out.z + svz * CARRY, a: 0.8 });
          heardAt('cock', q);
        }
      }
    }
    if (v >= 0.05) {
      // working: the column, thicker for the beats in this frame; a long frame (a tab come back, a jump of the clock)
      // lets go only its last quarter second, so nothing is left hanging from where the engine was a while ago
      R.due += Math.min(dt, 0.25) * PLUME_HZ;
      const n = Math.min(8, Math.floor(R.due)); R.due -= n;
      for (let i = 0; i < n; i++) {
        const u = (i + 1) / n;                                   // where along this frame's path, and how old
        const p = new THREE.Vector3().lerpVectors(pvLast, pv, jumped ? 1 : u);
        const beat = beats > 0 && i === n - 1;
        emit(R, fuel, p, { age0: (1 - u) * Math.min(dt, 0.25), life: 3.6 + 2.2 * (1 - working), v: 1.6 + 1.6 * working + (beat ? 1.0 : 0), k: 2.6,
          buoy: 0.25, size: PLUME_MOUTH[stack] ?? 0.42, grow: 2.0 + 1.2 * working, vx: svx * CARRY, vz: svz * CARRY,
          a: Math.min(0.85, (0.2 + 0.1 * working) * (beat ? 1.4 : 1) * (PLUME_DENSITY[fuel] ?? 1)) });
      }
    } else {
      // standing: the blower's lazy smoke, and now and then the safety valves lifting on the dome
      R.due = 0; R.blow += dt; R.still += dt;
      if (R.blow > 0.35) { R.blow = 0; emit(R, fuel, pv, { life: 7, v: 0.9, k: 2, buoy: 0.4, size: 0.4, grow: 2.4, a: 0.3 }); }
      if (Math.floor(clock / 30) % 4 === 0) {
        const q = new THREE.Vector3(0.17, LOCO.yB + 0.66 + 1.25, LOCO.domeZ - 0.16).applyMatrix4(m);
        valves.push({ x: q.x, y: q.y, z: q.z });
        if (Math.random() < dt * 6) emit(R, 'steam', q, { life: 1.8, v: 3.5, size: 0.25, grow: 1.6, a: 0.7 });
      }
    }
  }
  function drawPuffs(camera) {
    for (const [x, R] of rings) {
      while (R.puffs.length && smokeT - R.puffs[0].t > R.puffs[0].life) R.puffs.shift();
      if (!R.puffs.length && (x.state !== 'shown' || !R.live)) { rings.delete(x); continue; }
      R.live = false;
      for (const q of R.puffs) {
        const age = smokeT - q.t, f = age / q.life;
        if (f < 0 || f > 1) continue;
        const i = cursor[smoke.name] ?? 0;
        if (i >= smoke.instanceMatrix.count) return;
        const rise = q.v * (1 - Math.exp(-q.k * age)) / q.k + q.buoy * age;    // thrown up, slowed by the air, then buoyant
        const drag = (1 - Math.exp(-1.4 * age)) / 1.4;                         // the speed it left with, lost to the air
        // Advance only the elapsed part, including the first fractional frame. A weather change
        // bends the trail from here, without moving old smoke while the clock is paused.
        const step = (age - q.driftAge) * driftMps;
        q.x += townWindScene.x * step;
        q.z += townWindScene.y * step;
        q.driftAge = age;
        smokeP.set(q.x + q.vx * drag, q.y + rise, q.z + q.vz * drag);
        const size = q.size + q.grow * Math.pow(f, 0.75);
        smokeSc.set(size, size, size);
        smokeQ.copy(camera.quaternion);
        smokeM.compose(smokeP, smokeQ, smokeSc);
        smoke.setMatrixAt(i, smokeM);
        smoke.setColorAt(i, SMOKE_COLOR[q.kind]);
        // full at the stack (no fade-in), thinning as it spreads
        puffAlpha.setX(i, q.a * Math.pow(1 - f, 1.8) * Math.min(1, age / 0.04));
        cursor[smoke.name] = i + 1;
      }
    }
  }

  const carTmp = {};
  /** A jump of the clock re-places every train; the visitor's own keeps its place (its time-table jumps with the clock). */
  function replace(was) {
    for (const x of trips) {
      if (x === vtrip || x.driven) { if (was !== null && was !== undefined) x.lag += daySpan(was, clock); continue; }
      x.state = 'idle'; x.head = null;
      x.lag = 0; x.rate = 1; x.vs = 0; x.motion = 0; x.flag = 0; x.stopAsked = false; x.boarding = false; x.blend = null;
    }
  }
  /** T-3978: one car of a shown train, posed as update() draws it. */
  function poseOfCar(x, car, out) {
    const sgn = x.dir === 'out' ? 1 : -1;
    const front = x.head - sgn * car.u, rear = front - sgn * car.length;
    const inset = car.length * 0.22;
    return carPose(x.way, front - sgn * inset, rear + sgn * inset, out);
  }
  /** T-3978: which of a train's cars a visitor rides: its coaches, else its baggage cars, else the engine. */
  function rideCars(x) {
    const by = (k) => x.cons.cars.map((c, i) => (c.kind === k ? i : -1)).filter((i) => i >= 0);
    if (x.kind !== 'freight' && !x.local) {
      const coaches = by('coach');
      if (coaches.length) return coaches;
      const baggage = by('baggage');
      if (baggage.length) return baggage;
    }
    return by('loco');
  }
  const roadName = (road) => {
    const s = String(road?.name ?? 'railroad');
    if (/freight/i.test(s)) return s.replace(/,.*$/, '').replace(/ freight$/i, '');
    return s.replace(/, [^,]*divisions?$/, '').replace(/ (Railroad|Railway)$/, '');
  };
  const drawnMeshes = () => [...Object.values(meshes), ...Object.values(fineMeshes), ...Object.values(midMeshes), farBox, ...Object.values(locoFar), drivers, sideRods, mainRods, crossheads,
    wheelsets, wheelsetsFine, smoke, letters].filter(Boolean);
  function update(dt, camera, { paused = false } = {}) {
    // T-4170: the swing spans not shut this frame
    try { gateList = gates ? (gates() ?? []) : []; } catch { gateList = []; }
    if (!Number.isFinite(dt) || dt < 0) dt = 0;
    hide = hidden();
    group.visible = !hide;
    valves.length = 0;
    if (!camera) return;
    // the clock: the scene's hour, then our own seconds; a jump of the scene's clock re-places everything
    const h = hour();
    if (Number.isFinite(h)) {
      if (clock === null || lastHour === null || Math.abs(daySpan(lastHour * 3600, h * 3600)) > 90) { const was = clock; clock = h * 3600; init = true; replace(was); }
      lastHour = h;
    } else if (clock === null) { clock = 16 * 3600; init = true; }
    if (!paused) clock = (clock + dt + DAY) % DAY;
    camera.updateMatrixWorld();
    projScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projScreen);
    camPos.copy(camera.position); cam.x = camPos.x; cam.z = camPos.z;
    for (const x of trips) advance(x, paused ? 0 : dt);
    init = false;
    if (hide) return;
    const tier = coarse ? 'light' : (detail() === 'light' ? 'light' : detail() === 'balanced' ? 'balanced' : 'full');
    for (const k of Object.keys(cursor)) cursor[k] = 0;
    // standing cars
    for (let i = 0; i < standing.length; i++) {
      const c = standing[i];
      if (inside && inside.standing === i) continue;
      drawCar(c.kind, c.road, c.m, c.e, c.n, c.color, tier, null, false, i + 1);
    }
    // moving trains
    movingCars.length = 0; carGrid.clear();
    for (const x of trips) {
      if (x.state !== 'shown' || x.head === null) continue;
      for (let ci = 0; ci < x.cons.cars.length; ci++) {
        const car = x.cons.cars[ci];
        tripCar(x, ci, carTmp);
        tmpQ.setFromAxisAngle(UP, carTmp.yaw);
        tmpP.set(carTmp.e, carTmp.y, -carTmp.n);
        tmpM.compose(tmpP, tmpQ, tmpS);
        const part = car.kind === 'loco' || car.kind === 'tender' ? 'loco' : (car.kind === 'coach' || car.kind === 'baggage') ? 'coach' : 'freight';
        const color = liveryOf(x.road, part);
        // T-3945 ride: the car the visitor's eye is inside is not drawn from outside (its inside is train-ride-1871.js's)
        if (!(inside && inside.trip === x && inside.car === ci)) drawCar(car.kind, x.road, tmpM, carTmp.e, carTmp.n, color, tier, x.roll, car.kind === 'loco', seedOfTrip(x) + ci);
        if (car.kind === 'loco' && Math.hypot(carTmp.e - cam.x, carTmp.n + cam.z) < SMOKE_M[tier]) {
          exhaust(x, tmpM, fuelOf.get(x.road) ?? 'wood', paused ? 0 : dt);
          rings.get(x).live = true;
        }
        const mc = { e: carTmp.e, n: carTmp.n, y: carTmp.y, yaw: carTmp.yaw, length: car.length, x, ci, kind: car.kind };
        movingCars.push(mc);
        const k = cellKey(Math.floor(mc.e / CG), Math.floor(mc.n / CG));
        if (!carGrid.has(k)) carGrid.set(k, []);
        carGrid.get(k).push(mc);
      }
    }
    if (!paused) smokeT += dt;
    drawPuffs(camera);
    for (const m of drawnMeshes()) {
      m.count = cursor[m.name] ?? 0;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      if (m.geometry.attributes.aWxSeed) m.geometry.attributes.aWxSeed.needsUpdate = true;
      m.castShadow = m !== smoke && m !== letters && m !== farBox && !Object.values(locoFar).includes(m) && tier === 'full';
    }
    if (letterCell) letterCell.needsUpdate = true;
    puffAlpha.needsUpdate = true;
    if (countryMesh) countryMesh.visible = true;
  }

  /** The walker's solid trains: discs along each car near (e, n) whose height band meets y0..y1. */
  function bodiesNear(e, n, r = 2.5, y0 = -Infinity, y1 = Infinity) {
    if (hide) return [];
    const out = [];
    const take = (c) => {
      if (c.y + 0.4 > y1 || c.y + 4.3 < y0) return;
      const reach = r + c.length / 2 + 1.5;
      if (Math.abs(c.e - e) > reach || Math.abs(c.n - n) > reach) return;
      const de = Math.sin(c.yaw), dn = -Math.cos(c.yaw);
      const k = Math.ceil(c.length / 1.3);
      for (let i = 0; i <= k; i++) {
        const u = -c.length / 2 + 0.8 + (c.length - 1.6) * i / k;
        const pe = c.e + de * u, pn = c.n + dn * u;
        if (Math.hypot(pe - e, pn - n) < r + 1.45) out.push({ e: pe, n: pn, r: 1.42 });
      }
    };
    for (let gi = Math.floor((e - 20) / GRID); gi <= Math.floor((e + 20) / GRID); gi++)
      for (let gj = Math.floor((n - 20) / GRID); gj <= Math.floor((n + 20) / GRID); gj++)
        for (const i of grid.get(`${gi},${gj}`) ?? []) take(standing[i]);
    for (const c of movingCars) take(c);
    return out;
  }

  /**
   * The cars of trains on their trips within `r` m of (e, n): { e, n, de, dn (the way the car is going), speed,
   * length }. Never a car standing in a yard: those kept a swing bridge beside a yard shut for good, and the
   * visitor's boat at it (Kevin, 2026-12-25: "i got stuck at the bridge").
   */
  function runningNear(e, n, r) {
    if (hide) return [];
    const out = [];
    for (const c of movingCars) {
      if (Math.hypot(c.e - e, c.n - n) > r + c.length / 2) continue;
      const k = (c.x.motion ?? 1) < 0 ? -1 : 1;
      out.push({ e: c.e, n: c.n, de: Math.sin(c.yaw) * k, dn: -Math.cos(c.yaw) * k, speed: c.x.speed ?? 0, length: c.length });
    }
    return out;
  }

  /**
   * T-4141 (the owner's walkthrough, 2026-12-11: "the moving freight car passes through him"): whether
   * (e, n) is within `pad` m of a train on its trip (a car's body, CAR_HALF_W either side of its line,
   * its length end to end), this frame. The people keep off it (humans.js keepOff, crowd.js solid):
   * one about to step into a car waits; one already in its way walks on out of it.
   */
  function trainAt(e, n, pad = 0.4) {
    if (hide || !movingCars.length) return false;
    const w = CAR_HALF_W + pad;
    for (const c of movingCars) {
      const reach = c.length / 2 + w;
      const de = e - c.e, dn = n - c.n;
      if (de > reach || de < -reach || dn > reach || dn < -reach) continue;
      const ue = Math.sin(c.yaw), un = -Math.cos(c.yaw);
      const along = de * ue + dn * un, across = de * un - dn * ue;
      if (Math.abs(along) < c.length / 2 + pad && Math.abs(across) < w) return true;
    }
    return false;
  }

  /** T-3945 ride: a trip as the ride reads it, or null when it is not on the scene. */
  function tripInfo(id) {
    const x = tripById.get(id);
    if (!x || x.state !== 'shown' || x.head === null) return null;
    const relL = x.local ? null : daySpan(x.t0, clock) - x.lag;
    return { id: x.id, road: x.road, dir: x.dir, kind: x.kind ?? null, local: !!x.local, t: x.t ?? null, name: x.local?.name ?? null,
      speed: x.speed, vs: x.vs, motion: x.motion, rate: x.rate, driven: x.driven, waved: x.flag > 0, asked: x.stopAsked,
      // made up at its platform, not yet gone (an outgoing train before its time)
      madeUp: x.dir === 'out' && !x.local && relL !== null && relL < 0,
      cars: x.cons.cars.map(c => c.kind), forward: x.dir === 'out' ? 1 : -1, bound: boundOf(x) };
  }

  /** T-3945 ride: handed back, on its time-table from where its time-table has it at its head (eased in). */
  function handBack(id) {
    const x = tripById.get(id);
    if (!x?.driven) return false;
    x.driven = false;
    rejoin(x);
    return true;
  }
  /** T-3945 ride: the visitor is off; the train goes on (a driven one handed back to its time-table first). */
  function alightNow() {
    const x = vtrip;
    inside = null;
    if (!x) return false;
    if (x.driven) handBack(x.id);
    x.boarding = false; x.stopAsked = false; x.flag = 0;
    vtrip = null;
    return true;
  }

  /**
   * T-4935: will a train stand on or cross the strip of ground `g` ({ c: [e, n], ue, un, half, wide }) within
   * `secs`? It follows each train down its own timetable, late as it runs: for a crossing's gates.
   */
  function dueAt(g, secs, step = 1.5) {
    if (clock === null) return false;
    const on = (p) => { const de = p.e - g.c[0], dn = p.n - g.c[1]; return Math.abs(de * g.ue + dn * g.un) < g.half && Math.abs(-de * g.un + dn * g.ue) < g.wide; };
    for (const x of trips) {
      const shown = x.state === 'shown' && x.head !== null, rel = daySpan(x.t0, clock) - x.lag;
      if (!shown || x.local) continue;
      for (let t = 0; t <= secs; t += step) {
        const head = Math.max(x.head, headAt(x, Math.min(x.span[1], rel + t)));
        for (let s = head - x.cons.length; s <= head; s += 4) if (on(x.way.at(s, tmpG))) return true;
        if (on(x.way.at(head, tmpG))) return true;
      }
    }
    return false;
  }

  return {
    group, doc, update, bodiesNear, trainAt, dueAt,
    /** T-4935: this frame's moving cars: { e, n, y, yaw, length, x (its train), ci, kind }. */
    get cars() { return hide ? [] : movingCars; },
    /** T-4121: what is heard of the engines from (x, y, z), city-audio.js's `engines`: the beats, cock jets and
     *  whistles of the last moments, each once by id ({ id, kind, x, y, z, work, d, ageMs }), and the standing
     *  engines whose safety valves are lifting now ({ x, y, z, d }). Nothing while the trains are hidden. */
    heard(x, y, z) {
      if (hide || ![x, y, z].every(Number.isFinite)) return { sounds: [], valves: [] };
      const now = performance.now(), d = (p) => Math.hypot(p.x - x, p.y - y, p.z - z);
      return { sounds: sounds.map((s) => ({ ...s, d: d(s), ageMs: now - s.t })), valves: valves.map((v) => ({ ...v, d: d(v) })) };
    },
    snapshot() {
      const shown = trips.filter(x => x.state === 'shown');
      return {
        clock: clock === null ? null : Math.round(clock), roads: Object.keys(doc.routes).length, trips: trips.length,
        standing: standing.length, shown: shown.map(x => ({ id: x.id, road: x.road, dir: x.dir, kind: x.kind, cars: x.cons.cars.length,
          head: Math.round(x.head), speed: +x.speed.toFixed(2), at: (() => { const p = x.way.at(x.head, {}); return [Math.round(p.e), Math.round(p.n)]; })() })),
        drawn: Object.fromEntries(drawnMeshes().map(m => [m.name, m.count])),
        closed: [...closedAt.entries()].filter(([, m]) => { const f = fireMinute(); return f !== null && f >= m; }).map(([k]) => k),
      };
    },
    /**
     * T-3978: the cars a visitor near (e, n) could step onto (transit-ride.js): a passenger
     * train's coaches (its baggage cars when it has none), a freight's or a switching engine's
     * locomotive (the visitor rides in its cab). { id, kind, word, name, e, n, yaw, length, width, speed }.
     */
    boardable(e, n, r = 40) {
      const out = [];
      if (hide) return out;
      for (const x of trips) {
        if (x.state !== 'shown' || x.head === null) continue;
        const hp = x.way.at(x.head, tmpB);
        if (Math.hypot(hp.e - e, hp.n - n) > r + x.cons.length) continue;
        const picks = rideCars(x);
        for (const i of picks) {
          const car = x.cons.cars[i];
          const p = poseOfCar(x, car, {});
          if (Math.hypot(p.e - e, p.n - n) > r + car.length / 2) continue;
          const road = roadsList[roadIndex.get(x.road) ?? 0];
          const engine = car.kind === 'loco';
          out.push({ id: `train:${x.id}#${i}`, kind: 'train', word: engine ? 'engine' : 'train',
            name: `${roadName(road)} ${engine ? (x.local ? 'switching engine' : 'freight engine') : `train${boundOf(x) ? ` ${x.dir === 'out' ? 'for' : 'from'} ${boundOf(x)}` : ''}`}`,
            e: p.e, n: p.n, y: p.y, height: stock[car.kind]?.height_m ?? 4.3,
            yaw: p.yaw, length: car.length, width: stock[car.kind]?.width_m ?? 3, speed: x.speed ?? 0 });
        }
      }
      return out;
    },
    /**
     * T-3978: where a visitor riding car `id` stands this frame: on a coach's platform at the end
     * nearer where they got on, or in an engine's cab. { e, n, y (their feet), heading, speed,
     * halfWidth, end, body } (end: an outgoing train has run out to the city's drawn end of its track),
     * or null when the train is gone.
     */
    seat(id, { u = null } = {}) {
      const m = /^train:(.+)#(\d+)$/.exec(id);
      if (!m) return null;
      const x = trips.find((t) => t.id === m[1]);
      if (!x || x.state !== 'shown' || x.head === null) return null;
      const car = x.cons.cars[Number(m[2])];
      if (!car) return null;
      const p = poseOfCar(x, car, {});
      const engine = car.kind === 'loco';
      // the platform at the end they boarded nearer (u: along the car from its middle, forward +)
      const end = (u ?? 1) >= 0 ? 1 : -1;
      const z = engine ? -4.55 : end * (car.length / 2 - 0.4);
      const xOff = engine ? 0.55 : 0.35;
      const fe = Math.sin(p.yaw), fn = -Math.cos(p.yaw), re = -fn, rn = fe;
      const floor = engine ? 1.55 : 1.3;
      const heading = ((Math.atan2(fe, fn) * 180 / Math.PI) + 360) % 360;
      // the way it goes (backing: the other way from the way it faces), or null standing
      const travel = x.motion ? (heading + (x.motion < 0 ? 180 : 0)) % 360 : null;
      const out = { e: p.e + fe * z + re * xOff, n: p.n + fn * z + rn * xOff, y: p.y + floor, heading, travel, speed: x.speed ?? 0,
        halfWidth: (stock[car.kind]?.width_m ?? 3) / 2, seated: false, end: false, body: { e: p.e, n: p.n, y: p.y, length: car.length } };
      // an outgoing train past the city's drawn track (it runs on out of sight past the terrain's edge)
      if (!x.local && x.dir === 'out' && x.head > x.way.length - 25) out.end = true;
      return out;
    },
    /**
     * T-4157: the passenger trains standing at their depots' platforms now, for the people on the
     * platforms (depot-crowd-1871.js): { id, road, dir, kind, station, madeUp, secs (to its leaving, an
     * outgoing train's; else null), platform: { pts, door, side, s0, s1 }, steps: [[e, n], …] (the
     * coaches' steps, on the platform beside each coach's ends) }. Nothing while the trains are hidden.
     */
    atPlatforms() {
      const out = [];
      if (hide || clock === null) return out;
      for (const x of trips) {
        if (x.state !== 'shown' || x.local || x.kind === 'freight' || x.head === null || x.driven) continue;
        const pf = platformOfWay.get(x.station?.way);
        if (!pf) continue;
        const L = x.cons.length, stand = x.dir === 'out' ? x.way.stop + L : x.way.stop;
        if (Math.abs(x.head - stand) > 2.5 || Math.abs(x.speed) > 0.05) continue;
        const sgn = x.dir === 'out' ? 1 : -1, steps = [];
        for (const c of x.cons.cars) {
          if (c.kind !== 'coach') continue;
          const front = x.head - sgn * c.u, rear = front - sgn * c.length;
          for (const s of [front - sgn * 0.6, rear + sgn * 0.6]) { const q = platformAt(pf.platform, s); if (q) steps.push(q); }
        }
        const rel = daySpan(x.t0, clock) - x.lag;
        out.push({ id: x.id, road: x.road, dir: x.dir, kind: x.kind, station: pf.station, madeUp: x.dir === 'out' && rel < 0,
          secs: x.dir === 'out' ? Math.max(0, -rel) : null, platform: pf.platform, steps });
      }
      return out;
    },
    /** T-4157: the depots, as the maps draw them: { id, name, e, n, roads: [road id, …], platforms }. */
    get stations() { return doc.stations ?? []; },
    /** T-4157: the steam roads' lines, depots and key for the maps (railMap). */
    railMap() { return railMap(doc); },
    /**
     * T-4157: the trains running or standing now, as the maps mark them: { id, road, dir, kind, e, n,
     * heading (deg), speed, words ("4:30 p.m. Michigan Central express for Detroit") }.
     */
    onMap() {
      const out = [];
      if (hide) return out;
      for (const x of trips) {
        if (x.state !== 'shown' || x.head === null || x.local) continue;
        const p = x.way.at(x.head, tmpB);
        const sgn = x.dir === 'out' ? 1 : -1;
        const r = roadsList[roadIndex.get(x.road) ?? 0];
        out.push({ id: x.id, road: x.road, dir: x.dir, kind: x.kind ?? null, e: p.e, n: p.n,
          colour: r?.map_colour ?? roadsList[roadIndex.get(r?.road) ?? 0]?.map_colour ?? null,
          heading: ((Math.atan2(sgn * p.de, sgn * p.dn) * 180) / Math.PI + 360) % 360, speed: x.speed ?? 0, words: serviceWords(x) });
      }
      return out;
    },
    /** T-4157: what a trip is, in words ("the 4:30 p.m. Michigan Central express for Detroit"), or null. */
    service(id) { const x = tripById.get(id); return x ? serviceWords(x) : null; },

    /** The nearest shown train to (e, n): { id, e, n, d }. */
    nearest(e, n) {
      let best = null;
      for (const x of trips) if (x.state === 'shown' && x.head !== null) {
        const p = x.way.at(x.head, {}); const d = Math.hypot(p.e - e, p.n - n);
        if (!best || d < best.d) best = { id: x.id, e: p.e, n: p.n, d };
      }
      return best;
    },
    /** Set the clock (seconds past midnight) as a jump: everything re-placed. */
    setClock(s) {
      const was = clock;
      clock = ((s % DAY) + DAY) % DAY;
      // the scene's hour as it is now, so the next update takes this as the clock and not as a jump of the hour
      const h = hour(); lastHour = Number.isFinite(h) ? h : null;
      init = true; replace(was);
    },

    // ---- T-3945 ride: what train-ride-1871.js asks and tells ----
    /** Is the layer hidden (the Confidence view, Settings › Show)? A visitor aboard is put down. */
    get hidden() { return hide; },
    /**
     * The coach or locomotive nearest (e, n) within r of its side (`kinds`), standing in a yard or in a train:
     * { ref, kind, road, roadName, e, n, y, yaw, length, side: { e, n } (the point of its side nearest), d,
     *   trip: { id, speed, … } | null }.
     */
    carNear(e, n, r = 4, kinds = ['coach', 'loco']) {
      if (hide) return null;
      let best = null;
      const take = (c, ref, x) => {
        if (!kinds.includes(c.kind)) return;
        const fe = Math.sin(c.yaw), fn = -Math.cos(c.yaw), dx = e - c.e, dy = n - c.n;
        const along = Math.max(-c.length / 2 + 0.4, Math.min(c.length / 2 - 0.4, dx * fe + dy * fn));
        const pe = c.e + fe * along, pn = c.n + fn * along, d = Math.hypot(e - pe, n - pn) - 1.45;
        if (d > r || (best && d >= best.d)) return;
        const lat = Math.hypot(e - pe, n - pn) || 1;
        best = { ref, kind: c.kind, road: c.road ?? x?.road, e: c.e, n: c.n, y: c.y, yaw: c.yaw, length: c.length, d,
          side: { e: pe + (e - pe) / lat * 1.5, n: pn + (n - pn) / lat * 1.5 }, x };
      };
      for (let gi = Math.floor((e - 20) / GRID); gi <= Math.floor((e + 20) / GRID); gi++)
        for (let gj = Math.floor((n - 20) / GRID); gj <= Math.floor((n + 20) / GRID); gj++)
          for (const i of grid.get(`${gi},${gj}`) ?? []) take(standing[i], { standing: i }, null);
      for (const c of movingCars) take(c, { trip: c.x.id, car: c.ci }, c.x);
      if (!best) return null;
      const roadOf = roadsList[roadIndex.get(best.road)];
      best.roadName = roadOf?.name ?? 'the railway';
      best.trip = best.x ? tripInfo(best.x.id) : null;
      delete best.x;
      return best;
    },
    /** A trip as the ride reads it, or null when it is not on the scene. */
    trip: tripInfo,
    /** Where a car is now ({ trip, car } or { standing }): { e, n, y, yaw, length, kind }, or null when gone. */
    poseOf(ref, out = {}) {
      if (!ref) return null;
      if (Number.isInteger(ref.standing)) {
        const c = standing[ref.standing];
        if (!c) return null;
        out.e = c.e; out.n = c.n; out.y = c.y; out.yaw = c.yaw; out.length = c.length; out.kind = c.kind;
        return out;
      }
      const x = tripById.get(ref.trip);
      if (!x || x.state !== 'shown' || x.head === null || !x.cons.cars[ref.car]) return null;
      return tripCar(x, ref.car, out);
    },
    runningNear,
    /** Wave a moving train down: it pulls up and waits a while (`wait` s once stood) for the visitor. */
    waveDown(id, wait = 45) { const x = tripById.get(id); if (!x || x.state !== 'shown') return false; x.flag = wait; return true; },
    /** The visitor asks it to stop (true) or lets it go on (false). */
    askStop(id, on = true) { const x = tripById.get(id); if (!x) return false; x.stopAsked = !!on; return true; },
    /** True once it stands (a car in a yard always does). */
    stood(ref) {
      if (!ref || Number.isInteger(ref.standing)) return true;
      const x = tripById.get(ref.trip ?? ref);
      return !x || (x.speed < 0.05 && (x.driven || x.rate < 0.02 || x.motion === 0));
    },
    /**
     * The visitor boards (or is boarding) this car's train: it is theirs while they are aboard, never drawn
     * away under them, and the trains about it are held clear of it. `boarding`: it stands until `seated`.
     */
    board(ref, { boarding = true } = {}) {
      if (vtrip && vtrip.id !== ref?.trip) alightNow();
      const x = ref && !Number.isInteger(ref.standing) ? tripById.get(ref.trip) : null;
      vtrip = x ?? null;
      if (x) { x.boarding = !!boarding; x.flag = 0; }
      return !!x || Number.isInteger(ref?.standing);
    },
    /** Aboard: a train made up at its platform leaves within `soon` seconds (the visitor need not wait out its time). */
    seated({ soon = 12 } = {}) {
      const x = vtrip;
      if (!x) return false;
      x.boarding = false;
      if (!x.local && x.dir === 'out') {
        const rel = daySpan(x.t0, clock);
        if (rel - x.lag < -soon) x.lag = rel + soon;
      }
      return true;
    },
    /** The visitor is off: the train goes on (a driven one handed back to its time-table first). */
    alight: () => alightNow(),
    /** The car the visitor's eye is inside (not drawn from outside), or null. */
    setInside(ref) { inside = ref ? (Number.isInteger(ref.standing) ? { standing: ref.standing } : { trip: tripById.get(ref.trip), car: ref.car }) : null; },
    /** The visitor takes the throttle: out of its time-table until handed back. Returns its speed forward (m/s). */
    take(id) {
      const x = tripById.get(id);
      if (!x || x.state !== 'shown' || x.head === null) return null;
      x.driven = true; x.blend = null; x.stopAsked = false; x.flag = 0; x.boarding = false;
      if (x !== vtrip) vtrip = x;
      return x.vs * (x.dir === 'out' ? 1 : -1);
    },
    /** Driven: `ds` metres the way its engine faces (negative backs it), this frame of `dt` s. Kept in its limits. */
    move(id, ds, dt) {
      const x = tripById.get(id);
      if (!x?.driven || x.head === null) return null;
      const [b0, b1] = bounds(x);
      const head = Math.max(b0, Math.min(b1, x.head + ds * (x.dir === 'out' ? 1 : -1)));
      moveTo(x, head, dt);
      return head;
    },
    /** Driven: metres clear the way it is going (`forward` +1 the way its engine faces, -1 backing): { m, why }. */
    ahead(id, forward, maxM = 200) {
      const x = tripById.get(id);
      if (!x || x.head === null) return { m: 0, why: 'train' };
      return freeAhead(x, x.head, forward * (x.dir === 'out' ? 1 : -1), maxM, 'others');
    },
    /** Handed back: on its time-table from where its time-table has it at its head (eased in). */
    handBack,
    /** Is (e, n) within r of a running track? (A visitor is never put down on one.) */
    trackNear,
    /** T-4170: fn() → the railway swing spans not shut now, [{ c: [e, n], ue, un, half, wide }]: no train runs onto one. */
    setGates(fn) { gates = typeof fn === 'function' ? fn : null; },
    /** T-4170: the trips standing for a span not shut (for the console and the tests). */
    heldForGates() { return trips.filter((x) => x.state === 'shown' && x.head !== null && gateList.length && x.rate < 0.05
      && gateAhead(x, x.head, x.dir === 'out' ? 1 : -1, 60) < 60).map((x) => x.id); },
    /** The trip the visitor is aboard, for the smoke and the console. */
    get visitorTrip() { return vtrip?.id ?? null; },
    dispose() {
      for (const g of [...Object.values(kinds), ...Object.values(midKinds), ...Object.values(fineMeshes).map(m => m.geometry)]) g.dispose();
      for (const m of [farBox, ...Object.values(locoFar), drivers, sideRods, mainRods, crossheads, wheelsets, wheelsetsFine, smoke, letters].filter(Boolean)) m.geometry.dispose();
      countryMesh?.geometry.dispose();
      for (const m of shared) { m.map?.dispose?.(); m.dispose(); }
      group.removeFromParent();
    },
  };
}
