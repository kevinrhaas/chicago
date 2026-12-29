// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4293 (People H07): WHO THE CAMERA IS ABOUT TO MEET.
 *
 * The figures' build queue (humans.js takeSteps) took the nearest figure first, wherever it
 * stood: one behind the visitor was built before one two seconds ahead of them, and a level was
 * only asked for once the visitor had crossed its band, so a figure walked up to at a brisk pace
 * was met at the coarser level (or as the crowd's stand-in) and became themselves a moment late.
 *
 * This module reads the camera, frame by frame, and answers two questions about a point on the
 * ground, with no three.js and no state but the camera's own track:
 *
 *   rank(e, n)   where that figure stands in the build order: its distance now, or sooner if the
 *                camera's predicted path (its smoothed velocity, or a route it was given, such as
 *                a tour's) brings it closer within APPROACH_HORIZON_S; a figure outside the view
 *                (with a margin) and not close goes behind every visible one; a selected host
 *                (a jaunt's) is brought forward (APPROACH_HOST_M).
 *   ahead        the nearest the predicted path comes to it within the horizon, and when: the
 *                distance a level is prepared for before the camera gets there.
 *
 * Plain numbers in the ground plane (x east, z south, as three.js's world), so a test can drive
 * it with a scripted route and no renderer.
 */

/** How far ahead the camera's path is predicted, seconds. */
export const APPROACH_HORIZON_S = 2.5;
/** Seconds of smoothing on the camera's velocity (a walker's bob and a frame's jitter). */
export const APPROACH_SMOOTH_S = 0.3;
/** A jump of more than this in one frame is a teleport: the track starts again. */
export const APPROACH_JUMP_M = 12;
/** Metres a second of arrival time is worth in the order: closest approach in 2 s at 3 m ranks as 5 m. */
export const APPROACH_ARRIVE_M_S = 1;
/** Closer than this, a figure counts as in view whichever way the camera faces (a turn is a moment). */
export const APPROACH_NEAR_M = 6;
/** Degrees added to the view's half-width before a figure counts as out of view. */
export const APPROACH_VIEW_MARGIN_DEG = 20;
/** Metres added to the rank of a figure out of view: every visible figure is built first. */
export const APPROACH_BEHIND_M = 40;
/** Below this speed the camera is standing: no path is predicted, only the view counts. */
export const APPROACH_STILL_M_S = 0.25;
/**
 * A selected host is brought this many metres forward in the order (never past 0): one about to
 * speak is ready first, without holding up the people beside the camera for a host far off.
 */
export const APPROACH_HOST_M = 30;
/** Within this distance a selected host is prepared at the nearest level, approaching or not. */
export const APPROACH_HOST_PREPARE_M = 40;
/**
 * T-4293 (round 6): seconds before a tour's speaker starts speaking (their stop's voice starts on
 * arrival, jaunt-panel.js / narration.js) that they are ranked first and prepared at the nearest
 * level, however far off: at a ride's pace 40 m is under three seconds, too late for a cold
 * level. Twice the cold first-ready the Mac's Prairie lap measured (1.3 s), with the stop's own
 * HOST_WAIT_MAX_S (3 s) of slack behind it.
 */
export const APPROACH_SPEECH_LEAD_S = 6;

const finite = (x) => typeof x === 'number' && Number.isFinite(x);

export function createApproach({ horizon = APPROACH_HORIZON_S, smooth = APPROACH_SMOOTH_S } = {}) {
  let x = NaN, z = NaN, vx = 0, vz = 0, fx = 0, fz = -1, cosHalf = Math.cos((60 * Math.PI) / 180);
  let route = null, routeAt = 0, speaker = null, speakingNow = false;
  const hosts = new Set();
  const state = {
    horizon,
    get position() { return finite(x) ? { x, z } : null; },
    get velocity() { return { x: vx, z: vz }; },
    get speed() { return Math.hypot(vx, vz); },
    get forward() { return { x: fx, z: fz }; },
    get route() { return route; },
    get hosts() { return hosts; },
    /** T-4293: the host whose words come next (a tour stop's voice), or null; and whether now. */
    get speaker() { return speaker; },
    get speakingNow() { return speakingNow; },
    /** The last point of the route the camera is on, or null. */
    get routeEnd() { return route ? route[route.length - 1] : null; },
    /** Metres of the route still ahead of the camera (null off a route). */
    get routeLeft() {
      if (!route || !finite(x)) return null;
      let i = Math.floor(routeAt), f = routeAt - i, left = 0, px = x, pz = z;
      if (i < route.length - 1) { const a = route[i], b = route[i + 1]; px = a.x + (b.x - a.x) * f; pz = a.z + (b.z - a.z) * f; }
      left += Math.hypot(px - x, pz - z);
      for (; i < route.length - 1; i++) { const b = route[i + 1]; left += Math.hypot(b.x - px, b.z - pz); px = b.x; pz = b.z; }
      return left;
    },

    /**
     * One frame: the camera's ground position, its facing (x, z; need not be unit) and, when the
     * camera says, its horizontal half field of view in degrees.
     */
    sample(dt, px, pz, facing = null, halfFovDeg = null) {
      if (!finite(px) || !finite(pz)) return;
      if (facing && finite(facing.x) && finite(facing.z)) {
        const L = Math.hypot(facing.x, facing.z);
        if (L > 1e-6) { fx = facing.x / L; fz = facing.z / L; }
      }
      if (finite(halfFovDeg)) cosHalf = Math.cos((Math.min(89, halfFovDeg + APPROACH_VIEW_MARGIN_DEG) * Math.PI) / 180);
      if (!finite(x) || !(dt > 0) || Math.hypot(px - x, pz - z) > APPROACH_JUMP_M) { vx = 0; vz = 0; x = px; z = pz; this.advanceRoute(); return; }
      const ix = (px - x) / dt, iz = (pz - z) / dt;
      const k = 1 - Math.exp(-dt / Math.max(1e-3, smooth));
      vx += (ix - vx) * k; vz += (iz - vz) * k;
      x = px; z = pz;
      this.advanceRoute();
    },

    /**
     * The camera's route ahead, if it is on one (a tour's leg): ground points [{x, z}] in order.
     * Its pace is still the camera's own speed. null forgets it.
     */
    setRoute(points) {
      route = Array.isArray(points) && points.length >= 2 ? points.filter((p) => finite(p?.x) && finite(p?.z)) : null;
      if (route && route.length < 2) route = null;
      routeAt = 0;
      this.advanceRoute();
    },
    /**
     * The selected host(s): ids ranked ahead of everyone (a jaunt's host is too, by its flag).
     * T-4293: `speaker`, one of them whose words come next (a tour stop's voice, read for its
     * first host), and `now`, true once those words may start (the camera is at the stop).
     */
    setHosts(ids, { speaker: who = null, now = false } = {}) {
      hosts.clear(); for (const id of ids ?? []) if (id) hosts.add(id);
      speaker = typeof who === 'string' && who ? who : null;
      if (speaker) hosts.add(speaker);
      speakingNow = !!speaker && !!now;
    },
    /**
     * T-4293: seconds until the speaker's words start, for a speaker standing at (px, pz): 0 once
     * the camera is at the stop; else the camera's time to the end of its route at its own pace,
     * when that route ends by them (the tour's leg to their stop). Infinity when unknown: off a
     * route there is no telling when the camera gets there (a straight line would say too soon).
     */
    speechIn(px, pz) {
      if (!speaker) return Infinity;
      if (speakingNow) return 0;
      const s = Math.hypot(vx, vz), end = route ? route[route.length - 1] : null;
      if (!(s >= APPROACH_STILL_M_S) || !end || Math.hypot(end.x - px, end.z - pz) >= APPROACH_HOST_PREPARE_M) return Infinity;
      return (this.routeLeft ?? Infinity) / s;
    },

    /** Where on the route the camera is: the nearest segment from where it was last. */
    advanceRoute() {
      if (!route || !finite(x)) return;
      let best = Infinity, bestAt = routeAt;
      for (let i = Math.floor(routeAt); i < route.length - 1; i++) {
        const a = route[i], b = route[i + 1];
        const ex = b.x - a.x, ez = b.z - a.z, L2 = ex * ex + ez * ez || 1e-9;
        const t = Math.max(0, Math.min(1, ((x - a.x) * ex + (z - a.z) * ez) / L2));
        const d = Math.hypot(a.x + ex * t - x, a.z + ez * t - z);
        if (d < best - 1e-9) { best = d; bestAt = i + t; }
        if (d > best + 30) break;
      }
      routeAt = bestAt;
      // Off the route by more than a jump: it no longer describes where the camera goes.
      if (best > APPROACH_JUMP_M) { route = null; routeAt = 0; }
    },

    /** The predicted camera position `t` seconds ahead. */
    at(t, out = { x: 0, z: 0 }) {
      if (!finite(x)) { out.x = NaN; out.z = NaN; return out; }
      const s = Math.hypot(vx, vz);
      if (s < APPROACH_STILL_M_S || !(t > 0)) { out.x = x; out.z = z; return out; }
      if (route) {
        let i = Math.floor(routeAt), f = routeAt - i, left = s * t;
        let px = x, pz = z;
        while (i < route.length - 1 && left > 0) {
          const a = route[i], b = route[i + 1];
          const sx = a.x + (b.x - a.x) * f, sz = a.z + (b.z - a.z) * f;
          const seg = Math.hypot(b.x - sx, b.z - sz);
          if (seg >= left) { const k = seg > 1e-9 ? left / seg : 0; px = sx + (b.x - sx) * k; pz = sz + (b.z - sz) * k; left = 0; break; }
          left -= seg; px = b.x; pz = b.z; i++; f = 0;
        }
        out.x = px; out.z = pz; return out;
      }
      out.x = x + vx * t; out.z = z + vz * t; return out;
    },

    /**
     * About the ground point (px, pz): `now` its distance (ground), `closest` the nearest the
     * predicted path comes within the horizon and `when` (s), `inView` whether it is in front
     * of the camera (or within APPROACH_NEAR_M), `closing` whether the camera is coming nearer,
     * `rank` its place in the build order (metres, smaller first). `out` is reused when given.
     * T-4293 (the 1871 street walkers): `vx`, `vz`, the figure's own ground velocity (m/s), when
     * it walks: the path is then the camera's against the figure's, so one walking up to a camera
     * standing still is met as one the camera walks up to is, and `closing` is either coming nearer.
     */
    read(px, pz, { host = false, distance = null, vx: fvx = 0, vz: fvz = 0 } = {}, out = {}) {
      const P = scratch;
      const dx = px - x, dz = pz - z;
      const now = finite(distance) ? distance : Math.hypot(dx, dz);
      let closest = now, when = 0;
      const s = Math.hypot(vx, vz);
      const walks = finite(fvx) && finite(fvz) && Math.hypot(fvx, fvz) >= APPROACH_STILL_M_S;
      const fx_ = walks ? fvx : 0, fz_ = walks ? fvz : 0;
      const rise2 = Math.max(0, now * now - dx * dx - dz * dz);
      if (finite(x) && (s >= APPROACH_STILL_M_S || walks)) {
        // The path sampled every tenth of the horizon (a route turns; a straight line needs two),
        // as where the camera will be against where the figure will be.
        const steps = route && s >= APPROACH_STILL_M_S ? 10 : 1;
        let ax = x - px, az = z - pz;
        for (let k = 1; k <= steps; k++) {
          const t = (horizon * k) / steps;
          this.at(t, P);
          const bx = P.x - (px + fx_ * t), bz = P.z - (pz + fz_ * t);
          const ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez;
          const u = L2 > 1e-12 ? Math.max(0, Math.min(1, -(ax * ex + az * ez) / L2)) : 0;
          const g = Math.hypot(ax + ex * u, az + ez * u);
          // On the ground; the eye's height above the figure, which `now` includes, is kept.
          const d = Math.sqrt(g * g + rise2);
          if (d < closest - 1e-9) { closest = d; when = (horizon * (k - 1 + u)) / steps; }
          ax = bx; az = bz;
        }
      }
      const g = Math.hypot(dx, dz);
      const inView = now < APPROACH_NEAR_M || g < 1e-6 || (dx * fx + dz * fz) / g >= cosHalf;
      const rvx = vx - fx_, rvz = vz - fz_;
      const closing = Math.hypot(rvx, rvz) >= APPROACH_STILL_M_S && (dx * rvx + dz * rvz) > 0;
      let rank = Math.min(now, closest + APPROACH_ARRIVE_M_S * when);
      if (!inView) rank += APPROACH_BEHIND_M;
      if (host) rank = Math.max(0, rank - APPROACH_HOST_M);
      out.now = now; out.closest = closest; out.when = when; out.inView = inView; out.closing = closing; out.rank = rank;
      return out;
    },
  };
  const scratch = { x: 0, z: 0 };
  return state;
}

/**
 * T-4293: the layer's side of it, a frame at a time, so humans.js's layer calls three things:
 * `frame(dt, camera, eye, tier)` before its figures, `actor(a)` after each figure's update, and
 * `flush()` after them all. It ranks every figure in range (a.approach, read by queueRank) and asks
 * at most `max` levels prepared ahead at once (HumanActor.prefetch), nearest-ranked first, on
 * the tiers in `tiers`, and ordinarily only when the queue is quiet.
 * At walking speed a close crossing can fill a free slot. An imminent speaker always goes first.
 * `choose(distance, tier, current, policy)` is humans.js chooseHumanLod.
 */
export function createApproachPlanner({ choose, tiers = ['full', 'balanced'], max = 3, busy = () => false } = {}) {
  const approach = createApproach();
  const facing = { x: 0, z: -1 };
  const ahead = [];
  let prefetchOn = null, prepare = false, walking = false, preparing = 0, frameDt = 0;
  return {
    approach,
    /** Prepare levels ahead (true/false), or as the tier says (null). */
    setPrefetch(on) { prefetchOn = on == null ? null : !!on; },
    get prefetching() { return prefetchOn ?? null; },
    frame(dt, camera, eye, tier) {
      // Where the camera is going and which way it looks (a camera looks down its own -z).
      const m = camera?.matrixWorld?.elements;
      let look = null, halfFov = null;
      if (m) { facing.x = -m[8]; facing.z = -m[10]; look = facing; }
      if (camera?.isPerspectiveCamera && Number.isFinite(camera.fov)) halfFov = (Math.atan(Math.tan((camera.fov * Math.PI) / 360) * (camera.aspect || 1)) * 180) / Math.PI;
      approach.sample(dt, eye?.x, eye?.z, look, halfFov);
      frameDt = dt > 0 ? dt : 0;
      prepare = prefetchOn ?? tiers.includes(tier);
      // At faster paces the hysteresis interval is too brief to justify
      // competing with builds already due along the route.
      walking = approach.speed <= 6;
      preparing = 0;
      ahead.length = 0;
    },
    actor(a) {
      if (!a.inRange || a.indoors || a.disposed || !a.root?.position) { a.approach = null; a.prefetchKeep = false; a.approachTrack = null; return; }
      const host = !!a.jauntHost || approach.hosts.has(a.id) || (!!a.personId && approach.hosts.has(a.personId));
      const px = a.root.position.x, pz = a.root.position.z;
      // T-4293 (the 1871 street walkers): the figure's own pace, smoothed as the camera's is, so
      // a walker coming up the walk to a camera standing still is met before it arrives.
      const tr = a.approachTrack ??= { x: px, z: pz, vx: 0, vz: 0 };
      if (frameDt > 0) {
        const mx = px - tr.x, mz = pz - tr.z;
        if (Math.hypot(mx, mz) > APPROACH_JUMP_M) { tr.vx = 0; tr.vz = 0; }
        else { const k = 1 - Math.exp(-frameDt / APPROACH_SMOOTH_S); tr.vx += (mx / frameDt - tr.vx) * k; tr.vz += (mz / frameDt - tr.vz) * k; }
        tr.x = px; tr.z = pz;
      }
      const r = a.approach = approach.read(px, pz, { host, distance: a.distance, vx: tr.vx, vz: tr.vz }, a.approach ?? {});
      r.host = host;
      // T-4293: the tour's speaker, about to speak: first in the order, and prepared at the
      // nearest level whatever their distance, so they are themselves when their words start.
      const who = approach.speaker;
      r.speech = !!who && (a.id === who || a.personId === who) && approach.speechIn(px, pz) <= APPROACH_SPEECH_LEAD_S;
      if (r.speech) r.rank = 0;
      // Turned away from (or gone out of range), a level asked for ahead is let go.
      a.prefetchKeep = r.inView || host;
      if (a.prefetching?.size) preparing++;
      // T-4325: a closing walker already inside the nominal close
      // band is only waiting on the old level's hysteresis.
      r.crossing = prepare && walking && !who && a.tier === 'full' && a.lod === 1 && r.closing && r.inView &&
        r.closest < 5 && choose(r.now, a.tier, -1, a.instance?.lod) === 0;
      const hostNear = (host && r.now < APPROACH_HOST_PREPARE_M) || r.speech;
      if (!prepare || !a.prefetchKeep || !(r.closing || hostNear) || typeof a.prefetch !== 'function') return;
      const target = a.wanted >= 0 ? a.wanted : a.lod;
      const want = choose(hostNear ? 0 : r.closest, a.tier, -1, a.instance?.lod);
      if (want >= 0 && target >= 0 && want < target && !a.parked?.has(want) && !a.prefetching?.has(want)) { r.want = want; ahead.push(a); }
    },
    flush() {
      if (ahead.length) {
        const quiet = !busy();
        ahead.sort((x, y) => x.approach.rank - y.approach.rank);
        for (const a of ahead) {
          // T-4293: the speaker about to speak does not wait for a quiet queue or a free place.
          if (!a.approach.speech && ((!quiet && !a.approach.crossing) || preparing >= max)) continue;
          if (a.prefetch(a.approach.want)) preparing++;
        }
      }
      ahead.length = 0;
    },
    /** Levels prepared ahead, taken over while under way, drawn, under way now and parked unused. */
    stats(actors) {
      const out = { prefetched: 0, taken: 0, used: 0, cancelled: 0, preparing: 0, parked: 0 };
      for (const a of actors) {
        const c = a.counters ?? {};
        out.prefetched += c.prefetched ?? 0; out.taken += c.prefetchTaken ?? 0; out.used += c.prefetchUsed ?? 0; out.cancelled += c.prefetchCancelled ?? 0;
        out.preparing += a.prefetching?.size ?? 0;
        for (const b of a.parked?.values?.() ?? []) if (b.prefetched) out.parked++;
      }
      return out;
    },
  };
}
