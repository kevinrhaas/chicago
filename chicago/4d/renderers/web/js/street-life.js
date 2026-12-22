// SPDX-License-Identifier: GPL-3.0-or-later
// T-4337. Small, wordless encounters among the ordinary street extras.
// The town supplies windows, the fair supplies landmarks. Decisions
// are local to the handful of detailed figures, never the whole population.
import { Vector3 } from 'three';

const BRAKE = 0.42;
const headingTo = (a, b) => (Math.atan2(b.e - a.e, b.n - a.n) * 180 / Math.PI + 360) % 360;

export function streetLife(held, engaged) {
  let clock = 0, next = 0, nextChat = 0, nextLook = 0;

  function release(w) {
    const stop = w.pause;
    if (!stop) return;
    w.pause = null;
    const a = w.actor;
    stop.path.pauseHeading = null;
    stop.path.speed = stop.speed;
    if (!a.disposed) {
      if (stop.speaking) a.actions?.setTalk(false);
      a.life?.attend(null);
      if (stop.stood && a.path === stop.path && a.state === 'standing') a.setState('walking');
    }
    if (stop.other) release(stop.other);
  }

  function start(w, target, duration, other = null, replies = false) {
    const a = w.actor;
    w.pause = { path: a.path, speed: a.path.speed, elapsed: 0, duration, other, replies,
      target, stood: false, speaking: false, nodded: false };
    w.source.restUntil = clock + duration + 24 + 18 * w.source.phase;
  }

  function step(w, dt) {
    const s = w.pause, a = w.actor;
    s.elapsed += dt;
    if (a.disposed || a.path !== s.path || w.source.ending || !w.source.sightAt
      || engaged?.(a) || s.elapsed >= s.duration) return release(w);
    if (s.elapsed < BRAKE) {
      a.path.speed = s.speed * (1 - s.elapsed / BRAKE);
      return;
    }
    const b = s.other?.actor ?? s.target;
    a.path.pauseHeading = headingTo(a, b);
    if (!s.stood) {
      // Keep stepping through the turn before settling into the idle pose.
      if (Math.abs(((a.heading - a.path.pauseHeading + 540) % 360) - 180) > 5) return;
      s.stood = true;
      a.setState('standing');
      const height = s.other ? b.root.position.y + 1.55 : a.root.position.y + (b.height ?? 1.32);
      // T-4299: a partner's own eyes (human-life.js eyePoint), kept on them as they move.
      const at = new Vector3(b.e, height, -b.n);
      if (s.other) b.life?.eyePoint?.(at);
      a.life?.attend(at, s.duration - s.elapsed, s.other ? b.life : null);
    }
    if (!s.other) return;
    // Let both finish turning. One talks with a hand, the listener nods,
    // then the two exchange roles. Let the hand settle before setting off.
    const half = s.duration * 0.56;
    const talking = s.replies ? s.elapsed > half + 0.15 && s.elapsed < s.duration - 0.45
      : s.elapsed > 1.2 && s.elapsed < half;
    if (talking !== s.speaking) { s.speaking = talking; a.actions?.setTalk(talking); }
    if (!s.nodded && s.elapsed > (s.replies ? half - 0.65 : s.duration - 1.1)) {
      s.nodded = true;
      a.life?.nod();
    }
  }

  function choose() {
    const nearby = [], stops = [];
    for (const w of held.values()) {
      const p = w.source, a = w.actor;
      if (w.pause) { stops.push(a); continue; }
      if (!p?.sightAt || p.ending || p.restUntil > clock || w.since < 1 + p.phase
        || !a.body || a.disposed || a.indoors || a.state !== 'walking' || a.waitingFor || !a.path
        || a.path.arrived || engaged?.(a) || a.distance < 1.8 || a.distance > 20) continue;
      // Town routes include door approaches. Fair lanes run straight
      // between two fading ends. Stay clear of both kinds of entrance.
      const lane = w.route.length === 2;
      const start = lane ? w.route[0] : w.route[2], end = lane ? w.route[1] : w.route.at(-3);
      if (Math.hypot(a.e - start[0], a.n - start[1]) < (lane ? 5 : 2)
        || Math.hypot(a.e - end[0], a.n - end[1]) < (lane ? 5 : 3)) continue;
      // The last half step still moves forward as the walker slows.
      const h = a.heading * Math.PI / 180, step = a.path.speed * BRAKE / 2;
      const bay = p.sightAt({ e: a.e + step * Math.sin(h), n: a.n + step * Math.cos(h), heading: a.heading });
      if (bay) nearby.push({ w, bay });
    }
    // Leave space for passing traffic around another stop.
    const room = (a) => !stops.some(b => Math.hypot(a.e - b.e, a.n - b.n) < 4);
    nearby.sort((a, b) => a.w.actor.distance - b.w.actor.distance);
    if (clock >= nextChat) {
      for (let i = 0; i < nearby.length; i++) for (let j = 0; j < i; j++) {
        const { w, bay } = nearby[i], other = nearby[j].w;
        if (bay.front == null || bay.front !== nearby[j].bay.front) continue;
        const d = Math.hypot(w.actor.e - other.actor.e, w.actor.n - other.actor.n);
        if (d < 1.2 || d > 2.45 || !room(w.actor) || !room(other.actor)) continue;
        const duration = 5 + w.source.phase * 2.5;
        start(w, null, duration, other);
        start(other, null, duration, w, true);
        nextChat = clock + duration + 5;
        return;
      }
    }

    for (const { w, bay } of nearby) {
      const p = w.source;
      // Most errands carry on past the glass. A Sunday stroller has more time.
      if (clock >= nextLook && (p.interest ?? p.phase) < (p.kind === 'stroll' ? 0.65 : 0.32) && room(w.actor)) {
        const duration = 2.8 + p.phase * 5;
        start(w, bay, duration);
        nextLook = clock + duration + 3;
        return;
      }
      if (p.glancedUntil > clock) continue;
      w.actor.life?.attend(new Vector3(bay.e, w.actor.root.position.y + (bay.height ?? 1.4), -bay.n), 1.1);
      p.glancedUntil = clock + 9 + 8 * p.phase;
      return;
    }
  }

  return {
    release,
    update(dt) {
      if (!(dt > 0)) return;
      clock += dt;
      for (const w of held.values()) if (w.pause) step(w, dt);
      if (clock >= next) { next = clock + 0.35; choose(); }
    },
  };
}
