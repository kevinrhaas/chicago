// T-4581: the period patterns of the interiors' flat cloth and paper.
//
// The dressing's carpets, rugs, runners, mats, floorcloths, table covers, coverlets, blankets,
// towels, curtains, shades, prints, samplers, notices, almanacs and maps (dressing-kit.json) are
// drawn on the model kit's flat, drape, curtain, framed and sheet models (models.mjs). Until now
// each was one flat colour over the linen scan. A kind's entry in models.json may now name a
// `pattern` (or a list of them, one picked a piece): the piece is drawn with that pattern, in
// true metres on its true size, over the same linen scan, its colours from a scheme picked for
// its room.
//
// THE PATTERNS are drawn here in code, as the hotels' and Crosby's are (hotel-patterns.mjs,
// crosby-patterns.mjs): one RGBA8 texture array, a layer a pattern, made at load from the
// functions below. No image file is published, so the site does not grow. A layer's red, green
// and blue are how much of the scheme's first, second and third ink lie over its ground at
// that point (laid in that order, each over the last), its alpha the relief (the weave, the
// pile, a fold, a hatching line) as a multiplier: 1.25 times the alpha.
//
// THE SCHEMES. Beecher and Stowe (The American Woman's Home, 1869, chapter VI, "Home
// Decoration") tell a household to "select some one tint or color which shall be the prevailing
// one in the furniture of the room. Shall it be green? Shall it be blue? Shall it be crimson?",
// and carry it through the carpet, the chintz, the table's cloth and the curtains' bands. So a
// room's cloth takes one scheme (green, crimson, blue or brown, picked from the building and the
// room), and each pattern gives its own four colours (ground and three inks) for each scheme.
// The palette is the texture array's last layer: texel (scheme * 4 + k, layer).
//
// WHAT THE 1869 GUIDE NAMES (chapter VI, read 2026-12-24 from Project Gutenberg's text, ebook
// 6598): ingrain carpet at $1.50 a yard and Brussels dearer; "a large square of carpeting, say
// three breadths, four yards long" laid before the fire; a centre table's "ample cloth of green
// broadcloth ... figured with black and with a pattern-border of grape-leaves"; "white muslin
// curtains" with "hems an inch in width, in which insert a strip of gingham or chambray of the
// same color as your chintz"; buff wall paper with a dark, narrow border; and chromos (Bierstadt's
// "Sunset in the Yo Semite Valley", Prang) and engravings in walnut frames. Its glossary gives
// Venetian carpet as "a striped woolen warp on a thick woof of linen thread", and its chapter on
// care of rooms "shades of linen or cotton, on rollers". Every repeat, motif and colour below is
// reconstructed (L-T-4581-cloth-patterns in docs/LIBERTIES.md): the guide names the goods, not
// their figures.
//
// THE PRINTED PAPERS (notice, almanac, text) are not layers here: they carry words, and a layer is
// too coarse to read. prints.mjs sets them in type on one 8-bit picture a year; clothPatch draws
// a print from it (`print: true` below; its aCloth number is PRINT_BASE plus its cell).

import { PRINT_BASE, PRINT_MAX, printCell } from './prints.mjs';

export const CLOTH_KEY = 't4581-cloth-2';
/** The texture array's side at Full and Balanced; a phone or the light tier draws half. */
export const CLOTH_SIZE = 256;
/** How many room schemes there are: green, crimson, blue, brown. */
export const SCHEMES = 4;
const YARD = 0.9144, INCH = 0.0254, FOOT = 0.3048;

const TAU = 2 * Math.PI;
const frac = (x) => x - Math.floor(x);
const seam = (x) => 0.5 - Math.abs(frac(x) - 0.5);           // distance to the nearest whole number
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const band = (d, w) => clamp(1 - Math.abs(d) / w);          // a soft line of half-width w
const fill = (d, w = 0.01) => clamp(0.5 - d / (2 * w));      // inside (d < 0) of a soft edge
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
function hash(a, b = 0, c = 0) {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Smooth value noise that tiles over the unit square at integer frequency f. */
function noise(u, v, f, seed = 0) {
  const x = u * f, y = v * f, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
  const at = (a, b) => hash(((a % f) + f) % f, ((b % f) + f) % f, seed);
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  return (at(i, j) * (1 - sx) + at(i + 1, j) * sx) * (1 - sy) + (at(i, j + 1) * (1 - sx) + at(i + 1, j + 1) * sx) * sy;
}
const fbm = (u, v, f, seed = 0) => 0.5 * noise(u, v, f, seed) + 0.3 * noise(u, v, 2 * f, seed + 1) + 0.2 * noise(u, v, 4 * f, seed + 2);
/** A leaf: an almond of length L and width W from (0,0) pointing along angle a; answers its coverage at (x, y). */
function leaf(x, y, a, L, W, aa = 0.012) {
  const c = Math.cos(a), s = Math.sin(a), p = x * c + y * s, q = -x * s + y * c;
  if (p < -aa || p > L + aa) return 0;
  const half = W * Math.sin(Math.PI * clamp(p / L));
  return fill(Math.abs(q) - half, aa);
}
const disc = (x, y, r, aa = 0.01) => fill(Math.hypot(x, y) - r, aa);
// a sampler's cross-stitch capitals and figures, five squares by seven: a base-32 digit a row, from the top
const STITCH = {
  A: 'ehhvhhh', B: 'uhhuhhu', C: 'ehggghe', D: 'uhhhhhu', E: 'vgguggv', F: 'vgguggg', G: 'ehgnhhf', H: 'hhhvhhh', I: 'e44444e',
  J: '72222ic', K: 'hikokih', L: 'ggggggv', M: 'hrllhhh', N: 'hpljhhh', O: 'ehhhhhe', P: 'uhhuggg', Q: 'ehhhlid', R: 'uhhukih',
  S: 'fgge11u', T: 'v444444', U: 'hhhhhhe', V: 'hhhhha4', W: 'hhhllrh', X: 'hha4ahh', Y: 'hha4444', Z: 'v1248gv',
  1: '4c4444e', 2: 'eh1248v', 3: 'v2421he', 4: '26aiv22', 5: 'vgu11he', 6: '68guhhe', 7: 'v124888', 8: 'ehhehhe', 9: 'ehhf12c',
};
/** What a sampler works, line by line, twelve letters a line. */
export const SAMPLER_LINES = ['ABCDEFGHIJKL', 'MNOPQRSTUVWX', 'YZ 123456789', 'ANN HER WORK'];
/** Whether the stitch in column cx (0..4), row cy (0..6 from the top) of `ch` is worked. */
export function stitch(ch, cx, cy) {
  const rows = STITCH[ch];
  return rows && cx >= 0 && cx < 5 && cy >= 0 && cy < 7 ? (parseInt(rows[cy], 32) >> (4 - cx)) & 1 : 0;
}

const hex = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
// schemes: [green, crimson, blue, brown]; each [ground, ink 1, ink 2, ink 3] in sRGB
const P = (...rows) => rows.map((r) => r.map(hex));

/**
 * The patterns. `tile` is a repeat in metres [across, along] in the piece's own frame (x and z
 * on the floor, x and y on a wall); 0 on an axis draws the layer once across the whole piece
 * that way. `border` names the layer drawn round the piece's edge, `border_m` wide; a border
 * layer's tile[0] is its repeat along the edge, and its v runs from the edge (0) in. `pick`
 * 'piece' varies the scheme by piece rather than by room (pictures differ on one wall).
 */
export const CLOTH = {
  // -- floor -----------------------------------------------------------------------------------
  ingrain: {
    what: 'two-ply ingrain carpet in yard-wide breadths, sewn, a medallion lattice two repeats to the breadth',
    tile: [YARD, YARD / 2], border: 'vine_border', border_m: 0.23,
    schemes: P([0x56693b, 0x23301d, 0x8c2f24, 0xc6ad74], [0x8a2b24, 0x2c3620, 0xc89a3e, 0x4c1612],
      [0x3a5277, 0x1c283d, 0xb98a3c, 0xd9c9a2], [0x6c4b2d, 0x2c1f15, 0x9b3b23, 0xc9a962]),
    draw(u, v, sewn = true) {
      const x = frac(2 * u) - 0.5, y = v - 0.5, r = Math.hypot(x, y), a = Math.atan2(y, x);
      // the lattice: a diamond of twin lines with a bud where they cross
      const dia = Math.abs(x) + Math.abs(y);
      const lattice = Math.max(band(dia - 0.47, 0.014), band(dia - 0.43, 0.01));
      const rose = fill(r - (0.15 + 0.035 * Math.cos(8 * a)), 0.012);
      const ring = band(r - 0.085, 0.016), eye = disc(x, y, 0.04);
      // four leaves from the middle of each side toward the medallion
      let leaves = 0;
      for (const [cx, cy, ang] of [[0, -0.5, Math.PI / 2], [0, 0.5, -Math.PI / 2], [-0.5, 0, 0], [0.5, 0, Math.PI]]) {
        leaves = Math.max(leaves, leaf(x - cx, y - cy, ang - 0.35, 0.2, 0.05), leaf(x - cx, y - cy, ang + 0.35, 0.2, 0.05));
      }
      const corner = disc(seam(2 * u), seam(v), 0.06);
      const fleck = hash(Math.floor(u * 512), Math.floor(v * 256), 3) - 0.5;
      const ribs = 0.97 + 0.03 * Math.sin(TAU * 64 * v);
      const breadth = sewn ? 1 - 0.3 * band(seam(u), 0.004) : 1;   // the seam where two breadths are sewn
      return [Math.max(rose, leaves, lattice), Math.max(ring, corner * 0.9), eye, ribs * breadth * (1 + 0.05 * fleck)];
    },
  },
  vine_border: {
    what: 'a vine border of grape leaves and bunches between guard lines (the 1869 guide\'s "pattern-border of grape-leaves")',
    tile: [0.46, 0], border_only: true,
    schemes: P([0x56693b, 0x23301d, 0x8c2f24, 0xc6ad74], [0x8a2b24, 0x2c3620, 0xc89a3e, 0x4c1612],
      [0x3a5277, 0x1c283d, 0xb98a3c, 0xd9c9a2], [0x6c4b2d, 0x2c1f15, 0x9b3b23, 0xc9a962]),
    draw(u, v) {
      const guard = Math.max(fill(v - 0.1, 0.012), fill(0.92 - v, 0.012));
      const rules = Math.max(band(v - 0.15, 0.012), band(v - 0.87, 0.012));
      const wave = 0.5 + 0.17 * Math.sin(TAU * u);
      const stem = band(v - wave, 0.022);
      let leaves = 0, grapes = 0;
      for (const k of [0, 1]) {
        const cu = k ? 0.75 : 0.25, cv = k ? 0.33 : 0.67, dir = k ? -1 : 1;
        // a leaf off the crest, a bunch of grapes hanging from the trough
        leaves = Math.max(leaves, leaf((u - cu) * 2.2, v - cv, dir * Math.PI / 2, 0.24, 0.1), leaf((u - cu - 0.04) * 2.2, v - cv, dir * (Math.PI / 2 - 0.8), 0.2, 0.08));
        for (let g = 0; g < 7; g++) {
          const gx = cu + 0.25 * (g % 3 - 1) * 0.06 + (g === 6 ? 0 : 0), gy = (k ? 0.68 : 0.32) - dir * (0.05 * Math.floor(g / 3) - 0.02);
          grapes = Math.max(grapes, disc((u - (cu + 0.25 + (g % 3 - 1) * 0.022 - 0.25)) * 2.2, v - gy, 0.032, 0.008));
          void gx;
        }
      }
      return [Math.max(guard, stem, leaves), rules, grapes, 0.98 + 0.03 * Math.sin(TAU * 64 * u)];
    },
  },
  brussels: {
    what: 'Brussels looped-pile carpet: a bouquet in a scrolled ring, staggered, on a plain ground',
    tile: [0.686, 0.686], border: 'vine_border', border_m: 0.2,
    schemes: P([0x4a6438, 0x2a3e22, 0xa8362a, 0xd2b06a], [0x7e2422, 0x3b4a26, 0xd07a5a, 0xd5b26b],
      [0x2f466c, 0x4b6a3a, 0xb0403a, 0xd8c08a], [0x5d3f26, 0x3f5530, 0xb84a2e, 0xd6b878]),
    draw(u, v) {
      let leafs = 0, flowers = 0, scroll = 0, shadeF = 1;
      for (const [cx, cy] of [[0.5, 0.5], [0, 0], [1, 0], [0, 1], [1, 1]]) {
        const x = u - cx, y = v - cy, r = Math.hypot(x, y), a = Math.atan2(y, x);
        const big = cx === 0.5;
        const s = big ? 1 : 0.55;
        // petals: a rose of five, shaded darker to its heart
        const petal = fill(r - s * (0.075 + 0.03 * Math.cos(5 * a)), 0.01);
        flowers = Math.max(flowers, petal);
        if (petal > 0) shadeF = Math.min(shadeF, 0.8 + 0.25 * r / (0.1 * s));
        for (let k = 0; k < 6; k++) {
          const ang = k * TAU / 6 + 0.3;
          leafs = Math.max(leafs, leaf(x, y, ang, s * 0.2, s * 0.045));
        }
        if (big) scroll = Math.max(scroll, band(r - 0.29 - 0.02 * Math.cos(12 * a), 0.012) * (0.5 + 0.5 * Math.cos(6 * a) > 0.3 ? 1 : 0));
      }
      const loops = 0.93 + 0.07 * Math.abs(Math.sin(TAU * 48 * u) * Math.sin(TAU * 48 * v));
      return [leafs, flowers, scroll, loops * shadeF];
    },
  },
  oriental: {
    what: 'an Oriental or Axminster rug of the 1890s: rows of octagon guls on a red ground',
    tile: [0.4, 0.4], border: 'oriental_border', border_m: 0.32,
    schemes: P([0x8e2b22, 0x1f2c4a, 0xe3d3ad, 0x3d5a3a], [0x7c2a24, 0x232a3c, 0xdcc79b, 0xb3812f],
      [0x24345a, 0x8a2a22, 0xe0cfa8, 0xb8873a], [0x9a4b2a, 0x2a2320, 0xdcc49a, 0x546e44]),
    draw(u, v) {
      const x = frac(u) - 0.5, y = frac(v) - 0.5;
      const oct = Math.max(Math.abs(x), Math.abs(y), (Math.abs(x) + Math.abs(y)) / 1.35);
      const gul = fill(oct - 0.3, 0.01), inner = fill(oct - 0.2, 0.01) * (1 - fill(oct - 0.12, 0.01));
      const cross = fill(Math.min(Math.abs(x), Math.abs(y)) - 0.025, 0.008) * fill(oct - 0.2, 0.01);
      const corner = disc(seam(u), seam(v), 0.07) + disc(seam(u + 0.5), seam(v), 0.025) + disc(seam(u), seam(v + 0.5), 0.025);
      const abrash = 0.96 + 0.05 * Math.sin(TAU * 3 * v + 1.3);
      const knots = 0.95 + 0.05 * hash(Math.floor(u * 160), Math.floor(v * 160), 5);
      return [gul * (1 - inner), Math.max(inner * (1 - cross), 0), Math.max(cross, clamp(corner)), abrash * knots];
    },
  },
  oriental_border: {
    what: 'an Oriental rug\'s main border of rosettes between guard stripes',
    tile: [0.26, 0], border_only: true,
    schemes: P([0x8e2b22, 0x1f2c4a, 0xe3d3ad, 0x3d5a3a], [0x7c2a24, 0x232a3c, 0xdcc79b, 0xb3812f],
      [0x24345a, 0x8a2a22, 0xe0cfa8, 0xb8873a], [0x9a4b2a, 0x2a2320, 0xdcc49a, 0x546e44]),
    draw(u, v) {
      const guards = Math.max(fill(v - 0.08, 0.01), band(v - 0.2, 0.025), band(v - 0.8, 0.025), fill(0.93 - v, 0.01));
      const main = v > 0.26 && v < 0.74;
      const x = frac(u) - 0.5, y = (v - 0.5) * 0.9, r = Math.hypot(x, y), a = Math.atan2(y, x);
      const rosette = main ? fill(r - (0.17 + 0.04 * Math.cos(8 * a)), 0.01) : 0;
      const heart = main ? disc(x, y, 0.06) : 0;
      const dots = !main && v > 0.1 && v < 0.9 ? disc(seam(4 * u) / 4, Math.min(Math.abs(v - 0.14), Math.abs(v - 0.86)), 0.02) : 0;
      return [Math.max(guards, main ? band(seam(u), 0.03) : 0), rosette * (1 - heart), Math.max(heart, dots), 0.95 + 0.05 * hash(Math.floor(u * 100), Math.floor(v * 160), 6)];
    },
  },
  venetian: {
    what: 'Venetian stair and hall carpet: a striped woollen warp (the 1869 guide\'s glossary)',
    tile: [0, 0.3],
    schemes: P([0x4c6238, 0x1f2a19, 0x8c2f24, 0xcfb57a], [0x8a2b24, 0x2a2219, 0x4a6034, 0xd0b06a],
      [0x354d73, 0x1b2436, 0x8c2f24, 0xd6c49c], [0x6a4a2c, 0x2a1d13, 0x4a6034, 0xc9a962]),
    draw(u, v) {
      const d = Math.abs(u - 0.5);
      const stripes = Math.max(fill(Math.abs(d - 0.2) - 0.018, 0.006), fill(Math.abs(d - 0.32) - 0.018, 0.006), fill(0.44 - d, 0.006) * 0 + (d > 0.44 ? 1 : 0));
      const red = fill(Math.abs(d - 0.26) - 0.035, 0.006);
      const diamonds = d < 0.15 ? fill(Math.abs(d) * 1.4 + Math.abs(frac(3 * v) - 0.5) * 0.3 - 0.1, 0.01) : 0;
      const warp = 0.93 + 0.07 * Math.sin(TAU * 110 * u);
      return [stripes, red, diamonds, warp];
    },
  },
  rag: {
    what: 'a hit-or-miss rag rug: weft bands of torn cloth strips on a cotton warp',
    tile: [0.6, 0],
    schemes: P([0x8a7a5e, 0x48603a, 0x8e3a2a, 0x3c3f52], [0x8a6c58, 0x8c2f24, 0x3a4a30, 0xb8a27a],
      [0x7a7c84, 0x2e4468, 0x9a4a36, 0xb8ab88], [0x8c7454, 0x5a3a24, 0x7a7a4a, 0x2e2a28]),
    draw(u, v) {
      // bands along the rug: each band one rag's colour, flecked with the next
      const k = Math.floor(u * 22), t = frac(u * 22);
      const pick = Math.floor(hash(k, 1) * 4), other = Math.floor(hash(k, 2) * 4);
      const dash = hash(k, Math.floor(v * 30), 3) < 0.25 ? other : pick;
      const m = [dash === 1 ? 1 : 0, dash === 2 ? 1 : 0, dash === 3 ? 1 : 0];
      const edge = v < 0.035 || v > 0.965 ? 1 : 0;   // the bound edge
      const twist = 0.86 + 0.14 * Math.abs(Math.sin(TAU * (v * 40 + t * 0.5)));
      return [Math.max(m[0], edge), m[1] * (1 - edge), m[2] * (1 - edge), twist * (0.9 + 0.1 * band(t - 0.5, 0.5))];
    },
  },
  coir: {
    what: 'a coir door mat: a ribbed weave of coconut fibre with a dyed band round it',
    tile: [0.1, 0.1], border: 'mat_border', border_m: 0.05,
    schemes: P([0x8a6a40, 0x3a2a1a, 0x7a2a1e, 0x5a4a30], [0x8a6a40, 0x6a2418, 0x2a2016, 0x5a4a30],
      [0x86683e, 0x2a2a30, 0x6a2418, 0x5a4a30], [0x8f7044, 0x3a2a1a, 0x7a5a30, 0x5a4a30]),
    draw(u, v) {
      const col = Math.floor(u * 8), dir = col % 2 ? 1 : -1;
      const ribs = 0.78 + 0.22 * Math.abs(Math.sin(TAU * (8 * v + dir * 2 * u)));
      return [0, 0, 0, ribs * (0.92 + 0.1 * hash(Math.floor(u * 200), Math.floor(v * 200), 7))];
    },
  },
  mat_border: {
    what: 'a door mat\'s dyed edge',
    tile: [0.1, 0], border_only: true,
    schemes: P([0x8a6a40, 0x3a2a1a, 0x7a2a1e, 0x5a4a30], [0x8a6a40, 0x6a2418, 0x2a2016, 0x5a4a30],
      [0x86683e, 0x2a2a30, 0x6a2418, 0x5a4a30], [0x8f7044, 0x3a2a1a, 0x7a5a30, 0x5a4a30]),
    draw(u, v) {
      return [fill(v - 0.75, 0.03), 0, 0, 0.8 + 0.2 * Math.abs(Math.sin(TAU * 12 * u))];
    },
  },
  rush: {
    what: 'plaited rush matting in alternating squares',
    tile: [0.15, 0.15],
    schemes: P([0xa08a50, 0x6a5a30, 0x000000, 0x000000], [0xa08a50, 0x7a5a2a, 0, 0], [0x9a8a58, 0x6a5a30, 0, 0], [0xa68c4e, 0x6a5228, 0, 0]),
    draw(u, v) {
      const i = Math.floor(u * 6), j = Math.floor(v * 6), alt = (i + j) % 2;
      const along = alt ? frac(u * 6) : frac(v * 6), across = alt ? v : u;
      const strand = 0.8 + 0.2 * Math.abs(Math.sin(TAU * 4 * (alt ? frac(v * 6) : frac(u * 6))));
      return [alt * 0.35, 0, 0, strand * (1 - 0.25 * band(seam(along), 0.06)) * (0.95 + 0.05 * Math.sin(TAU * 30 * across))];
    },
  },
  floorcloth: {
    what: 'a painted floorcloth: lozenges on squares in imitation of tile',
    tile: [FOOT, FOOT], border: 'floorcloth_border', border_m: 0.09,
    schemes: P([0xc8b68a, 0x4c5a3a, 0x2a2a24, 0x8c3a28], [0xc9b081, 0x8c3a28, 0x2a2a24, 0x4c5a3a],
      [0xc8bc98, 0x3a4c6c, 0x2a2a24, 0x8c3a28], [0xbfa57a, 0x6a4a2a, 0x2a2a24, 0x4c5a3a]),
    draw(u, v) {
      const x = u - 0.5, y = v - 0.5;
      const lozenge = fill(Math.abs(x) + Math.abs(y) - 0.42, 0.008);
      const line = Math.max(band(Math.abs(x) + Math.abs(y) - 0.42, 0.008), band(seam(u), 0.006), band(seam(v), 0.006));
      const dot = disc(x, y, 0.07) + disc(seam(u), seam(v), 0.05);
      const crackle = 0.95 + 0.05 * fbm(u, v, 8, 9);
      return [lozenge, line, clamp(dot), crackle];
    },
  },
  floorcloth_border: {
    what: 'a floorcloth\'s painted band',
    tile: [FOOT, 0], border_only: true,
    schemes: P([0xc8b68a, 0x4c5a3a, 0x2a2a24, 0x8c3a28], [0xc9b081, 0x8c3a28, 0x2a2a24, 0x4c5a3a],
      [0xc8bc98, 0x3a4c6c, 0x2a2a24, 0x8c3a28], [0xbfa57a, 0x6a4a2a, 0x2a2a24, 0x4c5a3a]),
    draw(u, v) {
      return [fill(Math.abs(v - 0.45) - 0.25, 0.01), Math.max(band(v - 0.12, 0.02), band(v - 0.85, 0.02)),
        v > 0.25 && v < 0.65 ? disc((frac(4 * u) - 0.5) / 4, v - 0.45, 0.04) : 0, 0.95 + 0.05 * fbm(u, v, 8, 10)];
    },
  },
  // -- covers ----------------------------------------------------------------------------------
  grape_border: {
    what: 'the table cover\'s own border of grape leaves, in the cover\'s colours (the vine border\'s drawing)',
    tile: [0.46, 0], border_only: true,
    schemes: P([0x56693b, 0x23301d, 0x8c2f24, 0xc6ad74], [0x8a2b24, 0x2c3620, 0xc89a3e, 0x4c1612],
      [0x3a5277, 0x1c283d, 0xb98a3c, 0xd9c9a2], [0x3c5a40, 0x18241a, 0x9b3b23, 0xc9a962]),
    draw: (u, v) => CLOTH.vine_border.draw(u, v),
  },
  broadcloth: {
    what: 'a centre table\'s broadcloth cover figured with small sprigs, the vine border round it (the 1869 guide\'s green cloth "figured with black")',
    tile: [0.16, 0.16], border: 'grape_border', border_m: 0.16,
    schemes: P([0x3f5a32, 0x161c12, 0x6a7a4a, 0x000000], [0x7a2422, 0x241414, 0xa04434, 0],
      [0x2e4466, 0x141a26, 0x55709a, 0], [0x33503a, 0x141c14, 0x5c7c54, 0]),
    draw(u, v) {
      let sprig = 0;
      for (const [cx, cy, a] of [[0.25, 0.25, 0.4], [0.75, 0.75, 2.2]]) {
        for (let k = 0; k < 3; k++) sprig = Math.max(sprig, leaf(u - cx, v - cy, a + k * 2.1, 0.09, 0.025, 0.01));
        sprig = Math.max(sprig, disc(u - cx, v - cy, 0.02));
      }
      const nap = 0.95 + 0.05 * fbm(u, v, 16, 12);
      return [sprig, 0, 0, nap];
    },
  },
  coverlet: {
    what: 'a woven overshot coverlet: a star-and-table figure in dyed wool on a cotton ground',
    tile: [0.24, 0.24], border: 'pine_border', border_m: 0.16,
    schemes: P([0xe6dcc4, 0x2f4a72, 0x2f4a72, 0x8a2b24], [0xe6dcc4, 0x8a2b24, 0x8a2b24, 0x2f4a72],
      [0xe6dcc4, 0x24365a, 0x24365a, 0x6a2a24], [0xe2d6b8, 0x6a3a22, 0x6a3a22, 0x2f4a72]),
    draw(u, v) {
      const n = 12, i = Math.floor(u * n), j = Math.floor(v * n);
      const ci = Math.abs(i - 5.5), cj = Math.abs(j - 5.5);
      const star = ci + cj < 6 ? 1 : 0, table = Math.max(ci, cj) < 2.6 ? 1 : 0, corner = Math.max(ci, cj) > 4.4 && ci + cj > 8.4 ? 1 : 0;
      const block = (star && !table) || corner ? 1 : 0;
      const half = !block && (Math.abs(ci + cj - 6) < 1.1 || Math.abs(Math.max(ci, cj) - 2.6) < 0.6) ? 0.5 : 0;
      const floats = 0.82 + 0.18 * Math.abs(Math.sin(TAU * 3 * n * v));
      return [block, half, 0, (block || half ? floats : 0.95 + 0.05 * Math.sin(TAU * 96 * u))];
    },
  },
  pine_border: {
    what: 'a coverlet\'s border of a pine-tree figure',
    tile: [0.12, 0], border_only: true,
    schemes: P([0xe6dcc4, 0x2f4a72, 0x2f4a72, 0x8a2b24], [0xe6dcc4, 0x8a2b24, 0x8a2b24, 0x2f4a72],
      [0xe6dcc4, 0x24365a, 0x24365a, 0x6a2a24], [0xe2d6b8, 0x6a3a22, 0x6a3a22, 0x2f4a72]),
    draw(u, v) {
      const x = frac(u) - 0.5;
      const tree = v > 0.15 && v < 0.85 ? fill(Math.abs(x) - 0.4 * (v - 0.15) / 0.7, 0.02) * (1 - 0.6 * band(frac(v * 4) - 0.5, 0.12)) : 0;
      const trunk = v > 0.08 && v < 0.2 ? fill(Math.abs(x) - 0.05, 0.02) : 0;
      return [Math.max(tree, trunk, fill(v - 0.05, 0.01)), 0, 0, 0.85 + 0.15 * Math.abs(Math.sin(TAU * 36 * v))];
    },
  },
  counterpane: {
    what: 'a white Marseilles counterpane: a quilted diamond ground in relief',
    tile: [0.2, 0.2],
    schemes: P([0xf0ebde, 0xe2d9c2, 0xd8ccb0, 0xc9b98f], [0xf0ebde, 0xe6d6c6, 0xd8c4b0, 0xc9a98f],
      [0xeeeee6, 0xdcdcd2, 0xcfd0c4, 0xa8b0c0], [0xefe6d2, 0xe0d2b4, 0xd2c09c, 0xc0a674]),
    draw(u, v) {
      const d1 = seam(u + v), d2 = seam(u - v);
      const quilt = Math.min(d1, d2);
      const raise = 0.85 + 0.25 * smooth(0, 0.25, quilt);
      const flower = disc(u - 0.5, v - 0.5, 0.06) + disc(seam(u), seam(v), 0.04);
      return [0, clamp(flower), band(quilt, 0.02), raise];
    },
  },
  blanket: {
    what: 'a wool blanket with dyed stripes toward each end',
    tile: [0.3, 0],
    schemes: P([0xc8bfa8, 0x2a3a5a, 0x8a2b24, 0x2a2a24], [0xc8bfa8, 0x8a2b24, 0x2a2a24, 0x2a3a5a],
      [0xb8b4a8, 0x2a3a5a, 0x2a2a24, 0x8a2b24], [0x9a8a70, 0x2a2a24, 0x8a2b24, 0x2a3a5a]),
    draw(u, v) {
      const e = Math.min(v, 1 - v);
      return [fill(Math.abs(e - 0.075) - 0.018, 0.004), fill(Math.abs(e - 0.11) - 0.007, 0.004), 0,
        0.9 + 0.12 * fbm(u, v, 24, 14)];
    },
  },
  towel: {
    what: 'a linen huckaback towel with Turkey-red stripes at the ends',
    tile: [0.08, 0],
    schemes: P([0xe2dccb, 0x9a2a22, 0x9a2a22, 0], [0xe2dccb, 0x9a2a22, 0x2a3a5a, 0], [0xe2dccb, 0x2a3a5a, 0x9a2a22, 0], [0xe0d6be, 0x9a2a22, 0x6a4a2a, 0]),
    draw(u, v) {
      const e = Math.min(v, 1 - v);
      const huck = 0.9 + 0.1 * (seam(8 * u + 4 * v) < 0.2 && seam(8 * u - 4 * v) < 0.2 ? 1 : 0);
      const fringe = e < 0.025 ? 0.75 + 0.25 * Math.abs(Math.sin(TAU * 60 * u)) : 1;
      return [fill(Math.abs(e - 0.08) - 0.012, 0.004), fill(Math.abs(e - 0.105) - 0.005, 0.004), 0, huck * fringe];
    },
  },
  sacking: {
    what: 'coarse hemp sacking: a loose plain weave with slubs',
    tile: [0.05, 0.05],
    schemes: P([0xa89878, 0, 0, 0], [0xa89878, 0, 0, 0], [0xa89878, 0, 0, 0], [0xa89878, 0, 0, 0]),
    draw(u, v) {
      const w = Math.sin(TAU * 10 * u), f = Math.sin(TAU * 10 * v);
      return [0, 0, 0, (0.78 + 0.12 * Math.abs(w) + 0.12 * Math.abs(f)) * (0.92 + 0.12 * noise(u, v, 8, 15))];
    },
  },
  // -- windows ---------------------------------------------------------------------------------
  muslin: {
    what: 'white muslin curtains, an inch-wide hem with a strip of gingham in the room\'s colour (the 1869 guide)',
    tile: [0.04, 0.04], border: 'muslin_hem', border_m: INCH * 1.4,
    schemes: P([0xf2efe6, 0, 0, 0], [0xf2efe6, 0, 0, 0], [0xf2efe6, 0, 0, 0], [0xf2efe6, 0, 0, 0]),
    draw(u, v) {
      return [0, 0, 0, 0.96 + 0.025 * Math.sin(TAU * 8 * u) + 0.025 * Math.sin(TAU * 8 * v)];
    },
  },
  muslin_hem: {
    what: 'a muslin curtain\'s hem with a gingham strip',
    tile: [0.04, 0], border_only: true,
    schemes: P([0xf2efe6, 0x4f6a3e, 0xa8b89a, 0], [0xf2efe6, 0x9a2e28, 0xd09a90, 0], [0xf2efe6, 0x34507a, 0x9aaac8, 0], [0xf2efe6, 0x7a5434, 0xc4a888, 0]),
    draw(u, v) {
      // gingham: the strip's two colours checked
      const inStrip = v > 0.22 && v < 0.78;
      const cu = frac(u * 6) < 0.5, cv = frac((v - 0.22) * 6) < 0.5;
      return [inStrip && cu && cv ? 1 : 0, inStrip && cu !== cv ? 1 : 0, 0, 0.9 + 0.03 * Math.sin(TAU * 8 * u)];
    },
  },
  lace: {
    what: 'machine lace curtains of the Nottingham kind: floral sprays on a net',
    tile: [0.3, 0.36], border: 'lace_border', border_m: 0.11,
    schemes: P([0xd8d4c8, 0xfbf9f2, 0xb8b4a8, 0xece8dc], [0xd8d2c2, 0xfbf6ea, 0xb8b0a0, 0xece4d2],
      [0xd8d6cc, 0xfafaf4, 0xb4b4aa, 0xeceae2], [0xd6ceba, 0xf6efdc, 0xb4a890, 0xe8dcc4]),
    draw(u, v) {
      const net = 0.82 + 0.18 * Math.max(band(seam(30 * u + 15 * v), 0.18), band(seam(30 * u - 15 * v), 0.18));
      let spray = 0, cord = 0;
      for (const [cx, cy, s] of [[0.5, 0.45, 1], [0, 0, 0.7], [1, 0, 0.7], [0, 1, 0.7], [1, 1, 0.7]]) {
        const x = u - cx, y = (v - cy) * 1.2, r = Math.hypot(x, y), a = Math.atan2(y, x);
        const petals = fill(r - s * (0.08 + 0.035 * Math.cos(6 * a)), 0.01);
        spray = Math.max(spray, petals);
        cord = Math.max(cord, band(r - s * (0.115 + 0.035 * Math.cos(6 * a)), 0.008));
        for (let k = 0; k < 5; k++) spray = Math.max(spray, leaf(x, y, k * TAU / 5 + 0.6, s * 0.22, s * 0.035));
      }
      const stem = band(u - 0.5 - 0.08 * Math.sin(TAU * v), 0.01) * (v > 0.6 || v < 0.3 ? 1 : 0);
      return [Math.max(spray, stem), cord, 0, spray > 0.5 ? 1 : net];
    },
  },
  lace_border: {
    what: 'a lace curtain\'s scalloped edge',
    tile: [0.15, 0], border_only: true,
    schemes: P([0xd8d4c8, 0xfbf9f2, 0xb8b4a8, 0x9a968a], [0xd8d2c2, 0xfbf6ea, 0xb8b0a0, 0x9a9284],
      [0xd8d6cc, 0xfafaf4, 0xb4b4aa, 0x9a9a92], [0xd6ceba, 0xf6efdc, 0xb4a890, 0x988c74]),
    draw(u, v) {
      const x = frac(u) - 0.5, scallop = 0.18 + 0.12 * Math.sqrt(clamp(1 - 4 * x * x));
      const solid = v > scallop ? 1 : 0;
      const eyelets = v > 0.35 && v < 0.6 ? disc((frac(3 * u) - 0.5) / 3, v - 0.47, 0.03) : 0;
      return [solid * (1 - eyelets), band(v - scallop, 0.02), 0, solid ? 0.95 : 0.7];
    },
  },
  holland: {
    what: 'a holland (glazed linen) window shade on a roller (the 1869 guide: "shades of linen or cotton, on rollers")',
    tile: [0.06, 0.06], border: 'shade_hem', border_m: 0.05,
    schemes: P([0xc9c09a, 0x8a8264, 0, 0], [0xd0c4a4, 0x8a7a5a, 0, 0], [0xb8c0a8, 0x6a7462, 0, 0], [0xcab894, 0x8a7656, 0, 0]),
    draw(u, v) {
      return [0, 0, 0, 0.97 + 0.02 * Math.sin(TAU * 12 * v) + 0.015 * noise(u, v, 6, 16)];
    },
  },
  shade_hem: {
    what: 'a shade\'s hem and pull',
    tile: [0.06, 0], border_only: true,
    schemes: P([0xc9c09a, 0x8a8264, 0, 0], [0xd0c4a4, 0x8a7a5a, 0, 0], [0xb8c0a8, 0x6a7462, 0, 0], [0xcab894, 0x8a7656, 0, 0]),
    draw(u, v) {
      return [band(v - 0.55, 0.06), 0, 0, 0.88 + 0.1 * smooth(0.6, 0.9, v)];
    },
  },
  // -- paper and pictures (each drawn once across the piece) ------------------------------------
  chromo: {
    what: 'a chromolithograph landscape after a painting, varnished (the 1869 guide names Prang\'s chromos after Bierstadt and others)',
    tile: [0, 0], pick: 'piece',
    // schemes are the pictures' palettes: a western sunset, a green valley at noon, a winter
    // evening, an autumn river; [sky, far hills, near ground and trees, water and light]
    schemes: P([0xe8b071, 0x6a5a78, 0x2e3a24, 0xf0d090], [0x9fbad0, 0x6f8a92, 0x3a5a2a, 0xc8d8c0],
      [0xc0c4c8, 0x7a8290, 0x3a3a3a, 0xe8e8e8], [0xd8c08a, 0x8a6a5a, 0x6a3a1a, 0xb8a070]),
    draw(u, v) {
      const y = 1 - v;   // up the picture
      const far = 0.55 + 0.09 * fbm(u, 0.3, 6, 21) + 0.06 * Math.sin(TAU * (1.3 * u + 0.2));
      const near = 0.42 + 0.07 * fbm(u, 0.7, 5, 22) - 0.1 * Math.abs(u - 0.62);
      const water = y < 0.3 && y > 0.12 && Math.abs(u - 0.5) < 0.35 + 0.15 * (0.3 - y) ? 1 : 0;
      const trees = (u < 0.22 || u > 0.86) ? fill(y - (0.85 - 1.3 * Math.abs(u < 0.5 ? u - 0.05 : u - 0.98) + 0.05 * noise(u, y, 12, 23)), 0.02) : 0;
      const ground = fill(y - near, 0.01);
      const hills = fill(y - far, 0.008);
      const sun = disc(u - 0.6, y - 0.66, 0.05, 0.03);
      const sky = 0.85 + 0.35 * clamp(1 - Math.abs(y - 0.62) * 2.5);
      return [hills * (1 - ground) * 0.85, Math.max(ground * (1 - water), trees), Math.max(water * 0.8, sun * (1 - hills)),
        (hills ? 0.85 + 0.2 * fbm(u, v, 10, 24) : sky) * (0.97 + 0.03 * Math.sin(TAU * 90 * v))];
    },
  },
  engraving: {
    what: 'a steel engraving on a white mount, its plate mark showing',
    tile: [0, 0], pick: 'piece',
    schemes: P([0xeee6d2, 0x1c1a18, 0x9a9080, 0], [0xeee8d8, 0x2a2018, 0xa0968a, 0], [0xf0ece0, 0x1a1c22, 0x9a9aa0, 0], [0xe8dcc0, 0x3a2a1a, 0x9a8a70, 0]),
    draw(u, v) {
      const m = Math.min(u, 1 - u, v, 1 - v);
      if (m < 0.12) return [0, band(m - 0.1, 0.006), 0, 1];
      const y = 1 - v, x = u;
      // tone: sky light, distant hills mid, a dark foreground and a house among trees
      let tone = 0.15 + 0.2 * y * 0;
      const hill = 0.5 + 0.08 * fbm(x, 0.2, 6, 31);
      if (y < hill) tone = 0.45 + 0.2 * fbm(x, y, 8, 32);
      if (y < 0.38 + 0.06 * noise(x, 0.5, 8, 33)) tone = 0.7 + 0.25 * fbm(x, y, 10, 34);
      if (x > 0.42 && x < 0.58 && y < 0.5 && y > 0.36) tone = 0.25 + (x > 0.5 ? 0.4 : 0);
      if (y >= hill) tone = 0.08 + 0.08 * clamp(1 - (y - hill) * 3);
      const hatch = band(seam(70 * (0.8 * u + 0.6 * v)), 0.5 * tone) ;
      const cross = tone > 0.6 ? band(seam(70 * (0.8 * u - 0.6 * v)), 0.4 * (tone - 0.5)) : 0;
      return [Math.max(hatch, cross), 0, 0, 1];
    },
  },
  sampler: {
    what: 'a needlework sampler: alphabets in cross stitch within a vine, a house below',
    tile: [0, 0], pick: 'piece',
    schemes: P([0xd8cba6, 0x3e5a34, 0x6a2a24, 0x2a3450], [0xd4c49c, 0x4a5a2a, 0x2a2420, 0x8a3a2a],
      [0xd8cca8, 0x3a4a6a, 0x7a2a22, 0x3e5a34], [0xcdbb92, 0x5a4a2a, 0x3a2a24, 0x6a2a24]),
    draw(u, v) {
      const g = 90, gx = Math.floor(u * g), gy = Math.floor(v * g), fx = frac(u * g), fy = frac(v * g);
      const xmark = Math.max(band(fx - fy, 0.22), band(fx + fy - 1, 0.22));
      let ink = 0;
      const m = Math.min(gx, g - 1 - gx, gy, g - 1 - gy);
      if (m >= 3 && m <= 5) ink = (gx + gy) % 4 < 2 ? 1 : 0;   // the border's twisted vine
      const rows = [[10, 1], [20, 2], [30, 1], [40, 2]];
      let letters = 0;
      rows.forEach(([top, which], r) => {
        if (gx >= 9 && gx < g - 9 && stitch(SAMPLER_LINES[r][Math.floor((gx - 9) / 6)], (gx - 9) % 6, gy - top)) letters = which;
      });
      // the house and its trees at the foot
      const hx = gx - 45, hy = gy - 58;
      const house = (Math.abs(hx) <= 10 && hy >= 8 && hy <= 22) || (hy >= 0 && hy < 8 && Math.abs(hx) <= 12 - (8 - hy) * 1.5) ? 1 : 0;
      const door = Math.abs(hx) <= 1 && hy >= 15 && hy <= 22 ? 1 : 0;
      const tree = [[-24, 0], [24, 0]].some(([tx]) => Math.hypot(gx - 45 - tx, gy - 66) < 6 || (Math.abs(gx - 45 - tx) < 1 && gy > 66 && gy < 80));
      const stitched = ink || letters || house || tree;
      return [ink || tree ? 1 : 0, letters === 1 || door ? 1 : 0, letters === 2 || (house && !door) ? 1 : 0,
        stitched ? 0.8 + 0.2 * xmark : 0.95 + 0.05 * Math.sin(TAU * g * u)];
    },
  },
  // the printed papers: words, set in type by prints.mjs. Their schemes are [paper, black, the
  // heading's second colour, unused]
  notice: {
    what: 'a printed notice: a rule in force in its year, quoted from the record, its heading in large type (prints.mjs)',
    tile: [0, 0], pick: 'piece', print: true,
    schemes: P([0xe8dfc6, 0x1e1c1a, 0x8a2a22, 0], [0xe4d8b8, 0x1e1c1a, 0x1e1c1a, 0],
      [0xece6d4, 0x1e1c1a, 0x2a3a6a, 0], [0xdcd0ae, 0x2a2018, 0x2a2018, 0]),
  },
  almanac: {
    what: 'a sheet almanac hung by its string: the year and its twelve months, each day under its true weekday (prints.mjs)',
    tile: [0, 0], pick: 'piece', print: true,
    schemes: P([0xe0d4b2, 0x1e1c1a, 0x8a2a22, 0], [0xd8cca8, 0x1e1c1a, 0x2a4a2a, 0],
      [0xe4dac0, 0x1e1c1a, 0x2a3a6a, 0], [0xd4c49a, 0x2a2018, 0x8a2a22, 0]),
  },
  text: {
    what: 'a scripture card: a verse of the Authorized Version in large letters within a ruled border (prints.mjs)',
    tile: [0, 0], pick: 'piece', print: true,
    schemes: P([0xe8dfc6, 0x1e1c1a, 0x8a2a22, 0], [0xe4d8b8, 0x2a3a6a, 0x8a2a22, 0],
      [0xece6d4, 0x1e1c1a, 0x2a3a6a, 0], [0xdcd0ae, 0x6a2a22, 0x1e1c1a, 0]),
  },
  map: {
    what: 'a wall or school map: coloured states, rivers and a graticule within a ruled border',
    tile: [0, 0], pick: 'piece',
    schemes: P([0xcfd8d0, 0xd8a8a0, 0x2a3a5a, 0xe4d8b0], [0xc8d4d8, 0xb8c890, 0x3a2a24, 0xe8dcb8],
      [0xd0d8d8, 0xe0c080, 0x2a3a5a, 0xe8e0c0], [0xc4ccc0, 0xc8a8c8, 0x3a2a24, 0xe0d4a8]),
    draw(u, v) {
      const m = Math.min(u, 1 - u, v, 1 - v);
      if (m < 0.035) return [0, m > 0.02 ? 1 : 0, 0, 0.95];
      const land = fbm(u, v, 4, 71) + 0.25 * (0.5 - Math.abs(u - 0.45)) > 0.55 ? 1 : 0;
      const cell = Math.floor(u * 6 + 0.6 * noise(u, v, 3, 72)) * 7 + Math.floor(v * 5 + 0.6 * noise(u, v, 3, 73));
      const tint = land && hash(cell, 74) < 0.55 ? 0.55 : 0;
      const coast = Math.abs(fbm(u, v, 4, 71) + 0.25 * (0.5 - Math.abs(u - 0.45)) - 0.55) < 0.008 ? 1 : 0;
      const river = land ? band(u - 0.5 - 0.1 * Math.sin(TAU * 2 * v) - 0.04 * noise(u, v, 8, 75), 0.004) * (v > 0.2 ? 1 : 0) : 0;
      const grat = Math.max(band(seam(u * 8), 0.02), band(seam(v * 6), 0.02)) * 0.4;
      const cart = u > 0.06 && u < 0.3 && v > 0.78 && v < 0.94 ? 1 : 0;
      return [tint * (1 - cart), Math.max(coast, river, grat, cart ? band(Math.min(u - 0.06, 0.3 - u, v - 0.78, 0.94 - v), 0.006) : 0), cart ? 1 : land,
        0.96 + 0.04 * fbm(u, v, 8, 76)];
    },
  },
};

/** The patterns in layer order; the palette is the layer after them. */
export const CLOTH_NAMES = Object.keys(CLOTH).filter((k) => !CLOTH[k].print);
/** The printed papers, which have no layer (prints.mjs): their palette rows follow the patterns'. */
export const PRINT_NAMES = Object.keys(CLOTH).filter((k) => CLOTH[k].print);
export const CLOTH_LAYER = Object.fromEntries(CLOTH_NAMES.map((k, i) => [k, i]));
export const PALETTE_LAYER = CLOTH_NAMES.length;

/**
 * The uniforms each pattern needs on the page, one vec4 a layer: [tile across m (0 drawn once),
 * tile along m (0 drawn once), border width m (0 none), border layer (-1 none)].
 */
export function clothSpecs() {
  return CLOTH_NAMES.map((k) => {
    const c = CLOTH[k];
    return [c.tile[0], c.tile[1], c.border ? c.border_m : 0, c.border ? CLOTH_LAYER[c.border] : -1];
  });
}

/**
 * The texture array: { size, depth, data (Uint8Array RGBA, layer-major) }. Made in code at
 * `size` texels a side (CLOTH_SIZE, half on a phone); about 10 ms a layer at 256 in a browser.
 */
export function clothPatterns(size = CLOTH_SIZE) {
  const depth = CLOTH_NAMES.length + 1;
  const data = new Uint8Array(size * size * depth * 4);
  CLOTH_NAMES.forEach((name, layer) => {
    const draw = CLOTH[name].draw;
    let o = layer * size * size * 4;
    for (let j = 0; j < size; j++) {
      const v = (j + 0.5) / size;
      for (let i = 0; i < size; i++, o += 4) {
        const m = draw((i + 0.5) / size, v);
        data[o] = Math.round(255 * clamp(m[0]));
        data[o + 1] = Math.round(255 * clamp(m[1]));
        data[o + 2] = Math.round(255 * clamp(m[2]));
        data[o + 3] = Math.round(255 * clamp(m[3] / 1.25));
      }
    }
  });
  // the palette: row = pattern layer (the prints' after them), texel scheme * 4 + k
  const base = PALETTE_LAYER * size * size * 4;
  [...CLOTH_NAMES, ...PRINT_NAMES].forEach((name, layer) => {
    CLOTH[name].schemes.forEach((cols, s) => cols.forEach((rgb, k) => {
      const o = base + (layer * size + s * 4 + k) * 4;
      data[o] = rgb[0]; data[o + 1] = rgb[1]; data[o + 2] = rgb[2]; data[o + 3] = 255;
    }));
  });
  return { size, depth, data };
}

/** The bytes the array holds on the GPU with its mips. */
export const clothBytes = (size = CLOTH_SIZE) => (CLOTH_NAMES.length + 1) * 4 * (4 * size * size - 1) / 3;

/**
 * A piece's pattern: { layer, scheme } or null. `pattern` is a kind entry's (a name or a list);
 * `building` and `room` pick the room's scheme; `at` ([x, z]) picks a picture by piece; `year`
 * the printed papers' words (a print's layer is PRINT_BASE plus its cell; null in a year with none),
 * and `nth` how many of the kind the building has hung already, so its sheets take turns.
 */
export function clothOf(pattern, { building = '', room = '', at = [0, 0], year = 1871, nth = 0 } = {}) {
  if (!pattern) return null;
  const strHash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
  const piece = strHash(`${building}|${room}|${Math.round(at[0] * 100)}|${Math.round(at[1] * 100)}`);
  const list = Array.isArray(pattern) ? pattern : [pattern];
  const name = list[piece % list.length];
  const c = CLOTH[name];
  if (!c) return null;
  const roomScheme = strHash(`${building}|${room}`) % SCHEMES;
  const scheme = (c.pick === 'piece' ? (piece >>> 3) : roomScheme) % c.schemes.length;
  if (c.print) {
    const cell = printCell(name, year, (strHash(building) >>> 5) + nth);
    return cell < 0 ? null : { name, layer: PRINT_BASE + cell, scheme };
  }
  return { name, layer: CLOTH_LAYER[name], scheme };
}

/**
 * The shader patch for a patterned furniture draw (furniture-draw.mjs): reads the instance's
 * `aCloth` (layer, scheme; layer -1 draws the piece as before) and the model's textile box
 * (uClothMin, uClothExt) and plane (uClothPlane 1: x and y, a wall piece; 0: x and z, on the
 * floor or over a table), and dyes the diffuse colour with the pattern's inks. The instance tint
 * of a patterned piece is set (models.mjs) so the linen scan comes through at its own mean.
 * `prints` (furniture-draw.mjs) is the year's printed papers: their picture and where each lies,
 * uniforms shared by every material, filled in when the picture is painted (blank paper before).
 */
export function clothPatch(shader, { texture, min, ext, plane, prints }) {
  const n = CLOTH_NAMES.length;
  shader.uniforms.uCloth = { value: texture };
  shader.uniforms.uClothSpec = { value: clothSpecs().flat() };
  shader.uniforms.uClothMin = { value: min };
  shader.uniforms.uClothExt = { value: ext };
  shader.uniforms.uClothPlane = { value: plane };
  shader.uniforms.uPrint = prints.uPrint;             // one byte a texel: how much ink
  shader.uniforms.uPrintTexels = prints.uPrintTexels; // its size
  shader.uniforms.uPrintCell = prints.uPrintCell;     // each sheet's corner and size, as fractions
  shader.uniforms.uPrintInk = prints.uPrintInk;       // each sheet's [heading's foot 0..1, palette row]
  shader.vertexShader = `attribute vec2 aCloth;
uniform vec3 uClothMin, uClothExt; uniform float uClothPlane;
varying vec2 vClothRel, vClothSize, vClothId;
` + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  {
    vec3 cs = vec3(1.0);
  #ifdef USE_INSTANCING
    cs = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  #endif
    vec3 q = (position - uClothMin) / max(uClothExt, vec3(1e-4));
    vClothRel = uClothPlane > 0.5 ? vec2(q.x, 1.0 - q.y) : vec2(q.x, 1.0 - q.z);
    vClothSize = uClothPlane > 0.5 ? vec2(uClothExt.x * cs.x, uClothExt.y * cs.y) : vec2(uClothExt.x * cs.x, uClothExt.z * cs.z);
    vClothId = aCloth;
  }`);
  shader.fragmentShader = `uniform highp sampler2DArray uCloth; uniform vec4 uClothSpec[${n}];
varying vec2 vClothRel, vClothSize, vClothId;
uniform highp sampler2D uPrint; uniform vec2 uPrintTexels; uniform vec4 uPrintCell[${PRINT_MAX}]; uniform vec2 uPrintInk[${PRINT_MAX}];
vec3 clothInk(int layer, int scheme, int k) {
  vec3 c = texelFetch(uCloth, ivec3(scheme * 4 + k, layer, ${PALETTE_LAYER}), 0).rgb;
  return pow(c, vec3(2.2));
}
` + shader.fragmentShader.replace('#include <alphamap_fragment>', `
  if (vClothId.x > ${PRINT_BASE}.0 - 0.5) {
    // a printed paper: its sheet of the year's picture, inked black, the heading in its second colour
    int c = int(vClothId.x - ${PRINT_BASE}.0 + 0.5), S = int(vClothId.y + 0.5);
    vec2 p = clamp(vClothRel, 0.0, 1.0);
    vec2 gx = dFdx(vClothRel) * uPrintCell[c].zw, gy = dFdy(vClothRel) * uPrintCell[c].zw;
    float ink = textureGrad(uPrint, uPrintCell[c].xy + p * uPrintCell[c].zw, gx, gy).r;
    // nearer than a texel a pixel, the letter's edge is drawn at the pixel's own sharpness
    float px = max(length(gx * uPrintTexels), length(gy * uPrintTexels));
    float w = clamp(0.6 * px, 0.08, 0.5);
    ink = mix(smoothstep(0.42 - w, 0.42 + w, ink), ink, smoothstep(0.6, 1.2, px));
    int row = int(uPrintInk[c].y + 0.5);
    diffuseColor.rgb *= mix(clothInk(row, S, 0), clothInk(row, S, p.y < uPrintInk[c].x ? 2 : 1), ink * 0.94);
  } else if (vClothId.x > -0.5) {
    int L = int(vClothId.x + 0.5), S = int(vClothId.y + 0.5);
    vec4 sp = uClothSpec[L];
    vec2 m = clamp(vClothRel, 0.0, 1.0) * vClothSize;          // metres from the piece's corner
    vec2 dx = dFdx(vClothRel) * vClothSize, dy = dFdy(vClothRel) * vClothSize;
    vec2 tile = vec2(sp.x > 0.0 ? sp.x : vClothSize.x, sp.y > 0.0 ? sp.y : vClothSize.y);
    // a repeat is centred on the piece, so its figure falls the same at both ends
    vec2 st = vec2(sp.x > 0.0 ? (m.x - 0.5 * vClothSize.x) / tile.x + 0.5 : m.x / tile.x,
                   sp.y > 0.0 ? (m.y - 0.5 * vClothSize.y) / tile.y + 0.5 : m.y / tile.y);
    vec3 at = vec3(st, float(L));
    vec2 gx = dx / tile, gy = dy / tile;
    vec2 edge = min(m, vClothSize - m);
    if (sp.z > 0.0 && min(edge.x, edge.y) < sp.z) {
      // the border: along the nearer edge, from the edge in; the corners mitred
      int B = int(sp.w + 0.5);
      float bt = uClothSpec[B].x;
      bool sideX = edge.y < edge.x;   // nearer a long edge running along x
      float along = sideX ? m.x : m.y, across = sideX ? edge.y : edge.x;
      at = vec3(along / bt, across / sp.z, float(B));
      gx = sideX ? vec2(dx.x / bt, dx.y / sp.z) : vec2(dx.y / bt, dx.x / sp.z);
      gy = sideX ? vec2(dy.x / bt, dy.y / sp.z) : vec2(dy.y / bt, dy.x / sp.z);
      L = B;
    }
    vec4 ink = textureGrad(uCloth, at, gx, gy);
    vec3 dye = clothInk(L, S, 0);
    dye = mix(dye, clothInk(L, S, 1), ink.r);
    dye = mix(dye, clothInk(L, S, 2), ink.g);
    dye = mix(dye, clothInk(L, S, 3), ink.b);
    diffuseColor.rgb *= dye * (ink.a * 1.25);
  }
#include <alphamap_fragment>`);
}

// --- the rooms' own carpet and paper (assemble.mjs) ------------------------------------------
//
// The 1871 room library lays `carpet_on_pine` in the best rooms and `wallpaper` on most walls
// (rooms-1871.json finishes), and until now they were drawn as bare pine and plain paper ground.
// A dwelling's rooms now take a fitted ingrain carpet and a paper by the room's use, through the
// same per-vertex pattern array the hotels and Crosby's use (batched.mjs patternMaterials): a
// layer multiplies the class's own scan (linear, 1 = the scan as it is), repeating every
// REPEAT_M (crosby-patterns.mjs), and the whole house takes one scheme (green, crimson, blue,
// brown) from its id. Papers stay at or under the library's paper ground, so they deepen and dye
// it: the 1869 guide's buff parlour paper as the light ground, a small sprig in the chambers, a
// stone-block paper in the hall, a damask in the dining and sitting rooms (reconstructed: the
// guide names only the parlour's buff paper and its "dark, narrow border"). The parlour's border
// runs under its cornice (BORDER_M), and the curtains a room's windows hang (window.mjs) are the
// guide's white muslin, dotted, with a strip of the house's colour in a hem at the inner edge and
// the foot (HEM_M, the guide's inch).
//
// T-4583: the 1904 room library (rooms-1904.json) names an oak parquet, papered and silk-papered
// plaster, a panelled dado under paper and oak panelling, and none of them was drawn: every 1904
// room stood in bare boards and white plaster. They take two more layers, dyed to oak over a lighter scan
// (a multiplier can only darken): a basket-weave parquet of four-strip squares, a foot a square,
// over the pine boards, and a framed oak panel two to the repeat over the plaster (the board
// scan's knots and plank joints would show through a panel), which stands as a four-foot dado
// under a paper or stacked to the ceiling as panelling.
// The papers are the dwelling's own by the room's use. Reconstructed: the library names the
// finishes, not their figures (L-1904-room-finishes-4583).
export const DWELLING_PATTERN = { plain: 0, carpet: 1, paper_parlor: 2, paper_chamber: 3, paper_hall: 4, paper_dining: 5,
  muslin: 6, hem: 7, border: 8, parquet: 9, oak_panel: 10 };
/** The parlour border's height under the cornice, and a curtain's coloured hem (m). */
export const BORDER_M = 0.09;
export const HEM_M = 0.025;
const D = DWELLING_PATTERN;
const PAPER_OF = { parlor: D.paper_parlor, chamber: D.paper_chamber, attic_chamber: D.paper_chamber, servants_room: D.paper_chamber,
  house_hall: D.paper_hall, stair_hall: D.paper_hall, dining_room: D.paper_dining, sitting_room: D.paper_dining,
  // T-4583: the 1904 houses' rooms
  bedroom: D.paper_chamber, nursery: D.paper_chamber, vestibule: D.paper_hall, reception_hall: D.paper_hall, library: D.paper_dining };
const PARQUET_FLOORS = new Set(['oak_parquet', 'oak_parquet_rugs', 'parquet_rugs']);
const PAPERED_WALLS = new Set(['papered_plaster', 'silk_paper_plaster']);
const DADO_WALLS = new Set(['panelled_dado_paper', 'oak_bookcases']);   // an oak dado under paper (a library's cases stand before it)
/** The house's scheme: one of SCHEMES, from its id. */
export function dwellingScheme(building = '') {
  let h = 2166136261;
  for (let i = 0; i < building.length; i++) h = Math.imul(h ^ building.charCodeAt(i), 16777619);
  return (h >>> 0) % SCHEMES;
}
/** A dwelling room's finish (assemble.mjs, as hotelFinish answers): its carpet and paper, or null. */
export function dwellingFinish(room, finishes) {
  const f = finishes?.[room.kind];
  if (!f) return null;
  const out = {};
  if (f.floor === 'carpet_on_pine') Object.assign(out, { floor: D.carpet, floorClass: 'textile' });
  if (f.walls === 'wallpaper') Object.assign(out, { wall: PAPER_OF[room.kind] ?? D.paper_parlor, dado: false });
  if (f.walls === 'wallpaper' && room.kind === 'parlor') out.border = D.border;
  // the curtains its windows hang: muslin with the coloured hem (assemble.mjs hands this to window.mjs)
  if (Object.keys(out).length && f.windows?.curtains) out.curtain = { cloth: D.muslin, hem: D.hem, hem_m: HEM_M };
  // T-4583: the 1904 finishes. `wallClass` and `panelClass` are the scans they are laid over.
  if (PARQUET_FLOORS.has(f.floor)) Object.assign(out, { floor: D.parquet, floorClass: 'pine_boards' });
  if (PAPERED_WALLS.has(f.walls)) Object.assign(out, { wall: PAPER_OF[room.kind] ?? D.paper_parlor, dado: false, wallClass: 'wallpaper_ground' });
  if (DADO_WALLS.has(f.walls)) Object.assign(out, { wall: PAPER_OF[room.kind] ?? D.paper_dining, wallClass: 'wallpaper_ground', panel: D.oak_panel, panelClass: 'lime_plaster' });
  if (f.walls === 'oak_panelling') Object.assign(out, { wall: D.oak_panel, dado: false, wallClass: 'lime_plaster' });
  return Object.keys(out).length ? out : null;
}
const REPEAT_TILE_M = 1.2192;   // crosby-patterns.mjs REPEAT_M: a layer's side on a wall or floor
// the textile scan's own mean (sRGB, models.json stand_in_colour): the carpet's inks are dyes over it
const LINEN = [0.784, 0.729, 0.604];
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const over = (rgb, base) => rgb.map((v, k) => clamp(lin(v / 255) / lin(base[k])));
// papers: [ground, figure, second figure] as multipliers on the paper ground, by scheme
const PAPERS = {
  parlor: [[[1, 0.98, 0.9], [0.86, 0.76, 0.58], [0.62, 0.5, 0.36]], [[1, 0.96, 0.88], [0.86, 0.66, 0.56], [0.6, 0.36, 0.3]],
    [[1, 0.98, 0.92], [0.78, 0.78, 0.72], [0.5, 0.52, 0.56]], [[1, 0.95, 0.85], [0.82, 0.7, 0.52], [0.55, 0.42, 0.28]]],
  chamber: [[[1, 1, 0.96], [0.55, 0.66, 0.48], [0.8, 0.5, 0.45]], [[1, 0.98, 0.95], [0.78, 0.45, 0.42], [0.55, 0.62, 0.45]],
    [[1, 1, 1], [0.5, 0.58, 0.72], [0.78, 0.55, 0.5]], [[1, 0.97, 0.9], [0.66, 0.55, 0.4], [0.5, 0.6, 0.44]]],
  hall: [[[0.95, 0.94, 0.88], [0.7, 0.68, 0.62], [0.82, 0.8, 0.74]], [[0.96, 0.92, 0.86], [0.7, 0.64, 0.58], [0.84, 0.78, 0.72]],
    [[0.94, 0.94, 0.92], [0.68, 0.68, 0.68], [0.82, 0.82, 0.8]], [[0.96, 0.92, 0.84], [0.7, 0.62, 0.52], [0.84, 0.78, 0.68]]],
  dining: [[[0.62, 0.7, 0.5], [0.44, 0.52, 0.36], [0.82, 0.74, 0.5]], [[0.7, 0.36, 0.32], [0.5, 0.22, 0.2], [0.86, 0.7, 0.48]],
    [[0.5, 0.58, 0.7], [0.34, 0.4, 0.52], [0.84, 0.76, 0.56]], [[0.66, 0.52, 0.38], [0.46, 0.34, 0.24], [0.86, 0.74, 0.5]]],
};
const mixc = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
// a curtain hem's chambray, by scheme (sRGB, dyed over the linen), and the parlour border's maroon
// and gilt over the paper ground (linear multipliers)
const HEMS = [[0x2e, 0x58, 0x2a], [0x86, 0x1c, 0x22], [0x24, 0x44, 0x80], [0x5a, 0x34, 0x1c]];
const BORDER = { ground: [0.3, 0.05, 0.08], line: [0.12, 0.03, 0.04], gilt: [0.95, 0.72, 0.32] };
// T-4583: oak as a multiplier over a scan: the floor's over the pine boards (mean 0xaa7c54), the
// panelling's over the plaster (0xd8d3d0), both to a warm mid brown
const OAK_FLOOR = [0.8, 0.66, 0.46], OAK_WALL = [0.5, 0.27, 0.1];

/** A dwelling's pattern array ({ size, depth, data }, RGBA layers of linear multipliers), made on the entry worker. */
const DWELLING_MADE = new Map();   // scheme/size -> layers: four schemes, each drawn once per worker
export function dwellingPatterns(building = '', size = 128) {
  const s = dwellingScheme(building), key = `${s}/${size}`;
  if (!DWELLING_MADE.has(key)) DWELLING_MADE.set(key, drawDwelling(s, size));
  const made = DWELLING_MADE.get(key);
  return { ...made, data: made.data.slice() };   // a copy: the worker hands its buffer over
}
function drawDwelling(s, size) {
  const depth = Object.keys(D).length;
  const data = new Uint8Array(size * size * depth * 4);
  const inks = CLOTH.ingrain.schemes[s].map((c) => over(c, LINEN));
  const put = (layer, i, j, rgb) => {
    const o = ((layer * size + j) * size + i) * 4;
    data[o] = Math.round(255 * clamp(rgb[0])); data[o + 1] = Math.round(255 * clamp(rgb[1])); data[o + 2] = Math.round(255 * clamp(rgb[2])); data[o + 3] = 255;
  };
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const u = (i + 0.5) / size, v = (j + 0.5) / size;
    put(D.plain, i, j, [1, 1, 1]);
    // the carpet: the ingrain figure three repeats a side (16 in), wall to wall
    const m = CLOTH.ingrain.draw(frac(3 * u) / 2, frac(3 * v), false);
    let c = mixc(mixc(mixc(inks[0], inks[1], m[0]), inks[2], m[1]), inks[3], m[2]);
    put(D.carpet, i, j, c.map((x) => x * m[3]));
    // the parlour's buff satin paper: a satin stripe and a faint damask lozenge, a small sprig
    {
      const [g, f1, f2] = PAPERS.parlor[s];
      const x = frac(4 * u) - 0.5, y = frac(2 * v) - 0.5;
      const loz = band(Math.abs(x) * 1.0 + Math.abs(y) * 0.5 - 0.3, 0.03);
      const sprig = Math.max(leaf(x, y, -1.2, 0.08, 0.025), leaf(x, y, 1.9, 0.08, 0.025), disc(x, y, 0.025));
      const satin = 0.97 + 0.03 * (frac(32 * u) < 0.5 ? 1 : 0);
      put(D.paper_parlor, i, j, mixc(mixc(g, f1, loz * 0.6), f2, sprig).map((x2) => x2 * satin));
    }
    // a chamber's paper: a scattered sprig of three leaves and a bud on a light ground
    {
      const [g, f1, f2] = PAPERS.chamber[s];
      let lf = 0, bud = 0;
      for (const [cx, cy, a] of [[0.25, 0.25, 0.3], [0.75, 0.75, 3.4], [0.75, 0.25, 1.8], [0.25, 0.75, 4.9]]) {
        const x = frac(2 * u) - cx * 1, y = frac(2 * v) - cy;
        for (let k = 0; k < 3; k++) lf = Math.max(lf, leaf(x, y, a + k * 0.9 - 0.9, 0.1, 0.03));
        bud = Math.max(bud, disc(x, y, 0.03));
      }
      const stripe = band(seam(4 * u), 0.012) * 0.5;
      put(D.paper_chamber, i, j, mixc(mixc(g, f1, Math.max(lf, stripe)), f2, bud));
    }
    // the hall's paper: dressed stone blocks, coursed, with a light vein
    {
      const [g, joint, vein] = PAPERS.hall[s];
      const row = Math.floor(6 * v), x = frac(3 * u + (row % 2) * 0.5);
      const j2 = Math.max(band(seam(6 * v), 0.04), band(seam(x), 0.012));
      const veins = band(Math.sin(TAU * (2 * u + 3 * v) + 2 * fbm(u, v, 4, 81)), 0.06) * 0.5;
      const cloud = 0.97 + 0.05 * fbm(u, v, 6, 82);
      put(D.paper_hall, i, j, mixc(mixc(g, vein, veins), joint, j2).map((x2) => x2 * cloud));
    }
    // the dining and sitting rooms' damask: a pointed medallion in a self-coloured ground
    {
      const [g, f1, f2] = PAPERS.dining[s];
      const x = frac(2 * u) - 0.5, y = frac(v) - 0.5, r = Math.hypot(x, y * 0.7), a = Math.atan2(y * 0.7, x);
      const med = fill(r - (0.22 + 0.06 * Math.cos(6 * a)) , 0.012);
      const inner = band(r - 0.12, 0.015) + disc(x, y * 0.7, 0.04);
      const corner = disc(seam(2 * u), seam(v) * 0.7, 0.08);
      put(D.paper_dining, i, j, mixc(mixc(g, f1, Math.max(med * (1 - clamp(inner)), corner)), f2, clamp(inner) * 0.7));
    }
    // the window curtains' muslin: white, with a woven dot set out in staggered rows
    {
      const row = Math.floor(16 * v), x = frac(16 * u + (row % 2) * 0.5) - 0.5, y = frac(16 * v) - 0.5;
      const dot = disc(x, y, 0.2, 0.12);
      put(D.muslin, i, j, mixc([1, 1, 1], [0.74, 0.74, 0.72], dot));
    }
    // their hem: a chambray of the house's colour, a coloured warp on a white weft
    {
      const c = over(HEMS[s], LINEN);
      put(D.hem, i, j, c.map((x) => x * (0.82 + 0.18 * ((i + j) % 2))));
    }
    // the parlour paper's border, drawn in the foot of the tile (BORDER_M high): maroon between
    // dark lines, a gilt lozenge every three inches
    {
      const t = v * REPEAT_TILE_M / BORDER_M;   // 0 at its foot, 1 at its head
      const x = frac(16 * u) - 0.5, loz = fill(Math.abs(x) * 1.2 + Math.abs(t - 0.5) * 0.9 - 0.22, 0.06);
      const edge = t < 0.16 || t > 0.84 ? 1 : 0;
      put(D.border, i, j, mixc(mixc(BORDER.ground, BORDER.gilt, t <= 1 ? loz : 0), BORDER.line, edge));
    }
    // T-4583: an oak parquet, basket weave: squares a foot a side (four to the repeat), each of four
    // strips, turned square about (a turned square takes the light differently, so reads a shade
    // darker); each strip its own tone, a dark joint between strips and between squares
    {
      const cu = Math.floor(4 * u), cv = Math.floor(4 * v), turned = (cu + cv) % 2 === 1;
      const a = turned ? frac(4 * v) : frac(4 * u), b = turned ? frac(4 * u) : frac(4 * v);   // a across the strips, b along them
      const strip = Math.floor(4 * a);
      const tone = (turned ? 0.8 : 1) * (0.84 + 0.16 * hash(cu * 4 + (turned ? 0 : strip), cv * 4 + (turned ? strip : 0), 4583));
      const joint = Math.max(band(seam(4 * a), 0.1), band(seam(b), 0.03));
      put(D.parquet, i, j, OAK_FLOOR.map((x2) => x2 * tone * (1 - 0.5 * joint)));
    }
    // T-4583: an oak panel in its frame, two to the repeat, over the plaster scan (smooth: the grain
    // is drawn here): stiles and rails round a fielded panel, a shadow at the moulding's foot and a
    // light on its head; the grain runs up the stiles and panels and along the rails, with the
    // short pale flecks of quartered oak
    {
      const x = frac(2 * u), y = v;
      const ex = Math.min(x, 1 - x) / 2, ey = Math.min(y, 1 - y);          // distance in from the frame's edge, in repeats
      const stile = ex < 0.045, rail = !stile && ey < 0.075, edge = Math.min(ex - 0.045, ey - 0.075);
      // grain: fine streaks across the piece's width, wandering a little along its length
      const along = rail ? u : v, across = rail ? v : u;
      const wob = 0.012 * Math.sin(TAU * (2 * along + 3 * noise(across, 0, 8, 95)));
      const streak = 0.6 * noise(across + wob, 0, 64, 96) + 0.4 * noise(across + wob, 0, 128, 97);
      const fleck = fill(0.82 - noise(across, along, 32, 98) * noise(along, across, 8, 99) * 1.6, 0.05);
      const grain = 0.8 + 0.26 * streak + 0.07 * fleck;
      const mould = stile || rail ? 1 : 1 - 0.45 * band(edge - 0.008, 0.01) + 0.15 * band(edge - 0.028, 0.01);
      const joint = 1 - 0.35 * Math.max(band(seam(2 * u), 0.008), band(seam(v), 0.008), stile ? 0 : band(ex - 0.045, 0.006));
      const field = stile || rail ? 1 : 0.9;
      put(D.oak_panel, i, j, OAK_WALL.map((x2) => x2 * grain * mould * joint * field));
    }
  }
  return { size, depth, data };
}
