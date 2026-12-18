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

export function createHumanSpacing({ humans, visitor = () => null, blockedAt = null, keepOut = [], clearOf = null, body = () => null, more = () => null, crowd = () => null, goods = [], teams = null } = {}) {
  const walls = wallsFrom(keepOut);
  /** T-4109: whether a body at (e, n) is in a team, or in a moving one's way. */
  const inTeam = teams ? (e, n) => teams.blocks(e, n, BODY_R_M) || teams.at(e, n) : null;
  /** T-4109: those in a moving team's way who could step nowhere this frame. */
  let stuck = [];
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
      if (a.disposed || a.indoors || !a.root) continue;
      if (humans.isHeld?.(a)) continue;
      if (humans.external?.(a.personId) === a) continue;     // a driver on his seat
      if (v && Math.hypot(a.e - v.e, a.n - v.n) > REACH_M) continue;
      a.spaceE ??= 0; a.spaceN ??= 0;
      if (fixed(a) && (a.spaceE || a.spaceN)) { a.spaceE = 0; a.spaceN = 0; a.place?.(); }
      list.push(a);
    }
    return list;
  }

  function cells(list, size = CELL) {
    const grid = new Map();
    for (const a of list) {
      const p = where(a);
      const k = `${Math.floor(p.e / size)},${Math.floor(p.n / size)}`;
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(a);
    }
    return grid;
  }
  function neighbours(grid, p, size = CELL) {
    const ce = Math.floor(p.e / size), cn = Math.floor(p.n / size), out = [];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const c = grid.get(`${ce + i},${cn + j}`);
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
      const cap = Math.max(q.cap ?? (walls.length && keepOutOf(walls, a.e, a.n) ? WALL_MAX_M : MAX_M), Math.hypot(a.spaceE, a.spaceN));
      const ok = (de, dn) => {
        let se = a.spaceE + de, sn = a.spaceN + dn;
        const off = Math.hypot(se, sn);
        if (off > cap) { se *= cap / off; sn *= cap / off; }
        if (hitsGoods(a, a.e + se, a.n + sn) && !hitsGoods(a, a.e + a.spaceE, a.n + a.spaceN)) return null;
        if (walls.length && keepOutOf(walls, a.e + se, a.n + sn) && !keepOutOf(walls, a.e + a.spaceE, a.n + a.spaceN)) return null;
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
      a.givingWay = false;
      if (fixed(a) || !walking(a) || !Number.isFinite(a.heading)) continue;
      const h = a.heading * Math.PI / 180, fe = Math.sin(h), fn = Math.cos(h), re = fn, rn = -fe;
      const pa = where(a);
      const ce = Math.floor(pa.e / CELL), cn = Math.floor(pa.n / CELL);
      let want = null;
      for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) {
        for (const b of grid.get(`${ce + i},${cn + j}`) ?? []) {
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
      const round = a.staged ? null : teams?.roundOf(pa.e, pa.n, a.heading, TEAM_AHEAD_M, BODY_R_M) ?? null;
      if (round && (!want || round.ahead < want.ahead)) want = { ...round, cap: TEAM_MAX_M };
      if (!want) continue;
      a.givingWay = true;
      push.set(a, { e: want.e, n: want.n, cap: want.cap });
    }
    if (push.size) apply(push, dt, false, SIDESTEP_M_S);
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
        if (walls.length && keepOutOf(walls, q.e, q.n)) continue;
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
      let q = keepOutOf(walls, p.e, p.n);
      if (!q) continue;
      for (let k = 0; k < 4; k++) { const r = keepOutOf(walls, q.e, q.n); if (!r) break; q = r; }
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

  /** T-3553: a walking figure nearer the visitor than VISITOR_M steps round them. */
  function clearVisitor(list, v, dt) {
    for (const a of list) {
      if (fixed(a)) continue;
      const walks = walking(a);
      if (!walks && !v.pressing) continue;
      const p = where(a);
      let de = p.e - v.e, dn = p.n - v.n;
      const d = Math.hypot(de, dn);
      if (d >= VISITOR_M) continue;
      if (d < 1e-4) { const t = hashAngle(`${a.id}|visitor`); de = Math.sin(t); dn = Math.cos(t); }
      else { de /= d; dn /= d; }
      // Round, not back: to the side of their own way that they are already on (seeded when
      // dead ahead), with a little of straight away, so one walking at the visitor passes by.
      // A stander pressed on steps across the visitor's way, as one does for someone passing.
      const way = walks ? a.heading : v.bearing;
      if (Number.isFinite(way)) {
        const h = way * Math.PI / 180, he = Math.sin(h), hn = Math.cos(h);
        let side = de * hn - dn * he;                       // + : to their right
        if (Math.abs(side) < 0.2) side = Math.sin(hashAngle(`${a.id}|side`)) >= 0 ? 1 : -1;
        const re = hn * Math.sign(side), rn = -he * Math.sign(side);
        const ae = re + de * 0.5, an = rn + dn * 0.5, k = Math.hypot(ae, an) || 1;
        de = ae / k; dn = an / k;
      }
      const seen = shownNow(a);
      const len = Math.min(VISITOR_M - d + 0.005, seen ? (walks ? VISITOR_RATE_M_S : STANDER_RATE_M_S) * dt : Infinity);
      let se = a.spaceE + de * len, sn = a.spaceN + dn * len;
      const off = Math.hypot(se, sn);
      if (off > MAX_M) { se *= MAX_M / off; sn *= MAX_M / off; }
      if (walls.length && keepOutOf(walls, a.e + se, a.n + sn) && !keepOutOf(walls, a.e + a.spaceE, a.n + a.spaceN)) continue;
      if (hitsGoods(a, a.e + se, a.n + sn)) continue;
      if (blockedAt && blockedAt(a.e + se, a.n + sn) && !blockedAt(a.e + a.spaceE, a.n + a.spaceN)) continue;
      if (!walks && clearOf && clearOf(a.e + se, a.n + sn) && !clearOf(a.e + a.spaceE, a.n + a.spaceN)) continue;
      if (inTeam && inTeam(a.e + se, a.n + sn) && !inTeam(a.e + a.spaceE, a.n + a.spaceN)) continue;
      a.spaceE = se; a.spaceN = sn;
      a.place?.();
      stats.moved++;
      stats.visitor++;
    }
  }

  /** Walkers let their step aside go again, where that brings nobody too near. */
  function relax(list, grid, dt, v = null) {
    for (const a of list) {
      if (!(a.spaceE || a.spaceN) || fixed(a) || a.givingWay) continue;
      const seen = shownNow(a);
      if (seen && !walking(a)) continue;
      const off = Math.hypot(a.spaceE, a.spaceN);
      const k = seen ? Math.max(0, off - RELAX_M_S * dt) / off : 0;
      const se = a.spaceE * k, sn = a.spaceN * k;
      const p = { e: a.e + se, n: a.n + sn };
      let clear = !(walls.length && keepOutOf(walls, p.e, p.n)) && !(clearOf && !walking(a) && clearOf(p.e, p.n));
      if (hitsGoods(a, p.e, p.n)) clear = false;
      // T-3553: and not back into the visitor's way.
      if (clear && v && Math.hypot(p.e - v.e, p.n - v.n) < VISITOR_M) clear = false;
      // T-4109: and not back into a team, or a moving one's way.
      if (clear && inTeam && inTeam(p.e, p.n)) clear = false;
      if (clear && teams && !a.staged && walking(a) && Number.isFinite(a.heading) && teams.roundOf(p.e, p.n, a.heading, TEAM_AHEAD_M, BODY_R_M)) clear = false;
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
      // Out of the walls first; the passes after never push anyone back into one.
      if (walls.length) clearWalls(list, dt);
      if (clearOf) clearStairs(list, dt);
      // T-3553: a passer-by goes round the visitor on foot.
      const v = body?.() ?? null;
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
