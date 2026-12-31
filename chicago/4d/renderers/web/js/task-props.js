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
 *
 * The owner, 2026-11-29: *"their brooms disappear into the ground if people are working the tools
 * they are using should be photographic match and they should not disappear while using it"*. The
 * long-handled tools (a broom, a hoe, a rake) are built from their HEAD instead: the origin where
 * the handle's line starts, +Y up the handle toward the hands, `LONG_TOOLS[kind].contact` the point
 * of the head that meets the ground; `lineFrame` lays one between a head on the ground and the
 * upper fist, so the head stands on the ground and both hands are on its handle. The broom is the
 * flat-sewn corn broom of the period's photographs (Lewis Hine's mill sweepers, 1912, and the
 * Midvale works, 1914; Library of Congress 2018676934 and 92522617): a long thin turned handle, a
 * long fan of broomcorn wider at its foot than at its shoulder, sewn through in rows of twine
 * below a bound shoulder, the fibres ragged at their ends.
 * The things carried (a box, an armful of wood, a pail) are made in `HAUL` with their piles, so a
 * box is taken up off a pile and set down on one, never out of nothing (humans.js).
 */
import * as THREE from 'three';
import { paintedOnce } from './canvas-release.js'; // T-4036: the canvas goes once uploaded, on a phone

const RGB = {
  ash: 0x9a7b55, handle: 0x7a5a3a, oak: 0x6b5338, dark: 0x3b2a1c, iron: 0x3a3a3c, edge: 0x8c8f93,
  straw: 0xb59b5a, bristle: 0x5a4632, leather: 0x6a4428, rag: 0xb7ad97, hide: 0xc9b38c, clay: 0xddd6c8,
  pail: 0x8d6e48, hoop: 0x2e2e2e, water: 0x4e5f66, bark: 0x5b4632, cut: 0xb89a6a, stone: 0x77746c,
  ember: 0x3a1608, meat: 0x8a3a30, cloth: 0x3d3b48, gun: 0x5e3f24, wool: 0x5a4a3c,
  // T-4023: the 1871 trades' things: common red brick and its lime mortar, soft coal, sacking, newsprint,
  // a willow basket, a woollen rug.
  brick: 0x8e4632, mortar: 0xb9b3a5, coal: 0x1d1d20, sacking: 0xa48e64, paper: 0xd6cfbb, wicker: 0x9a7843, rug: 0x5e2626,
  // and the builders' sand and the elevators' spilled grain (wheat).
  sand: 0xb39a6c, grain: 0x9c7f45,
  // T-4390: a counter cloth's bleached cotton and an admission ticket's card.
  linen: 0xe4e0d4, ticket: 0xd9a441,
  // T-3553: a marbles ring chalked on the walk.
  chalk: 0xe2ddcf,
  // T-3553 (2026-12-11): the other games: a rubber ball, iron jackstones, a turned top, a hemp rope.
  rubber: 0x8a2f24, jackiron: 0x5d5f63, toppaint: 0x2f4f7a, hemp: 0xb9a57c,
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
  // Broomcorn and plank, drawn once: the straw's fibres run along the head; a box's boards across it.
  const tex = (draw, w, h) => {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = paintedOnce(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  };
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const straw = tex((g, w, h) => {
    g.fillStyle = '#b39a5e'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 520; i++) {
      const x = rnd() * w, l = 0.4 + 0.6 * rnd(), y = rnd() * h * (1 - l);
      const t = rnd();
      g.strokeStyle = t < 0.2 ? 'rgba(120,96,52,0.8)' : t < 0.35 ? 'rgba(150,128,70,0.7)' : t < 0.45 ? 'rgba(128,118,70,0.6)' : 'rgba(214,190,128,0.55)';
      g.lineWidth = 0.6 + rnd() * 1.1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 3, y + l * h); g.stroke();
    }
  }, 128, 256);
  const plank = tex((g, w, h) => {
    g.fillStyle = '#8a6a44'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { g.strokeStyle = `rgba(${70 + rnd() * 40},${48 + rnd() * 30},${26 + rnd() * 20},0.35)`; g.lineWidth = 0.5 + rnd(); const y = rnd() * h; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + (rnd() - 0.5) * 4, w * 0.7, y + (rnd() - 0.5) * 4, w, y + (rnd() - 0.5) * 3); g.stroke(); }
    g.fillStyle = 'rgba(40,26,14,0.75)'; for (const y of [0, h / 3, (2 * h) / 3]) g.fillRect(0, y, w, 2);
  }, 128, 128);
  mat.broomcorn = new THREE.MeshStandardMaterial({ color: 0xffffff, map: straw, roughness: 0.95, side: THREE.DoubleSide });
  if (!straw) mat.broomcorn.color.set(0xb59b5a);
  mat.broomcorn.name = 'task_broomcorn';
  mat.plank = new THREE.MeshStandardMaterial({ color: 0xffffff, map: plank, roughness: 0.9 });
  if (!plank) mat.plank.color.set(0x8a6a44);
  mat.plank.name = 'task_plank';
  // T-4023: common brick laid in running bond with its lime joints, drawn once, so a wall's courses or a
  // hod's stack of bricks is one box (one draw) and not a box a brick.
  const bricks = tex((g, w, h) => {
    g.fillStyle = '#b8b1a2'; g.fillRect(0, 0, w, h);
    const rows = 8, cols = 4, bh = h / rows, bw = w / cols;
    for (let r = 0; r < rows; r++) for (let c = -1; c <= cols; c++) {
      const x = c * bw + (r % 2 ? bw / 2 : 0), t = rnd();
      g.fillStyle = `rgb(${120 + t * 34},${52 + t * 18},${36 + t * 12})`;
      g.fillRect(x + 1.5, r * bh + 1.5, bw - 3, bh - 3);
    }
  }, 128, 128);
  mat.brickwall = new THREE.MeshStandardMaterial({ color: 0xffffff, map: bricks, roughness: 0.92 });
  if (!bricks) mat.brickwall.color.set(0x8e4632);
  mat.brickwall.name = 'task_brickwall';
  // A single shared curved side in both tiers. Paint the willow on first
  // use so people carrying other tools never allocate a basket texture.
  let weave;
  Object.defineProperty(mat, 'weave', { get() {
    if (weave) return weave;
    const map = tex((g, w, h) => {
      g.fillStyle = '#6e4b29'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 4) for (let x = y % 8 ? -8 : 0; x < w; x += 16) {
        const reed = 136 + ((x * 13 + y * 29) & 31);
        g.fillStyle = `rgb(${reed},${reed - 34},${reed - 80})`;
        g.fillRect(x, y, 15, 3);
        g.fillStyle = '#cea46b'; g.fillRect(x + 3, y, 9, 1);
        g.fillStyle = '#87623f'; g.fillRect(x, y + 1, 2, 2);
      }
      g.fillStyle = '#9d713e'; g.fillRect(0, 0, w, 3);
      g.fillStyle = '#d4ac72'; g.fillRect(0, 0, w, 1);
    }, 256, 64);
    weave = new THREE.MeshStandardMaterial({ color: map ? 0xffffff : RGB.wicker, map, roughness: 0.9 });
    weave.name = 'task_weave';
    return weave;
  } });
  mat.twine = new THREE.MeshStandardMaterial({ color: 0x3f3a30, roughness: 0.9 }); mat.twine.name = 'task_twine';
  mat.turned = new THREE.MeshStandardMaterial({ color: 0xa88a5f, roughness: 0.55 }); mat.turned.name = 'task_turned';
  const set = (t) => {
    const n = ROUND_SIDES[t];
    return { mat, box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, n.cyl),
      cyl6: new THREE.CylinderGeometry(0.5, 0.5, 1, n.cyl6), ball: new THREE.IcosahedronGeometry(0.5, n.ball),
      cone: new THREE.CylinderGeometry(0.3, 0.5, 1, n.cyl), tube: new THREE.CylinderGeometry(0.5, 0.42, 1, n.tube, 1, true), lump: null };
  };
  shared = { mat, fine: set('fine'), light: set('light') };
  shared.fine.lump = shared.light.lump = shared.light.ball;
  return shared;
}
/**
 * The 1871 smooth sweep (2026-12-20, the owner: "anything that's supposed to be rounded and is
 * faceted blocky"): a pail, a keg, a chopping block or a kettle two metres off read as a ten- or
 * twelve-sided prism, a handle as a hexagonal stick and a sack as a polyhedron. Full and Balanced
 * draw their round parts with these sides (`cyl6`, the thin handles and sticks, with 8; `ball`
 * divided three times, its bounds the once-divided ball's; a ball under BALL_SMALL_M across, a
 * marble, a ladle's bowl, a rag in the fist, keeps the coarse one, and a `lump`, a heap of coal or
 * sand or rubble, a hearth's stones, a wet rag, is the coarse ball at every tier: it is not round
 * in life); Light (a phone's) keeps the counts they had, so a phone draws nothing more. Smooth
 * normals throughout; the same shapes and sizes at every tier.
 */
const ROUND_SIDES = Object.freeze({
  fine: Object.freeze({ cyl: 20, cyl6: 8, tube: 24, ball: 3 }),
  light: Object.freeze({ cyl: 10, cyl6: 6, tube: 12, ball: 1 }),
});
const BALL_SMALL_M = 0.1;
let buildLight = false;   // set while a thing is made for the Light tier (createTaskThing, createPile)
const lightly = (light, make) => { buildLight = !!light; try { return make(); } finally { buildLight = false; } };
/** One part: `geo` box|cyl|cyl6|ball|lump|cone|tube scaled to (w, h, d), centred at (x, y, z), turned (rx, ry, rz). */
function P(g, geo, mat, [w, h, d], [x, y, z], [rx, ry, rz] = [0, 0, 0]) {
  const all = parts(), p = buildLight || (geo === 'ball' && Math.max(w, h, d) < BALL_SMALL_M) ? all.light : all.fine, m = new THREE.Mesh(p[geo], p.mat[mat]);
  m.scale.set(w, h, d); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  m.castShadow = true; m.receiveShadow = true;
  g.add(m);
  return m;
}
/** A handle along +Y from `y0` to `y1`, `r` thick. */
const handle = (g, y0, y1, r = 0.016, mat = 'ash') => P(g, 'cyl6', mat, [r * 2, y1 - y0, r * 2], [0, (y0 + y1) / 2, 0]);

/**
 * A flat fan of fibres from `y0` (width `w0`, thickness `t0`) up to `y1` (`w1`, `t1`), its two
 * faces, its edges and its foot, the foot's fibres `ragged` metres uneven (the longest at y0).
 */
function fan(mat, { y0, y1, w0, w1, t0, t1, ragged = 0, v0 = 0, v1 = 1, cols = 14, rows = 6 }) {
  const pos = [], uv = [], idx = [];
  let r = 11;
  const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  const foot = Array.from({ length: cols + 1 }, (_, i) => (i === 0 || i === cols ? 0.6 : 1) * ragged * rnd() * rnd());
  const at = (i, j) => {
    const t = j / rows, y = y0 + (y1 - y0) * t, w = w0 + (w1 - w0) * t, th = t0 + (t1 - t0) * t;
    const x = (i / cols - 0.5) * w;
    // The face bellies a little across its width, as a sewn broom's does.
    const belly = 1 - Math.pow(2 * i / cols - 1, 2) * 0.55;
    return [x, j === 0 ? y + foot[i] : y, th * 0.5 * belly];
  };
  for (const side of [1, -1]) {
    const base = pos.length / 3;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      const [x, y, z] = at(i, j); pos.push(x, y, z * side); uv.push(i / cols, v0 + (v1 - v0) * (j / rows));
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const a = base + j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
      if (side > 0) idx.push(a, b, d, a, d, c); else idx.push(a, d, b, a, c, d);
    }
  }
  // The two edges and the foot, closing the faces.
  const n = (cols + 1) * (rows + 1);
  for (const i of [0, cols]) for (let j = 0; j < rows; j++) { const a = j * (cols + 1) + i, c = a + cols + 1; idx.push(a, c, a + n, c, c + n, a + n); }
  for (let i = 0; i < cols; i++) idx.push(i, i + n, i + 1, i + 1, i + n, i + 1 + n);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true;
  return m;
}

/** The tools, each built in its grip frame (the long-handled ones from their head: LONG_TOOLS). */
export const TOOLS = Object.freeze({
  // A garden hoe, built from its head (LONG_TOOLS): a 1.45 m ash handle up +Y, the iron blade on a
  // short neck turned back toward the worker (-Z), its edge the point that meets the ground.
  hoe(g) {
    handle(g, 0, 1.45, 0.016);
    P(g, 'cyl6', 'iron', [0.012, 0.09, 0.012], [0, -0.005, -0.04], [-1.0, 0, 0]);
    P(g, 'box', 'iron', [0.17, 0.11, 0.005], [0, -0.012, -0.11], [-0.25, 0, 0]);
    P(g, 'box', 'edge', [0.17, 0.012, 0.006], [0, -0.012, -0.165], [-0.25, 0, 0]);
  },
  // A wooden garden rake: the handle up +Y, a head bar across it, and its teeth turned down and
  // back toward the worker (-Z), their points meeting the ground.
  rake(g) {
    handle(g, 0, 1.5, 0.016);
    P(g, 'box', 'oak', [0.44, 0.04, 0.035], [0, 0, 0]);
    for (const x of [-0.12, 0.12]) P(g, 'cyl6', 'oak', [0.012, 0.2, 0.012], [x * 0.55, 0.08, 0], [0, 0, x > 0 ? 0.55 : -0.55]);
    for (let i = 0; i < 12; i++) P(g, 'cyl6', 'oak', [0.009, 0.085, 0.009], [-0.198 + i * 0.036, 0, -0.045], [Math.PI / 2, 0, 0]);
  },
  // The corn broom of the period's photographs, built from its head: the fibres' ends at the
  // origin, the fan of broomcorn 0.46 m up to a bound shoulder, sewn through in three rows, and a
  // thin turned handle on up to 1.42 m. The fan's lower part is its own group (`userData.flex`),
  // which humans.js leans as the head is dragged, as the fibres bend on the ground.
  broom(g) {
    const p = parts();
    const flex = new THREE.Group(); flex.name = 'broom-flex'; flex.matrixAutoUpdate = false;
    const upper = new THREE.Group(); upper.name = 'broom-upper';
    g.add(flex, upper);
    flex.add(fan(p.mat.broomcorn, { y0: 0, y1: 0.24, w0: 0.34, w1: 0.27, t0: 0.034, t1: 0.05, ragged: 0.03, v0: 0, v1: 0.52 }));
    upper.add(fan(p.mat.broomcorn, { y0: 0.24, y1: 0.47, w0: 0.27, w1: 0.07, t0: 0.05, t1: 0.05, v0: 0.52, v1: 1 }));
    for (const [y, w] of [[0.27, 0.252], [0.315, 0.205], [0.36, 0.158]]) P(upper, 'box', 'twine', [w + 0.004, 0.009, 0.056], [0, y, 0]);
    P(upper, 'cyl', 'twine', [0.062, 0.05, 0.062], [0, 0.455, 0]);
    P(upper, 'cyl', 'iron', [0.05, 0.014, 0.05], [0, 0.488, 0]);
    handle(upper, 0.46, 1.42, 0.0135, 'turned');
    P(upper, 'cyl6', 'turned', [0.03, 0.02, 0.03], [0, 1.42, 0]);
    g.userData.flex = flex;
  },
  // A felling axe: a 0.8 m handle held at its end, the head with its edge in the line of the swing (+Z).
  axe(g) {
    handle(g, -0.12, 0.72, 0.016, 'handle');
    P(g, 'box', 'iron', [0.04, 0.07, 0.14], [0, 0.7, 0.04]);
    P(g, 'box', 'edge', [0.02, 0.1, 0.03], [0, 0.7, 0.115]);
  },
  // A wooden pestle as long as a man, thick at its foot, hands near its middle.
  // T-3553: its shaft worked down to a hand's grip, 4 cm through (at 5.6 cm the fingers met it before they closed round it).
  pestle(g) { handle(g, -0.38, 0.5, 0.02, 'oak'); P(g, 'cyl', 'oak', [0.085, 0.3, 0.085], [0, 0.65, 0]); },
  // A ladle: an iron bowl on a long handle.
  ladle(g) { handle(g, -0.06, 0.38, 0.009, 'dark'); P(g, 'ball', 'iron', [0.08, 0.05, 0.08], [0, 0.41, 0.02]); },
  // T-3553: a hearth ladle, its handle long enough to stir the kettle standing (a woman in a full skirt).
  ladle_long(g) { handle(g, -0.02, 0.64, 0.009, 'dark'); P(g, 'ball', 'iron', [0.08, 0.05, 0.08], [0, 0.67, 0.02]); },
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
  // T-4317 (H32): a smith's tongs, held by its reins in the fist (the reins up +Y to the rivet),
  // the jaws beyond it closed on a short bar still dull red from the fire.
  tongs(g) {
    for (const x of [-0.008, 0.008]) P(g, 'cyl6', 'iron', [0.012, 0.44, 0.012], [x, 0.13, 0]);
    P(g, 'cyl', 'dark', [0.03, 0.02, 0.03], [0, 0.35, 0], [0, 0, Math.PI / 2]);
    for (const x of [-0.012, 0.012]) P(g, 'box', 'dark', [0.012, 0.1, 0.02], [x, 0.4, 0]);
    P(g, 'box', 'ember', [0.028, 0.028, 0.16], [0, 0.45, 0.03]);
  },
  // A cleaning rod, worked down the barrel.
  rod(g) { P(g, 'cyl6', 'iron', [0.008, 0.85, 0.008], [0, 0.36, 0]); },
  // A scrubbing brush under the palm, its bristles down (+X, the palm's facing).
  brush(g) { P(g, 'box', 'oak', [0.03, 0.08, 0.18], [0.02, 0, 0]); P(g, 'box', 'bristle', [0.025, 0.075, 0.17], [0.045, 0, 0]); },
  // A hide scraper: an iron blade set in a wooden grip, its edge down.
  scraper(g) { P(g, 'box', 'oak', [0.03, 0.14, 0.05], [0.02, 0, 0]); P(g, 'box', 'edge', [0.012, 0.16, 0.02], [0.045, 0, 0.02]); },
  // A wooden box of goods, built about its own middle (+X across the body, +Y up, +Z ahead): held
  // before the body between the two palms (humans.js), stacked on its pile (HAUL).
  crate(g) {
    const [w, h, d] = HAUL.crate.size;
    P(g, 'box', 'plank', [w, h, d], [0, 0, 0]);
    for (const x of [-1, 1]) P(g, 'box', 'dark', [0.012, h + 0.004, d + 0.004], [x * (w / 2 - 0.004), 0, 0]);
    P(g, 'box', 'dark', [w + 0.006, 0.014, d + 0.006], [0, h / 2 - 0.004, 0]);
  },
  // An armful of split wood across both forearms: five pieces along the arms' line (+X).
  armful(g) {
    for (const [y, z, r] of [[-0.05, -0.05, 0.2], [-0.05, 0.05, -0.4], [0.03, -0.075, 1.1], [0.03, 0.02, 0.3], [0.1, -0.025, -0.9]]) {
      P(g, 'cyl6', 'bark', [0.09, 0.5, 0.09], [0, y, z], [r, 0, Math.PI / 2]);
      P(g, 'cyl6', 'cut', [0.086, 0.004, 0.086], [0.25, y, z], [r, 0, Math.PI / 2]);
    }
  },
  // A wooden pail hanging from the fist by its iron bail (origin at the fist, the pail below it).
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
  // T-4390: a counter cloth, folded once, flat under the palm; an admission ticket held out by its end; a
  // small packet in white paper, folded over at the top.
  cloth(g) {
    P(g, 'box', 'linen', [0.01, 0.23, 0.2], [0.021, 0.015, 0.045]);
    P(g, 'box', 'linen', [0.008, 0.17, 0.15], [0.013, -0.03, 0.06], [0.25, 0, 0]);
    P(g, 'ball', 'linen', [0.03, 0.12, 0.07], [0.012, 0.075, 0.12]);
  },
  ticket(g) { P(g, 'box', 'ticket', [0.0015, 0.03, 0.062], [0.018, 0.02, 0.085]); },
  packet(g) {
    P(g, 'box', 'paper', [0.05, 0.1, 0.085], [0.045, 0.02, 0.05]);
    P(g, 'box', 'paper', [0.056, 0.018, 0.05], [0.045, 0.075, 0.05]);
  },
  // A coat aired and brushed, laid over the left forearm.
  garment(g) { P(g, 'box', 'wool', [0.42, 0.4, 0.035], [-0.2, 0.1, 0.0]); P(g, 'box', 'wool', [0.05, 0.42, 0.06], [0.0, 0.1, 0.0]); },
  // A clothes brush.
  clothes_brush(g) { P(g, 'box', 'oak', [0.03, 0.06, 0.16], [0.02, 0, 0.03]); P(g, 'box', 'bristle', [0.02, 0.055, 0.15], [0.045, 0, 0.03]); },
  // T-4023: a carpenter's handsaw: the wooden handle in the fist, the tapering steel blade out ahead of it.
  handsaw(g) {
    P(g, 'box', 'oak', [0.03, 0.12, 0.07], [0, 0.02, 0.01]);
    P(g, 'box', 'edge', [0.002, 0.6, 0.11], [0, 0.38, -0.01]);
    P(g, 'box', 'edge', [0.002, 0.2, 0.05], [0, 0.6, 0.02], [0.18, 0, 0]);
  },
  // A claw hammer: a hickory handle up out of the thumb side, the iron head across its end.
  hammer(g) {
    handle(g, -0.06, 0.28, 0.013, 'ash');
    P(g, 'box', 'iron', [0.03, 0.03, 0.12], [0, 0.29, 0.01]);
    P(g, 'cyl6', 'iron', [0.032, 0.02, 0.032], [0, 0.29, 0.07], [Math.PI / 2, 0, 0]);
  },
  // A bricklayer's trowel: a wooden grip, the iron shank and the pointed blade flat ahead of it.
  trowel(g) {
    P(g, 'cyl6', 'oak', [0.028, 0.11, 0.028], [0, 0.0, 0]);
    P(g, 'box', 'iron', [0.008, 0.05, 0.008], [0, 0.08, -0.01]);
    P(g, 'box', 'edge', [0.11, 0.2, 0.004], [0, 0.18, -0.02]);
  },
  // T-3553: a garden hand trowel, as the period's seed and tool catalogues draw it: a turned ash
  // grip, a short iron neck and a dished, pointed blade out ahead of the thumb side (+Y), its point
  // put into the soil.
  hand_trowel(g) {
    P(g, 'cyl6', 'ash', [0.03, 0.12, 0.03], [0, 0.0, 0]);
    P(g, 'cyl6', 'iron', [0.012, 0.05, 0.012], [0, 0.085, 0]);
    P(g, 'box', 'edge', [0.07, 0.11, 0.005], [0, 0.16, 0.004], [0.1, 0, 0]);
    P(g, 'box', 'edge', [0.04, 0.05, 0.005], [0, 0.235, 0.01], [0.1, 0, 0]);
    P(g, 'box', 'edge', [0.005, 0.12, 0.014], [0.034, 0.17, 0.0]);
    P(g, 'box', 'edge', [0.005, 0.12, 0.014], [-0.034, 0.17, 0.0]);
  },
  // A brick held in the left hand, its face down under the palm.
  brick(g) { P(g, 'box', 'brick', [0.065, 0.1, 0.2], [0.035, 0.02, 0.02]); },
  // A newsboy's bundle of papers under the arm, folded.
  bundle(g) { P(g, 'box', 'paper', [0.06, 0.3, 0.24], [0.04, 0.0, 0.06]); P(g, 'box', 'cloth', [0.062, 0.02, 0.245], [0.04, 0.0, 0.06]); },
  // The one paper held up, open to its front page.
  paper(g) { P(g, 'box', 'paper', [0.004, 0.36, 0.26], [0.0, 0.16, 0.02]); P(g, 'box', 'cloth', [0.005, 0.05, 0.22], [0.0, 0.3, 0.02]); },
  // T-3553 (Kevin 2026-12-11): the jackstones' little rubber ball in the fist; a top's wound cord,
  // hanging from the fingers; a skipping rope's turned wooden handle (the rope itself: createRope).
  jack_ball(g) { P(g, 'ball', 'rubber', [0.034, 0.034, 0.034], [0.02, 0, 0.03]); },
  cord(g) { P(g, 'cyl6', 'hemp', [0.004, 0.42, 0.004], [0.01, -0.19, 0.02]); },
  rope_handle(g) { P(g, 'cyl6', 'turned', [0.024, 0.12, 0.024], [0, 0.0, 0]); },
  // A pedlar's willow basket hanging from the fist by its handle, a cloth over the wares.
  basket(g) {
    // The willow bail passes through the fist at the origin along +Z.
    // Its two legs descend from the grip ends to the rim, 14 cm below.
    const r = TOOL_GIRTH.basket;
    P(g, 'cyl6', 'wicker', [2*r, .202, 2*r], [0, 0, 0], [Math.PI/2, 0, 0]);
    for (const s of [-1, 1]) P(g, 'cyl6', 'wicker', [2*r, .168, 2*r], [0, -.072, s*.134], [-s*.475, 0, 0]);
    P(g, 'tube', 'weave', [.3, .2, .34], [0, -.24, 0]);
    P(g, 'cyl', 'wicker', [.26, .014, .29], [0, -.334, 0]);
    P(g, 'cyl', 'rag', [.287, .018, .327], [0, -.15, 0]);
  },
  // A rug beater: a cane handle and a flat loop of cane at its end.
  beater(g) {
    handle(g, -0.06, 0.42, 0.011, 'straw');
    P(g, 'tube', 'straw', [0.2, 0.02, 0.24], [0, 0.56, 0], [Math.PI / 2, 0, 0]);
  },
  // A long-handled shovel, built from its head (LONG_TOOLS): the blade's point at the bottom, the iron
  // blade up to the socket, an ash handle on up to its D grip.
  shovel(g) {
    P(g, 'box', 'iron', [0.24, 0.3, 0.012], [0, 0.15, 0], [0.12, 0, 0]);
    P(g, 'box', 'iron', [0.03, 0.12, 0.03], [0, 0.34, 0.012]);
    handle(g, 0.36, 1.2, 0.017, 'ash');
    P(g, 'box', 'ash', [0.12, 0.02, 0.025], [0, 1.24, 0]);
    for (const s of [-1, 1]) P(g, 'box', 'ash', [0.015, 0.06, 0.022], [s * 0.05, 1.21, 0]);
  },
  // T-4023: a hod: the open wooden trough of bricks a hod carrier bore on his shoulder, on its pole,
  // built from the fist that holds the pole (+Y up the pole to the trough over the shoulder).
  hod(g) {
    handle(g, -0.02, 0.24, 0.016, 'ash');
    P(g, 'box', 'oak', [0.2, 0.018, 0.44], [0, 0.28, -0.05], [0.6, 0, 0]);
    for (const s of [-1, 1]) P(g, 'box', 'oak', [0.018, 0.16, 0.44], [s * 0.1, 0.34, -0.08], [0.6, 0, 0]);
    P(g, 'box', 'brickwall', [0.17, 0.12, 0.36], [0, 0.36, -0.1], [0.6, 0, 0]);
  },
  // The things hauled pile to pile (HAUL), each about its own middle: a stack of bricks, a sack of
  // grain, a keg stood on end, an armful of boards.
  bricks(g) { P(g, 'box', 'brickwall', HAUL.bricks.size, [0, 0, 0]); },
  // T-1407: a rough stone for a pier's crib, as much as one man carries.
  stone(g) {
    const [w, h, d] = HAUL.stone.size;
    P(g, 'lump', 'stone', [w * 1.1, h * 1.15, d * 1.1], [0, 0, 0]);
    P(g, 'box', 'stone', [w * 0.8, h * 0.8, d * 0.75], [0, 0, 0], [0.06, 0.2, -0.05]);
  },
  sack(g) {
    const [w, h, d] = HAUL.sack.size;
    P(g, 'ball', 'sacking', [w, h, d], [0, 0, 0]);
    P(g, 'box', 'sacking', [w * 0.86, h * 0.6, d * 0.8], [0, 0, 0]);
    P(g, 'cyl6', 'twine', [0.05, 0.04, 0.05], [w * 0.5, 0, 0], [0, 0, Math.PI / 2]);
  },
  keg(g) {
    const [w, h] = HAUL.keg.size;
    P(g, 'cyl', 'oak', [w * 0.92, h, w * 0.92], [0, 0, 0]);
    P(g, 'cyl', 'oak', [w, h * 0.5, w], [0, 0, 0]);
    for (const y of [-0.38, 0.38]) P(g, 'tube', 'hoop', [w * 0.96, 0.03, w * 0.96], [0, y * h, 0]);
  },
  boards(g) { P(g, 'box', 'plank', HAUL.boards.size, [0, 0, 0]); },
  // A cane fishing pole.
  rod_fish(g) { P(g, 'cyl6', 'straw', [0.018, 2.8, 0.018], [0, 1.2, 0]); },
  // A clay pipe: the bowl by the fist, the stem out toward the mouth.
  pipe(g) { P(g, 'cyl6', 'clay', [0.011, 0.24, 0.011], [0, 0.12, 0]); P(g, 'cyl', 'clay', [0.034, 0.05, 0.034], [-0.02, 0.0, 0]); },
  // A wooden bowl on the left palm.
  bowl(g) { P(g, 'tube', 'oak', [0.14, 0.06, 0.14], [0.05, 0.0, 0.02], [0, 0, Math.PI / 2]); P(g, 'cyl', 'cut', [0.12, 0.01, 0.12], [0.06, 0, 0.02], [0, 0, Math.PI / 2]); },
  // A horn or wooden spoon.
  spoon(g) { P(g, 'cyl6', 'oak', [0.012, 0.16, 0.012], [0, 0.06, 0]); P(g, 'ball', 'oak', [0.04, 0.02, 0.05], [0, 0.14, 0.01]); },
});

/**
 * The long-handled tools, built from their head (see the head of this file): `contact` the point of
 * the head that meets the ground (tool frame), `end` the handle's end up +Y, `low` the lowest the
 * lower hand goes on the handle (above the head), `gap` how far below the upper hand the lower one
 * may be [nearest, furthest].
 */
/**
 * T-4307 (People H21): the radius of each tool's handle where a fist closes round it (metres; the
 * `handle` sticks above), so the fingers close on the handle as
 * drawn (human-actions.js gripShape `girth`), not on a usual broom's.
 */
export const TOOL_GIRTH = Object.freeze({ hoe: 0.016, rake: 0.016, broom: 0.0135, axe: 0.016, pestle: 0.02, ladle: 0.009, ladle_long: 0.009,
  hammer: 0.013, beater: 0.011, shovel: 0.017, hod: 0.016, basket: 0.006 });
export const LONG_TOOLS = Object.freeze({
  broom: Object.freeze({ contact: [0, 0, 0], end: 1.42, low: 0.56, gap: [0.24, 0.6] }),
  hoe: Object.freeze({ contact: [0, -0.012, -0.168], end: 1.45, low: 0.3, gap: [0.3, 0.7] }),
  rake: Object.freeze({ contact: [0, -0.002, -0.088], end: 1.5, low: 0.3, gap: [0.3, 0.7] }),
  shovel: Object.freeze({ contact: [0, 0, 0], end: 1.24, low: 0.5, gap: [0.35, 0.7] }),
});

const LX = new THREE.Vector3(), LY = new THREE.Vector3(), LZ = new THREE.Vector3(), LUP = new THREE.Vector3(0, 1, 0), LC = new THREE.Vector3();
/**
 * The frame of a long tool (LONG_TOOLS) whose head meets the ground at `head` (world) and whose handle
 * runs up toward `top` (world): `origin`, and the axes `x` (the head's width, level), `y` (up the
 * handle) and `z`; `scale` the figure's. Written into `out`, which is returned.
 */
export function lineFrame(kind, head, top, scale = 1, out = { origin: new THREE.Vector3(), x: new THREE.Vector3(), y: new THREE.Vector3(), z: new THREE.Vector3() }) {
  const spec = LONG_TOOLS[kind];
  const c = spec?.contact ?? [0, 0, 0];
  out.origin.copy(head);
  for (let i = 0; i < 3; i++) {
    LY.copy(top).sub(out.origin);
    if (LY.lengthSq() < 1e-8) LY.set(0, 1, 0);
    LY.normalize();
    LX.copy(LY).cross(LUP);
    if (LX.lengthSq() < 1e-6) LX.set(1, 0, 0);
    LX.normalize();
    LZ.copy(LX).cross(LY).normalize();
    LC.set(0, 0, 0).addScaledVector(LX, c[0] * scale).addScaledVector(LY, c[1] * scale).addScaledVector(LZ, c[2] * scale);
    out.origin.copy(head).sub(LC);
  }
  out.x.copy(LX); out.y.copy(LY); out.z.copy(LZ); out.scale = scale;
  return out;
}

/** Lay `group` in a frame from lineFrame, under its parent's own transform. */
export function placeLine(group, f) {
  if (!group || !f) return;
  basis.makeBasis(f.x, f.y, f.z).setPosition(f.origin).scale(S.setScalar(f.scale || 1));
  const parent = group.parent;
  if (parent) { parent.updateWorldMatrix(true, false); basis.premultiply(inv.copy(parent.matrixWorld).invert()); }
  basis.decompose(group.position, group.quaternion, group.scale);
}

/**
 * The things hauled from one place to another (human-tasks.js `haul`), and their piles: `size` the
 * thing's own (w across, h up, d ahead), `hold` where it is held before the body [left, up from the
 * hip, ahead], `grip` where the palms close on it [half across, up from its middle], `fresh` how many
 * a new pile has [least, most], `layer` how high each one stacks.
 */
export const HAUL = Object.freeze({
  crate: Object.freeze({ size: [0.4, 0.28, 0.32], hold: [0, 0.1, 0.34], grip: [0.205, -0.06], fresh: [2, 5], layer: 0.28 }),
  armful: Object.freeze({ size: [0.5, 0.2, 0.22], hold: [0, 0.16, 0.3], grip: [0.16, -0.08], fresh: [2, 6], layer: 0.13 }),
  pail: Object.freeze({ size: [0.26, 0.45, 0.26], hold: null, grip: null, fresh: [1, 1], layer: 0 }),
  // T-4023: a hod's load of bricks, a sack, a keg, three boards carried across the forearms.
  bricks: Object.freeze({ size: [0.22, 0.26, 0.2], hold: [0, 0.12, 0.3], grip: [0.115, -0.04], fresh: [4, 8], layer: 0.26 }),
  stone: Object.freeze({ size: [0.34, 0.2, 0.26], hold: [0, 0.1, 0.3], grip: [0.16, -0.05], fresh: [5, 11], layer: 0.18 }),   // T-1407
  sack: Object.freeze({ size: [0.46, 0.26, 0.3], hold: [0, 0.14, 0.32], grip: [0.2, -0.06], fresh: [3, 8], layer: 0.24 }),
  keg: Object.freeze({ size: [0.36, 0.46, 0.36], hold: [0, 0.06, 0.34], grip: [0.18, -0.05], fresh: [2, 6], layer: 0.46 }),
  boards: Object.freeze({ size: [1.5, 0.09, 0.22], hold: [0, 0.16, 0.3], grip: [0.17, -0.05], fresh: [6, 14], layer: 0.09 }),
});

/**
 * A pile of `kind` (HAUL), standing on its own origin, its front toward +Z: `set(n)` shows `n` of
 * them, `slot(i)` is the middle of the i-th (0 the lowest), in the pile's frame.
 */
export function createPile(kind, { light = false } = {}) {
  const spec = HAUL[kind];
  if (!spec || kind === 'pail') return null;
  const g = new THREE.Group();
  g.name = `task-pile:${kind}`;
  const items = [];
  // Stacked no higher than a person lifts from: three boxes, five layers of wood, then a new stack
  // beside the first.
  // T-4023: sacks four high, kegs two (stood on end, one on another), bricks in stacks, boards in a long pile.
  const high = { crate: 3, sack: 4, keg: 2, bricks: 4, boards: 14, stone: 3 }[kind] ?? 5;
  const slot = (i) => {
    const col = Math.floor(i / high), lvl = i % high, x = (col % 2 ? -1 : 1) * Math.ceil(col / 2) * (spec.size[0] + 0.06);
    if (kind === 'crate' || kind === 'sack' || kind === 'keg' || kind === 'bricks' || kind === 'boards' || kind === 'stone') {
      return [x + ((i % 2) - 0.5) * 0.02, spec.size[1] / 2 + lvl * spec.layer, ((i * 7) % 3 - 1) * 0.015];
    }
    return [x * 1.1, 0.1 + lvl * spec.layer, 0];
  };
  const make = (i) => {
    const m = new THREE.Group();
    lightly(light, () => TOOLS[kind](m));
    m.position.set(...slot(i));
    // A pile laid crosswise, as wood is stacked; boxes squared, a little out of true.
    m.rotation.y = kind === 'armful' ? (i % 2 ? Math.PI / 2 : 0) + 0.08 * Math.sin(i * 2.3) : 0.05 * Math.sin(i * 1.7);
    g.add(m);
    return m;
  };
  let count = 0;
  const api = {
    group: g, kind,
    get count() { return count; },
    set(n) {
      count = Math.max(0, Math.round(n));
      while (items.length < count) items.push(make(items.length));
      items.forEach((m, i) => { m.visible = i < count; });
      return api;
    },
    slot,
  };
  return api;
}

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
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; P(g, 'lump', 'stone', [0.14, 0.1, 0.14], [Math.sin(a) * 0.17, 0.05, Math.cos(a) * 0.17]); }
    P(g, 'cyl', 'ember', [0.3, 0.02, 0.3], [0, 0.01, 0]);
    P(g, 'cyl', 'iron', [0.34, 0.2, 0.34], [0, 0.2, 0]);
    P(g, 'cyl', 'dark', [0.3, 0.01, 0.3], [0, 0.302, 0]);
  },
  // A wooden bucket.
  bucket(g) { P(g, 'tube', 'pail', [0.27, 0.26, 0.27], [0, 0.13, 0]); P(g, 'cyl', 'water', [0.24, 0.01, 0.24], [0, 0.22, 0]); P(g, 'cyl', 'pail', [0.24, 0.02, 0.24], [0, 0.01, 0]); },
  // T-4317 (H32): a smith's slack trough, a plank box of water before the shop door, long across
  // the worker (+X), its near side toward him (+Z).
  trough(g) {
    for (const z of [-0.17, 0.17]) P(g, 'box', 'plank', [0.9, 0.5, 0.04], [0, 0.25, z]);
    for (const x of [-0.43, 0.43]) P(g, 'box', 'plank', [0.04, 0.5, 0.3], [x, 0.25, 0]);
    P(g, 'box', 'plank', [0.86, 0.04, 0.3], [0, 0.04, 0]);
    P(g, 'box', 'water', [0.84, 0.01, 0.3], [0, 0.44, 0]);
  },
  // A wash tub with linen in the water.
  tub(g) {
    P(g, 'tube', 'pail', [0.66, 0.3, 0.66], [0, 0.15, 0]);
    P(g, 'cyl', 'pail', [0.6, 0.02, 0.6], [0, 0.01, 0]);
    P(g, 'cyl', 'water', [0.62, 0.01, 0.62], [0, 0.25, 0]);
    P(g, 'lump', 'rag', [0.3, 0.06, 0.22], [0.05, 0.26, -0.05]);
  },
  // A deer hide pegged out on the ground.
  hide(g) {
    P(g, 'box', 'hide', [0.72, 0.012, 1.0], [0, 0.006, 0]);
    for (const [x, z] of [[-0.34, -0.48], [0.34, -0.48], [-0.38, 0.44], [0.38, 0.44]]) P(g, 'cyl6', 'oak', [0.02, 0.08, 0.02], [x, 0.03, z]);
  },
  // A child's game on the ground: a ring chalked on the walk (human-tasks.js PLAY_RING, 0.3 m across
  // its radius), clay and stone marbles in it, and this player's shooter at its edge toward them (+z:
  // the game is set down turned back to its player), where their knuckle comes down. Everyone at one
  // ring draws it at its middle, so the ring is one and its marbles are everyone's put in together
  // (owner, 2026-12-09: "I think there is supposed to be some marble playing").
  marbles(g) {
    P(g, 'tube', 'chalk', [0.6, 0.004, 0.6], [0, 0.002, 0]);
    const at = [[0.05, 0.08], [-0.09, 0.02], [0.11, -0.06], [-0.03, -0.1]];
    for (const [i, [x, z]] of at.entries()) P(g, 'ball', i % 3 ? 'clay' : 'stone', [0.026, 0.024, 0.026], [x, 0.012, z]);
    P(g, 'ball', 'cut', [0.03, 0.028, 0.03], [0.02, 0.014, 0.3]);
  },
  // T-3553 (Kevin 2026-12-11): jackstones, five little iron jacks scattered on the walk.
  jacks(g) {
    const at = [[0.05, 0.06], [-0.07, 0.02], [0.09, -0.05], [-0.02, -0.08], [0.0, 0.1]];
    for (const [i, [x, z]] of at.entries()) {
      const j = new THREE.Group(); j.position.set(x, 0.012, z); j.rotation.set(0.4 * i, 1.1 * i, 0.3 * i); g.add(j);
      for (const r of [[0, 0, 0], [Math.PI / 2, 0, 0], [0, 0, Math.PI / 2]]) P(j, 'cyl6', 'jackiron', [0.006, 0.026, 0.006], [0, 0, 0], r);
    }
  },
  // A turned wooden top, spinning on its iron peg (humans.js turns `userData.spin`), a little tilted.
  top(g) {
    const spin = new THREE.Group(); spin.position.set(0, 0, 0); spin.rotation.z = 0.12; g.add(spin);
    P(spin, 'cyl6', 'iron', [0.006, 0.02, 0.006], [0, 0.01, 0]);
    P(spin, 'cone', 'toppaint', [0.055, 0.05, 0.055], [0, 0.045, 0], [Math.PI, 0, 0]);
    P(spin, 'cyl', 'cut', [0.06, 0.012, 0.06], [0, 0.074, 0]);
    P(spin, 'box', 'cut', [0.012, 0.012, 0.062], [0, 0.081, 0]);
    g.userData.spin = spin;
  },
  // T-4023: a carpenter's trestle (a sawhorse) with a board laid across it, the board's end out
  // over the side where it is sawn or nailed.
  sawhorse(g) {
    for (const x of [-0.42, 0.42]) {
      for (const z of [-1, 1]) P(g, 'box', 'oak', [0.05, 0.62, 0.05], [x, 0.3, z * 0.11], [z * 0.2, 0, 0]);
    }
    P(g, 'box', 'oak', [1.0, 0.08, 0.09], [0, 0.6, 0]);
    P(g, 'box', 'plank', [1.6, 0.03, 0.24], [0.25, 0.655, 0.0]);
  },
  // The courses of a brick wall going up, the mortar showing in its joints, a line stretched along it.
  courses(g) {
    P(g, 'box', 'brickwall', [1.6, 0.56, 0.32], [0, 0.28, 0]);
    P(g, 'box', 'mortar', [1.56, 0.012, 0.3], [0, 0.566, 0]);
    for (const x of [-0.95, 0.95]) P(g, 'cyl6', 'oak', [0.03, 1.0, 0.03], [x, 0.5, -0.05]);
    P(g, 'box', 'twine', [1.9, 0.004, 0.004], [0, 0.62, -0.05]);
  },
  // The mortar box (a shallow trough of boards on the ground) with its lime mortar.
  mortar_box(g) {
    P(g, 'box', 'plank', [0.7, 0.16, 0.42], [0, 0.08, 0]);
    P(g, 'box', 'mortar', [0.64, 0.02, 0.36], [0, 0.15, 0]);
  },
  // A heap of soft coal (or earth) on the ground before the shovel.
  heap(g) {
    P(g, 'lump', 'coal', [1.2, 0.5, 0.9], [0, 0.12, 0.05]);
    P(g, 'lump', 'coal', [0.8, 0.4, 0.7], [0.2, 0.2, -0.1]);
  },
  // T-4023: the builders' sand for the mortar, and the grain spilled at an elevator's car doors.
  sand_heap(g) {
    P(g, 'lump', 'sand', [1.3, 0.45, 1.0], [0, 0.1, 0.05]);
    P(g, 'lump', 'sand', [0.8, 0.36, 0.7], [0.25, 0.17, -0.1]);
  },
  // T-4171: a ruin's heap after the Great Fire: broken brick in its ashes, a few whole bricks on it.
  rubble_heap(g) {
    P(g, 'lump', 'coal', [1.3, 0.42, 1.0], [0, 0.08, 0.05]);
    P(g, 'lump', 'brick', [0.9, 0.36, 0.75], [0.2, 0.14, -0.1]);
    P(g, 'lump', 'mortar', [0.5, 0.2, 0.42], [-0.35, 0.1, 0.25]);
    for (const [x, z, a] of [[0.1, 0.32, 0.4], [-0.2, -0.2, 1.2], [0.42, 0.1, -0.5]]) P(g, 'box', 'brick', [0.2, 0.06, 0.1], [x, 0.3, z], [0.25, a, 0.1]);
  },
  grain_heap(g) {
    P(g, 'lump', 'grain', [1.1, 0.3, 0.9], [0, 0.06, 0.05]);
  },
  // A rug hung over a trestle in the yard to be beaten.
  rug_rack(g) {
    for (const x of [-0.7, 0.7]) for (const z of [-1, 1]) P(g, 'box', 'oak', [0.05, 1.3, 0.05], [x, 0.63, z * 0.18], [z * 0.14, 0, 0]);
    P(g, 'cyl6', 'oak', [0.05, 1.5, 0.05], [0, 1.26, 0], [0, 0, Math.PI / 2]);
    for (const z of [-1, 1]) P(g, 'box', 'rug', [1.3, 0.62, 0.012], [0, 0.96, z * 0.035], [z * 0.05, 0, 0]);
  },
  // A board on the ground with the meat or squash being cut.
  board(g) {
    P(g, 'box', 'oak', [0.5, 0.04, 0.3], [0, 0.02, 0]);
    for (const x of [-0.12, 0.02, 0.15]) P(g, 'box', 'meat', [0.1, 0.03, 0.12], [x, 0.055, 0.02]);
  },
});

/** A tool or ground thing of `kind`, ready to be placed, or null for a kind there is none of. */
export function createTaskThing(kind, { ground = false, light = false } = {}) {
  const make = (ground ? GROUND : TOOLS)[kind];
  if (!make) return null;
  const g = new THREE.Group();
  g.name = `task-${ground ? 'ground' : 'tool'}:${kind}`;
  lightly(light, () => make(g));
  g.userData.fightWeapon = 'task';
  return g;
}

const SAMPLE_STEP_M = 0.06;
const samples = new Map();
/**
 * T-3553 (the owner, 2026-11-30: "in 1904 i saw people holding brooms and they penetrated through
 * their dresses"): points over the outside of a tool or a hauled thing of `kind`, in its own frame
 * (as built, before it is placed or scaled), each part's box about every SAMPLE_STEP_M, for
 * humans.js to keep outside the hanging cloth (human-skirt.js `depth`). Made once a kind.
 */
export function toolSamples(kind) {
  if (samples.has(kind)) return samples.get(kind);
  const g = createTaskThing(kind);
  if (!g) { samples.set(kind, null); return null; }
  g.updateMatrixWorld(true);
  const pts = [], v = new THREE.Vector3();
  g.traverse((o) => {
    if (!o.isMesh) return;
    const geo = o.geometry;
    if (!geo.boundingBox) geo.computeBoundingBox();
    const { min, max } = geo.boundingBox;
    const size = v.copy(max).sub(min).multiply(o.scale), n = [size.x, size.y, size.z].map((d) => Math.max(1, Math.ceil(Math.abs(d) / SAMPLE_STEP_M)));
    for (let i = 0; i <= n[0]; i++) for (let j = 0; j <= n[1]; j++) for (let k = 0; k <= n[2]; k++) {
      if (i > 0 && i < n[0] && j > 0 && j < n[1] && k > 0 && k < n[2]) continue;   // the outside only
      const p = new THREE.Vector3(min.x + (max.x - min.x) * i / n[0], min.y + (max.y - min.y) * j / n[1], min.z + (max.z - min.z) * k / n[2]);
      p.applyMatrix4(o.matrixWorld);
      pts.push(p.x, p.y, p.z);
    }
  });
  const out = new Float32Array(pts);
  samples.set(kind, out);
  return out;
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

/**
 * T-3553 (Kevin 2026-12-11): a skipping rope, laid each frame between the two handles: from one fist
 * out and round to the other, turned about the line between the hands by `phase` (0 overhead, 0.5
 * under the feet), reaching to the ground at the bottom of its turn and a little over the head at the
 * top (`under`: the fists' height above the ground there; `over`: how far it swings above them).
 * One shared geometry: a unit arc, x from -1 to 1 along the hands, bowed +y, scaled to the throw.
 */
let ropeArc = null;
export function createRope() {
  if (!ropeArc) {
    const pts = [];
    for (let i = 0; i <= 24; i++) { const t = (i / 24) * Math.PI; pts.push(new THREE.Vector3(-Math.cos(t), Math.sin(t), 0)); }
    ropeArc = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.012, 4, false);
  }
  const g = new THREE.Group(); g.name = 'task-rope';
  const turn = new THREE.Group(), arc = new THREE.Mesh(ropeArc, parts().mat.hemp);
  arc.castShadow = true; turn.add(arc); g.add(turn);
  g.userData = { turn, arc, fightWeapon: 'task' };
  return g;
}
const RA = new THREE.Vector3(), RB = new THREE.Vector3(), RX = new THREE.Vector3(), RQ = new THREE.Quaternion();
const UNIT_X = new THREE.Vector3(1, 0, 0);
/** Lay `rope` (createRope) between world points `a` and `b` (the fists), turned to `phase` (0-1). */
export function placeRope(rope, a, b, { phase = 0, under = 0.6, over = 0.55 } = {}) {
  if (!rope || !a || !b) return;
  RA.copy(a); RB.copy(b);
  const parent = rope.parent;
  if (parent) { parent.updateWorldMatrix(true, false); parent.worldToLocal(RA); parent.worldToLocal(RB); }
  rope.position.copy(RA).add(RB).multiplyScalar(0.5);
  RX.copy(RB).sub(RA);
  const half = Math.max(0.05, RX.length() / 2);
  rope.quaternion.copy(RQ.setFromUnitVectors(UNIT_X, RX.normalize()));
  rope.scale.set(half, 1, 1);
  const th = phase * Math.PI * 2;
  const { turn, arc } = rope.userData;
  turn.rotation.x = th;
  // Its reach from the hands: the fists' height at the bottom, `over` at the top, between as it turns.
  const reach = under + (over - under) * (1 + Math.cos(th)) / 2;
  arc.scale.set(1, reach, reach);
}
