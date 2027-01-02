// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * town-crowd-1871.js — T-4141: the 1871 city's people on its streets before the fire, for the crowd
 * layer (crowd.js).
 *
 * The owner's walkthrough, 2026-12-11: at 16:00 on Sunday 8 October a fixed camera on State Street
 * saw one or two people in four seconds, and Dearborn, Randolph and Madison looked the same; "a
 * Sunday is quieter than a weekday, but downtown still had churchgoers, strollers, hacks and horse
 * cars". The carded town (data/humans/inside_1871.json) is a few thousand households spread over the
 * whole city, each out on its own street at its hours (human-days.js), so the business streets, where
 * almost nobody lived, stood empty at every hour. This hands the crowd layer, which draws the far
 * town as one instanced body per dress and cards beyond (T-3555), the passers-by of the city's
 * streets, in the day's `outdoors` shape, as fire-crowd.js hands it the fire night's:
 *
 *   DOWN TOWN   (DOWNTOWN: the business district south of the river, Market Street to Michigan
 *               Avenue, the river to Van Buren Street) the most: a Sunday's churchgoers going to and
 *               from the morning and evening services and the afternoon's strollers; a working day's
 *               clerks, shoppers and errands, more of them;
 *   ELSEWHERE   OUTSIDE of that, the residential streets' own few passing along them (their
 *               residents are the day's own, human-days.js, out at their doors and walks).
 *
 * How many is a function of the hour and of the day (SUNDAY, WEEKDAY: people a metre of street, both
 * walks together, read between the hours given). Each person walks a stretch of their street (PATH_M)
 * one way, on the walk on their right, at a stroll or an errand's pace, and begins it again (crowd.js
 * `placeRoute`); each stretch begins and ends at a building's own door (`doors`, street-doors-1871.js:
 * out of a front, across the walk, or the street, and in at another), so nobody appears or vanishes in
 * the open street. Where a street has no door at one end they go out and come back; with none at
 * either (a park, the lake front, open lots) they walk round, up one walk and down the other. A walker who comes near the visitor is
 * made a whole figure walking on (crowd-walkers.js), as the fire night's are.
 *
 * WHAT IT COSTS. Nothing past the crowd layer's own caps (CAPS[tier]: the nearest first, the town's
 * carded people and these together); a lighter detail draws a share of them (TIER_SHARE), never none,
 * so a phone still sees a street with people on it. No crowd here while a fire time is set (the fire
 * night's crowd, fire-crowd.js, is the street's then) or after the fire (after-fire.js).
 *
 * Pure: no three.js, no DOM. Reconstructed throughout (liberty L-1871-street-crowd-4141): how many
 * walked each street at each hour, who, and where, is a seeded draw bounded by the day's own shape
 * (the Sunday routines of inside_1871.json: church in the morning, dinner, the afternoon walk out,
 * the evening service); no source counts the 1871 streets' passers-by.
 */
import { streetChains, alongChain, stretch, withEnds, toPath, seeded, hash01, ENDS_M } from './fire-crowd.js';
import { layWay, REACH_M, SET_BACK_M, DOOR_FADE_M } from './street-doors-1871.js';
import { partyFormation, PARTY } from './group-pace.js';
import { glanceOf, alike } from './crowd-glance.js';

/** The business district (local east/north metres): Market Street to Michigan Avenue, the river to Van Buren. */
export const DOWNTOWN = Object.freeze({ e0: 60, e1: 1140, n0: -1110, n1: 10, fringe_m: 80 });
/** Streets outside the business district carry this share of its passers-by. */
export const OUTSIDE = 0.22;
/**
 * People a metre of street (both walks) down town, by the hour [hour, density], read between: a
 * Sunday, and any other day. Sunday: the morning service's churchgoers about half past nine and
 * after noon, the afternoon's walk out, the evening service about half past seven.
 */
export const SUNDAY = Object.freeze([[0, 0.012], [5, 0.012], [7.5, 0.06], [9.25, 0.22], [10.75, 0.08], [12.25, 0.22],
  [13.5, 0.12], [14.75, 0.26], [15.75, 0.34], [17.5, 0.32], [18.5, 0.16], [19.5, 0.2], [21, 0.08], [23, 0.016], [24, 0.012]]
  .map((x) => Object.freeze(x)));
export const WEEKDAY = Object.freeze([[0, 0.016], [5, 0.02], [6.5, 0.12], [8, 0.4], [10, 0.44], [12.5, 0.54], [14, 0.48],
  [17.5, 0.52], [18.75, 0.3], [20.5, 0.14], [22.5, 0.04], [24, 0.016]].map((x) => Object.freeze(x)));
/** The most people a metre of street holds (both tables' largest): the seeded draw's ceiling. */
export const DENSITY_MAX = Math.max(...SUNDAY.map((x) => x[1]), ...WEEKDAY.map((x) => x[1]));
/** Of a street's people, how many each detail draws (people are core: fewer, never none). */
export const TIER_SHARE = Object.freeze({ full: 1, balanced: 0.8, light: 0.6 });
/** A person's stretch of street (m): walked one way, then begun again. */
export const PATH_M = Object.freeze([120, 300]);
/** Paces (m/s): a Sunday stroll, and an errand's walk. */
export const PACES = Object.freeze({ stroll: Object.freeze([0.95, 1.3]), errand: Object.freeze([1.25, 1.6]) });
/** Of a Sunday's people, the share strolling (the rest going somewhere: to church, home, calling). */
export const SUNDAY_STROLL = 0.6;
/** A stretch is read for a railway across it every RAIL_STEP_M, and stops RAIL_SHORT_M short of one (m). */
export const RAIL_STEP_M = 2;
/** The railway is asked first whether its clearance reaches a cell this size (m), then point by point in it. */
export const RAIL_CELL_M = 4;
export const RAIL_SHORT_M = 6;
/** How many people's stretches are kept between quarter hours (the same person keeps their stretch's points). */
export const PATHS_KEPT = 20000;
/** The eye moved less than this (m), at the same quarter hour: the crowd read last is the crowd. */
export const MEMO_M = 8;
const CHILD = /^child_/;
const SALT = Object.freeze({ keep: 21, s: 22, len: 23, way: 24, who: 25, kind: 26, pace: 27, lane: 28, party: 29, phase: 30, member: 40 });

/**
 * PARTIES (T-4322, People H37, "make groups respond to one another"; the open item after #3171).
 * Everyone on these streets walked alone: no family on its way to church, no two friends out for
 * the Sunday walk, nobody keeping pace with anybody. Now a draw sends some out as a party of two
 * to four on one stretch between the same two doors, [size, share] by what they are out for: on a
 * Sunday the strollers most often in company and the churchgoers often as a family, on a working
 * day most going about their errands alone. A party stands on the walk as group-pace.js
 * `partyFormation` has it (as many abreast as the walk has room for, the rest in a rank behind),
 * each on their own lane at their own place across the walk, and goes in and out of its doors in
 * single file; crowd.js keeps them at one pace (group-pace.js `partySpeeds`). The town has as many
 * people out as before: the people a metre (SUNDAY, WEEKDAY) count every member, so a draw keeps a
 * party where it kept a person, PARTY_MEAN times less often. Reconstructed (L-1871-street-crowd-4141).
 */
export const PARTY_SIZES = Object.freeze({
  stroll: Object.freeze([[1, 0.38], [2, 0.34], [3, 0.16], [4, 0.12]]),
  church: Object.freeze([[1, 0.5], [2, 0.3], [3, 0.12], [4, 0.08]]),
  errand: Object.freeze([[1, 0.78], [2, 0.16], [3, 0.05], [4, 0.01]]),
});
/**
 * T-4740: draws again for anyone a glance would take for somebody else on the same walk. The
 * people of different parties on one side of a street are on it together for as much of their way as
 * their stretches share (ALIKE_SHARE_M or more), and pass and overtake one another there, so each is
 * dealt another townsperson's dress while it is alike to one of theirs (crowd-glance.js), up to
 * ALIKE_REDRAW times, and then takes the draw that shares the least way with its double.
 */
export const ALIKE_REDRAW = 24;
export const ALIKE_SHARE_M = 12;
const meanOf = (t) => t.reduce((m, [n, w]) => m + n * w, 0);
/** How many a party has on average, a Sunday and any other day (every party drawn counts as this many people). */
export const PARTY_MEAN = Object.freeze({
  sunday: SUNDAY_STROLL * meanOf(PARTY_SIZES.stroll) + (1 - SUNDAY_STROLL) * meanOf(PARTY_SIZES.church),
  weekday: meanOf(PARTY_SIZES.errand),
});
/** T-4322, round 12: draws again for a party member whose body another of the party wears. */
export const PARTY_REDRAW = 8;
/** How many go out together, for a draw `r` (0-1) of the sizes of `table`. Pure. */
export function partySize(r, table) {
  let acc = 0;
  for (const [n, w] of table) { acc += w; if (r < acc) return n; }
  return table.at(-1)[0];
}

/**
 * WHAT STANDS ON THE WALKS. Kevin, 2026-12-14, of the trailer's 1871 evening at the Green Room: "the
 * guy's shoulder penetrate a wall". A walker kept a straight lane down the walk, and McVicker's iron
 * colonnade stands on Madison Street's walk 2 m out from the theatre, so the lane ran through its
 * columns. Now a lane steps aside round anything standing on the walk (`aroundPosts`): a landmark's
 * porch columns at the ground (`porchPosts`, the generator's own placing, landmark_1871.py porch)
 * and the street furniture laid on the walk (street-furniture.js records: lamps, posts, poles, the
 * goods set out), each a post of radius `r`. The step aside keeps a body's half-width (POST_CLEAR_M)
 * off the post's face, held POST_HOLD_M either side of it and eased over POST_RAMP_M, posts nearer
 * than POST_JOIN_M along the lane passed in one step (a colonnade is walked past, not wove through),
 * and never off the walk: toward the building if the kerb side has no room, else toward the kerb.
 */
export const POST_CLEAR_M = 0.38;
export const POST_HOLD_M = 0.7;
export const POST_RAMP_M = 1.8;
export const POST_JOIN_M = 3.6;
/** The radius of what stands on a walk, by street-furniture kind (m); kinds not listed lie flat. */
export const POST_R = Object.freeze({ gas_lamp: 0.15, utility_pole: 0.18, hitching_post: 0.1, barber_pole: 0.12,
  carriage_block: 0.45, fire_alarm_box: 0.2, fire_hydrant: 0.2, packing_case: 0.55, barrel: 0.35, crate: 0.44, sack: 0.35 });

/**
 * The columns of every landmark's porch that stand on the ground ([{ e, n, r }]), from the scene's
 * sidecars: as landmark_1871.py `porch` places them (`columns` evenly from s0 + 0.1 + r to
 * s1 - 0.1 - r, `depth` - 0.1 - r out of the block's face), turned into local E/N by the record's
 * placement (house-barriers.js's compass turn). A porch raised off the ground (z0 over 1 m) is a
 * balcony and is left.
 */
export function porchPosts(sidecars) {
  const out = [];
  for (const sc of sidecars ?? []) {
    const comp = sc?.attributes?.composition?.value, pl = sc?.placement;
    if (!Array.isArray(comp?.porches) || !comp.porches.length || !Array.isArray(comp.blocks) || !pl) continue;
    if (!Number.isFinite(pl.local_e) || !Number.isFinite(pl.local_n)) continue;
    const th = ((pl.rotation_deg ?? 0) * Math.PI) / 180, cs = Math.cos(th), sn = Math.sin(th);
    for (const p of comp.porches) {
      const count = p.columns ?? 4, box = comp.blocks[p.block ?? 0]?.box;
      if (!(count > 0) || (p.z0 ?? 0) > 1 || !Array.isArray(box) || box.length !== 4) continue;
      const [x0, y0, x1, y1] = box;
      const fr = p.face === 'S' ? [x0, y0, 1, 0, 0, -1] : p.face === 'N' ? [x1, y1, -1, 0, 0, 1]
        : p.face === 'E' ? [x1, y0, 0, 1, 1, 0] : [x0, y1, 0, -1, -1, 0];
      const cr = p.column_r ?? 0.25, d = (p.depth ?? 0) - 0.1 - cr;
      if (!(d > 0)) continue;
      for (let i = 0; i < count; i++) {
        const s = p.s0 + 0.1 + cr + (p.s1 - p.s0 - 0.2 - 2 * cr) * i / Math.max(1, count - 1);
        const u = fr[0] + fr[2] * s + fr[4] * d, v = fr[1] + fr[3] * s + fr[5] * d;
        out.push({ e: pl.local_e + u * cs + v * sn, n: pl.local_n - u * sn + v * cs, r: cr * 1.3 });
      }
    }
  }
  return out;
}

/** The street furniture standing on a walk, as posts ([{ e, n, r }]). */
export function furniturePosts(records) {
  const out = [];
  for (const f of records ?? []) {
    const r = POST_R[f?.kind];
    // The renderer supplies kind_defaults.place = 'front' for storefront goods.
    if (r && (f.place == null || f.place === 'walk' || f.place === 'front') && Number.isFinite(f.e) && Number.isFinite(f.n)) out.push({ e: f.e, n: f.n, r });
  }
  return out;
}

// Exact cell keys without a fresh string per post lookup. Keep a string
// fallback for coordinates outside the ordinary scene range.
const postCell = (i, j) => Math.abs(i) < 65536 && Math.abs(j) < 65536 ? i * 131072 + j : `${i},${j}`;

/** Posts filed on a grid of `cell` m, for `aroundPosts`. */
export function postGrid(posts, cell = 8) {
  const cells = new Map();
  for (const p of posts ?? []) {
    const k = postCell(Math.floor(p.e / cell), Math.floor(p.n / cell));
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(p);
  }
  return { cell, cells, count: posts?.length ?? 0 };
}

// T-4337: query only the bays beside this walker. Their right shoulder faces the
// buildings. Reject a turn across the walk, the back of a shop, a doorway and
// the pinch points where people are already bending round a crate or post.
export function windowFinder(windows, posts) {
  const { cells, cell } = postGrid(windows);
  return ({ e, n, heading }) => {
    const h = heading * Math.PI / 180, de = Math.sin(h), dn = Math.cos(h);
    const i = Math.floor(e / cell), j = Math.floor(n / cell);
    let best = null, dist = Infinity;
    for (let x = i - 1; x <= i + 1; x++) for (let y = j - 1; y <= j + 1; y++) {
      const key = postCell(x, y);
      for (const p of posts?.cells.get(key) ?? []) {
        if ((p.e - e) ** 2 + (p.n - n) ** 2 < (p.r + 0.85) ** 2) return null;
      }
      for (const w of cells.get(key) ?? []) {
        if (de * w.on - dn * w.oe < 0.92) continue;
        const dx = e - w.e, dy = n - w.n;
        const out = dx * w.oe + dy * w.on, along = dx * w.on - dy * w.oe;
        if (out < 0.85 || out > 2.8 || Math.abs(along) > w.half - 0.2) continue;
        if (out < dist) { best = w; dist = out; }
      }
    }
    return best;
  };
}

// The short turns between the building front and the lane cross the walk.
// Find a clear opening before laying the lane, moving inward along the same block.
function clearEnd(c, s, dir, inward, grid) {
  if (!grid?.count) return s;
  const curb = c.width / 2, depth = Math.max(0.5, c.walk) + ENDS_M;
  const pad = depth / 2 + POST_CLEAR_M + 0.6, C = grid.cell;
  for (let step = 0; step <= 6; step += 0.5) {
    const at = s + step * inward;
    const [e, n, de, dn] = alongChain(c, at);
    const me = e + dn * dir * (curb + depth / 2), mn = n - de * dir * (curb + depth / 2);
    let blocked = false;
    for (let i = Math.floor((me - pad) / C); i <= Math.floor((me + pad) / C); i++) {
      for (let j = Math.floor((mn - pad) / C); j <= Math.floor((mn + pad) / C); j++) {
        for (const p of grid.cells.get(postCell(i, j)) ?? []) {
          const x = p.e - me, y = p.n - mn, r = p.r + POST_CLEAR_M;
          if (Math.abs(x * de + y * dn) < r && Math.abs(x * dn - y * de) < depth / 2 + r) blocked = true;
        }
      }
    }
    if (!blocked) return at;
  }
  return null;
}

/** Whether a body walks straight from `p` to `q` clear of every post (a door's way to the walk, or across the street). */
export function laneOpen(p, q, grid) {
  if (!grid?.count) return true;
  const de = q[0] - p[0], dn = q[1] - p[1], L2 = de * de + dn * dn, C = grid.cell, pad = POST_CLEAR_M + 0.6;
  for (let i = Math.floor((Math.min(p[0], q[0]) - pad) / C); i <= Math.floor((Math.max(p[0], q[0]) + pad) / C); i++) {
    for (let j = Math.floor((Math.min(p[1], q[1]) - pad) / C); j <= Math.floor((Math.max(p[1], q[1]) + pad) / C); j++) {
      for (const x of grid.cells.get(postCell(i, j)) ?? []) {
        const t = L2 > 0 ? Math.max(0, Math.min(1, ((x.e - p[0]) * de + (x.n - p[1]) * dn) / L2)) : 0;
        if (Math.hypot(p[0] + de * t - x.e, p[1] + dn * t - x.n) < x.r + POST_CLEAR_M) return false;
      }
    }
  }
  return true;
}

/**
 * A lane ([[e, n], ...]) stepped aside round the posts it would walk through. `lo` and `hi` bound
 * the step to its right (+, toward the building line, as a walker on the right-hand walk has it)
 * or left (-): the walk's edges less a body's half-width, from the lane's own offset. Returns the
 * lane itself when nothing stands in it. Pure.
 */
export function aroundPosts(lane, grid, lo = -Infinity, hi = Infinity) {
  if (!grid?.count || !Array.isArray(lane) || lane.length < 2) return lane;
  return stepLane(lane, postSteps(lane, grid, lo, hi), 0);
}

const lengthsOf = (lane) => {
  const cum = [0];
  for (let i = 1; i < lane.length; i++) cum.push(cum[i - 1] + Math.hypot(lane[i][0] - lane[i - 1][0], lane[i][1] - lane[i - 1][1]));
  return cum;
};
/**
 * The steps aside a lane takes round the posts on it: [{ s0, s1, d }] (m along it, m to its right).
 * `half` (T-4740): half the width of those walking it abreast: they pass a post on one side of it
 * together, as far off it as one alone; where the walk has no room for that, the step is a `pinch`,
 * which they go through one behind another, on the line one alone would take. Pure.
 */
export function postSteps(lane, grid, lo = -Infinity, hi = Infinity, half = 0) {
  const cum = lengthsOf(lane);
  if (!grid?.count || !(cum.at(-1) > 0)) return [];
  const need = [], seen = new Set(), C = grid.cell, pad = POST_CLEAR_M + 0.6 + half;
  for (let i = 1; i < lane.length; i++) {
    const [ae, an] = lane[i - 1], [be, bn] = lane[i], L = cum[i] - cum[i - 1];
    if (!(L > 0)) continue;
    const ue = (be - ae) / L, un = (bn - an) / L;
    for (let ci = Math.floor((Math.min(ae, be) - pad) / C); ci <= Math.floor((Math.max(ae, be) + pad) / C); ci++) {
      for (let cj = Math.floor((Math.min(an, bn) - pad) / C); cj <= Math.floor((Math.max(an, bn) + pad) / C); cj++) {
        for (const p of grid.cells.get(postCell(ci, cj)) ?? []) {
          if (seen.has(p)) continue;
          const t = (p.e - ae) * ue + (p.n - an) * un;
          if (t < -0.01 || t > L + 0.01) continue;
          const q = (p.e - ae) * un - (p.n - an) * ue;          // the post's offset to the lane's right
          const reach = POST_CLEAR_M + p.r + half;
          if (Math.abs(q) >= reach) continue;
          seen.add(p);
          // Away from the post; the other side if the walk has no room there; else as far as it has.
          const away = q > 0 ? q - reach : q + reach, past = q > 0 ? q + reach : q - reach;
          const d = away >= lo && away <= hi ? away : past >= lo && past <= hi ? past : Math.max(lo, Math.min(hi, away));
          need.push({ s: cum[i - 1] + t, d, q, reach });
        }
      }
    }
  }
  if (!need.length) return [];
  need.sort((a, b) => a.s - b.s);
  const groups = [];
  for (const x of need) {
    const g = groups.at(-1);
    if (g && x.s - g.s1 <= POST_JOIN_M) { g.s1 = x.s; if (Math.abs(x.d) > Math.abs(g.d)) g.d = x.d; g.of.push(x); }
    else groups.push({ s0: x.s, s1: x.s, d: x.d, of: [x] });
  }
  if (half > 0) {
    let alone = null;
    for (const g of groups) {
      if (g.of.every((x) => Math.abs(x.q - g.d) >= x.reach - 1e-6)) continue;
      alone ??= postSteps(lane, grid, lo - half, hi + half);
      g.pinch = true; g.d = 0;
      for (const o of alone) if (o.s1 >= g.s0 - POST_JOIN_M && o.s0 <= g.s1 + POST_JOIN_M && Math.abs(o.d) > Math.abs(g.d)) g.d = o.d;
    }
  }
  return groups;
}
/** `lane` stepped aside by `groups` (postSteps), for one walking `across` m to the right of the line they were found on. Pure. */
export function stepLane(lane, groups, across = 0) {
  if (!groups.length) return lane;
  const cum = lengthsOf(lane), total = cum.at(-1);
  const f = (s) => {
    let v = 0;
    for (const g of groups) {
      const d = g.pinch ? g.d - across : g.d;
      const a1 = g.s0 - POST_HOLD_M, b1 = g.s1 + POST_HOLD_M;
      const k = s >= a1 && s <= b1 ? 1 : s < a1 ? 1 - (a1 - s) / POST_RAMP_M : 1 - (s - b1) / POST_RAMP_M;
      if (k > 0 && Math.abs(d * k) > Math.abs(v)) v = d * k;
    }
    return v;
  };
  const ss = new Set(cum);
  for (const g of groups) for (const s of [g.s0 - POST_HOLD_M - POST_RAMP_M, g.s0 - POST_HOLD_M, g.s1 + POST_HOLD_M, g.s1 + POST_HOLD_M + POST_RAMP_M]) {
    ss.add(Math.max(0, Math.min(total, s)));
  }
  const out = [];
  let k = 1;
  for (const s of [...ss].sort((a, b) => a - b)) {
    while (k < lane.length - 1 && cum[k] < s) k++;
    const [ae, an] = lane[k - 1], [be, bn] = lane[k], L = cum[k] - cum[k - 1] || 1;
    const ue = (be - ae) / L, un = (bn - an) / L, t = s - cum[k - 1], d = f(s);
    const pt = [ae + ue * t + un * d, an + un * t - ue * d];
    const last = out.at(-1);
    if (!last || Math.hypot(pt[0] - last[0], pt[1] - last[1]) > 0.02) out.push(pt);
  }
  return out.length >= 2 ? out : lane;
}

/** People a metre down town at `hour` on a Sunday (`sunday`) or another day. */
export function densityAt(hour, sunday = true) {
  const t = sunday ? SUNDAY : WEEKDAY;
  if (!Number.isFinite(hour)) return 0;
  const h = ((hour % 24) + 24) % 24;
  for (let i = 1; i < t.length; i++) {
    if (h <= t[i][0]) { const [h0, d0] = t[i - 1], [h1, d1] = t[i]; return d0 + (d1 - d0) * ((h - h0) / (h1 - h0 || 1)); }
  }
  return t.at(-1)[1];
}

/** Whether an ISO date (YYYY-MM-DD) is a Sunday (null or unreadable: the scene's own Sunday). */
export function isSunday(date) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(date ?? ''));
  if (!m) return true;
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay() === 0;
}

/** The share of the down town density a place has: 1 inside the district, OUTSIDE beyond its fringe. */
export function districtShare(e, n, box = DOWNTOWN) {
  const de = Math.max(box.e0 - e, 0, e - box.e1), dn = Math.max(box.n0 - n, 0, n - box.n1);
  const d = Math.hypot(de, dn);
  if (d <= 0) return 1;
  if (d >= box.fringe_m) return OUTSIDE;
  return 1 - (1 - OUTSIDE) * (d / box.fringe_m);
}

/**
 * THE SOURCE. `streets` are the context city's rows (fire-crowd.js streetChains), `hour()` the scene's
 * hour (0-24), `date()` its ISO date, `people` the scene's carded townspeople ({ person, asset_id }),
 * whose dresses and looks the crowd wears, `tier()` the scene detail, `off()` true while the street is
 * another layer's (a fire time set, the days after the fire), `rail(e, n, pad = 0)` whether a place is
 * within `pad` m of a running railway's clearance (trains-1871.js trackNear; null until the railway is
 * here, and read once a street then; asked first for a RAIL_CELL_M cell, so only the cells by a track
 * are read point by point): a stretch stops short of the tracks
 * (RAIL_SHORT_M) and goes in at the building there, so nobody walks a street across a railway;
 * `doors` the buildings' doors along the streets (street-doors-1871.js createStreetDoors; without it a
 * stretch ends inside the building line, whatever stands there). `parties: false` sends everyone out
 * alone, as before T-4322 (the measurements' before). `dresses()` the person table's rows by id
 * (null until it is here): with it no two on one walk are dealt dresses a glance takes for one
 * (`dealOf`, T-4740).
 */
export function createTownCrowd({ streets = [], hour = () => null, date = () => null, people = [], tier = () => 'full', off = () => false, rail = null, posts = null, windows = null, doors = null, parties = true, dresses = null } = {}) {
  const chains = streetChains(streets);
  // Disconnected pieces of one street share `paths` keys. Always visit those
  // pieces in source order, even when only one of them could reach the cut.
  const ids = new Set(), split = new Set();
  for (const c of chains) {
    if (ids.has(c.id)) split.add(c.id);
    ids.add(c.id);
  }
  // A long street can cross the whole city. Group consecutive segments
  // without changing their seed indices. A route may start anywhere on a
  // segment and extend PATH_M[1] along the street in either direction.
  const sections = new Map();
  // A door may lie REACH_M past where a stretch would end.
  const span = PATH_M[1] + (doors ? REACH_M : 0);
  function sectionsOf(c) {
    if (sections.has(c)) return sections.get(c);
    const list = [];
    for (let first = 1, last; first < c.pts.length; first = last + 1) {
      last = first;
      while (last + 1 < c.pts.length && c.cum[last] - c.cum[first - 1] < PATH_M[0]) last++;
      let a = first - 1, b = last;
      while (a > 0 && c.cum[first - 1] - c.cum[a] < span) a--;
      while (b < c.pts.length - 1 && c.cum[b] - c.cum[last] < span) b++;
      let e0 = Infinity, n0 = Infinity, e1 = -Infinity, n1 = -Infinity;
      for (let i = a; i <= b; i++) {
        const [e, n] = c.pts[i];
        e0 = Math.min(e0, e); e1 = Math.max(e1, e);
        n0 = Math.min(n0, n); n1 = Math.max(n1, n);
      }
      list.push({ c, first, last, e0, e1, n0, n1 });
    }
    sections.set(c, list);
    return list;
  }
  const grid = posts?.length ? postGrid(posts) : null;
  const shop = windows?.length ? windowFinder(windows, grid) : null;
  const windowAt = shop && ((actor) => off() ? null : shop(actor));
  const wearers = people.filter((p) => p?.asset_id && p.person);
  const paths = new Map();          // person key -> { sig, lane, path }
  const railOf = new Map();         // chain -> samples: unknown (0), railway (1), clear (2)
  const railCells = new Map();      // RAIL_CELL_M cell -> 1 if a railway's clearance may reach into it, else 0
  // Most streets are nowhere near the tracks. Ask once for a block of
  // cells, then keep the point-by-point test near a railway.
  const railBlocks = new Map(), block = RAIL_CELL_M * 4;
  /** Whether (e, n) is in a railway's clearance: exact, read point by point only in a cell a track is near. */
  function inClear(e, n) {
    const x = Math.floor(e / block), y = Math.floor(n / block), area = x * 131072 + y;
    let possible = railBlocks.get(area);
    if (possible === undefined) {
      possible = !!rail((x + 0.5) * block, (y + 0.5) * block, block * Math.SQRT1_2);
      railBlocks.set(area, possible);
    }
    if (!possible) return false;
    const i = Math.floor(e / RAIL_CELL_M), j = Math.floor(n / RAIL_CELL_M), key = (i + 65536) * 131072 + (j + 65536);
    let near = railCells.get(key);
    if (near === undefined) {
      near = rail((i + 0.5) * RAIL_CELL_M, (j + 0.5) * RAIL_CELL_M, RAIL_CELL_M * Math.SQRT1_2) ? 1 : 0;
      railCells.set(key, near);
    }
    return near === 1 && !!rail(e, n, 0);
  }
  /** Sample each crossing once, only as far along the street as a walker goes. */
  function railAlong(c, s) {
    if (!rail) return false;
    let a = railOf.get(c);
    if (!a) {
      a = new Uint8Array(Math.ceil(c.len / RAIL_STEP_M) + 1);
      railOf.set(c, a);
    }
    const i = Math.max(0, Math.min(a.length - 1, Math.round(s / RAIL_STEP_M)));
    if (!a[i]) {
      const side = c.width / 2 + Math.max(0.3, c.walk / 2);
      const [e, n, de, dn] = alongChain(c, i * RAIL_STEP_M);
      a[i] = inClear(e, n) || inClear(e + dn * side, n - de * side) || inClear(e - dn * side, n + de * side) ? 1 : 2;
    }
    return a[i] === 1;
  }
  /** Whether a walk's lane keeps out of every railway's clearance, read along it every RAIL_STEP_M. */
  function laneClear(ln) {
    if (!rail) return true;
    for (let i = 1; i < ln.length; i++) {
      const [ae, an] = ln[i - 1], [be, bn] = ln[i], L = Math.hypot(be - ae, bn - an), k = Math.max(1, Math.ceil(L / RAIL_STEP_M));
      for (let j = i === 1 ? 0 : 1; j <= k; j++) if (inClear(ae + ((be - ae) * j) / k, an + ((bn - an) * j) / k)) return false;
    }
    return true;
  }
  /** Whether the street may be walked from a to b metres along it, clear of a railway across it. */
  function railFree(c, a, b) {
    if (rail) for (let x = Math.min(a, b); x <= Math.max(a, b) + RAIL_STEP_M; x += RAIL_STEP_M) if (railAlong(c, x)) return false;
    return true;
  }
  const stats = { chains: chains.length, read: 0, people: 0, ms: 0 };
  let memo = null;

  // T-4740. WHO EACH ONE ON A WALK IS DRESSED AS. Dealt a street at a time, in the order they come
  // out as the hour fills (`rank`: who is out at a quieter hour is out at every busier one), so each
  // has the same dress at every hour, from wherever the street is read.
  const deals = new Map();           // chain -> { s, w }: a Sunday's and a weekday's ({ list, done, who, sides })
  const glances = new Map();         // asset|person -> glance
  let dealtFrom = null;
  const glanceFor = (w) => {
    const k = `${w.asset_id}|${w.person}`;
    let g = glances.get(k);
    if (!g) glances.set(k, g = glanceOf(w.asset_id, dealtFrom?.[w.person]?.dress ?? null));
    return g;
  };
  const sizeOf = (r, sunday, kind) => (!parties ? 1 : partySize(r(SALT.party), PARTY_SIZES[kind === 'stroll' ? 'stroll' : sunday ? 'church' : 'errand']));
  /** Where a stretch runs: { s1, way } from s0 (null where the street is too short). */
  function spanOf(c, s0, r) {
    const len = PATH_M[0] + (PATH_M[1] - PATH_M[0]) * r(SALT.len), dir = r(SALT.way) < 0.5 ? 1 : -1;
    for (const way of [dir, -dir]) {
      const s1 = Math.max(0, Math.min(c.len, s0 + way * len));
      if (Math.abs(s1 - s0) >= 40) return { s1, way };
    }
    return null;
  }
  const whoAt = (r, salt) => wearers[Math.floor(r(salt) * wearers.length)];
  const DEAL_CELL_M = 40, RESIDENT_M = 8;   // (RESIDENT_M: a townsperson's place is this much of the walk to each side)
  // Who is on a side of a street: by 40 m of it, by form and by how light the top is (two alike are never
  // more than one shade apart), so a draw is held against the few it could be taken for.
  const FORMS = ['trousers', 'skirts', 'boy', 'girl', 'small'], SHADE = 20;
  const binOf = (q, g, shade) => (q + 64) * 64 + Math.max(0, FORMS.indexOf(g.form)) * 8 + shade;
  const shadeOf = (g) => Math.max(0, Math.min(5, Math.floor(g.top[0] / SHADE)));
  function put(side, a, b, g) {
    const c0 = Math.floor(a / DEAL_CELL_M), row = { a, b, c0, g }, l = shadeOf(g);
    for (let q = c0; q <= Math.floor(b / DEAL_CELL_M); q++) { const k = binOf(q, g, l), at = side.get(k); if (at) at.push(row); else side.set(k, [row]); }
  }
  /** How far of a to b anyone `g` would be taken for shares (m, summed; no further than `least`). */
  function doubles(side, a, b, g, least) {
    let cost = 0;
    const c0 = Math.floor(a / DEAL_CELL_M), l = shadeOf(g);
    for (let q = c0; q <= Math.floor(b / DEAL_CELL_M); q++) for (let s = Math.max(0, l - 1); s <= Math.min(5, l + 1); s++) for (const o of side.get(binOf(q, g, s)) ?? []) {
      // (Each once: in the first cell both are in.)
      const shared = Math.min(b, o.b) - Math.max(a, o.a);
      if (Math.max(c0, o.c0) !== q || shared < ALIKE_SHARE_M || !alike(o.g, g)) continue;
      if ((cost += shared) >= least) return cost;
    }
    return cost;
  }
  // The townspeople's own places out of doors (their door, their corner, their beat: human-days.js), for
  // theirs is a look nobody passing there is to be dealt: { w, e, n }.
  let places = null;
  function residentsOn(c, sides) {
    places ??= wearers.flatMap((w) => Object.entries(w.points ?? {}).filter(([k, q]) => !k.endsWith('_in') && Number.isFinite(q?.[0])).map(([, q]) => ({ w, e: q[0], n: q[1] })));
    const reach = c.width / 2 + (c.walk || 0) + 2, es = c.pts.map((q) => q[0]), ns = c.pts.map((q) => q[1]);
    const box = [Math.min(...es) - reach, Math.max(...es) + reach, Math.min(...ns) - reach, Math.max(...ns) + reach], of = new Map();
    for (const q of places) {
      if (q.e < box[0] || q.e > box[1] || q.n < box[2] || q.n > box[3]) continue;
      for (let i = 1; i < c.pts.length; i++) {
        const [ae, an] = c.pts[i - 1], [be, bn] = c.pts[i], L = c.cum[i] - c.cum[i - 1];
        const ue = (be - ae) / L, un = (bn - an) / L, t = (q.e - ae) * ue + (q.n - an) * un, off = (q.e - ae) * un - (q.n - an) * ue;
        if (!(L > 0) || t < 0 || t > L || Math.abs(off) > reach) continue;
        const k = off > 0 ? 0 : 1, at = c.cum[i - 1] + t, x = of.get(q.w) ?? of.set(q.w, [null, null]).get(q.w);
        if (x[k]) { x[k][0] = Math.min(x[k][0], at); x[k][1] = Math.max(x[k][1], at); } else x[k] = [at, at];
        break;
      }
    }
    for (const [w, x] of of) x.forEach((ab, k) => {
      if (!ab) return;
      put(sides[k], ab[0] - RESIDENT_M, ab[1] + RESIDENT_M, glanceFor(w));
    });
  }
  /** The dresses of everyone on street `c` of rank under `upto`, by `i * 4096 + k`. */
  function dealOf(c, sunday, upto) {
    let of = deals.get(c);
    if (!of) deals.set(c, of = {});
    let deal = sunday ? of.s : of.w;
    const mean = !parties ? 1 : sunday ? PARTY_MEAN.sunday : PARTY_MEAN.weekday;
    if (!deal) {
      const list = [], most = Math.max(...(sunday ? SUNDAY : WEEKDAY).map((x) => x[1])) / DENSITY_MAX / mean;
      for (let i = 1; i < c.pts.length; i++) {
        const segLen = c.cum[i] - c.cum[i - 1], n = Math.floor(segLen * DENSITY_MAX);
        for (let k = 0; k < n; k++) {
          const keep = seeded(c.cid, i, k, SALT.keep);
          if (keep >= most) continue;
          const s0 = c.cum[i - 1] + segLen * seeded(c.cid, i, k, SALT.s);
          const [pe, pn] = alongChain(c, s0), rank = keep / districtShare(pe, pn);
          if (rank < most) list.push({ i, k, s0, rank });
        }
      }
      list.sort((a, b) => a.rank - b.rank);
      deal = { list, done: 0, who: new Map(), sides: [new Map(), new Map()] };
      residentsOn(c, deal.sides);
      if (sunday) of.s = deal; else of.w = deal;
    }
    while (deal.done < deal.list.length && deal.list[deal.done].rank < upto) {
      const { i, k, s0 } = deal.list[deal.done++];
      const r = (salt) => seeded(c.cid, i, k, salt);
      const span = spanOf(c, s0, r);
      if (!span) continue;
      const kind = sunday && r(SALT.kind) < SUNDAY_STROLL ? 'stroll' : 'errand', size = sizeOf(r, sunday, kind);
      // Those already dealt on this side of the street whose way shares ALIKE_SHARE_M or more of theirs.
      const side = deal.sides[span.way > 0 ? 0 : 1], a = Math.min(s0, span.s1), b = Math.max(s0, span.s1);
      const whos = [], gs = [];
      for (let j = 0; j < size; j++) {
        let best = null, least = Infinity;
        for (let t = 0; t <= ALIKE_REDRAW; t++) {
          // (The first draw, and a party member's first draws, are the ones they had before.)
          const w = whoAt(r, j ? SALT.member + j + 8 * t : t ? SALT.who + 1000 * t : SALT.who), g = glanceFor(w);
          let cost = 0;
          for (let m = 0; m < j; m++) if (whos[m].asset_id === w.asset_id || alike(gs[m], g)) cost += 1e4;
          if (cost < least) cost += doubles(side, a, b, g, least - cost);
          if (cost < least) { least = cost; best = [w, g]; }
          if (!cost) break;
        }
        whos.push(best[0]); gs.push(best[1]);
      }
      deal.who.set(i * 4096 + k, whos);
      for (const g of gs) put(side, a, b, g);
    }
    return deal.who;
  }

  const pool = new Map();            // section -> its people laid for `poolFor` ({ row, lane, box })
  let poolFor = null;
  /** This section's people out at `minute` of a Sunday or another day, at this detail: each on their stretch. */
  function laySection({ c, first, last }, sunday, minute) {
    const list = [];
    const share = TIER_SHARE[tier()] ?? TIER_SHARE.full;
    const base = densityAt(minute / 60, sunday);
    const top = (base * share) / DENSITY_MAX;     // the most kept anywhere (down town)
    const dealt = dealtFrom ? dealOf(c, sunday, top / (!parties ? 1 : sunday ? PARTY_MEAN.sunday : PARTY_MEAN.weekday)) : null;
    for (let i = first; i <= last; i++) {
      const segLen = c.cum[i] - c.cum[i - 1];
      const n = Math.floor(segLen * DENSITY_MAX);
      for (let k = 0; k < n; k++) {
        const r = (salt) => seeded(c.cid, i, k, salt);
        const keep = r(SALT.keep);
        // (A party is kept where a person was, PARTY_MEAN times less often: as many people out.)
        const mean = !parties ? 1 : sunday ? PARTY_MEAN.sunday : PARTY_MEAN.weekday;
        if (keep >= top / mean) continue;
        const s0 = c.cum[i - 1] + segLen * r(SALT.s);
        const [pe, pn] = alongChain(c, s0);
        // Kept at the density here (seeded, so a quieter hour keeps a subset of a busier one's people).
        if (keep >= (base * districtShare(pe, pn) * share) / DENSITY_MAX / mean) continue;
        const span = spanOf(c, s0, r);
        if (!span) continue;
        const kind = sunday && r(SALT.kind) < SUNDAY_STROLL ? 'stroll' : 'errand';
        // T-4322: alone, or two to four together (PARTY_SIZES), each in their own dress.
        const size = sizeOf(r, sunday, kind);
        // T-4322 (People H37, round 12: the review saw a party on State Street of near-identical
        // walkers in the same sweaters and trousers): those walking together are not dressed alike.
        // Each further member is drawn again (up to PARTY_REDRAW times) while their body is one
        // another of the party already wears. T-4740: nor like anyone else on the same walk (`dealOf`).
        const given = dealt?.get(i * 4096 + k), whos = given ?? [whoAt(r, SALT.who)];
        for (let j = 1; !given && j < size; j++) {
          let w = null;
          for (let k = 0; k <= PARTY_REDRAW; k++) {
            w = wearers[Math.floor(r(SALT.member + j + 8 * k) * wearers.length)];
            if (!whos.some((x) => x.asset_id === w.asset_id)) break;
          }
          whos.push(w);
        }
        const range = PACES[kind];
        let pace = range[0] + (range[1] - range[0]) * r(SALT.pace);
        // (A party walks at its child's pace.)
        if (whos.some((w) => CHILD.test(w.asset_id))) pace = Math.min(pace, 1.2);
        // On the walk on their right, never in the roadway (left to the teams and the cars).
        const lane = r(SALT.lane);
        const inner = c.width / 2 + 0.3, outer = c.width / 2 + Math.max(0.6, c.walk) - 0.3;
        const form = size > 1 ? partyFormation(size, outer - inner) : null;
        // A party's middle is placed across the walk as one walking alone is, with room for them all.
        const side = form ? inner + form.width / 2 + lane * Math.max(0, outer - inner - form.width)
          : c.width / 2 + Math.max(0.3, Math.min(c.walk - 0.3, 0.35 + lane * (c.walk - 0.7)));
        const sides = form ? form.slots.map((sl) => side + sl.across) : [side];
        let { s1, way } = span;
        // Short of a railway across the street (T-4141): never into a train's clearance.
        if (railAlong(c, s0)) continue;
        for (let x = RAIL_STEP_M; x <= Math.abs(s1 - s0) + RAIL_STEP_M; x += RAIL_STEP_M) {
          if (railAlong(c, s0 + way * x)) { s1 = s0 + way * Math.max(0, x - RAIL_SHORT_M); break; }
        }
        if (Math.abs(s1 - s0) < 40) continue;
        const sig = `${Math.round(s0)}:${Math.round(s1)}:${side.toFixed(2)}:${size}`;
        const key = `town:${c.id}:${i}:${k}`;
        let held = paths.get(key);
        if (!held || held.sig !== sig) {
          // Round what stands on the walk (Kevin 2026-12-14): never off it, a body's half-width in.
          // T-4740: and a party round it together, on one side, or one behind another where the walk
          // has no room for them abreast there (each on their own line, two abreast met at a post's side).
          const half = form ? form.width / 2 : 0, steps = new Map();
          const stepsOf = (a, b) => { const k = `${a}|${b}`; if (!steps.has(k)) steps.set(k, grid ? postSteps(stretch(c, a, b, side), grid, inner - side + half, outer - side - half, half) : []); return steps.get(k); };
          const walkAt = (at) => (a, b) => stepLane(stretch(c, a, b, at), stepsOf(a, b), at - side);
          const walkOf = walkAt(sides[0]);
          // T-4322: the rest of a party on their own lanes between the same ends ([path, lane] each,
          // or null where theirs is not clear of the railway).
          let rest = [];
          if (doors) {
            // T-3553 (the owner, 2026-12-25, on the river front: people "fade in from nowehere"):
            // out of a real door and in at one, never at a building line with no building on it.
            const calls = [];
            const way = layWay(doors, c, s0, s1, { lane: (a, b) => { calls.push([a, b]); return walkOf(a, b); }, spot: (x, to) => { const [e, n, de, dn] = alongChain(c, x); return [e + dn * to * side, n - de * to * side]; }, deal: (d) => hash01(`${key}|${d.id}`),
              open: (p, q) => laneOpen(p, q, grid) && laneClear([p, q]), free: (a, b) => railFree(c, a, b) });
            paths.set(key, held = way && laneClear(way.path) ? { sig, ...way, clear: true } : { sig, clear: false });
            // (Out of the same door and in at the same door; a walk round with no door is walked alone.)
            if (held.clear && held.housed) rest = sides.slice(1).map((at) => {
              const lanes = calls.map(([a, b]) => walkAt(at)(a, b)), ln = lanes.flat();
              if (!laneClear(ln)) return null;
              return { lane: lanes[0], path: [held.path[0], held.path[1], ...ln, held.path.at(-2), held.path.at(-1)] };
            });
          } else {
            const start = clearEnd(c, s0, way, way, grid), end = clearEnd(c, s1, way, -way, grid);
            if (start == null || end == null) { paths.set(key, { sig, clear: false }); continue; }
            const ln = walkOf(start, end);
            paths.set(key, held = { sig, lane: ln, path: withEnds(c, start, end, ln), clear: laneClear(ln) });
            if (held.clear) rest = sides.slice(1).map((at) => { const l = walkAt(at)(start, end); return laneClear(l) ? { lane: l, path: withEnds(c, start, end, l) } : null; });
          }
          held.rest = rest;
          // T-4740: where along the way a party goes through a pinch in single file (crowd.js).
          held.pinch = null;
          if (form && held.clear) {
            const pinch = [];
            for (const [k, gs] of steps) for (const g of gs) if (g.pinch) {
              const [a, b] = k.split('|').map(Number), ln = walkOf(a, b), i = held.path.indexOf(ln[0]) < 0 ? held.path.findIndex((q) => q[0] === ln[0][0] && q[1] === ln[0][1]) : held.path.indexOf(ln[0]);
              if (i < 0) continue;
              const from = lengthsOf(held.path.slice(0, i + 1)).at(-1);
              pinch.push([from + g.s0 - POST_HOLD_M, from + g.s1 + POST_HOLD_M]);
            }
            if (pinch.length) held.pinch = pinch;
          }
        }
        if (!held.clear) continue;
        const walking = [{ j: 0, lane: held.lane, path: held.path }];
        for (const [x, m] of (held.rest ?? []).entries()) if (m) walking.push({ j: x + 1, ...m });
        const party = walking.length > 1 ? key : null;
        const phase = r(SALT.phase);
        for (const [order, m] of walking.entries()) {
          const [h0, h1] = m.lane;
          let be0 = Infinity, bn0 = Infinity, be1 = -Infinity, bn1 = -Infinity;
          for (const [e, n] of doors ? m.path : m.lane) { be0 = Math.min(be0, e); be1 = Math.max(be1, e); bn0 = Math.min(bn0, n); bn1 = Math.max(bn1, n); }
          const w = whos[m.j];
          // T-4322: one of a party: their place in it (crowd.js keeps them to it), and where on the
          // way they are first seen: as far behind the first as their place has them.
          let member = null, at = null;
          if (party) {
            const slot = form.slots[m.j];
            member = { id: party, n: walking.length, order, across: slot.across, behind: slot.behind, file: order * PARTY.file_m, apart: PARTY.apart_m, ...(held.pinch ? { pinch: held.pinch } : {}) };
            let total = 0;
            for (let q = 1; q < m.path.length; q++) total += Math.hypot(m.path[q][0] - m.path[q - 1][0], m.path[q][1] - m.path[q - 1][1]);
            at = total > 0 ? ((phase - slot.behind / total) % 1 + 1) % 1 : phase;
          }
          list.push({ lane: m.lane, box: [be0, bn0, be1, bn1], row: { person: m.j ? `${key}~${m.j}` : key, asset_id: w.asset_id, dress_of: w.person, activity: 'walk', far: true,
            at: { e: h0[0], n: h0[1], heading_deg: ((Math.atan2(h1[0] - h0[0], h1[1] - h0[1]) * 180) / Math.PI + 360) % 360 },
            path: m.path, lane: m.lane, ends_m: held.housed ? DOOR_FADE_M : ENDS_M, housed: !!held.housed,
            ...(held.circuit ? { returnPath: held.path, circuit: true } : {}), minute, pace, load: null, kind, sightAt: minute >= 480 && minute < 1080 ? windowAt : null,
            ...(member ? { party: member, phase: at } : {}) } });
        }
      }
    }
    return list;
  }

  /**
   * The people out now within `within` m of `v`, nearest `limit` first, in the day's shape plus
   * `path`, `lane`, `ends_m`, `pace`, `far` and `minute` (crowd.js reads them).
   */
  function outdoors(v, within = 600, limit = 1500) {
    const h = hour();
    if (off() || !Number.isFinite(h) || !v || !wearers.length) return [];
    const sunday = isSunday(date());
    // The minute the crowd is read at (a quarter hour's step: the hour stands still while the
    // visitor looks about, and a jump of it is a cut for the walkers, crowd.js ROUTE_CUT_MIN).
    const minute = Math.round((h * 60) / 15) * 15;
    if (!dealtFrom) dealtFrom = dresses?.() ?? null;
    const memoKey = `${dealtFrom ? 1 : 0}${sunday ? 's' : 'w'}|${minute}|${Math.round(v.e / MEMO_M)}|${Math.round(v.n / MEMO_M)}|${within}|${limit}|${tier()}`;
    if (memo && memo.key === memoKey) return memo.out;
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
    // Each section's people for this day, quarter hour and detail are laid once (`pool`), and a read
    // only measures them from the eye: walking about, a read is a few milliseconds.
    const poolKey = `${sunday ? 's' : 'w'}|${minute}|${tier()}|${dealtFrom ? 1 : 0}`;
    if (poolKey !== poolFor) { pool.clear(); poolFor = poolKey; if (paths.size > PATHS_KEPT) paths.clear(); }
    // T-4360: a busy block often fills the limit well inside the horizon.
    // Lay only streets that can reach the current radius. Widen until we
    // have the limit *inside* it, or have read every street in range.
    const nearby = [];
    for (const c of chains) {
      const [e0, n0, e1, n1] = c.box;
      if (v.e < e0 - within || v.e > e1 + within || v.n < n0 - within || v.n > n1 + within) continue;
      // A lane is offset from the centre line by at most the half-road
      // and one walk. Allow another walk for the sidestep round a post.
      const pad = c.width / 2 + 2 * Math.max(0.6, c.walk) + (doors ? SET_BACK_M + 2 : 0);
      for (const part of sectionsOf(c)) {
        const gap = Math.max(part.e0 - v.e, v.e - part.e1, part.n0 - v.n, v.n - part.n1);
        const from = split.has(c.id) ? 0 : gap - pad;
        if (from <= within) nearby.push({ part, from, found: null });
      }
    }
    let left = nearby.length;
    for (let radius = Math.min(PATH_M[0], within); left; radius = Math.min(within, radius * 2)) {
      let count = 0;
      for (const item of nearby) {
        if (item.from > radius) continue;
        if (!item.found) {
          left--;
          const part = item.part, found = item.found = [];
          let list = pool.get(part);
          if (!list) pool.set(part, list = laySection(part, sunday, minute));
          for (const o of list) {
            const [be0, bn0, be1, bn1] = o.box;
            if (v.e < be0 - within || v.e > be1 + within || v.n < bn0 - within || v.n > bn1 + within) continue;
            const d = toPath(doors ? o.row.path : o.lane, v.e, v.n);
            if (d > within) continue;
            found.push({ ...o.row, d });
          }
        }
        for (const row of item.found) if (row.d <= radius) count++;
      }
      if (count >= limit || radius >= within) break;
    }
    // Keep the original order for ties, including streets read in later rings.
    const out = [];
    for (const { found } of nearby) if (found) for (const row of found) out.push(row);
    out.sort((x, y) => x.d - y.d);
    if (out.length > limit) out.length = limit;
    stats.read++; stats.people = out.length;
    if (t0) stats.ms = performance.now() - t0;
    memo = { key: memoKey, out };
    return out;
  }

  return { outdoors, stats, chains, rail: !!rail, posts: grid?.count ?? 0 };
}
