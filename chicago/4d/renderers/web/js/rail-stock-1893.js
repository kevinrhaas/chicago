// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * rail-stock-1893.js — the cars the 1893 city districts add to the 1871 trains' stock (T-4935).
 *
 * The electric motor car and the trailer of the Chicago City Railway's 63rd Street line, and the
 * slatted stock car that brought cattle to the yards. Each is drawn in the frame and with the
 * finishes of train-stock-1871.js, so trains-1871.js runs them with the same turning wheels.
 *
 * The motor car follows the photograph of No. 367 on this line in the Street Railway Review of
 * 15 October 1893, p. 671: a closed car with tall windows and open platforms, a dark panel with its
 * number on it, a light sill lettered with the company's name, on one four-wheel truck. Its body is
 * the 1871 horse car's builder at the longer measure, with the truck frame, lamp and trolley pole added; the trailer
 * is that car as it is. Lengths and colours are reconstructions (L-1893-district-transport-4935).
 */
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BufferAttribute } from 'three';
import { builder, truck, drawhead, underframe, midTrucks, PALETTE as P, ROUND } from './train-stock-1871.js';
import { carGeometry } from './horse-railway-1871.js';

export const WIRE_Y = 5.5;
const base = { width_m: 2.2, floor_m: .86, eaves_m: 3, roof_m: 3.42, wheel_d_m: .76, horses: 0, horse_ahead_m: 0, horse_half_spacing_m: 0 };
export const MOTOR = Object.freeze({ ...base, body_m: 6.1, platform_m: 1.15, wheelbase_m: 2.1, windows: 8 });
export const TRAILER = Object.freeze({ ...base, width_m: 2.13, body_m: 4.88, platform_m: 1, wheelbase_m: 1.9, windows: 7 });
const PAINT = Object.freeze({ motor: { body: '#d6c79f', panel: '#4b1f19', trim: '#2b1a14', letter: '#d9b866' }, trailer: { body: '#cdbb8a', panel: '#5c2a1e', trim: '#2b1a14', letter: '#d9b866' } });

/** The horse car's shape with the finishes the trains' material reads, and its axles told. */
function asStock(g, extra, car) {
  const n = g.getAttribute('position').count, fin = new Float32Array(n * 2).fill(0);
  for (let i = 0; i < n; i++) { fin[i * 2] = .55; fin[i * 2 + 1] = .04; }
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', '_confidence'].includes(k)) g.deleteAttribute(k);
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  g.setAttribute('aLivery', new BufferAttribute(new Float32Array(n), 1)); g.setAttribute('aFinish', new BufferAttribute(fin, 2));
  const out = extra ? mergeGeometries([g, extra], false) : g;
  if (extra) { g.dispose(); extra.dispose(); }
  out.computeBoundingSphere();
  out.userData.axles = [-car.wheelbase_m / 2, car.wheelbase_m / 2]; out.userData.axleR = [car.wheel_d_m / 2, car.wheel_d_m / 2];
  return out;
}

/** One four-wheel truck under a street car: side frames, journal boxes, the springs the sills ride on. */
function oneTruck(B, car, motors) {
  const r = car.wheel_d_m / 2, w = car.wheelbase_m / 2;
  for (const s of [-1, 1]) {
    const x = s * .86, a = Math.min(x - .035, x + .035), b = Math.max(x - .035, x + .035);
    B.box(a, r + .1, -w - .55, b, r + .2, w + .55, P.iron); B.box(a, r - .2, -w + .3, b, r - .13, w - .3, P.iron);
    for (const z of [-w, w]) {
      B.box(a - .02, r - .13, z - .12, b + .02, r + .14, z + .12, P.iron);
      for (const o of [-.38, .38]) B.cyl('y', x, z + o, r + .2, .78, .06, .06, P.iron, 8);
      B.bar([x, r - .16, z * .72], [x, r + .12, z * .42], .03, 0, P.iron, 4);
    }
  }
  if (motors) for (const z of [-w, w]) { B.box(-.42, .16, z - Math.sign(z) * .12, .42, .62, z - Math.sign(z) * .72, P.dark); }
}

export function motorGeometry(round = 0) {
  const near = round === ROUND.near, B = builder(near), L = MOTOR.body_m / 2 + MOTOR.platform_m;
  oneTruck(B, MOTOR, true);
  B.box(-1.165, .73, -MOTOR.body_m / 2, 1.165, 1.0, MOTOR.body_m / 2, P.white);                  // the light sill
  for (const s of [-1, 1]) {
    B.cyl('z', 0, 1.62, s * L, s * (L + .2), .15, .17, P.iron, 14); B.cyl('z', 0, 1.62, s * (L + .2), s * (L + .215), .14, .14, P.lamp, 14);
    B.box(-.9, .3, s * L - .03, .9, .5, s * L + .03, P.wood);                                     // the board that clears the rail
    drawhead(B, s, s * (L + .1), .56, false);
  }
  // the trolley: a sprung stand on the roof, its pole trailing up to the wire
  B.box(-.28, 3.42, -.7, .28, 3.5, .7, P.wood); B.box(-.1, 3.5, -.2, .1, 3.72, .2, P.iron);
  for (const s of [-1, 1]) B.bar([s * .07, 3.66, .55], [s * .07, 3.72, -.1], .035, 0, P.steel, 6);
  B.bar([0, 3.72, 0], [0, WIRE_Y - .06, -3.5], .045, 0, P.iron, 6); B.cyl('x', WIRE_Y - .06, -3.5, -.02, .02, .07, .07, P.brassDull, 10);
  B.bar([0, WIRE_Y - .2, -3.3], [.12, 1.9, -L - .02], .012, 0, P.cord, 3);                         // the conductor's rope
  return asStock(carGeometry(MOTOR, PAINT.motor, 1.435, { wheels: false }), B.done(), MOTOR);
}
export function trailerGeometry(round = 0) {
  const B = builder(round === ROUND.near), L = TRAILER.body_m / 2 + TRAILER.platform_m;
  oneTruck(B, TRAILER, false);
  B.box(-1.13, .73, -TRAILER.body_m / 2, 1.13, 1.0, TRAILER.body_m / 2, P.white);
  for (const s of [-1, 1]) drawhead(B, s, s * (L + .1), .56, false);
  return asStock(carGeometry(TRAILER, PAINT.trailer, 1.435, { wheels: false }), B.done(), TRAILER);
}

const shade = (hex) => { const n = parseInt(hex.slice(1), 16), f = (v) => { const c = v / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }; return { r: f(n >> 16), g: f((n >> 8) & 255), b: f(n & 255) }; };
function streetMid(car, paint, trolley) {
  const B = builder(), f = (hex) => ({ c: shade(hex), r: .55, m: .04, l: 0 }), hb = car.body_m / 2, L = hb + car.platform_m, hw = car.width_m / 2;
  B.box(-hw, .8, -hb, hw, 1.72, hb, f(paint.panel)); B.box(-hw, 1.72, -hb, hw, car.eaves_m, hb, f(paint.body));
  const step = (car.body_m - .3) / car.windows;
  for (let i = 0; i < car.windows; i++) { const z = -hb + .15 + step * (i + .5); B.skinMid(hw + .01, 1.78, z - step * .4, 2.55, z + step * .4, P.glass); }
  for (const s of [-1, 1]) { B.box(-hw + .1, .72, Math.min(s * hb, s * L), hw - .1, .82, Math.max(s * hb, s * L), P.deck); B.box(-hw + .1, .8, s * L - .03, hw - .1, 1.7, s * L + .03, f(paint.panel)); }
  B.box(-hw - .05, car.eaves_m, -L, hw + .05, car.eaves_m + .1, L, P.roof); B.box(-.7, car.eaves_m + .1, -hb + .2, .7, car.roof_m, hb - .2, P.roof);
  for (const s of [-1, 1]) for (const z of [-car.wheelbase_m / 2, car.wheelbase_m / 2]) B.cyl('x', car.wheel_d_m / 2, z, s * .7, s * .8, car.wheel_d_m / 2, car.wheel_d_m / 2, P.iron, 8);
  if (trolley) { B.box(-.95, .74, -hb, .95, .8, hb, P.dark); B.bar([0, 3.6, 0], [0, WIRE_Y - .06, -3.5], .05, 0, P.iron, 3); }
  return B.done();
}

/** A stock car: a box car's frame and roof, its sides open slats so the cattle had air. */
export function stockCarGeometry(round = 0) {
  const near = round === ROUND.near, B = builder(near), rows = [1.28, 1.55, 1.82, 2.09, 2.36, 2.66, 3.0];
  B.box(-1.35, 1.0, -4.65, 1.35, 1.2, 4.65, P.dark); underframe(B, 4.6, 1);
  B.box(-1.3, 1.2, -4.58, 1.3, 1.23, 4.58, P.deck);
  for (const s of [-1, 1]) {
    for (const y of rows) B.box(s * 1.3 - .02, y, -4.58, s * 1.3 + .02, y + .17, 4.58, P.livery);
    for (const z of [-4.5, -3.45, -2.4, -1.35, -.7, .7, 1.35, 2.4, 3.45, 4.5]) B.box(s * 1.345 - .03, 1.2, z - .06, s * 1.345 + .03, 3.36, z + .06, P.liveryShade);
    for (const z of [1, -1]) { B.bar([s * 1.36, 1.3, z * 1.4], [s * 1.36, 3.25, z * 2.35], .03, .09, P.liveryShade); B.bar([s * 1.36, 3.25, z * 2.45], [s * 1.36, 1.3, z * 3.4], .03, .09, P.liveryShade); }
    B.box(s * 1.4 - .02, 1.24, -.74, s * 1.4 + .02, 1.4, .74, P.liveryShade); B.box(s * 1.4 - .02, 3.1, -.78, s * 1.4 + .02, 3.2, .78, P.iron);
    for (const y of rows.slice(1, 6)) B.box(s * 1.39 - .015, y, -.7, s * 1.39 + .015, y + .15, .7, P.liveryShade);
    for (const y of rows) B.box(-1.3, y, s * 4.58 - .02, 1.3, y + .17, s * 4.58 + .02, P.livery);
    for (const x of [-1.3, 0, 1.3]) B.box(x - .05, 1.2, s * 4.62 - .03, x + .05, 3.36, s * 4.62 + .03, P.liveryShade);
    for (let y = 1.5; y < 3.3; y += .38) B.bar([.9, y, s * 4.68], [1.25, y, s * 4.68], .025, 0, P.iron, 4);
    drawhead(B, s, s * 4.8, .98, s < 0);
  }
  for (const s of [-1, 1]) B.quad([0, 3.62, -4.75], [s * 1.48, 3.36, -4.75], [s * 1.48, 3.36, 4.75], [0, 3.62, 4.75], P.roof);
  for (const z of [-4.6, 4.6]) B.quad([-1.35, 3.36, z], [1.35, 3.36, z], [.2, 3.6, z], [-.2, 3.6, z], P.livery);
  B.box(-.28, 3.64, -4.75, .28, 3.68, 4.75, P.deck);
  B.cyl('y', 0, 4.6, 3.0, 3.95, .02, .02, P.iron, 4); B.cyl('y', 0, 4.6, 3.95, 3.98, .2, .2, P.iron, near ? 24 : 12);
  truck(B, 3.2, .75); truck(B, -3.2, .75);
  return B.done();
}
export function stockCarMid() {
  const B = builder();
  B.box(-1.35, 1.0, -4.65, 1.35, 1.2, 4.65, P.dark);
  for (const s of [-1, 1]) for (const y of [1.3, 1.85, 2.4, 2.95]) B.box(s * 1.3 - .02, y, -4.58, s * 1.3 + .02, y + .32, 4.58, P.livery);
  for (const s of [-1, 1]) { B.box(-1.3, 1.25, s * 4.58 - .02, 1.3, 3.3, s * 4.58 + .02, P.livery); for (const z of [-4.5, -2.4, -.7, .7, 2.4, 4.5]) B.skinMid(1.35, 1.2, z - .06, 3.36, z + .06, P.liveryShade); }
  B.box(-1.48, 3.36, -4.75, 1.48, 3.5, 4.75, P.roof); B.box(-.28, 3.5, -4.75, .28, 3.64, 4.75, P.deck);
  midTrucks(B, 3.2, .75);
  return B.done();
}

/** For trains-1871.js `extraKinds`: lettering is [atlas column, width, height, y, x, z]. */
export const KINDS_1893 = Object.freeze({
  motor: { near: motorGeometry, mid: () => streetMid(MOTOR, PAINT.motor, true), letters: [[0, 4.6, .24, .865, 1.172, 0], [1, .8, .26, 1.36, 1.14, 0]] },
  trailer: { near: trailerGeometry, mid: () => streetMid(TRAILER, PAINT.trailer, false), letters: [[0, 3.9, .22, .865, 1.137, 0]] },
  stockcar: { near: stockCarGeometry, mid: stockCarMid },
});
/** Lengths over the couplers, and the bodies' breadth and height, for the trains' `stock`. */
export const STOCK_1893 = Object.freeze({
  motor: { length_m: 8.75, width_m: 2.2, height_m: 3.42 }, trailer: { length_m: 7.2, width_m: 2.13, height_m: 3.35 }, stockcar: { length_m: 9.6, width_m: 2.7, height_m: 3.7 },
  loco: { length_m: 9.9, width_m: 2.7, height_m: 4.6 }, tender: { length_m: 6.8, width_m: 2.7, height_m: 2.9 }, coach: { length_m: 16.4, width_m: 3.0, height_m: 4.3 },
  baggage: { length_m: 14, width_m: 3.0, height_m: 4.2 }, box: { length_m: 9.6, width_m: 2.8, height_m: 3.6 },
});
