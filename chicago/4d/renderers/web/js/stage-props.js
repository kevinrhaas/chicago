// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-3553: small things a jaunt stage's people handle (jaunt-stage.js). A bier: two carrying
 * poles and a bed of plank under a grey blanket, long along local +z and centred on the origin,
 * its bed's top at y 0. The owner, 2026-11-16, of the murder jaunt's grave: "they should be
 * carrying the body by hand". Its make is reconstructed (L-1812-staged-jaunts-3553): no account
 * says what Lalime was carried on.
 */
import * as THREE from 'three';

const POLE_M = 2.6, POLE_R = 0.024, POLE_X = 0.3, BED_L = 1.95, BED_W = 0.56;
let shared = null;

function parts() {
  if (shared) return shared;
  shared = {
    pole: new THREE.CylinderGeometry(POLE_R, POLE_R, POLE_M, 8).rotateX(Math.PI / 2),
    bed: new THREE.BoxGeometry(BED_W, 0.035, BED_L),
    cloth: new THREE.BoxGeometry(BED_W + 0.08, 0.012, BED_L - 0.1),
    wood: new THREE.MeshStandardMaterial({ color: 0x6b5338, roughness: 0.9 }),
    blanket: new THREE.MeshStandardMaterial({ color: 0x77736a, roughness: 1 }),
  };
  return shared;
}

/** A bier, ready to be placed. */
export function createBier() {
  const p = parts(), g = new THREE.Group();
  g.name = 'jaunt-stage-bier';
  for (const side of [-1, 1]) {
    const pole = new THREE.Mesh(p.pole, p.wood);
    pole.position.set(side * POLE_X, -0.03, 0);
    g.add(pole);
  }
  const bed = new THREE.Mesh(p.bed, p.wood);
  bed.position.y = -0.035;
  g.add(bed);
  const cloth = new THREE.Mesh(p.cloth, p.blanket);
  cloth.position.y = -0.012;
  g.add(cloth);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

/**
 * T-3814: the goods the people of the Great Fire carried out of its way, a jaunt stage's
 * castmates carry (`carry`), a staged team's bed is heaped with (`load`), or that stand on the
 * ground (`props`). The accounts list them (docs/RESEARCH/fire-night-scenes-3814): "some with
 * bundles of clothing on their shoulders; others, dragging trunks along the sidewalk by means of
 * strings and ropes fastened to the handles" (Andreas II, p. 734); "numbers had canary birds in
 * cages", "on his back was a huge feather bed" (p. 746); "a sick man or women ... half concealed
 * in a mattress doubled up and borne by two men" (p. 734); men "carrying goods out of the lower
 * floor into wagons" at Field, Leiter and Co.'s (Colbert and Chamberlin). Their make is
 * reconstructed (L-1871-fire-night-3814): the period's ordinary kinds, in plain boxes,
 * cylinders and rounded cloth shapes, shared across every copy.
 *
 * Each kind says how it is carried (`mode`): `hand` hangs from the grip of the held hand,
 * `shoulder` lies over the shoulder with that hand up holding it, `back` rides across the
 * shoulders, `drag` is pulled along the ground on a cord from the hand behind. `hold` is the
 * arm's hold (human-actions.js setCarry: figure frame, metres from the shoulder joint; +x the
 * figure's left, +y up, +z ahead).
 */
const GOODS_RGB = {
  calico: 0x8a5a48, shawl: 0x4a4f63, linen: 0xc8c2b0, ticking: 0xbab3a0, stripe: 0x5a6378, leather: 0x4d3423,
  trunkPaint: 0x3f4a3a, iron: 0x2b2b2b, brass: 0x8f7a3a, wicker: 0x9a7d4f, wood: 0x6b5338, walnut: 0x5c3d26,
  paper: 0xd8d2c0, twine: 0x8c7a58, cloth1: 0x6a2e2e, cloth2: 0x2f3e57, cloth3: 0x7a6a4a, cord: 0x7a6a50,
  oak: 0x7a5a36, blanket: 0xd9d2bf, stroud: 0x7d2a24, dark: 0x0e0d0c, stone: 0x6e6a60,
};
/**
 * The 1871 smooth sweep (2026-12-20, the owner: "anything that's supposed to be rounded and is
 * faceted blocky"): a keg, a pail, a hydrant or a feather bed seen from two metres read as a
 * ten-sided prism and a bundle as a polyhedron. Full and Balanced draw them with 20 sides and a
 * ball divided three times (smooth normals throughout; its six farthest points are the once-divided
 * ball's, so its bounds, and the crowd's far bundle matched to it, crowd.js loadGeometry, are
 * unchanged); Light (a phone's) keeps the old 10 and the once-divided ball, so a phone draws not
 * one triangle more. The same shapes and sizes either way.
 */
const GOODS_SIDES = Object.freeze({ fine: 20, light: 10 });
const GOODS_BALL = Object.freeze({ fine: 3, light: 1 });
/**
 * The second round (2026-12-24): the soft things that were still boxes. A bolt of cloth is wound on
 * its board, its long edges rolled (`roll`: a prism along z, 16 sides round a rounded oblong); a
 * mattress or a folded tick is stuffed, its edges rolled (`pad`: a box, its corners turned in a
 * quarter of its height); a market basket is an oval of splints (`cyl`, as task-props.js draws
 * one). Light keeps the box for `roll` and `pad`, so a phone draws what it drew.
 */
const ROLL_SIDES = 16;
/** A unit prism along z, its section a rounded oblong (a superellipse of the fourth power). */
function rollGeometry() {
  const g = new THREE.CylinderGeometry(0.5, 0.5, 1, ROLL_SIDES).rotateX(Math.PI / 2);
  const P = g.getAttribute('position'), N = g.getAttribute('normal');
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), l = Math.hypot(x, y);
    if (l < 1e-6) continue;                      // a cap's centre
    const c = x / l, s = y / l, k = 0.5 / (c ** 4 + s ** 4) ** 0.25;
    P.setXY(i, c * k, s * k);
    if (Math.abs(N.getZ(i)) < 0.5) { const nl = Math.hypot(c ** 3, s ** 3); N.setXYZ(i, c ** 3 / nl, s ** 3 / nl, 0); }
  }
  return g;
}
/** A unit box, its edges rolled: a quarter of its height in y, a twelfth of its width and length. */
function padGeometry() {
  const g = new THREE.BoxGeometry(1, 1, 1, 3, 2, 3), r = [1 / 12, 0.5, 1 / 12];
  const P = g.getAttribute('position'), N = g.getAttribute('normal'), p = [0, 0, 0], c = [0, 0, 0], q = [0, 0, 0];
  for (let i = 0; i < P.count; i++) {
    p[0] = P.getX(i); p[1] = P.getY(i); p[2] = P.getZ(i);
    for (let a = 0; a < 3; a++) {
      const inner = 0.5 - r[a];
      if (Math.abs(p[a]) < 0.5 - 1e-6 && Math.abs(p[a]) > 1e-6) p[a] = Math.sign(p[a]) * inner;
      c[a] = Math.max(-inner, Math.min(inner, p[a])); q[a] = (p[a] - c[a]) / r[a];
    }
    const l = Math.hypot(q[0], q[1], q[2]) || 1;
    P.setXYZ(i, c[0] + r[0] * q[0] / l, c[1] + r[1] * q[1] / l, c[2] + r[2] * q[2] / l);
    const n = [q[0] / l / r[0], q[1] / l / r[1], q[2] / l / r[2]], nl = Math.hypot(n[0], n[1], n[2]) || 1;
    N.setXYZ(i, n[0] / nl, n[1] / nl, n[2] / nl);
  }
  return g;
}
let goodsShared = null, goodsLight = false;
function goodsParts(light = goodsLight) {
  if (!goodsShared) {
    const mat = {};
    for (const [k, c] of Object.entries(GOODS_RGB)) mat[k] = new THREE.MeshStandardMaterial({ color: c, roughness: k === 'brass' || k === 'iron' ? 0.55 : 0.92, metalness: k === 'brass' ? 0.4 : k === 'iron' ? 0.3 : 0 });
    const set = (t) => ({ mat, box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, GOODS_SIDES[t]),
      ball: new THREE.IcosahedronGeometry(0.5, GOODS_BALL[t]), bar: new THREE.CylinderGeometry(0.5, 0.5, 1, 4) });
    goodsShared = { fine: set('fine'), light: set('light') };
    goodsShared.fine.roll = rollGeometry(); goodsShared.fine.pad = padGeometry();
    goodsShared.light.roll = goodsShared.light.pad = goodsShared.light.box;
    // A heap of coal is lumpy, not round: the coarse ball at every tier.
    goodsShared.fine.lump = goodsShared.light.lump = goodsShared.light.ball;
  }
  return light ? goodsShared.light : goodsShared.fine;
}
/** A part: `geo` box|cyl|ball|lump|bar|roll|pad, scaled to (w, h, d), its centre at (x, y, z), turned (rx, ry, rz). */
function gp(g, geo, mat, [w, h, d], [x, y, z], [rx, ry, rz] = [0, 0, 0]) {
  const p = goodsParts(), m = new THREE.Mesh(p[geo], p.mat[mat]);
  m.scale.set(w, h, d); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  g.add(m);
  return m;
}
// The holds (figure frame, from the shoulder joint), tuned on the stage's figures.
const HAND_L = { side: 'l', wrist_from_shoulder: [0.205, -0.39, 0.05], elbow_pole: [0.7, -0.1, -0.7], fingers: [0.10, -1, 0.06], palm: [-1, 0, 0], curl: 0.75 };
const HAND_R = { side: 'r', wrist_from_shoulder: [-0.205, -0.39, 0.05], elbow_pole: [-0.7, -0.1, -0.7], fingers: [-0.10, -1, 0.06], palm: [1, 0, 0], curl: 0.75 };
const SHOULDER_R = { side: 'r', wrist_from_shoulder: [0.06, 0.1, 0.16], elbow_pole: [-0.55, -0.75, 0.35], fingers: [0.15, 0.45, -0.88], palm: [0.25, -0.2, -0.95], curl: 0.85 };
const DRAG_R = { side: 'r', wrist_from_shoulder: [-0.16, -0.5, -0.14], elbow_pole: [-0.6, 0, 0.8], fingers: [0, -1, -0.15], palm: [0.9, 0, -0.3], curl: 0.9 };

/** A keg lying along its axis (y before turning), 0.44 m long: oak staves and two iron hoops. */
function keg(g, at, rot) {
  const k = new THREE.Group(); k.position.set(...at); k.rotation.set(...rot); g.add(k);
  gp(k, 'cyl', 'oak', [0.34, 0.44, 0.34], [0, 0, 0]);
  gp(k, 'cyl', 'oak', [0.38, 0.2, 0.38], [0, 0, 0]);                    // the belly
  for (const y of [-0.17, 0.17]) gp(k, 'cyl', 'iron', [0.36, 0.025, 0.36], [0, y, 0]);
  return k;
}
/** A musket lying along -z from `at` (its butt at +z), turned up by `tilt` about x. */
function musket(g, at, tilt = 0) {
  const m = new THREE.Group(); m.position.set(...at); m.rotation.set(tilt, 0, 0); g.add(m);
  gp(m, 'box', 'walnut', [0.045, 0.1, 0.62], [0, -0.02, 0.32]);
  gp(m, 'cyl', 'iron', [0.022, 0.95, 0.022], [0, 0.02, -0.45], [Math.PI / 2, 0, 0]);
  return m;
}

/** How each kind is carried, and how it is made (its origin: the grip for `hand`, the shoulder's
 *  top for `shoulder`, the middle of the back for `back`, the front of its bottom for `drag`). */
export const GOODS = Object.freeze({
  bundle: { mode: 'shoulder', hold: SHOULDER_R, make(g) {
    gp(g, 'ball', 'calico', [0.48, 0.34, 0.42], [0, 0.12, -0.16]);
    gp(g, 'ball', 'calico', [0.12, 0.1, 0.12], [0, 0.1, 0.1]);          // the knot over the shoulder
  } },
  shawl_bundle: { mode: 'hand', hold: HAND_L, make(g) {
    gp(g, 'ball', 'shawl', [0.42, 0.3, 0.3], [0, -0.2, 0]);
    gp(g, 'ball', 'shawl', [0.1, 0.12, 0.1], [0, -0.02, 0]);
  } },
  birdcage: { mode: 'hand', hold: HAND_L, make(g) {
    gp(g, 'cyl', 'wood', [0.24, 0.03, 0.24], [0, -0.36, 0]);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; gp(g, 'bar', 'brass', [0.006, 0.28, 0.006], [Math.sin(a) * 0.11, -0.22, Math.cos(a) * 0.11]); }
    gp(g, 'ball', 'brass', [0.24, 0.12, 0.24], [0, -0.08, 0]);
    gp(g, 'cyl', 'brass', [0.012, 0.05, 0.012], [0, -0.01, 0]);
    gp(g, 'ball', 'paper', [0.05, 0.05, 0.07], [0, -0.28, 0.02]);        // the canary
  } },
  basket: { mode: 'hand', hold: HAND_L, make(g) {
    gp(g, 'cyl', 'wicker', [0.4, 0.2, 0.28], [0, -0.3, 0]);            // an oval of splints
    gp(g, 'cyl', 'linen', [0.36, 0.05, 0.24], [0, -0.18, 0]);
    gp(g, 'cyl', 'wicker', [0.02, 0.18, 0.02], [0.17, -0.1, 0], [0, 0, 0.5]);
    gp(g, 'cyl', 'wicker', [0.02, 0.18, 0.02], [-0.17, -0.1, 0], [0, 0, -0.5]);
  } },
  papers: { mode: 'hand', hold: HAND_R, make(g) {
    gp(g, 'box', 'paper', [0.12, 0.42, 0.32], [0, -0.24, 0]);
    gp(g, 'box', 'twine', [0.13, 0.012, 0.33], [0, -0.18, 0]);
    gp(g, 'box', 'twine', [0.13, 0.43, 0.012], [0, -0.24, 0]);
  } },
  bolt: { mode: 'shoulder', hold: SHOULDER_R, make(g) {
    gp(g, 'roll', 'cloth1', [0.34, 0.16, 1.05], [0, 0.05, -0.2], [0.18, 0, 0]);
  } },
  bolt_blue: { mode: 'shoulder', hold: SHOULDER_R, make(g) {
    gp(g, 'roll', 'cloth2', [0.34, 0.16, 1.05], [0, 0.05, -0.2], [0.18, 0, 0]);
  } },
  // T-3830: boards torn off the sidewalk and fences for the No. 5's fire (Andreas II, p. 711).
  boards: { mode: 'shoulder', hold: SHOULDER_R, make(g) {
    for (const [x, y] of [[-0.05, 0.03], [0.06, 0.05], [0, 0.08]]) gp(g, 'box', 'wood', [0.15, 0.025, 1.7], [x, y, -0.25], [0.16, 0, 0]);
  } },
  featherbed: { mode: 'back', hold: null, make(g) {
    gp(g, 'cyl', 'ticking', [0.42, 0.95, 0.42], [0, 0.12, -0.22], [0, 0, Math.PI / 2]);
    for (const x of [-0.3, 0, 0.3]) gp(g, 'cyl', 'stripe', [0.43, 0.04, 0.43], [x, 0.12, -0.22], [0, 0, Math.PI / 2]);
    gp(g, 'box', 'cord', [0.02, 0.5, 0.02], [0.18, -0.02, -0.04], [0.5, 0, 0]);
  } },
  // T-3553 (the owner, 2026-11-28, 1812): "the fort dearborn people should be carrying goods out of
  // the factor and piling them ... and also the soldiers are carrying and dumping arms and whiskey
  // out the sally port". A keg (powder or whiskey), an armful of muskets, a bale of trade blankets,
  // each on the shoulder. Reconstructed make (L-1812-staged-jaunts-3553).
  keg: { mode: 'shoulder', hold: SHOULDER_R, make(g) { keg(g, [0, 0.16, -0.06], [Math.PI / 2 - 0.15, 0, 0]); } },
  muskets: { mode: 'shoulder', hold: SHOULDER_R, make(g) {
    for (const x of [-0.05, 0, 0.05]) musket(g, [x, 0.05 + Math.abs(x) * 0.4, -0.1], 0.2);
  } },
  blanket_bale: { mode: 'shoulder', hold: SHOULDER_R, make(g) {
    gp(g, 'box', 'blanket', [0.44, 0.24, 0.62], [0, 0.11, -0.16], [0.15, 0, 0]);
    for (const z of [-0.36, 0.04]) gp(g, 'box', 'stroud', [0.45, 0.25, 0.05], [0, 0.11, z], [0.15, 0, 0]);
  } },
  // T-3817: a wooden pail of water, carried by its bail at the side (the Water Works roof: "men
  // with buckets of water were stationed upon the roof", Andreas vol. 2, p. 742). Reconstructed make.
  bucket: { mode: 'hand', hold: HAND_R, make(g) {
    gp(g, 'cyl', 'oak', [0.3, 0.3, 0.3], [0, -0.3, 0]);
    for (const y of [-0.42, -0.2]) gp(g, 'cyl', 'iron', [0.31, 0.022, 0.31], [0, y, 0]);
    gp(g, 'cyl', 'shawl', [0.27, 0.01, 0.27], [0, -0.16, 0]);           // the water, dark under the night sky
    gp(g, 'cyl', 'iron', [0.012, 0.32, 0.012], [0.13, -0.08, 0], [0, 0, 0.42]);
    gp(g, 'cyl', 'iron', [0.012, 0.32, 0.012], [-0.13, -0.08, 0], [0, 0, -0.42]);
  } },
  trunk: { mode: 'drag', hold: DRAG_R, make(g) {
    gp(g, 'box', 'trunkPaint', [0.52, 0.42, 0.8], [0, 0.23, -0.4]);
    gp(g, 'box', 'trunkPaint', [0.54, 0.08, 0.82], [0, 0.46, -0.4]);
    for (const z of [-0.12, -0.68]) gp(g, 'box', 'iron', [0.54, 0.44, 0.03], [0, 0.24, z]);
    gp(g, 'box', 'leather', [0.12, 0.03, 0.04], [0, 0.32, 0.01]);       // the handle the cord is tied to
  } },
});
/** Ground props and wagon loads (not carried). */
const STILL = Object.freeze({
  chair: (g) => {
    gp(g, 'box', 'walnut', [0.42, 0.04, 0.4], [0, 0.45, 0]);
    for (const [x, z] of [[-0.18, -0.17], [0.18, -0.17], [-0.18, 0.17], [0.18, 0.17]]) gp(g, 'box', 'walnut', [0.035, 0.45, 0.035], [x, 0.225, z]);
    gp(g, 'box', 'walnut', [0.42, 0.45, 0.035], [0, 0.68, -0.18]);
  },
  trunk: (g) => { GOODS.trunk.make(g); g.children.forEach((c) => { c.position.z += 0.4; }); },
  bundle: (g) => { gp(g, 'ball', 'calico', [0.5, 0.32, 0.42], [0, 0.15, 0]); },
  shawl_bundle: (g) => { gp(g, 'ball', 'shawl', [0.46, 0.3, 0.36], [0, 0.14, 0]); },
  featherbed: (g) => { gp(g, 'cyl', 'ticking', [0.44, 1.0, 0.44], [0, 0.2, 0], [0, 0, Math.PI / 2]); },
  // T-3553, 1812: the factory's goods piled on the grass, the powder and whiskey kegs, the well
  // in the sally port the muskets went down, and a keg with its head knocked in at the river.
  keg: (g) => { keg(g, [0, 0.22, 0], [0, 0, 0]); },
  keg_staved: (g) => {
    keg(g, [0, 0.22, 0], [0, 0, 0]);
    gp(g, 'cyl', 'dark', [0.3, 0.01, 0.3], [0, 0.445, 0]);                // the open head, the keg empty
    gp(g, 'cyl', 'oak', [0.32, 0.02, 0.32], [0.42, 0.012, 0.1], [0, 0, 0.08]);   // the head knocked in, on the ground
  },
  muskets: (g) => { for (const x of [-0.12, -0.04, 0.04, 0.12]) musket(g, [x, 0.05, 0], 0.02); },
  blanket_bale: (g) => {
    gp(g, 'box', 'blanket', [0.46, 0.26, 0.64], [0, 0.13, 0]);
    for (const z of [-0.2, 0.2]) gp(g, 'box', 'stroud', [0.47, 0.27, 0.05], [0, 0.13, z]);
  },
  bolt: (g) => { gp(g, 'roll', 'cloth1', [0.34, 0.16, 1.05], [0, 0.08, 0]); },
  bolt_blue: (g) => { gp(g, 'roll', 'cloth2', [0.34, 0.16, 1.05], [0, 0.08, 0]); },
  well: (g) => {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      gp(g, 'box', 'oak', [0.34, 0.5, 0.12], [Math.sin(a) * 0.52, 0.25, Math.cos(a) * 0.52], [0, a, 0]);
    }
    gp(g, 'cyl', 'dark', [0.98, 0.02, 0.98], [0, 0.4, 0]);
  },
  // T-3830: the fire department's night (Andreas II, pp. 710-711). A fire plug of the Water
  // Works' cast-iron post kind, its cap off where an engine has taken it; the boards the No. 5's
  // men "tore off the sidewalk and fences" for its fire when its coal gave out, and the coal.
  // Their make is reconstructed (L-1871-firemen-3830).
  hydrant: (g) => {
    gp(g, 'cyl', 'iron', [0.24, 0.7, 0.24], [0, 0.35, 0]);
    gp(g, 'cyl', 'iron', [0.34, 0.06, 0.34], [0, 0.03, 0]);
    gp(g, 'ball', 'iron', [0.26, 0.16, 0.26], [0, 0.71, 0]);
    gp(g, 'cyl', 'iron', [0.11, 0.16, 0.11], [0, 0.5, 0.15], [Math.PI / 2, 0, 0]);   // the nozzle the suction takes
    gp(g, 'cyl', 'brass', [0.13, 0.04, 0.13], [0, 0.5, 0.23], [Math.PI / 2, 0, 0]);
  },
  fence_boards: (g) => {
    const lie = [[0, 0.02, 0, 0.1], [0.12, 0.05, 0.1, -0.25], [-0.1, 0.08, -0.05, 0.4], [0.05, 0.11, 0.05, 1.3], [-0.04, 0.14, 0.12, -0.9]];
    for (const [x, y, z, a] of lie) gp(g, 'box', 'wood', [0.16, 0.025, 1.6], [x, y, z], [0, a, 0]);
    gp(g, 'box', 'oak', [0.1, 0.025, 0.9], [0.4, 0.02, -0.5], [0, 0.6, 0.1]);
  },
  coal: (g) => {
    gp(g, 'lump', 'dark', [0.7, 0.22, 0.55], [0, 0.06, 0]);
    gp(g, 'lump', 'dark', [0.4, 0.16, 0.36], [0.3, 0.08, 0.15]);
  },
  /** A load of a store's dry goods on a wagon bed (bolts and cases), its origin on the bed's top.
   *  T-4171 (PR 2419's leftover: "most of the express wagon's load sits below its bed sides"): the
   *  box's sides stand 0.55 m over the planks (farm-box-master body_m), so the bed is packed to
   *  their top with cases and baled goods, and the bolts and cases go on above them. The packing is
   *  reconstructed (L-1871-fire-night-3814). */
  load_dry_goods: (g) => {
    for (const [z, k] of [[0.55, 'wood'], [-0.2, 'linen'], [-0.95, 'wood']]) {
      gp(g, 'box', k, [0.9, 0.52, 0.72], [0, 0.26, z]);
      if (k === 'wood') for (const x of [-0.46, 0.46]) gp(g, 'box', 'oak', [0.02, 0.5, 0.05], [x, 0.26, z]);   // the case's battens
    }
    gp(g, 'box', 'wood', [0.8, 0.45, 0.6], [0, 0.75, 0.62]);
    gp(g, 'box', 'wood', [0.62, 0.36, 0.5], [0.08, 1.15, 0.6]);
    const rolls = ['cloth1', 'cloth2', 'cloth3', 'linen', 'cloth2', 'cloth1'];
    rolls.forEach((k, i) => gp(g, 'roll', k, [0.3, 0.15, 1.0], [(i % 3 - 1) * 0.3, 0.6 + Math.floor(i / 3) * 0.16, -0.5]));
    gp(g, 'roll', 'cloth3', [0.3, 0.15, 1.0], [0.15, 0.92, -0.45]);
    gp(g, 'roll', 'cloth1', [0.3, 0.15, 1.0], [-0.16, 0.92, -0.55], [0, 0.08, 0]);
  },
  /** T-3917: a powder wagon's load: kegs of gunpowder on the bed, two tiers (Andreas II p. 739:
   *  "several hundred pounds of powder" in "a square box-wagon"). */
  load_powder: (g) => {
    for (let i = 0; i < 6; i++) keg(g, [((i % 3) - 1) * 0.34, 0.2, i < 3 ? 0.45 : -0.05], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 2; i++) keg(g, [(i - 0.5) * 0.34, 0.52, 0.2], [Math.PI / 2, 0, 0]);
  },
  /** A family's goods on a wagon bed: trunks, a bureau, a mattress, bundles, a chair on top.
   *  T-4171: packed up to the box's sides first (boxes, a rolled carpet, bedding), the trunks and
   *  the mattress on them, so the load stands over the sides as a fleeing family's did. */
  load_household: (g) => {
    gp(g, 'box', 'wood', [0.92, 0.34, 0.8], [0, 0.17, 0.55]);
    gp(g, 'cyl', 'calico', [0.3, 0.92, 0.3], [0, 0.15, -1.0], [0, 0, Math.PI / 2]);
    gp(g, 'ball', 'shawl', [0.9, 0.36, 0.5], [0, 0.18, -0.7]);
    gp(g, 'box', 'trunkPaint', [0.5, 0.42, 0.78], [-0.2, 0.55, 0.6]);
    gp(g, 'box', 'leather', [0.42, 0.38, 0.7], [0.24, 0.53, 0.5]);
    gp(g, 'box', 'walnut', [0.85, 0.75, 0.45], [0, 0.375, -0.3]);
    gp(g, 'pad', 'ticking', [0.9, 0.12, 1.8], [0, 0.86, 0.05], [0.03, 0, 0]);
    gp(g, 'ball', 'calico', [0.45, 0.3, 0.4], [-0.2, 1.06, 0.5]);
    gp(g, 'ball', 'shawl', [0.42, 0.28, 0.36], [0.22, 1.05, -0.2]);
    gp(g, 'ball', 'calico', [0.5, 0.3, 0.42], [-0.05, 0.42, -1.05]);
  },
  /** T-4194: a farmer's load of loose hay on the farm-box bed, brought to the Haymarket (the city's
   *  hay market on West Randolph Street, Fulton-Randolph designation report p. 9). Pitched in over the
   *  box's sides and heaped above them, it bulges out over the sides and ends and is crowned by the
   *  last forkfuls; wisps stand out of it and hang from the bulge, as the 1812 stacks' do (T-3401).
   *  How full and how shaped are reconstructed (L-1871-markets-parks-4194). `seed` picks one of a few
   *  shared heaps, `light` the phone's (fewer wisps). */
  load_hay: (g, { seed = 0, light = false } = {}) => {
    const m = new THREE.Mesh(hayLoadGeometry(((seed % HAY_VARIANTS) + HAY_VARIANTS) % HAY_VARIANTS, light), hayMaterial());
    m.name = 'hay-load';
    g.add(m);
  },
});

/* ---------------------------------------------------------------- the hay load (T-4194) */

const HAY_VARIANTS = 4;
/** The heap's section, bottom to crown: [height over the bed, half-width, half-length] (m). The
 *  farm-box body is 1.07 m by 3.05 m with sides 0.55 m over the planks (farm-box-master body_m);
 *  the lowest ring is inside the box, below its sides' top, so no gap shows. A broad, high-
 *  shouldered heap with a flattish, rounded top, the way a load is pitched and trodden down. */
const HAY_SECTION = [[0.30, 0.52, 1.48], [0.52, 0.62, 1.58], [0.74, 0.76, 1.70], [0.94, 0.82, 1.74],
  [1.14, 0.81, 1.70], [1.30, 0.74, 1.60], [1.42, 0.60, 1.44], [1.50, 0.40, 1.16], [1.55, 0.16, 0.70]];
const HAY_AROUND = 30;
/** The stack sheet's tile (assets/textures/camp_1812_pbr/hay_stack/material.json span_m). */
const HAY_SPAN_M = 1.2;
/** The sheet's linear mean (generators/archetypes/haystack.py MATERIALS stack_hay): the colour a
 *  load wears until (or if never) its sheet arrives, never white. */
const HAY_MEAN = [0.212, 0.165, 0.087];
const hayGeometries = new Map();
let hayMat = null;

function hayRandom(seed) {
  let a = (seed * 2654435761 + 0x9e3779b9) >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** The shared hay material: the 1812 stacks' combed-hay sheet when bound (bindHaySheet), the heap's
 *  vertex tones multiplied in; both faces, so a wisp shows from either side. */
function hayMaterial() {
  if (hayMat) return hayMat;
  hayMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide });
  hayMat.name = 'hay_load';
  hayMat.color.setRGB(...HAY_MEAN, THREE.LinearSRGBColorSpace);
  return hayMat;
}

/** Bind the hay sheet's maps (base colour, and its normal where the tier draws one) to every load. */
export function bindHaySheet({ map = null, normalMap = null } = {}) {
  const m = hayMaterial();
  if (map) { m.map = map; m.color.setRGB(1, 1, 1); }
  if (normalMap) { m.normalMap = normalMap; m.normalScale.set(0.8, 0.8); }
  m.needsUpdate = true;
  return m;
}

/**
 * One heap of loose hay in the bed's frame (y up from the planks, +z ahead, the box's middle at the
 * origin): a broad loaf, forkful by forkful, its surface tufted and ragged, its crown a little off
 * the middle; a fringe of hanging tufts round its bulge and over its ends, and tufts and single
 * wisps standing out of its top, so no edge of it reads smooth. About 510 triangles for the heap and
 * 270 for the tufts on a desktop; 375 and 130 on a phone. Built once per variant and shared.
 */
function hayLoadGeometry(variant, light) {
  const key = `${variant}:${light ? 'l' : 'f'}`;
  if (hayGeometries.has(key)) return hayGeometries.get(key);
  const rnd = hayRandom(4194 + variant * 977);
  const pos = [], uv = [], col = [], nrm = [], idx = [];
  const R = HAY_SECTION.length, N = light ? 22 : HAY_AROUND;
  // forkful lumps round the girth and along the length, and the crown's lean
  const lumps = Array.from({ length: 14 }, () => ({ a: rnd() * Math.PI * 2, y: 0.4 + rnd() * 1.15, r: 0.14 + rnd() * 0.2, h: 0.06 + rnd() * 0.1 }));
  const lean = [(rnd() - 0.5) * 0.14, (rnd() - 0.5) * 0.3];
  const full = 0.9 + rnd() * 0.18;             // how high this farmer heaped it
  const tint = rnd();                          // greener new hay or a browner, older cut
  const ph = [rnd() * 6.3, rnd() * 6.3, rnd() * 6.3];
  const ringPts = [];
  for (let r = 0; r < R; r++) {
    const [h0, hw, hl] = HAY_SECTION[r];
    const h = h0 * (r < 2 ? 1 : full), up = r / (R - 1);
    const row = [];
    let arc = 0, prev = null;
    for (let i = 0; i <= N; i++) {
      const a = (i % N) / N * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      // a squared-off loaf in plan (superellipse, exponent 3.2)
      const k = 2 / 3.2, sx = Math.sign(sa) * Math.abs(sa) ** k, sz = Math.sign(ca) * Math.abs(ca) ** k;
      let bump = 0;
      for (const L of lumps) {
        const da = Math.atan2(Math.sin(a - L.a), Math.cos(a - L.a)), dy = h - L.y;
        bump += L.h * Math.exp(-(da * da) / (L.r * L.r * 3) - (dy * dy) / (L.r * L.r));
      }
      // ragged forkfuls: a ripple round the girth and a vertex's own jag (none at the hidden foot)
      const rip = r === 0 ? 0 : 0.035 * Math.sin(a * 7 + ph[0] + r * 1.3) + 0.025 * Math.sin(a * 13 + ph[1] - r * 2.1);
      const jit = r === 0 ? 0 : (rnd() - 0.5) * (r < R - 1 ? 0.11 : 0.06);
      const grow = 1 + (bump + rip + jit) / Math.max(0.3, hw);
      // the front end kept shorter, clear of the team's quarters (the pole runs out from z 1.5)
      const x = sx * hw * grow + lean[0] * up * up;
      const z = sz * hl * (1 + (bump + rip + jit) * 0.5 / hl) * (sz > 0 ? 0.88 : 1) + lean[1] * up * up;
      const y = h + (r > 0 ? (rnd() - 0.5) * 0.09 + 0.04 * Math.sin(a * 5 + ph[2]) : 0) + bump * 0.35;
      if (prev) arc += Math.hypot(x - prev[0], z - prev[2]);
      prev = [x, y, z];
      row.push([x, y, z, arc]);
    }
    ringPts.push(row);
  }
  // the crown: one point, a little off the middle
  const crown = [lean[0] * 1.1, HAY_SECTION[R - 1][0] * full + 0.05, lean[1] * 1.1];
  const tone = (y) => {
    // a sun-bleached crown, the damper, darker hay low in the box; forkful by forkful a little apart
    const t = Math.min(1, Math.max(0, y / 1.6));
    const f = 0.9 + 0.36 * t + (rnd() - 0.5) * 0.16;
    const g = tint < 0.5 ? 1.03 + 0.04 * (1 - t) : 0.97;
    return [f * (tint < 0.5 ? 0.97 : 1.04), f * g, f * (0.88 + 0.1 * t)];
  };
  for (let r = 0; r < R; r++) {
    for (const [x, y, z, arc] of ringPts[r]) {
      pos.push(x, y, z); uv.push(arc / HAY_SPAN_M, -y / HAY_SPAN_M); col.push(...tone(y)); nrm.push(0, 0, 0);
    }
  }
  const W = N + 1;
  for (let r = 0; r < R - 1; r++) for (let i = 0; i < N; i++) {
    const a = r * W + i, b = a + 1, c = a + W, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const ci = pos.length / 3;
  pos.push(...crown); uv.push(0.5, -crown[1] / HAY_SPAN_M); col.push(...tone(crown[1])); nrm.push(0, 0, 0);
  for (let i = 0; i < N; i++) idx.push((R - 1) * W + i, ci, (R - 1) * W + i + 1);
  const heapVerts = pos.length / 3;
  // A tuft: a blade of hay `wid` broad at its root and narrower at its tip, from (bx, by, bz) along
  // (dx, dy, dz) for `len`, its breadth across the girth; lit as the heap's skin there (its normal
  // half outward, half up), so a hanging tuft is not a dark stroke against the sky.
  const tuft = (bx, by, bz, ox, oz, dx, dy, dz, len, wid, c) => {
    const dl = Math.hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl;
    const tx = bx + dx * len, ty = by + dy * len, tz = bz + dz * len;
    const gx = -oz * wid / 2, gz = ox * wid / 2;
    const s = pos.length / 3;
    pos.push(bx - gx, by, bz - gz, bx + gx, by, bz + gz, tx + gx * 0.45, ty, tz + gz * 0.45, tx - gx * 0.45, ty, tz - gz * 0.45);
    const u0 = rnd() * 4, v0 = rnd() * 2;
    uv.push(u0, v0, u0 + wid / HAY_SPAN_M, v0, u0 + wid / HAY_SPAN_M, v0 + len / HAY_SPAN_M, u0, v0 + len / HAY_SPAN_M);
    const nl = Math.hypot(ox * 0.55, 0.85, oz * 0.55);
    for (let v = 0; v < 4; v++) { col.push(c[0] * 1.08, c[1] * 1.08, c[2] * 1.02); nrm.push(ox * 0.55 / nl, 0.85 / nl, oz * 0.55 / nl); }
    // wound so its front face looks out of the heap: a two-sided blade seen from its back has its
    // normal turned in, and would draw dark on the heap's sunny side
    const e1 = [gx * 2, 0, gz * 2], e2 = [tx - gx * 0.45 - (bx - gx), ty - by, tz - gz * 0.45 - (bz - gz)];
    const fx = e1[1] * e2[2] - e1[2] * e2[1], fy = e1[2] * e2[0] - e1[0] * e2[2], fz = e1[0] * e2[1] - e1[1] * e2[0];
    if (fx * ox + fy * 0.3 + fz * oz >= 0) idx.push(s, s + 1, s + 2, s, s + 2, s + 3);
    else idx.push(s, s + 2, s + 1, s, s + 3, s + 2);
  };
  const outward = (x, z) => { const ox = x, oz = z * 0.45, ol = Math.hypot(ox, oz) || 1; return [ox / ol, oz / ol]; };
  const at = (r, i, f, g) => {
    const p0 = ringPts[r][i], p1 = ringPts[r][i + 1], q = ringPts[r + 1][i];
    return [p0[0] + (p1[0] - p0[0]) * f + (q[0] - p0[0]) * g, p0[1] + (p1[1] - p0[1]) * f + (q[1] - p0[1]) * g, p0[2] + (p1[2] - p0[2]) * f + (q[2] - p0[2]) * g];
  };
  // the fringe: tufts hanging all round the bulge and over the ends, broad enough to break its line
  const fringe = light ? 36 : 64;
  for (let w = 0; w < fringe; w++) {
    const r = 2 + Math.floor(rnd() * 2), i = Math.floor((w + rnd() * 0.8) / fringe * N) % N;
    const [bx, by, bz] = at(r, i, rnd(), rnd() * 0.6);
    const [ox, oz] = outward(bx, bz);
    const front = oz > 0.5;
    const len = (0.22 + rnd() * 0.3) * (front ? 0.55 : 1), wid = 0.12 + rnd() * 0.12;
    tuft(bx, by, bz, ox, oz, ox * 0.5 + (rnd() - 0.5) * 0.3, -1, oz * 0.5 + (rnd() - 0.5) * 0.3, len, wid, tone(by));
  }
  // the top: tufts and single wisps standing out of the upper heap, ragged against the sky
  const tops = light ? 28 : 72;
  for (let w = 0; w < tops; w++) {
    const r = 4 + Math.floor(rnd() * (R - 5)), i = Math.floor(rnd() * N);
    const [bx, by, bz] = at(r, i, rnd(), rnd() * 0.8);
    const [ox, oz] = outward(bx, bz);
    const wisp = rnd() < 0.45;
    const len = (wisp ? 0.25 + rnd() * 0.3 : 0.12 + rnd() * 0.18) * (oz > 0.5 ? 0.6 : 1);
    const wid = wisp ? 0.025 + rnd() * 0.03 : 0.1 + rnd() * 0.1;
    tuft(bx, by, bz, ox, oz, ox * 0.7 + (rnd() - 0.5) * 0.6, 0.3 + rnd() * 0.7, oz * 0.7 + (rnd() - 0.5) * 0.6, len, wid, tone(by + 0.2));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  // the heap's own normals from its faces; the tufts keep theirs
  const heap = new THREE.BufferGeometry();
  heap.setAttribute('position', new THREE.Float32BufferAttribute(pos.slice(0, heapVerts * 3), 3));
  heap.setIndex(idx.filter((_, k) => k < (R - 1) * N * 6 + N * 3));
  heap.computeVertexNormals();
  const hn = heap.getAttribute('normal').array;
  for (let k = 0; k < heapVerts * 3; k++) nrm[k] = hn[k];
  heap.dispose();
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setAttribute('_confidence', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3).fill(1), 1));
  geo.computeBoundingSphere();
  geo.userData.hayLoad = true;
  hayGeometries.set(key, geo);
  return geo;
}

/** A carried thing of `kind` (GOODS), or a still one (a ground prop or a wagon load), ready to be
 *  placed; null for a kind there is none of. Its meshes share one geometry and material set;
 *  `light` (the phone's tier) takes the coarser set of round parts (GOODS_SIDES). */
export function createGoods(kind, { still = false, seed = 0, light = false } = {}) {
  const spec = still ? (STILL[kind] ? { make: STILL[kind] } : null) : GOODS[kind];
  if (!spec) return null;
  const g = new THREE.Group();
  g.name = `jaunt-stage-goods:${kind}`;
  goodsLight = !!light;
  try { spec.make(g, { seed, light }); } finally { goodsLight = false; }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}
export const STILL_GOODS = Object.freeze(Object.keys(STILL));

/** The cord a dragged trunk is pulled by: a thin line from the hand to the handle, set each frame
 *  (ten sides at every tier: it is a couple of centimetres thick). */
export function createCord() {
  const p = goodsParts(true), m = new THREE.Mesh(p.cyl, p.mat.cord);
  m.name = 'jaunt-stage-cord';
  m.scale.set(0.012, 1, 0.012);
  return m;
}

/**
 * The doubled mattress a sick man or woman was carried in (Andreas II, p. 734): borne as the
 * bier is (its bed's top at y 0, long along +z), its foot half folded up and over them.
 */
export function createMattress() {
  const g = new THREE.Group();
  g.name = 'jaunt-stage-mattress';
  gp(g, 'box', 'ticking', [0.62, 0.11, 1.95], [0, -0.055, 0]);
  for (const z of [-0.6, 0, 0.6]) gp(g, 'box', 'stripe', [0.63, 0.112, 0.05], [0, -0.055, z]);
  gp(g, 'box', 'ticking', [0.6, 0.1, 0.95], [0, 0.34, -0.45], [0.06, 0, 0]);   // the half folded over
  gp(g, 'box', 'ticking', [0.6, 0.36, 0.1], [0, 0.15, -0.94]);                 // the fold at the foot
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}
