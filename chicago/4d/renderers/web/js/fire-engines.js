// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * fire-engines.js — T-3830: the fire department of 1871 at work in the Great Fire.
 *
 * The owner, 2026-11-28: "during the fire would there have been fire wagons pulled by horses and
 * would people be putting the fire out with hoses? I would think there were at least some
 * firemen? ... do your research", and "like the firemen could be on a loop / So you could stand
 * and see them pass". Andreas (History of Chicago, vol. 2, 1885) gives the department on the night
 * as "seventeen steam engines, fifty-four hose carts, four hook and ladder trucks" (p. 702), and
 * the first of them at work: William Musham's "Little Giant" No. 6, "in position at the corner of
 * DeKoven and Jefferson streets", its men laying "a line through Patrick O'Leary's lot" and then a
 * second, the stream so strong "one man could not hold the pipe" (p. 711). After the Water Works
 * burned "the firemen could do little good with their engines, except on the banks of the river"
 * (p. 710).
 *
 * What is drawn here, every piece of it built in code (no picture of a named Chicago engine of
 * 1871 is on file; L-1871-firemen-3830 records what bounds it):
 *
 *   STEAMER        a horse-drawn steam fire engine of the 1860s (the Amoskeag and Silsby makes
 *                  the city bought): an upright boiler behind with its stack and brass bands, the
 *                  pumps and their brass air chamber before it, a bent frame running forward to the
 *                  driver's box, a firebox door glowing at the stoker's step, two lamps, red-painted
 *                  spoked wheels. Its stack smokes and throws sparks; working, more.
 *   HOSE CARRIAGE  the company's hose on a reel between two spoked flanges, on a four-wheeled
 *                  carriage with the driver's seat before it (the department's hose carts were
 *                  mostly two-wheeled: the town's teams are four-wheeled and two-horsed, so the
 *                  carriage is the four-wheeled kind, a liberty).
 *   HOSE           leather hose laid on the ground from the engine's discharge to the pipe, laid
 *                  out as the pipeman runs with it, and the suction hose from the engine to the
 *                  plug (a hydrant) or down to the river.
 *   STREAM         the water from the pipe in an arc to where it is aimed, and its spray.
 *
 * Both bodies are put on a town team the stage has taken (town-transport.js, the farm-box wagon of
 * every 1871 row): its own bed, box, bolsters and wheels are put out of sight, its pole, hitch and
 * horses kept, and the engine is built on its frame (`vehicle_body`, the axles' and wheels' own
 * nodes), so it rolls, steers and stands as the team does. Its teamster on foot is put indoors
 * while it is dressed (the stage's crew drive and ride it); undressed, the wagon is the town's again.
 *
 * Frame: vehicle-local metres, x to the left, y up from the road, z ahead (the farm-box wagon's:
 * rear axle at z -1.175, y 0.685; front at z +1.175, y 0.535; track 1.21 m).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lightMaterial } from './figure-light.js';

/** The bodies, and the seats and fittings the stage reads (vehicle-local metres). */
export const ENGINE_BODIES = Object.freeze({
  steamer: Object.freeze({
    words: 'A horse-drawn steam fire engine: an upright boiler and stack behind, pumps and a brass air chamber before it, the driver on his box.',
    seats: Object.freeze({ driver: Object.freeze([0, 1.49, 1.16]), stoker: Object.freeze([0, 0.53, -1.66]) }),
    /** Where a line of hose is made fast (each side): the discharge gates by the pumps. */
    outlet: Object.freeze({ l: Object.freeze([0.46, 0.86, -0.2]), r: Object.freeze([-0.46, 0.86, -0.2]) }),
    /** Where the suction hose goes on (each side): the pumps' inlet. */
    inlet: Object.freeze({ l: Object.freeze([0.44, 0.7, -0.52]), r: Object.freeze([-0.44, 0.7, -0.52]) }),
    stack: Object.freeze([0, 3.12, -1.0]),
  }),
  hose_carriage: Object.freeze({
    words: 'A hose carriage: the company\'s leather hose on a reel between two spoked flanges, the driver\'s seat before it.',
    seats: Object.freeze({ driver: Object.freeze([0, 1.6, 1.05]), step_l: Object.freeze([0.34, 0.5, -1.62]), step_r: Object.freeze([-0.34, 0.5, -1.62]) }),
    outlet: Object.freeze({ l: Object.freeze([0.3, 0.6, -1.3]), r: Object.freeze([-0.3, 0.6, -1.3]) }),
    inlet: null,
    stack: null,
  }),
});
export const ENGINE_KINDS = Object.freeze(Object.keys(ENGINE_BODIES));

/** The farm-box wagon's own meshes the engine is built in place of (farm-box-near/far.glb). */
export const WAGON_PARTS = Object.freeze(['CartBody_CartBase_0', 'CartBody_CartDetails_0', 'CartSteer_CartBase_0', 'CartSteer_CartDetails_0',
  'wheel_fr_CartDetails_0', 'wheel_fl_CartDetails_0', 'wheel_rl_CartDetails_0', 'wheel_rr_CartDetails_0', 'central_reconstructed_reach']);
const WHEELS = Object.freeze({ vehicle_wheel_rear_left: 0.685, vehicle_wheel_rear_right: 0.685, vehicle_wheel_front_left: 0.535, vehicle_wheel_front_right: 0.535 });

/** Smoke from a steamer's stack: puffs a second, idle and working, and how long each lives (s). */
export const SMOKE = Object.freeze({ idle: 1.2, working: 4.5, life: 5.5, rise: 1.6, grow: 2.2 });
/** The hose: its radius (m), and how far above the ground its middle lies. */
export const HOSE_R = 0.034;
/** A stream: how many rings along it, and its width at the pipe and where it breaks into spray (m). */
export const STREAM = Object.freeze({ rings: 22, r0: 0.03, r1: 0.22, spray: 36 });

const RGB = { red: 0x7e170f, brass: 0xb48c38, nickel: 0xaeb0aa, iron: 0x1b1a19, wood: 0x3a2617, leather: 0x1e130c, hose: 0x2e1a0f, canvas: 0x6d5236 };
let kit = null;
function mats() {
  if (kit) return kit;
  // T-4030: the engine and its carriage catch the fire's light like the crowd (figure-light.js).
  const std = (c, r, m) => lightMaterial(new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }));
  kit = {
    red: std(RGB.red, 0.42, 0.12), brass: std(RGB.brass, 0.34, 0.6), nickel: std(RGB.nickel, 0.32, 0.55), iron: std(RGB.iron, 0.62, 0.45),
    wood: std(RGB.wood, 0.85, 0), leather: std(RGB.leather, 0.6, 0), hose: std(RGB.hose, 0.7, 0.05),
    glow: new THREE.MeshBasicMaterial({ color: 0xff7a26 }), lamp: new THREE.MeshBasicMaterial({ color: 0xffd89a }),
  };
  for (const [k, m] of Object.entries(kit)) m.name = `fire_engine_${k}_t3830`;
  return kit;
}

const DEG = Math.PI / 180;
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpS = new THREE.Vector3(), tmpP = new THREE.Vector3();

/** A part list: geometries by material, each placed (position, rotation XYZ in radians, scale). */
function parts() {
  const by = {};
  const add = (mat, geo, [x, y, z] = [0, 0, 0], [rx, ry, rz] = [0, 0, 0], [sx, sy, sz] = [1, 1, 1]) => {
    const g = geo.index ? geo.clone() : geo.clone();
    tmpM.compose(tmpP.set(x, y, z), tmpQ.setFromEuler(tmpE.set(rx, ry, rz)), tmpS.set(sx, sy, sz));
    g.applyMatrix4(tmpM);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    (by[mat] ??= []).push(g.index ? g : g);
    return g;
  };
  const build = (name) => {
    const group = new THREE.Group(); group.name = name;
    const m = mats();
    for (const [k, list] of Object.entries(by)) {
      const geo = mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)), false);
      for (const g of list) g.dispose();
      const mesh = new THREE.Mesh(geo, m[k]);
      mesh.name = `${name}:${k}`; mesh.castShadow = k !== 'glow' && k !== 'lamp'; mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  };
  return { add, build };
}

const cyl = (rt, rb, h, seg = 16) => new THREE.CylinderGeometry(rt, rb, h, seg);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const tube = (pts, r, seg = 24, rad = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z))), seg, r, rad, false);

/** A plate `t` thick and `w` wide, bent along `line` ([y, z], ...): a spring's leaf, a dash. Lit as the curve, its edges hard. */
function bent(line, t, w) {
  const n = line.length, off = line.map(([y, z], i) => {
    const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(n - 1, i + 1)]], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [y + t * (b[1] - a[1]) / L, z - t * (b[0] - a[0]) / L];
  });
  const sheet = (rows) => {
    const g = new THREE.BufferGeometry(), idx = [];
    g.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(2), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(rows.length * 4), 2));
    for (let a = 0; a < 2 * rows.length - 2; a += 2) idx.push(a, a + 2, a + 3, a, a + 3, a + 1);
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  };
  const x = w / 2, at = (l, X) => l.map(([y, z]) => [X, y, z]), zip = (p, q) => p.map((v, i) => [v, q[i]]);
  return mergeGeometries([sheet(zip(at(line, x), at(line, -x))), sheet(zip(at(off, -x), at(off, x))), sheet(zip(at(off, x), at(line, x))), sheet(zip(at(line, -x), at(off, -x))),
    sheet(zip([[x, ...line[0]], [x, ...off[0]]], [[-x, ...line[0]], [-x, ...off[0]]]).reverse()), sheet(zip([[x, ...line[n - 1]], [x, ...off[n - 1]]], [[-x, ...line[n - 1]], [-x, ...off[n - 1]]]))]);
}
/** An elliptic spring `len` long about (y, z): two leaves bowed apart, the pair the period hung its carriages on (Light: a bar). */
function spring(P, x, y, z, len, w, lod) {
  if (lod) { P.add('iron', box(w, 0.05, len), [x, y, z]); return; }
  const bow = (s) => Array.from({ length: 9 }, (_, i) => { const u = -1 + i / 4; return [s * (0.012 + 0.05 * (1 - u * u)), u * len / 2]; });
  P.add('iron', bent(bow(1), 0.014, w), [x, y, z]);
  P.add('iron', bent(bow(-1).reverse(), 0.014, w), [x, y, z]);
  P.add('iron', box(w + 0.02, 0.05, 0.07), [x, y + 0.06, z]);                       // the clips that hold it to the frame
  for (const e of [1, -1]) P.add('iron', cyl(0.02, 0.02, w + 0.02, 10), [x, y, z + e * len / 2], [0, 0, Math.PI / 2]);
}
/** The leather dash before the driver's feet, rolled over at its head (Light: a flat board). */
function dashOf(P, y, z, tilt, w, h, lod) {
  if (lod) { P.add('leather', box(w, h, 0.02), [0, y, z], [tilt, 0, 0]); return; }
  P.add('leather', bent([[-0.5, -0.006], [-0.42, 0.002], [-0.25, 0.012], [0, 0.02], [0.25, 0.012], [0.42, 0.02], [0.5, 0.055]].map(([v, d]) => [v * h, d]), 0.018, w), [0, y, z], [tilt, 0, 0]);
}
/** The driver's cushion, its edges rolled (Light: a slab). */
function cushion(P, y, z, w, d, lod) {
  if (lod) { P.add('leather', box(w, 0.06, d), [0, y, z]); return; }
  P.add('leather', bent([[-0.03, -d / 2], [0.02, -d / 2 + 0.008], [0.036, -d / 2 + 0.03], [0.043, -d / 4], [0.046, 0], [0.043, d / 4], [0.036, d / 2 - 0.03], [0.02, d / 2 - 0.008], [-0.03, d / 2]].reverse(), -0.02, w), [0, y, z]);
  P.add('leather', box(w - 0.02, 0.06, d - 0.05), [0, y, z]);
}
/** A carriage lamp: its brass body, its glass, its peaked top (Light: ten sides and a square pane). */
function lamp(P, x, y, z, r, lod) {
  const q = lod ? 10 : 18;
  P.add('brass', cyl(r, r + 0.01, 0.16 * r / 0.06, q), [x, y, z]);
  P.add('lamp', lod ? box(r * 4 / 3, r * 4 / 3, 0.02) : cyl(r * 0.72, r * 0.72, 0.02, 16), [x, y + 0.01, z + 0.06], lod ? [0, 0, 0] : [Math.PI / 2, 0, 0]);
  if (!lod) P.add('brass', new THREE.TorusGeometry(r * 0.74, 0.007, 6, 18), [x, y + 0.01, z + 0.07]);
  P.add('brass', new THREE.ConeGeometry(r + 0.015, 0.09 * r / 0.06, q), [x, y + 0.13 * r / 0.06, z]);
}

/** A spoked carriage wheel of radius `r`, its axle along x, centred on its node: [wood/paint, iron tyre]. */
function wheelParts(r, spokes, lod) {
  const P = parts();
  // The 1871 smooth sweep (2026-12-20): near (lod 0, Full and Balanced) the rim is round in 40 and the felloe's and
  // tyre's sections in 6 (a four-sided tyre read as a ridge), the hub in 16; Light keeps its own (lod 1).
  const seg = lod ? 14 : 40, sec = lod ? 0 : 6, hub = lod ? 10 : 16;
  P.add('red', new THREE.TorusGeometry(r - 0.045, 0.032, sec || 5, seg), [0, 0, 0], [0, Math.PI / 2, 0]);          // the felloe
  P.add('iron', new THREE.TorusGeometry(r - 0.012, 0.016, sec || 4, seg), [0, 0, 0], [0, Math.PI / 2, 0], [1, 1, 2.2]); // the tyre, broad
  P.add('red', cyl(0.075, 0.075, 0.2, hub), [0, 0, 0], [0, 0, Math.PI / 2]);                                   // the hub
  P.add('brass', cyl(0.05, 0.05, 0.24, hub), [0, 0, 0], [0, 0, Math.PI / 2]);                                  // the hub cap's band
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2, L = r - 0.11, c = 0.07 + L / 2;
    P.add('red', box(0.03, L, 0.045), [0, Math.cos(a) * c, Math.sin(a) * c], [a, 0, 0]);
  }
  return P.build('fire-engine-wheel');
}

/** The steamer's body on its frame (vehicle_body: the vehicle root's own frame). */
function steamerBody(lod) {
  // the 1871 smooth sweep (2026-12-20): the boiler, its bands and dome turned in 32 near (22 before); s2 the pumps' and stack's
  const P = parts(), s = lod ? 12 : 32, s2 = lod ? 14 : 20;
  const BZ = -1.0;
  // The boiler: firebox ring at the foot, the jacket, brass bands, the crown and the stack.
  P.add('iron', cyl(0.43, 0.45, 0.28, s), [0, 0.56, BZ]);
  P.add('nickel', cyl(0.4, 0.42, 1.24, s), [0, 1.3, BZ]);
  for (const y of [0.76, 1.12, 1.5, 1.88]) P.add('brass', cyl(0.412, 0.412, 0.045, s), [0, y, BZ]);
  P.add('brass', new THREE.SphereGeometry(0.4, s, lod ? 8 : 10, 0, Math.PI * 2, 0, Math.PI / 2), [0, 1.91, BZ], [0, 0, 0], [1, 0.42, 1]);
  P.add('iron', cyl(0.13, 0.14, 0.95, s2), [0, 2.55, BZ]);
  P.add('nickel', cyl(0.23, 0.13, 0.2, s2), [0, 3.1, BZ]);                    // the flared top
  P.add('brass', new THREE.TorusGeometry(0.225, 0.018, 5, lod ? 18 : 28), [0, 3.2, BZ], [Math.PI / 2, 0, 0]);
  P.add('brass', new THREE.TorusGeometry(0.135, 0.016, 5, lod ? 16 : 20), [0, 2.1, BZ], [Math.PI / 2, 0, 0]);
  // The firebox door at the stoker's step, glowing.
  P.add('iron', box(0.34, 0.28, 0.04), [0, 0.6, BZ - 0.44]);
  P.add('glow', box(0.24, 0.07, 0.02), [0, 0.6, BZ - 0.465]);
  // The frame: two bent rails from the boiler's sides forward and up to the driver's box.
  for (const x of [0.37, -0.37]) {
    P.add('nickel', tube([[x, 0.95, BZ + 0.1], [x, 0.9, -0.45], [x, 0.92, 0.25], [x, 1.08, 0.7], [x, 1.28, 0.98], [x, 1.32, 1.3]], 0.034, lod ? 10 : 20, lod ? 5 : 8));
  }
  P.add('nickel', cyl(0.03, 0.03, 0.8, 8), [0, 0.92, 0.25], [0, 0, Math.PI / 2]);
  // The pumps (two upright barrels), their steam cylinders over them and the crosshead.
  for (const x of [0.17, -0.17]) {
    P.add('nickel', cyl(0.085, 0.085, 0.66, s2), [x, 1.12, -0.38]);
    P.add('brass', cyl(0.095, 0.095, 0.05, s2), [x, 0.8, -0.38]);
    P.add('iron', cyl(0.1, 0.1, 0.3, s2), [x, 1.62, -0.38]);
    P.add('brass', cyl(0.105, 0.105, 0.04, s2), [x, 1.79, -0.38]);
    P.add('nickel', cyl(0.018, 0.018, 0.3, 6), [x, 1.95, -0.38]);
  }
  P.add('iron', box(0.5, 0.05, 0.08), [0, 2.08, -0.38]);
  // The air chamber: the tall brass vessel before the pumps, with its ball and finial.
  P.add('brass', cyl(0.125, 0.13, 0.86, s), [0, 1.36, 0.08]);
  P.add('brass', new THREE.SphereGeometry(0.125, lod ? 12 : 20, lod ? 10 : 12), [0, 1.8, 0.08]);
  P.add('brass', new THREE.SphereGeometry(0.035, 8, 6), [0, 1.96, 0.08]);
  P.add('nickel', cyl(0.14, 0.14, 0.04, s), [0, 0.95, 0.08]);
  // The discharge gates and the suction inlet, each side (brass).
  for (const x of [1, -1]) {
    P.add('brass', cyl(0.05, 0.05, 0.16, lod ? 10 : 14), [x * 0.39, 0.86, -0.2], [0, 0, Math.PI / 2]);
    P.add('brass', cyl(0.07, 0.07, 0.12, lod ? 12 : 16), [x * 0.38, 0.7, -0.52], [0, 0, Math.PI / 2]);
  }
  P.add('nickel', cyl(0.06, 0.06, 0.7, lod ? 10 : 14), [0, 0.78, -0.45], [0, 0, Math.PI / 2]);
  // The driver's box: the coal box under it, the cushion, the footboard and its dash.
  P.add('red', box(0.86, 0.26, 0.46), [0, 1.3, 1.16]);
  cushion(P, 1.46, 1.15, 0.84, 0.42, lod);
  P.add('nickel', cyl(0.018, 0.018, 0.84, 6), [0, 1.62, 0.96], [0, 0, Math.PI / 2]);
  for (const x of [0.42, -0.42]) P.add('nickel', cyl(0.016, 0.016, 0.2, 6), [x, 1.53, 0.96]);
  P.add('iron', box(0.7, 0.28, 0.4), [0, 1.04, 1.12]);
  P.add('wood', box(0.86, 0.03, 0.34), [0, 1.0, 1.55], [-0.25, 0, 0]);
  dashOf(P, 1.14, 1.72, 0.15, 0.86, 0.26, lod);
  // The lamps on the box's corners.
  for (const x of [0.47, -0.47]) lamp(P, x, 1.52, 1.34, 0.06, lod);
  // The stoker's step behind, and its rails.
  P.add('wood', box(0.92, 0.04, 0.36), [0, 0.5, -1.66]);
  for (const x of [0.44, -0.44]) P.add('nickel', cyl(0.018, 0.018, 0.9, 6), [x, 0.95, -1.62]);
  P.add('nickel', cyl(0.018, 0.018, 0.88, 6), [0, 1.4, -1.62], [0, 0, Math.PI / 2]);
  // The rear axle and its springs (the front's are on the fore-carriage).
  P.add('iron', box(1.32, 0.07, 0.08), [0, 0.685, -1.175]);
  for (const x of [0.5, -0.5]) spring(P, x, 0.8, -1.175, 0.7, 0.08, lod);
  return P.build('fire-engine:steamer');
}

/** The hose carriage's body: the reel between its flanges, the frame and the driver's seat. */
function hoseCarriageBody(lod) {
  // the 1871 smooth sweep (2026-12-20): the hose drum and its turns round in 36 near (22 before), the flanges in 40
  const P = parts(), s = lod ? 12 : 36;
  const RY = 1.12, RZ = -0.45;
  // The reel: the hose wound on its drum, two spoked flanges, the axle through.
  P.add('hose', cyl(0.42, 0.42, 0.82, s), [0, RY, RZ], [0, 0, Math.PI / 2]);
  if (!lod) {
    // the hose itself, turn beside turn at its own thickness (HOSE_R): twelve across the drum, each half round
    const turn = Array.from({ length: 5 }, (_, i) => new THREE.Vector2(0.42 + HOSE_R * Math.sin(i * Math.PI / 4), -HOSE_R * Math.cos(i * Math.PI / 4)));
    for (let i = 0; i < 12; i++) P.add('hose', new THREE.LatheGeometry(turn, s), [(i - 5.5) * 0.068, RY, RZ], [0, 0, Math.PI / 2]);
  } else for (let i = 0; i < 7; i++) P.add('hose', new THREE.TorusGeometry(0.42, 0.018, 4, s), [-0.36 + i * 0.12, RY, RZ], [0, Math.PI / 2, 0]);
  for (const x of [0.45, -0.45]) {
    P.add('red', new THREE.TorusGeometry(0.6, 0.03, lod ? 5 : 6, lod ? 16 : 40), [x, RY, RZ], [0, Math.PI / 2, 0]);
    P.add('nickel', new THREE.TorusGeometry(0.62, 0.012, lod ? 4 : 6, lod ? 16 : 40), [x, RY, RZ], [0, Math.PI / 2, 0]);
    for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; P.add('red', box(0.025, 0.52, 0.035), [x, RY + Math.cos(a) * 0.33, RZ + Math.sin(a) * 0.33], [a, 0, 0]); }
    P.add('brass', cyl(0.07, 0.07, 0.08, lod ? 10 : 16), [x, RY, RZ], [0, 0, Math.PI / 2]);
  }
  P.add('iron', cyl(0.03, 0.03, 1.05, 8), [0, RY, RZ], [0, 0, Math.PI / 2]);
  // The frame: side rails from the rear step forward and up to the seat, and the reel's standards.
  for (const x of [0.4, -0.4]) {
    P.add('nickel', tube([[x, 0.62, -1.55], [x, 0.74, -0.9], [x, 0.8, 0.1], [x, 1.05, 0.65], [x, 1.32, 1.0]], 0.032, lod ? 10 : 18, lod ? 5 : 8));
    P.add('red', box(0.05, 0.5, 0.08), [x * 1.12, 0.92, RZ], [0, 0, 0]);
  }
  P.add('nickel', cyl(0.028, 0.028, 0.84, 8), [0, 0.8, 0.1], [0, 0, Math.PI / 2]);
  // The driver's seat, high before the reel, its footboard and dash; a lamp; the rear step.
  P.add('red', box(0.8, 0.22, 0.42), [0, 1.42, 1.05]);
  cushion(P, 1.56, 1.04, 0.78, 0.4, lod);
  P.add('wood', box(0.8, 0.03, 0.32), [0, 1.02, 1.48], [-0.3, 0, 0]);
  dashOf(P, 1.16, 1.64, 0.18, 0.8, 0.24, lod);
  P.add('nickel', cyl(0.016, 0.016, 0.8, 6), [0, 1.74, 0.86], [0, 0, Math.PI / 2]);
  for (const x of [0.43, -0.43]) lamp(P, x, 1.58, 1.24, 0.055, lod);
  P.add('wood', box(0.86, 0.04, 0.3), [0, 0.48, -1.64]);
  for (const x of [0.42, -0.42]) P.add('nickel', cyl(0.016, 0.016, 0.8, 6), [x, 0.9, -1.58]);
  P.add('iron', box(1.32, 0.07, 0.08), [0, 0.685, -1.175]);
  for (const x of [0.5, -0.5]) spring(P, x, 0.8, -1.175, 0.7, 0.08, lod);
  // A pipe and a coil of short hose over the reel (the branch pipes ride with the hose).
  P.add('brass', cyl(0.025, 0.045, 0.9, 8), [0.2, RY + 0.5, RZ], [Math.PI / 2, 0, 0]);
  return P.build('fire-engine:hose_carriage');
}

/** The fore-carriage under the steering node: the axle, the fifth wheel and its springs. */
function foreCarriage(lod) {
  const P = parts();
  P.add('iron', box(1.32, 0.07, 0.08), [0, 0, 0]);
  P.add('iron', new THREE.TorusGeometry(0.3, 0.025, lod ? 4 : 6, lod ? 20 : 36), [0, 0.16, 0], [Math.PI / 2, 0, 0]);
  for (const x of [0.36, -0.36]) spring(P, x, 0.11, 0, 0.6, 0.07, lod);
  return P.build('fire-engine:fore-carriage');
}

// ── smoke and sparks: one draw each, points with their own size and fade ─────────────────────
function pointsMaterial({ color, additive = false, soft = 0.5 }) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uScale: { value: 400 }, uSoft: { value: soft } },
    vertexShader: /* glsl */`
      attribute float aSize; attribute float aAlpha; varying float vAlpha;
      uniform float uScale;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = aSize * uScale / max(0.5, -mv.z);
        vAlpha = aAlpha;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; uniform float uSoft; varying float vAlpha;
      void main() {
        vec2 d = gl_PointCoord - 0.5; float r = length(d) * 2.0;
        float a = vAlpha * smoothstep(1.0, uSoft, r);
        if (a < 0.01) discard;
        gl_FragColor = vec4(uColor, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, fog: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
}
function pointCloud(n, material, name) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage));
  const p = new THREE.Points(g, material);
  p.name = name; p.frustumCulled = false; p.renderOrder = 2;
  return p;
}
let seedN = 1;
const rnd = () => { seedN = (seedN * 16807) % 2147483647; return (seedN - 1) / 2147483646; };

/** A stack's smoke and sparks: emit(dt, top {x, y, z}, working, wind {x, z}). */
function createStackSmoke(parent, light) {
  const N = light ? 14 : 26, S = light ? 0 : 30;
  const smoke = pointCloud(N, pointsMaterial({ color: 0x3d3a37, soft: 0.15 }), 'fire-engine:smoke');
  const sparks = S ? pointCloud(S, pointsMaterial({ color: 0xff9a40, additive: true, soft: 0.2 }), 'fire-engine:sparks') : null;
  parent.add(smoke); if (sparks) parent.add(sparks);
  const puffs = Array.from({ length: N }, () => ({ age: Infinity, x: 0, y: 0, z: 0, vx: 0, vz: 0 }));
  const flecks = Array.from({ length: S }, () => ({ age: Infinity, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }));
  let owe = 0, oweS = 0, i0 = 0, j0 = 0;
  return {
    update(dt, top, { working = false, shown = true, wind = { x: 0.6, z: 0.4 } } = {}) {
      smoke.visible = shown; if (sparks) sparks.visible = shown;
      if (!shown || !top) return;
      owe += dt * (working ? SMOKE.working : SMOKE.idle) * (N / 26);
      while (owe >= 1) {
        owe -= 1; const p = puffs[i0]; i0 = (i0 + 1) % N;
        Object.assign(p, { age: 0, x: top.x + (rnd() - 0.5) * 0.1, y: top.y, z: top.z + (rnd() - 0.5) * 0.1, vx: wind.x * (0.6 + rnd() * 0.6), vz: wind.z * (0.6 + rnd() * 0.6) });
      }
      const pos = smoke.geometry.attributes.position.array, size = smoke.geometry.attributes.aSize.array, al = smoke.geometry.attributes.aAlpha.array;
      puffs.forEach((p, i) => {
        p.age += dt;
        const u = p.age / SMOKE.life;
        if (u >= 1) { al[i] = 0; size[i] = 0; return; }
        p.x += p.vx * dt; p.z += p.vz * dt; p.y += SMOKE.rise * dt * (1 - 0.5 * u);
        pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
        size[i] = 0.35 + SMOKE.grow * u; al[i] = (working ? 0.62 : 0.4) * Math.min(1, u * 6) * (1 - u) ** 1.3;
      });
      smoke.geometry.attributes.position.needsUpdate = true; smoke.geometry.attributes.aSize.needsUpdate = true; smoke.geometry.attributes.aAlpha.needsUpdate = true;
      if (!sparks) return;
      oweS += dt * (working ? 9 : 2);
      while (oweS >= 1) {
        oweS -= 1; const f = flecks[j0]; j0 = (j0 + 1) % S;
        Object.assign(f, { age: 0, x: top.x, y: top.y, z: top.z, vx: (rnd() - 0.5) * 0.8 + wind.x, vy: 2 + rnd() * 2.5, vz: (rnd() - 0.5) * 0.8 + wind.z });
      }
      const sp = sparks.geometry.attributes.position.array, ss = sparks.geometry.attributes.aSize.array, sa = sparks.geometry.attributes.aAlpha.array;
      flecks.forEach((f, i) => {
        f.age += dt;
        const u = f.age / 1.6;
        if (u >= 1) { sa[i] = 0; ss[i] = 0; return; }
        f.vy -= 1.2 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
        sp[i * 3] = f.x; sp[i * 3 + 1] = f.y; sp[i * 3 + 2] = f.z;
        ss[i] = 0.05; sa[i] = 0.9 * (1 - u);
      });
      sparks.geometry.attributes.position.needsUpdate = true; sparks.geometry.attributes.aSize.needsUpdate = true; sparks.geometry.attributes.aAlpha.needsUpdate = true;
    },
    dispose() {
      for (const p of [smoke, sparks]) { if (!p) continue; p.removeFromParent(); p.geometry.dispose(); p.material.dispose(); }
    },
  };
}

/**
 * Dress a town team (a transport-loop actor taken by a stage) as `kind`. Returns a handle:
 *   frame(dt, { working, shown })  the stack's smoke (a steamer) and the firebox's flicker
 *   at(point)                       a vehicle-local point in world metres ({ x, y, z }), or null
 *   undress()                       the town's wagon again
 * or null where the team has no farm-box frame to build on.
 */
function dressTeam(actor, kind, { parent, light = false } = {}) {
  const body = ENGINE_BODIES[kind];
  const root = actor?.assembly?.root;
  if (!body || !root) return null;
  const node = (name) => root.getObjectByName(name);
  const bodyNode = node('vehicle_body'), steer = node('vehicle_steer_front');
  if (!bodyNode || !steer || Object.keys(WHEELS).some((n) => !node(n))) return null;
  const lod = light ? 1 : 0;
  const hidden = [];
  for (const name of WAGON_PARTS) { const o = node(name); if (o && o.visible) { o.visible = false; hidden.push(o); } }
  const added = [];
  const put = (at, obj) => { at.add(obj); added.push(obj); return obj; };
  const shell = put(bodyNode, kind === 'steamer' ? steamerBody(lod) : hoseCarriageBody(lod));
  put(steer, foreCarriage(lod));
  for (const [name, r] of Object.entries(WHEELS)) put(node(name), wheelParts(r, r > 0.6 ? 14 : 12, lod));
  // The teamster leads no fire engine: indoors while it is dressed (the stage's crew drive it).
  const walker = actor.assembly.walker ?? null;
  const wasIndoors = walker ? !!walker.indoors : false;
  if (walker) { walker.indoors = true; walker.root.visible = false; }
  try { actor.assembly.loose?.(true); } catch { /* no lead to let go */ }
  // Not the town's wagon while it is dressed: its card (the round and the teamster) is withheld.
  try { actor.dressedAs = kind; } catch { /* a frozen actor keeps its card */ }
  const smoke = body.stack && parent ? createStackSmoke(parent, light) : null;
  const glow = shell.getObjectByName(`${shell.name}:glow`);
  const v = new THREE.Vector3();
  let t = 0, gone = false;
  const at = (p) => {
    if (gone || !p) return null;
    bodyNode.updateWorldMatrix(true, false);
    v.set(p[0], p[1], p[2]).applyMatrix4(bodyNode.matrixWorld);
    if (parent) parent.worldToLocal(v);
    return { x: v.x, y: v.y, z: v.z };
  };
  let workingNow = false;
  return {
    kind, body,
    get shown() { return !gone && root.visible !== false; },
    /** T-4171: whether its pumps were at work at its last frame (what city-audio.js hears). */
    get working() { return !gone && workingNow; },
    get gone() { return gone; },
    at,
    frame(dt, { working = false, shown = true } = {}) {
      if (gone) return;
      t += dt; workingNow = !!working;
      if (walker && !walker.indoors) { walker.indoors = true; walker.root.visible = false; }
      const vis = shown && root.visible !== false;
      if (glow) glow.material.color.setRGB(1, 0.42 + 0.12 * Math.sin(t * 7.3) * Math.sin(t * 3.1), 0.12);
      smoke?.update(dt, vis ? at(body.stack) : null, { working, shown: vis });
    },
    undress() {
      if (gone) return;
      gone = true;
      for (const o of added) { o.removeFromParent(); o.traverse((m) => { if (m.isMesh) m.geometry.dispose(); }); }
      for (const o of hidden) o.visible = true;
      smoke?.dispose();
      try { actor.assembly.loose?.(false); } catch { /* led again */ }
      if (walker) { walker.indoors = wasIndoors; }
      try { if (actor.dressedAs === kind) actor.dressedAs = null; } catch { /* as it was */ }
    },
  };
}

// ── hose and streams ──────────────────────────────────────────────────────────────────────
let unitCyl = null;
function segmentMesh(mat, r) {
  unitCyl ??= new THREE.CylinderGeometry(1, 1, 1, 8, 1, true);
  const m = new THREE.Mesh(unitCyl, mat);
  m.userData.r = r; m.castShadow = true; m.frustumCulled = false;
  return m;
}
/** Stand a unit cylinder from a to b ({x, y, z}), radius its own. */
function span(m, a, b) {
  if (!a || !b) { m.visible = false; return; }
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, len = Math.hypot(dx, dy, dz);
  if (len < 0.02) { m.visible = false; return; }
  m.visible = true;
  m.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  m.scale.set(m.userData.r, len, m.userData.r);
  const ux = dx / len, uy = dy / len, uz = dz / len;
  if (1 + uy < 1e-6) m.quaternion.set(1, 0, 0, 0); else m.quaternion.set(uz, 0, -ux, 1 + uy).normalize();
}

/**
 * A line of hose: from `from()` (the engine's gate, world {x, y, z}) down to the ground, along
 * `path` ([[e, n], ...], laid on the ground) and up to `to()` (the pipe in the pipeman's hand).
 * Laid out as it goes: `laid(m)` is how far along the path it is down (m); the free end runs from
 * there to the hand. Suction is the same, with no path (`from` to `to` in two pieces through a
 * sag), heavier.
 */
function createHose(parent, { path = [], groundAt, radius = HOSE_R, light = false }) {
  const m = mats();
  const g = new THREE.Group(); g.name = 'fire-engine:hose';
  parent.add(g);
  const P = path.map(([e, n]) => new THREE.Vector3(e, groundAt(e, n) + radius * 0.8, -n));
  const cum = [0];
  for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + P[i].distanceTo(P[i - 1]));
  const total = cum[cum.length - 1] ?? 0;
  let laidMesh = null, perM = 0, radial = light ? 4 : 6;
  if (P.length >= 2 && total > 0.5) {
    // Gently waved where it lies (a hose never lies straight), its middle on the ground.
    const pts = [];
    const steps = Math.max(2, Math.ceil(total / 0.6));
    for (let k = 0; k <= steps; k++) {
      const s = (k / steps) * total;
      let i = 1; while (i < cum.length - 1 && cum[i] < s) i++;
      const u = (s - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]);
      const p = P[i - 1].clone().lerp(P[i], u);
      const d = P[i].clone().sub(P[i - 1]).normalize();
      const wave = Math.sin(s * 0.9) * 0.12 * Math.min(1, s / 2, (total - s) / 2);
      p.x += -d.z * wave; p.z += d.x * wave;
      p.y = groundAt(p.x, -p.z) + radius * 0.8;
      pts.push(p);
    }
    const segs = pts.length * 2;
    const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segs, radius, radial, false);
    perM = (segs * radial * 6) / total;
    laidMesh = new THREE.Mesh(geo, m.hose);
    laidMesh.name = 'fire-engine:hose-laid'; laidMesh.receiveShadow = true; laidMesh.frustumCulled = false;
    g.add(laidMesh);
  }
  const up = segmentMesh(m.hose, radius), free = segmentMesh(m.hose, radius), sag = segmentMesh(m.hose, radius);
  g.add(up, free, sag);
  // The suction hose, one bend from the inlet down through its sag (Light: the two straight pieces); built again when an end moves.
  let bend = null, bendAt = '';
  const suction = (a, m0, b) => {
    const at = [a, b].map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`).join();
    if (at !== bendAt) {
      bendAt = at;
      const V = (p) => new THREE.Vector3(p.x, p.y, p.z), mid = V(m0).multiplyScalar(2).addScaledVector(V(a).add(V(b)), -0.5);
      const geo = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V(a), mid, V(b)), 16, radius, 10, false);
      if (bend) { bend.geometry.dispose(); bend.geometry = geo; } else { bend = new THREE.Mesh(geo, m.hose); bend.name = 'fire-engine:suction'; bend.castShadow = true; bend.frustumCulled = false; g.add(bend); }
    }
    bend.visible = true;
  };
  // The free end's way through the hands of the men holding the line, a piece to each.
  const vias = [];
  const viaMesh = (i) => { while (vias.length <= i) { const s2 = segmentMesh(m.hose, radius); g.add(s2); vias.push(s2); } return vias[i]; };
  const along = (s) => {
    if (!P.length) return null;
    if (s <= 0) return P[0];
    if (s >= total) return P[P.length - 1];
    let i = 1; while (i < cum.length - 1 && cum[i] < s) i++;
    const u = (s - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]);
    return P[i - 1].clone().lerp(P[i], u);
  };
  return {
    total,
    /** The point on the path nearest (e, n), as metres along it. */
    project(e, n) {
      let best = 0, bd = Infinity;
      for (let i = 1; i < P.length; i++) {
        const a = P[i - 1], b = P[i], dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((e - a.x) * dx + (-n - a.z) * dz) / L));
        const d = Math.hypot(a.x + t * dx - e, a.z + t * dz + n);
        if (d < bd) { bd = d; best = cum[i - 1] + t * Math.sqrt(L); }
      }
      return best;
    },
    frame({ from = null, to = null, via = [], laid = total, shown = true } = {}) {
      g.visible = shown;
      if (!shown) return;
      const s = Math.max(0, Math.min(total, laid));
      if (laidMesh) laidMesh.geometry.setDrawRange(0, Math.round(perM * s / (radial * 6)) * radial * 6);
      for (const v of vias) v.visible = false;
      if (P.length) {
        span(up, from, from && P[0] ? { x: P[0].x, y: P[0].y, z: P[0].z } : null);
        const end = along(s);
        const way = [end ? { x: end.x, y: end.y, z: end.z } : null, ...via.filter(Boolean)];
        for (let i = 0; i < way.length - 1; i++) span(viaMesh(i), way[i], way[i + 1]);
        span(free, way[way.length - 1], to);
        sag.visible = false;
      } else if (from && to) {
        // Suction: down from the inlet and along to the plug or the water, through a sag.
        const mid = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - 0.15, z: (from.z + to.z) / 2 };
        free.visible = false;
        if (light) { span(up, from, mid); span(sag, mid, to); } else { up.visible = sag.visible = false; suction(from, mid, to); }
      } else { up.visible = free.visible = sag.visible = false; if (bend) bend.visible = false; }
    },
    dispose() { g.removeFromParent(); laidMesh?.geometry.dispose(); bend?.geometry.dispose(); },
  };
}

/** The streak a stream is drawn with: lengthwise bands, scrolled along it as the water runs. */
let streamTex = null;
function streamTexture() {
  if (streamTex) return streamTex;
  const W = 16, H = 64, data = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, n = 0.55 + 0.45 * Math.sin(y * 0.6 + Math.sin(x * 1.7) * 2) * Math.sin(x * 0.9 + y * 0.13);
    data[i] = data[i + 1] = data[i + 2] = 255; data[i + 3] = Math.round(255 * Math.max(0.15, Math.min(1, n)));
  }
  streamTex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  streamTex.wrapS = streamTex.wrapT = THREE.RepeatWrapping; streamTex.needsUpdate = true;
  return streamTex;
}

/**
 * A stream from a pipe: from `tip` ({x, y, z}) along `dir` (unit {x, y, z}, the pipe's way) in a
 * falling arc to `aim` ({x, y, z}), widening as it goes, with spray where it strikes.
 */
function createStream(parent, { light = false } = {}) {
  const K = STREAM.rings, R = light ? 5 : 7;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array((K + 1) * R * 3), uv = new Float32Array((K + 1) * R * 2), idx = [];
  for (let k = 0; k <= K; k++) for (let j = 0; j < R; j++) { uv[(k * R + j) * 2] = j / R; uv[(k * R + j) * 2 + 1] = k / K * 3; }
  for (let k = 0; k < K; k++) for (let j = 0; j < R; j++) {
    const a = k * R + j, b = k * R + (j + 1) % R, c = a + R, d = b + R;
    idx.push(a, c, b, b, c, d);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const tex = streamTexture().clone(); tex.needsUpdate = true;
  const mat = new THREE.MeshBasicMaterial({ color: 0xe6e9ee, map: tex, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide });
  mat.name = 'fire_engine_stream_t3830';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'fire-engine:stream'; mesh.frustumCulled = false; mesh.renderOrder = 3;
  const spray = pointCloud(STREAM.spray, pointsMaterial({ color: 0xdfe5ea, soft: 0.1 }), 'fire-engine:spray');
  parent.add(mesh, spray);
  const drops = Array.from({ length: STREAM.spray }, () => ({ age: Infinity, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }));
  let t = 0, owe = 0, d0 = 0, on = 0;
  const c = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Vector3(), tan = new THREE.Vector3(), nx = new THREE.Vector3(), ny = new THREE.Vector3();
  return {
    frame(dt, { tip = null, dir = null, aim = null, running = true, shown = true } = {}) {
      t += dt;
      // The stream comes on over a second and goes off over half of one (the pressure).
      on = Math.max(0, Math.min(1, on + (running && shown ? dt : -2 * dt)));
      const vis = shown && on > 0.01 && tip && aim;
      mesh.visible = !!vis; spray.visible = !!vis;
      if (!vis) return;
      // A quadratic arc: from the tip, through a point along the pipe's way, falling to the aim.
      const a = new THREE.Vector3(tip.x, tip.y, tip.z), b = new THREE.Vector3(aim.x, aim.y, aim.z);
      const L = a.distanceTo(b);
      const reach = on;                       // while it comes on, it reaches out
      const d = dir ? new THREE.Vector3(dir.x, dir.y, dir.z).normalize() : b.clone().sub(a).normalize();
      c.copy(a).addScaledVector(d, L * 0.55);
      c.y = Math.max(c.y, (a.y + b.y) / 2 + L * 0.12);
      for (let k = 0; k <= K; k++) {
        const u = (k / K) * reach, w = 1 - u;
        p.set(w * w * a.x + 2 * w * u * c.x + u * u * b.x, w * w * a.y + 2 * w * u * c.y + u * u * b.y, w * w * a.z + 2 * w * u * c.z + u * u * b.z);
        tan.set(2 * w * (c.x - a.x) + 2 * u * (b.x - c.x), 2 * w * (c.y - a.y) + 2 * u * (b.y - c.y), 2 * w * (c.z - a.z) + 2 * u * (b.z - c.z)).normalize();
        nx.set(0, 1, 0).cross(tan); if (nx.lengthSq() < 1e-6) nx.set(1, 0, 0); nx.normalize();
        ny.copy(tan).cross(nx).normalize();
        const r = STREAM.r0 + (STREAM.r1 - STREAM.r0) * (k / K) ** 1.6;
        for (let j = 0; j < R; j++) {
          const th = (j / R) * Math.PI * 2;
          q.copy(p).addScaledVector(nx, Math.cos(th) * r).addScaledVector(ny, Math.sin(th) * r * 0.8);
          pos.set([q.x, q.y, q.z], (k * R + j) * 3);
        }
      }
      geo.attributes.position.needsUpdate = true;
      tex.offset.y = -t * 2.2;
      mat.opacity = 0.42 * on;
      // The spray where it strikes: drops thrown up and out, falling.
      if (reach > 0.95) owe += dt * 40;
      while (owe >= 1) {
        owe -= 1; const dr = drops[d0]; d0 = (d0 + 1) % drops.length;
        Object.assign(dr, { age: 0, x: b.x + (rnd() - 0.5) * 0.3, y: b.y, z: b.z + (rnd() - 0.5) * 0.3, vx: (rnd() - 0.5) * 2.2 + d.x, vy: 0.5 + rnd() * 1.6, vz: (rnd() - 0.5) * 2.2 + d.z });
      }
      const sp = spray.geometry.attributes.position.array, ss = spray.geometry.attributes.aSize.array, sa = spray.geometry.attributes.aAlpha.array;
      drops.forEach((dr, i) => {
        dr.age += dt;
        const u2 = dr.age / 0.9;
        if (u2 >= 1) { sa[i] = 0; ss[i] = 0; return; }
        dr.vy -= 6 * dt; dr.x += dr.vx * dt; dr.y += dr.vy * dt; dr.z += dr.vz * dt;
        sp[i * 3] = dr.x; sp[i * 3 + 1] = dr.y; sp[i * 3 + 2] = dr.z;
        ss[i] = 0.18 + 0.5 * u2; sa[i] = 0.35 * (1 - u2);
      });
      spray.geometry.attributes.position.needsUpdate = true; spray.geometry.attributes.aSize.needsUpdate = true; spray.geometry.attributes.aAlpha.needsUpdate = true;
    },
    dispose() {
      mesh.removeFromParent(); geo.dispose(); mat.dispose(); tex.dispose();
      spray.removeFromParent(); spray.geometry.dispose(); spray.material.dispose();
    },
  };
}

/** A branch pipe (the brass pipe at the end of a line, and its nozzle), along local +z from its
 *  butt at the origin, where the hose goes on, to its tip at PIPE_M. */
export const PIPE_M = 1.05;
function branchPipe() {
  const P = parts();
  P.add('leather', cyl(0.042, 0.045, 0.34, 10), [0, 0, 0.17], [Math.PI / 2, 0, 0]);   // the leather-bound grip
  P.add('brass', cyl(0.05, 0.05, 0.06, 10), [0, 0, 0.02], [Math.PI / 2, 0, 0]);      // the coupling
  P.add('brass', cyl(0.02, 0.04, 0.66, 10), [0, 0, 0.67], [Math.PI / 2, 0, 0]);      // the pipe, tapering
  P.add('brass', cyl(0.016, 0.022, 0.06, 8), [0, 0, 1.02], [Math.PI / 2, 0, 0]);     // the nozzle
  for (const z of [0.36, 0.5]) P.add('brass', new THREE.TorusGeometry(0.04, 0.008, 4, 10), [0, 0, z], [0, 0, 0]);
  const g = P.build('fire-engine:branch-pipe');
  g.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
  return g;
}

/**
 * THE KIT a stage is handed (jaunt-stage.js `engines`): `parent` the stage's group, `groundAt(e, n)`
 * the ground's height, `tier()` the detail level ('light': coarser wheels, fewer puffs, no sparks).
 */
export function createFireEngines({ parent = null, groundAt = () => 0, tier = () => 'full' } = {}) {
  const light = () => tier() === 'light';
  const dressed = new Set();
  return {
    kinds: ENGINE_KINDS, PIPE_M,
    dress: (actor, kind) => {
      const h = dressTeam(actor, kind, { parent, light: light() });
      if (h) dressed.add(h);
      return h;
    },
    /**
     * T-4171: the steamers drawn, for what is heard of them (city-audio.js steamer modes): each
     * { x, y, z, working, d } at its pumps (stage-group metres, which are the world's), the
     * nearest first; `eye` { x, y, z } or null.
     */
    heard(eye = null) {
      const out = [];
      for (const h of dressed) {
        if (h.gone) { dressed.delete(h); continue; }
        if (h.kind !== 'steamer' || !h.shown) continue;
        const p = h.at(h.body.outlet.l);
        if (!p) continue;
        out.push({ ...p, working: h.working, d: eye ? Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z) : 0 });
      }
      return out.sort((a, b) => a.d - b.d);
    },
    hose: (spec) => (parent ? createHose(parent, { groundAt, ...spec, light: light() }) : null),
    stream: () => (parent ? createStream(parent, { light: light() }) : null),
    /** A branch pipe, added to the stage's group (its butt at the origin, its tip PIPE_M along +z). */
    pipe: () => { if (!parent) return null; const g = branchPipe(); parent.add(g); return g; },
  };
}
