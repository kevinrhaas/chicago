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
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createFireMap, minutesOf } from './fire-map.js';

/** How near the eye a car is drawn in full (else as its far box), its wheels turn, it smokes and is lettered. */
export const NEAR_M = Object.freeze({ full: 340, balanced: 250, light: 160 });
export const WHEEL_M = Object.freeze({ full: 220, balanced: 160, light: 100 });
export const SMOKE_M = Object.freeze({ full: 700, balanced: 450, light: 260 });
export const LETTER_M = Object.freeze({ full: 240, balanced: 170, light: 110 });
/** Past this a train may appear or be drawn away even inside the frustum (smaller than a pixel or two in the haze). */
export const VANISH_M = 2600;
const STEP_M = 4;
const DRIVER_R = 0.76, WHEEL_R = 0.42, GAUGE_HALF = 0.7175;
const DAY = 86400;

const C = (hex) => new THREE.Color(hex);
const IRON = C('#24211e'), DARK = C('#171615'), JACKET = C('#56656e'), BRASS = C('#b58c3c'), RED = C('#8c2b1b'),
  WOOD = C('#6b4527'), DECK = C('#5a4630'), ROOF = C('#3b3530'), GLASS = C('#1b1f22'), LAMP = C('#efe2b0'),
  LUMBER = C('#b9935e'), CORD = C('#6d5236'), LOGEND = C('#9c7a52'), WHITE = C('#ffffff');

// ---- geometry ------------------------------------------------------------------------------

/** A builder: solids pushed in the car's frame (x across, y up from the rail head, z forward). */
function builder() {
  const parts = [];
  const paint = (g, color, livery) => {
    if (g.index) g = g.toNonIndexed();
    g.deleteAttribute('uv');
    const n = g.getAttribute('position').count, col = new Float32Array(n * 3), liv = new Float32Array(n), conf = new Float32Array(n).fill(1);
    for (let i = 0; i < n; i++) { col[i * 3] = color.r; col[i * 3 + 1] = color.g; col[i * 3 + 2] = color.b; liv[i] = livery; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aLivery', new THREE.BufferAttribute(liv, 1));
    g.setAttribute('_confidence', new THREE.BufferAttribute(conf, 1));
    parts.push(g);
  };
  const api = {
    /** Any geometry, painted. */
    add(g, color, livery = 0) { paint(g, color, livery); },
    /** A box from (x0,y0,z0) to (x1,y1,z1). `livery` 1: painted in the road's colour (times `color`). */
    box(x0, y0, z0, x1, y1, z1, color, livery = 0) {
      const g = new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0));
      g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      paint(g, color, livery);
    },
    /** Both sides' copies of a box (x0..x1 on the right, mirrored on the left). */
    pair(x0, y0, z0, x1, y1, z1, color, livery = 0) { api.box(x0, y0, z0, x1, y1, z1, color, livery); api.box(-x1, y0, z0, -x0, y1, z1, color, livery); },
    /** A cylinder (or a frustum, rTop..rBot) along `axis` from a to b, centred at (x,y) across it. */
    cyl(axis, x, y, a, b, rA, rB = rA, color, livery = 0, seg = 12) {
      const g = new THREE.CylinderGeometry(rB, rA, Math.abs(b - a), seg);
      // the cylinder's +y end is rB
      if (axis === 'z') { g.rotateX(Math.PI / 2); g.translate(x, y, (a + b) / 2); }
      else if (axis === 'x') { g.rotateZ(-Math.PI / 2); g.translate((a + b) / 2, x, y); }
      else g.translate(x, (a + b) / 2, y);
      paint(g, color, livery);
    },
    /** A flat four-cornered face, seen from both sides. */
    quad(p0, p1, p2, p3, color, livery = 0) {
      const v = [p0, p1, p2, p0, p2, p3, p0, p2, p1, p0, p3, p2].flat();
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      g.computeVertexNormals();
      paint(g, color, livery);
    },
    done() {
      const g = mergeGeometries(parts, false);
      for (const p of parts) p.dispose();
      g.computeBoundingSphere();
      return g;
    },
  };
  return api;
}

/** A four-wheel truck's plate wheels and frame at z, wheel centres ±half wheelbase. */
function truck(B, z, wb = 0.8) {
  for (const dz of [-wb, wb]) {
    for (const s of [-1, 1]) B.cyl('x', WHEEL_R, z + dz, s * GAUGE_HALF - 0.06, s * GAUGE_HALF + 0.06, WHEEL_R, WHEEL_R, IRON, 0, 12);
    B.cyl('x', WHEEL_R, z + dz, -GAUGE_HALF, GAUGE_HALF, 0.06, 0.06, IRON, 0, 6);
  }
  B.pair(GAUGE_HALF + 0.07, WHEEL_R - 0.12, z - wb - 0.35, GAUGE_HALF + 0.17, WHEEL_R + 0.22, z + wb + 0.35, DARK);
  B.box(-1.0, WHEEL_R + 0.22, z - 0.25, 1.0, WHEEL_R + 0.42, z + 0.25, DARK);
}

/** The locomotive's driving wheels: the turning ones, drawn as their own instances (driverGeometry). */
export const DRIVERS_Z = Object.freeze([-1.05, -3.35]);

/** The American-type locomotive, z from the cab's back (-5.3) to the pilot's point (+5.3). */
export function locoGeometry() {
  const B = builder();
  const yB = 2.08;                                        // the boiler's centre line
  // frame, running boards, bumper beam and pilot
  B.pair(0.45, 0.78, -4.9, 0.6, 1.08, 4.0, DARK);
  B.pair(0.66, 1.42, -2.95, 1.28, 1.49, 2.75, C('#3a2e24'));
  B.box(-1.32, 0.82, 3.92, 1.32, 1.16, 4.14, RED);
  for (const s of [-1, 1]) {
    B.quad([s * 1.2, 0.12, 4.12], [0, 0.1, 5.32], [0, 0.98, 4.4], [s * 1.2, 0.98, 4.12], RED);
    for (let k = 1; k < 5; k++) {                         // the pilot's bars, darker strokes on its face
      const f = k / 5, x0 = s * 1.2 * (1 - f), z0 = 4.12 + (5.32 - 4.12) * f;
      B.box(Math.min(x0, x0 + s * 0.04), 0.14, z0 - 0.02 - 0.3 * (1 - f), Math.max(x0, x0 + s * 0.04), 0.95 - 0.1 * f, z0 + 0.02, C('#5e1d13'));
    }
  }
  // leading truck (static) and the drivers' splashers
  truck(B, 3.05, 0.55);
  for (const z of DRIVERS_Z) B.pair(0.68, 1.42, z - 0.85, 0.92, 1.62, z + 0.85, BRASS);
  // cylinders and steam chests
  for (const s of [-1, 1]) {
    B.cyl('z', s * 1.02, 0.95, 2.55, 3.55, 0.3, 0.3, JACKET, 0, 12);
    B.box(s * 0.82, 1.22, 2.65, s * 1.22, 1.62, 3.45, JACKET);
    B.cyl('z', s * 1.02, 0.95, 2.5, 2.58, 0.32, 0.32, BRASS, 0, 12);
    B.cyl('z', s * 1.02, 0.95, 3.52, 3.6, 0.32, 0.32, BRASS, 0, 12);
  }
  // smokebox, boiler and its bands, firebox
  B.cyl('z', 0, yB, 2.85, 4.02, 0.72, 0.72, DARK, 0, 16);
  B.cyl('z', 0, yB, 4.0, 4.06, 0.6, 0.6, C('#262422'), 0, 16);
  B.cyl('z', 0, yB, -1.7, 2.85, 0.63, 0.63, JACKET, 0, 16);
  for (const z of [-1.4, -0.2, 1.0, 2.2, 2.82]) B.cyl('z', 0, yB, z - 0.035, z + 0.035, 0.65, 0.65, BRASS, 0, 16);
  B.box(-0.8, 1.08, -3.15, 0.8, 2.78, -1.65, JACKET);
  B.box(-0.82, 2.0, -1.75, 0.82, 2.25, -1.6, BRASS);
  // the balloon stack
  B.cyl('y', 0, 3.6, 2.6, 3.45, 0.24, 0.21, DARK, 0, 12);
  B.cyl('y', 0, 3.6, 3.45, 4.15, 0.22, 0.74, DARK, 0, 12);
  B.cyl('y', 0, 3.6, 4.15, 4.42, 0.74, 0.56, DARK, 0, 12);
  B.cyl('y', 0, 3.6, 3.42, 3.5, 0.27, 0.27, BRASS, 0, 12);
  // the headlamp on its bracket, painted, its lens forward
  B.box(-0.12, 2.72, 3.95, 0.12, 2.86, 4.35, DARK);
  B.box(-0.34, 2.86, 3.92, 0.34, 3.5, 4.55, WHITE, 1);
  B.box(-0.38, 3.5, 3.88, 0.38, 3.6, 4.6, BRASS);
  B.cyl('y', 0, 4.24, 3.6, 3.86, 0.12, 0.07, DARK, 0, 8);
  B.box(-0.24, 2.94, 4.55, 0.24, 3.38, 4.6, LAMP);
  // sand dome, bell, steam dome, whistle
  B.cyl('y', 0, 1.15, 2.55, 3.1, 0.34, 0.3, BRASS, 0, 14);
  B.cyl('y', 0, 1.15, 3.1, 3.22, 0.3, 0.18, BRASS, 0, 14);
  B.cyl('y', 0, 2.25, 2.7, 3.12, 0.16, 0.2, BRASS, 0, 10);
  B.box(-0.22, 2.68, 2.22, 0.22, 3.25, 2.28, DARK);
  B.cyl('y', 0, -0.95, 2.55, 3.18, 0.38, 0.33, BRASS, 0, 14);
  B.cyl('y', 0, -0.95, 3.18, 3.3, 0.33, 0.2, BRASS, 0, 14);
  B.cyl('y', 0, -2.75, 3.85, 4.15, 0.05, 0.07, BRASS, 0, 8);
  // the cab: wooden, painted, its windows dark, its roof overhanging
  B.box(-1.27, 1.5, -5.05, 1.27, 2.55, -3.0, WHITE, 1);
  B.pair(1.17, 2.55, -5.05, 1.27, 3.88, -4.62, WHITE, 1);
  B.pair(1.17, 2.55, -3.45, 1.27, 3.88, -3.0, WHITE, 1);
  B.pair(1.17, 2.55, -4.62, 1.25, 2.72, -3.45, WHITE, 1);
  B.pair(1.17, 3.55, -4.62, 1.25, 3.88, -3.45, WHITE, 1);
  B.pair(1.19, 2.72, -4.62, 1.23, 3.55, -3.45, GLASS);
  B.box(-1.27, 2.75, -3.06, 1.27, 3.88, -3.0, WHITE, 1);
  B.pair(0.6, 2.9, -3.08, 1.0, 3.45, -3.04, GLASS);
  B.box(-1.42, 3.88, -5.25, 1.42, 4.02, -2.82, ROOF);
  B.box(-0.9, 4.02, -5.0, 0.9, 4.1, -3.05, ROOF);
  B.pair(0.72, 1.5, -5.25, 1.3, 1.56, -5.05, DARK);        // the deck plate
  return B.done();
}

/** One driving wheel (to be turned about x): tyre, red centre, spokes, hub, counterweight and crank pin. */
export function driverGeometry() {
  const B = builder();
  B.cyl('x', 0, 0, -0.07, 0.07, DRIVER_R, DRIVER_R, IRON, 0, 20);
  B.cyl('x', 0, 0, -0.035, 0.035, DRIVER_R - 0.05, DRIVER_R - 0.05, DARK, 0, 20);
  B.cyl('x', 0, 0, -0.045, 0.045, DRIVER_R - 0.08, DRIVER_R - 0.08, RED, 0, 20);
  B.cyl('x', 0, 0, -0.1, 0.1, 0.16, 0.16, RED, 0, 10);
  for (let k = 0; k < 12; k++) {
    const g = new THREE.BoxGeometry(0.11, DRIVER_R - 0.14, 0.07);
    g.translate(0.06, (DRIVER_R - 0.14) / 2 + 0.06, 0);
    g.rotateX(k * Math.PI / 6);
    B.add(g, C('#a3341f'));
  }
  B.box(0.05, -0.62, -0.3, 0.1, -0.3, 0.3, C('#3a120b'));
  B.cyl('x', 0, 0.45, 0.06, 0.2, 0.06, 0.06, BRASS, 0, 6);
  return B.done();
}

/** The tender, z ±3.6, its front (+z) to the locomotive: the tank, its coping and a load of cordwood. */
export function tenderGeometry() {
  const B = builder();
  B.box(-1.22, 0.88, -3.55, 1.22, 1.12, 3.55, DARK);
  B.box(-1.3, 1.12, -3.4, 1.3, 2.38, 3.15, WHITE, 1);
  B.box(-1.38, 2.38, -3.45, 1.38, 2.5, 3.2, C('#2a2724'));
  B.box(-1.18, 2.38, -0.6, 1.18, 2.72, 3.1, CORD);
  // the top of the wood load: split sticks laid across, their ends lighter
  for (let k = 0; k < 7; k++) {
    const z = -0.4 + k * 0.5, y = 2.82 + (k % 2) * 0.05;
    B.cyl('x', y, z, -1.15, 1.15, 0.11, 0.11, CORD, 0, 6);
    B.pair(1.15, y - 0.1, z - 0.1, 1.17, y + 0.1, z + 0.1, LOGEND);
  }
  B.cyl('y', 0, -2.2, 2.5, 2.62, 0.38, 0.38, DARK, 0, 12);           // the water hatch
  B.box(-1.1, 1.0, 3.55, 1.1, 1.3, 3.65, DARK);
  truck(B, 2.3, 0.75); truck(B, -2.3, 0.75);
  return B.done();
}

/** A wooden clerestory coach, z ±8.2 over its platforms. */
export function coachGeometry({ length = 16.4, baggage = false } = {}) {
  const B = builder();
  const zb = length / 2 - 0.75, zp = length / 2 - 0.05;   // body end, platform end
  B.box(-1.45, 1.02, -zb, 1.45, 1.28, zb, DARK);            // sills
  for (const s of [-1, 1]) {
    B.cyl('z', s * 0.6, 0.86, -zb * 0.7, zb * 0.7, 0.025, 0.025, IRON, 0, 4);   // truss rods
  }
  B.box(-1.45, 1.28, -zb, 1.45, 3.36, zb, WHITE, 1);
  if (!baggage) {
    const n = Math.round((2 * zb - 1.2) / 1.15);
    const step = (2 * zb - 1.2) / n;
    for (let i = 0; i < n; i++) {
      const z = -zb + 0.6 + step * (i + 0.5);
      B.pair(1.452, 2.12, z - 0.3, 1.47, 2.92, z + 0.3, GLASS);
    }
    B.pair(1.455, 2.0, -zb, 1.475, 2.06, zb, C('#c9a55a'));             // the belt rail, gilt
  } else {
    for (const z of [-2.2, 2.2]) {
      B.pair(1.452, 1.4, z - 0.85, 1.48, 3.1, z + 0.85, WHITE, 1);      // the sliding doors (re-painted: a shade darker)
      B.pair(1.48, 1.4, z - 0.88, 1.5, 3.12, z - 0.82, C('#2a2420'));
      B.pair(1.48, 1.4, z + 0.82, 1.5, 3.12, z + 0.88, C('#2a2420'));
    }
    for (const z of [-zb + 1.2, zb - 1.2]) B.pair(1.452, 2.4, z - 0.25, 1.47, 2.85, z + 0.25, GLASS);
  }
  // the roof: the lower deck over the platforms, the clerestory with its deck lights, its roof
  B.box(-1.58, 3.36, -zp, 1.58, 3.52, zp, ROOF);
  if (!baggage) {
    B.box(-0.78, 3.52, -zb + 0.2, 0.78, 3.96, zb - 0.2, WHITE, 1);
    B.pair(0.785, 3.62, -zb + 0.5, 0.8, 3.86, zb - 0.5, GLASS);
    B.box(-0.9, 3.96, -zb, 0.9, 4.08, zb, ROOF);
    for (const s of [-1, 1]) B.quad([-0.9, 3.96, s * zb], [0.9, 3.96, s * zb], [0.9, 3.56, s * (zp - 0.05)], [-0.9, 3.56, s * (zp - 0.05)], ROOF);
  } else {
    B.box(-1.2, 3.52, -zb, 1.2, 3.66, zb, ROOF);
  }
  // ends, doors, platforms, railings, steps
  for (const s of [-1, 1]) {
    B.box(-0.42, 1.3, s * zb - 0.03, 0.42, 3.15, s * zb + 0.03, C('#2b2622'));
    if (!baggage) B.pair(0.75, 2.2, s * zb - 0.03, 1.15, 2.95, s * zb + 0.03, GLASS);
    B.box(-1.35, 1.08, Math.min(s * zb, s * zp), 1.35, 1.2, Math.max(s * zb, s * zp), DECK);
    B.pair(1.25, 1.2, Math.min(s * zb, s * zp), 1.3, 2.2, Math.max(s * zb, s * zp), IRON);
    B.box(-1.3, 2.15, s * zp - 0.04, -0.5, 2.22, s * zp + 0.04, IRON);
    B.box(0.5, 2.15, s * zp - 0.04, 1.3, 2.22, s * zp + 0.04, IRON);
    B.pair(1.28, 0.45, Math.min(s * (zp - 0.6), s * zp), 1.45, 0.5, Math.max(s * (zp - 0.6), s * zp), DARK);
    B.pair(1.28, 0.75, Math.min(s * (zp - 0.6), s * zp), 1.45, 0.8, Math.max(s * (zp - 0.6), s * zp), DARK);
    B.cyl('y', 0, s * (zp - 0.15), 2.2, 2.55, 0.02, 0.02, IRON, 0, 4);              // the brake staff
    B.cyl('x', 2.55, s * (zp - 0.15), -0.18, 0.18, 0.02, 0.02, IRON, 0, 4);
    B.box(-0.1, 0.95, s * zp - 0.1, 0.1, 1.08, s * zp + 0.1, IRON);                  // link-and-pin coupler
  }
  const tz = zb - 2.0;
  truck(B, tz, 0.8); truck(B, -tz, 0.8);
  return B.done();
}

/** A box car, z ±4.8: board sides, a sliding door each side, the roof's running board, a brake wheel. */
export function boxGeometry() {
  const B = builder();
  B.box(-1.35, 1.0, -4.65, 1.35, 1.2, 4.65, DARK);
  B.box(-1.35, 1.2, -4.6, 1.35, 3.38, 4.6, WHITE, 1);
  for (let k = -3; k <= 3; k++) if (Math.abs(k) > 0) B.pair(1.352, 1.25, k * 1.3 - 0.05, 1.38, 3.35, k * 1.3 + 0.05, C('#d8d8d8'), 1);  // the posts and braces, a shade lighter
  B.pair(1.36, 1.3, -0.8, 1.4, 3.15, 0.8, C('#b8b8b8'), 1);                             // the door
  B.pair(1.4, 3.15, -1.0, 1.45, 3.22, 1.0, IRON);                                        // its track
  B.box(-1.45, 3.38, -4.75, 1.45, 3.48, 4.75, ROOF);
  B.box(-0.25, 3.48, -4.75, 0.25, 3.53, 4.75, DECK);
  B.cyl('y', 0, 4.55, 3.0, 3.75, 0.02, 0.02, IRON, 0, 4);
  B.cyl('x', 3.75, 4.55, -0.22, 0.22, 0.025, 0.025, IRON, 0, 6);
  for (const s of [-1, 1]) B.box(-0.1, 0.95, s * 4.65 - 0.12, 0.1, 1.08, s * 4.65 + 0.12, IRON);
  truck(B, 3.2, 0.75); truck(B, -3.2, 0.75);
  return B.done();
}

/** A platform car, bare, or loaded with sawn lumber or cordwood between its stakes. */
export function flatGeometry(load = null) {
  const B = builder();
  B.box(-1.35, 1.0, -4.75, 1.35, 1.18, 4.75, DECK);
  B.pair(1.3, 0.95, -4.75, 1.38, 1.2, 4.75, WHITE, 1);                         // the side sills, painted
  for (const s of [-1, 1]) B.box(-0.1, 0.92, s * 4.75 - 0.12, 0.1, 1.06, s * 4.75 + 0.12, IRON);
  if (load === 'lumber') {
    B.box(-1.22, 1.18, -4.55, 1.22, 2.55, 4.55, LUMBER);
    for (let k = 1; k < 5; k++) B.box(-1.24, 1.18 + k * 0.27, -4.57, 1.24, 1.2 + k * 0.27, 4.57, C('#7d6240'));
    for (const z of [-4.2, -1.4, 1.4, 4.2]) B.pair(1.24, 1.18, z - 0.05, 1.3, 2.7, z + 0.05, CORD);
  } else if (load === 'cordwood') {
    B.box(-1.2, 1.18, -4.5, 1.2, 2.42, 4.5, CORD);
    for (let k = 0; k < 4; k++) for (let j = 0; j < 9; j++) {
      const z = -4.1 + j * 1.02, y = 1.35 + k * 0.3;
      B.pair(1.2, y - 0.11, z - 0.11, 1.22, y + 0.11, z + 0.11, LOGEND);
    }
    for (const z of [-4.5, -1.5, 1.5, 4.5]) B.pair(1.22, 1.18, z - 0.05, 1.28, 2.55, z + 0.05, IRON);
  } else {
    for (const z of [-4.2, -1.4, 1.4, 4.2]) B.pair(1.3, 1.18, z - 0.04, 1.36, 1.55, z + 0.04, CORD);
  }
  truck(B, 3.2, 0.75); truck(B, -3.2, 0.75);
  return B.done();
}

/** The far locomotive: boiler, stack, cab, a few dozen triangles. */
export function locoFarGeometry() {
  const B = builder();
  B.box(-0.8, 0.5, -3.1, 0.8, 1.5, 4.1, DARK);
  B.cyl('z', 0, 2.08, -1.7, 4.0, 0.68, 0.68, JACKET, 0, 6);
  B.cyl('y', 0, 3.6, 2.6, 4.4, 0.3, 0.7, DARK, 0, 6);
  B.box(-1.27, 1.5, -5.05, 1.27, 3.95, -3.0, WHITE, 1);
  B.box(-1.2, 0.1, 4.1, 1.2, 1.0, 5.2, RED);
  return B.done();
}

/** The far car: a box from the rail to the car's height (scaled per instance). */
function farBoxGeometry() {
  const B = builder();
  B.box(-0.5, 0, -0.5, 0.5, 1, 0.5, WHITE, 1);
  return B.done();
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
    c.fillStyle = '#e2bd62';
    c.font = `bold ${Math.round(ch * 0.62)}px Georgia, 'Times New Roman', serif`;
    c.fillText(r.board, cw / 2, y + 2, cw * 0.96);
    c.font = `bold ${Math.round(ch * 0.66)}px Georgia, 'Times New Roman', serif`;
    c.fillText(r.initials, cw + cw / 2, y + 2, cw * 0.9);
    c.fillStyle = '#ece4cf';
    c.font = `bold ${Math.round(ch * 0.58)}px Georgia, 'Times New Roman', serif`;
    c.fillText(r.initials, 2 * cw + cw / 2, y + 2, cw * 0.9);
  });
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return { texture: t, cols: COLS, rows: roads.length };
}

/** Where a kind's lettering goes: [column, width, height, y, x (the side's face), z]. */
const LETTERING = {
  coach: [0, 11.5, 0.3, 3.18, 1.475, 0], baggage: [0, 9.6, 0.3, 3.18, 1.475, 0],
  tender: [1, 4.4, 0.55, 1.78, 1.31, 0.1], box: [2, 3.2, 0.42, 2.75, 1.395, 2.5],
};

// ---- the scene binding ---------------------------------------------------------------------

/**
 * Mount the 1871 trains. `hour()`/`date()` the scene clock; `hidden()` true while the layer is
 * not to be drawn; `fireTime()` the fire time in force or null.
 */
export async function mountTrains1871({ dataBase, confidence = null, detail = () => 'full', coarse = false, problems = [],
  hour = () => null, hidden = () => false,
  fireTime = () => { try { return globalThis.__chicago4d?.fire?.time?.() ?? null; } catch { return null; } },
  doc: given = null, document: dom = globalThis.document, trackLaid = false }) {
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
  const bodyMat = new THREE.MeshStandardMaterial({ name: '1871_trains_body', vertexColors: true, roughness: 0.78, metalness: 0.05 });
  bodyMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aLivery;')
      .replace('#include <color_vertex>', THREE.ShaderChunk.color_vertex.replace('vColor.rgb *= instanceColor.rgb;',
        'vColor.rgb *= mix(vec3(1.0), instanceColor.rgb, aLivery);'));
  };
  bodyMat.customProgramCacheKey = () => 'trains1871-livery';
  confidence?.patch?.(bodyMat);
  const shared = [bodyMat];

  // the meshes: each kind near, the far boxes, the far locomotives, the drivers
  const kinds = { loco: locoGeometry(), tender: tenderGeometry(), coach: coachGeometry({ length: stock.coach.length_m }),
    baggage: coachGeometry({ length: stock.baggage.length_m, baggage: true }), box: boxGeometry(), flat: flatGeometry(),
    flat_lumber: flatGeometry('lumber'), flat_cordwood: flatGeometry('cordwood') };
  const counts = {};
  for (const c of doc.standing) counts[c.kind] = (counts[c.kind] ?? 0) + 1;
  const MOVING_MAX = 40;
  const consistMax = {};
  for (const x of [...doc.trips, ...(doc.locals ?? [])]) for (const k of x.consist) consistMax[k] = Math.max(consistMax[k] ?? 0, x.consist.filter(y => y === k).length);
  const meshes = {};
  const instanced = (geometry, capacity, name, shadow = true) => {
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
    const cap = (counts[k] ?? 0) + MOVING_MAX * (consistMax[k] ?? 0);
    meshes[k] = instanced(g, cap, `trains:${k}`);
    farCap += MOVING_MAX * (consistMax[k] ?? 0);
  }
  const farBox = instanced(farBoxGeometry(), farCap, 'trains:far', false);
  const locoFar = instanced(locoFarGeometry(), MOVING_MAX, 'trains:loco-far', false);
  const drivers = instanced(driverGeometry(), MOVING_MAX * 4, 'trains:drivers');
  meshes.loco.castShadow = drivers.castShadow = true;

  // the lettering: one instanced quad per car side, its cell picked per instance
  const atlas = dom ? letteringAtlas(roadsList, dom) : null;
  let letters = null, letterCell = null;
  if (atlas) {
    const plane = new THREE.PlaneGeometry(1, 1);
    plane.setAttribute('_confidence', new THREE.BufferAttribute(new Float32Array(plane.getAttribute('position').count).fill(1), 1));
    const cap = 2 * (doc.standing.length + MOVING_MAX * 8);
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

  // the smoke: billboards from each locomotive's stack near the eye
  const PUFFS = 14, smokeCap = 16 * PUFFS;
  const puffTex = (() => {
    if (!dom) return null;
    const cv = dom.createElement('canvas'); cv.width = cv.height = 64;
    const c = cv.getContext('2d'), g = c.createRadialGradient(32, 32, 2, 32, 32, 31);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const smokeGeom = new THREE.PlaneGeometry(1, 1);
  const puffAlpha = new THREE.InstancedBufferAttribute(new Float32Array(smokeCap), 1);
  puffAlpha.setUsage(THREE.DynamicDrawUsage);
  smokeGeom.setAttribute('aAlpha', puffAlpha);
  const smokeMat = new THREE.MeshBasicMaterial({ name: '1871_trains_smoke', map: puffTex, transparent: true, depthWrite: false, color: C('#a7a198') });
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
    return { ...x, way: w, cons, table, t0, span, state: 'idle', head: null, speed: 0, roll: 0, smokeAt: 0, station: doc.routes[x.road]?.[x.dir] };
  }).filter(Boolean);

  // the switching engines: each works its beat back and forth all day, never coming or going
  for (const l of doc.locals ?? []) {
    const w = wayOf(l);
    w.key = `local:${l.id}`; w.road = l.road; w.dir = 'out'; w.shed = `local:${l.id}`; w.stop = 0; w.cityEnd = w.length;
    const cons = consistOf(l.consist, stock);
    const table = runTable(l.a_s, l.b_s, () => l.speed_m_s, { accel: sp.accel_m_s2, brake: sp.brake_m_s2, fromRest: true, toRest: true });
    const period = 2 * (table.T + l.dwell_s);
    trips.push({ id: l.id, road: l.road, dir: 'out', kind: 'local', local: l, way: w, cons, table, period, t0: 0, span: [-DAY, DAY],
      state: 'shown', head: l.a_s, speed: 0, roll: 0, smokeAt: 0 });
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
    if (d - r > VANISH_M) return true;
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
    if (x.local) {
      // the fire: a switching engine whose depot has closed stands where it is
      const head = depotClosed(x.road) && x.head !== null ? x.head : localHead(x, clock);
      const moved = x.head === null ? 0 : Math.abs(head - x.head);
      x.speed = dt > 0 ? moved / dt : 0; x.roll += moved; x.head = head; x.state = 'shown';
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
      if (!clear(x.way.shed, lo, hi, x)) { if (init) x.state = 'done'; return; }
      x.state = 'shown'; x.head = head; x.roll = 0;
      return;
    }
    // shown
    let head = headAt(x, rel);
    if (x.dir === 'in') {
      // stop behind a train still standing on the platform
      for (const o of trips) {
        if (o === x || o.state !== 'shown' || o.way.shed !== x.way.shed || o.head === null) continue;
        const [, ohi] = spanOf(o, o.head);
        const [olo] = spanOf(o, o.head);
        if (olo < x.head && head < ohi + 14) head = Math.max(head, ohi + 14);
      }
      if (rel >= standS && unseen(x.way, ...spanOf(x, head))) { x.state = 'done'; x.head = null; return; }
    } else if (rel >= x.span[1] && (!x.way.portal || unseen(x.way, ...spanOf(x, head)))) { x.state = 'done'; x.head = null; return; }
    const moved = x.head === null ? 0 : Math.abs(head - x.head);
    x.speed = dt > 0 ? moved / dt : 0;
    x.roll += moved;
    x.head = head;
  }
  function headAt(x, rel) {
    if (x.local) return localHead(x, x.t0 + rel);
    if (x.dir === 'out') return rel < 0 ? x.way.stop + x.cons.length : x.table.sAt(rel);
    return rel < 0 ? x.table.sAt(rel + x.table.T) : x.way.stop;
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
  function put(mesh, m, color) {
    const i = cursor[mesh.name] ?? 0;
    if (i >= mesh.instanceMatrix.count) return -1;
    mesh.setMatrixAt(i, m);
    if (color) mesh.setColorAt(i, color);
    cursor[mesh.name] = i + 1;
    return i;
  }
  const lettM = new THREE.Matrix4(), lettL = new THREE.Matrix4(), rotR = new THREE.Matrix4().makeRotationY(Math.PI / 2), rotL = new THREE.Matrix4().makeRotationY(-Math.PI / 2);
  function letter(kind, roadId, m) {
    const spec = LETTERING[kind];
    if (!spec || !letters) return;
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
  function drawCar(kind, roadId, m, e, n, color, tier, roll = 0, loco = false) {
    const d = Math.hypot(e - cam.x, n + cam.z);
    if (d < NEAR_M[tier]) {
      put(meshes[kind], m, color);
      if (d < LETTER_M[tier]) letter(kind === 'loco' ? null : kind === 'tender' ? 'tender' : kind, roadId, m);
      if (loco && d < WHEEL_M[tier]) {
        for (const z of DRIVERS_Z) for (const s of [-1, 1]) {
          dR.makeRotationX(roll / DRIVER_R + (s > 0 ? 0 : Math.PI / 2));
          dL.makeTranslation(s * (GAUGE_HALF + 0.03), DRIVER_R, z).multiply(dR);
          dM.multiplyMatrices(m, dL);
          put(drivers, dM, null);
        }
      }
    } else if (loco) {
      put(locoFar, m, color);
    } else {
      const st = stock[kind];
      farS.makeScale(st.width_m, st.height_m - 0.55, st.length_m - 0.4).setPosition(0, 0.55, 0);
      farM.multiplyMatrices(m, farS);
      put(farBox, farM, color);
    }
  }
  const smokeM = new THREE.Matrix4(), smokeQ = new THREE.Quaternion(), smokeP = new THREE.Vector3(), smokeSc = new THREE.Vector3();
  const wind = { e: 1.1, n: 0.6 };   // a light south-west wind, as on the day (the fire ran before it)
  function puffs(x, tier, camera) {
    // the stack is 3.6 m ahead of the locomotive's middle on its way, 4.4 m up
    const L0 = stock.loco.length_m / 2;
    const life = x.speed > 0.5 ? 5 : 8, every = x.speed > 0.5 ? 0.35 : 0.9;
    const now = clock;
    for (let k = 0; k < PUFFS; k++) {
      const born = Math.floor(now / every - k) * every, age = now - born;
      if (age > life || age < 0) continue;
      const rel = daySpan(x.t0, born);
      const hd = x.state === 'shown' ? (rel < x.span[0] ? null : headAt(x, rel)) : null;
      if (hd === null) continue;
      const sgn = x.dir === 'out' ? 1 : -1;
      const p = x.way.at(hd - sgn * (L0 - 3.6), tmpA);
      const f = age / life;
      const i = cursor[smoke.name] ?? 0;
      if (i >= smoke.instanceMatrix.count) return;
      const rise = 1.8 * Math.sqrt(age) + 0.6 * age;
      smokeP.set(p.e + wind.e * age, p.y + 4.5 + rise, -(p.n + wind.n * age));
      const size = 0.7 + 3.2 * f;
      smokeSc.set(size, size, size);
      smokeQ.copy(camera.quaternion);
      smokeM.compose(smokeP, smokeQ, smokeSc);
      smoke.setMatrixAt(i, smokeM);
      puffAlpha.setX(i, 0.62 * (1 - f) * Math.min(1, age / 0.4));
      cursor[smoke.name] = i + 1;
    }
  }

  const carTmp = {};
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
  function update(dt, camera, { paused = false } = {}) {
    if (!Number.isFinite(dt) || dt < 0) dt = 0;
    hide = hidden();
    group.visible = !hide;
    if (!camera) return;
    // the clock: the scene's hour, then our own seconds; a jump of the scene's clock re-places everything
    const h = hour();
    if (Number.isFinite(h)) {
      if (clock === null || lastHour === null || Math.abs(daySpan(lastHour * 3600, h * 3600)) > 90) { clock = h * 3600; init = true; for (const x of trips) { x.state = 'idle'; x.head = null; } }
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
    for (const c of standing) drawCar(c.kind, c.road, c.m, c.e, c.n, c.color, tier);
    // moving trains
    movingCars.length = 0;
    for (const x of trips) {
      if (x.state !== 'shown' || x.head === null) continue;
      const sgn = x.dir === 'out' ? 1 : -1;
      for (const car of x.cons.cars) {
        const front = x.head - sgn * car.u, rear = front - sgn * car.length;
        const inset = car.length * 0.22;
        carPose(x.way, front - sgn * inset, rear + sgn * inset, carTmp);
        tmpQ.setFromAxisAngle(UP, carTmp.yaw);
        tmpP.set(carTmp.e, carTmp.y, -carTmp.n);
        tmpM.compose(tmpP, tmpQ, tmpS);
        const part = car.kind === 'loco' || car.kind === 'tender' ? 'loco' : (car.kind === 'coach' || car.kind === 'baggage') ? 'coach' : 'freight';
        const color = liveryOf(x.road, part);
        drawCar(car.kind, x.road, tmpM, carTmp.e, carTmp.n, color, tier, x.roll, car.kind === 'loco');
        movingCars.push({ e: carTmp.e, n: carTmp.n, y: carTmp.y, yaw: carTmp.yaw, length: car.length });
      }
      if (Math.hypot(x.way.at(x.head, tmpB).e - cam.x, tmpB.n + cam.z) < SMOKE_M[tier]) puffs(x, tier, camera);
    }
    for (const m of [...Object.values(meshes), farBox, locoFar, drivers, smoke, letters].filter(Boolean)) {
      m.count = cursor[m.name] ?? 0;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.castShadow = m !== smoke && m !== letters && m !== farBox && m !== locoFar && tier === 'full';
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

  return {
    group, doc, update, bodiesNear,
    snapshot() {
      const shown = trips.filter(x => x.state === 'shown');
      return {
        clock: clock === null ? null : Math.round(clock), roads: Object.keys(doc.routes).length, trips: trips.length,
        standing: standing.length, shown: shown.map(x => ({ id: x.id, road: x.road, dir: x.dir, kind: x.kind, cars: x.cons.cars.length,
          head: Math.round(x.head), speed: +x.speed.toFixed(2), at: (() => { const p = x.way.at(x.head, {}); return [Math.round(p.e), Math.round(p.n)]; })() })),
        drawn: Object.fromEntries([...Object.values(meshes), farBox, locoFar, drivers, smoke, letters].filter(Boolean).map(m => [m.name, m.count])),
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
            name: `${roadName(road)} ${engine ? (x.local ? 'switching engine' : 'freight engine') : 'train'}`,
            e: p.e, n: p.n, y: p.y, height: stock[car.kind]?.height_m ?? 4.3,
            yaw: p.yaw, length: car.length, width: stock[car.kind]?.width_m ?? 3, speed: x.speed ?? 0 });
        }
      }
      return out;
    },
    /**
     * T-3978: where a visitor riding car `id` stands this frame: on a coach's platform at the end
     * nearer where they got on, or in an engine's cab. { e, n, y (their feet), heading, speed,
     * halfWidth, end } (end: an outgoing train has run out to the city's drawn end of its track),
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
      const out = { e: p.e + fe * z + re * xOff, n: p.n + fn * z + rn * xOff, y: p.y + floor, heading, speed: x.speed ?? 0,
        halfWidth: (stock[car.kind]?.width_m ?? 3) / 2, seated: false, end: false };
      // an outgoing train past the city's drawn track (it runs on out of sight past the terrain's edge)
      if (!x.local && x.dir === 'out' && x.head > x.way.length - 25) out.end = true;
      return out;
    },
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
      clock = ((s % DAY) + DAY) % DAY;
      // the scene's hour as it is now, so the next update takes this as the clock and not as a jump of the hour
      const h = hour(); lastHour = Number.isFinite(h) ? h : null;
      init = true; for (const x of trips) { x.state = 'idle'; x.head = null; }
    },
    dispose() {
      for (const g of Object.values(kinds)) g.dispose();
      for (const m of [farBox, locoFar, drivers, smoke, letters].filter(Boolean)) m.geometry.dispose();
      countryMesh?.geometry.dispose();
      for (const m of shared) { m.map?.dispose?.(); m.dispose(); }
      group.removeFromParent();
    },
  };
}
