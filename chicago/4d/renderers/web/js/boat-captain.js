// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * boat-captain.js — ride a boat while her own captain sails her (T-4413).
 *
 * Kevin, 2026-12-18: "Make sure you can board and drive the boats everything you could board or
 * drive you should be able to do both", then "Or just ride if there is a captain also". So a boat
 * with a helm and a crew aboard offers two things: Take the helm (boat-pilot.js, the visitor
 * steers) and Ride (this: her captain steers, the visitor stands on her deck and looks about).
 *
 * The captain steers through the very helm the visitor would use (boat-pilot.js `ride`): the
 * same way on and off, the same navigation rules (the bed under her, piers, wharves, bridges,
 * other hulls), the same views. He only sets the pace and the helm a visitor would set:
 *
 *  - `loopPlan(points, …)` — a vessel that keeps a round (the 1835 harbour loop, an 1871 tug's
 *    round) goes on round it from the nearest point, lap after lap, till the visitor goes ashore;
 *  - `outAndBackPlan(craft, …)` — one lying at her berth makes a short trip out on navigable water
 *    and back: the way out is found here from the scene's own rules (ahead along her berth, kept to
 *    the middle of the water, to a reach wide enough to come about in), the way back is the same
 *    track reversed, and at the end he lays her alongside her berth again. The trip is ours, never
 *    a record of any voyage (docs/LIBERTIES.md, L-captain-ride-4413).
 *
 * Nothing here knows THREE: plain numbers, so tools/test_boat_captain.mjs runs it in node.
 */
import { blockedAt } from './boat-pilot.js';

const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const turn = (a, b) => ((b - a + 540) % 360) - 180;
const wrap = (b) => ((b % 360) + 360) % 360;
const bearingTo = (e0, n0, e1, n1) => wrap(Math.atan2(e1 - e0, n1 - n0) / DEG);

/** How far out a moored boat is taken (m of track), and the track's step (m). */
export const OUT_M = 260;
const STEP_M = 10;

/** The round from the point nearest (e, n): `points` are [e, n, …]. */
export function loopPlan(points, e, n, { cruise = 0.75 } = {}) {
  if (!Array.isArray(points) || points.length < 3) return null;
  let best = 0, bd = Infinity;
  for (let i = 0; i < points.length; i++) {
    const d = Math.hypot(points[i][0] - e, points[i][1] - n);
    if (d < bd) { bd = d; best = i; }
  }
  // Thin a dense route to the captain's own marks (one every ~STEP_M), starting ahead of her.
  const pts = [];
  let last = null;
  for (let k = 1; k <= points.length; k++) {
    const p = points[(best + k) % points.length];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) >= STEP_M) { pts.push([p[0], p[1]]); last = p; }
  }
  return { kind: 'loop', loop: true, pts, cruise };
}

/**
 * A short trip out and back from where the craft lies. `nav`, `ground`, `hulls`, as boat-pilot.js
 * reads them (the hulls lying still now: she is steered round them, with a beam's room to spare).
 * Returns null where she cannot get under way at all (nowhere to go).
 */
export function outAndBackPlan(craft, { nav, ground, hulls = () => [], reach = OUT_M, cruise = 0.6, trace = null } = {}) {
  const p = craft.pose;
  // What she lies against now (her quay, the bank she is drawn up on) does not stop the plan.
  const against = new Set((nav?.obstacles ?? []).filter((o) =>
    blockedAt({ ...nav, obstacles: [o] }, craft, p.e, p.n, p.bearing, { ground, depth: false })).map((o) => o.id ?? o));
  const rules = { ...nav, obstacles: (nav?.obstacles ?? []).filter((o) => !against.has(o.id ?? o)) };
  // Every other hull, a little fatter, so the track passes with room; none she lies against now.
  const others = (hulls() ?? []).filter((h) => h.id !== craft.id)
    .map((h) => ({ ...h, beam: h.beam + (craft.beam ?? 2) * 0.5 + 1.5, length: h.length + 4 }))
    .filter((h) => !blockedAt({ kinds: nav?.kinds, obstacles: [] }, craft, p.e, p.n, p.bearing, { ground, depth: false, hulls: () => [h] }));
  const clearAt = (e, n, b, depth = true) => !blockedAt(rules, craft, e, n, b, { ground, depth, hulls: () => others });
  const segClear = (a, b2, b, depth = true) => {
    const d = Math.hypot(b2[0] - a[0], b2[1] - a[1]), k = Math.max(1, Math.ceil(d / 4));
    for (let i = 1; i <= k; i++) if (!clearAt(a[0] + (b2[0] - a[0]) * i / k, a[1] + (b2[1] - a[1]) * i / k, b, depth)) return false;
    return true;
  };
  // A hull lying against a quay or in her berth's shallows works herself off first (as the helm lets
  // her): the bed is asked of her only once she floats free.
  const floats = (e, n, b) => !blockedAt({ ...rules, obstacles: [] }, craft, e, n, b, { ground, depth: true, only: 'depth' });
  // Room to the side (m, up to `max`): the middle of the water is where he keeps her.
  const room = (e, n, b, max = 40) => {
    const fe = Math.sin(b * DEG), fn = Math.cos(b * DEG);
    for (let r = 2; r <= max; r += 2) {
      if (ground(e + fe * r, n + fn * r) > -(craft.draft ?? 0.5)) return r;
    }
    return max;
  };
  // Lying against her quay or in her berth's shallows, her people first warp her off broadside (a
  // tug's line for a steamer) into water that floats her clear of everything.
  const mine = (hulls() ?? []).filter((h) => h.id !== craft.id);
  const free = (e, n, b) => !blockedAt(nav, craft, e, n, b, { ground, depth: true, hulls: () => mine });
  let start = { e: p.e, n: p.n, bearing: p.bearing }, castOff = null;
  if (!free(p.e, p.n, p.bearing)) {
    const sides = [1, -1].sort((a, b) => room(p.e, p.n, p.bearing + 90 * b) - room(p.e, p.n, p.bearing + 90 * a));
    const fe = Math.sin((p.bearing + 90) * DEG), fn = Math.cos((p.bearing + 90) * DEG);
    find: for (const k of sides) {
      for (let w = 1; w <= 16; w++) {
        const e = p.e + fe * k * w, n = p.n + fn * k * w;
        if (free(e, n, p.bearing)) { castOff = { e, n, bearing: p.bearing }; break find; }
      }
    }
    if (castOff) start = castOff;
  }
  // Wide enough to come about: open water round her a length and a half across (backing and filling).
  const wide = (e, n) => {
    const R = Math.max(10, (craft.length ?? 10) * 0.75);
    for (let k = 0; k < 12; k++) {
      const a = k * 30 * DEG;
      if (ground(e + Math.sin(a) * R, n + Math.cos(a) * R) > -(craft.draft ?? 0.5)) return false;
    }
    return true;
  };
  function explore(b0) {
    // Her first move: straight off along her keel, a little, to clear the berth.
    const track = [[start.e, start.n]];
    let e = start.e, n = start.n, b = b0, run = 0, turnAt = null, afloat = floats(e, n, b0);
    for (let step = 0; run < reach && step < 80; step++) {
      if (!afloat && step > 5) break;
      const lean = clamp((room(e, n, b + 90) - room(e, n, b - 90)) * 0.6, -18, 18);
      let moved = false;
      for (const d of [0, 8, -8, 16, -16, 28, -28, 42, -42]) {
        const nb = wrap(b + lean * (step > 1 ? 1 : 0) + d);
        // Out is out: never doubling back on her own track.
        if (Math.abs(turn(b0, nb)) > 110) continue;
        const ne = e + Math.sin(nb * DEG) * STEP_M, nn = n + Math.cos(nb * DEG) * STEP_M;
        if (track.slice(0, -2).some(([te, tn]) => Math.hypot(te - ne, tn - nn) < STEP_M * 1.5)) continue;
        if (!segClear([e, n], [ne, nn], nb, afloat)) continue;
        e = ne; n = nn; b = nb; run += STEP_M; moved = true;
        if (!afloat && floats(e, n, b)) afloat = true;
        track.push([e, n]);
        if (run > 60 && wide(e, n)) turnAt = track.length - 1;
        break;
      }
      if (!moved) break;
    }
    // Come about at the farthest reach wide enough; with none, at the end of the track.
    if (!afloat) return { track: [track[0]], run: 0, wide: false };
    const cut = turnAt ?? track.length - 1;
    return { track: track.slice(0, cut + 1), run: cut * STEP_M, wide: turnAt !== null };
  }
  const ahead = explore(start.bearing), astern = explore(wrap(start.bearing + 180));
  const pick = [ahead, astern].sort((a, b) => (b.run + (b.wide ? 60 : 0)) - (a.run + (a.wide ? 60 : 0)))[0];
  if (trace) Object.assign(trace, { ahead, astern });
  if (pick.track.length < 3) return null;
  const out = pick.track.slice(1);
  const back = pick.track.slice(0, -1).reverse();
  // No reach wide enough to come about in (a long hull in the river): her master backs her home.
  return { kind: 'out-and-back', loop: false, pts: [...out, ...back], cruise, turnAt: out.length - 1,
    // Out stern first when her way out lies astern of her (she lies bow home); back stern first
    // when the reach out was never wide enough to come about in.
    astern: { out: pick === astern, back: pick === ahead && !pick.wide }, castOff,
    moor: { e: p.e, n: p.n, bearing: p.bearing } };
}

/**
 * The captain: each frame, from her pose, speed and whatever holds her, the helm a visitor would
 * set. `steer` returns { cruise, astern, rudder } under way, { glide } while she is warped off her
 * quay, hauled back along her own wake or laid alongside, and { moored: true } once she lies at her
 * berth again. A leg the plan marks `astern` (a long hull with no room to come about) is sailed
 * stern first. Held at one mark for long (a hull moved into her way, a bridge that will not open),
 * he skips it on a round, or out and back has her hauled home stern first along the very water she
 * came by (her people's boat and lines; nothing she passes through is new).
 */
export function createCaptain(plan, craft) {
  const pts = plan?.pts ?? [];
  const L = craft.length ?? 10;
  const capture = Math.max(9, L * 0.7);
  let i = 0, stuck = 0, backing = 0, tries = 0, phase = pts.length ? 'under way' : 'moored', glide = null;
  let best = Infinity, still = 0;           // progress toward the mark in hand
  const crumbs = [];                        // where she has been, for hauling her home
  const glideTo = (from, to, s) => ({ from: { e: from.e, n: from.n, bearing: from.bearing }, to, t: 0, s });
  const glideStep = (dt, keepBearing) => {
    const g = glide;
    g.t = Math.min(1, g.t + dt / g.s);
    const u = g.t * g.t * (3 - 2 * g.t);
    return { e: g.from.e + (g.to.e - g.from.e) * u, n: g.from.n + (g.to.n - g.from.n) * u,
      bearing: keepBearing ? g.to.bearing : wrap(g.from.bearing + turn(g.from.bearing, g.to.bearing) * u) };
  };
  if (pts.length && plan.castOff) {
    const p = craft.pose, c = plan.castOff;
    phase = 'casting off';
    glide = glideTo(p, c, clamp(Math.hypot(c.e - p.e, c.n - p.n) / 0.6, 4, 24));
  }
  function alongside(pose) {
    const moor = plan.moor;
    if (!moor) { phase = 'moored'; return { moored: true, cruise: 0, astern: false, rudder: 0 }; }
    phase = 'alongside';
    const d = Math.hypot(moor.e - pose.e, moor.n - pose.n);
    // She lies at her berth either way about: the way she comes in, never swung end for end.
    const flip = Math.abs(turn(pose.bearing, moor.bearing)) > 90;
    const to = { ...moor, bearing: flip ? wrap(moor.bearing + 180) : moor.bearing };
    glide = glideTo(pose, to, clamp(Math.max(d / 0.8, Math.abs(turn(pose.bearing, to.bearing)) / 6), 3, 40));
    return { cruise: 0, astern: false, rudder: 0 };
  }
  const astern = (k) => !!(plan.astern && (k <= (plan.turnAt ?? Infinity) ? plan.astern.out : plan.astern.back));
  return {
    plan,
    get phase() { return phase; },
    get index() { return i; },
    steer(pose, speed, blocked, dt) {
      if (phase === 'moored') return { moored: true, cruise: 0, astern: false, rudder: 0 };
      if (phase === 'casting off') {
        const q = glideStep(dt, true);
        if (glide.t >= 1) phase = 'under way';
        return { glide: q, done: false };
      }
      if (phase === 'alongside') {
        const q = glideStep(dt, false), done = glide.t >= 1;
        if (done) phase = 'moored';
        return { glide: q, done };
      }
      if (phase === 'hauled home') {
        const q = glideStep(dt, true);
        if (glide.t >= 1) {
          const next = crumbs.pop();
          if (!next) return alongside(pose);
          glide = glideTo(q, { e: next.e, n: next.n, bearing: q.bearing }, Math.max(0.5, Math.hypot(next.e - q.e, next.n - q.n) / 1.1));
        }
        return { glide: q, done: false };
      }
      const last = crumbs.at(-1);
      if (!last || Math.hypot(last.e - pose.e, last.n - pose.n) > 3) crumbs.push({ e: pose.e, n: pose.n });
      // Past each mark as she reaches it; a round goes on round.
      while (i < pts.length && Math.hypot(pts[i][0] - pose.e, pts[i][1] - pose.n) < capture) {
        i++; tries = 0; best = Infinity; still = 0;
        if (i >= pts.length && plan.loop) i = 0;
      }
      const moor = plan.moor;
      if (!plan.loop && (i >= pts.length || (moor && i >= pts.length - 2 && Math.hypot(moor.e - pose.e, moor.n - pose.n) < clamp(L * 0.5, 10, 20)))) {
        return alongside(pose);
      }
      const target = pts[Math.min(i, pts.length - 1)];
      const dist = Math.hypot(target[0] - pose.e, target[1] - pose.n);
      if (dist < best - 2) { best = dist; still = 0; } else still += dt;
      if (still > 45) {
        // Getting no nearer the mark: past it on a round; home out of the way, as she came.
        still = 0; best = Infinity;
        if (plan.loop) { i = (i + 1) % pts.length; }
        else {
          phase = 'hauled home';
          glide = glideTo(pose, { e: pose.e, n: pose.n, bearing: pose.bearing }, 0.01);
          return { cruise: 0, astern: false, rudder: 0 };
        }
      }
      // Her stern leading, the helm answers the other way.
      const sternway = astern(i);
      const err = turn(sternway ? wrap(pose.bearing + 180) : pose.bearing, bearingTo(pose.e, pose.n, target[0], target[1]));
      // Held by something: work her off it the other way with the helm reversed, then try again;
      // past a mark he cannot make, on to the next.
      if (blocked) stuck += dt; else stuck = Math.max(0, stuck - dt);
      if (backing > 0) {
        backing -= dt;
        return sternway ? { cruise: 0.3, astern: false, rudder: Math.sign(err || 1) } : { cruise: 0, astern: true, rudder: -Math.sign(err || 1) };
      }
      if (stuck > 1.2) {
        stuck = 0; backing = 2.5; tries++;
        if (tries > 3) { i++; tries = 0; if (i >= pts.length && plan.loop) i = 0; }
        return { cruise: 0, astern: false, rudder: 0 };
      }
      if (sternway) return { cruise: 0, astern: true, rudder: -clamp(err / 22, -1, 1) };
      const left = plan.loop ? Infinity : (pts.length - i) * STEP_M;
      let cruise = plan.cruise ?? 0.6;
      if (Math.abs(err) > 50) cruise = Math.min(cruise, 0.3);
      if (left < 3 * L) cruise = Math.min(cruise, 0.3);
      return { cruise, astern: false, rudder: clamp(err / 22, -1, 1) };
    },
  };
}

/**
 * T-4413: a thing's actions offered only when they apply: an action carrying `when()` is listed
 * while it answers true (Ride only where a crew is aboard, Take the helm only while her captain
 * has it), so the Interact list never shows a row that can only refuse. Returns the thing.
 */
export function offerWhen(thing) {
  const all = thing.actions;
  const actions = {};
  for (const state of Object.keys(all)) {
    Object.defineProperty(actions, state, { enumerable: true,
      get: () => all[state].filter((a) => { try { return !a.when || a.when(); } catch { return false; } }) });
  }
  thing.actions = actions;
  return thing;
}
