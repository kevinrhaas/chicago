// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * human-spacing.js — no two people in one place, standing or walking, in any year (T-3504).
 *
 * The owner, 2026-11-08, of two figures on the 1812 parade, one inside the other: *"there are
 * two people occupying the same space? Prevent that"*. Where a record puts a person is data; two
 * records can name one point (a talk's knot did, for all its people, until human-days.js stood
 * them in a ring), a day's walk can end where someone already stands, and two people walking can
 * meet. So after every layer has moved its figures for the frame (humans.js, human-duties.js,
 * human-days.js), this pass keeps each pair of drawn figures at least MIN_M apart (a body's width
 * and a little), centre to centre, by a small offset of its own (`actor.spaceE/spaceN`, which
 * humans.js `place()` adds to where the figure is meant to be):
 *
 *   - a pair nearer than MIN_M is pushed apart along the line between them (a pair on one point,
 *     along a direction seeded by the two ids, so it is the same on every load); a walker takes
 *     WALKER_SHARE of the push and a stander the rest, so a walker steps round a stander;
 *   - a figure the visitor can see moves at most RATE_M_S (a step aside, not a jump); one not
 *     drawn is settled at once (ITERATIONS a frame), so a visitor coming up finds them apart;
 *   - an offset is never more than MAX_M, and never into a building (`blockedAt`, when known);
 *   - a walker lets its offset go again as it walks on (RELAX_M_S), where that brings no one
 *     nearer than MIN_M; a stander keeps it (letting it go would slide them over the ground);
 *   - a figure on a walked path with heights of its own (a tread, a sill: `standY`), towed by a
 *     team, seated, in a saddle (`mounted`, T-4109) or indoors is never moved, but others keep
 *     clear of it;
 *   - T-3520 (owner, 2026-11-08: "people can stand and break the wall of the mat walls"): no one
 *     stands in a wall the walker does not keep (`keepOut`: the camps' lodges, [{ pts }] in local
 *     E/N). A figure whose body would reach into one is moved out past its edge by BODY_R_M, as a
 *     pair is moved apart (a step at a time when drawn; up to WALL_MAX_M, past MAX_M).
 *   - T-3554 (owner, 2026-11-13, of a maid standing half inside the bottom steps of a front stoop:
 *     "she cannot stand where there are stairs like that, no one should be able to"): no one
 *     stands in a stair. A figure standing (not walking, not on a way's treads) whose body reaches
 *     into one (`clearOf`, house-barriers.js: a stoop, its rails, a coping, a bay) is stepped out
 *     to the nearest place clear of it, as out of a wall; the passes after never push them back.
 *   - T-3553 (owner, 2026-11-14: "you should not see inside people's heads and bodies"): the
 *     visitor on foot (`body`) is someone too. A figure WALKING keeps VISITOR_M off them and steps
 *     round them as round anyone standing (the walker holds the visitor off every body, walker.js,
 *     so this is what keeps a passer-by from walking into the eye). A stander holds their ground
 *     and the visitor slides round them, unless the visitor keeps pressing on (`pressing`, the
 *     walker held off someone while walking): then they step aside, across the visitor's way
 *     (`bearing`), at STANDER_RATE_M_S, so nobody can block a stoop or a gate for good.
 *
 *   - T-3553 (owner, 2026-11-23: "people seem to still materialize through each other"): two
 *     walkers meeting head on were pushed apart along the line between them, which is straight
 *     back along each one's own way; the push was capped at MAX_M and they walked through each
 *     other. Now a walker gives way before they meet (`giveWay`): someone within AHEAD_M in front
 *     of them and nearer their line than MIN_M is passed by a step to the side (the right when
 *     dead ahead, so two meeting both keep right and part), a share each when both are walking
 *     at each other, the whole step when the other stands or walks away.
 *
 *   - T-4109 (the owner, 2026-12-08: "a person walks through a horse ... fix people walking
 *     through horses overall"): the horse teams are bodies too (`teams`, team-bodies.js). Anyone
 *     in a moving team's way (its body, or the road just ahead of it) steps aside, square across
 *     its heading to the nearer side (the other where a wall is there), at TEAM_STEP_M_S, up to
 *     TEAM_MAX_M, so a team never drives through a person standing in the road; a walker about to
 *     step into it waits for it instead (humans.js keepOff). A walker whose line runs into a
 *     STANDING team within TEAM_AHEAD_M walks round its nearer end (not a stage's own figures,
 *     who walk to its teams on purpose: a pipeman to the engine's outlet). No push of any other pass
 *     takes anyone into a team, and a step aside is let go only once clear of it. One who can
 *     step nowhere is listed (`inTeamsWay`) for the team to wait for (town-transport.js obstacles).
 *
 *   - T-4614 (the owner's walkthrough audit, 2026-12-24: "the crowd walks straight through the
 *     camera. The Grand Basin starting point puts heads against the lens"): VISITOR_M keeps a
 *     passer-by out of the eye, but at 0.82 m their head and shoulder still fill the view. Where
 *     there is room a walker now leaves the visitor VISITOR_ROOM_M in passing (what `anticipate`
 *     asks for them: in a press they pass as near as they must, never nearer than VISITOR_M). And
 *     where the visitor has just arrived (a start point, Go to, a jaunt's stop, coming down from a
 *     flight: `landed`), everyone within LAND_ROOM_M of them makes that room, standing or walking,
 *     at once, on the frame of the arrival, while the clock is held, and as each first shows
 *     while the visitor stands where they landed; so does one of the crowd made a whole figure
 *     inside that room who was not drawn before (`cameUnseen`), at any time. Nobody has seen them
 *     yet, so nobody sees the step; someone already seen is never slid aside for it. A stage's own
 *     figures are left where their scene stands them.
 *
 * Only figures within REACH_M of the visitor are spaced: no one further off is seen. Cost: a hash
 * of those figures into 1 m cells and a look at the nine cells about each, ~2 us a figure.
 * Nothing here knows three.js or the DOM; tools/test_human_spacing.mjs drives it with stand-ins.
 */

/** Centre to centre, metres: two shoulders' width and a little. */
export const MIN_M = 0.62;
export const MAX_M = 1.4;
export const RATE_M_S = 0.9;
export const RELAX_M_S = 0.35;
export const WALKER_SHARE = 0.85;
export const REACH_M = 160;
export const ITERATIONS = 4;
/** T-3520: a body's half-width, kept off a keep-out wall; and how far one may be moved off it. */
export const BODY_R_M = 0.3;
/** T-3553: a walking figure's distance from the visitor's middle: the walker's 0.34 m capsule,
 *  a body's 0.3 and a little, so a passer-by goes round before the walker would push; and how
 *  fast a drawn passer-by may step aside for the visitor (a walk's sidestep). */
export const VISITOR_M = 0.82;
/** T-4614: the room a walker leaves the visitor in passing where there is room (m): past the reach
 *  of an arm, as strangers pass someone standing in an open court. */
export const VISITOR_ROOM_M = 1.5;
/** T-4614: the room everyone makes a visitor who has just arrived (m); a move of the visitor's
 *  further than LAND_JUMP_M in a frame is an arrival; and it holds until they have walked
 *  LAND_HOLD_M from where they landed. */
export const LAND_ROOM_M = 1.5;
export const LAND_JUMP_M = 3;
export const LAND_HOLD_M = 1;
export const VISITOR_RATE_M_S = 1.6;
export const STANDER_RATE_M_S = 0.6;
export const WALL_MAX_M = 6;
/** T-3553: how far ahead a walker looks for someone in their way (m), and how fast a drawn walker
 *  sidesteps them (m/s): a step aside of MIN_M in well under the time two walkers take to close
 *  AHEAD_M at a walk each. */
export const AHEAD_M = 2.6;
export const SIDESTEP_M_S = 1.1;
/** T-4109: how fast a drawn figure steps out of a moving team's way (m/s), and how far it may go;
 *  how far ahead a walker looks for a standing team to walk round (m). */
export const TEAM_STEP_M_S = 1.8;
export const TEAM_MAX_M = 3.5;
export const TEAM_AHEAD_M = 4;
/** A walk's pace (m/s), for which side of a team a walker crossing its way reaches sooner. */
const WALK_M_S = 1.3;
/** T-4320: how far ahead (s) a drawn walker looks at where everyone will be, at what steps, and
 *  how far round them (m); the room kept in passing (centre to centre); the most a walker turns
 *  off their way to pass (degrees), how fast they turn to it (deg/s) and how fast their pace
 *  changes (of the whole, a second). */
export const LOOK_S = 2.4;
/** The moments looked at, finer near: two passing at a walk each close 0.3 m in a tenth of a second. */
const LOOK_AT_S = [0.1, 0.2, 0.35, 0.5, 0.7, 0.9, 1.2, 1.5, 1.9, LOOK_S];
export const LOOK_M = 7;
export const PASS_M = MIN_M + 0.12;
export const STEER_MAX_DEG = 90;
export const STEER_RATE_DEG_S = 120;
export const PACE_RATE_S = 1.6;
/** T-4320: how far off their way a walker may pass a knot of people (m), past MAX_M; and how long
 *  (s) one waits, slowed right down, before pressing on (their slowing then counts for less). */
export const PASS_MAX_M = TEAM_MAX_M;
export const PATIENCE_S = 2;
/** T-4320: how far along their walk (m) one looks for a standing team a way round would box them
 *  in against, and what such a lane costs (against a turn's 1.2 a quarter turn). */
export const LANE_M = 6;
const LANE_COST = 0.8;
/** T-4320: a walker who looked ahead faces where their drawn body goes, not the way picked, when
 *  that is more than FOLLOW_DEG off it while going on at more than FOLLOW_M_S, and turns to it at
 *  twice STEER_RATE_DEG_S (a walk's turn, under humans.js's PATH_TURN_DEG_S). */
const FOLLOW_DEG = 12, FOLLOW_M_S = 0.3;
const STEERS = [0, 12, -12, 24, -24, 36, -36, 54, -54, 72, -72, 90, -90];
/** T-4320: held by their walk, how far round (degrees) one must face before stepping aside. */
const ACROSS_DEG = 75;
const PACES = [1, 0.75, 0.5, 0.25, 0];
/** T-4320: how far along their walk one looks for a door they are to go in by (m). */
const DOOR_AHEAD_M = [0.5, 1, 1.5, 2, 2.5];
const D2R = Math.PI / 180;
const CELL = 1;

function hashAngle(key) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return (h / 4294967296) * Math.PI * 2;
}

/** Whether someone sees the figure now: drawn itself, or drawn in its place by the crowd while its
 *  body comes (crowd.js `crowdShown`, T-3553: settled at once there, it leapt up to MAX_M in view). */
const shownNow = (a) => (!!a.root?.visible && !!a.inRange) || !!a.crowdShown;
/** Whether the figure is walking now (its own walk, a path under way). */
const walking = (a) => (a.path ? !a.path.arrived && a.path.pauseHeading == null : a.state === 'walking');
/** T-4320: how much of their walk is left (m), as far as LOOK_M; a loop or a crowd's way, endless. */
function wayLeft(a) {
  const p = a.path;
  if (!p?.pts || p.arrived) return Infinity;
  let left = 0;
  for (let i = p.leg; i < p.pts.length - 1; i++) {
    const q0 = i === p.leg ? a : p.pts[i], q1 = p.pts[i + 1];
    left += Math.hypot(q1.e - q0.e, q1.n - q0.n);
    if (left > LOOK_M) return left;
  }
  return left;
}
/** T-4320: whether the rest of a walk (as far as `reach` m) keeps a body clear of every team
 *  (`blocks`); null for one on no walk with an end (a loop, a crowd's way). */
function wayClearOf(teams, a, reach) {
  const p = a.path;
  if (!p?.pts || p.arrived) return null;
  let left = reach, e = a.e, n = a.n;
  for (let i = p.leg; i < p.pts.length - 1 && left > 0; i++) {
    const q = p.pts[i + 1], L = Math.hypot(q.e - e, q.n - n), k = Math.max(1, Math.ceil(Math.min(L, left) / 0.25));
    for (let j = 1; j <= k; j++) {
      const f = Math.min(L, left) / L * j / k;
      if (teams.blocks(e + (q.e - e) * f, n + (q.n - n) * f, BODY_R_M)) return false;
    }
    left -= L; e = q.e; n = q.n;
  }
  return true;
}
/** Whether the figure may be moved at all. */
const fixed = (a) => a.standY != null || !!a.tow || a.state === 'seated' || !!a.mounted;

/**
 * @param {object} o
 * @param {{ actors: object[], isHeld?: Function, external?: Function, shown?: boolean }} o.humans
 * @param {() => object[] | null} [o.crowd] nearby walkers drawn separately from the town's residents
 * @param {Array<{e:number,n:number,r:number,gone?:Function}>} [o.goods] the storefront displays
 * @param {() => {e:number, n:number} | null} [o.visitor]   where the eye stands (local ENU)
 * @param {(e:number, n:number) => boolean} [o.blockedAt] true inside a building or water
 * @param {(e:number, n:number) => ({e:number, n:number} | null)} [o.clearOf] T-3554: the nearest
 *        place a standing body is clear of every stair, or null where (e, n) already is
 */
/**
 * T-3520: where a point stands against a set of polygons: for one inside a polygon, or within
 * `r` of its edge, the nearest point `r` outside that edge. Returns null when clear of them all.
 */
export function keepOutOf(walls, e, n, r = BODY_R_M) {
  for (const w of walls) {
    if (e < w.box[0] - r || e > w.box[2] + r || n < w.box[1] - r || n > w.box[3] + r) continue;
    const P = w.pts;
    let inside = false, best = Infinity, be = 0, bn = 0, ne = 0, nn = 0;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const [x1, y1] = P[j], [x2, y2] = P[i];
      if ((y1 > n) !== (y2 > n) && e < (x2 - x1) * (n - y1) / (y2 - y1) + x1) inside = !inside;
      const dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy || 1e-12;
      const t = Math.max(0, Math.min(1, ((e - x1) * dx + (n - y1) * dy) / L2));
      const qe = x1 + t * dx, qn = y1 + t * dy, d = Math.hypot(e - qe, n - qn);
      if (d < best) { best = d; be = qe; bn = qn; const k = Math.hypot(dx, dy) || 1; ne = dy / k; nn = -dx / k; }
    }
    if (!inside && best >= r) continue;
    // Out along the edge's outward normal (the polygon's own winding, either way round).
    const cx = w.centre[0], cn = w.centre[1];
    if ((be - cx) * ne + (bn - cn) * nn < 0) { ne = -ne; nn = -nn; }
    return { e: be + ne * (r + 0.02), n: bn + nn * (r + 0.02) };
  }
  return null;
}
/** Polygons ready for keepOutOf: each with its bounding box and centre. */
export function wallsFrom(list) {
  return (list ?? []).filter((w) => Array.isArray(w?.pts) && w.pts.length >= 3).map((w) => {
    const es = w.pts.map((p) => p[0]), ns = w.pts.map((p) => p[1]);
    return { id: w.id, pts: w.pts, box: [Math.min(...es), Math.min(...ns), Math.max(...es), Math.max(...ns)],
      centre: [es.reduce((a, b) => a + b, 0) / es.length, ns.reduce((a, b) => a + b, 0) / ns.length] };
  });
}

/**
 * T-4320: walkers try many steps per frame. Index the fixed walls once, in
 * source order, so each step tests only nearby walls and the same wall wins
 * where two overlap. Include the full body radius across cell boundaries.
 */
export function wallClearance(walls) {
  const scan = (e, n) => keepOutOf(walls, e, n);
  if (walls.length < 16) return scan;
  const cell = (v) => Math.floor(v / 16);
  const columns = new Map();
  for (const w of walls) {
    const x0 = cell(w.box[0] - BODY_R_M), x1 = cell(w.box[2] + BODY_R_M);
    const y0 = cell(w.box[1] - BODY_R_M), y1 = cell(w.box[3] + BODY_R_M);
    // Bound construction even for a malformed or unusually large footprint.
    if (![x0, x1, y0, y1].every(Number.isSafeInteger) || (x1 - x0 + 1) * (y1 - y0 + 1) > 1024) return scan;
    for (let x = x0; x <= x1; x++) {
      if (!columns.has(x)) columns.set(x, new Map());
      const column = columns.get(x);
      for (let y = y0; y <= y1; y++) {
        if (!column.has(y)) column.set(y, []);
        column.get(y).push(w);
      }
    }
  }
  return (e, n) => {
    const near = columns.get(cell(e))?.get(cell(n));
    return near ? keepOutOf(near, e, n) : null;
  };
}

export function createHumanSpacing({ humans, visitor = () => null, blockedAt = null, keepOut = [], clearOf = null, body = () => null, more = () => null, crowd = () => null, goods = [], teams = null } = {}) {
  const walls = wallsFrom(keepOut);
  const outsideWall = wallClearance(walls);
  /** T-4109: whether a body at (e, n) is in a team, or in a moving one's way. */
  const inTeam = teams ? (e, n) => teams.blocks(e, n, BODY_R_M) || teams.at(e, n) : null;
  /** T-4109: those in a moving team's way who could step nowhere this frame. */
  let stuck = [];
  /** T-4320: where the visitor was, and their pace. */
  let lastVisitor = null;
  /** T-4614: where the visitor arrived, while they stand there; and whether this is that frame. */
  let landed = null, landing = false;
  const stats = { figures: 0, pairs: 0, moved: 0, worst_m: 0 };
  const where = (a) => ({ e: a.e + (a.spaceE ?? 0), n: a.n + (a.spaceN ?? 0) });

  function gather() {
    const v = visitor();
    const list = [];
    // T-3553 (the owner, 2026-12-04: people "walking through" each other): a jaunt stop's staged
    // figures (jaunt-stage.js, not in the town's list: `more`) are people too. At Crosby's on the
    // fire night three fleeing walked through a fourth standing, frame after frame.
    const extra = more?.() ?? null;
    const staged = extra?.length ? new Set(extra) : null;
    const walkers = crowd();
    const actors = walkers?.length ? humans.actors.concat(walkers) : humans.actors;
    for (const a of staged ? new Set(actors.concat(extra)) : actors) {
      // T-4109: a stage's figures walk to its teams on purpose (a pipeman to the engine's outlet).
      a.staged = !!staged?.has(a);
      // T-4320: one not spaced this frame walks at their own pace and faces their own way.
      const out = a.disposed || a.indoors || !a.root || humans.isHeld?.(a) || humans.external?.(a.personId) === a ||
        (v && Math.hypot(a.e - v.e, a.n - v.n) > REACH_M);
      if (out) { if (a.h35) { a.h35 = null; a.paceK = 1; a.strideK = 1; a.steer = 0; } continue; }
      a.spaceE ??= 0; a.spaceN ??= 0;
      if (fixed(a) && (a.spaceE || a.spaceN)) { a.spaceE = 0; a.spaceN = 0; a.place?.(); }
      list.push(a);
    }
    return list;
  }

  // T-4009: a cell's key as one number. As a string, each figure's look ahead made some fifty of them
  // a frame, the most throwaway memory of anything drawn (a phone frees it late).
  const cellKey = (i, j) => (i + 1048576) * 2097152 + (j + 1048576);
  function cells(list, size = CELL) {
    const grid = new Map();
    for (const a of list) {
      const p = where(a);
      const k = cellKey(Math.floor(p.e / size), Math.floor(p.n / size));
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(a);
    }
    return grid;
  }
  function neighbours(grid, p, size = CELL) {
    const ce = Math.floor(p.e / size), cn = Math.floor(p.n / size), out = [];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const c = grid.get(cellKey(ce + i, cn + j));
      if (c) out.push(...c);
    }
    return out;
  }

  // Index the storefront goods once. Keep only nearby pieces for this frame's
  // checks, including the return to the route after passing someone.
  const goodsCell = AHEAD_M + MAX_M + 1;
  const stock = goods.length ? cells(goods, goodsCell) : null;
  const nearby = new Map();
  function hitsGoods(a, e, n) {
    return nearby.get(a)?.some((g) => Math.hypot(e - g.e, n - g.n) < g.r + BODY_R_M);
  }

  // Project the row of goods onto the walker's right. Merge overlapping
  // intervals so a stack of cases or a line of barrels is passed in one turn.
  function roundGoods(a, pa, fe, fn, want) {
    const ranges = [];
    for (const g of nearby.get(a)) {
      const x = g.e - pa.e, y = g.n - pa.n, ahead = x * fe + y * fn;
      const side = x * fn - y * fe, r = g.r + BODY_R_M + 0.05;
      if (ahead < -r || ahead > AHEAD_M || Math.abs(side) > MAX_M + r) continue;
      ranges.push([side - r, side + r]);
    }
    if (!ranges.length) return want;
    const aim = want ? want.e * fn - want.n * fe : 0;
    if (!ranges.some(([l, r]) => l < aim && aim < r)) {
      // Hold the passing line until the last barrel is behind us. Otherwise
      // relax() would pull us back into the same sidestep every other frame.
      if (!want && ranges.some(([l, r]) => Math.abs(l) < 1e-5 || Math.abs(r) < 1e-5)) a.givingWay = true;
      return want;
    }
    // Include the person too when our preferred passing side runs into stock.
    if (want) ranges.push([want.lat - MIN_M - 0.06, want.lat + MIN_M + 0.06]);
    ranges.sort((x, y) => x[0] - y[0]);
    let left = Infinity, right = -Infinity;
    for (const [l, r] of ranges) {
      if (l > right) {
        if (right >= aim) break;
        left = l;
      }
      right = Math.max(right, r);
    }
    for (const d of [left, right].sort((x, y) => Math.abs(x) - Math.abs(y))) {
      const e = fn * d, n = -fe * d;
      if (Math.hypot(a.spaceE + e, a.spaceN + n) > MAX_M || blockedAt?.(pa.e + e, pa.n + n)) continue;
      return { ahead: 0, e, n };
    }
    return null;
  }

  /** One pass: the pushes each figure wants, applied within its limit. Returns pairs too near. */
  function pass(list, dt, settle) {
    const grid = cells(list);
    const push = new Map();
    let pairs = 0;
    for (const a of list) {
      const pa = where(a);
      for (const b of neighbours(grid, pa)) {
        if (b === a || a.id > b.id) continue;
        const pb = where(b);
        let de = pa.e - pb.e, dn = pa.n - pb.n;
        let d = Math.hypot(de, dn);
        if (d >= MIN_M) continue;
        pairs++;
        if (d < 1e-4) { const t = hashAngle(`${a.id}|${b.id}`); de = Math.sin(t); dn = Math.cos(t); d = 0; }
        else { de /= d; dn /= d; }
        const fa = fixed(a), fb = fixed(b);
        if (fa && fb) continue;
        const wa = fa ? 0 : walking(a) ? WALKER_SHARE : 1 - WALKER_SHARE;
        const wb = fb ? 0 : walking(b) ? WALKER_SHARE : 1 - WALKER_SHARE;
        const sa = wa / (wa + wb), sb = wb / (wa + wb);
        const over = MIN_M - d + 0.005;
        if (sa) { const q = push.get(a) ?? { e: 0, n: 0 }; q.e += de * over * sa; q.n += dn * over * sa; push.set(a, q); }
        if (sb) { const q = push.get(b) ?? { e: 0, n: 0 }; q.e -= de * over * sb; q.n -= dn * over * sb; push.set(b, q); }
      }
    }
    apply(push, dt, settle, RATE_M_S);
    return { pairs, grid };
  }

  /** The pushes wanted, each within its limit (`rate` m/s while drawn), never into a wall,
   *  a building or (standing) a stair. */
  function apply(push, dt, settle, rate) {
    for (const [a, q] of push) {
      let { e, n } = q;
      const len = Math.hypot(e, n);
      const seen = shownNow(a);
      if (seen && settle) continue;           // a drawn figure takes one step a frame
      const most = seen ? rate * dt : Infinity;
      if (len > most) { e *= most / len; n *= most / len; }
      // T-4109: never pulled in past an offset it already has (a step aside for a team, up to
      // TEAM_MAX_M): that would be a jump back toward the team in one frame.
      const cap = Math.max(q.cap ?? (walls.length && outsideWall(a.e, a.n) ? WALL_MAX_M : MAX_M), Math.hypot(a.spaceE, a.spaceN));
      const ok = (de, dn) => {
        let se = a.spaceE + de, sn = a.spaceN + dn;
        const off = Math.hypot(se, sn);
        if (off > cap) { se *= cap / off; sn *= cap / off; }
        if (hitsGoods(a, a.e + se, a.n + sn) && !hitsGoods(a, a.e + a.spaceE, a.n + a.spaceN)) return null;
        if (walls.length && outsideWall(a.e + se, a.n + sn) && !outsideWall(a.e + a.spaceE, a.n + a.spaceN)) return null;
        if (blockedAt && blockedAt(a.e + se, a.n + sn) && !blockedAt(a.e + a.spaceE, a.n + a.spaceN)) return null;
        if (clearOf && !walking(a) && clearOf(a.e + se, a.n + sn) && !clearOf(a.e + a.spaceE, a.n + a.spaceN)) return null;
        if (inTeam && inTeam(a.e + se, a.n + sn) && !inTeam(a.e + a.spaceE, a.n + a.spaceN)) return null;
        return [se, sn];
      };
      // T-3553 (the owner, 2026-12-04: children overlapping at the garrison door): pushed toward a
      // wall, the figure slides along it (the push's part along each axis) rather than not moving.
      const to = ok(e, n) ?? (Math.abs(e) >= Math.abs(n) ? ok(e, 0) ?? ok(0, n) : ok(0, n) ?? ok(e, 0));
      if (!to) continue;
      a.spaceE = to[0]; a.spaceN = to[1];
      a.place?.();
      stats.moved++;
    }
  }

  /**
   * T-3553: a walker gives way to whoever is in front of them, before they meet: anyone within
   * AHEAD_M ahead and nearer their line than MIN_M (+ a little) is passed by a step to the side.
   * The side is away from where the other already is, and the right when dead ahead; two walking
   * at each other each see the other on the same hand, so they part, half the step each.
   */
  function giveWay(list, dt) {
    const grid = cells(list), reach = Math.ceil(AHEAD_M / CELL);
    const push = new Map();
    for (const a of list) {
      // T-4320: one who has looked ahead and is passing (`anticipate`) holds their line.
      a.givingWay = !!a.h35?.steering;
      if (fixed(a) || !walking(a) || !Number.isFinite(a.heading)) continue;
      const h = a.heading * Math.PI / 180, fe = Math.sin(h), fn = Math.cos(h), re = fn, rn = -fe;
      const pa = where(a);
      const ce = Math.floor(pa.e / CELL), cn = Math.floor(pa.n / CELL);
      let want = null;
      // T-4320: a drawn walker who looked ahead has already turned or slowed for the people.
      if (!a.h35?.active) for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) {
        for (const b of grid.get(cellKey(ce + i, cn + j)) ?? []) {
          if (b === a) continue;
          const pb = where(b), de = pb.e - pa.e, dn = pb.n - pa.n;
          const ahead = de * fe + dn * fn, lat = de * re + dn * rn;
          if (ahead <= 0.05 || ahead > AHEAD_M || Math.abs(lat) >= MIN_M + 0.06) continue;
          // Walking at each other (the other's way runs back along this one's): a half share.
          let share = 1;
          if (walking(b) && !fixed(b) && Number.isFinite(b.heading)) {
            const hb = b.heading * Math.PI / 180;
            if (Math.sin(hb) * fe + Math.cos(hb) * fn < -0.5) share = 0.5;
          }
          const side = Math.abs(lat) < 0.04 ? 1 : -Math.sign(lat);
          const need = (MIN_M + 0.06 - Math.abs(lat)) * share;
          // The nearest ahead decides.
          if (!want || ahead < want.ahead) want = { ahead, lat, e: re * side * need, n: rn * side * need };
        }
      }
      if (nearby.has(a)) want = roundGoods(a, pa, fe, fn, want);
      // T-4109: a standing team in their line is walked round, by its nearer end.
      // T-4320: not one their walk ends short of (the household out to its carriage).
      // T-4320: nor for one who looked ahead: they have turned for it already.
      const round = a.staged || a.h35?.active || (teams && wayClearOf(teams, a, TEAM_AHEAD_M)) ? null : teams?.roundOf(pa.e, pa.n, a.heading, TEAM_AHEAD_M, BODY_R_M) ?? null;
      if (round && (!want || round.ahead < want.ahead)) want = { ...round, cap: TEAM_MAX_M };
      if (!want) continue;
      a.givingWay = true;
      push.set(a, { e: want.e, n: want.n, cap: want.cap });
    }
    if (push.size) apply(push, dt, false, SIDESTEP_M_S);
  }

  /**
   * T-4320 (H35, "anticipate other people and transport"): where each one spaced here is going.
   * Their own walk's pace (`a.e/n` frame to frame) and their drawn body's (with their step aside),
   * each smoothed; a jump (put somewhere, handed over) starts both again.
   */
  function track(list, dt) {
    for (const a of list) {
      const p = where(a);
      let m = a.h35;
      // T-4614: `fresh`, first spaced this frame (clearVisitor: nobody has seen them here yet).
      if (!m) m = a.h35 = { e: a.e, n: a.n, ve: 0, vn: 0, de: p.e, dn: p.n, we: 0, wn: 0, se: a.spaceE, sn: a.spaceN,
        v0: null, th: 0, s: 1, planTh: 0, planS: 1, held: 0, active: false, steering: false, fresh: true };
      else m.fresh = false;
      if (dt > 0) {
        const k = 1 - Math.exp(-dt / 0.12);
        if (Math.hypot(a.e - m.e, a.n - m.n) > 3) { m.ve = m.vn = 0; m.v0 = null; }
        else { m.ve += ((a.e - m.e) / dt - m.ve) * k; m.vn += ((a.n - m.n) / dt - m.vn) * k; }
      }
      m.e = a.e; m.n = a.n; m.se = a.spaceE; m.sn = a.spaceN;
      m.active = false; m.steering = false;
    }
  }
  /** After every pass: the drawn body's pace, and where the walker faces: where it goes. */
  function settle(list, dt) {
    for (const a of list) {
      const m = a.h35;
      if (!m) continue;
      const p = where(a);
      if (dt > 0) {
        const k = 1 - Math.exp(-dt / 0.12);
        if (Math.hypot(p.e - m.de, p.n - m.dn) > 3) m.we = m.wn = 0;
        else { m.we += ((p.e - m.de) / dt - m.we) * k; m.wn += ((p.n - m.dn) / dt - m.wn) * k; }
      }
      m.de = p.e; m.dn = p.n;
      // Facing: a walker's body turns toward where it is drawn going (its walk and this frame's step
      // aside), as far as STEER_MAX_DEG, at STEER_RATE_DEG_S. Standing, back to its own heading.
      // T-4320: one who looked ahead faces the way picked, held by their walk too (they turn
      // where they stand before stepping aside: anticipate), so the turn is made before they go.
      let want = 0, follow = false;
      if (m.active) {
        want = m.th;
        // T-4320: but where the body goes on well off the way picked (pressed apart from someone,
        // drawn back out of a carriage it was walked into, a step aside quicker than the walk
        // under it), it turns to where it goes: faced the way picked, it slid sideways (crossings
        // #12, #41, #74). Not one held by their walk or stepped back out of a team's way: they
        // turn first and step after (ACROSS_DEG), and are not going on.
        if (walking(a) && !fixed(a) && Number.isFinite(a.heading)) {
          const h = a.heading * D2R, fe = Math.sin(h), fn = Math.cos(h);
          const lat = m.we * fn - m.wn * fe, fwd = m.we * fe + m.wn * fn;
          if (fwd > FOLLOW_M_S && !a.waitingFor) {
            const mot = Math.max(-STEER_MAX_DEG, Math.min(STEER_MAX_DEG, Math.atan2(lat, Math.max(fwd, 0.05)) / D2R));
            if (Math.abs(mot - m.th) > FOLLOW_DEG) { want = mot; follow = true; }
          }
        }
      } else if (walking(a) && !fixed(a) && Number.isFinite(a.heading) && dt > 0) {
        const h = a.heading * D2R, fe = Math.sin(h), fn = Math.cos(h);
        const de = a.spaceE - m.se, dn = a.spaceN - m.sn;
        const lat = (de * fn - dn * fe) / dt, fwd = m.ve * fe + m.vn * fn + (de * fe + dn * fn) / dt;
        if (Math.hypot(lat, fwd) > 0.15) want = Math.max(-STEER_MAX_DEG, Math.min(STEER_MAX_DEG, Math.atan2(lat, Math.max(fwd, 0.05)) / D2R));
      }
      const most = (follow ? 2 * STEER_RATE_DEG_S : STEER_RATE_DEG_S) * dt, now = a.steer ?? 0;
      a.steer = now + Math.max(-most, Math.min(most, want - now));
      if (Math.abs(a.steer) < 0.01) a.steer = 0;
      if (!m.active) {
        m.s = Math.min(1, m.s + PACE_RATE_S * dt); m.th = 0; m.planTh = 0; m.planS = 1; m.held = 0;
        if (a.yields) { a.paceK = m.s; a.strideK = m.s; }
      }
    }
  }

  /**
   * T-4320: a drawn walker looks LOOK_S ahead at where everyone near will be (the people at their
   * own pace and way, the visitor, the teams driven on, a standing team's body, the walls and the
   * goods) and picks a way on: straight, or turned off it up to STEER_MAX_DEG, at their pace or
   * slowed (`paceK`, which humans.js and crowd.js walk at), the least off their own that keeps
   * PASS_M from everyone. Turned, their walk carries them off their line by a step aside (`spaceE`)
   * and their body faces that way (`steer`), so nobody slides sideways; two meeting both keep right.
   * Where two ways cross, whoever reaches the crossing first goes on and the other gives way.
   */
  /** T-4320: whether a walk ends in a doorway or through it (its last point on a sill, humans.js
   *  `y`), or in a building; the one coming out ends out of doors. */
  function goesIn(a) {
    const q = a.path?.pts?.[a.path.pts.length - 1];
    return !!q && (q.y != null || !!blockedAt?.(q.e, q.n));
  }

  /**
   * T-4320: whether a body walking straight on (along (fe, fn), their heading) `lat` m to the right
   * of their walk runs into a STANDING team's body within `reach` m: a way round someone that boxes
   * the walker in against a carriage at the kerb (crossing #23: passing the visitor on the road side
   * of the walk with the household's carriage just ahead, they went on round it in the road and
   * back into it). Straight on, not along the walk's later legs: followed round its turns, the
   * lane changed which way round a talk across the walk one went and held them there (#50).
   */
  function laneShut(a, fe, fn, lat, reach) {
    const r = BODY_R_M + 0.05, le = a.e + fn * lat, ln = a.n - fe * lat;
    for (const b of teams.list) {
      if (b.moving || !Number.isFinite(b.x0) || Math.hypot(b.e - a.e, b.n - a.n) > b.r + reach + Math.abs(lat)) continue;
      for (let s = 0.3; s <= reach; s += 0.25) {
        const de = le + fe * s - b.e, dn = ln + fn * s - b.n, x = b.c * de + b.s * dn, z = b.s * de - b.c * dn;
        if (x >= b.x0 - r && x <= b.x1 + r && z >= b.z0 - r && z <= b.z1 + r) return true;
      }
    }
    return false;
  }

  function anticipate(list, dt, vis) {
    if (!(dt > 0)) return;
    const size = 3, grid = cells(list, size), reach = Math.ceil(LOOK_M / size);
    const push = new Map();
    for (const a of list) {
      const m = a.h35;
      if (!m || !walking(a) || !Number.isFinite(a.heading) || !shownNow(a)) continue;
      if (a.tow || a.state === 'seated' || a.mounted) continue;
      const onSill = a.standY != null;
      m.sillT = onSill ? (m.sillT ?? 0) + dt : 0;
      // Only a walk that takes the slowing and a figure that turns to the way it steps (`yields`:
      // humans.js, crowd.js) anticipates; anyone else keeps giveWay's step aside (T-3553, T-4109).
      if (!a.yields) continue;
      const h = a.heading * D2R, fe = Math.sin(h), fn = Math.cos(h), re = fn, rn = -fe;
      // Their own pace: the walk's, undone of the slowing it was given.
      const sp = Math.hypot(m.ve, m.vn), k0 = a.yields ? a.paceK ?? 1 : 1;
      if (k0 > 0.3 && sp > 0.2) m.v0 = Math.min(6, sp / k0);
      const v0 = m.v0 ?? (a.pathV || a.walkSpeed || WALK_M_S);
      const pa = where(a);
      const ce = Math.floor(pa.e / size), cn = Math.floor(pa.n / size);
      const others = [];
      for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) {
        for (const b of grid.get(cellKey(ce + i, cn + j)) ?? []) {
          if (b === a) continue;
          const pb = where(b), de = pb.e - pa.e, dn = pb.n - pa.n, d = Math.hypot(de, dn);
          if (d > LOOK_M) continue;
          const mb = b.h35;
          // One in a doorway (on its sill) goes on through it: those walking about it give way, and
          // anyone further off is passed once out of it (on the sill there is no room to turn); one
          // coming the other way through the same doorway is seen sooner, to wait for.
          if (onSill && ((walking(b) && !fixed(b) && d > 2 * BODY_R_M) || d > (walking(b) && b.standY != null ? 2.4 : 1.2))) continue;
          let ve = mb?.we ?? 0, vn = mb?.wn ?? 0;
          // Two through one doorway the opposite ways: the one in it first goes on, as if the other
          // were not there, and the other waits for them; stepping in together, the one coming out
          // goes on and the one going in waits (the way people let others out first).
          if (onSill && walking(b) && b.standY != null && Number.isFinite(b.heading) &&
            Math.cos((b.heading - a.heading) * D2R) < -0.5) {
            const sa = m.sillT ?? 0, sb = mb?.sillT ?? 0, ina = goesIn(a), inb = goesIn(b);
            if (Math.abs(sa - sb) > 0.25 ? sa > sb : ina === inb ? a.id < b.id : inb) continue;
            ve = Math.sin(b.heading * D2R) * (mb?.v0 ?? WALK_M_S); vn = Math.cos(b.heading * D2R) * (mb?.v0 ?? WALK_M_S);
            others.push({ e: pb.e, n: pb.n, ve, vn, need: PASS_M });
            continue;
          }
          // Where two ways cross, the one who reaches the crossing later gives way: the one first
          // goes on as if the other were not coming; the other sees them come on at their own pace.
          if (walking(b) && !fixed(b) && Number.isFinite(b.heading) && mb) {
            const hb = b.heading * D2R, ge = Math.sin(hb), gn = Math.cos(hb);
            const x = fe * gn - fn * ge;
            if (Math.abs(x) > 0.4) {
              const vb0 = mb.v0 ?? WALK_M_S;
              const ta = (de * gn - dn * ge) / x / Math.max(0.3, v0), tb = (de * fn - dn * fe) / x / Math.max(0.3, vb0);
              if (ta > -0.3 && tb > -0.3 && ta < LOOK_S + 1 && tb < LOOK_S + 1) {
                const first = Math.abs(ta - tb) > 0.15 ? ta < tb : a.id < b.id;
                if (first && d > PASS_M) continue;
                if (!first) { ve = ge * vb0; vn = gn * vb0; }
              }
            }
          }
          others.push({ e: pb.e, n: pb.n, ve, vn, need: PASS_M });
        }
      }
      if (vis) {
        const d = Math.hypot(vis.e - pa.e, vis.n - pa.n);
        // T-4614: with VISITOR_ROOM_M about them where there is room (the nearer, the dearer).
        if (d < LOOK_M) others.push({ e: vis.e, n: vis.n, ve: vis.ve, vn: vis.vn, need: VISITOR_ROOM_M });
      }
      const nearTeam = teams?.list?.some((b) => Math.hypot(b.e - pa.e, b.n - pa.n) < b.r + LOOK_M + Math.abs(b.v ?? 0) * LOOK_S);
      const off = Math.hypot(a.spaceE, a.spaceN);
      if (!others.length && !nearTeam && !nearby.has(a) && off < 0.02 && m.planS >= 1 && m.planTh === 0) continue;
      m.active = true;
      // (Only where their walk itself goes into a building, through its door, is the building no bar.)
      const baseBlocked = blockedAt?.(a.e, a.n) ?? false;
      // Where their walk ends, they stop: nobody is passed, slowed for or walked round beyond it.
      const left = wayLeft(a);
      // A standing team across their way is walked round by its nearer end (T-4109 roundOf): the
      // step aside that takes them past it is where they aim, a way round seen from the start.
      const lat0 = a.spaceE * re + a.spaceN * rn;
      const round = nearTeam && !a.staged && !onSill && wayClearOf(teams, a, TEAM_AHEAD_M + 2) !== true
        ? teams.roundOf(pa.e, pa.n, a.heading, TEAM_AHEAD_M + 2, BODY_R_M) : null;
      // A walk going on through a door (into a building, a few steps on) is taken back onto its
      // own line before the door: a step aside there walks into its jamb.
      const door = !round && !baseBlocked && blockedAt && DOOR_AHEAD_M.some((x) => x <= left + 0.3 && blockedAt(a.e + fe * x, a.n + fn * x));
      const aim = round ? lat0 + round.e * re + round.n * rn : door ? 0 : null;
      // T-4320: a lane that runs into a standing team ahead (no further than their walk goes) costs
      // a way round taken into it; where they must walk round the team (`aim`), that rules.
      const stillNear = aim == null && !a.staged && !onSill && teams?.list?.some((b) => !b.moving && Number.isFinite(b.x0) &&
        Math.hypot(b.e - pa.e, b.n - pa.n) < b.r + LANE_M + PASS_MAX_M);
      const shut = new Map();
      const laneCost = (lat) => {
        if (!stillNear) return 0;
        const key = Math.round(lat * 10);
        if (!shut.has(key)) shut.set(key, laneShut(a, fe, fn, key / 10, Math.min(LANE_M, left - 0.3)) ? LANE_COST : 0);
        return shut.get(key);
      };
      let best = null, straight = 0;
      for (const th of onSill ? [0] : STEERS) for (const s of PACES) {
        const dir = h + th * D2R, vce = Math.sin(dir) * v0 * s, vcn = Math.cos(dir) * v0 * s;
        // Their step aside after a second of it: back toward their way is better.
        const lat1 = a.spaceE * re + a.spaceN * rn + Math.sin(th * D2R) * v0 * s;
        // And within PASS_MAX_M (or just past the end of a standing team) after half a second: the
        // way is picked again every frame and turned back from as they near the edge. Held to it
        // after a whole second, one walking round a carriage was slowed to a creep short of its
        // end, waited there, and gave up the way round for one along its side and into it (T-4320,
        // crossings #32 and #38).
        const latH = lat0 + Math.sin(th * D2R) * v0 * s * 0.5;
        if (Math.abs(latH) > Math.max(PASS_MAX_M, Math.abs(aim ?? 0) + 0.3) && Math.abs(latH) > Math.abs(lat0)) continue;
        // Held back a while, they press on: standing still costs more the longer it has gone on.
        let cost = 1.2 * Math.abs(th) / STEER_MAX_DEG + (1.2 + 2.5 * Math.min(1, m.held / PATIENCE_S)) * (1 - s)
          + (th < 0 ? 0.3 * Math.abs(th) / STEER_MAX_DEG : 0)
          + (aim == null ? 0.15 * Math.max(0, Math.abs(lat1) - 0.3) : 0.8 * Math.min(2, Math.abs(lat1 - aim)))
          + 0.3 * (Math.abs(th - m.planTh) / STEER_MAX_DEG + Math.abs(s - m.planS))
          + laneCost(lat1);
        const arrive = s > 0 ? left / (v0 * s) : Infinity;
        let hits = 0;
        for (const t of LOOK_AT_S) {
          const w = 1 / (0.5 + t);
          if (t > arrive + 0.2) break;
          const pe = pa.e + vce * t, pn = pa.n + vcn * t;
          for (const o of others) {
            const d = Math.hypot(pe - (o.e + o.ve * t), pn - (o.n + o.vn * t));
            if (d < o.need) hits += (d < 2 * BODY_R_M ? 40 : 10) * (o.need - d) / o.need * w;
          }
          if (nearTeam && !a.staged && teams.within?.(pe, pn, t, BODY_R_M + 0.02)) hits += 25 * w;
          if (t <= 1.2) {
            if (!baseBlocked && blockedAt?.(pe, pn)) cost += 30 * w;
            if (walls.length && outsideWall(pe, pn)) cost += 30 * w;
            if (hitsGoods(a, pe, pn)) cost += 20 * w;
          }
        }
        cost += hits;
        if (th === 0 && s === 1) straight = hits;
        if (!best || cost < best.cost) best = { cost, th, s };
      }
      best ??= { th: 0, s: 1 };
      m.planTh = best.th; m.planS = best.s;
      // Turned and paced toward the way picked, as a body turns and slows.
      const most = STEER_RATE_DEG_S * dt;
      m.th += Math.max(-most, Math.min(most, best.th - m.th));
      m.s += Math.max(-PACE_RATE_S * dt, Math.min(PACE_RATE_S * dt, best.s - m.s));
      // Passing still (straight on would come too near someone), they hold the line they took.
      m.steering = Math.abs(m.th) > 0.5 || m.s < 0.99 || straight > 0.05;
      // Waiting on someone still going by is no stand-off; waiting where nobody near is moving is.
      const goingBy = others.some((o) => Math.hypot(o.ve, o.vn) > 0.3 && Math.hypot(o.e - pa.e, o.n - pa.n) < 3);
      m.held = m.s < 0.3 && !goingBy ? m.held + dt : Math.max(0, m.held - dt);
      if (a.yields) { a.paceK = m.s * Math.cos(m.th * D2R); a.strideK = m.s; }
      // Held by their walk (a step into a team's way refused: humans.js keepOff), they wait where they
      // are, turning to the way picked (settle); a way well across their own (ACROSS_DEG) they step
      // along once they face it: alongside a wagon going by, toward its tail. Their walk is held, so
      // that step is all of their going; stepped while still facing their way, it was a slide sideways.
      const across = Math.abs(a.steer ?? 0) >= ACROSS_DEG && Math.sign(a.steer) === Math.sign(m.th);
      const side = a.waitingFor && !across ? 0 : Math.sin(m.th * D2R) * v0 * m.s * dt;
      // As far as the way picked may take them (past PASS_MAX_M round a long standing team): capped
      // short of it, their body faced a way they were not going.
      if (Math.abs(side) > 1e-5) push.set(a, { e: re * side, n: rn * side, cap: Math.max(PASS_MAX_M, Math.abs(aim ?? 0) + 0.3) });
    }
    if (push.size) apply(push, dt, false, Infinity);
  }

  /** T-4320: one whose walk has carried their step aside into a building or a standing team's body: back onto their way. */
  function clearBlocked(list, dt) {
    if (!blockedAt && !teams) return;
    const into = (e, n) => !!blockedAt?.(e, n) || !!teams?.blocks(e, n, BODY_R_M - 0.02);
    for (const a of list) {
      if (fixed(a) || !(a.spaceE || a.spaceN)) continue;
      const p = where(a);
      if (!into(p.e, p.n) || into(a.e, a.n)) continue;
      const off = Math.hypot(a.spaceE, a.spaceN), most = shownNow(a) ? SIDESTEP_M_S * dt : off;
      const k = Math.max(0, off - most) / off;
      a.spaceE *= k; a.spaceN *= k;
      if (off - most <= 0) { a.spaceE = 0; a.spaceN = 0; }
      a.place?.();
      stats.moved++;
    }
  }

  /**
   * T-4109: anyone in a moving team's way steps out of it, square across its heading, to the
   * nearer side unless something stands there; one who cannot is listed for the team to wait for.
   */
  function clearTeams(list, dt) {
    stuck = [];
    for (const a of list) {
      if (fixed(a)) continue;
      const p = where(a);
      let to = teams.clearOf(p.e, p.n, BODY_R_M);
      if (!to) continue;
      // A walker already crossing goes on out the side they are walking to, not back against
      // their own stride (which reads as walking on the spot): the side reached sooner first.
      const striding = walking(a) && !a.waitingFor;
      if (striding && Number.isFinite(a.heading) && to.length > 1) {
        const h = a.heading * Math.PI / 180, fe = Math.sin(h), fn = Math.cos(h);
        const time = (q) => { const de = q.e - p.e, dn = q.n - p.n, L = Math.hypot(de, dn) || 1e-6;
          return L / Math.max(0.2, TEAM_STEP_M_S + WALK_M_S * (de * fe + dn * fn) / L); };
        to = [...to].sort((x, y) => time(x) - time(y));
      }
      const seen = shownNow(a);
      let done = false;
      for (const q of to) {
        let e = q.e - p.e, n = q.n - p.n;
        // A walker's own stride goes on under them (their walk is theirs), so they step the faster.
        const len = Math.hypot(e, n), most = seen ? (TEAM_STEP_M_S + (striding ? WALK_M_S : 0)) * dt : Infinity;
        if (len > most) { e *= most / len; n *= most / len; }
        let se = a.spaceE + e, sn = a.spaceN + n;
        const off = Math.hypot(se, sn);
        if (off > TEAM_MAX_M + 1e-6) continue;
        // Where they are going must be standable: not a wall, a building, a stair or another team.
        if (walls.length && outsideWall(q.e, q.n)) continue;
        if (blockedAt && blockedAt(q.e, q.n)) continue;
        if (clearOf && !walking(a) && clearOf(q.e, q.n)) continue;
        if (teams.blocks(q.e, q.n, BODY_R_M)) continue;
        a.spaceE = se; a.spaceN = sn;
        a.givingWay = true;
        a.place?.();
        stats.moved++;
        stats.teams++;
        done = true;
        break;
      }
      if (!done) stuck.push(a);
    }
  }

  /** T-3520: anyone whose body reaches into a keep-out wall is moved out past it. */
  function clearWalls(list, dt) {
    for (const a of list) {
      if (fixed(a)) continue;
      const p = where(a);
      // Out of one wall can be into the next lodge's: out of each in turn, a few at most.
      let q = outsideWall(p.e, p.n);
      if (!q) continue;
      for (let k = 0; k < 4; k++) { const r = outsideWall(q.e, q.n); if (!r) break; q = r; }
      let e = q.e - p.e, n = q.n - p.n;
      const len = Math.hypot(e, n), seen = shownNow(a);
      const most = seen ? RATE_M_S * dt : Infinity;
      if (len > most) { e *= most / len; n *= most / len; }
      let se = a.spaceE + e, sn = a.spaceN + n;
      const off = Math.hypot(se, sn);
      if (off > WALL_MAX_M) { se *= WALL_MAX_M / off; sn *= WALL_MAX_M / off; }
      a.spaceE = se; a.spaceN = sn;
      a.place?.();
      stats.moved++;
      stats.walls = (stats.walls ?? 0) + 1;
    }
  }

  /** T-3554: anyone standing in a stair is stepped out to the nearest place clear of it. */
  function clearStairs(list, dt) {
    for (const a of list) {
      if (fixed(a) || walking(a)) continue;
      const p = where(a);
      const q = clearOf(p.e, p.n);
      if (!q) continue;
      let e = q.e - p.e, n = q.n - p.n;
      const len = Math.hypot(e, n), seen = shownNow(a);
      const most = seen ? RATE_M_S * dt : Infinity;
      if (len > most) { e *= most / len; n *= most / len; }
      let se = a.spaceE + e, sn = a.spaceN + n;
      const off = Math.hypot(se, sn);
      if (off > WALL_MAX_M) { se *= WALL_MAX_M / off; sn *= WALL_MAX_M / off; }
      a.spaceE = se; a.spaceN = sn;
      a.place?.();
      stats.moved++;
      stats.stairs = (stats.stairs ?? 0) + 1;
    }
  }

  /** T-3553: a walking figure nearer the visitor than VISITOR_M steps round them. T-4614: and
   *  about a visitor who has just arrived, everyone makes LAND_ROOM_M (a stage's figures excepted). */
  function clearVisitor(list, v, dt) {
    for (const a of list) {
      if (fixed(a)) continue;
      const walks = walking(a);
      // Nobody has seen them where they are: the visitor has just arrived and they are not drawn,
      // or first show this frame, or it is the frame of the arrival (a cut), or the clock is held
      // (the arrival screen); or, at any time, one of the crowd is made a whole figure this frame
      // who was not drawn before (`cameUnseen`, crowd.js: the fair's people wait unseen for a
      // figure). Those stand clear at once, straight out from the visitor, standing or walking.
      const drawn = shownNow(a), fresh = !!a.h35?.fresh;
      const arrival = !a.staged && ((fresh && !!a.cameUnseen) || (!!landed && (!drawn || fresh || landing || !(dt > 0))));
      if (!walks && !v.pressing && !arrival) continue;
      const room = arrival ? LAND_ROOM_M : VISITOR_M;
      const p = where(a);
      let de = p.e - v.e, dn = p.n - v.n;
      const d = Math.hypot(de, dn);
      if (d >= room) continue;
      if (d < 1e-4) { const t = hashAngle(`${a.id}|visitor`); de = Math.sin(t); dn = Math.cos(t); }
      else { de /= d; dn /= d; }
      // Round, not back: to the side of their own way that they are already on (seeded when
      // dead ahead), with a little of straight away, so one walking at the visitor passes by.
      // A stander pressed on steps across the visitor's way, as one does for someone passing.
      const way = arrival ? null : walks ? a.heading : v.bearing;
      if (Number.isFinite(way)) {
        const h = way * Math.PI / 180, he = Math.sin(h), hn = Math.cos(h);
        let side = de * hn - dn * he;                       // + : to their right
        if (Math.abs(side) < 0.2) side = Math.sin(hashAngle(`${a.id}|side`)) >= 0 ? 1 : -1;
        const re = hn * Math.sign(side), rn = -he * Math.sign(side);
        const ae = re + de * 0.5, an = rn + dn * 0.5, k = Math.hypot(ae, an) || 1;
        de = ae / k; dn = an / k;
      }
      const len = Math.min(room - d + 0.005, drawn && !arrival ? (walks ? VISITOR_RATE_M_S : STANDER_RATE_M_S) * dt : Infinity);
      if (!(len > 0)) continue;
      // Straight out, or failing that (a wall, a stair, a team there) round to either hand.
      const cap = arrival ? Math.max(MAX_M, LAND_ROOM_M + 0.4) : MAX_M;
      const tries = !arrival ? [[de, dn]] : [[de, dn], [de * 0.5 - dn * 0.866, dn * 0.5 + de * 0.866], [de * 0.5 + dn * 0.866, dn * 0.5 - de * 0.866], [-dn, de], [dn, -de]];
      for (const [te, tn] of tries) {
        let se = a.spaceE + te * len, sn = a.spaceN + tn * len;
        const off = Math.hypot(se, sn);
        if (off > cap) { se *= cap / off; sn *= cap / off; }
        if (walls.length && outsideWall(a.e + se, a.n + sn) && !outsideWall(a.e + a.spaceE, a.n + a.spaceN)) continue;
        if (hitsGoods(a, a.e + se, a.n + sn)) continue;
        if (blockedAt && blockedAt(a.e + se, a.n + sn) && !blockedAt(a.e + a.spaceE, a.n + a.spaceN)) continue;
        if (!walks && clearOf && clearOf(a.e + se, a.n + sn) && !clearOf(a.e + a.spaceE, a.n + a.spaceN)) continue;
        if (inTeam && inTeam(a.e + se, a.n + sn) && !inTeam(a.e + a.spaceE, a.n + a.spaceN)) continue;
        a.spaceE = se; a.spaceN = sn;
        a.place?.();
        stats.moved++;
        stats.visitor++;
        break;
      }
    }
  }

  /** Walkers let their step aside go again, where that brings nobody too near. */
  function relax(list, grid, dt, v = null) {
    for (const a of list) {
      if (!(a.spaceE || a.spaceN) || fixed(a) || a.givingWay) continue;
      const seen = shownNow(a);
      if (seen && !walking(a)) continue;
      const off = Math.hypot(a.spaceE, a.spaceN);
      // T-4320: a walker eases back onto their way as they walk on (a turn of under 20 degrees),
      // not while they stand waiting (a slide sideways on the spot).
      const m = a.h35, rate = m && seen ? Math.min(RELAX_M_S, 0.35 * Math.hypot(m.ve, m.vn)) : RELAX_M_S;
      const k = seen ? Math.max(0, off - rate * dt) / off : 0;
      const se = a.spaceE * k, sn = a.spaceN * k;
      const p = { e: a.e + se, n: a.n + sn };
      let clear = !(walls.length && outsideWall(p.e, p.n)) && !(clearOf && !walking(a) && clearOf(p.e, p.n));
      if (hitsGoods(a, p.e, p.n)) clear = false;
      // T-3553: and not back into the visitor's way.
      if (clear && v && Math.hypot(p.e - v.e, p.n - v.n) < (landed && !a.staged ? LAND_ROOM_M : VISITOR_M)) clear = false;
      // T-4109: and not back into a team, or a moving one's way.
      if (clear && inTeam && inTeam(p.e, p.n)) clear = false;
      if (clear && teams && !a.staged && walking(a) && Number.isFinite(a.heading) && !wayClearOf(teams, a, TEAM_AHEAD_M) && teams.roundOf(p.e, p.n, a.heading, TEAM_AHEAD_M, BODY_R_M)) clear = false;
      for (const b of neighbours(grid, p)) {
        if (b === a) continue;
        const q = where(b);
        if (Math.hypot(p.e - q.e, p.n - q.n) < MIN_M) { clear = false; break; }
      }
      if (!clear) continue;
      a.spaceE = Math.abs(se) < 1e-4 ? 0 : se;
      a.spaceN = Math.abs(sn) < 1e-4 ? 0 : sn;
      a.place?.();
    }
  }

  return {
    stats,
    /** One frame, after every layer that moves figures. */
    update(dt) {
      if (!humans || humans.shown === false || !(dt >= 0)) return;
      const list = gather();
      nearby.clear();
      if (stock) for (const a of list) {
        const close = neighbours(stock, where(a), goodsCell).filter((p) => !p.gone?.());
        if (close.length) nearby.set(a, close);
      }
      stats.figures = list.length;
      stats.moved = 0; stats.walls = 0; stats.stairs = 0; stats.visitor = 0; stats.teams = 0;
      let last = null;
      track(list, dt);
      // Out of the walls first; the passes after never push anyone back into one.
      if (walls.length) clearWalls(list, dt);
      if (clearOf) clearStairs(list, dt);
      clearBlocked(list, dt);
      // T-3553: a passer-by goes round the visitor on foot.
      const v = body?.() ?? null;
      // T-4320: the visitor's own pace, for those who look ahead.
      let vis = null;
      // T-4614: arrived somewhere (the first frame on foot, or a move no walk makes); it holds
      // while they stand there.
      landing = !!v && (!lastVisitor || Math.hypot(v.e - lastVisitor.e, v.n - lastVisitor.n) > LAND_JUMP_M);
      if (!v) landed = null;
      else if (landing) landed = { e: v.e, n: v.n };
      else if (landed && Math.hypot(v.e - landed.e, v.n - landed.n) > LAND_HOLD_M) landed = null;
      if (v) {
        const k = dt > 0 ? 1 - Math.exp(-dt / 0.12) : 0;
        if (!lastVisitor || Math.hypot(v.e - lastVisitor.e, v.n - lastVisitor.n) > 3 || !(dt > 0)) lastVisitor = { e: v.e, n: v.n, ve: 0, vn: 0 };
        else { lastVisitor.ve += ((v.e - lastVisitor.e) / dt - lastVisitor.ve) * k; lastVisitor.vn += ((v.n - lastVisitor.n) / dt - lastVisitor.vn) * k; lastVisitor.e = v.e; lastVisitor.n = v.n; }
        vis = lastVisitor;
      } else lastVisitor = null;
      // T-4320: drawn walkers look ahead and turn or slow before anyone is in their way.
      anticipate(list, dt, vis);
      if (v) clearVisitor(list, v, dt);
      // T-3553: walkers step aside for whoever is in their way before they meet.
      giveWay(list, dt);
      // T-4109: and everyone out of a moving team's way (after giveWay, which clears the flag).
      if (teams) clearTeams(list, dt);
      else stuck = [];
      // Figures not drawn are settled at once; a few passes take a crowd apart.
      for (let i = 0; i < ITERATIONS; i++) {
        last = pass(list, dt, i > 0);
        if (!last.pairs) break;
      }
      relax(list, last ? cells(list) : new Map(), dt, v);
      settle(list, dt);
      // How near the nearest pair stands now (for the harness).
      let worst = Infinity, pairs = 0;
      const grid = cells(list);
      for (const a of list) {
        const pa = where(a);
        for (const b of neighbours(grid, pa)) {
          if (b === a || a.id > b.id) continue;
          const pb = where(b), d = Math.hypot(pa.e - pb.e, pa.n - pb.n);
          if (d < worst) worst = d;
          if (d < MIN_M - 0.02) pairs++;
        }
      }
      stats.pairs = pairs;
      stats.worst_m = Number.isFinite(worst) ? +worst.toFixed(3) : null;
    },
    /** Where a figure stands now, offset and all (local ENU). */
    where,
    /** T-4109: those in a moving team's way who could not step out of it this frame, where they stand. */
    inTeamsWay() { return stuck.map((a) => ({ id: a.id, ...where(a) })); },
  };
}
