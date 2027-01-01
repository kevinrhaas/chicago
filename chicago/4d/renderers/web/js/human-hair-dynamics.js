// SPDX-License-Identifier: GPL-3.0-or-later
/** T-3792. Hair quality and secondary motion, independent of bodies and photographs.
 * Geometry remains rooted and skinned by human-hair.js. This module budgets the
 * optional near card draws and motion work; it never hides a person or their base cap.
 * Light keeps the existing static cap/tail silhouette. All motion is reconstructed.
 */
export const HAIR_QUALITY = Object.freeze({
  light: Object.freeze({ heads: 0, triangles: 0, distance: 0, motion_m: 0 }),
  // All optional near scalp/facial cards share this bound. Existing LOD1 is
  // about 5,400 scalp triangles plus facial cards per head.
  balanced: Object.freeze({ heads: 12, triangles: 72000, distance: 20, motion_m: .002 }),
  // Existing LOD0 can spend five segments on each of 2,400 cards. Keep a crowd
  // below 220k near-card triangles, rather than giving every close head that cost.
  full: Object.freeze({ heads: 16, triangles: 220000, distance: 24, motion_m: .008 }),
});

const finite = (n, fallback = 0) => Number.isFinite(n) ? n : fallback;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
// T-4874: a sharp change can push at the acceleration cap for up to
// one 30 Hz frame. Keep the unused part in world velocity units.
const MAX_ACCEL = 12, MAX_KICK = MAX_ACCEL / 30;

/** T-4303 (People H17): a budget change blends a near layer's density rather than switching it.
 * A layer's projected size is its cards' radius over the camera distance (radians). Larger on
 * screen, the blend is slower (`near_s`); a small distant layer blends in `far_s`. `reference_m`
 * is the radius at which a layer ranks by its distance alone, as every layer ranked before H17;
 * `rank` bounds how far a layer's own radius can move it. `frame_s` is the longest frame a blend
 * advances by, so a hitch or a resumed pause cannot finish a blend in one displayed frame.
 */
export const HAIR_TRANSFER = Object.freeze({ near_s: .25, far_s: .15, near_rad: .08, far_rad: .005,
  reference_m: .12, rank: Object.freeze([.5, 2]), frame_s: 1 / 30 });
/** Seconds a layer of `radius` (m) at `distance` (m) takes to blend fully in or out. */
export function hairTransferSeconds(radius, distance, t = HAIR_TRANSFER) {
  const size = finite(radius, t.reference_m) / Math.max(finite(distance, 0), .1);
  return t.far_s + (t.near_s - t.far_s) * clamp((size - t.far_rad) / (t.near_rad - t.far_rad), 0, 1);
}
/** The distance at which a reference-sized layer would look as large: the budget's ranking. */
function rankDistance(a, t = HAIR_TRANSFER) {
  const h = a.hair.runtime, r = h.radius > 0 ? h.radius : t.reference_m;
  return a.distance / clamp(r / t.reference_m, t.rank[0], t.rank[1]) - (h.enabled ? .35 : 0);
}

/** Exact critically damped spring for a constant target over a frame.
 * No explicit-Euler instability at low frame rates, substeps or frame allocations.
 */
export class HairSpring {
  constructor({ frequency = 4, limit = .008 } = {}) {
    this.omega = 2 * Math.PI * clamp(finite(frequency, 4), .5, 20);
    this.limit = Math.max(0, finite(limit));
    this.reset();
  }
  reset() { this.x = this.z = this.vx = this.vz = 0; }
  advance(dt, targetX, targetZ) {
    dt = clamp(finite(dt), 0, 1);
    if (!dt) return this;
    targetX = finite(targetX); targetZ = finite(targetZ);
    const r = Math.hypot(targetX, targetZ), scale = r > this.limit ? this.limit / r : 1;
    targetX *= scale; targetZ *= scale;
    const w = this.omega, decay = Math.exp(-w * dt);
    const x = this.x - targetX, z = this.z - targetZ;
    const cx = this.vx + w * x, cz = this.vz + w * z;
    this.x = targetX + (x + cx * dt) * decay;
    this.z = targetZ + (z + cz * dt) * decay;
    this.vx = (this.vx - w * cx * dt) * decay;
    this.vz = (this.vz - w * cz * dt) * decay;
    const length = Math.hypot(this.x, this.z);
    if (length > this.limit) {
      this.x *= this.limit / length; this.z *= this.limit / length;
      // A constrained tip cannot keep accelerating farther through its limit.
      const outward = this.vx * this.x + this.vz * this.z;
      if (outward > 0 && this.limit > 0) {
        this.vx -= outward * this.x / (this.limit * this.limit);
        this.vz -= outward * this.z / (this.limit * this.limit);
      }
    }
    return this;
  }
}

/** One near hair layer. The uniform is owned by this body, never shared by name. */
export class HairDynamics {
  constructor({ uniform, triangles, addedTriangles = 0, setVisible, setDensity = null, radius = 0, tied = true, phase = 0 } = {}) {
    this.uniform = uniform;
    // T-4303 (H17): the cards' radius (m), for projected size, and the blended density (0..1),
    // written to the layer's own materials. `progress` is linear; density is its smoothstep.
    this.radius = Math.max(0, finite(radius));
    this.setDensity = setDensity;
    this.progress = 1; this.visible = true;
    this.triangles = Math.max(0, finite(triangles));
    this.addedTriangles = Math.min(this.triangles, Math.max(0, finite(addedTriangles)));
    this.setVisible = setVisible;
    this.tied = tied;
    this.phase = finite(phase);
    this.spring = new HairSpring({ frequency: tied ? 7 : 3.5 });
    this.time = 0; this.enabled = true; this.disposed = false; this.initialized = false;
    this.previousX = this.previousZ = this.previousHeading = this.velocityX = this.velocityZ = 0;
    this.kickX = this.kickZ = 0;
  }
  /** At once, unblended: a layer nobody sees (hidden, indoors, disposed) or a standalone scene's. */
  enable(on) {
    if (this.disposed) return;
    on = !!on;
    if (on !== this.visible) this.setVisible?.(on);
    this.enabled = this.visible = on; this.progress = on ? 1 : 0;
    if (!on) { this.spring.reset(); this.initialized = false; }
    this.write();
  }
  get density() { const p = this.progress; return p * p * (3 - 2 * p); }
  /** T-4303 (H17): the budget's admission, blended over `seconds`. A layer leaving keeps drawing
   * and keeps its spring until its density reaches 0, so its tips never snap back in a frame. */
  admit(on, dt, seconds = HAIR_TRANSFER.near_s) {
    if (this.disposed) return;
    on = !!on;
    if (on && !this.visible) { this.visible = true; this.progress = 0; this.setVisible?.(true); }
    this.enabled = on;
    const step = clamp(finite(dt), 0, HAIR_TRANSFER.frame_s) / Math.max(finite(seconds, HAIR_TRANSFER.near_s), 1e-3);
    this.progress = clamp(this.progress + (on ? step : -step), 0, 1);
    if (!on && this.visible && this.progress <= 0) {
      this.visible = false; this.setVisible?.(false); this.spring.reset(); this.initialized = false;
    }
    this.write();
  }
  write() {
    const v = this.uniform?.value;
    if (v) { v.x = this.spring.x; v.y = this.spring.z; v.z = this.time; v.w = this.enabled ? 1 : 0; }
    this.setDensity?.(this.visible ? this.density : 0);
  }
  takePoseFrom(previous) {
    if (!previous || previous.disposed || this.disposed) return;
    for (const key of ['time','initialized','previousX','previousZ','previousHeading','velocityX','velocityZ','kickX','kickZ']) this[key] = previous[key];
    for (const key of ['x','z','vx','vz']) this.spring[key] = previous.spring[key];
    // A new level of the same body continues the old one's blend: no density swap at a LOD change.
    if (previous.visible) {
      if (!this.visible) this.setVisible?.(true);
      this.visible = true; this.enabled = previous.enabled; this.progress = previous.progress;
    }
    this.write();
  }
  advance(dt, actor, quality, windX = .35, windZ = .12) {
    if (this.disposed || !this.visible) return;
    dt = clamp(finite(dt), 0, .25);
    if (!dt) return;
    // Seated drivers have a moving vehicle parent. Sample its complete world
    // transform as well as the actor's own transform; no vector is allocated.
    actor.root?.updateWorldMatrix?.(true, false);
    const world = actor.root?.matrixWorld?.elements;
    const x = finite(world?.[12], finite(actor.root?.position?.x));
    const z = finite(world?.[14], finite(actor.root?.position?.z));
    const heading = world && Math.hypot(world[8], world[10]) > 1e-8 ? Math.atan2(world[8], world[10])
      : finite(actor.root?.rotation?.y, finite(actor.heading) * Math.PI / 180);
    let ax = 0, az = 0, turn = 0, push = dt;
    const dx = x - this.previousX, dz = z - this.previousZ;
    if (this.initialized && dt > 0 && Math.hypot(dx, dz) < 1 && dt < .2) {
      const vx = dx / dt, vz = dz / dt;
      const dvx = vx - this.velocityX + this.kickX, dvz = vz - this.velocityZ + this.kickZ;
      const speedSq = dvx * dvx + dvz * dvz;
      const startOrStop = (vx === 0 && vz === 0) || (this.velocityX === 0 && this.velocityZ === 0);
      if (speedSq > (MAX_ACCEL * dt) ** 2 || (startOrStop && speedSq > 0)
          || (speedSq > 0 && (this.kickX || this.kickZ))) {
        // Bound the impulse, not the number of frames it lasts. Opposing
        // changes cancel before we spend it. Leave steady drag on real speed.
        const speed = Math.sqrt(speedSq);
        ax = MAX_ACCEL * dvx / speed; az = MAX_ACCEL * dvz / speed;
        const duration = Math.min(speed, MAX_KICK) / MAX_ACCEL;
        push = Math.min(dt, duration);
        this.kickX = ax * (duration - push); this.kickZ = az * (duration - push);
      } else {
        ax = dvx / dt; az = dvz / dt;
        this.kickX = this.kickZ = 0;
      }
      turn = clamp(Math.atan2(Math.sin(heading - this.previousHeading), Math.cos(heading - this.previousHeading)) / dt, -4, 4);
      this.velocityX = vx; this.velocityZ = vz;
    } else {
      // A teleport, the first frame or a long pause: no velocity enters the airflow. The tip
      // keeps its offset and settles from it (T-4303), rather than snapping to rest in a frame.
      this.velocityX = this.velocityZ = 0; this.spring.vx = this.spring.vz = 0;
      this.kickX = this.kickZ = 0;
    }
    this.previousX = x; this.previousZ = z; this.previousHeading = heading; this.initialized = true;
    this.time = (this.time + dt) % 4096;
    const s = Math.sin(heading), c = Math.cos(heading);
    // Tied updos and short cuts respond far less than loose hair. Wind is a small
    // declared reconstruction until the weather supplies its own vector.
    const gust = .75 + .25 * Math.sin(this.time * 1.7 + this.phase);
    // Loose locks trail in the relative airflow even during a steady walk,
    // when acceleration alone would leave them hanging exactly as at rest.
    // Keep pinned styles sheltered and apply gusts only to the ambient wind.
    const drag = this.tied ? 0 : .0017;
    const xForce = finite(windX) * .0012 * gust - this.velocityX * drag;
    const zForce = finite(windZ) * .0012 * gust - this.velocityZ * drag;
    const side = xForce * c - zForce * s - turn * .00035;
    const back = xForce * s + zForce * c;
    this.spring.limit = quality.motion_m * (this.tied ? .25 : 1);
    this.spring.advance(push, side - (ax * c - az * s) * .0002, back - (ax * s + az * c) * .0002);
    // The kick can end partway through a long frame.
    if (push < dt) this.spring.advance(dt - push, side, back);
    this.write();
  }
  dispose() {
    if (this.disposed) return;
    this.enable(false); this.disposed = true; this.setVisible = null; this.setDensity = null; this.uniform = null;
  }
}

/** Nearest hair layers get the shared budget. Body silhouettes always remain.
 * Only already-loaded near layers are sorted; geometry is not rebuilt per frame.
 */
/**
 * T-4291 (People H05): the groom's caps of the people's Ultra budget (device-profile.js
 * PEOPLE_ULTRA.hair), set by humans.js setHumanPeopleBudget; null, Full's own (HAIR_QUALITY.full).
 */
let ultraHair = null;
export function setUltraHairQuality(q) {
  ultraHair = q && Number.isFinite(q.heads) && Number.isFinite(q.triangles) && Number.isFinite(q.distance) ? q : null;
  return ultraHair;
}

export class HairBudget {
  constructor() {
    this.actors = new Set();
    this.candidates = [];
    this.stats = { detail: 'light', heads: 0, triangles: 0, addedTriangles: 0, candidates: 0, fading: 0, fadingTriangles: 0 };
    this.caps = null;
  }
  // T-4291 (H05): at Full, the people's Ultra budget's caps where it is in force (setUltraHairQuality),
  // or `quality` given; heads past the detail's own caps are let go the frame it is gone.
  update(actors, dt, detail = 'balanced', quality = null) {
    actors ??= this.actors;
    quality ??= detail === 'full' ? ultraHair : null;
    const q = quality ?? HAIR_QUALITY[detail] ?? HAIR_QUALITY.balanced, list = this.candidates;
    list.length = 0;
    let fading = 0, fadingTriangles = 0;
    // T-4303 (H17): within one budget a layer past its range or caps blends out where it is
    // drawn. The frame the budget itself changes (a detail or Ultra switched, H05) the layers
    // past its new caps are let go at once, as before.
    const changed = this.caps !== q;
    this.caps = q;
    const leave = (a, h) => {
      if (changed) { h.enable(false); return; }
      h.admit(false, dt, hairTransferSeconds(h.radius, a.distance));
      if (h.visible) { fading++; fadingTriangles += h.triangles; h.advance(dt, a, q); }
    };
    for (const a of actors) {
      const hair = a.hair?.runtime;
      if (!hair || hair.disposed) continue;
      // Nothing of it is drawn: let it go at once.
      if (a.disposed || a.indoors || !a.root?.visible) { hair.enable(false); continue; }
      if (!a.inRange || !(a.distance <= q.distance)) { leave(a, hair); continue; }
      list.push(a);
    }
    // Ranked by projected size (T-4303): a reference-sized layer by its distance, as before.
    // A small incumbent preference prevents a stationary group alternating its
    // hair detail when two camera distances jitter around the same value.
    list.sort((a, b) => rankDistance(a) - rankDistance(b) || String(a.id).localeCompare(String(b.id)));
    let heads = 0, triangles = 0, addedTriangles = 0;
    for (const a of list) {
      const h = a.hair.runtime, admit = heads < q.heads && triangles + h.triangles <= q.triangles;
      if (!admit) { leave(a, h); continue; }
      h.admit(true, dt, hairTransferSeconds(h.radius, a.distance));
      heads++; triangles += h.triangles; addedTriangles += h.addedTriangles; h.advance(dt, a, q);
    }
    Object.assign(this.stats, { detail: quality ? 'ultra' : detail, heads, triangles, addedTriangles, candidates: list.length, fading, fadingTriangles });
    return this.stats;
  }
  register(actor) { this.actors.add(actor); }
  unregister(actor) {
    this.actors.delete(actor);
    const index = this.candidates.indexOf(actor);
    if (index >= 0) this.candidates.splice(index, 1);
    if (!this.actors.size) Object.assign(this.stats, { heads: 0, triangles: 0, addedTriangles: 0, candidates: 0, fading: 0, fadingTriangles: 0 });
  }
  dispose() {
    for (const a of this.actors) a.hair?.runtime?.enable(false);
    this.candidates.length = 0; this.actors.clear();
    Object.assign(this.stats, { heads: 0, triangles: 0, addedTriangles: 0, candidates: 0, fading: 0, fadingTriangles: 0 });
  }
}
