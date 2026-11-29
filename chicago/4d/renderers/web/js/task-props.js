// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * task-props.js — T-3553. The tools people work with (human-tasks.js) and the few things their
 * work stands on the ground: a hoe, a rake, a broom, an axe and its block, a pestle and mortar, a
 * ladle and kettle, a needle's leather, a knife and stave, a scrubbing brush and bucket, a crate,
 * an armful of wood, a pail.
 *
 * A tool is built in its GRIP frame, as human-fight.js builds a weapon: the origin where the right
 * fist (or the left, for a thing held in the left) closes on it, +Y the tool's long axis out of the
 * thumb side of the fist, +Z where the fingers point, +X the way the palm faces. human-fight.js
 * `placeWeapon` lays it in the hand from human-actions.js `gripFrame`. A ground thing is built
 * standing on its own origin, its front toward +Z (the worker). Plain shapes of the period's
 * ordinary kinds, one geometry and material set shared by every copy; their make is reconstructed
 * (liberty L-human-tasks-3553).
 */
import * as THREE from 'three';

const RGB = {
  ash: 0x9a7b55, handle: 0x7a5a3a, oak: 0x6b5338, dark: 0x3b2a1c, iron: 0x3a3a3c, edge: 0x8c8f93,
  straw: 0xb59b5a, bristle: 0x5a4632, leather: 0x6a4428, rag: 0xb7ad97, hide: 0xc9b38c, clay: 0xddd6c8,
  pail: 0x8d6e48, hoop: 0x2e2e2e, water: 0x4e5f66, bark: 0x5b4632, cut: 0xb89a6a, stone: 0x77746c,
  ember: 0x3a1608, meat: 0x8a3a30, cloth: 0x3d3b48, gun: 0x5e3f24, wool: 0x5a4a3c,
};
let shared = null;
function parts() {
  if (shared) return shared;
  const mat = {};
  for (const [k, c] of Object.entries(RGB)) {
    mat[k] = new THREE.MeshStandardMaterial({ color: c, roughness: k === 'iron' || k === 'edge' || k === 'water' ? 0.45 : 0.9,
      metalness: k === 'iron' || k === 'edge' || k === 'hoop' ? 0.5 : 0 });
    mat[k].name = `task_${k}`;
  }
  mat.ember.emissive = new THREE.Color(0x6a1f05); mat.ember.emissiveIntensity = 0.7;
  shared = { mat, box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 10),
    cyl6: new THREE.CylinderGeometry(0.5, 0.5, 1, 6), ball: new THREE.IcosahedronGeometry(0.5, 1),
    cone: new THREE.CylinderGeometry(0.3, 0.5, 1, 10), tube: new THREE.CylinderGeometry(0.5, 0.42, 1, 12, 1, true) };
  return shared;
}
/** One part: `geo` box|cyl|cyl6|ball|cone|tube scaled to (w, h, d), centred at (x, y, z), turned (rx, ry, rz). */
function P(g, geo, mat, [w, h, d], [x, y, z], [rx, ry, rz] = [0, 0, 0]) {
  const p = parts(), m = new THREE.Mesh(p[geo], p.mat[mat]);
  m.scale.set(w, h, d); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  m.castShadow = true; m.receiveShadow = true;
  g.add(m);
  return m;
}
/** A handle along +Y from `y0` to `y1`, `r` thick. */
const handle = (g, y0, y1, r = 0.016, mat = 'ash') => P(g, 'cyl6', mat, [r * 2, y1 - y0, r * 2], [0, (y0 + y1) / 2, 0]);

/** The tools, each built in its grip frame. */
export const TOOLS = Object.freeze({
  // A garden hoe: a 1.4 m ash handle, the right fist near its top, an iron blade at its foot
  // turned back toward the worker (+Z) as a hoe's is.
  hoe(g) { handle(g, -0.18, 1.2); P(g, 'box', 'iron', [0.17, 0.012, 0.13], [0, 1.2, 0.06], [0.3, 0, 0]); },
  // A wooden rake: the handle, and a head across it with its teeth down toward the ground (+Z).
  rake(g) {
    handle(g, -0.18, 1.25);
    P(g, 'box', 'oak', [0.42, 0.035, 0.035], [0, 1.25, 0]);
    for (let i = 0; i < 9; i++) P(g, 'cyl6', 'oak', [0.008, 0.07, 0.008], [-0.18 + i * 0.045, 1.25, 0.04], [Math.PI / 2, 0, 0]);
  },
  // A corn broom: the handle and its flat bundle of straw, bound, at the foot.
  broom(g) {
    handle(g, -0.2, 0.95, 0.014);
    P(g, 'box', 'straw', [0.24, 0.36, 0.06], [0, 1.12, 0]);
    P(g, 'box', 'bark', [0.2, 0.025, 0.065], [0, 0.96, 0]);
    P(g, 'box', 'bark', [0.21, 0.02, 0.065], [0, 1.03, 0]);
  },
  // A felling axe: a 0.8 m handle held at its end, the head with its edge in the line of the swing (+Z).
  axe(g) {
    handle(g, -0.12, 0.72, 0.016, 'handle');
    P(g, 'box', 'iron', [0.04, 0.07, 0.14], [0, 0.7, 0.04]);
    P(g, 'box', 'edge', [0.02, 0.1, 0.03], [0, 0.7, 0.115]);
  },
  // A wooden pestle as long as a man, thick at its foot, hands near its middle.
  pestle(g) { handle(g, -0.38, 0.5, 0.028, 'oak'); P(g, 'cyl', 'oak', [0.085, 0.3, 0.085], [0, 0.65, 0]); },
  // A ladle: an iron bowl on a long handle.
  ladle(g) { handle(g, -0.06, 0.38, 0.009, 'dark'); P(g, 'ball', 'iron', [0.08, 0.05, 0.08], [0, 0.41, 0.02]); },
  // A piece of leather or cloth being stitched, in the left hand.
  leather(g) { P(g, 'box', 'leather', [0.01, 0.16, 0.13], [0.02, 0.06, 0.02]); },
  // A stave being shaved: a long split rod of ash held in the left hand.
  stave(g) { P(g, 'cyl6', 'cut', [0.026, 0.85, 0.026], [0, 0.22, 0]); },
  // A knife, its blade out of the thumb side.
  knife(g) { P(g, 'cyl6', 'dark', [0.022, 0.1, 0.022], [0, 0.0, 0]); P(g, 'box', 'edge', [0.004, 0.13, 0.022], [0, 0.11, 0.004]); },
  // A musket stood on its butt, held by the left hand near the muzzle.
  gun_upright(g) {
    P(g, 'box', 'gun', [0.045, 0.5, 0.09], [0, -1.05, 0]);
    P(g, 'cyl6', 'gun', [0.035, 0.8, 0.035], [0, -0.45, 0]);
    P(g, 'cyl6', 'iron', [0.022, 1.05, 0.022], [0, -0.42, 0.012]);
  },
  // A cleaning rod, worked down the barrel.
  rod(g) { P(g, 'cyl6', 'iron', [0.008, 0.85, 0.008], [0, 0.36, 0]); },
  // A scrubbing brush under the palm, its bristles down (+X, the palm's facing).
  brush(g) { P(g, 'box', 'oak', [0.03, 0.08, 0.18], [0.02, 0, 0]); P(g, 'box', 'bristle', [0.025, 0.075, 0.17], [0.045, 0, 0]); },
  // A hide scraper: an iron blade set in a wooden grip, its edge down.
  scraper(g) { P(g, 'box', 'oak', [0.03, 0.14, 0.05], [0.02, 0, 0]); P(g, 'box', 'edge', [0.012, 0.16, 0.02], [0.045, 0, 0.02]); },
  // A wooden box carried in both hands, the right palm against its side (+X toward its middle).
  crate(g) {
    P(g, 'box', 'oak', [0.38, 0.3, 0.34], [0.19, 0.02, 0.04]);
    P(g, 'box', 'dark', [0.39, 0.02, 0.35], [0.19, 0.12, 0.04]);
  },
  // An armful of split wood across both forearms, along the axis toward the left hand.
  armful(g) {
    for (const [x, z] of [[0.05, -0.02], [0.05, 0.09], [0.13, 0.03], [0.13, 0.14], [0.2, 0.08]]) P(g, 'cyl6', 'bark', [0.09, 0.48, 0.09], [x, 0.2, z]);
  },
  // A wooden pail hanging from the fist by its iron bail.
  pail(g) {
    P(g, 'box', 'hoop', [0.006, 0.006, 0.26], [0, -0.02, 0]);
    for (const s of [-1, 1]) P(g, 'box', 'hoop', [0.006, 0.18, 0.006], [0, -0.1, s * 0.13]);
    P(g, 'tube', 'pail', [0.25, 0.25, 0.25], [0, -0.31, 0]);
    P(g, 'cyl', 'water', [0.23, 0.01, 0.23], [0, -0.21, 0]);
    P(g, 'cyl', 'pail', [0.21, 0.015, 0.21], [0, -0.43, 0]);
    for (const y of [-0.24, -0.38]) P(g, 'tube', 'hoop', [0.255, 0.015, 0.255], [0, y, 0]);
  },
  // A length of harness strap with its buckle, held up in the left hand.
  strap(g) { P(g, 'box', 'leather', [0.005, 0.5, 0.04], [0, 0.2, 0]); P(g, 'box', 'edge', [0.012, 0.04, 0.05], [0, 0.44, 0]); },
  // A rag in the fist.
  rag(g) { P(g, 'ball', 'rag', [0.07, 0.06, 0.08], [0.02, 0, 0.02]); },
  // A coat aired and brushed, laid over the left forearm.
  garment(g) { P(g, 'box', 'wool', [0.42, 0.4, 0.035], [-0.2, 0.1, 0.0]); P(g, 'box', 'wool', [0.05, 0.42, 0.06], [0.0, 0.1, 0.0]); },
  // A clothes brush.
  clothes_brush(g) { P(g, 'box', 'oak', [0.03, 0.06, 0.16], [0.02, 0, 0.03]); P(g, 'box', 'bristle', [0.02, 0.055, 0.15], [0.045, 0, 0.03]); },
  // A cane fishing pole.
  rod_fish(g) { P(g, 'cyl6', 'straw', [0.018, 2.8, 0.018], [0, 1.2, 0]); },
  // A clay pipe: the bowl by the fist, the stem out toward the mouth.
  pipe(g) { P(g, 'cyl6', 'clay', [0.011, 0.24, 0.011], [0, 0.12, 0]); P(g, 'cyl', 'clay', [0.034, 0.05, 0.034], [-0.02, 0.0, 0]); },
  // A wooden bowl on the left palm.
  bowl(g) { P(g, 'tube', 'oak', [0.14, 0.06, 0.14], [0.05, 0.0, 0.02], [0, 0, Math.PI / 2]); P(g, 'cyl', 'cut', [0.12, 0.01, 0.12], [0.06, 0, 0.02], [0, 0, Math.PI / 2]); },
  // A horn or wooden spoon.
  spoon(g) { P(g, 'cyl6', 'oak', [0.012, 0.16, 0.012], [0, 0.06, 0]); P(g, 'ball', 'oak', [0.04, 0.02, 0.05], [0, 0.14, 0.01]); },
});

/** The things the work stands on the ground, each built on its own origin facing +Z. */
export const GROUND = Object.freeze({
  // A chopping block, a round of oak, with split pieces lying by it.
  block(g) {
    P(g, 'cyl', 'oak', [0.44, 0.36, 0.44], [0, 0.18, 0]);
    P(g, 'cyl', 'cut', [0.42, 0.012, 0.42], [0, 0.366, 0]);
    P(g, 'cyl6', 'bark', [0.1, 0.4, 0.1], [0.34, 0.05, 0.1], [0, 0.4, Math.PI / 2]);
    P(g, 'cyl6', 'bark', [0.1, 0.42, 0.1], [0.38, 0.05, -0.08], [0, -0.3, Math.PI / 2]);
  },
  // A mortar hollowed in a log, stood on end.
  mortar(g) { P(g, 'cyl', 'bark', [0.42, 0.55, 0.42], [0, 0.275, 0]); P(g, 'cyl', 'dark', [0.26, 0.012, 0.26], [0, 0.552, 0]); },
  // A kettle on three stones over the embers.
  kettle(g) {
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; P(g, 'ball', 'stone', [0.14, 0.1, 0.14], [Math.sin(a) * 0.17, 0.05, Math.cos(a) * 0.17]); }
    P(g, 'cyl', 'ember', [0.3, 0.02, 0.3], [0, 0.01, 0]);
    P(g, 'cyl', 'iron', [0.34, 0.2, 0.34], [0, 0.2, 0]);
    P(g, 'cyl', 'dark', [0.3, 0.01, 0.3], [0, 0.302, 0]);
  },
  // A wooden bucket.
  bucket(g) { P(g, 'tube', 'pail', [0.27, 0.26, 0.27], [0, 0.13, 0]); P(g, 'cyl', 'water', [0.24, 0.01, 0.24], [0, 0.22, 0]); P(g, 'cyl', 'pail', [0.24, 0.02, 0.24], [0, 0.01, 0]); },
  // A wash tub with linen in the water.
  tub(g) {
    P(g, 'tube', 'pail', [0.66, 0.3, 0.66], [0, 0.15, 0]);
    P(g, 'cyl', 'pail', [0.6, 0.02, 0.6], [0, 0.01, 0]);
    P(g, 'cyl', 'water', [0.62, 0.01, 0.62], [0, 0.25, 0]);
    P(g, 'ball', 'rag', [0.3, 0.06, 0.22], [0.05, 0.26, -0.05]);
  },
  // A deer hide pegged out on the ground.
  hide(g) {
    P(g, 'box', 'hide', [0.72, 0.012, 1.0], [0, 0.006, 0]);
    for (const [x, z] of [[-0.34, -0.48], [0.34, -0.48], [-0.38, 0.44], [0.38, 0.44]]) P(g, 'cyl6', 'oak', [0.02, 0.08, 0.02], [x, 0.03, z]);
  },
  // A board on the ground with the meat or squash being cut.
  board(g) {
    P(g, 'box', 'oak', [0.5, 0.04, 0.3], [0, 0.02, 0]);
    for (const x of [-0.12, 0.02, 0.15]) P(g, 'box', 'meat', [0.1, 0.03, 0.12], [x, 0.055, 0.02]);
  },
});

/** A tool or ground thing of `kind`, ready to be placed, or null for a kind there is none of. */
export function createTaskThing(kind, { ground = false } = {}) {
  const make = (ground ? GROUND : TOOLS)[kind];
  if (!make) return null;
  const g = new THREE.Group();
  g.name = `task-${ground ? 'ground' : 'tool'}:${kind}`;
  make(g);
  g.userData.fightWeapon = 'task';
  return g;
}

const basis = new THREE.Matrix4(), inv = new THREE.Matrix4(), S = new THREE.Vector3();
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
/**
 * Lay a tool in the hand whose grip is `frame` (human-actions.js gripFrame: world `pos`, `a` out
 * of the thumb side, `f` along the fingers, `p` the palm's facing, `scale`), under its parent's
 * own transform: +X the palm's facing, +Y out of the thumb side, +Z along the fingers.
 */
export function placeTool(group, frame) {
  if (!group || !frame) return;
  X.copy(frame.p); Y.copy(frame.a); Z.copy(frame.f);
  basis.makeBasis(X, Y, Z).setPosition(frame.pos).scale(S.setScalar(frame.scale || 1));
  const parent = group.parent;
  if (parent) { parent.updateWorldMatrix(true, false); basis.premultiply(inv.copy(parent.matrixWorld).invert()); }
  basis.decompose(group.position, group.quaternion, group.scale);
}
