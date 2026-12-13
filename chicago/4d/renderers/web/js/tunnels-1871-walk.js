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
export const UNDER_CROWN_M = 1.5;           // T-4153: and no higher than this over the crown (the arch and its cover)
export const LAKE_FLOOR_UP_M = 0.25;        // the plank walk over the bore's invert, between the rails
export const LAKE_EYE_M = 1.18;             // the eye under the Lake Tunnel's crown (5 ft 2 in inside)
export const SEATED_EYE_M = 0.84;           // sitting in an earth car, under the crown
export const CAGE_SPEED_M_S = 2.2;
export const ROADWAY_CURVE_M = 2;
export const STAIR_PITCH_M = 3.2;           // the winding stair's rise a turn (16 steps of 8 in)
export const STAIR_STEPS = 16;              // steps a turn
export const NEWEL_R = 0.22;
export const MOUTH_H_M = 2.6;               // the stair foot's opening into the passage
export const TOP_LANDING_RAD = 1.1;
export const STEP_UP_M = 0.3;               // the most a tread is stepped up onto         // the landing inside the door, before the first step          // a team's vertical curve over each change of grade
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

/**
 * The roadway a team's wheels and hooves read along a profile: the profile averaged over
 * `w` metres (a vertical curve of that length at each change of grade, the street level
 * beyond the ends). It lies within w x grade / 8 of the drawn floor (under 16 mm at 2 m on
 * 1 in 16), and no hoof box laid across a change of grade is out of its plane by more than
 * the rough-road bound (transport-support.js).
 */
export function roadwayAt(profile, s, w = ROADWAY_CURVE_M) {
  const s0 = s - w / 2, s1 = s + w / 2;
  const cuts = [s0, ...profile.map(([x]) => x).filter((x) => x > s0 && x < s1), s1];
  let area = 0;
  for (let i = 1; i < cuts.length; i++) area += ((profileAt(profile, cuts[i - 1]) + profileAt(profile, cuts[i])) / 2) * (cuts[i] - cuts[i - 1]);
  return area / w;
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

  // T-3887: Washington Street's foot passage on its south side, "reached by a winding stairway on
  // Market and Canal Streets" (Colbert and Chamberlin p. 153): a passage beside the covered way's
  // outer wall from portal to portal, its floor the roadway's at the portals and under the river,
  // and at each end a round stair shaft down from the walk, the stair winding about a newel.
  const passages = [];
  for (const r of rivers) {
    const fp = r.t.foot_passage;
    if (!fp?.built) continue;
    const side = (fp.side === 's' ? -1 : 1) * Math.sign(r.f.wn || 1);        // the frame's x toward that side
    const x0 = half + 0.6, x1 = x0 + fp.w, xc = (x0 + x1) / 2;
    const R = fp.w / 2;
    const floor = (s) => profileAt(r.t.profile, Math.max(r.p0, Math.min(r.p1, s)));
    const yTop = doc.walk_y, h = fp.h;
    const pass = { r, side, x0, x1, xc, s0: r.p0 - 1, s1: r.p1 + 1, floor, h, stairs: [] };
    for (const [end, sAt, mouth] of [['from', r.p0 - 1, 0], ['to', r.p1 + 1, Math.PI]]) {
      const at = r.f.world(sAt, side * xc);
      const yBot = floor(sAt), D = yTop - yBot;
      const door = side * Math.PI / 2;                                  // out onto the walk
      // The stair winds from the door down to a quarter turn short of the mouth, so the turn
      // above the mouth clears it; whichever hand gives a rise nearest STAIR_PITCH_M a turn.
      let best = null;
      for (const hand of [1, -1]) {
        const frac = ((((mouth - hand * Math.PI / 2 - door) * hand) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) / (2 * Math.PI);
        for (let k = 0; k < 6; k++) {
          const turns = k + frac;
          if (!(turns > 0)) continue;
          const pitch = D / turns;
          if (!best || Math.abs(pitch - STAIR_PITCH_M) < Math.abs(best.pitch - STAIR_PITCH_M)) best = { hand, turns, pitch };
        }
      }
      pass.stairs.push({ end, street: fp.stairs?.[end === 'from' ? 0 : 1] ?? null, at, s: sAt, R, door, mouth, yTop, yBot, ...best });
    }
    // Walls: the passage's outer wall (the covered way's wall is its inner one), the newels, and
    // each shaft's wall but for its door at the top and its mouth to the passage at the foot.
    const band = [Math.min(floor(r.p0), floor(r.p1), r.t.floor_y) - 1, street - STREET_BELOW_M];
    seg(r.f.world(pass.s0, side * (x1 + 0.15)), r.f.world(pass.s1, side * (x1 + 0.15)), 0.15, ...band);
    for (const st of pass.stairs) {
      seg(st.at, st.at, NEWEL_R, st.yBot - 1, st.yTop + 2.4);
      const N = 24;
      const off = (x) => Math.abs(Math.atan2(Math.sin(x), Math.cos(x)));
      const ang = (a) => { const c = Math.cos(a), sn = Math.sin(a);
        return [st.at[0] + (c * r.f.ue + sn * r.f.we) * (st.R + 0.12), st.at[1] + (c * r.f.un + sn * r.f.wn) * (st.R + 0.12)]; };
      const doorHalf = Math.asin(Math.min(0.99, DOOR_W / 2 / st.R));
      for (let i = 0; i < N; i++) {
        const a0 = (i / N) * 2 * Math.PI, a1 = ((i + 1) / N) * 2 * Math.PI, am = (a0 + a1) / 2;
        const inMouth = off(am - st.mouth) < Math.PI / 2 - 0.05, inDoor = off(am - st.door) < doorHalf;
        const lo = inMouth ? st.yBot + MOUTH_H_M : st.yBot - 1, hi = inDoor ? st.yTop - 1.2 : st.yTop + 2.4;
        if (hi > lo) seg(ang(a0), ang(a1), 0.12, lo, hi);
      }
      // The top landing's edge over the stairwell: a rail from the newel to the wall.
      const aL = st.door - st.hand * TOP_LANDING_RAD;
      const c = Math.cos(aL), sn = Math.sin(aL);
      seg(st.at, [st.at[0] + (c * r.f.ue + sn * r.f.we) * st.R, st.at[1] + (c * r.f.un + sn * r.f.wn) * st.R], 0.05, st.yTop - 1, st.yTop + 1.2);
    }
    passages.push(pass);
  }
  /** The stair's floor at angle `a` about its newel: the highest tread a step or less above
   * `refY` (the top landing before the first step, the foot's floor under and past the last). */
  function stairFloor(st, a, refY) {
    const phi = ((((a - st.door) * st.hand) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    const reach = refY + STEP_UP_M;
    let best = st.yBot;
    if (phi > 2 * Math.PI - TOP_LANDING_RAD && st.yTop <= reach) best = st.yTop;
    for (let m = 0; m <= Math.ceil(st.turns); m++) {
      const y = st.yTop - st.pitch * (phi / (2 * Math.PI) + m);
      if (y < st.yBot) break;
      if (y <= reach && y > best) best = y;
    }
    return best;
  }
  /** The foot passage or one of its stairs at (e, n), or null. */
  function passageAt(e, n) {
    for (const p of passages) {
      for (const st of p.stairs) if (hyp(e - st.at[0], n - st.at[1]) <= st.R + 0.05) return { p, st };
      const { s, x } = p.r.f.local(e, n);
      if (s >= p.s0 && s <= p.s1 && x * p.side >= p.x0 - 0.05 && x * p.side <= p.x1 + 0.05) return { p, st: null, s };
    }
    return null;
  }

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
    const ped = passages.length ? passageAt(e, n) : null;
    if (ped?.st) {
      const { st } = ped, f = ped.p.r.f, de = e - st.at[0], dn = n - st.at[1];
      if (refY > st.yTop + 1.5) return null;
      return stairFloor(st, Math.atan2(de * f.we + dn * f.wn, de * f.ue + dn * f.un), refY);
    }
    // T-4153 (the owner, 2026-12-11: walking LaSalle Street on the surface toward the river "i
    // mysterously dropped into the tunnel"): a floor under the arch holds only a visitor who is
    // already inside it, below the street AND under its crown. Ground that merely runs low over a
    // covered way (the river's bank at the foot of LaSalle Street, a dock, the water) is not the
    // tunnel: from there the visitor stays on the surface. The way in is down the ramp.
    if (ped && refY < street - STREET_BELOW_M && refY < ped.p.floor(ped.s) + ped.p.h + UNDER_CROWN_M) return ped.p.floor(ped.s);
    const at = riverAt(e, n);
    if (at) {
      const y = profileAt(at.r.t.profile, at.s);
      if (isOpen(at.r, at.s)) return y;
      if (refY < street - STREET_BELOW_M && refY < y + at.r.t.passage_h + UNDER_CROWN_M) return y;
    }
    if (refY < lt.shore_ground_y - 5) {
      const { s, x } = lf.local(e, n);
      if (s > -shaftR && s < LL + shaftR && Math.abs(x) < lt.inside_w / 2 + 0.3
        && refY < lakeFloor(s) + lt.inside_h + UNDER_CROWN_M) return lakeFloor(s);
    }
    if (refY > crib.top_y - 3 && hyp(e - crib.at[0], n - crib.at[1]) < crib.r_circ + 1 && insidePoly(e, n, pent)) return crib.top_y;
    return null;
  }

  /** T-4153: is a point at height `y` (feet; an eye is `eye` metres over them) inside a river
   * tunnel or the foot passage: down in an open cut, or under the crown of the covered way? Ground
   * that runs low over the covered way (the river's bank) is not inside it. */
  function insideAt(e, n, y, eye = 0) {
    const feet = y - eye;
    const ped = passages.length ? passageAt(e, n) : null;
    if (ped && feet < street - STREET_BELOW_M) {
      if (ped.st) return true;
      if (feet < ped.p.floor(ped.s) + ped.p.h + UNDER_CROWN_M) return true;
    }
    const at = riverAt(e, n);
    if (!at) return false;
    if (isOpen(at.r, at.s)) return y < street - 0.2;
    return feet < street - STREET_BELOW_M && feet < profileAt(at.r.t.profile, at.s) + at.r.t.passage_h + UNDER_CROWN_M;
  }

  /** The ground a figure (the town's people, a crowd, the crib's keeper) stands on in an open
   * approach or on the crib's deck, else null. */
  function figureFloor(e, n) {
    const at = riverAt(e, n);
    if (at && isOpen(at.r, at.s)) return profileAt(at.r.t.profile, at.s);
    if (hyp(e - crib.at[0], n - crib.at[1]) < crib.r_circ + 1 && insidePoly(e, n, pent)) return crib.top_y;
    return null;
  }

  /** T-3887: the Man at the Crib (Colbert and Chamberlin p. 351), an anonymous figure on its deck
   * by the house door, looking toward the city: his instance for the humans layer, or null. */
  function keeperInstance() {
    const k = crib.keeper;
    if (!k) return null;
    const hd = house.d / 2, [e, n] = house.frame.world(-hd - 1.7, 0.6);
    const toShore = ((Math.atan2(-lf.ue, -lf.un) * 180) / Math.PI + 360) % 360;
    return {
      id: 'hi_crib_keeper_1871', contract_version: 1, scene: '1871', display: 'shown', review_required: false,
      anonymous_profile_id: 'anonymous_adult_1871', role: 'standing', role_title: 'The Man at the Crib',
      fallback_basis: 'Colbert and Chamberlin (p. 351) tell of the Man at the Crib and name no man, and no carded person of the 1871 town is known to have kept it; he is an anonymous working man.',
      considered_person_ids: [],
      appearance: { asset_id: 'mahoney_patrick_1835', dress_of: k.dress_of },
      placement: { local_e: e, local_n: n, heading_deg: toShore, anchor: 'terrain' },
      animation: { clip: 'idle', loop: true, phase: 0.3 },
      behaviour: { state: 'standing' },
      interaction: { selectable: true, radius_m: 0.6, opens: 'role_card' },
      lod: { policy: 'auto' },
      provenance: { grade: 'reconstructed', basis: k.basis, liberty: doc.liberty },
    };
  }

  /** T-3887: the roadway under a team that drives through a tunnel (its row says
   * `tunnel_floor`): the ramps and the covered way's floor in the tunnel's footprint, else null.
   * The street over the covered way is not this team's: it is down in the tunnel there. */
  function roadFloor(e, n) {
    for (const r of rivers) {
      const { s, x } = r.f.local(e, n);
      if (s < -ROADWAY_CURVE_M || s > r.L + ROADWAY_CURVE_M || Math.abs(x) > half + 0.6) continue;
      return roadwayAt(r.t.profile, s);
    }
    return null;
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
    doc, rivers, passages, lake: { frame: lf, length: LL, invert, floor: lakeFloor }, shafts, ride, crib, pent, house, segs,
    floorAt, clamp, eyeCap, arrive, figureFloor, roadFloor, riverAt, isOpen, passageAt, insideAt, stairFloor, keeperInstance,
    /** Next teleport lands on this floor (a cage, a shaft foot). */
    arriveAt(y) { arriveY = Number.isFinite(y) ? y : null; },
    shaftOf(id) { return shafts.find((s) => s.id === id) ?? null; },
    /** Which end of the bore a visitor at this floor and place is at, or null. */
    shaftNear(e, n, reach = 3) {
      for (const sh of shafts) if (hyp(e - sh.at[0], n - sh.at[1]) <= reach) return sh;
      return null;
    },
    carS,
    /**
     * T-4170 (L8): each open cut as a footprint for the route planner, walls and copings
     * included. The walker keeps off its railings from the street (`clamp`); a walked route that
     * did not know them planned down the street's middle into the Washington Street cut and
     * stopped there, "the route is blocked". Routes keep to the street either side of a cut; a
     * visitor still walks down a ramp by hand.
     */
    cutFootprints() {
      const out = [], w = half + dress.wall + 0.1;
      for (const r of rivers) for (const [s0, s1] of r.open) {
        const pts = [r.f.world(s0, -w), r.f.world(s1, -w), r.f.world(s1, w), r.f.world(s0, w)];
        out.push({ id: `tunnel-cut:${r.t.id}@${Math.round(s0)}`, pts });
      }
      return out;
    },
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
