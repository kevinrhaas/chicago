/**
 * fleet-model.js — the vessels of the port of Chicago in 1871, as templates (T-3877).
 *
 * Kevin, 2026-11-29 (after the working ground of T-3871): vessels in the 1871 river and
 * harbour, "schooners, propellers and tugs at the quays and in the harbour, as the Ruger 1868
 * view shows them crowded". The port's own kinds are the ones its records count (Andreas,
 * History of Chicago II, p. 73: owned at Chicago in 1871, 84 steam vessels, 333 sail and 233
 * canal boats) and the ones the Ruger view draws in the river and the offing: two- and
 * three-masted lake schooners, barks, screw propellers with their long deckhouses, the harbour
 * tugs with their tall stacks, and the canal boats of the Illinois and Michigan Canal.
 *
 * ONE TEMPLATE PER KIND AND STATE. A crowded river is a hundred and more hulls; building each
 * as vessels.js builds its 1835 schooners (a handful of draws apiece) would cost the city's frame.
 * So each kind is built ONCE, in its own frame (x forward, y up from the waterline, z to
 * starboard), from the same planking, canvas and paint kit as the 1835 schooners
 * (vessel-model.js hullKit, its one shader), at two levels of detail, and fleet.js draws every
 * hull of that kind as instances of it: one draw per template and level. The hull's topside
 * paint is the instance's own colour (the template's planking is white for it).
 *
 * What no picture gives (paint, the run of the deckhouses, the fittings) is the general
 * practice of the lakes in the 1860s, declared as liberty L-fleet-1871-3877.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SURF, hullKit } from './vessel-model.js';

const { Parts, lin, schoonerLines, sectionPoint, plankHull, furl } = hullKit;
const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

/** The kinds, their hulls (metres) and what they carry. Read by fleet.js and tools/lay_fleet_1871.py's check. */
export const FLEET_KINDS = Object.freeze({
  schooner: { words: 'A two-masted lake schooner: fore-and-aft sails on both masts with gaff topsails above them, headsails on a long bowsprit and jibboom, a cabin aft.',
    hull: { L: 33, B: 8.0, T: 2.4, F: 1.5 }, masted: true },
  schooner3: { words: 'A three-masted lake schooner, the big grain and lumber carrier of the 1860s: three gaff sails and their topsails, the headsails on a long jibboom.',
    hull: { L: 41, B: 8.8, T: 2.7, F: 1.7 }, masted: true },
  bark: { words: 'A bark of the lakes: square sails on the fore and main masts, a fore-and-aft spanker on the mizzen.',
    hull: { L: 43, B: 9.2, T: 2.8, F: 1.8 }, masted: true },
  propeller: { words: 'A propeller: a wooden screw steamer of the lake lines, her engine aft under a tall stack, a long deckhouse over her freight deck, the pilot house forward on its roof, two pole masts.',
    hull: { L: 58, B: 9.6, T: 2.9, F: 2.1 }, masted: false },
  tug: { words: 'A harbour tug: a short, deep wooden hull, a deckhouse with the pilot house on it, and the tall stack the river tugs lowered to pass under the tunnels; she tows the sailing vessels through the bridges and out between the piers.',
    hull: { L: 22, B: 5.4, T: 2.1, F: 0.95 }, masted: false },
  canal_boat: { words: 'A canal boat of the Illinois and Michigan Canal: a long, flat, square-ended hull sized to the canal\'s locks, hatched over her hold, a little cabin aft and a great rudder; towed by mules on the canal and by tugs on the river.',
    hull: { L: 29.5, B: 5.3, T: 1.3, F: 0.75 }, masted: false },
});

/**
 * T-3553 boats: what a painted part is, carried in aKind's fraction (kind + 0.08 x role), so the
 * vessel shader's wear (vessel-model.js SHADER_WEAR) paints each hull's sheer band and deckhouse
 * her own colours. floor(aKind + 0.5) is still the kind.
 */
export const ROLE = Object.freeze({ band: 1, house: 2 });
const roleKind = (kind, role) => kind + 0.08 * role;

/* -------------------------------------------------------------------------- */
/* the lines over a template                                                   */
/* -------------------------------------------------------------------------- */

/** How thick the lines are, in metres: shrouds and stays, the running gear, ratlines. */
export const ROPE_W = Object.freeze({ standing: 0.035, running: 0.025, ratline: 0.02 });
const ROPE_RGB = [0.055, 0.045, 0.035];   // hemp, tarred dark (vessel-model.js ropeMaterial)

/**
 * T-3553 (Kevin, 2026-12-04: "the ships masts and ropes when walking up they pop on screen"):
 * the lines a template carries over its mesh. The rigging, and under every spar a line along its
 * axis, each with its real thickness `w` (metres), so fleet.js draws a line as much of a pixel as
 * it covers at its distance (a mast thinner than a pixel still reads as a faint line, a shroud
 * fades with distance) instead of a full dark pixel up to a cut and then nothing. `fine` marks
 * the small stuff (ratlines, running gear) that fades out with the near hulls; `spar` marks a
 * spar's line, which takes the spar's colour and the daylight. The lines are the same whichever
 * detail the mesh is built at, so nothing in them changes when a hull's mesh does.
 */
class Rigging {
  constructor() { this.pos = []; this.col = []; this.rope = []; }
  line(a, b, { w = ROPE_W.standing, fine = 0, spar = 0, color = ROPE_RGB } = {}) {
    this.pos.push(a[0], a[1], a[2], b[0], b[1], b[2]);
    for (let i = 0; i < 2; i++) { this.col.push(color[0], color[1], color[2]); this.rope.push(w, fine, spar); }
    return this;
  }
  spar(a, b, ra, rb, color = C.spar) { return this.line(a, b, { w: ra + rb, spar: 1, color }); }
}

/* -------------------------------------------------------------------------- */
/* the lines over a template                                                   */
/* -------------------------------------------------------------------------- */

/** How thick the lines are, in metres: shrouds and stays, the running gear, ratlines. */
export const ROPE_W = Object.freeze({ standing: 0.035, running: 0.025, ratline: 0.02 });
const ROPE_RGB = [0.055, 0.045, 0.035];   // hemp, tarred dark (vessel-model.js ropeMaterial)

/**
 * T-3553 (Kevin, 2026-12-04: "the ships masts and ropes when walking up they pop on screen"):
 * the lines a template carries over its mesh. The rigging, and under every spar a line along its
 * axis, each with its real thickness `w` (metres), so fleet.js draws a line as much of a pixel as
 * it covers at its distance (a mast thinner than a pixel still reads as a faint line, a shroud
 * fades with distance) instead of a full dark pixel up to a cut and then nothing. `fine` marks
 * the small stuff (ratlines, running gear) that fades out with the near hulls; `spar` marks a
 * spar's line, which takes the spar's colour and the daylight. The lines are the same whichever
 * detail the mesh is built at, so nothing in them changes when a hull's mesh does.
 */
class Rigging {
  constructor() { this.pos = []; this.col = []; this.rope = []; }
  line(a, b, { w = ROPE_W.standing, fine = 0, spar = 0, color = ROPE_RGB } = {}) {
    this.pos.push(a[0], a[1], a[2], b[0], b[1], b[2]);
    for (let i = 0; i < 2; i++) { this.col.push(color[0], color[1], color[2]); this.rope.push(w, fine, spar); }
    return this;
  }
  spar(a, b, ra, rb, color = C.spar) { return this.line(a, b, { w: ra + rb, spar: 1, color }); }
}

/* -------------------------------------------------------------------------- */
/* paint and wood                                                              */
/* -------------------------------------------------------------------------- */

const C = {
  topsides: lin([255, 255, 255]),           // the instance's own paint multiplies this
  deck: lin([150, 138, 112]),
  spar: lin([178, 148, 104]),
  black: lin([22, 21, 20]),
  white: lin([214, 208, 192]),
  cream: lin([206, 196, 170]),
  house: lin([210, 204, 188]),
  iron: lin([32, 30, 28]),
  window: lin([30, 34, 38]),
  canvas: lin([222, 212, 188]),
  stackRed: lin([120, 38, 28]),
  bulwarkIn: lin([190, 184, 166]),
  stripe: lin([200, 190, 160]),
  tar: lin([44, 36, 30]),
  hatch: lin([96, 84, 66]),
  roof: lin([120, 112, 98]),
};

/* -------------------------------------------------------------------------- */
/* hull lines                                                                  */
/* -------------------------------------------------------------------------- */

/** A steamer's or tug's lines: a sharper bow, a long parallel body, a round fantail stern. */
function steamerLines({ L, B, T, F, bow = 0.22, stern = 0.78, sheerFore = 0.9, sheerAft = 0.35, tail = 0.32 }) {
  const half = (t) => {
    if (t < bow) return (B / 2) * Math.pow(1 - Math.pow(1 - t / bow, 2.0), 0.62);
    if (t > stern) { const u = (t - stern) / (1 - stern); return (B / 2) * (tail + (1 - tail) * Math.sqrt(Math.max(0, 1 - u * u))); }
    return B / 2;
  };
  const sheer = (t) => F + sheerFore * Math.pow(1 - t, 2.6) + sheerAft * Math.pow(t, 5);
  const keel = (t) => {
    if (t < 0.05) { const u = 1 - t / 0.05; return -T + (T + sheer(0) - 0.2) * Math.pow(u, 1.6); }
    if (t > 0.9) return -T + (T * 0.62) * Math.pow((t - 0.9) / 0.1, 1.5);
    return -T;
  };
  const full = (t) => 2.4 + 2.2 * Math.sin(Math.PI * clamp((t - 0.03) / 0.92, 0, 1)) ** 1.2;
  const x = (t) => L / 2 - t * L;
  return { half, sheer, keel, full, x, L, B, T, F };
}

/** A canal boat: square-sectioned, nearly parallel, the ends rounded in a short run. */
function canalLines({ L, B, T, F }) {
  const half = (t) => {
    if (t < 0.07) return (B / 2) * (0.55 + 0.45 * Math.sqrt(t / 0.07));
    if (t > 0.94) return (B / 2) * (0.62 + 0.38 * Math.sqrt((1 - t) / 0.06));
    return B / 2;
  };
  const sheer = (t) => F + 0.18 * Math.pow(1 - t, 6) + 0.1 * Math.pow(t, 6);
  const keel = (t) => (t < 0.05 ? -T + (T * 0.7) * Math.pow(1 - t / 0.05, 2) : -T);
  const full = () => 6.5;
  const x = (t) => L / 2 - t * L;
  return { half, sheer, keel, full, x, L, B, T, F };
}

/* -------------------------------------------------------------------------- */
/* pieces                                                                      */
/* -------------------------------------------------------------------------- */

function deckGrid(p, ln, color, rows, cols, inset = 0.12, t0 = 0.02, t1 = 0.99) {
  p.grid(rows, cols, (ti, sj) => {
    const t = lerp(t0, t1, ti);
    const hb = Math.max(0, ln.half(t) - inset);
    return [ln.x(t), ln.sheer(t) - 0.06, lerp(-hb, hb, sj)];
  }, { kind: SURF.deckPlank, color, surf: (q) => [q[0], q[2] + 4] });
}

function rail(p, ln, hgt, rows, { inner = true, t0 = 0.015, t1 = 0.995 } = {}) {
  for (const side of [1, -1]) {
    const at = (t, up, inward = 0) => [ln.x(t), ln.sheer(t) + up, side * Math.max(0.02, ln.half(t) - inward)];
    p.grid(rows, 1, (ti, sj) => at(lerp(t0, t1, ti), sj * hgt), { kind: SURF.hullPlank, color: C.topsides, surf: (q) => [q[0], q[1] + 9], flip: side < 0 });
    if (inner) p.grid(rows, 1, (ti, sj) => at(lerp(t0, t1, ti), sj * hgt, 0.07), { kind: SURF.paint, color: C.bulwarkIn, surf: (q) => [q[0], q[1]], flip: side > 0 });
    p.grid(rows, 1, (ti, sj) => at(lerp(t0, t1, ti), hgt + 0.02, lerp(-0.03, 0.12, sj)), { kind: SURF.spar, color: C.spar, surf: (q) => [q[0], q[2] * 3] });
  }
}

/** A painted band along the topsides (the sheer strake or the guard). */
function band(p, ln, below, h, color, rows) {
  for (const side of [1, -1]) {
    p.grid(rows, 1, (ti, sj) => {
      const t = lerp(0.012, 0.99, ti);
      const y = ln.sheer(t) - below + sj * h;
      return [ln.x(t), y, side * (hullKit.halfAtY(ln, t, y) + 0.015)];
    }, { kind: roleKind(SURF.paint, ROLE.band), color, surf: (q) => [q[0], q[1]], flip: side < 0 });
  }
}

/** A sail between four corners, bellied toward `nrm`; rows × cols to the detail. */
function sail(p, tack, throat, peak, clew, depth, nrm, rows, cols) {
  const P = (u, v) => {
    const lo = [lerp(tack[0], clew[0], u), lerp(tack[1], clew[1], u), lerp(tack[2], clew[2], u)];
    const hi = [lerp(throat[0], peak[0], u), lerp(throat[1], peak[1], u), lerp(throat[2], peak[2], u)];
    const q = [lerp(lo[0], hi[0], v), lerp(lo[1], hi[1], v), lerp(lo[2], hi[2], v)];
    const chord = Math.hypot(clew[0] - tack[0], clew[2] - tack[2]) * (1 - v) + Math.hypot(peak[0] - throat[0], peak[2] - throat[2]) * v;
    const b = depth * chord * Math.sin(Math.PI * Math.pow(u, 0.75)) * Math.sin(Math.PI * clamp(v * 0.92 + 0.08, 0, 1)) ** 0.5;
    return [q[0] + nrm[0] * b, q[1] + nrm[1] * b, q[2] + nrm[2] * b];
  };
  p.grid(rows, cols, (i, j) => P(j, i), {
    kind: SURF.canvas, color: C.canvas,
    surf: (q, i, j) => [j * Math.hypot(clew[0] - tack[0], clew[1] - tack[1], clew[2] - tack[2]), i * Math.hypot(throat[1] - tack[1], throat[0] - tack[0])],
  });
}

/** A row of windows (dark panes, a little proud) along a house side at height y. */
function windows(p, x0, x1, y, z, side, every, w = 0.5, h = 0.55) {
  const n = Math.max(1, Math.floor(Math.abs(x1 - x0) / every));
  for (let i = 0; i < n; i++) {
    const x = lerp(x0, x1, (i + 0.5) / n);
    p.box([x, y, side * (z + 0.012)], [w / 2, h / 2, 0.012], { kind: SURF.iron, color: C.window });
  }
}

/** A deckhouse: walls, a roof that overhangs, windows down both sides. */
function house(p, x0, x1, y0, h, w, { color = C.house, roof = C.roof, win = 2.2, coarse = false, overhang = 0.25 } = {}) {
  const cx = (x0 + x1) / 2, hl = Math.abs(x1 - x0) / 2;
  p.box([cx, y0 + h / 2, 0], [hl, h / 2, w / 2], { kind: roleKind(SURF.paint, ROLE.house), color });
  p.box([cx, y0 + h + 0.05, 0], [hl + overhang, 0.06, w / 2 + overhang], { kind: SURF.deckPlank, color: roof });
  if (!coarse) for (const side of [-1, 1]) windows(p, x0 + 0.6 * Math.sign(x1 - x0), x1 - 0.6 * Math.sign(x1 - x0), y0 + h * 0.6, w / 2, side, win);
}

/** The ship's own boat, upside down on a roof or in davits. */
function smallBoat(p, x, y, z, len, flip = false) {
  const b = len * 0.3;
  const yln = { half: (t) => (b / 2) * Math.sin(Math.PI * clamp(0.06 + 0.9 * t, 0, 1)) ** 0.8, keel: (t) => -0.25 + 0.2 * Math.pow(1 - t, 4),
    sheer: (t) => 0.32 + 0.12 * Math.pow(1 - t, 2), full: () => 3, x: (t) => len / 2 - t * len };
  const yp = new Parts();
  plankHull(yp, yln, () => lin([196, 192, 180]), { stations: 8, girth: 4 });
  for (const g of yp.geos) {
    if (flip) g.rotateX(Math.PI);
    g.translate(x, y + (flip ? 0.3 : 0), z);
    p.geos.push(g);
  }
  yp.geos = [];
}

/* -------------------------------------------------------------------------- */
/* the hull every kind shares                                                  */
/* -------------------------------------------------------------------------- */

function hullOf(p, ln, coarse, { bulwark = 0.9, stripe = true, rudder = true } = {}) {
  plankHull(p, ln, () => C.topsides, { stations: coarse ? 12 : 26, girth: coarse ? 5 : 10 });
  deckGrid(p, ln, C.deck, coarse ? 6 : 20, coarse ? 2 : 6);
  if (bulwark > 0) rail(p, ln, bulwark, coarse ? 8 : 24, { inner: !coarse });
  if (stripe && !coarse) band(p, ln, 0.38, 0.13, C.stripe, 26);
  // The keel and stem, sided down the centreline.
  p.grid(coarse ? 8 : 24, 1, (ti, sj) => {
    const t = lerp(0, 0.98, ti);
    return [ln.x(t), ln.keel(t) - sj * 0.22, 0];
  }, { kind: SURF.paint, color: C.tar, surf: (q) => [q[0], q[1]] });
  if (rudder) {
    const xs = ln.x(0.985);
    p.box([xs - 0.5, -ln.T * 0.45, 0], [0.5, ln.T * 0.5, 0.08], { kind: SURF.paint, color: C.tar });
  }
}

/* -------------------------------------------------------------------------- */
/* sailing vessels: schooners and barks                                        */
/* -------------------------------------------------------------------------- */

/**
 * A sailing vessel. `rig` 'furled' (moored or at anchor: canvas rolled on the spars) or
 * 'set' (under way, the booms off to `side`: +1 starboard, -1 port; the yards braced to match).
 */
function buildSailer(kind, { coarse, rig, side }, p, ropes) {
  const k = FLEET_KINDS[kind];
  const { L, B, T, F } = k.hull;
  const ln = schoonerLines({ L, B, T, F });
  hullOf(p, ln, coarse, { bulwark: 0.95 });
  const deckAt = (x) => ln.sheer(clamp((L / 2 - x) / L, 0, 1)) - 0.06;
  const sides = coarse ? 4 : 7;
  const sp = (a, b, ra, rb, { line = true, ...o } = {}) => {
    if (line) ropes?.spar(a, b, ra, rb, o.color ?? C.spar);
    return p.spar(a, b, ra, rb, { sides, color: C.spar, ...o });
  };
  // Hatches, the cabin trunk aft, the windlass.
  if (!coarse) {
    for (const [fx, len] of [[0.28, 2.6], [0.06, 3.2], [-0.16, 2.6]]) {
      const x = L * fx;
      p.box([x, deckAt(x) + 0.25, 0], [len / 2, 0.25, 1.15], { kind: SURF.paint, color: C.hatch });
    }
    const wx = L * 0.42;
    sp([wx, deckAt(wx) + 0.5, -B * 0.3], [wx, deckAt(wx) + 0.5, B * 0.3], 0.22, 0.22, { line: false });
  }
  const cabX0 = -L * 0.27, cabX1 = -L * 0.44;
  house(p, cabX0, cabX1, deckAt(-L * 0.35) - 0.02, 1.15, B * 0.55, { coarse, color: C.white, win: 1.8 });
  // The masts: lower masts raked aft, pole topmasts above.
  const masts = kind === 'schooner'
    ? [{ x: L * 0.2, h: 24, top: 11, rake: 3 * DEG, r: 0.32, rig: 'gaff' }, { x: -L * 0.12, h: 25, top: 10.5, rake: 4.5 * DEG, r: 0.33, rig: 'gaff' }]
    : kind === 'schooner3'
      ? [{ x: L * 0.24, h: 26, top: 11.5, rake: 3 * DEG, r: 0.34, rig: 'gaff' }, { x: L * 0.0, h: 27, top: 11.5, rake: 3.8 * DEG, r: 0.35, rig: 'gaff' },
        { x: -L * 0.24, h: 26, top: 11, rake: 4.6 * DEG, r: 0.33, rig: 'gaff' }]
      : [{ x: L * 0.24, h: 21, top: 12, rake: 2 * DEG, r: 0.36, rig: 'square' }, { x: L * 0.0, h: 22, top: 13, rake: 2.6 * DEG, r: 0.38, rig: 'square' },
        { x: -L * 0.25, h: 20, top: 9, rake: 3.4 * DEG, r: 0.3, rig: 'gaff' }];
  const mastAt = (m, h) => [m.x - Math.sin(m.rake) * h, deckAt(m.x) + Math.cos(m.rake) * h, 0];
  for (const m of masts) {
    const foot = mastAt(m, -0.1), head = mastAt(m, m.h);
    sp(foot, head, m.r, m.r * 0.72);
    const tr = mastAt(m, m.h - 2.4);
    p.box(tr, [0.5, 0.08, 1.0], { kind: SURF.spar, color: C.spar });
    const tFoot = [tr[0] + 0.45, tr[1] - 0.1, 0];
    const tHead = [tFoot[0] - Math.sin(m.rake) * (m.top + 2.4), tFoot[1] + Math.cos(m.rake) * (m.top + 2.4), 0];
    sp(tFoot, tHead, 0.17, 0.08);
    if (!coarse) p.box([tHead[0], tHead[1] + 0.06, 0], [0.09, 0.07, 0.09], { kind: SURF.paint, color: C.white });
    m.head = head; m.tHead = tHead; m.tr = tr;
  }
  // The bowsprit and jibboom.
  const stemTop = [ln.x(0) - 0.2, ln.sheer(0) + 0.15, 0];
  const steeve = 11 * DEG;
  const sprit = L * 0.2, jib = L * 0.17;
  const bsEnd = [stemTop[0] + sprit * Math.cos(steeve), stemTop[1] + sprit * Math.sin(steeve), 0];
  sp([stemTop[0] - 2.5 * Math.cos(steeve), stemTop[1] - 2.5 * Math.sin(steeve), 0], bsEnd, 0.3, 0.2);
  const jbEnd = [bsEnd[0] + jib * Math.cos(steeve), bsEnd[1] + jib * Math.sin(steeve) + 0.3, 0];
  sp([bsEnd[0] - 3 * Math.cos(steeve), bsEnd[1] - 3 * Math.sin(steeve) + 0.3, 0], jbEnd, 0.15, 0.08);

  const set = rig === 'set';
  const s = side >= 0 ? 1 : -1;
  const sr = coarse ? [2, 3] : [7, 8];
  // Fore-and-aft sails: boom, gaff, sail (set) or furled on the boom.
  for (const m of masts.filter((q) => q.rig === 'gaff')) {
    const next = masts[masts.indexOf(m) + 1];
    const isLast = !next;
    const boomLen = isLast ? Math.min(L * 0.42, Math.abs(m.x - ln.x(1)) + 4) : Math.abs(m.x - next.x) * 0.92;
    const gaffLen = boomLen * 0.62;
    const jaw = mastAt(m, 1.9);
    const swing = set ? s * 24 * DEG : 0;
    const boomEnd = [jaw[0] - boomLen * Math.cos(swing), jaw[1] + 0.9, jaw[2] + boomLen * Math.sin(swing)];
    sp([jaw[0] + 0.2, jaw[1], 0], boomEnd, 0.17, 0.12);
    const throatH = m.h - 3.2;
    const throat = mastAt(m, throatH);
    if (set) {
      const pk = 32 * DEG;
      const peak = [throat[0] - gaffLen * Math.cos(pk) * Math.cos(swing), throat[1] + gaffLen * Math.sin(pk), throat[2] + gaffLen * Math.cos(pk) * Math.sin(swing)];
      sp([throat[0] + 0.25, throat[1], 0], peak, 0.13, 0.09);
      sail(p, [jaw[0] - 0.3, jaw[1] + 0.15, 0], [throat[0] - 0.3, throat[1], 0], peak, [boomEnd[0] + 0.2, boomEnd[1] - 0.05, boomEnd[2]], 0.07, [0, 0, s], ...sr);
      // The gaff topsail, from the gaff's peak to the topmast head.
      sail(p, [throat[0] - 0.4, throat[1] + 0.3, 0], [m.tHead[0] - 0.3, m.tHead[1] - 0.8, 0], [m.tHead[0] - 0.3, m.tHead[1] - 0.8, 0],
        [peak[0] + 0.3, peak[1] - 0.2, peak[2]], 0.05, [0, 0, s], coarse ? 2 : 5, coarse ? 2 : 5);
    } else {
      sp([throat[0] - 0.1, jaw[1] + 1.4, 0], [jaw[0] - gaffLen * 0.95, jaw[1] + 1.25, 0], 0.13, 0.09);
      furl(p, [jaw[0] - 0.4, jaw[1] + 1.1, 0], [boomEnd[0] + 0.6, boomEnd[1] + 0.12, 0], 0.3, C.canvas);
    }
    if (ropes) {
      const run = { w: ROPE_W.running, fine: 1 };
      ropes.line([boomEnd[0] + 0.3, boomEnd[1], boomEnd[2]], [m.head[0], m.head[1] - 0.4, 0], run);   // topping lift
      ropes.line([boomEnd[0] + 0.6, boomEnd[1], boomEnd[2]], [boomEnd[0] + 0.6, deckAt(boomEnd[0]) + 0.9, boomEnd[2] * 0.5], run);   // sheet
    }
  }
  // Square sails: three yards on each square-rigged mast.
  for (const m of masts.filter((q) => q.rig === 'square')) {
    const yards = [
      { y: m.h - 1.8, w: B * 2.1 },
      { y: m.h + 0.6 + (m.top + 2.4) * 0.45, w: B * 1.7 },
      { y: m.h + 0.6 + (m.top + 2.4) * 0.85, w: B * 1.25 },
    ];
    const brace = set ? -s * 22 * DEG : 0;
    const yardAt = (y, w, f) => { const base = mastAt(m, y - deckAt(m.x)); return [base[0] + 0.45 + Math.sin(brace) * f * w / 2, y, Math.cos(brace) * f * w / 2]; };
    for (const yd of yards) {
      sp(yardAt(yd.y, yd.w, -1), yardAt(yd.y, yd.w, 1), 0.16, 0.16, { kind: SURF.paint, color: C.black });
    }
    if (set) {
      const foot = { y: deckAt(m.x) + 3.2, w: B * 2.0 };
      const rows = [foot, ...yards];
      for (let i = 0; i < 3; i++) {
        const lo = rows[i], hi = rows[i + 1];
        sail(p, yardAt(lo.y + 0.2, lo.w, 1), yardAt(hi.y - 0.1, hi.w, 1), yardAt(hi.y - 0.1, hi.w, -1), yardAt(lo.y + 0.2, lo.w, -1),
          0.08, [Math.cos(brace), 0, -Math.sin(brace)], coarse ? 2 : 6, coarse ? 2 : 6);
      }
    } else {
      for (const yd of yards) furl(p, yardAt(yd.y + 0.12, yd.w * 0.95, -1), yardAt(yd.y + 0.12, yd.w * 0.95, 1), 0.2, C.canvas);
    }
  }
  // Headsails.
  const fore = masts[0];
  if (set) {
    sail(p, [stemTop[0] + 0.5, stemTop[1] + 0.4, 0], [lerp(stemTop[0], fore.head[0], 0.82), lerp(stemTop[1], fore.head[1] - 1.5, 0.82), 0],
      [lerp(stemTop[0], fore.head[0], 0.82), lerp(stemTop[1], fore.head[1] - 1.5, 0.82), 0], [fore.x + 1.4, deckAt(fore.x) + 1.6, s * 1.6], 0.08, [0, 0, s], coarse ? 2 : 6, coarse ? 2 : 5);
    const jt = [lerp(bsEnd[0], jbEnd[0], 0.6), lerp(bsEnd[1], jbEnd[1], 0.6), 0];
    sail(p, jt, [lerp(jt[0], fore.tHead[0], 0.85), lerp(jt[1], fore.tHead[1] - 1, 0.85), 0], [lerp(jt[0], fore.tHead[0], 0.85), lerp(jt[1], fore.tHead[1] - 1, 0.85), 0],
      [ln.x(0.04) + 0.8, ln.sheer(0.04) + 1.8, s * 1.8], 0.08, [0, 0, s], coarse ? 2 : 6, coarse ? 2 : 5);
  } else {
    furl(p, [bsEnd[0] - 0.4, bsEnd[1] + 0.25, 0], [jbEnd[0] - 0.8, jbEnd[1] + 0.12, 0], 0.16, C.canvas);
  }
  if (!coarse) smallBoat(p, ln.x(1) - 1.4, ln.sheer(1) + 0.5, 0, 5.2);
  // Standing rigging.
  if (ropes) {
    for (const m of masts) {
      const t = clamp((L / 2 - m.x) / L, 0, 1);
      const hb = ln.half(t) + 0.3;
      for (const sd of [-1, 1]) {
        for (let q = 0; q < 3; q++) ropes.line([m.x + 0.5 - q * 0.8, ln.sheer(t) + 0.3, sd * hb], [m.head[0] + 0.1, m.head[1] - 2.6, sd * 0.3]);
        ropes.line([m.tr[0], m.tr[1], sd * 1.0], [m.tHead[0], m.tHead[1] - 1.2, 0]);
        ropes.line([m.tHead[0], m.tHead[1] - 0.8, 0], [m.x - 4, ln.sheer(clamp(t + 0.12, 0, 1)) + 0.6, sd * (ln.half(clamp(t + 0.12, 0, 1)) + 0.1)]);
      }
    }
    for (let i = 1; i < masts.length; i++) {
      ropes.line([masts[i].head[0], masts[i].head[1] - 1.2, 0], [masts[i - 1].head[0] + 0.1, masts[i - 1].head[1] - 3.0, 0]);
      ropes.line([masts[i].tHead[0], masts[i].tHead[1] - 0.6, 0], [masts[i - 1].tHead[0], masts[i - 1].tHead[1] - 1.0, 0]);
    }
    ropes.line([fore.head[0], fore.head[1] - 1.6, 0], [stemTop[0] + 0.5, stemTop[1] + 0.3, 0]);
    ropes.line([fore.tHead[0], fore.tHead[1] - 1.0, 0], [jbEnd[0], jbEnd[1], 0]);
    ropes.line([fore.head[0], fore.head[1] - 0.6, 0], [bsEnd[0], bsEnd[1] + 0.15, 0]);
    ropes.line([bsEnd[0], bsEnd[1], 0], [ln.x(0.02), -0.2, 0]);
    {
      // Ratlines on the lower shrouds (the small stuff: they fade out with the near hulls).
      for (const m of masts) {
        const t = clamp((L / 2 - m.x) / L, 0, 1);
        const hb = ln.half(t) + 0.3;
        for (const sd of [-1, 1]) {
          const a0 = [m.x + 0.5, ln.sheer(t) + 0.3, sd * hb], a1 = [m.head[0] + 0.1, m.head[1] - 2.6, sd * 0.3];
          const c0 = [m.x - 1.1, ln.sheer(t) + 0.3, sd * hb];
          for (let y = 0.6; y < (a1[1] - a0[1]) - 1; y += 0.42) {
            const f = y / (a1[1] - a0[1]);
            ropes.line([lerp(a0[0], a1[0], f), lerp(a0[1], a1[1], f), lerp(a0[2], a1[2], f)], [lerp(c0[0], a1[0], f), lerp(c0[1], a1[1], f), lerp(c0[2], a1[2], f)], { w: ROPE_W.ratline, fine: 1 });
          }
        }
      }
    }
  }
  return { ln, air: Math.max(...masts.map((m) => m.tHead[1])) };
}

/* -------------------------------------------------------------------------- */
/* the propeller                                                               */
/* -------------------------------------------------------------------------- */

function buildPropeller({ coarse }, p, ropes) {
  const { L, B, T, F } = FLEET_KINDS.propeller.hull;
  const ln = steamerLines({ L, B, T, F, bow: 0.24, stern: 0.82, tail: 0.42, sheerFore: 1.1, sheerAft: 0.3 });
  hullOf(p, ln, coarse, { bulwark: 0.0 });
  const deckAt = (x) => ln.sheer(clamp((L / 2 - x) / L, 0, 1)) - 0.06;
  // The rail round the main deck: stanchions and a cap (a guard of bulwark forward).
  rail(p, ln, 1.0, coarse ? 8 : 24, { inner: !coarse, t0: 0.01, t1: 0.2 });
  // Freight gangways in the topsides, each side.
  if (!coarse) {
    for (const side of [-1, 1]) for (const fx of [0.32, 0.12, -0.08]) {
      const x = L * fx, t = (L / 2 - x) / L;
      p.box([x, ln.sheer(t) - 1.0, side * (ln.half(t) + 0.02)], [1.3, 0.85, 0.03], { kind: SURF.paint, color: C.black });
    }
  }
  // The long deckhouse over the main deck, from abaft the forecastle to near the stern.
  const hx0 = ln.x(0.17), hx1 = ln.x(0.93);
  const y0 = deckAt(L * 0.1);
  const hw = B * 0.9;
  house(p, hx0, hx1, y0, 2.6, hw, { coarse, win: 1.6, overhang: 0.35 });
  // The upper (hurricane) deck's own cabin aft, for the passengers.
  house(p, ln.x(0.5), ln.x(0.88), y0 + 2.72, 2.1, hw * 0.62, { coarse, win: 1.4, overhang: 0.2 });
  // The pilot house forward on the roof, windows all round, a name board.
  const px = ln.x(0.21);
  p.box([px, y0 + 2.72 + 1.15, 0], [1.6, 1.15, 1.9], { kind: SURF.paint, color: C.house });
  p.box([px, y0 + 2.72 + 2.38, 0], [1.75, 0.08, 2.05], { kind: SURF.deckPlank, color: C.roof });
  if (!coarse) {
    p.box([px + 1.61, y0 + 2.72 + 1.45, 0], [0.012, 0.42, 1.6], { kind: SURF.iron, color: C.window });
    for (const side of [-1, 1]) p.box([px, y0 + 2.72 + 1.45, side * 1.91], [1.3, 0.42, 0.012], { kind: SURF.iron, color: C.window });
    p.box([px + 0.6, y0 + 2.72 + 2.55, 0], [0.08, 0.16, 1.6], { kind: SURF.paint, color: C.black });
  }
  // The stack aft, black with a red band, and its guys.
  const sx = ln.x(0.7);
  const stackTop = y0 + 2.72 + 9.5;
  p.spar([sx, y0 + 2.0, 0], [sx - 0.25, stackTop, 0], 0.95, 0.9, { kind: SURF.iron, color: C.black, sides: coarse ? 6 : 12 });
  if (!coarse) p.spar([sx - 0.17, stackTop - 2.6, 0], [sx - 0.2, stackTop - 1.6, 0], 0.98, 0.96, { kind: SURF.paint, color: C.stackRed, sides: 12 });
  // The walking-beam's housing is a side-wheeler's; a propeller's engine room shows a skylight.
  if (!coarse) p.box([ln.x(0.78), y0 + 2.72 + 0.35, 0], [1.6, 0.35, 1.2], { kind: SURF.paint, color: C.house });
  // Two pole masts, the fore with a gaff and its sail furled.
  const fm = { x: ln.x(0.1), h: 17 }, mm = { x: ln.x(0.48), h: 15 };
  for (const m of [fm, mm]) {
    const base = m === fm ? deckAt(m.x) : y0 + 2.72;
    p.spar([m.x, base - 0.1, 0], [m.x - 0.6, base + m.h, 0], 0.24, 0.12, { color: C.spar, sides: coarse ? 4 : 7 });
    ropes?.spar([m.x, base - 0.1, 0], [m.x - 0.6, base + m.h, 0], 0.24, 0.12);
    m.top = [m.x - 0.6, base + m.h, 0]; m.base = base;
  }
  p.spar([fm.x - 0.1, fm.base + 1.6, 0], [fm.x - 7.5, fm.base + 2.2, 0], 0.12, 0.09, { color: C.spar, sides: coarse ? 4 : 6 });
  ropes?.spar([fm.x - 0.1, fm.base + 1.6, 0], [fm.x - 7.5, fm.base + 2.2, 0], 0.12, 0.09);
  furl(p, [fm.x - 0.5, fm.base + 2.3, 0], [fm.x - 7.2, fm.base + 2.5, 0], 0.26, C.canvas);
  // Lifeboats on the upper deck aft.
  if (!coarse) for (const side of [-1, 1]) smallBoat(p, ln.x(0.9) + 2.4, y0 + 2.72 + 0.1, side * (hw / 2 - 1.0), 6.2, true);
  if (ropes) {
    for (const m of [fm, mm]) for (const sd of [-1, 1]) ropes.line([m.x - 0.3, m.base + 0.2, sd * (m === fm ? B * 0.46 : hw * 0.45)], [m.top[0] + 0.1, m.top[1] - 1.5, 0]);
    ropes.line([fm.top[0], fm.top[1] - 0.5, 0], [ln.x(0) - 0.2, ln.sheer(0) + 0.6, 0]);
    ropes.line([fm.top[0], fm.top[1] - 0.3, 0], [mm.top[0], mm.top[1] - 0.6, 0]);
    for (const sd of [-1, 1]) ropes.line([sx - 0.2, stackTop - 1, 0], [sx - 0.2, y0 + 2.8, sd * hw * 0.45]);
  }
  return { ln, air: stackTop };
}

/* -------------------------------------------------------------------------- */
/* the tug                                                                     */
/* -------------------------------------------------------------------------- */

function buildTug({ coarse }, p, ropes) {
  const { L, B, T, F } = FLEET_KINDS.tug.hull;
  const ln = steamerLines({ L, B, T, F, bow: 0.3, stern: 0.72, tail: 0.3, sheerFore: 0.85, sheerAft: 0.15 });
  hullOf(p, ln, coarse, { bulwark: 0.7 });
  const deckAt = (x) => ln.sheer(clamp((L / 2 - x) / L, 0, 1)) - 0.06;
  const y0 = deckAt(0);
  // The deckhouse over the engine, the pilot house on its forward end.
  const hx0 = ln.x(0.24), hx1 = ln.x(0.72), hw = B * 0.66;
  house(p, hx0, hx1, y0, 2.0, hw, { coarse, win: 1.5, overhang: 0.18 });
  const px = hx0 - 1.3;
  p.box([px, y0 + 2.1 + 1.0, 0], [1.25, 1.0, hw * 0.47], { kind: SURF.paint, color: C.house });
  p.box([px, y0 + 2.1 + 2.08, 0], [1.4, 0.08, hw * 0.52], { kind: SURF.deckPlank, color: C.roof });
  if (!coarse) {
    p.box([px + 1.26, y0 + 2.1 + 1.25, 0], [0.012, 0.4, hw * 0.4], { kind: SURF.iron, color: C.window });
    for (const side of [-1, 1]) p.box([px, y0 + 2.1 + 1.25, side * (hw * 0.47 + 0.012)], [0.9, 0.4, 0.012], { kind: SURF.iron, color: C.window });
    p.box([px + 0.3, y0 + 2.1 + 2.3, 0], [0.06, 0.13, hw * 0.4], { kind: SURF.paint, color: C.black });
  }
  // The tall stack amidships, black over a red band.
  const sx = ln.x(0.47), top = y0 + 2.1 + 7.5;
  p.spar([sx, y0 + 1.5, 0], [sx - 0.35, top, 0], 0.62, 0.58, { kind: SURF.iron, color: C.black, sides: coarse ? 6 : 12 });
  if (!coarse) p.spar([sx - 0.18, y0 + 2.2, 0], [sx - 0.24, y0 + 4.2, 0], 0.64, 0.63, { kind: SURF.paint, color: C.stackRed, sides: 12 });
  // The towing bitts aft and the steam whistle; a light pole mast forward.
  p.box([ln.x(0.82), y0 + 0.5, 0], [0.25, 0.5, 0.25], { kind: SURF.spar, color: C.spar });
  if (!coarse) p.box([ln.x(0.82), y0 + 0.85, 0], [0.12, 0.08, 0.6], { kind: SURF.spar, color: C.spar });
  p.spar([ln.x(0.08), y0 + 0.4, 0], [ln.x(0.08) - 0.3, y0 + 7.5, 0], 0.13, 0.08, { color: C.spar, sides: coarse ? 4 : 6 });
  ropes?.spar([ln.x(0.08), y0 + 0.4, 0], [ln.x(0.08) - 0.3, y0 + 7.5, 0], 0.13, 0.08);
  // Rope fenders along the sides.
  if (!coarse) for (const side of [-1, 1]) for (const fx of [0.15, 0.35, 0.55, 0.75]) {
    const t = fx;
    p.box([ln.x(t), ln.sheer(t) - 0.55, side * (ln.half(t) + 0.1)], [0.22, 0.32, 0.12], { kind: SURF.cordage, color: lin([96, 80, 60]) });
  }
  if (ropes) {
    for (const sd of [-1, 1]) ropes.line([sx - 0.3, top - 1.2, 0], [sx - 0.3, y0 + 2.2, sd * hw * 0.48]);
    ropes.line([ln.x(0.08) - 0.25, y0 + 7.2, 0], [px, y0 + 2.1 + 2.1, 0]);
  }
  return { ln, air: top };
}

/* -------------------------------------------------------------------------- */
/* the canal boat                                                              */
/* -------------------------------------------------------------------------- */

function buildCanalBoat({ coarse }, p) {
  const { L, B, T, F } = FLEET_KINDS.canal_boat.hull;
  const ln = canalLines({ L, B, T, F });
  hullOf(p, ln, coarse, { bulwark: 0.25, stripe: false, rudder: false });
  const deckAt = (x) => ln.sheer(clamp((L / 2 - x) / L, 0, 1)) - 0.06;
  // The hold hatched over its length, in boards; the cabin aft; a great rudder and its tiller.
  const hx0 = ln.x(0.1), hx1 = ln.x(0.8);
  p.box([(hx0 + hx1) / 2, deckAt(0) + 0.32, 0], [Math.abs(hx1 - hx0) / 2, 0.32, B * 0.42], { kind: SURF.deckPlank, color: C.hatch });
  if (!coarse) for (let i = 1; i < 9; i++) {
    const x = lerp(hx0, hx1, i / 9);
    p.box([x, deckAt(0) + 0.66, 0], [0.05, 0.03, B * 0.43], { kind: SURF.paint, color: C.tar });
  }
  house(p, ln.x(0.83), ln.x(0.97), deckAt(-L * 0.4), 1.45, B * 0.78, { coarse, color: C.cream, win: 1.4, overhang: 0.12 });
  if (!coarse) p.spar([ln.x(0.88), deckAt(-L * 0.4) + 1.5, 0.8], [ln.x(0.88), deckAt(-L * 0.4) + 2.4, 0.8], 0.08, 0.08, { kind: SURF.iron, color: C.iron, sides: 6 });
  const xs = ln.x(1);
  p.box([xs - 0.8, -T * 0.3, 0], [0.9, T * 0.75, 0.1], { kind: SURF.paint, color: C.tar });
  p.spar([xs - 0.1, F + 0.3, 0], [xs + 3.4, F + 0.75, 0], 0.09, 0.07, { color: C.spar, sides: coarse ? 4 : 6 });
  return { ln, air: deckAt(-L * 0.4) + 2.5 };
}

/* -------------------------------------------------------------------------- */
/* the templates                                                               */
/* -------------------------------------------------------------------------- */

/** Every template fleet.js may ask for: kind × canvas state. */
export const TEMPLATE_KEYS = Object.freeze([
  'schooner:furled', 'schooner:set_s', 'schooner:set_p',
  'schooner3:furled', 'schooner3:set_s', 'schooner3:set_p',
  'bark:furled', 'propeller:steam', 'tug:steam', 'canal_boat:moored',
]);

/**
 * Build one template: { geometry, lines (BufferGeometry | null), dims: { L, B, T, F, air, deckY } }.
 * The geometry carries position, normal, color, aSurf, aKind and _confidence (the vessel
 * material's attributes); `lines` the rigging and the spars' lines (position, color, and aRope =
 * thickness in metres, fine, spar), the same at either detail (see Rigging above).
 */
export function buildFleetTemplate(key, { coarse = false } = {}) {
  const [kind, state] = key.split(':');
  if (!FLEET_KINDS[kind]) throw new Error(`fleet: unknown kind '${kind}'`);
  const p = new Parts();
  const ropes = new Rigging();
  let r;
  if (kind === 'propeller') r = buildPropeller({ coarse }, p, ropes);
  else if (kind === 'tug') r = buildTug({ coarse }, p, ropes);
  else if (kind === 'canal_boat') r = buildCanalBoat({ coarse }, p);
  else r = buildSailer(kind, { coarse, rig: state.startsWith('set') ? 'set' : 'furled', side: state === 'set_p' ? -1 : 1 }, p, ropes);
  const geometry = mergeGeometries(p.geos, false);
  for (const g of p.geos) g.dispose();
  p.geos = [];
  geometry.setAttribute('_confidence', new THREE.Float32BufferAttribute(new Float32Array(geometry.getAttribute('position').count).fill(1), 1));
  geometry.computeBoundingSphere();
  let lines = null;
  if (ropes.pos.length) {
    lines = new THREE.BufferGeometry();
    lines.setAttribute('position', new THREE.Float32BufferAttribute(ropes.pos, 3));
    lines.setAttribute('color', new THREE.Float32BufferAttribute(ropes.col, 3));
    lines.setAttribute('aRope', new THREE.Float32BufferAttribute(ropes.rope, 3));
  }
  const h = FLEET_KINDS[kind].hull;
  return { key, kind, state, geometry, lines, dims: { ...h, air: r.air, deckY: r.ln.sheer(0.5) } };
}

/* -------------------------------------------------------------------------- */
/* where a person stands aboard (T-3553)                                       */
/* -------------------------------------------------------------------------- */

/**
 * T-3553 (Kevin, 2026-12-01, on the 1871 river front: "almost no people along the riverfront,
 * not on boats or tending boats"): where a person can stand aboard a moored hull of `kind`, in
 * the template's own frame (x forward, z to starboard, y up from the waterline), from the same
 * lines and deckhouses the template is built with above, so a hand stands on the planking the
 * picture draws and not in a deckhouse or a hatch.
 *
 *   floor(x, z)  the height of what is underfoot there (the main deck, a deckhouse's roof, a
 *                canal boat's hatch boards), or null off the hull;
 *   places       named places aboard: [x, z, face], z measured toward the QUAY side (the caller
 *                multiplies it by the side the bank is on), face one of 'fore', 'aft', 'in'
 *                (toward the quay) and 'out' (toward the river);
 *   door         the way below (a hatch, a freight port, a deckhouse door): { x, z, face };
 *   gang         where along her the gangway is put out to the quay (x, on the quay side).
 *
 * Reconstructed, as the hulls are (L-fleet-1871-3877); where hands stand and work is the people's
 * liberty (L-river-work-1871-3553).
 */
const deckPlans = new Map();
export function fleetDeckPlan(kind) {
  if (deckPlans.has(kind)) return deckPlans.get(kind);
  const k = FLEET_KINDS[kind];
  if (!k) return null;
  const { L, B, T, F } = k.hull;
  let ln, roofs = [], places, door, gang;
  if (kind === 'propeller') {
    ln = steamerLines({ L, B, T, F, bow: 0.24, stern: 0.82, tail: 0.42, sheerFore: 1.1, sheerAft: 0.3 });
    const deckAt = (x) => ln.sheer(clamp((L / 2 - x) / L, 0, 1)) - 0.06;
    const y0 = deckAt(L * 0.1), hw = B * 0.9;
    // The long deckhouse's roof (the hurricane deck); the aft cabin and the pilot house over it.
    roofs = [{ x0: ln.x(0.93), x1: ln.x(0.17), hz: hw / 2, y: y0 + 2.6 + 0.11 },
      { x0: ln.x(0.88), x1: ln.x(0.5), hz: hw * 0.31 + 0.2, y: null },
      { x0: ln.x(0.21) - 1.75, x1: ln.x(0.21) + 1.75, hz: 2.05, y: null }];
    places = { deck: [L * 0.4, B * 0.12, 'in'], deck_end: [L * 0.4, -B * 0.12, 'fore'], bow: [L * 0.44, 0, 'fore'],
      roof: [L * 0.2, B * 0.25, 'in'], roof_end: [L * 0.06, B * 0.25, 'aft'], rail: [L * 0.13, B * 0.43, 'in'] };
    door = { x: L * 0.12, z: B / 2 - 0.3, face: 'in' };
    gang = L * 0.12;
  } else if (kind === 'tug') {
    ln = steamerLines({ L, B, T, F, bow: 0.3, stern: 0.72, tail: 0.3, sheerFore: 0.85, sheerAft: 0.15 });
    const hw = B * 0.66, px = ln.x(0.24) - 1.3;
    roofs = [{ x0: ln.x(0.72), x1: ln.x(0.24), hz: hw / 2 + 0.18, y: null }, { x0: px - 1.4, x1: px + 1.4, hz: hw * 0.52, y: null }];
    places = { deck: [-L * 0.33, B * 0.15, 'aft'], deck_end: [-L * 0.33, -B * 0.15, 'in'], bow: [L * 0.38, 0, 'fore'],
      rail: [0, B / 2 - 0.42, 'in'], roof: [-L * 0.38, B * 0.12, 'in'], roof_end: [L * 0.36, -B * 0.1, 'fore'] };
    door = { x: -L * 0.05, z: hw / 2 + 0.08, face: 'in' };
    gang = -L * 0.3;
  } else if (kind === 'canal_boat') {
    ln = canalLines({ L, B, T, F });
    const deckAt = (x) => ln.sheer(clamp((L / 2 - x) / L, 0, 1)) - 0.06;
    roofs = [{ x0: ln.x(0.8), x1: ln.x(0.1), hz: B * 0.42, y: deckAt(0) + 0.64 },
      { x0: ln.x(0.97), x1: ln.x(0.83), hz: B * 0.39 + 0.12, y: null }];
    places = { deck: [L * 0.25, B * 0.1, 'in'], deck_end: [-L * 0.2, B * 0.1, 'aft'], bow: [L * 0.44, 0, 'fore'],
      rail: [L * 0.05, B * 0.3, 'in'], roof: [L * 0.1, -B * 0.1, 'out'], roof_end: [-L * 0.1, -B * 0.1, 'aft'] };
    door = { x: ln.x(0.83) + 0.08, z: 0, face: 'fore' };
    gang = L * 0.43;
  } else {
    ln = schoonerLines({ L, B, T, F });
    // The cabin trunk aft; the hatches (fore, main, after) at the heights a man does not stand on.
    roofs = [{ x0: -L * 0.44, x1: -L * 0.27, hz: B * 0.275 + 0.25, y: null },
      ...[[0.28, 2.6], [0.06, 3.2], [-0.16, 2.6]].map(([fx, len]) => ({ x0: L * fx - len / 2, x1: L * fx + len / 2, hz: 1.15, y: null }))];
    places = { deck: [L * 0.17, B * 0.22, 'aft'], deck_end: [-L * 0.215, B * 0.22, 'fore'], bow: [L * 0.36, 0.3, 'fore'],
      rail: [-L * 0.06, B / 2 - 0.6, 'in'], roof: [L * 0.17, -B * 0.2, 'out'], roof_end: [-L * 0.06, -(B / 2 - 0.65), 'out'] };
    door = { x: L * 0.06, z: 1.12, face: 'in' };
    gang = -L * 0.06;
  }
  const deckAt = (x) => ln.sheer(clamp((L / 2 - x) / L, 0, 1)) - 0.06;
  const half = (x) => ln.half(clamp((L / 2 - x) / L, 0, 1));
  // A deckhouse, a hatch or a cabin nobody stands on (`y` null) answers the deck under it: the
  // way below starts there, and a figure going in at it is gone before it would stand inside.
  const floor = (x, z) => {
    if (Math.abs(x) > L / 2 - 0.35 || Math.abs(z) > half(x) - 0.14) return null;
    for (const r of roofs) if (x >= r.x0 && x <= r.x1 && Math.abs(z) <= r.hz) return r.y ?? deckAt(x);
    return deckAt(x);
  };
  const plan = Object.freeze({ kind, L, B, half, deckAt, floor, places: Object.freeze(places), door: Object.freeze(door), gang });
  deckPlans.set(kind, plan);
  return plan;
}
