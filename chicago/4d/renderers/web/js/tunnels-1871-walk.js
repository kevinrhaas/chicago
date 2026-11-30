/**
 * tunnels-1871-walk.js — T-3887: where a visitor stands in the 1871 river tunnels, the Lake
 * Tunnel and on the water crib, and what keeps them there. No three.js: tools/test_tunnels_1871.mjs
 * drives it in node, and tunnels-1871.js draws what it describes.
 *
 * The owner, 2026-11-29: "we should be able to walk or ride the crib through the tunnel".
 *
 * Every tunnel is laid by tools/build_tunnels_1871.py (data/tunnels/1871.json) along a straight
 * line: a river tunnel from its end `a` to `b` with the floor's `profile` [[s, y], ...] (the
 * documented grades from the street down to the floor under the river and up again), open to the
 * sky between its ends and its two `portals`, arched over between them; the Lake Tunnel from the
 * shore shaft two miles out to the crib's. A point is read in a tunnel's own frame: `s` metres
 * along it, `x` metres to the left of its line.
 *
 * The walker asks `floorAt(e, n, refY)` first (walker.js setSubsurface). Where a street and a
 * tunnel lie over one another it answers by the floor the visitor is on now (`refY`): in an open
 * approach the cut's paving is the only ground there is; under the arch, the covered way's floor
 * holds a visitor who is already below the street, and the street holds one on it. `clamp` keeps
 * a visitor inside the walls they are between, off the railings from the street, in a cage that is
 * moving or a seat that is riding. Every wall is a segment with a band of floors it stands over,
 * so the railing a street walker meets and the wall a ramp walker meets are the same line.
 */

export const STREET_BELOW_M = 1.5;          // under the street by this much, a visitor is in the covered way
export const LAKE_FLOOR_UP_M = 0.25;        // the plank walk over the bore's invert, between the rails
export const LAKE_EYE_M = 1.18;             // the eye under the Lake Tunnel's crown (5 ft 2 in inside)
export const SEATED_EYE_M = 0.84;           // sitting in an earth car, under the crown
export const CAGE_SPEED_M_S = 2.2;
export const RIDE_SPEED_M_S = 16;           // a fast mule: the opening day's quarter-hour, shortened (liberty)
const FT = 0.3048;

const hyp = Math.hypot;

/** A tunnel's straight frame: from `a` along unit `u`, `w` to its left. */
export function frameOf(a, u) {
  const k = hyp(u[0], u[1]) || 1;
  const ue = u[0] / k, un = u[1] / k;
  return {
    a, ue, un, we: -un, wn: ue,
    local(e, n) { const de = e - a[0], dn = n - a[1]; return { s: de * ue + dn * un, x: de * -un + dn * ue }; },
    world(s, x) { return [a[0] + ue * s - un * x, a[1] + un * s + ue * x]; },
  };
}

/** The floor's height `s` metres along a profile [[s, y], ...]. */
export function profileAt(profile, s) {
  if (s <= profile[0][0]) return profile[0][1];
  for (let i = 1; i < profile.length; i++) {
    const [s1, y1] = profile[i];
    if (s <= s1) {
      const [s0, y0] = profile[i - 1];
      return s1 > s0 ? y0 + ((y1 - y0) * (s - s0)) / (s1 - s0) : y1;
    }
  }
  return profile[profile.length - 1][1];
}

/** Point in polygon [[e, n], ...]. */
export function insidePoly(e, n, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > n) !== (yj > n) && e < ((xj - xi) * (n - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** The crib's pentagon, one angle toward the lake (`bearing` of the tunnel), circumradius r. */
export function cribPentagon(crib, bearingDeg) {
  const out = [];
  for (let i = 0; i < 5; i++) {
    const b = ((bearingDeg + i * 72) * Math.PI) / 180;
    out.push([crib.at[0] + crib.r_circ * Math.sin(b), crib.at[1] + crib.r_circ * Math.cos(b)]);
  }
  return out;
}

/** The crib house's corners: `w` across the tunnel's line, `d` along it, centred on the crib. */
export function cribHouse(crib, u) {
  const f = frameOf(crib.at, u);
  const { w_m: w, d_m: d } = crib.house;
  return { frame: f, w, d, corners: [f.world(-d / 2, -w / 2), f.world(d / 2, -w / 2), f.world(d / 2, w / 2), f.world(-d / 2, w / 2)] };
}

const DOOR_W = 1.4;

/**
 * The walk model from the generated document. `doc` is data/tunnels/1871.json.
 * Returns the walker's provider plus what the renderer, the crowd and the interactions share:
 * the shafts' cages and the ride.
 */
export function createTunnelWalk(doc) {
  const dress = doc.dress;
  const street = doc.street_y;
  const half = dress.clear_w / 2;
  const segs = [];                           // walls: { a, b, half, y0, y1, when? }
  const seg = (p, q, h, y0, y1, when = null) => segs.push({ a: p, b: q, half: h, y0, y1, when,
    box: [Math.min(p[0], q[0]) - h - 1, Math.min(p[1], q[1]) - h - 1, Math.max(p[0], q[0]) + h + 1, Math.max(p[1], q[1]) + h + 1] });

  const rivers = doc.river_tunnels.map((t) => {
    const f = frameOf(t.a, t.u);
    const [p0, p1] = t.portals;
    const L = t.length_m;
    const open = [[0, p0], [p1, L]];
    const r = { t, f, L, p0, p1, open, lanes: [] };
    const lane = t.pier_w / 2 + t.passage_w / 2;
    r.lanes = [-lane, lane];
    for (const [s0, s1] of open) {
      const yLow = Math.min(profileAt(t.profile, s0), profileAt(t.profile, s1));
      // The side walls of the cut, the railing on their copings: one line for both sides of it.
      for (const side of [-1, 1]) {
        const x = side * (half + dress.wall / 2);
        seg(f.world(s0, x), f.world(s1, x), dress.wall / 2, yLow - 1, street + 1.6);
      }
      // The portal's face wall, a parapet to the street (the ramp passes under it into the arches).
      const sp = s1 === p0 ? p0 : s0;
      seg(f.world(sp, -half - dress.wall), f.world(sp, half + dress.wall), 0.45, street - 0.8, street + 1.6);
      // The end piers at the street end.
      const se = s1 === p0 ? s0 : s1;
      for (const side of [-1, 1]) {
        const c = f.world(se, side * (half + dress.wall / 2));
        seg(c, c, dress.end_pier / 2, yLow - 1, street + 1.6);
      }
    }
    // The covered way: its outer walls and the pier between its two roadways.
    const yIn = t.floor_y - 1, yTop = street - STREET_BELOW_M;
    for (const side of [-1, 1]) seg(f.world(p0 - 1, side * (half + 0.3)), f.world(p1 + 1, side * (half + 0.3)), 0.3, yIn, yTop);
    seg(f.world(p0 - 0.95, 0), f.world(p1 + 0.95, 0), t.pier_w / 2, yIn, yTop);
    // Washington Street's chamber over its east portal, on the street (Andreas p. 64).
    if (t.pump_house) {
      const c = [f.world(p0, -3), f.world(p0 + 5.2, -3), f.world(p0 + 5.2, 3), f.world(p0, 3)];
      for (let i = 0; i < 4; i++) seg(c[i], c[(i + 1) % 4], 0.3, street - 0.8, street + 3);
      r.pumpHouse = c;
    }
    return r;
  });

  // The Lake Tunnel and its two shafts.
  const lt = doc.lake_tunnel;
  const lf = frameOf(lt.shore, lt.u);
  const LL = lt.length_m;
  const invert = (s) => lt.bottom_shore_y + ((lt.bottom_crib_y - lt.bottom_shore_y) * Math.max(0, Math.min(LL, s))) / LL;
  const lakeFloor = (s) => invert(s) + LAKE_FLOOR_UP_M;
  const crib = doc.crib;
  const shaftR = lt.shaft_d / 2;
  const shafts = [
    { id: 'shore', at: lt.shore, s: 0, r: shaftR, top: lt.shore_ground_y, bottom: lakeFloor(0) },
    { id: 'crib', at: lt.crib, s: LL, r: shaftR, top: crib.top_y, bottom: lakeFloor(LL) },
  ];
  for (const sh of shafts) {
    sh.cage = { y: sh.top, moving: false, carrying: false };
    // The shaft's wall all the way down, but the bore's mouth at the foot; at the top a gate that
    // opens while the cage stands there.
    const toward = sh.id === 'shore' ? 0 : Math.PI;                 // the bore's direction, in the frame
    const gap = Math.asin(Math.min(0.99, (lt.inside_w / 2) / sh.r));
    const mouthBand = sh.bottom + lt.inside_h + 0.3;
    const gate = Math.PI / 2;                                      // the gate faces the frame's left
    const N = 20;
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * 2 * Math.PI, a1 = ((i + 1) / N) * 2 * Math.PI, am = (a0 + a1) / 2;
      const at = (a) => {
        const c = Math.cos(a), s = Math.sin(a);
        // a = 0 along u (toward the crib), +pi/2 to the left.
        return [sh.at[0] + (c * lf.ue + s * lf.we) * (sh.r + 0.12), sh.at[1] + (c * lf.un + s * lf.wn) * (sh.r + 0.12)];
      };
      const off = (x) => Math.abs(Math.atan2(Math.sin(x), Math.cos(x)));
      const inMouth = off(am - toward) < gap;
      const inGate = off(am - gate) < 0.42;
      if (inMouth) seg(at(a0), at(a1), 0.12, mouthBand, sh.top + 2.2);
      else if (inGate) {
        seg(at(a0), at(a1), 0.12, sh.bottom - 2, sh.top - 1.2);
        seg(at(a0), at(a1), 0.12, sh.top - 1.2, sh.top + 2.2, () => !(Math.abs(sh.cage.y - sh.top) < 0.05 && !sh.cage.moving));
      } else seg(at(a0), at(a1), 0.12, sh.bottom - 2, sh.top + 2.2);
    }
  }
  // The bore's walls, and its ends behind the shafts.
  const boreBand = [lakeFloor(0) - 2, lakeFloor(LL) + lt.inside_h + 1];
  for (const side of [-1, 1]) seg(lf.world(shaftR * 0.7, side * (lt.inside_w / 2 + 0.05)), lf.world(LL - shaftR * 0.7, side * (lt.inside_w / 2 + 0.05)), 0.05, ...boreBand);

  // The crib: its deck's edge, and the house's walls with its door toward the shore.
  const pent = cribPentagon(crib, crib.angle_bearing_deg ?? lt.bearing_deg);
  for (let i = 0; i < 5; i++) seg(pent[i], pent[(i + 1) % 5], 0.25, crib.top_y - 1.2, crib.top_y + 2.2);
  const house = cribHouse(crib, lt.u);
  {
    const hf = house.frame, hw = house.w / 2, hd = house.d / 2, band = [crib.top_y - 1.2, crib.top_y + 4];
    // The shore-side wall (s = -hd) has the door.
    seg(hf.world(-hd, -hw), hf.world(-hd, -DOOR_W / 2), 0.1, ...band);
    seg(hf.world(-hd, DOOR_W / 2), hf.world(-hd, hw), 0.1, ...band);
    seg(hf.world(-hd, hw), hf.world(hd, hw), 0.1, ...band);
    seg(hf.world(hd, hw), hf.world(hd, -hw), 0.1, ...band);
    seg(hf.world(hd, -hw), hf.world(-hd, -hw), 0.1, ...band);
  }

  const ride = { active: false, s: 0, dir: 1, at: 'shore', car: null, seat: null };
  const carS = (where) => (where === 'shore' ? shaftR + 1.6 : LL - shaftR - 1.6);
  ride.car = carS('shore');
  let arriveY = null;

  /** The river tunnel and its frame reading at (e, n), or null. */
  function riverAt(e, n) {
    for (const r of rivers) {
      const { s, x } = r.f.local(e, n);
      if (s < -0.2 || s > r.L + 0.2 || Math.abs(x) > half + 0.02) continue;
      return { r, s, x };
    }
    return null;
  }
  const isOpen = (r, s) => s < r.p0 || s > r.p1;

  function floorAt(e, n, refY = street) {
    if (ride.active) return ride.floor;
    if (arriveY !== null) { const y = arriveY; return y; }
    for (const sh of shafts) {
      if (hyp(e - sh.at[0], n - sh.at[1]) > sh.r + 0.05) continue;
      if (Math.abs(refY - sh.cage.y) < 1.2) return sh.cage.y;
      if (refY < sh.bottom + 2) return sh.bottom;
      return sh.id === 'crib' ? crib.top_y : null;
    }
    const at = riverAt(e, n);
    if (at) {
      const y = profileAt(at.r.t.profile, at.s);
      if (isOpen(at.r, at.s)) return y;
      if (refY < street - STREET_BELOW_M) return y;
    }
    if (refY < lt.shore_ground_y - 5) {
      const { s, x } = lf.local(e, n);
      if (s > -shaftR && s < LL + shaftR && Math.abs(x) < lt.inside_w / 2 + 0.3) return lakeFloor(s);
    }
    if (refY > crib.top_y - 3 && hyp(e - crib.at[0], n - crib.at[1]) < crib.r_circ + 1 && insidePoly(e, n, pent)) return crib.top_y;
    return null;
  }

  /** The ground a figure (the town's people, a crowd) stands on in an open approach, else null. */
  function figureFloor(e, n) {
    const at = riverAt(e, n);
    return at && isOpen(at.r, at.s) ? profileAt(at.r.t.profile, at.s) : null;
  }

  function clamp(e, n, refY, radius = 0.34, e0 = e, n0 = n) {
    if (ride.active) return ride.seat ? { e: ride.seat[0], n: ride.seat[1] } : null;
    let moved = false;
    for (let pass = 0; pass < 2; pass++) {
      for (const g of segs) {
        if (e < g.box[0] || e > g.box[2] || n < g.box[1] || n > g.box[3]) continue;
        if (refY < g.y0 || refY > g.y1) continue;
        if (g.when && !g.when()) continue;
        const [ax, ay] = g.a, [bx, by] = g.b;
        const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
        const k = L2 > 0 ? Math.max(0, Math.min(1, ((e - ax) * dx + (n - ay) * dy) / L2)) : 0;
        const qx = ax + dx * k, qy = ay + dy * k;
        let vx = e - qx, vy = n - qy, d = hyp(vx, vy);
        const need = radius + g.half;
        if (d >= need) continue;
        if (d < 1e-6) {
          // Exactly on the line: back to the side they came from.
          vx = e0 - qx; vy = n0 - qy; d = hyp(vx, vy);
          if (d < 1e-6) { vx = -dy; vy = dx; d = hyp(vx, vy) || 1; }
        }
        e = qx + (vx / d) * need; n = qy + (vy / d) * need; moved = true;
      }
    }
    // A cage that is moving holds its rider inside it.
    for (const sh of shafts) {
      if (!sh.cage.moving || !sh.cage.carrying) continue;
      const d = hyp(e - sh.at[0], n - sh.at[1]), lim = sh.r - radius - 0.1;
      if (d > lim) { e = sh.at[0] + ((e - sh.at[0]) / (d || 1)) * lim; n = sh.at[1] + ((n - sh.at[1]) / (d || 1)) * lim; moved = true; }
    }
    return moved ? { e, n } : null;
  }

  /** The eye's limit over the floor: under the Lake Tunnel's crown, or sitting in a car. */
  function eyeCap(e, n, refY) {
    if (ride.active) return SEATED_EYE_M;
    if (refY > lt.shore_ground_y - 5) return null;
    for (const sh of shafts) if (hyp(e - sh.at[0], n - sh.at[1]) <= sh.r) return null;
    const { s, x } = lf.local(e, n);
    if (s > 0 && s < LL && Math.abs(x) < lt.inside_w) return LAKE_EYE_M;
    return null;
  }

  function arrive() {
    const y = arriveY; arriveY = null;
    return y;
  }

  /** Where the car's seat is `s` along the bore: [e, n] and its floor. */
  const seatAt = (s) => lf.world(s, 0);

  const api = {
    doc, rivers, lake: { frame: lf, length: LL, invert, floor: lakeFloor }, shafts, ride, crib, pent, house, segs,
    floorAt, clamp, eyeCap, arrive, figureFloor, riverAt, isOpen,
    /** Next teleport lands on this floor (a cage, a shaft foot). */
    arriveAt(y) { arriveY = Number.isFinite(y) ? y : null; },
    shaftOf(id) { return shafts.find((s) => s.id === id) ?? null; },
    /** Which end of the bore a visitor at this floor and place is at, or null. */
    shaftNear(e, n, reach = 3) {
      for (const sh of shafts) if (hyp(e - sh.at[0], n - sh.at[1]) <= reach) return sh;
      return null;
    },
    carS,
    startRide(from) {
      ride.active = true; ride.at = from; ride.dir = from === 'shore' ? 1 : -1; ride.s = carS(from);
      ride.floor = lakeFloor(ride.s) + 0.2; ride.seat = seatAt(ride.s);
    },
    /** Advance the ride; true while it runs. */
    stepRide(dt, speed = RIDE_SPEED_M_S) {
      if (!ride.active) return false;
      const end = carS(ride.dir > 0 ? 'crib' : 'shore');
      // Away from the shaft and into it again at a walk.
      const fromStart = Math.abs(ride.s - carS(ride.at)), toEnd = Math.abs(end - ride.s);
      const v = Math.min(speed, 1.2 + fromStart * 0.6, 0.8 + toEnd * 0.5);
      ride.s += ride.dir * v * Math.max(0, dt);
      if ((ride.dir > 0 && ride.s >= end) || (ride.dir < 0 && ride.s <= end)) {
        ride.s = end; ride.active = false; ride.at = ride.dir > 0 ? 'crib' : 'shore'; ride.car = end;
        return false;
      }
      ride.car = ride.s;
      ride.floor = lakeFloor(ride.s) + 0.2; ride.seat = seatAt(ride.s);
      return true;
    },
    /** Where to stand on leaving the car: on the walk beside it, toward the shaft. */
    alight() {
      const s = ride.at === 'crib' ? LL - shaftR * 0.4 : shaftR * 0.4;
      return { e: lf.world(s, 0)[0], n: lf.world(s, 0)[1], y: lakeFloor(s) };
    },
    /** Move a cage one frame toward `y`; true once there. */
    stepCage(sh, y, dt, speed = CAGE_SPEED_M_S) {
      const c = sh.cage, d = y - c.y, step = speed * Math.max(0, dt);
      if (Math.abs(d) <= step) { c.y = y; c.moving = false; return true; }
      c.moving = true; c.y += Math.sign(d) * step;
      return false;
    },
  };
  return api;
}

/** Fire minutes (from 1871-10-08T00:00) of an ISO local time in the fire's two days. */
export function fireMinute(iso) {
  const m = /^1871-10-(\d\d)T(\d\d):(\d\d)/.exec(String(iso ?? ''));
  if (!m) return null;
  return (Number(m[1]) - 8) * 1440 + Number(m[2]) * 60 + Number(m[3]);
}

const hash01 = (str) => {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return (h >>> 0) / 4294967296;
};

/** How full a tunnel's fire crowd is at `minute`, 0..1 (up from its start to its peak, then away). */
export function crowdShare(fire, minute) {
  const a = fireMinute(fire.from), b = fireMinute(fire.to), p = fireMinute(fire.peak) ?? (a + b) / 2;
  if (minute === null || a === null || b === null || minute < a || minute > b) return 0;
  const ramp = minute <= p ? (minute - a) / Math.max(1, p - a) : (b - minute) / Math.max(1, b - p);
  return Math.max(0.12, Math.min(1, ramp));
}

export const CROWD_MAX = { lasalle_street_tunnel_1871: 90, washington_street_tunnel_1871: 60 };
const APPROACH_M = 70;      // the street walked to and from each end

/**
 * The fire night's crowd through the river tunnels (Sheahan and Upton pp. 222, 244-245; Colbert
 * and Chamberlin pp. 350-351), in crowd.js's `outdoors` shape with a three-coordinate `path`:
 * down the ramp from the street, through the covered way on the right-hand roadway, up and on.
 * `wearers` are the scene's carded townspeople ({ person, asset_id }).
 */
export function tunnelCrowd(walk, { minute, v, within = 600, wearers = [] }) {
  const out = [];
  if (minute === null || !wearers.length) return out;
  for (const r of walk.rivers) {
    const fire = r.t.fire;
    if (!fire) continue;
    const share = crowdShare(fire, minute);
    if (!(share > 0)) continue;
    const { s: vs, x: vx } = r.f.local(v.e, v.n);
    const off = Math.max(0, -vs - APPROACH_M, vs - r.L - APPROACH_M);
    const d0 = Math.hypot(off, Math.max(0, Math.abs(vx) - 6));
    if (d0 > within) continue;
    const max = CROWD_MAX[r.t.id] ?? 50;
    const ways = fire.crowd === 'both' ? [1, -1] : [fire.crowd === 'north' ? (r.t.u[1] >= 0 ? 1 : -1) : 1];
    for (let i = 0; i < max; i++) {
      const key = `tunnel:${r.t.id}:${i}`;
      const h = (salt) => hash01(`${key}:${salt}`);
      if (h('on') > share) continue;
      const dir = ways[Math.floor(h('way') * ways.length)];
      // Keep to the right: the right-hand roadway going this way, and the right of the cut.
      const laneX = dir > 0 ? r.lanes[0] : r.lanes[1];
      const jitter = (h('lane') - 0.5) * (r.t.passage_w - 1.1);
      const x = laneX + jitter;
      const pts = dir > 0 ? [-APPROACH_M, 0, r.p0, ...r.t.profile.slice(1, -1).map((q) => q[0]), r.p1, r.L, r.L + APPROACH_M]
        : [r.L + APPROACH_M, r.L, r.p1, ...r.t.profile.slice(1, -1).map((q) => q[0]).reverse(), r.p0, 0, -APPROACH_M];
      const path = pts.map((s) => {
        const sx = Math.max(0, Math.min(r.L, s));
        const xx = s < 0 || s > r.L ? x * 0.6 : x;
        const [e, n] = r.f.world(s, xx);
        return [e, n, s < 0 || s > r.L ? walk.doc.street_y : profileAt(r.t.profile, sx)];
      });
      const who = wearers[Math.floor(h('who') * wearers.length)];
      const kindRoll = h('kind');
      const child = /child|boy|girl/i.test(who.asset_id);
      const load = child ? null : kindRoll < 0.42 ? 'bundle' : kindRoll < 0.52 ? 'trunk' : kindRoll < 0.62 ? 'bed' : null;
      const hurry = !load && h('hurry') < 0.5;
      const pace = hurry ? 2.2 + h('pace') * 0.9 : load === 'trunk' ? 0.85 + h('pace') * 0.3 : 1.1 + h('pace') * 0.45;
      out.push({ person: key, asset_id: who.asset_id, dress_of: who.person, d: d0, activity: 'walk', far: true,
        at: { e: path[0][0], n: path[0][1], heading_deg: 0 }, path, pace, load, kind: hurry ? 'hurry' : load ? 'laden' : 'flee' });
    }
  }
  return out;
}

export { FT };
