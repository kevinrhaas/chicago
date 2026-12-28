// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * team-bodies.js — T-4109: where the horse teams are, for the people on foot to keep out of.
 *
 * Kevin, 2026-12-08, of the site's home film: "on the left side, a person walks through a horse
 * ... we can have a ticket for later to fix people walking through horses overall". On the 1871
 * fire night a woman walked through a steamer's lead horse and a man through its team, both in
 * eleven seconds. Every year's teams (town-transport.js: the 1812 fort wagons, 1835's wagons,
 * 1871's wagons and the fire engines a stage has put on them, 1904's carriages), the 1871 horse
 * cars, omnibuses, hacks and carriages (horse-railway-1871.js) and the riders (riding.js) are
 * one thing to a person on foot: a body of horses and a vehicle, and, going, the road just ahead
 * of it. This gathers them once a frame, each as its pose and its row's envelope (vehicle-local
 * metres: x to the left, z ahead, as transport-crossings.js footprintAt reads them), and works
 * out each one's pace along its own heading from where it was the frame before, whatever moves
 * it (a round, a stage, the visitor at the reins).
 *
 *   - `at(e, n)`: whether (e, n) is in a MOVING team's way: its body and KEEP_M about it, and
 *     the road AHEAD_S of driving ahead of it. humans.js `keepOff` and crowd.js `solid` read it,
 *     as they read a train going by (T-4141), by `stepInto`: a walker whose next step goes in
 *     waits where they are until it has gone by; one already in it walks on toward its nearer
 *     side, and waits rather than walk on across its front.
 *   - `clearOf(e, n, r)`: for someone standing (or walking) in a moving team's way, the nearest
 *     place beside it, square across its heading, `r` clear of its side; human-spacing.js steps
 *     them there, so a team never drives through a person standing in the road.
 *   - `blocks(e, n, r)`: whether a body of radius `r` at (e, n) reaches into a team, going or
 *     standing (the step aside is never taken into another team).
 *
 * A team standing (at its stand, held at a crossing, unloading) is a body only: people walk round
 * it (human-spacing.js `teams`) rather than wait for it, as nobody waits on a wagon at a kerb.
 *
 * Pure: no three.js, no DOM. tools/test_team_bodies.mjs drives it with stand-ins.
 */

/** Metres kept off a moving team's body all round (a body's half-width and a little). */
export const KEEP_M = 0.35;
/** Seconds of road ahead of a moving team that nobody steps into. */
export const AHEAD_S = 1.4;
/** At most this much road ahead (m), however fast (a runaway, a fire engine at a gallop). */
export const AHEAD_MAX_M = 7;
/** Slower than this (m/s) a team is standing. */
export const MOVING_M_S = 0.25;
/** A jump further than this in a frame (m) is a team put somewhere, not driven: its pace starts again. */
export const JUMP_M = 6;
/** How quickly the pace read from frame to frame follows the team (s). */
const PACE_S = 0.25;

/**
 * @param {{ sources?: () => Array<{ id: string, e: number, n: number, yaw: number, env: number[] } | null> }} o
 *   `sources()` lists every team now: its vehicle root (local E/N), its yaw (the transport frame:
 *   ahead is (sin yaw, -cos yaw) in E/N) and its envelope [x0, z0, x1, z1].
 */
export function createTeamBodies({ sources = () => [] } = {}) {
  const last = new Map();       // id -> { e, n, v }
  let list = [];
  let stamp = 0, enabled = true;
  const stats = { teams: 0, moving: 0 };

  function body(t, prev, dt) {
    const c = Math.cos(t.yaw), s = Math.sin(t.yaw);
    let v = prev?.v ?? 0;
    if (prev && dt > 0) {
      const de = t.e - prev.e, dn = t.n - prev.n;
      // Along its own heading (ahead is (s, -c)); a jump keeps the pace it had.
      if (Math.hypot(de, dn) < JUMP_M) v += ((de * s - dn * c) / dt - v) * (1 - Math.exp(-dt / PACE_S));
    }
    const [x0, z0, x1, z1] = t.env;
    const moving = Math.abs(v) > MOVING_M_S;
    const ahead = moving ? Math.min(AHEAD_MAX_M, Math.abs(v) * AHEAD_S) : 0;
    // The road ahead of it, or behind it backing.
    const za = v >= 0 ? z0 : z0 - ahead, zb = v >= 0 ? z1 + ahead : z1;
    const r = Math.max(Math.abs(x0), Math.abs(x1), Math.abs(za), Math.abs(zb)) + KEEP_M + 1;
    return { id: t.id, e: t.e, n: t.n, c, s, x0, x1, z0, z1, za, zb, v, moving, r };
  }

  /** Into the team's frame: x across (to its left), z along (ahead). */
  const local = (b, e, n) => { const de = e - b.e, dn = n - b.n; return [b.c * de + b.s * dn, b.s * de - b.c * dn]; };

  return {
    stats,
    /** Once a frame, before the people move: where every team is, and its pace. */
    update(dt) {
      let rows = [];
      try { rows = enabled ? sources() ?? [] : []; } catch { rows = []; }
      const next = [];
      const seen = new Set();
      for (const t of rows) {
        if (!t || !Array.isArray(t.env) || t.env.length < 4 || ![t.e, t.n, t.yaw].every(Number.isFinite)) continue;
        if (seen.has(t.id)) continue;
        seen.add(t.id);
        const b = body(t, last.get(t.id), dt);
        last.set(t.id, { e: t.e, n: t.n, v: b.v });
        next.push(b);
      }
      for (const id of last.keys()) if (!seen.has(id)) last.delete(id);
      list = next;
      stamp++;
      stats.teams = list.length;
      stats.moving = list.filter((b) => b.moving).length;
    },
    get stamp() { return stamp; },
    /** Off, no team is kept out of (the harness's before pictures: the same town, the rule unapplied). */
    get enabled() { return enabled; },
    set enabled(on) { enabled = !!on; },
    /** The teams this frame: { id, e, n, moving, v (m/s along its heading) }. */
    get list() { return list; },
    /** Whether (e, n) is in a moving team's way (its body and KEEP_M, and the road ahead of it). */
    at(e, n) {
      if (!stats.moving) return false;
      for (const b of list) {
        if (!b.moving || Math.abs(e - b.e) > b.r || Math.abs(n - b.n) > b.r) continue;
        const [x, z] = local(b, e, n);
        if (x >= b.x0 - KEEP_M && x <= b.x1 + KEEP_M && z >= b.za - KEEP_M && z <= b.zb + KEEP_M) return true;
      }
      return false;
    },
    /**
     * T-4320: whether (e, n) will be in a moving team's way (as `at`) `t` seconds from now, the
     * team driven on at its pace along its heading, or in a standing team's body (`r` about it).
     * human-spacing.js looks ahead with it, so a walker slows for a team before its edge.
     */
    within(e, n, t, r = 0.3) {
      for (const b of list) {
        const go = b.moving ? b.v * t : 0;
        const ce = b.e + b.s * go, cn = b.n - b.c * go;
        if (Math.abs(e - ce) > b.r + r || Math.abs(n - cn) > b.r + r) continue;
        const de = e - ce, dn = n - cn, x = b.c * de + b.s * dn, z = b.s * de - b.c * dn;
        if (b.moving) { if (x >= b.x0 - KEEP_M && x <= b.x1 + KEEP_M && z >= b.za - KEEP_M && z <= b.zb + KEEP_M) return true; }
        else if (x >= b.x0 - r && x <= b.x1 + r && z >= b.z0 - r && z <= b.z1 + r) return true;
      }
      return false;
    },
    /**
     * Whether a step to (e, n) from (fe, fn) is not to be taken: into a moving team's way from
     * outside it, or, already in it, deeper (nearer its middle, across its heading) than it was.
     * One caught in the road as a team comes on waits there for it, never walking on across its
     * front, and human-spacing.js steps them out of its way; one stepping toward its side goes on.
     */
    stepInto(e, n, fe, fn) {
      if (!stats.moving) return false;
      for (const b of list) {
        if (!b.moving || Math.abs(e - b.e) > b.r || Math.abs(n - b.n) > b.r) continue;
        const [x, z] = local(b, e, n);
        if (x < b.x0 - KEEP_M || x > b.x1 + KEEP_M || z < b.za - KEEP_M || z > b.zb + KEEP_M) continue;
        const [x0, z0] = local(b, fe, fn);
        if (x0 < b.x0 - KEEP_M || x0 > b.x1 + KEEP_M || z0 < b.za - KEEP_M || z0 > b.zb + KEEP_M) return true;
        const depth = (q) => Math.min(q - (b.x0 - KEEP_M), (b.x1 + KEEP_M) - q);
        if (depth(x) > depth(x0) + 1e-4) return true;
      }
      return false;
    },
    /** Whether a body of radius r at (e, n) reaches into any team's own body, going or standing. */
    blocks(e, n, r = 0.3) {
      for (const b of list) {
        if (Math.abs(e - b.e) > b.r + r || Math.abs(n - b.n) > b.r + r) continue;
        const [x, z] = local(b, e, n);
        if (x >= b.x0 - r && x <= b.x1 + r && z >= b.z0 - r && z <= b.z1 + r) return true;
      }
      return false;
    },
    /**
     * T-4320: for a body of radius r at (e, n) reaching into a STANDING team's body: the places
     * just clear of its four sides, nearest first: [{ e, n, d (m there) }]. null when in none.
     */
    outOf(e, n, r = 0.3) {
      for (const b of list) {
        if (b.moving || Math.abs(e - b.e) > b.r + r || Math.abs(n - b.n) > b.r + r) continue;
        const [x, z] = local(b, e, n);
        if (x < b.x0 - r || x > b.x1 + r || z < b.z0 - r || z > b.z1 + r) continue;
        const by = (dx, dz) => ({ e: e + b.c * dx + b.s * dz, n: n + b.s * dx - b.c * dz, d: Math.abs(dx + dz) });
        const pad = r + 0.005;
        return [by(b.x0 - pad - x, 0), by(b.x1 + pad - x, 0), by(0, b.z0 - pad - z), by(0, b.z1 + pad - z)].sort((p, q) => p.d - q.d);
      }
      return null;
    },
    /**
     * For a body of radius r at (e, n) in a moving team's way: the nearest places beside it,
     * square across its heading, r + a little clear of its side, nearer side first: [{ e, n, id }].
     * null when (e, n) is in no moving team's way.
     */
    clearOf(e, n, r = 0.3) {
      if (!stats.moving) return null;
      for (const b of list) {
        if (!b.moving || Math.abs(e - b.e) > b.r + r || Math.abs(n - b.n) > b.r + r) continue;
        const [x, z] = local(b, e, n);
        if (x < b.x0 - r || x > b.x1 + r || z < b.za - r || z > b.zb + r) continue;
        const to = (xt) => { const dx = xt - x; return { e: e + b.c * dx, n: n + b.s * dx, id: b.id }; };
        const left = to(b.x1 + r + 0.05), right = to(b.x0 - r - 0.05);
        return Math.abs(b.x1 - x) <= Math.abs(x - b.x0) ? [left, right] : [right, left];
      }
      return null;
    },
    /**
     * For a body of radius r at (e, n) heading `bearing` (degrees, clockwise from north) that
     * would walk into a STANDING team within `reach` metres: the shift square across the walker's
     * own way (E/N metres) that takes their line past its nearer end, r clear. null if none.
     */
    roundOf(e, n, bearing, reach, r = 0.3) {
      const h = bearing * Math.PI / 180, fe = Math.sin(h), fn = Math.cos(h), re = fn, rn = -fe;
      let best = null;
      for (const b of list) {
        if (b.moving || Math.abs(e - b.e) > b.r + reach || Math.abs(n - b.n) > b.r + reach) continue;
        // The team's four corners, seen from the walker: along their way and across it.
        let amin = Infinity, lmin = Infinity, lmax = -Infinity;
        for (const [x, z] of [[b.x0, b.z0], [b.x1, b.z0], [b.x1, b.z1], [b.x0, b.z1]]) {
          const ce = b.e + b.c * x + b.s * z, cn = b.n + b.s * x - b.c * z;
          const de = ce - e, dn = cn - n, a = de * fe + dn * fn, l = de * re + dn * rn;
          amin = Math.min(amin, a); lmin = Math.min(lmin, l); lmax = Math.max(lmax, l);
        }
        if (amin > reach || lmin > r || lmax < -r) continue;
        // Behind them already, or they are in it: not theirs to walk round.
        let amax = -Infinity;
        for (const [x, z] of [[b.x0, b.z0], [b.x1, b.z0], [b.x1, b.z1], [b.x0, b.z1]]) {
          const ce = b.e + b.c * x + b.s * z, cn = b.n + b.s * x - b.c * z;
          amax = Math.max(amax, (ce - e) * fe + (cn - n) * fn);
        }
        if (amax < 0) continue;
        const toRight = lmin - r - 0.05, toLeft = lmax + r + 0.05;      // across, + is to their right
        const shift = Math.abs(toRight) <= Math.abs(toLeft) ? toRight : toLeft;
        if (!best || Math.max(0, amin) < best.ahead) best = { ahead: Math.max(0, amin), e: re * shift, n: rn * shift, id: b.id };
      }
      return best;
    },
  };
}
