/**
 * THE DETAIL STAGER — T-4327 (People H42, "protect motion under changing GPU load").
 *
 * Two controllers trade optional detail for frame time on the same frames: the frame
 * governor (frame-governor.js: the drawing scale and the 30 fps pace) and the crowd's
 * headroom (crowd.js `crowdHeadroom`: up to four extra steps of shared bodies, nearby rigs
 * and reach on Full and Ultra). Each had its own hysteresis, but not with each other: the
 * crowd counts a frame drawn below Sharpness as tight, so a governor step down sheds a crowd
 * step, the cheaper frames let the governor step back up, the crowd earns its step again two
 * seconds later and the frame is over budget once more. And the crowd's own ladder had no
 * backoff: two good seconds up, one slow second down, every three seconds on a machine that
 * sits on its boundary (tools/test_detail_stager.mjs measures both, before and after).
 *
 * This is the shared clock between them. Its rules, in the order that protects motion:
 *
 *   - Shedding is never held. A controller that needs to lower detail lowers it at once;
 *     the stager only writes it down.
 *   - A raise is STAGED: after any change by one controller, no other controller raises for
 *     `cooldownMs`, so each change is followed by frames drawn under it alone. A controller's
 *     own ladder (the governor's steps up, every three windows) is not slowed by its own steps.
 *   - A raise that fails — the same thing lowered within `reversalMs` of being raised — doubles
 *     that thing's wait before it may raise again (from `cooldownMs` up to `maxWaitMs`), and a
 *     stretch of `calmMs` without a failure halves it again: on a machine on its boundary the
 *     quality settles instead of see-sawing.
 *   - A return to neutral at rest (the governor's `rest()`, a tier change's reset) is written
 *     down as a transition but is not a raise, so it never counts as a failure.
 *
 * It decides nothing about population: the crowd's steps are EXTRA bodies and reach above the
 * tier's own (crowd.js CAPS), and level 0 is the tier exactly. Nobody is ever removed by it.
 *
 * Pure logic, no three.js and no DOM. The clock is the caller's (rAF timestamps or
 * performance.now() in the page, a synthetic one in Node).
 */

export const STAGER = Object.freeze({
  /** After any change, no OTHER controller raises for this long (ms). */
  cooldownMs: 2000,
  /** A lower this soon after a raise of the same thing (ms) is a failed raise. */
  reversalMs: 10000,
  /** The longest a thing waits to raise again after repeated failures (ms). */
  maxWaitMs: 64000,
  /** This long without a failed raise (ms) halves a thing's wait, down to `cooldownMs`. */
  calmMs: 60000,
  /** Transitions kept for the report. */
  logSize: 64,
  /** The report's rate window (ms). */
  rateWindowMs: 60000,
});

/**
 * @param {object} [o]
 * @param {() => number} [o.now]  the clock (ms), used when a call gives no time of its own
 */
export function createDetailStager({ now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) } = {}) {
  const S = STAGER;
  const things = new Map();
  const log = [];
  let total = 0;
  let lastChangeT = -Infinity;
  let lastChangeBy = null;
  const thing = (what) => {
    let e = things.get(what);
    if (!e) things.set(what, e = { wait: S.cooldownMs, lastRaise: -Infinity, lastLower: -Infinity, lastFail: -Infinity, fails: 0, raises: 0, lowers: 0, blocked: 0 });
    return e;
  };
  const calm = (e, t) => {
    // Halve the wait for each full calm stretch since the last failure.
    while (e.wait > S.cooldownMs && t - e.lastFail >= S.calmMs) {
      e.wait = Math.max(S.cooldownMs, e.wait / 2);
      e.lastFail += S.calmMs;
    }
  };

  return {
    /**
     * May `what` raise its detail now? False while another controller's change is settling
     * (`cooldownMs`), or while `what`'s own wait after a lower has not run out.
     */
    mayRaise(what, t = now()) {
      const e = thing(what);
      calm(e, t);
      const ok = !(lastChangeBy !== null && lastChangeBy !== what && t - lastChangeT < S.cooldownMs)
        && t - e.lastLower >= e.wait;
      if (!ok) e.blocked += 1;
      return ok;
    },
    /**
     * Write down a change of `what` from `from` to `to` (numbers: higher = more detail).
     * `why` 'rest' or 'reset' is a return to neutral: logged, never a raise or a failure.
     */
    changed(what, from, to, why = '', t = now()) {
      if (from === to || !Number.isFinite(from) || !Number.isFinite(to)) return;
      const e = thing(what);
      calm(e, t);
      const neutral = why === 'rest' || why === 'reset';
      if (!neutral) {
        if (to > from) { e.lastRaise = t; e.raises += 1; }
        else {
          if (t - e.lastRaise < S.reversalMs) {
            e.wait = Math.min(S.maxWaitMs, e.wait * 2);
            e.lastFail = t;
            e.fails += 1;
          }
          e.lastLower = t;
          e.lowers += 1;
        }
        lastChangeT = t;
        lastChangeBy = what;
      }
      total += 1;
      log.push({ t, what, from, to, why });
      if (log.length > S.logSize) log.shift();
    },
    /** How long `what` waits after a lower before it may raise again (ms), now. */
    waitOf(what, t = now()) { const e = thing(what); calm(e, t); return e.wait; },
    /**
     * What the stager has seen: every transition kept (oldest first), the count of adaptive
     * changes (rests and resets left out) in the last `rateWindowMs`, and each thing's wait.
     */
    report(t = now()) {
      const recent = log.filter((x) => t - x.t <= S.rateWindowMs);
      const per = {};
      for (const [what, e] of things) {
        calm(e, t);
        per[what] = { wait: e.wait, raises: e.raises, lowers: e.lowers, fails: e.fails, blocked: e.blocked,
          lastMinute: recent.filter((x) => x.what === what && x.why !== 'rest' && x.why !== 'reset').length };
      }
      return {
        total,
        lastMinute: recent.filter((x) => x.why !== 'rest' && x.why !== 'reset').length,
        things: per,
        log: log.map((x) => ({ ...x })),
      };
    },
  };
}

/**
 * Frames between poses for a figure `distance` metres away under a people budget
 * (humans.js `humanPeopleBudget`: `strideM` pairs and the `pixelScale` they are drawn at):
 * the same rule as humans.js `animateEvery`, read from the budget the page reports, so the
 * motion report can say how often the speaker and the nearest walkers are posed.
 */
export function poseEveryAt(distance, budget) {
  let every = 1;
  const scale = budget?.pixelScale ?? 1;
  for (const [m, n] of budget?.strideM ?? []) if (distance >= m * scale) every = n;
  return distance < (budget?.animateM ?? Infinity) ? every : 0;
}
