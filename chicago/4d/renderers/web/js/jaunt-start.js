/**
 * jaunt-start.js — where a jaunt sets the visitor down at a stop: looking at what the stop names.
 *
 * The teen playtest, 2026-12-05: Gossip or Printed Notice? opened "in the reeds, staring at a
 * blank wall": the stand Go to found for the Wolf Point Tavern was 79 m off, in the river's
 * marsh, with the Green Tree Tavern between it and the tavern the first stop (and its quiz) is
 * about. Go to's stand (route.js standOff) answers "where can I see this whole building from a
 * street"; at the forks there is no street, so it fell back to a ring at the framing distance.
 *
 * A jaunt stop asks a narrower question: stand near the subject, on dry ground, with nothing
 * drawn between you and it, facing it. So the stand Go to picked is checked (`standOk`), and
 * when it fails, a ring of candidates round the subject is tried, nearest the subject's front
 * first (`pickStand`). Pure: the scene's own tests are passed in, so Node tests the rule.
 */

/** How near a jaunt stand stands (metres from the subject's centre, past its own radius). */
export const STAND = Object.freeze({ ringFromM: 7, ringToM: 34, ideal_m: 14, max_m: 48, step_deg: 15 });

const DEG = Math.PI / 180;

/** Compass bearing (degrees, 0 = north, clockwise) from `a` to `b`. */
export function bearingTo(a, b) {
  return ((Math.atan2(b.e - a.e, b.n - a.n) / DEG) + 360) % 360;
}

/**
 * Is `stand` a fair place to start looking at `subject` ({ e, n, r }: centre and radius)?
 * Near enough (within `max_m` of its walls), not in the reeds (`wet`), and with nothing drawn
 * in between (`clear(a, b)`, the scene's line-of-sight test that ignores the subject itself).
 */
export function standOk(stand, subject, { clear = () => true, wet = () => false, max_m = STAND.max_m } = {}) {
  if (!stand || !subject || !Number.isFinite(stand.e) || !Number.isFinite(subject.e)) return false;
  const d = Math.hypot(subject.e - stand.e, subject.n - stand.n) - (subject.r ?? 0);
  return d <= max_m && !wet(stand.e, stand.n) && clear(stand, subject);
}

/**
 * The best stand round `subject` ({ e, n, r, front_deg }: centre, radius and the bearing its
 * front faces, when known), or null when none passes. Tried on rings `ringFromM`..`ringToM` past
 * the subject's radius, every `step_deg` round from its front; the first ring with any free,
 * dry, clear candidate wins, nearest its front and nearest `ideal_m`.
 * `blocked(e, n)` is the walk's own test (a footprint, the water, off the grid).
 */
export function pickStand(subject, { blocked = () => false, clear = () => true, wet = () => false, limits = STAND } = {}) {
  if (!subject || !Number.isFinite(subject.e) || !Number.isFinite(subject.n)) return null;
  const r = Math.max(0, subject.r ?? 0), front = Number.isFinite(subject.front_deg) ? subject.front_deg : null;
  let best = null, score = Infinity;
  for (let d = limits.ringFromM; d <= limits.ringToM; d += 3) {
    for (let k = 0; k * limits.step_deg <= 180; k++) {
      for (const sign of k === 0 || k * limits.step_deg === 180 ? [1] : [1, -1]) {
        const off = sign * k * limits.step_deg;
        const b = ((front ?? 180) + off) * DEG;
        const c = { e: subject.e + Math.sin(b) * (r + d), n: subject.n + Math.cos(b) * (r + d) };
        // Off the front costs; so does a stand much nearer or farther than the ideal. With no
        // known front every bearing is as good as another.
        const v = (front == null ? 0 : Math.abs(off) / limits.step_deg) * 1.5 + Math.abs(d - limits.ideal_m) / 3;
        if (v >= score) continue;
        if (blocked(c.e, c.n) || wet(c.e, c.n) || !clear(c, subject)) continue;
        score = v; best = c;
      }
    }
  }
  return best ? { e: best.e, n: best.n, bearing_deg: bearingTo(best, subject) } : null;
}
