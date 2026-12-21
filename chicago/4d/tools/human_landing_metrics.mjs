// SPDX-License-Identifier: GPL-3.0-or-later
// T-4313 (People H28). Landing, stance and release, measured per step from the rows that
// tools/human_walk_contacts.mjs's shoeProbe writes (T-4290, H04): each row holds, per foot,
// the H04 phase, the lowest heel/sole/toe points and the median horizontal travel of the
// shoe vertices that sat within the 8 mm band in both frames.
//
// The old 8 mm proximity window adds four things together. This module splits them by step:
//
//   - landing sweep: how far the sole skims along the ground in the band BEFORE the solver
//     plants it (the approach chain of in-band intervals ending at the first stance frame),
//     counting an interval as a skim when its lowest point rose or fell less than a third of
//     the way it travelled (within about 18 degrees of the ground). A shoe that glides in at
//     walking pace a few millimetres up, then stops dead, sweeps; one that comes down onto its
//     spot does not, however briefly it crosses the band. H27's contact rule
//     (tools/motion_reference_compare.mjs: down while within 6 mm and moving under 0.12 m/s)
//     says a gliding shoe is not down until it stops. The raw in-band travel is kept too
//     (`landing_band_m`): the difference is the old window's false positive at a steep landing.
//   - stance drift: travel summed over intervals whose both frames are in the same stance
//     (impact, loaded, push_off). The acceptance line is at most 10 mm per stance.
//   - release sweep: the same after the last stance frame, until the shoe leaves the band. A
//     toe lifting steeply through the band in one 120 Hz frame is a release, not a sweep.
//   - penetration: how far the lowest shoe point sits below the plane, over every frame the
//     shoe is within the band (p50, p95, max). The acceptance line is p95 at most 5 mm.
//
// And for each segment the old metric flags (summarizeContacts().review), which of those
// it is: a confirmed defect, or a false positive (a passing swing, or motion under the limit).
// These are CPU measurements of the skinned shoe on a flat plane; they find and bound the
// error. Whether a landing LOOKS swept is still a human call in slow replay.

export const LIMITS = Object.freeze({
  stance_drift_m: 0.010,     // acceptance: loaded sole drift at most 10 mm per stance
  penetration_p95_m: 0.005,  // acceptance: p95 penetration at most 5 mm on flat ground
  landing_sweep_m: 0.010,    // proposed: the sole slides no more than a stance may drift
  release_sweep_m: 0.010,    // proposed, the same at toe-off
});
export const BAND = 0.008;            // T-4290's band: a vertex this close counts as on the ground
export const H27_DOWN = Object.freeze({ height_m: 0.006, speed_m_s: 0.12 });
export const SKIM = 1 / 3;            // rise over travel below this is a skim along the ground
const STANCE = new Set(['impact', 'loaded', 'push_off']);

const nearestRank = (sorted, q) => sorted.length ? sorted[Math.ceil(sorted.length * q) - 1] : null;

/** Per foot: one record per stance with its landing sweep, drift and release sweep. */
export function stepsOf(rows, side) {
  const steps = [];
  const inStance = (i) => STANCE.has(rows[i][side].phase);
  for (let i = 0; i < rows.length; i++) {
    if (!inStance(i) || (i > 0 && inStance(i - 1))) continue;
    // A stance run [i0, i1].
    const i0 = i;
    let i1 = i0;
    while (i1 + 1 < rows.length && inStance(i1 + 1)) i1++;
    // Edges of the record: a stance that started before the first row or ends after the last
    // has no landing or no release to measure. Keep it, marked.
    const step = {
      side, start_s: rows[i0].t, end_s: rows[i1].t,
      landed: i0 > 0, released: i1 + 1 < rows.length,
      landing_m: 0, landing_band_m: 0, landing_s: null, landing_intervals: 0, landing_peak_m_s: 0,
      drift_m: 0, loaded_drift_m: 0, drift_intervals: 0, unmeasured: 0,
      release_m: 0, release_band_m: 0, release_intervals: 0, release_peak_m_s: 0,
    };
    const skim = (j, travel) => Math.abs(rows[j][side].min_m - rows[j - 1][side].min_m) < SKIM * travel;
    // Landing: walk back from the first stance frame while both ends were in the band.
    for (let j = i0; j > 0; j--) {
      const travel = rows[j][side].travel_m;
      if (travel === null) break;
      const dt = rows[j].t - rows[j - 1].t;
      step.landing_band_m += travel;
      if (skim(j, travel)) step.landing_m += travel;
      step.landing_intervals++;
      step.landing_s = rows[j - 1].t;
      if (dt > 0) step.landing_peak_m_s = Math.max(step.landing_peak_m_s, travel / dt);
      if (STANCE.has(rows[j - 1][side].phase)) break;
    }
    for (let j = i0 + 1; j <= i1; j++) {
      const travel = rows[j][side].travel_m;
      if (travel === null) { step.unmeasured++; continue; }
      step.drift_m += travel;
      step.drift_intervals++;
      if (rows[j][side].phase === 'loaded' && rows[j - 1][side].phase === 'loaded') step.loaded_drift_m += travel;
    }
    for (let j = i1 + 1; j < rows.length; j++) {
      const travel = rows[j][side].travel_m;
      if (travel === null) break;
      const dt = rows[j].t - rows[j - 1].t;
      step.release_band_m += travel;
      if (skim(j, travel)) step.release_m += travel;
      step.release_intervals++;
      if (dt > 0) step.release_peak_m_s = Math.max(step.release_peak_m_s, travel / dt);
      if (STANCE.has(rows[j][side].phase)) break;
    }
    steps.push(step);
    i = i1;
  }
  return steps;
}

/** Depth below the plane over the frames the shoe is within the band (contact frames). */
export function penetration(rows, side) {
  const depths = [];
  for (const row of rows) {
    const min = row[side].min_m;
    if (!Number.isFinite(min)) throw Error('Non-finite shoe height');
    if (min <= BAND) depths.push(Math.max(0, -min));
  }
  depths.sort((a, b) => a - b);
  return { frames: depths.length, p50_m: nearestRank(depths, 0.5), p95_m: nearestRank(depths, 0.95), max_m: depths.at(-1) ?? null };
}

const overlaps = (a0, a1, b0, b1) => a0 <= b1 + 1e-9 && b0 <= a1 + 1e-9;

/**
 * Sort the old metric's flagged segments (summarizeContacts().review) against the steps.
 * A flag is confirmed when it overlaps a landing, stance or release over its limit;
 * otherwise it is a false positive of the 8 mm window, with the reason.
 */
export function classifyFlags(review, steps) {
  return review.map((flag) => {
    const mine = steps.filter((s) => s.side === flag.side);
    const hit = (kind) => mine.find((s) => {
      if (kind === 'landing') return s.landing_intervals && overlaps(flag.start_s, flag.end_s, s.landing_s, s.start_s);
      if (kind === 'release') return s.release_intervals && overlaps(flag.start_s, flag.end_s, s.end_s, s.end_s + 1e9) && flag.start_s >= s.end_s - 1e-9;
      return overlaps(flag.start_s, flag.end_s, s.start_s, s.end_s);
    });
    const landing = hit('landing'), stance = hit('stance'), release = hit('release');
    let verdict = 'false_positive', cause = 'swing_pass';
    if (landing && landing.landing_m > LIMITS.landing_sweep_m) { verdict = 'confirmed'; cause = 'landing_sweep'; }
    else if (stance && stance.drift_m > LIMITS.stance_drift_m) { verdict = 'confirmed'; cause = 'stance_drift'; }
    else if (release && release.release_m > LIMITS.release_sweep_m) { verdict = 'confirmed'; cause = 'release_sweep'; }
    else if (landing) cause = 'landing_under_limit';
    else if (stance) cause = 'stance_under_limit';
    else if (release) cause = 'release_under_limit';
    return { ...flag, verdict, cause };
  });
}

/** Everything for one walk: steps, penetration, flags, and the worst of each against LIMITS. */
export function landingReport(rows, review = []) {
  const steps = [...stepsOf(rows, 'l'), ...stepsOf(rows, 'r')];
  const pen = { l: penetration(rows, 'l'), r: penetration(rows, 'r') };
  const flags = classifyFlags(review, steps);
  const worst = (key, filter = () => true) => steps.filter(filter).reduce((m, s) => Math.max(m, s[key]), 0);
  const worstOf = {
    landing_m: worst('landing_m', (s) => s.landed),
    landing_band_m: worst('landing_band_m', (s) => s.landed),
    drift_m: worst('drift_m', (s) => s.landed && s.released),
    loaded_drift_m: worst('loaded_drift_m'),
    release_m: worst('release_m', (s) => s.released),
    release_band_m: worst('release_band_m', (s) => s.released),
    penetration_p95_m: Math.max(pen.l.p95_m ?? 0, pen.r.p95_m ?? 0),
    penetration_max_m: Math.max(pen.l.max_m ?? 0, pen.r.max_m ?? 0),
  };
  const failures = [];
  if (worstOf.drift_m > LIMITS.stance_drift_m) failures.push('stance drift');
  if (worstOf.penetration_p95_m > LIMITS.penetration_p95_m) failures.push('p95 penetration');
  if (worstOf.landing_m > LIMITS.landing_sweep_m) failures.push('landing sweep');
  if (worstOf.release_m > LIMITS.release_sweep_m) failures.push('release sweep');
  const count = (pred) => flags.filter(pred).length;
  return {
    steps, penetration: pen, worst: worstOf, failures,
    flags: {
      total: flags.length,
      confirmed: count((f) => f.verdict === 'confirmed'),
      false_positive: count((f) => f.verdict === 'false_positive'),
      by_cause: flags.reduce((m, f) => ({ ...m, [f.cause]: (m[f.cause] ?? 0) + 1 }), {}),
      list: flags,
    },
  };
}
