/**
 * boat-pilot.js — take the helm of any boat: a schooner, a Mackinaw boat, a rowboat, a canoe, a
 * pirogue (T-3612).
 *
 * The owner, 2026-11-16: "I would also like you to have the option to drive the boat on your own
 * and pilot each boat down the river or in the lake ... Would be nice if I can board and pilot the
 * schooners and all boats".
 *
 * A layer that owns a boat (vessels.js, crossings.js) hands this a CRAFT:
 *   { id, name, kind, masted, length, beam, draft, helm: { x, y, z } (the eye, in the boat's
 *     frame: x ahead, y up from the water, z to starboard), pose: { e, n, bearing },
 *     begin(), move(pose, { speed, rudder }), end() }
 * and this steers it by the scene's navigation rules (data/boats/vessels_<scene>.json
 * `navigation`, written by tools/lay_vessels.py): the water must float the hull (its draft,
 * or only real water inside the harbour channel), nothing may cross a pier crib, a wharf deck
 * or a bridge that stops its kind (a drawbridge whose draw is down stops a masted vessel, a
 * raft bridge stops everything), nor another hull.
 *
 * The keys are the team's (transport-interactions.js): forward sets the pace and it holds,
 * back takes way off her (held, she goes astern), sideways is the helm. Look stays the
 * visitor's; the view turns with the boat. Go ashore puts the visitor down on the nearest
 * dry ground or deck, or, out on the lake, has a boat row them in.
 *
 * T-4413 (Kevin, 2026-12-18: "everything you could board or drive you should be able to do both",
 * "Or just ride if there is a captain also"): a CRAFT may carry its own `rules` ({ nav(), ground(e,
 * n), hulls() }) where its water is not the scene's vessels file (the 1933 lagoons); and `ride(craft,
 * plan)` takes her with her captain at the helm (boat-captain.js): he sails the plan, the visitor
 * stands at her `seat` (or beside the helm) and looks about, and `takeHelm()` hands the helm over.
 *
 * Kevin, 2026-12-25: "the boat max can go at 6 knots and i want to be able to go all the way to 30,
 * dont change the throttle". A push ahead still brings her to the pace she had and she holds it; held
 * on, she goes on gathering way as slowly as ever to five times that (drive-speed.js), and let go she
 * holds what she has. Her captain keeps to her own pace.
 *
 * Kevin, 2026-12-25: "i got stuck at the bridge here is there something you can add to help avoid
 * getting stuck like this". So: she takes way off by herself short of a swing bridge not yet open and
 * gathers it again as it opens; making for one, she is drawn into line with the clear water beside its
 * pier (`rules.passage`) while the helm is let be; where she touches something with open water beside
 * it she is fended off round it; and held fast while the visitor keeps pushing, she is worked on
 * through the bridge, or round to the nearest open water. What has come to lie on her (a span swung onto its pier, another
 * hull) never holds her.
 */
import { bearingToYaw } from './angles.js';
import { createDriveView } from './drive-view.js';
import { createBoardWay, hullKeys, toFrame, eyeTo, eyeOf, bearingTo } from './board-way.js';
import { createCaptain } from './boat-captain.js';
import { TOP_SCALE, brakes } from './drive-speed.js';
import { nearestStand } from './nearest-stand.js';

const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const turn = (a, b) => ((b - a + 540) % 360) - 180;
/** The pace she is fended off at (m/s), how far to the side a way round is looked for past her beam (m). */
const FEND_M_S = 1.2, FEND_SIDE_M = 14;
/** Pushed this long and held fast (s), she is worked clear, at this pace (m/s), to open water within this (m). */
const STUCK_S = 1.5, CLEAR_M_S = 4, CLEAR_REACH_M = 160;
/** How fast she is drawn over into line with a bridge's clear water at most (m/s). */
const DRAW_M_S = 2.5;
/** A swing bridge not yet open is stood off by this much more than her stopping way (m). */
const STAND_OFF_M = 6;
const DEFAULT_KIND = { draft_m: 0.3, masted: false, max_speed_m_s: 1.6, turn_deg_s: 20, accel: 0.4 };

function insidePoly(e, n, pts) {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [x, y] = pts[i], [a, b] = pts[j];
    if ((y > n) !== (b > n) && e < (a - x) * (n - y) / (b - y) + x) hit = !hit;
  }
  return hit;
}

function segsCross(p1, p2, q1, q2) {
  const d = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const d1 = d(q1, q2, p1), d2 = d(q1, q2, p2), d3 = d(p1, p2, q1), d4 = d(p1, p2, q2);
  return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0));
}

function segSegDist(a, b, c, d) {
  const sd = (p, s0, s1) => {
    const dx = s1[0] - s0[0], dy = s1[1] - s0[1], L2 = dx * dx + dy * dy;
    const t = L2 ? clamp(((p[0] - s0[0]) * dx + (p[1] - s0[1]) * dy) / L2, 0, 1) : 0;
    return Math.hypot(p[0] - s0[0] - t * dx, p[1] - s0[1] - t * dy);
  };
  if (segsCross(a, b, c, d)) return 0;
  return Math.min(sd(a, c, d), sd(b, c, d), sd(c, a, b), sd(d, a, b));
}

/** The hull's keel line and its two sides at the waterline, as segments in ENU. */
export function hullLines(e, n, bearing, length, beam) {
  const b = bearing * DEG, fe = Math.sin(b), fn = Math.cos(b), se = fn, sn = -fe;
  const P = (x, z) => [e + fe * x + se * z, n + fn * x + sn * z];
  const h = length / 2, w = beam / 2;
  return {
    keel: [P(h, 0), P(-h, 0)],
    sides: [[P(h * 0.8, w * 0.6), P(-h * 0.85, w * 0.9)], [P(h * 0.8, -w * 0.6), P(-h * 0.85, -w * 0.9)]],
    points: [P(h, 0), P(-h, 0), P(h * 0.5, w), P(h * 0.5, -w), P(-h * 0.5, w), P(-h * 0.5, -w), P(0, w), P(0, -w)],
  };
}

/**
 * Why a craft cannot lie at (e, n, bearing), or null when it can. `ground(e, n)` is the bed's
 * height (the water is 0); `hulls()` the other hulls on the water. `skip` (a Set of obstacle and
 * hull ids, or the obstacle itself where it has none) is let be; `by(o)` is told what stopped her.
 */
export function blockedAt(nav, craft, e, n, bearing, { ground, hulls = () => [], depth = true, only = null, skip = null, by = null } = {}) {
  const k = nav?.kinds?.[craft.kind] ?? DEFAULT_KIND;
  const draft = craft.draft ?? k.draft_m;
  const masted = craft.masted ?? k.masted;
  const L = craft.length, B = craft.beam;
  const lines = hullLines(e, n, bearing, L, B);
  const bounds = nav?.bounds;
  if (bounds) {
    for (const [pe, pn] of lines.points) {
      if (pe < bounds.e[0] || pe > bounds.e[1] || pn < bounds.n[0] || pn > bounds.n[1]) return 'the edge of the map';
    }
  }
  const channel = nav?.channel?.length > 2 ? nav.channel : null;
  if (depth) {
    for (const [pe, pn] of lines.points) {
      const d = -ground(pe, pn);
      const need = channel && insidePoly(pe, pn, channel) ? (nav.channel_depth_m ?? 0.3) : draft + (nav?.under_keel_m ?? 0.15) * 0.5;
      if (d < need) return d < 0.05 ? 'aground on the bank' : 'too shallow for her draft';
    }
  }
  if (only === 'depth') return null;
  for (const o of nav?.obstacles ?? []) {
    if ((o.stops === 'masted' && !masted) || skip?.has(o.id ?? o)) continue;
    const pts = o.pts;
    const hit = lines.points.some(([pe, pn]) => insidePoly(pe, pn, pts))
      || [lines.keel, ...lines.sides].some(([a, b]) => pts.some((p, i) => segsCross(a, b, p, pts[(i + 1) % pts.length])));
    if (hit) {
      by?.(o);
      return { pier: 'the pier', wharf: 'a wharf', drawbridge: 'the draw is down', bridge: 'the bridge is too low for her masts', raft_bridge: 'the raft bridge',
        swing_bridge: 'the bridge is closed', swing_bridge_moving: 'the bridge is swinging',
        // T-4407: the 1893 fair's launches (launch-circuit-1893.js)
        float: 'the landing float', lake: 'the launches keep off the lake',
        // T-4407: the Viking and the whaleback keep to the open lake (lake-craft-1893.js)
        inlet: 'she keeps to the open lake',
        // T-4413: a fixed footbridge over a fair lagoon, too low to pass under but at its launch opening
        low_bridge: 'the bridge is too low to pass under', landing: 'a boat landing' }[o.kind] ?? 'something in the way';
    }
  }
  for (const h of hulls()) {
    if (h.id === craft.id || skip?.has(h.id)) continue;
    const other = hullLines(h.e, h.n, h.bearing, h.length, h.beam);
    if (Math.hypot(h.e - e, h.n - n) > (h.length + L) / 2 + 4) continue;
    if (segSegDist(lines.keel[0], lines.keel[1], other.keel[0], other.keel[1]) < (h.beam + B) / 2 + 0.2) { by?.(h); return 'another boat'; }
  }
  return null;
}

/**
 * The nearest swing bridge not open yet ahead of her bow (shut, or its swing's circle while it
 * turns), out to `reach`: { m (metres of open water to it, Infinity for none), o (the obstacle) }.
 */
export function swingAhead(nav, craft, p, reach) {
  const b = p.bearing * DEG, fe = Math.sin(b), fn = Math.cos(b), h = craft.length / 2, w = craft.beam / 2;
  const best = { m: Infinity, o: null };
  for (const o of nav?.obstacles ?? []) {
    if (o.kind !== 'swing_bridge' && o.kind !== 'swing_bridge_moving') continue;
    for (const z of [0, w, -w]) {
      const a = [p.e + fe * h + fn * z, p.n + fn * h - fe * z], c = [a[0] + fe * reach, a[1] + fn * reach];
      o.pts.forEach((q, i) => {
        const r = o.pts[(i + 1) % o.pts.length], de = r[0] - q[0], dn = r[1] - q[1];
        const D = (c[0] - a[0]) * dn - (c[1] - a[1]) * de;
        if (Math.abs(D) < 1e-9) return;
        const t = ((q[0] - a[0]) * dn - (q[1] - a[1]) * de) / D, u = ((q[0] - a[0]) * (c[1] - a[1]) - (q[1] - a[1]) * (c[0] - a[0])) / D;
        if (t >= 0 && t <= 1 && u >= 0 && u <= 1) { if (t * reach < best.m) { best.m = t * reach; best.o = o; } }
      });
    }
  }
  return best;
}

/** How far she would sooner be moved over (m) than turned by one degree. */
const TURN_COST_M = 0.35;
/**
 * The nearest pose she can lie in with open water ahead of her, moved over and turned as little as
 * may be (a short way over before a long way round, so she goes on the way she was going).
 * `test(e, n, bearing)` is why she cannot lie there, or null; `fixed` the same with no other hull
 * counted, for the way there. `from` metres off at the least; `ahead`, never back past where she is.
 * Null where there is none within `reach` metres.
 */
export function openWater(craft, p, test, { fixed = test, reach = CLEAR_REACH_M, from = 0, ahead = false } = {}) {
  const L = craft.length;
  const turns = [0];
  for (let k = 15; k <= 180; k += 15) { turns.push(k); if (k < 180) turns.push(-k); }
  const lead = (e, n, brg) => {
    const fe = Math.sin(brg * DEG), fn = Math.cos(brg * DEG);
    for (const k of [0, 0.35, 0.7, 1.05, 1.4]) if (test(e + fe * L * k, n + fn * L * k, brg)) return false;
    return true;
  };
  const pe0 = Math.sin(p.bearing * DEG), pn0 = Math.cos(p.bearing * DEG);
  // Over the water and under no bridge, all the way there.
  const wayTo = (e, n, brg) => [0.3, 0.55, 0.8].every((f) => !fixed(p.e + (e - p.e) * f, p.n + (n - p.n) * f, brg));
  let best = null;
  for (let r = from; r <= reach && !(best && r >= best.cost); r += r < 24 ? 3 : r < 60 ? 6 : 12) {
    const spots = r === 0 ? 1 : Math.min(24, Math.max(8, Math.round((2 * Math.PI * r) / 8)));
    for (let i = 0; i < spots; i++) {
      const a = (p.bearing + (i / spots) * 360) * DEG, e = p.e + Math.sin(a) * r, n = p.n + Math.cos(a) * r;
      const on = (e - p.e) * pe0 + (n - p.n) * pn0;
      if (ahead && on < -2) continue;
      for (const t of turns) {
        if (ahead && Math.abs(t) > 75) break;
        const cost = r + Math.abs(t) * TURN_COST_M + Math.max(0, -on) * 0.6;
        if (best && cost >= best.cost) break;
        const brg = (p.bearing + t + 360) % 360;
        if (lead(e, n, brg) && (r < 9 || wayTo(e, n, brg))) { best = { e, n, bearing: brg, cost }; break; }
      }
    }
  }
  return best;
}

/** T-4407: from this near on her own deck the eye walks to the helm; from farther it is taken there (m). */
const HELM_WALK_M = 6;
/**
 * @param {object} o
 *   nav () => the scene's navigation rules · ground (e, n) => bed height · hulls () => every
 *   hull on the water · standable (e, n) => true where the visitor can be put down · onBoard
 *   (craft, aboard) · say (text) · reducedMotion () => true when a change of view is not glided (Settings › Look › Motion when not given)
 *   · now () => seconds, the way aboard's clock (a test's; performance.now when not given)
 *   · transfer () => the view's quick fade, for a way too long to walk the eye along (T-4407)
 */
export function createBoatPilot({ nav: sceneNav = () => null, ground: sceneGround, hulls: sceneHulls = () => [], standable = () => false, onBoard = () => {}, say = () => {},
  reducedMotion, now, transfer = () => {} } = {}) {
  let craft = null, cruise = 0, astern = false, rudder = 0, speed = 0, blocked = null, lastBearing = null;
  // T-4413: her own water's rules while she is held, where she brings them; the scene's otherwise.
  const nav = () => (craft?.rules?.nav ? craft.rules.nav() : sceneNav());
  const ground = (e, n) => (craft?.rules?.ground ? craft.rules.ground(e, n) : sceneGround?.(e, n));
  const hulls = () => (craft?.rules?.hulls ? craft.rules.hulls() : sceneHulls());
  // T-4413: her captain while he sails her (boat-captain.js), and the walk to the helm when he hands it over.
  let captain = null, handOver = false;
  // Kevin, 2026-12-25: the way she keeps above her old top (m/s) and whether the visitor holds her to it;
  // the side she is fended off to; how long she has been pushed and held fast; and her way to open water.
  let over = 0, pushing = false, fend = null, stuckFor = 0, asking = false, working = null, easing = null, workedTo = null, stuckAt = null;
  /** Ids of what already lies on her where she is: it never holds her. */
  const lyingOn = (rules, p, ask) => {
    const skip = new Set();
    for (let i = 0; i < 8; i++) {
      let o = null;
      if (!blockedAt(rules, craft, p.e, p.n, p.bearing, { ...ask, skip, by: (x) => { o = x; } }) || !o) break;
      skip.add(o.id ?? o);
    }
    return skip;
  };
  let landing = null;
  // T-3553 (Kevin, 2026-12-11: "all of them should have a boarding and deboarding animation not just
  // flash jump and you are driving"): taking a boat, the eye walks to her side, over the rail and to
  // the helm; going ashore, back over the rail to the spot on the bank or the deck (board-way.js).
  const boardWay = createBoardWay({ ...(reducedMotion ? { reducedMotion } : {}), ...(now ? { now } : {}) });
  let stepOn = false, stepping = null, boardedFrom = null, cameFrom = null;
  // T-4118: from the helm, from behind and above, or from overhead (drive-view.js); V steps through them.
  const eye = createDriveView({ reducedMotion });
  /** Moving again: held fast no longer once she is a few metres off, or has touched nothing for a while. */
  function freed(p, dt) {
    if (!stuckAt) { stuckFor = 0; return; }
    stuckFor += asking ? dt : 0; stuckAt.hit += dt;
    if (stuckAt.hit > 3 || Math.hypot(p.e - stuckAt.e, p.n - stuckAt.n) > 5) { stuckAt = null; stuckFor = 0; }
  }
  /** One step of the way to open water: over whatever held her, turning as she goes. */
  function workOn(dt) {
    const w = working, to = w.legs[0];
    if (!w.from) {
      const p = craft.pose;
      w.from = { e: p.e, n: p.n, bearing: p.bearing }; w.t = 0;
      w.T = Math.max(1.5, Math.hypot(to.e - p.e, to.n - p.n) / CLEAR_M_S, Math.abs(turn(p.bearing, to.bearing)) / 30);
    }
    w.t = Math.min(1, w.t + dt / w.T);
    const f = w.t * w.t * (3 - 2 * w.t);
    craft.move({ e: w.from.e + (to.e - w.from.e) * f, n: w.from.n + (to.n - w.from.n) * f,
      bearing: (w.from.bearing + turn(w.from.bearing, to.bearing) * f + 360) % 360 }, { speed: 0.5, rudder: 0 });
    speed = 0; blocked = null;
    if (w.t >= 1) { w.legs.shift(); w.from = null; if (!w.legs.length) working = null; }
  }
  /** Where she is against a passage's line: `s` metres past its near end, `x` metres to the right of it. */
  function alongLine(line, p) {
    const fe = Math.sin(line.bearing * DEG), fn = Math.cos(line.bearing * DEG), de = p.e - line.a[0], dn = p.n - line.a[1];
    return { s: de * fe + dn * fn, x: de * fn - dn * fe, L: Math.hypot(line.b[0] - line.a[0], line.b[1] - line.a[1]) };
  }
  /**
   * Making for an open swing bridge (`rules.passage`: the line of clear water beside its pier), she is
   * drawn over and round into that line, the less the harder the visitor has the helm over.
   */
  function drawIn(rules, p, k, dt) {
    const line = rules.passage?.(craft, 150);
    if (!line) return null;
    const { s, x, L } = alongLine(line, p);
    const off = turn(p.bearing, line.bearing);
    if (s > L || Math.abs(off) > 70 || Math.abs(x) > 60) return null;
    const let_ = 1 - 0.8 * Math.abs(rudder);
    // Over to it before its near end; there, square with it.
    const left = Math.max(1, -s), over_ = clamp(-x * Math.max(0.5, speed / left * 1.6), -DRAW_M_S, DRAW_M_S) * let_ * dt;
    const step = Math.abs(over_) > Math.abs(x) ? -x : over_;
    const rate = Math.max(k.turn_deg_s, 6) * 1.3 * let_ * dt;
    return { turn: clamp(off, -rate, rate), e: Math.cos(line.bearing * DEG) * step, n: -Math.sin(line.bearing * DEG) * step };
  }
  /**
   * She touches something ahead: is there open water to one side of it, near enough to be pushed off
   * to? Then she is set over that way at a walk, keeping her heading, and goes on; true while she is.
   */
  function fendOff(rules, ask, p, dt) {
    const fe = Math.sin(p.bearing * DEG), fn = Math.cos(p.bearing * DEG), L = craft.length;
    const free = (x, z) => !blockedAt(rules, craft, p.e + fe * x + fn * z, p.n + fn * x - fe * z, p.bearing, ask);
    if (!fend || (fend.t -= dt) <= 0) {
      const was = fend?.side ?? 0;
      fend = null;
      for (let z = 1; z <= craft.beam / 2 + FEND_SIDE_M && !fend; z += 1) {
        // the side she is already going to first, then the side of her helm, then either
        for (const side of was < 0 || (!was && rudder < 0) ? [-1, 1] : [1, -1]) {
          if (free(0, side * z) && free(L * 0.3, side * z) && free(L * 0.6, side * z)) { fend = { side, t: 0.6 }; break; }
        }
      }
      if (!fend) return false;
    }
    // sliding along it she keeps the way of her old top speed; else at a walk
    const d = FEND_M_S * dt, slide = Math.min(speed, 0.5 * (rules?.kinds?.[craft.kind] ?? DEFAULT_KIND).max_speed_m_s);
    for (const x of [slide * dt, d * 0.6, 0, -d * 0.6]) {
      if (!free(x, fend.side * d)) continue;
      speed = Math.min(speed, Math.max(x / dt, FEND_M_S));
      craft.move({ e: p.e + fe * x + fn * fend.side * d, n: p.n + fn * x - fe * fend.side * d, bearing: p.bearing }, { speed, rudder });
      return true;
    }
    fend = null;
    return false;
  }
  const still = () => { over = 0; pushing = false; fend = null; stuckFor = 0; asking = false; working = null; easing = null; workedTo = null; stuckAt = null; };
  const pilot = {
    get active() { return !!craft; },
    get craft() { return craft; },
    get speed() { return speed; },
    get blocked() { return blocked; },
    get cruise() { return cruise; },
    /** Why she is taking way off, or lies waiting, by herself (a swing bridge not open yet), or null. */
    get easing() { return easing; },
    /** True while she is being worked round to open water. */
    get working() { return !!working; },
    /** T-4118: the view at the helm: 'helm', 'chase' or 'overhead'. */
    get view() { return eye.view; },
    /** T-4118: the next view (V, the bar's view key); null when no boat is held. */
    cycleView() { return craft && !boardWay.active ? eye.cycle() : null; },
    /** T-3553: true while the eye goes aboard to the helm or ashore. */
    get stepping() { return !!(stepOn || stepping || boardWay.active); },
    /** T-4413: true while her captain sails her and the visitor rides. */
    get captained() { return !!captain; },
    /** T-4413: 'under way', 'alongside' (being laid at her berth) or 'moored'; null at the visitor's helm. */
    get captainPhase() { return captain?.phase ?? null; },

    /**
     * T-4413: aboard as a passenger: her captain sails `plan` (boat-captain.js loopPlan or
     * outAndBackPlan). False if a boat is already held or there is no plan.
     */
    ride(c, plan) {
      if (craft || !c || !plan?.pts?.length) return false;
      if (!pilot.take(c)) return false;
      captain = createCaptain(plan, c);
      return true;
    },
    /** T-4413: the captain hands the visitor the helm; the eye walks from her deck to it. */
    takeHelm() {
      if (!craft || !captain) return false;
      captain = null; handOver = true;
      return true;
    },

    /** Aboard and at the helm (`aboard`: from a seat or the deck of this same boat). False if a boat is already held. */
    take(c, { aboard = false } = {}) {
      if (craft || !c) return false;
      craft = c;
      cruise = 0; astern = false; rudder = 0; speed = 0; blocked = null; lastBearing = null; still();
      eye.reset(); captain = null; handOver = false;
      stepOn = boardWay.moves && (aboard ? 'aboard' : 'on'); stepping = null; landing = null; boardedFrom = null; cameFrom = null; boardWay.cancel();
      try { c.begin(); } catch { /* the layer keeps the boat as it was */ }
      onBoard(c, true);
      return true;
    },

    /**
     * Before the walk: the movement keys are the helm while aboard. A push forward sets the
     * pace and it holds; a pull back takes the way off, and held from a stand goes astern.
     */
    drive(intent) {
      if (!craft || !intent) return false;
      // T-4413: her captain has the helm: the keys move nobody; the visitor looks about.
      if (captain) { pushing = false; asking = false; intent.forward = 0; intent.strafe = 0; intent.rise = 0; intent.sprint = false; return true; }
      const f = clamp(intent.forward ?? 0, -1, 1), s = clamp(intent.strafe ?? 0, -1, 1);
      const push = Math.hypot(f, s);
      const along = push > 0.15 && Math.abs(f) >= Math.abs(s) - 1e-9;
      pushing = along && f > 0 && push > 0.9;
      asking = push > 0.3;
      if (along && f > 0) { cruise = Math.max(cruise, Math.min(1, push)); astern = false; }
      else if (along && f < 0) {
        over = 0;
        if (speed > 0.15) cruise = 0;
        else astern = true;
        cruise = 0;
      } else if (astern && !(along && f < 0)) astern = false;
      rudder = Math.abs(s) > 0.1 ? s : 0;
      intent.forward = 0; intent.strafe = 0; intent.rise = 0; intent.sprint = false;
      return true;
    },

    /** One frame: the boat makes her way, turns to her helm, and stops short of what she meets. */
    update(dt) {
      if (!craft) return;
      dt = Math.min(Math.max(dt, 0), 0.1);
      if (captain) {
        // T-4413: the captain sets the helm a visitor would; laying her alongside, he puts her there.
        const cmd = captain.steer(craft.pose, speed, blocked, dt);
        if (cmd.glide) {
          speed = cmd.done ? 0 : 0.3; cruise = 0; astern = false; rudder = 0; blocked = null;
          craft.move(cmd.glide, { speed, rudder: 0 });
          return;
        }
        cruise = cmd.cruise; astern = cmd.astern; rudder = cmd.rudder;
      }
      const rules = nav();
      const k = rules?.kinds?.[craft.kind] ?? DEFAULT_KIND;
      const max = k.max_speed_m_s;
      const a = k.accel ?? 0.3;
      const stop = brakes(a * 1.6, max);
      const p = craft.pose;
      if (working) { workOn(dt); return; }
      // Held on, she goes on past her old top; let go, she holds what way she has.
      let target = astern ? -0.35 * max : pushing && !captain ? TOP_SCALE * max : Math.max(cruise * max, over);
      easing = null;
      if (!captain && target > 0) {
        // Short of a swing bridge not open yet she takes way off by herself, and goes on once it is.
        const by = swingAhead(rules, craft, p, stop.distance(Math.max(speed, 0)) * 1.25 + STAND_OFF_M + 20);
        const lim = brakes(a * 1.6 * 0.85, max).speedFor(Math.max(0, by.m - STAND_OFF_M));
        // Not lined up with the clear water beside its pier yet: no faster than leaves the time for it.
        const line = rules.passage?.(craft, 150) ?? null;
        if (line) {
          const { s, x } = alongLine(line, p);
          if (s < 0 && Math.abs(x) > 1.5 && Math.abs(x) < 60) target = Math.min(target, Math.max(0.6, (-s * DRAW_M_S) / Math.abs(x)));
        }
        if (target > lim) { target = lim; if (lim < speed + 0.3) easing = by.o.wait || 'the bridge is opening'; }
      }
      speed += clamp(target - speed, -stop.at(speed) * dt, a * dt);
      if (Math.abs(speed) < 0.005 && target === 0) speed = 0;
      if (pushing && !captain) over = speed > max ? speed : 0;
      // Steerage way: a big hull answers her helm only when moving; a small boat pivots on her oars.
      const way = craft.masted ? clamp(Math.abs(speed) / 1.4, 0.12, 1) : clamp(0.45 + Math.abs(speed) / max, 0.45, 1.2);
      const dB = rudder * k.turn_deg_s * way * dt * (speed < -0.05 ? -1 : 1);
      const drawn = !captain && (speed > 0.3 || easing) ? drawIn(rules, p, k, dt) : null;
      const nb = (p.bearing + dB + (drawn?.turn ?? 0) + 360) % 360;
      const ne = p.e + Math.sin(nb * DEG) * speed * dt + (drawn?.e ?? 0), nn = p.n + Math.cos(nb * DEG) * speed * dt + (drawn?.n ?? 0);
      // A boat already touching (taken off a bank, left in the shallows) may work herself off:
      // only a crib, a deck, a bridge or another hull stops her until she floats free.
      let ask = { ground, hulls, depth: !blockedAt(rules, craft, p.e, p.n, p.bearing, { ground, hulls, depth: true, only: 'depth' }) };
      let why = (ne !== p.e || nn !== p.n || dB) ? blockedAt(rules, craft, ne, nn, nb, ask) : null;
      if (why) {
        // What lies on her where she is (a span swung over her, a hull come alongside) does not hold her.
        const skip = lyingOn(rules, p, ask);
        if (skip.size) { ask = { ...ask, skip }; why = blockedAt(rules, craft, ne, nn, nb, ask); }
      }
      if (!why) {
        craft.move({ e: ne, n: nn, bearing: nb }, { speed, rudder });
        blocked = null; fend = null; freed(p, dt);
        return;
      }
      if (!captain) {
        // Open water beside what she touches: she is fended off round it, at a walk.
        if (speed > 0 && fendOff(rules, ask, p, dt)) { blocked = null; freed(p, dt); return; }
        // Pushed and held fast: worked round to the nearest open water.
        if (!stuckAt) stuckAt = { e: p.e, n: p.n, hit: 0 };
        stuckAt.hit = 0;
        stuckFor = asking || speed ? stuckFor + dt : 0;
        if (stuckFor > STUCK_S) {
          const test = (e, n, b) => blockedAt(rules, craft, e, n, b, { ground, hulls });
          // At an open swing bridge, on through it; anywhere else, to open water.
          const line = rules.passage?.(craft, 30, true) ?? null;
          const fixed = (e, n, b) => blockedAt(rules, craft, e, n, b, { ground });
          // Held again near where she was last worked to: further on this time.
          const again = workedTo && Math.hypot(workedTo.e - p.e, workedTo.n - p.n) < craft.length + 25;
          const from = again ? workedTo.r + 12 : 0;
          const at = line ? { e: line.b[0], n: line.b[1], bearing: line.bearing } : p;
          // On the way she was going if there is any, the hulls lying there let be if they leave none;
          // back the way she came only from a blind end.
          const to = openWater(craft, at, test, { fixed, ahead: true, from }) ?? openWater(craft, at, fixed, { ahead: true, from })
            ?? (line ? null : openWater(craft, at, test, { fixed, from }) ?? openWater(craft, at, fixed, { from }));
          workedTo = to || line ? { e: (to ?? at).e, n: (to ?? at).n, r: Math.max(from, to ? Math.hypot(to.e - at.e, to.n - at.n) : 0) } : null;
          stuckFor = 0; stuckAt = null;
          if (line || to) {
            working = { legs: line ? [...(alongLine(line, p).s < 0 ? [{ e: line.a[0], n: line.a[1], bearing: line.bearing }] : []),
              at, ...(to ? [to] : [])] : [to], from: null, t: 0, T: 1 };
            speed = 0; cruise = 0; over = 0; astern = false; blocked = null; fend = null;
            say(line ? 'Working her through the bridge' : 'Working her round to open water');
            return;
          }
        }
      }
      // Whatever stops her takes her way off; turning where she lies is still allowed if that is clear.
      const turnBlocked = dB ? blockedAt(rules, craft, p.e, p.n, nb, ask) : 'still';
      craft.move({ e: p.e, n: p.n, bearing: turnBlocked ? p.bearing : nb }, { speed: 0, rudder });
      if (why !== blocked && !captain) say(`Held: ${why}`);
      blocked = why;
      speed = 0; cruise = 0; over = 0; astern = false;
    },

    /** After the walk: the eye is at the helm. The view turns with the boat. */
    hold(walker, WALK) {
      const s = walker?.state;
      if (!s) return false;
      const eyeH = WALK?.eyeHeight ?? 1.6;
      const floorAt = (e, n) => { const g = walker.surfaceAt?.(e, n); return Number.isFinite(g) ? g : ground?.(e, n); };
      if (stepping && !craft) {
        // T-3553: ashore: from the eye where it is, over her rail and down onto the bank or the deck.
        const st = stepping;
        if (!st.begun) {
          st.begun = true;
          const fr = st.frame, lf = toFrame(fr, st.to.e, st.to.n), g = floorAt(st.to.e, st.to.n);
          const landEye = (Number.isFinite(g) ? g : fr.y) + eyeH;
          boardWay.begin({ dir: 'off', from: eyeOf(walker), frame: fr, follow: false, eyeH, ground: floorAt,
            nodes: [...hullKeys({ side: Math.sign(lf.r) || 1, beam: st.beam, f: clamp(lf.f, -st.length / 2 + 0.8, st.length / 2 - 0.8),
              fromEye: landEye - fr.y, deckEye: st.deckEye }).reverse(), { e: st.to.e, n: st.to.n, y: landEye, bearing: bearingTo(st.to.e, st.to.n, fr.e, fr.n) }] });
        }
        const q = boardWay.place(null, null);
        if (q) { eyeTo(walker, q, eyeH); if (!q.done) return true; }
        stepping = null;
      }
      if (landing && !craft) {
        const l = landing; landing = null;
        walker.teleport({ local_e: l.e, local_n: l.n, yaw_deg: walker.bearingDeg, pitch_deg: l.level ? 0 : s.pitch / DEG });
        return false;
      }
      if (!craft) return false;
      if (s.flying) { pilot.leave({ land: false }); return false; }
      const p = craft.pose, helm = craft.helm ?? { x: 0, y: 1.6, z: 0 };
      // T-4413: riding, the visitor stands at her passenger place (beside her helm when she names none).
      const h = captain ? (craft.seat ?? { x: helm.x - Math.min(2, (craft.length ?? 6) * 0.12), y: helm.y, z: helm.z ? -helm.z : -Math.min(0.7, (craft.beam ?? 2) * 0.25) }) : helm;
      const b = p.bearing * DEG, fe = Math.sin(b), fn = Math.cos(b);
      const water = p.y ?? 0;
      const seat = { e: p.e + fe * h.x + fn * h.z, n: p.n + fn * h.x - fe * h.z, y: water + h.y };
      // T-3553: taking her, the eye goes from where the visitor stood to her side, over the rail and
      // to the helm; from a bank too far to step from (a schooner hailed in the stream) a boat puts
      // them alongside first.
      const fr = { e: p.e, n: p.n, y: water, bearing: p.bearing };
      if (stepOn) {
        const already = stepOn === 'aboard';
        stepOn = false;
        const from = eyeOf(walker);
        // T-4407: already aboard, from a seat or her deck: a few steps to the helm are walked; from the
        // far end of a long deck the eye is there at once (`transfer`), never flown through what lies between
        if (from && already) {
          cameFrom = { e: from.e, n: from.n };
          if (Math.hypot(from.e - seat.e, from.n - seat.n) < HELM_WALK_M && Math.abs(from.y - seat.y) < 1.2) {
            boardWay.begin({ dir: 'on', from, frame: fr, seatEye: seat, endBearing: p.bearing, eyeH, ground: floorAt, nodes: ['seat'] });
          } else transfer();
        } else if (from) {
          const lf = toFrame(fr, from.e, from.n), half = Math.max(0.3, (craft.beam ?? 2) / 2), L = craft.length ?? 6;
          const fAt = clamp(lf.f, -L / 2 + 0.8, L / 2 - 0.8);
          const far = Math.hypot(Math.max(0, Math.abs(lf.r) - half), Math.max(0, Math.abs(lf.f) - L / 2)) > 8;
          const nodes = hullKeys({ side: Math.sign(lf.r) || 1, beam: craft.beam ?? 2, f: fAt, fromEye: far ? 0.9 : from.y - water, deckEye: h.y });
          // where they stepped aboard is where they step off again, while she still lies there
          boardedFrom = far ? null : { e: from.e, n: from.n };
          cameFrom = { e: from.e, n: from.n };
          boardWay.begin({ dir: 'on', from, frame: fr, seatEye: seat, endBearing: p.bearing, eyeH, ground: floorAt, nodes: [...nodes, 'seat'] });
        }
      }
      if (handOver) {
        // T-4413: handed the helm, the visitor walks along her deck to it.
        handOver = false;
        const from = eyeOf(walker);
        if (from && boardWay.moves) boardWay.begin({ dir: 'on', from, frame: fr, seatEye: seat, endBearing: p.bearing, eyeH, ground: floorAt, nodes: ['seat'] });
      }
      if (boardWay.active) {
        const q = boardWay.place(fr, seat);
        if (q) { eyeTo(walker, q, eyeH); if (q.done) lastBearing = p.bearing; return true; }
      }
      // T-4118: the view picked (the helm's, behind, overhead), never below the bank or the water.
      const floor = (fe2, fn2) => { const g = ground?.(fe2, fn2); return Number.isFinite(g) ? Math.max(water, g) : water; };
      const { e, n, y, pitch, above } = eye.place(seat, { e: p.e, n: p.n, y: water, bearing: p.bearing, length: craft.length }, { floor, pitch: s.pitch });
      s.e = e; s.n = n; s.eyeY = y;
      if (pitch !== null) s.pitch = pitch;
      s.groundY = y - (WALK?.eyeHeight ?? 1.6);
      s.altitude = above; s.stepEase = 0; s.bob = 0;
      // Taking the helm, the visitor faces her bow; after that the view turns with her.
      s.yaw = bearingToYaw(lastBearing === null ? p.bearing : (walker.bearingDeg + turn(lastBearing, p.bearing) + 360) % 360);
      lastBearing = p.bearing;
      walker.apply();
      return true;
    },

    /**
     * Go ashore: the nearest dry ground or deck within a long step of the side, or, from out on
     * the water, the nearest anywhere (a boat rows the visitor in). Returns the words said.
     */
    leave({ land = true } = {}) {
      if (!craft) return null;
      const c = craft;
      let to = null, far = false;
      if (land) {
        const p = c.pose;
        const reach = c.beam / 2 + 6;
        const near = (r0, r1, dr, steps) => {
          for (let r = r0; r <= r1; r += dr) {
            let best = null;
            for (let i = 0; i < steps; i++) {
              const a = (i / steps) * Math.PI * 2;
              const e = p.e + Math.sin(a) * r, n = p.n + Math.cos(a) * r;
              if (standable(e, n)) { const d = Math.hypot(e - p.e, n - p.n); if (!best || d < best.d) best = { e, n, d }; }
            }
            if (best) return best;
          }
          return null;
        };
        // T-3553: back onto the quay or bank they stepped aboard from, while she still lies alongside it
        if (boardedFrom && standable(boardedFrom.e, boardedFrom.n)) {
          const lf = toFrame({ e: p.e, n: p.n, bearing: p.bearing }, boardedFrom.e, boardedFrom.n);
          if (Math.abs(lf.r) - c.beam / 2 <= 6 && Math.abs(lf.f) - c.length / 2 <= 2) to = { ...boardedFrom, d: Math.hypot(boardedFrom.e - p.e, boardedFrom.n - p.n) };
        }
        to ??= near(c.beam / 2 + 0.8, reach + c.length / 2, 1, 36);
        // Kevin, 2026-12-25: "you should always be able to exit": the nearest walkable ground however
        // far, else where they came aboard from.
        if (!to) { to = nearestStand(p.e, p.n, standable, { from: reach + c.length / 2 }) ?? (cameFrom ? { ...cameFrom } : null); far = !!to; }
        if (!to) { say('No shore to put you on'); return null; }
        // Ashore from the view behind or overhead, the visitor looks level again (T-4118).
        landing = { e: to.e, n: to.n, level: eye.view !== 'helm' };
        // T-3553: and first the eye goes over her rail to it (hold); a boat rowing them in from afar does not.
        if (!far && boardWay.moves) {
          const p = c.pose;
          stepping = { frame: { e: p.e, n: p.n, y: p.y ?? 0, bearing: p.bearing }, to, beam: c.beam ?? 2, length: c.length ?? 6,
            deckEye: (c.helm ?? { y: 1.6 }).y, begun: false };
        }
      }
      stepOn = false; boardWay.cancel(); captain = null; handOver = false;
      craft = null; speed = 0; cruise = 0; rudder = 0; blocked = null; lastBearing = null; still();
      eye.reset();
      try { c.end(); } catch { /* the layer takes her back as she lies */ }
      onBoard(c, false);
      const words = far ? 'A boat rows you ashore' : 'Ashore';
      if (land) say(words);
      return words;
    },
  };
  return pilot;
}
