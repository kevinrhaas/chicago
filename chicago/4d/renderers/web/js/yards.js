/**
 * yards.js — the ground INSIDE a fence.
 *
 * WHY THIS FILE EXISTS. The owner, 2026-08-18, verbatim: *"everplace that is
 * fenced in would have a different ground, the wagon yard would probably be
 * dirty dusty ground and fences around properties inside the fence would not be
 * wild prairie but curated lawn and garden or animal pens."* He was reading the
 * model correctly. `enclosures.js` had been building the town's fence lines
 * since T-0050 — a wagon yard, a pound, fifteen garden plots, a hotel's back
 * yard — and every one of them enclosed the same wild prairie sward the flora
 * layer plants over the whole town. Three of the four records said so IN THEIR
 * OWN `ground` BLOCK, in as many words, with `geometry: "absent"`: *"NOT DRAWN,
 * AND SAYING SO IS THE POINT."* A fence whose inside is identical to its outside
 * is a fence that says nothing about why it is there.
 *
 * WHAT THIS LAYER DOES, and the two halves are equally load-bearing:
 *
 *  1. **It suppresses the sward inside the fence.** `main.js` composes
 *     `suppressesSward` into the block-list `flora.js` already tests every
 *     station against (T-0124 hoisted that test above the wet early-return;
 *     this rides on it unchanged). Nothing else is blocked — the TREES are
 *     deliberately not, because the dooryard plantings (T-0074) and the
 *     Sauganash's own three stems stand INSIDE these fences by record, and a
 *     block that killed them would be this ticket undoing another one.
 *  2. **It lays a per-type ground treatment in the sward's place**, draped on
 *     the committed heightfield the way `streets.js` drapes a wagon track: every
 *     vertex samples `terrain.surfaceHeight()`, nothing here regrades anything,
 *     and nothing here is a collision surface.
 *
 * FOUR TREATMENTS, because a fence's ground is a statement about the fence:
 *
 *   `worn_earth`      A WORKING YARD. Bare, dusty, hoof- and wheel-worn dirt,
 *                     with sparse trampled grass surviving at the edges where
 *                     the wheels do not reach — the fringe is drawn as part of
 *                     the treatment rather than left to the sward, so there is
 *                     no seam at the fence line. The Western Hotel's wagon yard.
 *   `trodden_earth`   AN ANIMAL PEN. Bare trodden earth, darker, finer, and
 *                     without the ruts a wheel makes or much of a fringe: a
 *                     pound is trodden right up to its rails. The estray pen.
 *   `road_earth`      THE GROUND AT A DOOR (T-1984, T-2013). The town's own road
 *                     dirt — `streets.js`'s grit tile and worn-earth tones, laid
 *                     in world coordinates — so a door's path that meets the
 *                     street continues it with no seam in grain or colour, and
 *                     a soft edge into the grass. No canvas of its own.
 *   `dooryard_garden` A DOORYARD OR GARDEN. Curated ground: short green over the
 *                     whole plot, a bank of tilled beds in rows on the side away
 *                     from the gate, and a trodden path in from the gateway. The
 *                     town's fifteen picketed plots and the Sauganash's yard.
 *
 * WHAT IS EVIDENCE AND WHAT IS NOT. Nothing here is attested and this layer does
 * not pretend otherwise: every vertex carries `reconstructed`, so hiding that
 * tier takes the whole treatment away and leaves the ground as the sources leave
 * it. What bounds the invention is on the records: each enclosure's own `ground`
 * block states the treatment and (where its runs do not close a ring themselves)
 * the interior it covers, so WHICH ground gets WHICH treatment is a claim in the
 * dataset rather than a rule in a renderer. docs/LIBERTIES.md L158 claims the
 * scheme; the references it rests on are the Kinzie-view plate's fenced garden
 * plots and image 12 of the 2026-08-18 owner brief.
 *
 * WHAT IT WILL NOT DO. It refuses water (a treatment vertex whose foot is in the
 * river mask drops its whole cell, the way a fence post does), it never moves a
 * metre of terrain, and it casts no shadow — a ground treatment lying on the
 * ground has nothing to cast onto and would only fight its own drape.
 */

import { fetchPublishedAssetBytes } from './published-assets.js';
import * as THREE from 'three';
import { FloatPages } from './compact-streams.js';
import { paintedOnce } from './canvas-release.js'; // T-4036: the canvas goes once uploaded, on a phone
import { retainYardStaticSupport } from './yard-static-support.js';
import { GRIT_TILE_M } from './ground-strip-mask.js';
import { DIRT_TONES, EARTH_RELIEF, linearTone, roadGrit } from './streets.js';
import { swardTexture, swardUniforms } from './terrain.js';
import { ditherHash } from './lakeshore.js';
import { spatialBatchAsync, batchPieces } from './spatial-batch.js';
import { puddleGround } from './rain-wet.js';

/** attested · inferred · reconstructed, as the confidence view reads them. */
const LEVEL = { attested: 0, inferred: 0.5, reconstructed: 1 };

/** The grid the treatment is laid on, in metres. Fine enough to drape a town
 *  that is nearly flat (the whole modelled box holds under two metres of relief
 *  across any of these yards), coarse enough that the whole layer is a few
 *  thousand triangles. */
const CELL_M = 1.0;

/** How far each layer of the treatment floats over the terrain it is draped on.
 *  The base is at the road ribbon's own lift; the beds and the path sit a few
 *  millimetres over it so the three cannot fight for the same depth. */
const LIFT_M = { base: 0.022, bed: 0.028, path: 0.034 };

/** T-4579: the held interiors' boxes a yard surface leaves out (holdCut, below). */
export const HOLD_MAX = 16;
/** T-4585: how far past a held building's walls its yard ground is left out too. The ground just
 *  outside the wall's foot, pulled forward by the yard's polygon offset, drew over the rooms'
 *  skirting as a pale line (the 1812 stables); the wall hides that ground from the street. */
export const HOLD_GROW_M = 0.5;
/** T-3527: the most distinct day windows one scene's dated grounds may carry. */
export const DATED_MAX = 8;

/** How wide the trampled-grass fringe reaches in from a working yard's fence,
 *  and how far in a garden's mown border runs. Both are the same kind of
 *  invention as the treatment itself and are drawn in the vertex colour rather
 *  than in the map, because the fringe follows the FENCE and the map tiles. */
const FRINGE_M = { worn_earth: 1.3, trodden_earth: 0.45, road_earth: 0.6, dooryard_garden: 0.55 };

/**
 * T-2125 — UNFENCED GROUND FEATHERS OUT. A ground that states one outer ring and
 * no fence along it (the fort's apron, T-0097: `fringe_ring_local_enu_m`) used
 * to stop at that ring with a fringe under half a metre wide, so bare earth met
 * the sward along four ruled lines — the owner's "the edge ... between the fort
 * and prairie" (2026-10-05). It now carries on past the ring into a skirt this
 * many metres wide, its cover thinning along a line that wanders in and out
 * (`featherCover`), and the sward thins in across the same band at the same
 * share. A FENCED yard keeps its edge: a fence is a line, and the ground at it
 * changes there. Reconstructed — docs/LIBERTIES.md.
 */
const FEATHER_M = { worn_earth: 22, trodden_earth: 22 };

/**
 * T-3339 — WORN TRAILS. The owner, 2026-11-03, of the 1812 scene: *"I would expect
 * worn paths almost roads from the fort entrance and even out south ... natural
 * worn paths and worn areas around the buildings ... vary them based on density and
 * some can be very light"*. A record whose `ground.trails` lists lines (written by
 * tools/generate_worn_ground_1812.py, every one a least-cost route over the committed
 * ground) has each drawn here as a ribbon of its treatment's earth, draped vertex by
 * vertex on the heightfield like a yard, with no seam of its own:
 *
 *   `tread`      one foot-and-hoof line, the core `width_m` wide, its edges fading
 *                into the grass over most of that again;
 *   `two_track`  a cart's two ruts with a lighter, grassier median between them;
 *   `band`       a broad trodden way.
 *
 * `wear` (0..1) is how bare it is. Along its length the wear breathes (`trailMottle`):
 * a faint trail fades nearly out in places and comes back, the way a little-used path
 * across grass does; every trail tapers in over its first and last few metres, so a
 * path meets a yard or another path without a butt end. The sward thins under it at
 * the same share (`suppressesSward`), and no tree stands on its core (`blocksTrees`).
 * A quad with a foot in the water mask is dropped, so a ford is a gap, not a bridge.
 * Every vertex is `reconstructed`: docs/LIBERTIES.md L-t3339-worn-ground-1812.
 */
const TRAIL_LIFT_M = 0.026;
/**
 * T-3457 — THE GRASS GIVES WAY HARDER THAN THE EARTH SHOWS. The owner, 2026-11-07, of
 * the 1812 scene: *"you have paths and worn areas around the buildings but there is
 * still grass heavily there, can you minimize or eliminate the grass in the worn paths
 * and areas"*. `wear` was read as the share of the sward taken out as well as the
 * strength of the earth, so a yard at 0.4 kept six tufts in ten across its trodden
 * middle. Trampling kills the standing grass well before it shows bare dirt, so the
 * sward now answers to the SHAPE of the worn ground (its feather, its trail profile and
 * breathing) and not to its wear: inside a worn yard and on a trail's core almost
 * every plant is gone, a few survive (`WORN_SWARD_MAX`), and the edges still fade out
 * raggedly, over a band WORN_SWARD_REACH times the earth's own feather (the trampled,
 * thinned grass round a house reaches past the dirt). A light trail keeps a little more (`TRAIL_SWARD_FLOOR` + its wear). The
 * earth itself is drawn exactly as before. Reconstructed: L-t3339-worn-ground-1812.
 */
const WORN_SWARD_MAX = 0.96;
const WORN_SWARD_GAIN = 1.3;
const WORN_SWARD_REACH = 1.8;
const TRAIL_SWARD_FLOOR = 0.6;
const TRAIL_SWARD_GAIN = 1.5;
const TRAIL_TAPER_M = 4.0;
const TRAIL_CELL_M = 16;

/** The cross-section of a trail: offsets from its line (metres, right to left) and
 *  the share of its wear at each. */
function trailProfile(form, width) {
  const w = Math.max(0.3, width);
  if (form === 'two_track') {
    const r = 0.22;
    const g = Math.max(r + 0.2, w * 0.32);
    const f = 0.75;
    const m = 0.38;
    const inner = Math.max(0.05, g - r - 0.15);
    return { offsets: [-(g + r + f), -(g + r), -(g - r), -inner, inner, g - r, g + r, g + r + f],
      weights: [0, 1, 1, m, m, 1, 1, 0], rutOffset: g };
  }
  const h = w / 2;
  const f = form === 'band' ? Math.max(0.6, w * 0.6) : Math.max(0.45, w * 0.9);
  return { offsets: [-(h + f), -h, h, h + f], weights: [0, 1, 1, 0], halfWidth: h };
}

/** The profile's weight at |d| metres from the line (it is symmetric). */
function profileWeight(profile, d) {
  const o = profile.offsets;
  const wts = profile.weights;
  const k0 = o.length >> 1;
  const a = Math.abs(d);
  // The right half of the profile, from the line out, with the centre at its inner weight.
  let prevO = 0;
  let prevW = wts[k0];
  for (let k = k0; k < o.length; k++) {
    if (a <= o[k]) return prevW + (wts[k] - prevW) * ((a - prevO) / ((o[k] - prevO) || 1));
    prevO = o[k];
    prevW = wts[k];
  }
  return 0;
}

/** How much of its wear a trail keeps `s` metres along it: a slow breathing, deeper on
 *  a faint trail (which nearly fades out in places), and a taper at both ends. */
function trailMottle(trail, s) {
  const p = trail.seed;
  const n = 0.6 * Math.sin(s / 23.0 + p) + 0.4 * Math.sin(s / 8.7 + 2.3 * p);
  const depth = 0.18 + 0.5 * Math.max(0, 0.6 - trail.wear);
  const taper = Math.min(1, s / TRAIL_TAPER_M, (trail.length - s) / TRAIL_TAPER_M);
  return Math.max(0, Math.min(1, 1 - depth * (0.5 - 0.5 * n))) * Math.max(0, taper);
}

/** The trails a record carries, each with its profile, segments and box. */
function trailsOf(record, problems) {
  const ground = record.ground ?? {};
  if (!Array.isArray(ground.trails)) return [];
  const level = LEVEL[ground.confidence] ?? 1;
  const out = [];
  ground.trails.forEach((t, idx) => {
    const line = t.line_local_enu_m;
    const treatment = t.treatment ?? ground.treatment;
    if (!Array.isArray(line) || line.length < 2 || !TREATMENTS[treatment]) {
      problems.push(`yards: ${record.id} trail ${t.id ?? idx} has no line or no treatment this layer builds`);
      return;
    }
    const profile = trailProfile(t.form ?? 'tread', t.width_m ?? 0.8);
    const reach = profile.offsets[profile.offsets.length - 1];
    const s = [0];
    for (let i = 1; i < line.length; i++) {
      s.push(s[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
    }
    let minE = Infinity; let maxE = -Infinity; let minN = Infinity; let maxN = -Infinity;
    for (const [e, n] of line) {
      minE = Math.min(minE, e); maxE = Math.max(maxE, e);
      minN = Math.min(minN, n); maxN = Math.max(maxN, n);
    }
    out.push({ id: t.id ?? `${record.id}__${idx}`, record: record.id, treatment, level, line, s,
      length: s[s.length - 1], profile, reach, wear: Math.min(1, Math.max(0, t.wear ?? 0.6)),
      seed: (idx * 1.618 + line.length * 0.37) % 6.283,
      bbox: { minE: minE - reach, maxE: maxE + reach, minN: minN - reach, maxN: maxN + reach } });
  });
  return out;
}

/** The trails' segments filed on a world grid, and the cover they give a point. */
function trailGrid(trails) {
  const cells = new Map();
  const key = (i, j) => (i + 32768) * 65536 + (j + 32768);
  const segs = [];
  for (const t of trails) {
    for (let i = 1; i < t.line.length; i++) {
      const a = t.line[i - 1];
      const b = t.line[i];
      const seg = { t, ax: a[0], an: a[1], bx: b[0], bn: b[1], s0: t.s[i - 1], len: t.s[i] - t.s[i - 1] };
      segs.push(seg);
      const r = t.reach;
      for (let ci = Math.floor((Math.min(a[0], b[0]) - r) / TRAIL_CELL_M);
        ci <= Math.floor((Math.max(a[0], b[0]) + r) / TRAIL_CELL_M); ci++) {
        for (let cj = Math.floor((Math.min(a[1], b[1]) - r) / TRAIL_CELL_M);
          cj <= Math.floor((Math.max(a[1], b[1]) + r) / TRAIL_CELL_M); cj++) {
          const k = key(ci, cj);
          let cell = cells.get(k);
          if (!cell) { cell = []; cells.set(k, cell); }
          cell.push(seg);
        }
      }
    }
  }
  const coverOf = (list, e, n, sward = false) => {
    let best = 0;
    for (let k = 0; k < list.length; k++) {
      const g = list[k];
      const dx = g.bx - g.ax;
      const dn = g.bn - g.an;
      const L2 = dx * dx + dn * dn || 1e-9;
      const u = Math.min(1, Math.max(0, ((e - g.ax) * dx + (n - g.an) * dn) / L2));
      const d = Math.hypot(e - (g.ax + dx * u), n - (g.an + dn * u));
      if (d >= g.t.reach) continue;
      const shape = profileWeight(g.t.profile, d) * trailMottle(g.t, g.s0 + u * g.len);
      // T-3457: the sward's share, off the trail's shape and only lightly its wear.
      const c = sward
        ? Math.min(WORN_SWARD_MAX, shape * TRAIL_SWARD_GAIN * Math.min(1, TRAIL_SWARD_FLOOR + g.t.wear))
        : g.t.wear * shape;
      if (c > best) best = c;
    }
    return best;
  };
  const listAt = (e, n) => cells.get(key(Math.floor(e / TRAIL_CELL_M), Math.floor(n / TRAIL_CELL_M)));
  return {
    coverAt: (e, n) => {
      const list = listAt(e, n);
      return list ? coverOf(list, e, n) : 0;
    },
    coverScan: (e, n) => coverOf(segs, e, n),
    /** T-3457: the share of the sward a trail takes out at (e, n). */
    swardAt: (e, n) => {
      const list = listAt(e, n);
      return list ? coverOf(list, e, n, true) : 0;
    },
    swardScan: (e, n) => coverOf(segs, e, n, true),
  };
}

/** One trail's ribbon into `buf`: a row of the profile at every vertex of its line. */
function layTrail(buf, trail, terrain, spec) {
  const { line, s, profile } = trail;
  const tint = spec.fringe;
  const k = profile.offsets.length;
  const rows = [];
  for (let i = 0; i < line.length; i++) {
    const p = line[Math.max(0, i - 1)];
    const q = line[Math.min(line.length - 1, i + 1)];
    const tl = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const nx = -(q[1] - p[1]) / tl;
    const nn = (q[0] - p[0]) / tl;
    const mott = trail.wear * trailMottle(trail, s[i]) * spec.alpha[0];
    const row = [];
    for (let j = 0; j < k; j++) {
      const o = profile.offsets[j];
      const w = profile.weights[j];
      const e = line[i][0] + nx * o;
      const n = line[i][1] + nn * o;
      row.push({ e, n, offset: o, wet: terrain.isWater?.(e, n) ?? false,
        y: terrain.surfaceHeight(e, n) + TRAIL_LIFT_M,
        r: tint[0] + (1 - tint[0]) * w, g: tint[1] + (1 - tint[1]) * w, b: tint[2] + (1 - tint[2]) * w,
        a: mott * w });
    }
    rows.push(row);
  }
  const period = PERIOD_M[spec.base];
  const push = (v) => {
    buf.pos.push(v.e, v.y, -v.n);
    // T-4848. Trodden earth reads its grit in world metres. Use its spare
    // UVs for the cross-section and type of the actual path. The sign
    // distinguishes wheels (+) from a single tread (-), with zero reserved
    // for regions like the parade ground that must never pick up a track.
    if (spec.base === 'trodden_earth') {
      buf.uv.push(v.offset / (profile.rutOffset ?? profile.halfWidth),
        profile.rutOffset ? 1 : -1);
    } else buf.uv.push(v.e / period, v.n / period);
    buf.col.push(v.r, v.g, v.b, v.a);
    buf.conf.push(trail.level);
  };
  let quads = 0;
  for (let i = 0; i + 1 < rows.length; i++) {
    for (let j = 0; j + 1 < k; j++) {
      const A = rows[i][j];
      const B = rows[i + 1][j];
      const C = rows[i + 1][j + 1];
      const D = rows[i][j + 1];
      if (A.wet || B.wet || C.wet || D.wet) continue;
      if (A.a + B.a + C.a + D.a < 0.004) continue;
      push(A); push(B); push(C);
      push(A); push(C); push(D);
      quads += 1;
    }
  }
  return quads;
}

/** The beds in a dooryard, in metres: a bed, the walkway beside it, how many are
 *  laid at most, and how long a bed may run. The cap is what makes one rule work
 *  at two scales — it fills a 28 x 20 ft kitchen plot and leaves a hotel's back
 *  yard mostly dooryard green with a garden patch in the corner. */
const BED = { width: 0.9, walk: 0.45, most: 4, longest: 7.0, inset: 0.6 };

/* -------------------------------------------------------------------------- */
/* polygons                                                                    */
/* -------------------------------------------------------------------------- */

function pointInPolygon(pts, e, n) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0];
    const yi = pts[i][1];
    const xj = pts[j][0];
    const yj = pts[j][1];
    if ((yi > n) !== (yj > n) && e < ((xj - xi) * (n - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Distance from a point to the nearest edge of a polygon. Used for the fringe,
 *  which is a distance from the FENCE and not from anything the map knows. */
function edgeDistance(pts, e, n) {
  let best = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    // Indexed, not destructured: this runs for every grid point of every yard
    // and the iterator protocol was a large share of the load's garbage (T-2152).
    const ax = pts[j][0];
    const ay = pts[j][1];
    const bx = pts[i][0];
    const by = pts[i][1];
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy || 1;
    let t = ((e - ax) * dx + (n - ay) * dy) / len2;
    t = Math.min(Math.max(t, 0), 1);
    best = Math.min(best, Math.hypot(ax + dx * t - e, ay + dy * t - n));
  }
  return best;
}

/** Twice the signed area of a ring: positive when it runs anticlockwise. */
function signedArea2(pts) {
  let a = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    a += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
  }
  return a;
}

/**
 * A CONVEX ring pushed out by `d` metres, corner for corner (each side moved
 * out along its normal, each corner where its two moved sides meet), or null
 * when the ring is not convex — the skirt below is only laid where this offset
 * is exact, and the one ring that asks for it (the fort's apron) is a square.
 */
function offsetConvexRing(pts, d) {
  const k = pts.length;
  if (k < 3) return null;
  const ccw = signedArea2(pts) > 0 ? 1 : -1;
  for (let i = 0; i < k; i++) {
    const a = pts[i]; const b = pts[(i + 1) % k]; const c = pts[(i + 2) % k];
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (cross * ccw < -1e-9) return null;
  }
  // The outward normal of side i (from vertex i to i + 1).
  const normals = pts.map((a, i) => {
    const b = pts[(i + 1) % k];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [ccw * (b[1] - a[1]) / len, -ccw * (b[0] - a[0]) / len];
  });
  return pts.map((p, i) => {
    const n0 = normals[(i + k - 1) % k];
    const n1 = normals[i];
    // The miter: along the bisector, far enough that both sides sit at d.
    const bx = n0[0] + n1[0];
    const by = n0[1] + n1[1];
    const dot = bx * n1[0] + by * n1[1] || 1;
    return [p[0] + (bx * d) / dot, p[1] + (by * d) / dot];
  });
}

/** The edge's wander for a feathered ground, about -1..+1: ~28 m, ~15 m and
 *  ~6 m waves at oblique angles, so a side of the fort's square shows several
 *  tongues of bare earth reaching into the grass and bays of grass between. */
function featherWander(e, n) {
  return 0.55 * Math.sin(0.211 * e + 0.137 * n + 0.4)
       + 0.30 * Math.sin(-0.173 * e + 0.389 * n + 1.9)
       + 0.15 * Math.sin(0.83 * e - 0.61 * n + 2.6);
}

/**
 * How much of a feathered ground covers (e, n), 0..1: all of it inside the
 * ring, none of it at the skirt's far edge, and between them a short ramp whose
 * middle wanders from the ring to four fifths of the way out. Never reaches the
 * skirt's own outer line, so the skirt has no edge of its own to show.
 */
function featherCover(ring, width, e, n) {
  const s = edgeDistance(ring, e, n) * (pointInPolygon(ring, e, n) ? -1 : 1);
  // A wandering middle and a fine fray, over a short ramp: worn tongues and
  // bays of grass with soft edges, not a veil of dust laid evenly over the band.
  const fray = Math.sin(1.93 * e + 0.71 * n + 0.3) * Math.sin(-0.57 * e + 2.11 * n + 1.1);
  const mid = width * (0.40 + 0.30 * featherWander(e, n) + 0.10 * fray);
  const ramp = width * 0.14;
  const t = Math.min(1, Math.max(0, (s - (mid - ramp)) / (2 * ramp)));
  return 1 - t * t * (3 - 2 * t);
}

/**
 * T-3457 — the sward's own feather round a worn yard: the same wandering edge as
 * `featherCover`, but its middle never comes in nearer than a fifth of the band, so
 * a bay of grass cannot reach back to the house wall, and the trampled ground is
 * clear for a few metres all round before it frays out into the prairie.
 */
function swardFeather(ring, width, e, n) {
  const s = edgeDistance(ring, e, n) * (pointInPolygon(ring, e, n) ? -1 : 1);
  const fray = Math.sin(1.93 * e + 0.71 * n + 0.3) * Math.sin(-0.57 * e + 2.11 * n + 1.1);
  const mid = width * (0.58 + 0.28 * featherWander(e, n) + 0.08 * fray);
  const ramp = width * 0.12;
  const t = Math.min(1, Math.max(0, (s - (mid - ramp)) / (2 * ramp)));
  return 1 - t * t * (3 - 2 * t);
}

/**
 * T-2696. The yards' interiors and feathers filed on a world grid by their
 * bounding boxes, in their own order, so `suppressesSward` asks only those that
 * can contain the point. A point inside a box is in a cell that box was filed
 * in (both ends of each range are inclusive, as the box test is), and each
 * cell keeps the lists' order, so the first interior that answers is the one
 * the full walk would have reached first: the answer is the same, and only the
 * misses are no longer paid for.
 */
const SWARD_CELL_M = 16;
function swardGrid(interiors, featherList) {
  const cells = new Map();
  const key = (i, j) => (i + 32768) * 65536 + (j + 32768);
  const file = (b, item, list) => {
    for (let i = Math.floor(b.minE / SWARD_CELL_M); i <= Math.floor(b.maxE / SWARD_CELL_M); i++) {
      for (let j = Math.floor(b.minN / SWARD_CELL_M); j <= Math.floor(b.maxN / SWARD_CELL_M); j++) {
        const k = key(i, j);
        let cell = cells.get(k);
        if (!cell) { cell = { interiors: [], feathers: [], raised: [] }; cells.set(k, cell); }
        cell[list].push(item);
      }
    }
  };
  for (const i of interiors) file(i.bbox, i, 'interiors');
  for (const f of featherList) file(f.swardBbox ?? f.bbox, f, 'feathers');
  return {
    raise: (item) => file(item.bbox, item, 'raised'),
    at: (e, n) => cells.get(key(Math.floor(e / SWARD_CELL_M), Math.floor(n / SWARD_CELL_M))),
  };
}

/** A ring, with any repeated closing vertex dropped. */
function ring(path) {
  const pts = path.map((p) => [p[0], p[1]]);
  while (pts.length > 1
    && Math.abs(pts[0][0] - pts[pts.length - 1][0]) < 1e-6
    && Math.abs(pts[0][1] - pts[pts.length - 1][1]) < 1e-6) pts.pop();
  return pts;
}

/** T-3476: a ring's own frame, `u` along its longest side, from that side's first corner. */
function longFrame(pts) {
  let best = 0, frame = { e: pts[0][0], n: pts[0][1], ux: 1, un: 0 };
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len > best) { best = len; frame = { e: a[0], n: a[1], ux: (b[0] - a[0]) / len, un: (b[1] - a[1]) / len }; }
  }
  return frame;
}

/** Whether a run's own path closes a ring, which is what lets a record state an
 *  interior without stating a second set of coordinates. */
function closes(path) {
  return Array.isArray(path) && path.length >= 4
    && Math.abs(path[0][0] - path[path.length - 1][0]) < 1e-6
    && Math.abs(path[0][1] - path[path.length - 1][1]) < 1e-6;
}

function bboxOf(pts) {
  const b = { minE: Infinity, maxE: -Infinity, minN: Infinity, maxN: -Infinity };
  for (const [e, n] of pts) {
    if (e < b.minE) b.minE = e;
    if (e > b.maxE) b.maxE = e;
    if (n < b.minN) b.minN = n;
    if (n > b.maxN) b.maxN = n;
  }
  return b;
}

/**
 * Sutherland–Hodgman: clip a polygon to one axis-aligned half-plane. Four calls
 * clip it to a grid cell, which is how the treatment gets an EXACT boundary at
 * the fence line without a ragged edge and without T-junctions — two
 * neighbouring cells cut the same polygon edge at the same point, so their
 * vertices coincide and the drape cannot crack between them.
 */
function clipHalf(poly, axis, value, keepBelow) {
  const inside = (p) => (keepBelow ? p[axis] <= value + 1e-9 : p[axis] >= value - 1e-9);
  const out = [];
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[j];
    const b = poly[i];
    const ai = inside(a);
    const bi = inside(b);
    if (ai !== bi) {
      const t = (value - a[axis]) / ((b[axis] - a[axis]) || 1);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
    if (bi) out.push(b);
  }
  return out;
}

/** Twice the signed area of a ring: positive counter-clockwise. */
function area2(pts) {
  let a = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    a += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
  }
  return a;
}

/**
 * Ear clipping, on rings of at most a dozen vertices — the pieces a grid cell
 * cuts out of an interior. Returns index triples into `pts`. It is here rather
 * than a triangle fan because a cell that straddles a REFLEX corner clips to an
 * L, and a fan across an L lays a triangle where there is no ground.
 */
function earClip(pts) {
  const n = pts.length;
  if (n < 3) return [];
  if (n === 3) return [[0, 1, 2]];
  const ccw = area2(pts) > 0;
  const idx = [];
  for (let i = 0; i < n; i++) idx.push(i);
  const cross = (a, b, c) => (pts[b][0] - pts[a][0]) * (pts[c][1] - pts[a][1])
    - (pts[b][1] - pts[a][1]) * (pts[c][0] - pts[a][0]);
  const inTri = (a, b, c, p) => {
    const d1 = cross(a, b, p);
    const d2 = cross(b, c, p);
    const d3 = cross(c, a, p);
    const neg = d1 < -1e-12 || d2 < -1e-12 || d3 < -1e-12;
    const pos = d1 > 1e-12 || d2 > 1e-12 || d3 > 1e-12;
    return !(neg && pos);
  };
  const out = [];
  let guard = n * n + 8;
  while (idx.length > 3 && guard-- > 0) {
    let cut = false;
    for (let k = 0; k < idx.length; k++) {
      const a = idx[(k + idx.length - 1) % idx.length];
      const b = idx[k];
      const c = idx[(k + 1) % idx.length];
      const turn = cross(a, b, c);
      if ((ccw ? turn : -turn) <= 1e-12) continue;
      let clear = true;
      for (const m of idx) {
        if (m === a || m === b || m === c) continue;
        if (inTri(a, b, c, m)) { clear = false; break; }
      }
      if (!clear) continue;
      out.push([a, b, c]);
      idx.splice(k, 1);
      cut = true;
      break;
    }
    if (!cut) break;
  }
  if (idx.length === 3) out.push([idx[0], idx[1], idx[2]]);
  return out;
}

function clipToCell(poly, e0, e1, n0, n1) {
  let p = poly;
  p = clipHalf(p, 0, e0, false); if (p.length < 3) return null;
  p = clipHalf(p, 0, e1, true); if (p.length < 3) return null;
  p = clipHalf(p, 1, n0, false); if (p.length < 3) return null;
  p = clipHalf(p, 1, n1, true); if (p.length < 3) return null;
  return p;
}

/* -------------------------------------------------------------------------- */
/* the surfaces                                                                */
/* -------------------------------------------------------------------------- */

function hash(x, y) {
  let h = Math.imul(x + 17, 374761393) ^ Math.imul(y + 31, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

/**
 * The garden bed's drills, painted into a canvas — the one yard surface that
 * keeps one (T-2090). A bed's pattern belongs to the BED's own frame (the drills
 * run down its length), which world-space noise cannot know, so the drills and
 * the row of green standing up each are painted here; everything finer, the
 * grain and the relief, is the road's grit laid over them in world space by
 * `yardGround()`. The pattern varies ACROSS the bed (`v`) so the drills run
 * ALONG it, which is the axis the caller aligns with the bed's own length.
 *
 * The scale is one tile per `period` metres, set by the caller.
 */
function bedTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(canvas.width, canvas.height);
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const v = y / (canvas.height - 1);
      // A tilled bed: dark worked earth with the drill rows in it, and a little
      // clumping in the crop so a row is plants and not a stripe.
      const clump = (hash(x >> 2, y >> 2) - 0.5) * 10;
      const drill = Math.abs(((v * 4) % 1) - 0.5) * 2;
      const crop = Math.exp(-(((drill - 0.0) / 0.30) ** 2));
      const rgb = [86 - drill * 8 + crop * (18 + clump),
        70 - drill * 6 + crop * (58 + clump * 2),
        52 - drill * 4 + crop * (16 + clump)];
      const i = (y * canvas.width + x) * 4;
      image.data[i] = Math.max(0, Math.min(255, rgb[0]));
      image.data[i + 1] = Math.max(0, Math.min(255, rgb[1]));
      image.data[i + 2] = Math.max(0, Math.min(255, rgb[2]));
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = paintedOnce(new THREE.CanvasTexture(canvas));
  texture.name = 'yard-garden_bed';
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.anisotropy = 4;
  return texture;
}

/**
 * T-2013 — THE ROAD'S DIRT, for the ground at the doors. The owner, on dev:
 * "that texture is not nearly as nice as the road texture ... make those areas
 * with dirt the same as where the road is". So `road_earth` has no canvas: it is
 * the road ribbon's fragment shading cut down to what a flat patch needs — the
 * same 256 px grit tile over the same 1.6 m, sampled in WORLD east/north as the
 * road samples it (so the grain runs straight on across the join), the same
 * worn-earth lane and between-lane tones mixed by the same kind of value noise,
 * the same 35 m broad tone, and the grit's relief as the normal. What it leaves
 * out is everything that belongs to a street's frame: lanes along an axis,
 * ruts, shoulders and sod islands.
 *
 * T-2090 — EVERY YARD SURFACE ON THE SHARED TILES. The owner, 2026-10-04: "the
 * road texture is beautiful I am thinking you can update and improve all the
 * other grass and land textures in the same way". The road_earth shading above
 * is now the shading of every earth in a yard, and the dooryard green is drawn
 * on T-2089's grass grain the same way:
 *
 *   `worn_earth`     the road's grit and its worn-earth tones, as road_earth,
 *                    with the two swinging wheel tracks the canvas used to
 *                    carry (in the yard's own frame, period 7 m) and hoof pocks
 *                    at ~0.2 m. So a wagon yard is the road's dirt, turned in.
 *   `trodden_earth`  the grit again, on the road's BETWEEN-lane earth darkened a
 *                    fifth (no wheel has been in a pound, so no lane is lighter
 *                    than the rest), poached in ~0.3 m patches.
 *   `garden_bed`     its drills stay a canvas (they run in the bed's frame); the
 *                    grit's grain and relief are laid over them in world space.
 *   `dooryard_green` the grass grain (grass-grain.js, 256 px over 1.6 m, the
 *                    terrain's own tile), a kept-green tone pair mixed by
 *                    0.5-2 m clumps, the 35 m broad tone, lit through the
 *                    grain's normal — the sward's surface, cropped short.
 *
 * Every grain is read over its tile's own mean, so `mix(1, grain, k)` averages
 * 1.0 and a surface's mean colour is its tone pair's. Nothing here adds a draw
 * call: each surface is still one mesh, and the canvases it replaces are gone.
 */
const YARD_HEAD = /* glsl */`
varying vec3 vYardWorld;
varying vec2 vYardUv;
uniform sampler2D uGrit;
uniform float uGritM;
uniform float uGritMean;
uniform vec3 uDirtLane;
uniform vec3 uDirtRest;
uniform sampler2D uSward;
uniform float uSwardM;
uniform float uSwardMean;
#ifdef YARD_DWELLINGS
uniform sampler2D uDwell;
uniform vec4 uDwellBox;
#endif
uniform int uHoldN;
uniform vec4 uHoldA[${HOLD_MAX}];
uniform vec2 uHoldB[${HOLD_MAX}];
#ifdef YARD_DATED
uniform sampler2D uDated;
uniform vec4 uDatedBox;
uniform float uDatedAway[${DATED_MAX}];
#endif
float yardHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float yardNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(yardHash(i), yardHash(i + vec2(1.0, 0.0)), u.x),
             mix(yardHash(i + vec2(0.0, 1.0)), yardHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
`;

/** The road's dirt, per fragment: grit, lane/rest wear, broad tone. `extra` is
 *  spliced in before the grain is applied, to mark a yard's own use on it. */
const earthFragment = (extra = '') => /* glsl */`
  vec2 yardEN = vec2(vYardWorld.x, -vYardWorld.z);
  vec4 yardGrit = texture2D(uGrit, yardEN / uGritM);
  float yardGrain = yardGrit.r / max(uGritMean, 1e-6);
  float yardWear = 0.6 * yardNoise(yardEN / 3.0) + 0.4 * yardNoise(yardEN / 1.1 + 7.3);
  float yardBroad = 0.93 + 0.14 * yardNoise(yardEN / 35.0);
  vec3 yardDirt = mix(uDirtRest, uDirtLane, smoothstep(0.15, 0.75, yardWear)) * yardBroad;${extra}
  diffuseColor.rgb = min(yardDirt * mix(1.0, yardGrain, 0.65), vec3(1.0));
  vec2 yardXY = yardGrit.gb * 2.0 - 1.0;
`;

const YARD_FRAGMENT = {
  road_earth: earthFragment(),
  // A wagon yard: the canvas's two soft wheel tracks, deliberately not straight
  // (a yard is turned in, not driven down), and hoof pocks.
  worn_earth: earthFragment(`
  float yardU = fract(vYardUv.x);
  float yardSw = 0.05 * sin(fract(vYardUv.y) * 6.2832);
  float yardRut = exp(-pow((yardU - 0.32 - yardSw) / 0.075, 2.0))
                + exp(-pow((yardU - 0.74 + yardSw) / 0.075, 2.0));
  float yardHoof = smoothstep(0.70, 0.90, yardNoise(yardEN / 0.22 + 11.0));
  yardDirt *= (1.0 - 0.11 * yardRut) * (1.0 - 0.06 * yardHoof);`),
  // A pound is poached. Only the recorded cart trail gets paired grooves.
  trodden_earth: earthFragment(`
  float yardPoach = smoothstep(0.62, 0.80, yardNoise(yardEN / 0.3 + 3.7));
  yardDirt *= 1.0 - 0.11 * yardPoach;
  // T-4848, L-t3339-worn-ground-1812. A narrow pressed line within each
  // cart rut and a broader tread elsewhere. Vary the margins with the soil.
  float yardCart = step(0.5, vYardUv.y);
  float yardTread = step(0.5, abs(vYardUv.y));
  float yardCross = mix(vYardUv.x, abs(vYardUv.x) - 1.0, yardCart);
  float yardRadius = mix(0.73, 0.15, yardCart);
  float yardD = abs(yardCross / yardRadius + 1.12 * (yardWear - 0.5) + 0.17 * yardPoach);
  float yardBed = 1.0 - smoothstep(0.30, 1.0, yardD);
  float yardLip = smoothstep(0.46, 1.0, yardD) * (1.0 - smoothstep(1.0, 1.76, yardD));
  float yardPressure = yardTread * (0.27 + 0.73 * yardWear);
  vec3 yardRelief = earthRelief(yardEN, yardPressure * (0.031 * yardBed - 0.009 * yardLip));
  yardPressure *= yardRelief.z;
  yardDirt *= 1.0 + yardPressure * (0.27 * yardLip - 0.37 * yardBed);
  yardGrit.gb = mix(yardGrit.gb, vec2(0.5), 0.62 * yardBed * yardPressure) + 0.5 * yardRelief.xy;`),
  // The bed's own canvas (map_fragment, kept), with the grit's grain over it.
  garden_bed: /* glsl */`
  #include <map_fragment>
  vec2 yardEN = vec2(vYardWorld.x, -vYardWorld.z);
  vec4 yardGrit = texture2D(uGrit, yardEN / uGritM);
  float yardGrain = yardGrit.r / max(uGritMean, 1e-6);
  diffuseColor.rgb = min(diffuseColor.rgb * mix(1.0, yardGrain, 0.5), vec3(1.0));
  vec2 yardXY = (yardGrit.gb * 2.0 - 1.0) * 0.8;
`,
  // Kept green: the grass grain, sheared by a 3 m noise so its 1.6 m repeat
  // never lines up into rows, over 0.5-2 m clumps of a light and a dark green.
  // Its relief is the sward's, a little flatter: this is grass kept down.
  dooryard_green: /* glsl */`
  vec2 yardEN = vec2(vYardWorld.x, -vYardWorld.z);
  vec4 yardSw = texture2D(uSward, yardEN / uSwardM + vec2(0.31, 0.23) * yardNoise(yardEN / 3.0 + 4.1));
  float yardGrain = yardSw.r / max(uSwardMean, 1e-6);
  float yardClump = 0.6 * yardNoise(yardEN / 1.4 + 2.9) + 0.4 * yardNoise(yardEN / 0.55 + 5.1);
  float yardBroad = 0.93 + 0.14 * yardNoise(yardEN / 35.0 + 1.7);
  vec3 yardGreen = mix(uDirtRest, uDirtLane, smoothstep(0.25, 0.75, yardClump)) * yardBroad;
  diffuseColor.rgb = min(yardGreen * mix(1.0, yardGrain, mix(0.25, 0.45, yardClump)), vec3(1.0));
  vec2 yardXY = (yardSw.gb * 2.0 - 1.0) * 0.7;
`,
};

const YARD_NORMAL = /* glsl */`
  vec3 yardTn = normalize(vec3(yardXY, 1.0));
  vec3 yardEastV = normalize((viewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
  vec3 yardT = normalize(yardEastV - normal * dot(yardEastV, normal));
  vec3 yardB = cross(normal, yardT);
  normal = normalize(yardT * yardTn.x + yardB * yardTn.y + normal * yardTn.z);
`;

/**
 * The tone pair each surface is mixed between (sRGB 0-255). The earths are the
 * road's own (`streets.js` DIRT_TONES); the pound's is the road's between-lane
 * earth and that earth a fifth darker. The green is this file's argued kept
 * green — the canvas's mean held, its clump range made the pair — because no
 * record states a dooryard's colour; the bed's tones live in its canvas.
 */
const WORN = DIRT_TONES.worn_earth;
const YARD_TONES = {
  road_earth: WORN,
  worn_earth: WORN,
  trodden_earth: { lane: WORN.rest, rest: WORN.rest.map((c) => Math.round(c * 0.82)) },
  garden_bed: WORN,
  dooryard_green: { lane: [104, 132, 66], rest: [92, 112, 58] },
};

/**
 * T-3526 — NO YARD EARTH UNDER A DWELLING. The owner, 2026-11-08, walking the 1812
 * camp: "the mat lodges seem to float above the ground from far away". They did not
 * float; the earth did. Every yard surface is drawn after the town's opaques with
 * `polygonOffset -8/-32` (below), and the factor scales with the depth slope, which at
 * the grazing angle a camp is seen at from 50 m is enormous, so the camp's worn earth
 * won the depth test against the bottom of every lodge stood on it and painted the
 * ground UNDER the lodge, in the lodge's own shade, over its foot: a band of sky-lit
 * navy where the mats meet the ground, which reads as daylight under the dome. The
 * band grew with distance because the offset does. Read in the browser at 46 m (14
 * August, 13:00): the band was 8 px tall and went with the yard layer hidden, with the
 * sun's shadows off, and with the offset dropped to its units alone; but the offset
 * cannot drop, because without the slope term the terrain shows through the earth in
 * patches from the air (T-1805 met the same choice for the back yards and could take
 * the other side of it only because nothing stands on those lawns).
 *
 * So a ground that knows what stands on it says so (`ground.dwellings_local_enu_m`,
 * tools/generate_camp_ground_1812.py), and every yard surface drops its fragments
 * under those plans. What is left of the earth under a lodge is the rim inside its foot
 * (KEEP), so there is nothing behind the foot near enough to win, and the terrain under
 * the dome is the opaque ground it always was. The plans are drawn into one signed-
 * distance mask over the grounds that carry them, metres from the cut's edge clamped to
 * +/-RANGE, so bilinear filtering puts the edge within a few centimetres at a 0.5 m
 * texel. A scene with no dwellings builds no mask and compiles no cut.
 */
/** The share of a dwelling's plan radius inside which no earth is drawn: inside the
 *  foot by more than a dome's wobble (lodge_camp _Dome, up to ~6 % at the foot). */
export const DWELLING_KEEP = 0.88;
const DWELLING_TEXEL_M = 0.5;
const DWELLING_RANGE_M = 2.0;
const DWELLING_MAX_PX = 2048;
const DWELLING_CUT = /* glsl */`
#ifdef YARD_DWELLINGS
  {
    vec2 yardDw = (vec2(vYardWorld.x, -vYardWorld.z) - uDwellBox.xy) * uDwellBox.zw;
    if (yardDw.x > 0.0 && yardDw.y > 0.0 && yardDw.x < 1.0 && yardDw.y < 1.0
        && texture2D(uDwell, yardDw).r < 0.5) discard;
  }
#endif
`;

/**
 * T-4579: the floors of the buildings walked into. A yard's ground is draped on the field and drawn
 * with a strong polygon offset, so where an enclosure's interior runs under a building (the
 * Beaubien homestead's dooryard, 1835) it drew over the rooms' boards at grade. Each held
 * building's footprint, as interior-entry.js cuts it out of the field (its parts' boxes, a few
 * centimetres inside the walls), is left out of every yard surface while its rooms are held:
 * `holdCut(cuts)`, up to HOLD_MAX boxes (centre, axis, half extents).
 */
const HOLD_CUT = /* glsl */`
  for (int i = 0; i < ${HOLD_MAX}; i++) {
    if (i >= uHoldN) break;
    vec2 yardHd = vec2(vYardWorld.x, -vYardWorld.z) - uHoldA[i].xy;
    vec2 yardHu = uHoldA[i].zw;
    if (abs(dot(yardHd, yardHu)) < uHoldB[i].x && abs(dot(yardHd, vec2(-yardHu.y, yardHu.x))) < uHoldB[i].y) discard;
  }
`;
/** The boxes of `cuts` ({ pts: four [e, n] corners in order }) as the shader's uniforms. */
export function holdBoxes(cuts = [], hold = createHold()) {
  let k = 0;
  for (const c of cuts) {
    if (k >= HOLD_MAX) break;
    const p = c?.pts;
    if (!Array.isArray(p) || p.length !== 4) continue;
    const ue = p[1][0] - p[0][0], un = p[1][1] - p[0][1], w = Math.hypot(ue, un);
    const d = Math.hypot(p[3][0] - p[0][0], p[3][1] - p[0][1]);
    if (!(w > 0) || !(d > 0)) continue;
    const ce = (p[0][0] + p[1][0] + p[2][0] + p[3][0]) / 4, cn = (p[0][1] + p[1][1] + p[2][1] + p[3][1]) / 4;
    hold.uHoldA.value[k].set(ce, cn, ue / w, un / w);
    hold.uHoldB.value[k].set(w / 2 + HOLD_GROW_M, d / 2 + HOLD_GROW_M);
    k += 1;
  }
  hold.uHoldN.value = k;
  return hold;
}
export function createHold() {
  return {
    uHoldN: { value: 0 },
    uHoldA: { value: Array.from({ length: HOLD_MAX }, () => new THREE.Vector4()) },
    uHoldB: { value: Array.from({ length: HOLD_MAX }, () => new THREE.Vector2()) },
  };
}

/** The dwellings every record's ground states, as [e, n, half_x, half_y, axis_deg, p]. */
export function dwellingsOf(records = []) {
  const out = [];
  for (const record of records) {
    for (const d of record?.ground?.dwellings_local_enu_m ?? []) {
      if (Array.isArray(d) && d.length >= 6 && d.every(Number.isFinite) && d[2] > 0 && d[3] > 0) out.push(d);
    }
  }
  return out;
}

/** Signed metres from the cut's edge (negative inside) of one dwelling at (e, n). */
export function dwellingDistance([ce, cn, hx, hy, axisDeg, p], e, n, keep = DWELLING_KEEP) {
  const th = (axisDeg * Math.PI) / 180;
  const c = Math.cos(th);
  const s = Math.sin(th);
  const de = e - ce;
  const dn = n - cn;
  const lx = de * c + dn * s;
  const ly = -de * s + dn * c;
  const r = (Math.abs(lx / hx) ** p + Math.abs(ly / hy) ** p) ** (1 / p);
  if (r < 1e-6) return -keep * Math.min(hx, hy);
  return Math.hypot(lx, ly) * (1 - keep / r);
}

/** The mask the cut reads: { texture, box (e0, n0, 1/width_m, 1/depth_m), count, width,
 *  height, texelM }, or null where no ground states a dwelling. */
export function dwellingMask(records = []) {
  const list = dwellingsOf(records);
  if (!list.length) return null;
  let e0 = Infinity; let n0 = Infinity; let e1 = -Infinity; let n1 = -Infinity;
  for (const [e, n, hx, hy] of list) {
    const r = Math.max(hx, hy) + DWELLING_RANGE_M;
    e0 = Math.min(e0, e - r); n0 = Math.min(n0, n - r);
    e1 = Math.max(e1, e + r); n1 = Math.max(n1, n + r);
  }
  const texelM = Math.max(DWELLING_TEXEL_M, Math.max(e1 - e0, n1 - n0) / DWELLING_MAX_PX);
  const width = Math.ceil((e1 - e0) / texelM);
  const height = Math.ceil((n1 - n0) / texelM);
  const data = new Uint8Array(width * height).fill(255);
  for (const d of list) {
    const r = Math.max(d[2], d[3]) + DWELLING_RANGE_M;
    const i0 = Math.max(0, Math.floor((d[0] - r - e0) / texelM));
    const i1 = Math.min(width - 1, Math.ceil((d[0] + r - e0) / texelM));
    const j0 = Math.max(0, Math.floor((d[1] - r - n0) / texelM));
    const j1 = Math.min(height - 1, Math.ceil((d[1] + r - n0) / texelM));
    for (let j = j0; j <= j1; j += 1) {
      const n = n0 + (j + 0.5) * texelM;
      for (let i = i0; i <= i1; i += 1) {
        const e = e0 + (i + 0.5) * texelM;
        const v = Math.max(0, Math.min(255, Math.round(128 + dwellingDistance(d, e, n) * (127 / DWELLING_RANGE_M))));
        const k = j * width + i;
        if (v < data[k]) data[k] = v;
      }
    }
  }
  const texture = new THREE.DataTexture(data, width, height, THREE.RedFormat, THREE.UnsignedByteType);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  // One byte a texel and rows of any width: the default 4-byte row alignment would read
  // past the buffer and the upload would fail black, which cuts every yard in the box.
  texture.unpackAlignment = 1;
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.name = 'yard-dwelling-cut';
  texture.needsUpdate = true;
  const box = new THREE.Vector4(e0, n0, 1 / (width * texelM), 1 / (height * texelM));
  return { texture, box, count: list.length, width, height, texelM };
}

/**
 * T-3527 — GROUND DRAWN ON ITS DAYS ONLY. The owner, 2026-11-08, of the 1812 camp seen
 * in mid-April with nobody in it, chose that the gathering's camps come and go with the
 * date: buildings.js hides a structure whose range says `drawn_only_within` on any other
 * day, and the ground its people wore goes with it. A camp ground record states the days
 * of each ring (`ground.interior_drawn_within`, parallel to its rings, null for every
 * day) and a trail its own (`drawn_within`). Those pieces are laid into the shared
 * surfaces like any other, so they cannot be hidden as meshes: each is drawn into one
 * index mask over the scene (1 m texels, nearest), its window's number in the byte, and
 * every yard surface drops its fragments where the mask names a window the date is
 * outside. A ring takes its feather with it; a trail its fringe and a little more. Where
 * an every-day trail runs through a dated piece the every-day trail keeps its ground, so
 * the south-bank path survives the camp path that joins it. No dated piece, no mask and
 * no cut compiled.
 */
const DATED_TEXEL_M = 1.0;
const DATED_TRAIL_MARGIN_M = 0.75;
const DATED_RING_MARGIN_M = 0.5;

const DATED_CUT = /* glsl */`
#ifdef YARD_DATED
  {
    vec2 yardDt = (vec2(vYardWorld.x, -vYardWorld.z) - uDatedBox.xy) * uDatedBox.zw;
    if (yardDt.x > 0.0 && yardDt.y > 0.0 && yardDt.x < 1.0 && yardDt.y < 1.0) {
      int yardWin = int(texture2D(uDated, yardDt).r * 255.0 + 0.5);
      if (yardWin > 0 && uDatedAway[yardWin - 1] > 0.5) discard;
    }
  }
#endif
`;

/** Whether `date` ('YYYY-MM-DD') falls in a window {from, to}; true for no date. */
export function onWindow(date, w) {
  if (!date || !w) return true;
  const d = String(date).slice(0, 10);
  return (!w.from || d >= w.from) && (!w.to || d <= w.to);
}

/** Every dated piece the records state: rings (with their feather) and trails. */
export function datedPiecesOf(records = []) {
  const out = [];
  for (const record of records) {
    const g = record?.ground ?? {};
    const rings = Array.isArray(g.interior_local_enu_m) ? g.interior_local_enu_m : [];
    const wins = Array.isArray(g.interior_drawn_within) ? g.interior_drawn_within : [];
    rings.forEach((ring, i) => {
      const w = wins[i];
      if (w && Array.isArray(ring) && ring.length >= 3) {
        out.push({ kind: 'ring', record: record.id, ring, reach: (g.feather_m ?? 0) + DATED_RING_MARGIN_M, window: w });
      }
    });
    for (const t of Array.isArray(g.trails) ? g.trails : []) {
      if (!Array.isArray(t.line_local_enu_m) || t.line_local_enu_m.length < 2) continue;
      const reach = trailProfile(t.form ?? 'tread', t.width_m ?? 0.8).offsets.at(-1);
      out.push({ kind: 'trail', record: record.id, id: t.id, line: t.line_local_enu_m,
        reach: reach + (t.drawn_within ? DATED_TRAIL_MARGIN_M : 0), window: t.drawn_within ?? null });
    }
  }
  return out;
}

function segDistance(e, n, a, b) {
  const dx = b[0] - a[0]; const dn = b[1] - a[1];
  const L2 = dx * dx + dn * dn;
  const t = L2 > 0 ? Math.max(0, Math.min(1, ((e - a[0]) * dx + (n - a[1]) * dn) / L2)) : 0;
  return Math.hypot(e - a[0] - t * dx, n - a[1] - t * dn);
}

/** The mask the dated cut reads: { texture, box, windows, away (Float32Array), count,
 *  width, height }, or null where nothing is dated. */
export function datedMask(records = [], problems = []) {
  const pieces = datedPiecesOf(records);
  const dated = pieces.filter((p) => p.window);
  if (!dated.length) return null;
  const keyOf = (w) => `${w.from ?? ''}|${w.to ?? ''}`;
  const windows = [];
  for (const p of dated) {
    const k = keyOf(p.window);
    if (!windows.some((w) => keyOf(w) === k)) windows.push({ from: p.window.from ?? '', to: p.window.to ?? '' });
  }
  if (windows.length > DATED_MAX) {
    problems.push(`yards: ${windows.length} dated windows, this layer draws ${DATED_MAX}; the rest are drawn every day`);
    windows.length = DATED_MAX;
  }
  const bboxOfPiece = (p) => {
    const pts = p.kind === 'ring' ? p.ring : p.line;
    let e0 = Infinity; let n0 = Infinity; let e1 = -Infinity; let n1 = -Infinity;
    for (const [e, n] of pts) { e0 = Math.min(e0, e); n0 = Math.min(n0, n); e1 = Math.max(e1, e); n1 = Math.max(n1, n); }
    return [e0 - p.reach, n0 - p.reach, e1 + p.reach, n1 + p.reach];
  };
  let E0 = Infinity; let N0 = Infinity; let E1 = -Infinity; let N1 = -Infinity;
  for (const p of dated) {
    const [a, b, c, d] = bboxOfPiece(p);
    E0 = Math.min(E0, a); N0 = Math.min(N0, b); E1 = Math.max(E1, c); N1 = Math.max(N1, d);
  }
  E0 = Math.floor(E0) - 1; N0 = Math.floor(N0) - 1;
  const width = Math.ceil((E1 - E0) / DATED_TEXEL_M) + 2;
  const height = Math.ceil((N1 - N0) / DATED_TEXEL_M) + 2;
  const data = new Uint8Array(width * height);
  const covers = (p, e, n) => {
    if (p.kind === 'ring') {
      return pointInPolygon(p.ring, e, n) || edgeDistance(p.ring, e, n) <= p.reach;
    }
    for (let i = 0; i + 1 < p.line.length; i += 1) if (segDistance(e, n, p.line[i], p.line[i + 1]) <= p.reach) return true;
    return false;
  };
  const visit = (p, fn) => {
    const [a, b, c, d] = bboxOfPiece(p);
    const i0 = Math.max(0, Math.floor((a - E0) / DATED_TEXEL_M)); const i1 = Math.min(width - 1, Math.ceil((c - E0) / DATED_TEXEL_M));
    const j0 = Math.max(0, Math.floor((b - N0) / DATED_TEXEL_M)); const j1 = Math.min(height - 1, Math.ceil((d - N0) / DATED_TEXEL_M));
    for (let j = j0; j <= j1; j += 1) {
      const n = N0 + (j + 0.5) * DATED_TEXEL_M;
      for (let i = i0; i <= i1; i += 1) {
        const e = E0 + (i + 0.5) * DATED_TEXEL_M;
        if (covers(p, e, n)) fn(j * width + i);
      }
    }
  };
  for (const p of dated) {
    const k = windows.findIndex((w) => keyOf(w) === keyOf(p.window));
    if (k < 0) continue;
    visit(p, (idx) => { data[idx] = k + 1; });
  }
  // Every-day trails keep their ground where a dated piece runs over them.
  const keep = pieces.filter((p) => p.kind === 'trail' && !p.window);
  for (const p of keep) {
    const [a, b, c, d] = bboxOfPiece(p);
    if (c < E0 || a > E1 || d < N0 || b > N1) continue;
    visit(p, (idx) => { data[idx] = 0; });
  }
  const texture = new THREE.DataTexture(data, width, height, THREE.RedFormat, THREE.UnsignedByteType);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.unpackAlignment = 1;
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.name = 'yard-dated-cut';
  texture.needsUpdate = true;
  const box = new THREE.Vector4(E0, N0, 1 / (width * DATED_TEXEL_M), 1 / (height * DATED_TEXEL_M));
  return { texture, box, windows, away: new Float32Array(DATED_MAX), count: dated.length, width, height, data };
}

/** A yard surface's material on the shared tiles (T-2013, T-2090). Set before
 *  `confidence.patch()`, which chains whatever `onBeforeCompile` it finds. */
function yardGround(mat, surface, tiles, dwell = null, dated = null, hold = null) {
  const tones = YARD_TONES[surface];
  if (dwell) mat.defines = { ...(mat.defines ?? {}), YARD_DWELLINGS: '' };
  if (dated) mat.defines = { ...(mat.defines ?? {}), YARD_DATED: '' };
  mat.onBeforeCompile = (shader) => {
    if (dwell) Object.assign(shader.uniforms, { uDwell: { value: dwell.texture }, uDwellBox: { value: dwell.box } });
    if (dated) Object.assign(shader.uniforms, dated.uniforms);
    Object.assign(shader.uniforms, hold ?? createHold());
    Object.assign(shader.uniforms, {
      uGrit: { value: tiles.grit.texture },
      uGritM: { value: GRIT_TILE_M },
      uGritMean: { value: tiles.grit.mean },
      uDirtLane: { value: linearTone(tones.lane) },
      uDirtRest: { value: linearTone(tones.rest) },
      ...swardUniforms(tiles.sward),
    });
    shader.vertexShader = `varying vec3 vYardWorld;\nvarying vec2 vYardUv;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n  vYardWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\n  vYardUv = uv;');
    shader.fragmentShader = `${surface === 'trodden_earth' ? EARTH_RELIEF : ''}${YARD_HEAD}\n${shader.fragmentShader}`
      .replace('#include <clipping_planes_fragment>', `${HOLD_CUT}\n#include <clipping_planes_fragment>`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${DWELLING_CUT}\n${DATED_CUT}`)
      .replace('#include <map_fragment>', YARD_FRAGMENT[surface])
      .replace('#include <normal_fragment_maps>', YARD_NORMAL);
  };
}

/** How big one tile of each surface is on the ground, in metres. */
const PERIOD_M = { worn_earth: 7.0, trodden_earth: 3.1, road_earth: 1.0, garden_bed: 1.8, dooryard_green: 2.4 };

/**
 * The three treatments, as the surfaces they are made of. `base` covers the
 * whole interior; `beds` and `path` are laid only where the geometry below
 * derives room for them, so a treatment with neither is simply its base.
 */
const TREATMENTS = {
  worn_earth: { base: 'worn_earth', fringe: [0.66, 0.86, 0.74], alpha: [0.96, 0.62] },
  trodden_earth: { base: 'trodden_earth', fringe: [0.80, 0.90, 0.84], alpha: [0.97, 0.78] },
  road_earth: { base: 'road_earth', fringe: [1, 1, 1], alpha: [1.0, 0.35] },
  dooryard_garden: {
    base: 'dooryard_green', beds: 'garden_bed', path: 'worn_earth',
    fringe: [1.0, 1.02, 0.94], alpha: [0.95, 0.72],
  },
};

/* -------------------------------------------------------------------------- */
/* laying one region                                                           */
/* -------------------------------------------------------------------------- */

/**
 * Grid `poly`, clip every cell to it, drape the result on the terrain and push
 * it into `buf`. `frame` gives the (origin, u axis) the texture is laid in;
 * `fringeOf` returns the 0..1 "how far inside the fence am I" of a point, which
 * the vertex colour carries.
 *
 * A cell whose clipped piece has any foot in the river mask is dropped whole —
 * the same refusal the fence itself makes, for the same reason: a yard marching
 * into the water would be a claim about a shoreline this layer knows nothing of.
 */
function layRegion(buf, poly, terrain, o) {
  const { frame, period, lift, level, tint, alpha, fringeOf, coverOf = null } = o;
  const b = bboxOf(poly);
  const e0 = Math.floor(b.minE / CELL_M) * CELL_M;
  const n0 = Math.floor(b.minN / CELL_M) * CELL_M;
  let cells = 0;
  for (let ce = e0; ce < b.maxE; ce += CELL_M) {
    for (let cn = n0; cn < b.maxN; cn += CELL_M) {
      const cell = clipToCell(poly, ce, ce + CELL_M, cn, cn + CELL_M);
      if (!cell) continue;
      let wet = false;
      const verts = cell.map(([e, n]) => {
        if (terrain.isWater?.(e, n)) wet = true;
        const de = e - frame.e;
        const dn = n - frame.n;
        // The texture's own frame: `u` along the region's long axis, so a bed's
        // drills run down the bed rather than across the town.
        const u = (de * frame.ux + dn * frame.un) / period;
        const v = (-de * frame.un + dn * frame.ux) / period;
        const f = fringeOf(e, n);
        return {
          x: e, y: terrain.surfaceHeight(e, n) + lift, z: -n, u, v,
          r: tint[0] + (1 - tint[0]) * f,
          g: tint[1] + (1 - tint[1]) * f,
          bl: tint[2] + (1 - tint[2]) * f,
          a: (alpha[1] + (alpha[0] - alpha[1]) * f) * (coverOf ? coverOf(e, n) : 1),
        };
      });
      if (wet) continue;
      // Ear-clipped rather than fanned. A cell that holds a REFLEX corner of the
      // interior — the Western Hotel's yard has one where it wraps the hotel's
      // own south-east corner, the Sauganash's has one at Carpenter's shop —
      // clips to an L, and a fan from vertex zero lays a triangle of dirt
      // outside the fence. There are only two such corners in the whole town and
      // they would each have cost about a square metre, which is exactly the
      // kind of thing that is easier to do right than to notice.
      for (const [a, b, c] of earClip(cell)) {
        for (const p of [verts[a], verts[b], verts[c]]) {
          buf.pos.push(p.x, p.y, p.z);
          if (buf.surface === 'trodden_earth') buf.uv.push(0, 0);
          else buf.uv.push(p.u, p.v);
          buf.col.push(p.r, p.g, p.bl, p.a);
          buf.conf.push(level);
        }
      }
      cells += 1;
    }
  }
  return cells;
}

/* -------------------------------------------------------------------------- */
/* deriving what a treatment covers                                            */
/* -------------------------------------------------------------------------- */

/**
 * The interiors an enclosure record encloses, with the treatment each carries.
 *
 * A record states the treatment in its own `ground.treatment`. WHERE the ground
 * is comes from one of two places and never from a guess:
 *
 *   * `ground.interior_local_enu_m` — an authored ring, which is what a yard
 *     whose fourth side is a BUILDING needs. The Western Hotel's yard is closed
 *     by the hotel and its stable, and the Sauganash's by the hotel and Philo
 *     Carpenter's shop; a fence line alone cannot say where that ground stops.
 *     T-0097 lets that field carry an ARRAY OF RINGS as well as one ring, because
 *     the ground a record covers is not always simply connected: the fort's apron
 *     is the band OUTSIDE its walls, which is a frame of four bands and not a
 *     disc, and a record that could only state one ring would have had to claim
 *     the parade inside the walls as well to say it.
 *   * otherwise every run whose own path CLOSES A RING is its own interior,
 *     which is what the pound and each of the fifteen garden plots already are.
 *     No new coordinate is authored for any of them.
 *
 * A record may also state `ground.fringe_ring_local_enu_m`: the ONE ring the
 * trampled-grass fringe is measured from, for a treatment whose interiors are
 * several. Without it each band would feather at its own four edges, drawing a
 * grassy seam along the wall and along every internal join — the opposite of
 * what the fort's plates show, which is bare earth right up to the pickets.
 */
function interiorsOf(record, problems) {
  const ground = record.ground ?? {};
  const treatment = ground.treatment ?? null;
  if (!treatment) return [];
  // T-3339: a record of worn trails lays ribbons (trailsOf), not an interior.
  if (Array.isArray(ground.trails)) return [];
  if (!TREATMENTS[treatment]) {
    problems.push(`yards: ${record.id} states ground treatment '${treatment}', which this `
      + 'layer does not build — no ground is laid inside that fence');
    return [];
  }
  const level = LEVEL[ground.confidence] ?? 1;
  // T-3320: a record may state its own feather width (`ground.feather_m`), for a
  // ground that has buildings close round it and cannot fade over the treatment's
  // own 22 m. Without it the treatment's width stands, as it always did.
  const featherM = Number.isFinite(ground.feather_m) && ground.feather_m > 0 ? ground.feather_m : null;
  // T-3339: how bare a worn yard is, 0..1 (absent: 1, as every ground was before).
  const wear = Number.isFinite(ground.wear) ? Math.min(1, Math.max(0, ground.wear)) : 1;
  const out = [];
  const authored = ground.interior_local_enu_m;
  // One ring is `[[e, n], ...]` and several are `[[[e, n], ...], ...]`, so the
  // depth of the first coordinate is what tells them apart — no flag, and a
  // record written before T-0097 reads exactly as it always did.
  const many = Array.isArray(authored) && Array.isArray(authored[0])
    && Array.isArray(authored[0][0]);
  const fringeRing = Array.isArray(ground.fringe_ring_local_enu_m)
    && ground.fringe_ring_local_enu_m.length >= 3
    ? ring(ground.fringe_ring_local_enu_m) : null;
  if (many) {
    authored.forEach((r, i) => {
      if (!Array.isArray(r) || r.length < 3) return;
      out.push({ id: `${record.id}__interior_${i}`, record: record.id, treatment, level,
        pts: ring(r), fringePts: fringeRing, featherM, wear });
    });
  } else if (Array.isArray(authored) && authored.length >= 3) {
    out.push({ id: `${record.id}__interior`, record: record.id, treatment, level,
      pts: ring(authored), fringePts: fringeRing, featherM, wear });
  } else {
    for (const run of record.runs ?? []) {
      if (!closes(run.path_local_enu_m)) continue;
      // T-3476: a run laid out as a garden of its own (the 1835 dooryard gardens) states
      // its walks, which are laid here, and its beds, which the gardens layer lays and
      // plants (data/gardens/1835.json): so the BED rule's four strips are not laid in it.
      const walks = Array.isArray(run.walks_local_enu_m)
        ? run.walks_local_enu_m.filter((r) => Array.isArray(r) && r.length >= 3).map(ring) : null;
      out.push({ id: `${record.id}__${run.id ?? out.length}`, record: record.id,
        treatment, level, pts: ring(run.path_local_enu_m),
        beds: run.garden ? [] : null, walks });
    }
  }
  if (!out.length) {
    problems.push(`yards: ${record.id} states a ground treatment and encloses nothing this `
      + 'layer can bound — no run closes a ring and the record authors no interior');
  }
  return out;
}

/** The gateway that stands on this interior's own boundary, or null. A record
 *  states a point rather than a run id, so the gate that belongs here is the one
 *  that is actually on this ring. */
function gateOf(record, pts) {
  let best = null;
  for (const o of record.openings ?? []) {
    const at = o.at_local_enu_m;
    if (!Array.isArray(at) || at.length < 2) continue;
    const d = edgeDistance(pts, at[0], at[1]);
    if (d < 1.0 && (!best || d < best.d)) best = { d, e: at[0], n: at[1], width: o.width_m ?? 1.07 };
  }
  return best;
}

/** The rectangle a region is laid in, as a ring — in the interior's own axes, so
 *  a bed and a path are stated in the frame the plot is stated in. */
function rectRing(frame, u0, u1, v0, v1) {
  const at = (u, v) => [
    frame.e + u * frame.ux - v * frame.un,
    frame.n + u * frame.un + v * frame.ux,
  ];
  return [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)];
}

/* -------------------------------------------------------------------------- */
/* the layer                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * @param {object} o records (the enclosure records) · terrain · confidence ·
 *                   problems · prebuilt (T-2711: `{ index, bin }` from
 *                   `fetchPrebuiltYards`, or a promise of it) · recordHashes
 *                   (the Map createEnclosures hashed the records into)
 * @returns {Promise<{group: THREE.Group, interiors: object[], census: object,
 *            suppressesSward: function, treatmentAt: function, dispose: function,
 *            prebuilt: object}>}
 *          async since T-2600: its surfaces are partitioned on the job pool
 */
export async function createFencedGround({
  records = [], terrain, confidence = null, problems = [], prebuilt = null, recordHashes = null, supportRegions = [],
  checkpoint = null,
} = {}) {
  const group = new THREE.Group();
  group.name = 'yard-ground';
  const out = {
    group,
    interiors: [],
    census: { interiors: 0, cells: 0, beds: 0, paths: 0, byTreatment: {} },
    suppressesSward: () => false,
    trailCover: () => 0,
    blocksTrees: () => false,
    treatmentAt: () => null,
    drawnBaseHeightAt: () => null,
    groundLiftAt: () => 0,
    setDate: () => 0,
    holdCut: () => 0,
    staticSupport: { regions: 0, triangles: 0, bytes: 0, disposed: false },
    dispose: () => {},
    /** T-2711: whether the surfaces came prebuilt, and if not, why not. */
    prebuilt: { used: false, why: prebuilt ? null : 'none offered' },
  };
  if (!terrain || !records.length) return out;

  for (const record of records) {
    for (const interior of interiorsOf(record, problems)) {
      interior.bbox = bboxOf(interior.pts);
      interior.gate = gateOf(record, interior.pts);
      interior.at = openestPoint(interior.pts, interior.bbox);
      out.interiors.push(interior);
    }
  }
  // T-3339: the worn trails some records carry, laid as ribbons below.
  const trailList = records.flatMap((record) => trailsOf(record, problems));
  if (!out.interiors.length && !trailList.length) return out;

  // T-2125: the feathered grounds, one per outer ring however many interiors
  // share it — each with its skirt (the ring pushed out by FEATHER_M, as one
  // quad per side) and the cover the drape and the sward both read.
  const feathers = new Map();
  for (const interior of out.interiors) {
    const width = interior.featherM ?? FEATHER_M[interior.treatment];
    const ring = interior.fringePts;
    if (!width || !ring) continue;
    let f = feathers.get(ring);
    if (f === undefined) {
      const outer = offsetConvexRing(ring, width);
      f = outer ? {
        ring, width, outer, bbox: bboxOf(outer), interior,
        // Each quad wound anticlockwise, as every interior is, so its
        // triangles face up and are not culled.
        skirt: ring.map((p, i) => {
          const q = [p, ring[(i + 1) % ring.length], outer[(i + 1) % ring.length], outer[i]];
          return signedArea2(q) > 0 ? q : q.reverse();
        }),
        // T-3339: a worn yard's `wear` thins the whole ground, its sward and its earth alike.
        cover: (interior.wear ?? 1) < 1
          ? (e, n) => interior.wear * featherCover(ring, width, e, n)
          : (e, n) => featherCover(ring, width, e, n),
        // T-3457: but the sward of a worn yard gives way to its shape, not its wear,
        // and thins out over a wider band than the earth shows (`WORN_SWARD_REACH`).
        sward: (interior.wear ?? 1) < 1
          ? (e, n) => Math.min(WORN_SWARD_MAX,
            WORN_SWARD_GAIN * swardFeather(ring, width * WORN_SWARD_REACH, e, n))
          : (e, n) => featherCover(ring, width, e, n),
      } : null;
      if (f && (interior.wear ?? 1) < 1) {
        const swardOuter = offsetConvexRing(ring, width * WORN_SWARD_REACH);
        if (swardOuter) { f.swardOuter = swardOuter; f.swardBbox = bboxOf(swardOuter); }
        else f.sward = f.cover;
      }
      if (!f) {
        problems.push(`yards: ${interior.record}'s outer ring is not convex — its ground is `
          + 'not feathered into the sward and stops at the ring');
      }
      feathers.set(ring, f);
    }
    if (f) interior.feather = f;
  }
  // An array, not the map's iterator: the sward asks this of every slot.
  const featherList = [...feathers.values()].filter(Boolean);
  const swardCells = swardGrid(out.interiors, featherList);
  const trailCells = trailGrid(trailList);
  /** T-3339: how worn the trails leave (e, n), 0..1 — the sward thins at that share. */
  out.trailCover = (e, n) => trailCells.coverAt(e, n);
  /** T-3339: a trail's trodden core, which no tree stands on. */
  out.blocksTrees = (e, n) => trailCells.coverAt(e, n) > 0.22;

  /** Is this point inside a fenced interior — the question `flora.js` asks
   *  through `main.js`'s block-list composition, and the question the smoke asks
   *  through `plantableAt`. Cheap rejection on the bounding box first: this runs
   *  once per lattice slot per frame rebuild.
   *
   *  T-2696: and only the interiors and feathers whose box reaches the point's
   *  cell are asked (`swardGrid`). Every one of them was walked for every slot,
   *  and it was the largest single cost of a spread pass's deal on the main
   *  thread at the throttled phone profile (a CPU profile of the turn put 3.4 s
   *  of its 7 s in here). `suppressesSwardScan` keeps the full walk, and
   *  `checkSwardGrid` holds the two to the same answer. */
  out.suppressesSward = (e, n) => {
    const cell = swardCells.at(e, n);
    if (cell && swardAnswer(cell.interiors, cell.feathers, e, n)) return true;
    return trailList.length ? trailCells.swardAt(e, n) > ditherHash(e, n) : false;
  };
  out.suppressesSwardScan = (e, n) => swardAnswer(out.interiors, featherList, e, n)
    || (trailList.length ? trailCells.swardScan(e, n) > ditherHash(e, n) : false);
  /** T-2696: `count` points over the yards' own boxes, the bucketed answer
   *  against the full walk. `differ` must be 0. */
  out.checkSwardGrid = (count = 20000) => {
    const boxes = [...out.interiors.map((i) => i.bbox), ...featherList.map((f) => f.swardBbox ?? f.bbox),
      ...trailList.map((t) => t.bbox)];
    let s = 0x2696;
    const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
    const res = { asked: 0, suppressed: 0, differ: 0, first: [] };
    for (let k = 0; k < count && boxes.length; k++) {
      const b = boxes[Math.floor(rnd() * boxes.length)];
      const e = b.minE - 3 + rnd() * (b.maxE - b.minE + 6);
      const n = b.minN - 3 + rnd() * (b.maxN - b.minN + 6);
      const got = out.suppressesSward(e, n);
      const want = out.suppressesSwardScan(e, n);
      res.asked++;
      if (want) res.suppressed++;
      if (got !== want) { res.differ++; if (res.first.length < 5) res.first.push({ e, n, got, want }); }
      const surface = out.treatmentAt(e, n), scan = treatment(out.interiors, e, n);
      if (surface !== scan) { res.differ++; if (res.first.length < 5) res.first.push({ e, n, surface, scan }); }
    }
    return res;
  };
  function swardAnswer(interiors, feathersOf, e, n) {
    for (const i of interiors) {
      const b = i.bbox;
      if (e < b.minE || e > b.maxE || n < b.minN || n > b.maxN) continue;
      if (pointInPolygon(i.pts, e, n)) {
        // T-2125: on a feathered ground the sward thins in at the share the
        // earth thins out, drawn per slot so the same slot always answers.
        return i.feather ? i.feather.sward(e, n) > ditherHash(e, n) : true;
      }
    }
    for (let k = 0; k < feathersOf.length; k++) {
      const f = feathersOf[k];
      const b = f.swardBbox ?? f.bbox;
      if (e < b.minE || e > b.maxE || n < b.minN || n > b.maxN) continue;
      if (pointInPolygon(f.swardOuter ?? f.outer, e, n) && !pointInPolygon(f.ring, e, n)) {
        return f.sward(e, n) > ditherHash(e, n);
      }
    }
    return false;
  }
  /** Which treatment covers this point, or null — so a gate can ask "is the
   *  ground here a working yard" rather than "is something drawn here". */
  // T-4325: every walking foot asks this. The sward grid already keeps
  // every yard touching the cell, in the same order as the full scan.
  const empty = [];
  out.treatmentAt = (e, n) => treatment(swardCells.at(e, n)?.interiors ?? empty, e, n);
  function treatment(interiors, e, n) {
    for (const i of interiors) {
      const b = i.bbox;
      if (e < b.minE || e > b.maxE || n < b.minN || n > b.maxN) continue;
      if (pointInPolygon(i.pts, e, n)) return i.treatment;
    }
    return null;
  }

  /** T-3491 (the owner: "their feet are sinked"): how far the drawn ground here stands above the heightfield: a yard's
   *  laid earth or a worn trail is draped a couple of centimetres up (LIFT_M,
   *  TRAIL_LIFT_M), and a figure stood on the heightfield sinks his soles into it. */
  // (made below, with the beds and walks laid higher still: T-3504)

  // T-2711: the five surfaces, prebuilt at publish, stand in for laying and
  // cutting them when they were built from exactly what this page read (THE
  // YARDS, PREBUILT, below). The interiors above are the page's own either way:
  // the sward and the gates ask them, and they cost almost nothing.
  let replay = null;
  if (prebuilt) {
    const offered = await prebuilt;
    out.prebuilt.why = await prebuiltYardsRefusal(offered, { terrain, recordHashes });
    if (!out.prebuilt.why) replay = offered;
  }

  // ---- geometry ---------------------------------------------------------- //

  const buffers = new Map();
  const bufFor = (surface) => {
    if (!buffers.has(surface)) buffers.set(surface, {
      surface, pos: new FloatPages(), uv: new FloatPages(), col: new FloatPages(), conf: new FloatPages(),
    });
    return buffers.get(surface);
  };

  // T-3504: the beds and walks laid above the yard's base, so a figure stands on them too
  // (groundLiftAt). Prebuilt, only the authored ones are known here (the generated are the build's).
  const raise = (ring, lift) => { if (ring?.length >= 3) swardCells.raise({ pts: ring, bbox: bboxOf(ring), lift }); };
  if (replay) {
    for (const interior of out.interiors) {
      const spec = TREATMENTS[interior.treatment];
      if (spec?.beds) for (const r of interior.beds ?? []) raise(r, LIFT_M.bed);
      if (spec?.path) for (const r of interior.walks ?? []) raise(r, LIFT_M.path);
    }
  }
  out.groundLiftAt = (e, n) => {
    let lift = out.treatmentAt(e, n) ? LIFT_M.base : 0;
    if (lift < TRAIL_LIFT_M && out.trailCover(e, n) > 0) lift = TRAIL_LIFT_M;
    for (const r of swardCells.at(e, n)?.raised ?? empty) {
      const b = r.bbox;
      if (r.lift <= lift || e < b.minE || e > b.maxE || n < b.minN || n > b.maxN) continue;
      if (pointInPolygon(r.pts, e, n)) lift = r.lift;
    }
    return lift;
  };

  // Prebuilt, nothing is laid here: the file's census is the build's.
  if (replay) Object.assign(out.census, structuredClone(replay.index.census));
  for (const interior of replay ? [] : out.interiors) {
    const pause = checkpoint?.();
    if (pause) await pause;
    const spec = TREATMENTS[interior.treatment];
    const pts = interior.pts;
    const b = interior.bbox;
    // The interior's own axes: `u` along its longer side. Every one of these
    // rings is rectilinear, so the bounding box IS the shape's frame and no
    // principal-axis fiction is needed.
    const wide = (b.maxE - b.minE) >= (b.maxN - b.minN);
    const frame = { e: b.minE, n: b.minN, ux: wide ? 1 : 0, un: wide ? 0 : 1 };
    const uLen = wide ? b.maxE - b.minE : b.maxN - b.minN;
    const vLen = wide ? b.maxN - b.minN : b.maxE - b.minE;
    const reach = FRINGE_M[interior.treatment] ?? 0.8;
    // The fringe is measured from the record's own outer ring where it states
    // one (T-0097) and from this interior's boundary otherwise — which is the
    // same answer for every record that has exactly one interior.
    const fringePts = interior.fringePts ?? pts;
    const fringeOf = (e, n) => Math.min(1, edgeDistance(fringePts, e, n) / reach);

    out.census.cells += layRegion(bufFor(spec.base), pts, terrain, {
      frame, period: PERIOD_M[spec.base], lift: LIFT_M.base, level: interior.level,
      tint: spec.fringe, alpha: spec.alpha, fringeOf, coverOf: interior.feather?.cover ?? null,
    });
    // T-2125: the skirt, laid once per feathered ground (by its first interior),
    // a quad per side of the ring, at the fringe's own tint and the cover's alpha.
    const feather = interior.feather;
    if (feather && feather.interior === interior) {
      for (const quad of feather.skirt) {
        out.census.cells += layRegion(bufFor(spec.base), quad, terrain, {
          frame, period: PERIOD_M[spec.base], lift: LIFT_M.base, level: interior.level,
          tint: spec.fringe, alpha: spec.alpha, fringeOf: () => 0, coverOf: feather.cover,
        });
      }
    }
    out.census.interiors += 1;
    out.census.byTreatment[interior.treatment] =
      (out.census.byTreatment[interior.treatment] ?? 0) + 1;

    // THE BEDS. Laid on the side of the plot AWAY from the gateway, because a
    // gate is where a person and a barrow come in and beds are what they come in
    // to; inset from the fence so a pale is not standing in a drill; capped at
    // four so one rule serves a 28 x 20 ft kitchen plot (which it fills) and a
    // hotel's back yard (where it makes a garden patch in the far corner rather
    // than ploughing the whole yard). Every bed is clipped to the interior on
    // the way in, so none of this can escape its own fence.
    if (spec.beds && interior.beds) {
      for (const authored of interior.beds) {
        const bed = clipRingToRing(authored, pts);
        if (!bed) continue;
        // the drills run down the bed's longest side
        out.census.cells += layRegion(bufFor(spec.beds), bed, terrain, {
          frame: longFrame(bed),
          period: PERIOD_M[spec.beds], lift: LIFT_M.bed,
          level: interior.level, tint: [1, 1, 1], alpha: [0.99, 0.99],
          fringeOf: () => 1,
        });
        out.census.beds += 1;
        raise(bed, LIFT_M.bed);
      }
    } else if (spec.beds) {
      const gate = interior.gate;
      const u0 = BED.inset;
      const u1 = Math.max(u0, uLen - BED.inset);
      const v0 = BED.inset;
      const v1 = Math.max(v0, vLen - BED.inset);
      const pitch = BED.width + BED.walk;
      const count = Math.min(BED.most, Math.floor((v1 - v0 + BED.walk) / pitch));
      if (count >= 1) {
        // Which end is "away from the gate", in each axis of the plot's frame.
        const gu = gate ? (gate.e - frame.e) * frame.ux + (gate.n - frame.n) * frame.un : 0;
        const gv = gate ? -(gate.e - frame.e) * frame.un + (gate.n - frame.n) * frame.ux : 0;
        const runLen = Math.min(BED.longest, u1 - u0);
        const bu0 = (gu > uLen / 2) ? u0 : u1 - runLen;
        const bv1 = (gv > vLen / 2) ? v0 + count * pitch - BED.walk : v1;
        for (let k = 0; k < count; k++) {
          const top = bv1 - k * pitch;
          const rect = rectRing(frame, bu0, bu0 + runLen, top - BED.width, top);
          const bed = clipRingToRing(rect, pts);
          if (!bed) continue;
          // The bed's own frame, so its drills run down its length.
          const bb = bboxOf(bed);
          const bedFrame = { e: bb.minE, n: bb.minN, ux: frame.ux, un: frame.un };
          out.census.cells += layRegion(bufFor(spec.beds), bed, terrain, {
            frame: bedFrame, period: PERIOD_M[spec.beds], lift: LIFT_M.bed,
            level: interior.level, tint: [1, 1, 1], alpha: [0.99, 0.99],
            fringeOf: () => 1,
          });
          out.census.beds += 1;
          raise(bed, LIFT_M.bed);
        }
      }
    }

    // THE PATH. From the gateway, straight in across the plot on the inward
    // normal of the side the gate stands on — the way a person walks to the
    // door. Derived from the record's own gateway and the ring it stands on;
    // nothing new is authored, and where a record states no gateway there is no
    // path, which is the honest answer rather than a path from nowhere.
    if (spec.path && interior.walks) {
      for (const authored of interior.walks) {
        const path = clipRingToRing(authored, pts);
        if (!path) continue;
        out.census.cells += layRegion(bufFor(spec.path), path, terrain, {
          frame: longFrame(path),
          period: PERIOD_M[spec.path] * 0.4, lift: LIFT_M.path, level: interior.level,
          tint: [1, 1, 1], alpha: [0.94, 0.94], fringeOf: () => 1,
        });
        out.census.paths += 1;
        raise(path, LIFT_M.path);
      }
    } else if (spec.path && interior.gate) {
      const g = interior.gate;
      const inward = inwardNormal(pts, g.e, g.n);
      if (inward) {
        const half = Math.max(0.4, (g.width ?? 1.07) * 0.42);
        const reachIn = Math.max(uLen, vLen);
        const px = -inward.n;
        const pn = inward.e;
        const rect = [
          [g.e + px * half, g.n + pn * half],
          [g.e + inward.e * reachIn + px * half, g.n + inward.n * reachIn + pn * half],
          [g.e + inward.e * reachIn - px * half, g.n + inward.n * reachIn - pn * half],
          [g.e - px * half, g.n - pn * half],
        ];
        const path = clipRingToRing(rect, pts);
        if (path) {
          const pb = bboxOf(path);
          out.census.cells += layRegion(bufFor(spec.path), path, terrain, {
            frame: { e: pb.minE, n: pb.minN, ux: inward.e, un: inward.n },
            period: PERIOD_M[spec.path] * 0.4, lift: LIFT_M.path, level: interior.level,
            tint: [1, 1, 1], alpha: [0.94, 0.94], fringeOf: () => 1,
          });
          out.census.paths += 1;
          raise(path, LIFT_M.path);
        }
      }
    }
  }

  // T-3339: the worn trails, laid into the same surfaces' buffers (no draw of their own).
  if (!replay && trailList.length) {
    out.census.trails = { trails: 0, metres: 0, quads: 0 };
    for (const trail of trailList) {
      const pause = checkpoint?.();
      if (pause) await pause;
      const spec = TREATMENTS[trail.treatment];
      out.census.trails.quads += layTrail(bufFor(spec.base), trail, terrain, spec);
      out.census.trails.trails += 1;
      out.census.trails.metres += Math.round(trail.length);
    }
  }

  // The two shared tiles, made once for the whole layer: the road's grit for the
  // earths and the bed, the grass grain for the green.
  const tiles = { grit: roadGrit(), sward: swardTexture() };
  const disposables = [tiles.grit.texture, tiles.sward];
  // T-3526: the earth is left out from under every dwelling a ground states.
  const dwell = dwellingMask(records);
  if (dwell) disposables.push(dwell.texture);
  out.census.dwellings = dwell
    ? { count: dwell.count, width: dwell.width, height: dwell.height, texelM: dwell.texelM }
    : null;
  out.dwellingCut = dwell;
  // T-3527: the ground drawn on its days only, and the date that says which.
  const dated = datedMask(records, problems);
  if (dated) {
    disposables.push(dated.texture);
    dated.uniforms = { uDated: { value: dated.texture }, uDatedBox: { value: dated.box }, uDatedAway: { value: dated.away } };
  }
  out.census.dated = dated ? { pieces: dated.count, windows: dated.windows.length, width: dated.width, height: dated.height } : null;
  out.datedCut = dated;
  // T-4579: the held interiors' footprints, left out of every surface (one set of uniforms shared)
  const hold = createHold();
  out.holdCut = (cuts) => holdBoxes(cuts, hold).uHoldN.value;
  /** Draw the dated ground for `date` ('YYYY-MM-DD'): returns how many windows are away. */
  out.setDate = (date) => {
    if (!dated) return 0;
    let away = 0;
    dated.windows.forEach((w, k) => { const a = onWindow(date, w) ? 0 : 1; dated.away[k] = a; away += a; });
    out.census.dated.away = away;
    return away;
  };
  const laid = [];
  for (const [surface, buf] of buffers) {
    if (!buf.pos.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.name = `yard-${surface}`;
    geo.setAttribute('position', new THREE.BufferAttribute(buf.pos.take(), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(buf.uv.take(), 2));
    // itemSize 4: three.js reads the fourth component as vertex alpha, which is
    // what carries the fringe out into the sward without a seam.
    geo.setAttribute('color', new THREE.BufferAttribute(buf.col.take(), 4));
    geo.setAttribute('_confidence', new THREE.BufferAttribute(buf.conf.take(), 1));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const { mat, map } = surfaceMaterial(surface, tiles, confidence, dwell, dated, hold);
    laid.push({ surface, geo, mat, map, mesh: spatialBatchAsync(geo, mat) });
  }
  if (replay) {
    // The same materials over the file's pieces, batched as spatialBatchAsync
    // batches the page's own (byte-equal: prebuild_layers.mjs --layer yards).
    for (const s of replay.index.surfaces) {
      const surface = s.name.replace(/^yard-/, '');
      const { mat, map } = surfaceMaterial(surface, tiles, confidence, dwell, dated, hold);
      laid.push({ surface, geo: null, mat, map, mesh: batchPieces(prebuiltPieces(s, replay.bin), mat) });
    }
    Object.assign(out.prebuilt, { used: true, why: null, build: replay.index.build, bytes: replay.index.bytes,
      surfaces: replay.index.surfaces.length });
    // The batches hold copies; the resolved promise must not keep the buffer alive.
    replay.bin = null;
    replay.index = null;
  }
  // T-2600: every surface's cells are cut on the job pool at once, and the
  // meshes join the group in the order they were laid, so the layer is the same.
  const meshes = await Promise.all(laid.map((l) => l.mesh));
  laid.forEach(({ surface, geo, mat, map }, i) => {
    const mesh = meshes[i];
    geo?.dispose();
    mesh.name = `yard-${surface}`;
    // A ground treatment lies ON the ground: it receives what the town casts
    // over it and casts nothing itself, which is also why it is not in the
    // furniture-shadow policy — there is nothing to take away at `light`.
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.renderOrder = surface === 'garden_bed' ? 2 : (surface === 'worn_earth' ? 1 : 0);
    group.add(mesh);
    disposables.push(mesh, mat);
    if (map) disposables.push(map);
  });
  group.userData.census = out.census;
  if (!group.children.length) {
    problems.push('yards: every fenced interior refused its ground — nothing is laid inside '
      + 'any fence in the town');
  }
  // Retain only declared small regions before normal coarse upload-release.
  const support = retainYardStaticSupport(group, supportRegions, problems);
  out.staticSupport = support.census;
  out.drawnBaseHeightAt = (e, n, recordId, regionId) => {
    const interior = out.interiors.find(item => item.record === recordId
      && pointInPolygon(item.pts, e, n));
    if (!interior || interior.treatment !== 'worn_earth') return null;
    return support.heightAt(e, n, recordId, regionId);
  };
  out.dispose = () => { support.dispose(); for (const d of disposables) d.dispose?.(); };
  return out;
}

/* -------------------------------------------------------------------------- */
/* THE YARDS, PREBUILT (T-2711)                                                */
/* -------------------------------------------------------------------------- */

/**
 * T-2711, the third piece of T-2705. Laying the five surfaces — every cell of
 * 1,155 interiors draped on the heightfield, its normals, and the cut into 40 m
 * pieces — is the same answer for every visitor. `tools/publish.sh` runs this
 * file's own createFencedGround in Node over enclosures.js's own records
 * (`tools/prebuild_layers.mjs --layer yards`, byte-equal to the page's batches
 * since T-2704) and writes `data/prebuilt/<year>/yards.{json,bin.gz}`: each
 * surface's pieces. The page then only batches them (`batchPieces`). The trade
 * is bytes for CPU: about 3.2 MB on the wire (docs/SITE-BUDGET.md § 4i).
 *
 * WHEN IT IS USED. Only when every one of these holds; otherwise the surfaces
 * are laid and cut in the browser exactly as before (the source tree always is):
 *   - the page carries a build stamp and the prebuild was written by the same
 *     publish (`index.build`), so the code that laid it is the page's own;
 *   - it is this scene's (`index.year`) and the format this page reads;
 *   - every enclosure record and the heightfield this page fetched hash
 *     (SHA-256) to what the index lists, and the page read no record it does
 *     not list: the yards were laid from exactly these records on this ground;
 *   - the buffer is the length the index says;
 *   - the visitor has not asked to save data and the browser does not rate the
 *     connection 3G or slower (`navigator.connection`, where there is one).
 * `tools/check_published.mjs` refuses a published prebuild whose inputs have
 * moved, so the page's check is the second line, as it is for the ground.
 */
export const PREBUILT_YARDS_FORMAT = 1;

/**
 * Fetch `data/prebuilt/<year>/yards.{json,bin}`, or say why not. Started by
 * main.js before the scene phase, so the download runs under it. Resolves
 * `{ index, bin }` or `{ why }`; it never rejects.
 */
export async function fetchPrebuiltYards({ dataBase, year, build }) {
  if (!dataBase || !year) return { why: 'no scene year to fetch yards for' };
  if (!build) return { why: 'this page carries no build stamp, so it lays its own yards (the source tree)' };
  // About 3.2 MB on the wire for a layout every phone can make for itself: a
  // trade a visitor saving data, or on a 3G or slower connection, should not make.
  const link = globalThis.navigator?.connection;
  if (link?.saveData || /(^|-)(2g|3g)$/.test(link?.effectiveType ?? '')) {
    return { why: `a ${link.saveData ? 'data-saving' : link.effectiveType} connection lays its own yards` };
  }
  // Ask only for what publish wrote (prebuilt-index.js), as the ground, base and
  // streets do. Imported here, not at the top: the node harnesses that load this file
  // as a data: URL never reach the fetch.
  const { prebuiltAbsent } = await import('./prebuilt-index.js');
  const absent = await prebuiltAbsent({ dataBase, year, build, layer: 'yards' });
  if (absent) return { why: `${absent}, so the page lays its own yards` };
  const base = new URL(`prebuilt/${year}/`, dataBase);
  try {
    const res = await fetch(new URL('yards.json', base));
    if (!res.ok) return { why: `no prebuilt yards (${res.status})` };
    const index = await res.json();
    if (index.format !== PREBUILT_YARDS_FORMAT) {
      return { why: `prebuilt yards format ${index.format}, this page reads ${PREBUILT_YARDS_FORMAT}` };
    }
    if (index.build !== build) return { why: `prebuilt by build ${index.build}, this page is build ${build}` };
    if (String(index.year) !== String(year)) return { why: `prebuilt for ${index.year}, this scene is ${year}` };
    let bin = await fetchPublishedAssetBytes(new URL(index.bin, base));
    // Gzipped twice on disk (prebuild_layers.mjs); a server that sent it with
    // Content-Encoding has inflated the outer pass, so read the magic bytes.
    const head = new Uint8Array(bin, 0, Math.min(2, bin.byteLength));
    if (index.encoding === 'gzip' && head[0] === 0x1f && head[1] === 0x8b) {
      if (typeof DecompressionStream !== 'function') return { why: 'this browser cannot inflate the prebuilt yards' };
      // On a pool worker, as the ground's is (jobs/inflate-kernel.js).
      const { runJob } = await import('./jobs/pool.js');
      const { bytes } = await runJob('inflateGzip', { bytes: new Uint8Array(bin), passes: index.passes ?? 1 },
        { transfer: [bin] });
      bin = bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
        ? bytes.buffer : bytes.slice().buffer;
    }
    if (bin.byteLength !== index.bytes) {
      return { why: `prebuilt yards buffer is ${bin.byteLength} bytes, its index says ${index.bytes}` };
    }
    return { index, bin };
  } catch (err) {
    return { why: `prebuilt yards did not load: ${err.message}` };
  }
}

/** Why `offered` may not stand for this page's yards, or null when it may. */
async function prebuiltYardsRefusal(offered, { terrain, recordHashes }) {
  const { index } = offered ?? {};
  if (!index) return offered?.why ?? 'none offered';
  if (!recordHashes) return 'the enclosure records were not hashed as they were read';
  const field = await terrain.heightfieldHashes?.();
  if (!field) return 'the heightfield was not hashed as it was read';
  const read = new Map([...recordHashes, ...field]);
  const built = index.inputs.files.filter((f) => f.path.startsWith('data/'));
  const moved = built.filter((f) => read.get(f.path) !== f.sha256).map((f) => f.path)
    .concat([...read.keys()].filter((p) => !built.some((f) => f.path === p)));
  if (moved.length) return `built from other records or another ground (${moved.slice(0, 3).join(', ')})`;
  return null;
}

/** One prebuilt surface's pieces: geometries over typed-array views of the buffer. */
function prebuiltPieces(surface, bin) {
  const view = (type, offset, byteLength) => new globalThis[type](bin, offset,
    byteLength / globalThis[type].BYTES_PER_ELEMENT);
  return surface.pieces.map(([arrays, ix]) => {
    const geo = new THREE.BufferGeometry();
    if (ix) geo.setIndex(new THREE.BufferAttribute(view(...ix), 1));
    surface.attributes.forEach((a, i) => {
      geo.setAttribute(a.name, new THREE.BufferAttribute(view(a.type, ...arrays[i]), a.itemSize, a.normalized));
    });
    return geo;
  });
}

/* -------------------------------------------------------------------------- */
/* helpers used above                                                          */
/* -------------------------------------------------------------------------- */

/** One surface's material: the shared tiles, the bed's drills, the confidence
 *  patch and this layer's own program. The same whether the surface was laid
 *  here or came prebuilt (T-2711). */
function surfaceMaterial(surface, tiles, confidence, dwell = null, dated = null, hold = null) {
  // Every surface draws the shared tiles (T-2013, T-2090); only the bed keeps
  // a canvas, for its drills.
  const map = surface === 'garden_bed' ? bedTexture() : null;
  const mat = new THREE.MeshStandardMaterial({
    map,
    vertexColors: true,
    transparent: true,
    alphaTest: 0.02,
    depthWrite: false,
    roughness: 1,
    metalness: 0,
    polygonOffset: true,
    // The road ribbon's own offset, and for the road's own reason: a surface
    // draped on the terrain it is drawn against loses the depth test in
    // patches once precision has degraded, and one unit is nothing at that
    // range. The vertices are untouched — the drape is the terrain's.
    polygonOffsetFactor: -8,
    polygonOffsetUnits: -32,
  });
  mat.name = `yard-${surface}`;
  yardGround(mat, surface, tiles, dwell, dated, hold);
  // T-4161: bare yard earth holds standing water in the rain (rain-wet.js); green does not.
  if (surface !== 'dooryard_green') puddleGround(mat);
  confidence?.patch(mat);
  // This layer's own program, for the reason enclosures.js records at length:
  // `customProgramCacheKey` defaults to the SOURCE TEXT of `onBeforeCompile`,
  // which every material `confidence.patch()` touches shares, so two patched
  // materials that agree on their other program parameters share a compiled
  // program and one of them is drawn by the other's shader.
  mat.customProgramCacheKey = () => `chicago4d-yard-${surface}${dwell ? '-dwellings' : ''}${dated ? '-dated' : ''}`;
  return { mat, map };
}

/** Clip one convex ring to another (possibly L-shaped) ring, by gridding the
 *  first against the second's cells. Used for a bed and a path, both of which
 *  are rectangles that must not escape the interior they were derived inside.
 *  Returns the intersection as a ring, or null if there is none. */
function clipRingToRing(rect, poly) {
  // The rectangle is clipped by every one of the interior's own edge lines,
  // keeping the side the interior's interior is on. For a convex interior that
  // is exact; for an L it is CONSERVATIVE — it keeps the largest convex piece —
  // and a conservative bed is a bed that stays inside its fence, which is the
  // property that matters here.
  let p = rect;
  const ccw = area2(poly) > 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[j];
    const b = poly[i];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9) continue;
    const keep = [];
    const side = (q) => {
      const s = dx * (q[1] - a[1]) - dy * (q[0] - a[0]);
      return ccw ? s : -s;
    };
    for (let m = 0, k = p.length - 1; m < p.length; k = m++) {
      const s0 = side(p[k]);
      const s1 = side(p[m]);
      if ((s0 >= -1e-9) !== (s1 >= -1e-9)) {
        const t = s0 / ((s0 - s1) || 1);
        keep.push([p[k][0] + (p[m][0] - p[k][0]) * t, p[k][1] + (p[m][1] - p[k][1]) * t]);
      }
      if (s1 >= -1e-9) keep.push(p[m]);
    }
    p = keep;
    if (p.length < 3) return null;
  }
  return p.length >= 3 ? p : null;
}

/**
 * The openest point in a ring — the sampled point inside it that is farthest
 * from any of its edges.
 *
 * A CENTROID WILL NOT DO, and the Western Hotel's yard is why: its interior is
 * an L wrapped round the hotel's own south-east corner, and the average of its
 * six corners lands INSIDE THE HOTEL. Anything that wants one point that stands
 * for a yard — a gate probing "what is the ground here", a proof frame standing
 * in it — needs a point that is actually in the yard and not near a fence.
 */
function openestPoint(pts, box) {
  const step = Math.max(0.25,
    Math.min(box.maxE - box.minE, box.maxN - box.minN) / 12);
  let best = null;
  for (let e = box.minE + step / 2; e < box.maxE; e += step) {
    for (let n = box.minN + step / 2; n < box.maxN; n += step) {
      if (!pointInPolygon(pts, e, n)) continue;
      const d = edgeDistance(pts, e, n);
      if (!best || d > best.d) best = { d, e, n };
    }
  }
  return best ? [best.e, best.n] : [(box.minE + box.maxE) / 2, (box.minN + box.maxN) / 2];
}

/** The unit vector pointing INTO the polygon from a point on its boundary. */
function inwardNormal(pts, e, n) {
  let best = null;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[j];
    const b = pts[i];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy || 1;
    let t = ((e - a[0]) * dx + (n - a[1]) * dy) / len2;
    t = Math.min(Math.max(t, 0), 1);
    const d = Math.hypot(a[0] + dx * t - e, a[1] + dy * t - n);
    if (!best || d < best.d) {
      const len = Math.sqrt(len2);
      best = { d, e: -dy / len, n: dx / len };
    }
  }
  if (!best) return null;
  // Whichever of the two normals steps inside. A step of a tenth of a metre is
  // well inside every plot here and well outside the numerical noise.
  if (pointInPolygon(pts, e + best.e * 0.1, n + best.n * 0.1)) return { e: best.e, n: best.n };
  if (pointInPolygon(pts, e - best.e * 0.1, n - best.n * 0.1)) return { e: -best.e, n: -best.n };
  return null;
}
