/**
 * lots-1871.js — the 1871 city's house lots: fences, front and back yards, outbuildings,
 * kitchen gardens, alleys and the rigs standing in the yards (T-3895).
 *
 * WHY. The owner, 2026-11-29: "things like alleys and front yards and fences and gardens and
 * furniture all over the city is missing ... make people's places look more accurate and
 * diverse ... using parameterized options like fences and gardens and carriages parked".
 *
 * WHAT IT DRAWS, from `data/lots/1871.json` (tools/lay_1871_lots.py, whose docstring is the
 * contract and the evidence): about 24,000 lots, each a list of fence runs, items and ground
 * pieces in the lot's own frame (x to the house's right as the street sees it, y out of its
 * front, decimetres).
 *
 *   fences   one quad a run, its pattern a texture painted here (pickets, rails, boards,
 *            iron, laths) repeated along it at the run's own length, cut out by alpha: a whole
 *            fence is two triangles. An iron railing stands on a stone coping. A hedge near
 *            the eye is a clipped hedge's own shape (T-4117: the owner found the boxes "SUPER
 *            boxy"): a battered face rounding over at the shoulders to a crowned top, swelling
 *            and sinking a few centimetres along its length as a clipped privet does, darker
 *            toward its foot (HEDGE_PROFILE, 154 triangles); past NEAR it is the old box.
 *   items    privies, sheds, woodpiles, coops, cow sheds, pig pens, pumps, barrels, clothes
 *            lines, wagons, drays, buggies, carriages, handcarts, benches: each kind a
 *            small procedural model built here, drawn instanced near the eye; past NEAR it is
 *            its bounding box in its colour, one draw for every kind. T-4007 adds the homes and glass
 *            behind the fronts: rear cottages, shanties (also on the Sands, in rows of their own),
 *            summer kitchens, florists' greenhouses and conservatories (120-180 triangles each near,
 *            a 12-triangle box beyond).
 *   grounds  the alley's dirt lane, the walk to the door (planks or stone flags), the kitchen
 *            garden's dug rows, worn earth by the back door, the hens' run, flower beds: flat
 *            instanced quads and ovals on the ground, each textured at its own size.
 *   plants   the garden's rows, the beds' flowers and the bushes, as cut-out cards whose
 *            pictures change with the Season. Bushes stay branched out to FAR.
 *
 * COST. Nothing is drawn past FAR; the instances are dealt again from a 100 m cell index only
 * when the eye has moved REDEAL_M, so a frame costs the draws (about twenty-five) and nothing
 * else. Light (a phone) pulls every ring in. No GLB, no texture file: every picture is painted
 * on a canvas at load (about 3 MB of GPU memory with mips).
 *
 * FIRE AND SEASON. `setFire(engine)` takes city-fire.js's engine: a lot the fire has reached
 * chars, and once it has passed everything of wood is gone; an iron railing stands, black,
 * on its coping. `setSeason(s)` replants the gardens, beds and bushes; snow lies on the tops
 * through season.js (patchSeason).
 *
 * Every piece is reconstructed: docs/LIBERTIES.md L-1871-lots-3895.
 */
import * as THREE from 'three';
import { paintedOnce } from './canvas-release.js'; // T-4036: the canvas goes once uploaded, on a phone
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patchSeason } from './season.js';
import { packGardenWind, patchGardenWind } from './garden-wind.js';

const CELL_M = 100;
const REDEAL_M = 12;
export const REACH = {
  full: { near: 75, far: 380, plants: 130 },
  balanced: { near: 55, far: 290, plants: 95 },
  light: { near: 40, far: 190, plants: 60 },
};
const BURN_GONE_MIN = 25;     // minutes after the fire reaches a lot that its wood is gone

// The data file's codes.
const F = { picket_white: 1, picket_raw: 2, post_rail: 3, board_low: 4, board_tall: 5, board_tall_white: 6, iron: 7, hedge: 8, lath: 9 };
const K = { privy: 1, woodshed: 2, coalshed: 3, woodpile: 4, coop: 5, cowshed: 6, pigpen: 7, pump: 8, rain_barrel: 9,
  clothes_line: 10, wagon: 11, dray: 12, buggy: 13, carriage: 14, handcart: 15, shrub: 16, ash_box: 17, hitching_post: 18,
  barrels: 19, bench: 20, rear_cottage: 21, shanty: 22, summer_kitchen: 23, greenhouse: 24, conservatory: 25 };
const G = { alley: 1, walk_plank: 2, walk_flag: 3, garden: 4, worn: 5, run: 6, flower_bed: 7 };

// Fence runs: the pattern they wear, height, the pattern's tile length, colour (over grey).
const FENCE = {
  [F.picket_white]: { pat: 'picket', h: 1.1, tile: 2.4, rgb: [.95, .94, .9] },
  [F.picket_raw]: { pat: 'picket', h: 1.1, tile: 2.4, rgb: [.74, .64, .5] },
  [F.post_rail]: { pat: 'rail', h: 1.25, tile: 3.0, rgb: [.66, .56, .44] },
  [F.board_low]: { pat: 'boards', h: 1.0, tile: 2.4, rgb: [.68, .58, .46] },
  [F.board_tall]: { pat: 'boards', h: 1.85, tile: 2.4, rgb: [.64, .55, .44] },
  [F.board_tall_white]: { pat: 'boards', h: 1.85, tile: 2.4, rgb: [.9, .89, .84] },
  [F.iron]: { pat: 'iron', h: 1.0, tile: 2.4, rgb: [.16, .16, .17], base: .4 },
  [F.lath]: { pat: 'lath', h: 1.0, tile: 1.2, rgb: [.62, .54, .42] },
  [F.hedge]: { pat: 'hedge', h: 1.0, tile: 1, rgb: [.92, .95, .85] },
};
// Local flags above the lot file's kind and front bits. Higher bits
// hold a gate leaf's width in decimetres, zero for a jamb alone.
const GATE_START = 32, GATE_END = 64, JAMB = GATE_START | GATE_END, LEAF_SHIFT = 7;
const WOODEN_FENCE = (t) => t !== F.iron;
/**
 * T-4627: how a lot's wooden fences have worn, as a tint over the fence's own colour. The owner's
 * walk (2026-12-24, finding 71-09) found the working streets' pickets "tidy": every painted fence
 * the same fresh white, every board fence the same new brown. A labourer's fence is years unpainted
 * and gone grey, a tradesman's dingy, a genteel lot's kept up; lot by lot, by the lot's place.
 * `cls` is the lot file's class (0 genteel, 1 trade, 2 labour); the answer is how far the fence's
 * colour has gone to FENCE_GREY, 0 to 1. A reconstruction (L-1871-working-streets-4627).
 */
/** Weathered boards, in the linear light the instance colours are multiplied in. */
const FENCE_GREY = [.2, .18, .155];
export function fenceWear(cls, e, n) {
  const h = ((Math.sin(e * 12.9898 + n * 78.233) * 43758.5453) % 1 + 1) % 1;
  return cls === 2 ? .65 + .3 * h : cls === 1 ? .45 + .35 * h : .12 * h;
}

// Ground pieces: lift above the ground (stacking), the texture's tile (w, l) in metres.
const GROUND = {
  [G.alley]: { tex: 'alley', lift: .028, tile: [2.4, 4] },
  [G.worn]: { tex: 'worn', lift: .034, tile: [3, 3] },
  [G.run]: { tex: 'run', lift: .036, tile: [2, 2] },
  [G.garden]: { tex: 'garden', lift: .04, tile: [2.1, 2.1] },
  [G.flower_bed]: { tex: 'bed', lift: .044, tile: [1.2, 1.2] },
  [G.walk_plank]: { tex: 'plank', lift: .05, tile: [1, 1.2] },
  [G.walk_flag]: { tex: 'flag', lift: .052, tile: [1.2, 1.2] },
};

// The far form of each item: its box (w, h, d) and colour.
const FAR_BOX = {
  [K.privy]: [1.25, 2.1, 1.35, [.56, .48, .38]], [K.woodshed]: [3.0, 2.1, 2.0, [.5, .42, .33]],
  [K.coalshed]: [2.2, 1.9, 1.8, [.42, .36, .3]], [K.woodpile]: [2.4, 1.1, .9, [.55, .42, .28]],
  [K.coop]: [1.8, 1.4, 1.4, [.6, .52, .4]], [K.cowshed]: [3.6, 2.7, 3.0, [.48, .4, .32]],
  [K.pigpen]: [3.0, 1.0, 2.4, [.52, .44, .34]], [K.pump]: [.5, 1.3, .5, [.5, .45, .38]],
  [K.rain_barrel]: [.6, .9, .6, [.45, .36, .26]], [K.wagon]: [1.7, 1.4, 4.2, [.42, .46, .5]],
  [K.dray]: [1.6, 1.1, 5.0, [.45, .38, .3]], [K.buggy]: [1.6, 1.6, 4.0, [.2, .2, .2]],
  [K.carriage]: [1.8, 2.1, 4.8, [.16, .15, .14]], [K.handcart]: [1.1, .9, 1.9, [.5, .42, .32]],
  [K.ash_box]: [.9, .7, .6, [.4, .36, .32]],
  [K.hitching_post]: [.2, 1.1, .2, [.2, .2, .2]], [K.barrels]: [1.6, 1.0, 1.2, [.48, .38, .27]],
  [K.bench]: [1.5, .9, .5, [.5, .42, .32]], [K.clothes_line]: [.12, 2.2, .12, [.55, .48, .4]],
  // T-4007: the homes behind the fronts and the glass houses (their far form a box, as the rest).
  [K.rear_cottage]: [7.3, 4.4, 5.5, [.6, .52, .42]], [K.shanty]: [4.9, 2.4, 3.7, [.44, .37, .3]],
  [K.summer_kitchen]: [3.0, 2.9, 3.2, [.6, .5, .4]], [K.greenhouse]: [3.8, 2.3, 12.0, [.74, .8, .8]],
  [K.conservatory]: [3.4, 3.4, 6.0, [.82, .86, .86]],
};
const WOODEN_ITEM = (k) => k !== K.hitching_post;   // all wood but the iron hitching post

// ------------------------------------------------------------------------------------------
// Pictures, painted at load.

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
let seed = 1;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
function tex(c, { repeat = true, srgb = true } = {}) {
  const t = paintedOnce(new THREE.CanvasTexture(c));
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
const grey = (v, a = 1) => `rgba(${v | 0},${v | 0},${v | 0},${a})`;

/** A fence pattern over one tile: x across the tile, y down from the top (alpha cut). */
function fencePicture(pat) {
  const W = 512, H = 128;
  const [c, g] = canvas(W, H);
  g.clearRect(0, 0, W, H);
  seed = 7 + pat.length;
  const grain = (x, y, w, h, base) => {
    g.fillStyle = grey(base); g.fillRect(x, y, w, h);
    for (let i = 0; i < w * h / 60; i++) { g.fillStyle = grey(base - 25 + rnd() * 30, .35); g.fillRect(x + rnd() * w, y + rnd() * h, 1, 3 + rnd() * 8); }
  };
  if (pat === 'picket') {
    const pitch = W / 14, pw = pitch * .44;
    grain(0, H * .22, W, H * .07, 205); grain(0, H * .74, W, H * .07, 205);         // rails
    for (let i = 0; i < 14; i++) {
      const x = i * pitch + (pitch - pw) / 2;
      grain(x, H * .1, pw, H * .9, 225 + rnd() * 20);
      g.clearRect(x, 0, pw, H * .1);
      g.fillStyle = grey(225); g.beginPath(); g.moveTo(x, H * .12); g.lineTo(x + pw / 2, H * .02); g.lineTo(x + pw, H * .12); g.fill();
    }
    // Greene's Rumsey house. Close pales above a continuous foot.
    grain(0, H * .89, W, H * .11, 190);
    grain(0, H * .885, W, 3, 235);
    grain(0, 0, W * .025, H, 180); grain(W * .975, 0, W * .025, H, 180);             // a post at each end
  } else if (pat === 'boards') {
    const n = 16, bw = W / n;
    for (let i = 0; i < n; i++) {
      const top = H * (.01 + rnd() * .03);
      grain(i * bw + 1, top, bw - 2, H - top, 170 + rnd() * 60);
      g.fillStyle = grey(50, .36); g.fillRect(i * bw + 1, top, 2, H - top);
      g.fillStyle = grey(240, .45); g.fillRect((i + 1) * bw - 3, top, 2, H - top);
    }
    grain(0, H * .12, W, H * .05, 150); grain(0, H * .8, W, H * .05, 150);
    grain(0, 0, W * .02, H, 140);
  } else if (pat === 'rail') {
    grain(0, 0, W * .04, H, 170); grain(W * .96, 0, W * .04, H, 170);
    for (const y of [.12, .45, .78]) grain(0, H * y, W, H * .07, 190 + rnd() * 30);
  } else if (pat === 'iron') {
    // Melander & Henderson no. 51. The loops interlace at the foot.
    const pitch = W / 12;
    g.strokeStyle = grey(205); g.lineWidth = 5;
    for (let i = -1; i < 13; i++) {
      const x = (i + .5) * pitch;
      g.beginPath();
      g.moveTo(x - pitch * .74, H);
      g.bezierCurveTo(x + 33, H * .69, x + 35, H * .17, x, H * .09);
      g.bezierCurveTo(x - 35, H * .17, x - 33, H * .69, x + pitch * .74, H);
      g.stroke();
    }
    grain(0, H * .05, W, 7, 204); grain(0, H * .95, W, 7, 184);
    grain(0, 0, 10, H, 176); grain(W - 10, 0, 10, H, 176);
  } else if (pat === 'lath') {
    const pitch = W / 24;
    for (let i = 0; i < 24; i++) grain(i * pitch + pitch * .3, H * .04, pitch * .32, H * .96, 190 + rnd() * 40);
    grain(0, H * .15, W, H * .05, 170); grain(0, H * .85, W, H * .05, 170);
    grain(0, 0, W * .03, H, 160);
  }
  const t = tex(c);
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** A ground picture, coloured, opaque. */
function groundPicture(kind) {
  const S = 256;
  const [c, g] = canvas(S, S);
  seed = 31 + kind.length * 7;
  const speckle = (n, cols, size = 2) => {
    for (let i = 0; i < n; i++) { g.fillStyle = cols[(rnd() * cols.length) | 0]; const s = size * (.5 + rnd()); g.fillRect(rnd() * S, rnd() * S, s, s); }
  };
  if (kind === 'alley') {
    g.fillStyle = '#86694a'; g.fillRect(0, 0, S, S);
    speckle(2600, ['#7a5e40', '#93765a', '#73583e', '#9c7f5e', '#664b33']);
    for (const x of [.3, .7]) {        // the wheel ruts, along the lane
      g.fillStyle = 'rgba(70,55,40,.55)'; g.fillRect(S * x - 9, 0, 18, S);
      g.fillStyle = 'rgba(55,42,30,.4)'; g.fillRect(S * x - 4, 0, 8, S);
    }
    speckle(300, ['rgba(110,120,70,.6)', 'rgba(95,110,60,.5)'], 3);       // grass at the edges
  } else if (kind === 'worn') {
    g.fillStyle = '#86715a'; g.fillRect(0, 0, S, S);
    speckle(2400, ['#7a664f', '#917b62', '#715f4b', '#8c7a5c']);
    speckle(500, ['rgba(105,118,68,.55)', 'rgba(120,128,80,.45)'], 4);
  } else if (kind === 'run') {
    g.fillStyle = '#7d6a52'; g.fillRect(0, 0, S, S);
    speckle(2000, ['#6c5a45', '#8a765c', '#d8d0c0', '#5e4d3b'], 2);
  } else if (kind === 'garden') {
    g.fillStyle = '#4f3c2a'; g.fillRect(0, 0, S, S);
    const rows = 3;
    for (let r = 0; r < rows; r++) {          // ridged rows across the bed
      const y = (r + .5) * S / rows;
      g.fillStyle = 'rgba(105,82,58,.75)'; g.fillRect(0, y - 14, S, 28);
      g.fillStyle = 'rgba(70,52,36,.6)'; g.fillRect(0, y + 14, S, 6);
    }
    speckle(2200, ['#5a4532', '#3f2f21', '#6a5139', '#4a3826']);
  } else if (kind === 'bed') {
    g.fillStyle = '#4a3828'; g.fillRect(0, 0, S, S);
    speckle(1800, ['#5a4532', '#3a2a1c', '#634c37']);
    // Turned lip where the spade cut the turf. One tile fills the whole oval.
    const rim = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    rim.addColorStop(0, 'rgba(25,19,14,.58)');
    rim.addColorStop(.85, 'rgba(25,19,14,.15)');
    rim.addColorStop(.96, 'rgba(127,98,66,.55)');
    rim.addColorStop(1, 'rgba(25,19,14,.8)');
    g.fillStyle = rim; g.fillRect(0, 0, S, S);
  } else if (kind === 'plank') {
    g.fillStyle = '#392d21'; g.fillRect(0, 0, S, S);
    const n = 8;
    for (let i = 0; i < n; i++) {         // planks laid across the walk
      const y = i * S / n;
      const v = 150 + rnd() * 40;
      g.fillStyle = `rgb(${v * .95 | 0},${v * .82 | 0},${v * .64 | 0})`; g.fillRect(0, y + 1, S, S / n - 3);
      g.fillStyle = 'rgba(255,228,185,.48)'; g.fillRect(0, y + 1, S, 1);
      for (const x of [16, S - 16]) {
        g.fillStyle = 'rgba(58,47,37,.8)'; g.fillRect(x + rnd() * 3, y + 14 + rnd() * 3, 3, 3);
      }
      g.fillStyle = 'rgba(40,30,20,.8)'; g.fillRect(0, y + S / n - 2, S, 2);
      for (let k = 0; k < 40; k++) { g.fillStyle = 'rgba(80,60,40,.25)'; g.fillRect(rnd() * S, y + rnd() * S / n, 6 + rnd() * 20, 1); }
    }
  } else if (kind === 'flag') {
    g.fillStyle = '#6d6a62'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const v = 160 + rnd() * 30;
      g.fillStyle = `rgb(${v | 0},${v * .97 | 0},${v * .9 | 0})`; g.fillRect(i * S / 2 + 3, j * S / 2 + 3, S / 2 - 6, S / 2 - 6);
    }
    speckle(900, ['rgba(120,115,105,.5)', 'rgba(190,185,175,.4)']);
  }
  if (kind === 'flag' || kind === 'plank') {
    // The centre worn lighter underfoot, the edges holding the dirt.
    const wear = g.createLinearGradient(0, 0, S, 0);
    for (const [u, a] of [[0, .44], [.18, .15], [.45, 0], [.62, .02], [.84, .15], [1, .44]])
      wear.addColorStop(u, 'rgba(64,43,28,' + a + ')');
    g.fillStyle = wear; g.fillRect(0, 0, S, S);
  }
  return tex(c);
}

/** A row of plants for a season, cut out: x along the row, y up. */
function plantPicture(kind, season) {
  const W = 512, H = 256;
  const [c, g] = canvas(W, H);
  g.clearRect(0, 0, W, H);
  seed = 101 + kind.length * 13 + season.length * 3;
  const leaf = (x, y, r, col) => { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, r, r * .6, rnd() * Math.PI, 0, Math.PI * 2); g.fill(); };
  const stalk = (x, y0, y1, col, w = 3) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x, y0); g.quadraticCurveTo(x + (rnd() - .5) * 14, (y0 + y1) / 2, x + (rnd() - .5) * 10, y1); g.stroke(); };
  const greens = ['#3f6a2a', '#4d7a32', '#5c8a3a', '#355d24', '#6a9442'];
  if (kind === 'crops') {
    if (season === 'winter') return null;
    if (season === 'spring') {
      for (let x = 6; x < W; x += 14 + rnd() * 10) for (let k = 0; k < 4; k++) leaf(x + rnd() * 6, H - 10 - rnd() * 22, 5 + rnd() * 4, greens[(rnd() * 5) | 0]);
    } else if (season === 'summer') {
      for (let x = 0; x < W; x += 18 + rnd() * 12) {
        const tall = rnd() < .2;
        if (tall) {     // corn and pole beans
          stalk(x, H, H * .05, '#5d7d35', 4);
          for (let k = 0; k < 7; k++) leaf(x + (rnd() - .5) * 30, H * (.15 + rnd() * .75), 11 + rnd() * 6, greens[(rnd() * 5) | 0]);
        } else {        // cabbages, beets, potatoes
          for (let k = 0; k < 9; k++) leaf(x + (rnd() - .5) * 26, H - 18 - rnd() * 55, 10 + rnd() * 8, greens[(rnd() * 5) | 0]);
        }
      }
    } else {            // fall: the stalks dried, cabbages, pumpkins on the ground
      for (let x = 0; x < W; x += 20 + rnd() * 14) {
        const r = rnd();
        if (r < .14) {
          stalk(x, H, H * .08, '#a8925a', 4);
          for (let k = 0; k < 6; k++) leaf(x + (rnd() - .5) * 26, H * (.2 + rnd() * .7), 10 + rnd() * 5, ['#b49a5e', '#9c8450', '#c2aa6c'][(rnd() * 3) | 0]);
        } else if (r < .7) {
          for (let k = 0; k < 8; k++) leaf(x + (rnd() - .5) * 24, H - 16 - rnd() * 34, 10 + rnd() * 6, ['#6f8a5a', '#7d9868', '#5f7a4a'][(rnd() * 3) | 0]);
        } else {
          for (let k = 0; k < 4; k++) leaf(x + (rnd() - .5) * 30, H - 20 - rnd() * 30, 8 + rnd() * 5, '#6b6a3a');
          g.fillStyle = '#c8701e'; g.beginPath(); g.ellipse(x, H - 14, 15, 12, 0, 0, Math.PI * 2); g.fill();
        }
      }
    }
  } else if (kind === 'flowers') {
    if (season === 'winter') return null;
    const blooms = season === 'spring' ? ['#e04a5a', '#f2d24a', '#f4f0e8']
      : season === 'summer' ? ['#da4844', '#fcf5e5', '#ee8b34']
        : ['#c8782a', '#a8487a', '#e0b23a'];
    // Group colour by plant. Let the outside stems fall away at both ends.
    for (let x = 34; x < W - 34; x += 21 + rnd() * 12) {
      const top = H * ((season === 'spring' ? .43 : .13) + rnd() * .25 + 1.7 * (x / W - .5) ** 2);
      stalk(x, H, top, '#4d7a32', 5);
      for (let k = 0; k < 12; k++) {
        const t = Math.sqrt(rnd());
        const spread = 1 - .35 * t ** 3;
        leaf(W / 2 + (x - W / 2) * spread + (rnd() - .5) * 35 * t,
          top + (H - top) * t, 9 + 10 * t, greens[(rnd() * 5) | 0]);
      }
      if (season !== 'fall' || rnd() < .7) {
        const pigment = blooms[Math.floor(x / W * blooms.length)], size=18+rnd()*7;
        const stage=.88+.12*Math.sin(x*7.2);
        for(let j=0;j<8;j++) {
          const a=j*Math.PI/4+x;
          g.fillStyle=pigment; g.globalAlpha=.76+.24*Math.cos(a);
          g.beginPath(); g.ellipse(x+Math.cos(a)*size*.53*stage,top+Math.sin(a)*size*.36,
            size*.55*stage,size*.23,a,0,Math.PI*2);g.fill();
        }
        g.globalAlpha=1;g.fillStyle=season==='fall'?'#784724':'#eca331';
        g.beginPath();g.arc(x,top,size*.23,0,Math.PI*2);g.fill();
      }
    }
  } else if (kind === 'shrub') {
    // Carbutt's Park Row has low, full masses by the stairs and taller
    // irregular uprights. Paint both on one sheet. Keep the same skeleton
    // through leaf fall. See RESEARCH/streets-1871/PLANTINGS.md.
    const cols = season === 'fall' ? ['#705b32', '#866f32', '#ad8438', '#bd9438', '#b5a647']
      : season === 'spring' ? ['#385528', '#46672a', '#568037', '#77a947', '#9cbb57']
        : ['#25391f', '#344e21', '#48682b', '#5c8036', '#7b9842'];
    for (let form = 0; form < 2; form++) {
      seed = 9247 + form * 121;
      const center = W * (.25 + .5 * form), tips = [];
      const twig = (x, y, u, v, w) => {
        g.strokeStyle = w > 2 ? '#4c3a29' : '#64503b';
        g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(u, v); g.stroke();
      };
      for (let stem = -4; stem <= 4; stem++) {
        const reach = stem * (form ? 19 : 22);
        const x = center + reach * .56, y = H - 28 - rnd() * 37;
        twig(center + reach * .12, H, x, y, 3);
        const u = center + reach + (rnd() - .5) * 15;
        const v = 26 + Math.abs(stem) * (form ? 19 : 8) + rnd() * 53;
        twig(x, y, u, v, 2.6);
        tips.push([u, v]);
        for (let k = 1; k <= 6; k++) {
          const t = k / 7;
          const j = x + (u - x) * t, l = y + (v - y) * t;
          const a = j + (k % 2 ? 1 : -1) * (8 + rnd() * 12);
          const b = l - 6 - rnd() * 20;
          twig(j, l, a, b, 1.7);
          tips.push([a, b]);
        }
      }
      if (season === 'winter') continue;
      for (const [x, y] of tips) {
        if (season === 'fall' && rnd() < .28) continue;
        for (let i = 0; i < 13; i++) {
          const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 19;
          const j = x + Math.cos(a) * r, l = y + Math.sin(a) * r;
          const light = Math.min(4, Math.floor((1 - l / H) * 2.5 + rnd() * 2.5));
          leaf(j, l, 3 + rnd() * 5, cols[light]);
        }
        if (season === 'spring' && y < H / 2 && rnd() < .48) {
          for (let i = 0; i < 18; i++) {
            const t = rnd();
            leaf(x + (rnd() - .5) * (5 + 11 * t), y + 20 * t - 16, 2 + rnd() * 2,
              form ? (t > .45 ? '#b697c2' : '#dabee4') : (t > .45 ? '#d1cfbc' : '#f6f3e2'));
          }
        }
      }
    }
  }
  // The bottom of a stem must not wrap onto the sky at the card's top.
  const map = tex(c);
  map.wrapT = THREE.ClampToEdgeWrapping;
  return map;
}

function woodPicture() {
  const S = 256;
  const [c, g] = canvas(S, S);
  seed = 5;
  const n = 6;
  for (let i = 0; i < n; i++) {
    const v = 205 + rnd() * 45;
    g.fillStyle = grey(v); g.fillRect(i * S / n, 0, S / n, S);
    g.fillStyle = grey(90, .5); g.fillRect(i * S / n, 0, 2, S);
    for (let k = 0; k < 60; k++) { g.fillStyle = grey(v - 40 + rnd() * 30, .3); g.fillRect(i * S / n + rnd() * S / n, rnd() * S, 1, 6 + rnd() * 20); }
  }
  return tex(c);
}

// Bare clipped switches, layered across the same runs in winter.
function twigPicture() {
  const S = 256;
  const [c, g] = canvas(S, S);
  seed = 447;
  for (let i = 0; i < 86; i++) {
    const x = rnd() * S, dx = (rnd() - .5) * 74;
    g.strokeStyle = ['#5d5345', '#7a6a57', '#56463b', '#695442'][i % 4];
    g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(x, S); g.lineTo(x + dx, rnd() * 25); g.stroke();
    g.lineWidth = 1.5;
    for (let j = 1; j <= 5; j++) {
      const y = S - j * 39, u = x + dx * j * 39 / S;
      g.beginPath(); g.moveTo(u, y);
      g.lineTo(u + (rnd() - .5) * 63, y - 25 - rnd() * 34); g.stroke();
    }
  }
  return tex(c);
}

function leafPicture() {
  // A clipped privet face. T-4627: the owner's walk found the hedges "boxes with a camouflage
  // pattern": the old picture laid a few thousand big pale leaf clusters on a near-black ground,
  // and at a street's distance they ran together into blotches. Small leaves close in tone on a
  // mid green, a little lighter toward the clipped top, with shallow shadow between the sprays.
  const S = 256;
  const [c, g] = canvas(S, S);
  seed = 9;
  g.fillStyle = '#33472a'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 46; i++) {                       // the shade between sprays, soft and shallow
    const x = rnd() * S, y = S * (.2 + rnd() * .8), r = 9 + rnd() * 16;
    const sh = g.createRadialGradient(x, y, 0, x, y, r);
    sh.addColorStop(0, 'rgba(24,34,20,.42)'); sh.addColorStop(1, 'rgba(24,34,20,0)');
    g.fillStyle = sh; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 9000; i++) {
    const y = rnd() * S, lift = 1 - y / S;           // canvas top = the hedge's top
    const v = 74 + rnd() * 36 + lift * 22;
    g.fillStyle = `rgba(${v * .6 | 0},${v * .82 | 0},${v * .4 | 0},${.6 + rnd() * .4})`;
    g.beginPath(); g.ellipse(rnd() * S, y, .9 + rnd() * 1.3, .6 + rnd() * .8, rnd() * Math.PI, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 420; i++) { g.fillStyle = 'rgba(26,36,20,.5)'; g.beginPath(); g.arc(rnd() * S, S * (.15 + rnd() * .85), .7 + rnd() * 1.3, 0, Math.PI * 2); g.fill(); }
  return tex(c);
}

// ------------------------------------------------------------------------------------------
// The clipped hedge (T-4117). Its cross-section, (across, up) in a unit 1 x 1, front foot to back
// foot: the faces lean in a little as a hedge is clipped (narrower at the top, so the foot keeps its
// light), the shoulders round over and the top is crowned. Run out along x in HEDGE_SEG lengths.
const HEDGE_PROFILE = [[-.47, 0], [-.5, .22], [-.48, .52], [-.43, .72], [-.33, .89], [-.14, .99],
  [.14, .99], [.33, .89], [.43, .72], [.48, .52], [.5, .22], [.47, 0]];
const HEDGE_SEG = 6;
function hedgeGeometry() {
  const P = HEDGE_PROFILE, np = P.length;
  // Arc length up each side to the ridge, so the leaf picture's top (lit) runs along the crown
  // from both faces and its foot (shaded) along the ground.
  const arc = [0];
  for (let i = 1; i < np; i++) arc.push(arc[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const half = arc[np - 1] / 2;
  const vOf = (i) => 1 - Math.abs(arc[i] - half) / half;
  const shade = (y) => .5 + .5 * Math.min(1, Math.max(0, y / .9)) ** .8;   // darker toward the foot
  const pos = [], uv = [], col = [], idx = [];
  for (let s = 0; s <= HEDGE_SEG; s++) {
    const x = s / HEDGE_SEG - .5;
    for (let i = 0; i < np; i++) {
      pos.push(x, P[i][1], P[i][0]); uv.push(s / HEDGE_SEG, vOf(i));
      const c = shade(P[i][1]); col.push(c, c, c);
    }
  }
  for (let s = 0; s < HEDGE_SEG; s++) for (let i = 0; i < np - 1; i++) {
    const a = s * np + i, b = a + np;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  // The two ends: a fan from the middle of the section.
  for (const x of [-.5, .5]) {
    const c0 = pos.length / 3;
    pos.push(x, .5, 0); uv.push(.5, .5); col.push(shade(.5), shade(.5), shade(.5));
    for (let i = 0; i < np; i++) {
      pos.push(x, P[i][1], P[i][0]); uv.push((P[i][0] + .5), P[i][1]);
      const c = shade(P[i][1]); col.push(c, c, c);
    }
    for (let i = 0; i < np - 1; i++) {
      if (x < 0) idx.push(c0, c0 + 1 + i, c0 + 2 + i); else idx.push(c0, c0 + 2 + i, c0 + 1 + i);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** The hedge's leaves swell and sink a few centimetres along its length, from the world position
 *  (so a long run and a short one bulge alike), out from the middle of the section: the ends'
 *  fans move with the faces, and the foot stays on the ground. */
function hedgeMaterial(params, name) {
  const m = repeatedMaterial({ ...params, vertexColors: true }, name);
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (shader) => {
    base(shader);
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
  {
    vec2 hw = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xz;
    float hb = sin(hw.x * 2.1 + hw.y * 1.3) * .55 + sin(hw.x * 4.3 - hw.y * 3.7 + 1.7) * .3 + sin(hw.x * 7.9 + hw.y * 6.1) * .15;
    float hs = .1 * smoothstep(.04, .5, position.y);
    vec2 hd = normalize(vec2(position.z, position.y - .45) + vec2(0., 1e-4));
    transformed.y += hd.y * hb * hs / max(length(instanceMatrix[1].xyz), .3);
    transformed.z += hd.x * hb * hs / max(length(instanceMatrix[2].xyz), .3);
  }
#endif`);
  };
  m.customProgramCacheKey = () => `chicago4d-lots-rep-${name}-bulge`;
  return m;
}

// ------------------------------------------------------------------------------------------
// The items' models: boxes and cylinders, painted by vertex, front toward -z, origin on the
// ground at the footprint's centre.

const COL = {
  board: [.6, .5, .38], boardDark: [.42, .35, .27], roof: [.36, .32, .28], white: [.9, .89, .85],
  door: [.38, .3, .22], iron: [.14, .14, .15], wheel: [.48, .22, .14], wheelY: [.7, .55, .2],
  black: [.1, .1, .1], body: [.3, .36, .42], log: [.55, .42, .28], logEnd: [.62, .42, .2], bark: [.13, .085, .05], shaft: [.2, .14, .09], hay: [.72, .64, .4],
  green: [.25, .34, .2], stone: [.62, .6, .56], seat: [.2, .14, .1],
  brick: [.56, .32, .24], glass: [.62, .72, .74], sash: [.92, .92, .9], pane: [.16, .18, .2], soot: [.12, .11, .1],
};

/**
 * The sides of the round things (Kevin, 2026-12-20: "anything that's supposed to be rounded and is
 * faceted blocky, please improve the fidelity of it"). `fine` on Full and Balanced: round at a step
 * away (a 0.5 m wheel of 14 sides is out of round by 12 mm, a 0.3 m rain barrel of 12 by 10 mm,
 * three or four pixels at 2 m). `light` (the phone) keeps the counts it was priced at, its triangle
 * ceiling being nearly spent; setDetail swaps the item geometries when it crosses that line.
 */
const ROUND = {
  // The sweep's third round (2026-12-24): what stands within CLOSE_M of the eye is drawn from
  // `close`, so `fine` need only hold past 14 m; a barrel is bellied on every tier ([sides, steps
  // up its staves]), its hoops bare bands, and costs no more triangles than the straight one did.
  close: { rim: 36, hub: 14, rainBarrel: [24, 6], barrels: [24, 6], hitch: 12, pipe: 10, pump: 16, log: 12, body: 6, head: true },
  fine: { rim: 20, hub: 8, rainBarrel: [12, 3], barrels: [12, 3], hitch: 12, pipe: 10, pump: 10, log: 6, body: 3 },
  // pump 0: the phone keeps the pump's square stock and spout (the sweep's second round, 2026-12-24)
  light: { rim: 14, hub: 6, rainBarrel: [16, 2], barrels: [13, 2], hitch: 8, pipe: 6, pump: 0, log: 6, body: 0 },
};
/** The near-only level: the kinds with `close` parts, drawn from them this near the eye (metres).
 *  The dealing follows the eye in steps of REDEAL_M, so a thing is always close within 14 m on
 *  Full. Light has none. */
export const CLOSE_M = { full: 26, balanced: 22, light: 0 };

// The item kinds that have round parts, whose geometry differs between ROUND's sets.
const ROUND_KINDS = new Set([K.rain_barrel, K.wagon, K.dray, K.buggy, K.carriage, K.handcart, K.hitching_post, K.barrels, K.shanty, K.pump]);
const CLOSE_KINDS = [K.woodpile, K.pump, K.rain_barrel, K.wagon, K.dray, K.buggy, K.carriage, K.handcart, K.barrels];

class Parts {
  constructor(round = ROUND.fine) { this.list = []; this.round = round; }
  box(x, y, z, sx, sy, sz, col, { rx = 0, ry = 0, rz = 0, flat = false } = {}) {
    const g = new THREE.BoxGeometry(sx, sy, sz);
    // Wood UVs in metres, so the boards keep their width on every face; glass and brick (`flat`)
    // sample one pale texel of the wood picture, so they take their own colour unmarked.
    const uv = g.attributes.uv, dims = [[sz, sy], [sz, sy], [sx, sz], [sx, sz], [sx, sy], [sx, sy]];
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      if (flat) uv.setXY(i, .09, .5);
      else uv.setXY(i, uv.getX(i) * dims[f][0], uv.getY(i) * dims[f][1]);
    }
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
    g.translate(x, y, z);
    this.paint(g, col);
    this.list.push(g);
    return this;
  }
  cyl(x, y, z, r, h, col, { rx = 0, rz = 0, seg = 10, r2 = r, ends = null } = {}) {
    const g = new THREE.CylinderGeometry(r2, r, h, seg, 1, false);
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz)));
    g.translate(x, y, z);
    this.paint(g, col);
    if (ends) {     // the cut ends (the caps' vertices, whose normals ran along the axis)
      const c = g.attributes.color, n0 = g.attributes.normal;
      const ax = new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(rx, 0, rz));
      for (let i = 0; i < c.count; i++) {
        if (Math.abs(n0.getX(i) * ax.x + n0.getY(i) * ax.y + n0.getZ(i) * ax.z) > .9) c.setXYZ(i, ends[0], ends[1], ends[2]);
      }
    }
    this.list.push(g);
    return this;
  }
  /** A cask on its end at (x, z): `r` at the bilge, `end` at foot and head, `h` high, bellied staves
   *  of [sides, steps], a bare iron band at each height of `hoops`. `sunk` lets the head down inside
   *  the chime, as a cooper sets it. */
  cask(x, z, { r, end, h, hoops, band }, [sides, steps], sunk) {
    const at = (y) => end + (r - end) * Math.sin(Math.PI * y / h);
    const turned = (profile, col) => {
      const g = new THREE.LatheGeometry(profile.map(([a, y]) => new THREE.Vector2(a, y)), sides);
      g.translate(x, 0, z); this.paint(g, col); this.list.push(g);
    };
    turned(Array.from({ length: steps + 1 }, (_, k) => [at(h * k / steps), h * k / steps]), COL.log);
    if (sunk) { turned([[end, h], [end - .02, h]], COL.logEnd); turned([[end - .02, h], [end - .024, h - .03]], COL.boardDark); }
    const g = new THREE.CircleGeometry(sunk ? end - .02 : end, sides).rotateX(-Math.PI / 2);
    // the head's own corners fall under the staves' (LatheGeometry starts a quarter turn on)
    g.rotateY(-Math.PI / 2).translate(x, sunk ? h - .03 : h, z);
    this.paint(g, COL.log); this.list.push(g);
    for (const y of hoops) turned([[at(y - band / 2) + .007, y - band / 2], [at(y + band / 2) + .007, y + band / 2]], COL.iron);
    return this;
  }
  /** A panel bent round `path` ([z, y] points, its outer side on the left as it runs), `w` wide in
   *  x and `t` thick, lit as a curve: a sheet, or `closed` a body with flat sides. */
  bent(path, w, t, col, { closed = false } = {}) {
    const n = path.length, out = path.map((p, i) => {
      const a = path[closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    });
    const pos = [], nor = [], idx = [];
    const quad = (a, b, c, d) => idx.push(a, b, c, a, c, d);
    const row = (off, s) => { const v = pos.length / 3; path.forEach(([z, y], i) => { for (const x of [-w / 2, w / 2]) { pos.push(x, y + out[i][1] * off, z + out[i][0] * off); nor.push(0, s * out[i][1], s * out[i][0]); } }); return v; };
    const last = closed ? n : n - 1;
    const outer = row(t, 1);
    for (let i = 0; i < last; i++) { const a = outer + i * 2, b = outer + ((i + 1) % n) * 2; quad(a, b, b + 1, a + 1); }
    if (closed) {      // a body: its two sides, fanned
      for (const x of [-w / 2, w / 2]) { const v = pos.length / 3; path.forEach(([z, y], i) => { pos.push(x, y + out[i][1] * t, z + out[i][0] * t); nor.push(Math.sign(x), 0, 0); });
        for (let i = 1; i < n - 1; i++) if (x > 0) idx.push(v, v + i, v + i + 1); else idx.push(v, v + i + 1, v + i); }
    } else {           // a sheet: its lining and its two edges
      const inner = row(0, -1);
      for (let i = 0; i < last; i++) { const a = inner + i * 2, b = a + 2; quad(a, a + 1, b + 1, b); }
      for (const k of [0, 1]) for (let i = 0; i < last; i++) {   // the edges, each its own corners
        const v = pos.length / 3;
        for (const c of [outer + i * 2 + k, outer + i * 2 + 2 + k, inner + i * 2 + 2 + k, inner + i * 2 + k]) { pos.push(pos[c * 3], pos[c * 3 + 1], pos[c * 3 + 2]); nor.push(k ? 1 : -1, 0, 0); }
        if (k) quad(v, v + 1, v + 2, v + 3); else quad(v, v + 3, v + 2, v + 1);
      }
      for (const [i, j, s] of [[0, 1, -1], [n - 1, n - 2, 1]]) {   // and its two hems
        const v = pos.length / 3, dz = path[i][0] - path[j][0], dy = path[i][1] - path[j][1], l = Math.hypot(dz, dy);
        for (const c of [outer + i * 2, outer + i * 2 + 1, inner + i * 2 + 1, inner + i * 2]) { pos.push(pos[c * 3], pos[c * 3 + 1], pos[c * 3 + 2]); nor.push(0, dy / l, dz / l); }
        if (s > 0) quad(v, v + 3, v + 2, v + 1); else quad(v, v + 1, v + 2, v + 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2).fill(.09), 2));
    g.setIndex(idx);
    this.paint(g, col); this.list.push(g);
    return this;
  }
  /** A spoked wheel standing in the x = const plane, its rim and hub of ROUND[`fine`] sides. */
  wheel(x, z, r, col) {
    const ring = new THREE.TorusGeometry(r - .03, .035, 4, this.round.rim);
    ring.rotateY(Math.PI / 2); ring.translate(x, r, z);
    this.paint(ring, col); this.list.push(ring);
    this.cyl(x, r, z, .07, .14, col, { rz: Math.PI / 2, seg: this.round.hub });
    for (let k = 0; k < 6; k++) this.box(x, r, z, .03, (r - .05) * 2, .03, col, { rx: k * Math.PI / 6 });
    return this;
  }
  paint(g, col) {
    const n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set(col, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    if (g.index) { const ng = g.toNonIndexed(); g.copy(ng); }
  }
  geometry() {
    const g = mergeGeometries(this.list.map((x) => (x.index ? x.toNonIndexed() : x)), false);
    for (const x of this.list) x.dispose();
    g.computeBoundingSphere();
    return g;
  }
}

// T-4388. A single continuous wall up to the roof line. A and B run from
// left to right looking at the front in model space. Reverse for the back.
// Horizontal weatherboards on the gabled buildings (Mountford, DeKoven).
function yardWall(p, [x, z], [u, v], h, end, col, { rise = 0, inside = false, lap = false } = {}) {
  const vertices = [[x, 0, z], [x, h, z], [u, end, v], [u, 0, v]];
  if (rise) vertices.splice(2, 0, [(x + u) / 2, h + rise, (z + v) / 2]);
  const draw = (points, color) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(points.flatMap(([a, y, b]) => {
      const s = Math.hypot(a - x, b - z);
      return lap ? [y, s] : [s, y];
    }), 2));
    g.setIndex(rise ? [0, 1, 2, 0, 2, 3, 0, 3, 4] : [0, 1, 2, 0, 2, 3]);
    g.computeVertexNormals();
    p.paint(g, color);
    p.list.push(g);
  };
  draw(vertices, col);
  if (inside) draw(vertices.reverse(), col.map(c => c * .48));
}

// Low relief on a flush door or sash. Use the existing flat wood sample
// so the painted rails do not stretch the boards behind them.
function facing(p, x, y, z, w, h, col, angle = 0, split = 0) {
  const g = new THREE.PlaneGeometry(w, h);
  const { uv, position } = g.attributes;
  // A split billet tapers a little toward one end.
  if (split) for (let i = 0; i < position.count; i++) {
    position.setX(i, position.getX(i) * (1 + (i < 2 ? split : -split)));
  }
  for (let i = 0; i < uv.count; i++) uv.setXY(i, .09, .5);
  g.rotateY(Math.PI).rotateZ(angle).translate(x, y, z);
  p.paint(g, col);
  p.list.push(g);
}

function yardDoor(p, x, z, w, h, split = false) {
  facing(p, x, h / 2 + .035, z - .008, w + .15, h + .07, COL.log);
  p.box(x, h / 2, z - .026, w, h, .025, COL.door);
  if (split) facing(p, x, h / 2, z - .043, w, .045, COL.black);
  for (const y of split ? [.14, h / 2 - .12, h / 2 + .12, h - .14] : [.16, h - .16]) {
    facing(p, x - w * .23, y, z - .044, w * .55, .055, COL.iron);
  }
  facing(p, x + w * .34, .85, z - .044, .12, .07, COL.iron);
}

function sash(p, x, y, z, w, h) {
  facing(p, x, y, z - .01, w + .13, h + .13, COL.sash);
  facing(p, x, y, z - .02, w, h, COL.pane);
  facing(p, x, y, z - .03, .04, h, COL.sash);
  facing(p, x, y, z - .035, w, .06, COL.sash);
  p.box(x, y - h / 2 - .075, z - .06, w + .23, .08, .12, COL.sash);
}

function shed(p, w, d, hf, hb, col, { open = false } = {}) {
  const a = w / 2, b = d / 2;
  yardWall(p, [a, b], [-a, b], hb, hb, col, { inside: open });
  yardWall(p, [-a, b], [-a, -b], hb, hf, col, { inside: open });
  yardWall(p, [a, -b], [a, b], hf, hb, col, { inside: open });
  if (open) {
    for (const side of [-1, 1]) {
      p.box(side * (a - .06), hf / 2, -b, .12, hf, .12, COL.board);
      p.box(side * (a - .3), hf - .36, -b, .1, .68, .1, COL.board, { rz: side * Math.PI / 4 });
    }
  } else {
    yardWall(p, [-a, -b], [a, -b], hf, hf, col);
    yardDoor(p, 0, -b, Math.min(.75, w * .6), Math.min(1.85, hf - .2));
  }
  const rise = hf - hb, slope = Math.atan2(rise, d);
  p.box(0, hf - .075, -b, w, .15, .14, COL.board);
  p.box(0, (hf + hb) / 2, 0, w + .2, .07, Math.hypot(d, rise) + .25, COL.roof, { rx: slope });
}

function gabled(p, w, d, h, rise, col) {
  const a = w / 2, b = d / 2;
  yardWall(p, [-a, -b], [a, -b], h, h, col, { rise, lap: true });
  yardWall(p, [a, b], [-a, b], h, h, col, { rise, lap: true });
  yardWall(p, [-a, b], [-a, -b], h, h, col, { lap: true });
  yardWall(p, [a, -b], [a, b], h, h, col, { lap: true });
  const slope = Math.atan2(rise, a), half = Math.hypot(a, rise) + .12;
  for (const s of [-1, 1]) {
    const x = s * half / 2 * Math.cos(slope), y = h + rise - half / 2 * Math.sin(slope);
    p.box(x, y, 0, half, .07, d + .25, [.205, .18, .15], { rz: -s * slope });
    for (const end of [-1, 1]) {
      p.box(x, y - .055, end * (b + .08), half, .105, .06, COL.board, { rz: -s * slope });
    }
  }
  p.box(0, h + rise + .01, 0, .12, .07, d + .25, COL.roof);
}

/** A quarter of a round corner as [z, y] points: centre, radius, from angle a to b in n steps. */
const corner = (z, y, r, a, b, n) => Array.from({ length: n + 1 }, (_, k) => {
  const t = a + (b - a) * k / n;
  return [z + r * Math.cos(t), y + r * Math.sin(t)];
});

function itemModels(round = ROUND.fine) {
  const m = {};
  let p;
  // Privy: a narrow shed with a door, a vent cut over it.
  p = new Parts(); shed(p, 1.2, 1.3, 2.2, 1.85, COL.board); p.box(0, 2.0, -.67, .3, .08, .02, COL.black); m[K.privy] = p.geometry();
  // Woodshed: open toward the yard, cordwood stacked inside.
  p = new Parts(); shed(p, 3.0, 2.0, 2.2, 1.7, COL.boardDark, { open: true });
  p.box(0, .45, .2, 2.7, .9, 1.2, COL.bark); // The sawn faces of staggered billets in the dark stack.
  for (let j = 0; j < 4; j++) for (let i = 0; i < 11 - j % 2; i++) {
    const x = (i - 5 + .5 * (j % 2)) * .24;
    const grain = Math.sin(i * 37 + j * 13);
    const end = COL.logEnd.map(c => c * (.9 + grain * .21));
    facing(p, x, .12 + .22 * j, -.415, .19, .185 + grain * .018, end, grain * .075, i % 2 ? -.22 : .22);
  }
  m[K.woodshed] = p.geometry();
  // Coal shed: closed, a plank door.
  p = new Parts(); shed(p, 2.2, 1.8, 1.95, 1.6, COL.boardDark); m[K.coalshed] = p.geometry();
  // Woodpile: two ricks of stove wood, the ends showing (length 2.4, scaled per lot).
  p = new Parts(round);
  seed = 41;
  for (let row = 0; row < 4; row++) for (let k = 0; k < 6 - (row === 3 ? 2 : 0); k++) {
    const r = .055 + rnd() * .035, v = .85 + rnd() * .3;
    p.cyl((rnd() - .5) * .12, .08 + row * .15, -.33 + k * .13 + (row % 2) * .065, r, 2.4 - rnd() * .15,
      COL.bark.map((c) => c * v), { rz: Math.PI / 2, seg: round.log, ends: COL.logEnd.map((c) => c * v) });
  }
  p.box(-1.15, .5, 0, .08, 1.0, .08, COL.boardDark).box(1.15, .5, 0, .08, 1.0, .08, COL.boardDark);
  m[K.woodpile] = p.geometry();
  // Hen house: small gabled house, a ramp.
  p = new Parts(); gabled(p, 1.6, 1.3, .95, .45, COL.board); facing(p, 0, .54, -.66, .35, .45, COL.black);
  p.box(0, .17, -.95, .3, .03, .68, COL.boardDark, { rx: -.48 }); m[K.coop] = p.geometry();
  // Cow shed: gabled, a Dutch door, hay in the loft opening.
  p = new Parts(); gabled(p, 3.4, 2.8, 2.1, 1.1, COL.boardDark); yardDoor(p, 0, -1.4, .95, 1.9, true);
  facing(p, 0, 2.5, -1.41, .85, .58, COL.black);
  p.box(0, 2.5, -1.435, .7, .5, .03, COL.hay); m[K.cowshed] = p.geometry();
  // Pig pen: a low board pen and a lean-to.
  { const q = new Parts(); q.box(0, .45, -1.15, 3.0, .9, .05, COL.boardDark).box(-1.48, .45, 0, .05, .9, 2.3, COL.boardDark).box(1.48, .45, 0, .05, .9, 2.3, COL.boardDark);
    q.box(1.0, .6, .4, 1.0, 1.2, 1.4, COL.boardDark); q.box(1.0, 1.25, .4, 1.15, .05, 1.55, COL.roof, { rx: -.2 }); q.box(-.6, .15, -.6, .9, .25, .3, COL.boardDark);
    m[K.pigpen] = q.geometry(); }
  // Pump: a wooden pump stock on a plank platform, iron spout and handle. The stock is a bored
  // log and the spout a pipe: round on Full and Balanced (the sweep's second round, 2026-12-24).
  p = new Parts(); p.box(0, .04, 0, .9, .08, .9, COL.boardDark);
  if (round.pump) p.cyl(0, .7, 0, .1, 1.3, COL.board, { seg: round.pump }).cyl(0, .95, -.18, .03, .25, COL.iron, { rx: Math.PI / 2, seg: 8 });
  else p.box(0, .7, 0, .2, 1.3, .2, COL.board).box(0, .95, -.18, .06, .06, .25, COL.iron);
  p.box(.12, 1.32, 0, .04, .04, .55, COL.iron, { rx: .5 }).box(0, .1, -.38, .35, .12, .25, COL.boardDark);
  m[K.pump] = p.geometry();
  // Rain barrel.
  const rb = round.rainBarrel;
  p = new Parts(); p.cask(0, 0, { r: .3, end: .265, h: .9, hoops: [.2, .72], band: .04 }, rb, round.head);
  m[K.rain_barrel] = p.geometry();
  // Clothes post: a post with its cross arm (two to a line; the line is drawn apart).
  p = new Parts(); p.box(0, 1.1, 0, .1, 2.2, .1, COL.board).box(0, 2.1, 0, .06, .06, .7, COL.board); m.post = p.geometry();
  // Rigs. Spring wagon: a box on four wheels, a seat, shafts down.
  p = new Parts(round);
  p.box(0, 1.0, 0, 1.15, .32, 2.8, COL.body).box(0, .82, 0, 1.0, .06, 2.9, COL.boardDark).box(0, 1.35, -.6, 1.1, .1, .4, COL.seat);
  for (const x of [-.62, .62]) { p.wheel(x, -.95, .42, COL.wheel).wheel(x, .95, .52, COL.wheel); p.box(x * .7, .35, -2.3, .05, .05, 2.4, COL.shaft, { rx: .28 }); }
  m[K.wagon] = p.geometry();
  // Dray: a long low platform on small wheels, a stake at each corner, the pole down.
  p = new Parts(round);
  p.box(0, .78, .3, 1.3, .1, 4.0, COL.boardDark);
  for (const x of [-.6, .6]) for (const z of [-1.6, 2.2]) p.box(x, 1.05, z, .07, .5, .07, COL.boardDark);
  for (const x of [-.62, .62]) { p.wheel(x, -1.2, .36, COL.wheel).wheel(x, 1.6, .46, COL.wheel); }
  p.box(0, .35, -2.5, .08, .08, 2.2, COL.shaft, { rx: .28 });
  m[K.dray] = p.geometry();
  // Buggy: a light body, a black folding top, tall thin wheels, shafts down.
  p = new Parts(round);
  p.box(0, 1.0, .2, .95, .3, 1.5, COL.black).box(0, 1.35, .45, .95, .12, .55, COL.seat);
  if (round.body) p.bent([[.15, 1.92], ...corner(.415, 1.665, .285, Math.PI / 2, 0, round.body), [.675, 1.35]], 1, .03, COL.black);   // the leather over its bows
  else p.box(0, 1.65, .7, 1.0, .6, .05, COL.black).box(0, 1.95, .45, 1.0, .05, .6, COL.black);
  for (const x of [-.6, .6]) { p.wheel(x, -.55, .5, COL.wheelY).wheel(x, .85, .55, COL.wheelY); p.box(x * .75, .35, -1.9, .04, .04, 2.6, COL.shaft, { rx: .27 }); }
  m[K.buggy] = p.geometry();
  // Carriage: a closed body, the driver's box before it, lamps.
  p = new Parts(round);
  if (round.body) {     // the body sweeps up under both ends; the roof is a little crowned
    p.bent([...corner(-.3, 1.85, .1, Math.PI, Math.PI / 2, 2), ...corner(1.2, 1.85, .1, Math.PI / 2, 0, 2),
      ...corner(.95, 1.1, .35, 0, -Math.PI / 2, round.body), ...corner(-.05, 1.1, .35, -Math.PI / 2, -Math.PI, round.body)], 1.25, 0, COL.black, { closed: true });
    p.bent([[-.45, 1.94], [-.15, 1.968], [.45, 1.98], [1.05, 1.968], [1.35, 1.94]], 1.3, .045, COL.black);
  } else p.box(0, 1.35, .45, 1.25, 1.2, 1.7, COL.black).box(0, 2.0, .45, 1.3, .05, 1.8, COL.black);
  p.box(0, 1.55, -.55, 1.15, .7, .5, COL.black)
    .box(0, 1.5, -.4, .02, .5, .4, COL.seat).box(-.66, 1.6, -.2, .06, .14, .06, COL.wheelY).box(.66, 1.6, -.2, .06, .14, .06, COL.wheelY);
  for (const x of [-.7, .7]) { p.wheel(x, -1.0, .45, COL.black).wheel(x, 1.1, .58, COL.black); p.box(x * .6, .35, -2.3, .05, .05, 2.4, COL.shaft, { rx: .28 }); }
  m[K.carriage] = p.geometry();
  // Handcart: a box on two wheels, its handles down.
  p = new Parts(round); p.box(0, .6, .2, .9, .35, 1.1, COL.board);
  for (const x of [-.55, .55]) { p.wheel(x, .2, .45, COL.wheel); p.box(x * .6, .3, -.7, .05, .05, 1.0, COL.board, { rx: .45 }); }
  m[K.handcart] = p.geometry();
  // Ash box, hitching post, barrels at a back door, bench.
  p = new Parts(); p.box(0, .3, 0, .9, .6, .6, COL.boardDark).box(0, .66, .02, .95, .05, .66, COL.boardDark, { rx: -.12 }); m[K.ash_box] = p.geometry();
  p = new Parts(); p.cyl(0, .55, 0, .07, 1.1, COL.iron, { seg: round.hitch }).cyl(0, 1.12, 0, .1, .1, COL.iron, { seg: round.hitch }); m[K.hitching_post] = p.geometry();
  p = new Parts();
  for (const [x, z] of [[-.45, .2], [.2, .3], [-.05, -.35]]) p.cask(x, z, { r: .28, end: .245, h: .84, hoops: [.2, .65], band: .03 }, round.barrels, round.head);
  p.box(.55, .25, -.25, .55, .5, .5, COL.board); m[K.barrels] = p.geometry();
  p = new Parts(); p.box(0, .45, 0, 1.4, .05, .35, COL.white).box(0, .75, .17, 1.4, .3, .04, COL.white)
    .box(-.6, .22, 0, .05, .45, .3, COL.white).box(.6, .22, 0, .05, .45, .3, COL.white); m[K.bench] = p.geometry();
  // T-4007. Rear cottage: a storey-and-a-half frame house, its ridge along the back fence, the door
  // and two windows on the side toward the yard (-z), a brick chimney on the ridge.
  p = new Parts();
  gabled(p, 5.5, 7.3, 3, 2, COL.board);
  for (const g of p.list) g.rotateY(Math.PI / 2);
  yardDoor(p, -1.2, -2.75, .85, 2);
  for (const x of [.6, 2.4]) sash(p, x, 1.55, -2.75, .75, 1.1);
  p.box(1.6, 5.2, 0, .5, 1.1, .5, COL.brick, { flat: true });
  p.box(1.6, 5.75, 0, .61, .13, .61, COL.brick, { flat: true });
  m[K.rear_cottage] = p.geometry();
  // Shanty: rough boards under a shed roof, a door, one small window, a stovepipe through the roof.
  p = new Parts(); shed(p, 4.9, 3.7, 2.45, 1.95, COL.boardDark);
  sash(p, 1.3, 1.45, -1.85, .55, .5);
  p.cyl(-1.4, 2.55, .6, .08, 1.1, COL.soot, { seg: round.pipe });
  m[K.shanty] = p.geometry();
  // Summer kitchen: a small gabled frame kitchen, a door, a brick chimney at its back gable.
  p = new Parts(); gabled(p, 3.0, 3.2, 2.2, 1.1, COL.board);
  p.box(0, .95, -1.62, .8, 1.9, .03, COL.door); p.box(.8, 3.3, 1.2, .45, 1.3, .45, COL.brick, { flat: true });
  m[K.summer_kitchen] = p.geometry();
  // Greenhouse: sashes on a low brick wall, a glass roof, a brick stove end.
  p = new Parts();
  { const w = 3.8, d = 12, wall = .6, h = 1.7, rise = 1.0, slope = Math.atan2(rise, w / 2), half = Math.hypot(w / 2, rise) + .06;
    p.box(0, wall / 2, 0, w, wall, d, COL.brick, { flat: true });
    p.box(0, wall + (h - wall) / 2, 0, w - .1, h - wall, d - .1, COL.glass, { flat: true });
    p.box(-w / 4, h + rise / 2, 0, half, .04, d, COL.glass, { rz: slope, flat: true });
    p.box(w / 4, h + rise / 2, 0, half, .04, d, COL.glass, { rz: -slope, flat: true });
    for (let k = 0; k <= 6; k++) p.box(0, h + .02, -d / 2 + k * d / 6, w + .02, .06, .06, COL.sash, { flat: true });
    p.box(0, h + rise, 0, .1, .1, d + .05, COL.sash, { flat: true });
    p.box(0, 1.2, d / 2 - .5, w, 2.4, 1.0, COL.brick, { flat: true }); }
  m[K.greenhouse] = p.geometry();
  // Conservatory: a glass house in white sashes on a stone base, its roof hipped to a ridge.
  p = new Parts();
  { const w = 3.4, d = 6.0, h = 2.7, rise = 1.0, slope = Math.atan2(rise, w / 2), half = Math.hypot(w / 2, rise) + .06;
    p.box(0, .25, 0, w, .5, d, COL.stone, { flat: true });
    p.box(0, .5 + (h - .5) / 2, 0, w - .06, h - .5, d - .06, COL.glass, { flat: true });
    for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) p.box(x * .98, h / 2, z * .99, .08, h, .08, COL.sash, { flat: true });
    p.box(0, h, 0, w + .04, .08, d + .04, COL.sash, { flat: true });
    p.box(-w / 4, h + rise / 2, 0, half, .04, d - .4, COL.glass, { rz: slope, flat: true });
    p.box(w / 4, h + rise / 2, 0, half, .04, d - .4, COL.glass, { rz: -slope, flat: true });
    p.box(0, h + rise, 0, .1, .1, d - .4, COL.sash, { flat: true }); }
  m[K.conservatory] = p.geometry();
  return m;
}

/** Radial planes for the woody shrubs and smaller flowering clumps. */
function crossGeometry(w, h, n = 3) {
  const list = [];
  for (let k = 0; k < n; k++) {
    const g = new THREE.PlaneGeometry(w, h);
    g.translate(0, h / 2, 0);
    g.rotateY(k * Math.PI / n);
    list.push(g);
  }
  const g = mergeGeometries(list, false);
  list.forEach((x) => x.dispose());
  return g;
}

// ------------------------------------------------------------------------------------------
// The plants' wind (T-3930): crop rows, flower rows and bushes bend from the soil on the
// town's shared gust (garden-wind.js), like the 1835/1904 kitchen gardens. The foot of every
// card is fixed (the bend grows with height squared); the tip's freedom rises with height.
// Bushes are woody, so their tips move less than a crop's leaves. Light keeps the bend and
// drops the tip flutter. Soil, fences, sheds and rigs never move.

export const PLANT_TIP = Object.freeze({ crops: 1, flowers: 1, shrub: .55 });

/** Adds the per-vertex `aGardenWind` byte to a plant card: bend everywhere, tip by height. */
export function windPlantGeometry(geometry, tip = 1) {
  const pos = geometry.attributes.position;
  let top = 0;
  for (let i = 0; i < pos.count; i++) top = Math.max(top, pos.getY(i));
  const a = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) a[i] = packGardenWind(true, top > 0 ? tip * Math.max(0, pos.getY(i)) / top : 0);
  geometry.setAttribute('aGardenWind', new THREE.BufferAttribute(a, 1));
  return geometry;
}

// ------------------------------------------------------------------------------------------
// The instanced material: a map repeated per instance (aRep), or not.

function repeatedMaterial(params, name) {
  const m = new THREE.MeshStandardMaterial({ roughness: .95, metalness: 0, ...params });
  m.name = name;
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = 'attribute vec2 aRep;\n' + shader.vertexShader.replace('#include <uv_vertex>',
      '#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv = ( mapTransform * vec3( MAP_UV * aRep, 1 ) ).xy;\n#endif');
  };
  m.customProgramCacheKey = () => `chicago4d-lots-rep-${name}`;
  return m;
}

function instanced(geometry, material, capacity, { rep = false } = {}) {
  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, capacity));
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, capacity) * 3).fill(1), 3);
  mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  if (rep) {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, capacity) * 2).fill(1), 2);
    a.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aRep', a);
    mesh.userData.rep = a;
  }
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.userData.capacity = Math.max(1, capacity);
  return mesh;
}

/** A writer of instances into one mesh: matrix (Y rotation, scale), colour, repeat. */
class Writer {
  constructor(mesh) { this.mesh = mesh; this.n = 0; }
  reset() { this.n = 0; }
  push(x, y, z, rot, sx, sy, sz, r, g, b, ru = 1, rv = 1) {
    const mesh = this.mesh;
    if (this.n >= mesh.userData.capacity) return false;
    const i = this.n++, m = mesh.instanceMatrix.array, o = i * 16, c = Math.cos(rot), s = Math.sin(rot);
    m[o] = c * sx; m[o + 1] = 0; m[o + 2] = -s * sx; m[o + 3] = 0;
    m[o + 4] = 0; m[o + 5] = sy; m[o + 6] = 0; m[o + 7] = 0;
    m[o + 8] = s * sz; m[o + 9] = 0; m[o + 10] = c * sz; m[o + 11] = 0;
    m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1;
    const col = mesh.instanceColor.array; col[i * 3] = r; col[i * 3 + 1] = g; col[i * 3 + 2] = b;
    if (mesh.userData.rep) { const a = mesh.userData.rep.array; a[i * 2] = ru; a[i * 2 + 1] = rv; }
    return true;
  }
  commit() {
    const mesh = this.mesh;
    mesh.count = this.n;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
    if (mesh.userData.rep) mesh.userData.rep.needsUpdate = true;
  }
}

// ------------------------------------------------------------------------------------------

export async function createLots1871({ dataBase = null, doc = null, terrain = null, problems = [], detail = 'full',
  floorAt = null, rings = null, season: season0 = 'fall' } = {}) {
  const group = new THREE.Group();
  group.name = 'lots-1871';
  const stats = { lots: 0, fences: 0, items: 0, grounds: 0, drawn: 0, drawCalls: 0, triangles: 0, deals: 0, burnt: 0 };
  const inert = { group, stats, setDetail() {}, setSeason() {}, setFire() {}, update() {}, records: [] };
  if (!doc) {
    if (!dataBase) return inert;
    try {
      const r = await fetch(new URL('lots/1871.json', dataBase));
      if (!r.ok) throw Error(`HTTP ${r.status}`);
      doc = await r.json();
    } catch (err) {
      problems.push(`lots 1871: ${err.message} — no lots are drawn`);
      return inert;
    }
  }
  const ground = (e, n) => {
    const f = floorAt?.(e, n);
    if (Number.isFinite(f)) return f;
    const t = terrain?.surfaceHeight?.(e, n);
    return Number.isFinite(t) ? t : 3.2;
  };
  const ringRadius = rings?.radius_m ?? { full: 200, balanced: 150, light: 100 };

  // ---- expand the lots into world records, indexed by cell -------------------------------
  // fences: [type, ax, an, bx, bn, y, lot]   items: [kind, e, n, y, rot, var, lot, cls]
  // grounds: [kind, e, n, y, rot, w, l, lot]
  const FEN = 7, ITM = 8, GRD = 8;
  const fences = [], items = [], grounds = [];
  const cells = new Map();
  const cellOf = (e, n) => {
    const key = `${Math.floor(e / CELL_M)},${Math.floor(n / CELL_M)}`;
    let c = cells.get(key);
    if (!c) cells.set(key, c = { e: (Math.floor(e / CELL_M) + .5) * CELL_M, n: (Math.floor(n / CELL_M) + .5) * CELL_M, f: [], i: [], g: [] });
    return c;
  };
  const lotE = [], lotN = [], lotRing = [], lotWear = [];
  for (const row of doc.lots ?? []) {
    const [, e, n, bearing, cls, , , ringM, fl, il, gl] = row;
    const li = lotE.length;
    lotE.push(e); lotN.push(n); lotRing.push(ringM);
    lotWear.push(fenceWear(cls, e, n));
    const b = bearing * Math.PI / 180, fe = Math.sin(b), fn = Math.cos(b), se = fn, sn = -fe;
    const W = (x, y) => [e + se * x + fe * y, n + sn * x + fn * y];
    // The lot's frame turned into three's: local +x → the lot's right.
    const theta = Math.atan2(sn, se);
    const y0 = ground(e, n);
    // T-4388. In decimetres, mark just the ends beside the front walk.
    // A clipped run elsewhere or a gap to the alley is never a gate.
    const walk = gl[0] === G.walk_plank || gl[0] === G.walk_flag;
    for (let k = 0; k + 4 < fl.length; k += 5) {
      const [a, c] = [W(fl[k + 1] / 10, fl[k + 2] / 10), W(fl[k + 3] / 10, fl[k + 4] / 10)];
      const idx = fences.length / FEN;
      let code = fl[k];
      if (walk && (code & 15) !== F.hedge && fl[k + 2] === fl[k + 4] &&
          Math.abs(fl[k + 2] - gl[2] - gl[4] / 2) <= 2) {
        const start = fl[k + 1] - gl[1], end = gl[1] - fl[k + 3];
        if (start >= 6 && start <= 10) code |= GATE_START;
        if (end >= 6 && end <= 10) code |= GATE_END;
        // Only a matching pair with ample yard depth can take an open
        // gate. Two half leaves on wide entries, one on the left otherwise.
        if ((code & JAMB) && gl[4] >= 65 && (code & 15) !== F.post_rail) {
          const right = code & GATE_START, other = right ? k - 5 : k + 5;
          const opposite = right ? gl[1] - fl[other + 3] : fl[other + 1] - gl[1];
          if (fl[other] === fl[k] && fl[other + 2] === fl[k + 2] && fl[other + 4] === fl[k + 2] &&
              opposite >= 6 && opposite <= 10) {
            const gap = (right ? start : end) + opposite;
            const width = gap >= 18 ? gap / 2 : right ? 0 : gap;
            // Some wide gates have a hitching post tight to the right
            // jamb. Leave both leaves off where they would touch.
            const rightX = right ? fl[k + 1] : fl[other + 1];
            let clear = true;
            if (gap >= 18) for (let j = 0; j < il.length; j += 5) {
              if (il[j] === K.hitching_post && Math.abs(il[j + 1] - rightX) <= 3 &&
                  Math.abs(il[j + 2] - fl[k + 2]) <= 12) clear = false;
            }
            if (clear) code |= Math.round(width) << LEAF_SHIFT;
          }
        }
      }
      fences.push(code, a[0], a[1], c[0], c[1], ground((a[0] + c[0]) / 2, (a[1] + c[1]) / 2), li);
      cellOf((a[0] + c[0]) / 2, (a[1] + c[1]) / 2).f.push(idx);
    }
    for (let k = 0; k + 4 < il.length; k += 5) {
      const p = W(il[k + 1] / 10, il[k + 2] / 10);
      const idx = items.length / ITM;
      items.push(il[k], p[0], p[1], ground(p[0], p[1]), theta - il[k + 3] * 15 * Math.PI / 180, il[k + 4], li, cls);
      cellOf(p[0], p[1]).i.push(idx);
    }
    for (let k = 0; k + 4 < gl.length; k += 5) {
      const p = W(gl[k + 1] / 10, gl[k + 2] / 10);
      const idx = grounds.length / GRD;
      grounds.push(gl[k], p[0], p[1], y0, theta, gl[k + 3] / 10, gl[k + 4] / 10, li);
      cellOf(p[0], p[1]).g.push(idx);
    }
  }
  // T-4009: float32, as the instance matrices they are written into are (a metre's position is
  // kept to the millimetre across the city); float64 kept 25 MB of a phone's page for nothing.
  const FA = Float32Array.from(fences), IA = Float32Array.from(items), GA = Float32Array.from(grounds);
  // And the lots document itself goes once it is laid out: every row's fences, items and grounds
  // are in the arrays above, and nothing reads a row again (the lot's card is the layer's own).
  const lotsCard = doc.card ?? null;
  doc = null;
  stats.lots = lotE.length; stats.fences = FA.length / FEN; stats.items = IA.length / ITM; stats.grounds = GA.length / GRD;
  const cellList = [...cells.values()];

  // ---- materials and meshes ----------------------------------------------------------------
  const mats = [];
  const keep = (m, snow = 1) => { patchSeason(m, snow); mats.push(m); return m; };
  const meshes = [];
  const add = (mesh) => { group.add(mesh); meshes.push(mesh); return mesh; };
  const quad = new THREE.PlaneGeometry(1, 1).translate(.5, .5, 0);
  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0);

  const fenceMesh = {};
  for (const pat of ['picket', 'boards', 'rail', 'iron', 'lath']) {
    const m = keep(repeatedMaterial({ map: fencePicture(pat), alphaTest: .5, side: THREE.DoubleSide }, `fence-${pat}`), .6);
    fenceMesh[pat] = add(instanced(quad.clone(), m, 4096, { rep: true }));
    fenceMesh[pat].name = `lots-fence-${pat}`;
  }
  const woodMap = woodPicture();
  const solidMat = keep(repeatedMaterial({ map: woodMap }, 'solid'));
  const solid = add(instanced(box.clone(), solidMat, 4096, { rep: true }));
  solid.name = 'lots-far';
  const leafMap = leafPicture();
  const hedgeMat = keep(repeatedMaterial({ map: leafMap, alphaTest: .4 }, 'hedge'), .8);
  const hedge = add(instanced(box.clone(), hedgeMat, 1024, { rep: true }));      // past NEAR
  hedge.name = 'lots-hedge';
  const hedgeNearMat = keep(hedgeMaterial({ map: leafMap, alphaTest: .4 }, 'hedge-near'), .8);
  const hedgeNear = add(instanced(hedgeGeometry(), hedgeNearMat, 512, { rep: true }));
  hedgeNear.name = 'lots-hedge-near';
  // a flower bed's oval, its rim round where a visitor stands over it (Light keeps its sixteen sides)
  const bedOval = (d) => new THREE.CircleGeometry(.5, d === 'light' ? 16 : 32).rotateX(-Math.PI / 2);
  const groundMesh = {};
  for (const [code, gdef] of Object.entries(GROUND)) {
    const m = keep(repeatedMaterial({ map: groundPicture(gdef.tex), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 - +code }, `ground-${gdef.tex}`), 1);
    const soil = +code === G.flower_bed ? bedOval(detail) : flat.clone();
    groundMesh[code] = add(instanced(soil, m, 2048, { rep: true }));
    groundMesh[code].name = `lots-ground-${gdef.tex}`;
    groundMesh[code].receiveShadow = true;
  }
  // The round things' two sets (ROUND): the one this tier draws goes into the meshes; setDetail
  // builds the other the first time it crosses Light's line and swaps the kinds with round parts.
  const roundOf = (d) => (d === 'light' ? ROUND.light : ROUND.fine);
  const modelSets = new Map();
  const modelsFor = (round) => {
    if (!modelSets.has(round)) {
      const set = itemModels(round);
      if (modelSets.size) for (const code of Object.keys(set)) if (!ROUND_KINDS.has(+code)) { set[code]?.dispose(); delete set[code]; }
      modelSets.set(round, set);
    }
    return modelSets.get(round);
  };
  const models = modelsFor(roundOf(detail));
  const itemMat = keep(repeatedMaterial({ map: woodMap, vertexColors: true }, 'items'));
  const itemMesh = {};
  for (const [code, geo] of Object.entries(models)) {
    if (!geo) continue;
    itemMesh[code] = add(instanced(geo, itemMat, 512, { rep: true }));
    itemMesh[code].name = `lots-item-${code}`;
    itemMesh[code].castShadow = true;
    itemMesh[code].receiveShadow = true;
  }
  // The near-only level (CLOSE_M): a second mesh for each kind with round parts, built when a tier
  // that draws it is first asked for (a phone on Light never holds one).
  const closeMesh = {};
  const buildClose = (shadow) => {
    const set = itemModels(ROUND.close);
    for (const [code, geo] of Object.entries(set)) {
      if (!CLOSE_KINDS.includes(+code)) { geo.dispose(); continue; }
      const mesh = closeMesh[code] = add(instanced(geo, itemMat, 32, { rep: true }));
      mesh.name = `lots-close-${code}`;
      mesh.castShadow = shadow; mesh.receiveShadow = true;
    }
  };
  if (CLOSE_M[detail] !== 0) buildClose(true);
  // Plants: garden rows, flower rows, bushes; their pictures follow the Season.
  const plantMat = {};
  const plantMesh = {};
  const plantFlutter = { value: detail === 'light' ? 0 : 1 };
  for (const kind of ['crops', 'flowers', 'shrub']) {
    plantMat[kind] = keep(repeatedMaterial({ map: plantPicture(kind, 'fall'), alphaTest: .45, side: THREE.DoubleSide }, `plant-${kind}`), .5);
    patchGardenWind(plantMat[kind], { leaves: true, flutter: plantFlutter });
    const shape = kind === 'shrub' ? crossGeometry(1.3, 1.7)
      : kind === 'flowers' ? crossGeometry(1, 1, 2) : quad.clone();
    const geo = windPlantGeometry(shape, PLANT_TIP[kind]);
    plantMesh[kind] = add(instanced(geo, plantMat[kind], 2048, { rep: true }));
    plantMesh[kind].name = `lots-plant-${kind}`;
  }
  const plantPictures = { fall: { crops: plantMat.crops.map, flowers: plantMat.flowers.map, shrub: plantMat.shrub.map } };
  let season = 'fall';

  /** Give a mesh another geometry: its repeats go with the mesh, the old one's GPU copy goes. */
  const reshape = (mesh, geo) => {
    mesh.geometry.deleteAttribute('aRep');
    mesh.geometry.dispose();
    geo.setAttribute('aRep', mesh.userData.rep);
    mesh.geometry = geo;
  };
  const writers = new Map();
  const W = (mesh) => { let w = writers.get(mesh); if (!w) writers.set(mesh, w = new Writer(mesh)); return w; };
  const grow = (mesh, need) => {
    if (need <= mesh.userData.capacity) return mesh;
    const cap = Math.ceil(need * 1.3);
    mesh.dispose?.();          // drops the old instance buffers; three uploads the new ones
    mesh.userData.capacity = cap;
    mesh.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(cap * 16), 16).setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3).setUsage(THREE.DynamicDrawUsage);
    if (mesh.userData.rep) {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2).fill(1), 2).setUsage(THREE.DynamicDrawUsage);
      mesh.geometry.setAttribute('aRep', a);
      mesh.userData.rep = a;
    }
    return mesh;
  };

  // ---- the fire -----------------------------------------------------------------------------
  let fire = null, fireStep = null;
  const lotCatch = new Float64Array(lotE.length).fill(NaN);
  /** 0 untouched, 1 burning (charred), 2 gone. */
  const lotFire = (li) => {
    if (!fire) return 0;
    const m = fire.minute;
    if (!Number.isFinite(m)) return 0;
    let c = lotCatch[li];
    if (Number.isNaN(c)) { const v = fire.catchMinute?.(lotE[li], lotN[li]); lotCatch[li] = c = (v === null || !Number.isFinite(v)) ? Infinity : v; }
    if (m < c) return 0;
    return m - c >= BURN_GONE_MIN ? 2 : 1;
  };
  const CHAR = .22;

  // ---- dealing ---------------------------------------------------------------------------------
  let level = REACH[detail] ? detail : 'full';
  let last = null, dirty = true;
  const camE = { e: 0, n: 0 };
  function deal(e, n) {
    stats.deals++;
    const reach = REACH[level];
    const far2 = reach.far * reach.far, near2 = reach.near * reach.near, close2 = CLOSE_M[level] ** 2, plant2 = reach.plants * reach.plants;
    const near = cellList.filter((c) => Math.hypot(c.e - e, c.n - n) < reach.far + CELL_M * .72);
    // Count first, so every mesh can be grown before it is written.
    for (const w of writers.values()) w.reset();
    const need = new Map();
    const want = (mesh, k = 1) => need.set(mesh, (need.get(mesh) ?? 0) + k);
    for (const c of near) {
      for (const i of c.f) {
        const o = i * FEN, raw = FA[o], t = raw & 15, d = FENCE[t];
        if (t === F.hedge) { want(hedge); want(hedgeNear); continue; }
        want(fenceMesh[d.pat]);
        if (t === F.iron) want(solid);
        if (!(raw & JAMB) || lotRing[FA[o + 6]] < ringRadius[level]) continue;
        const de = (FA[o + 1] + FA[o + 3]) / 2 - e, dn = (FA[o + 2] + FA[o + 4]) / 2 - n;
        if (de * de + dn * dn < near2) {
          want(solid, 6); // jamb, cap, crown, rail, stile, coping
          if (raw >> LEAF_SHIFT) want(fenceMesh[d.pat]);
        }
      }
      for (const i of c.i) { const k = IA[i * ITM]; want(itemMesh[k] ?? solid); want(solid); if (closeMesh[k] && (IA[i * ITM + 1] - e) ** 2 + (IA[i * ITM + 2] - n) ** 2 < close2) want(closeMesh[k]); if (k === K.clothes_line) { want(itemMesh.post, 2); } if (k === K.shrub) want(plantMesh.shrub); }
      for (const i of c.g) {
        const o = i * GRD, k = GA[o];
        want(groundMesh[k]);
        if (k === G.garden) want(plantMesh.crops, 1 + GA[o + 6] / .7);
        // Distant beds have soil only. Do not allocate their flower matrices.
        if (k === G.flower_bed && (GA[o + 1] - e) ** 2 + (GA[o + 2] - n) ** 2 <= plant2) want(plantMesh.flowers, 9);
      }
    }
    for (const [mesh, k] of need) grow(mesh, k);
    let burnt = 0;
    // Fences.
    for (const c of near) for (const i of c.f) {
      const o = i * FEN, raw = FA[o], t = raw & 15, ax = FA[o + 1], an = FA[o + 2], bx = FA[o + 3], bn = FA[o + 4], y = FA[o + 5], li = FA[o + 6];
      const me = (ax + bx) / 2 - e, mn = (an + bn) / 2 - n;
      if (me * me + mn * mn > far2) continue;
      const d = FENCE[t];
      // Where city-fronts.js builds its own picket fence before a house, inside the detail
      // rings, this layer's front fence gives way to it.
      if ((raw & 16) && lotRing[li] < ringRadius[level]) continue;
      const fs = lotFire(li);
      if (fs === 2 && WOODEN_FENCE(t)) { burnt++; continue; }
      const k = fs ? CHAR : 1;
      const L = Math.hypot(bx - ax, bn - an), rot = Math.atan2(bn - an, bx - ax);
      if (d.pat === 'hedge') {
        // Near the eye the clipped shape (its leaves reach over the run's ends a little, so the
        // returns meet the front without a notch); beyond, the box. Winter: the bare twigs' tone.
        const close = me * me + mn * mn < near2, mesh = close ? hedgeNear : hedge;
        const Lh = close ? L + .3 : L;
        const hh = .85 + .5 * (((Math.sin(ax * 3.1 + an * 1.7) * 43758.5453) % 1 + 1) % 1);
        if (season === 'winter') { W(mesh).push((ax + bx) / 2, y, -(an + bn) / 2, rot, Lh, hh, .7, k, k, k, Lh / 2, 1); continue; }
        const tone = .92 + .16 * (((Math.sin(ax * 7.7 + an * 5.3) * 24634.6345) % 1 + 1) % 1);   // one hedge greener than the next
        // T-4627: privet holds its leaves green into October; the fall tint was a khaki (red
        // half again, green down a fifth) that read as camouflage. A little duller, no more.
        W(mesh).push((ax + bx) / 2, y, -(an + bn) / 2, rot, Lh, hh, close ? .8 : .75, d.rgb[0] * k * tone * (season === 'fall' ? 1.1 : 1),
          d.rgb[1] * k * tone * (season === 'fall' ? .96 : 1), d.rgb[2] * k * tone,
          Lh / 2.5, close ? hh / 2 : hh / 2.5);
        continue;
      }
      const base = d.base ?? 0;
      // T-4627: a wooden fence wears with its lot (lotWear): the paint gone dingy, the boards grey
      const wear = t === F.iron ? 0 : lotWear[li];
      const r = d.rgb[0] + (FENCE_GREY[0] - d.rgb[0]) * wear, g = d.rgb[1] + (FENCE_GREY[1] - d.rgb[1]) * wear,
        b = d.rgb[2] + (FENCE_GREY[2] - d.rgb[2]) * wear;
      const gate = (raw & JAMB) && lotRing[li] >= ringRadius[level];
      const close = gate && me * me + mn * mn < near2;
      if (base) {
        const c = fs ? .5 : 1, h = close ? base - .065 : base;
        const stone = (foot, h, depth, tone) => W(solid).push((ax + bx) / 2, y + foot, -(an + bn) / 2,
          rot, L, h, depth, tone, tone * .96, tone * .88, L / 6, .4);
        stone(0, h, .26, .66 * c);
        if (close) stone(h, base - h, .3, .75 * c);
      }
      const reps = gate ? Math.max(.5, Math.round(2 * L / d.tile) / 2) : L / d.tile;
      W(fenceMesh[d.pat]).push(ax, y + base, -an, rot, L, d.h, 1, r * k, g * k, b * k, reps, 1);
      if (!close) continue;
      // All widths including the caps stay within the existing fence run.
      const dir = raw & GATE_START ? 1 : -1, dx = (bx - ax) / L, dn = (bn - an) / L;
      const size = base ? .18 : .14, offset = (size + .06) / 2;
      const x = (dir > 0 ? ax : bx) + dir * offset * dx;
      const z = -(dir > 0 ? an : bn) - dir * offset * dn;
      const post = (foot, h, w) => W(solid).push(x, y + base + foot, z, rot, w, h, w, r * k, g * k, b * k);
      post(0, d.h + .08, size);
      post(d.h + .08, .055, size + .06);
      if (level !== 'light') {
        post(d.h + .135, .055, size - .035);
        // A solid rail carries the flat run when viewed along the walk.
        const head = t === F.iron ? .08 : t === F.post_rail ? .155 : t === F.board_low ? .145 : .255;
        W(solid).push((ax + bx) / 2, y + base + d.h * (1 - head) - .03, -(an + bn) / 2,
          rot, L, .06, .055, r * k, g * k, b * k, L, 1);
      }
      const leaf = (raw >> LEAF_SHIFT) / 10;
      if (leaf) {
        const hinge = size / 2, h = base + d.h - .06;
        W(fenceMesh[d.pat]).push(x + dn * hinge, y + .06, z + dx * hinge, rot - Math.PI / 2,
          leaf, h, 1, r * k, g * k, b * k, .5, 1);
        W(solid).push(x + dn * (hinge + leaf), y + .06, z + dx * (hinge + leaf),
          rot, .055, h, .055, r * k, g * k, b * k);
      }
    }
    // Items.
    for (const c of near) for (const i of c.i) {
      const o = i * ITM, kind = IA[o], x = IA[o + 1], z = IA[o + 2], y = IA[o + 3], rot = IA[o + 4], v = IA[o + 5], li = IA[o + 6];
      const de = x - e, dn = z - n, d2 = de * de + dn * dn;
      if (d2 > far2) continue;
      const fs = lotFire(li);
      if (fs === 2 && WOODEN_ITEM(kind)) { burnt++; continue; }
      const k = fs ? CHAR : 1;
      const tint = .86 + .14 * ((Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1 + 1) % 1;
      if (kind === K.shrub) {
        // Carry the same six triangles to FAR instead of a twelve-triangle
        // green box. Signed half repeats select either end of the shrub sheet.
        const upright = v & 1;
        const size = .9 + .1 * Math.abs(Math.sin(x + z));
        const tall = (upright ? 1.2 : .78) + (v >> 1) * .16;
        W(plantMesh.shrub).push(x, y, -z, rot + Math.sin(x * 3 + z), size, tall, size,
          k * tint, k * tint, k * tint, upright ? -.5 : .5);
        continue;
      }
      if (kind === K.clothes_line) {
        const len = v / 10, cx = Math.cos(rot), sx = Math.sin(rot);
        for (const sgn of [-1, 1]) {
          const px = x + cx * sgn * len / 2, pz = -z - sx * sgn * len / 2;
          if (d2 < near2) W(itemMesh.post).push(px, y, pz, rot, 1, 1, 1, k * tint, k * tint, k * tint);
          else W(solid).push(px, y, pz, rot, .1, 2.2, .1, .5 * k, .44 * k, .36 * k);
        }
        if (d2 < near2) W(solid).push(x, y + 2.05, -z, rot, len, .015, .015, .85 * k, .83 * k, .78 * k, 1, 1);
        continue;
      }
      const sxl = kind === K.woodpile ? v / 24 : 1;
      if (d2 < near2 && itemMesh[kind]) {
        W(d2 < close2 && closeMesh[kind] || itemMesh[kind]).push(x, y, -z, rot, sxl, 1, 1, k * tint, k * tint, k * tint);
      } else {
        const fb = FAR_BOX[kind];
        if (!fb) continue;
        W(solid).push(x, y, -z, rot, fb[0] * sxl, fb[1], fb[2], fb[3][0] * k * tint, fb[3][1] * k * tint, fb[3][2] * k * tint, fb[0] * sxl, fb[1]);
      }
    }
    // Grounds and what grows in them.
    for (const c of near) for (const i of c.g) {
      const o = i * GRD, kind = GA[o], x = GA[o + 1], z = GA[o + 2], y = GA[o + 3], rot = GA[o + 4], w = GA[o + 5], l = GA[o + 6], li = GA[o + 7];
      const de = x - e, dn = z - n, d2 = de * de + dn * dn;
      if (d2 > far2) continue;
      const fs = lotFire(li);
      if (fs === 2 && kind === G.walk_plank) { burnt++; continue; }
      const k = fs === 2 ? .35 : fs ? .6 : 1;
      const gd = GROUND[kind];
      const bed = kind === G.flower_bed;
      const walk = kind === G.walk_plank || kind === G.walk_flag;
      const length = l / gd.tile[1], courses = kind === G.walk_plank ? 8 : 2;
      W(groundMesh[kind]).push(x, y + gd.lift, -z, rot, w, 1, l, k, k, k, bed || walk ? 1 : w / gd.tile[0],
        bed ? 1 : walk ? Math.round(length * courses) / courses : length);
      if (fs || season === 'winter' || d2 > plant2) continue;
      // The rows: across the lot (along its x), every 0.7 m, a hand in from each end.
      const cs = Math.cos(rot), sn = Math.sin(rot);
      if (kind === G.garden) {
        const rows = Math.max(1, Math.floor((l - .4) / .7));
        const h = season === 'spring' ? .35 : season === 'summer' ? 1.15 : .95;
        for (let r = 0; r < rows; r++) {
          const along = -l / 2 + .55 + r * .7;          // toward the lot's front
          // local (−w/2+.2, along) in three: x = cos*lx + sin*lz', z = -sin*lx + cos*lz' with lz' = -along.
          const lx = -w / 2 + .2, lz = -along;
          const px = x + cs * lx + sn * lz, pz = -z - sn * lx + cs * lz;
          const t = .85 + .15 * Math.sin(r * 2.1 + x);
          W(plantMesh.crops).push(px, y + .02, pz, rot, w - .4, h * (.75 + .35 * Math.abs(Math.sin(r * 1.7 + z))), 1, t, t, t, (w - .4) / 1.6, 1);
        }
      } else if (bed) {
        // Six short clumps around the edge and three taller ones in the
        // middle. Viewed from the side the bed still has colour and volume.
        const phase = Math.sin(x * 2.1 + z);
        for (let r = 0; r < 9; r++) {
          const inner = r >= 6, a = phase + r * Math.PI / 3;
          const lx = inner ? (r - 7) * w * .13 : Math.sin(a) * w * .24;
          const lz = inner ? 0 : Math.cos(a) * l * .24;
          const size = Math.min(.65 + .09 * Math.cos(8 * a), Math.min(w, l) * .49);
          const height = (inner ? .64 : .41) + .09 * Math.sin(z + r * 2.1);
          const turn = rot + a + .15 * Math.sin(r);
          const px = x + cs * lx + sn * lz, pz = -z - sn * lx + cs * lz;
          W(plantMesh.flowers).push(px, y + gd.lift, pz, turn, size, height, size, 1, 1, 1, r % 2 ? -1 : 1);
        }
      }
    }
    for (const w of writers.values()) w.commit();
    for (const mesh of meshes) if (!writers.has(mesh)) { mesh.count = 0; }
    stats.burnt = burnt;
    let drawn = 0, calls = 0, tris = 0;
    for (const mesh of meshes) {
      if (!mesh.count) continue;
      calls++; drawn += mesh.count;
      const g = mesh.geometry, per = (g.index ? g.index.count : g.attributes.position.count) / 3;
      tris += per * mesh.count;
    }
    stats.drawn = drawn; stats.drawCalls = calls; stats.triangles = Math.round(tris);
  }

  let bareHedge;
  function setPlants(s) {
    if (s === 'winter') bareHedge ??= twigPicture();
    hedgeMat.map = hedgeNearMat.map = s === 'winter' ? bareHedge : leafMap;
    for (const kind of ['crops', 'flowers', 'shrub']) {
      plantPictures[s] ??= {};
      if (!(kind in plantPictures[s])) plantPictures[s][kind] = plantPicture(kind, s);
      const map = plantPictures[s][kind];
      plantMesh[kind].visible = !!map;
      if (map && plantMat[kind].map !== map) { plantMat[kind].map = map; plantMat[kind].needsUpdate = false; }
    }
  }

  if (['spring', 'summer', 'winter'].includes(season0)) { season = season0; setPlants(season); }

  const layer = {
    group, stats,
    records: [],
    get level() { return level; },
    setDetail(next) {
      if (!REACH[next] || next === level) return;
      const was = roundOf(level);
      level = next;
      if (roundOf(level) !== was) {
        const set = modelsFor(roundOf(level));
        for (const code of ROUND_KINDS) {
          const mesh = itemMesh[code], geo = set[code];
          if (mesh && geo && geo !== mesh.geometry) reshape(mesh, geo);
        }
        reshape(groundMesh[G.flower_bed], bedOval(level));
      }
      plantFlutter.value = level === 'light' ? 0 : 1;
      if (CLOSE_M[level] && !closeMesh[K.pump]) buildClose(false);
      for (const set of [itemMesh, closeMesh]) for (const k of Object.keys(set)) set[k].castShadow = level === 'full';
      dirty = true;
    },
    setSeason(s) {
      const next = ['spring', 'summer', 'fall', 'winter'].includes(s) ? s : 'fall';
      if (next === season) return;
      season = next;
      setPlants(season);
      dirty = true;
    },
    /** city-fire.js's engine (catchMinute, minute), or null for the city before the fire. */
    setFire(engine) {
      fire = engine ?? null;
      fireStep = null;
      dirty = true;
    },
    update(dt, camera) {
      if (!camera) return;
      const e = camera.position.x, n = -camera.position.z;
      if (fire) {
        const step = Number.isFinite(fire.minute) ? Math.floor(fire.minute / 3) : null;
        if (step !== fireStep) { fireStep = step; dirty = true; }
      }
      if (!dirty && last && Math.hypot(e - last[0], n - last[1]) < REDEAL_M) return;
      dirty = false;
      last = [e, n];
      camE.e = e; camE.n = n;
      deal(e, n);
    },
    /** The lot nearest a point, for QA: its index in the document, its centre and how far. */
    lotNear(e, n, within = 30) {
      let best = null, bd = within;
      for (let i = 0; i < lotE.length; i++) {
        const d = Math.hypot(lotE[i] - e, lotN[i] - n);
        if (d < bd) { bd = d; best = i; }
      }
      return best === null ? null : { lot: best, e: lotE[best], n: lotN[best], distance_m: bd };
    },
    card: lotsCard,
  };
  return layer;
}
