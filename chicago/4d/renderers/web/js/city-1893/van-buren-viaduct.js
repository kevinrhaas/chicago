// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * van-buren-viaduct.js — the Van Buren Street viaduct and the World's Fair boat pier, 1893.
 *
 * Frame: origin at the far edge of the east walk of Michigan Avenue on the line of Van Buren
 * Street; u east (toward the lake), v north, y up from the park ground (scene 4.32).
 *
 * ATTESTED that it stood and what it was for: the Illinois Central's special trains to the Fair
 * left from the foot of Van Buren Street (Official Directory, 1893), steamers sold return trips
 * there (Flinn's Official Guide, 1893), and the Exposition paid for both a "Van Buren Street
 * pier" and a "Van Buren Street viaduct" (Report of the President, 1898, p. 346; Johnson,
 * A History of the World's Columbian Exposition, vol. I, names Shankland and Atwood for the pier and its sheds).
 * BY EYE from one photograph, Wisconsin Historical Society WHi-80820, looked at on its own page.
 * It may not be copied without permission, so nothing here is traced from it, no camera file is
 * kept and there is no side-by-side. Rough proportions (the ramp's width and rise, the span's
 * length and height, the spacing of bents and stairs) were reckoned from it by perspective and
 * the people standing on the deck. Taken from it: a broad plank deck climbing steadily out
 * of the park on timber bents, sides of stout and slim posts with a cap rail and a low rail
 * set in from the deck's edge, tall flag poles at every bent, one camelback truss about half the
 * ramp's width, its south side standing in from the deck's, with a flat top, sloping ends, a
 * deep near portal and lattice over the deck, stairs falling south in parallel flights with two
 * landings each, pale square kiosks with low hipped roofs, a low dark shed at the foot of the
 * stairs with an open front of posts under its eave, and beyond the stairs a long flat-topped
 * building, broadside, with a level row of about twenty upright posts (its place on the pier, its
 * size and its back are guesses).
 * INFERRED: where the span stands (over the scene's Illinois Central tracks, about u 155), and
 * the headroom of about 5.4 m over the rails that sets the deck's height.
 * RECONSTRUCTED, for no source gives them: every figure in metres, the number of stairs beyond the
 * three the picture shows, the boards laid from the avenue to the ramp, colours, which flags flew, sign wording, and the whole pier east of
 * the span: its length, its slope down to the boats, its piles, shed and booths.
 *
 * DECKS are what a visitor walks on, RAILS and PARTS what stops one. All rings are [u, v]; all
 * heights are metres above the frame's ground. Exported, because js/city-places-1893.js has to
 * pass them to the walker:
 *   DECKS: { id, ring, top, kind, noFall, allowUnder, figuresBelow?, heightAt?(u, v) }
 *   RAILS: { ring, top, deck }   deck: the id to hand over as the footprint's guardDeck
 *   PARTS: { ring, top, clearAbove? }
 */
import { mat, FAMILY as F } from '../city-kit-1893.js';

const plank = ['#a59682', '#9c8d79', '#aa9c89', '#978873'].map((c) => mat(c, F.wood));
const C = {
  post: mat('#7d6b56', F.signpaint), beam: mat('#8b7962', F.wood), under: mat('#a3927b', F.wood),
  edge: mat('#b3a58f', F.wood), rail: mat('#8f8069', F.signpaint), pile: mat('#62543f', F.signpaint),
  tread: mat('#a2937e', F.wood), stairRail: mat('#c3b9a4', F.signpaint),
  iron: mat('#5f5a53', F.iron), ironLight: mat('#6b665e', F.iron), rod: mat('#4c4843', F.iron), web: mat('#99928a', F.iron),
  white: mat('#dcd6c8', F.signpaint), panel: mat('#726d61', F.signpaint), roof: mat('#8b867a', F.iron), cap: mat('#cfc9bb', F.signpaint),
  dark: mat('#201e1c', F.signpaint), shed: mat('#75624f', F.wood), shedTrim: mat('#8d7c66', F.signpaint), tar: mat('#4d4a46', F.ground),
  door: mat('#5e4f41', F.signpaint), lake: mat('#9f9684', F.frame), lakeDark: mat('#6f695d', F.frame), gloom: mat('#37302a', F.signpaint), lamp: mat('#2c2b29', F.iron), paper: mat('#cfc8b6', F.signpaint),
  pole: mat('#b9ad97', F.signpaint), gilt: mat('#b08d45', F.signpaint),
};
const flagColour = (c) => mat(c, F.cloth);
const K = { red: flagColour('#a2323a'), blue: flagColour('#2e3f6b'), white: flagColour('#ddd8ca'), black: flagColour('#26252a'), yellow: flagColour('#cfa23c'), green: flagColour('#3f6b4a') };

/* ---- the plan, in metres ------------------------------------------------------------------- */
const TOE = 36, CREST = 123.5, SPAN = [128, 184], TOP = 6.2, HALF = 7, NORTH = 9;   // ramp: 1 in 14, 16 m wide
const LEDGE = 0.4;                                                       // the deck runs on past its rails
const TRUSS_V = [-4.9, 1.95];                                            // the two truss planes; a footway passes south of them
const LAND = { u0: 184, u1: 196, v0: -7, v1: 2.3 };                      // landing past the span
const APPROACH = { u0: -6.5, u1: TOE, v0: -4, v1: 6, top: 0.06 };        // boards over the grass from the avenue
const WALKWAY = { u0: 121, u1: 149.2, v0: -22, v1: -18, top: 0.18 };     // boards at the west stair feet
const PLATFORM = { u0: 136, u1: 149.2, v0: -66, v1: -22, top: 0.18 };  // and on along the rails, behind the shed
const HEAD = { u0: 163, u1: 204, v0: -30, v1: 3, top: 0 };               // the pier's landward part
const PIER = { u0: 204, slope: 234, u1: 384, v0: -21, v1: 2, top: -2 };  // down to the boats, then level
const BED = -6.5;                                                        // pile feet, under the lake bed
const BAYS = 13, BAY = (SPAN[0] - TOE) / BAYS;
const ramp = (u) => TOP * Math.min(1, Math.max(0, (u - TOE) / (CREST - TOE))) + 0.03 * Math.max(0, 1 - (u - TOE) / 6);
const pierTop = (u) => PIER.top * Math.min(1, Math.max(0, (u - PIER.u0) / (PIER.slope - PIER.u0)));

/** A flight falling south from v0 in three runs with two landings. */
function flight(id, u0, u1, v0, foot) {
  const runs = 3, risers = 12, going = 0.27, rest = 1.5, rise = (TOP - foot) / (runs * risers);
  const steps = [], lines = []; let v = v0, y = TOP;
  for (let r = 0; r < runs; r++) {
    const from = [v, y];
    for (let i = 1; i < risers; i++) { y -= rise; steps.push({ v1: v, v0: v - going, y }); v -= going; }
    y -= rise;
    lines.push({ from, to: [v, y] });
    if (r < runs - 1) { steps.push({ v1: v, v0: v - rest, y, landing: true }); v -= rest; }
  }
  return { id, u0, u1, v0, v1: v, foot, rise, going, steps, lines };
}
export const FLIGHTS = [
  flight('stair_west', 124.4, 127.4, -HALF, WALKWAY.top),
  flight('stair_platform', 142.5, 145.5, -HALF, WALKWAY.top),
  flight('stair_east', 185.2, 188.2, LAND.v0, HEAD.top),
  flight('stair_pier', 191.4, 194.4, LAND.v0, HEAD.top),
];
const box4 = (u0, u1, v0, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];

/* ---- kiosks, sheds and booths --------------------------------------------------------------- */
// side, centre, ground, painted white or dark
const KIOSKS = [
  { u: 25.6, v: -6.2, size: 2.8, y: 0 }, { u: 109.5, v: -14.2, size: 3, y: 0 }, { u: 118, v: -10.4, size: 2.6, y: 0 },
  { u: 127, v: -32, size: 2.8, y: 0, dark: true },
  { u: 200.6, v: -3.2, size: 2.4, y: 0 }, { u: 200.6, v: -9.5, size: 2.4, y: 0 }, { u: 200.6, v: -15.8, size: 2.4, y: 0 },
];
const DEPOT = { front: 131, u0: 132.7, u1: 136, v0: -66, v1: -22.6, eaves: 2.45, top: 3.6, posts: 26 };
const BOATSHED = { u0: 318, u1: 327.5, v0: -18, v1: -1, floor: 1.9, roof: 5.7 };   // broadside to the shore
const BOATCORE = { u0: 320.4, u1: 326.9, v0: -15.4, v1: -3.6 };                  // its closed rooms on the pier

/* ---- what the walker needs -------------------------------------------------------------------- */
const walk = { noFall: true, allowUnder: true };
export const DECKS = [
  { id: 'ramp', ring: box4(TOE, SPAN[0], -HALF, NORTH), top: TOP, kind: 'bridge', ...walk, figuresBelow: true, heightAt: (u) => ramp(u) },
  { id: 'span', ring: box4(SPAN[0], SPAN[1], TRUSS_V[0], TRUSS_V[1]), top: TOP, kind: 'bridge', ...walk, figuresBelow: true },
  { id: 'footway', ring: box4(SPAN[0], SPAN[1], -HALF, TRUSS_V[0]), top: TOP, kind: 'bridge', ...walk, figuresBelow: true },
  { id: 'landing', ring: box4(LAND.u0, LAND.u1, LAND.v0, LAND.v1), top: TOP, kind: 'bridge', ...walk, figuresBelow: true },
  ...FLIGHTS.map((f) => ({
    id: f.id, ring: box4(f.u0, f.u1, f.v1, f.v0), top: TOP, kind: 'step', ...walk,
    heightAt: (u, v) => (f.steps.find((s) => v >= s.v0) ?? f.steps[f.steps.length - 1]).y,
  })),
  { id: 'approach', ring: box4(APPROACH.u0, APPROACH.u1, APPROACH.v0, APPROACH.v1), top: APPROACH.top, kind: 'step' },
  { id: 'walkway', ring: box4(WALKWAY.u0, WALKWAY.u1, WALKWAY.v0, WALKWAY.v1), top: WALKWAY.top, kind: 'step' },
  { id: 'platform', ring: box4(PLATFORM.u0, PLATFORM.u1, PLATFORM.v0, PLATFORM.v1), top: PLATFORM.top, kind: 'step' },
  { id: 'pier_head', ring: box4(HEAD.u0, HEAD.u1, HEAD.v0, HEAD.v1), top: HEAD.top, kind: 'wharf', noFall: true },
  { id: 'pier_slope', ring: box4(PIER.u0, PIER.slope, PIER.v0, PIER.v1), top: 0, kind: 'wharf', noFall: true, heightAt: (u) => pierTop(u) },
  { id: 'pier', ring: box4(PIER.slope, PIER.u1, PIER.v0, PIER.v1), top: PIER.top, kind: 'wharf', noFall: true },
];
const along = (u0, u1, v, top, deck) => ({ ring: box4(u0, u1, v - 0.08, v + 0.08), top, deck });
const across = (u, v0, v1, top, deck) => ({ ring: box4(u - 0.08, u + 0.08, v0, v1), top, deck });
const g = FLIGHTS;
export const RAILS = [
  along(TOE + 0.3, g[0].u0, -HALF + LEDGE, TOP + 1.1, 'ramp'), across(g[0].u0 - 0.06, -HALF, -HALF + LEDGE, TOP + 1.1, 'ramp'),
  along(g[0].u1, SPAN[0], -HALF + 0.1, TOP + 1.1, 'ramp'),
  along(TOE + 0.3, SPAN[0], NORTH - LEDGE, TOP + 1.1, 'ramp'), across(SPAN[0] - 0.1, TRUSS_V[1], NORTH, TOP + 1.1, 'ramp'),
  along(SPAN[0], g[1].u0, -HALF + 0.1, TOP + 1.1, 'footway'), along(g[1].u1, SPAN[1], -HALF + 0.1, TOP + 1.1, 'footway'),
  along(SPAN[0], SPAN[1], TRUSS_V[0], TOP + 1.1, 'span'), along(SPAN[0], SPAN[1], TRUSS_V[1], TOP + 1.1, 'span'),
  along(LAND.u0, LAND.u1, LAND.v1 - 0.08, TOP + 1.1, 'landing'), across(LAND.u1 - 0.08, LAND.v0, LAND.v1, TOP + 1.1, 'landing'),
  along(LAND.u0, g[2].u0, LAND.v0 + 0.08, TOP + 1.1, 'landing'), along(g[2].u1, g[3].u0, LAND.v0 + 0.08, TOP + 1.1, 'landing'),
  along(g[3].u1, LAND.u1, LAND.v0 + 0.08, TOP + 1.1, 'landing'),
  ...FLIGHTS.flatMap((f) => [f.u0 + 0.06, f.u1 - 0.06].map((u) => across(u, f.v1, f.v0, TOP + 1.1, f.id))),
  along(HEAD.u0 + 3, HEAD.u1, HEAD.v1 - 0.1, 1.1), along(HEAD.u0 + 3, HEAD.u1, HEAD.v0 + 0.1, 1.1),
  across(HEAD.u1 - 0.1, HEAD.v0, PIER.v0, 1.1), across(HEAD.u1 - 0.1, PIER.v1, HEAD.v1, 1.1),
  along(PIER.u0, PIER.slope, PIER.v0 + 0.1, 1.1), along(PIER.u0, PIER.slope, PIER.v1 - 0.1, 1.1),
];
const POSTS = [-6.7, -3.62, -0.54, 2.54, 5.62, 8.7];
const bents = Array.from({ length: BAYS }, (_, i) => TOE + (i + 1) * BAY);
/** The boat house's uprights, just inside its edge: every one in the gallery, every other one on the pier. */
function boatPosts() {
  const { u0, u1, v0, v1 } = BOATSHED, ring = box4(u0 + 0.14, u1 - 0.14, v0 + 0.14, v1 - 0.14), out = [];
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % 4], n = i % 2 ? 20 : 10;       // twenty bays along the front, ten across the ends
    for (let k = 0; k < n; k++) out.push({ at: [p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n], ground: k % 2 === 0 });
  });
  return out;
}
const depotPost = (i) => DEPOT.v0 + 0.1 + (DEPOT.v1 - DEPOT.v0 - 0.2) * i / DEPOT.posts;
export const PARTS = [
  ...KIOSKS.map((k) => ({ ring: box4(k.u - k.size / 2, k.u + k.size / 2, k.v - k.size / 2, k.v + k.size / 2), top: k.y + 3.1 })),
  { ring: box4(DEPOT.u0, DEPOT.u1, DEPOT.v0, DEPOT.v1), top: 3.7 },
  ...Array.from({ length: DEPOT.posts + 1 }, (_, i) => depotPost(i)).map((v) => ({ ring: box4(DEPOT.front - 0.1, DEPOT.front + 0.1, v - 0.1, v + 0.1), top: 2.4 })),
  { ring: box4(BOATCORE.u0, BOATCORE.u1, BOATCORE.v0, BOATCORE.v1), top: BOATSHED.roof },
  ...boatPosts().filter((p) => p.ground).map(({ at: [u, v] }) => ({ ring: box4(u - 0.1, u + 0.1, v - 0.1, v + 0.1), top: BOATSHED.floor })),
  // the braced outer bays of each bent, and its middle post: passed over on the deck, met below it
  ...bents.flatMap((u) => [[-6.85, -3.47], [-0.69, -0.39], [2.39, 2.69], [5.47, 8.85]].map(([a, b]) => ({ ring: box4(u - 0.16, u + 0.16, a, b), top: Math.max(0.05, ramp(u) - 0.75), clearAbove: true }))),
  { ring: box4(184.1, 184.7, -7, 2.3), top: TOP - 0.9, clearAbove: true }, { ring: box4(195.3, 195.9, -7, 2.3), top: TOP - 0.9, clearAbove: true },
];

/* ---- timber -------------------------------------------------------------------------------------- */
/** A plank or beam from p to q ([u, v, y] of its top's middle), w wide in plan and d deep. */
function beam(kit, p, q, w, d, m, { ends = true, under = true } = {}) {
  const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, s = [(q[1] - p[1]) / l * w / 2, -(q[0] - p[0]) / l * w / 2];
  const at = (o, k, drop) => [o[0] + k * s[0], o[1] + k * s[1], o[2] - drop];
  const [pr, pl, qr, ql] = [at(p, 1, 0), at(p, -1, 0), at(q, 1, 0), at(q, -1, 0)], [Pr, Pl, Qr, Ql] = [at(p, 1, d), at(p, -1, d), at(q, 1, d), at(q, -1, d)];
  kit.quad(pr, qr, ql, pl, m);
  kit.quad(Pr, Qr, qr, pr, m); kit.quad(Ql, Pl, pl, ql, m);
  if (under) kit.quad(Pl, Ql, Qr, Pr, m);
  if (ends) { kit.quad(Pl, Pr, pr, pl, m); kit.quad(Qr, Ql, ql, qr, m); }
}
const post = (kit, u, v, y0, y1, size, m, top = true) => kit.box(u, v, size, size, y0, y1, m, { top: top ? m : null });

/** Planks laid across a walk that runs east, following `level`; each board a shade of its own. */
function planks(kit, u0, u1, v0, v1, level, thick, wide = 0.62) {
  const n = Math.max(1, Math.round((u1 - u0) / (kit.light ? 3.4 : wide)));
  for (let i = 0; i < n; i++) {
    const a = u0 + (u1 - u0) * i / n, b = u0 + (u1 - u0) * (i + 1) / n, m = plank[(i * 7 + (i >> 2)) % 4];
    kit.quad([a, v0, level(a)], [b, v0, level(b)], [b, v1, level(b)], [a, v1, level(a)], m);
  }
  const cuts = kit.light ? 6 : 14;
  for (let i = 0; i < cuts; i++) {
    const a = u0 + (u1 - u0) * i / cuts, b = u0 + (u1 - u0) * (i + 1) / cuts, A = level(a) - thick, B = level(b) - thick;
    kit.quad([a, v1, A], [b, v1, B], [b, v0, B], [a, v0, A], C.under);
    kit.quad([a, v0, A], [b, v0, B], [b, v0, level(b)], [a, v0, level(a)], C.edge);
    kit.quad([b, v1, B], [a, v1, A], [a, v1, level(a)], [b, v1, level(b)], C.edge);
  }
  kit.quad([u0, v1, level(u0) - thick], [u0, v0, level(u0) - thick], [u0, v0, level(u0)], [u0, v1, level(u0)], C.edge);
  kit.quad([u1, v0, level(u1) - thick], [u1, v1, level(u1) - thick], [u1, v1, level(u1)], [u1, v0, level(u1)], C.edge);
}

/** Post-and-rail: a flat cap rail, a middle rail and a toe board on posts. */
function railing(kit, p, q, { step = 3.54, high = 1.1, first = true, last = true, m = C.rail } = {}) {
  const l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(l / step)), up = (o, y) => [o[0], o[1], o[2] + y];
  for (let i = first ? 0 : 1; i <= n - (last ? 0 : 1); i++) {
    const o = [0, 1, 2].map((k) => p[k] + (q[k] - p[k]) * i / n);
    post(kit, o[0], o[1], o[2] - 0.02, o[2] + high - 0.06, 0.1, m, false);
  }
  beam(kit, up(p, high), up(q, high), 0.15, 0.065, m);
  beam(kit, up(p, high * 0.55), up(q, high * 0.55), 0.045, 0.09, m);
  kit.fine(() => beam(kit, up(p, 0.15), up(q, 0.15), 0.04, 0.15, m, { ends: false }));
}

/** One braced bent: cap, five posts on sills, crossed braces in the outer bays. */
function bent(kit, u, top, posts, foot = -0.12, size = 0.27) {
  const a = posts[0], b = posts[posts.length - 1];
  beam(kit, [u, a - 0.3, top], [u, b + 0.3, top], 0.3, 0.32, C.beam);
  for (const v of posts) {
    post(kit, u, v, foot, top - 0.3, size, C.post, false);
    kit.fine(() => { if (foot > -1) kit.box(u, v, 0.8, 0.5, -0.12, 0.13, C.pile); });
  }
  if (top - foot < 1.7) return;
  for (const [p, q] of [[posts[0], posts[1]], [posts[posts.length - 1], posts[posts.length - 2]]]) {
    const lo = Math.max(foot, 0) + 0.3, hi = top - 0.45;
    beam(kit, [u - 0.17, p, lo + 0.2], [u - 0.17, q, hi], 0.06, 0.2, C.beam);
    beam(kit, [u + 0.17, q, lo + 0.2], [u + 0.17, p, hi], 0.06, 0.2, C.beam);
  }
}

const FLAGS = [
  (f) => { f.h(kit7(f)); f.canton(K.blue); },
  (f) => f.v([K.blue, K.white, K.red]), (f) => f.h([K.black, K.white, K.red]), (f) => f.v([K.black, K.yellow, K.red]),
  (f) => f.v([K.green, K.white, K.red]), (f) => f.h([K.red, K.white, K.blue]), (f) => f.h([K.red, K.white, K.red]),
  (f) => f.cross(K.blue, K.yellow), (f) => f.cross(K.red, K.white),
];
const kit7 = (f) => Array.from({ length: f.light ? 3 : 7 }, (_, i) => (i % 2 ? K.white : K.red));
/** A pole with its flag streaming south-east, drooping as cloth does. */
function flagpole(kit, u, v, y, high, kind) {
  kit.lathe(u, v, [[0.055, y - 0.3], [0.05, y + high * 0.5], [0.03, y + high]], C.pole, kit.light ? 4 : 6);
  kit.lathe(u, v, [[0, y + high - 0.01], [0.065, y + high + 0.06], [0, y + high + 0.13]], C.gilt, kit.light ? 4 : 6);
  if (kind === null) return;
  const fly = 1.75, hoist = 1.1, dir = [0.93, -0.36];
  // a, b run 0..1 along the fly and down the hoist
  const at = (a, b) => { const wave = 0.09 * Math.sin(a * 6.2 + u) * a; return [u + dir[0] * fly * a * 0.93 + dir[1] * wave, v + dir[1] * fly * a * 0.93 - dir[0] * wave, y + high - 0.12 - hoist * b - 0.42 * a * a]; };
  const patch = (a0, a1, b0, b1, m, off = 0) => {
    const n = Math.max(1, Math.round((a1 - a0) * (kit.light ? 2 : 6)));
    for (let i = 0; i < n; i++) {
      const p = a0 + (a1 - a0) * i / n, q = a0 + (a1 - a0) * (i + 1) / n, o = (c) => [c[0] + off * dir[1], c[1] - off * dir[0], c[2]];
      kit.quad(o(at(p, b1)), o(at(q, b1)), o(at(q, b0)), o(at(p, b0)), m);
    }
  };
  FLAGS[kind]({
    light: kit.light,
    h: (ms) => ms.forEach((m, i) => patch(0, 1, i / ms.length, (i + 1) / ms.length, m)),
    v: (ms) => ms.forEach((m, i) => patch(i / ms.length, (i + 1) / ms.length, 0, 1, m)),
    canton: (m) => { patch(0, 0.42, 0, 0.54, m, 0.012); patch(0, 0.42, 0, 0.54, m, -0.012); },
    cross: (field, m) => { for (const [a0, a1] of [[0, 0.3], [0.44, 1]]) for (const [b0, b1] of [[0, 0.4], [0.6, 1]]) patch(a0, a1, b0, b1, field); patch(0.3, 0.44, 0, 1, m); patch(0, 0.3, 0.4, 0.6, m); patch(0.44, 1, 0.4, 0.6, m); },
  });
}
// which flag flies on the nth pole; some poles are bare, as the picture has them
const flagOf = (n) => (n % 5 === 3 ? null : [0, 1, 2, 7, 4, 0, 5, 3, 6, 8][n % 10]);

/** The ramp's own sides: a stout post at every bent with a slim one between, a cap rail, and the
 *  lower rail just clear of the planks. The flag poles stand on the stout posts. */
function rampRail(kit, v, end) {
  const stops = [[TOE + 0.3, false], [TOE + BAY / 2, false]];
  bents.forEach((u, i) => { stops.push([u, true]); if (i < BAYS - 1) stops.push([u + BAY / 2, false]); });
  const line = stops.filter(([u]) => u < end - 0.3).concat([[end, true]]);
  if (line.length > 1 && line[line.length - 2][0] > end - 1.2) line.splice(line.length - 2, 1);
  for (const [u, stout] of line) post(kit, u, v, ramp(u) - 0.02, ramp(u) + (stout ? 1.2 : 1.05), stout ? 0.24 : 0.09, C.rail, stout);
  // the rails break where the slope does
  const turns = [line[0][0], ...line.slice(1, -1).map(([u]) => u), CREST, end].filter((u) => u <= end).sort((a, b) => a - b);
  for (let i = 1; i < turns.length; i++) {
    const [a, b] = [turns[i - 1], turns[i]]; if (b - a < 0.02) continue;
    beam(kit, [a, v, ramp(a) + 1.1], [b, v, ramp(b) + 1.1], 0.13, 0.09, C.rail);
    beam(kit, [a, v, ramp(a) + 0.24], [b, v, ramp(b) + 0.24], 0.06, 0.1, C.rail);
  }
  bents.forEach((u, i) => { const at = Math.min(u, end); if (at < end + 0.01 && (u <= end || i === BAYS - 1)) flagpole(kit, at, v, ramp(at) + 1.1, 4.7, flagOf(i * 2 + (v > 0 ? 1 : 0))); });
}

/* ---- the ramp ------------------------------------------------------------------------------------- */
function drawRamp(kit) {
  const edgeY = (u, drop) => ramp(u) - drop;
  for (const [a, b] of [[TOE, CREST], [CREST, SPAN[0]]]) planks(kit, a, b, -HALF, NORTH, ramp, 0.09);
  // stringers: the outer pair show as the deck's dark edge
  const inner = kit.light ? [] : [-5.2, -3.62, -2.1, -0.54, 1, 2.54, 4.1, 5.62, 7.2];
  for (const v of [-HALF + 0.12, NORTH - 0.12, ...inner]) {
    const from = TOE + 1.9;     // where the ramp is high enough to have one
    beam(kit, [from, v, edgeY(from, 0.085)], [CREST, v, edgeY(CREST, 0.085)], 0.16, 0.34, C.beam);
    beam(kit, [CREST, v, TOP - 0.085], [SPAN[0], v, TOP - 0.085], 0.16, 0.34, C.beam);
  }
  bents.forEach((u, i) => {
    const last = i === BAYS - 1;
    bent(kit, last ? u - 0.35 : u, edgeY(u, 0.42), POSTS);
    // a long brace between the outside posts of every other bay, seen on the park side
    if (i % 2 === 1 && ramp(u) > 1.8 && !last) for (const v of [POSTS[0] - 0.17, POSTS[POSTS.length - 1] + 0.17]) beam(kit, [u, v, ramp(u) - 0.8], [u + BAY, v, 0.5], 0.06, 0.2, C.beam);
  });
  rampRail(kit, -HALF + LEDGE, g[0].u0 - 0.06); rampRail(kit, NORTH - LEDGE, SPAN[0] - 0.1);
  railing(kit, [g[0].u0 - 0.06, -HALF + LEDGE, TOP], [g[0].u0 - 0.06, -HALF + 0.05, TOP], { step: 3, last: false });
  railing(kit, [g[0].u1 + 0.06, -HALF + 0.1, TOP], [SPAN[0], -HALF + 0.1, TOP], { step: 3 });
  railing(kit, [SPAN[0] - 0.1, NORTH - LEDGE, TOP], [SPAN[0] - 0.1, TRUSS_V[1] + 0.35, TOP], { first: false });
}

/* ---- the span -------------------------------------------------------------------------------------- */
const PANELS = 8, PANEL = (SPAN[1] - SPAN[0]) / PANELS, CHORD = [0, 6, 7.95, 9.1, 9.1, 9.1, 7.95, 6, 0];
function drawSpan(kit) {
  const at = (i, v, y) => [SPAN[0] + i * PANEL, v, y], foot = TOP - 0.42;
  const box = (p, q, r, m = C.iron) => kit.bar(p, q, r * Math.SQRT2, m);
  const laced = (p, q, gap, dir, r = 0.05, m = C.ironLight) => {       // two bars and the lacing between
    if (kit.light) return box(p, q, gap * 0.55, m);
    const off = (o, s) => o.map((c, k) => c + dir[k] * gap * s);
    box(off(p, -1), off(q, -1), r, m); box(off(p, 1), off(q, 1), r, m);
    const n = Math.max(3, Math.round(Math.hypot(...p.map((c, k) => q[k] - c)) / 0.55));
    for (let i = 0; i < n; i++) { const o = (t) => p.map((c, k) => c + (q[k] - c) * t); kit.bar(off(o(i / n), i % 2 ? 1 : -1), off(o((i + 1) / n), i % 2 ? -1 : 1), 0.026, m, 3); }
  };
  const cy = (i) => TOP + CHORD[i];
  for (const v of TRUSS_V) {
    box(at(0, v, foot), at(PANELS, v, foot), 0.13);
    for (let i = 0; i < PANELS; i++) {
      const p = at(i, v, i === 0 ? foot : cy(i)), q = at(i + 1, v, i === PANELS - 1 ? foot : cy(i + 1));
      box(p, q, 0.2);
      if (i > 0 && i < PANELS - 1) {        // tension rods falling toward the middle, crossed in the two middle panels
        const down = i < PANELS / 2, rod = (a, b) => { for (const s of kit.light ? [0] : [-0.09, 0.09]) kit.bar([a[0], a[1] + s, a[2]], [b[0], b[1] + s, b[2]], kit.light ? 0.07 : 0.042, C.rod); };
        rod(down ? at(i, v, cy(i)) : at(i + 1, v, cy(i + 1)), down ? at(i + 1, v, foot) : at(i, v, foot));
        if (i === 3 || i === 4) rod(down ? at(i + 1, v, cy(i + 1)) : at(i, v, cy(i)), down ? at(i, v, foot) : at(i + 1, v, foot));
      }
    }
    for (let i = 1; i < PANELS; i++) laced(at(i, v, foot), at(i, v, cy(i)), 0.17, [1, 0, 0]);
  }
  // across the top: struts, crossed laterals and the lattice that hangs between them
  const [a, b] = TRUSS_V;
  for (let i = 1; i < PANELS; i++) {
    const end = i === 1 || i === PANELS - 1, y = cy(i);
    box(at(i, a, y), at(i, b, y), 0.13);
    const low = end ? y - 0.95 : TOP + 5.35;
    box(at(i, a, low), at(i, b, low), 0.1);
    if (i === 1) {        // the near portal: a deep band, nearly solid, its flanges dark against it
      kit.box(SPAN[0] + PANEL, (a + b) / 2, 0.06, b - a - 0.3, low, y, C.web, { bottom: C.web });
      kit.fine(() => { for (let k = 0; k < 12; k++) for (const o of [-0.045, 0.045]) { const p = a + 0.2 + (b - a - 0.4) * k / 12, q = a + 0.2 + (b - a - 0.4) * (k + 1) / 12, up = k % 2; const f = (v, h) => [SPAN[0] + PANEL + o, v, h]; kit.bar(f(p, up ? y - 0.12 : low + 0.12), f(q, up ? low + 0.12 : y - 0.12), 0.035, C.ironLight, 3); } });
    }
    const n = i === 1 ? 0 : end ? 8 : 3;
    for (let k = 0; k < n; k++) {
      if (kit.light && k % 2) continue;
      const p = a + (b - a) * k / n, q = a + (b - a) * (k + 1) / n;
      kit.bar(at(i, p, low), at(i, q, y), 0.05, C.ironLight, 3); kit.bar(at(i, p, y), at(i, q, low), 0.05, C.ironLight, 3);
    }
    // knee braces, curved at the portals
    for (const [v, s] of [[a, 1], [b, -1]]) {
      const reach = end ? 1.35 : 0.8, steps = end && !kit.light ? 5 : 1;
      for (let k = 0; k < steps; k++) { const o = (t) => at(i, v + s * (0.15 + reach * (1 - Math.cos(t * Math.PI / 2))), low - reach * (1 - Math.sin(t * Math.PI / 2))); kit.bar(o(k / steps), o((k + 1) / steps), 0.075, C.iron); }
    }
    if (i < PANELS - 1) { kit.bar(at(i, a, cy(i)), at(i + 1, b, cy(i + 1)), 0.055, C.rod, 3); kit.bar(at(i, b, cy(i)), at(i + 1, a, cy(i + 1)), 0.055, C.rod, 3); }
  }
  // the floor, and what carries it
  const in0 = a + 0.24, in1 = b - 0.24;
  planks(kit, SPAN[0], SPAN[1], in0, in1, () => TOP, 0.09);
  for (let i = 0; i <= PANELS; i++) { const u = SPAN[0] + Math.min(PANELS * PANEL - 0.2, Math.max(0.2, i * PANEL)); kit.box(u, (b + 0.25 - HALF) / 2, 0.24, b + 0.25 + HALF, TOP - 0.82, TOP - 0.34, C.iron, { bottom: C.iron }); }
  for (const v of kit.light ? [in0 + 0.1, in1 - 0.1] : [in0 + 0.1, -3.1, -1.5, 0.1, in1 - 0.1]) beam(kit, [SPAN[0], v, TOP - 0.085], [SPAN[1], v, TOP - 0.085], 0.14, 0.27, C.beam);
  const gate = g[1];
  railing(kit, [SPAN[0] + 0.1, in1 - 0.06, TOP], [SPAN[1] - 0.1, in1 - 0.06, TOP], { step: 2.33 });
  railing(kit, [SPAN[0] + 0.1, in0 + 0.06, TOP], [SPAN[1] - 0.1, in0 + 0.06, TOP], { step: 2.33 });
  // the footway outside the south truss, from which the stairs to the platform fall
  planks(kit, SPAN[0], SPAN[1], -HALF, a - 0.24, () => TOP, 0.09);
  for (const v of [-HALF + 0.12, a - 0.36]) beam(kit, [SPAN[0], v, TOP - 0.085], [SPAN[1], v, TOP - 0.085], 0.14, 0.27, C.beam);
  railing(kit, [SPAN[0], -HALF + 0.1, TOP], [gate.u0 - 0.06, -HALF + 0.1, TOP], { step: 2.33, first: false });
  railing(kit, [gate.u1 + 0.06, -HALF + 0.1, TOP], [SPAN[1], -HALF + 0.1, TOP], { step: 2.33 });
  // bearings: a timber pier under each end; the west one is the ramp's last bent, doubled
  for (const u of [SPAN[0] + 0.25, SPAN[1] - 0.25]) {
    const low = u > 160 ? BED : -0.12;
    beam(kit, [u, -HALF, TOP - 0.8], [u, b + 0.45, TOP - 0.8], 0.5, 0.35, C.beam);
    for (const v of [-6.7, a, -2.6, -0.3, b]) post(kit, u, v, low, TOP - 1.13, 0.34, C.post, false);
    for (const [p, q] of [[a, -2.6], [b, -0.3]]) { beam(kit, [u - 0.2, p, 0.4], [u - 0.2, q, TOP - 1.3], 0.06, 0.2, C.beam); beam(kit, [u + 0.2, q, 0.4], [u + 0.2, p, TOP - 1.3], 0.06, 0.2, C.beam); }
  }
}

/* ---- landing and stairs ------------------------------------------------------------------------------ */
function drawLanding(kit) {
  planks(kit, LAND.u0, LAND.u1, LAND.v0, LAND.v1, () => TOP, 0.09);
  for (const v of [LAND.v0 + 0.12, -4.6, -2.3, 0, LAND.v1 - 0.12]) beam(kit, [LAND.u0, v, TOP - 0.085], [LAND.u1, v, TOP - 0.085], 0.16, 0.34, C.beam);
  for (const u of [189.8, 195.6]) bent(kit, u, TOP - 0.42, [-6.7, -3.8, -0.9, 2], BED);
  const y = TOP, s = LAND.v0 + 0.1, n = LAND.v1 - 0.1;
  railing(kit, [LAND.u0 + 0.1, n, y], [LAND.u1 - 0.1, n, y], { step: 3 });
  railing(kit, [LAND.u1 - 0.1, n, y], [LAND.u1 - 0.1, s, y], { step: 2.4, first: false });
  railing(kit, [LAND.u0 + 0.1, s, y], [g[2].u0 - 0.06, s, y]);
  railing(kit, [g[2].u1 + 0.06, s, y], [g[3].u0 - 0.06, s, y]);
  railing(kit, [g[3].u1 + 0.06, s, y], [LAND.u1 - 0.1, s, y], { last: false });
  for (const u of [LAND.u0 + 3, LAND.u1 - 0.3]) flagpole(kit, u, LAND.v1 + 0.06, TOP, 5.6, u > 190 ? 0 : 1);
}
function drawFlight(kit, f) {
  const um = (f.u0 + f.u1) / 2, w = f.u1 - f.u0 - 0.16, low = f.u0 > 160 ? BED : -0.12;
  for (const s of f.steps) {
    const v = (s.v0 + s.v1) / 2, d = s.v1 - s.v0;
    kit.box(um, v, w, d + (s.landing ? 0 : 0.03), s.y - 0.055, s.y, C.tread, { bottom: C.under });
    kit.fine(() => { kit.quad([um - w / 2, s.v1 - 0.01, s.y], [um + w / 2, s.v1 - 0.01, s.y], [um + w / 2, s.v1 - 0.01, s.y + f.rise - 0.05], [um - w / 2, s.v1 - 0.01, s.y + f.rise - 0.05], C.beam); });
  }
  const end = f.lines[2].to;
  kit.quad([um - w / 2, end[0] + 0.005, f.foot], [um + w / 2, end[0] + 0.005, f.foot], [um + w / 2, end[0] + 0.005, f.foot + f.rise - 0.05], [um - w / 2, end[0] + 0.005, f.foot + f.rise - 0.05], C.beam);
  for (const u of [f.u0 + 0.05, f.u1 - 0.05]) {
    f.lines.forEach(({ from, to }, i) => {
      // closed strings just proud of the treads, then the pale hand rails the picture picks out
      const lift = 0.13, p = [u, from[0], from[1] + (i ? lift : 0)], q = [u, to[0], to[1] + lift];
      beam(kit, p, q, 0.08, 0.42, C.edge);
      railing(kit, [u, from[0], from[1]], [u, to[0], to[1]], { step: 1.6, high: 1.0, m: C.stairRail });
      if (i < 2) { const e = [u, to[0] - 1.5, to[1]]; beam(kit, [u, to[0], to[1] + lift], [u, e[1], e[2] + lift], 0.08, 0.42, C.edge); railing(kit, [u, to[0], to[1]], e, { step: 1.5, high: 1.0, m: C.stairRail, first: false, last: false }); }
    });
  }
  // trestles under the two landings
  for (const s of f.steps.filter((x) => x.landing)) for (const v of [s.v1 - 0.15, s.v0 + 0.15]) {
    beam(kit, [f.u0 + 0.02, v, s.y - 0.05], [f.u1 - 0.02, v, s.y - 0.05], 0.16, 0.2, C.beam);
    for (const u of [f.u0 + 0.18, f.u1 - 0.18]) post(kit, u, v, low, s.y - 0.24, 0.17, C.post, false);
    beam(kit, [f.u0 + 0.2, v + 0.1, 0.4], [f.u1 - 0.2, v + 0.1, s.y - 0.3], 0.05, 0.15, C.beam);
  }
}

/* ---- kiosks, shed, boardwalk --------------------------------------------------------------------------- */
function kiosk(kit, { u, v, size, y, dark }) {
  const h = size / 2, trim = dark ? C.shedTrim : C.white, panel = dark ? C.shed : C.panel, ring = (r) => box4(u - r, u + r, v - r, v + r);
  kit.prism(ring(h), y - 0.15, y + 0.34, trim, { top: trim });
  kit.prism(ring(h - 0.06), y + 0.34, y + 0.98, panel, { top: null });
  kit.prism(ring(h + 0.03), y + 0.98, y + 1.06, trim, { bottom: trim });
  kit.prism(ring(h - 0.16), y + 1.06, y + 2.16, kit.M.glass, { top: null });
  kit.prism(ring(h), y + 2.16, y + 2.36, trim, { bottom: trim, top: null });
  for (const [deg, n] of [[0, 2], [90, 3], [180, 2], [270, 3]]) kit.at(u, v, deg, () => {
    for (let i = 0; i <= n; i++) { const s = -h + 0.05 + (size - 0.1) * i / n; if (i < n || kit.light === false) kit.box(s, -h + 0.05, 0.1, 0.1, y + 0.34, y + 2.16, trim, { top: null }); }
    kit.fine(() => {
      for (let i = 0; i < n; i++) {
        const s0 = -h + 0.1 + (size - 0.1) * i / n;
        if (!dark && i === 0) kit.quad([s0 + 0.15, -h + 0.14, y + 1.45], [s0 + 0.45, -h + 0.14, y + 1.45], [s0 + 0.45, -h + 0.14, y + 1.85], [s0 + 0.15, -h + 0.14, y + 1.85], C.paper);
      }
    });
  });
  const eave = h + 0.55;
  kit.prism(ring(eave), y + 2.34, y + 2.44, trim, { bottom: trim, top: null });
  kit.slope(ring(eave), y + 2.44, y + 3.02, eave - 0.38, dark ? C.tar : C.roof, { top: trim });
  kit.prism(ring(0.3), y + 3.02, y + 3.2, dark ? C.shed : C.panel, { top: null });
  kit.pyramid(ring(0.5), y + 3.2, y + 3.42, dark ? C.tar : C.cap); kit.flat(ring(0.5), y + 3.2, trim, { down: true });
}
function drawStation(kit) {
  // boards at the foot of the west stairs, edged pale
  const a = APPROACH; planks(kit, a.u0, a.u1, a.v0, a.v1, () => a.top, 0.3, 0.5);
  const w = WALKWAY; planks(kit, w.u0, w.u1, w.v0, w.v1, () => w.top, 0.3, 0.5);
  const t = PLATFORM; planks(kit, t.u0, t.u1, t.v0, t.v1, () => t.top, 0.3, 0.5);
  // the long low shed beside the tracks. To the park it is an open front: posts under a low
  // pale-edged eave, and a dark wall of openings behind them; to the platform it has doors.
  const d = DEPOT, W = kit.wall(box4(d.u0, d.u1, d.v0, d.v1), { closed: true }), long = d.v1 - d.v0, wide = d.u1 - d.u0;
  const doors = [], gaps = [], n = 9, bay = long / d.posts;
  for (let i = 0; i < n; i++) doors.push(wide + long * (i + 0.5) / n);
  for (let i = 0; i < d.posts; i++) if (i % 4 !== 3) gaps.push(2 * wide + long + bay * (i + 0.5));
  const hole = (s, w, y0, y1) => [[s - w, y0], [s + w, y0], [s + w, y1], [s - w, y1]];
  W.face([[0, -0.15], [W.length, -0.15], [W.length, d.top - 0.2], [0, d.top - 0.2]], 0, C.shed, [...doors.map((s) => hole(s, 0.85, 0.02, 2.5)), ...gaps.map((s) => hole(s, 0.66, 0.02, 2.3))]);
  doors.forEach((s) => {
    W.box(s - 0.85, s + 0.85, 0.02, 2.5, -0.22, -0.16, C.door);
    for (const e of [s - 0.92, s + 0.92]) W.box(e - 0.07, e + 0.07, -0.1, 2.64, -0.14, 0.05, C.shedTrim);
    W.box(s - 0.99, s + 0.99, 2.5, 2.66, -0.14, 0.07, C.shedTrim);
    kit.fine(() => { W.box(s - 0.02, s + 0.02, 0.1, 2.45, -0.16, -0.14, C.dark); for (const x of [-0.43, 0.43]) W.box(s + x - 0.27, s + x + 0.27, 1.2, 2.25, -0.16, -0.145, C.dark); });
  });
  // bays standing open to a dim room, and one in three shut with a pair of doors
  gaps.forEach((s, i) => {
    W.box(s - 0.66, s + 0.66, 0.02, 2.3, -0.4, -0.32, i % 3 ? C.gloom : C.door);
    for (const e of [s - 0.63, s + 0.63]) W.box(e - 0.05, e + 0.05, 0.02, 2.3, -0.32, 0.03, C.shedTrim);
    if (i % 3 === 0) W.box(s - 0.02, s + 0.02, 0.1, 2.25, -0.32, -0.3, C.dark); else W.box(s - 0.66, s + 0.66, 1.78, 1.85, -0.25, -0.18, C.shedTrim);
  });
  for (let i = 0; i <= d.posts; i++) { const v = depotPost(i); post(kit, d.front, v, -0.12, d.eaves + 0.04, 0.16, C.shedTrim, false); kit.fine(() => { if (i < d.posts) beam(kit, [d.front, v, d.eaves - 0.5], [d.front, v + 0.45, d.eaves - 0.04], 0.07, 0.1, C.shedTrim); }); }
  beam(kit, [d.front, d.v0, d.eaves + 0.16], [d.front, d.v1, d.eaves + 0.16], 0.18, 0.2, C.shedTrim);
  // the roof: a steep skirt over the posts, then nearly flat to the platform side
  const v0 = d.v0 - 0.5, v1 = d.v1 + 0.5, sec = [[d.front - 0.55, d.eaves], [d.u0 - 0.1, d.top], [d.u1 + 0.9, d.top - 0.28]], t2 = 0.14;
  for (let i = 0; i < 2; i++) {
    const [p, q] = [sec[i], sec[i + 1]];
    kit.quad([p[0], v1, p[1] + t2], [p[0], v0, p[1] + t2], [q[0], v0, q[1] + t2], [q[0], v1, q[1] + t2], C.tar);
    kit.quad([p[0], v0, p[1]], [p[0], v1, p[1]], [q[0], v1, q[1]], [q[0], v0, q[1]], C.under);
    for (const [v, k] of [[v0, 1], [v1, -1]]) { const f = [[p[0], v, p[1]], [q[0], v, q[1]], [q[0], v, q[1] + t2], [p[0], v, p[1] + t2]]; kit.quad(...(k > 0 ? f : f.reverse()), C.shedTrim); }
  }
  kit.box(sec[0][0], (v0 + v1) / 2, 0.05, v1 - v0, d.eaves - 0.05, d.eaves + t2 + 0.03, C.stairRail, { bottom: C.stairRail });
  kit.box(sec[2][0], (v0 + v1) / 2, 0.05, v1 - v0, sec[2][1] - 0.05, sec[2][1] + t2 + 0.02, C.shedTrim, { bottom: C.shedTrim });
  // its closed ends, under the skirt
  for (const v of [d.v0, d.v1]) { const e = [[d.front, v, -0.12], [d.u0, v, -0.12], [d.u0, v, d.top], [d.front, v, d.eaves + 0.2]]; kit.quad(...(v === d.v0 ? e : e.reverse()), C.shed); }
}

/* ---- the pier -------------------------------------------------------------------------------------------- */
function drawPier(kit) {
  const { light } = kit;
  const piles = (u, v0, v1, n, top) => {
    beam(kit, [u, v0 + 0.1, top - 0.1], [u, v1 - 0.1, top - 0.1], 0.3, 0.32, C.pile);
    for (let i = 0; i < n; i++) kit.bar([u, v0 + 0.5 + (v1 - v0 - 1) * i / (n - 1), BED], [u, v0 + 0.5 + (v1 - v0 - 1) * i / (n - 1), top - 0.4], 0.19, C.pile, light ? 4 : 7);
  };
  const H = HEAD, P = PIER;
  planks(kit, H.u0, H.u1, H.v0, H.v1, () => 0, 0.12);
  planks(kit, P.u0, P.slope, P.v0, P.v1, pierTop, 0.12);
  planks(kit, P.slope, P.u1, P.v0, P.v1, () => P.top, 0.12);
  const gap = light ? 8.2 : 4.1;
  for (let u = H.u0 + 0.5; u < H.u1; u += gap) piles(u, H.v0, H.v1, light ? 5 : 8, 0);
  for (let u = P.u0 + 3.5; u < P.u1; u += gap) piles(u, P.v0, P.v1, light ? 3 : 5, Math.min(pierTop(u - 0.2), pierTop(u + 0.2)));
  const yAt = pierTop;
  for (const v of [P.v0 + 0.08, P.v1 - 0.08]) {
    beam(kit, [P.u0, v, yAt(P.u0) - 0.11], [P.slope, v, yAt(P.slope) - 0.11], 0.18, 0.34, C.pile);
    beam(kit, [P.slope, v, P.top - 0.11], [P.u1, v, P.top - 0.11], 0.18, 0.34, C.pile);
    railing(kit, [P.u0, v, 0], [P.slope, v, P.top]);
    beam(kit, [P.slope + 0.2, v, P.top + 0.26], [P.u1, v, P.top + 0.26], 0.24, 0.265, C.beam);       // stringpiece
    // mooring piles standing above the edge where the boats lie
    const out = v < -5 ? -0.36 : 0.36;
    for (let u = P.slope + 6; u < P.u1; u += 12) { kit.lathe(u, v + out, [[0.2, BED], [0.19, P.top + 0.95], [0.12, P.top + 1.08], [0, P.top + 1.1]], C.pile, light ? 5 : 8); }
  }
  beam(kit, [P.u1 - 0.12, P.v0 + 0.21, P.top + 0.26], [P.u1 - 0.12, P.v1 - 0.21, P.top + 0.26], 0.24, 0.265, C.beam);
  for (const v of [H.v0 + 0.1, H.v1 - 0.1]) { railing(kit, [H.u0 + 3, v, 0], [H.u1 - 0.1, v, 0]); beam(kit, [H.u0, v, -0.11], [H.u1, v, -0.11], 0.18, 0.34, C.pile); }
  railing(kit, [H.u1 - 0.1, H.v0 + 0.1, 0], [H.u1 - 0.1, P.v0 - 0.02, 0], { first: false });
  railing(kit, [H.u1 - 0.1, H.v1 - 0.1, 0], [H.u1 - 0.1, P.v1 + 0.02, 0], { first: false, step: 2 });
  let n = 3;
  for (let u = P.slope + 0.4; u < P.u1; u += 24.8) for (const v of [P.v0 + 0.42, P.v1 - 0.42]) flagpole(kit, u, v, P.top, 5.6, flagOf(n++ * 3));
  drawBoatShed(kit);
}
function drawBoatShed(kit) {
  // A long front to the shore, two floors under a flat roof, with a level line of some twenty
  // upright posts, as the building beyond the stairs shows in the picture. What stood behind the
  // posts is not seen: ticket windows below and a closed room behind a gallery above.
  const s = BOATSHED, c = BOATCORE, y = PIER.top, under = s.floor - 0.34, outer = box4(s.u0, s.u1, s.v0, s.v1);
  const wall = (ring, y0, y1, m, sill, head, gap, w) => {
    const W = kit.wall(ring, { closed: true }), at = [];
    for (let i = 0; i < W.at.length - 1; i++) { const l = W.at[i + 1] - W.at[i], n = Math.max(1, Math.round(l / gap)); for (let k = 0; k < n; k++) at.push(W.at[i] + l * (k + 0.5) / n); }
    W.face([[0, y0], [W.length, y0], [W.length, y1], [0, y1]], 0, m, at.map((o) => [[o - w, sill], [o + w, sill], [o + w, head], [o - w, head]]));
    for (const o of at) {
      W.box(o - w, o + w, sill, head, -0.3, -0.2, kit.M.glass);
      W.box(o - w - 0.12, o + w + 0.12, sill - 0.12, sill, -0.2, 0.14, C.white); W.box(o - w - 0.1, o + w + 0.1, head, head + 0.12, -0.2, 0.06, C.white);
      for (const e of [o - w - 0.05, o + w + 0.05]) W.box(e - 0.05, e + 0.05, sill, head, -0.2, 0.05, C.white);
    }
  };
  wall(box4(c.u0, c.u1, c.v0, c.v1), y - 0.02, under, C.lake, y + 1.05, y + 2.3, 1.95, 0.55);
  // the upper floor, the room on it, the flat roof and its railing of short uprights
  kit.prism(outer, under, s.floor, C.white, { top: plank[1], bottom: C.under });
  wall(box4(s.u0 + 1.9, s.u1 - 1.4, s.v0 + 1.9, s.v1 - 1.9), s.floor, s.roof - 0.4, C.lakeDark, s.floor + 0.8, s.floor + 2.5, 2.6, 0.55);
  kit.prism(box4(s.u0 - 0.5, s.u1 + 0.5, s.v0 - 0.5, s.v1 + 0.5), s.roof - 0.4, s.roof, C.white, { top: C.tar, bottom: C.under });
  for (const { at: [u, v], ground } of boatPosts()) {
    post(kit, u, v, s.floor, s.roof - 0.4, 0.13, C.white, false);
    if (ground) post(kit, u, v, y - 0.02, under, 0.2, C.white, false);
    post(kit, u, v, s.roof, s.roof + 0.72, 0.08, C.white, false);
  }
  const line = box4(s.u0 + 0.14, s.u1 - 0.14, s.v0 + 0.14, s.v1 - 0.14);
  line.forEach((p, i) => { const q = line[(i + 1) % 4]; for (const [h, w, d] of [[s.floor + 1.02, 0.1, 0.07], [s.floor + 0.2, 0.05, 0.08], [s.roof + 0.78, 0.1, 0.07]]) beam(kit, [...p, h], [...q, h], w, d, C.white); });
  kit.fine(() => { for (const v of [c.v0 - 0.35, c.v1 + 0.35]) { beam(kit, [c.u0 + 0.5, v, y + 0.46], [c.u1 - 0.5, v, y + 0.46], 0.42, 0.05, C.beam); for (const u of [c.u0 + 0.7, c.u1 - 0.7]) kit.box(u, v, 0.07, 0.36, y, y + 0.41, C.beam, { top: null }); } });
  const N = kit.wall([[s.u0, s.v1], [s.u0, s.v0]]);
  N.sign({ text: "WORLD'S FAIR STEAMERS", s: (s.v1 - s.v0) / 2, y: under - 0.02, w: 7.4, h: 0.68, z: 0.1, thick: 0.08, color: '#efe6d0', bg: '#2d3c55', font: '700 Georgia, "Times New Roman", serif' });
}

export function draw(kit) {
  drawRamp(kit);
  drawSpan(kit);
  drawLanding(kit);
  for (const f of FLIGHTS) drawFlight(kit, f);
  for (const k of KIOSKS) kiosk(kit, k);
  drawStation(kit);
  drawPier(kit);
}
