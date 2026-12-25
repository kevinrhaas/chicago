// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * train-ride-1871.js — board, ride and drive the 1871 trains (T-3945 ride).
 *
 * The owner, 2026-12-01: "I need to be able to board and ride or drive any of the trains".
 *
 * Every train in the 1871 scene (trains-1871.js), the time-tabled ones in and out of the depots, the
 * switching engine on North Water Street and the coaches standing in the yards, is worked here on the
 * Interact key, the way a team (transport-interactions.js, T-3557) and a boat (boat-pilot.js, T-3612)
 * are:
 *
 *  - BOARD. Walk up to a coach and Interact offers Board; to a locomotive, Climb into the cab. A train
 *    on the move offers Wave it down instead: it pulls up at its brake and waits a while for the
 *    visitor (trains-1871.js `waveDown`). A train made up at its platform leaves soon after the visitor
 *    sits down rather than at its time. The eye walks up the steps, through the door, to a window seat
 *    (or across the footplate to the engineer's side, leaning out over the boiler).
 *  - RIDE. Aboard, the train runs on its time-table; inside a coach the car around the eye is drawn
 *    from inside (benches, window piers, the clerestory: `coachInteriorGeometry`) and not from outside.
 *    Get off asks it to stop (it pulls up), then puts the visitor down on clear ground beside the car:
 *    never in a building, on water, on a running track or on a car (`findStand`); where there is none
 *    (the trestle in the lake, a bridge), on the nearest ground there is, however far (Kevin,
 *    2026-12-25: "you should always be able to exit driving or riding"). A ride out of town ends at the end of the line on the map.
 *  - DRIVE. In the cab, Take the throttle: the movement keys are throttle and brake (W opens it a notch
 *    at a time and it holds; S shuts it and brakes, held from a stand it backs), no steering: the train
 *    keeps its own road through every switch. Five times an engineer's 28 mph at the
 *    most (Kevin, 2026-12-25), gathered as slowly as it always was; it brakes itself short of a train,
 *    a car standing, the buffer stop or the end of the line on the map. Hand back the throttle and the
 *    engineer takes it back onto its time-table where the time-table has it (trains-1871.js `handBack`).
 *
 * Riding and driving are reconstructed play, never a claim about anyone's journey (docs/LIBERTIES.md
 * L-1871-train-ride-3945). Nothing here is drawn per frame but one mesh (the inside of the car the
 * visitor sits in, one draw, only while they are in it), and the per-frame work is a handful of
 * distances: Intel UHD and phones keep it.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bearingToYaw } from './angles.js';
import { TOP_SCALE, brakes } from './drive-speed.js';
import { nearestStand } from './nearest-stand.js';
import { createRideWalk, SEATED } from './ride-walk.js';
import { alongKeys } from './transport-interactions.js';
import { createDriveView } from './drive-view.js';
import { LANG } from './strings/index.js';
import { tripWordsEs, yardCarEs } from './train-words-es.js'; // T-4170: the trains named in Spanish

/** The visitor's hand on the throttle: `crew_m_s` the most an engineer of 1871 gives it (about 28 mph), and five times
 *  that for the visitor (Kevin, 2026-12-25; drive-speed.js), at the same pull and the same opening of the throttle, the
 *  pull growing to twice as much once she is well under way; backing at a walk. The brake is `brake_m_s2` up to the
 *  engineer's pace and harder above it. */
export const TRAIN_DRIVE = Object.freeze({ vmax_m_s: 12.5 * TOP_SCALE, crew_m_s: 12.5, reverse_m_s: 3.5, accel_m_s2: 0.3, brake_m_s2: 0.9, coast_m_s2: 0.06,
  notch_s: 3, gap_m: 10, look_m: 240 });
/** Seconds of the climb aboard, into the cab and down again; the longest wait for a train to pull up. */
export const RIDE_S = Object.freeze({ board: 2.2, cab: 1.8, alight: 1.8, stop: 150 });
/** Where the eye is aboard, in the car's frame (x to the car's left, y up from the rail head, z forward), and how far
 *  right of the way the car faces the visitor looks on sitting down (degrees). */
export const SEATS = Object.freeze({ coach: { x: -0.6, y: 2.42, look: 12 }, loco: { x: -1.3, y: 3.0, z: -3.55, look: 4 } });
export const MPH = 2.23694;

const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const clamp1 = v => (Number.isFinite(v) ? clamp(v, -1, 1) : 0);
const turn = (a, b) => ((b - a + 540) % 360) - 180;

/** A car-frame point to the world: { e, n, y }. */
export function carToWorld(c, x, y, z, out = {}) {
  const cy = Math.cos(c.yaw), sy = Math.sin(c.yaw);
  out.e = c.e + x * cy + z * sy; out.n = c.n + x * sy - z * cy; out.y = c.y + y;
  return out;
}
/** A world point in the car's frame: { x, y, z }. */
export function worldToCar(c, e, n, y, out = {}) {
  const cy = Math.cos(c.yaw), sy = Math.sin(c.yaw), de = e - c.e, dn = n - c.n;
  out.x = de * cy + dn * sy; out.z = de * sy - dn * cy; out.y = y - c.y;
  return out;
}
/** The compass bearing a car faces. */
export const headingOf = c => ((180 - c.yaw / DEG) % 360 + 360) % 360;

/** The coach's rows of benches: their z, for a coach `length` long. */
export function benchRows(length = 16.4) {
  const zb = length / 2 - 0.75, rows = [];
  for (let z = -zb + 0.95; z < zb - 0.55; z += 0.95) rows.push(+z.toFixed(3));
  return rows;
}

/**
 * The eye's way aboard, in the car's frame: [x, y, z] keys from beside the car (`ground: true`, its y the
 * standing eye over the ground there) up the steps to the seat. `side` +1 the car's left, -1 its right;
 * `end` +1 its forward platform, -1 its back one. Reversed, it is the way off.
 */
export function boardingKeys(kind, length, side, end, seatZ = null) {
  if (kind === 'loco') {
    const s = SEATS.loco;
    // T-4121: up the step and the grab irons into the doorway at the back of the cab's side (train-stock-1871.js
    // LOCO.cab -4.74..-3.08, its floor 1.62 over the rail), then to the engineer's seat box, his head out at the window
    return [
      { x: side * 2.15, z: -4.4, ground: true },
      { x: side * 1.5, y: 2.35, z: -4.4 },
      { x: side * 0.7, y: 3.2, z: -4.35 },
      { x: s.x + 0.45, y: 3.1, z: -3.95 },
      { x: s.x, y: s.y, z: s.z },
    ];
  }
  const zb = length / 2 - 0.75, zp = length / 2 - 0.05, s = SEATS.coach;
  const z = seatZ ?? seatFor(length, end);
  return [
    { x: side * 2.15, z: end * (zp - 0.25), ground: true },
    { x: side * 0.55, y: 2.8, z: end * (zp - 0.4) },
    { x: 0, y: 2.85, z: end * (zb - 0.45) },
    { x: -0.12, y: 2.8, z: z + end * 0.35 },
    { x: s.x, y: s.y, z },
  ];
}
/** The z of the coach's side windows, as trains-1871.js coachGeometry cuts them (0.6 m openings). */
export function windowRows(length = 16.4) {
  const zb = length / 2 - 0.75, n = Math.round((2 * zb - 1.2) / 1.15), step = (2 * zb - 1.2) / n;
  return Array.from({ length: n }, (_, i) => +(-zb + 0.6 + step * (i + 0.5)).toFixed(3));
}
/** The window seat the visitor takes, in the half of the coach they came in by: the eye square to a window, looking
 *  forward along the car and out through the windows ahead of it (SEATS.coach.look, right of the way it faces). */
export function seatFor(length, end) {
  const rows = windowRows(length), want = end * length * 0.16;
  let best = rows[0];
  for (const r of rows) if (Math.abs(r - want) < Math.abs(best - want)) best = r;
  return best;
}

/**
 * Kevin, 2026-12-25 ("anything you can ride you should be able to walk around the vehicle like trains"): the floor a
 * visitor may walk in a car (ride-walk.js: r to its right, f ahead), clear of the benches, the walls and the railings by
 * half a body. A coach: its aisle, the knee room before each bench up to the window, the clear floor at either end, the
 * two doorways and the two platforms. An engine: the cab's boards between the seat boxes and before the backhead.
 */
export function trainFloors(kind, length = 16.4) {
  if (kind === 'loco') return [[-0.42, -4.6, 0.42, -3.6], [-0.95, -3.95, 0.95, -3.6]];
  const zb = length / 2 - 0.75, zp = length / 2 - 0.05, rows = benchRows(length), out = [[-0.2, -(zb - 0.2), 0.2, zb - 0.2]];
  for (const z of rows) for (const s of [-1, 1]) out.push([Math.min(s * 0.15, s * 1.12), z + 0.33, Math.max(s * 0.15, s * 1.12), z + 0.5]);
  out.push([-1.12, -(zb - 0.2), 1.12, rows[0] - 0.45], [-1.12, rows.at(-1) + 0.33, 1.12, zb - 0.2]);
  for (const s of [-1, 1]) {
    const f = (a, b) => [Math.min(s * a, s * b), Math.max(s * a, s * b)], [d0, d1] = f(zb - 0.3, zb + 0.3), [p0, p1] = f(zb + 0.18, zp - 0.12);
    out.push([-0.25, d0, 0.25, d1], [-1.1, p0, 1.1, p1]);
  }
  return out;
}

/**
 * The inside of a coach, in its frame: the varnished walls with their window openings where the
 * outside's windows are (trains-1871.js coachGeometry), the clerestory and its deck lights, the end
 * walls and their doors, the floor, the benches in red plush either side of the aisle, two lamps.
 */
export function coachInteriorGeometry(length = 16.4) {
  const zb = length / 2 - 0.75, parts = [];
  const C = (hex) => new THREE.Color(hex);
  const box = (x0, y0, z0, x1, y1, z1, color) => {
    const g = new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)).toNonIndexed();
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    g.deleteAttribute('uv');
    const n = g.getAttribute('position').count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = color.r; col[i * 3 + 1] = color.g; col[i * 3 + 2] = color.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('_confidence', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1));
    parts.push(g);
  };
  const WALL = C('#7a4e2c'), PANEL = C('#5b3820'), CEIL = C('#d8c9a3'), DECKLIGHT = C('#b9c8c2'), FLOOR = C('#4a3828'),
    PLUSH = C('#7e2b22'), FRAME = C('#3f2716'), BRASS = C('#b58c3c'), GILT = C('#c9a55a'), IRON = C('#2b2826');
  const W0 = 1.36, W1 = 1.43;                                  // the inner face of the side wall to the outer skin
  box(-W1, 1.2, -zb, W1, 1.29, zb, FLOOR);
  // the side walls: the panel under the windows, the frieze over them, the piers between them
  const wins = windowRows(length);
  for (const s of [-1, 1]) {
    const xa = Math.min(s * W0, s * W1), xb = Math.max(s * W0, s * W1);
    box(xa, 1.29, -zb, xb, 2.12, zb, PANEL);
    box(xa, 2.92, -zb, xb, 3.36, zb, WALL);
    let z = -zb;
    for (const wz of wins) { box(xa, 2.12, z, xb, 2.92, wz - 0.3, WALL); z = wz + 0.3; }
    box(xa, 2.12, z, xb, 2.92, zb, WALL);
    box(Math.min(s * (W0 - 0.07), s * W0), 2.08, -zb, Math.max(s * (W0 - 0.07), s * W0), 2.13, zb, FRAME);   // the window sill
    box(Math.min(s * (W0 - 0.03), s * W0), 3.0, -zb, Math.max(s * (W0 - 0.03), s * W0), 3.05, zb, GILT);    // the gilt moulding
    // the lower deck's ceiling, either side of the clerestory
    box(Math.min(s * 0.8, s * W1), 3.34, -zb, Math.max(s * 0.8, s * W1), 3.4, zb, CEIL);
    // the clerestory's sides: its deck lights between posts
    box(Math.min(s * 0.76, s * 0.81), 3.4, -zb, Math.max(s * 0.76, s * 0.81), 3.62, zb, WALL);
    box(Math.min(s * 0.77, s * 0.8), 3.62, -zb, Math.max(s * 0.77, s * 0.8), 3.86, zb, DECKLIGHT);
    for (let z2 = -zb; z2 <= zb; z2 += 1.2) box(Math.min(s * 0.76, s * 0.81), 3.62, z2 - 0.04, Math.max(s * 0.76, s * 0.81), 3.86, z2 + 0.04, WALL);
    box(Math.min(s * 0.76, s * 0.81), 3.86, -zb, Math.max(s * 0.76, s * 0.81), 3.94, zb, WALL);
  }
  box(-0.81, 3.92, -zb, 0.81, 3.98, zb, CEIL);
  // the end walls and their doors (the door's glass is an opening)
  for (const e of [-1, 1]) {
    const za = Math.min(e * (zb - 0.04), e * zb), zz = Math.max(e * (zb - 0.04), e * zb);
    box(-W1, 1.29, za, -0.45, 3.36, zz, WALL);
    box(0.45, 1.29, za, W1, 3.36, zz, WALL);
    box(-0.45, 3.1, za, 0.45, 3.36, zz, WALL);
    // the door, slid open along the end wall so there is a way through to the platform (Kevin, 2026-12-25)
    const zd = e * (zb - 0.07), zo = e * (zb - 0.1);
    const leaf = (x0, y0, x1, y1, c) => box(x0, y0, Math.min(zd, zo), x1, y1, Math.max(zd, zo), c);
    leaf(0.46, 1.29, 1.3, 2.15, PANEL); leaf(0.46, 2.15, 0.56, 3.08, WALL); leaf(1.2, 2.15, 1.3, 3.08, WALL); leaf(0.56, 2.98, 1.2, 3.08, WALL);
    // the platform beyond it, its railing and the roof over it, seen from inside
    const e0 = Math.min(e * zb, e * (zb + 0.7)), e1 = Math.max(e * zb, e * (zb + 0.7)), zr = e * (zb + 0.68);
    box(-1.35, 1.08, e0, 1.35, 1.2, e1, FLOOR);
    box(-1.45, 3.3, e0, 1.45, 3.36, e1, CEIL);
    for (const s of [-1, 1]) {
      for (const y of [1.7, 2.2]) box(Math.min(s * 0.5, s * 1.3), y - 0.015, zr - 0.015, Math.max(s * 0.5, s * 1.3), y + 0.015, zr + 0.015, IRON);
      for (const x of [0.5, 1.3]) box(s * x - 0.017, 1.2, zr - 0.017, s * x + 0.017, 2.2, zr + 0.017, IRON);
      box(s * 1.3 - 0.015, 2.185, e0, s * 1.3 + 0.015, 2.215, e1, IRON);
    }
    box(-0.8, 3.36, za, 0.8, 3.98, zz, WALL);
  }
  // the benches either side of the aisle, all facing forward: frame, plush seat, plush back, an arm at the aisle
  for (const z of benchRows(length)) {
    for (const s of [-1, 1]) {
      const xi = s * 0.36, xo = s * (W0 - 0.04), x0 = Math.min(xi, xo), x1 = Math.max(xi, xo);
      box(x0, 1.29, z - 0.2, x1, 1.6, z + 0.16, FRAME);
      box(x0, 1.6, z - 0.24, x1, 1.72, z + 0.2, PLUSH);
      box(x0, 1.72, z - 0.3, x1, 2.32, z - 0.2, PLUSH);
      box(x0, 2.32, z - 0.31, x1, 2.38, z - 0.19, FRAME);
      box(Math.min(xi, xi + s * 0.06), 1.72, z - 0.25, Math.max(xi, xi + s * 0.06), 1.95, z + 0.18, FRAME);
    }
  }
  // two lamps hung in the clerestory
  for (const z of [-zb * 0.45, zb * 0.45]) {
    box(-0.03, 3.62, z - 0.03, 0.03, 3.92, z + 0.03, BRASS);
    box(-0.12, 3.42, z - 0.12, 0.12, 3.62, z + 0.12, BRASS);
  }
  const g = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/**
 * T-4170 (L4, left by T-3945: "coach interiors are fairly dark"). Inside, the coach was lit only by
 * what the sun and the sky reach through its window openings past its own walls and roof, which
 * shade it (it casts and takes shadows): by day a cave. A coach was light inside, its windows down
 * both sides and its clerestory's deck lights over the aisle (the outside's openings, train-stock-1871.js),
 * so its own surfaces take a share of their colour as light gathered from all round (COACH_FILL), as a
 * skylight would give them. No light is added to the scene (a new light recompiles every material).
 */
export const COACH_FILL = 0.3;
export function coachFill(mat, fill = COACH_FILL) {
  if (!mat || mat.userData.coachFill) return mat;
  mat.userData.coachFill = { value: fill };
  const prior = mat.onBeforeCompile, priorKey = mat.customProgramCacheKey;
  mat.onBeforeCompile = function onBeforeCompile(shader, renderer) {
    if (typeof prior === 'function') prior.call(this, shader, renderer);
    if (!shader.fragmentShader.includes('#include <emissivemap_fragment>')) return;
    shader.uniforms.uCoachFill = mat.userData.coachFill;
    shader.fragmentShader = `uniform float uCoachFill;\n${shader.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * uCoachFill;')}`;
  };
  mat.customProgramCacheKey = function customProgramCacheKey() { return `${priorKey ? priorKey.call(this) : ''}|coach-fill-v1`; };
  mat.needsUpdate = true;
  return mat;
}

const ROAD_TAIL = / (Rail(road|way))(, .*)?$/;
/** "Michigan Central" from "Michigan Central Railroad". */
export const shortRoad = (name) => String(name ?? 'the railway').replace(ROAD_TAIL, '').replace(/^The /, '');
/** "4:15 p.m." from minutes past midnight. */
export function clockWords(min) {
  if (!Number.isFinite(min)) return '';
  const m = Math.round(min) % 1440, h = Math.floor(m / 60), mm = m % 60;
  return `${((h + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${h < 12 ? 'a.m.' : 'p.m.'}`;
}
/** The train a car is in, as the bar names it: "the 4:15 p.m. Michigan Central express". */
export function trainWords(c, lang = LANG) {
  if (!c) return lang === 'es' ? 'un tren' : 'a train';
  const road = shortRoad(c.roadName);
  if (lang === 'es') {
    if (!c.trip) return yardCarEs(road, c.kind === 'loco');
    const t = c.trip;
    return tripWordsEs({ dir: t.dir, kind: t.kind, t: t.t, road: /freight/i.test(road) ? '' : road, bound: t.bound ?? null, local: !!t.local });
  }
  if (!c.trip) return `a ${road} ${c.kind === 'loco' ? 'engine' : 'coach'} in the yard`;
  const t = c.trip;
  if (t.local) return t.name ? t.name.replace(/^The /, 'the ') : `the ${road} switching engine`;
  const kind = t.kind === 'freight' ? 'freight' : `${t.kind ?? ''} train`.trim();
  if (t.kind === 'freight') return t.dir === 'out' ? `the ${clockWords(t.t)} freight` : `the freight in at ${clockWords(t.t)}`;
  // T-4157: and where it runs ("for Detroit", "from Cairo")
  return t.dir === 'out' ? `the ${clockWords(t.t)} ${road} ${kind}${t.bound ? ` for ${t.bound}` : ''}`
    : `the ${road} ${kind}${t.bound ? ` from ${t.bound}` : ''} in at ${clockWords(t.t)}`;
}

/** The same train in a few words, for the travel bar on a phone: "the 4:15 p.m. express". */
export function trainShort(c, lang = LANG) {
  if (!c) return lang === 'es' ? 'un tren' : 'a train';
  if (lang === 'es') {
    if (!c.trip) return yardCarEs(shortRoad(c.roadName), c.kind === 'loco', false);
    const t = c.trip;
    return tripWordsEs({ dir: t.dir, kind: t.kind, t: t.t, local: !!t.local, short: true });
  }
  if (!c.trip) return `a ${shortRoad(c.roadName)} ${c.kind === 'loco' ? 'engine' : 'coach'}`;
  const t = c.trip;
  if (t.local) return 'the switching engine';
  const kind = t.kind === 'freight' ? 'freight' : t.kind || 'train';
  return t.dir === 'out' ? `the ${clockWords(t.t)} ${kind}` : `the ${kind} in at ${clockWords(t.t)}`;
}

/**
 * The visitor's side of the trains. Readers, all optional but `trains`:
 *   trains            the mounted layer (trains-1871.js)
 *   visitor()         { e, n, y, bearing, flying } — the walker now
 *   standable(e, n)   true where a visitor can be put down (dry ground or a deck, outside every wall)
 *   groundAt(e, n)    the walk surface there
 *   walkEye()         the standing eye height
 *   say(text)         the status line
 *   onBoard(on, why)  told when the visitor boards (true) and is off again (false)
 */
export function createTrainRide({ trains, visitor = () => null, standable = () => true, groundAt = () => NaN, walkEye = () => 1.6,
  say = () => {}, onBoard = () => {}, confidence = null, transfer = () => {} } = {}) {
  if (!trains?.poseOf || !trains.carNear) throw Error('train ride: needs the 1871 trains');
  let car = null;          // the car the visitor is in: { ref, kind, length, name, roadName, tripId, side, end, seatZ, keys }
  let phase = null;        // 'boarding' | 'seated' | 'alighting'
  let eye = null, from = null, landing = null, lastHeading = null, stand = null, aborted = false, ashore = false;
  let driving = false, speed = 0, notch = 0, braking = false, backFor = 0, held = null;
  const brake = brakes(TRAIN_DRIVE.brake_m_s2, TRAIN_DRIVE.crew_m_s), eased = brakes(TRAIN_DRIVE.brake_m_s2 * 0.85, TRAIN_DRIVE.crew_m_s);
  const control = { ahead: 0, back: 0 };
  let cand = null, pickAt = 0;
  let seatAt = null;       // the seat's own eye this frame
  const pose = {}, lastPose = {}, tmpW = {}, tmpL = {};
  let insideNow = false;
  // T-4118: aboard, the camera from the cab or the coach's seat, from behind and above, or from
  // overhead (drive-view.js); V steps through them, with the throttle or as a passenger (Kevin,
  // 2026-12-09: "anything you can get on and ride"). In the seat again when the throttle changes
  // hands (a new stint: `camRole`) and when the visitor gets off. `camEye`: where the eye was last
  // frame, so a coach is drawn from outside once the eye has left it.
  const driveCam = createDriveView({ land: true });
  let camRole = null, camEye = null;
  // Kevin, 2026-12-25: on their feet about the car while the train runs (ride-walk.js)
  const afoot = createRideWalk();
  const floorsOf = new Map();
  function roomOf(k = car, c = lastPose) {
    if (!k || !Number.isFinite(c.e)) return null;
    const key = `${k.kind}|${k.length}`;
    if (!floorsOf.has(key)) floorsOf.set(key, trainFloors(k.kind, k.length));
    return { e: c.e, n: c.n, y: c.y + (k.kind === 'loco' ? 1.64 : 1.29), heading: headingOf(c), floors: floorsOf.get(key) };
  }
  /** The seat as ride-walk.js takes it: the floor under a seated eye. */
  const seatFloor = (at) => ({ e: at.e, n: at.n, y: at.y - walkEye() * SEATED, seated: true });
  /** The car of the visitor's train next to theirs, past the end they stand at (`end` +1 its front), or null at the train's. */
  function nextCar(end) {
    const t = car?.tripId ? trains.trip(car.tripId) : null;
    if (!t) return null;
    const z = end * (car.length / 2 + 6), want = carToWorld(lastPose, 0, 0, z, {});
    let best = null;
    for (const j of [car.ref.car - 1, car.ref.car + 1]) {
      const kind = t.cars[j], c = kind ? trains.poseOf({ ...car.ref, car: j }, {}) : null;
      if (!c) continue;
      const d = Math.hypot(c.e - want.e, c.n - want.n);
      if (!best || d < best.d) best = { j, kind, c, d };
    }
    return best && best.d < 14 ? best : null;
  }
  /** Into car `j` of the same train: its seat, its steps, its inside. */
  function shift(j, kind, c, end = 1) {
    car = { ...car, ref: { ...car.ref, car: j }, kind, length: c.length, end, seatZ: kind === 'coach' ? seatFor(c.length, end) : null };
    car.keys = boardingKeys(kind, c.length, car.side, end, car.seatZ);
    if (kind === 'coach') ensureInterior(c.length);
    Object.assign(lastPose, c);
    lastHeading = null;
  }
  /** Walking out over the end of a coach's platform, on to the next coach's (the brakeman's way through the train). */
  function crossOver(intent, bearing) {
    const p = afoot.place, room = roomOf();
    if (!p || car.kind !== 'coach' || Math.abs(p.f) < car.length / 2 - 0.25 || Math.abs(p.r) > 0.5) return false;
    const end = Math.sign(p.f), a = (bearing - room.heading) * DEG;
    const out = (clamp1(intent.forward) * Math.cos(a) - clamp1(intent.strafe) * Math.sin(a)) * end;
    if (out < 0.4) return false;
    const next = nextCar(end);
    if (next?.kind !== 'coach') return false;
    shift(next.j, 'coach', next.c, 1);
    afoot.cross(room, roomOf());
    lastHeading = headingOf(next.c);
    return true;
  }
  /** The car of a kind in the visitor's train nearest theirs, or null. */
  function carOfKind(kind) {
    const t = car?.tripId ? trains.trip(car.tripId) : null;
    if (!t) return null;
    let best = -1;
    for (let j = 0; j < t.cars.length; j++) if (t.cars[j] === kind && (best < 0 || Math.abs(j - car.ref.car) < Math.abs(best - car.ref.car))) best = j;
    return best < 0 ? null : best;
  }
  /** Up to the engine or back to a coach: the eye there in a short fade (nobody climbs over a tender here). */
  function goTo(kind) {
    const j = carOfKind(kind), c = j === null ? null : trains.poseOf({ ...car.ref, car: j }, {});
    if (!c) return false;
    afoot.stop(); driveCam.reset();
    transfer();
    shift(j, kind, c, 1);
    return true;
  }

  // the inside of the coach the visitor sits in: one mesh, built the first time
  let interior = null;
  function ensureInterior(length) {
    if (interior && interior.userData.length === length) return interior;
    if (interior) { interior.geometry.dispose(); interior.removeFromParent(); }
    const mat = interior?.material ?? new THREE.MeshStandardMaterial({ name: '1871_trains_coach_inside', vertexColors: true, roughness: 0.72, metalness: 0.04, side: THREE.DoubleSide });
    if (!interior) { coachFill(mat); confidence?.patch?.(mat); }
    interior = new THREE.Mesh(coachInteriorGeometry(length), mat);
    interior.name = 'trains:coach-inside'; interior.matrixAutoUpdate = false; interior.frustumCulled = false;
    interior.castShadow = true; interior.receiveShadow = true; interior.visible = false;
    interior.userData = { layer: 'vehicles', confidence: 'reconstructed', liberty: 'L-1871-train-ride-3945', length };
    trains.group?.add(interior);
    return interior;
  }
  const qY = new THREE.Quaternion(), vP = new THREE.Vector3(), vS = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
  function placeInterior(c) {
    if (!interior || !car || car.kind !== 'coach') { if (interior) interior.visible = false; return; }
    qY.setFromAxisAngle(UP, c.yaw); vP.set(c.e, c.y, -c.n);
    interior.matrix.compose(vP, qY, vS); interior.matrixWorldNeedsUpdate = true;
    interior.visible = !afoot.walking || insideNow;
  }

  const seatOf = (k) => (k.kind === 'loco' ? SEATS.loco : { ...SEATS.coach, z: k.seatZ });
  /** The keys of the way aboard in the world now (the car stands while the visitor climbs). */
  function worldKeys(c, k, start) {
    const out = [];
    if (start) out.push({ e: start.e, n: start.n, y: start.y, bearing: start.bearing ?? null });
    for (const key of k.keys) {
      const p = carToWorld(c, key.x, key.y ?? 0, key.z, {});
      if (key.ground) { const g = groundAt(p.e, p.n); p.y = (Number.isFinite(g) ? g : c.y - 0.3) + walkEye(); }
      out.push({ e: p.e, n: p.n, y: p.y, bearing: null });
    }
    // each key faces the way to the next; the seat, its window
    for (let i = start ? 1 : 0; i < out.length - 1; i++) {
      const a = out[i], b = out[i + 1];
      if (Math.hypot(b.e - a.e, b.n - a.n) > 0.05) a.bearing = (Math.atan2(b.e - a.e, b.n - a.n) / DEG + 360) % 360;
    }
    const last = out.at(-1);
    last.bearing = (headingOf(c) + seatOf(k).look + 360) % 360;
    for (let i = out.length - 2; i >= 0; i--) if (out[i].bearing === null) out[i].bearing = out[i + 1].bearing;
    return out;
  }

  /** Ground the visitor can be put down on: standable, off every track and car. */
  function clearAt(e, n) {
    if (!standable(e, n) || trains.trackNear?.(e, n, 2.4)) return false;
    return !(trains.bodiesNear?.(e, n, 0.6) ?? []).some(b => Math.hypot(b.e - e, b.n - n) < b.r + 0.6);
  }
  /** Where the visitor gets down to: clear ground beside the car (their own side first); where there is none, the
   *  nearest there is (`far`); at the last, where they boarded. */
  function findStand(c, k) {
    const zp = c.length / 2 - 0.25;
    const ends = k.kind === 'loco' ? [-4.4, -2, 2] : [k.end * zp, 0, -k.end * zp];
    for (const side of [k.side, -k.side]) for (const z of ends) for (const off of [2.7, 3.3, 4, 5, 6.5, 8, 10, 12.5]) {
      const p = carToWorld(c, side * off, 0, z, {});
      if (clearAt(p.e, p.n)) return { e: p.e, n: p.n };
    }
    const near = nearestStand(c.e, c.n, clearAt, { from: 3 });
    if (near) return { e: near.e, n: near.n, far: true };
    return from ? { e: from.e, n: from.n, far: true } : null;
  }

  function begin(c) {
    const v = visitor();
    const p = trains.poseOf(c.ref, pose);
    if (!p) return false;
    const local = v ? worldToCar(p, v.e, v.n, v.y ?? p.y, tmpL) : { x: 1, z: 1 };
    const side = local.x >= 0 ? 1 : -1, end = local.z >= 0 ? 1 : -1;
    car = { ref: c.ref, kind: c.kind, length: p.length, roadName: c.roadName, name: trainWords(c), short: trainShort(c), tripId: c.trip?.id ?? null, side, end,
      seatZ: c.kind === 'coach' ? seatFor(p.length, end) : null, keys: null, madeUp: !!c.trip?.madeUp, t: c.trip?.t ?? null };
    car.keys = boardingKeys(c.kind, p.length, side, end, car.seatZ);
    from = v ? { e: v.e, n: v.n, y: v.y ?? p.y + 1.6, bearing: v.bearing ?? 0 } : null;
    trains.board(c.ref, { boarding: true });
    if (c.kind === 'coach') ensureInterior(p.length);
    phase = 'boarding'; eye = null; landing = null; lastHeading = null; aborted = false;
    driving = false; speed = 0; notch = 0; braking = false; held = null;
    onBoard(true, 'board');
    return true;
  }
  function climb(t) {
    if (t === 0 && !car) { if (!cand || !begin(cand)) return; }
    if (!car || phase !== 'boarding') return;
    const c = trains.poseOf(car.ref, pose);
    if (!c) return;
    eye = alongKeys(worldKeys(c, car, from), t);
    if (t >= 1) {
      phase = 'seated'; eye = null; lastHeading = headingOf(c);
      trains.seated();
    }
  }
  function release(why = 'release', land = true) {
    if (!car) return false;
    const c = trains.poseOf(car.ref, pose) ?? (Number.isFinite(lastPose.e) ? lastPose : null);
    let to = null;
    if (land) {
      to = c ? findStand(c, car) : null;
      if (!to && from && phase === 'boarding') to = { e: from.e, n: from.n };
    }
    landing = to;
    finish(why);
    return true;
  }
  function finish(why) {
    if (interior) interior.visible = false;
    trains.setInside(null); insideNow = false;
    afoot.stop();
    trains.alight();
    if (landing) landing.level = driveCam.view !== 'helm';
    driveCam.reset(); camRole = null; camEye = null;
    car = null; phase = null; eye = null; seatAt = null; driving = false; speed = 0; notch = 0; braking = false; held = null; lastHeading = null; stand = null;
    onBoard(false, why);
  }

  // ---- the stop and the way off ----
  function askStop() {
    if (!car || car.ref.standing !== undefined) return;
    if (driving) { notch = 0; braking = true; } else trains.askStop(car.tripId, true);
  }
  const stopped = () => {
    if (!car) return true;
    if (Number.isInteger(car.ref.standing)) return true;
    return driving ? Math.abs(speed) < 0.03 : trains.stood(car.ref);
  };
  function alight(t) {
    if (!car) return;
    const c = trains.poseOf(car.ref, pose);
    if (!c) return;
    if (t === 0 || phase !== 'alighting') {
      if (aborted) return;
      ashore = false;
      stand = findStand(c, car);
      if (!stand) {
        aborted = true;
        if (!driving && car.tripId) trains.askStop(car.tripId, false);
        return;
      }
      phase = 'alighting';
    }
    if (aborted || !stand) return;
    const keys = worldKeys(c, car, null).reverse();
    const g = groundAt(stand.e, stand.n);
    // ground a way off is not walked to: to the car's step, and then there
    if (stand.far) keys.pop();
    else keys[keys.length - 1] = { ...keys.at(-1), e: stand.e, n: stand.n, y: (Number.isFinite(g) ? g : c.y - 0.3) + walkEye() };
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i], b = keys[i + 1];
      if (Math.hypot(b.e - a.e, b.n - a.n) > 0.05) a.bearing = (Math.atan2(b.e - a.e, b.n - a.n) / DEG + 360) % 360;
    }
    keys.at(-1).bearing = keys.at(-2).bearing;
    eye = alongKeys(keys, t);
    if (t >= 1) { landing = { ...stand }; ashore = !!stand.far; finish('get-off'); }
  }

  // ---- the things on the Interact key ----
  const wave = { id: 'wave', label: 'Wave it down',
    refuse: () => (!cand?.trip ? 'Not a train' : cand.trip.waved ? 'It is pulling up' : null),
    steps: [{ label: 'Waving', seconds: 0.6, run(t) { if (t === 0 && cand?.trip) trains.waveDown(cand.trip.id); } }],
    said: () => 'The train pulls up for you' };
  const refuseBoard = () => {
    if (car) return 'Already aboard';
    if (!cand) return 'Nothing to board';
    if (cand.trip && cand.trip.speed > 0.3) return 'Not while it is moving';
    return null;
  };
  const sayAboard = () => {
    if (!car) return '';
    if (car.kind === 'loco') return `In the cab of ${car.name}`;
    return car.madeUp ? `Aboard ${car.name}: it leaves directly` : `Aboard ${car.name}`;
  };
  const board = { id: 'board', label: 'Board', refuse: refuseBoard,
    steps: [{ label: 'Climbing aboard', seconds: RIDE_S.board, run: climb }], said: sayAboard };
  const cab = { id: 'cab', label: 'Climb into the cab', refuse: refuseBoard,
    steps: [{ label: 'Climbing into the cab', seconds: RIDE_S.cab, run: climb }], said: sayAboard };
  const nearThing = {
    id: 'train:near', name: 'A train', kind: 'vehicle', states: ['here'], state: 'here', reach: 2.6, at: null,
    get actions() {
      if (car || !cand) return { here: [] };
      if (cand.trip && cand.trip.speed > 0.3) return { here: [wave] };
      return { here: [cand.kind === 'loco' ? cab : board] };
    },
  };
  const offWords = () => (aborted ? 'No clear ground beside the line here: the train goes on' : car ? '' : ashore ? 'Off the train, on the nearest ground' : 'Off the train');
  const getOff = (label, asking) => ({ id: 'get-off', label,
    refuse: () => (car && phase === 'seated' ? null : 'Not aboard'),
    steps: [
      { label: asking, timeout: RIDE_S.stop, run(t) { if (t === 0) { aborted = false; askStop(); } }, until: () => stopped() },
      { label: 'Getting off', seconds: RIDE_S.alight, run: alight },
    ],
    said: offWords });
  const getOffCoach = getOff('Get off', 'Asking the conductor to stop');
  const climbDown = getOff('Climb down', 'Asking the engineer to stop');
  const climbDownDriving = getOff('Climb down', 'Shutting off steam and braking');
  const takeThrottle = { id: 'throttle', label: 'Take the throttle',
    refuse: () => (car?.tripId ? null : 'No fire in this engine'),
    steps: [{ label: 'Taking the throttle', seconds: 0, run(t) {
      if (t !== 0 || !car?.tripId) return;
      const v = trains.take(car.tripId);
      if (v === null || v === undefined) return;
      afoot.stop();
      driving = true; speed = v; notch = clamp(v >= 0 ? v / TRAIN_DRIVE.vmax_m_s : v / TRAIN_DRIVE.reverse_m_s, -1, 1); braking = false; held = null;
    } }],
    said: () => (driving ? 'You have the throttle' : 'The engineer keeps the throttle') };
  const slowed = { label: 'Shutting off steam and braking', timeout: 60, run(t) { if (t === 0 && driving && Math.abs(speed) > TRAIN_DRIVE.crew_m_s) { notch = 0; braking = true; } },
    until: () => !driving || Math.abs(speed) <= TRAIN_DRIVE.crew_m_s * 1.05 };
  const handBack = { id: 'hand-back', label: 'Hand back the throttle',
    // past his own pace, the engineer has her slowed to it first
    steps: [slowed,
    { label: 'Handing back', seconds: 0, run(t) { if (t === 0 && car?.tripId) { trains.handBack(car.tripId); driving = false; held = null; } } }],
    said: () => 'The engineer takes the throttle' };
  const canDrive = () => car?.kind === 'coach' && carOfKind('loco') !== null;
  // Kevin, 2026-12-25 ("you should be able to interact and switch to driving and back and forth between driving and riding")
  const driveIt = { id: 'throttle', label: 'Take the throttle', refuse: () => (canDrive() ? null : 'No engine on this train'),
    steps: [{ label: 'Going up to the cab', seconds: 0.2, run(t) { if (t === 0) goTo('loco'); } }, takeThrottle.steps[0]], said: takeThrottle.said };
  const toCoach = { id: 'coach', label: 'Ride in a coach', refuse: () => (carOfKind('coach') === null ? 'No coach on this train' : null),
    steps: [slowed, { label: 'Going back to a coach', seconds: 0.2, run(t) {
      if (t !== 0 || !car?.tripId) return;
      if (driving) { trains.handBack(car.tripId); driving = false; held = null; }
      goTo('coach');
    } }], said: () => (car?.kind === 'coach' ? 'Back in a coach: the engineer has the throttle' : '') };
  const sitDown = { id: 'sit', label: 'Sit down again', steps: [{ seconds: 0, run(t) { if (t === 0) { afoot.stop(); lastHeading = null; } } }] };
  const aboardThing = {
    id: 'train:aboard', name: 'Your train', kind: 'vehicle', states: ['aboard'], state: 'aboard', reach: 4, at: null,
    get actions() {
      if (!car || phase !== 'seated') return { aboard: [] };
      const up = afoot.walking ? [sitDown] : [];
      if (car.kind !== 'loco') return { aboard: [getOffCoach, ...up, ...(canDrive() ? [driveIt] : [])] };
      const back = carOfKind('coach') !== null ? [toCoach] : [];
      return { aboard: driving ? [handBack, climbDownDriving, ...back] : [takeThrottle, climbDown, ...up, ...back] };
    },
  };

  // ---- the hand on the throttle ----
  function drive1(dt) {
    const D = TRAIN_DRIVE;
    if (control.ahead > 0) {
      braking = false; backFor = 0;
      notch = notch < 0 ? Math.min(0, notch + dt * 2 / D.notch_s) : Math.min(1, notch + dt * control.ahead / (D.notch_s * TOP_SCALE));
    } else if (control.back > 0) {
      if (speed > 0.05) { notch = 0; braking = true; backFor = 0; }
      else { backFor += dt; if (backFor > 0.4) { braking = false; notch = Math.max(-1, notch - dt * control.back / D.notch_s); } }
    } else backFor = 0;
    const target = notch >= 0 ? notch * D.vmax_m_s : notch * D.reverse_m_s;
    let want = target * speed < 0 ? 0 : target;
    if (braking) want = 0;
    const dir = Math.sign(speed) || Math.sign(want);
    let auto = false;
    held = null;
    if (dir) {
      const free = trains.ahead(car.tripId, dir, Math.max(D.look_m, eased.distance(Math.abs(speed) + 2) + 30));
      const room = Math.max(0, free.m - (free.why === 'train' ? D.gap_m : 1));
      const lim = eased.speedFor(room - (Math.abs(speed) > D.crew_m_s ? Math.abs(speed) * dt : 0));
      if (Math.abs(want) > lim) { want = dir * lim; if (free.why && Math.abs(target) > lim + 0.2) held = free.why; }
      if (Math.abs(speed) > lim + 0.05) auto = true;
    }
    const up = Math.abs(want) > Math.abs(speed) && want * speed >= 0;
    const v = Math.abs(speed);
    const a = up ? D.accel_m_s2 * clamp(v / D.crew_m_s, 1, 2) : braking || auto ? brake.at(v) * (auto ? 1.1 : 1) : D.coast_m_s2 * clamp(v / D.crew_m_s, 1, 5) + (Math.abs(target) < Math.abs(speed) ? 0.12 : 0);
    speed += clamp(want - speed, -a * dt, a * dt);
    if (Math.abs(speed) < 0.02 && want === 0) { speed = 0; if (braking && control.back <= 0) braking = false; }
    trains.move(car.tripId, speed * dt, dt);
    const tr = trains.trip(car.tripId);
    if (tr && dt > 0 && Math.abs(tr.vs * tr.forward) < Math.abs(speed) - 0.3) speed = tr.vs * tr.forward;   // at a limit
  }

  const ride = {
    things: [nearThing, aboardThing],
    get active() { return !!car; },
    get phase() { return phase; },
    get seated() { return phase === 'seated'; },
    get car() { return car; },
    get kind() { return car?.kind ?? null; },
    get driving() { return driving; },
    /** T-4118: the camera aboard: 'helm' (the cab, or the coach's seat), 'chase' or 'overhead'. */
    get view() { return driveCam.view; },
    /** T-4118: the next view (V, the bar's view key); null unless the visitor is seated aboard. */
    cycleView() { return car && phase === 'seated' ? driveCam.cycle() : null; },
    get held() { return held; },
    /** Metres a second, the train the visitor is in. */
    get speed() {
      if (!car) return 0;
      if (driving) return Math.abs(speed);
      return car.tripId ? trains.trip(car.tripId)?.speed ?? 0 : 0;
    },
    /** True while the eye is carried by a moving train: the scene draws the sun's shadows fresh and unsnapped for it. */
    get carried() { return !!car && ride.speed > 0.05; },
    get candidate() { return cand; },
    /** The bar's key: which of the aboard thing's actions puts the visitor off. */
    offAction: 'get-off',
    seatOf: () => (car ? seatOf(car) : null),

    /** Kevin, 2026-12-25: the ways between riding and driving from here, for the bar ({ id, label }). */
    get swaps() { return aboardThing.actions.aboard.filter((x) => ['throttle', 'hand-back', 'coach'].includes(x.id)).map(({ id, label }) => ({ id, label })); },
    /** Kevin, 2026-12-25: true while the visitor is on their feet about the car. */
    get walking() { return afoot.walking; },
    /** Before the walk: aboard, the movement keys are the throttle and brake (driving), or take a passenger about the
     *  car (`dt`, and `bearing` the way they look). */
    drive(intent, dt = 0, bearing = 0) {
      if (!car || !intent) { control.ahead = 0; control.back = 0; return false; }
      control.ahead = 0; control.back = 0;
      if (phase === 'seated' && !driving && driveCam.view === 'helm' && seatAt) {
        const step = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1);
        if (!crossOver(intent, bearing)) afoot.step(intent, step, { room: roomOf(), seat: seatFloor(seatAt), bearing });
      }
      if (phase === 'seated' && driving) {
        const f = clamp1(intent.forward), s = clamp1(intent.strafe);
        const push = Math.min(1, Math.hypot(f, s)), along = push > 0.15 && Math.abs(f) >= Math.abs(s) - 1e-9;
        if (along && f > 0) control.ahead = push;
        else if (along && f < 0) control.back = push;
      }
      intent.forward = 0; intent.strafe = 0; intent.rise = 0; intent.sprint = false;
      return true;
    },

    /** Before the trains move: the train the visitor drives, the car they are by, what the trains draw. */
    update(dt, { paused = false } = {}) {
      dt = paused ? 0 : clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1);
      if (car && (trains.hidden || !trains.poseOf(car.ref, pose))) release('gone', true);
      if (car && phase === 'seated' && driving && car.tripId && dt > 0) drive1(dt);
      // the car the eye is inside is drawn from inside (the eye on the way aboard or off: once through the door)
      let inNow = false;
      if (car?.kind === 'coach') {
        const c = trains.poseOf(car.ref, pose);
        if (c) {
          // T-4118: seated, inside while the view is the seat's, or the eye is on its way out of the coach.
          if (phase === 'seated') {
            const l = camEye ? worldToCar(c, camEye.e, camEye.n, camEye.y, tmpL) : null;
            // on their feet, till they are out of the end door on the platform
            inNow = afoot.walking && l ? Math.abs(l.z) < c.length / 2 - 0.77 && Math.abs(l.x) < 1.42 && l.y > 1.4 && l.y < 4.2 : driveCam.view === 'helm' || (!!l && Math.abs(l.x) < 1.42 && Math.abs(l.z) < c.length / 2 - 0.3 && l.y > 1.4 && l.y < 4.2);
          } else if (eye) { const l = worldToCar(c, eye.e, eye.n, eye.y, tmpL); inNow = Math.abs(l.x) < 1.42 && Math.abs(l.z) < c.length / 2 - 0.8 && l.y > 1.4; }
        }
      }
      if (inNow !== insideNow) { insideNow = inNow; trains.setInside(inNow ? car.ref : null); }
      // on foot: the coach or engine the visitor stands by (a few times a second)
      if (!car) {
        nearThing.at = null;
        pickAt -= dt > 0 ? dt : 0.016;
        if (nearThing.running) return;
        if (pickAt > 0 && cand) { const c = trains.poseOf(cand.ref, pose); if (c) { nearThing.at = [cand.side.e, cand.side.n]; return; } }
        pickAt = 0.12;
        const v = visitor();
        cand = v && !v.flying ? trains.carNear(v.e, v.n, 3.2) : null;
        if (cand) {
          nearThing.at = [cand.side.e, cand.side.n];
          const road = shortRoad(cand.roadName);
          nearThing.name = `${/freight/i.test(road) ? 'Freight' : road} ${cand.kind === 'loco' ? 'engine' : 'coach'}`;
        }
      } else nearThing.at = null;
    },

    /** After the trains move: the eye on the seat, or on its way aboard or off. True while it holds the visitor. */
    hold(walker, WALK) {
      const s = walker?.state;
      if (!s) return false;
      if (landing && !car) {
        const l = landing; landing = null;
        if (!s.flying) walker.teleport({ local_e: l.e, local_n: l.n, yaw_deg: walker.bearingDeg, pitch_deg: l.level ? 0 : s.pitch / DEG });
        aboardThing.at = null;
        return false;
      }
      if (!car) { aboardThing.at = null; return false; }
      if (s.flying) { release('fly', false); return false; }
      const c = trains.poseOf(car.ref, pose);
      if (!c) { release('gone', true); return ride.hold(walker, WALK); }
      Object.assign(lastPose, c);
      let at = null, bearing = null;
      if (phase === 'seated') {
        const seat = seatOf(car);
        at = carToWorld(c, seat.x, seat.y, seat.z, tmpW);
        seatAt = { e: at.e, n: at.n, y: at.y };
        if (afoot.walking) { const q = afoot.seatOf(seatFloor(seatAt), roomOf(car, c), walkEye()); at = { e: q.e, n: q.n, y: q.y + walkEye() }; }
        const heading = headingOf(c);
        // the view turns with the train; the visitor looks about from the seat as it goes
        bearing = lastHeading === null ? (heading + seat.look + 360) % 360 : (walker.bearingDeg + turn(lastHeading, heading) + 360) % 360;
        lastHeading = heading;
      } else if (eye) { at = eye; bearing = eye.bearing; }
      placeInterior(c);
      if (!at) return true;
      const thingAt = [at.e, at.n];
      let above = 0;
      // T-4118: the view picked, with the throttle or without, never under the ground; the throttle
      // changing hands starts a new stint in the seat.
      const role = driving ? 'driving' : 'aboard';
      if (phase === 'seated') {
        if (camRole !== null && role !== camRole && driveCam.view !== 'helm') { driveCam.reset(); s.pitch = 0; }
        camRole = role;
        const floor = (e, n) => groundAt(e, n);
        // Kevin, 2026-12-11 ("you should be able to know which way the car is going so we know how
        // to position the camera"): the views from behind and above follow the way the train goes,
        // the other way from the way it faces when it backs (the switching engine's run back); standing,
        // the last way it went.
        const info = car.tripId ? trains.trip?.(car.tripId) : null;
        if (info?.motion) car.backing = info.motion < 0;
        const way = (headingOf(c) + (car.backing ? 180 : 0)) % 360;
        const placed = driveCam.place(at, { e: c.e, n: c.n, y: c.y, bearing: way, length: c.length }, { floor, pitch: s.pitch });
        at = { e: placed.e, n: placed.n, y: placed.y };
        above = placed.above;
        if (placed.pitch !== null) s.pitch = placed.pitch;
      } else if (driveCam.view !== 'helm') { driveCam.reset(); s.pitch = 0; }
      camEye = { e: at.e, n: at.n, y: at.y };
      s.e = at.e; s.n = at.n; s.eyeY = at.y;
      s.groundY = at.y - (WALK?.eyeHeight ?? 1.6);
      s.altitude = above; s.stepEase = 0; s.bob = 0;
      if (Number.isFinite(bearing)) s.yaw = bearingToYaw(bearing);
      walker.apply();
      aboardThing.at = thingAt;
      return true;
    },

    /** Put the visitor down at once (a Go to, free-fly, the layer hidden): beside the car, or where they are. */
    release,
    /** For the console and the smoke. */
    snapshot() {
      return { aboard: !!car, phase, kind: car?.kind ?? null, trip: car?.tripId ?? null, standing: car && Number.isInteger(car.ref.standing) ? car.ref.standing : null,
        driving, speed: +ride.speed.toFixed(2), mph: +(ride.speed * MPH).toFixed(1), notch: +notch.toFixed(2), held, inside: insideNow,
        candidate: cand ? { kind: cand.kind, trip: cand.trip?.id ?? null, standing: cand.ref.standing ?? null, d: +cand.d.toFixed(2) } : null };
    },
    dispose() {
      if (car) release('gone', true);
      interior?.geometry.dispose(); interior?.material.dispose(); interior?.removeFromParent();
    },
  };
  return ride;
}
